// -----------------------------------------------------------------------------
// The integration's state: the Nice G.O. client, the last known doors, and
// everything that follows a reading (states published, scene triggers fired,
// connection status). index.js only wires the SDK handlers to it.
// -----------------------------------------------------------------------------

import { DEVICE_POLL_FREQUENCIES, createLogger } from '@gladysassistant/integration-sdk';
import { NiceGoAuthError, NiceGoClient } from './niceApi.js';
import { TEXTS } from './i18n.js';
import { FEATURE, SHUTTER_STATE, buildDevice, buildStates, doorIds } from './devices/index.js';

const logger = createLogger({ name: 'service' });

// Scene trigger keys, as declared in the manifest `scene_triggers` field.
export const TRIGGERS = {
  DOOR_STATE_CHANGED: 'door_state_changed',
  DOOR_CONNECTION_CHANGED: 'door_connection_changed',
};

// Gladys' poll ticks drift by a few milliseconds: a read due within the next
// half-minute runs now, so a 300 s interval does not slip to 360 s.
const POLL_TOLERANCE_MS = DEVICE_POLL_FREQUENCIES.EVERY_MINUTES / 2;

// A door takes a moment to react: re-read it shortly after a command.
const REFRESH_AFTER_COMMAND_MS = 5000;

export function createService(gladys, { client = new NiceGoClient(), now = Date.now } = {}) {
  let config = { poll_frequency: 60 };
  let barriers = new Map();
  let lastRead = 0;
  let inflight = null;
  let followUp = null;

  async function reportConnection(error) {
    if (!error) {
      await gladys.setConnectionStatus(true);
      return;
    }
    await gladys
      .setConnectionStatus(
        false,
        error instanceof NiceGoAuthError ? TEXTS.authFailed : TEXTS.cloudError,
      )
      .catch(() => {});
  }

  // Publish the states and fire one trigger per transition seen since the
  // previous reading (never on the very first one: nothing "changed" then).
  async function digest(previous, next) {
    await gladys.publishChangedStates(next.flatMap((barrier) => buildStates(gladys, barrier)));
    for (const barrier of next) {
      const before = previous.get(barrier.id);
      if (!before) continue;
      const door = doorIds(gladys, barrier.id).device;
      if (before.status !== barrier.status) {
        await gladys.publishSceneEvent(TRIGGERS.DOOR_STATE_CHANGED, {
          door,
          name: barrier.name,
          status: barrier.status,
          previous_status: before.status,
        });
      }
      if (before.connected !== barrier.connected) {
        await gladys.publishSceneEvent(TRIGGERS.DOOR_CONNECTION_CHANGED, {
          door,
          name: barrier.name,
          state: barrier.connected ? 'online' : 'offline',
        });
      }
    }
  }

  async function read() {
    try {
      const list = await client.listBarriers();
      const previous = barriers;
      barriers = new Map(list.map((barrier) => [barrier.id, barrier]));
      lastRead = now();
      await digest(previous, list);
      await reportConnection(null);
      return list;
    } catch (err) {
      await reportConnection(err);
      throw err;
    }
  }

  const service = {
    client,

    /** Apply a new configuration: forget the session, the next read signs in. */
    applyConfig(newConfig) {
      config = newConfig;
      client.setCredentials(newConfig.email, newConfig.password);
      lastRead = 0;
    },

    get configured() {
      return client.configured;
    },

    /** Read the cloud (concurrent callers share one request). */
    refresh() {
      if (!client.configured) {
        return Promise.reject(new NiceGoAuthError('Missing e-mail or password'));
      }
      inflight ??= read().finally(() => {
        inflight = null;
      });
      return inflight;
    },

    /** Gladys poll: refresh only when the user's interval is over. */
    async poll() {
      if (lastRead && now() - lastRead < config.poll_frequency * 1000 - POLL_TOLERANCE_MS) {
        return false;
      }
      await service.refresh();
      return true;
    },

    /** Doors seen by the last reading (empty before the first one). */
    doors() {
      return [...barriers.values()];
    },

    door(id) {
      return barriers.get(id);
    },

    /** Door of a device `external_id`, or undefined. */
    doorByExternalId(externalId) {
      return service.doors().find((door) => doorIds(gladys, door.id).device === externalId);
    },

    /** Publish the doors found in the account as discovered devices. */
    async publishDevices() {
      const doors = barriers.size > 0 ? service.doors() : await service.refresh();
      await gladys.publishDiscoveredDevices(doors.map((door) => buildDevice(gladys, door)));
      return doors;
    },

    /**
     * Run a command on a door. `command` is 'open' | 'close' | 'light_on' |
     * 'light_off'; throws when the door is unknown or the cloud refuses.
     */
    async command(door, command) {
      switch (command) {
        case 'open':
          await client.openDoor(door.id);
          break;
        case 'close':
          await client.closeDoor(door.id);
          break;
        case 'light_on':
        case 'light_off':
          if (door.light === null) throw new Error('This door has no light');
          await client.setLight(door.id, command === 'light_on');
          break;
        default:
          throw new Error(`Unknown command ${command}`);
      }
      logger.info(`Command ${command} sent to ${door.id}`);
      scheduleFollowUp();
    },

    /** Handler of `onSetValue`: the user acted on a feature of a door. */
    async setValue(device, feature, value) {
      const door = service.doorByExternalId(device.external_id);
      if (!door) throw new Error(`Unknown device ${device.external_id}`);
      const ids = doorIds(gladys, door.id);
      if (feature.external_id === ids.feature(FEATURE.DOOR)) {
        if (value === SHUTTER_STATE.STOP) throw new Error('The door cannot be stopped');
        await service.command(door, value === SHUTTER_STATE.OPEN ? 'open' : 'close');
      } else if (feature.external_id === ids.feature(FEATURE.LIGHT)) {
        await service.command(door, value === 1 ? 'light_on' : 'light_off');
      } else {
        throw new Error(`Unknown feature ${feature.external_id}`);
      }
    },

    stop() {
      clearTimeout(followUp);
      followUp = null;
    },
  };

  function scheduleFollowUp() {
    clearTimeout(followUp);
    followUp = setTimeout(() => {
      service.refresh().catch((err) => logger.warn(`Follow-up read failed: ${err.message}`));
    }, REFRESH_AFTER_COMMAND_MS);
    followUp.unref?.();
  }

  return service;
}

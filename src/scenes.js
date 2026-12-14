// -----------------------------------------------------------------------------
// Scene actions, declared in the manifest `scene_actions` field and registered
// per key by index.js with `gladys.onSceneAction`.
//
// Scene TRIGGERS are the other direction ("this happened"): they are fired by
// the service when a reading shows a change (see src/service.js).
//
// A scene action returns the declared `outputs`; throwing fails THIS action
// only. Never fire a scene event as a consequence of a received action.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';

const logger = createLogger({ name: 'scenes' });

// The door a scene action targets is the external_id picked in a `devices`
// select. The doors are read from the cloud when the service has none yet.
async function findDoor(service, externalId) {
  if (service.doors().length === 0) await service.refresh();
  const door = service.doorByExternalId(externalId);
  if (!door) throw new Error(`Unknown garage door ${externalId}`);
  return door;
}

const statusOutputs = (door) => ({
  status: door.status,
  light: door.light === null ? false : door.light,
  online: door.connected,
});

export const SCENE_ACTIONS = {
  async open_door(service, { fields }) {
    logger.info(`Scene action open_door <- ${fields.door}`);
    const door = await findDoor(service, fields.door);
    await service.command(door, 'open');
    return { sent: true };
  },

  async close_door(service, { fields }) {
    logger.info(`Scene action close_door <- ${fields.door}`);
    const door = await findDoor(service, fields.door);
    await service.command(door, 'close');
    return { sent: true };
  },

  async set_light(service, { fields }) {
    logger.info(`Scene action set_light <- ${fields.door} ${fields.state}`);
    const door = await findDoor(service, fields.door);
    await service.command(door, fields.state === 'on' ? 'light_on' : 'light_off');
    return { sent: true };
  },

  // Fresh status, as outputs for the following actions of the scene.
  async get_door_status(service, { fields }) {
    logger.info(`Scene action get_door_status <- ${fields.door}`);
    await service.refresh();
    return statusOutputs(await findDoor(service, fields.door));
  },
};

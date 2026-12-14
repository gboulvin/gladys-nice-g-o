// -----------------------------------------------------------------------------
// Dashboard widget (Gladys 5.1+): the state of one garage door, with buttons.
//
// Declared in the manifest `widgets` field; index.js registers it with
// `gladys.onWidgetGet` / `gladys.onWidgetAction`. The content is declarative
// (no HTML): the core renders it with its theme and translations.
// -----------------------------------------------------------------------------

import { WIDGET_COLORS, createLogger } from '@gladysassistant/integration-sdk';
import { FEATURE, doorIds } from './devices/index.js';
import { STATUS_TEXTS, TEXTS } from './i18n.js';

const logger = createLogger({ name: 'widgets' });

export const GARAGE_DOOR_WIDGET = 'garage_door';

const ACTIONS = { OPEN: 'open', CLOSE: 'close', LIGHT_ON: 'light_on', LIGHT_OFF: 'light_off' };

const STATUS_COLORS = {
  open: WIDGET_COLORS.WARNING,
  closed: WIDGET_COLORS.SUCCESS,
  opening: WIDGET_COLORS.INFO,
  closing: WIDGET_COLORS.INFO,
};

const L = (en, fr, de, es) => ({ en, fr, de, es });

export const WIDGETS = {
  [GARAGE_DOOR_WIDGET]: {
    // `settings.door` is the device external_id chosen on the dashboard.
    async get(gladys, { settings, service }) {
      logger.debug(`onWidgetGet <- ${GARAGE_DOOR_WIDGET}`);
      let door = service.doorByExternalId(settings.door);
      if (!door && service.configured) {
        await service.refresh().catch(() => {});
        door = service.doorByExternalId(settings.door);
      }
      if (!door) {
        return {
          ttl_seconds: 60,
          components: [{ type: 'text', text: TEXTS.unknownDoor, variant: 'body' }],
        };
      }
      const ids = doorIds(gladys, door.id);
      const components = [
        { type: 'text', text: door.name, variant: 'heading' },
        {
          type: 'status',
          items: [
            {
              label: L('Door', 'Porte', 'Tor', 'Puerta'),
              icon: 'unlock',
              value: STATUS_TEXTS[door.status],
              color: STATUS_COLORS[door.status],
            },
            {
              label: L('Connection', 'Connexion', 'Verbindung', 'Conexión'),
              icon: 'wifi',
              value: door.connected
                ? L('Online', 'En ligne', 'Online', 'En línea')
                : L('Offline', 'Hors ligne', 'Offline', 'Sin conexión'),
              color: door.connected ? WIDGET_COLORS.SUCCESS : WIDGET_COLORS.DANGER,
            },
          ],
        },
        // Live tile: follows the published state without any nudge.
        {
          type: 'value',
          label: L('Light', 'Éclairage', 'Licht', 'Luz'),
          icon: 'sun',
          device_feature: ids.feature(FEATURE.LIGHT),
        },
        {
          type: 'button',
          label: L('Open', 'Ouvrir', 'Öffnen', 'Abrir'),
          icon: 'arrow-up',
          style: 'primary',
          // Opening a garage is a security matter: ask before sending.
          action: { key: ACTIONS.OPEN, params: { door: settings.door }, confirm: true },
        },
        {
          type: 'button',
          label: L('Close', 'Fermer', 'Schließen', 'Cerrar'),
          icon: 'arrow-down',
          style: 'secondary',
          action: { key: ACTIONS.CLOSE, params: { door: settings.door } },
        },
      ];
      if (door.light === null) {
        components.splice(2, 1); // no light on this door: no tile
      } else {
        components.push(
          {
            type: 'button',
            label: L('Light on', 'Allumer', 'Licht an', 'Luz on'),
            icon: 'sun',
            style: 'secondary',
            action: { key: ACTIONS.LIGHT_ON, params: { door: settings.door } },
          },
          {
            type: 'button',
            label: L('Light off', 'Éteindre', 'Licht aus', 'Luz off'),
            icon: 'moon',
            style: 'secondary',
            action: { key: ACTIONS.LIGHT_OFF, params: { door: settings.door } },
          },
        );
      }
      return { ttl_seconds: 30, components };
    },

    async action(gladys, { actionKey, params, service }) {
      logger.info(`onWidgetAction <- ${GARAGE_DOOR_WIDGET}.${actionKey}`);
      if (!Object.values(ACTIONS).includes(actionKey)) {
        throw new Error(`Unknown widget action: ${actionKey}`);
      }
      const door = service.doorByExternalId(params.door);
      if (!door) throw new Error('Unknown garage door');
      await service.command(door, actionKey);
      return {
        [ACTIONS.OPEN]: TEXTS.opening,
        [ACTIONS.CLOSE]: TEXTS.closing,
        [ACTIONS.LIGHT_ON]: TEXTS.lightOn,
        [ACTIONS.LIGHT_OFF]: TEXTS.lightOff,
      }[actionKey];
    },
  },
};

/** Ask the core to re-pull every widget now instead of waiting for the TTL. */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}

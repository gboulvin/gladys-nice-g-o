// -----------------------------------------------------------------------------
// Entry point of the Gladys external integration: SDK wiring only. The work
// lives in src/service.js (cloud state), src/devices/ (device blueprint),
// src/scenes.js and src/widgets.js. Handlers are registered BEFORE connect().
//
// Environment variables provided by the Gladys supervisor (read by the SDK):
// GLADYS_HOST_API_URL, GLADYS_INTEGRATION_TOKEN, GLADYS_INTEGRATION_SELECTOR.
// -----------------------------------------------------------------------------

import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { normalizeConfig } from './src/config.js';
import { TEXTS } from './src/i18n.js';
import { NiceGoAuthError } from './src/niceApi.js';
import { SCENE_ACTIONS } from './src/scenes.js';
import { createService } from './src/service.js';
import { WIDGETS, refreshWidgets } from './src/widgets.js';

const gladys = new GladysIntegration();
const service = createService(gladys);

// --- Discovery: Gladys asks for the list of devices --------------------------
gladys.onScanRequest(async () => {
  logger.info('onScanRequest -> publishing the garage doors of the account');
  await service.publishDevices();
});

// --- Command: the user acts on a controllable feature ------------------------
// Throwing makes the SDK send a success:false acknowledgement to Gladys.
gladys.onSetValue(async (device, feature, value) => {
  logger.info(`onSetValue <- ${feature.external_id} = ${value}`);
  await service.setValue(device, feature, value);
});

// --- Polling: Gladys asks to refresh a device --------------------------------
// One cloud reading serves every door; polls the interval does not need are
// skipped (see service.poll).
gladys.onPoll(async (device) => {
  if (!(await service.poll())) {
    logger.debug(`onPoll skipped (not due) for ${device.external_id}`);
  }
});

// --- Manifest action: the "Test the connection" button -----------------------
gladys.onAction('test_connection', async () => {
  if (!service.configured) return TEXTS.noCredentials;
  try {
    await service.client.signIn();
    return TEXTS.doorsFound((await service.refresh()).length);
  } catch (err) {
    return err instanceof NiceGoAuthError ? TEXTS.authFailed : TEXTS.cloudError;
  }
});

// --- Scene actions -----------------------------------------------------------
for (const [actionKey, handler] of Object.entries(SCENE_ACTIONS)) {
  gladys.onSceneAction(actionKey, (fields) => handler(service, { fields }));
}

// --- Dashboard widgets -------------------------------------------------------
for (const [widgetKey, widget] of Object.entries(WIDGETS)) {
  gladys.onWidgetGet(widgetKey, (request) => widget.get(gladys, { ...request, service }));
  gladys.onWidgetAction(widgetKey, (actionKey, params, { settings }) =>
    widget.action(gladys, { actionKey, params, settings, service }),
  );
}

// --- Configuration updated by the user ---------------------------------------
gladys.onConfigUpdated(async (newConfig) => {
  logger.info('onConfigUpdated -> new configuration received');
  service.applyConfig(normalizeConfig(newConfig));
  if (service.configured) {
    await service.publishDevices().catch((err) => logger.warn(`Read failed: ${err.message}`));
  }
  refreshWidgets(gladys);
});

// --- Connection lifecycle ----------------------------------------------------
gladys.on('connected', async () => {
  try {
    service.applyConfig(normalizeConfig(await gladys.getConfig()));
    if (service.configured) {
      // Publishes the doors and the connection status (reported by the read).
      await service.publishDevices();
    } else {
      await gladys.setConnectionStatus(false, TEXTS.noCredentials);
    }
    refreshWidgets(gladys);
  } catch (err) {
    // A wrong password or an unreachable cloud is reported by the read itself:
    // the integration stays up, and the next poll or config change retries.
    logger.error(`Post-connection initialization failed: ${err.message}`);
    if (!(err instanceof NiceGoAuthError) && err.name !== 'NiceGoApiError') {
      await gladys.setConnectionStatus(false, TEXTS.initFailed).catch(() => {});
    }
  }
});

// --- Graceful shutdown -------------------------------------------------------
gladys.handleShutdown((signal) => {
  logger.info(`Received ${signal} -> graceful shutdown`);
  service.stop();
});

logger.info('Starting the Nice G.O. integration...');
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});

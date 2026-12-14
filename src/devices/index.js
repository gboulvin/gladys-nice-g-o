// -----------------------------------------------------------------------------
// Garage door device: one Gladys device per door of the Nice G.O. account.
//
// The external id is built from the id the Nice G.O. cloud gives the door
// (never from its name, which the user can change): Gladys keys the device,
// its history, its scenes and its dashboards on it.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_POLL_FREQUENCIES,
} from '@gladysassistant/integration-sdk';

export const DEVICE_TYPE = 'garage-door';

// Feature keys: part of the external ids, never rename them.
export const FEATURE = { DOOR: 'door', LIGHT: 'light' };

// Values of a Gladys shutter state (server/utils/constants.js: CLOSE, OPEN, STOP).
export const SHUTTER_STATE = { CLOSE: 0, OPEN: 1, STOP: 2 };

export const doorIds = (gladys, barrierId) => gladys.externalIds(DEVICE_TYPE, barrierId);

/** Discovery payload of one door. */
export function buildDevice(gladys, barrier) {
  const ids = doorIds(gladys, barrier.id);
  const features = [
    {
      name: 'Door',
      external_id: ids.feature(FEATURE.DOOR),
      category: DEVICE_FEATURE_CATEGORIES.SHUTTER,
      type: DEVICE_FEATURE_TYPES.SHUTTER.STATE,
      // Open / closed (1 / 0). A door that is moving counts as open: it is no
      // longer closed. The exact movement is in the scene trigger and widget.
      min: 0,
      max: 1,
      read_only: false,
      has_feedback: true,
      keep_history: true,
    },
  ];
  // Not every door has a light: do not offer a switch that would do nothing.
  if (barrier.light !== null) {
    features.push({
      name: 'Light',
      external_id: ids.feature(FEATURE.LIGHT),
      category: DEVICE_FEATURE_CATEGORIES.LIGHT,
      type: DEVICE_FEATURE_TYPES.LIGHT.BINARY,
      min: 0,
      max: 1,
      read_only: false,
      has_feedback: true,
      keep_history: true,
    });
  }
  return {
    name: barrier.name,
    external_id: ids.device,
    should_poll: true,
    // Gladys polls once a minute at most; src/service.js skips the polls the
    // user's refresh interval does not need.
    poll_frequency: DEVICE_POLL_FREQUENCIES.EVERY_MINUTES,
    features,
  };
}

/** The states of one door, in the `publishStates` format. */
export function buildStates(gladys, barrier) {
  const ids = doorIds(gladys, barrier.id);
  const states = [
    {
      device_feature_external_id: ids.feature(FEATURE.DOOR),
      state: barrier.status === 'closed' ? SHUTTER_STATE.CLOSE : SHUTTER_STATE.OPEN,
    },
  ];
  if (barrier.light !== null) {
    states.push({
      device_feature_external_id: ids.feature(FEATURE.LIGHT),
      state: barrier.light ? 1 : 0,
    });
  }
  return states;
}

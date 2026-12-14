// -----------------------------------------------------------------------------
// Integration configuration, filled in by the user in Gladys from the
// `config_schema` of the manifest. This module provides the defaults (they MUST
// match the manifest `default` values) and normalizes the received object.
// -----------------------------------------------------------------------------

export const DEFAULT_CONFIG = {
  // Nice G.O. account (the one of the Nice G.O. app).
  email: '',
  password: '',
  // Seconds between two reads of the cloud. Gladys polls at most once a
  // minute: slower intervals are applied by skipping polls (see src/service.js).
  poll_frequency: 60,
};

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const frequency = Number(raw.poll_frequency ?? DEFAULT_CONFIG.poll_frequency);
  return {
    email: String(raw.email ?? DEFAULT_CONFIG.email).trim(),
    password: String(raw.password ?? DEFAULT_CONFIG.password),
    poll_frequency: Number.isFinite(frequency)
      ? Math.min(3600, Math.max(60, frequency))
      : DEFAULT_CONFIG.poll_frequency,
  };
}

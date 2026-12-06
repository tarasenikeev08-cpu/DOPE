/**
 * Jest global setup.
 *
 * Runs in the main Jest process BEFORE worker processes are forked, so workers
 * inherit this env. That matters for TZ: V8 caches the timezone on first date
 * use, and Jest replaces `process.env` with a plain object inside tests, so
 * assigning `process.env.TZ` from within a test does nothing. Setting it here
 * is the only reliable way to run the suite in a given zone.
 *
 * Default is a DST-observing zone so the device-zone code path (plain `Date`
 * getters — what the app actually uses) is exercised against real DST rather
 * than the no-op of UTC. Override to cover other zones:
 *   TZ=Australia/Lord_Howe npm test
 */
module.exports = () => {
  if (!process.env.TZ) {
    process.env.TZ = 'America/New_York';
  }
};

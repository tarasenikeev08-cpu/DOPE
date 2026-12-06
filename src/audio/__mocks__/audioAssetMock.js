/**
 * Stands in for a bundled audio asset under Jest.
 *
 * Metro turns `require('x.wav')` into a numeric asset handle; Jest has no
 * transformer for audio and would try to parse the WAV as JavaScript. The
 * moduleNameMapper in jest.config.js points audio requires here instead.
 */
module.exports = 1;

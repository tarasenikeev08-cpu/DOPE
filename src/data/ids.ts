/**
 * Local-only identifiers.
 *
 * Time-ordered so rows sort chronologically by id, which keeps pagination and
 * debugging pleasant. No dependency on `crypto.randomUUID`, which is not
 * guaranteed on Hermes; these ids never leave the device, so collision
 * resistance only needs to beat "two writes in the same millisecond".
 */
const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz';

function randomSuffix(length: number): string {
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  }
  return out;
}

/** e.g. createId('fs') -> 'fs_0m3k8n2p_a7f2qx' */
export function createId(prefix: string, nowMs: number = Date.now()): string {
  return `${prefix}_${nowMs.toString(36)}_${randomSuffix(6)}`;
}

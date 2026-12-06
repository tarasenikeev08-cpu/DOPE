#!/usr/bin/env node
/* eslint-env node */
/**
 * Generates the PLACEHOLDER tones in assets/audio/.
 *
 * These exist so the player is testable end to end before the real tracks are
 * chosen. They are synthesised here, which makes them unambiguously
 * royalty-free — there is no third-party audio in this repository.
 *
 * Each file is a 1-second stereo loop: the left channel holds the carrier
 * frequency and the right channel the carrier plus the beat frequency, which is
 * how binaural beats are produced. Every frequency is a whole number of Hz, so
 * a 1-second loop contains a whole number of cycles in BOTH channels and
 * repeats without a click.
 *
 * Replace these by dropping real files into assets/audio/ and editing the
 * manifest in src/audio/soundwaveLibrary.ts. The player code does not change.
 *
 *   node scripts/generate-placeholder-tones.js
 */
const fs = require('fs');
const path = require('path');

const SAMPLE_RATE = 22050; // plenty for tones well under 1 kHz
const SECONDS = 1;
const CHANNELS = 2;
const BITS = 16;
const AMPLITUDE = 0.16; // ~ -16 dBFS: audible, never harsh

/** Whole-number Hz only — see the note above about seamless looping. */
const TONES = [
  { file: 'placeholder-deep-focus.wav', carrierHz: 200, beatHz: 14 },
  { file: 'placeholder-flow.wav', carrierHz: 180, beatHz: 10 },
  { file: 'placeholder-calm.wav', carrierHz: 160, beatHz: 6 },
  { file: 'placeholder-wind-down.wav', carrierHz: 140, beatHz: 3 },
];

function encodeWav(leftHz, rightHz) {
  const frames = SAMPLE_RATE * SECONDS;
  const blockAlign = (CHANNELS * BITS) / 8;
  const dataBytes = frames * blockAlign;
  const buffer = Buffer.alloc(44 + dataBytes);

  buffer.write('RIFF', 0, 'ascii');
  buffer.writeUInt32LE(36 + dataBytes, 4);
  buffer.write('WAVE', 8, 'ascii');
  buffer.write('fmt ', 12, 'ascii');
  buffer.writeUInt32LE(16, 16); // PCM chunk size
  buffer.writeUInt16LE(1, 20); // PCM
  buffer.writeUInt16LE(CHANNELS, 22);
  buffer.writeUInt32LE(SAMPLE_RATE, 24);
  buffer.writeUInt32LE(SAMPLE_RATE * blockAlign, 28);
  buffer.writeUInt16LE(blockAlign, 32);
  buffer.writeUInt16LE(BITS, 34);
  buffer.write('data', 36, 'ascii');
  buffer.writeUInt32LE(dataBytes, 40);

  const peak = 0x7fff * AMPLITUDE;
  for (let frame = 0; frame < frames; frame += 1) {
    const t = frame / SAMPLE_RATE;
    const left = Math.round(peak * Math.sin(2 * Math.PI * leftHz * t));
    const right = Math.round(peak * Math.sin(2 * Math.PI * rightHz * t));
    const offset = 44 + frame * blockAlign;
    buffer.writeInt16LE(left, offset);
    buffer.writeInt16LE(right, offset + 2);
  }
  return buffer;
}

const outDir = path.join(__dirname, '..', 'assets', 'audio');
fs.mkdirSync(outDir, { recursive: true });

for (const tone of TONES) {
  const wav = encodeWav(tone.carrierHz, tone.carrierHz + tone.beatHz);
  fs.writeFileSync(path.join(outDir, tone.file), wav);
  console.log(
    `${tone.file}  ${tone.carrierHz} Hz / +${tone.beatHz} Hz beat  ` +
      `${(wav.length / 1024).toFixed(0)} KB`,
  );
}

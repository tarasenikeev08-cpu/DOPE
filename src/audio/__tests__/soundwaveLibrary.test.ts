/**
 * Manifest integrity. These guard the "drop real tracks in by editing the
 * manifest" contract — if an entry is malformed the player would fail at
 * runtime on a device, where it is far more expensive to notice.
 */
import fs from 'fs';
import path from 'path';
import {
  describeTone,
  findTrack,
  SOUNDWAVE_GROUPS,
  SOUNDWAVE_LIBRARY,
  toneNumeral,
  tracksInGroup,
} from '../soundwaveLibrary';

describe('SOUNDWAVE_LIBRARY', () => {
  it('is not empty', () => {
    expect(SOUNDWAVE_LIBRARY.length).toBeGreaterThan(0);
  });

  it('has unique ids', () => {
    const ids = SOUNDWAVE_LIBRARY.map(track => track.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('gives every track a source, a title and a description', () => {
    for (const track of SOUNDWAVE_LIBRARY) {
      expect(track.source).toBeDefined();
      expect(track.title.trim()).not.toBe('');
      expect(track.description.trim()).not.toBe('');
    }
  });

  it('only uses declared groups', () => {
    const known = new Set(SOUNDWAVE_GROUPS.map(group => group.id));
    for (const track of SOUNDWAVE_LIBRARY) {
      expect(known.has(track.group)).toBe(true);
    }
  });

  it('places every group in the library, so no section renders empty', () => {
    for (const group of SOUNDWAVE_GROUPS) {
      expect(tracksInGroup(group.id).length).toBeGreaterThan(0);
    }
  });

  it('loops focus tones, since they are continuous rather than songs', () => {
    for (const track of SOUNDWAVE_LIBRARY) {
      expect(track.loop).toBe(true);
    }
  });

  it('declares no invented frequencies while a track is a placeholder', () => {
    // The real Hz values are TBD. A placeholder must not claim one.
    for (const track of SOUNDWAVE_LIBRARY) {
      if (track.isPlaceholder) {
        expect(track.specifiedHz).toBeNull();
      }
    }
  });

  it('looks tracks up by id', () => {
    expect(findTrack(SOUNDWAVE_LIBRARY[0].id)?.title).toBe(
      SOUNDWAVE_LIBRARY[0].title,
    );
    expect(findTrack('nope')).toBeNull();
  });
});

describe('the frequency each track shows', () => {
  /** The pitch of the left channel, by counting upward zero crossings. */
  function measuredHz(file: string): number {
    const wav = fs.readFileSync(file);
    const channels = wav.readUInt16LE(22);
    const rate = wav.readUInt32LE(24);
    const frame = wav.readUInt16LE(32);
    const start = wav.indexOf('data') + 8;
    const frames = Math.floor((wav.length - start) / frame);
    expect(wav.readUInt16LE(34)).toBe(16);
    expect(channels).toBeGreaterThan(0);
    const at = (i: number) => wav.readInt16LE(start + i * frame);
    const crossings: number[] = [];
    for (let i = 1; i < frames; i += 1) {
      if (at(i - 1) < 0 && at(i) >= 0) {
        crossings.push(i);
      }
    }
    const span = crossings[crossings.length - 1] - crossings[0];
    return ((crossings.length - 1) * rate) / span;
  }

  it.each(SOUNDWAVE_LIBRARY.map(track => [track.id, track] as const))(
    '%s is the pitch of its own audio file',
    (id, track) => {
      const file = path.join(
        __dirname,
        `../../../assets/audio/placeholder-${id}.wav`,
      );
      expect(track.isPlaceholder).toBe(true);
      expect(measuredHz(file)).toBeCloseTo(track.toneHz as number, 0);
    },
  );

  it('is an em dash, and never a number, for a track with no single pitch', () => {
    const rain = { ...SOUNDWAVE_LIBRARY[0], toneHz: null };
    expect(toneNumeral(rain)).toBe('—');
    expect(describeTone(rain)).toBe('no single frequency');
  });
});

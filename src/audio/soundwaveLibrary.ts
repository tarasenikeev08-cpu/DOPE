/**
 * THE TRACK MANIFEST.
 *
 * This file is the only thing that changes when the real tracks arrive. Drop
 * the audio into `assets/audio/`, replace the entries below with the real
 * titles, frequencies and sources, and set `isPlaceholder: false`. No player,
 * controller or screen code needs editing.
 *
 * The current entries are synthesised stand-ins (see
 * scripts/generate-placeholder-tones.js) so the player can be built and
 * exercised before the track list is decided. Their carrier/beat values are
 * whatever made a clean 1-second loop — they are NOT a recommendation, and
 * `specifiedHz` records that the real parameters are still outstanding.
 */
import type { AudioSource } from './audioEngine';

/** What you would reach for a tone to do. */
export type SoundwaveGroup = 'focus' | 'unwind';

/** The pictures a track can have. Drawn in components/TrackIcon.tsx. */
export type TrackIconName = 'target' | 'waves' | 'horizon' | 'moon';

export type SoundwaveTrack = {
  id: string;
  title: string;
  /** Under the title, on one line with the frequency. Says what it is for. */
  description: string;
  group: SoundwaveGroup;
  icon: TrackIconName;
  source: AudioSource;
  loop: boolean;
  /**
   * The tone you actually hear, in Hz. It follows the description.
   *
   * It describes THIS audio file: for the stand-ins below it is the carrier
   * the generator wrote, and soundwaveLibrary.test.ts measures each file to
   * prove it. It is not the binaural beat, which is a difference between two
   * ears rather than a pitch.
   *
   * `null` for anything without one pitch (rain, ambient), which then shows
   * none; never put a representative number here.
   */
  toneHz: number | null;
  /**
   * The real acoustic parameters, once chosen. `null` means they are still to
   * be specified.
   */
  specifiedHz: { carrier: number; beat: number } | null;
  /**
   * True while this is a synthesised stand-in rather than a real track. Kept
   * for whoever replaces it; nothing in the app says so.
   */
  isPlaceholder: boolean;
};

export const SOUNDWAVE_GROUPS: readonly {
  id: SoundwaveGroup;
  label: string;
}[] = [
  { id: 'focus', label: 'Focus' },
  { id: 'unwind', label: 'Unwind' },
];

export const SOUNDWAVE_LIBRARY: readonly SoundwaveTrack[] = [
  {
    id: 'deep-focus',
    title: 'Deep focus',
    description: 'Steady tone for long stretches',
    group: 'focus',
    icon: 'target',
    source: require('../../assets/audio/placeholder-deep-focus.wav'),
    loop: true,
    toneHz: 200,
    specifiedHz: null,
    isPlaceholder: true,
  },
  {
    id: 'flow',
    title: 'Flow',
    description: 'Lighter, for shorter sessions',
    group: 'focus',
    icon: 'waves',
    source: require('../../assets/audio/placeholder-flow.wav'),
    loop: true,
    toneHz: 180,
    specifiedHz: null,
    isPlaceholder: true,
  },
  {
    id: 'calm',
    title: 'Calm',
    description: 'For settling before you start',
    group: 'unwind',
    icon: 'horizon',
    source: require('../../assets/audio/placeholder-calm.wav'),
    loop: true,
    toneHz: 160,
    specifiedHz: null,
    isPlaceholder: true,
  },
  {
    id: 'wind-down',
    title: 'Wind-down',
    description: 'Slow tone for the end of the day',
    group: 'unwind',
    icon: 'moon',
    source: require('../../assets/audio/placeholder-wind-down.wav'),
    loop: true,
    toneHz: 140,
    specifiedHz: null,
    isPlaceholder: true,
  },
];

export function findTrack(id: string): SoundwaveTrack | null {
  return SOUNDWAVE_LIBRARY.find(track => track.id === id) ?? null;
}

export function tracksInGroup(group: SoundwaveGroup): SoundwaveTrack[] {
  return SOUNDWAVE_LIBRARY.filter(track => track.group === group);
}

/** "200 hertz", or that there is no single one, for a screen reader. */
export function describeTone({ toneHz }: SoundwaveTrack): string {
  return toneHz === null ? 'no single frequency' : `${toneHz} hertz`;
}

/** "200 Hz", or nothing for a track with no single frequency. */
export function toneLabel({ toneHz }: SoundwaveTrack): string | null {
  return toneHz === null ? null : `${toneHz} Hz`;
}

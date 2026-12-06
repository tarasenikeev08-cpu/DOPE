/**
 * Manifest integrity. These guard the "drop real tracks in by editing the
 * manifest" contract — if an entry is malformed the player would fail at
 * runtime on a device, where it is far more expensive to notice.
 */
import {
  findTrack,
  SOUNDWAVE_GROUPS,
  SOUNDWAVE_LIBRARY,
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

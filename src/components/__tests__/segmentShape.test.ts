/**
 * The routine bar must be readable with no colour vision at all.
 *
 * Measured before the fix: `done` (#4C7BE8) and `skipped` (#868D99) sat at
 * 1.18:1 in greyscale — the one comparison the bar exists to make, and it
 * was carried by hue alone. Height now carries it too.
 */
import { SEGMENT_MARKED, SEGMENT_SHAPE } from '../RoutineSegments';
import {
  routineSegmentStatus,
  type RoutineSegmentStatus,
} from '../../utils/routineSegment';

const ALL: RoutineSegmentStatus[] = [
  'done',
  'active',
  'pending',
  'skipped',
  'missed',
];

describe('routine segment shapes', () => {
  it('assigns a shape to every status', () => {
    for (const status of ALL) {
      expect({ status, shape: SEGMENT_SHAPE[status] }).toEqual({
        status,
        shape: expect.stringMatching(/^(solid|hollow|thin)$/),
      });
    }
  });

  it('distinguishes done from skipped without colour', () => {
    // The pair that measured 1.18:1 in greyscale.
    expect(SEGMENT_SHAPE.done).not.toBe(SEGMENT_SHAPE.skipped);
  });

  it('distinguishes done from not-yet without colour', () => {
    expect(SEGMENT_SHAPE.done).not.toBe(SEGMENT_SHAPE.pending);
  });

  it('separates the three meanings: happened, not yet, did not happen', () => {
    expect(
      new Set([
        SEGMENT_SHAPE.done,
        SEGMENT_SHAPE.pending,
        SEGMENT_SHAPE.skipped,
      ]).size,
    ).toBe(3);
  });

  it('treats an in-progress block as happening, not as a fourth shape', () => {
    // The underline sets it apart, and position is not a colour.
    expect(SEGMENT_SHAPE.active).toBe(SEGMENT_SHAPE.done);
    expect(ALL.filter(status => SEGMENT_MARKED[status])).toEqual(['active']);
  });

  it('is decided once, so Home and Routine draw a block the same way', () => {
    const block = { startMinute: 600, endMinute: 720 };
    expect(routineSegmentStatus(block, null, 599)).toBe('pending');
    expect(routineSegmentStatus(block, null, 600)).toBe('active');
    expect(routineSegmentStatus(block, null, 720)).toBe('pending');
    expect(routineSegmentStatus(block, 'done', 610)).toBe('done');
    expect(routineSegmentStatus(block, 'skipped', 610)).toBe('skipped');
  });
});

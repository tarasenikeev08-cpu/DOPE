import { isSettling, settlingRange } from '../settling';
import type { FocusScoreRecord } from '../../data/models';

const record = (
  score: number,
  breakdown: Partial<FocusScoreRecord['breakdown']>,
) => ({ score, breakdown: breakdown as FocusScoreRecord['breakdown'] });

describe('settling', () => {
  it('is about elapsed days only, not about how many inputs there are', () => {
    // One kind of input keeps breadth below 1 for good. That is a permanent
    // caution, not a score still on its way somewhere.
    expect(
      isSettling(record(54, { warmUpFactor: 1, breadthFactor: 0.4 })),
    ).toBe(false);
    expect(isSettling(record(54, { warmUpFactor: 0.9 }))).toBe(true);
    expect(isSettling(record(54, {}))).toBe(false);
  });

  it('spans from the score shown to where the same day would settle', () => {
    expect(
      settlingRange(
        record(57, { warmUpFactor: 0.2, breadthFactor: 1, rawValue: 85 }),
      ),
    ).toEqual({ low: 57, high: 85 });
    expect(
      settlingRange(
        record(46, { warmUpFactor: 0.2, breadthFactor: 0.5, rawValue: 10 }),
      ),
    ).toEqual({ low: 30, high: 46 });
  });

  it('is a single number once settled, or with nothing to work from', () => {
    expect(
      settlingRange(record(85, { warmUpFactor: 1, rawValue: 85 })),
    ).toBeNull();
    expect(settlingRange(record(57, { warmUpFactor: 0.2 }))).toBeNull();
  });
});

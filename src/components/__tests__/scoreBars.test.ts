/** Brightness repeats what a bar's height says, and never hides the bar. */
import { DIMMEST_BAR, barOpacity, scoreOpacity } from '../scoreBars';

describe('scoreOpacity', () => {
  it('puts the best day shown at full brightness', () => {
    const week = [44, null, 61, 58, 72, 70, 66];
    expect(scoreOpacity(72, week)).toBe(1);
    expect(scoreOpacity(44, week)).toBeCloseTo(DIMMEST_BAR, 5);
  });

  it('orders the days the way the scores do', () => {
    const week = [40, 55, 70, 85];
    const shown = week.map(score => scoreOpacity(score, week));
    expect([...shown].sort((a, b) => a - b)).toEqual(shown);
  });

  it('does not exaggerate a week of near-identical scores', () => {
    const week = [70, 71, 70, 71];
    expect(scoreOpacity(70, week)).toBeGreaterThan(0.95);
  });

  it('never drops below the floor', () => {
    for (const ratio of [-1, 0, 0.5, 1, 2]) {
      expect(barOpacity(ratio)).toBeGreaterThanOrEqual(DIMMEST_BAR);
      expect(barOpacity(ratio)).toBeLessThanOrEqual(1);
    }
  });
});

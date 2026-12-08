/**
 * The touch-target floor.
 *
 * These assertions exist because `hp()` silently produced sub-44pt targets on
 * every short phone, which is the kind of defect that survives any number of
 * visual redesigns.
 */
describe('touch target sizing', () => {
  /** Loads proportions.ts against a given window size. */
  function withWindow(width: number, height: number) {
    let loaded!: typeof import('../proportions');
    jest.isolateModules(() => {
      jest.doMock('react-native', () => ({
        Dimensions: { get: () => ({ width, height }) },
        useWindowDimensions: () => ({ width, height }),
      }));

      loaded = require('../proportions');
    });
    return loaded;
  }

  afterEach(() => {
    jest.dontMock('react-native');
  });

  it('demonstrates the hazard: hp() falls below 44pt on a short phone', () => {
    // iPhone SE (3rd gen) is 667pt tall against the 844pt reference.
    const { hp } = withWindow(375, 667);

    expect(hp(44)).toBeCloseTo(34.8, 1);
    expect(hp(52)).toBeLessThan(44);
    expect(hp(60)).toBeGreaterThan(44);
  });

  it('floors touchHeight at 44pt on the shortest supported phone', () => {
    const { touchHeight, MIN_TOUCH_TARGET } = withWindow(375, 667);

    expect(MIN_TOUCH_TARGET).toBe(44);
    for (const designPx of [40, 44, 48, 52, 56]) {
      expect(touchHeight(designPx)).toBeGreaterThanOrEqual(44);
    }
  });

  it('floors touchWidth too, for glyph buttons sized across', () => {
    const { touchWidth } = withWindow(375, 667);

    // wp(40) is 38.5pt on a 375-wide screen.
    expect(touchWidth(40)).toBe(44);
    expect(touchWidth(44)).toBe(44);
  });

  it('stays proportional above the floor on a large phone', () => {
    const { hp, touchHeight } = withWindow(430, 932);

    expect(touchHeight(52)).toBeCloseTo(hp(52), 5);
    expect(touchHeight(52)).toBeGreaterThan(44);
  });

  it('never returns less than the floor, for any device or design size', () => {
    for (const [width, height] of [
      [320, 568],
      [375, 667],
      [390, 844],
      [430, 932],
    ]) {
      const { touchHeight, touchWidth } = withWindow(width, height);
      for (const designPx of [1, 20, 44, 100]) {
        expect(touchHeight(designPx)).toBeGreaterThanOrEqual(44);
        expect(touchWidth(designPx)).toBeGreaterThanOrEqual(44);
      }
    }
  });
});

/**
 * The seam arithmetic.
 *
 * This is the scroll affordance expressed as a number: the first pane is
 * deliberately one peek SHORTER than the viewport, so the trends section's
 * rule and label are on screen before anyone scrolls. If this drifts, the
 * affordance silently disappears and Home looks like a screen that ends.
 */
import {
  MIN_PANE_HEIGHT,
  SEAM_PEEK,
  firstPaneHeight as paneHeightFor,
} from '../useFirstPaneHeight';

import { hp } from '../../../utils/proportions';

describe('the first pane', () => {
  it('leaves exactly one peek of the next section showing', () => {
    const windowHeight = 844;
    const topInset = 47;
    const tabBarHeight = 83;

    const pane = paneHeightFor({ windowHeight, topInset, tabBarHeight });
    const visible = windowHeight - topInset - tabBarHeight;

    expect(visible - pane).toBeCloseTo(SEAM_PEEK, 5);
  });

  it('reserves enough room for a rule and a label, not just a sliver', () => {
    // Under about 30pt the title would be clipped and the affordance would read
    // as a rendering glitch rather than a section beginning.
    expect(SEAM_PEEK).toBeGreaterThanOrEqual(hp(30));
    // And not so much that the today pane loses its composition.
    expect(SEAM_PEEK).toBeLessThan(hp(80));
  });

  it('shrinks with the viewport rather than assuming the reference device', () => {
    const small = paneHeightFor({
      windowHeight: 667,
      topInset: 20,
      tabBarHeight: 49,
    });
    const large = paneHeightFor({
      windowHeight: 932,
      topInset: 59,
      tabBarHeight: 83,
    });

    expect(small).toBeLessThan(large);
  });

  it('floors in absolute points, so a tall device cannot lose the seam', () => {
    // A proportional floor would grow with the screen and could exceed the
    // real available height on a large phone, pushing the seam off screen.
    const tall = paneHeightFor({
      windowHeight: 932,
      topInset: 59,
      tabBarHeight: 83,
    });
    expect(tall).toBeGreaterThan(MIN_PANE_HEIGHT);
    expect(932 - 59 - 83 - tall).toBeCloseTo(SEAM_PEEK, 5);
  });

  it('never returns a height that would collapse the pane', () => {
    // Split view, a very short window, or an unusually tall tab bar.
    for (const windowHeight of [320, 480, 568]) {
      const pane = paneHeightFor({
        windowHeight,
        topInset: 59,
        tabBarHeight: 120,
      });
      expect(pane).toBeGreaterThan(0);
      expect(pane).toBeGreaterThanOrEqual(MIN_PANE_HEIGHT);
    }
  });

  it('treats a missing tab bar as no tab bar', () => {
    // Which is what happens in a focused test, where Home is rendered
    // outside the bottom-tab navigator.
    const withBar = paneHeightFor({
      windowHeight: 844,
      topInset: 47,
      tabBarHeight: 83,
    });
    const without = paneHeightFor({
      windowHeight: 844,
      topInset: 47,
      tabBarHeight: 0,
    });

    expect(without - withBar).toBe(83);
  });
});

/**
 * The pane arithmetic: today fills the space above the tab bar exactly, so the
 * composition is right on every device and "This week" starts just below.
 */
import {
  MIN_PANE_HEIGHT,
  firstPaneHeight as paneHeightFor,
} from '../useFirstPaneHeight';

describe('the first pane', () => {
  it('fills everything between the top inset and the tab bar', () => {
    expect(
      paneHeightFor({ windowHeight: 844, topInset: 47, tabBarHeight: 83 }),
    ).toBe(844 - 47 - 83);
    expect(
      paneHeightFor({ windowHeight: 932, topInset: 59, tabBarHeight: 83 }),
    ).toBe(932 - 59 - 83);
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

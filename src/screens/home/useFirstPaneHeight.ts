/**
 * How tall "one screenful" actually is, right now, on this device.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * WHY THIS EXISTS — the proportions principle on a scrolling screen
 * ══════════════════════════════════════════════════════════════════════════
 * The principle (sizes as a % of a 390×844 reference, exactly ONE flex gap)
 * assumes a screen with a fixed height: the flex gap only means anything if
 * there is a known amount of space for it to distribute. A ScrollView has no
 * such height — its content defines it — so dropping Home's composition
 * straight into one would collapse the gap to nothing and leave the careful
 * part of the design stacked at the top.
 *
 * So the principle is not abandoned, it is RE-SCOPED: it now governs a PANE
 * of known height rather than the screen. This hook measures that height from
 * the real viewport instead of assuming it, which also means the composition
 * is correct on every device rather than only on the reference one.
 *
 *   pane = window height − top safe-area inset − tab bar − seam peek
 *
 * `minHeight`, not `height`: at large Dynamic Type the today content may need
 * more than a screenful, and it must be allowed to grow and scroll rather
 * than clip. Below the pane's own height the flex gap distributes the
 * remainder exactly as before; above it the gap collapses and the page
 * scrolls. Home did not scroll at all before this, so that is a repair as
 * well as a consequence.
 */
import { useContext } from 'react';
import { useWindowDimensions } from 'react-native';
import { BottomTabBarHeightContext } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { hp } from '../../utils/proportions';

/**
 * How much of the next section is left showing below the fold.
 *
 * This is the scroll affordance, and it is a layout constant rather than a
 * decoration: the seam's rule and its label land inside this strip, so a user
 * who never scrolls still SEES that a titled section begins here. Enough for
 * the hairline and the eyebrow, with the caption below it cut off — a cut
 * line is a stronger "there is more" signal than a complete one.
 */
export const SEAM_PEEK = hp(44);

/**
 * A guard against a pane of zero or negative height in a pathological window
 * — split view, a very short simulator, an unusually tall tab bar.
 *
 * ABSOLUTE points, deliberately, not hp(): a proportional floor grows on tall
 * devices, where it could exceed the real available height, force the pane
 * past the viewport and push the seam off screen — losing the affordance on
 * exactly the devices with the most room for it. At 360 this never binds on a
 * real phone; it only stops the arithmetic going negative.
 */
export const MIN_PANE_HEIGHT = 360;

/**
 * The arithmetic, as a pure function so it can be tested against real
 * constants rather than re-stated in a test that could drift from it.
 */
export function firstPaneHeight(viewport: {
  windowHeight: number;
  topInset: number;
  tabBarHeight: number;
}): number {
  // The tab bar already covers the bottom inset, so it is not subtracted
  // twice. Screen applies the top inset, so the pane starts below it.
  const available =
    viewport.windowHeight -
    viewport.topInset -
    viewport.tabBarHeight -
    SEAM_PEEK;

  return Math.max(MIN_PANE_HEIGHT, available);
}

export function useFirstPaneHeight(): number {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  /**
   * Undefined outside a bottom-tab navigator, which is how this screen is
   * rendered in focused tests. `useBottomTabBarHeight()` would throw there;
   * reading the context directly degrades to "no tab bar", which is true.
   */
  const tabBarHeight = useContext(BottomTabBarHeightContext) ?? 0;

  return firstPaneHeight({
    windowHeight: height,
    topInset: insets.top,
    tabBarHeight,
  });
}

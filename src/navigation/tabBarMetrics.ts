/**
 * Where the floating tab bar is, for everything that has to stay out from
 * under it.
 *
 * Absolute points, not wp()/hp(): a thumb and a home indicator are the same
 * size on every phone.
 */
import { useContext } from 'react';
import { BottomTabBarHeightContext } from '@react-navigation/bottom-tabs';

export const TAB_BAR = {
  height: 46,
  /** From each side of the screen. */
  inset: 16,
  /**
   * From the bottom EDGE of the screen, not from the safe area. The home
   * indicator's own top edge is 13pt up, so the bar clears it by 3.
   */
  lift: 16,
  /** Between the active tab's pill and the edge of its cell, on every side. */
  activeInset: 4,
  /** Between that pill's ends and the longest label. */
  activePadding: 4,
} as const;

/**
 * How much of the bottom of the screen the bar takes, including the gap under
 * it. Zero outside the tab navigator, which is how a screen is rendered in a
 * focused test and is also true.
 */
export function useTabBarClearance(): number {
  const height = useContext(BottomTabBarHeightContext);
  return height === undefined ? 0 : height + TAB_BAR.lift;
}

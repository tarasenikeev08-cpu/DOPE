/**
 * Where the floating tab bar and the mini-player above it are, for everything
 * that has to stay out from under them.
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

/** Between the mini-player and the tab bar under it. */
const MINI_PLAYER_GAP = 8;

export const MINI_PLAYER = {
  height: 56,
  inset: TAB_BAR.inset,
  /** From the bottom edge of the screen. */
  bottom: TAB_BAR.lift + TAB_BAR.height + MINI_PLAYER_GAP,
} as const;

/**
 * How much of the bottom of the screen the two take, including the gap under
 * the bar. Zero outside the tab navigator, which is how a screen is rendered in a
 * focused test and is also true.
 */
export function useTabBarClearance(): number {
  const height = useContext(BottomTabBarHeightContext);
  return height === undefined
    ? 0
    : TAB_BAR.lift + height + MINI_PLAYER_GAP + MINI_PLAYER.height;
}

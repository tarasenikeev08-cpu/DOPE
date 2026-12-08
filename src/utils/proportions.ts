/**
 * DOPE — Proportions (carried over from Ember).
 *
 * THE PRINCIPLE: express layout sizes as a fraction of a 390×844 reference
 * screen, then scale to the real device. This keeps proportions consistent
 * across phone sizes and — paired with ONE flex gap per screen — fixes the
 * "top-heavy" look where everything bunches near the top.
 *
 * Usage:
 *   wp(20)   → 20px-at-390 scaled to this device's width (e.g. a gutter)
 *   hp(120)  → 120px-at-844 scaled to this device's height (e.g. a hero block)
 *   wpct(50) → 50% of the real screen width
 *
 * Prefer the `useProportions()` hook inside components so values update on
 * rotation / split view. The bare functions read Dimensions once at import and
 * are fine for portrait-only layout constants.
 *
 * ONE-FLEX-GAP RULE: a screen pins a header region at the top and (optionally)
 * a footer region at the bottom, with exactly ONE `{ flex: 1 }` spacer between
 * them. Avoid scattering many vertical margins — let the single gap distribute
 * the leftover space. The <Screen> + <Placeholder> components demonstrate this.
 */
import { Dimensions, useWindowDimensions } from 'react-native';

export const REFERENCE_WIDTH = 390;
export const REFERENCE_HEIGHT = 844;

const scaleW = (designPx: number, screenWidth: number) =>
  (designPx / REFERENCE_WIDTH) * screenWidth;

const scaleH = (designPx: number, screenHeight: number) =>
  (designPx / REFERENCE_HEIGHT) * screenHeight;

const initial = Dimensions.get('window');

/** Width-proportional size: `designPx` measured on a 390-wide screen. */
export const wp = (designPx: number) => scaleW(designPx, initial.width);

/** Height-proportional size: `designPx` measured on an 844-tall screen. */
export const hp = (designPx: number) => scaleH(designPx, initial.height);

/**
 * The minimum size of anything you tap: 44pt, per WCAG 2.5.5 and Apple's HIG.
 *
 * It is an ABSOLUTE floor, not a proportional one. A finger is the same size on
 * every phone, so a target that scales with the screen is the one thing in this
 * file that must not: `hp(44)` is 34.8pt on a 667-tall iPhone SE and 42.3pt on
 * an 812-tall mini, both of which miss the minimum.
 */
export const MIN_TOUCH_TARGET = 44;

/**
 * Height for something tappable: proportional, but never below the 44pt floor.
 * Use in place of `hp()` for any minHeight/height on a Pressable.
 */
export const touchHeight = (designPx: number) =>
  Math.max(MIN_TOUCH_TARGET, hp(designPx));

/** Width for something tappable. Same floor, applied across. */
export const touchWidth = (designPx: number) =>
  Math.max(MIN_TOUCH_TARGET, wp(designPx));

/** Raw percentage of the real screen width. */
export const wpct = (percent: number) => (percent / 100) * initial.width;

/** Raw percentage of the real screen height. */
export const hpct = (percent: number) => (percent / 100) * initial.height;

/** Reactive variants — recompute on dimension changes (rotation, split view). */
export function useProportions() {
  const { width, height } = useWindowDimensions();
  return {
    width,
    height,
    wp: (designPx: number) => scaleW(designPx, width),
    hp: (designPx: number) => scaleH(designPx, height),
    wpct: (percent: number) => (percent / 100) * width,
    hpct: (percent: number) => (percent / 100) * height,
    touchHeight: (designPx: number) =>
      Math.max(MIN_TOUCH_TARGET, scaleH(designPx, height)),
    touchWidth: (designPx: number) =>
      Math.max(MIN_TOUCH_TARGET, scaleW(designPx, width)),
  };
}

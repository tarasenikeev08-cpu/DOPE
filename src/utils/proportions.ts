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
  };
}

/**
 * ScreenTexture — the grain overlay and the vertical value fall-off.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * WHAT THIS COSTS, AND WHY IT DOES NOT COST SCROLL PERFORMANCE
 * ══════════════════════════════════════════════════════════════════════════
 * Both layers are STATIC IMAGES MOUNTED AS SIBLINGS OF THE SCROLLVIEW, not as
 * children of it. That is the whole performance answer:
 *
 *   - They are outside the scrolling subtree, so scrolling never relayouts,
 *     reclips or recomposites them. On iOS they are two CALayers the
 *     compositor hands straight to the GPU, untouched frame to frame.
 *   - `pointerEvents="none"` keeps them out of hit testing, so no touch has to
 *     walk through them.
 *   - Neither animates. No driver, no per-frame JS, nothing on the shadow
 *     thread.
 *   - The grain is a 128x128 tile repeated by the image view rather than a
 *     full-screen bitmap, so it costs about 47KB of memory, once.
 *
 * A grain built the other way — an SVG filter, a shader, or a noise layer
 * inside the ScrollView — would be re-rasterised as content moves under it,
 * and that one genuinely does jank. This does not.
 *
 * NO NEW PODS. The fall-off is a pre-rendered PNG with a vertical alpha ramp
 * rather than react-native-linear-gradient, which would mean a pod install for
 * one static image that never changes.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * THE FALL-OFF SITS AT THE TOP OF THE VIEWPORT, NOT ON THE HERO
 * ══════════════════════════════════════════════════════════════════════════
 * Being outside the ScrollView, it cannot travel with the numeral. It is
 * anchored to the top of the screen, which is where the hero is on first
 * paint — so it reads as intended there, and as a steady gradation at the top
 * of the screen once you scroll past it, rather than as a shadow stuck to a
 * number. Attaching it to the hero would mean putting it inside the scrolling
 * subtree and giving up the guarantee above.
 */
import React from 'react';
import { Image, StyleSheet, View } from 'react-native';

/** 2–3% as specified. 0.025 measured as tooth without reading as dirt. */
const GRAIN_OPACITY = 0.025;

/** How far down the screen the fall-off reaches. */
const FALLOFF_HEIGHT = '46%' as const;

/** The fall-off behind the hero. Mount it BEFORE the content, so it sits under. */
export function ScreenFalloff() {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Image
        source={require('../../assets/texture/hero-falloff.png')}
        style={[styles.falloff, { height: FALLOFF_HEIGHT }]}
        resizeMode="stretch"
        fadeDuration={0}
      />
    </View>
  );
}

/** The grain. Mount it AFTER the content: it is a texture on everything. */
export function ScreenGrain() {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Image
        source={require('../../assets/texture/grain.png')}
        style={[StyleSheet.absoluteFill, { opacity: GRAIN_OPACITY }]}
        resizeMode="repeat"
        fadeDuration={0}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  falloff: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    width: undefined,
  },
});

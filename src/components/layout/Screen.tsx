/**
 * Screen — base layout wrapper for every screen.
 *
 * Owns: dark background, safe-area insets, the horizontal gutter
 * (proportional to the 390-wide reference), and the grain overlay. Screens
 * place their content inside and use ONE `{ flex: 1 }` spacer to distribute
 * vertical space.
 *
 * The texture layers mount OUTSIDE any scrolling subtree — the fall-off below
 * the content, the grain above it — so scrolling never touches them. See
 * ScreenTexture for why that is the whole performance story.
 */
import React from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import { SafeAreaView, Edge } from 'react-native-safe-area-context';
import { colors } from '../../theme';
import { wp } from '../../utils/proportions';
import { ScreenFalloff, ScreenGrain } from './ScreenTexture';

type ScreenProps = {
  children: React.ReactNode;
  /** Which safe-area edges to pad. Defaults to all. */
  edges?: readonly Edge[];
  /** Remove the horizontal gutter (for full-bleed content). */
  noGutter?: boolean;
  /** Add the vertical value fall-off behind the hero. Home only. */
  falloff?: boolean;
  style?: ViewStyle;
};

const GUTTER = wp(20); // ~5% of a 390-wide screen

export function Screen({
  children,
  edges = ['top', 'left', 'right', 'bottom'],
  noGutter = false,
  falloff = false,
  style,
}: ScreenProps) {
  return (
    <SafeAreaView style={styles.safe} edges={edges}>
      {falloff ? <ScreenFalloff /> : null}
      <View style={[styles.body, !noGutter && styles.gutter, style]}>
        {children}
      </View>
      <ScreenGrain />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.background,
  },
  body: {
    flex: 1,
  },
  gutter: {
    paddingHorizontal: GUTTER,
  },
});

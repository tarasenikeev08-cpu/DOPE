/**
 * Screen — base layout wrapper for every screen.
 *
 * Owns: dark background, safe-area insets, and the horizontal gutter
 * (proportional to the 390-wide reference). Screens place their content inside
 * and use ONE `{ flex: 1 }` spacer to distribute vertical space.
 */
import React from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import { SafeAreaView, Edge } from 'react-native-safe-area-context';
import { colors } from '../../theme';
import { wp } from '../../utils/proportions';

type ScreenProps = {
  children: React.ReactNode;
  /** Which safe-area edges to pad. Defaults to all. */
  edges?: readonly Edge[];
  /** Remove the horizontal gutter (for full-bleed content). */
  noGutter?: boolean;
  style?: ViewStyle;
};

const GUTTER = wp(20); // ~5% of a 390-wide screen

export function Screen({
  children,
  edges = ['top', 'left', 'right', 'bottom'],
  noGutter = false,
  style,
}: ScreenProps) {
  return (
    <SafeAreaView style={styles.safe} edges={edges}>
      <View style={[styles.body, !noGutter && styles.gutter, style]}>
        {children}
      </View>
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

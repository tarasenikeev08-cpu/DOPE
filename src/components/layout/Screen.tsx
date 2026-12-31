/**
 * Screen — base layout wrapper for every screen.
 *
 * Owns: true black, safe-area insets, the horizontal gutter, and which section
 * the screen belongs to. Everything inside reads its hue from that, so a screen
 * names its section once and hardcodes no colour.
 *
 * The gutter is 16, the same as the floating tab bar's inset, so the cards and
 * the bar share their edges.
 *
 * Screens place their content inside and use ONE `{ flex: 1 }` spacer to
 * distribute vertical space.
 */
import React from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import { SafeAreaView, Edge } from 'react-native-safe-area-context';
import {
  SectionProvider,
  colors,
  spacing,
  type SectionName,
} from '../../theme';
import { wp } from '../../utils/proportions';

type ScreenProps = {
  children: React.ReactNode;
  /** Whose hue this screen wears. Settings and setup screens are neutral. */
  section?: SectionName;
  /** Which safe-area edges to pad. Defaults to all. */
  edges?: readonly Edge[];
  /** Remove the horizontal gutter (for full-bleed content). */
  noGutter?: boolean;
  style?: ViewStyle;
};

const GUTTER = wp(spacing.md);

export function Screen({
  children,
  section = 'neutral',
  edges = ['top', 'left', 'right', 'bottom'],
  noGutter = false,
  style,
}: ScreenProps) {
  return (
    <SectionProvider section={section}>
      <SafeAreaView style={styles.safe} edges={edges}>
        <View style={[styles.body, !noGutter && styles.gutter, style]}>
          {children}
        </View>
      </SafeAreaView>
    </SectionProvider>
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

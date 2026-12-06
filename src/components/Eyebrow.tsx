/**
 * Eyebrow — the small uppercase, wide-tracked label above a value.
 *
 * Carries the hierarchy so the thing underneath can be the only loud element
 * in its region. Used by every Home section, which is what makes them read as
 * one system rather than four cards.
 */
import React from 'react';
import { StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native';
import { colors, typography } from '../theme';
import { wp } from '../utils/proportions';

type EyebrowProps = {
  children: string;
  /** Tints the label — used when the label itself carries status meaning. */
  color?: string;
  style?: StyleProp<TextStyle>;
};

export function Eyebrow({ children, color, style }: EyebrowProps) {
  return (
    <Text style={[styles.eyebrow, color ? { color } : null, style]}>
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  eyebrow: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    fontWeight: typography.fontWeight.semibold,
    letterSpacing: typography.letterSpacing.wide,
    // Uppercased in STYLE, not by transforming the string: the accessible name
    // stays sentence case, so screen readers read "Focus score" rather than
    // risking letter-by-letter spelling of an all-caps token.
    textTransform: 'uppercase',
  },
});

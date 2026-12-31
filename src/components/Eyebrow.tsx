/**
 * Eyebrow — the small half of the app's one type pairing: a tracked-out
 * uppercase label beside or above the value it names.
 *
 * Neutral grey on every screen. The value next to it is what you came to read,
 * and the section's hue is kept for controls and marks.
 */
import React from 'react';
import { StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native';
import { colors, typography } from '../theme';
import { wp } from '../utils/proportions';

type EyebrowProps = {
  children: string;
  /** For a state colour, or a quiet text button. */
  color?: string;
  /**
   * Marks this eyebrow as a real heading, so screen-reader heading navigation
   * can reach it. Set it when the eyebrow names a GROUP of content below it,
   * not when it merely labels the one value beside it.
   */
  asHeading?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<TextStyle>;
};

export function Eyebrow({
  children,
  color = colors.textLabel,
  asHeading = false,
  accessibilityLabel,
  style,
}: EyebrowProps) {
  return (
    <Text
      style={[styles.eyebrow, { color }, style]}
      accessibilityRole={asHeading ? 'header' : undefined}
      accessibilityLabel={accessibilityLabel}
    >
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  eyebrow: {
    fontSize: wp(typography.fontSize.eyebrow),
    fontWeight: typography.fontWeight.medium,
    letterSpacing: typography.letterSpacing.eyebrow,
    // Uppercased in STYLE, not by transforming the string: the accessible name
    // stays sentence case, so screen readers read "Focus score" rather than
    // risking letter-by-letter spelling of an all-caps token.
    textTransform: 'uppercase',
  },
});

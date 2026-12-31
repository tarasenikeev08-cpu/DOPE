/**
 * Eyebrow — the small half of the app's one type pairing: a 10px tracked-out
 * uppercase label, above the numeral or the group it names.
 *
 * It wears the section's hue, which is how a screen says where it is without
 * colouring anything you have to read.
 */
import React from 'react';
import { StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native';
import { typography, useSection } from '../theme';
import { wp } from '../utils/proportions';

type EyebrowProps = {
  children: string;
  /** Overrides the section hue — for a state colour, or a quiet text button. */
  color?: string;
  /**
   * Marks this eyebrow as a real heading, so screen-reader heading navigation
   * can reach it. Set it when the eyebrow names a GROUP of content below it,
   * not when it merely labels the one value beside it.
   */
  asHeading?: boolean;
  style?: StyleProp<TextStyle>;
};

export function Eyebrow({
  children,
  color,
  asHeading = false,
  style,
}: EyebrowProps) {
  const section = useSection();
  return (
    <Text
      style={[styles.eyebrow, { color: color ?? section.ink }, style]}
      accessibilityRole={asHeading ? 'header' : undefined}
    >
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  eyebrow: {
    fontSize: wp(typography.fontSize.eyebrow),
    fontWeight: typography.fontWeight.semibold,
    letterSpacing: typography.letterSpacing.eyebrow,
    // Uppercased in STYLE, not by transforming the string: the accessible name
    // stays sentence case, so screen readers read "Focus score" rather than
    // risking letter-by-letter spelling of an all-caps token.
    textTransform: 'uppercase',
  },
});

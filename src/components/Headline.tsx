/**
 * Headline — the number a screen opens with, and its label on the same
 * baseline: `74 AVG`, `2 of 5 KEPT`.
 *
 * The other form of the pairing in `Stat`, for a number that stands on the
 * screen itself rather than in a card.
 */
import React from 'react';
import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { colors, spacing, typography } from '../theme';
import { wp } from '../utils/proportions';
import { Eyebrow } from './Eyebrow';

const NUMERAL = {
  lg: typography.fontSize.numeralLg,
  md: typography.fontSize.numeralMd,
} as const;

type HeadlineProps = {
  value: string;
  label: string;
  size?: keyof typeof NUMERAL;
  /** A state colour. It covers the label too, so the two stay one thing. */
  color?: string;
  /** Reads the pair as one element. */
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

export function Headline({
  value,
  label,
  size = 'md',
  color,
  accessibilityLabel,
  style,
}: HeadlineProps) {
  return (
    <View
      accessible={accessibilityLabel !== undefined}
      accessibilityLabel={accessibilityLabel}
      style={[styles.row, style]}
    >
      <Text
        style={[
          styles.value,
          { fontSize: wp(NUMERAL[size]) },
          color ? { color } : null,
        ]}
        maxFontSizeMultiplier={1.6}
      >
        {value}
      </Text>
      <Eyebrow color={color}>{label}</Eyebrow>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    columnGap: wp(spacing.sm),
  },
  value: {
    color: colors.textPrimary,
    fontWeight: typography.fontWeight.medium,
    letterSpacing: typography.letterSpacing.numeral,
    ...typography.tabularNums,
  },
});

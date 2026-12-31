/**
 * Stat — the app's core pairing: a label above a large numeral.
 *
 * Every number inside a card is set this way, so a number always looks like a
 * number and its label is always in the same place. `Headline` is the same pair
 * on one line, for a number that is not in a card. `unit` sits on the
 * numeral's baseline, much smaller, because it is read after it.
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
import { hp, wp } from '../utils/proportions';
import { Eyebrow } from './Eyebrow';

const NUMERAL = {
  lg: typography.fontSize.numeralLg,
  md: typography.fontSize.numeralMd,
  sm: typography.fontSize.numeralSm,
} as const;

/**
 * A numeral is already large, so it grows less than body text does. The unit is
 * inside it and shares its cap, which keeps it the smaller of the two.
 */
const NUMERAL_MAX_SCALE = { lg: 1.6, md: 1.8, sm: 2 } as const;

export type StatProps = {
  label: string;
  value: string;
  unit?: string;
  size?: keyof typeof NUMERAL;
  /** A state colour for the value. Never a section hue. */
  valueColor?: string;
  labelColor?: string;
  style?: StyleProp<ViewStyle>;
};

export function Stat({
  label,
  value,
  unit,
  size = 'sm',
  valueColor,
  labelColor,
  style,
}: StatProps) {
  return (
    <View style={[styles.group, style]}>
      <Eyebrow color={labelColor}>{label}</Eyebrow>
      <Text
        style={[
          styles.value,
          { fontSize: wp(NUMERAL[size]) },
          valueColor ? { color: valueColor } : null,
        ]}
        maxFontSizeMultiplier={NUMERAL_MAX_SCALE[size]}
      >
        {value}
        {unit ? <Text style={styles.unit}>{` ${unit}`}</Text> : null}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    gap: hp(spacing.xs),
  },
  value: {
    color: colors.textPrimary,
    fontWeight: typography.fontWeight.medium,
    letterSpacing: typography.letterSpacing.numeral,
    ...typography.tabularNums,
  },
  unit: {
    color: colors.textLabel,
    fontSize: wp(typography.fontSize.unit),
    fontWeight: typography.fontWeight.medium,
    letterSpacing: typography.letterSpacing.normal,
  },
});

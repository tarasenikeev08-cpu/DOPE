/**
 * RangeSelector — the date-range control (7 / 30 / 90 days).
 *
 * A segmented row rather than a dropdown: three options, always visible, one
 * tap to switch. Each segment clears the 44pt touch minimum.
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, typography } from '../../../theme';
import { hp, wp } from '../../../utils/proportions';
import { RANGE_OPTIONS, type StatsRangeDays } from '../statisticsViewModel';

export type RangeSelectorProps = {
  value: StatsRangeDays;
  onChange: (days: StatsRangeDays) => void;
};

export function RangeSelector({ value, onChange }: RangeSelectorProps) {
  return (
    <View
      style={styles.group}
      accessibilityRole="radiogroup"
      accessibilityLabel="Date range"
    >
      {RANGE_OPTIONS.map(option => {
        const selected = option.days === value;
        return (
          <Pressable
            key={option.days}
            onPress={() => onChange(option.days)}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityLabel={`Last ${option.label}`}
            style={({ pressed }) => [
              styles.segment,
              selected && styles.segmentSelected,
              pressed && !selected && styles.segmentPressed,
            ]}
          >
            <Text
              style={[styles.label, selected && styles.labelSelected]}
              numberOfLines={1}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    flexDirection: 'row',
    gap: wp(6),
  },
  segment: {
    flex: 1,
    minHeight: hp(44),
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  segmentSelected: {
    backgroundColor: colors.surfaceElevated,
    borderColor: colors.accent,
  },
  segmentPressed: {
    backgroundColor: colors.surfaceElevated,
  },
  label: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.label),
    fontWeight: typography.fontWeight.medium,
    ...typography.tabularNums,
  },
  labelSelected: {
    color: colors.textPrimary,
    fontWeight: typography.fontWeight.semibold,
  },
});

/**
 * RangeSelector — week, 30 or 90 days, on the right of the section's title.
 *
 * Set like the title rather than as pills: the title already says which range
 * is showing, so this only has to offer the other two. The chosen one is also
 * underlined, so it does not rest on brightness alone.
 */
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Eyebrow } from '../../../components/Eyebrow';
import {
  colors,
  radius,
  spacing,
  typography,
  useSection,
} from '../../../theme';
import { MIN_TOUCH_TARGET, wp } from '../../../utils/proportions';
import { RANGE_OPTIONS, type StatsRangeDays } from '../statisticsViewModel';

export type RangeSelectorProps = {
  value: StatsRangeDays;
  onChange: (days: StatsRangeDays) => void;
};

export function RangeSelector({ value, onChange }: RangeSelectorProps) {
  const section = useSection();
  return (
    <View
      style={styles.group}
      accessibilityRole="radiogroup"
      accessibilityLabel="Date range"
    >
      {RANGE_OPTIONS.map(({ days, title, short }) => {
        const selected = days === value;
        return (
          <Pressable
            key={days}
            onPress={() => onChange(days)}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityLabel={title}
            style={styles.option}
          >
            <View>
              <Eyebrow
                color={selected ? colors.textPrimary : colors.textMuted}
                style={styles.label}
              >
                {short}
              </Eyebrow>
              <View
                style={[
                  styles.underline,
                  selected && { backgroundColor: section.fill },
                ]}
              />
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    flexDirection: 'row',
    // The labels end on the margin, not their touch targets.
    marginHorizontal: -wp(spacing.sm),
  },
  option: {
    minWidth: MIN_TOUCH_TARGET,
    minHeight: MIN_TOUCH_TARGET,
    alignItems: 'flex-end',
    justifyContent: 'center',
    paddingHorizontal: wp(spacing.sm),
  },
  label: {
    letterSpacing: typography.letterSpacing.normal,
  },
  /** Out of the flow, so the label stays on the title's centre line. */
  underline: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: -wp(spacing.xs),
    height: wp(2),
    borderRadius: radius.pill,
  },
});

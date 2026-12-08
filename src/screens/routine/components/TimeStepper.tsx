/**
 * TimeStepper — adjust a time in quarter-hour steps.
 *
 * Steppers rather than a picker: it keeps the editor tap-first, and avoids
 * @react-native-community/datetimepicker, which is a native module and would
 * mean another pod for a control this simple.
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Eyebrow } from '../../../components/Eyebrow';
import { colors, radius, typography } from '../../../theme';
import { touchHeight, touchWidth, wp } from '../../../utils/proportions';
import { formatMinuteOfDay } from '../../../utils/formatTime';

export type TimeStepperProps = {
  label: string;
  minuteOfDay: number;
  onStep: (deltaMinutes: number) => void;
  stepMinutes: number;
};

export function TimeStepper({
  label,
  minuteOfDay,
  onStep,
  stepMinutes,
}: TimeStepperProps) {
  const time = formatMinuteOfDay(minuteOfDay);

  return (
    <View style={styles.row}>
      <Eyebrow>{label}</Eyebrow>
      <View style={styles.controls}>
        <Pressable
          onPress={() => onStep(-stepMinutes)}
          accessibilityRole="button"
          accessibilityLabel={`${label} earlier`}
          style={({ pressed }) => [styles.step, pressed && styles.stepPressed]}
        >
          <Text style={styles.stepGlyph}>−</Text>
        </Pressable>

        <Text style={styles.time} accessibilityLabel={`${label} ${time}`}>
          {time}
        </Text>

        <Pressable
          onPress={() => onStep(stepMinutes)}
          accessibilityRole="button"
          accessibilityLabel={`${label} later`}
          style={({ pressed }) => [styles.step, pressed && styles.stepPressed]}
        >
          <Text style={styles.stepGlyph}>+</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp(8),
  },
  step: {
    minWidth: touchWidth(44),
    minHeight: touchHeight(44),
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  stepPressed: {
    backgroundColor: colors.surfaceElevated,
  },
  stepGlyph: {
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.h3),
    lineHeight: wp(typography.fontSize.h3) * 1.1,
  },
  time: {
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.h3),
    fontWeight: typography.fontWeight.semibold,
    width: wp(64),
    textAlign: 'center',
    ...typography.tabularNums,
  },
});

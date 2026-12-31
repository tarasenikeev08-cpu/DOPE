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
import {
  colors,
  radius,
  spacing,
  typography,
  useSection,
} from '../../../theme';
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
  const section = useSection();
  const step = ({ pressed }: { pressed: boolean }) => [
    styles.step,
    {
      backgroundColor: pressed ? section.cardPressed : section.card,
      borderColor: section.line,
    },
  ];

  return (
    <View style={styles.row}>
      <Eyebrow>{label}</Eyebrow>
      <View style={styles.controls}>
        <Pressable
          onPress={() => onStep(-stepMinutes)}
          accessibilityRole="button"
          accessibilityLabel={`${label} earlier`}
          style={step}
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
          style={step}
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
    gap: wp(spacing.sm),
  },
  step: {
    minWidth: touchWidth(44),
    minHeight: touchHeight(44),
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  stepGlyph: {
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.h3),
    lineHeight: wp(typography.fontSize.h3) * typography.lineHeight.tight,
  },
  time: {
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.numeralSm),
    fontWeight: typography.fontWeight.semibold,
    letterSpacing: typography.letterSpacing.numeral,
    minWidth: wp(80),
    textAlign: 'center',
    ...typography.tabularNums,
  },
});

/**
 * CalibrationPill — 'Calibrating · 2 of 4', and the sheet that explains it.
 *
 * It is a button of its own rather than part of the gauge, so a screen reader
 * can reach it, and it is gone for good once the score is settled.
 */
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { Sheet, SheetText } from '../../../components/Sheet';
import { PILL_PADDING } from '../../../components/gauge';
import { colors, radius, typography } from '../../../theme';
import { CALIBRATION_DAYS } from '../../../utils/calibration';
import { countWord } from '../../../utils/dayNudge';
import { MIN_TOUCH_TARGET, wp } from '../../../utils/proportions';

const soFar = (days: number) =>
  days === 0
    ? 'There are none yet'
    : days === 1
    ? 'There is one so far'
    : `There are ${countWord(days).toLowerCase()} so far`;

export function CalibrationPill({ days }: { days: number }) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <Pressable
        testID="calibration-pill"
        onPress={() => setIsOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`Calibrating, ${days} of ${CALIBRATION_DAYS} days`}
        accessibilityHint="Explains what this means"
        // About 24pt tall on screen, 44 to touch.
        hitSlop={{ top: HIT_SLOP, bottom: HIT_SLOP }}
        style={({ pressed }) => [styles.pill, pressed && styles.pressed]}
      >
        <Text style={styles.label}>
          {`Calibrating · ${days} of ${CALIBRATION_DAYS}`}
        </Text>
      </Pressable>
      <Sheet
        visible={isOpen}
        onClose={() => setIsOpen(false)}
        title="Calibrating"
      >
        <SheetText>
          {`Your focus score gets its colour after four days of data. ${soFar(
            days,
          )}.`}
        </SheetText>
        <SheetText>
          Until then it is a first estimate, shown in grey, and it can still
          move a lot. It keeps firming up until there is a full week.
        </SheetText>
        <SheetText>
          A day counts when you check in, mark a routine block or listen to a
          focus sound. The days do not have to be in a row.
        </SheetText>
      </Sheet>
    </>
  );
}

const LABEL_HEIGHT =
  wp(typography.fontSize.caption) * typography.lineHeight.snug;
const HIT_SLOP = Math.max(
  0,
  (MIN_TOUCH_TARGET - LABEL_HEIGHT - 2 * PILL_PADDING.y) / 2,
);

const styles = StyleSheet.create({
  pill: {
    alignSelf: 'center',
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    paddingHorizontal: PILL_PADDING.x,
    paddingVertical: PILL_PADDING.y,
  },
  pressed: {
    backgroundColor: colors.track,
  },
  label: {
    color: colors.textSecondary,
    fontSize: wp(typography.fontSize.caption),
    lineHeight: LABEL_HEIGHT,
    textAlign: 'center',
    ...typography.tabularNums,
  },
});

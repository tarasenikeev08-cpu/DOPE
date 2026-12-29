/**
 * TodayRows — the four data rows under the hero.
 *
 * Routine, Focus time, Check-in, Blocking, in that order, separated by
 * hairlines and nothing else. Rows rather than cards: the score is the one
 * thing on this screen with weight, and four boxes under it compete with it.
 *
 * Every row opens the screen that changes it, so the whole row is the target.
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Eyebrow } from '../../../components/Eyebrow';
import { blockingCopy } from '../../../features/blocking/blockingStatus';
import { colors, spacing, typography } from '../../../theme';
import { MIN_TOUCH_TARGET, hp, wp } from '../../../utils/proportions';
import type { HomeViewModel } from '../homeViewModel';
import { RoutineSegments } from './RoutineSegments';

type TodayRowsProps = {
  model: Pick<HomeViewModel, 'routine' | 'quick' | 'blocker'>;
  onRoutine: () => void;
  onFocusTime: () => void;
  onCheckIn: () => void;
  onBlocking: () => void;
};

type RowProps = {
  label: string;
  value: string;
  valueColor?: string;
  /** What a screen reader says after the label, when the value is terse. */
  spokenValue?: string;
  opens: string;
  onPress: () => void;
  children?: React.ReactNode;
};

function Row({
  label,
  value,
  valueColor,
  spokenValue = value,
  opens,
  onPress,
  children,
}: RowProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${spokenValue}.`}
      accessibilityHint={`Opens ${opens}`}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
      <View style={styles.line}>
        <Eyebrow style={styles.label}>{label}</Eyebrow>
        <Text style={[styles.value, valueColor ? { color: valueColor } : null]}>
          {value}
        </Text>
      </View>
      {children}
    </Pressable>
  );
}

export function TodayRows({
  model,
  onRoutine,
  onFocusTime,
  onCheckIn,
  onBlocking,
}: TodayRowsProps) {
  const { routine, quick, blocker } = model;
  const hasRoutine = routine.state === 'ready';
  const blocking = blockingCopy(blocker.phase, blocker.isEnforcing);

  const routineNote = !hasRoutine
    ? 'Tap to set one up'
    : routine.upNextLabel
    ? `Up next · ${routine.upNextLabel}`
    : routine.unmarkedPast > 0
    ? `${routine.unmarkedPast} not marked`
    : 'Routine complete';

  return (
    <View>
      <Row
        label="Routine"
        value={
          hasRoutine ? `${routine.done} of ${routine.total}` : 'No routine yet'
        }
        spokenValue={
          hasRoutine
            ? `${routine.done} of ${routine.total} done. ${routineNote}`
            : 'No routine yet'
        }
        opens="your daily routine"
        onPress={onRoutine}
      >
        <View style={styles.segments}>
          <RoutineSegments segments={routine.segments} />
        </View>
        <Text style={styles.note} numberOfLines={2}>
          {routineNote}
        </Text>
      </Row>
      <Row
        label="Focus time"
        value={quick.soundwavesCaption}
        opens="soundwaves"
        onPress={onFocusTime}
      />
      <Row
        label="Check-in"
        value={quick.journalCaption}
        opens="the journal"
        onPress={onCheckIn}
      />
      <Row
        label="Blocking"
        value={blocking.short}
        // Terracotta is the attention hue, from a different family to ochre so
        // a state that wants looking at can never be read as a good one.
        valueColor={blocker.isEnforcing ? undefined : colors.blockingText}
        spokenValue={`${blocking.short}. ${blocking.detail}`}
        opens="blocker setup"
        onPress={onBlocking}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: MIN_TOUCH_TARGET,
    justifyContent: 'center',
    paddingVertical: hp(14),
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
  },
  rowPressed: {
    opacity: 0.6,
  },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  label: {
    flexShrink: 0,
  },
  value: {
    flexShrink: 1,
    textAlign: 'right',
    color: colors.textValue,
    fontSize: wp(typography.fontSize.value),
    fontWeight: typography.fontWeight.regular,
    ...typography.tabularNums,
  },
  segments: {
    marginTop: hp(10),
  },
  note: {
    marginTop: hp(6),
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
  },
});

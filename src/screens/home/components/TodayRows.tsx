/**
 * TodayRows — the four things you can change today, under the arc.
 *
 * Routine, Focus time, Check-in, Blocking, in that order: a label on the left,
 * its value against the right margin, a hairline above, between and below. All
 * four are the same height, and each opens the screen that changes it, so the
 * whole row is the target.
 *
 * Blocking is the one value in a state colour. Amber is global: it says the
 * same thing here as anywhere else in the app, whatever the section.
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Eyebrow } from '../../../components/Eyebrow';
import { RoutineSegments } from '../../../components/RoutineSegments';
import { blockingCopy } from '../../../features/blocking/blockingStatus';
import { colors, spacing, typography, useSection } from '../../../theme';
import { hp, touchHeight, wp } from '../../../utils/proportions';
import type { HomeViewModel } from '../homeViewModel';

type RowProps = {
  label: string;
  /** What a screen reader says after the label. */
  spoken: string;
  /** Where it goes, for the hint. */
  opens: string;
  onPress: () => void;
  children: React.ReactNode;
};

function Row({ label, spoken, opens, onPress, children }: RowProps) {
  const section = useSection();
  return (
    <Pressable
      testID="today-row"
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${spoken}.`}
      accessibilityHint={`Opens ${opens}`}
      style={({ pressed }) => [
        styles.row,
        pressed && { backgroundColor: section.cardPressed },
      ]}
    >
      <Eyebrow>{label}</Eyebrow>
      {children}
    </Pressable>
  );
}

type TodayRowsProps = {
  model: Pick<HomeViewModel, 'routine' | 'focusTime' | 'checkIn' | 'blocker'>;
  onRoutine: () => void;
  onFocusTime: () => void;
  onCheckIn: () => void;
  onBlocking: () => void;
};

export function TodayRows({
  model,
  onRoutine,
  onFocusTime,
  onCheckIn,
  onBlocking,
}: TodayRowsProps) {
  const { routine, focusTime, checkIn, blocker } = model;
  const blocking = blockingCopy(blocker.phase, blocker.isEnforcing);

  return (
    <View style={styles.rows}>
      <Row
        label="Routine"
        spoken={
          routine.state === 'ready'
            ? `${routine.done} of ${routine.total} done`
            : routine.state === 'off-today'
            ? 'Nothing scheduled today'
            : 'Not set up yet'
        }
        opens="your daily routine"
        onPress={onRoutine}
      >
        {routine.state === 'off-today' ? (
          <Text style={styles.value}>None today</Text>
        ) : (
          <RoutineSegments segments={routine.segments} compact />
        )}
      </Row>
      <Row
        label="Focus time"
        spoken={focusTime}
        opens="Sound"
        onPress={onFocusTime}
      >
        <Text style={styles.value}>{focusTime}</Text>
      </Row>
      <Row
        label="Check-in"
        spoken={checkIn}
        opens="the journal"
        onPress={onCheckIn}
      >
        <Text style={styles.value}>{checkIn}</Text>
      </Row>
      <Row
        label="Blocking"
        spoken={`${blocking.short}. ${blocking.detail}`}
        opens="blocker setup"
        onPress={onBlocking}
      >
        <Text
          style={[styles.value, blocker.isEnforcing ? null : styles.attention]}
        >
          {blocking.short}
        </Text>
      </Row>
    </View>
  );
}

const styles = StyleSheet.create({
  rows: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  row: {
    minHeight: touchHeight(64),
    flexDirection: 'row',
    // At the largest type sizes the value goes under its label.
    flexWrap: 'wrap',
    alignItems: 'center',
    alignContent: 'center',
    justifyContent: 'space-between',
    columnGap: wp(spacing.md),
    rowGap: hp(spacing.xs),
    paddingVertical: hp(spacing.xs),
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  value: {
    color: colors.textValue,
    fontSize: wp(typography.fontSize.body),
    flexShrink: 1,
    textAlign: 'right',
    ...typography.tabularNums,
  },
  attention: {
    color: colors.attentionText,
  },
});

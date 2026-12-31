/**
 * TodayCards — the four things you can change today, under the arc.
 *
 * Routine, Focus time, Check-in, Blocking, in that order. Each is a card with
 * its label above its value, and each opens the screen that changes it, so the
 * whole card is the target.
 *
 * Blocking is the one card in a state colour. Amber is global: it says the same
 * thing here as anywhere else in the app, whatever the section.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Card } from '../../../components/Card';
import { Eyebrow } from '../../../components/Eyebrow';
import { Stat } from '../../../components/Stat';
import { blockingCopy } from '../../../features/blocking/blockingStatus';
import { colors, spacing, typography } from '../../../theme';
import { useIsLargeType } from '../../../utils/largeType';
import { hp, wp } from '../../../utils/proportions';
import type { HomeViewModel } from '../homeViewModel';
import { RoutineSegments } from '../../../components/RoutineSegments';

type TodayCardsProps = {
  model: Pick<HomeViewModel, 'routine' | 'quick' | 'blocker'>;
  onRoutine: () => void;
  onFocusTime: () => void;
  onCheckIn: () => void;
  onBlocking: () => void;
};

/** One stop for a screen reader: the label, then the value in full. */
const spoken = (label: string, value: string, opens: string) => ({
  accessibilityLabel: `${label}. ${value}.`,
  accessibilityHint: `Opens ${opens}`,
});

export function TodayCards({
  model,
  onRoutine,
  onFocusTime,
  onCheckIn,
  onBlocking,
}: TodayCardsProps) {
  const { routine, quick, blocker } = model;
  const hasRoutine = routine.state === 'ready';
  const blocking = blockingCopy(blocker.phase, blocker.isEnforcing);
  const stacked = useIsLargeType();

  const routineNote = !hasRoutine
    ? 'Tap to set one up'
    : routine.upNextLabel
    ? `Up next · ${routine.upNextLabel}`
    : routine.unmarkedPast > 0
    ? `${routine.unmarkedPast} not marked`
    : 'Routine complete';

  return (
    <View style={styles.stack}>
      <Card
        onPress={onRoutine}
        {...spoken(
          'Routine',
          hasRoutine
            ? `${routine.done} of ${routine.total} done. ${routineNote}`
            : 'No routine yet',
          'your daily routine',
        )}
      >
        <View style={styles.routineHead}>
          {hasRoutine ? (
            <Stat
              label="Routine"
              value={String(routine.done)}
              unit={`of ${routine.total}`}
              size="md"
            />
          ) : (
            <Stat label="Routine" value="No routine yet" />
          )}
          <Text style={styles.note} numberOfLines={2}>
            {routineNote}
          </Text>
        </View>
        <View style={styles.segments}>
          <RoutineSegments segments={routine.segments} />
        </View>
      </Card>

      <View style={[styles.pair, stacked && styles.pairStacked]}>
        <Card
          onPress={onFocusTime}
          style={stacked ? undefined : styles.half}
          {...spoken('Focus time', quick.soundwavesCaption, 'soundwaves')}
        >
          <Stat label="Focus time" {...quick.focusTime} />
        </Card>
        <Card
          onPress={onCheckIn}
          style={stacked ? undefined : styles.half}
          {...spoken('Check-in', quick.journalCaption, 'the journal')}
        >
          <Stat label="Check-in" value={quick.journalValue} />
        </Card>
      </View>

      <Card
        onPress={onBlocking}
        style={styles.blocking}
        {...spoken(
          'Blocking',
          `${blocking.short}. ${blocking.detail}`,
          'blocker setup',
        )}
      >
        <Eyebrow color={blocker.isEnforcing ? undefined : colors.attentionText}>
          Blocking
        </Eyebrow>
        <Text
          style={[
            styles.blockingValue,
            blocker.isEnforcing ? null : styles.attention,
          ]}
        >
          {blocking.short}
        </Text>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: spacing.sm,
  },
  routineHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    columnGap: wp(spacing.md),
    rowGap: hp(spacing.xs),
  },
  note: {
    flexShrink: 1,
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    // Sits on the numeral's baseline rather than under its line box.
    paddingBottom: hp(spacing.xs),
  },
  segments: {
    marginTop: hp(spacing.sm),
  },
  pair: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  pairStacked: {
    flexDirection: 'column',
  },
  half: {
    flex: 1,
  },
  blocking: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: wp(spacing.md),
    rowGap: hp(spacing.xs),
  },
  blockingValue: {
    color: colors.textValue,
    fontSize: wp(typography.fontSize.body),
    fontWeight: typography.fontWeight.semibold,
  },
  attention: {
    color: colors.attentionText,
  },
});

/**
 * TodayTiles — the things you can change today, under the arc.
 *
 * Routine across the full width, then Focus time and Check-in side by side. Each
 * opens the screen that changes it, so the whole tile is the target.
 *
 * A tile with nothing in it yet asks for something instead of showing a zero.
 *
 * Blocking is only here once the app can block: until then there is nothing to
 * say about it. See features/blocking/blockingStatus.ts.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Card } from '../../../components/Card';
import { Eyebrow } from '../../../components/Eyebrow';
import { RoutineSegments } from '../../../components/RoutineSegments';
import { Stat } from '../../../components/Stat';
import {
  blockingCopy,
  canEnforce,
} from '../../../features/blocking/blockingStatus';
import { colors, spacing, typography } from '../../../theme';
import { useIsLargeType } from '../../../utils/largeType';
import { hp, touchHeight, wp } from '../../../utils/proportions';
import type { HomeViewModel } from '../homeViewModel';

/** The arrow keeps the last word with it, so it never starts a line alone. */
const START_FOCUS = 'Start your first focus session\u00A0→';
const LOG_CHECK_IN = 'Log today’s check-in\u00A0→';

const opening = (label: string, spoken: string, opens: string) => ({
  testID: 'today-tile',
  accessibilityLabel: `${label}. ${spoken}.`,
  accessibilityHint: `Opens ${opens}`,
});

type TodayTilesProps = {
  model: Pick<
    HomeViewModel,
    'routine' | 'focusTime' | 'hasCheckIn' | 'blocker'
  >;
  onRoutine: () => void;
  onFocusTime: () => void;
  onCheckIn: () => void;
  onBlocking: () => void;
};

export function TodayTiles({
  model,
  onRoutine,
  onFocusTime,
  onCheckIn,
  onBlocking,
}: TodayTilesProps) {
  const { routine, focusTime, hasCheckIn, blocker } = model;
  const blocking = blockingCopy(blocker.phase, blocker.isEnforcing);
  // At the accessibility sizes half a screen is two words wide.
  const isStacked = useIsLargeType();

  return (
    <View style={styles.tiles}>
      <Card
        onPress={onRoutine}
        style={styles.row}
        {...opening(
          'Routine',
          routine.state === 'ready'
            ? `${routine.done} of ${routine.total} done`
            : routine.state === 'off-today'
            ? 'Nothing scheduled today'
            : 'Not set up yet',
          'your daily routine',
        )}
      >
        <Eyebrow>Routine</Eyebrow>
        {routine.state === 'off-today' ? (
          <Text style={styles.value}>None today</Text>
        ) : (
          <RoutineSegments
            segments={routine.segments}
            compact
            color={colors.textValue}
          />
        )}
      </Card>

      <View style={[styles.pair, isStacked && styles.pairStacked]}>
        <Card
          onPress={onFocusTime}
          style={[styles.tile, !isStacked && styles.half]}
          {...opening(
            'Focus time',
            focusTime ?? 'None yet today. Start your first focus session',
            'Sound',
          )}
        >
          {focusTime === null ? (
            <Text style={styles.prompt}>{START_FOCUS}</Text>
          ) : (
            <Stat label="Focus time" value={focusTime} />
          )}
        </Card>
        <Card
          onPress={onCheckIn}
          style={[styles.tile, !isStacked && styles.half]}
          {...opening(
            'Check-in',
            hasCheckIn ? 'Logged' : 'Not yet today. Log today’s check-in',
            'the journal',
          )}
        >
          {hasCheckIn ? (
            <Stat label="Check-in" value="Logged" />
          ) : (
            <Text style={styles.prompt}>{LOG_CHECK_IN}</Text>
          )}
        </Card>
      </View>

      {canEnforce(blocker.phase) ? (
        <Card
          onPress={onBlocking}
          style={styles.row}
          {...opening(
            'Blocking',
            `${blocking.short}. ${blocking.detail}`,
            'blocker setup',
          )}
        >
          <Eyebrow>Blocking</Eyebrow>
          <Text style={styles.value}>{blocking.short}</Text>
        </Card>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tiles: {
    gap: wp(spacing.tile),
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
    paddingHorizontal: wp(spacing.md),
    paddingVertical: hp(spacing.sm),
  },
  pair: {
    flexDirection: 'row',
    gap: wp(spacing.tile),
  },
  pairStacked: {
    flexDirection: 'column',
  },
  tile: {
    minHeight: hp(88),
    justifyContent: 'center',
    padding: wp(spacing.md),
  },
  half: {
    flex: 1,
  },
  prompt: {
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.body),
    lineHeight: wp(typography.fontSize.body) * typography.lineHeight.snug,
    fontWeight: typography.fontWeight.medium,
  },
  value: {
    color: colors.textValue,
    fontSize: wp(typography.fontSize.body),
    flexShrink: 1,
    textAlign: 'right',
    ...typography.tabularNums,
  },
});

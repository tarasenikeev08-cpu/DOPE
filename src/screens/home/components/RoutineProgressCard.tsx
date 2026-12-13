/**
 * RoutineProgressCard — today's routine at a glance.
 *
 * Segmented rather than a continuous bar: the routine IS discrete blocks, so
 * one segment per block tells the truth about how much is done and lets the
 * in-progress block be shown as its own state. Reads in well under a second.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Card } from '../../../components/Card';
import { Eyebrow } from '../../../components/Eyebrow';
import { colors, radius, typography } from '../../../theme';
import { hp, wp } from '../../../utils/proportions';
import type {
  HomeRoutineProgress,
  RoutineSegmentStatus,
} from '../homeViewModel';

// Every state clears the 3:1 non-text contrast floor against the card surface.
// `active` was accentPressed (2.62:1) and skipped/missed were borderStrong
// (1.75:1); pending was barely visible at 1.13:1, which made "1 of 4"
// unreadable from the bar alone.
const SEGMENT_COLOR: Record<RoutineSegmentStatus, string> = {
  done: colors.progressFill,
  active: colors.accentBright, // in progress — brighter than done reads as "live"
  pending: colors.progressTrack,
  skipped: colors.progressTrackRecorded,
  missed: colors.progressTrackRecorded,
};

/**
 * A SECOND CHANNEL, because colour alone was not enough.
 *
 * Measured in greyscale, `done` (#4C7BE8) and `skipped` (#868D99) sit at
 * 1.18:1 — indistinguishable to anyone who cannot separate the hues, which
 * is the one comparison this bar exists to make. Height now carries the
 * meaning as well as colour:
 *
 *   done, active   full-height solid  — it happened
 *   pending        full-height hollow — not yet; outlined, not filled
 *   skipped/missed a thin rule        — recorded, did not happen
 *
 * Three silhouettes, legible with no colour vision at all.
 */
export const SEGMENT_SHAPE: Record<
  RoutineSegmentStatus,
  'solid' | 'hollow' | 'thin'
> = {
  done: 'solid',
  active: 'solid',
  pending: 'hollow',
  skipped: 'thin',
  missed: 'thin',
};

type RoutineProgressCardProps = {
  routine: HomeRoutineProgress;
  onPress: () => void;
};

export function RoutineProgressCard({
  routine,
  onPress,
}: RoutineProgressCardProps) {
  const { state, done, total, segments, upNextLabel } = routine;
  const hasRoutine = state === 'ready';

  return (
    <Card
      onPress={onPress}
      accessibilityLabel={
        hasRoutine
          ? `Today's routine, ${done} of ${total} done. Open daily routine.`
          : 'No routine set up yet. Open daily routine.'
      }
    >
      <View style={styles.topRow}>
        <Eyebrow>Today&rsquo;s routine</Eyebrow>
        <Text style={styles.count}>
          {hasRoutine ? (
            <>
              <Text style={styles.countValue}>{String(done)}</Text>
              {` / ${total}`}
            </>
          ) : (
            '—'
          )}
        </Text>
      </View>

      <View style={styles.segments}>
        {hasRoutine ? (
          segments.map(segment => (
            <View key={segment.id} style={styles.segmentSlot}>
              <View
                style={[
                  styles.segment,
                  SEGMENT_SHAPE[segment.status] === 'thin' &&
                    styles.segmentThin,
                  SEGMENT_SHAPE[segment.status] === 'hollow'
                    ? {
                        backgroundColor: colors.transparent,
                        borderColor: SEGMENT_COLOR[segment.status],
                      }
                    : { backgroundColor: SEGMENT_COLOR[segment.status] },
                ]}
              />
            </View>
          ))
        ) : (
          // One empty track, so the card keeps its height instead of
          // collapsing when there is nothing to show.
          <View style={styles.segmentSlot}>
            <View style={[styles.segment, styles.segmentEmpty]} />
          </View>
        )}
      </View>

      <Text style={styles.foot} numberOfLines={1}>
        {!hasRoutine
          ? 'No routine yet — tap to set one up'
          : upNextLabel
          ? `Up next · ${upNextLabel}`
          : 'Routine complete'}
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  count: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.caption),
    ...typography.tabularNums,
  },
  countValue: {
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.label),
    fontWeight: typography.fontWeight.semibold,
  },
  segments: {
    flexDirection: 'row',
    gap: wp(5),
    marginTop: hp(12),
  },
  /** Fixed-height row so a thin segment does not shift its neighbours. */
  segmentSlot: {
    flex: 1,
    height: hp(6),
    justifyContent: 'center',
  },
  segment: {
    height: hp(6),
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.transparent,
    backgroundColor: colors.progressTrack,
  },
  segmentThin: {
    height: hp(2),
  },
  segmentEmpty: {
    backgroundColor: colors.transparent,
    borderColor: colors.progressTrack,
  },
  foot: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    marginTop: hp(10),
  },
});

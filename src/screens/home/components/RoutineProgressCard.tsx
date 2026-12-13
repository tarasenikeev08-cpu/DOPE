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

// Every state clears the 3:1 non-text contrast floor against the base.
// `pending` was #3A3632 in the spec, which measured 1.56:1 — the user could
// not see how many blocks were left, which is the one thing this bar is for.
// Lifted to #676058 (3.02:1), keeping the hue.
const SEGMENT_COLOR: Record<RoutineSegmentStatus, string> = {
  done: colors.progressFill, // ochre
  active: colors.progressFill, // ochre — see SEGMENT_SHAPE for what sets it apart
  pending: colors.progressTrack,
  skipped: colors.progressTrackRecorded,
  missed: colors.progressTrackRecorded,
};

/**
 * FOUR SILHOUETTES, READABLE WITH NO COLOUR VISION AT ALL.
 *
 * Shape is the primary signal and hue is reinforcement, never the reverse.
 * `done` and `active` used to differ only in brightness — ochre against a
 * brighter ochre — which is exactly the colour-only signal the rest of this
 * bar was fixed to avoid, and it failed for the state a user most needs to
 * find: where am I now.
 *
 *   done            full-height solid              — it happened
 *   active          full-height solid + underline  — it is happening now
 *   pending         full-height hollow             — not yet; outlined
 *   skipped/missed  a thin rule                    — recorded, did not happen
 *
 * The underline is the same idiom the sparkline and the trend chart use to
 * mark today: position, not hue. One mark means one thing across the app.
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

/** Which state carries the "you are here" underline. */
export const SEGMENT_MARKED: Record<RoutineSegmentStatus, boolean> = {
  done: false,
  active: true,
  pending: false,
  skipped: false,
  missed: false,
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
              {SEGMENT_MARKED[segment.status] ? (
                <View style={styles.segmentMark} />
              ) : null}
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
  /**
   * Fixed-height row so a thin segment does not shift its neighbours, with
   * room beneath for the active underline so marked and unmarked slots align.
   */
  segmentSlot: {
    flex: 1,
    height: hp(12),
    justifyContent: 'flex-start',
    paddingTop: hp(3),
  },
  /** "You are here." Same mark the sparkline uses for today. */
  segmentMark: {
    height: hp(2),
    marginTop: hp(2),
    borderRadius: radius.pill,
    backgroundColor: colors.progressFill,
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
    marginTop: hp(2),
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

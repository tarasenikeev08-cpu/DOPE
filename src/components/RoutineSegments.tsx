/**
 * RoutineSegments — one mark per block of today's routine.
 *
 * Segmented rather than a continuous bar: the routine IS discrete blocks, so
 * one segment per block tells the truth about how much is done and lets the
 * in-progress block be shown as its own state.
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, radius, spacing, useSection } from '../theme';
import { hp, wp } from '../utils/proportions';
import type {
  RoutineSegmentMark,
  RoutineSegmentStatus,
} from '../utils/routineSegment';

// Every state clears the 3:1 non-text contrast floor on every section's card,
// including `pending`: how many blocks are left is the one thing this bar is for.
// `null` is the section's own hue.
const SEGMENT_COLOR: Record<RoutineSegmentStatus, string | null> = {
  done: null,
  active: null, // the same hue — see SEGMENT_SHAPE for what sets it apart
  pending: colors.progressTrack,
  skipped: colors.progressTrackRecorded,
  missed: colors.progressTrackRecorded,
};

/**
 * FOUR SILHOUETTES, READABLE WITH NO COLOUR VISION AT ALL.
 *
 * Shape is the primary signal and hue is reinforcement, never the reverse.
 * `done` and `active` are the same colour, so the underline is what finds the
 * state a user most needs: where am I now.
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

/** With no routine there is one empty track, so the row keeps its height. */
export function RoutineSegments({
  segments,
}: {
  segments: RoutineSegmentMark[];
}) {
  const section = useSection();
  return (
    <View style={styles.segments}>
      {segments.length === 0 ? (
        <View style={styles.slot}>
          <View style={[styles.segment, styles.empty]} />
        </View>
      ) : null}
      {segments.map(({ id, status }) => {
        const shape = SEGMENT_SHAPE[status];
        const color = SEGMENT_COLOR[status] ?? section.fill;
        return (
          <View key={id} style={styles.slot}>
            <View
              style={[
                styles.segment,
                shape === 'thin' && styles.thin,
                shape === 'hollow'
                  ? {
                      backgroundColor: colors.transparent,
                      borderColor: color,
                    }
                  : { backgroundColor: color },
              ]}
            />
            {SEGMENT_MARKED[status] ? (
              <View style={[styles.mark, { backgroundColor: section.fill }]} />
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  segments: {
    flexDirection: 'row',
    gap: wp(spacing.xs),
  },
  /**
   * Fixed-height row so a thin segment does not shift its neighbours, with
   * room beneath for the active underline so marked and unmarked slots align.
   */
  slot: {
    flex: 1,
    height: hp(spacing.md),
    justifyContent: 'flex-start',
  },
  /** "You are here." Same mark the sparkline uses for today. */
  mark: {
    height: wp(3),
    marginTop: hp(spacing.xs),
    borderRadius: radius.pill,
  },
  segment: {
    height: hp(spacing.sm),
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.transparent,
    backgroundColor: colors.progressTrack,
  },
  thin: {
    height: wp(2),
    marginTop: (hp(spacing.sm) - wp(2)) / 2,
  },
  empty: {
    backgroundColor: colors.transparent,
    borderColor: colors.progressTrack,
  },
});

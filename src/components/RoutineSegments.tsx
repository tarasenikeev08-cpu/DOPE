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
// `null` is the lit colour: the section's own hue unless the caller says.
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
 * The underline is position, not hue, and it is the only mark in the row that
 * sits below the line.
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

/** What stands in for a routine that has not been set up. */
const EMPTY_SLOTS = ['empty-1', 'empty-2', 'empty-3'];

type RoutineSegmentsProps = {
  segments: RoutineSegmentMark[];
  /**
   * Fixed-width marks against the right edge, for a row that already has a
   * label on its left. Without it the marks share the full width equally.
   */
  compact?: boolean;
  /** For the done and active marks. The section's own hue when left out. */
  color?: string;
};

export function RoutineSegments({
  segments,
  compact = false,
  color: markColor,
}: RoutineSegmentsProps) {
  const section = useSection();
  const lit = markColor ?? section.fill;
  const slot = compact ? styles.slotCompact : styles.slot;
  return (
    <View style={[styles.segments, compact && styles.segmentsCompact]}>
      {segments.length === 0
        ? EMPTY_SLOTS.map(id => (
            <View key={id} style={slot}>
              <View style={[styles.segment, styles.empty]} />
            </View>
          ))
        : null}
      {segments.map(({ id, status }) => {
        const shape = SEGMENT_SHAPE[status];
        const color = SEGMENT_COLOR[status] ?? lit;
        return (
          <View key={id} style={slot}>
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
              <View style={[styles.mark, { backgroundColor: lit }]} />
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
    gap: wp(spacing.sm),
  },
  segmentsCompact: {
    flexShrink: 1,
    justifyContent: 'flex-end',
    gap: wp(spacing.xs),
  },
  /** Every slot is one height, so a thin mark does not shift its neighbours. */
  slot: {
    flex: 1,
    height: hp(spacing.sm),
    justifyContent: 'center',
  },
  slotCompact: {
    width: wp(20),
    height: hp(6),
    // A long routine narrows its marks rather than pushing the label out.
    flexShrink: 1,
    justifyContent: 'center',
  },
  /**
   * "You are here." Out of the flow, so the row stays centred on the marks themselves.
   */
  mark: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '100%',
    marginTop: hp(spacing.xs),
    height: wp(2),
    borderRadius: radius.pill,
  },
  segment: {
    height: '100%',
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.transparent,
    backgroundColor: colors.progressTrack,
  },
  thin: {
    height: wp(2),
  },
  /** Fainter than a block still to do, because it is not one. */
  empty: {
    backgroundColor: colors.transparent,
    borderColor: colors.borderFaint,
  },
});

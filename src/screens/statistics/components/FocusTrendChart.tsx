/**
 * FocusTrendChart — the headline: Focus Score over the selected range.
 *
 * Built from plain Views; no charting library and so no native dependency.
 * At 7-90 daily points a column chart reads better than a line anyway, and it
 * shares its idiom with the Home sparkline.
 *
 * Data integrity:
 *  - ZERO baseline across the full 0-100 index, so a 6-point move looks like a
 *    6-point move. (The Home sparkline normalises to its own min/max because it
 *    only shows shape; this chart shows level, so it must not.)
 *  - a day with no score draws a baseline tick, NOT a zero-height bar — those
 *    mean different things, and a gap should look like a gap.
 *  - no gridlines, no chart background, no axis box: one thin average
 *    reference line, and the ends of the x-axis labelled directly.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '../../../theme';
import { hp, wp } from '../../../utils/proportions';
import { formatLocalDateShort } from '../../../utils/formatDate';
import { FOCUS_SCORE_MAX, type TrendSlot } from '../statisticsViewModel';

const CHART_HEIGHT = hp(116);
/** Keeps a very low score visible instead of collapsing it to nothing. */
const MIN_BAR_HEIGHT = hp(2);

function gapFor(count: number): number {
  if (count <= 7) {
    return wp(6);
  }
  if (count <= 31) {
    return wp(3);
  }
  return wp(1);
}

export type FocusTrendChartProps = {
  slots: TrendSlot[];
  average: number | null;
};

export function FocusTrendChart({ slots, average }: FocusTrendChartProps) {
  const gap = gapFor(slots.length);
  const first = slots[0];
  const last = slots[slots.length - 1];

  return (
    <View>
      <View style={[styles.plot, { height: CHART_HEIGHT }]}>
        <View style={[styles.bars, { gap }]}>
          {slots.map(slot => {
            if (slot.score === null) {
              // No entry that day: a baseline tick, never a zero bar.
              return (
                <View key={slot.localDate} style={styles.slot}>
                  <View style={styles.missing} />
                </View>
              );
            }
            const ratio = Math.min(
              1,
              Math.max(0, slot.score / FOCUS_SCORE_MAX),
            );
            return (
              <View key={slot.localDate} style={styles.slot}>
                <View
                  style={[
                    styles.bar,
                    {
                      height: `${ratio * 100}%`,
                      backgroundColor: slot.isLatest
                        ? colors.trendBarCurrent
                        : colors.trendBar,
                    },
                  ]}
                />
              </View>
            );
          })}
        </View>

        {average === null ? null : (
          // Reference line at the mean. Named in the footer rather than
          // labelled in place, which would collide with the bars.
          <View
            pointerEvents="none"
            style={[
              styles.averageLine,
              { bottom: (average / FOCUS_SCORE_MAX) * CHART_HEIGHT },
            ]}
          />
        )}
      </View>

      <View style={styles.axis}>
        <Text style={styles.axisLabel}>
          {first ? formatLocalDateShort(first.localDate) : ''}
        </Text>
        <Text style={styles.axisLabel}>
          {last ? formatLocalDateShort(last.localDate) : ''}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  plot: {
    justifyContent: 'flex-end',
  },
  bars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: '100%',
  },
  slot: {
    flex: 1,
    height: '100%',
    justifyContent: 'flex-end',
  },
  bar: {
    width: '100%',
    minHeight: MIN_BAR_HEIGHT,
    borderRadius: radius.sm / 4,
  },
  missing: {
    width: '100%',
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },
  averageLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.borderStrong,
  },
  axis: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
  },
  axisLabel: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    ...typography.tabularNums,
  },
});

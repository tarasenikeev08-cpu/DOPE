/**
 * FocusTrendChart — the Focus Score, one bar a day.
 *
 * Built from plain Views; no charting library and so no native dependency.
 *
 * THE BARS RUN MARGIN TO MARGIN. The first starts on the left margin, the last
 * ends on the right one, and every gap is two thirds of a bar. A week's letters
 * are centred under their bars.
 *
 * Data integrity:
 *  - ZERO baseline across the full 0-100 index, so a 6-point move looks like a
 *    6-point move;
 *  - a day with no score draws a baseline tick, NOT a zero-height bar — those
 *    mean different things, and a gap should look like a gap;
 *  - the best settled day is the palest bar. A day scored before there was a
 *    full week of data is the darkest, and never the best one.
 *
 * The bars are neutral. A bar is an area, and the accent is kept for the arc.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { scoreOpacity } from '../../../components/scoreBars';
import { colors, radius, spacing, typography } from '../../../theme';
import { hp, wp } from '../../../utils/proportions';
import {
  formatLocalDateShort,
  formatWeekdayInitial,
} from '../../../utils/formatDate';
import { FOCUS_SCORE_MAX, type TrendSlot } from '../statisticsViewModel';

const CHART_HEIGHT = hp(120);
/** Keeps a very low score visible instead of collapsing it to nothing. */
const MIN_BAR_HEIGHT = hp(spacing.xs);
/** A bar is this many times as wide as the gap beside it. */
const BAR_TO_GAP = 1.5;
/** Up to this many days, each bar gets its own letter. */
const LETTERED_DAYS = 7;

export type FocusTrendChartProps = {
  slots: TrendSlot[];
  average: number | null;
};

/**
 * What a screen reader gets instead of the bars.
 *
 * Bar-by-bar would be unusable at 90 days, so this is the summary a sighted
 * user takes from the shape: the range covered, how many days actually have a
 * score, where it started and ended, and the extremes.
 */
export function describeTrend(
  slots: TrendSlot[],
  average: number | null,
): string {
  const scored = slots.filter(
    (slot): slot is TrendSlot & { score: number } => slot.score !== null,
  );

  if (scored.length === 0) {
    return `Focus score chart, ${slots.length} days, no scores recorded`;
  }

  const first = scored[0];
  const last = scored[scored.length - 1];
  const values = scored.map(slot => slot.score);

  const parts = [
    `Focus score chart, ${slots.length} days`,
    `${scored.length} ${scored.length === 1 ? 'day' : 'days'} scored`,
    scored.length === 1
      ? `${first.score} on ${formatLocalDateShort(first.localDate)}`
      : `from ${first.score} on ${formatLocalDateShort(first.localDate)} to ${
          last.score
        } on ${formatLocalDateShort(last.localDate)}`,
  ];
  if (scored.length > 1) {
    parts.push(`lowest ${Math.min(...values)}, highest ${Math.max(...values)}`);
  }
  if (average !== null) {
    parts.push(`average ${average}`);
  }
  return `${parts.join(', ')}.`;
}

export function FocusTrendChart({ slots, average }: FocusTrendChartProps) {
  const scores = slots.map(slot => slot.score);
  const isLettered = slots.length <= LETTERED_DAYS;
  const barStyle = {
    borderRadius: isLettered ? radius.xs : radius.xs / 2,
  };

  return (
    <View
      // One accessible element for the whole plot: the bars are decorative
      // Views with no text in them, so without this the chart is silent.
      accessible
      accessibilityRole="image"
      accessibilityLabel={describeTrend(slots, average)}
    >
      <View style={styles.bars}>
        {slots.map((slot, i) => (
          <React.Fragment key={slot.localDate}>
            {i > 0 ? <View style={styles.gap} /> : null}
            {/* eslint-disable react-native/no-inline-styles -- drawn from the score */}
            <View testID="trend-slot" style={styles.slot}>
              {slot.score === null ? (
                <View style={styles.missing} />
              ) : (
                <View
                  testID="trend-bar-fill"
                  style={[
                    styles.bar,
                    barStyle,
                    {
                      height: `${
                        (Math.min(FOCUS_SCORE_MAX, Math.max(0, slot.score)) /
                          FOCUS_SCORE_MAX) *
                        100
                      }%`,
                      backgroundColor: slot.isSettling
                        ? colors.chartBarSettling
                        : slot.isBest
                        ? colors.chartBarBest
                        : colors.chartBar,
                      opacity: slot.isBest
                        ? 1
                        : scoreOpacity(slot.score, scores),
                    },
                  ]}
                />
              )}
            </View>
            {/* eslint-enable react-native/no-inline-styles */}
          </React.Fragment>
        ))}
      </View>

      {isLettered ? (
        <View style={styles.axis}>
          {slots.map((slot, i) => (
            <React.Fragment key={slot.localDate}>
              {i > 0 ? <View style={styles.gap} /> : null}
              <View style={styles.letterSlot}>
                <Text
                  // Fixed: at a larger size the letters run into each other,
                  // and the chart is read out as one sentence anyway.
                  allowFontScaling={false}
                  style={[styles.letter, slot.isToday && styles.letterToday]}
                >
                  {formatWeekdayInitial(slot.localDate)}
                </Text>
              </View>
            </React.Fragment>
          ))}
        </View>
      ) : (
        <View style={[styles.axis, styles.axisEnds]}>
          {[slots[0], slots[slots.length - 1]].map(slot => (
            <Text key={slot.localDate} style={styles.letter}>
              {formatLocalDateShort(slot.localDate)}
            </Text>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bars: {
    flexDirection: 'row',
    height: CHART_HEIGHT,
  },
  slot: {
    flex: BAR_TO_GAP,
    justifyContent: 'flex-end',
  },
  gap: {
    flex: 1,
  },
  bar: {
    minHeight: MIN_BAR_HEIGHT,
  },
  missing: {
    height: wp(2),
    borderRadius: radius.pill,
    backgroundColor: colors.borderFaint,
  },
  axis: {
    flexDirection: 'row',
    marginTop: hp(spacing.sm),
  },
  axisEnds: {
    justifyContent: 'space-between',
  },
  letterSlot: {
    flex: BAR_TO_GAP,
    alignItems: 'center',
  },
  letter: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.caption),
    fontWeight: typography.fontWeight.medium,
    ...typography.tabularNums,
  },
  /** Which bar is today: brightness already says which day was best. */
  letterToday: {
    color: colors.textPrimary,
  },
});

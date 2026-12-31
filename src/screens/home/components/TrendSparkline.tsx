/**
 * TrendSparkline — the last seven days, as seven chunky bars under the arc.
 *
 * Scaling follows sparkline convention: normalised to the week's own min and
 * max rather than 0 to 100, because the point is the SHAPE of the week, not the
 * level, which the arc above already states. A floor keeps the lowest bar
 * visible instead of collapsing it to nothing.
 *
 * A day whose score was still settling is steel, like the arc on that day. The
 * hue is reinforcement: the state is a word on the hero, not a colour here.
 *
 * A day with no score draws a baseline tick, never a zero-height bar: a missing
 * day and a score of zero mean completely different things. With fewer than two
 * scored days nothing is drawn but ticks — one point is not a trend.
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { scoreOpacity } from '../../../components/scoreBars';
import { colors, radius, spacing, useSection } from '../../../theme';
import { hp, wp } from '../../../utils/proportions';
import type { SparklinePoint } from '../homeViewModel';

/** The lowest bar still stands this tall. */
const FLOOR = 0.22;
const DAYS_SHOWN = 7;

type TrendSparklineProps = {
  points: SparklinePoint[];
};

/**
 * The sparkline's text alternative.
 *
 * Deliberately terser than the Trends chart's: the hero numeral right above
 * already announces today's score, so repeating it would make VoiceOver say the
 * number twice. This describes only the shape.
 *
 * It also deliberately does NOT start with "Focus score": the hero wraps this
 * component in its own `accessible` group, which on iOS collapses children
 * into one element and swallows this label — so where it IS read, it must not
 * be mistakable for the hero's own announcement.
 */
export function describeSparkline(points: SparklinePoint[]): string {
  const scores = points
    .map(point => point.score)
    .filter((score): score is number => score !== null);

  if (scores.length < 2) {
    return `Score trend, ${points.length} days, not enough scores to show a trend`;
  }
  return `Score trend over ${points.length} days, ${
    scores.length
  } days scored, lowest ${Math.min(...scores)}, highest ${Math.max(
    ...scores,
  )}.`;
}

export function TrendSparkline({ points }: TrendSparklineProps) {
  const section = useSection();
  const week = points.slice(-DAYS_SHOWN);
  const scores = week
    .map(point => point.score)
    .filter((score): score is number => score !== null);

  // One point cannot show a shape, so draw none. Guarding here also keeps the
  // min/max normalisation below away from a zero-width span.
  const hasShape = scores.length >= 2;
  const min = hasShape ? Math.min(...scores) : 0;
  const max = hasShape ? Math.max(...scores) : 0;
  const span = max - min;

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={describeSparkline(week)}
      style={styles.row}
    >
      {week.map(point => {
        if (point.score === null || !hasShape) {
          return (
            <View key={point.localDate} style={styles.slot}>
              <View style={styles.missing} />
            </View>
          );
        }
        const ink = point.isSettling ? colors.settlingText : section.ink;
        const ratio = span === 0 ? 1 : (point.score - min) / span;
        return (
          <View key={point.localDate} style={styles.slot}>
            <View
              testID="sparkline-bar"
              style={[
                styles.bar,
                {
                  height: `${(FLOOR + ratio * (1 - FLOOR)) * 100}%`,
                  backgroundColor: ink,
                  opacity: scoreOpacity(point.score, scores),
                },
              ]}
            />
            {/*
              Brightness now says which day was best, so "today" needs its own
              channel. The underline is a position cue and needs no colour
              vision at all.
            */}
            {point.isCurrent ? (
              <View style={[styles.currentMark, { backgroundColor: ink }]} />
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    alignSelf: 'center',
    width: wp(224),
    height: hp(36),
    // Room for the mark beneath the current bar.
    marginBottom: hp(spacing.sm),
    gap: wp(spacing.sm),
  },
  slot: {
    flex: 1,
    height: '100%',
    justifyContent: 'flex-end',
  },
  bar: {
    width: '100%',
    borderRadius: radius.sm,
    minHeight: hp(spacing.sm),
  },
  currentMark: {
    // Below the baseline and out of the flow, so the marked bar stands on the
    // same line as the rest and its height still compares.
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: -hp(spacing.sm),
    height: wp(3),
    borderRadius: radius.pill,
  },
  missing: {
    width: '100%',
    height: wp(2),
    borderRadius: radius.pill,
    backgroundColor: colors.border,
  },
});

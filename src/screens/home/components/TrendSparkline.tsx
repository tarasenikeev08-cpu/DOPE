/**
 * TrendSparkline — compact bar sparkline for the Focus Score series.
 *
 * Plain Views, no SVG dependency: at this size bars read more clearly than a
 * line anyway, and it keeps the native surface area at zero.
 *
 * Scaling follows sparkline convention — normalised to the series' own min/max
 * rather than the absolute 0–100 range, because the point is the SHAPE of the
 * trend, not the absolute level (the numeral above already states that). A
 * floor keeps the lowest bar visible instead of collapsing it to nothing.
 *
 * A day with no score draws a baseline tick, never a zero-height bar: a missing
 * day and a score of zero mean completely different things. With fewer than two
 * scored days nothing is drawn but ticks — one point is not a trend.
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, radius } from '../../../theme';
import { hp, wp } from '../../../utils/proportions';
import type { SparklinePoint } from '../homeViewModel';

const FLOOR = 0.18; // lowest bar still occupies 18% of the height

type TrendSparklineProps = {
  points: SparklinePoint[];
};

/**
 * The sparkline's text alternative.
 *
 * Deliberately terser than the Statistics chart's: the hero numeral right
 * above already announces today's score, so repeating it would make VoiceOver
 * say the number twice. This describes only the shape.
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
  const scores = points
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
      accessibilityLabel={describeSparkline(points)}
      style={styles.row}
    >
      {points.map(point => {
        if (point.score === null || !hasShape) {
          return (
            <View key={point.localDate} style={styles.slot}>
              <View style={styles.missing} />
            </View>
          );
        }
        const ratio = span === 0 ? 1 : (point.score - min) / span;
        const heightPercent = (FLOOR + ratio * (1 - FLOOR)) * 100;
        return (
          <View key={point.localDate} style={styles.slot}>
            <View
              style={[
                styles.bar,
                {
                  height: `${heightPercent}%`,
                  backgroundColor: point.isCurrent
                    ? colors.trendBarCurrent
                    : colors.trendBar,
                },
              ]}
            />
            {/*
              A SECOND CHANNEL for "today". Hue alone separated the current
              bar from the rest by 1.46:1 in greyscale — visible, but not
              reliably so at this width. The underline is a position cue and
              needs no colour vision at all.
            */}
            {point.isCurrent ? <View style={styles.currentMark} /> : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  currentMark: {
    // Below the baseline and out of the flow, so the marked bar stands on the
    // same line as the rest and its height still compares.
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: -hp(4),
    height: hp(2),
    borderRadius: radius.pill,
    backgroundColor: colors.trendBarCurrent,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: hp(44),
    // Room for the mark beneath the current bar.
    marginBottom: hp(4),
    gap: wp(3),
  },
  slot: {
    flex: 1,
    height: '100%',
    justifyContent: 'flex-end',
  },
  bar: {
    width: '100%',
    borderRadius: radius.sm / 4,
    minHeight: hp(3),
  },
  missing: {
    width: '100%',
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },
});

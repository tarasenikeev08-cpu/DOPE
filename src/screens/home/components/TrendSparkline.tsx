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

export function TrendSparkline({ points }: TrendSparklineProps) {
  if (points.length === 0) {
    return <View style={styles.row} />;
  }

  const scores = points.map(p => p.score);
  const min = Math.min(...scores);
  const max = Math.max(...scores);
  const span = max - min;

  return (
    <View style={styles.row}>
      {points.map(point => {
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
    height: hp(44),
    gap: wp(3),
  },
  slot: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  bar: {
    width: '100%',
    borderRadius: radius.sm / 4,
    minHeight: hp(3),
  },
});

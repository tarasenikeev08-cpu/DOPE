/**
 * FocusScoreHero — the spine of the app.
 *
 * The arc, with the number and the state word inside it. It is the one thing on
 * the screen that is lit, and it is not in a card: everything else sits in a
 * surface, and this is a light source.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * TWO STATES, AND THEY SAY DIFFERENT THINGS
 * ══════════════════════════════════════════════════════════════════════════
 *   SETTLED   a filled fuchsia arc, one number, HOLDING. One number, stated
 *             plainly, because the data supports one number.
 *
 *   SETTLING  a short steel band and a range, SETTLING, and the days of data it
 *             rests on. The engine is still pulling the reading toward 50 and
 *             the settled value is somewhere between what is shown and what the
 *             inputs say.
 *
 * The range is NOT a fixed ± spread. It comes from the warm-up arithmetic, so it
 * is not centred on anything and closes on day seven by itself. See
 * scoring/settling.ts.
 *
 * Warm-up is never framed as a task. No progress bar, no percentage complete,
 * no "3 of 7 days". It is a statement about certainty, not a chore list.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Eyebrow } from '../../../components/Eyebrow';
import { ScoreGauge, type GaugeReading } from '../../../components/gauge';
import {
  colors,
  radius,
  spacing,
  typography,
  useSection,
} from '../../../theme';
import { hp, wp } from '../../../utils/proportions';
import type { HomeFocusScore, TrendDirection } from '../homeViewModel';
import { TrendSparkline } from './TrendSparkline';

const TREND_GLYPH: Record<TrendDirection, string> = {
  up: '▲',
  down: '▼',
  flat: '–',
};

const TREND_COLOR: Record<TrendDirection, string> = {
  up: colors.trendUp,
  down: colors.trendDown,
  flat: colors.trendFlat,
};

type FocusScoreHeroProps = {
  focus: HomeFocusScore;
};

function describeState(focus: HomeFocusScore): string {
  const { score, scoreRange, isWarmingUp, rangeLabel, footnote, trend } = focus;
  if (score === null) {
    return 'Focus score not calculated yet';
  }
  const trendClause = trend
    ? `, ${
        trend.direction === 'flat'
          ? 'unchanged'
          : `${trend.direction} ${trend.delta}`
      } ${trend.comparisonLabel}`
    : '';

  if (isWarmingUp && scoreRange && scoreRange.low !== scoreRange.high) {
    // The screen reader gets the range as a range, not as two loose numbers.
    return (
      `Focus score settling, between ${scoreRange.low} and ${scoreRange.high} ` +
      `out of 100. ${rangeLabel}. ${footnote ?? ''}`.trim()
    );
  }
  if (isWarmingUp) {
    return `Focus score settling, ${score} out of 100. ${rangeLabel}. ${
      footnote ?? ''
    }`.trim();
  }
  return `Focus score holding at ${score} out of 100${trendClause}. ${rangeLabel}.${
    footnote ? ` ${footnote}` : ''
  }`;
}

function gaugeReading(focus: HomeFocusScore): GaugeReading {
  if (focus.score === null) {
    return { state: 'none' };
  }
  return focus.isWarmingUp
    ? { state: 'settling', score: focus.score, range: focus.scoreRange }
    : { state: 'settled', score: focus.score };
}

export function FocusScoreHero({ focus }: FocusScoreHeroProps) {
  const section = useSection();
  const { trend, sparkline, rangeLabel, footnote, settledFrom } = focus;

  return (
    <View accessible accessibilityLabel={describeState(focus)}>
      <View style={styles.labelRow}>
        <Eyebrow>Focus score</Eyebrow>
        {trend ? (
          <View style={[styles.trendChip, { backgroundColor: section.card }]}>
            <Text
              style={[
                styles.trendGlyph,
                { color: TREND_COLOR[trend.direction] },
              ]}
            >
              {TREND_GLYPH[trend.direction]}
            </Text>
            <Text
              style={[
                styles.trendDelta,
                { color: TREND_COLOR[trend.direction] },
              ]}
            >
              {trend.direction === 'flat' ? '0' : String(trend.delta)}
            </Text>
            <Text style={styles.trendCaption}>{trend.comparisonLabel}</Text>
          </View>
        ) : null}
      </View>

      <ScoreGauge reading={gaugeReading(focus)} settlingFrom={settledFrom} />

      <Text style={styles.meta}>{rangeLabel}</Text>
      {footnote ? <Text style={styles.footnote}>{footnote}</Text> : null}

      <View style={styles.sparklineBlock}>
        <TrendSparkline points={sparkline} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    columnGap: wp(spacing.md),
    // The chip comes and goes; the arc should not move when it does.
    minHeight: hp(spacing.lg),
  },
  trendChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    borderRadius: radius.pill,
    paddingHorizontal: wp(spacing.sm),
    paddingVertical: hp(spacing.xs),
  },
  trendGlyph: {
    fontSize: wp(typography.fontSize.tab),
  },
  trendDelta: {
    fontSize: wp(typography.fontSize.caption),
    fontWeight: typography.fontWeight.semibold,
    ...typography.tabularNums,
  },
  trendCaption: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
  },
  meta: {
    color: colors.textLabel,
    fontSize: wp(typography.fontSize.micro),
    textAlign: 'center',
  },
  footnote: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    textAlign: 'center',
    marginTop: hp(spacing.xs),
  },
  sparklineBlock: {
    marginTop: hp(spacing.md),
  },
});

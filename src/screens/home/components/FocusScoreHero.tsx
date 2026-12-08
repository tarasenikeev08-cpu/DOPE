/**
 * FocusScoreHero — the spine of the app.
 *
 * Hierarchy is carried almost entirely by scale: one very large, tightly
 * tracked numeral, with everything around it deliberately quiet. The "/100"
 * gives the number its scale instantly without a gauge or a ring. Colour is
 * spent only where it means something: the delta and today's bar.
 *
 * Not a card — the hero sits directly on the background so it reads as the
 * page's subject rather than one item among several.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Eyebrow } from '../../../components/Eyebrow';
import { colors, radius, spacing, typography } from '../../../theme';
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

export function FocusScoreHero({ focus }: FocusScoreHeroProps) {
  const { score, trend, sparkline, rangeLabel, isWarmingUp } = focus;

  return (
    <View
      accessible
      accessibilityLabel={
        score === null
          ? 'Focus score not calculated yet'
          : `Focus score ${score} out of 100${
              isWarmingUp ? ', still settling' : ''
            }${
              trend
                ? `, ${
                    trend.direction === 'flat'
                      ? 'unchanged'
                      : `${trend.direction} ${trend.delta}`
                  } ${trend.comparisonLabel}`
                : ''
            }. ${rangeLabel}.`
      }
    >
      <View style={styles.labelRow}>
        <Eyebrow>Focus score</Eyebrow>
        {trend ? (
          <View style={styles.trendChip}>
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

      <View style={styles.numeralRow}>
        {/*
          Dynamic Type is honoured, but capped: this numeral is 104pt at the
          reference size, so an unbounded multiplier would push the rest of the
          screen off the bottom. It previously set allowFontScaling={false},
          which opted out of Dynamic Type entirely. The value is also exposed
          in the group's accessibilityLabel, so it is never size-dependent.
        */}
        <Text style={styles.numeral} maxFontSizeMultiplier={1.3}>
          {score === null ? '--' : String(score)}
        </Text>
        <Text style={styles.unit} maxFontSizeMultiplier={1.3}>
          /100
        </Text>
      </View>

      <View style={styles.sparklineBlock}>
        <TrendSparkline points={sparkline} />
        <Text style={styles.rangeLabel}>{rangeLabel}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  trendChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingHorizontal: wp(10),
    paddingVertical: hp(5),
  },
  trendGlyph: {
    fontSize: wp(9),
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
  numeralRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginTop: hp(2),
  },
  numeral: {
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.hero),
    // Explicit lineHeight: the default leaves a large gap under a numeral this
    // size and the hero would float away from its sparkline.
    lineHeight: wp(typography.fontSize.hero) * 1.02,
    fontWeight: typography.fontWeight.bold,
    letterSpacing: typography.letterSpacing.hero,
    ...typography.tabularNums,
  },
  unit: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.heroUnit),
    fontWeight: typography.fontWeight.medium,
    letterSpacing: typography.letterSpacing.tight,
    marginLeft: wp(6),
    marginBottom: hp(14),
    ...typography.tabularNums,
  },
  sparklineBlock: {
    marginTop: hp(10),
    gap: spacing.sm,
  },
  rangeLabel: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
  },
});

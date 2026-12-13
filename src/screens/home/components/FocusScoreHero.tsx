/**
 * FocusScoreHero — the spine of the app.
 *
 * Hierarchy is carried almost entirely by scale: one very large numeral in a
 * hairline weight, with everything around it deliberately quiet. Not a card —
 * the hero sits directly on the background so it reads as the page's subject
 * rather than one item among several.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * TWO STATES, AND THEY SAY DIFFERENT THINGS
 * ══════════════════════════════════════════════════════════════════════════
 *
 *   SETTLED   a single ochre numeral, HOLDING beneath, "Focus index · of 100".
 *             One number, stated plainly, because the data supports one number.
 *
 *   SETTLING  a RANGE in slate with a dimmer dash, SETTLING beneath, and the
 *             days of data it rests on. Two numbers, because two numbers are
 *             what is true: the engine is still pulling the reading toward 50
 *             and the settled value is somewhere between what is shown and
 *             what the inputs say.
 *
 * The range is NOT a fixed ± spread. It comes from the warm-up arithmetic —
 * see `scoreRange` in homeViewModel. It narrows a little every day and closes
 * on day seven because the two endpoints become the same number, which is why
 * the collapse needs no staging.
 *
 * Warm-up is never framed as a task. No progress bar, no percentage complete,
 * no "3 of 7 days". It is a statement about certainty, not a chore list.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * THE COLLAPSE
 * ══════════════════════════════════════════════════════════════════════════
 * The range closing into one number is the moment the score becomes a claim,
 * so it is animated rather than swapped. Two things trigger it:
 *
 *   1. The transition happening while this screen is mounted (rare: it needs a
 *      recompute to land mid-session on exactly the right day).
 *   2. The first paint on the collapse day itself — `daysOfData` equal to
 *      WARM_UP_DAYS is precisely when `warmUpFactor` first reaches 1.
 *
 * (2) is how a user actually meets it, since they will have closed the app
 * since yesterday. It costs no new storage, at the price of replaying if they
 * reopen the app several times that day — which reads as the hero settling
 * into place, not as a cutscene, and only ever happens on day seven.
 *
 * Opacity and transform only, so it runs on the native driver and cannot
 * stutter the scroll.
 */
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { Eyebrow } from '../../../components/Eyebrow';
import { colors, radius, spacing, typography } from '../../../theme';
import { WARM_UP_DAYS } from '../../../scoring/focusScore';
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

/** Long enough to register as a resolution, short enough not to be a wait. */
const COLLAPSE_MS = 520;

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

export function FocusScoreHero({ focus }: FocusScoreHeroProps) {
  const {
    score,
    trend,
    sparkline,
    rangeLabel,
    footnote,
    isWarmingUp,
    scoreRange,
    daysOfData,
  } = focus;

  const showRange =
    isWarmingUp && scoreRange !== null && scoreRange.low !== scoreRange.high;

  // Settled, and settled TODAY — the one day the collapse belongs to.
  const isCollapseDay = !isWarmingUp && daysOfData === WARM_UP_DAYS;
  const wasSettling = useRef(showRange);
  const collapse = useRef(new Animated.Value(isCollapseDay ? 0 : 1)).current;

  useEffect(() => {
    const justCollapsed = wasSettling.current && !showRange;
    wasSettling.current = showRange;
    if (!justCollapsed && !isCollapseDay) {
      collapse.setValue(1);
      return;
    }
    collapse.setValue(0);
    Animated.timing(collapse, {
      toValue: 1,
      duration: COLLAPSE_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [showRange, isCollapseDay, collapse]);

  const collapseStyle = {
    opacity: collapse,
    transform: [
      {
        // Arrives from very slightly wide, as though the two numbers closed
        // into it. 1.04 -> 1.00; anything larger reads as a bounce.
        scaleX: collapse.interpolate({
          inputRange: [0, 1],
          outputRange: [1.04, 1],
        }),
      },
    ],
  };

  return (
    <View accessible accessibilityLabel={describeState(focus)}>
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

      {/*
        Dynamic Type is honoured but capped. The numeral is 98pt at the
        reference size; an unbounded multiplier would push the rest of the
        screen off the bottom. The value is also in the group's
        accessibilityLabel, so it is never size-dependent.
      */}
      {/*
        ONE SLOT, BOTH STATES. The settled numeral is 98pt and the settling
        range is 56pt, so letting each size its own box moved everything below
        the hero by about 19pt at the reference size — a jolt of the whole
        lower stack at the exact moment the collapse animates. The slot
        reserves the taller of the two and bottom-aligns its contents, so the
        numeral's baseline, the state word and every card below it stay put.

        minHeight, not height: large Dynamic Type must be able to grow it.
      */}
      <View style={styles.numeralSlot}>
        {showRange && scoreRange ? (
          <View style={styles.rangeRow} testID="hero-range">
            <Text style={styles.rangeNumeral} maxFontSizeMultiplier={1.3}>
              {String(scoreRange.low)}
            </Text>
            <Text style={styles.rangeDash} maxFontSizeMultiplier={1.3}>
              –
            </Text>
            <Text style={styles.rangeNumeral} maxFontSizeMultiplier={1.3}>
              {String(scoreRange.high)}
            </Text>
          </View>
        ) : (
          <Animated.View style={collapseStyle} testID="hero-numeral">
            <Text
              style={[
                styles.numeral,
                isWarmingUp ? styles.numeralSettling : null,
              ]}
              maxFontSizeMultiplier={1.3}
            >
              {score === null ? '--' : String(score)}
            </Text>
          </Animated.View>
        )}
      </View>

      <Text
        style={[styles.state, isWarmingUp ? styles.stateSettling : null]}
        maxFontSizeMultiplier={1.6}
      >
        {score === null ? 'NO READING' : isWarmingUp ? 'SETTLING' : 'HOLDING'}
      </Text>

      <Text style={styles.meta}>{rangeLabel}</Text>

      {footnote ? <Text style={styles.settlingNote}>{footnote}</Text> : null}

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
  },
  trendChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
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
  /** Reserves the settled numeral's height for both states. */
  numeralSlot: {
    minHeight: wp(typography.fontSize.hero) * 1.02,
    justifyContent: 'flex-end',
    marginTop: hp(2),
  },
  numeral: {
    color: colors.accentText,
    fontSize: wp(typography.fontSize.hero),
    // Explicit lineHeight: the default leaves a large gap under a numeral this
    // size and the hero would float away from the state word.
    lineHeight: wp(typography.fontSize.hero) * 1.02,
    fontWeight: typography.fontWeight.thin,
    letterSpacing: typography.letterSpacing.hero,
    ...typography.tabularNums,
  },
  /** A settled-looking single number that is still settling (raw value ≈ 50). */
  numeralSettling: {
    color: colors.settlingText,
  },
  rangeRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rangeNumeral: {
    color: colors.settlingText,
    fontSize: wp(typography.fontSize.heroRange),
    lineHeight: wp(typography.fontSize.heroRange) * 1.08,
    fontWeight: typography.fontWeight.thin,
    letterSpacing: typography.letterSpacing.hero,
    ...typography.tabularNums,
  },
  /** Dimmer than the numerals: it joins them, it is not one of them. */
  rangeDash: {
    color: colors.settlingDashText,
    fontSize: wp(typography.fontSize.heroRange),
    lineHeight: wp(typography.fontSize.heroRange) * 1.08,
    fontWeight: typography.fontWeight.regular,
    marginHorizontal: wp(10),
  },
  state: {
    color: colors.accentText,
    fontSize: wp(typography.fontSize.state),
    fontWeight: typography.fontWeight.medium,
    letterSpacing: typography.letterSpacing.state,
    marginTop: hp(6),
  },
  stateSettling: {
    color: colors.settlingText,
  },
  meta: {
    color: colors.textLabel,
    fontSize: wp(typography.fontSize.micro),
    letterSpacing: typography.letterSpacing.label,
    marginTop: hp(6),
  },
  settlingNote: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    marginTop: hp(4),
  },
  sparklineBlock: {
    marginTop: hp(14),
  },
});

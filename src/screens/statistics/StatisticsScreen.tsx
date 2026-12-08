/**
 * Statistics — the "it's working" payoff. WIRED to the real persistence layer.
 *
 * Every figure comes from a date-bounded SQL query (see useStatistics.ts).
 * Nothing is mocked and nothing is filtered in JS.
 *
 * LOW-DATA BEHAVIOUR: a new account has almost nothing, so each section states
 * its own emptiness rather than drawing a degenerate chart. In particular a
 * single scored day shows the number and says a trend needs two — it never
 * charts one point.
 *
 * LAYOUT: sizes as % of 390x844 via wp()/hp(), with exactly ONE flex spacer
 * between the two analysis cards and the bottom figures.
 */
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Screen } from '../../components/layout/Screen';
import { Card } from '../../components/Card';
import { Eyebrow } from '../../components/Eyebrow';
import { EmptyState } from '../../components/EmptyState';
import { colors, spacing, typography } from '../../theme';
import { hp, wp } from '../../utils/proportions';
import { formatLocalDateShort } from '../../utils/formatDate';
import { FocusTrendChart } from './components/FocusTrendChart';
import { RangeSelector } from './components/RangeSelector';
import { ReclaimedStats } from './components/ReclaimedStats';
import { TriggerBreakdown } from './components/TriggerBreakdown';
import { DEFAULT_RANGE_DAYS, type StatsRangeDays } from './statisticsViewModel';
import { useStatistics } from './useStatistics';

const CHART_EMPTY_HEIGHT = hp(132);

export function StatisticsScreen() {
  const [rangeDays, setRangeDays] =
    useState<StatsRangeDays>(DEFAULT_RANGE_DAYS);
  const state = useStatistics(rangeDays);
  const model = state.model;

  return (
    <Screen edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <Text style={styles.title}>Statistics</Text>
        <Text style={styles.range}>
          {model
            ? `${formatLocalDateShort(model.from)} – ${formatLocalDateShort(
                model.to,
              )}`
            : ''}
        </Text>
      </View>

      <RangeSelector value={rangeDays} onChange={setRangeDays} />

      {state.status === 'error' ? (
        <Text style={styles.error} numberOfLines={2}>
          {state.message}
        </Text>
      ) : null}

      {/*
        Header and range selector stay pinned; everything below scrolls. The
        flexGrow keeps the one-flex-gap rule: the gap still distributes spare
        room, and only when the cards outgrow the screen — which they do at
        large Dynamic Type sizes — does this start scrolling instead of
        pushing the bottom card off the display.
      */}
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {model === null ? (
          <>
            <View style={styles.gap} />
            <EmptyState
              title={
                state.status === 'error'
                  ? 'Couldn’t load statistics'
                  : 'Loading…'
              }
            />
          </>
        ) : (
          <>
            <View style={styles.sections}>
              {/* ── Focus Score over time: the headline ───────────────────── */}
              <Card>
                <View style={styles.cardHead}>
                  <Eyebrow>Focus score</Eyebrow>
                  <Text style={styles.latest}>
                    {model.focus.latest === null
                      ? '—'
                      : String(model.focus.latest)}
                  </Text>
                </View>
                <Text style={styles.finding}>{model.focus.finding}</Text>

                {model.focus.state === 'ready' ? (
                  <View style={styles.chartBlock}>
                    <FocusTrendChart
                      slots={model.focus.slots}
                      average={model.focus.average}
                    />
                  </View>
                ) : (
                  <View style={styles.chartBlock}>
                    <EmptyState
                      minHeight={CHART_EMPTY_HEIGHT}
                      title={
                        model.focus.state === 'empty'
                          ? 'No scores yet'
                          : 'Not enough data for a trend'
                      }
                      message={
                        model.focus.state === 'empty'
                          ? 'Your score appears once you’ve used DOPE for a day.'
                          : 'Two scored days are needed before a trend means anything.'
                      }
                    />
                  </View>
                )}

                <Text style={styles.cardFoot} numberOfLines={1}>
                  {model.focus.state === 'ready'
                    ? `Average ${Math.round(model.focus.average ?? 0)} · Best ${
                        model.focus.best ?? 0
                      } · ${model.focus.coverage}`
                    : model.focus.coverage}
                </Text>
              </Card>

              {/* ── Trigger patterns ──────────────────────────────────────── */}
              <Card>
                <View style={styles.cardHead}>
                  <Eyebrow>Triggers</Eyebrow>
                  <Text style={styles.finding}>{model.triggers.finding}</Text>
                </View>

                {model.triggers.state === 'ready' ? (
                  <View style={styles.chartBlock}>
                    <TriggerBreakdown rows={model.triggers.rows} />
                  </View>
                ) : (
                  <View style={styles.chartBlock}>
                    <EmptyState
                      title={
                        model.triggers.entryCount === 0
                          ? 'No check-ins yet'
                          : 'No triggers tagged'
                      }
                      message={
                        model.triggers.entryCount === 0
                          ? 'Patterns appear once you log a few check-ins.'
                          : 'Tag what set off an urge in your daily check-in.'
                      }
                    />
                  </View>
                )}

                <Text style={styles.cardFoot} numberOfLines={1}>
                  {model.triggers.entryCount === 0
                    ? 'No entries in this range'
                    : `From ${model.triggers.entryCount} ${
                        model.triggers.entryCount === 1
                          ? 'check-in'
                          : 'check-ins'
                      }${
                        model.triggers.averageUrgeIntensity === null
                          ? ''
                          : ` · average urge ${model.triggers.averageUrgeIntensity.toFixed(
                              1,
                            )}`
                      }`}
                </Text>
              </Card>
            </View>

            {/* THE single flex gap */}
            <View style={styles.gap} />

            <View style={styles.bottom}>
              <ReclaimedStats
                focus={model.reclaimedFocus}
                attempts={model.reclaimedAttempts}
                rangeDays={model.rangeDays}
              />
            </View>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  scroll: {
    flexGrow: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    minHeight: hp(40),
    gap: spacing.md,
  },
  title: {
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.h3),
    fontWeight: typography.fontWeight.semibold,
    letterSpacing: typography.letterSpacing.tight,
  },
  range: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    ...typography.tabularNums,
  },
  error: {
    color: colors.danger,
    fontSize: wp(typography.fontSize.micro),
    marginTop: spacing.sm,
  },
  sections: {
    gap: spacing.md,
    marginTop: spacing.md,
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  latest: {
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.h3),
    fontWeight: typography.fontWeight.bold,
    letterSpacing: typography.letterSpacing.tight,
    ...typography.tabularNums,
  },
  finding: {
    color: colors.textSecondary,
    fontSize: wp(typography.fontSize.label),
    fontWeight: typography.fontWeight.medium,
    flexShrink: 1,
    marginTop: hp(2),
  },
  chartBlock: {
    marginTop: hp(12),
  },
  cardFoot: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    marginTop: hp(10),
    ...typography.tabularNums,
  },
  gap: {
    flex: 1,
    minHeight: hp(12),
  },
  bottom: {
    paddingBottom: hp(10),
  },
});

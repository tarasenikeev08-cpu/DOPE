/**
 * The trends — everything that was the Statistics tab, now the lower half of
 * Home.
 *
 * It is a SECTION, not a screen: no Screen wrapper, no ScrollView of its own,
 * and no flex gap. Home owns all three now. Below the fold there is no fixed
 * height to distribute, so these sections stack on normal spacing — which is
 * the deliberate other half of the seam. See HomeScreen for the full account.
 *
 * Nothing was cut in the move. Every figure still comes from the same
 * date-bounded SQL queries in useStatistics.ts, and each section still states
 * its own emptiness rather than drawing a degenerate chart.
 */
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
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

export function TrendsSection() {
  const [rangeDays, setRangeDays] =
    useState<StatsRangeDays>(DEFAULT_RANGE_DAYS);
  const state = useStatistics(rangeDays);
  const model = state.model;

  return (
    <View style={styles.section}>
      <View style={styles.rangeRow}>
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

      {model === null ? (
        <EmptyState
          title={state.status === 'error' ? 'Couldn’t load trends' : 'Loading…'}
        />
      ) : (
        <>
          {/* ── Focus Score over time: the headline ───────────────────────── */}
          <Card>
            <View style={styles.cardHead}>
              <Eyebrow>Focus score</Eyebrow>
              <Text
                style={[
                  styles.latest,
                  model.focus.isSettling && styles.latestSettling,
                ]}
              >
                {model.focus.latestLabel}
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

            <Text style={styles.cardFoot}>
              {model.focus.state === 'ready' && !model.focus.isSettling
                ? `Average ${Math.round(model.focus.average ?? 0)} · Best ${
                    model.focus.best ?? 0
                  } · ${model.focus.coverage}`
                : model.focus.coverage}
            </Text>
          </Card>

          {/* ── Trigger patterns ──────────────────────────────────────────── */}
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

            <Text style={styles.cardFoot}>
              {model.triggers.entryCount === 0
                ? 'No entries in this range'
                : `From ${model.triggers.entryCount} ${
                    model.triggers.entryCount === 1 ? 'check-in' : 'check-ins'
                  }${
                    model.triggers.averageUrgeIntensity === null
                      ? ''
                      : ` · average urge ${model.triggers.averageUrgeIntensity.toFixed(
                          1,
                        )}`
                  }`}
            </Text>
          </Card>

          <ReclaimedStats
            focus={model.reclaimedFocus}
            attempts={model.reclaimedAttempts}
            rangeDays={model.rangeDays}
          />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.md,
  },
  rangeRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  range: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    ...typography.tabularNums,
  },
  error: {
    color: colors.danger,
    fontSize: wp(typography.fontSize.micro),
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    marginBottom: hp(6),
  },
  latest: {
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.h3),
    fontWeight: typography.fontWeight.semibold,
    ...typography.tabularNums,
  },
  latestSettling: {
    color: colors.settlingText,
  },
  finding: {
    flex: 1,
    color: colors.textSecondary,
    fontSize: wp(typography.fontSize.label),
    lineHeight: wp(typography.fontSize.label) * typography.lineHeight.normal,
  },
  chartBlock: {
    marginTop: hp(10),
    marginBottom: hp(8),
  },
  cardFoot: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    lineHeight: wp(typography.fontSize.micro) * typography.lineHeight.normal,
  },
});

/**
 * This week — everything that was the Statistics tab, now the lower half of
 * Home.
 *
 * It is a SECTION, not a screen: no Screen wrapper and no ScrollView of its
 * own. Home owns both, and leaves the whole section out until there are at least
 * MIN_TREND_DAYS scored days.
 *
 * One number and what it is, the days it came from, then three facts in three
 * equal cards. The trigger list underneath is what the TOP TRIGGER card is the
 * first line of, and only shows when there is more than one to compare.
 */
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Card } from '../../components/Card';
import { EmptyState } from '../../components/EmptyState';
import { Eyebrow } from '../../components/Eyebrow';
import { Headline } from '../../components/Headline';
import { Stat } from '../../components/Stat';
import { ScreenHeader } from '../../components/layout/ScreenHeader';
import { colors, spacing, typography } from '../../theme';
import { hp, wp } from '../../utils/proportions';
import { FocusTrendChart } from './components/FocusTrendChart';
import { RangeSelector } from './components/RangeSelector';
import { TriggerBreakdown } from './components/TriggerBreakdown';
import {
  DEFAULT_RANGE_DAYS,
  MIN_TREND_DAYS,
  RANGE_OPTIONS,
  type StatsRangeDays,
} from './statisticsViewModel';
import { useStatistics } from './useStatistics';

type FactProps = { label: string; value: string; spoken: string };

function Fact({ label, value, spoken }: FactProps) {
  return (
    <Card testID="fact-card" style={styles.fact}>
      <View accessible accessibilityLabel={`${label}. ${spoken}.`}>
        <Stat label={label} value={value} />
      </View>
    </Card>
  );
}

export function TrendsSection() {
  const [rangeDays, setRangeDays] =
    useState<StatsRangeDays>(DEFAULT_RANGE_DAYS);
  const { status, model, ...state } = useStatistics(rangeDays);
  const title = RANGE_OPTIONS.find(option => option.days === rangeDays)!.title;
  const message = 'message' in state ? state.message : null;

  return (
    <View>
      <ScreenHeader
        title={title}
        trailing={<RangeSelector value={rangeDays} onChange={setRangeDays} />}
      />

      {status === 'error' ? <Text style={styles.error}>{message}</Text> : null}

      {model === null ? (
        <EmptyState
          title={status === 'error' ? 'Couldn’t load this week' : 'Loading…'}
        />
      ) : (
        <>
          <View
            style={styles.headline}
            accessible
            accessibilityLabel={`Focus score, ${model.focus.headlineLabel}, ${model.focus.headline}. ${model.focus.detail}.`}
          >
            <Headline
              value={model.focus.headline}
              label={model.focus.headlineLabel}
              size="lg"
            />
            <Text style={styles.detail}>{model.focus.detail}</Text>
          </View>

          {/* Fewer than two bars is a row of gaps, not a chart. */}
          {model.focus.scoredCount >= MIN_TREND_DAYS ? (
            <FocusTrendChart
              slots={model.focus.slots}
              average={model.focus.average}
            />
          ) : null}

          <View style={styles.facts}>
            <Fact label="Time reclaimed" {...model.reclaimed} />
            <Fact
              label="Top trigger"
              value={model.triggers.top}
              spoken={model.triggers.top}
            />
            <Fact label="Kept routine" {...model.keptRoutine} />
          </View>

          {model.triggers.rows.length > 1 ? (
            <View style={styles.triggers}>
              <Eyebrow asHeading>Triggers</Eyebrow>
              <TriggerBreakdown rows={model.triggers.rows} />
              <Text style={styles.detail}>{model.triggers.basis}</Text>
            </View>
          ) : null}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  error: {
    color: colors.danger,
    fontSize: wp(typography.fontSize.caption),
    marginBottom: hp(spacing.sm),
  },
  headline: {
    marginTop: hp(spacing.sm),
    marginBottom: hp(spacing.md),
  },
  detail: {
    color: colors.textLabel,
    fontSize: wp(typography.fontSize.label),
    lineHeight: wp(typography.fontSize.label) * typography.lineHeight.normal,
  },
  facts: {
    marginTop: hp(spacing.xl),
    gap: hp(spacing.md),
  },
  /** One height for all three, down to their padding. */
  fact: {
    minHeight: hp(96),
    justifyContent: 'center',
  },
  triggers: {
    marginTop: hp(spacing.xl),
    gap: hp(spacing.md),
  },
});

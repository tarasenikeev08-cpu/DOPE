/**
 * One practice's review.
 *
 * The card has three shapes, and the LOW-DATA ones carry the weight — most
 * users are below the threshold most of the time, so "not enough yet" is the
 * default state rather than an afterthought. It states the count and what is
 * still needed, so waiting feels like progress rather than a dead end.
 *
 * Above the threshold the two averages are shown at equal size. Neither is
 * styled as the good one: making the higher number accent-coloured would do
 * the attributing that the copy carefully avoids.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Card } from '../../../components/Card';
import { TierChip } from '../../../components/TierChip';
import { colors, radius, spacing, typography } from '../../../theme';
import { hp, wp } from '../../../utils/proportions';
import {
  MIN_KEPT_DAYS,
  STANDING_CAVEAT,
  comparisonSentence,
  overlapSentence,
  spanSentence,
  waitingSentence,
  type PracticeReviewRow,
} from '../practiceReviewViewModel';

/** The two averages, side by side and equally weighted. */
function Figures({ row }: { row: PracticeReviewRow }) {
  const sides = [
    {
      value: row.keptAverage,
      label: `On the ${row.keptDays} days you kept it`,
    },
    { value: row.otherAverage, label: `On the other ${row.otherDays} days` },
  ];

  return (
    <View style={styles.figures}>
      {sides.map((side, index) => (
        <View key={side.label} style={styles.figure}>
          {index > 0 ? <View style={styles.figureRule} /> : null}
          <Text style={styles.figureValue}>{side.value}</Text>
          <Text style={styles.figureLabel}>{side.label}</Text>
        </View>
      ))}
    </View>
  );
}

/** Progress toward the threshold, so the wait has a shape. */
function Progress({ kept }: { kept: number }) {
  return (
    <View
      style={styles.pips}
      accessible
      accessibilityLabel={`${kept} of ${MIN_KEPT_DAYS} days logged`}
    >
      {Array.from({ length: MIN_KEPT_DAYS }, (_, index) => (
        <View
          key={index}
          style={[styles.pip, index < kept ? styles.pipFilled : null]}
        />
      ))}
    </View>
  );
}

export function PracticeReviewCard({ row }: { row: PracticeReviewRow }) {
  const overlap = overlapSentence(row);
  const isReady = row.state === 'ready';

  return (
    <Card style={styles.card}>
      <View style={styles.head}>
        <Text style={styles.name} numberOfLines={2}>
          {row.name}
        </Text>
        <TierChip tier={row.tier} />
      </View>

      {isReady ? (
        <>
          <Figures row={row} />

          {row.pointsApart !== null ? (
            <Text style={styles.apart}>
              {row.higherSide === 'level'
                ? 'The two averages are level.'
                : `${row.pointsApart} ${
                    row.pointsApart === 1 ? 'point' : 'points'
                  } apart — higher on ${
                    row.higherSide === 'kept'
                      ? 'the days you kept it'
                      : 'the other days'
                  }.`}
            </Text>
          ) : null}

          <Text style={styles.sentence}>{comparisonSentence(row)}</Text>
        </>
      ) : (
        <View style={styles.waiting}>
          <Text style={styles.sentence}>{waitingSentence(row)}</Text>
          {row.state === 'too_few_kept' ? (
            <Progress kept={row.keptDays} />
          ) : null}
        </View>
      )}

      {/*
        Overlap is reported whether or not the comparison is ready: it is the
        normal case, and a user should learn early that several practices at
        once makes any difference unattributable.
      */}
      {overlap ? <Text style={styles.overlap}>{overlap}</Text> : null}

      {row.spans.length > 0 ? (
        <View style={styles.spans}>
          {row.spans.map(span => (
            <View key={span.adoptionId} style={styles.span}>
              <Text style={styles.spanHead}>
                {`The run of ${span.startedOn} to ${span.endsOn}`}
              </Text>
              <Text style={styles.sentence}>{spanSentence(span)}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {isReady ? <Text style={styles.caveat}>{STANDING_CAVEAT}</Text> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.sm,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  name: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.body),
    fontWeight: typography.fontWeight.medium,
    letterSpacing: typography.letterSpacing.tight,
  },
  figures: {
    flexDirection: 'row',
    marginTop: hp(2),
  },
  figure: {
    flex: 1,
    gap: hp(2),
    paddingRight: spacing.md,
  },
  figureRule: {
    position: 'absolute',
    left: 0,
    top: hp(2),
    bottom: hp(2),
    width: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },
  figureValue: {
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.h2),
    fontWeight: typography.fontWeight.semibold,
    letterSpacing: typography.letterSpacing.tight,
    ...typography.tabularNums,
  },
  figureLabel: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    lineHeight: wp(typography.fontSize.micro) * typography.lineHeight.normal,
  },
  apart: {
    color: colors.textSecondary,
    fontSize: wp(typography.fontSize.label),
    fontWeight: typography.fontWeight.medium,
  },
  sentence: {
    color: colors.textSecondary,
    fontSize: wp(typography.fontSize.label),
    lineHeight: wp(typography.fontSize.label) * typography.lineHeight.normal,
  },
  waiting: {
    gap: spacing.sm,
  },
  pips: {
    flexDirection: 'row',
    gap: wp(5),
  },
  pip: {
    flex: 1,
    height: hp(3),
    borderRadius: radius.pill,
    backgroundColor: colors.progressTrack,
  },
  pipFilled: {
    backgroundColor: colors.progressFill,
  },
  overlap: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    lineHeight: wp(typography.fontSize.micro) * typography.lineHeight.normal,
  },
  spans: {
    gap: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
  },
  span: {
    gap: hp(2),
  },
  spanHead: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    fontWeight: typography.fontWeight.semibold,
    letterSpacing: typography.letterSpacing.wide,
  },
  caveat: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    lineHeight: wp(typography.fontSize.micro) * typography.lineHeight.normal,
    borderLeftWidth: 2,
    borderLeftColor: colors.border,
    paddingLeft: spacing.sm,
    marginTop: hp(2),
  },
});

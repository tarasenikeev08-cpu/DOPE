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
import { Eyebrow } from '../../../components/Eyebrow';
import { Stat } from '../../../components/Stat';
import {
  colors,
  radius,
  spacing,
  typography,
  useSection,
} from '../../../theme';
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
      {sides.map(side => (
        <View key={side.label} style={styles.figure}>
          <Stat label={side.label} value={String(side.value)} size="md" />
        </View>
      ))}
    </View>
  );
}

/** Progress toward the threshold, so the wait has a shape. */
function Progress({ kept }: { kept: number }) {
  const section = useSection();
  return (
    <View
      style={styles.pips}
      accessible
      accessibilityLabel={`${kept} of ${MIN_KEPT_DAYS} days logged`}
    >
      {Array.from({ length: MIN_KEPT_DAYS }, (_, index) => (
        <View
          key={index}
          style={[
            styles.pip,
            index < kept
              ? { backgroundColor: section.fill }
              : styles.pipPending,
          ]}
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
              <Eyebrow>
                {`The run of ${span.startedOn} to ${span.endsOn}`}
              </Eyebrow>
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
    flexWrap: 'wrap',
    // The labels wrap to different heights; the numbers share a baseline.
    alignItems: 'flex-end',
    gap: spacing.md,
    marginTop: hp(spacing.xs),
  },
  figure: {
    flex: 1,
    minWidth: wp(120),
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
    gap: wp(spacing.xs),
  },
  pip: {
    flex: 1,
    height: hp(spacing.sm),
    borderRadius: radius.pill,
  },
  pipPending: {
    borderWidth: 1.5,
    borderColor: colors.progressTrack,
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
    gap: hp(spacing.xs),
  },
  caveat: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    lineHeight: wp(typography.fontSize.micro) * typography.lineHeight.normal,
    borderLeftWidth: 2,
    borderLeftColor: colors.border,
    paddingLeft: spacing.sm,
    marginTop: hp(spacing.xs),
  },
});

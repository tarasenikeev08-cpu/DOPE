/**
 * Practice review — what the user's days looked like around each practice.
 *
 * Named "review" rather than "effect" or "impact" on purpose: the screen's
 * title is the first piece of copy a user reads, and it should not be the one
 * place that promises more than the numbers can deliver.
 *
 * The overview at the top answers the question most users will have most of
 * the time, which is not "what did this do" but "is there enough here yet".
 */
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { EmptyState } from '../../components/EmptyState';
import { Eyebrow } from '../../components/Eyebrow';
import { Screen } from '../../components/layout/Screen';
import { colors, spacing, typography } from '../../theme';
import { hp, wp } from '../../utils/proportions';
import { Routes } from '../../navigation/routes';
import type { RootStackNavigationProp } from '../../navigation/types';
import { PracticeReviewCard } from './components/PracticeReviewCard';
import {
  MIN_KEPT_DAYS,
  type PracticeReviewModel,
} from './practiceReviewViewModel';
import { usePracticeReview } from './usePracticeReview';

/** The overview line: how much of this screen is actually readable yet. */
function overviewSentence(model: PracticeReviewModel): string {
  if (model.readyCount === 0) {
    return (
      `Nothing has enough days behind it yet. A practice needs ${MIN_KEPT_DAYS} ` +
      `logged days, and ${MIN_KEPT_DAYS} other scored days to set them against.`
    );
  }
  const practice = model.readyCount === 1 ? 'practice has' : 'practices have';
  return `${model.readyCount} of your ${model.loggedCount} ${practice} enough days behind them.`;
}

export function PracticeReviewScreen() {
  const state = usePracticeReview();
  const navigation = useNavigation<RootStackNavigationProp>();
  const model = state.model;

  return (
    // No 'top' edge: the stack header already clears the status bar.
    <Screen section="journal" edges={['left', 'right', 'bottom']}>
      {/* THE single flex region */}
      <View style={styles.body}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.lede}>
            What your days looked like around each practice. These are
            descriptions of your own days, not findings.
          </Text>

          {state.status === 'error' && state.message ? (
            <Text style={styles.error}>{state.message}</Text>
          ) : null}

          {model === null ? (
            <EmptyState
              title={
                state.status === 'error' ? 'Couldn’t load this' : 'Loading…'
              }
            />
          ) : model.rows.length === 0 ? (
            <>
              <EmptyState
                title="Nothing logged yet"
                message="Adopt a practice and log it as you go. Once there are enough days, this is where they appear."
              />
              {/*
                An empty state that tells you to go and do something should
                let you go and do it — without this the screen is a dead end.
              */}
              <Button
                label="Browse practices"
                variant="ghost"
                onPress={() => navigation.navigate(Routes.ActivityLibrary)}
              />
            </>
          ) : (
            <>
              <Card style={styles.overview}>
                <Eyebrow>Where you are</Eyebrow>
                <Text style={styles.overviewText}>
                  {overviewSentence(model)}
                </Text>
                <Text style={styles.overviewFoot}>
                  {`Built from ${model.settledDays} scored ${
                    model.settledDays === 1 ? 'day' : 'days'
                  } in the last ${
                    model.rangeDays
                  }. Days while your score was still settling are left out.`}
                </Text>
              </Card>

              {model.rows.map(row => (
                <PracticeReviewCard key={row.activityId} row={row} />
              ))}
            </>
          )}
        </ScrollView>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: {
    flex: 1,
    minHeight: hp(spacing.md),
  },
  scroll: {
    paddingTop: spacing.md,
    paddingBottom: hp(spacing.xl),
    gap: spacing.sm,
  },
  lede: {
    color: colors.textSecondary,
    fontSize: wp(typography.fontSize.label),
    lineHeight: wp(typography.fontSize.label) * typography.lineHeight.normal,
    marginBottom: spacing.sm,
  },
  error: {
    color: colors.danger,
    fontSize: wp(typography.fontSize.micro),
  },
  overview: {
    gap: spacing.xs,
  },
  overviewText: {
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.label),
    lineHeight: wp(typography.fontSize.label) * typography.lineHeight.normal,
  },
  overviewFoot: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    lineHeight: wp(typography.fontSize.micro) * typography.lineHeight.normal,
  },
});

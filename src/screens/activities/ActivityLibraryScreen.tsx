/**
 * The library — everything on offer, grouped by what it asks of you.
 *
 * Browsing is NOT the rotation. The rules in rotation.ts decide what to put
 * in front of someone unprompted; here the user is looking deliberately, so
 * they see the whole shelf and choose for themselves. The only thing the
 * screen withholds is a second copy of something already running.
 */
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Eyebrow } from '../../components/Eyebrow';
import { Screen } from '../../components/layout/Screen';
import { ACTIVITY_TIERS, activitiesByTier } from '../../activities/library';
import { TIER_LABELS } from '../../activities/library';
import type { ActivityTier } from '../../data/models';
import { colors, spacing, typography } from '../../theme';
import { hp, wp } from '../../utils/proportions';
import { ActivityCard } from './components/ActivityCard';
import { useActivities } from './useActivities';

/** What each tier is for, in the user's terms rather than the code's. */
const TIER_BLURBS: Record<ActivityTier, string> = {
  two_minute: 'Done before you have finished thinking about it.',
  one_day: 'A single day of deliberate effort.',
  multi_day: 'A commitment across several days, logged one day at a time.',
};

export function ActivityLibraryScreen() {
  const [state, actions] = useActivities();
  const { snapshot, busy } = state;

  const running = new Set(snapshot.runningIds);
  const adopted = new Set(snapshot.adoptedIds);
  const dismissed = new Set(snapshot.dismissedIds);

  return (
    // No 'top' edge: the stack header already clears the status bar.
    <Screen edges={['left', 'right', 'bottom']}>
      {/* THE single flex region */}
      <View style={styles.body}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.lede}>
            Small practices to try alongside the app. Pick one, log it as you
            go, and later you will be able to see what it did to your score.
          </Text>

          {state.status === 'error' && state.message ? (
            <Text style={styles.error}>{state.message}</Text>
          ) : null}

          {ACTIVITY_TIERS.map(tier => (
            <View key={tier} style={styles.section}>
              <Eyebrow>{TIER_LABELS[tier]}</Eyebrow>
              <Text style={styles.blurb}>{TIER_BLURBS[tier]}</Text>

              {activitiesByTier(tier).map(activity => {
                const isRunning = running.has(activity.id);
                const wasAdopted = adopted.has(activity.id);
                // Dismissed items stay browsable and adoptable here — the
                // rule is never to SUGGEST them again, not to hide them from
                // someone who came looking.
                const wasDismissed = !wasAdopted && dismissed.has(activity.id);

                return (
                  <ActivityCard
                    key={activity.id}
                    activity={activity}
                    disabled={busy}
                    statusLabel={
                      isRunning
                        ? 'Running now'
                        : wasAdopted
                        ? 'You have done this one'
                        : wasDismissed
                        ? 'You passed on this one'
                        : undefined
                    }
                    onAdopt={
                      isRunning
                        ? undefined
                        : () => {
                            actions.adopt(activity);
                          }
                    }
                    adoptLabel={wasAdopted ? 'Do it again' : 'Adopt'}
                  />
                );
              })}
            </View>
          ))}
        </ScrollView>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: {
    flex: 1,
    minHeight: hp(12),
  },
  scroll: {
    paddingTop: spacing.md,
    paddingBottom: hp(32),
    gap: spacing.xl,
  },
  lede: {
    color: colors.textSecondary,
    fontSize: wp(typography.fontSize.label),
    lineHeight: wp(typography.fontSize.label) * typography.lineHeight.normal,
  },
  error: {
    color: colors.danger,
    fontSize: wp(typography.fontSize.micro),
  },
  section: {
    gap: spacing.sm,
  },
  blurb: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    lineHeight: wp(typography.fontSize.micro) * typography.lineHeight.normal,
    marginBottom: hp(2),
  },
});

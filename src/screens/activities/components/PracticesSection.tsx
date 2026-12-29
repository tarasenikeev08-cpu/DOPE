/**
 * The practices block on the Journal screen.
 *
 * WHY THE JOURNAL AND NOT HOME — the decision this file exists to carry:
 *
 * Home is a STATUS surface. Everything on it reports: the score, routine
 * progress, block status. Nothing on it asks for anything new. Putting a
 * "try this" card there would turn the dashboard into something that
 * solicits, and Home is glanced at many times a day — and mirrored on the
 * widget — so the same prompt would be seen over and over until it read as
 * pressure. That is the gamified register this app deliberately avoids.
 *
 * The Journal is opened once, deliberately, in the mode where the user is
 * already recording how the day went. A suggestion there arrives while they
 * are thinking about exactly this question. And the clinching reason: the
 * practice LOG belongs beside the daily check-in, because both are
 * self-recorded once a day. Putting the suggestion anywhere other than where
 * the logging happens would split one activity across two screens.
 *
 * Home's existing nudge stays what it is: a reminder about commitments the
 * user ALREADY made, never an invitation to make a new one.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '../../../components/Button';
import { Card } from '../../../components/Card';
import { Eyebrow } from '../../../components/Eyebrow';
import { SectionHeading } from '../../../components/SectionHeading';
import type {
  ActivityDayStatus,
  ActivityDefinition,
} from '../../../data/models';
import type { ActivityDayView, RotationBlock } from '../../../activities';
import { colors, spacing, typography } from '../../../theme';
import { hp, wp } from '../../../utils/proportions';
import { ActivityCard } from './ActivityCard';
import { PracticeRow } from './PracticeRow';

/** Why nothing is being offered, in the user's terms. */
const BLOCK_COPY: Record<RotationBlock, string | null> = {
  none: null,
  all_seen: 'You have been through everything in the library for now.',
  high_effort_running:
    'Nothing new while you have a commitment running — finish this one first.',
  multi_day_running:
    'Nothing new while a multi-day practice is running — one at a time.',
};

export type PracticesSectionProps = {
  today: ActivityDayView[];
  suggestion: ActivityDefinition | null;
  blockedBy: RotationBlock;
  busy: boolean;
  onSet: (adoptionId: string, status: ActivityDayStatus) => void;
  onClear: (adoptionId: string) => void;
  onAdopt: (activity: ActivityDefinition) => void;
  onDismiss: (activityId: string) => void;
  onBrowse: () => void;
  onReview: () => void;
  /** Hidden until there is something logged to review. */
  canReview: boolean;
};

export function PracticesSection({
  today,
  suggestion,
  blockedBy,
  busy,
  onSet,
  onClear,
  onAdopt,
  onDismiss,
  onBrowse,
  onReview,
  canReview,
}: PracticesSectionProps) {
  const blockCopy = BLOCK_COPY[blockedBy];

  return (
    <View style={styles.section}>
      <SectionHeading>Practices</SectionHeading>

      {today.length > 0 ? (
        <Card style={styles.logCard}>
          {today.map((view, index) => (
            <View key={view.adoption.id}>
              {index > 0 ? <View style={styles.divider} /> : null}
              <PracticeRow
                view={view}
                disabled={busy}
                onSet={status => onSet(view.adoption.id, status)}
                onClear={() => onClear(view.adoption.id)}
              />
            </View>
          ))}
        </Card>
      ) : null}

      {suggestion ? (
        <View style={styles.suggestion}>
          <Eyebrow asHeading style={styles.suggestionLead}>
            {today.length > 0 ? 'Also worth trying' : 'Worth trying'}
          </Eyebrow>
          <ActivityCard
            activity={suggestion}
            disabled={busy}
            onAdopt={() => onAdopt(suggestion)}
            onDismiss={() => onDismiss(suggestion.id)}
          />
        </View>
      ) : blockCopy && today.length > 0 ? (
        // Only explain the absence when something IS running — on a blank
        // first run the silence needs no justification, it needs a prompt.
        <Text style={styles.blocked}>{blockCopy}</Text>
      ) : null}

      <View style={styles.links}>
        <Button
          label="Browse practices"
          variant="ghost"
          onPress={onBrowse}
          disabled={busy}
          style={styles.link}
        />
        {/*
          Only once something has been logged. Before that the review screen
          has nothing to say, and offering it would promise a payoff the data
          cannot give yet.
        */}
        {canReview ? (
          <Button
            label="See your days"
            variant="ghost"
            onPress={onReview}
            disabled={busy}
            style={styles.link}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    // A new subject, so further from the note above than the fields are apart.
    marginTop: hp(28),
    gap: spacing.sm,
  },
  logCard: {
    paddingVertical: hp(2),
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },
  suggestion: {
    gap: spacing.xs,
  },
  suggestionLead: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    fontWeight: typography.fontWeight.medium,
    letterSpacing: typography.letterSpacing.wide,
  },
  links: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  link: {
    flex: 1,
  },
  blocked: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    lineHeight: wp(typography.fontSize.micro) * typography.lineHeight.normal,
  },
});

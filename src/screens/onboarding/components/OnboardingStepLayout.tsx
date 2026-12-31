/**
 * OnboardingStepLayout — the frame every onboarding step uses.
 *
 * One implementation, five uses, so the flow feels like one thing rather than
 * five screens that happen to follow each other. It owns the progress
 * indicator, back and skip affordances, and the layout contract:
 *
 *   header (progress + skip) -> title block -> ONE flex region -> actions
 *
 * The flex region holds the step's content and scrolls if that content is
 * taller than the screen. On the opening step there is no content, so the same
 * region simply pushes the call to action to the bottom.
 */
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Screen } from '../../../components/layout/Screen';
import { Button } from '../../../components/Button';
import { Eyebrow } from '../../../components/Eyebrow';
import {
  colors,
  radius,
  spacing,
  typography,
  useSection,
} from '../../../theme';
import { hp, wp } from '../../../utils/proportions';
import { ONBOARDING_STEP_COUNT } from '../onboardingContent';

export type OnboardingStepLayoutProps = {
  /** 1-based. */
  step: number;
  title: string;
  subtitle?: string;
  children?: React.ReactNode;
  primaryLabel: string;
  onPrimary: () => void;
  primaryDisabled?: boolean;
  /** Shown top-right. Omit for steps where skipping makes no sense. */
  onSkip?: () => void;
  skipLabel?: string;
  onBack?: () => void;
  /** Why the last save failed. Shown beside the button that retries it. */
  error?: string | null;
  /** Small print under the actions, e.g. a privacy note. */
  footnote?: string;
};

export function OnboardingStepLayout({
  step,
  title,
  subtitle,
  children,
  primaryLabel,
  onPrimary,
  primaryDisabled = false,
  onSkip,
  skipLabel = 'Skip',
  onBack,
  error,
  footnote,
}: OnboardingStepLayoutProps) {
  return (
    // 'bottom' included, unlike the tab screens: onboarding is a full-screen
    // flow with no tab bar beneath it, so without the bottom inset the primary
    // action — the only way forward — sits in the home-indicator region.
    <Screen section="home" edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.header}>
        {onBack ? (
          <Pressable
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            hitSlop={{ top: 16, bottom: 16, left: 12, right: 12 }}
          >
            {({ pressed }) => (
              <Eyebrow
                color={pressed ? colors.textSecondary : colors.textMuted}
              >
                Back
              </Eyebrow>
            )}
          </Pressable>
        ) : (
          <View />
        )}

        {onSkip ? (
          <Pressable
            onPress={onSkip}
            accessibilityRole="button"
            accessibilityLabel={skipLabel}
            hitSlop={{ top: 16, bottom: 16, left: 12, right: 12 }}
          >
            {({ pressed }) => (
              <Eyebrow
                color={pressed ? colors.textSecondary : colors.textMuted}
              >
                {skipLabel}
              </Eyebrow>
            )}
          </Pressable>
        ) : (
          <View />
        )}
      </View>

      <View
        style={styles.progress}
        accessibilityRole="progressbar"
        accessibilityLabel={`Step ${step} of ${ONBOARDING_STEP_COUNT}`}
      >
        {Array.from({ length: ONBOARDING_STEP_COUNT }, (_, index) => (
          <Tick key={index} done={index < step} />
        ))}
      </View>

      <View style={styles.titleBlock}>
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>

      {/* THE single flex region */}
      <View style={styles.body}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
      </View>

      <View style={styles.actions}>
        {error ? (
          <Text style={styles.error} accessibilityRole="alert">
            {error}
          </Text>
        ) : null}
        <Button
          label={primaryLabel}
          onPress={onPrimary}
          disabled={primaryDisabled}
        />
        {footnote ? <Text style={styles.footnote}>{footnote}</Text> : null}
      </View>
    </Screen>
  );
}

/** Inside Screen, so it can ask which section it is in. */
function Tick({ done }: { done: boolean }) {
  const section = useSection();
  return (
    <View
      style={[
        styles.tick,
        done ? { backgroundColor: section.fill } : styles.tickPending,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: hp(spacing.xl),
  },
  progress: {
    flexDirection: 'row',
    gap: wp(spacing.xs),
    marginTop: hp(spacing.xs),
  },
  tick: {
    flex: 1,
    height: hp(spacing.xs),
    borderRadius: radius.pill,
  },
  tickPending: {
    backgroundColor: colors.progressTrack,
  },
  titleBlock: {
    marginTop: hp(spacing.lg),
    gap: spacing.sm,
  },
  title: {
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.h1),
    fontWeight: typography.fontWeight.semibold,
    letterSpacing: typography.letterSpacing.tight,
  },
  subtitle: {
    color: colors.textSecondary,
    fontSize: wp(typography.fontSize.body),
    lineHeight: wp(typography.fontSize.body) * typography.lineHeight.normal,
  },
  body: {
    flex: 1,
    minHeight: hp(spacing.md),
  },
  scroll: {
    paddingTop: hp(spacing.lg),
    paddingBottom: spacing.md,
  },
  actions: {
    gap: spacing.sm,
    // Small, on top of the safe-area bottom inset the Screen now applies.
    paddingBottom: spacing.sm,
  },
  error: {
    color: colors.danger,
    fontSize: wp(typography.fontSize.label),
    marginBottom: spacing.sm,
  },
  footnote: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    textAlign: 'center',
    lineHeight: wp(typography.fontSize.micro) * typography.lineHeight.normal,
  },
});

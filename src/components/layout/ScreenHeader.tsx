/**
 * ScreenHeader — the one header idiom.
 *
 * There used to be two, splitting the four tab screens down the middle:
 *
 *   Home, Journal      a date at `label` size in medium weight, no heading role
 *   Routine, Sound     a title at `h3` in semibold, plus a subtitle
 *
 * Same job, two type treatments, and a screen reader could only find a heading
 * on half of them. The date IS the title on a screen about a day, and the
 * save-state line IS the subtitle — so they are the same component with
 * different words, not two components.
 *
 * `title` carries accessibilityRole="header", which is what makes heading
 * navigation work; the subtitle deliberately does not, so it is read as the
 * heading's context rather than as a second heading.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, spacing, typography } from '../../theme';
import { hp, wp } from '../../utils/proportions';

type ScreenHeaderProps = {
  title: string;
  /** One line of context. Never clamped: it can carry a save state or error. */
  subtitle?: string | React.ReactNode;
  /** A control pinned to the right of the title, e.g. Home's Settings button. */
  trailing?: React.ReactNode;
};

export function ScreenHeader({
  title,
  subtitle,
  trailing,
}: ScreenHeaderProps) {
  return (
    <View style={styles.header}>
      <View style={styles.titleRow}>
        <Text
          style={styles.title}
          accessibilityRole="header"
          maxFontSizeMultiplier={1.8}
        >
          {title}
        </Text>
        {trailing}
      </View>
      {typeof subtitle === 'string' ? (
        <Text style={styles.subtitle}>{subtitle}</Text>
      ) : (
        subtitle ?? null
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: hp(4),
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  title: {
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.h3),
    fontWeight: typography.fontWeight.semibold,
    letterSpacing: typography.letterSpacing.tight,
    flexShrink: 1,
  },
  subtitle: {
    color: colors.textLabel,
    fontSize: wp(typography.fontSize.micro),
    letterSpacing: typography.letterSpacing.label,
  },
});

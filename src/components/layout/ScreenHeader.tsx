/**
 * ScreenHeader — the one header idiom.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * WHAT WAS ACTUALLY DIFFERENT BETWEEN THE TWO IDIOMS
 * ══════════════════════════════════════════════════════════════════════════
 * Only the TYPE. All four tab screens already shared this structure:
 *
 *   flexDirection: 'row', justifyContent: 'space-between',
 *   alignItems: 'baseline' | 'center', minHeight: hp(40)
 *
 * — a title on the left and one companion item on the right, on a shared
 * baseline, in a band of reserved height. What differed was that Home set its
 * date at `label`/medium while Journal, Routine and Sound set their titles at
 * `h3`/semibold. Unifying on `h3`/semibold is the whole resolution.
 *
 * An earlier pass stacked the subtitle BELOW the title and dropped the
 * minHeight, which turned Routine's and Sound's single-line headers into two
 * lines and let every screen's header height float with its content. Both are
 * restored here: one row, one reserved band.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * WHY minHeight AND NOT height
 * ══════════════════════════════════════════════════════════════════════════
 * hp(40) RESERVES the band so the content below starts at the same place on
 * every screen and in every state — Routine's companion text changes between
 * a date and a block count, and Journal's carries a save state that can turn
 * into a wrapped error. A fixed height would clip those; a minHeight lets the
 * band grow and keeps the rhythm identical until it has to.
 *
 * `title` carries accessibilityRole="header", which is what makes heading
 * navigation work; the companion text deliberately does not, so it is read as
 * the heading's context rather than as a second heading.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, spacing, typography } from '../../theme';
import { hp, wp } from '../../utils/proportions';

type ScreenHeaderProps = {
  title: string;
  /**
   * One line of context, to the right of the title. Never clamped: it can
   * carry a save state or an error message.
   */
  subtitle?: string | React.ReactNode;
  /**
   * A control in the same slot, e.g. Home's Settings button. Centre-aligned
   * rather than baseline-aligned, because a control has no text baseline to
   * share. Mutually exclusive with `subtitle`.
   */
  trailing?: React.ReactNode;
};

export function ScreenHeader({ title, subtitle, trailing }: ScreenHeaderProps) {
  return (
    <View
      style={[styles.header, trailing ? styles.alignCentre : styles.alignBase]}
    >
      <Text
        style={styles.title}
        accessibilityRole="header"
        maxFontSizeMultiplier={1.8}
      >
        {title}
      </Text>
      {trailing ??
        (typeof subtitle === 'string' ? (
          <Text style={styles.subtitle}>{subtitle}</Text>
        ) : (
          subtitle ?? null
        ))}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    // Reserved band — see the note above. At the largest type sizes the
    // companion does not fit beside the title and goes underneath.
    minHeight: hp(40),
    flexWrap: 'wrap',
    columnGap: spacing.md,
    rowGap: hp(spacing.xs),
    // Inside the reserved band at ordinary sizes; keeps the gap once it grows.
    paddingBottom: hp(spacing.sm),
  },
  alignBase: {
    alignItems: 'baseline',
  },
  alignCentre: {
    alignItems: 'center',
  },
  title: {
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.h3),
    fontWeight: typography.fontWeight.semibold,
    letterSpacing: typography.letterSpacing.tight,
    // Yields to the companion item rather than pushing it off the row.
    flexShrink: 1,
  },
  subtitle: {
    color: colors.textLabel,
    fontSize: wp(typography.fontSize.micro),
    flexShrink: 1,
    textAlign: 'right',
  },
});

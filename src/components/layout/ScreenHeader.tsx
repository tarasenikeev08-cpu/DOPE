/**
 * ScreenHeader — the one header idiom.
 *
 * A small tracked-out label naming the screen on the left, and at most one
 * companion on the right: a line of context, or a `TextAction`. Both are the
 * same size and share one centre line. The largest thing on a screen is its
 * number, so the title does not compete with it.
 *
 * The band has a MINIMUM height, so the content below starts at the same place
 * on every screen, and it can still grow: Journal's companion carries a save
 * state that can turn into a wrapped error message.
 *
 * `title` carries accessibilityRole="header", which is what makes heading
 * navigation work. The companion deliberately does not, so it is read as the
 * heading's context rather than as a second heading.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, spacing, typography } from '../../theme';
import { hp, touchHeight, wp } from '../../utils/proportions';
import { Eyebrow } from '../Eyebrow';

type ScreenHeaderProps = {
  title: string;
  /** For a title that is abbreviated on screen, such as a date. */
  titleLabel?: string;
  /**
   * One line of context, to the right of the title. Never clamped: it can
   * carry a save state or an error message.
   */
  subtitle?: string | React.ReactNode;
  /** A control in the same slot. Mutually exclusive with `subtitle`. */
  trailing?: React.ReactNode;
};

export function ScreenHeader({
  title,
  titleLabel,
  subtitle,
  trailing,
}: ScreenHeaderProps) {
  return (
    <View style={styles.header}>
      <Eyebrow
        asHeading
        color={colors.textSecondary}
        accessibilityLabel={titleLabel}
        style={styles.title}
      >
        {title}
      </Eyebrow>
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
    alignItems: 'center',
    minHeight: touchHeight(44),
    // At the largest type sizes the companion does not fit beside the title
    // and goes underneath.
    flexWrap: 'wrap',
    alignContent: 'center',
    columnGap: spacing.md,
    rowGap: hp(spacing.xs),
  },
  title: {
    // Yields to the companion rather than pushing it off the row.
    flexShrink: 1,
  },
  subtitle: {
    color: colors.textLabel,
    fontSize: wp(typography.fontSize.caption),
    flexShrink: 1,
    textAlign: 'right',
  },
});

/**
 * SectionHeading — the top heading tier inside a scrolling screen.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * WHY THIS EXISTS
 * ══════════════════════════════════════════════════════════════════════════
 * The activity library and the Journal's practices block had NO heading tier
 * at all. Both ran on three type steps — body, label, micro — with every group
 * introduced by the same small uppercase eyebrow. Visually there was nothing
 * to say "this is a section and these cards are inside it", and for a screen
 * reader there was no heading to navigate to: the only way through a library
 * of a dozen practices was to swipe past every card in order.
 *
 * Two tiers now, which is enough and no more:
 *
 *   SectionHeading       h3, semibold, primary ink   — names a section
 *   Eyebrow asHeading    10px, tracked, section hue  — names a group inside it
 *
 * Both carry accessibilityRole="header". A plain Eyebrow still does not, so a
 * label that merely names the value beside it is not promoted to a heading.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, spacing, typography } from '../theme';
import { hp, wp } from '../utils/proportions';

type SectionHeadingProps = {
  children: string;
  /** One line under the heading. Not a heading itself. */
  blurb?: string;
};

export function SectionHeading({ children, blurb }: SectionHeadingProps) {
  return (
    <View style={styles.group}>
      <Text
        style={styles.heading}
        accessibilityRole="header"
        maxFontSizeMultiplier={1.8}
      >
        {children}
      </Text>
      {blurb ? <Text style={styles.blurb}>{blurb}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    gap: hp(spacing.xs),
  },
  heading: {
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.h3),
    fontWeight: typography.fontWeight.semibold,
    letterSpacing: typography.letterSpacing.tight,
  },
  blurb: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    lineHeight: wp(typography.fontSize.micro) * typography.lineHeight.normal,
  },
});

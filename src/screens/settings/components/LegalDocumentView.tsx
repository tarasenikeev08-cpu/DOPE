/**
 * LegalDocumentView — renders a LegalDocument.
 *
 * One component for all three documents, so Privacy, Terms and Disclaimer
 * cannot drift apart typographically. The stack header supplies the title and
 * the back button, so this is purely the body.
 *
 * While a document is a draft it says so at the top and lists what still has to
 * be filled in — an unfinished blank should be impossible to miss rather than
 * something that quietly reaches the App Store.
 */
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Screen } from '../../../components/layout/Screen';
import { Card } from '../../../components/Card';
import { Eyebrow } from '../../../components/Eyebrow';
import { colors, spacing, typography } from '../../../theme';
import { hp, wp } from '../../../utils/proportions';
import type { LegalDocument } from '../../../legal';

export function LegalDocumentView({ document }: { document: LegalDocument }) {
  return (
    // No 'top' edge: the stack header already clears the status bar.
    <Screen edges={['left', 'right', 'bottom']}>
      {/* THE single flex region */}
      <View style={styles.body}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
        >
          {document.isDraft ? (
            <Card attention style={styles.draft}>
              <Eyebrow color={colors.attentionText}>Draft — for review</Eyebrow>
              <Text style={styles.draftText}>
                This text has not been reviewed or published yet. It must be
                checked before release.
              </Text>
              {document.placeholders.length > 0 ? (
                <View style={styles.placeholders}>
                  {document.placeholders.map(item => (
                    <Text key={item} style={styles.placeholder}>
                      {`· ${item}`}
                    </Text>
                  ))}
                </View>
              ) : null}
            </Card>
          ) : null}

          <Text style={styles.summary}>{document.summary}</Text>
          <Text style={styles.updated}>{document.lastUpdated}</Text>

          {document.sections.map(section => (
            <View key={section.heading} style={styles.section}>
              <Text style={styles.heading} accessibilityRole="header">
                {section.heading}
              </Text>
              {section.paragraphs.map(paragraph => (
                <Text key={paragraph} style={styles.paragraph}>
                  {paragraph}
                </Text>
              ))}
              {section.bullets?.map(bullet => (
                <View key={bullet} style={styles.bulletRow}>
                  <Text style={styles.bulletMark}>·</Text>
                  <Text style={styles.bullet}>{bullet}</Text>
                </View>
              ))}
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
    minHeight: hp(spacing.md),
  },
  scroll: {
    paddingTop: spacing.md,
    paddingBottom: hp(spacing.xl),
    gap: spacing.md,
  },
  draft: {
    gap: spacing.xs,
  },
  draftText: {
    color: colors.textSecondary,
    fontSize: wp(typography.fontSize.micro),
    lineHeight: wp(typography.fontSize.micro) * typography.lineHeight.normal,
  },
  placeholders: {
    marginTop: hp(spacing.xs),
    gap: hp(spacing.xs),
  },
  placeholder: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
  },
  summary: {
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.body),
    fontWeight: typography.fontWeight.medium,
    lineHeight: wp(typography.fontSize.body) * typography.lineHeight.normal,
  },
  updated: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    marginTop: -spacing.sm,
  },
  section: {
    gap: spacing.sm,
    marginTop: hp(spacing.sm),
  },
  heading: {
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.h3),
    fontWeight: typography.fontWeight.semibold,
    letterSpacing: typography.letterSpacing.tight,
  },
  paragraph: {
    color: colors.textSecondary,
    fontSize: wp(typography.fontSize.label),
    lineHeight: wp(typography.fontSize.label) * typography.lineHeight.normal,
  },
  bulletRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  bulletMark: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.label),
  },
  bullet: {
    flex: 1,
    color: colors.textSecondary,
    fontSize: wp(typography.fontSize.label),
    lineHeight: wp(typography.fontSize.label) * typography.lineHeight.normal,
  },
});

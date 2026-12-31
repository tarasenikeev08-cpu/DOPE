/**
 * Blocker setup — where blocking will be configured once it exists.
 *
 * It does not exist yet, so there is nothing to configure and no control that
 * pretends otherwise. The screen says that, and shows the one real thing there
 * is to show: the categories picked during onboarding.
 */
import React, { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { BLOCKER_CATEGORIES } from '../../blocker/blockerIntent';
import { Card } from '../../components/Card';
import { Eyebrow } from '../../components/Eyebrow';
import { Screen } from '../../components/layout/Screen';
import { useDataLayer } from '../../data/DataProvider';
import { blockingCopy } from '../../features/blocking/blockingStatus';
import { colors, spacing, typography } from '../../theme';
import { hp, wp } from '../../utils/proportions';

export function BlockerSetupScreen() {
  const data = useDataLayer();
  const [chosen, setChosen] = useState<string[]>([]);
  const copy = blockingCopy();

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      data.settings
        .get('blockerIntent')
        .then(ids => {
          if (!cancelled) {
            setChosen(
              BLOCKER_CATEGORIES.filter(({ id }) => ids.includes(id)).map(
                ({ label }) => label,
              ),
            );
          }
        })
        .catch(() => undefined);
      return () => {
        cancelled = true;
      };
    }, [data]),
  );

  return (
    <Screen edges={['left', 'right', 'bottom']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        <Card style={styles.block}>
          <Text style={styles.headline} accessibilityRole="header">
            {copy.headline}
          </Text>
          <Text style={styles.body}>
            {copy.detail}. Blocking will run through Apple&rsquo;s Screen Time.
            Until then nothing on this device is blocked.
          </Text>
        </Card>

        <Card style={styles.block}>
          <Eyebrow asHeading>Categories you chose</Eyebrow>
          <Text style={styles.body}>
            {chosen.length === 0 ? 'None' : chosen.join(', ')}
          </Text>
        </Card>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingTop: hp(spacing.lg),
    paddingBottom: hp(spacing.xl),
    gap: spacing.sm,
  },
  block: {
    gap: spacing.sm,
  },
  headline: {
    color: colors.attentionText,
    fontSize: wp(typography.fontSize.h2),
    fontWeight: typography.fontWeight.semibold,
  },
  body: {
    color: colors.textSecondary,
    fontSize: wp(typography.fontSize.label),
    lineHeight: wp(typography.fontSize.label) * typography.lineHeight.normal,
  },
});

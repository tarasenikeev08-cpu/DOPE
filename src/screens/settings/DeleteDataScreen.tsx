/**
 * Delete my data — two deliberate steps, then an irreversible wipe.
 *
 * Step 1: tick "I understand", which is what enables the button. Step 2: a
 * system confirmation dialog. Both are required, because there is no undo and
 * no copy anywhere to restore from — the app is local-first, so a mistake here
 * is final in a way it would not be with a server-backed app.
 *
 * Afterwards the app is returned to a genuine first-run state by resetting
 * navigation to onboarding. No restart needed: the onboarding flag was one of
 * the rows that was deleted, so the app really is new again.
 */
import React, { useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Screen } from '../../components/layout/Screen';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { Eyebrow } from '../../components/Eyebrow';
import { useDataLayer } from '../../data/DataProvider';
import { colors, radius, spacing, typography } from '../../theme';
import { hp, touchHeight, wp } from '../../utils/proportions';
import { Routes } from '../../navigation/routes';
import type { RootStackNavigationProp } from '../../navigation/types';
import { useFocusScoreSync } from '../../scoring/FocusScoreSync';
import { deleteAllData } from './deleteAllData';

/** Exactly what goes, in the user's words rather than table names. */
const ERASED = [
  'Every daily check-in — moods, focus and urge ratings, triggers and notes',
  'Your routine, and every day you ticked a block off',
  'All focus and soundwave listening history',
  'Every Focus Score and the figures behind it',
  'Blocked-app open counts',
  'The practices you took on, and how each day went',
  'Your settings and the answers you gave during onboarding',
];

export function DeleteDataScreen() {
  const navigation = useNavigation<RootStackNavigationProp>();
  const data = useDataLayer();
  const { whenIdle } = useFocusScoreSync();
  const [understood, setUnderstood] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const erase = async () => {
    setBusy(true);
    setError(null);
    try {
      await deleteAllData(data, whenIdle);
      // Back to a clean first run, without needing a relaunch.
      navigation.reset({ index: 0, routes: [{ name: Routes.Onboarding }] });
    } catch (cause) {
      setError((cause as Error).message);
      setBusy(false);
    }
  };

  const confirm = () => {
    Alert.alert(
      'Delete everything?',
      'This erases all DOPE data on this device. It cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete everything',
          style: 'destructive',
          onPress: () => {
            erase();
          },
        },
      ],
    );
  };

  return (
    <Screen edges={['left', 'right', 'bottom']}>
      {/* THE single flex region */}
      <View style={styles.body}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.lede}>
            This erases everything DOPE has stored on this device. It cannot be
            undone.
          </Text>

          <Card style={styles.card}>
            <Eyebrow asHeading>What gets erased</Eyebrow>
            {ERASED.map(item => (
              <View key={item} style={styles.itemRow}>
                <Text style={styles.itemMark}>·</Text>
                <Text style={styles.item}>{item}</Text>
              </View>
            ))}
          </Card>

          <Card style={styles.card}>
            <Eyebrow asHeading>Worth knowing</Eyebrow>
            <Text style={styles.note}>
              DOPE never sends your data anywhere, so there is no copy for us to
              recover. If you back up this device, an earlier backup may still
              contain it. After deleting, DOPE starts again from scratch and
              takes you back through setup.
            </Text>
          </Card>
        </ScrollView>
      </View>

      <View style={styles.actions}>
        <Pressable
          onPress={() => setUnderstood(current => !current)}
          disabled={busy}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: understood, disabled: busy }}
          accessibilityLabel="I understand this cannot be undone"
          style={({ pressed }) => [
            styles.consentRow,
            pressed && styles.consentPressed,
          ]}
        >
          <View style={[styles.box, understood && styles.boxChecked]}>
            {understood ? <Text style={styles.check}>✓</Text> : null}
          </View>
          <Text style={styles.consentLabel}>
            I understand this cannot be undone
          </Text>
        </Pressable>

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Button
          label={busy ? 'Deleting…' : 'Delete everything permanently'}
          onPress={confirm}
          // Step one gates step two: the dialog cannot even be reached until
          // the consent box is ticked.
          disabled={!understood || busy}
        />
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
    paddingBottom: spacing.md,
    gap: spacing.md,
  },
  lede: {
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.body),
    fontWeight: typography.fontWeight.medium,
    lineHeight: wp(typography.fontSize.body) * typography.lineHeight.normal,
  },
  card: {
    gap: spacing.sm,
  },
  itemRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  itemMark: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.label),
  },
  item: {
    flex: 1,
    color: colors.textSecondary,
    fontSize: wp(typography.fontSize.label),
    lineHeight: wp(typography.fontSize.label) * typography.lineHeight.normal,
  },
  note: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    lineHeight: wp(typography.fontSize.micro) * typography.lineHeight.normal,
  },
  actions: {
    gap: spacing.md,
    paddingBottom: hp(10),
  },
  consentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: touchHeight(48),
  },
  consentPressed: {
    opacity: 0.7,
  },
  box: {
    width: wp(26),
    height: wp(26),
    borderRadius: radius.sm,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxChecked: {
    backgroundColor: colors.danger,
    borderColor: colors.danger,
  },
  check: {
    color: colors.textOnAccent,
    fontSize: wp(15),
    fontWeight: typography.fontWeight.bold,
    lineHeight: wp(15) * typography.lineHeight.tight,
  },
  consentLabel: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.label),
    fontWeight: typography.fontWeight.medium,
  },
  error: {
    color: colors.danger,
    fontSize: wp(typography.fontSize.micro),
  },
});

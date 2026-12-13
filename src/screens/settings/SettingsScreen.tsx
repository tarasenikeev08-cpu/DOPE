/**
 * Settings — WIRED to the real persistence layer.
 *
 * ON NOT INVENTING PREFERENCES: there are no toggles here. DOPE stores several
 * preference values (haptics, volume, notifications, a check-in reminder time)
 * but nothing in the app reads any of them yet, so a switch for one would be a
 * control that does nothing — the same dishonesty as a fake blocker button.
 * They get exposed when the behaviour behind them exists.
 *
 * Everything shown is therefore either a real navigation target, a real stored
 * value, or a real action.
 */
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Screen } from '../../components/layout/Screen';
import { Card } from '../../components/Card';
import { Eyebrow } from '../../components/Eyebrow';
import { SettingsRow } from '../../components/SettingsRow';
import { LATEST_SCHEMA_VERSION } from '../../data';
import { colors, spacing, typography } from '../../theme';
import { hp, wp } from '../../utils/proportions';
import { Routes } from '../../navigation/routes';
import type { RootStackNavigationProp } from '../../navigation/types';
import { useSettingsOverview } from './useSettingsOverview';
import { blockingCopy } from '../../features/blocking/blockingStatus';

export function SettingsScreen() {
  const navigation = useNavigation<RootStackNavigationProp>();
  const overview = useSettingsOverview();

  return (
    // No 'top' edge: the stack header already clears the status bar.
    <Screen edges={['left', 'right', 'bottom']}>
      {/* THE single flex region */}
      <View style={styles.body}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
        >
          <Section label="Your day">
            <SettingsRow
              label="Manage routine"
              detail={
                overview.routineBlockCount === 0
                  ? 'No blocks yet'
                  : `${overview.routineBlockCount} ${
                      overview.routineBlockCount === 1 ? 'block' : 'blocks'
                    }`
              }
              // Targets the tab explicitly: navigating to Main alone would
              // land on whichever tab was last open.
              onPress={() =>
                navigation.navigate(Routes.Main, { screen: Routes.Routine })
              }
            />
          </Section>

          <Section label="Blocking">
            <SettingsRow
              label="Manage blocks"
              detail="Not built yet. App blocking needs a native Screen Time module that does not exist in this build, and the Apple permission it depends on has not been applied for. Nothing for you to switch on."
              value={blockingCopy().short}
              disabled
            />
            <SettingsRow
              label="Categories you chose"
              detail="Saved from onboarding, ready for when blocking is switched on."
              value={
                overview.blockerIntentCount === 0
                  ? 'None'
                  : String(overview.blockerIntentCount)
              }
            />
          </Section>

          <Section label="Legal">
            <SettingsRow
              label="Privacy Policy"
              onPress={() => navigation.navigate(Routes.Privacy)}
            />
            <SettingsRow
              label="Terms of Use"
              onPress={() => navigation.navigate(Routes.Terms)}
            />
            <SettingsRow
              label="Disclaimer"
              detail="What the Focus Score is, and is not."
              onPress={() => navigation.navigate(Routes.Disclaimer)}
            />
          </Section>

          <Section label="Your data">
            <SettingsRow
              label="Delete my data"
              detail="Erases everything stored on this device. Cannot be undone."
              destructive
              onPress={() => navigation.navigate(Routes.DeleteData)}
            />
          </Section>

          <Section label="About">
            <SettingsRow
              label="Stored on this device"
              value={`${overview.recordCount}`}
              detail="Records held locally. Nothing is sent anywhere."
            />
            <SettingsRow
              label="Database version"
              value={String(LATEST_SCHEMA_VERSION)}
            />
          </Section>

          <Text style={styles.footnote}>
            DOPE stores everything on this device. There is no account and no
            sync.
          </Text>
        </ScrollView>
      </View>
    </Screen>
  );
}

function Section({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  const rows = React.Children.toArray(children);
  return (
    <View style={styles.section}>
      <Eyebrow>{label}</Eyebrow>
      <Card style={styles.card}>
        {rows.map((row, index) => (
          <View key={index}>
            {index > 0 ? <View style={styles.divider} /> : null}
            {row}
          </View>
        ))}
      </Card>
    </View>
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
  section: {
    gap: spacing.sm,
  },
  card: {
    paddingVertical: hp(4),
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },
  footnote: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    lineHeight: wp(typography.fontSize.micro) * typography.lineHeight.normal,
    marginTop: spacing.sm,
  },
});

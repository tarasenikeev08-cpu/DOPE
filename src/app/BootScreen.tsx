/**
 * BootScreen — what shows while the database opens, and if it fails to.
 *
 * Deliberately almost nothing: opening a local SQLite file is near-instant, so
 * a spinner would flash. A failure here is not recoverable in-app (the app is
 * local-first and has nowhere else to read from), so it states the problem
 * plainly rather than offering a retry that would not help.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, spacing, typography } from '../theme';
import { wp } from '../utils/proportions';

export function BootScreen({ error }: { error?: Error }) {
  return (
    <View style={styles.root}>
      {error ? (
        <View style={styles.message}>
          <Text style={styles.title}>Couldn’t open your data</Text>
          <Text style={styles.detail}>{error.message}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: wp(32),
  },
  message: {
    gap: spacing.sm,
    alignItems: 'center',
  },
  title: {
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.h3),
    fontWeight: typography.fontWeight.semibold,
    textAlign: 'center',
  },
  detail: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.label),
    textAlign: 'center',
  },
});

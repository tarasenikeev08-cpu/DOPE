/** NudgeLines — what is left of today, in one or two plain sentences. */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, typography } from '../theme';
import type { Nudge } from '../utils/dayNudge';
import { wp } from '../utils/proportions';

export function NudgeLines({ nudge }: { nudge: Nudge }) {
  const [first, second] = nudge;
  return (
    <View accessible accessibilityLabel={second ? `${first} ${second}` : first}>
      <Text style={styles.line}>{first}</Text>
      {second ? <Text style={styles.line}>{second}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    color: colors.textSecondary,
    fontSize: wp(typography.fontSize.body),
    lineHeight: wp(typography.fontSize.body) * typography.lineHeight.normal,
  },
});

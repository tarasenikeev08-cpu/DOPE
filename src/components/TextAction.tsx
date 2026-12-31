/**
 * TextAction — a quiet control set like a label, for a header's right side.
 *
 * It looks like the label opposite it and is 44pt tall anyway.
 */
import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { colors } from '../theme';
import { MIN_TOUCH_TARGET } from '../utils/proportions';
import { Eyebrow } from './Eyebrow';

type TextActionProps = {
  children: string;
  onPress: () => void;
  accessibilityLabel: string;
};

export function TextAction({
  children,
  onPress,
  accessibilityLabel,
}: TextActionProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={{ left: 16, right: 16 }}
      style={styles.target}
    >
      {({ pressed }) => (
        <Eyebrow color={pressed ? colors.textPrimary : colors.textMuted}>
          {children}
        </Eyebrow>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  target: {
    minHeight: MIN_TOUCH_TARGET,
    justifyContent: 'center',
  },
});

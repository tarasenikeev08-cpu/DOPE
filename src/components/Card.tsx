/**
 * Card — the surface everything on a screen sits in.
 *
 * Rounded, padded 20 all round, and filled with the section's tint: on true
 * black a fill this dark is enough to group its contents, and it needs no
 * border or shadow to do it. Becomes a Pressable when `onPress` is given.
 */
import React from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type AccessibilityRole,
  type AccessibilityState,
  type ViewStyle,
  type StyleProp,
} from 'react-native';
import { colors, radius, spacing, useSection } from '../theme';
import { MIN_TOUCH_TARGET } from '../utils/proportions';

type CardProps = {
  children: React.ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  /** For a card that is a checkbox rather than a button. */
  accessibilityRole?: AccessibilityRole;
  accessibilityState?: AccessibilityState;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  /**
   * Outlines the card in amber. For a card that is itself a warning, and
   * always with words inside it that say so.
   */
  attention?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

export function Card({
  children,
  onPress,
  disabled,
  accessibilityRole = 'button',
  accessibilityState,
  accessibilityLabel,
  accessibilityHint,
  attention = false,
  testID,
  style,
}: CardProps) {
  const section = useSection();
  const surface = [
    styles.card,
    { backgroundColor: section.card },
    attention && styles.attention,
  ];

  if (!onPress) {
    return (
      <View testID={testID} style={[surface, style]}>
        {children}
      </View>
    );
  }

  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole={accessibilityRole}
      accessibilityState={accessibilityState}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [
        surface,
        styles.pressable,
        pressed && { backgroundColor: section.cardPressed },
        style,
      ]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    padding: spacing.card,
  },
  pressable: {
    minHeight: MIN_TOUCH_TARGET,
  },
  attention: {
    borderWidth: 1,
    borderColor: colors.attentionText,
  },
});

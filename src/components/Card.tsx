/**
 * Card — the surface primitive.
 *
 * Depth on a dark UI comes from a stepped surface plus a hairline, not from
 * shadows (which are nearly invisible on near-black and read as cheap when
 * forced). Becomes a Pressable when `onPress` is given.
 */
import React from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type ViewStyle,
  type StyleProp,
} from 'react-native';
import { colors, radius } from '../theme';
import { hp, wp } from '../utils/proportions';

type CardProps = {
  children: React.ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

export function Card({
  children,
  onPress,
  accessibilityLabel,
  style,
}: CardProps) {
  if (!onPress) {
    return <View style={[styles.card, style]}>{children}</View>;
  }

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [styles.card, pressed && styles.pressed, style]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingHorizontal: wp(16),
    paddingVertical: hp(14),
  },
  pressed: {
    backgroundColor: colors.surfaceElevated,
  },
});

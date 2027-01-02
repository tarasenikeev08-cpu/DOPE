/**
 * Sheet — a short explanation that rises over the screen that asked for it.
 *
 * React Native's own Modal, so there is no route and no dependency. The page
 * behind dims, and the sheet is one surface step lighter than the page's cards
 * would be on black. Tapping outside, the button and the system's own escape
 * gesture all close it.
 */
import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, motion, radius, spacing, typography } from '../theme';
import { hp, wp } from '../utils/proportions';
import { prefersReducedMotion } from '../utils/reduceMotion';
import { Button } from './Button';

/** How far below its resting place the sheet starts. */
const RISE = hp(spacing.xxl);

type SheetProps = {
  visible: boolean;
  onClose: () => void;
  title: string;
  closeLabel?: string;
  children: React.ReactNode;
};

export function Sheet({
  visible,
  onClose,
  title,
  closeLabel = 'Got it',
  children,
}: SheetProps) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const offset = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible || prefersReducedMotion()) {
      offset.setValue(0);
      return;
    }
    offset.setValue(RISE);
    const animation = Animated.timing(offset, {
      toValue: 0,
      duration: motion.sheetMs,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [offset, visible]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View
        style={styles.root}
        accessibilityViewIsModal
        onAccessibilityEscape={onClose}
      >
        {/* The button says the same thing, so a screen reader skips this. */}
        <Pressable
          testID="sheet-backdrop"
          style={styles.backdrop}
          onPress={onClose}
          accessible={false}
        />
        <Animated.View
          testID="sheet"
          style={[
            styles.sheet,
            {
              maxHeight: height - insets.top,
              paddingBottom: Math.max(insets.bottom, spacing.md),
              transform: [{ translateY: offset }],
            },
          ]}
        >
          <View style={styles.grabber} />
          <ScrollView bounces={false} style={styles.scroll}>
            <Text style={styles.title} accessibilityRole="header">
              {title}
            </Text>
            <View style={styles.content}>{children}</View>
          </ScrollView>
          <Button variant="ghost" label={closeLabel} onPress={onClose} />
        </Animated.View>
      </View>
    </Modal>
  );
}

/** A paragraph in a sheet. */
export function SheetText({ children }: { children: string }) {
  return <Text style={styles.text}>{children}</Text>;
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.scrim,
    opacity: 0.6,
  },
  sheet: {
    backgroundColor: colors.sheet,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingHorizontal: wp(spacing.md),
    paddingTop: hp(spacing.sm),
    gap: hp(spacing.lg),
  },
  grabber: {
    alignSelf: 'center',
    width: wp(36),
    height: wp(5),
    borderRadius: radius.pill,
    backgroundColor: colors.sheetTrack,
  },
  /** As tall as its text, until the screen runs out. */
  scroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  title: {
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.h3),
    fontWeight: typography.fontWeight.semibold,
    letterSpacing: typography.letterSpacing.tight,
  },
  content: {
    marginTop: hp(spacing.sm),
    gap: hp(spacing.sm),
  },
  text: {
    color: colors.textSecondary,
    fontSize: wp(typography.fontSize.body),
    lineHeight: wp(typography.fontSize.body) * typography.lineHeight.normal,
  },
});

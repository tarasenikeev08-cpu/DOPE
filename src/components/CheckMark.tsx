/**
 * CheckMark — the circle in a row you tick.
 *
 * Purely visual. The row around it is the control and carries the role, the
 * state and the label.
 */
import React from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { colors, radius, typography, useSection } from '../theme';
import { wp } from '../utils/proportions';

const MAX_SCALE = 1.6;
/** The tick, as a share of the circle. */
const TICK = 0.58;

type CheckMarkProps = {
  checked: boolean;
  /** Amber, for a tick that agrees to something that cannot be undone. */
  attention?: boolean;
};

export function CheckMark({ checked, attention = false }: CheckMarkProps) {
  const section = useSection();
  // The circle grows with the label beside it, and the tick with it, so the
  // tick cannot outgrow it.
  const scale = Math.min(useWindowDimensions().fontScale, MAX_SCALE);
  const size = wp(24) * scale;
  const fill = attention ? colors.attentionFill : section.fill;
  return (
    <View
      style={[
        styles.box,
        { width: size, height: size },
        checked && { backgroundColor: fill, borderColor: fill },
      ]}
    >
      {checked ? (
        <Text
          allowFontScaling={false}
          style={[styles.check, { fontSize: size * TICK }]}
        >
          ✓
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  check: {
    color: colors.onFill,
    fontWeight: typography.fontWeight.bold,
  },
});

/**
 * RatingScale — a tap-first integer scale.
 *
 * One tap records a value; tapping the chosen value again clears it. Segments
 * fill the gutter width so the targets are large (>= 44pt in both axes) and the
 * whole check-in is reachable with a thumb.
 *
 * Anchor words sit on the label row rather than under the segments: it saves a
 * line of height on a screen that has to fit without scrolling, and the scale
 * direction only needs stating once.
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Eyebrow } from '../../../components/Eyebrow';
import { colors, radius, spacing, typography } from '../../../theme';
import { touchHeight, wp } from '../../../utils/proportions';

export type RatingScaleProps = {
  label: string;
  value: number | null;
  /** Inclusive bounds. Mood and focus are 1-5; urges are 0-5. */
  min: number;
  max: number;
  /** e.g. 'Low → High' — states which end means what. */
  anchorLabel: string;
  /** Always a tapped step. Clearing is the caller's decision (see setRating). */
  onChange: (value: number) => void;
  disabled?: boolean;
};

export function RatingScale({
  label,
  value,
  min,
  max,
  anchorLabel,
  onChange,
  disabled = false,
}: RatingScaleProps) {
  const steps: number[] = [];
  for (let step = min; step <= max; step += 1) {
    steps.push(step);
  }

  return (
    <View>
      <View style={styles.labelRow}>
        <Eyebrow>{label}</Eyebrow>
        <Text style={styles.anchor}>{anchorLabel}</Text>
      </View>

      <View
        style={styles.segments}
        accessibilityRole="radiogroup"
        accessibilityLabel={label}
      >
        {steps.map(step => {
          const selected = value === step;
          return (
            <Pressable
              key={step}
              onPress={() => onChange(step)}
              disabled={disabled}
              accessibilityRole="radio"
              accessibilityState={{ selected, disabled }}
              accessibilityLabel={`${label} ${step}`}
              accessibilityHint={
                selected ? 'Double tap to clear this rating' : undefined
              }
              style={({ pressed }) => [
                styles.segment,
                selected && styles.segmentSelected,
                pressed && !disabled && styles.segmentPressed,
              ]}
            >
              <Text
                style={[
                  styles.segmentLabel,
                  selected && styles.segmentLabelSelected,
                ]}
              >
                {step}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  anchor: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
  },
  segments: {
    flexDirection: 'row',
    gap: wp(6),
  },
  segment: {
    flex: 1,
    minHeight: touchHeight(48),
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  segmentSelected: {
    backgroundColor: colors.accentFill,
    borderColor: colors.accentFill,
  },
  segmentPressed: {
    backgroundColor: colors.surfaceElevated,
  },
  segmentLabel: {
    color: colors.textSecondary,
    fontSize: wp(typography.fontSize.body),
    fontWeight: typography.fontWeight.semibold,
    ...typography.tabularNums,
  },
  segmentLabelSelected: {
    color: colors.textOnAccent,
  },
});

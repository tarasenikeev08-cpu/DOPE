/**
 * TriggerTags — toggleable tags, so recording a trigger costs one tap instead
 * of typing. Multi-select; order of selection is not meaningful.
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Eyebrow } from '../../../components/Eyebrow';
import { colors, radius, spacing, typography } from '../../../theme';
import { touchHeight, wp } from '../../../utils/proportions';

export type TriggerTagsProps = {
  label: string;
  options: readonly string[];
  selected: readonly string[];
  onToggle: (tag: string) => void;
  disabled?: boolean;
};

export function TriggerTags({
  label,
  options,
  selected,
  onToggle,
  disabled = false,
}: TriggerTagsProps) {
  return (
    <View>
      <View style={styles.labelRow}>
        <Eyebrow>{label}</Eyebrow>
        <Text style={styles.hint}>Tap any that apply</Text>
      </View>

      <View style={styles.tags}>
        {options.map(tag => {
          const isSelected = selected.includes(tag);
          return (
            <Pressable
              key={tag}
              onPress={() => onToggle(tag)}
              disabled={disabled}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: isSelected, disabled }}
              accessibilityLabel={tag}
              style={({ pressed }) => [
                styles.tag,
                isSelected && styles.tagSelected,
                pressed && !disabled && styles.tagPressed,
              ]}
            >
              <Text
                style={[styles.tagLabel, isSelected && styles.tagLabelSelected]}
              >
                {tag}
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
  hint: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
  },
  tags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: wp(8),
  },
  tag: {
    minHeight: touchHeight(44),
    justifyContent: 'center',
    paddingHorizontal: wp(14),
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  tagSelected: {
    backgroundColor: colors.surfaceElevated,
    borderColor: colors.accent,
  },
  tagPressed: {
    backgroundColor: colors.surfaceElevated,
  },
  tagLabel: {
    color: colors.textSecondary,
    fontSize: wp(typography.fontSize.label),
    fontWeight: typography.fontWeight.medium,
  },
  tagLabelSelected: {
    color: colors.textPrimary,
  },
});

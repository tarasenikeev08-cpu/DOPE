/**
 * ChoiceChips — tap-first multi-select.
 *
 * Shares its visual language with the Journal's trigger tags and the routine
 * editor's type picker. It is kept as its own component rather than reusing
 * those because its purpose differs: these choices are answers to a question,
 * not tags on a record, and they are laid out to be read as a set.
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, typography } from '../../../theme';
import { hp, touchHeight, wp } from '../../../utils/proportions';

export type ChoiceOption = {
  id: string;
  label: string;
  /** Optional second line, e.g. what a category covers. */
  detail?: string;
};

export type ChoiceChipsProps = {
  options: readonly ChoiceOption[];
  selected: readonly string[];
  onToggle: (id: string) => void;
  disabled?: boolean;
};

export function ChoiceChips({
  options,
  selected,
  onToggle,
  disabled,
}: ChoiceChipsProps) {
  return (
    <View style={styles.wrap}>
      {options.map(option => {
        const isSelected = selected.includes(option.id);
        return (
          <Pressable
            key={option.id}
            onPress={() => onToggle(option.id)}
            disabled={disabled}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: isSelected, disabled }}
            accessibilityLabel={
              option.detail ? `${option.label}, ${option.detail}` : option.label
            }
            style={({ pressed }) => [
              styles.chip,
              isSelected && styles.chipSelected,
              pressed && !isSelected && styles.chipPressed,
            ]}
          >
            <Text
              style={[styles.label, isSelected && styles.labelSelected]}
              numberOfLines={2}
            >
              {option.label}
            </Text>
            {option.detail ? (
              <Text style={styles.detail} numberOfLines={2}>
                {option.detail}
              </Text>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: wp(8),
  },
  chip: {
    minHeight: touchHeight(48),
    justifyContent: 'center',
    paddingHorizontal: wp(16),
    paddingVertical: hp(8),
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  chipSelected: {
    backgroundColor: colors.surfaceElevated,
    borderColor: colors.accent,
  },
  chipPressed: {
    backgroundColor: colors.surfaceElevated,
  },
  label: {
    color: colors.textSecondary,
    fontSize: wp(typography.fontSize.label),
    fontWeight: typography.fontWeight.medium,
  },
  labelSelected: {
    color: colors.textPrimary,
  },
  detail: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    marginTop: hp(2),
  },
});

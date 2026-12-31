/**
 * TriggerTags — toggleable tags, so recording a trigger costs one tap instead
 * of typing. Multi-select; order of selection is not meaningful.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Card } from '../../../components/Card';
import { Eyebrow } from '../../../components/Eyebrow';
import { Pill } from '../../../components/Pill';
import { colors, spacing, typography } from '../../../theme';
import { wp } from '../../../utils/proportions';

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
    <Card>
      <View style={styles.labelRow}>
        <Eyebrow>{label}</Eyebrow>
        <Text style={styles.hint}>Tap any that apply</Text>
      </View>

      <View style={styles.tags}>
        {options.map(tag => (
          <Pill
            key={tag}
            label={tag}
            selected={selected.includes(tag)}
            onPress={() => onToggle(tag)}
            role="checkbox"
            disabled={disabled}
          />
        ))}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  labelRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: spacing.md,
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
    gap: spacing.sm,
  },
});

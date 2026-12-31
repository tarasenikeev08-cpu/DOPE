/**
 * TriggerTags — toggleable tags, so recording a trigger costs one tap instead
 * of typing. Multi-select; order of selection is not meaningful.
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Eyebrow } from '../../../components/Eyebrow';
import { Pill } from '../../../components/Pill';
import { spacing } from '../../../theme';
import { hp, wp } from '../../../utils/proportions';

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
    <View style={styles.group}>
      <Eyebrow asHeading>{label}</Eyebrow>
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
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    gap: hp(spacing.md),
  },
  tags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: wp(spacing.sm),
  },
});

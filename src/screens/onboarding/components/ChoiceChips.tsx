/**
 * ChoiceChips — tap-first multi-select.
 *
 * Shares its visual language with the Journal's trigger tags and the routine
 * editor's type picker. It is kept as its own component rather than reusing
 * those because its purpose differs: these choices are answers to a question,
 * not tags on a record, and they are laid out to be read as a set.
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Pill } from '../../../components/Pill';
import { spacing } from '../../../theme';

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
      {options.map(option => (
        <Pill
          key={option.id}
          label={option.label}
          detail={option.detail}
          selected={selected.includes(option.id)}
          onPress={() => onToggle(option.id)}
          role="checkbox"
          disabled={disabled}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
});

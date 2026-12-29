/**
 * BlockEditorSheet — add or edit one routine block.
 *
 * A full-screen Modal from React Native itself: no navigation route and no
 * extra dependency. Tap-first throughout — type picker, label suggestion,
 * quarter-hour steppers, day switch — with typing optional.
 */
import React from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '../../../components/Button';
import { Eyebrow } from '../../../components/Eyebrow';
import { SegmentedControl } from '../../../components/SegmentedControl';
import { colors, radius, spacing, typography } from '../../../theme';
import { hp, touchHeight, wp } from '../../../utils/proportions';
import {
  applyKind,
  DAY_OPTIONS,
  KIND_PRESETS,
  LABEL_MAX_LENGTH,
  stepEnd,
  stepStart,
  TIME_STEP_MINUTES,
  validateDraft,
  type BlockDraft,
} from '../routineViewModel';
import { TimeStepper } from './TimeStepper';

export type BlockEditorSheetProps = {
  visible: boolean;
  draft: BlockDraft | null;
  busy?: boolean;
  onChange: (draft: BlockDraft) => void;
  onSave: () => void;
  onCancel: () => void;
  /** Only offered when editing an existing block. */
  onRemove?: () => void;
};

export function BlockEditorSheet({
  visible,
  draft,
  busy = false,
  onChange,
  onSave,
  onCancel,
  onRemove,
}: BlockEditorSheetProps) {
  const error = draft ? validateDraft(draft) : null;
  const isEditing = Boolean(draft?.id);

  return (
    <Modal
      visible={visible && draft !== null}
      animationType="slide"
      onRequestClose={onCancel}
    >
      <SafeAreaView style={styles.root}>
        {draft === null ? null : (
          <KeyboardAvoidingView
            style={styles.flex}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            <View style={styles.header}>
              <Text style={styles.title} accessibilityRole="header">
                {isEditing ? 'Edit block' : 'New block'}
              </Text>
              <Pressable
                onPress={onCancel}
                accessibilityRole="button"
                accessibilityLabel="Cancel"
                hitSlop={{ top: 16, bottom: 16, left: 12, right: 12 }}
              >
                <Eyebrow>Cancel</Eyebrow>
              </Pressable>
            </View>

            {/*
              Scrollable with flexGrow, as on the Journal: with room to spare
              the gap expands, and on a small phone or at a large type size the
              sheet scrolls instead of pushing Save off the bottom.
            */}
            <ScrollView
              style={styles.flex}
              contentContainerStyle={styles.scroll}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.fields}>
                <View>
                  <Eyebrow>Type</Eyebrow>
                  <View style={styles.kinds}>
                    {KIND_PRESETS.map(preset => {
                      const selected = draft.kind === preset.kind;
                      return (
                        <Pressable
                          key={preset.kind}
                          onPress={() =>
                            onChange(applyKind(draft, preset.kind))
                          }
                          accessibilityRole="radio"
                          accessibilityState={{ selected }}
                          accessibilityLabel={preset.label}
                          style={({ pressed }) => [
                            styles.kind,
                            selected && styles.kindSelected,
                            pressed && !selected && styles.kindPressed,
                          ]}
                        >
                          <Text
                            style={[
                              styles.kindLabel,
                              selected && styles.kindLabelSelected,
                            ]}
                          >
                            {preset.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <View>
                  <Eyebrow>Name</Eyebrow>
                  <TextInput
                    value={draft.label}
                    onChangeText={label => onChange({ ...draft, label })}
                    placeholder="e.g. No-phone morning"
                    placeholderTextColor={colors.textMuted}
                    maxLength={LABEL_MAX_LENGTH}
                    returnKeyType="done"
                    editable={!busy}
                    accessibilityLabel="Block name"
                    style={styles.input}
                  />
                </View>

                <TimeStepper
                  label="Start"
                  minuteOfDay={draft.startMinute}
                  stepMinutes={TIME_STEP_MINUTES}
                  onStep={delta => onChange(stepStart(draft, delta))}
                />
                <TimeStepper
                  label="End"
                  minuteOfDay={draft.endMinute}
                  stepMinutes={TIME_STEP_MINUTES}
                  onStep={delta => onChange(stepEnd(draft, delta))}
                />

                <View>
                  <Eyebrow>Days</Eyebrow>
                  <View style={styles.days}>
                    <SegmentedControl
                      options={DAY_OPTIONS}
                      value={draft.daysOfWeek}
                      onChange={daysOfWeek =>
                        onChange({ ...draft, daysOfWeek })
                      }
                      accessibilityLabel="Days this block applies"
                    />
                  </View>
                </View>

                {error ? <Text style={styles.error}>{error}</Text> : null}
              </View>

              {/* THE single flex gap in this sheet */}
              <View style={styles.gap} />

              <View style={styles.actions}>
                {/*
                Deliberately NOT "Add block": the screen behind this sheet has a
                pinned "Add block" button, and two controls sharing one
                accessible name is ambiguous for screen readers.
              */}
                <Button
                  label={isEditing ? 'Save changes' : 'Add to routine'}
                  onPress={onSave}
                  disabled={busy || error !== null}
                />
                {isEditing && onRemove ? (
                  <Button
                    label="Remove from routine"
                    variant="quiet"
                    destructive
                    onPress={onRemove}
                    disabled={busy}
                  />
                ) : (
                  <View style={styles.actionSpacer} />
                )}
              </View>
            </ScrollView>
          </KeyboardAvoidingView>
        )}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
    paddingHorizontal: wp(20),
  },
  flex: {
    flex: 1,
  },
  scroll: {
    flexGrow: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: touchHeight(48),
  },
  title: {
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.h2),
    fontWeight: typography.fontWeight.bold,
    letterSpacing: typography.letterSpacing.tight,
  },
  fields: {
    gap: hp(18),
    marginTop: hp(8),
  },
  kinds: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: wp(8),
    marginTop: spacing.sm,
  },
  kind: {
    minHeight: touchHeight(44),
    justifyContent: 'center',
    paddingHorizontal: wp(14),
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  kindSelected: {
    backgroundColor: colors.surfaceElevated,
    borderColor: colors.accent,
  },
  kindPressed: {
    backgroundColor: colors.surfaceElevated,
  },
  kindLabel: {
    color: colors.textSecondary,
    fontSize: wp(typography.fontSize.label),
    fontWeight: typography.fontWeight.medium,
  },
  kindLabelSelected: {
    color: colors.textPrimary,
  },
  input: {
    minHeight: touchHeight(48),
    marginTop: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingHorizontal: wp(14),
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.label),
  },
  days: {
    marginTop: spacing.sm,
  },
  error: {
    color: colors.danger,
    fontSize: wp(typography.fontSize.micro),
  },
  gap: {
    flex: 1,
    minHeight: hp(12),
  },
  actions: {
    gap: spacing.xs,
    paddingBottom: hp(10),
  },
  actionSpacer: {
    minHeight: touchHeight(44),
  },
});

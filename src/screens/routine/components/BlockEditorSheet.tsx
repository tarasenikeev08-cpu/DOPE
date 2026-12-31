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
import { Pill } from '../../../components/Pill';
import { SegmentedControl } from '../../../components/SegmentedControl';
import {
  colors,
  radius,
  spacing,
  typography,
  useSection,
} from '../../../theme';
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
  const section = useSection();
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
                <Eyebrow color={colors.textSecondary}>Cancel</Eyebrow>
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
                    {KIND_PRESETS.map(preset => (
                      <Pill
                        key={preset.kind}
                        label={preset.label}
                        selected={draft.kind === preset.kind}
                        onPress={() => onChange(applyKind(draft, preset.kind))}
                        role="radio"
                      />
                    ))}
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
                    style={[
                      styles.input,
                      {
                        backgroundColor: section.card,
                        borderColor: section.line,
                      },
                    ]}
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
    paddingHorizontal: wp(spacing.md),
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
    fontWeight: typography.fontWeight.semibold,
    letterSpacing: typography.letterSpacing.tight,
  },
  fields: {
    gap: hp(spacing.lg),
    marginTop: hp(spacing.sm),
  },
  kinds: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: wp(spacing.sm),
    marginTop: spacing.sm,
  },
  input: {
    minHeight: touchHeight(48),
    marginTop: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: wp(spacing.md),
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
    minHeight: hp(spacing.md),
  },
  actions: {
    gap: spacing.xs,
    paddingBottom: hp(spacing.sm),
  },
  actionSpacer: {
    minHeight: touchHeight(44),
  },
});

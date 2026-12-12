/**
 * Journal — the daily check-in. WIRED to the real persistence layer.
 *
 * One entry per LOCAL day. The screen never computes the day key itself: it
 * calls `journal.getToday()` and `journal.upsert()`, and the repository derives
 * the key from its TimeContext (step 2). That keeps DST and travel handling in
 * exactly one place.
 *
 * ALREADY-HAVE-TODAY'S-ENTRY:
 *  - the entry is re-read on every focus, not just first mount, because this is
 *    a tab screen that stays mounted — and the local day can roll over while it
 *    sits there;
 *  - if one exists, the form opens populated with the saved values and the
 *    primary action becomes "Update check-in";
 *  - saving always calls `upsert`, which keys on local_date as a PRIMARY KEY
 *    with ON CONFLICT DO UPDATE, so re-saving edits the single row rather than
 *    inserting a second. First-write time is preserved; updated time advances.
 *
 * SKIPPABLE: nothing is written until Save is tapped, a day may legitimately
 * have no entry, and an existing entry can be deleted outright.
 *
 * LAYOUT: sizes as % of 390x844 via wp()/hp(), with exactly ONE flex spacer
 * between the fields and the actions.
 */
import React, { useCallback, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Screen } from '../../components/layout/Screen';
import { Button } from '../../components/Button';
import { Eyebrow } from '../../components/Eyebrow';
import { useDataLayer } from '../../data/DataProvider';
import { useFocusScoreSync } from '../../scoring/FocusScoreSync';
import { Routes } from '../../navigation/routes';
import type { RootStackNavigationProp } from '../../navigation/types';
import { PracticesSection } from '../activities/components/PracticesSection';
import { useActivities } from '../activities/useActivities';
import { useDictation } from '../../dictation';
import { DictationControl } from './components/DictationControl';
import type { JournalEntry } from '../../data/models';
import { toLocalDate } from '../../data/time/localDay';
import { colors, radius, spacing, typography } from '../../theme';
import { hp, wp } from '../../utils/proportions';
import { formatLocalDateLabel } from '../../utils/formatDate';
import { RatingScale } from './components/RatingScale';
import { TriggerTags } from './components/TriggerTags';
import {
  EMPTY_FORM,
  formFromEntry,
  formToInput,
  formatClockTime,
  formsEqual,
  NOTE_MAX_LENGTH,
  setRating,
  toggleTrigger,
  TRIGGER_OPTIONS,
  type JournalForm,
} from './journalForm';

type ScreenState = {
  status: 'loading' | 'ready';
  saved: JournalEntry | null;
  form: JournalForm;
};

const INITIAL_STATE: ScreenState = {
  status: 'loading',
  saved: null,
  form: EMPTY_FORM,
};

export function JournalScreen() {
  const data = useDataLayer();
  const navigation = useNavigation<RootStackNavigationProp>();
  const { refresh: refreshFocusScore } = useFocusScoreSync();
  const [activities, activityActions] = useActivities();
  const [dictation, dictationActions] = useDictation();
  const [state, setState] = useState<ScreenState>(INITIAL_STATE);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Re-read on focus, not just on mount: tab screens stay mounted, and the
  // local day can change underneath this one.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      setError(null);
      data.journal
        .getToday()
        .then(entry => {
          if (!cancelled) {
            setState({
              status: 'ready',
              saved: entry,
              form: formFromEntry(entry),
            });
          }
        })
        .catch((cause: unknown) => {
          if (!cancelled) {
            setError((cause as Error).message);
            setState(current => ({ ...current, status: 'ready' }));
          }
        });
      return () => {
        cancelled = true;
      };
    }, [data]),
  );

  const { status, saved, form } = state;
  const isEditing = saved !== null;
  const isDirty = !formsEqual(form, formFromEntry(saved));
  const canSave = status === 'ready' && isDirty && !busy;
  const localDate = saved?.localDate ?? toLocalDate();

  const updateForm = (next: JournalForm) => {
    setState(current => ({ ...current, form: next }));
  };

  const handleSave = async () => {
    setBusy(true);
    setError(null);
    try {
      // upsert, not insert: keyed on the local day, so this edits today's row.
      const entry = await data.journal.upsert(formToInput(form));
      setState({ status: 'ready', saved: entry, form: formFromEntry(entry) });
      // Today's ratings feed the Focus Score, so recompute it now rather than
      // leaving Home showing a number that predates this check-in.
      refreshFocusScore();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!saved) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await data.journal.delete(saved.localDate);
      setState({ status: 'ready', saved: null, form: EMPTY_FORM });
      // Deleting an input changes the score too — possibly removing it, if the
      // check-in was the only thing this day had.
      refreshFocusScore();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = () => {
    Alert.alert(
      'Delete today’s check-in?',
      'The entry for today is removed. Days without an entry are fine.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          // handleDelete owns its error handling, so nothing floats here.
          onPress: () => {
            handleDelete();
          },
        },
      ],
    );
  };

  const statusLine = (() => {
    if (status === 'loading') {
      return 'Loading…';
    }
    if (busy) {
      return 'Saving…';
    }
    if (error) {
      return error;
    }
    if (isDirty) {
      return 'Unsaved changes';
    }
    if (saved) {
      return `Saved ${formatClockTime(saved.updatedAtMs)}`;
    }
    return 'Not checked in yet';
  })();

  return (
    <Screen edges={['top', 'left', 'right']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/*
          Scrollable with flexGrow, which keeps the one-flex-gap rule intact:
          with room to spare the gap expands exactly as before, and when the
          content is taller than the screen it collapses and this scrolls.
          Without it the check-in simply ran off the bottom at large Dynamic
          Type sizes, with no way to reach Save.
        */}
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.header}>
            <Text style={styles.date}>{formatLocalDateLabel(localDate)}</Text>
            {/*
            No numberOfLines: this line carries the save state and any error
            message, so clamping it to one line hides the thing the user most
            needs to read at large text sizes.
          */}
            <Text style={[styles.status, error ? styles.statusError : null]}>
              {statusLine}
            </Text>
          </View>

          <View style={styles.fields}>
            <RatingScale
              label="Mood"
              value={form.mood}
              min={1}
              max={5}
              anchorLabel="Low → High"
              onChange={step =>
                updateForm({ ...form, mood: setRating(form.mood, step) })
              }
              disabled={status !== 'ready' || busy}
            />
            <RatingScale
              label="Focus"
              value={form.focusRating}
              min={1}
              max={5}
              anchorLabel="Scattered → Locked in"
              onChange={step =>
                updateForm({
                  ...form,
                  focusRating: setRating(form.focusRating, step),
                })
              }
              disabled={status !== 'ready' || busy}
            />
            <RatingScale
              label="Urges"
              value={form.urgeIntensity}
              min={0}
              max={5}
              anchorLabel="None → Constant"
              onChange={step =>
                updateForm({
                  ...form,
                  urgeIntensity: setRating(form.urgeIntensity, step),
                })
              }
              disabled={status !== 'ready' || busy}
            />
            <TriggerTags
              label="Triggers"
              options={TRIGGER_OPTIONS}
              selected={form.triggers}
              onToggle={tag => updateForm(toggleTrigger(form, tag))}
              disabled={status !== 'ready' || busy}
            />

            <View>
              <View style={styles.noteLabelRow}>
                <Eyebrow>Note</Eyebrow>
                <Text style={styles.optional}>Optional</Text>
              </View>
              <TextInput
                value={form.note}
                onChangeText={note => updateForm({ ...form, note })}
                editable={status === 'ready' && !busy}
                placeholder="Anything worth remembering"
                placeholderTextColor={colors.textMuted}
                maxLength={NOTE_MAX_LENGTH}
                returnKeyType="done"
                accessibilityLabel="Note"
                style={styles.noteInput}
              />

              {/*
                Dictation writes INTO the note field and nowhere else: the
                transcript becomes ordinary editable text that the user reads
                and corrects before anything is saved. Nothing is stored
                until Save, exactly as when typing.
              */}
              <DictationControl
                state={dictation}
                disabled={status !== 'ready' || busy}
                onBegin={() => {
                  dictationActions.begin();
                }}
                onFinish={() => {
                  dictationActions.finish().then(transcript => {
                    const trimmed = transcript.trim();
                    if (trimmed === '') {
                      return;
                    }
                    // Appended, not replaced: a user who typed a line and
                    // then dictated meant to add to it.
                    updateForm({
                      ...form,
                      note: form.note.trim()
                        ? `${form.note.trim()} ${trimmed}`
                        : trimmed,
                    });
                  });
                }}
                onAbandon={() => {
                  dictationActions.abandon();
                }}
              />
            </View>
          </View>

          {/*
            Practices live here rather than on Home. See the header of
            PracticesSection for the reasoning: Home reports, the Journal
            records, and the practice log belongs beside the check-in.
          */}
          <PracticesSection
            today={activities.snapshot.today}
            suggestion={activities.snapshot.suggestion}
            blockedBy={activities.snapshot.blockedBy}
            busy={activities.busy || busy}
            onSet={(adoptionId, dayStatus) => {
              activityActions.logDay(adoptionId, dayStatus);
            }}
            onClear={adoptionId => {
              activityActions.clearDay(adoptionId);
            }}
            onAdopt={activity => {
              activityActions.adopt(activity);
            }}
            onDismiss={activityId => {
              activityActions.dismiss(activityId);
            }}
            onBrowse={() => navigation.navigate(Routes.ActivityLibrary)}
            onReview={() => navigation.navigate(Routes.PracticeReview)}
            canReview={activities.snapshot.adoptedIds.length > 0}
          />

          {/* THE single flex gap */}
          <View style={styles.gap} />

          <View style={styles.actions}>
            <Button
              label={isEditing ? 'Update check-in' : 'Save check-in'}
              onPress={() => {
                handleSave();
              }}
              disabled={!canSave}
            />
            {isDirty ? (
              <Button
                label="Discard changes"
                variant="quiet"
                onPress={() => updateForm(formFromEntry(saved))}
                disabled={busy}
              />
            ) : isEditing ? (
              <Button
                label="Delete entry"
                variant="quiet"
                destructive
                onPress={confirmDelete}
                disabled={busy}
              />
            ) : (
              // Keeps the actions block a stable height, so the single flex gap
              // does not jump as the secondary action appears and disappears.
              <View style={styles.actionPlaceholder} />
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  scroll: {
    flexGrow: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    minHeight: hp(40),
    gap: spacing.md,
  },
  date: {
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.h3),
    fontWeight: typography.fontWeight.semibold,
    letterSpacing: typography.letterSpacing.tight,
    flexShrink: 1,
  },
  status: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    flexShrink: 1,
  },
  statusError: {
    color: colors.danger,
  },
  fields: {
    gap: hp(16),
    marginTop: hp(6),
  },
  noteLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  optional: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
  },
  noteInput: {
    minHeight: hp(48),
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingHorizontal: wp(14),
    paddingVertical: hp(12),
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.label),
  },
  gap: {
    flex: 1,
    minHeight: hp(12),
  },
  actions: {
    gap: spacing.xs,
    paddingBottom: hp(10),
  },
  actionPlaceholder: {
    minHeight: hp(44),
  },
});

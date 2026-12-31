/**
 * Journal — the daily check-in. WIRED to the real persistence layer.
 *
 * One entry per LOCAL day. The screen never works the day out itself: it asks
 * the data layer for `today()`, which keeps DST and travel handling in exactly
 * one place, and then holds on to that day. What is saved, updated or deleted
 * is always the day named at the top of the screen.
 *
 * ALREADY-HAVE-TODAY'S-ENTRY:
 *  - the entry is re-read on every focus, on return to the app and at midnight,
 *    not just on first mount, because this is a tab screen that stays mounted;
 *  - a re-read never throws away unsaved changes: they stay, with their day,
 *    until saved or discarded;
 *  - if one exists, the form opens populated with the saved values and the
 *    primary action becomes "Update check-in";
 *  - saving always calls `upsert`, which keys on local_date as a PRIMARY KEY
 *    with ON CONFLICT DO UPDATE, so re-saving edits the single row rather than
 *    inserting a second. First-write time is preserved; updated time advances.
 *
 * SKIPPABLE: nothing is written until Save is tapped, a day may legitimately
 * have no entry, and an existing entry can be deleted outright.
 *
 * LAYOUT: sizes as % of 390x844 via wp()/hp(). Three ratings one pitch apart,
 * then the triggers, then Save, all margin to margin; the practices follow
 * below as a section of their own. The note is one quiet row until it is
 * wanted.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import { useDayFocusEffect } from '../../utils/useDayFocusEffect';
import { Screen, ScreenScroll } from '../../components/layout/Screen';
import { ScreenHeader } from '../../components/layout/ScreenHeader';
import { Button } from '../../components/Button';
import { Eyebrow } from '../../components/Eyebrow';
import { TextAction } from '../../components/TextAction';
import { useDataLayer } from '../../data/DataProvider';
import { useFocusScoreSync } from '../../scoring/FocusScoreSync';
import { Routes } from '../../navigation/routes';
import type { MainTabNavigationProp } from '../../navigation/types';
import { PracticesSection } from '../activities/components/PracticesSection';
import { useActivities } from '../activities/useActivities';
import { useDictation } from '../../dictation';
import { DictationControl } from './components/DictationControl';
import type { DataLayer } from '../../data';
import type { JournalEntry } from '../../data/models';
import type { LocalDate } from '../../data/time/localDay';
import { getPlaybackController } from '../../audio/playbackController';
import { colors, radius, spacing, typography, sections } from '../../theme';
import { useIsLargeType } from '../../utils/largeType';
import { useTabBarClearance } from '../../navigation/tabBarMetrics';
import { hp, touchHeight, wp } from '../../utils/proportions';
import {
  formatLocalDateBrief,
  formatLocalDateLabel,
} from '../../utils/formatDate';
import { RatingSlider } from './components/RatingSlider';
import { TriggerTags } from './components/TriggerTags';
import {
  appendToNote,
  EMPTY_FORM,
  formFromEntry,
  formToInput,
  formatClockTime,
  formsEqual,
  NOTE_MAX_LENGTH,
  toggleTrigger,
  TRIGGER_OPTIONS,
  type JournalForm,
} from './journalForm';

type ScreenState = {
  status: 'loading' | 'ready';
  /** The day this form belongs to. */
  day: LocalDate;
  saved: JournalEntry | null;
  form: JournalForm;
};

function hasUnsavedChanges(state: ScreenState): boolean {
  return (
    state.status === 'ready' &&
    !formsEqual(state.form, formFromEntry(state.saved))
  );
}

async function pausePlayback(data: DataLayer): Promise<void> {
  const controller = await getPlaybackController(data);
  if (controller.getSnapshot().status === 'playing') {
    await controller.toggle();
  }
}

export function JournalScreen() {
  const data = useDataLayer();
  const navigation = useNavigation<MainTabNavigationProp<'Journal'>>();
  const { refresh: refreshFocusScore } = useFocusScoreSync();
  const [activities, activityActions] = useActivities();
  const [state, setState] = useState<ScreenState>(() => ({
    status: 'loading',
    day: data.today(),
    saved: null,
    form: EMPTY_FORM,
  }));
  const clearance = useTabBarClearance();
  const isLargeType = useIsLargeType();
  const [noteCutShort, setNoteCutShort] = useState(false);
  const [noteOpened, setNoteOpened] = useState(false);
  const [scrollEnabled, setScrollEnabled] = useState(true);

  const noteRef = useRef('');
  noteRef.current = state.form.note;

  // Dictation writes INTO the note field and nowhere else. It arrives a moment
  // after Keep is tapped, so it is added to the note as it is by then.
  const addDictated = useCallback((transcript: string) => {
    const { note, cutShort } = appendToNote(noteRef.current, transcript);
    setState(current => ({ ...current, form: { ...current.form, note } }));
    setNoteCutShort(cutShort);
  }, []);
  const [dictation, dictationActions] = useDictation(addDictated);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useDayFocusEffect(
    useCallback(() => {
      let cancelled = false;
      setError(null);
      const today = data.today();
      data.journal
        .getByDate(today)
        .then(entry => {
          if (!cancelled) {
            setState(current =>
              hasUnsavedChanges(current)
                ? current
                : {
                    status: 'ready',
                    day: today,
                    saved: entry,
                    form: formFromEntry(entry),
                  },
            );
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

  // The microphone is only ever open while its panel is on screen.
  const isFocused = useIsFocused();
  const { abandon: abandonDictation } = dictationActions;
  useEffect(() => {
    if (!isFocused) {
      abandonDictation();
    }
  }, [isFocused, abandonDictation]);

  const { status, day, saved, form } = state;
  const isEditing = saved !== null;
  const isDirty = hasUnsavedChanges(state);
  const canSave = status === 'ready' && isDirty && !busy;

  const patchForm = useCallback((patch: Partial<JournalForm>) => {
    setState(current => ({ ...current, form: { ...current.form, ...patch } }));
  }, []);

  const holdPageStill = useCallback((dragging: boolean) => {
    setScrollEnabled(!dragging);
  }, []);

  const beginDictation = async () => {
    setNoteCutShort(false);
    // The microphone and a playing soundwave cannot share the audio session,
    // so pause it properly rather than let it fall silent mid-session.
    await pausePlayback(data).catch(() => undefined);
    await dictationActions.begin();
  };

  const handleSave = async () => {
    setBusy(true);
    setError(null);
    try {
      // upsert, not insert: keyed on the local day, so this edits its one row.
      const entry = await data.journal.upsert(formToInput(form, day));
      setState({
        status: 'ready',
        day,
        saved: entry,
        form: formFromEntry(entry),
      });
      setNoteCutShort(false);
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
      setState({ status: 'ready', day, saved: null, form: EMPTY_FORM });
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
      'Delete this check-in?',
      `The entry for ${formatLocalDateLabel(
        day,
      )} is removed. Days without an entry are fine.`,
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

  // A note that exists is never hidden behind a button.
  const showsNote = noteOpened || form.note !== '' || noteCutShort;
  const isLocked = status !== 'ready' || busy;

  return (
    <Screen section="journal" edges={['top', 'left', 'right']} wide>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScreenScroll
          contentContainerStyle={{ paddingBottom: clearance + hp(spacing.lg) }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          scrollEnabled={scrollEnabled}
        >
          <ScreenHeader
            title="Check-in"
            subtitle={
              /*
                No numberOfLines: this line carries the save state and any
                error message, so clamping it to one line hides the thing the
                user most needs to read at large text sizes.
              */
              <Text
                style={[
                  styles.status,
                  isLargeType ? null : styles.statusBeside,
                  error ? styles.statusError : null,
                ]}
                accessibilityLabel={`${formatLocalDateLabel(
                  day,
                )}. ${statusLine}`}
              >
                {error
                  ? statusLine
                  : `${formatLocalDateBrief(day)} · ${statusLine}`}
              </Text>
            }
          />

          <View style={styles.ratings}>
            <RatingSlider
              label="Focus"
              value={form.focusRating}
              anchorLabel="Scattered → Locked in"
              onChange={rating => patchForm({ focusRating: rating })}
              onClear={() => patchForm({ focusRating: null })}
              onDragActiveChange={holdPageStill}
              disabled={isLocked}
            />
            <RatingSlider
              label="Urges"
              value={form.urgeIntensity}
              // 1 is none: the slider has no zero, so the floor has to say so.
              anchorLabel="None → Constant"
              onChange={rating => patchForm({ urgeIntensity: rating })}
              onClear={() => patchForm({ urgeIntensity: null })}
              onDragActiveChange={holdPageStill}
              disabled={isLocked}
            />
            <RatingSlider
              label="Mood"
              value={form.mood}
              anchorLabel="Low → High"
              onChange={rating => patchForm({ mood: rating })}
              onClear={() => patchForm({ mood: null })}
              onDragActiveChange={holdPageStill}
              disabled={isLocked}
            />
          </View>

          <View style={styles.triggers}>
            <TriggerTags
              label="Triggers"
              options={TRIGGER_OPTIONS}
              selected={form.triggers}
              onToggle={tag => patchForm(toggleTrigger(form, tag))}
              disabled={isLocked}
            />
          </View>

          <View style={[styles.note, showsNote && styles.noteOpen]}>
            {showsNote ? (
              <>
                <Eyebrow>Note</Eyebrow>
                <TextInput
                  value={form.note}
                  onChangeText={note => {
                    setNoteCutShort(false);
                    patchForm({ note });
                  }}
                  editable={!isLocked}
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
                  disabled={isLocked}
                  onBegin={beginDictation}
                  onFinish={() => {
                    dictationActions.finish();
                  }}
                  onAbandon={() => {
                    dictationActions.abandon();
                  }}
                />
                {noteCutShort ? (
                  <Text style={styles.noteLimit}>
                    A note holds {NOTE_MAX_LENGTH} characters, so the end of
                    what you said was left out.
                  </Text>
                ) : null}
              </>
            ) : (
              <TextAction
                onPress={() => setNoteOpened(true)}
                accessibilityLabel="Add a note"
              >
                Add a note
              </TextAction>
            )}
          </View>

          <View style={styles.actions}>
            <Button
              label={isEditing ? 'Update check-in' : 'Save check-in'}
              onPress={() => {
                handleSave();
              }}
              disabled={!canSave}
              style={styles.save}
            />
            {/* One slot, always filled, so nothing below it moves. */}
            {isDirty ? (
              <Button
                label="Discard changes"
                variant="quiet"
                onPress={() => {
                  setNoteCutShort(false);
                  setNoteOpened(false);
                  patchForm(formFromEntry(saved));
                }}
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
              // Writes nothing: a day without an entry is a skipped day.
              <Button
                label="Skip today"
                variant="quiet"
                onPress={() => navigation.navigate(Routes.Home)}
                disabled={busy}
              />
            )}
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
        </ScreenScroll>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  status: {
    color: colors.textLabel,
    fontSize: wp(typography.fontSize.caption),
    lineHeight: wp(typography.fontSize.caption) * typography.lineHeight.snug,
    flexShrink: 1,
  },
  /**
   * In the header row's right-hand slot: shrinks before the title does, and
   * wraps toward it rather than away. Under the title it starts where that does.
   */
  statusBeside: {
    textAlign: 'right',
  },
  statusError: {
    color: colors.danger,
  },
  /** The rows bring their own 44pt of touch, so this is the pitch's slack. */
  ratings: {
    marginTop: hp(spacing.md),
    gap: hp(spacing.lg),
  },
  triggers: {
    marginTop: hp(spacing.lg),
  },
  note: {
    marginTop: hp(spacing.sm),
    gap: hp(spacing.sm),
  },
  /** As far from the triggers as they are from the sliders. */
  noteOpen: {
    marginTop: hp(spacing.xl),
  },
  noteLimit: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    lineHeight: wp(typography.fontSize.micro) * typography.lineHeight.normal,
  },
  noteInput: {
    minHeight: touchHeight(48),
    backgroundColor: colors.background,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: sections.journal.line,
    paddingHorizontal: wp(spacing.md),
    paddingVertical: hp(spacing.sm),
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.label),
  },
  actions: {
    marginTop: hp(spacing.md),
    gap: hp(spacing.xs),
  },
  save: {
    minHeight: touchHeight(64),
  },
});

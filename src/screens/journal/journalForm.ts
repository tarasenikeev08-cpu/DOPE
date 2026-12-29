/**
 * Journal — form state and its mapping to the persistence model.
 *
 * Kept pure and separate from the screen so the "already have today's entry"
 * behaviour is unit-testable without rendering anything.
 */
import type { JournalEntry, JournalEntryInput } from '../../data/models';
import type { LocalDate } from '../../data/time/localDay';
import { RATING_MAX, RATING_MIN } from './components/RatingSlider';
import { formatClockTime } from '../../utils/formatTime';

export type JournalForm = {
  mood: number | null;
  focusRating: number | null;
  urgeIntensity: number | null;
  triggers: string[];
  note: string;
};

export const EMPTY_FORM: JournalForm = {
  mood: null,
  focusRating: null,
  urgeIntensity: null,
  triggers: [],
  note: '',
};

/** Tap-first trigger tags. Short, concrete, and not judgemental. */
export const TRIGGER_OPTIONS = [
  'Boredom',
  'Stress',
  'Tired',
  'Notification',
  'Commute',
  'Social',
  'Late night',
  'Avoiding work',
] as const;

export const NOTE_MAX_LENGTH = 140;

/**
 * Adds dictated text to the note.
 *
 * Appended, not replaced: a user who typed a line and then dictated meant to
 * add to it. The field's own limit applies to speech too, and `cutShort` says
 * when it did, so the screen can tell the user rather than drop words quietly.
 */
export function appendToNote(
  note: string,
  transcript: string,
): { note: string; cutShort: boolean } {
  const joined = [note.trim(), transcript.trim()].filter(Boolean).join(' ');
  return {
    note: joined.slice(0, NOTE_MAX_LENGTH).trimEnd(),
    cutShort: joined.length > NOTE_MAX_LENGTH,
  };
}

/** Populates the form from a saved entry — the edit-mode path. */
export function formFromEntry(entry: JournalEntry | null): JournalForm {
  if (!entry) {
    return EMPTY_FORM;
  }
  return {
    mood: normaliseRating(entry.mood),
    focusRating: normaliseRating(entry.focusRating),
    urgeIntensity: normaliseRating(entry.urgeIntensity),
    triggers: [...entry.triggers],
    note: entry.note ?? '',
  };
}

/**
 * Maps the form to a repository input.
 *
 * Every field is passed EXPLICITLY, including `null`. The repository treats
 * `undefined` as "leave the stored value alone" and `null` as "clear it", so
 * omitting an unset field would make it impossible to clear a rating you had
 * previously saved.
 *
 * The day is explicit too. A form opened at 23:55 and saved at 00:05 is still
 * the day it says at the top of the screen, not the one that has just begun.
 */
export function formToInput(
  form: JournalForm,
  localDate: LocalDate,
): JournalEntryInput {
  const note = form.note.trim();
  return {
    localDate,
    mood: normaliseRating(form.mood),
    focusRating: normaliseRating(form.focusRating),
    urgeIntensity: normaliseRating(form.urgeIntensity),
    triggers: form.triggers,
    note: note === '' ? null : note,
  };
}

export function formsEqual(a: JournalForm, b: JournalForm): boolean {
  return (
    a.mood === b.mood &&
    a.focusRating === b.focusRating &&
    a.urgeIntensity === b.urgeIntensity &&
    a.note.trim() === b.note.trim() &&
    a.triggers.length === b.triggers.length &&
    // Order is not meaningful for tags.
    [...a.triggers].sort().join('\u0000') ===
      [...b.triggers].sort().join('\u0000')
  );
}

export function toggleTrigger(form: JournalForm, tag: string): JournalForm {
  const triggers = form.triggers.includes(tag)
    ? form.triggers.filter(t => t !== tag)
    : [...form.triggers, tag];
  return { ...form, triggers };
}

/**
 * Clamps a rating to the stored scale and rounds it to a whole number.
 *
 * The slider reports integers already, so this is a boundary guard rather than
 * a conversion: anything reaching the form from outside it — a restored entry
 * written by an older build, a value nudged by an accessibility action — ends
 * up as a whole number inside the bounds or as null, never as a fraction the
 * repository would reject.
 *
 * `setRating` used to live here and meant "tapping the chosen box again clears
 * it". A slider has no box to tap twice, so clearing is now an explicit
 * control on the label row and the form just takes null.
 */
export function normaliseRating(value: number | null): number | null {
  if (value === null || !Number.isFinite(value)) {
    return null;
  }
  return Math.min(RATING_MAX, Math.max(RATING_MIN, Math.round(value)));
}

/** Epoch ms -> 'HH:MM' local. Re-exported from the shared time utils. */
export { formatClockTime };

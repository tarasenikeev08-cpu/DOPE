/**
 * Journal — form state and its mapping to the persistence model.
 *
 * Kept pure and separate from the screen so the "already have today's entry"
 * behaviour is unit-testable without rendering anything.
 */
import type { JournalEntry, JournalEntryInput } from '../../data/models';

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

/** Populates the form from a saved entry — the edit-mode path. */
export function formFromEntry(entry: JournalEntry | null): JournalForm {
  if (!entry) {
    return EMPTY_FORM;
  }
  return {
    mood: entry.mood,
    focusRating: entry.focusRating,
    urgeIntensity: entry.urgeIntensity,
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
 * `localDate` is deliberately omitted: the repository keys the row to the
 * user's LOCAL day through its own TimeContext, which is the only place that
 * logic lives.
 */
export function formToInput(form: JournalForm): JournalEntryInput {
  const note = form.note.trim();
  return {
    mood: form.mood,
    focusRating: form.focusRating,
    urgeIntensity: form.urgeIntensity,
    triggers: form.triggers,
    note: note === '' ? null : note,
  };
}

/** True when the user has entered nothing worth saving. */
export function isFormEmpty(form: JournalForm): boolean {
  return (
    form.mood === null &&
    form.focusRating === null &&
    form.urgeIntensity === null &&
    form.triggers.length === 0 &&
    form.note.trim() === ''
  );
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
 * Tapping the selected value again clears it, so a rating entered by mistake
 * can be removed and the day can legitimately stay partly or wholly empty.
 */
export function setRating(
  current: number | null,
  tapped: number,
): number | null {
  return current === tapped ? null : tapped;
}

/** Epoch ms -> 'HH:MM' in the device's local zone. */
export function formatClockTime(ms: number): string {
  const at = new Date(ms);
  return `${String(at.getHours()).padStart(2, '0')}:${String(
    at.getMinutes(),
  ).padStart(2, '0')}`;
}

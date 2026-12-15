import type { JournalEntry } from '../../../data/models';
import {
  EMPTY_FORM,
  formFromEntry,
  formToInput,
  formatClockTime,
  formsEqual,
  isFormEmpty,
  normaliseRating,
  toggleTrigger,
} from '../journalForm';

const entry: JournalEntry = {
  localDate: '2026-06-15',
  mood: 4,
  focusRating: 3,
  urgeIntensity: 2,
  triggers: ['Stress', 'Tired'],
  note: 'held the morning window',
  recordedAtMs: 1_700_000_000_000,
  timeZone: 'America/New_York',
  utcOffsetMinutes: -240,
  updatedAtMs: 1_700_000_600_000,
};

describe('formFromEntry', () => {
  it('is empty when there is no entry for today', () => {
    expect(formFromEntry(null)).toEqual(EMPTY_FORM);
  });

  it('populates every field from a saved entry (edit mode)', () => {
    expect(formFromEntry(entry)).toEqual({
      mood: 4,
      focusRating: 3,
      urgeIntensity: 2,
      triggers: ['Stress', 'Tired'],
      note: 'held the morning window',
    });
  });

  it('copies the triggers array rather than sharing it', () => {
    const form = formFromEntry(entry);
    form.triggers.push('Boredom');
    expect(entry.triggers).toEqual(['Stress', 'Tired']);
  });

  it('turns a null note into an empty string for the input', () => {
    expect(formFromEntry({ ...entry, note: null }).note).toBe('');
  });
});

describe('formToInput', () => {
  it('passes every field EXPLICITLY, including nulls', () => {
    // This is what makes clearing a previously-saved rating possible: the
    // repository reads `undefined` as "leave alone" and `null` as "clear".
    expect(formToInput(EMPTY_FORM)).toEqual({
      mood: null,
      focusRating: null,
      urgeIntensity: null,
      triggers: [],
      note: null,
    });
  });

  it('omits localDate so the repository owns the local-day key', () => {
    expect('localDate' in formToInput(EMPTY_FORM)).toBe(false);
  });

  it('trims the note and treats whitespace as empty', () => {
    expect(formToInput({ ...EMPTY_FORM, note: '  ok  ' }).note).toBe('ok');
    expect(formToInput({ ...EMPTY_FORM, note: '   ' }).note).toBeNull();
  });
});

describe('isFormEmpty', () => {
  it('is true only when nothing has been entered', () => {
    expect(isFormEmpty(EMPTY_FORM)).toBe(true);
    expect(isFormEmpty({ ...EMPTY_FORM, mood: 1 })).toBe(false);
    expect(isFormEmpty({ ...EMPTY_FORM, urgeIntensity: 1 })).toBe(false);
    expect(isFormEmpty({ ...EMPTY_FORM, triggers: ['Tired'] })).toBe(false);
    expect(isFormEmpty({ ...EMPTY_FORM, note: 'x' })).toBe(false);
    expect(isFormEmpty({ ...EMPTY_FORM, note: '   ' })).toBe(true);
  });
});

describe('formsEqual (drives the dirty state)', () => {
  it('ignores trigger order and note whitespace', () => {
    const a = { ...EMPTY_FORM, triggers: ['Tired', 'Stress'], note: 'hi' };
    const b = { ...EMPTY_FORM, triggers: ['Stress', 'Tired'], note: ' hi ' };
    expect(formsEqual(a, b)).toBe(true);
  });

  it('detects real changes', () => {
    expect(formsEqual(EMPTY_FORM, { ...EMPTY_FORM, mood: 3 })).toBe(false);
    expect(formsEqual(EMPTY_FORM, { ...EMPTY_FORM, triggers: ['Tired'] })).toBe(
      false,
    );
  });

  it('treats urge 0 as different from unset', () => {
    expect(formsEqual(EMPTY_FORM, { ...EMPTY_FORM, urgeIntensity: 1 })).toBe(
      false,
    );
  });
});

describe('toggleTrigger', () => {
  it('adds then removes a tag', () => {
    const once = toggleTrigger(EMPTY_FORM, 'Tired');
    expect(once.triggers).toEqual(['Tired']);
    expect(toggleTrigger(once, 'Tired').triggers).toEqual([]);
  });
});

describe('normaliseRating', () => {
  // `setRating` lived here and meant "tapping the chosen box again clears it".
  // There is no box to tap twice on a slider; clearing is its own control and
  // the form simply takes null. What is left is a boundary guard.

  it('passes a whole number inside the scale straight through', () => {
    for (let rating = 1; rating <= 10; rating += 1) {
      expect(normaliseRating(rating)).toBe(rating);
    }
  });

  it('keeps null as null — an unrated day stays unrated', () => {
    expect(normaliseRating(null)).toBeNull();
  });

  it('rounds to a whole number, because only whole numbers are stored', () => {
    expect(normaliseRating(4.4)).toBe(4);
    expect(normaliseRating(4.5)).toBe(5);
    expect(normaliseRating(9.99)).toBe(10);
  });

  it('clamps to the scale rather than letting the repository reject it', () => {
    // An entry written by an older build, or an accessibility action racing
    // the bounds, should land inside the scale instead of throwing at save.
    expect(normaliseRating(0)).toBe(1);
    expect(normaliseRating(-20)).toBe(1);
    expect(normaliseRating(11)).toBe(10);
    expect(normaliseRating(1000)).toBe(10);
  });

  it('treats a non-finite value as no rating at all', () => {
    expect(normaliseRating(Number.NaN)).toBeNull();
    expect(normaliseRating(Number.POSITIVE_INFINITY)).toBeNull();
  });
});

describe('formatClockTime', () => {
  it('formats local wall-clock time', () => {
    const at = new Date();
    at.setHours(9, 5, 0, 0);
    expect(formatClockTime(at.getTime())).toBe('09:05');
    at.setHours(21, 40, 0, 0);
    expect(formatClockTime(at.getTime())).toBe('21:40');
  });
});

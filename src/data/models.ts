/**
 * DOPE — persisted domain models.
 *
 * These are the types app code sees. They are camelCase and fully typed;
 * the snake_case SQL rows never leave the repositories.
 */
import type { LocalDate } from './time/localDay';

export type { LocalDate };

// ─── Journal ────────────────────────────────────────────────────────────────
/** 1 (worst) – 5 (best). */
export type Rating = 1 | 2 | 3 | 4 | 5;

export type JournalEntry = {
  localDate: LocalDate;
  /** Every field is optional: the check-in is skippable. */
  /** Whole number 1–10, or null when not reported. */
  mood: number | null;
  /** Whole number 1–10, or null when not reported. */
  focusRating: number | null;
  /** Craving / urge intensity, 1–10, where 1 is none. Null when not reported. */
  urgeIntensity: number | null;
  /** Free-form trigger tags, e.g. ['boredom', 'commute']. */
  triggers: string[];
  note: string | null;
  /** When the entry was first written (UTC epoch ms). */
  recordedAtMs: number;
  /** IANA zone the user was in when writing — useful when debugging travel. */
  timeZone: string;
  utcOffsetMinutes: number;
  updatedAtMs: number;
};

/** How often one trigger tag was logged. */
export type TriggerCount = {
  trigger: string;
  count: number;
};

/**
 * What the journal says about urges and triggers over a date range.
 * Aggregated in SQL, not by loading entries and counting in JS.
 */
export type JournalTriggerSummary = {
  /** Entries recorded in the range. */
  entryCount: number;
  /** Entries carrying at least one trigger tag. */
  taggedEntryCount: number;
  /** Mean urge intensity across entries that recorded one; null if none did. */
  averageUrgeIntensity: number | null;
  /** Most-logged tags first, then alphabetical. */
  topTriggers: TriggerCount[];
};

export type JournalEntryInput = {
  /** Defaults to today in the active TimeContext. */
  localDate?: LocalDate;
  mood?: number | null;
  focusRating?: number | null;
  urgeIntensity?: number | null;
  triggers?: string[];
  note?: string | null;
};

// ─── Daily routine ──────────────────────────────────────────────────────────
export type RoutineBlockKind = 'no_phone' | 'focus' | 'wind_down' | 'custom';

export const ROUTINE_BLOCK_KINDS: readonly RoutineBlockKind[] = [
  'no_phone',
  'focus',
  'wind_down',
  'custom',
];

/**
 * Bitmask: Monday is bit 0 … Sunday is bit 6.
 *
 * A bitmask in one INTEGER column (rather than a JSON array or a join table)
 * so SQL can filter directly — see `routineRepository.listBlocksForDate`,
 * which does `WHERE days_of_week & ?`.
 */
/* eslint-disable no-bitwise -- deliberate: see above */
export const WEEKDAY_BITS = {
  monday: 1 << 0,
  tuesday: 1 << 1,
  wednesday: 1 << 2,
  thursday: 1 << 3,
  friday: 1 << 4,
  saturday: 1 << 5,
  sunday: 1 << 6,
} as const;
/* eslint-enable no-bitwise */

export const EVERY_DAY = 0b111_1111; // 127
export const WEEKDAYS_ONLY = 0b001_1111; // Mon–Fri

export type RoutineBlock = {
  id: string;
  label: string;
  kind: RoutineBlockKind;
  /** Minutes from local midnight, 0–1439. */
  startMinute: number;
  /** Minutes from local midnight, 1–1440. Always > startMinute. */
  endMinute: number;
  /** Weekday bitmask; see WEEKDAY_BITS. */
  daysOfWeek: number;
  sortOrder: number;
  isEnabled: boolean;
  createdAtMs: number;
  updatedAtMs: number;
};

export type RoutineBlockInput = {
  /** Omit to create; provide to update in place. */
  id?: string;
  label: string;
  kind: RoutineBlockKind;
  startMinute: number;
  endMinute: number;
  daysOfWeek?: number;
  sortOrder?: number;
  isEnabled?: boolean;
};

export type RoutineCompletionStatus = 'done' | 'skipped' | 'missed';

export type RoutineCompletion = {
  localDate: LocalDate;
  blockId: string;
  status: RoutineCompletionStatus;
  completedAtMs: number | null;
  updatedAtMs: number;
};

/** Per-day adherence, the shape the Focus Score and Statistics consume. */
export type RoutineAdherenceDay = {
  localDate: LocalDate;
  done: number;
  skipped: number;
  missed: number;
  /** Rows recorded for the day. */
  recorded: number;
};

// ─── Focus sessions ─────────────────────────────────────────────────────────
export type FocusSessionKind = 'soundwave' | 'focus_block';

export type FocusSession = {
  id: string;
  /** The local day the session STARTED. */
  localDate: LocalDate;
  startedAtMs: number;
  /** null while the session is still running. */
  endedAtMs: number | null;
  /** Set exactly when the session ends. */
  durationMs: number | null;
  kind: FocusSessionKind;
  trackId: string | null;
  timeZone: string;
  createdAtMs: number;
};

export type StartFocusSessionInput = {
  kind: FocusSessionKind;
  trackId?: string | null;
  /** Defaults to now. */
  startedAtMs?: number;
};

/** Total focus time for one local day. */
export type FocusDurationDay = {
  localDate: LocalDate;
  totalMs: number;
  sessionCount: number;
};

/** Focus time aggregated across a whole date range. */
export type FocusDurationTotal = {
  totalMs: number;
  sessionCount: number;
};

// ─── Blocked-app open attempts ──────────────────────────────────────────────
/**
 * A count only. Apple's Screen Time API exposes opaque tokens, so which app
 * the user tried to open is deliberately unknowable.
 */
export type BlockAttemptDay = {
  localDate: LocalDate;
  attemptCount: number;
  lastAttemptAtMs: number | null;
  updatedAtMs: number;
};

// ─── Focus Score ────────────────────────────────────────────────────────────
/**
 * The inputs a score was derived from, stored alongside it so a trend chart can
 * explain itself and so recomputation is auditable. Stored as JSON, so this
 * shape can grow without a migration.
 *
 * NOTE: computing the score is NOT part of the persistence layer — this layer
 * only stores whatever the scoring logic produces.
 */
export type FocusScoreBreakdown = {
  blockedAttempts?: number;
  /** 0–1 share of routine blocks completed. */
  routineAdherence?: number;
  journalFocusRating?: number | null;
  journalUrgeIntensity?: number | null;
  focusMinutes?: number;
  /** Any additional weighted components. */
  components?: Record<string, number>;

  /** The weighted mean before warm-up, 0–100. */
  rawValue?: number;
  /** 0–1 hedge for too few days of data. */
  warmUpFactor?: number;
  /** 0–1 hedge for too few signals on the day. */
  breadthFactor?: number;
  /** warmUpFactor × breadthFactor. */
  confidence?: number;
  /** Distinct days of data the score rests on. */
  daysOfData?: number;
  /** Per-component audit — what counted, what did not, and why. */
  contributions?: FocusScoreContributionRecord[];
  /** Formula version that produced the score. */
  version?: number;
};

/**
 * One component's contribution, as stored. Structural rather than importing
 * the scoring module's type: the scoring engine depends on this layer, never
 * the other way around.
 */
export type FocusScoreContributionRecord = {
  id: string;
  label: string;
  /**
   * `present` — a known value, including a real zero.
   * `absent` — could have had a value and does not (e.g. no check-in).
   * `unavailable` — the feature producing it does not exist in this build.
   */
  state: 'present' | 'absent' | 'unavailable';
  direction: 'up' | 'down';
  rawValue: number | null;
  /** The standard rawValue was judged against, when there is one to show. */
  comparedTo?: number;
  subScore: number | null;
  weight: number;
  effectiveWeight: number;
  points: number;
  note?: string;
};

export type FocusScoreRecord = {
  localDate: LocalDate;
  /** 0–100. */
  score: number;
  breakdown: FocusScoreBreakdown;
  computedAtMs: number;
};

// ─── Activity library (v1.1) ────────────────────────────────────────────────
/**
 * How much a practice asks of the user. The rotation rules key off this, and
 * `isHighEffort` in src/activities/library.ts derives "a real commitment"
 * from it rather than storing a second flag that could disagree.
 */
export type ActivityTier = 'two_minute' | 'one_day' | 'multi_day';

/** A library item. Content only — nothing here is per-user state. */
export type ActivityDefinition = {
  /** Stable key, stored on adoptions. Never renumber or reuse one. */
  id: string;
  tier: ActivityTier;
  name: string;
  description: string;
  /** Days a multi-day practice runs for. Absent on single-day tiers. */
  defaultDays?: number;
  /**
   * What the user should brace for, where not knowing would read as something
   * going wrong. REQUIRED on anything that cuts caffeine — see the standing
   * safety rule at the top of src/activities/library.ts.
   */
  whatToExpect?: string;
  /**
   * Whether the practice REMOVES caffeine, as opposed to merely mentioning
   * it. Stated outright rather than inferred from the wording: "a litre of
   * water before your coffee" mentions coffee and takes none away, while a
   * future item might cut it without using the word. Any item whose text
   * mentions caffeine must set this either way, and setting it true requires
   * a `whatToExpect` covering the first-days headache.
   */
  cutsCaffeine?: boolean;
};

/**
 * An adoption's lifecycle.
 *
 * `abandoned` rather than deleted: a practice someone gave up on is a real
 * finding, and the effect analysis in part 2 needs to be able to see that the
 * days after it stopped are not days it was running. Adoptions are never
 * removed from the database.
 */
export type ActivityAdoptionStatus = 'active' | 'completed' | 'abandoned';

/**
 * A commitment the user made. The SPAN lives here; whether each day was kept
 * lives in ActivityDayLog, because a multi-day practice is a start, an end,
 * and a series of days that went one way or the other — not a flag.
 */
export type ActivityAdoption = {
  id: string;
  activityId: string;
  tier: ActivityTier;
  startedOn: LocalDate;
  /** Inclusive final day. Null for single-day tiers, which have no span. */
  endsOn: LocalDate | null;
  status: ActivityAdoptionStatus;
  createdAtMs: number;
  updatedAtMs: number;
};

export type ActivityAdoptionInput = {
  activityId: string;
  tier: ActivityTier;
  /** Defaults to today. */
  startedOn?: LocalDate;
  /** Required for multi_day, rejected for the single-day tiers. */
  endsOn?: LocalDate;
};

/** Whether one day of a practice went the way it was meant to. */
export type ActivityDayStatus = 'kept' | 'missed';

/**
 * One day of one adoption.
 *
 * The ABSENCE of a row means "not recorded", which is deliberately different
 * from `missed`. Part 2 must be able to tell a day the user said they slipped
 * from a day they never opened the app.
 */
export type ActivityDayLog = {
  adoptionId: string;
  /** Carried alongside so analysis never needs a second query. */
  activityId: string;
  tier: ActivityTier;
  localDate: LocalDate;
  status: ActivityDayStatus;
  loggedAtMs: number;
  updatedAtMs: number;
};

/** A library item the user turned down. Never suggested again. */
export type ActivityDismissal = {
  activityId: string;
  dismissedAtMs: number;
};

// ─── Settings + onboarding ──────────────────────────────────────────────────
export type AppSettings = {
  onboardingCompleted: boolean;
  onboardingCompletedAtMs: number | null;
  /** What the user said is pulling their attention, from onboarding. */
  resetFocusAreas: string[];
  /**
   * Apple content categories the user INTENDS to block. Captured during
   * onboarding; actually applied in the native Screen Time phase, which cannot
   * tell us what was chosen (the picker returns opaque tokens), so this intent
   * is all the app itself will ever know.
   */
  blockerIntent: string[];
  soundwaveVolume: number;
  hapticsEnabled: boolean;
  notificationsEnabled: boolean;
  /** Minutes from local midnight for the check-in nudge; null = off. */
  dailyCheckInReminderMinute: number | null;
  /** Last zone we saw, so the app can notice travel. */
  lastKnownTimeZone: string | null;
  /**
   * The library item most recently put in front of the user. Lets the rotation
   * alternate tiers and avoid showing the same card twice running, without
   * needing a table for one value.
   */
  lastSuggestedActivityId: string | null;
  /** Schema version of the settings blob itself, for future reshaping. */
  settingsRevision: number;
};

export const DEFAULT_SETTINGS: AppSettings = {
  onboardingCompleted: false,
  onboardingCompletedAtMs: null,
  resetFocusAreas: [],
  blockerIntent: [],
  soundwaveVolume: 0.8,
  hapticsEnabled: true,
  notificationsEnabled: false,
  dailyCheckInReminderMinute: null,
  lastKnownTimeZone: null,
  lastSuggestedActivityId: null,
  settingsRevision: 1,
};

export type SettingsKey = keyof AppSettings;

/**
 * The expected runtime type of each setting.
 *
 * Needed because a setting's DEFAULT cannot describe its type: nullable
 * settings default to `null`, and `typeof null === 'object'`, so inferring the
 * type from the default would reject every real value they ever hold. Declared
 * explicitly instead, and used both to validate writes and to discard values
 * left behind by an older build whose shape has since changed.
 *
 * Adding a setting means adding it here too — a test asserts the two maps
 * cover exactly the same keys.
 */
export type SettingValueKind =
  | 'boolean'
  | 'number'
  | 'string'
  | 'nullable-number'
  | 'nullable-string'
  | 'string-array';

export const SETTING_KINDS: Record<SettingsKey, SettingValueKind> = {
  onboardingCompleted: 'boolean',
  onboardingCompletedAtMs: 'nullable-number',
  resetFocusAreas: 'string-array',
  blockerIntent: 'string-array',
  soundwaveVolume: 'number',
  hapticsEnabled: 'boolean',
  notificationsEnabled: 'boolean',
  dailyCheckInReminderMinute: 'nullable-number',
  lastKnownTimeZone: 'nullable-string',
  lastSuggestedActivityId: 'nullable-string',
  settingsRevision: 'number',
};

/** True when `value` is acceptable for a setting of this kind. */
export function matchesSettingKind(
  value: unknown,
  kind: SettingValueKind,
): boolean {
  switch (kind) {
    case 'boolean':
      return typeof value === 'boolean';
    case 'number':
      return typeof value === 'number' && Number.isFinite(value);
    case 'string':
      return typeof value === 'string';
    case 'nullable-number':
      return (
        value === null || (typeof value === 'number' && Number.isFinite(value))
      );
    case 'nullable-string':
      return value === null || typeof value === 'string';
    case 'string-array':
      return (
        Array.isArray(value) && value.every(item => typeof item === 'string')
      );
    default:
      return false;
  }
}

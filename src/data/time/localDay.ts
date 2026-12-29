/**
 * DOPE — local-day logic.
 *
 * Every daily record (journal, routine completion, block attempts, focus
 * scores) is keyed by the user's LOCAL calendar day, never by UTC. This module
 * is the only place that converts between instants and local days.
 *
 * Why this matters:
 *  - DST: a local day can be 23 or 25 hours long. Day boundaries are therefore
 *    derived from two consecutive local midnights, never from "+24h".
 *  - Travel: the day key is a plain 'YYYY-MM-DD' string, and per-day tables use
 *    it as the PRIMARY KEY with UPSERT semantics. Crossing timezones can never
 *    produce two rows for the same local date, and date enumeration walks the
 *    calendar (not milliseconds), so it can never skip or duplicate a date.
 *
 * Two resolution modes:
 *  - DEVICE zone (no `timeZone` argument) — uses plain `Date` local getters,
 *    which the OS keeps correct across DST and travel. This is what the app
 *    uses in production, and it needs no `Intl` timezone database.
 *  - EXPLICIT IANA zone (`timeZone` given) — uses `Intl`. Used by tests to
 *    simulate specific zones deterministically, and available if DOPE ever
 *    pins a user-chosen zone.
 */

/** A local calendar day, always 'YYYY-MM-DD'. Lexicographic order == chronological. */
export type LocalDate = string;

const LOCAL_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;
const MS_PER_MINUTE = 60_000;

type WallClock = {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  hour: number;
  minute: number;
  second: number;
};

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatterCache.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      // h23 avoids the "hour 24 at midnight" quirk of hour12:false.
      hourCycle: 'h23',
    });
    formatterCache.set(timeZone, formatter);
  }
  return formatter;
}

function wallClockInZone(instant: Date, timeZone: string): WallClock {
  const parts = formatterFor(timeZone).formatToParts(instant);
  const read = (type: Intl.DateTimeFormatPartTypes): number => {
    const part = parts.find(p => p.type === type);
    if (!part) {
      throw new Error(`Missing "${type}" when resolving zone "${timeZone}"`);
    }
    return Number(part.value);
  };
  return {
    year: read('year'),
    month: read('month'),
    day: read('day'),
    hour: read('hour'),
    minute: read('minute'),
    second: read('second'),
  };
}

function wallClockInDeviceZone(instant: Date): WallClock {
  return {
    year: instant.getFullYear(),
    month: instant.getMonth() + 1,
    day: instant.getDate(),
    hour: instant.getHours(),
    minute: instant.getMinutes(),
    second: instant.getSeconds(),
  };
}

function wallClockOf(instant: Date, timeZone?: string): WallClock {
  return timeZone
    ? wallClockInZone(instant, timeZone)
    : wallClockInDeviceZone(instant);
}

function pad(value: number, width = 2): string {
  return String(value).padStart(width, '0');
}

function formatLocalDate(year: number, month: number, day: number): LocalDate {
  return `${pad(year, 4)}-${pad(month)}-${pad(day)}`;
}

/** True when `value` is a well-formed, real calendar date. */
export function isValidLocalDate(value: unknown): value is LocalDate {
  if (typeof value !== 'string') {
    return false;
  }
  const match = LOCAL_DATE_PATTERN.exec(value);
  if (!match) {
    return false;
  }
  const [, y, m, d] = match;
  const year = Number(y);
  const month = Number(m);
  const day = Number(d);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  // Round-trip through UTC to reject 2026-02-30 and friends.
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

export function assertLocalDate(value: unknown): LocalDate {
  if (!isValidLocalDate(value)) {
    throw new RangeError(`Invalid local date: ${String(value)}`);
  }
  return value;
}

function parseLocalDate(date: LocalDate): {
  year: number;
  month: number;
  day: number;
} {
  const match = LOCAL_DATE_PATTERN.exec(assertLocalDate(date));
  // assertLocalDate guarantees a match.
  const [, y, m, d] = match as RegExpExecArray;
  return { year: Number(y), month: Number(m), day: Number(d) };
}

/** The local calendar day an instant falls on. */
export function toLocalDate(
  instant: Date = new Date(),
  timeZone?: string,
): LocalDate {
  const wall = wallClockOf(instant, timeZone);
  return formatLocalDate(wall.year, wall.month, wall.day);
}

/** The local calendar day an epoch-ms timestamp falls on. */
export function localDateFromMs(ms: number, timeZone?: string): LocalDate {
  return toLocalDate(new Date(ms), timeZone);
}

/** Today, in the device zone or an explicit zone. */
export function todayLocal(
  timeZone?: string,
  now: Date = new Date(),
): LocalDate {
  return toLocalDate(now, timeZone);
}

/**
 * Calendar arithmetic: add `days` to a local date.
 *
 * Done in UTC deliberately. A UTC day is always exactly 86_400_000ms, so this
 * can never be distorted by a DST shift the way local-time arithmetic would be.
 */
export function addLocalDays(date: LocalDate, days: number): LocalDate {
  const { year, month, day } = parseLocalDate(date);
  const shifted = new Date(Date.UTC(year, month - 1, day) + days * MS_PER_DAY);
  return formatLocalDate(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth() + 1,
    shifted.getUTCDate(),
  );
}

/** Chronological comparison. Negative if a < b. */
export function compareLocalDates(a: LocalDate, b: LocalDate): number {
  const left = assertLocalDate(a);
  const right = assertLocalDate(b);
  return left < right ? -1 : left > right ? 1 : 0;
}

/** Whole calendar days from `a` to `b` (b - a). */
export function diffLocalDays(a: LocalDate, b: LocalDate): number {
  const from = parseLocalDate(a);
  const to = parseLocalDate(b);
  const fromMs = Date.UTC(from.year, from.month - 1, from.day);
  const toMs = Date.UTC(to.year, to.month - 1, to.day);
  return Math.round((toMs - fromMs) / MS_PER_DAY);
}

const MAX_ENUMERATED_DAYS = 36_600; // ~100 years, a guard against runaway loops

/**
 * Every local date from `from` to `to`, inclusive and ascending.
 * Empty when `to` is before `from`. Walks the calendar, so DST cannot cause a
 * duplicated or skipped date.
 */
export function enumerateLocalDates(
  from: LocalDate,
  to: LocalDate,
): LocalDate[] {
  const span = diffLocalDays(from, to);
  if (span < 0) {
    return [];
  }
  if (span > MAX_ENUMERATED_DAYS) {
    throw new RangeError(
      `Refusing to enumerate ${span + 1} days (${from}..${to})`,
    );
  }
  const dates: LocalDate[] = [];
  let cursor = assertLocalDate(from);
  for (let i = 0; i <= span; i += 1) {
    dates.push(cursor);
    cursor = addLocalDays(cursor, 1);
  }
  return dates;
}

/**
 * Day of week for a local date, as a bit index where Monday is 0 and Sunday 6
 * (matching WEEKDAY_BITS in models.ts).
 *
 * Pure calendar arithmetic via UTC, so it is identical in every timezone — the
 * weekday of '2026-03-08' does not depend on where the user is standing.
 */
export function localDateWeekday(date: LocalDate): number {
  const { year, month, day } = parseLocalDate(date);
  const sundayFirst = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  // getUTCDay: 0=Sunday..6=Saturday -> shift so Monday=0..Sunday=6
  return (sundayFirst + 6) % 7;
}

/** Offset in minutes east of UTC for `instant` in the given (or device) zone. */
export function utcOffsetMinutes(
  instant: Date = new Date(),
  timeZone?: string,
): number {
  if (!timeZone) {
    // getTimezoneOffset is minutes WEST of UTC, so negate it. `|| 0` collapses
    // negative zero (GMT in winter negates to -0), which would otherwise fail
    // Object.is comparisons and be stored as a nonsense "-0" offset.
    return -instant.getTimezoneOffset() || 0;
  }
  const wall = wallClockInZone(instant, timeZone);
  const asIfUtc = Date.UTC(
    wall.year,
    wall.month - 1,
    wall.day,
    wall.hour,
    wall.minute,
    wall.second,
  );
  const flooredInstant = Math.floor(instant.getTime() / 1000) * 1000;
  return Math.round((asIfUtc - flooredInstant) / MS_PER_MINUTE);
}

/**
 * The first instant of a local date.
 *
 * Handles the awkward cases:
 *  - zones where 00:00 does not exist on a spring-forward date (the clock jumps
 *    straight to 01:00) — returns the first instant that actually exists;
 *  - zones with fractional offsets (+05:45, +10:30);
 *  - offsets that differ between UTC midnight and local midnight.
 */
export function startOfLocalDay(date: LocalDate, timeZone?: string): Date {
  const { year, month, day } = parseLocalDate(date);

  if (!timeZone) {
    // Local-time constructor: the engine applies the device's rules for us.
    const candidate = new Date(year, month - 1, day, 0, 0, 0, 0);
    return correctToDate(candidate, date, undefined);
  }

  const wallMidnightAsUtc = Date.UTC(year, month - 1, day, 0, 0, 0, 0);
  // First guess using the offset in effect at UTC midnight...
  const firstOffset = utcOffsetMinutes(new Date(wallMidnightAsUtc), timeZone);
  let instantMs = wallMidnightAsUtc - firstOffset * MS_PER_MINUTE;
  // ...then re-resolve with the offset actually in effect at that instant,
  // which differs on DST boundary days.
  const secondOffset = utcOffsetMinutes(new Date(instantMs), timeZone);
  if (secondOffset !== firstOffset) {
    instantMs = wallMidnightAsUtc - secondOffset * MS_PER_MINUTE;
  }

  return correctToDate(new Date(instantMs), date, timeZone);
}

/**
 * Nudge `candidate` until it is the earliest instant whose local date is
 * `target`. Covers nonexistent local midnights; bounded so it can never spin.
 */
function correctToDate(
  candidate: Date,
  target: LocalDate,
  timeZone: string | undefined,
): Date {
  const STEP_MS = 15 * MS_PER_MINUTE;
  const MAX_STEPS = 16; // +/- 4 hours; real DST shifts are at most 2h

  let current = candidate.getTime();
  for (let i = 0; i < MAX_STEPS; i += 1) {
    const at = toLocalDate(new Date(current), timeZone);
    const delta = compareLocalDates(at, target);
    if (delta === 0) {
      break;
    }
    current += delta < 0 ? STEP_MS : -STEP_MS;
  }

  // Walk back to the true boundary: the earliest instant still on `target`.
  for (let i = 0; i < MAX_STEPS; i += 1) {
    const probe = current - STEP_MS;
    if (toLocalDate(new Date(probe), timeZone) !== target) {
      break;
    }
    current = probe;
  }

  return new Date(current);
}

export type LocalDayRange = {
  /** Inclusive start, epoch ms. */
  startMs: number;
  /** Exclusive end, epoch ms. */
  endMs: number;
};

/**
 * The half-open instant range [startMs, endMs) covering a local date.
 * Derived from consecutive local midnights, so a 23h or 25h DST day is exact.
 */
export function localDayRange(
  date: LocalDate,
  timeZone?: string,
): LocalDayRange {
  const startMs = startOfLocalDay(date, timeZone).getTime();
  const endMs = startOfLocalDay(addLocalDays(date, 1), timeZone).getTime();
  return { startMs, endMs };
}

/** Length of a local day in ms — 23h/24h/25h depending on DST. */
export function localDayLengthMs(date: LocalDate, timeZone?: string): number {
  const { startMs, endMs } = localDayRange(date, timeZone);
  return endMs - startMs;
}

/** The instant range spanning `from`..`to` inclusive, as [startMs, endMs). */
export function localDateRangeToInstants(
  from: LocalDate,
  to: LocalDate,
  timeZone?: string,
): LocalDayRange {
  if (compareLocalDates(from, to) > 0) {
    throw new RangeError(`Range start ${from} is after end ${to}`);
  }
  return {
    startMs: startOfLocalDay(from, timeZone).getTime(),
    endMs: startOfLocalDay(addLocalDays(to, 1), timeZone).getTime(),
  };
}

/** The device's IANA zone, best-effort. 'UTC' if the runtime won't say. */
export function deviceTimeZone(): string {
  try {
    const resolved = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return resolved || 'UTC';
  } catch {
    return 'UTC';
  }
}

/** Wall-clock minutes since local midnight, 0–1439, as a clock shows them. */
export function localMinuteOfDay(ms: number, timeZone?: string): number {
  const local =
    Math.floor(ms / 60_000) + utcOffsetMinutes(new Date(ms), timeZone);
  return ((local % 1440) + 1440) % 1440;
}

/**
 * Milliseconds until the next LOCAL midnight.
 *
 * Not `86_400_000 - elapsed`: a DST day is 23 or 25 hours long, and
 * `startOfLocalDay` resolves the real offset for the date in question.
 */
export function msUntilNextLocalDay(nowMs: number, timeZone?: string): number {
  const today = localDateFromMs(nowMs, timeZone);
  const nextMidnight = startOfLocalDay(
    addLocalDays(today, 1),
    timeZone,
  ).getTime();
  // At least a tick, so a clock already past midnight cannot spin.
  return Math.max(1_000, nextMidnight - nowMs);
}

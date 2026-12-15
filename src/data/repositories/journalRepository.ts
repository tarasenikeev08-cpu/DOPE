/**
 * Journal repository — one optional entry per local day.
 *
 * `upsert` MERGES: fields you pass overwrite, fields you omit keep their stored
 * value, so the user can add a mood now and a note later. `recordedAtMs` is set
 * once on first write; `updatedAtMs` moves on every write.
 */
import type { SqlExecutor, SqlRow } from '../db/driver';
import type {
  JournalEntry,
  JournalEntryInput,
  JournalTriggerSummary,
} from '../models';
import {
  assertLocalDate,
  toLocalDate,
  utcOffsetMinutes,
  type LocalDate,
} from '../time/localDay';
import {
  assertIntInRange,
  parseStringArray,
  toInt,
  toNullableInt,
  toNullableText,
  toNumber,
  toText,
  type RepositoryDeps,
} from './support';

export interface JournalRepository {
  /** Creates or merges the entry for a local day (defaults to today). */
  upsert(input: JournalEntryInput): Promise<JournalEntry>;
  getByDate(localDate: LocalDate): Promise<JournalEntry | null>;
  getToday(): Promise<JournalEntry | null>;
  /** Inclusive range, ascending by date. */
  getRange(from: LocalDate, to: LocalDate): Promise<JournalEntry[]>;
  /** Most recent entries, newest first. */
  getRecent(limit?: number): Promise<JournalEntry[]>;
  hasEntry(localDate: LocalDate): Promise<boolean>;
  countInRange(from: LocalDate, to: LocalDate): Promise<number>;
  /**
   * Urge and trigger patterns across a range, aggregated IN SQL.
   *
   * Trigger tags live in a JSON column, so counting them is done with SQLite's
   * json_each rather than by loading every entry and tallying in JS — which
   * would get slower every month the user keeps journalling.
   */
  getTriggerSummary(
    from: LocalDate,
    to: LocalDate,
    options?: { limit?: number },
  ): Promise<JournalTriggerSummary>;
  /** True if a row was removed. */
  delete(localDate: LocalDate): Promise<boolean>;
}

const COLUMNS = `local_date, mood, focus_rating, urge_intensity, triggers, note,
                 recorded_at_ms, time_zone, utc_offset_minutes, updated_at_ms`;

function mapRow(row: SqlRow): JournalEntry {
  return {
    localDate: toText(row.local_date),
    mood: toNullableInt(row.mood),
    focusRating: toNullableInt(row.focus_rating),
    urgeIntensity: toNullableInt(row.urge_intensity),
    triggers: parseStringArray(row.triggers),
    note: toNullableText(row.note),
    recordedAtMs: toInt(row.recorded_at_ms),
    timeZone: toText(row.time_zone),
    utcOffsetMinutes: toInt(row.utc_offset_minutes),
    updatedAtMs: toInt(row.updated_at_ms),
  };
}

async function readOne(
  db: SqlExecutor,
  localDate: LocalDate,
): Promise<JournalEntry | null> {
  const { rows } = await db.execute(
    `SELECT ${COLUMNS} FROM journal_entries WHERE local_date = ?`,
    [localDate],
  );
  return rows.length ? mapRow(rows[0]) : null;
}

export function createJournalRepository({
  driver,
  time,
}: RepositoryDeps): JournalRepository {
  return {
    async upsert(input) {
      const localDate = input.localDate
        ? assertLocalDate(input.localDate)
        : time.today();

      // Validate before touching the database so errors are about the input,
      // not a CHECK constraint.
      // 1–10 on every rating, matching the sliders and the CHECK constraints
      // from migration 003. Urges start at 1, where 1 means none.
      const mood = assertIntInRange(input.mood, 1, 10, 'mood');
      const focusRating = assertIntInRange(
        input.focusRating,
        1,
        10,
        'focusRating',
      );
      const urgeIntensity = assertIntInRange(
        input.urgeIntensity,
        1,
        10,
        'urgeIntensity',
      );

      const now = time.now();
      const nowMs = now.getTime();

      return driver.transaction(async tx => {
        const existing = await readOne(tx, localDate);

        // Merge: `undefined` means "leave alone", explicit `null` means "clear".
        const merged = {
          mood: input.mood === undefined ? existing?.mood ?? null : mood,
          focusRating:
            input.focusRating === undefined
              ? existing?.focusRating ?? null
              : focusRating,
          urgeIntensity:
            input.urgeIntensity === undefined
              ? existing?.urgeIntensity ?? null
              : urgeIntensity,
          triggers:
            input.triggers === undefined
              ? existing?.triggers ?? []
              : input.triggers,
          note: input.note === undefined ? existing?.note ?? null : input.note,
        };

        await tx.execute(
          `INSERT INTO journal_entries (${COLUMNS})
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(local_date) DO UPDATE SET
             mood               = excluded.mood,
             focus_rating       = excluded.focus_rating,
             urge_intensity     = excluded.urge_intensity,
             triggers           = excluded.triggers,
             note               = excluded.note,
             time_zone          = excluded.time_zone,
             utc_offset_minutes = excluded.utc_offset_minutes,
             updated_at_ms      = excluded.updated_at_ms`,
          [
            localDate,
            merged.mood,
            merged.focusRating,
            merged.urgeIntensity,
            JSON.stringify(merged.triggers),
            merged.note,
            // recorded_at_ms is only used on INSERT; the UPDATE branch keeps
            // the original, so first-write time survives later edits.
            existing?.recordedAtMs ?? nowMs,
            time.timeZoneName(),
            utcOffsetMinutes(now, time.timeZone()),
            nowMs,
          ],
        );

        const saved = await readOne(tx, localDate);
        if (!saved) {
          throw new Error(`Journal upsert for ${localDate} did not persist`);
        }
        return saved;
      });
    },

    // `async` so an invalid date REJECTS rather than throwing synchronously:
    // callers should never have to handle both from one promise-returning API.
    async getByDate(localDate) {
      return readOne(driver, assertLocalDate(localDate));
    },

    getToday() {
      return readOne(driver, time.today());
    },

    async getRange(from, to) {
      const { rows } = await driver.execute(
        `SELECT ${COLUMNS} FROM journal_entries
         WHERE local_date BETWEEN ? AND ?
         ORDER BY local_date ASC`,
        [assertLocalDate(from), assertLocalDate(to)],
      );
      return rows.map(mapRow);
    },

    async getRecent(limit = 30) {
      const { rows } = await driver.execute(
        `SELECT ${COLUMNS} FROM journal_entries
         ORDER BY local_date DESC
         LIMIT ?`,
        [Math.max(1, Math.trunc(limit))],
      );
      return rows.map(mapRow);
    },

    async hasEntry(localDate) {
      const { rows } = await driver.execute(
        'SELECT 1 AS present FROM journal_entries WHERE local_date = ?',
        [assertLocalDate(localDate)],
      );
      return rows.length > 0;
    },

    async countInRange(from, to) {
      const { rows } = await driver.execute(
        `SELECT COUNT(*) AS total FROM journal_entries
         WHERE local_date BETWEEN ? AND ?`,
        [assertLocalDate(from), assertLocalDate(to)],
      );
      return toInt(rows[0]?.total);
    },

    async getTriggerSummary(from, to, options = {}) {
      const start = assertLocalDate(from);
      const end = assertLocalDate(to);
      const limit = Math.max(1, Math.trunc(options.limit ?? 5));

      // json_valid guards against a malformed triggers column: without it one
      // corrupt row would make json_each throw and take the whole query down.
      const counts = await driver.execute(
        `SELECT json_each.value AS trigger_name, COUNT(*) AS occurrences
         FROM journal_entries, json_each(journal_entries.triggers)
         WHERE journal_entries.local_date BETWEEN ? AND ?
           AND json_valid(journal_entries.triggers)
         GROUP BY json_each.value
         ORDER BY occurrences DESC, trigger_name ASC
         LIMIT ?`,
        [start, end, limit],
      );

      const stats = await driver.execute(
        `SELECT COUNT(*)              AS entry_count,
                SUM(
                  CASE
                    WHEN json_valid(triggers) AND json_array_length(triggers) > 0
                    THEN 1 ELSE 0
                  END
                )                     AS tagged_count,
                AVG(urge_intensity)   AS average_urge,
                COUNT(urge_intensity) AS urge_count
         FROM journal_entries
         WHERE local_date BETWEEN ? AND ?`,
        [start, end],
      );

      const row = stats.rows[0];
      return {
        entryCount: toInt(row?.entry_count),
        taggedEntryCount: toInt(row?.tagged_count),
        averageUrgeIntensity:
          toInt(row?.urge_count) === 0 ? null : toNumber(row?.average_urge),
        topTriggers: counts.rows.map(countRow => ({
          trigger: toText(countRow.trigger_name),
          count: toInt(countRow.occurrences),
        })),
      };
    },

    async delete(localDate) {
      const result = await driver.execute(
        'DELETE FROM journal_entries WHERE local_date = ?',
        [assertLocalDate(localDate)],
      );
      return result.rowsAffected > 0;
    },
  };
}

/** Exported for tests that need the same day-key rule the repository uses. */
export const journalDayKey = toLocalDate;

/**
 * Blocked-app open attempts — a per-day COUNT and nothing more.
 *
 * Apple's Screen Time API (FamilyControls / ManagedSettings) returns opaque
 * tokens, so which app the user tried to open is unknowable by design. We only
 * ever tally. `record` increments atomically in SQL so concurrent reports from
 * the native extension cannot lose a count.
 */
import type { SqlExecutor, SqlRow } from '../db/driver';
import type { BlockAttemptDay } from '../models';
import { assertLocalDate, type LocalDate } from '../time/localDay';
import { toInt, toNullableInt, toText, type RepositoryDeps } from './support';

export interface BlockAttemptRepository {
  /** Increments the tally for a local day (defaults to today). */
  record(options?: {
    localDate?: LocalDate;
    /** Instant of the attempt; defaults to now. */
    atMs?: number;
    /** How many to add; defaults to 1. */
    count?: number;
  }): Promise<BlockAttemptDay>;
  /** Overwrites the tally — for reconciling with the native extension. */
  setCount(localDate: LocalDate, count: number): Promise<BlockAttemptDay>;
  getByDate(localDate: LocalDate): Promise<BlockAttemptDay | null>;
  getToday(): Promise<BlockAttemptDay | null>;
  /** Inclusive range, ascending. Days with no attempts are simply absent. */
  getRange(from: LocalDate, to: LocalDate): Promise<BlockAttemptDay[]>;
  totalInRange(from: LocalDate, to: LocalDate): Promise<number>;
}

const COLUMNS = 'local_date, attempt_count, last_attempt_at_ms, updated_at_ms';

function mapRow(row: SqlRow): BlockAttemptDay {
  return {
    localDate: toText(row.local_date),
    attemptCount: toInt(row.attempt_count),
    lastAttemptAtMs: toNullableInt(row.last_attempt_at_ms),
    updatedAtMs: toInt(row.updated_at_ms),
  };
}

async function readOne(
  db: SqlExecutor,
  localDate: LocalDate,
): Promise<BlockAttemptDay | null> {
  const { rows } = await db.execute(
    `SELECT ${COLUMNS} FROM block_attempts WHERE local_date = ?`,
    [localDate],
  );
  return rows.length ? mapRow(rows[0]) : null;
}

export function createBlockAttemptRepository({
  driver,
  time,
}: RepositoryDeps): BlockAttemptRepository {
  async function requireRow(localDate: LocalDate): Promise<BlockAttemptDay> {
    const row = await readOne(driver, localDate);
    if (!row) {
      throw new Error(`block_attempts row for ${localDate} did not persist`);
    }
    return row;
  }

  return {
    async record(options = {}) {
      const localDate = options.localDate
        ? assertLocalDate(options.localDate)
        : time.today();
      const count = options.count ?? 1;
      if (!Number.isInteger(count) || count < 1) {
        throw new RangeError(`count must be a positive integer; got ${count}`);
      }
      const atMs = options.atMs ?? time.now().getTime();

      await driver.execute(
        `INSERT INTO block_attempts (local_date, attempt_count, last_attempt_at_ms, updated_at_ms)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(local_date) DO UPDATE SET
           attempt_count      = attempt_count + excluded.attempt_count,
           last_attempt_at_ms = MAX(
             COALESCE(block_attempts.last_attempt_at_ms, 0),
             excluded.last_attempt_at_ms
           ),
           updated_at_ms      = excluded.updated_at_ms`,
        [localDate, count, atMs, atMs],
      );

      return requireRow(localDate);
    },

    async setCount(localDate, count) {
      const date = assertLocalDate(localDate);
      if (!Number.isInteger(count) || count < 0) {
        throw new RangeError(
          `count must be a non-negative integer; got ${count}`,
        );
      }
      const nowMs = time.now().getTime();

      await driver.execute(
        `INSERT INTO block_attempts (local_date, attempt_count, last_attempt_at_ms, updated_at_ms)
         VALUES (?, ?, NULL, ?)
         ON CONFLICT(local_date) DO UPDATE SET
           attempt_count = excluded.attempt_count,
           updated_at_ms = excluded.updated_at_ms`,
        [date, count, nowMs],
      );

      return requireRow(date);
    },

    // `async` so an invalid date rejects rather than throwing synchronously.
    async getByDate(localDate) {
      return readOne(driver, assertLocalDate(localDate));
    },

    getToday() {
      return readOne(driver, time.today());
    },

    async getRange(from, to) {
      const { rows } = await driver.execute(
        `SELECT ${COLUMNS} FROM block_attempts
         WHERE local_date BETWEEN ? AND ?
         ORDER BY local_date ASC`,
        [assertLocalDate(from), assertLocalDate(to)],
      );
      return rows.map(mapRow);
    },

    async totalInRange(from, to) {
      const { rows } = await driver.execute(
        `SELECT COALESCE(SUM(attempt_count), 0) AS total FROM block_attempts
         WHERE local_date BETWEEN ? AND ?`,
        [assertLocalDate(from), assertLocalDate(to)],
      );
      return toInt(rows[0]?.total);
    },
  };
}

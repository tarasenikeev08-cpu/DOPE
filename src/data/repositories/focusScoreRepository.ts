/**
 * Focus Score repository — the daily 0–100 value plus the inputs it came from,
 * stored as a time series for trend charts.
 *
 * This layer only STORES scores. Computing them is the scoring logic's job
 * (a later build step); keeping that out of here means the algorithm can change
 * without touching persistence, and historical scores stay auditable because
 * their input breakdown was saved alongside them.
 */
import type { SqlExecutor, SqlRow } from '../db/driver';
import type { FocusScoreBreakdown, FocusScoreRecord } from '../models';
import { assertLocalDate, type LocalDate } from '../time/localDay';
import {
  parseJson,
  toInt,
  toNumber,
  toText,
  type RepositoryDeps,
} from './support';

export type SaveFocusScoreInput = {
  /** Defaults to today. */
  localDate?: LocalDate;
  /** 0–100 integer. */
  score: number;
  breakdown?: FocusScoreBreakdown;
  /** Defaults to now. */
  computedAtMs?: number;
};

export interface FocusScoreRepository {
  /** Creates or replaces the score for a local day. */
  save(input: SaveFocusScoreInput): Promise<FocusScoreRecord>;
  getByDate(localDate: LocalDate): Promise<FocusScoreRecord | null>;
  getToday(): Promise<FocusScoreRecord | null>;
  /** The time series for charts: inclusive range, ascending by date. */
  getSeries(from: LocalDate, to: LocalDate): Promise<FocusScoreRecord[]>;
  /** Most recent score on or before today. */
  getLatest(): Promise<FocusScoreRecord | null>;
  /** Mean score across the range, or null when the range has no scores. */
  averageInRange(from: LocalDate, to: LocalDate): Promise<number | null>;
  delete(localDate: LocalDate): Promise<boolean>;
}

const COLUMNS = 'local_date, score, breakdown, computed_at_ms';

function mapRow(row: SqlRow): FocusScoreRecord {
  return {
    localDate: toText(row.local_date),
    score: toInt(row.score),
    breakdown: parseJson<FocusScoreBreakdown>(row.breakdown, {}),
    computedAtMs: toInt(row.computed_at_ms),
  };
}

async function readOne(
  db: SqlExecutor,
  localDate: LocalDate,
): Promise<FocusScoreRecord | null> {
  const { rows } = await db.execute(
    `SELECT ${COLUMNS} FROM focus_scores WHERE local_date = ?`,
    [localDate],
  );
  return rows.length ? mapRow(rows[0]) : null;
}

export function createFocusScoreRepository({
  driver,
  time,
}: RepositoryDeps): FocusScoreRepository {
  return {
    async save(input) {
      const localDate = input.localDate
        ? assertLocalDate(input.localDate)
        : time.today();

      if (!Number.isInteger(input.score)) {
        throw new RangeError(
          `score must be an integer; got ${String(input.score)}`,
        );
      }
      if (input.score < 0 || input.score > 100) {
        throw new RangeError(`score must be 0–100; got ${input.score}`);
      }

      const computedAtMs = input.computedAtMs ?? time.now().getTime();

      await driver.execute(
        `INSERT INTO focus_scores (${COLUMNS})
         VALUES (?, ?, ?, ?)
         ON CONFLICT(local_date) DO UPDATE SET
           score          = excluded.score,
           breakdown      = excluded.breakdown,
           computed_at_ms = excluded.computed_at_ms`,
        [
          localDate,
          input.score,
          JSON.stringify(input.breakdown ?? {}),
          computedAtMs,
        ],
      );

      const saved = await readOne(driver, localDate);
      if (!saved) {
        throw new Error(`Focus score for ${localDate} did not persist`);
      }
      return saved;
    },

    // `async` so an invalid date rejects rather than throwing synchronously.
    async getByDate(localDate) {
      return readOne(driver, assertLocalDate(localDate));
    },

    getToday() {
      return readOne(driver, time.today());
    },

    async getSeries(from, to) {
      const { rows } = await driver.execute(
        `SELECT ${COLUMNS} FROM focus_scores
         WHERE local_date BETWEEN ? AND ?
         ORDER BY local_date ASC`,
        [assertLocalDate(from), assertLocalDate(to)],
      );
      return rows.map(mapRow);
    },

    async getLatest() {
      const { rows } = await driver.execute(
        // Not past today: a clock that was once set ahead leaves scores on
        // days that have not happened, and the newest of those is not "latest".
        `SELECT ${COLUMNS} FROM focus_scores
         WHERE local_date <= ?
         ORDER BY local_date DESC
         LIMIT 1`,
        [time.today()],
      );
      return rows.length ? mapRow(rows[0]) : null;
    },

    async averageInRange(from, to) {
      const { rows } = await driver.execute(
        `SELECT AVG(score) AS average, COUNT(*) AS total FROM focus_scores
         WHERE local_date BETWEEN ? AND ?`,
        [assertLocalDate(from), assertLocalDate(to)],
      );
      if (toInt(rows[0]?.total) === 0) {
        return null;
      }
      return toNumber(rows[0]?.average);
    },

    async delete(localDate) {
      const result = await driver.execute(
        'DELETE FROM focus_scores WHERE local_date = ?',
        [assertLocalDate(localDate)],
      );
      return result.rowsAffected > 0;
    },
  };
}

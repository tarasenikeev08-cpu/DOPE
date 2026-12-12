/**
 * The queries behind "what did your days look like around this practice".
 *
 * ══════════════════════════════════════════════════════════════════════════
 * WHAT THIS LAYER WILL AND WILL NOT DO
 * ══════════════════════════════════════════════════════════════════════════
 * It returns COUNTS and AVERAGES of scores on days grouped by whether a
 * practice was kept. It computes no difference, no ratio, no percentage, and
 * nothing that could be read as an effect size. A single user with a handful
 * of days, no control and several things changing at once cannot support a
 * causal claim, so the shape of the data this returns is deliberately one
 * that cannot be dressed up as one.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * WHY WARM-UP SCORES ARE EXCLUDED
 * ══════════════════════════════════════════════════════════════════════════
 * The scoring engine deliberately pulls a score toward 50 for the first seven
 * days of data, and the pull weakens each day. Those scores therefore RISE
 * with time regardless of behaviour. Averaging them against settled scores
 * would manufacture a difference that is an artefact of the formula — the
 * same trap that made Home's day-one-to-day-two trend read "up 7" for
 * identical behaviour.
 *
 * Breadth-hedged scores are KEPT. Unlike warm-up, breadth depends on which
 * inputs exist on a given day and does not trend, so excluding it would
 * throw away most days for a routine-only user and buy nothing.
 *
 * Scores written before the engine recorded a warm-up factor are treated as
 * settled, matching how Home reads them.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * AGGREGATED IN SQL
 * ══════════════════════════════════════════════════════════════════════════
 * Every figure here is produced by COUNT/AVG inside a date-bounded query.
 * Nothing loads a table and reduces it in JS, which is the reason this app
 * stores its history in SQLite at all.
 */
import type { SqlRow } from '../db/driver';
import type { ActivityTier } from '../models';
import { assertLocalDate, type LocalDate } from '../time/localDay';
import {
  toInt,
  toNullableText,
  toNumber,
  toText,
  type RepositoryDeps,
} from './support';

/**
 * A score counts toward a comparison only if the engine was reporting at full
 * strength on that day. json_extract returns NULL for a score written before
 * the factor existed, which `IS NULL OR` admits.
 */
const SETTLED_SCORE = `(json_extract(s.breakdown, '$.warmUpFactor') IS NULL
                        OR json_extract(s.breakdown, '$.warmUpFactor') >= 1)`;

/** Days a practice was KEPT, with a settled score, inside the window. */
const KEPT_DAYS = `
  SELECT DISTINCT l.local_date AS local_date, a.activity_id AS activity_id
  FROM activity_logs l
  JOIN activity_adoptions a ON a.id = l.adoption_id
  JOIN focus_scores s ON s.local_date = l.local_date
  WHERE l.status = 'kept'
    AND l.local_date BETWEEN ? AND ?
    AND ${SETTLED_SCORE}`;

/** One practice's two groups of days. No difference is computed here. */
export type ActivityScoreSplit = {
  activityId: string;
  tier: ActivityTier;
  /** Days kept, with a settled score. */
  withDays: number;
  /** Other scored days in the window. */
  withoutDays: number;
  /** Mean score on kept days, or null when there are none. */
  withAverage: number | null;
  /** Mean score on the other days, or null when there are none. */
  withoutAverage: number | null;
  firstKeptOn: LocalDate | null;
  lastKeptOn: LocalDate | null;
};

/** Two practices kept on the same days. Overlap is the normal case. */
export type ActivityOverlap = {
  activityId: string;
  otherActivityId: string;
  sharedDays: number;
};

/** A multi-day practice's span, and the days following it. */
export type AdoptionWindowScores = {
  adoptionId: string;
  duringDays: number;
  duringAverage: number | null;
  afterDays: number;
  afterAverage: number | null;
};

export interface ActivityAnalysisRepository {
  /**
   * Per practice: scored days where it was kept against scored days where it
   * was not, both means computed in SQL.
   */
  getScoreSplits(from: LocalDate, to: LocalDate): Promise<ActivityScoreSplit[]>;
  /** Practices kept on the same days as one another, within the window. */
  getOverlaps(from: LocalDate, to: LocalDate): Promise<ActivityOverlap[]>;
  /**
   * Scores across an adoption's span and in the `afterDays` days following
   * it — the aftereffect, which is the interesting part of a multi-day run.
   */
  getAdoptionWindowScores(
    adoptionId: string,
    options?: { afterDays?: number },
  ): Promise<AdoptionWindowScores | null>;
  /** Settled scored days in the window, the denominator for everything. */
  countSettledScoredDays(from: LocalDate, to: LocalDate): Promise<number>;
}

function mapSplit(row: SqlRow): ActivityScoreSplit {
  const withDays = toInt(row.with_days);
  const withoutDays = toInt(row.without_days);
  return {
    activityId: toText(row.activity_id),
    tier: toText(row.tier) as ActivityTier,
    withDays,
    withoutDays,
    // AVG over an empty set is NULL in SQL, which is exactly "no days", not 0.
    withAverage: withDays > 0 ? toNumber(row.with_average) : null,
    withoutAverage: withoutDays > 0 ? toNumber(row.without_average) : null,
    firstKeptOn: toNullableText(row.first_kept_on),
    lastKeptOn: toNullableText(row.last_kept_on),
  };
}

export function createActivityAnalysisRepository({
  driver,
}: RepositoryDeps): ActivityAnalysisRepository {
  return {
    async getScoreSplits(from, to) {
      const start = assertLocalDate(from);
      const end = assertLocalDate(to);

      // One pass. For each practice: its kept days (and their mean), and the
      // mean of every OTHER settled scored day in the window. The correlated
      // subquery is what keeps the "without" side out of JS.
      const { rows } = await driver.execute(
        `WITH kept AS (${KEPT_DAYS}),
              settled AS (
                SELECT s.local_date AS local_date, s.score AS score
                FROM focus_scores s
                WHERE s.local_date BETWEEN ? AND ?
                  AND ${SETTLED_SCORE}
              ),
              practices AS (
                SELECT DISTINCT a.activity_id AS activity_id, a.tier AS tier
                FROM activity_adoptions a
                JOIN activity_logs l ON l.adoption_id = a.id
                WHERE l.local_date BETWEEN ? AND ?
              )
         SELECT p.activity_id,
                p.tier,
                (SELECT COUNT(*) FROM kept k
                  WHERE k.activity_id = p.activity_id)          AS with_days,
                (SELECT AVG(se.score) FROM settled se
                  WHERE se.local_date IN (SELECT k.local_date FROM kept k
                                           WHERE k.activity_id = p.activity_id))
                                                                AS with_average,
                (SELECT COUNT(*) FROM settled se
                  WHERE se.local_date NOT IN (SELECT k.local_date FROM kept k
                                               WHERE k.activity_id = p.activity_id))
                                                                AS without_days,
                (SELECT AVG(se.score) FROM settled se
                  WHERE se.local_date NOT IN (SELECT k.local_date FROM kept k
                                               WHERE k.activity_id = p.activity_id))
                                                                AS without_average,
                (SELECT MIN(k.local_date) FROM kept k
                  WHERE k.activity_id = p.activity_id)          AS first_kept_on,
                (SELECT MAX(k.local_date) FROM kept k
                  WHERE k.activity_id = p.activity_id)          AS last_kept_on
         FROM practices p
         ORDER BY with_days DESC, p.activity_id ASC`,
        [start, end, start, end, start, end],
      );

      return rows.map(mapSplit);
    },

    async getOverlaps(from, to) {
      const start = assertLocalDate(from);
      const end = assertLocalDate(to);

      // Self-join on the day: two different practices kept on the same date.
      // Both directions are returned so each practice can list its own.
      const { rows } = await driver.execute(
        `WITH kept AS (${KEPT_DAYS})
         SELECT a.activity_id       AS activity_id,
                b.activity_id       AS other_activity_id,
                COUNT(*)            AS shared_days
         FROM kept a
         JOIN kept b
           ON b.local_date = a.local_date
          AND b.activity_id <> a.activity_id
         GROUP BY a.activity_id, b.activity_id
         ORDER BY shared_days DESC, other_activity_id ASC`,
        [start, end],
      );

      return rows.map(row => ({
        activityId: toText(row.activity_id),
        otherActivityId: toText(row.other_activity_id),
        sharedDays: toInt(row.shared_days),
      }));
    },

    async getAdoptionWindowScores(adoptionId, options = {}) {
      const afterDays = options.afterDays ?? 7;
      if (!Number.isInteger(afterDays) || afterDays < 1) {
        throw new RangeError(`afterDays must be a positive integer`);
      }

      const { rows } = await driver.execute(
        `SELECT a.id            AS adoption_id,
                a.started_on    AS started_on,
                a.ends_on       AS ends_on
         FROM activity_adoptions a
         WHERE a.id = ?`,
        [adoptionId],
      );
      if (rows.length === 0) {
        return null;
      }

      const startedOn = toText(rows[0].started_on);
      const endsOn = toNullableText(rows[0].ends_on);
      // Only a span has an "after". A single-day practice has no period to
      // measure the days following, so there is nothing honest to report.
      if (endsOn === null) {
        return null;
      }

      // SQLite date arithmetic rather than JS: the boundary stays inside the
      // same query as the averages it bounds.
      const { rows: window } = await driver.execute(
        `SELECT
           (SELECT COUNT(*) FROM focus_scores s
             WHERE s.local_date BETWEEN ? AND ? AND ${SETTLED_SCORE})   AS during_days,
           (SELECT AVG(s.score) FROM focus_scores s
             WHERE s.local_date BETWEEN ? AND ? AND ${SETTLED_SCORE})   AS during_average,
           (SELECT COUNT(*) FROM focus_scores s
             WHERE s.local_date > ?
               AND s.local_date <= date(?, '+' || ? || ' days')
               AND ${SETTLED_SCORE})                                     AS after_days,
           (SELECT AVG(s.score) FROM focus_scores s
             WHERE s.local_date > ?
               AND s.local_date <= date(?, '+' || ? || ' days')
               AND ${SETTLED_SCORE})                                     AS after_average`,
        [
          startedOn,
          endsOn,
          startedOn,
          endsOn,
          endsOn,
          endsOn,
          afterDays,
          endsOn,
          endsOn,
          afterDays,
        ],
      );

      const row = window[0] ?? {};
      const duringDays = toInt(row.during_days);
      const afterCount = toInt(row.after_days);

      return {
        adoptionId: toText(rows[0].adoption_id),
        duringDays,
        duringAverage: duringDays > 0 ? toNumber(row.during_average) : null,
        afterDays: afterCount,
        afterAverage: afterCount > 0 ? toNumber(row.after_average) : null,
      };
    },

    async countSettledScoredDays(from, to) {
      const { rows } = await driver.execute(
        `SELECT COUNT(*) AS total FROM focus_scores s
         WHERE s.local_date BETWEEN ? AND ? AND ${SETTLED_SCORE}`,
        [assertLocalDate(from), assertLocalDate(to)],
      );
      return toInt(rows[0]?.total);
    },
  };
}

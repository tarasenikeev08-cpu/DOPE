/**
 * Activity repository — adopting practices from the library, logging each day,
 * and remembering what was turned down.
 *
 * A SEPARATE REPOSITORY rather than columns on journalRepository. See the
 * header of migrations/002_activities.ts for why; the short version is that
 * activities are many-per-day and can span days, and a journal entry is
 * neither.
 *
 * Shaped for the effect analysis that lands in part 2: `getLogsInRange`
 * returns the activity id and tier already joined on, so analysis can group
 * by practice over a date window without a second query or a reshape.
 */
import type { SqlExecutor, SqlRow } from '../db/driver';
import type {
  ActivityAdoption,
  ActivityAdoptionInput,
  ActivityAdoptionStatus,
  ActivityDayLog,
  ActivityDayStatus,
  ActivityDismissal,
  ActivityTier,
} from '../models';
import {
  assertLocalDate,
  compareLocalDates,
  type LocalDate,
} from '../time/localDay';
import { createId } from '../ids';
import {
  assertNonEmptyString,
  toInt,
  toNullableText,
  toText,
  type RepositoryDeps,
} from './support';

const VALID_TIERS: readonly ActivityTier[] = [
  'two_minute',
  'one_day',
  'multi_day',
];
const VALID_STATUSES: readonly ActivityAdoptionStatus[] = [
  'active',
  'completed',
  'abandoned',
];
const VALID_DAY_STATUSES: readonly ActivityDayStatus[] = ['kept', 'missed'];

export interface ActivityRepository {
  // ── Adopting ───────────────────────────────────────────────────────────
  /** Adopts a library item. Throws if the same item is already running. */
  adopt(input: ActivityAdoptionInput): Promise<ActivityAdoption>;
  getAdoption(id: string): Promise<ActivityAdoption | null>;
  /** Every adoption, newest first. */
  listAdoptions(options?: {
    status?: ActivityAdoptionStatus;
  }): Promise<ActivityAdoption[]>;
  /**
   * Adoptions that should appear on today's log: active, and — for multi-day —
   * with today inside the span.
   */
  listActiveOn(localDate?: LocalDate): Promise<ActivityAdoption[]>;
  /** Marks an adoption completed or abandoned. Never deletes it. */
  setAdoptionStatus(
    id: string,
    status: ActivityAdoptionStatus,
  ): Promise<ActivityAdoption>;
  /**
   * Moves every active adoption that has run its course to `completed`: a
   * multi-day practice past its last day, and a one-day practice once its day
   * is over. Without the second, a one-day practice ran forever, which barred
   * every later commitment (rotation rule 3) and meant nothing ever counted
   * toward unlocking the multi-day ones (rule 5).
   *
   * Two-minute practices are open-ended habits; the user stops those. Cheap
   * and idempotent; called when the day's list is read.
   */
  closeFinishedAdoptions(today?: LocalDate): Promise<number>;

  // ── Logging ────────────────────────────────────────────────────────────
  /** Records (or changes) how one day went. */
  logDay(
    adoptionId: string,
    status: ActivityDayStatus,
    options?: { localDate?: LocalDate },
  ): Promise<ActivityDayLog>;
  /** Removes a day's record, returning it to "not recorded". */
  clearDay(adoptionId: string, localDate: LocalDate): Promise<boolean>;
  getLogsForDate(localDate: LocalDate): Promise<ActivityDayLog[]>;
  /**
   * Inclusive range, ascending. The shape part 2's analysis consumes: activity
   * id and tier are joined on, so no second lookup is needed.
   */
  getLogsInRange(from: LocalDate, to: LocalDate): Promise<ActivityDayLog[]>;
  /** Kept-day count for one adoption, for progress on a multi-day practice. */
  countKeptDays(adoptionId: string): Promise<number>;

  // ── Dismissing ─────────────────────────────────────────────────────────
  /** Turns a suggestion down. Idempotent. */
  dismiss(activityId: string): Promise<ActivityDismissal>;
  listDismissals(): Promise<ActivityDismissal[]>;
  /** Just the ids, which is all the rotation rules need. */
  listDismissedIds(): Promise<string[]>;
}

const ADOPTION_COLUMNS = `id, activity_id, tier, started_on, ends_on, status,
                          created_at_ms, updated_at_ms`;

function mapAdoption(row: SqlRow): ActivityAdoption {
  return {
    id: toText(row.id),
    activityId: toText(row.activity_id),
    tier: toText(row.tier) as ActivityTier,
    startedOn: toText(row.started_on),
    endsOn: toNullableText(row.ends_on),
    status: toText(row.status) as ActivityAdoptionStatus,
    createdAtMs: toInt(row.created_at_ms),
    updatedAtMs: toInt(row.updated_at_ms),
  };
}

function mapLog(row: SqlRow): ActivityDayLog {
  return {
    adoptionId: toText(row.adoption_id),
    activityId: toText(row.activity_id),
    tier: toText(row.tier) as ActivityTier,
    localDate: toText(row.local_date),
    status: toText(row.status) as ActivityDayStatus,
    loggedAtMs: toInt(row.logged_at_ms),
    updatedAtMs: toInt(row.updated_at_ms),
  };
}

async function readAdoption(
  db: SqlExecutor,
  id: string,
): Promise<ActivityAdoption | null> {
  const { rows } = await db.execute(
    `SELECT ${ADOPTION_COLUMNS} FROM activity_adoptions WHERE id = ?`,
    [id],
  );
  return rows.length ? mapAdoption(rows[0]) : null;
}

export function createActivityRepository({
  driver,
  time,
}: RepositoryDeps): ActivityRepository {
  /** Reads one log row back with its adoption's id and tier attached. */
  async function readLog(
    db: SqlExecutor,
    adoptionId: string,
    localDate: LocalDate,
  ): Promise<ActivityDayLog | null> {
    const { rows } = await db.execute(
      `SELECT l.adoption_id, l.local_date, l.status, l.logged_at_ms,
              l.updated_at_ms, a.activity_id, a.tier
       FROM activity_logs l
       JOIN activity_adoptions a ON a.id = l.adoption_id
       WHERE l.adoption_id = ? AND l.local_date = ?`,
      [adoptionId, localDate],
    );
    return rows.length ? mapLog(rows[0]) : null;
  }

  return {
    async adopt(input) {
      const activityId = assertNonEmptyString(input.activityId, 'activityId');
      const tier = input.tier;
      if (!VALID_TIERS.includes(tier)) {
        throw new RangeError(`Unknown activity tier: ${String(tier)}`);
      }

      const startedOn = input.startedOn
        ? assertLocalDate(input.startedOn)
        : time.today();

      // The span rule, enforced here as well as by the CHECK so the error
      // names the input rather than the constraint.
      const endsOn = input.endsOn ? assertLocalDate(input.endsOn) : null;
      if (tier === 'multi_day' && endsOn === null) {
        throw new RangeError('A multi-day activity needs an end date');
      }
      if (tier !== 'multi_day' && endsOn !== null) {
        throw new RangeError(
          `A ${tier} activity has no span, so it cannot have an end date`,
        );
      }
      if (endsOn !== null && compareLocalDates(endsOn, startedOn) < 0) {
        throw new RangeError(
          `endsOn (${endsOn}) is before startedOn (${startedOn})`,
        );
      }

      const nowMs = time.now().getTime();

      return driver.transaction(async tx => {
        // Adopting the same practice twice over would make "is it running?"
        // ambiguous and would double-count it in the analysis.
        const { rows } = await tx.execute(
          `SELECT id FROM activity_adoptions
           WHERE activity_id = ? AND status = 'active'`,
          [activityId],
        );
        if (rows.length > 0) {
          throw new Error(`${activityId} is already running`);
        }

        const id = createId('ad', nowMs);
        await tx.execute(
          `INSERT INTO activity_adoptions (${ADOPTION_COLUMNS})
           VALUES (?, ?, ?, ?, ?, 'active', ?, ?)`,
          [id, activityId, tier, startedOn, endsOn, nowMs, nowMs],
        );

        const saved = await readAdoption(tx, id);
        if (!saved) {
          throw new Error(`Adoption ${id} did not persist`);
        }
        return saved;
      });
    },

    async getAdoption(id) {
      return readAdoption(driver, assertNonEmptyString(id, 'id'));
    },

    async listAdoptions(options = {}) {
      const where = options.status ? 'WHERE status = ?' : '';
      const params = options.status ? [options.status] : [];
      const { rows } = await driver.execute(
        `SELECT ${ADOPTION_COLUMNS} FROM activity_adoptions
         ${where}
         ORDER BY created_at_ms DESC, id DESC`,
        params,
      );
      return rows.map(mapAdoption);
    },

    async listActiveOn(localDate) {
      const day = localDate ? assertLocalDate(localDate) : time.today();
      const { rows } = await driver.execute(
        `SELECT ${ADOPTION_COLUMNS} FROM activity_adoptions
         WHERE status = 'active'
           AND started_on <= ?
           AND (ends_on IS NULL OR ends_on >= ?)
         ORDER BY created_at_ms ASC, id ASC`,
        [day, day],
      );
      return rows.map(mapAdoption);
    },

    async setAdoptionStatus(id, status) {
      if (!VALID_STATUSES.includes(status)) {
        throw new RangeError(`Unknown adoption status: ${String(status)}`);
      }
      const adoptionId = assertNonEmptyString(id, 'id');
      const nowMs = time.now().getTime();

      return driver.transaction(async tx => {
        const existing = await readAdoption(tx, adoptionId);
        if (!existing) {
          throw new Error(`No adoption ${adoptionId}`);
        }
        await tx.execute(
          `UPDATE activity_adoptions SET status = ?, updated_at_ms = ?
           WHERE id = ?`,
          [status, nowMs, adoptionId],
        );
        const saved = await readAdoption(tx, adoptionId);
        if (!saved) {
          throw new Error(`Adoption ${adoptionId} vanished mid-update`);
        }
        return saved;
      });
    },

    async closeFinishedAdoptions(today) {
      const day = today ? assertLocalDate(today) : time.today();
      const result = await driver.execute(
        `UPDATE activity_adoptions
         SET status = 'completed', updated_at_ms = ?
         WHERE status = 'active'
           AND ((ends_on IS NOT NULL AND ends_on < ?)
             OR (tier = 'one_day' AND started_on < ?))`,
        [time.now().getTime(), day, day],
      );
      return result.rowsAffected;
    },

    async logDay(adoptionId, status, options = {}) {
      if (!VALID_DAY_STATUSES.includes(status)) {
        throw new RangeError(`Unknown day status: ${String(status)}`);
      }
      const id = assertNonEmptyString(adoptionId, 'adoptionId');
      const localDate = options.localDate
        ? assertLocalDate(options.localDate)
        : time.today();
      const nowMs = time.now().getTime();

      return driver.transaction(async tx => {
        const adoption = await readAdoption(tx, id);
        if (!adoption) {
          throw new Error(`No adoption ${id}`);
        }
        // A day outside the committed span is not part of the practice, and
        // letting one through would quietly corrupt the analysis window.
        if (compareLocalDates(localDate, adoption.startedOn) < 0) {
          throw new RangeError(
            `${localDate} is before ${adoption.activityId} started (${adoption.startedOn})`,
          );
        }
        if (
          adoption.endsOn !== null &&
          compareLocalDates(localDate, adoption.endsOn) > 0
        ) {
          throw new RangeError(
            `${localDate} is after ${adoption.activityId} ended (${adoption.endsOn})`,
          );
        }

        await tx.execute(
          `INSERT INTO activity_logs
             (adoption_id, local_date, status, logged_at_ms, updated_at_ms)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(adoption_id, local_date) DO UPDATE SET
             status        = excluded.status,
             updated_at_ms = excluded.updated_at_ms`,
          [id, localDate, status, nowMs, nowMs],
        );

        const saved = await readLog(tx, id, localDate);
        if (!saved) {
          throw new Error(`Log for ${id} on ${localDate} did not persist`);
        }
        return saved;
      });
    },

    async clearDay(adoptionId, localDate) {
      const result = await driver.execute(
        `DELETE FROM activity_logs WHERE adoption_id = ? AND local_date = ?`,
        [
          assertNonEmptyString(adoptionId, 'adoptionId'),
          assertLocalDate(localDate),
        ],
      );
      return result.rowsAffected > 0;
    },

    async getLogsForDate(localDate) {
      const day = assertLocalDate(localDate);
      const { rows } = await driver.execute(
        `SELECT l.adoption_id, l.local_date, l.status, l.logged_at_ms,
                l.updated_at_ms, a.activity_id, a.tier
         FROM activity_logs l
         JOIN activity_adoptions a ON a.id = l.adoption_id
         WHERE l.local_date = ?
         ORDER BY a.created_at_ms ASC, a.id ASC`,
        [day],
      );
      return rows.map(mapLog);
    },

    async getLogsInRange(from, to) {
      const { rows } = await driver.execute(
        `SELECT l.adoption_id, l.local_date, l.status, l.logged_at_ms,
                l.updated_at_ms, a.activity_id, a.tier
         FROM activity_logs l
         JOIN activity_adoptions a ON a.id = l.adoption_id
         WHERE l.local_date BETWEEN ? AND ?
         ORDER BY l.local_date ASC, a.created_at_ms ASC`,
        [assertLocalDate(from), assertLocalDate(to)],
      );
      return rows.map(mapLog);
    },

    async countKeptDays(adoptionId) {
      const { rows } = await driver.execute(
        `SELECT COUNT(*) AS total FROM activity_logs
         WHERE adoption_id = ? AND status = 'kept'`,
        [assertNonEmptyString(adoptionId, 'adoptionId')],
      );
      return toInt(rows[0]?.total);
    },

    async dismiss(activityId) {
      const id = assertNonEmptyString(activityId, 'activityId');
      const nowMs = time.now().getTime();
      await driver.execute(
        `INSERT INTO activity_dismissals (activity_id, dismissed_at_ms)
         VALUES (?, ?)
         ON CONFLICT(activity_id) DO UPDATE SET
           dismissed_at_ms = excluded.dismissed_at_ms`,
        [id, nowMs],
      );
      return { activityId: id, dismissedAtMs: nowMs };
    },

    async listDismissals() {
      const { rows } = await driver.execute(
        `SELECT activity_id, dismissed_at_ms FROM activity_dismissals
         ORDER BY dismissed_at_ms DESC`,
      );
      return rows.map(row => ({
        activityId: toText(row.activity_id),
        dismissedAtMs: toInt(row.dismissed_at_ms),
      }));
    },

    async listDismissedIds() {
      const { rows } = await driver.execute(
        'SELECT activity_id FROM activity_dismissals',
      );
      return rows.map(row => toText(row.activity_id));
    },
  };
}

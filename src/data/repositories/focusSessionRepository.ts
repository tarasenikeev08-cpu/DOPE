/**
 * Focus session repository — soundwave / focus listening time.
 *
 * A session is attributed to the local day it STARTED, so a session running
 * past midnight does not split across two days. Only one session may be open
 * at a time, enforced here inside a transaction.
 */
import type { SqlExecutor, SqlRow } from '../db/driver';
import type {
  FocusDurationDay,
  FocusDurationTotal,
  FocusSession,
  FocusSessionKind,
  StartFocusSessionInput,
} from '../models';
import { createId } from '../ids';
import { assertLocalDate, toLocalDate, type LocalDate } from '../time/localDay';
import {
  toInt,
  toNullableInt,
  toNullableText,
  toText,
  type RepositoryDeps,
} from './support';

export interface FocusSessionRepository {
  /** Starts a session. Throws if one is already open. */
  start(input: StartFocusSessionInput): Promise<FocusSession>;
  /** Ends an open session and records its duration. */
  end(id: string, options?: { endedAtMs?: number }): Promise<FocusSession>;
  getById(id: string): Promise<FocusSession | null>;
  /** The currently running session, if any. */
  getOpenSession(): Promise<FocusSession | null>;
  listByDate(localDate: LocalDate): Promise<FocusSession[]>;
  listRange(from: LocalDate, to: LocalDate): Promise<FocusSession[]>;
  /** Per-day totals for Statistics / Focus Score. Days with no time are absent. */
  totalsByDate(from: LocalDate, to: LocalDate): Promise<FocusDurationDay[]>;
  totalMsForDate(localDate: LocalDate): Promise<number>;
  /** Range total, summed in SQL — for the Statistics headline figures. */
  totalInRange(from: LocalDate, to: LocalDate): Promise<FocusDurationTotal>;
  delete(id: string): Promise<boolean>;
}

const VALID_KINDS: readonly FocusSessionKind[] = ['soundwave', 'focus_block'];

const COLUMNS = `id, local_date, started_at_ms, ended_at_ms, duration_ms,
                 kind, track_id, time_zone, created_at_ms`;

function mapRow(row: SqlRow): FocusSession {
  return {
    id: toText(row.id),
    localDate: toText(row.local_date),
    startedAtMs: toInt(row.started_at_ms),
    endedAtMs: toNullableInt(row.ended_at_ms),
    durationMs: toNullableInt(row.duration_ms),
    kind: toText(row.kind) as FocusSessionKind,
    trackId: toNullableText(row.track_id),
    timeZone: toText(row.time_zone),
    createdAtMs: toInt(row.created_at_ms),
  };
}

async function readOne(
  db: SqlExecutor,
  id: string,
): Promise<FocusSession | null> {
  const { rows } = await db.execute(
    `SELECT ${COLUMNS} FROM focus_sessions WHERE id = ?`,
    [id],
  );
  return rows.length ? mapRow(rows[0]) : null;
}

async function readOpen(db: SqlExecutor): Promise<FocusSession | null> {
  const { rows } = await db.execute(
    `SELECT ${COLUMNS} FROM focus_sessions
     WHERE ended_at_ms IS NULL
     ORDER BY started_at_ms DESC
     LIMIT 1`,
  );
  return rows.length ? mapRow(rows[0]) : null;
}

export function createFocusSessionRepository({
  driver,
  time,
}: RepositoryDeps): FocusSessionRepository {
  return {
    async start(input) {
      if (!VALID_KINDS.includes(input.kind)) {
        throw new RangeError(`Unknown focus session kind: ${input.kind}`);
      }
      const startedAtMs = input.startedAtMs ?? time.now().getTime();
      if (!Number.isFinite(startedAtMs)) {
        throw new RangeError('startedAtMs must be a finite number');
      }

      return driver.transaction(async tx => {
        const open = await readOpen(tx);
        if (open) {
          throw new Error(
            `A focus session is already running (${open.id}); end it first`,
          );
        }

        const id = createId('fs', startedAtMs);
        // The day key comes from the START instant, in the active zone.
        const localDate = toLocalDate(new Date(startedAtMs), time.timeZone());

        await tx.execute(
          `INSERT INTO focus_sessions (${COLUMNS})
           VALUES (?, ?, ?, NULL, NULL, ?, ?, ?, ?)`,
          [
            id,
            localDate,
            startedAtMs,
            input.kind,
            input.trackId ?? null,
            time.timeZoneName(),
            time.now().getTime(),
          ],
        );

        const created = await readOne(tx, id);
        if (!created) {
          throw new Error('Focus session did not persist');
        }
        return created;
      });
    },

    async end(id, options = {}) {
      return driver.transaction(async tx => {
        const session = await readOne(tx, id);
        if (!session) {
          throw new Error(`No focus session with id ${id}`);
        }
        if (session.endedAtMs !== null) {
          throw new Error(`Focus session ${id} has already ended`);
        }
        // A clock set back mid-session would put "now" before the start. That
        // is no measured time, not a reason to leave the session open forever
        // and block every one after it.
        const endedAtMs =
          options.endedAtMs ??
          Math.max(session.startedAtMs, time.now().getTime());
        if (endedAtMs < session.startedAtMs) {
          throw new RangeError(
            `endedAtMs (${endedAtMs}) is before startedAtMs (${session.startedAtMs})`,
          );
        }

        await tx.execute(
          `UPDATE focus_sessions
           SET ended_at_ms = ?, duration_ms = ?
           WHERE id = ?`,
          [endedAtMs, endedAtMs - session.startedAtMs, id],
        );

        const ended = await readOne(tx, id);
        if (!ended) {
          throw new Error(`Focus session ${id} vanished while ending`);
        }
        return ended;
      });
    },

    getById(id) {
      return readOne(driver, id);
    },

    getOpenSession() {
      return readOpen(driver);
    },

    async listByDate(localDate) {
      const { rows } = await driver.execute(
        `SELECT ${COLUMNS} FROM focus_sessions
         WHERE local_date = ?
         ORDER BY started_at_ms ASC`,
        [assertLocalDate(localDate)],
      );
      return rows.map(mapRow);
    },

    async listRange(from, to) {
      const { rows } = await driver.execute(
        `SELECT ${COLUMNS} FROM focus_sessions
         WHERE local_date BETWEEN ? AND ?
         ORDER BY started_at_ms ASC`,
        [assertLocalDate(from), assertLocalDate(to)],
      );
      return rows.map(mapRow);
    },

    async totalsByDate(from, to) {
      const { rows } = await driver.execute(
        `SELECT local_date,
                COALESCE(SUM(duration_ms), 0) AS total_ms,
                COUNT(*)                      AS session_count
         FROM focus_sessions
         WHERE local_date BETWEEN ? AND ? AND ended_at_ms IS NOT NULL
         GROUP BY local_date
         ORDER BY local_date ASC`,
        [assertLocalDate(from), assertLocalDate(to)],
      );
      return rows.map(row => ({
        localDate: toText(row.local_date),
        totalMs: toInt(row.total_ms),
        sessionCount: toInt(row.session_count),
      }));
    },

    async totalMsForDate(localDate) {
      const { rows } = await driver.execute(
        `SELECT COALESCE(SUM(duration_ms), 0) AS total_ms
         FROM focus_sessions
         WHERE local_date = ? AND ended_at_ms IS NOT NULL`,
        [assertLocalDate(localDate)],
      );
      return toInt(rows[0]?.total_ms);
    },

    async totalInRange(from, to) {
      const { rows } = await driver.execute(
        `SELECT COALESCE(SUM(duration_ms), 0) AS total_ms,
                COUNT(*)                      AS session_count
         FROM focus_sessions
         WHERE local_date BETWEEN ? AND ? AND ended_at_ms IS NOT NULL`,
        [assertLocalDate(from), assertLocalDate(to)],
      );
      return {
        totalMs: toInt(rows[0]?.total_ms),
        sessionCount: toInt(rows[0]?.session_count),
      };
    },

    async delete(id) {
      const result = await driver.execute(
        'DELETE FROM focus_sessions WHERE id = ?',
        [id],
      );
      return result.rowsAffected > 0;
    },
  };
}

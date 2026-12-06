/**
 * Routine repository — the user's configured day structure plus per-day
 * completion records.
 *
 * Blocks are configuration (no date); completions are keyed by
 * (local_date, block_id), so a day can never hold two records for one block.
 * Deleting a block cascades its completions away via the foreign key.
 */
import type { SqlExecutor, SqlRow } from '../db/driver';
import {
  EVERY_DAY,
  ROUTINE_BLOCK_KINDS,
  type RoutineAdherenceDay,
  type RoutineBlock,
  type RoutineBlockInput,
  type RoutineBlockKind,
  type RoutineCompletion,
  type RoutineCompletionStatus,
} from '../models';
import { createId } from '../ids';
import {
  assertLocalDate,
  localDateWeekday,
  type LocalDate,
} from '../time/localDay';
import {
  assertNonEmptyString,
  boolToInt,
  intToBool,
  toInt,
  toNullableInt,
  toText,
  type RepositoryDeps,
} from './support';

export interface RoutineRepository {
  listBlocks(options?: { includeDisabled?: boolean }): Promise<RoutineBlock[]>;
  /** Enabled blocks scheduled for that local date's weekday. */
  listBlocksForDate(localDate: LocalDate): Promise<RoutineBlock[]>;
  getBlock(id: string): Promise<RoutineBlock | null>;
  /** Creates when `id` is absent, updates in place when present. */
  saveBlock(input: RoutineBlockInput): Promise<RoutineBlock>;
  /** True if removed. Cascades to that block's completions. */
  deleteBlock(id: string): Promise<boolean>;
  /** Rewrites sortOrder to match the given id order. */
  reorderBlocks(idsInOrder: readonly string[]): Promise<void>;

  setCompletion(
    blockId: string,
    status: RoutineCompletionStatus,
    options?: { localDate?: LocalDate; completedAtMs?: number },
  ): Promise<RoutineCompletion>;
  clearCompletion(localDate: LocalDate, blockId: string): Promise<boolean>;
  getCompletions(localDate: LocalDate): Promise<RoutineCompletion[]>;
  getCompletionsRange(
    from: LocalDate,
    to: LocalDate,
  ): Promise<RoutineCompletion[]>;
  /** Per-day tallies for Statistics / Focus Score. Days with no rows are absent. */
  getAdherence(from: LocalDate, to: LocalDate): Promise<RoutineAdherenceDay[]>;
}

const BLOCK_COLUMNS = `id, label, kind, start_minute, end_minute, days_of_week,
                       sort_order, is_enabled, created_at_ms, updated_at_ms`;
const COMPLETION_COLUMNS =
  'local_date, block_id, status, completed_at_ms, updated_at_ms';

const VALID_STATUSES: readonly RoutineCompletionStatus[] = [
  'done',
  'skipped',
  'missed',
];

function mapBlock(row: SqlRow): RoutineBlock {
  return {
    id: toText(row.id),
    label: toText(row.label),
    kind: toText(row.kind) as RoutineBlockKind,
    startMinute: toInt(row.start_minute),
    endMinute: toInt(row.end_minute),
    daysOfWeek: toInt(row.days_of_week),
    sortOrder: toInt(row.sort_order),
    isEnabled: intToBool(row.is_enabled),
    createdAtMs: toInt(row.created_at_ms),
    updatedAtMs: toInt(row.updated_at_ms),
  };
}

function mapCompletion(row: SqlRow): RoutineCompletion {
  return {
    localDate: toText(row.local_date),
    blockId: toText(row.block_id),
    status: toText(row.status) as RoutineCompletionStatus,
    completedAtMs: toNullableInt(row.completed_at_ms),
    updatedAtMs: toInt(row.updated_at_ms),
  };
}

async function readBlock(
  db: SqlExecutor,
  id: string,
): Promise<RoutineBlock | null> {
  const { rows } = await db.execute(
    `SELECT ${BLOCK_COLUMNS} FROM routine_blocks WHERE id = ?`,
    [id],
  );
  return rows.length ? mapBlock(rows[0]) : null;
}

function validateBlockInput(input: RoutineBlockInput): void {
  assertNonEmptyString(input.label, 'label');
  if (!ROUTINE_BLOCK_KINDS.includes(input.kind)) {
    throw new RangeError(`Unknown routine block kind: ${input.kind}`);
  }
  const { startMinute, endMinute } = input;
  if (!Number.isInteger(startMinute) || startMinute < 0 || startMinute > 1439) {
    throw new RangeError(`startMinute must be 0–1439; got ${startMinute}`);
  }
  if (!Number.isInteger(endMinute) || endMinute < 1 || endMinute > 1440) {
    throw new RangeError(`endMinute must be 1–1440; got ${endMinute}`);
  }
  if (endMinute <= startMinute) {
    throw new RangeError(
      `endMinute (${endMinute}) must be after startMinute (${startMinute}); ` +
        'model an overnight window as two blocks',
    );
  }
  const days = input.daysOfWeek ?? EVERY_DAY;
  if (!Number.isInteger(days) || days < 0 || days > EVERY_DAY) {
    throw new RangeError(`daysOfWeek must be a 0–127 bitmask; got ${days}`);
  }
}

export function createRoutineRepository({
  driver,
  time,
}: RepositoryDeps): RoutineRepository {
  return {
    async listBlocks(options = {}) {
      const where = options.includeDisabled ? '' : 'WHERE is_enabled = 1';
      const { rows } = await driver.execute(
        `SELECT ${BLOCK_COLUMNS} FROM routine_blocks
         ${where}
         ORDER BY sort_order ASC, id ASC`,
      );
      return rows.map(mapBlock);
    },

    async listBlocksForDate(localDate) {
      // eslint-disable-next-line no-bitwise -- weekday sets are an INTEGER bitmask
      const weekdayBit = 1 << localDateWeekday(assertLocalDate(localDate));
      const { rows } = await driver.execute(
        `SELECT ${BLOCK_COLUMNS} FROM routine_blocks
         WHERE is_enabled = 1 AND (days_of_week & ?) != 0
         ORDER BY sort_order ASC, id ASC`,
        [weekdayBit],
      );
      return rows.map(mapBlock);
    },

    getBlock(id) {
      return readBlock(driver, id);
    },

    async saveBlock(input) {
      validateBlockInput(input);
      const nowMs = time.now().getTime();

      return driver.transaction(async tx => {
        const existing = input.id ? await readBlock(tx, input.id) : null;
        if (input.id && !existing) {
          throw new Error(`No routine block with id ${input.id}`);
        }

        const id = existing?.id ?? createId('rb', nowMs);

        // Append new blocks at the end unless a position was given.
        let sortOrder = input.sortOrder ?? existing?.sortOrder;
        if (sortOrder === undefined) {
          const { rows } = await tx.execute(
            'SELECT COALESCE(MAX(sort_order), -1) + 1 AS next FROM routine_blocks',
          );
          sortOrder = toInt(rows[0]?.next);
        }

        await tx.execute(
          `INSERT INTO routine_blocks (${BLOCK_COLUMNS})
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             label         = excluded.label,
             kind          = excluded.kind,
             start_minute  = excluded.start_minute,
             end_minute    = excluded.end_minute,
             days_of_week  = excluded.days_of_week,
             sort_order    = excluded.sort_order,
             is_enabled    = excluded.is_enabled,
             updated_at_ms = excluded.updated_at_ms`,
          [
            id,
            input.label,
            input.kind,
            input.startMinute,
            input.endMinute,
            input.daysOfWeek ?? existing?.daysOfWeek ?? EVERY_DAY,
            sortOrder,
            boolToInt(input.isEnabled ?? existing?.isEnabled ?? true),
            existing?.createdAtMs ?? nowMs,
            nowMs,
          ],
        );

        const saved = await readBlock(tx, id);
        if (!saved) {
          throw new Error(`Routine block ${id} did not persist`);
        }
        return saved;
      });
    },

    async deleteBlock(id) {
      const result = await driver.execute(
        'DELETE FROM routine_blocks WHERE id = ?',
        [id],
      );
      return result.rowsAffected > 0;
    },

    async reorderBlocks(idsInOrder) {
      const nowMs = time.now().getTime();
      await driver.transaction(async tx => {
        for (let index = 0; index < idsInOrder.length; index += 1) {
          await tx.execute(
            'UPDATE routine_blocks SET sort_order = ?, updated_at_ms = ? WHERE id = ?',
            [index, nowMs, idsInOrder[index]],
          );
        }
      });
    },

    async setCompletion(blockId, status, options = {}) {
      if (!VALID_STATUSES.includes(status)) {
        throw new RangeError(`Unknown completion status: ${status}`);
      }
      const localDate = options.localDate
        ? assertLocalDate(options.localDate)
        : time.today();
      const nowMs = time.now().getTime();
      // Only a 'done' row carries a completion instant.
      const completedAtMs =
        status === 'done' ? options.completedAtMs ?? nowMs : null;

      return driver.transaction(async tx => {
        const block = await readBlock(tx, blockId);
        if (!block) {
          throw new Error(`No routine block with id ${blockId}`);
        }

        await tx.execute(
          `INSERT INTO routine_completions (${COMPLETION_COLUMNS})
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(local_date, block_id) DO UPDATE SET
             status          = excluded.status,
             completed_at_ms = excluded.completed_at_ms,
             updated_at_ms   = excluded.updated_at_ms`,
          [localDate, blockId, status, completedAtMs, nowMs],
        );

        const { rows } = await tx.execute(
          `SELECT ${COMPLETION_COLUMNS} FROM routine_completions
           WHERE local_date = ? AND block_id = ?`,
          [localDate, blockId],
        );
        if (!rows.length) {
          throw new Error(
            `Completion for ${blockId} on ${localDate} did not persist`,
          );
        }
        return mapCompletion(rows[0]);
      });
    },

    async clearCompletion(localDate, blockId) {
      const result = await driver.execute(
        'DELETE FROM routine_completions WHERE local_date = ? AND block_id = ?',
        [assertLocalDate(localDate), blockId],
      );
      return result.rowsAffected > 0;
    },

    async getCompletions(localDate) {
      const { rows } = await driver.execute(
        `SELECT ${COMPLETION_COLUMNS} FROM routine_completions
         WHERE local_date = ?
         ORDER BY block_id ASC`,
        [assertLocalDate(localDate)],
      );
      return rows.map(mapCompletion);
    },

    async getCompletionsRange(from, to) {
      const { rows } = await driver.execute(
        `SELECT ${COMPLETION_COLUMNS} FROM routine_completions
         WHERE local_date BETWEEN ? AND ?
         ORDER BY local_date ASC, block_id ASC`,
        [assertLocalDate(from), assertLocalDate(to)],
      );
      return rows.map(mapCompletion);
    },

    async getAdherence(from, to) {
      const { rows } = await driver.execute(
        `SELECT local_date,
                SUM(status = 'done')    AS done,
                SUM(status = 'skipped') AS skipped,
                SUM(status = 'missed')  AS missed,
                COUNT(*)                AS recorded
         FROM routine_completions
         WHERE local_date BETWEEN ? AND ?
         GROUP BY local_date
         ORDER BY local_date ASC`,
        [assertLocalDate(from), assertLocalDate(to)],
      );
      return rows.map(row => ({
        localDate: toText(row.local_date),
        done: toInt(row.done),
        skipped: toInt(row.skipped),
        missed: toInt(row.missed),
        recorded: toInt(row.recorded),
      }));
    },
  };
}

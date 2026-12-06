/**
 * DOPE — SQL driver contract.
 *
 * The persistence layer never talks to a concrete SQLite library. Everything
 * goes through `SqlDriver`, which has two implementations:
 *   - `createOpSqliteDriver`  (device: @op-engineering/op-sqlite, JSI)
 *   - `createNodeSqliteDriver` (tests: node:sqlite — real SQLite, no native build)
 *
 * This is what makes the whole layer testable in plain Node while still running
 * on real SQLite on device.
 */

/** Values SQLite can bind. Booleans are NOT bindable — store 0/1. */
export type SqlParam = string | number | bigint | null | Uint8Array;

export type SqlRow = Record<string, unknown>;

export type SqlResult = {
  rows: SqlRow[];
  /** Rows changed by INSERT/UPDATE/DELETE. 0 for reads. */
  rowsAffected: number;
  /** rowid of the last inserted row, when the driver reports one. */
  insertId?: number;
};

/**
 * Anything that can run one statement. Both the driver itself and a
 * transaction handle satisfy this, so repository code is transaction-agnostic.
 */
export interface SqlExecutor {
  execute(sql: string, params?: readonly SqlParam[]): Promise<SqlResult>;
}

export interface SqlDriver extends SqlExecutor {
  /**
   * Runs `fn` inside BEGIN/COMMIT, rolling back if it throws. Not reentrant:
   * never open a transaction inside another one.
   */
  transaction<T>(fn: (tx: SqlExecutor) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

/** Thrown when a statement fails, with the SQL attached for debugging. */
export class SqlError extends Error {
  readonly sql: string;

  constructor(message: string, sql: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'SqlError';
    this.sql = sql;
  }
}

/**
 * Shared BEGIN/COMMIT/ROLLBACK implementation. Used by both drivers so
 * transaction semantics are identical in tests and on device, rather than
 * depending on each library's own transaction helper.
 */
export async function runInTransaction<T>(
  executor: SqlExecutor,
  fn: (tx: SqlExecutor) => Promise<T>,
): Promise<T> {
  await executor.execute('BEGIN');
  let result: T;
  try {
    result = await fn(executor);
  } catch (error) {
    try {
      await executor.execute('ROLLBACK');
    } catch {
      // A failed rollback must not mask the original error.
    }
    throw error;
  }
  await executor.execute('COMMIT');
  return result;
}

/** True for statements that return rows (so the driver reads instead of runs). */
export function isReadStatement(sql: string): boolean {
  return (
    /^\s*(select|pragma|with|explain|values)\b/i.test(sql) ||
    /\breturning\b/i.test(sql)
  );
}

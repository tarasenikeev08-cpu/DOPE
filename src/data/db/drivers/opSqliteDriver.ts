/**
 * Device SqlDriver backed by @op-engineering/op-sqlite (JSI, new-architecture
 * compatible).
 *
 * NOTE: this module loads a native TurboModule, so it must only ever be
 * imported lazily from production code paths (see `initializeData`). Tests use
 * `createNodeSqliteDriver` instead and never touch this file.
 *
 * We deliberately do NOT use op-sqlite's own `transaction()`: its callback
 * returns `Promise<void>`, so it cannot pass a value back, and sharing one
 * BEGIN/COMMIT implementation with the Node driver keeps transaction semantics
 * identical in tests and on device.
 */
import { open, type DB } from '@op-engineering/op-sqlite';
import {
  runInTransaction,
  SqlError,
  type SqlDriver,
  type SqlExecutor,
  type SqlParam,
  type SqlResult,
  type SqlRow,
} from '../driver';

export type OpSqliteDriverOptions = {
  /** Database file name. */
  name?: string;
  /** Directory override; defaults to the app's default documents location. */
  location?: string;
};

/** op-sqlite returns a plain array, but tolerate the older `{_array}` shape. */
function normaliseRows(rows: unknown): SqlRow[] {
  if (Array.isArray(rows)) {
    return rows as SqlRow[];
  }
  if (rows && typeof rows === 'object' && '_array' in rows) {
    const legacy = (rows as { _array?: unknown })._array;
    if (Array.isArray(legacy)) {
      return legacy as SqlRow[];
    }
  }
  return [];
}

export function createOpSqliteDriver(
  options: OpSqliteDriverOptions = {},
): SqlDriver {
  const db: DB = open({
    name: options.name ?? 'dope.db',
    ...(options.location ? { location: options.location } : {}),
  });

  const execute = async (
    sql: string,
    params: readonly SqlParam[] = [],
  ): Promise<SqlResult> => {
    try {
      const result = await db.execute(sql, params as never[]);
      return {
        rows: normaliseRows(result?.rows),
        rowsAffected: result?.rowsAffected ?? 0,
        insertId: result?.insertId,
      };
    } catch (error) {
      throw new SqlError(`op-sqlite failed: ${(error as Error).message}`, sql, {
        cause: error,
      });
    }
  };

  const driver: SqlDriver = {
    execute,
    transaction: <T>(fn: (tx: SqlExecutor) => Promise<T>) =>
      runInTransaction(driver, fn),
    close: async () => {
      // closeAsync is preferred; fall back to the sync close.
      if (typeof db.closeAsync === 'function') {
        await db.closeAsync();
        return;
      }
      db.close();
    },
  };

  return driver;
}

/**
 * Pragmas applied once per connection. WAL gives better concurrent read
 * performance for the Statistics screen; foreign keys are off by default in
 * SQLite and we rely on them for routine completions.
 */
export async function applyConnectionPragmas(db: SqlExecutor): Promise<void> {
  await db.execute('PRAGMA journal_mode = WAL');
  await db.execute('PRAGMA foreign_keys = ON');
}

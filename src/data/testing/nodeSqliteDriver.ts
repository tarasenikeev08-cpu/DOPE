/**
 * TEST-ONLY SqlDriver backed by `node:sqlite` (Node 22+ built-in).
 *
 * This is real SQLite, so migrations, constraints, foreign keys and date-range
 * queries behave exactly as they do on device — but it needs no native build,
 * so the entire persistence layer is testable under Jest.
 *
 * App code must NEVER import this. Nothing reachable from `App.tsx` references
 * it, so Metro never bundles it.
 */
import { DatabaseSync } from 'node:sqlite';
import {
  isReadStatement,
  runInTransaction,
  SqlError,
  type SqlDriver,
  type SqlExecutor,
  type SqlParam,
  type SqlResult,
  type SqlRow,
} from '../db/driver';

export type NodeSqliteDriverOptions = {
  /** Defaults to ':memory:' — a fresh database per test. */
  location?: string;
};

export function createNodeSqliteDriver(
  options: NodeSqliteDriverOptions = {},
): SqlDriver {
  const db = new DatabaseSync(options.location ?? ':memory:');
  db.exec('PRAGMA foreign_keys = ON');

  const execute = async (
    sql: string,
    params: readonly SqlParam[] = [],
  ): Promise<SqlResult> => {
    try {
      const statement = db.prepare(sql);
      const bound = params as SqlParam[];

      if (isReadStatement(sql)) {
        // node:sqlite returns null-prototype objects; normalise to plain ones.
        const rows = statement.all(...bound) as SqlRow[];
        return { rows: rows.map(row => ({ ...row })), rowsAffected: 0 };
      }

      const info = statement.run(...bound);
      return {
        rows: [],
        rowsAffected: Number(info.changes),
        insertId: Number(info.lastInsertRowid),
      };
    } catch (error) {
      throw new SqlError(
        `node:sqlite failed: ${(error as Error).message}`,
        sql,
        { cause: error },
      );
    }
  };

  const driver: SqlDriver = {
    execute,
    transaction: <T>(fn: (tx: SqlExecutor) => Promise<T>) =>
      runInTransaction(driver, fn),
    close: async () => {
      db.close();
    },
  };

  return driver;
}

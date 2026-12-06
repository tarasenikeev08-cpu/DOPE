/**
 * DOPE — migration runner.
 *
 * Guarantees:
 *  - the applied version is stored in the database (`schema_migrations`);
 *  - migrations run in ascending version order, regardless of array order;
 *  - each migration is atomic (own transaction) — a failure rolls it back and
 *    leaves the schema on the last version that fully applied, so the next
 *    launch resumes from there;
 *  - running twice is a no-op (idempotent);
 *  - a database newer than this build is refused rather than silently used.
 */
import type { SqlDriver, SqlExecutor } from '../db/driver';
import {
  InvalidMigrationSetError,
  MigrationError,
  SchemaTooNewError,
  type AppliedMigration,
  type Migration,
  type MigrationOutcome,
} from './types';

export const MIGRATIONS_TABLE = 'schema_migrations';

export async function ensureMigrationsTable(db: SqlExecutor): Promise<void> {
  await db.execute(
    `CREATE TABLE IF NOT EXISTS ${MIGRATIONS_TABLE} (
       version       INTEGER PRIMARY KEY,
       name          TEXT    NOT NULL,
       applied_at_ms INTEGER NOT NULL
     )`,
  );
}

/** Highest applied version, or 0 for a fresh database. */
export async function getSchemaVersion(db: SqlExecutor): Promise<number> {
  await ensureMigrationsTable(db);
  const { rows } = await db.execute(
    `SELECT MAX(version) AS version FROM ${MIGRATIONS_TABLE}`,
  );
  const value = rows[0]?.version;
  return typeof value === 'number' ? value : 0;
}

/** Full applied history, oldest first. */
export async function listAppliedMigrations(
  db: SqlExecutor,
): Promise<AppliedMigration[]> {
  await ensureMigrationsTable(db);
  const { rows } = await db.execute(
    `SELECT version, name, applied_at_ms FROM ${MIGRATIONS_TABLE} ORDER BY version ASC`,
  );
  return rows.map(row => ({
    version: Number(row.version),
    name: String(row.name),
    appliedAtMs: Number(row.applied_at_ms),
  }));
}

/**
 * Returns an ascending copy of `migrations`, rejecting malformed sets.
 * Exported so a unit test (or a startup assertion) can check the real list.
 */
export function validateMigrations(
  migrations: readonly Migration[],
): Migration[] {
  const seen = new Set<number>();

  for (const migration of migrations) {
    const { version, name } = migration;
    if (!Number.isInteger(version) || version < 1) {
      throw new InvalidMigrationSetError(
        `Migration versions must be positive integers; got ${String(version)}`,
      );
    }
    if (!name || typeof name !== 'string') {
      throw new InvalidMigrationSetError(
        `Migration ${version} must have a non-empty name`,
      );
    }
    if (seen.has(version)) {
      throw new InvalidMigrationSetError(
        `Duplicate migration version ${version}`,
      );
    }
    seen.add(version);
  }

  return [...migrations].sort((a, b) => a.version - b.version);
}

export type RunMigrationsOptions = {
  /** Injectable clock, so tests can assert recorded timestamps. */
  now?: () => number;
};

export async function runMigrations(
  db: SqlDriver,
  migrations: readonly Migration[],
  options: RunMigrationsOptions = {},
): Promise<MigrationOutcome> {
  const now = options.now ?? (() => Date.now());
  const ordered = validateMigrations(migrations);
  const latestKnown = ordered.length ? ordered[ordered.length - 1].version : 0;

  await ensureMigrationsTable(db);
  const fromVersion = await getSchemaVersion(db);

  if (fromVersion > latestKnown) {
    throw new SchemaTooNewError(fromVersion, latestKnown);
  }

  const pending = ordered.filter(m => m.version > fromVersion);
  const applied: { version: number; name: string }[] = [];
  let currentVersion = fromVersion;

  for (const migration of pending) {
    try {
      await db.transaction(async tx => {
        await migration.up(tx);
        await tx.execute(
          `INSERT INTO ${MIGRATIONS_TABLE} (version, name, applied_at_ms) VALUES (?, ?, ?)`,
          [migration.version, migration.name, now()],
        );
      });
    } catch (error) {
      throw new MigrationError(
        `Migration ${migration.version} (${migration.name}) failed: ` +
          `${(error as Error).message}`,
        {
          failedVersion: migration.version,
          failedName: migration.name,
          atVersion: currentVersion,
        },
        { cause: error },
      );
    }
    currentVersion = migration.version;
    applied.push({ version: migration.version, name: migration.name });
  }

  return { fromVersion, toVersion: currentVersion, applied };
}

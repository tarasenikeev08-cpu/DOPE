import type { SqlExecutor } from '../db/driver';

/**
 * One forward schema change.
 *
 * Versions must be positive integers and unique. They need not be contiguous
 * (gaps are fine), but they are always applied in ascending order. Each
 * migration runs inside its own transaction, so a failure rolls back that
 * migration only and the database stays on the last version that fully applied.
 */
export type Migration = {
  version: number;
  name: string;
  up: (tx: SqlExecutor) => Promise<void>;
};

export type AppliedMigration = {
  version: number;
  name: string;
  appliedAtMs: number;
};

export type MigrationOutcome = {
  /** Schema version before this run. 0 for a fresh database. */
  fromVersion: number;
  /** Schema version after this run. */
  toVersion: number;
  /** Migrations applied by this run, in order. Empty when already current. */
  applied: { version: number; name: string }[];
};

/** A migration's `up` threw. The database is still on `atVersion`. */
export class MigrationError extends Error {
  readonly failedVersion: number;
  readonly failedName: string;
  readonly atVersion: number;

  constructor(
    message: string,
    details: { failedVersion: number; failedName: string; atVersion: number },
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = 'MigrationError';
    this.failedVersion = details.failedVersion;
    this.failedName = details.failedName;
    this.atVersion = details.atVersion;
  }
}

/**
 * The database was written by a newer build of the app than this one. Migrating
 * would be a downgrade, which is never safe to guess at, so we refuse.
 */
export class SchemaTooNewError extends Error {
  readonly databaseVersion: number;
  readonly supportedVersion: number;

  constructor(databaseVersion: number, supportedVersion: number) {
    super(
      `Database is at schema version ${databaseVersion} but this build only ` +
        `knows up to ${supportedVersion}. Refusing to downgrade.`,
    );
    this.name = 'SchemaTooNewError';
    this.databaseVersion = databaseVersion;
    this.supportedVersion = supportedVersion;
  }
}

/** The migration list itself is malformed (duplicate or invalid versions). */
export class InvalidMigrationSetError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidMigrationSetError';
  }
}

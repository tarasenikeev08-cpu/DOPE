/**
 * Migration runner tests.
 *
 * Uses synthetic migrations so the runner's behaviour is tested independently
 * of DOPE's real schema (which is only version 1 today). The real list is
 * validated at the bottom.
 */
import { createNodeSqliteDriver } from '../testing/nodeSqliteDriver';
import type { SqlDriver } from '../db/driver';
import {
  getSchemaVersion,
  listAppliedMigrations,
  MIGRATIONS_TABLE,
  runMigrations,
  validateMigrations,
} from '../migrations/runner';
import {
  InvalidMigrationSetError,
  MigrationError,
  SchemaTooNewError,
  type Migration,
} from '../migrations/types';
import { LATEST_SCHEMA_VERSION, MIGRATIONS } from '../migrations';

const m1: Migration = {
  version: 1,
  name: 'create_alpha',
  up: async tx => {
    await tx.execute('CREATE TABLE alpha (id INTEGER PRIMARY KEY)');
  },
};

const m2: Migration = {
  version: 2,
  name: 'create_beta',
  up: async tx => {
    await tx.execute('CREATE TABLE beta (id INTEGER PRIMARY KEY)');
  },
};

const m3: Migration = {
  version: 3,
  name: 'add_alpha_label',
  up: async tx => {
    await tx.execute('ALTER TABLE alpha ADD COLUMN label TEXT');
  },
};

async function tableExists(db: SqlDriver, name: string): Promise<boolean> {
  const { rows } = await db.execute(
    "SELECT 1 AS present FROM sqlite_master WHERE type = 'table' AND name = ?",
    [name],
  );
  return rows.length > 0;
}

describe('runMigrations', () => {
  let db: SqlDriver;

  beforeEach(() => {
    db = createNodeSqliteDriver();
  });

  afterEach(async () => {
    await db.close();
  });

  it('starts a fresh database at version 0', async () => {
    expect(await getSchemaVersion(db)).toBe(0);
  });

  it('applies every migration in order on a fresh database', async () => {
    const outcome = await runMigrations(db, [m1, m2, m3]);

    expect(outcome.fromVersion).toBe(0);
    expect(outcome.toVersion).toBe(3);
    expect(outcome.applied).toEqual([
      { version: 1, name: 'create_alpha' },
      { version: 2, name: 'create_beta' },
      { version: 3, name: 'add_alpha_label' },
    ]);
    expect(await getSchemaVersion(db)).toBe(3);
    expect(await tableExists(db, 'alpha')).toBe(true);
    expect(await tableExists(db, 'beta')).toBe(true);
  });

  it('applies in ascending version order even when the array is unsorted', async () => {
    // m3 ALTERs the table m1 creates, so a wrong order would throw.
    const outcome = await runMigrations(db, [m3, m1, m2]);
    expect(outcome.applied.map(a => a.version)).toEqual([1, 2, 3]);
  });

  it('is idempotent — a second run applies nothing', async () => {
    await runMigrations(db, [m1, m2, m3]);
    const second = await runMigrations(db, [m1, m2, m3]);

    expect(second.fromVersion).toBe(3);
    expect(second.toVersion).toBe(3);
    expect(second.applied).toEqual([]);
  });

  it('applies only pending migrations when upgrading an existing database', async () => {
    // Simulate an older install that only ever ran migration 1.
    await runMigrations(db, [m1]);
    expect(await getSchemaVersion(db)).toBe(1);

    const upgrade = await runMigrations(db, [m1, m2, m3]);

    expect(upgrade.fromVersion).toBe(1);
    expect(upgrade.toVersion).toBe(3);
    expect(upgrade.applied.map(a => a.version)).toEqual([2, 3]);
    // The new column from m3 is usable.
    await db.execute('INSERT INTO alpha (label) VALUES (?)', ['ok']);
    const { rows } = await db.execute('SELECT label FROM alpha');
    expect(rows[0].label).toBe('ok');
  });

  it('records name and timestamp for each applied migration', async () => {
    let tick = 1_700_000_000_000;
    await runMigrations(db, [m1, m2], { now: () => (tick += 1000) });

    const history = await listAppliedMigrations(db);
    expect(history).toEqual([
      { version: 1, name: 'create_alpha', appliedAtMs: 1_700_000_001_000 },
      { version: 2, name: 'create_beta', appliedAtMs: 1_700_000_002_000 },
    ]);
  });

  it('handles an empty migration list', async () => {
    const outcome = await runMigrations(db, []);
    expect(outcome).toEqual({ fromVersion: 0, toVersion: 0, applied: [] });
  });

  it('creates the tracking table it needs', async () => {
    await runMigrations(db, [m1]);
    expect(await tableExists(db, MIGRATIONS_TABLE)).toBe(true);
  });
});

describe('runMigrations — failure handling', () => {
  let db: SqlDriver;

  const failing: Migration = {
    version: 2,
    name: 'half_applied',
    up: async tx => {
      // Create something, THEN fail: the rollback must undo this.
      await tx.execute('CREATE TABLE should_not_survive (id INTEGER)');
      throw new Error('migration exploded');
    },
  };

  beforeEach(() => {
    db = createNodeSqliteDriver();
  });

  afterEach(async () => {
    await db.close();
  });

  it('rolls back the failing migration and keeps the last good version', async () => {
    const error = await runMigrations(db, [m1, failing, m3]).catch(
      (e: unknown) => e,
    );

    expect(error).toBeInstanceOf(MigrationError);
    const migrationError = error as MigrationError;
    expect(migrationError.failedVersion).toBe(2);
    expect(migrationError.failedName).toBe('half_applied');
    // m1 did apply, so that is where the schema rests.
    expect(migrationError.atVersion).toBe(1);
    expect(migrationError.cause).toBeInstanceOf(Error);

    // Version reflects only what fully applied.
    expect(await getSchemaVersion(db)).toBe(1);
    // m1's work survived...
    expect(await tableExists(db, 'alpha')).toBe(true);
    // ...the failed migration's partial work did not...
    expect(await tableExists(db, 'should_not_survive')).toBe(false);
    // ...and nothing after it ran.
    expect(await listAppliedMigrations(db)).toHaveLength(1);
  });

  it('resumes from the last good version once the migration is fixed', async () => {
    await runMigrations(db, [m1, failing]).catch(() => undefined);
    expect(await getSchemaVersion(db)).toBe(1);

    // Ship a corrected version 2 and run again.
    const fixed: Migration = {
      version: 2,
      name: 'half_applied',
      up: async tx => {
        await tx.execute('CREATE TABLE beta (id INTEGER PRIMARY KEY)');
      },
    };
    const outcome = await runMigrations(db, [m1, fixed, m3]);

    expect(outcome.fromVersion).toBe(1);
    expect(outcome.toVersion).toBe(3);
    expect(outcome.applied.map(a => a.version)).toEqual([2, 3]);
  });

  it('refuses a database newer than this build understands', async () => {
    await runMigrations(db, [m1, m2, m3]);

    // The user downgraded the app: it only knows version 1.
    const error = await runMigrations(db, [m1]).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(SchemaTooNewError);
    expect((error as SchemaTooNewError).databaseVersion).toBe(3);
    expect((error as SchemaTooNewError).supportedVersion).toBe(1);
    // Nothing was changed.
    expect(await getSchemaVersion(db)).toBe(3);
  });
});

describe('validateMigrations', () => {
  it('returns an ascending copy without mutating the input', () => {
    const input = [m3, m1, m2];
    const sorted = validateMigrations(input);

    expect(sorted.map(m => m.version)).toEqual([1, 2, 3]);
    expect(input.map(m => m.version)).toEqual([3, 1, 2]);
  });

  it('rejects duplicate versions', () => {
    expect(() => validateMigrations([m1, { ...m2, version: 1 }])).toThrow(
      InvalidMigrationSetError,
    );
  });

  it('rejects non-positive or non-integer versions', () => {
    for (const version of [0, -1, 1.5, NaN]) {
      expect(() => validateMigrations([{ ...m1, version }])).toThrow(
        InvalidMigrationSetError,
      );
    }
  });

  it('rejects an empty name', () => {
    expect(() => validateMigrations([{ ...m1, name: '' }])).toThrow(
      InvalidMigrationSetError,
    );
  });
});

describe("DOPE's real migration list", () => {
  it('is a valid, ascending set', () => {
    const sorted = validateMigrations(MIGRATIONS);
    expect(sorted.map(m => m.version)).toEqual(
      [...MIGRATIONS].map(m => m.version).sort((a, b) => a - b),
    );
  });

  it('agrees with LATEST_SCHEMA_VERSION', () => {
    const highest = MIGRATIONS.reduce((max, m) => Math.max(max, m.version), 0);
    expect(LATEST_SCHEMA_VERSION).toBe(highest);
  });

  it('applies cleanly to a fresh database', async () => {
    const db = createNodeSqliteDriver();
    try {
      const outcome = await runMigrations(db, MIGRATIONS);
      expect(outcome.fromVersion).toBe(0);
      expect(outcome.toVersion).toBe(LATEST_SCHEMA_VERSION);

      for (const table of [
        'journal_entries',
        'routine_blocks',
        'routine_completions',
        'focus_sessions',
        'block_attempts',
        'focus_scores',
        'settings',
      ]) {
        expect(await tableExists(db, table)).toBe(true);
      }
    } finally {
      await db.close();
    }
  });
});

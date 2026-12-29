/**
 * DOPE — persistence layer public surface.
 *
 * This is the ONLY module screens and hooks should import. Nothing above this
 * line ever sees SQL, a driver, or a table name:
 *
 *   const data = await initializeData();
 *   await data.journal.upsert({ mood: 4 });
 *
 * Storage engine: SQLite (op-sqlite on device, node:sqlite in tests). See
 * src/data/README.md for why, and for how to add a migration.
 */
import type { SqlDriver } from './db/driver';
import { LATEST_SCHEMA_VERSION, MIGRATIONS } from './migrations';
import {
  getSchemaVersion,
  listAppliedMigrations,
  runMigrations,
} from './migrations/runner';
import type { AppliedMigration, MigrationOutcome } from './migrations/types';
import { systemTimeContext, type TimeContext } from './time/clock';
import type { LocalDate } from './time/localDay';
import {
  createJournalRepository,
  type JournalRepository,
} from './repositories/journalRepository';
import {
  createRoutineRepository,
  type RoutineRepository,
} from './repositories/routineRepository';
import {
  createFocusSessionRepository,
  type FocusSessionRepository,
} from './repositories/focusSessionRepository';
import {
  createBlockAttemptRepository,
  type BlockAttemptRepository,
} from './repositories/blockAttemptRepository';
import {
  createFocusScoreRepository,
  type FocusScoreRepository,
} from './repositories/focusScoreRepository';
import {
  createSettingsRepository,
  type SettingsRepository,
} from './repositories/settingsRepository';
import {
  createActivityRepository,
  type ActivityRepository,
} from './repositories/activityRepository';
import {
  createActivityAnalysisRepository,
  type ActivityAnalysisRepository,
} from './repositories/activityAnalysisRepository';

export type DataLayer = {
  readonly journal: JournalRepository;
  readonly routine: RoutineRepository;
  readonly focusSessions: FocusSessionRepository;
  readonly blockAttempts: BlockAttemptRepository;
  readonly focusScores: FocusScoreRepository;
  readonly settings: SettingsRepository;
  readonly activities: ActivityRepository;
  /** Read-only joins of activity logs against focus scores. */
  readonly activityAnalysis: ActivityAnalysisRepository;

  /**
   * The zone local days are resolved in; undefined means the device zone.
   * Exposed because the scoring engine has to agree with the repositories
   * about where a day starts.
   */
  timeZone(): string | undefined;
  /** The current instant, per this data layer's clock. */
  nowMs(): number;
  /** Today's local day, per this data layer's clock. */
  today(): LocalDate;

  /** Applied schema version. */
  schemaVersion(): Promise<number>;
  migrationHistory(): Promise<AppliedMigration[]>;
  /** What the migration run at startup did. */
  readonly migration: MigrationOutcome;
  /** Settings → "Delete my data". Wipes every row, keeps the schema. */
  resetAllData(): Promise<void>;
  /**
   * Total rows the user owns, across every data table. Powers the "stored on
   * this device" figure in Settings, and lets a test assert that a delete
   * really emptied everything rather than checking tables one at a time.
   */
  countAllRecords(): Promise<number>;
  /** Per-table row counts, for diagnostics and tests. */
  countRecordsByTable(): Promise<Record<string, number>>;
  close(): Promise<void>;
};

/** Every data table, newest-dependency-first so cascades never fight us. */
const DATA_TABLES = [
  'activity_logs',
  'activity_adoptions',
  'activity_dismissals',
  'routine_completions',
  'routine_blocks',
  'journal_entries',
  'focus_sessions',
  'block_attempts',
  'focus_scores',
  'settings',
] as const;

export type CreateDataLayerOptions = {
  driver: SqlDriver;
  /** Defaults to the real clock + device timezone. */
  time?: TimeContext;
};

/**
 * Runs migrations and wires up repositories against an explicit driver.
 * Tests use this directly; production goes through `initializeData`.
 */
export async function createDataLayer({
  driver,
  time = systemTimeContext,
}: CreateDataLayerOptions): Promise<DataLayer> {
  // Foreign keys are OFF by default in SQLite and routine completions rely on
  // them, so this must happen before anything reads or writes.
  await driver.execute('PRAGMA foreign_keys = ON');
  // SQLite normally just marks deleted rows as free space, leaving the text of
  // a deleted note readable in the file. This overwrites it.
  await driver.execute('PRAGMA secure_delete = ON');

  const migration = await runMigrations(driver, MIGRATIONS, {
    now: () => time.now().getTime(),
  });

  async function countRecordsByTable(): Promise<Record<string, number>> {
    const counts: Record<string, number> = {};
    for (const table of DATA_TABLES) {
      // Table names come from the DATA_TABLES constant, never from input.
      const { rows } = await driver.execute(
        `SELECT COUNT(*) AS total FROM ${table}`,
      );
      const total = rows[0]?.total;
      counts[table] = typeof total === 'number' ? total : 0;
    }
    return counts;
  }

  async function countAllRecords(): Promise<number> {
    const counts = await countRecordsByTable();
    return Object.values(counts).reduce((sum, count) => sum + count, 0);
  }

  const deps = { driver, time };

  return {
    journal: createJournalRepository(deps),
    routine: createRoutineRepository(deps),
    focusSessions: createFocusSessionRepository(deps),
    blockAttempts: createBlockAttemptRepository(deps),
    focusScores: createFocusScoreRepository(deps),
    settings: createSettingsRepository(deps),
    activities: createActivityRepository(deps),
    activityAnalysis: createActivityAnalysisRepository(deps),

    migration,
    schemaVersion: () => getSchemaVersion(driver),
    migrationHistory: () => listAppliedMigrations(driver),

    async resetAllData() {
      await driver.transaction(async tx => {
        for (const table of DATA_TABLES) {
          await tx.execute(`DELETE FROM ${table}`);
        }
      });
      // The rows are gone by here. This rebuilds the file so nothing written
      // before secure_delete was on survives in its free pages, which is what
      // "erases everything" has to mean. A failure here is not a failed delete.
      try {
        await driver.execute('PRAGMA wal_checkpoint(TRUNCATE)');
        await driver.execute('VACUUM');
      } catch {
        // Out of disk space, most likely. secure_delete already covered it.
      }
    },

    timeZone: () => time.timeZone(),
    nowMs: () => time.now().getTime(),
    today: () => time.today(),

    countRecordsByTable,
    countAllRecords,

    close: () => driver.close(),
  };
}

let instance: DataLayer | null = null;
/** An open already under way, so a second caller joins it. */
let opening: Promise<DataLayer> | null = null;

export type InitializeDataOptions = {
  /** Inject a driver (tests). Omitted in production: op-sqlite is used. */
  driver?: SqlDriver;
  time?: TimeContext;
  databaseName?: string;
};

/**
 * Opens the database, migrates it, and returns the data layer. Safe to call
 * repeatedly — the same instance is reused.
 */
export async function initializeData(
  options: InitializeDataOptions = {},
): Promise<DataLayer> {
  if (instance) {
    return instance;
  }
  opening ??= openData(options).finally(() => {
    opening = null;
  });
  return opening;
}

async function openData(options: InitializeDataOptions): Promise<DataLayer> {
  let driver = options.driver;
  if (!driver) {
    // Lazy require: this pulls in a native module, so it must never load in
    // Jest or on any code path that passes its own driver.
    const { createOpSqliteDriver } = await import(
      './db/drivers/opSqliteDriver'
    );
    driver = createOpSqliteDriver({ name: options.databaseName ?? 'dope.db' });
  }

  instance = await createDataLayer({ driver, time: options.time });
  return instance;
}

/** The initialized data layer. Throws if `initializeData` has not run. */
export function getData(): DataLayer {
  if (!instance) {
    throw new Error(
      'Data layer not initialized — await initializeData() during app startup',
    );
  }
  return instance;
}

/** Closes the database and clears the singleton (used between tests). */
export async function shutdownData(): Promise<void> {
  if (instance) {
    await instance.close();
    instance = null;
  }
}

export { LATEST_SCHEMA_VERSION };
export * from './models';
export type { SqlDriver } from './db/driver';
export type { TimeContext } from './time/clock';
export {
  fixedTimeContext,
  mutableTimeContext,
  systemTimeContext,
} from './time/clock';
export * from './time/localDay';
export type { JournalRepository } from './repositories/journalRepository';
export type { RoutineRepository } from './repositories/routineRepository';
export type { FocusSessionRepository } from './repositories/focusSessionRepository';
export type { BlockAttemptRepository } from './repositories/blockAttemptRepository';
export type { FocusScoreRepository } from './repositories/focusScoreRepository';
export type { SettingsRepository } from './repositories/settingsRepository';
export type {
  AppliedMigration,
  Migration,
  MigrationOutcome,
} from './migrations/types';

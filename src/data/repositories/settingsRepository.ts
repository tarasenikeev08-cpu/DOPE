/**
 * Settings + onboarding state.
 *
 * Stored as one row per key with a JSON value, not as columns, so adding a
 * setting later needs no migration. Reads merge over DEFAULT_SETTINGS, so a key
 * that has never been written (or was written by an older build) still returns
 * a sensible typed value.
 */
import type { SqlExecutor } from '../db/driver';
import {
  DEFAULT_SETTINGS,
  matchesSettingKind,
  SETTING_KINDS,
  type AppSettings,
  type SettingsKey,
} from '../models';
import { parseJson, type RepositoryDeps } from './support';

export interface SettingsRepository {
  /** All settings, defaults filled in for anything unset. */
  getAll(): Promise<AppSettings>;
  get<K extends SettingsKey>(key: K): Promise<AppSettings[K]>;
  set<K extends SettingsKey>(key: K, value: AppSettings[K]): Promise<void>;
  /** Writes several keys atomically and returns the merged result. */
  update(patch: Partial<AppSettings>): Promise<AppSettings>;
  /** Removes all stored settings, reverting to defaults. */
  reset(): Promise<void>;

  isOnboardingCompleted(): Promise<boolean>;
  completeOnboarding(options?: { atMs?: number }): Promise<void>;
  /** Records the current zone so the app can notice the user has travelled. */
  rememberTimeZone(timeZone?: string): Promise<void>;
}

/** Rejects unknown keys and values of the wrong declared kind. */
function assertKnownSetting(key: SettingsKey, value: unknown): void {
  if (!(key in DEFAULT_SETTINGS)) {
    throw new RangeError(`Unknown setting: ${String(key)}`);
  }
  const kind = SETTING_KINDS[key];
  if (!matchesSettingKind(value, kind)) {
    throw new RangeError(
      `Setting "${String(key)}" expects ${kind}; got ${
        value === null ? 'null' : typeof value
      }`,
    );
  }
}

async function writeKey(
  db: SqlExecutor,
  key: string,
  value: unknown,
  nowMs: number,
): Promise<void> {
  await db.execute(
    `INSERT INTO settings (key, value, updated_at_ms)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET
       value         = excluded.value,
       updated_at_ms = excluded.updated_at_ms`,
    [key, JSON.stringify(value ?? null), nowMs],
  );
}

async function readAll(db: SqlExecutor): Promise<AppSettings> {
  const { rows } = await db.execute('SELECT key, value FROM settings');
  const stored: Partial<AppSettings> = {};

  for (const row of rows) {
    const key = String(row.key) as SettingsKey;
    if (!(key in DEFAULT_SETTINGS)) {
      // A key from a newer build, or one we have since removed. Ignore it
      // rather than letting it leak into a typed object.
      continue;
    }
    const parsed = parseJson<unknown>(row.value, DEFAULT_SETTINGS[key]);
    // Only accept a stored value of the declared kind; anything else is from a
    // build whose shape differed, and the default is safer than a wrong type.
    if (matchesSettingKind(parsed, SETTING_KINDS[key])) {
      (stored as Record<string, unknown>)[key] = parsed;
    }
  }

  return { ...DEFAULT_SETTINGS, ...stored };
}

export function createSettingsRepository({
  driver,
  time,
}: RepositoryDeps): SettingsRepository {
  const repo: SettingsRepository = {
    getAll() {
      return readAll(driver);
    },

    async get(key) {
      const all = await readAll(driver);
      return all[key];
    },

    async set(key, value) {
      assertKnownSetting(key, value);
      await writeKey(driver, key, value, time.now().getTime());
    },

    async update(patch) {
      const nowMs = time.now().getTime();
      const entries = Object.entries(patch) as [SettingsKey, unknown][];

      // Validate the WHOLE patch before writing any of it, so a bad key can
      // never leave a half-applied update behind.
      for (const [key, value] of entries) {
        assertKnownSetting(key, value);
      }

      await driver.transaction(async tx => {
        for (const [key, value] of entries) {
          await writeKey(tx, key, value, nowMs);
        }
      });

      return readAll(driver);
    },

    async reset() {
      await driver.execute('DELETE FROM settings');
    },

    async isOnboardingCompleted() {
      const all = await readAll(driver);
      return all.onboardingCompleted;
    },

    async completeOnboarding(options = {}) {
      const atMs = options.atMs ?? time.now().getTime();
      await repo.update({
        onboardingCompleted: true,
        onboardingCompletedAtMs: atMs,
      });
    },

    async rememberTimeZone(timeZone) {
      await repo.set('lastKnownTimeZone', timeZone ?? time.timeZoneName());
    },
  };

  return repo;
}

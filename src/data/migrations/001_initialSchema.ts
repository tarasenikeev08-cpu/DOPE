/**
 * Migration 001 — initial DOPE schema.
 *
 * Conventions used throughout:
 *  - `local_date` TEXT 'YYYY-MM-DD' is the user's LOCAL day and the primary key
 *    of every per-day table. UPSERT on it makes a duplicate day impossible even
 *    if the user crosses timezones.
 *  - instants are INTEGER epoch milliseconds (UTC), never local strings.
 *  - booleans are INTEGER 0/1 (SQLite has no boolean type).
 *  - JSON blobs (`triggers`, `breakdown`, settings `value`) are TEXT, so the
 *    shape inside them can evolve without a schema change.
 *  - CHECK constraints are a storage-level backstop; repositories validate too,
 *    with better error messages.
 */
import type { Migration } from './types';

/** Shape guard for day keys. Real calendar validity is enforced in TS. */
const LOCAL_DATE_CHECK = "GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'";

const STATEMENTS: string[] = [
  // ── Journal: one optional entry per local day ─────────────────────────────
  `CREATE TABLE journal_entries (
     local_date         TEXT    PRIMARY KEY CHECK (local_date ${LOCAL_DATE_CHECK}),
     mood               INTEGER,
     focus_rating       INTEGER,
     urge_intensity     INTEGER,
     triggers           TEXT    NOT NULL DEFAULT '[]',
     note               TEXT,
     recorded_at_ms     INTEGER NOT NULL,
     time_zone          TEXT    NOT NULL,
     utc_offset_minutes INTEGER NOT NULL,
     updated_at_ms      INTEGER NOT NULL,
     CHECK (mood           IS NULL OR mood           BETWEEN 1 AND 5),
     CHECK (focus_rating   IS NULL OR focus_rating   BETWEEN 1 AND 5),
     CHECK (urge_intensity IS NULL OR urge_intensity BETWEEN 0 AND 5)
   )`,
  `CREATE INDEX idx_journal_entries_recorded_at
     ON journal_entries (recorded_at_ms)`,

  // ── Routine: the user's configured day structure ──────────────────────────
  // start/end are minutes from local midnight. A block never crosses midnight;
  // an overnight window is modelled as two blocks.
  `CREATE TABLE routine_blocks (
     id            TEXT    PRIMARY KEY,
     label         TEXT    NOT NULL,
     kind          TEXT    NOT NULL CHECK (kind IN ('no_phone','focus','wind_down','custom')),
     start_minute  INTEGER NOT NULL CHECK (start_minute BETWEEN 0 AND 1439),
     end_minute    INTEGER NOT NULL CHECK (end_minute   BETWEEN 1 AND 1440),
     days_of_week  INTEGER NOT NULL CHECK (days_of_week BETWEEN 0 AND 127),
     sort_order    INTEGER NOT NULL DEFAULT 0,
     is_enabled    INTEGER NOT NULL DEFAULT 1 CHECK (is_enabled IN (0,1)),
     created_at_ms INTEGER NOT NULL,
     updated_at_ms INTEGER NOT NULL,
     CHECK (end_minute > start_minute)
   )`,
  `CREATE INDEX idx_routine_blocks_sort ON routine_blocks (sort_order, id)`,

  // Per-day completion, one row per (day, block).
  `CREATE TABLE routine_completions (
     local_date      TEXT    NOT NULL CHECK (local_date ${LOCAL_DATE_CHECK}),
     block_id        TEXT    NOT NULL REFERENCES routine_blocks (id) ON DELETE CASCADE,
     status          TEXT    NOT NULL CHECK (status IN ('done','skipped','missed')),
     completed_at_ms INTEGER,
     updated_at_ms   INTEGER NOT NULL,
     PRIMARY KEY (local_date, block_id)
   )`,
  `CREATE INDEX idx_routine_completions_date
     ON routine_completions (local_date)`,

  // ── Focus sessions: soundwave / focus listening time ──────────────────────
  // `local_date` is the day the session STARTED, so a session running past
  // midnight is attributed to the day the user began it.
  `CREATE TABLE focus_sessions (
     id            TEXT    PRIMARY KEY,
     local_date    TEXT    NOT NULL CHECK (local_date ${LOCAL_DATE_CHECK}),
     started_at_ms INTEGER NOT NULL,
     ended_at_ms   INTEGER,
     duration_ms   INTEGER,
     kind          TEXT    NOT NULL CHECK (kind IN ('soundwave','focus_block')),
     track_id      TEXT,
     time_zone     TEXT    NOT NULL,
     created_at_ms INTEGER NOT NULL,
     CHECK (ended_at_ms IS NULL OR ended_at_ms >= started_at_ms),
     -- duration is set exactly when the session ends
     CHECK ((ended_at_ms IS NULL     AND duration_ms IS NULL)
         OR (ended_at_ms IS NOT NULL AND duration_ms IS NOT NULL))
   )`,
  `CREATE INDEX idx_focus_sessions_local_date ON focus_sessions (local_date)`,
  `CREATE INDEX idx_focus_sessions_started_at ON focus_sessions (started_at_ms)`,

  // ── Blocked-app open attempts: a COUNT only ───────────────────────────────
  // Apple's Screen Time API hands back opaque tokens, so which app was opened
  // is unknowable by design. We store a per-day tally and nothing else.
  `CREATE TABLE block_attempts (
     local_date         TEXT    PRIMARY KEY CHECK (local_date ${LOCAL_DATE_CHECK}),
     attempt_count      INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
     last_attempt_at_ms INTEGER,
     updated_at_ms      INTEGER NOT NULL
   )`,

  // ── Focus Score: daily 0-100 value + its inputs, as a time series ─────────
  // Keyed by local_date so Statistics can range-scan the primary key index.
  `CREATE TABLE focus_scores (
     local_date     TEXT    PRIMARY KEY CHECK (local_date ${LOCAL_DATE_CHECK}),
     score          INTEGER NOT NULL CHECK (score BETWEEN 0 AND 100),
     breakdown      TEXT    NOT NULL DEFAULT '{}',
     computed_at_ms INTEGER NOT NULL
   )`,

  // ── Settings + onboarding state: one row per key, JSON value ──────────────
  // Key/value rather than columns so adding a setting needs no migration.
  `CREATE TABLE settings (
     key           TEXT    PRIMARY KEY,
     value         TEXT    NOT NULL,
     updated_at_ms INTEGER NOT NULL
   )`,
];

export const migration001InitialSchema: Migration = {
  version: 1,
  name: 'initial_schema',
  up: async tx => {
    for (const statement of STATEMENTS) {
      await tx.execute(statement);
    }
  },
};

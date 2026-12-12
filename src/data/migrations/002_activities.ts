/**
 * Migration 002 — the activity library (v1.1).
 *
 * THREE TABLES, not an extension of `journal_entries`. The reasoning, since
 * it is the load-bearing decision here:
 *
 *  · `journal_entries` is ONE row per local day, keyed on the day itself. A
 *    user can run several practices at once, so activity logging is
 *    many-per-day and simply does not fit that key.
 *  · A multi-day practice spans days. There is no single day to hang it off.
 *  · A journal entry is a self-report the user can delete. Deleting it must
 *    not take their practice history with it.
 *  · The effect analysis in part 2 needs to query days by activity and by
 *    status. That wants indexed columns, not tags inside a JSON blob on a
 *    row that was designed for something else.
 *
 * The split mirrors `routine_blocks` / `routine_completions`, which is the
 * same shape of problem: a configured commitment, plus per-day records of how
 * it actually went.
 *
 * ADOPTIONS ARE NEVER DELETED. Giving up sets status to 'abandoned'. This is
 * the lesson from routine_completions, where a cascade delete would have
 * destroyed exactly the history the analysis depends on.
 */
import type { Migration } from './types';

const LOCAL_DATE_CHECK = "GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'";

const STATEMENTS: string[] = [
  // ── The commitment: what was adopted, and over what span ─────────────────
  `CREATE TABLE activity_adoptions (
     id            TEXT    PRIMARY KEY,
     activity_id   TEXT    NOT NULL,
     tier          TEXT    NOT NULL CHECK (tier IN ('two_minute','one_day','multi_day')),
     started_on    TEXT    NOT NULL CHECK (started_on ${LOCAL_DATE_CHECK}),
     -- Inclusive last day. Present exactly for multi-day practices: the span
     -- IS the practice. Single-day tiers have no end, and storing one would
     -- invite code that treats every adoption as a range.
     ends_on       TEXT    CHECK (ends_on IS NULL OR ends_on ${LOCAL_DATE_CHECK}),
     status        TEXT    NOT NULL CHECK (status IN ('active','completed','abandoned')),
     created_at_ms INTEGER NOT NULL,
     updated_at_ms INTEGER NOT NULL,
     CHECK (ends_on IS NULL OR ends_on >= started_on),
     CHECK ((tier =  'multi_day' AND ends_on IS NOT NULL)
         OR (tier <> 'multi_day' AND ends_on IS NULL))
   )`,
  `CREATE INDEX idx_activity_adoptions_activity
     ON activity_adoptions (activity_id)`,
  // Part 2 asks "what was running on this day?" constantly.
  `CREATE INDEX idx_activity_adoptions_span
     ON activity_adoptions (status, started_on)`,

  // ── Per-day record: did it happen, on this day, for this adoption ────────
  // No row means NOT RECORDED, which is not the same as 'missed'. Part 2 has
  // to be able to tell a day the user admitted slipping from one they never
  // opened the app on.
  `CREATE TABLE activity_logs (
     adoption_id   TEXT    NOT NULL REFERENCES activity_adoptions (id) ON DELETE CASCADE,
     local_date    TEXT    NOT NULL CHECK (local_date ${LOCAL_DATE_CHECK}),
     status        TEXT    NOT NULL CHECK (status IN ('kept','missed')),
     logged_at_ms  INTEGER NOT NULL,
     updated_at_ms INTEGER NOT NULL,
     PRIMARY KEY (adoption_id, local_date)
   )`,
  // The analysis join is date-first: "for these days, what was kept?"
  `CREATE INDEX idx_activity_logs_date ON activity_logs (local_date)`,

  // ── Dismissals: suggestions the user turned down ─────────────────────────
  // activity_id as the primary key makes dismissing twice a no-op rather than
  // a duplicate row.
  `CREATE TABLE activity_dismissals (
     activity_id     TEXT    PRIMARY KEY,
     dismissed_at_ms INTEGER NOT NULL
   )`,
];

export const migration002Activities: Migration = {
  version: 2,
  name: 'activities',
  async up(tx) {
    for (const statement of STATEMENTS) {
      await tx.execute(statement);
    }
  },
};

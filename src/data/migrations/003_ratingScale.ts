/**
 * Migration 003 — journal ratings move from 1–5 to 1–10.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * WHY THE OLD ENTRIES ARE DELETED AND NOT CONVERTED
 * ══════════════════════════════════════════════════════════════════════════
 * Every journal row that exists today is simulator test data. There is no
 * released build, no paid developer account, and therefore no user whose
 * check-ins this could destroy.
 *
 * A conversion would also be a lie dressed as arithmetic. Mapping a 4 on a
 * five-point scale to an 8 on a ten-point one asserts the user meant "8 out of
 * 10", which they never said — they picked the fourth of five boxes. The
 * rounding is invented precision, it would be indistinguishable from a real
 * answer once stored, and it would leave a scale-translation path in the
 * codebase to be maintained and reasoned about forever.
 *
 * So the rows go. If this app ever ships with real data in it, THAT version of
 * this problem gets a conversion with the user's consent, not a silent one.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * WHY focus_scores GOES TOO
 * ══════════════════════════════════════════════════════════════════════════
 * Focus scores are DERIVED. Every stored score was computed partly from
 * journal ratings that this migration deletes, under a normalisation this
 * release changes. Leaving them would leave numbers on the Home screen and in
 * the widget that no longer follow from anything in the database, and that
 * cannot be recomputed to match. They are cleared and recomputed from the
 * remaining real inputs — routine completions and soundwave sessions — the
 * next time the app recomputes.
 *
 * Nothing else is touched. Routine history, activity adoptions and logs are
 * not self-reports on this scale and are left exactly as they are.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * WHY THE TABLE IS RECREATED
 * ══════════════════════════════════════════════════════════════════════════
 * The bounds are CHECK constraints, and SQLite cannot alter a CHECK. The
 * documented route is to build a new table and move the data across — and
 * since there is no data to move, that collapses to a drop and a rebuild.
 * Nothing holds a foreign key to journal_entries, so there is no cascade to
 * worry about.
 */
import type { Migration } from './types';

const LOCAL_DATE_CHECK = "GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'";

const STATEMENTS: string[] = [
  `DROP INDEX IF EXISTS idx_journal_entries_recorded_at`,
  `DROP TABLE IF EXISTS journal_entries`,

  // IDENTICAL to 001's table except for the three bounds. Every column is
  // repeated verbatim, including time_zone and utc_offset_minutes, which the
  // day-keying logic reads — rebuilding a table is a chance to lose a column
  // by accident, so journalEntriesColumns.test.ts pins the whole set.
  //
  // Urges start at 1, not 0: every rating input is now the same 1–10 slider,
  // and 1 IS "none" — the screen's anchor label says so.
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
     CHECK (mood           IS NULL OR mood           BETWEEN 1 AND 10),
     CHECK (focus_rating   IS NULL OR focus_rating   BETWEEN 1 AND 10),
     CHECK (urge_intensity IS NULL OR urge_intensity BETWEEN 1 AND 10)
   )`,
  `CREATE INDEX idx_journal_entries_recorded_at
     ON journal_entries (recorded_at_ms)`,

  // Derived from data that no longer exists. See the note above.
  `DELETE FROM focus_scores`,
];

export const migration003RatingScale: Migration = {
  version: 3,
  name: 'rating_scale_1_to_10',
  async up(tx) {
    for (const statement of STATEMENTS) {
      await tx.execute(statement);
    }
  },
};

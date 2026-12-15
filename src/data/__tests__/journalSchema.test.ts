/**
 * The journal table's shape, pinned across migrations.
 *
 * Migration 003 rebuilds `journal_entries` — SQLite cannot alter a CHECK, so
 * changing the rating bounds means dropping the table and writing it out
 * again. The first attempt at that silently lost `time_zone` and
 * `utc_offset_minutes`, which the day-keying logic reads, and the failure
 * surfaced four tests away from its cause as "no such column".
 *
 * So the columns and the bounds are both asserted here, against a real
 * migrated database. Any future rebuild that drops a column, or relaxes a
 * bound, fails at the schema rather than somewhere downstream.
 */
import { createDataLayer } from '../index';
import { createNodeSqliteDriver } from '../testing/nodeSqliteDriver';
import { SqlError } from '../db/driver';

/** Exactly the columns, in order. 001 wrote these; 003 must preserve them. */
const EXPECTED_COLUMNS = [
  'local_date',
  'mood',
  'focus_rating',
  'urge_intensity',
  'triggers',
  'note',
  'recorded_at_ms',
  'time_zone',
  'utc_offset_minutes',
  'updated_at_ms',
];

async function migrated() {
  const driver = createNodeSqliteDriver();
  const data = await createDataLayer({ driver });
  return { driver, data };
}

describe('journal_entries after every migration', () => {
  it('still has every column 001 created, in order', async () => {
    const { driver } = await migrated();
    try {
      const { rows } = await driver.execute(
        `SELECT name FROM pragma_table_info('journal_entries') ORDER BY cid`,
      );
      expect(rows.map(row => row.name)).toEqual(EXPECTED_COLUMNS);
    } finally {
      await driver.close();
    }
  });

  it('keeps the recorded_at index the rebuild dropped', async () => {
    const { driver } = await migrated();
    try {
      const { rows } = await driver.execute(
        `SELECT name FROM sqlite_master
          WHERE type = 'index' AND tbl_name = 'journal_entries'
            AND name = 'idx_journal_entries_recorded_at'`,
      );
      expect(rows).toHaveLength(1);
    } finally {
      await driver.close();
    }
  });

  describe('accepts the 1-10 scale and refuses anything outside it', () => {
    const cases: [string, number, boolean][] = [
      ['the floor', 1, true],
      ['the ceiling', 10, true],
      ['a middle value', 7, true],
      ['zero, which the old urges scale allowed', 0, false],
      ['eleven', 11, false],
      ['a negative', -1, false],
    ];

    for (const [name, rating, allowed] of cases) {
      it(`${allowed ? 'accepts' : 'refuses'} ${name}`, async () => {
        const { driver } = await migrated();
        const insert = (column: string) =>
          driver.execute(
            `INSERT INTO journal_entries
               (local_date, ${column}, triggers, recorded_at_ms,
                time_zone, utc_offset_minutes, updated_at_ms)
             VALUES ('2026-03-01', ?, '[]', 0, 'UTC', 0, 0)`,
            [rating],
          );
        try {
          // Every rating column carries the same bound, urges included: the
          // slider is one control and 1 means "none".
          for (const column of ['mood', 'focus_rating', 'urge_intensity']) {
            await driver.execute(`DELETE FROM journal_entries`);
            if (allowed) {
              await expect(insert(column)).resolves.toBeDefined();
            } else {
              await expect(insert(column)).rejects.toThrow(SqlError);
            }
          }
        } finally {
          await driver.close();
        }
      });
    }
  });
});

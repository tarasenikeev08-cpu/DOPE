import { createNodeSqliteDriver } from '../testing/nodeSqliteDriver';
import { SqlError, type SqlDriver } from '../db/driver';

describe('SqlDriver (node:sqlite)', () => {
  let db: SqlDriver;

  beforeEach(async () => {
    db = createNodeSqliteDriver();
    await db.execute('CREATE TABLE t (id INTEGER PRIMARY KEY, name TEXT)');
  });

  afterEach(async () => {
    await db.close();
  });

  it('writes and reads back', async () => {
    const write = await db.execute('INSERT INTO t (name) VALUES (?)', ['a']);
    expect(write.rowsAffected).toBe(1);

    const read = await db.execute('SELECT id, name FROM t');
    expect(read.rows).toEqual([{ id: 1, name: 'a' }]);
  });

  it('reports rowsAffected for updates and deletes', async () => {
    await db.execute('INSERT INTO t (name) VALUES (?), (?)', ['a', 'b']);
    const updated = await db.execute('UPDATE t SET name = ?', ['z']);
    expect(updated.rowsAffected).toBe(2);

    const deleted = await db.execute('DELETE FROM t WHERE name = ?', ['z']);
    expect(deleted.rowsAffected).toBe(2);
  });

  it('commits a successful transaction', async () => {
    await db.transaction(async tx => {
      await tx.execute('INSERT INTO t (name) VALUES (?)', ['x']);
      await tx.execute('INSERT INTO t (name) VALUES (?)', ['y']);
    });

    const { rows } = await db.execute('SELECT COUNT(*) AS n FROM t');
    expect(rows[0].n).toBe(2);
  });

  it('rolls back a failed transaction, leaving no partial writes', async () => {
    await expect(
      db.transaction(async tx => {
        await tx.execute('INSERT INTO t (name) VALUES (?)', ['keep-me-not']);
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');

    const { rows } = await db.execute('SELECT COUNT(*) AS n FROM t');
    expect(rows[0].n).toBe(0);
  });

  it('enforces foreign keys', async () => {
    await db.execute(
      'CREATE TABLE child (id INTEGER PRIMARY KEY, t_id INTEGER REFERENCES t(id))',
    );
    await expect(
      db.execute('INSERT INTO child (t_id) VALUES (?)', [999]),
    ).rejects.toThrow(SqlError);
  });

  it('wraps failures in SqlError carrying the sql', async () => {
    const error = await db
      .execute('SELECT * FROM missing_table')
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(SqlError);
    expect((error as SqlError).sql).toBe('SELECT * FROM missing_table');
  });
});

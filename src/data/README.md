# DOPE — persistence layer

Local-first. No accounts, no cloud sync, nothing leaves the device.

## Why SQLite

SQLite, via [`@op-engineering/op-sqlite`](https://github.com/OP-Engineering/op-sqlite)
(JSI, new-architecture compatible). The data here is relational and the read
patterns are **date-range aggregates**, not key lookups: the Focus Score time
series and the Statistics screen need `WHERE local_date BETWEEN ? AND ?` plus
`SUM`/`AVG`/`GROUP BY` over focus sessions and routine completions. MMKV and
AsyncStorage are key-value stores, so every range query would mean loading the
whole history into JS and filtering it there — cost that grows forever as the
user accumulates months of days. SQLite also gives us real migrations
(`ALTER TABLE`), transactions for multi-table writes, foreign keys so deleting a
routine block cleans up its completions, and `CHECK` constraints as a backstop
on the data domain. MMKV is excellent for small hot values and would be a fine
future addition for things like a cached "last score" — but it is the wrong
shape for a two-year time series.

## Layout

```
src/data/
  index.ts                  Public surface — the ONLY module screens import
  models.ts                 Typed domain models + settings defaults/kinds
  ids.ts                    Time-ordered local ids
  db/
    driver.ts               SqlDriver contract + shared BEGIN/COMMIT
    drivers/opSqliteDriver  Device driver (native; lazily imported)
  migrations/
    types.ts                Migration, MigrationError, SchemaTooNewError
    runner.ts               Versioned migration runner
    001_initialSchema.ts    The v1 schema
    index.ts                Ordered migration list
  repositories/             One per aggregate; all typed, no SQL escapes
  time/
    localDay.ts             Local-day keys, DST, day ranges
    clock.ts                Injectable clock + timezone (TimeContext)
  testing/                  TEST-ONLY node:sqlite driver + harness
```

Screens never touch storage: they call `getData().journal.upsert(...)`. No SQL,
driver, or table name exists above `src/data`.

## Local days, DST and travel

Every daily record is keyed by the user's **local** calendar day
(`'YYYY-MM-DD'`), never by UTC. The rules:

- A per-day table uses `local_date` as its PRIMARY KEY and writes are UPSERTs,
  so crossing timezones can never produce two rows for one local day.
- Day boundaries come from two consecutive local midnights, so a 23-hour
  (spring forward) or 25-hour (fall back) day is exact. Nothing adds "+24h".
- Date arithmetic walks the calendar in UTC (`addLocalDays`), where a day is
  always 86,400,000 ms, so DST can never duplicate or skip a date.
- `startOfLocalDay` handles zones where local midnight **does not exist**
  (America/Santiago, America/Havana and Asia/Beirut spring forward at 00:00 and
  jump straight to 01:00) by returning the first instant that does.
- Flying somewhere where it is still the same local date merges into that day's
  existing row. Flying east over the dateline, where the user genuinely relives
  a date, writes that separate day correctly.

In production local days resolve with plain `Date` getters — the OS already
tracks DST and travel, so no `Intl` timezone database is needed on Hermes.
Tests additionally drive explicit IANA zones.

## Running the tests

```bash
npm test
```

```bash
npm run test:data
```

The suite runs against **real SQLite** through Node 22's built-in `node:sqlite`,
so migrations, constraints, foreign keys and range queries behave exactly as on
device, with no native build.

Timezone-sensitive logic is verified in several zones. `jest.globalSetup.js`
defaults the suite to `America/New_York` (a DST zone — running in UTC would hide
DST bugs); to sweep the awkward ones:

```bash
npm run test:timezones
```

```bash
TZ=Australia/Lord_Howe npm test
```

## Adding a migration

Never edit a migration that has shipped — users' databases have already run it.

1. Add `src/data/migrations/00N_description.ts` exporting a `Migration` with the
   next version number.
2. Append it to `MIGRATIONS` in `migrations/index.ts`.
3. Add a test that seeds the previous version, runs the upgrade, and asserts the
   result (see the "upgrading an existing database" case in
   `__tests__/migrationRunner.test.ts`).

The runner applies pending migrations in ascending order, each in its own
transaction. If one fails it rolls back and the schema stays on the last version
that fully applied, so the next launch resumes from there. A database newer than
the running build is refused rather than silently downgraded.

## Not in this layer

Computing the Focus Score. This layer stores the 0–100 value and the input
breakdown it was derived from; the scoring algorithm lives with the feature, so
it can change without touching persistence and historical scores stay auditable.

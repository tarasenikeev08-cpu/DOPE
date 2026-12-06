/**
 * TEST-ONLY helper: a fully migrated in-memory data layer with a controllable
 * clock and timezone.
 *
 *   const { data, time } = await createTestDataLayer({
 *     at: '2026-03-08T12:00:00Z',
 *     timeZone: 'America/New_York',
 *   });
 *   time.setTimeZone('Asia/Tokyo'); // the user got off a plane
 */
import { createDataLayer, type DataLayer } from '../index';
import { mutableTimeContext, type MutableTimeContext } from '../time/clock';
import { createNodeSqliteDriver } from './nodeSqliteDriver';
import type { SqlDriver } from '../db/driver';

export type TestDataLayer = {
  data: DataLayer;
  time: MutableTimeContext;
  driver: SqlDriver;
  /** Closes the in-memory database. */
  dispose: () => Promise<void>;
};

export type CreateTestDataLayerOptions = {
  /** Instant the clock starts at. */
  at?: string | number | Date;
  /** Explicit IANA zone; omit to use the process zone. */
  timeZone?: string;
  /** Reuse an existing driver, e.g. to test an upgrade over seeded data. */
  driver?: SqlDriver;
};

export async function createTestDataLayer(
  options: CreateTestDataLayerOptions = {},
): Promise<TestDataLayer> {
  const driver = options.driver ?? createNodeSqliteDriver();
  const time = mutableTimeContext(
    options.at ?? '2026-06-15T12:00:00Z',
    options.timeZone,
  );
  const data = await createDataLayer({ driver, time });
  return {
    data,
    time,
    driver,
    dispose: () => driver.close(),
  };
}

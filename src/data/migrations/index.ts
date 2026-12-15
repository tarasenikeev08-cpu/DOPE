/**
 * The ordered migration list for DOPE.
 *
 * To change the shape of stored data later: add a new file
 * `00N_description.ts` exporting a `Migration` with the next version number,
 * append it here, and write a test that seeds the previous version and asserts
 * the upgrade. Never edit a migration that has already shipped — users'
 * databases have already run it.
 */
import type { Migration } from './types';
import { migration001InitialSchema } from './001_initialSchema';
import { migration002Activities } from './002_activities';
import { migration003RatingScale } from './003_ratingScale';

export const MIGRATIONS: readonly Migration[] = [
  migration001InitialSchema,
  migration002Activities,
  migration003RatingScale,
];

/** Highest schema version this build understands. */
export const LATEST_SCHEMA_VERSION: number = MIGRATIONS.reduce(
  (max, migration) => Math.max(max, migration.version),
  0,
);

export * from './types';
export * from './runner';

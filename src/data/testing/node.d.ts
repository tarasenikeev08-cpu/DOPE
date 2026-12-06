/**
 * Minimal ambient declarations for the test-only Node driver.
 *
 * Deliberately NOT `@types/node`: installing that in a React Native app pulls
 * Node's globals into app code and shadows RN's timer types (`setTimeout`
 * starts returning `NodeJS.Timeout` instead of `number`), which breaks
 * perfectly good RN code. Only the handful of Node APIs the test harness
 * actually uses are declared here.
 */

declare module 'node:sqlite' {
  export type SqliteValue = string | number | bigint | null | Uint8Array;

  export class StatementSync {
    all(...params: SqliteValue[]): unknown[];
    get(...params: SqliteValue[]): unknown;
    run(...params: SqliteValue[]): {
      changes: number | bigint;
      lastInsertRowid: number | bigint;
    };
  }

  export class DatabaseSync {
    constructor(location: string);
    prepare(sql: string): StatementSync;
    exec(sql: string): void;
    close(): void;
  }
}

/** Only `env` is used, and only by tests / jest.globalSetup.js. */
declare const process: {
  env: Record<string, string | undefined>;
};

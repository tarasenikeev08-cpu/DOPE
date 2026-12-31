/**
 * Minimal ambient declarations for the Node APIs the test suite uses.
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

/** Used by the audit tests that walk src/ to check claims against the code. */
declare const __dirname: string;

declare module 'fs' {
  export type Dirent = {
    readonly name: string;
    isDirectory(): boolean;
  };
  export function readdirSync(
    dir: string,
    options: { withFileTypes: true },
  ): Dirent[];
  /** The few parts of Buffer the audio test reads a WAV header with. */
  export type FileBytes = {
    readonly length: number;
    indexOf(value: string): number;
    readInt16LE(offset: number): number;
    readUInt16LE(offset: number): number;
    readUInt32LE(offset: number): number;
  };
  export function readFileSync(file: string, encoding: 'utf8'): string;
  export function readFileSync(file: string): FileBytes;

  const fs: {
    readdirSync: typeof readdirSync;
    readFileSync: typeof readFileSync;
  };
  export default fs;
}

declare module 'path' {
  export function join(...parts: string[]): string;
  export function relative(from: string, to: string): string;
  export const sep: string;

  const path: {
    join: typeof join;
    relative: typeof relative;
    sep: typeof sep;
  };
  export default path;
}

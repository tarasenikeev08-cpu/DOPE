/**
 * Shared plumbing for repositories: row coercion, JSON handling, validation.
 *
 * SQLite is loosely typed and JSON columns can in principle hold anything, so
 * every value crossing the boundary is coerced explicitly rather than cast.
 */
import type { SqlDriver } from '../db/driver';
import type { TimeContext } from '../time/clock';

export type RepositoryDeps = {
  driver: SqlDriver;
  time: TimeContext;
};

export function toInt(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.trunc(value);
  }
  if (typeof value === 'bigint') {
    return Number(value);
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return Math.trunc(parsed);
    }
  }
  return fallback;
}

export function toNullableInt(value: unknown): number | null {
  return value === null || value === undefined ? null : toInt(value);
}

export function toNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return fallback;
}

export function toText(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

export function toNullableText(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

export function boolToInt(value: boolean): number {
  return value ? 1 : 0;
}

export function intToBool(value: unknown): boolean {
  return toInt(value) === 1;
}

/** Parses a JSON column, falling back rather than throwing on corruption. */
export function parseJson<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || raw === '') {
    return fallback;
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    return (parsed ?? fallback) as T;
  } catch {
    return fallback;
  }
}

/** Parses a JSON string array, dropping non-string members. */
export function parseStringArray(raw: unknown): string[] {
  const parsed = parseJson<unknown>(raw, []);
  if (!Array.isArray(parsed)) {
    return [];
  }
  return parsed.filter((item): item is string => typeof item === 'string');
}

/** Validates an integer within an inclusive range, allowing null when permitted. */
export function assertIntInRange(
  value: number | null | undefined,
  min: number,
  max: number,
  field: string,
  { nullable = true }: { nullable?: boolean } = {},
): number | null {
  if (value === null || value === undefined) {
    if (nullable) {
      return null;
    }
    throw new RangeError(`${field} is required`);
  }
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new RangeError(
      `${field} must be an integer between ${min} and ${max}; got ${String(
        value,
      )}`,
    );
  }
  return value;
}

export function assertNonEmptyString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new RangeError(`${field} must be a non-empty string`);
  }
  return value;
}

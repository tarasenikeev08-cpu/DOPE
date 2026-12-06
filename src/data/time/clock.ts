/**
 * DOPE — injectable clock + timezone.
 *
 * Repositories never call `new Date()` or read the zone directly; they take a
 * `TimeContext`. That is what lets tests pin an instant, simulate a DST
 * boundary, or fly the user from Tokyo to Los Angeles mid-test.
 */
import { deviceTimeZone, toLocalDate, type LocalDate } from './localDay';

export interface TimeContext {
  /** Current instant. */
  now(): Date;
  /**
   * IANA zone to resolve local days in, or `undefined` to use the device zone
   * (production default — the OS tracks DST and travel for us).
   */
  timeZone(): string | undefined;
  /** Today's local day, per this context. */
  today(): LocalDate;
  /** The zone name to record alongside a row, for audit/debugging. */
  timeZoneName(): string;
}

function makeContext(
  now: () => Date,
  timeZone: () => string | undefined,
): TimeContext {
  return {
    now,
    timeZone,
    today: () => toLocalDate(now(), timeZone()),
    timeZoneName: () => timeZone() ?? deviceTimeZone(),
  };
}

/** Production context: real clock, device zone. */
export const systemTimeContext: TimeContext = makeContext(
  () => new Date(),
  () => undefined,
);

/** A context pinned to one instant and (optionally) one explicit zone. */
export function fixedTimeContext(
  instant: Date | number | string,
  timeZone?: string,
): TimeContext {
  const at = new Date(instant);
  if (Number.isNaN(at.getTime())) {
    throw new RangeError(`Invalid instant: ${String(instant)}`);
  }
  return makeContext(
    () => new Date(at.getTime()),
    () => timeZone,
  );
}

export interface MutableTimeContext extends TimeContext {
  /** Move the clock to an absolute instant. */
  setNow(instant: Date | number | string): void;
  /** Advance the clock by milliseconds. */
  advanceMs(ms: number): void;
  /** Change the zone — i.e. the user got off a plane. */
  setTimeZone(timeZone: string | undefined): void;
}

/** A context whose instant and zone can be changed, for tests. */
export function mutableTimeContext(
  instant: Date | number | string = new Date(),
  timeZone?: string,
): MutableTimeContext {
  let at = new Date(instant);
  if (Number.isNaN(at.getTime())) {
    throw new RangeError(`Invalid instant: ${String(instant)}`);
  }
  let zone = timeZone;

  const base = makeContext(
    () => new Date(at.getTime()),
    () => zone,
  );

  return {
    ...base,
    setNow: next => {
      const parsed = new Date(next);
      if (Number.isNaN(parsed.getTime())) {
        throw new RangeError(`Invalid instant: ${String(next)}`);
      }
      at = parsed;
    },
    advanceMs: ms => {
      at = new Date(at.getTime() + ms);
    },
    setTimeZone: next => {
      zone = next;
    },
  };
}

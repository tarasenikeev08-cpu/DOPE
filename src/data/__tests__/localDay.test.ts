/**
 * Local-day tests.
 *
 * Expectations here were verified against the real IANA database rather than
 * assumed. Notably: America/Santiago (2026-09-06), America/Havana (2026-03-08)
 * and Asia/Beirut (2026-03-29) spring forward AT midnight, so 00:00 does not
 * exist on those dates and the first instant of the day is 01:00 local.
 */
import {
  addLocalDays,
  assertLocalDate,
  compareLocalDates,
  diffLocalDays,
  enumerateLocalDates,
  isValidLocalDate,
  localDateRangeToInstants,
  localDayLengthMs,
  localDayRange,
  startOfLocalDay,
  toLocalDate,
  utcOffsetMinutes,
} from '../time/localDay';

const HOUR_MS = 3_600_000;

describe('toLocalDate', () => {
  it('resolves an instant into the local day of an explicit zone', () => {
    const instant = new Date('2026-03-10T16:00:00Z');
    expect(toLocalDate(instant, 'Asia/Tokyo')).toBe('2026-03-11');
    expect(toLocalDate(instant, 'America/Los_Angeles')).toBe('2026-03-10');
    expect(toLocalDate(instant, 'UTC')).toBe('2026-03-10');
  });

  it('can land on three different calendar days for one instant', () => {
    // The dateline spans 26 hours of offset, so one instant really is
    // two calendar days apart at the extremes.
    const instant = new Date('2026-06-15T10:00:00Z');
    expect(toLocalDate(instant, 'Pacific/Kiritimati')).toBe('2026-06-16');
    expect(toLocalDate(instant, 'UTC')).toBe('2026-06-15');
    expect(toLocalDate(instant, 'Pacific/Pago_Pago')).toBe('2026-06-14');
  });

  it('uses the local midnight boundary, not the UTC one', () => {
    // 23:30 local on the 5th in New York is already the 6th in UTC.
    const instant = new Date('2026-01-06T04:30:00Z');
    expect(toLocalDate(instant, 'America/New_York')).toBe('2026-01-05');
    expect(toLocalDate(instant, 'UTC')).toBe('2026-01-06');
  });
});

describe('isValidLocalDate / assertLocalDate', () => {
  it('accepts real dates', () => {
    expect(isValidLocalDate('2026-01-01')).toBe(true);
    expect(isValidLocalDate('2028-02-29')).toBe(true); // leap year
  });

  it('rejects malformed or impossible dates', () => {
    for (const bad of [
      '2026-02-30',
      '2026-13-01',
      '2026-00-10',
      '2026-1-1',
      '26-01-01',
      '2026/01/01',
      '',
      'today',
      null,
      undefined,
      20260101,
      '2027-02-29', // not a leap year
    ]) {
      expect(isValidLocalDate(bad)).toBe(false);
    }
  });

  it('throws a RangeError from assertLocalDate', () => {
    expect(() => assertLocalDate('2026-02-30')).toThrow(RangeError);
    expect(assertLocalDate('2026-02-28')).toBe('2026-02-28');
  });
});

describe('addLocalDays — calendar arithmetic', () => {
  it('crosses month and year boundaries', () => {
    expect(addLocalDays('2026-01-31', 1)).toBe('2026-02-01');
    expect(addLocalDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addLocalDays('2026-01-01', -1)).toBe('2025-12-31');
  });

  it('handles leap years', () => {
    expect(addLocalDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addLocalDays('2028-02-29', 1)).toBe('2028-03-01');
    expect(addLocalDays('2026-02-28', 1)).toBe('2026-03-01');
  });

  it('is unaffected by DST (the whole point of UTC arithmetic)', () => {
    // A naive "+24h in local time" would land back on 03-08 here.
    expect(addLocalDays('2026-03-08', 1)).toBe('2026-03-09');
    expect(addLocalDays('2026-11-01', 1)).toBe('2026-11-02');
  });

  it('round-trips', () => {
    expect(addLocalDays(addLocalDays('2026-03-08', 37), -37)).toBe(
      '2026-03-08',
    );
  });
});

describe('compareLocalDates / diffLocalDays', () => {
  it('orders dates chronologically', () => {
    expect(compareLocalDates('2026-01-01', '2026-01-02')).toBe(-1);
    expect(compareLocalDates('2026-01-02', '2026-01-01')).toBe(1);
    expect(compareLocalDates('2026-01-01', '2026-01-01')).toBe(0);
  });

  it('counts whole days across DST and leap days', () => {
    expect(diffLocalDays('2026-03-07', '2026-03-09')).toBe(2);
    expect(diffLocalDays('2028-02-28', '2028-03-01')).toBe(2);
    expect(diffLocalDays('2026-01-02', '2026-01-01')).toBe(-1);
  });
});

describe('enumerateLocalDates', () => {
  it('is inclusive and ascending', () => {
    expect(enumerateLocalDates('2026-01-01', '2026-01-04')).toEqual([
      '2026-01-01',
      '2026-01-02',
      '2026-01-03',
      '2026-01-04',
    ]);
  });

  it('returns a single day when from === to', () => {
    expect(enumerateLocalDates('2026-05-05', '2026-05-05')).toEqual([
      '2026-05-05',
    ]);
  });

  it('returns empty for a reversed range', () => {
    expect(enumerateLocalDates('2026-05-05', '2026-05-04')).toEqual([]);
  });

  it('yields each date exactly once across spring forward', () => {
    const dates = enumerateLocalDates('2026-03-07', '2026-03-09');
    expect(dates).toEqual(['2026-03-07', '2026-03-08', '2026-03-09']);
    expect(new Set(dates).size).toBe(dates.length);
  });

  it('yields each date exactly once across fall back', () => {
    const dates = enumerateLocalDates('2026-10-31', '2026-11-02');
    expect(dates).toEqual(['2026-10-31', '2026-11-01', '2026-11-02']);
    expect(new Set(dates).size).toBe(dates.length);
  });

  it('covers a full year with no duplicates or gaps', () => {
    const dates = enumerateLocalDates('2026-01-01', '2026-12-31');
    expect(dates).toHaveLength(365);
    expect(new Set(dates).size).toBe(365);
    expect(dates[0]).toBe('2026-01-01');
    expect(dates[364]).toBe('2026-12-31');
  });

  it('refuses an absurd range instead of hanging', () => {
    expect(() => enumerateLocalDates('1900-01-01', '2200-01-01')).toThrow(
      RangeError,
    );
  });
});

describe('startOfLocalDay', () => {
  it('finds local midnight in a fixed-offset zone', () => {
    expect(startOfLocalDay('2026-06-15', 'UTC').toISOString()).toBe(
      '2026-06-15T00:00:00.000Z',
    );
    // Tokyo is UTC+9 year-round.
    expect(startOfLocalDay('2026-06-15', 'Asia/Tokyo').toISOString()).toBe(
      '2026-06-14T15:00:00.000Z',
    );
  });

  it('handles fractional offsets', () => {
    // Kathmandu is UTC+05:45.
    expect(startOfLocalDay('2026-06-15', 'Asia/Kathmandu').toISOString()).toBe(
      '2026-06-14T18:15:00.000Z',
    );
    // Kolkata is UTC+05:30.
    expect(startOfLocalDay('2026-06-15', 'Asia/Kolkata').toISOString()).toBe(
      '2026-06-14T18:30:00.000Z',
    );
  });

  it('is correct on both sides of a DST transition', () => {
    // 2026-03-08 starts in EST (-5); 2026-03-09 starts in EDT (-4).
    expect(
      startOfLocalDay('2026-03-08', 'America/New_York').toISOString(),
    ).toBe('2026-03-08T05:00:00.000Z');
    expect(
      startOfLocalDay('2026-03-09', 'America/New_York').toISOString(),
    ).toBe('2026-03-09T04:00:00.000Z');
  });

  it('returns the first instant that exists when local midnight is skipped', () => {
    // These zones jump 00:00 -> 01:00, so "start of day" is 01:00 local.
    for (const [zone, date] of [
      ['America/Santiago', '2026-09-06'],
      ['America/Havana', '2026-03-08'],
      ['Asia/Beirut', '2026-03-29'],
    ] as const) {
      const start = startOfLocalDay(date, zone);
      // Still resolves to the requested calendar day...
      expect(toLocalDate(start, zone)).toBe(date);
      // ...and one minute earlier belongs to the previous day.
      expect(toLocalDate(new Date(start.getTime() - 60_000), zone)).not.toBe(
        date,
      );
    }
  });
});

describe('localDayRange / localDayLengthMs', () => {
  it('is 24h on an ordinary day', () => {
    expect(localDayLengthMs('2026-06-15', 'America/New_York')).toBe(
      24 * HOUR_MS,
    );
  });

  it('is 23h on spring forward and 25h on fall back', () => {
    expect(localDayLengthMs('2026-03-08', 'America/New_York')).toBe(
      23 * HOUR_MS,
    );
    expect(localDayLengthMs('2026-11-01', 'America/New_York')).toBe(
      25 * HOUR_MS,
    );
    expect(localDayLengthMs('2026-03-29', 'Europe/London')).toBe(23 * HOUR_MS);
    expect(localDayLengthMs('2026-10-25', 'Europe/London')).toBe(25 * HOUR_MS);
  });

  it('handles 30-minute DST shifts', () => {
    // Lord Howe Island shifts by only 30 minutes.
    expect(localDayLengthMs('2026-10-04', 'Australia/Lord_Howe')).toBe(
      23.5 * HOUR_MS,
    );
    expect(localDayLengthMs('2026-04-05', 'Australia/Lord_Howe')).toBe(
      24.5 * HOUR_MS,
    );
  });

  it('produces a half-open range', () => {
    const { startMs, endMs } = localDayRange('2026-06-15', 'UTC');
    expect(toLocalDate(new Date(startMs), 'UTC')).toBe('2026-06-15');
    expect(toLocalDate(new Date(endMs - 1), 'UTC')).toBe('2026-06-15');
    // endMs itself is the next day — exclusive.
    expect(toLocalDate(new Date(endMs), 'UTC')).toBe('2026-06-16');
  });
});

describe('day boundaries tile the year exactly (no duplicate or missing days)', () => {
  // This is the core invariant: consecutive local days must be contiguous and
  // non-overlapping in instant-space, in every zone, including DST dates and
  // dates whose local midnight does not exist.
  const zones = [
    'UTC',
    'America/New_York',
    'Europe/London',
    'Australia/Lord_Howe', // 30-minute DST
    'America/Santiago', // midnight-skipping DST
    'Asia/Kathmandu', // +05:45
    'Pacific/Kiritimati', // +14
    'Pacific/Pago_Pago', // -11
  ];

  it.each(zones)('tiles 2026 contiguously in %s', zone => {
    const dates = enumerateLocalDates('2026-01-01', '2026-12-31');
    let previousEnd: number | null = null;

    for (const date of dates) {
      const { startMs, endMs } = localDayRange(date, zone);

      // The start of a day resolves back to that same day.
      expect(toLocalDate(new Date(startMs), zone)).toBe(date);
      // The last millisecond still belongs to that day.
      expect(toLocalDate(new Date(endMs - 1), zone)).toBe(date);
      // Days move forward and are plausibly sized.
      expect(endMs).toBeGreaterThan(startMs);
      expect(endMs - startMs).toBeGreaterThanOrEqual(22 * HOUR_MS);
      expect(endMs - startMs).toBeLessThanOrEqual(26 * HOUR_MS);
      // No gap and no overlap with the previous day.
      if (previousEnd !== null) {
        expect(startMs).toBe(previousEnd);
      }
      previousEnd = endMs;
    }
  });
});

describe('localDateRangeToInstants', () => {
  it('spans from the start of `from` to the end of `to`', () => {
    const { startMs, endMs } = localDateRangeToInstants(
      '2026-03-07',
      '2026-03-09',
      'America/New_York',
    );
    expect(new Date(startMs).toISOString()).toBe('2026-03-07T05:00:00.000Z');
    // 2026-03-10 00:00 EDT
    expect(new Date(endMs).toISOString()).toBe('2026-03-10T04:00:00.000Z');
    // Three days, one of which is 23h long.
    expect(endMs - startMs).toBe(71 * HOUR_MS);
  });

  it('rejects a reversed range', () => {
    expect(() =>
      localDateRangeToInstants('2026-03-09', '2026-03-07', 'UTC'),
    ).toThrow(RangeError);
  });
});

describe('utcOffsetMinutes', () => {
  it('reports fractional and extreme offsets', () => {
    const instant = new Date('2026-06-15T12:00:00Z');
    expect(utcOffsetMinutes(instant, 'UTC')).toBe(0);
    expect(utcOffsetMinutes(instant, 'Asia/Kathmandu')).toBe(345);
    expect(utcOffsetMinutes(instant, 'Asia/Kolkata')).toBe(330);
    expect(utcOffsetMinutes(instant, 'Pacific/Kiritimati')).toBe(840);
    expect(utcOffsetMinutes(instant, 'Pacific/Pago_Pago')).toBe(-660);
  });

  it('changes across a DST transition', () => {
    expect(
      utcOffsetMinutes(new Date('2026-03-08T06:00:00Z'), 'America/New_York'),
    ).toBe(-300); // EST
    expect(
      utcOffsetMinutes(new Date('2026-03-08T08:00:00Z'), 'America/New_York'),
    ).toBe(-240); // EDT
  });
});

/**
 * Device-zone path tests.
 *
 * In production DOPE resolves local days with plain `Date` getters (no `Intl`
 * timezone database), because the OS already tracks DST and travel. These
 * tests cover that path.
 *
 * They cannot set the zone per-test: Jest replaces `process.env` with a plain
 * object, so assigning TZ inside a test never reaches Node's V8 timezone
 * notification. Instead the suite runs in whatever zone Jest was started in
 * (jest.globalSetup.js defaults it to America/New_York) and asserts the device
 * path is EQUIVALENT to the explicitly-zoned path for that same zone. Since
 * the explicit path is exhaustively tested against real DST in
 * localDay.test.ts, equivalence proves the device path too.
 *
 * Cover more zones with:  TZ=Australia/Lord_Howe npm test
 *                         TZ=America/Santiago npm test
 */
import {
  addLocalDays,
  deviceTimeZone,
  enumerateLocalDates,
  localDayLengthMs,
  localDayRange,
  startOfLocalDay,
  toLocalDate,
  utcOffsetMinutes,
} from '../time/localDay';

const zone = deviceTimeZone();

/**
 * Does this zone observe DST? Compared at mid-winter vs mid-summer, which
 * catches both hemispheres. Fixed-offset zones (Asia/Kathmandu, +14 Kiritimati)
 * legitimately have 24h days all year, so DST-specific guards must not apply.
 */
const observesDst =
  utcOffsetMinutes(new Date('2026-01-15T12:00:00Z')) !==
  utcOffsetMinutes(new Date('2026-07-15T12:00:00Z'));

describe(`device-zone path (running in ${zone})`, () => {
  it('reports a usable IANA zone', () => {
    expect(typeof zone).toBe('string');
    expect(zone.length).toBeGreaterThan(0);
  });

  it('actually runs in the zone the harness requested', () => {
    // A guard on the harness: if TZ did not reach this worker, the equivalence
    // checks below would be vacuous. Compared by OFFSET, not name, because ICU
    // aliases some zones (Asia/Kathmandu resolves as Asia/Katmandu).
    const requested = process.env.TZ;
    if (!requested) {
      return;
    }
    const midsummer = new Date('2026-07-15T12:00:00Z');
    const midwinter = new Date('2026-01-15T12:00:00Z');
    expect(utcOffsetMinutes(midsummer)).toBe(
      utcOffsetMinutes(midsummer, requested),
    );
    expect(utcOffsetMinutes(midwinter)).toBe(
      utcOffsetMinutes(midwinter, requested),
    );
  });

  it('resolves instants to the same local day as the explicit path', () => {
    // Every 7 hours across a year: deliberately coprime with 24 so samples
    // land on every hour of the day, including DST transition windows.
    const start = Date.parse('2026-01-01T00:00:00Z');
    const end = Date.parse('2027-01-01T00:00:00Z');
    for (let ms = start; ms < end; ms += 7 * 3_600_000) {
      const instant = new Date(ms);
      expect(toLocalDate(instant)).toBe(toLocalDate(instant, zone));
    }
  });

  it('computes identical day boundaries, lengths and offsets as the explicit path', () => {
    for (const date of enumerateLocalDates('2026-01-01', '2026-12-31')) {
      expect(startOfLocalDay(date).getTime()).toBe(
        startOfLocalDay(date, zone).getTime(),
      );
      expect(localDayLengthMs(date)).toBe(localDayLengthMs(date, zone));
      expect(utcOffsetMinutes(startOfLocalDay(date))).toBe(
        utcOffsetMinutes(startOfLocalDay(date), zone),
      );
    }
  });

  it('tiles the year contiguously with no duplicate or missing days', () => {
    const dates = enumerateLocalDates('2026-01-01', '2026-12-31');
    let previousEnd: number | null = null;
    let sawNonStandardDay = false;

    for (const date of dates) {
      const { startMs, endMs } = localDayRange(date);
      expect(toLocalDate(new Date(startMs))).toBe(date);
      expect(toLocalDate(new Date(endMs - 1))).toBe(date);
      if (previousEnd !== null) {
        expect(startMs).toBe(previousEnd);
      }
      previousEnd = endMs;
      if (endMs - startMs !== 24 * 3_600_000) {
        sawNonStandardDay = true;
      }
    }

    // In a DST zone at least one day must not be 24h — this confirms the
    // assertions above actually exercised a transition rather than a uniform
    // year. Fixed-offset zones have no transition to find.
    expect(sawNonStandardDay).toBe(observesDst);
  });

  it('round-trips every day of the year through its own boundary', () => {
    for (const date of enumerateLocalDates('2026-01-01', '2026-12-31')) {
      const start = startOfLocalDay(date);
      expect(toLocalDate(start)).toBe(date);
      // One millisecond earlier is the previous calendar day.
      expect(toLocalDate(new Date(start.getTime() - 1))).toBe(
        addLocalDays(date, -1),
      );
    }
  });
});

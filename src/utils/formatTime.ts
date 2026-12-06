/**
 * Shared time-of-day formatting.
 *
 * 24-hour throughout: unambiguous, and it keeps routine windows aligned in a
 * column without an am/pm suffix changing the string width.
 */

/** Minutes from local midnight -> '21:40'. 1440 wraps to '00:00'. */
export function formatMinuteOfDay(minuteOfDay: number): string {
  const normalised = ((minuteOfDay % 1440) + 1440) % 1440;
  const hours = Math.floor(normalised / 60);
  const minutes = normalised % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(
    2,
    '0',
  )}`;
}

/** Epoch ms -> 'HH:MM' in the device's local zone. */
export function formatClockTime(ms: number): string {
  const at = new Date(ms);
  return `${String(at.getHours()).padStart(2, '0')}:${String(
    at.getMinutes(),
  ).padStart(2, '0')}`;
}

/** A routine window, e.g. '07:00 – 08:00'. */
export function formatTimeWindow(
  startMinute: number,
  endMinute: number,
): string {
  return `${formatMinuteOfDay(startMinute)} – ${formatMinuteOfDay(endMinute)}`;
}

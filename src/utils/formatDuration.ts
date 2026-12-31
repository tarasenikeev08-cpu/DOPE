/**
 * Shared duration formatting, so Home and Statistics agree.
 */
const MS_PER_MINUTE = 60_000;

/** 48 -> '48 min'; 60 -> '1h'; 95 -> '1h 35m' */
export function formatDurationMinutes(minutes: number): string {
  const whole = Math.max(0, Math.round(minutes));
  if (whole < 60) {
    return `${whole} min`;
  }
  const hours = Math.floor(whole / 60);
  const rest = whole % 60;
  return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
}

/** Same, from milliseconds. */
export function formatDurationMs(ms: number): string {
  return formatDurationMinutes(Math.round(ms / MS_PER_MINUTE));
}

/** A running clock: 724000 -> '12:04'; 3724000 -> '1:02:04'. */
export function formatElapsed(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  const pad = (value: number) => String(value).padStart(2, '0');
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return hours > 0
    ? `${hours}:${pad(minutes)}:${pad(seconds % 60)}`
    : `${minutes}:${pad(seconds % 60)}`;
}

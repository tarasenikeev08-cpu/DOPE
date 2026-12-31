/**
 * Shared local-date presentation.
 *
 * Formatting lives here rather than in a screen so Home and Journal cannot
 * drift apart on how a day is written.
 */
import { localDateWeekday, type LocalDate } from '../data/time/localDay';

const WEEKDAY_NAMES = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const;

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

/** '2026-06-15' -> 'Monday 15 June' */
export function formatLocalDateLabel(localDate: LocalDate): string {
  const [, month, day] = localDate.split('-');
  const weekday = WEEKDAY_NAMES[localDateWeekday(localDate)];
  return `${weekday} ${Number(day)} ${MONTH_NAMES[Number(month) - 1]}`;
}

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/** '2026-06-15' -> '15 Jun' — for chart axis ends, where space is tight. */
export function formatLocalDateShort(localDate: LocalDate): string {
  const [, month, day] = localDate.split('-');
  return `${Number(day)} ${MONTH_SHORT[Number(month) - 1]}`;
}

/** '2026-06-15' -> 'Mon 15 Jun' — for a screen's header. */
export function formatLocalDateBrief(localDate: LocalDate): string {
  const weekday = WEEKDAY_NAMES[localDateWeekday(localDate)].slice(0, 3);
  return `${weekday} ${formatLocalDateShort(localDate)}`;
}

/** '2026-06-15' -> 'M' — under a week of bars. */
export function formatWeekdayInitial(localDate: LocalDate): string {
  return WEEKDAY_NAMES[localDateWeekday(localDate)].charAt(0);
}

/**
 * What is left of today, in two short lines.
 *
 * Home, Routine and the widget all say it, so they take it from here and cannot
 * disagree about how many blocks are left or which is next.
 *
 * It describes the day and does not judge it. A block whose time has passed
 * without being ticked is "not marked": the app does not know that it was
 * missed.
 */
import type { RoutineBlock } from '../data/models';
import { formatMinuteOfDay } from './formatTime';

const NUMBER_WORDS = [
  'No',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
];

/** 2 -> 'Two'; 11 -> '11'. To open a sentence with. */
export function countWord(count: number): string {
  return NUMBER_WORDS[count] ?? String(count);
}

type TimedBlock = Pick<
  RoutineBlock,
  'id' | 'label' | 'startMinute' | 'endMinute'
>;

export type RoutineAhead = {
  /** Not marked, and not over yet. */
  left: number;
  /** The first of those. */
  next: TimedBlock | null;
  /** `next` has already started. */
  isOnNow: boolean;
  /** Over, and never marked. */
  unmarkedPast: number;
};

export function routineAhead(
  blocks: readonly TimedBlock[],
  /** Blocks with anything recorded today: done, skipped or missed. */
  markedIds: ReadonlySet<string>,
  nowMinute: number,
): RoutineAhead {
  const unmarked = blocks.filter(block => !markedIds.has(block.id));
  const ahead = unmarked
    .filter(block => block.endMinute > nowMinute)
    .sort((a, b) => a.startMinute - b.startMinute);
  const next = ahead[0] ?? null;
  return {
    left: ahead.length,
    next,
    isOnNow: next !== null && next.startMinute <= nowMinute,
    unmarkedPast: unmarked.length - ahead.length,
  };
}

/** One or two lines, most useful first. */
export type Nudge = readonly [string, string | null];

export type DayNudgeInput = {
  /** Has the user built a routine at all? */
  hasRoutine: boolean;
  /** Blocks scheduled for today. */
  scheduledToday: number;
  ahead: RoutineAhead;
  hasCheckIn: boolean;
  /** The score is still settling, or there is none yet. */
  isScoreSettling: boolean;
};

export function dayNudge(
  input: DayNudgeInput,
  /** For the widget, where a line is about 25 characters. */
  isBrief = false,
): Nudge {
  const { ahead } = input;
  const noun = isBrief ? 'block' : 'routine block';
  const blocks = (count: number) =>
    `${countWord(count)} ${noun}${count === 1 ? '' : 's'}`;
  const checkIn = input.hasCheckIn
    ? 'Check-in logged.'
    : 'No check-in yet today.';

  if (!input.hasRoutine) {
    return [
      'Set up your routine to begin.',
      input.isScoreSettling ? 'The arc fills as the week does.' : checkIn,
    ];
  }
  if (input.scheduledToday === 0) {
    return [isBrief ? 'No blocks today.' : 'No routine blocks today.', checkIn];
  }
  if (ahead.next) {
    return [
      `${blocks(ahead.left)} left today.`,
      ahead.isOnNow
        ? `${ahead.next.label} is on now.`
        : `${ahead.next.label} at ${formatMinuteOfDay(
            ahead.next.startMinute,
          )}.`,
    ];
  }
  if (ahead.unmarkedPast > 0) {
    return [`${blocks(ahead.unmarkedPast)} not marked.`, checkIn];
  }
  return [
    isBrief ? 'Nothing left today.' : 'Nothing left in your routine today.',
    checkIn,
  ];
}

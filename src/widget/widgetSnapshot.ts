/**
 * The payload the app hands to the home-screen widget.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * WHY A SNAPSHOT AND NOT THE DATABASE
 * ══════════════════════════════════════════════════════════════════════════
 * A widget extension gets a very small memory budget (tens of MB) and a few
 * seconds to render. Opening SQLite from a second process also means two
 * writers on one file, which is where cross-target database access gets
 * fragile. So the widget never sees the database: the app computes this tiny
 * record and writes it to the shared App Group container, and the widget only
 * reads it.
 *
 * KEEP IT SMALL AND EXPLICIT. Every field is a primitive or null, the shape is
 * mirrored by a Codable struct in Swift, and `version` is checked on read. A
 * widget cannot be updated independently of the app, but it CAN be left
 * running against a snapshot written by an older or newer build — after an app
 * update the system may render the old extension until it is reloaded — so the
 * reader has to be able to recognise a payload it does not understand and fall
 * back rather than guess.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * WHAT IS DELIBERATELY NOT IN HERE
 * ══════════════════════════════════════════════════════════════════════════
 * No journal text, no trigger tags, no notes, no session history. A home
 * screen is visible to anyone glancing at the phone, and none of that needs to
 * be there for the widget to do its job. The score with its range, which blocks
 * are done, the day's focus time and a short nudge are the whole payload.
 *
 * The nudge NAMES THE NEXT BLOCK, in the user's own words: "Deep work at
 * 14:00." That is the one piece of their text on the home screen. Only blocks
 * scheduled for today are in it, and nothing says whether one was missed.
 */
import type { RoutineBlock } from '../data/models';
import { dayNudge, routineAhead } from '../utils/dayNudge';
import { formatDurationMinutes } from '../utils/formatDuration';
import type { SettlingRange } from '../scoring/settling';

/** Bump when the shape changes. The Swift reader rejects anything else. */
export const WIDGET_SNAPSHOT_VERSION = 3;

export type WidgetRoutineProgress = {
  /** One per block scheduled today, in order: is it done? */
  done: boolean[];
};

/**
 * What is left of the day, from a given minute of it.
 *
 * The app may not run again today, and "Deep work at 14:00" is wrong at three.
 * So it writes down every version of the nudge the day has left, and the widget
 * shows the one for the time it is.
 */
export type WidgetNudge = {
  /** Minutes from local midnight. */
  fromMinute: number;
  line: string;
  detail: string | null;
};

export type WidgetSnapshot = {
  version: number;
  /** When the app wrote this, so the widget can judge staleness. */
  writtenAtMs: number;
  /** The LOCAL day the score belongs to — not the day it was written. */
  localDate: string;
  /** null when nothing has been computed yet. */
  score: number | null;
  /**
   * True while the score is still settling, by the same rule Home uses, so the
   * two never disagree. See scoring/settling.ts.
   */
  isProvisional: boolean;
  /**
   * The band a settling score could land in, from the engine's own warm-up
   * arithmetic. null once settled, and when both ends are the same number.
   */
  range: SettlingRange | null;
  /** null when no routine is scheduled for the day. */
  routine: WidgetRoutineProgress | null;
  /** Today's focus time, ready to show: "25 min", "1h 5m". */
  focusTime: string;
  /** In order, and never empty. Ready-made copy; the widget formats nothing. */
  nudges: WidgetNudge[];
};

export type WidgetSnapshotInputs = {
  localDate: string;
  score: number | null;
  isProvisional: boolean;
  range: SettlingRange | null;
  /** Scheduled for today, in the order Home shows them. */
  blocks: Pick<RoutineBlock, 'id' | 'label' | 'startMinute' | 'endMinute'>[];
  doneIds: ReadonlySet<string>;
  /** Anything recorded at all: done, skipped or missed. */
  markedIds: ReadonlySet<string>;
  /** Whether there are any blocks at all, on any day. */
  hasRoutine: boolean;
  hasJournalToday: boolean;
  focusMinutesToday: number;
  writtenAtMs: number;
  /** The same moment, in minutes from local midnight. */
  nowMinute: number;
};

/**
 * The nudge now, and each time it changes before midnight.
 *
 * It can only change when a block starts or ends. Copy lives in dayNudge.ts,
 * where Home gets it too, so the widget and the app cannot disagree.
 */
export function deriveNudges(inputs: WidgetSnapshotInputs): WidgetNudge[] {
  const { blocks, nowMinute } = inputs;
  const minutes = new Set([nowMinute]);
  for (const { startMinute, endMinute } of blocks) {
    for (const minute of [startMinute, endMinute]) {
      if (minute > nowMinute && minute < 24 * 60) {
        minutes.add(minute);
      }
    }
  }

  const nudges: WidgetNudge[] = [];
  for (const fromMinute of [...minutes].sort((a, b) => a - b)) {
    const [line, detail] = dayNudge(
      {
        hasRoutine: inputs.hasRoutine,
        scheduledToday: blocks.length,
        ahead: routineAhead(blocks, inputs.markedIds, fromMinute),
        hasCheckIn: inputs.hasJournalToday,
        isScoreSettling: inputs.score === null || inputs.isProvisional,
      },
      true,
    );
    const last = nudges[nudges.length - 1];
    if (!last || last.line !== line || last.detail !== detail) {
      nudges.push({ fromMinute, line, detail });
    }
  }
  return nudges;
}

/** Builds the payload. Pure, so the whole shape is testable. */
export function buildWidgetSnapshot(
  inputs: WidgetSnapshotInputs,
): WidgetSnapshot {
  const { range } = inputs;
  return {
    version: WIDGET_SNAPSHOT_VERSION,
    writtenAtMs: Math.trunc(inputs.writtenAtMs),
    localDate: inputs.localDate,
    score: inputs.score === null ? null : Math.round(inputs.score),
    isProvisional: inputs.isProvisional,
    range:
      inputs.isProvisional && range !== null && range.low < range.high
        ? { low: range.low, high: range.high }
        : null,
    routine:
      inputs.blocks.length > 0
        ? { done: inputs.blocks.map(({ id }) => inputs.doneIds.has(id)) }
        : null,
    focusTime: formatDurationMinutes(inputs.focusMinutesToday),
    nudges: deriveNudges(inputs),
  };
}

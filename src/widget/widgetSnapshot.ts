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
 * be there for the widget to do its job. The score with its range, the routine
 * count, the day's focus time and a short nudge are the whole payload.
 */
import { formatDurationMinutes } from '../utils/formatDuration';
import type { SettlingRange } from '../scoring/settling';

/** Bump when the shape changes. The Swift reader rejects anything else. */
export const WIDGET_SNAPSHOT_VERSION = 2;

export type WidgetRoutineProgress = {
  done: number;
  scheduled: number;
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
  /** One short line. Already localised copy; the widget does no formatting. */
  nudge: string;
};

export type WidgetSnapshotInputs = {
  localDate: string;
  score: number | null;
  isProvisional: boolean;
  range: SettlingRange | null;
  routineDone: number;
  routineScheduled: number;
  hasJournalToday: boolean;
  focusMinutesToday: number;
  writtenAtMs: number;
};

/**
 * The nudge, in priority order: the thing most worth doing next.
 *
 * Copy lives here rather than in Swift so it sits with the app's other copy,
 * is diffable, and can be tested without a simulator.
 */
export function deriveNudge(inputs: WidgetSnapshotInputs): string {
  const { routineDone, routineScheduled, hasJournalToday, focusMinutesToday } =
    inputs;

  const remaining = Math.max(0, routineScheduled - routineDone);

  if (routineScheduled === 0 && !hasJournalToday && focusMinutesToday === 0) {
    // Nothing configured and nothing done: the useful nudge is to set up.
    return 'Set up your routine to get started';
  }
  if (remaining > 0) {
    return remaining === 1
      ? '1 routine block left today'
      : `${remaining} routine blocks left today`;
  }
  if (routineScheduled > 0 && !hasJournalToday) {
    return 'Routine done — check in to finish the day';
  }
  if (!hasJournalToday) {
    return 'No check-in yet today';
  }
  if (routineScheduled > 0) {
    return 'Routine and check-in done';
  }
  return 'Checked in for today';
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
      inputs.routineScheduled > 0
        ? {
            done: Math.max(
              0,
              Math.min(inputs.routineDone, inputs.routineScheduled),
            ),
            scheduled: inputs.routineScheduled,
          }
        : null,
    focusTime: formatDurationMinutes(inputs.focusMinutesToday),
    nudge: deriveNudge(inputs),
  };
}

/**
 * Keeps stored Focus Scores up to date, cheaply.
 *
 * Every trigger funnels through here so that two of them firing at once cannot
 * race each other into the same SQLite rows: runs are serialised, and a
 * request arriving mid-run is coalesced into one follow-up rather than
 * queueing a run each.
 *
 * Two scopes, because the triggers have genuinely different needs:
 *
 *   today    One day. For an input that just changed — a check-in saved, a
 *            block ticked, a session ended. Six small queries.
 *   catchUp  Yesterday and today at minimum, and back as far as the day after
 *            the most recent stored score, capped at 14 days. For launch,
 *            foreground and day rollover.
 *
 * Why catchUp revisits yesterday: a score computed at lunchtime is a score
 * for an unfinished day. Whatever happened after it was written has to be
 * folded in once, and the next launch (or the midnight tick) is when that
 * happens.
 *
 * Why only once: past days are judged against the routine as it stands now, so
 * recomputing a finished day after the user edits their routine would change
 * its score for something they did not do that day. Once a day has been scored
 * after it ended it is final, unless one of its own inputs changed later (a
 * session that ran past midnight, a check-in saved for that date).
 *
 * Why it is capped: there is no history of routine configuration, so days
 * much older than the cap cannot be scored faithfully anyway (see
 * collectInputs.ts), and an unbounded backfill on launch would be the one
 * place this could get expensive.
 *
 * No React and no audio in this file: it is driven by FocusScoreSync.tsx,
 * which owns the triggers.
 */
import type { DataLayer } from '../data';
import {
  addLocalDays,
  compareLocalDates,
  startOfLocalDay,
} from '../data/time/localDay';
import type { LocalDate } from '../data/time/localDay';
import { publishWidgetSnapshot } from '../widget';
import { recomputeFocusScores, type RecomputeOutcome } from './recompute';

/** Furthest back a launch-time catch-up will go. */
export const CATCH_UP_MAX_DAYS = 14;

export type FocusScoreRefreshReason =
  | 'launch'
  | 'foreground'
  | 'rollover'
  | 'input';

export type RefreshScope = 'today' | 'catchUp';

export type FocusScoreRefreshState = {
  /** Increments whenever a run stored or removed anything. */
  changeCount: number;
  lastRunAtMs: number | null;
  lastReason: FocusScoreRefreshReason | null;
  /** Surfaced rather than swallowed, so a broken engine is visible. */
  lastError: Error | null;
  isRunning: boolean;
};

export type FocusScoreRefresher = {
  /** Fire-and-forget. Safe to call from an event handler. */
  request(reason: FocusScoreRefreshReason): void;
  /** Awaitable, for tests and for a caller that needs the result. */
  run(reason: FocusScoreRefreshReason): Promise<RecomputeOutcome | null>;
  /** Resolves once nothing is running or queued. */
  whenIdle(): Promise<void>;
  subscribe(listener: () => void): () => void;
  getState(): FocusScoreRefreshState;
};

function scopeOf(reason: FocusScoreRefreshReason): RefreshScope {
  return reason === 'input' ? 'today' : 'catchUp';
}

/** Whether a past day's stored score already accounts for the whole day. */
async function isFinal(data: DataLayer, day: LocalDate): Promise<boolean> {
  const stored = await data.focusScores.getByDate(day);
  if (!stored) {
    return false;
  }
  const dayEnd = startOfLocalDay(addLocalDays(day, 1), data.timeZone());
  if (stored.computedAtMs < dayEnd.getTime()) {
    return false;
  }

  const [entry, completions, sessions] = await Promise.all([
    data.journal.getByDate(day),
    data.routine.getCompletions(day),
    data.focusSessions.listByDate(day),
  ]);
  const lastInputMs = Math.max(
    entry?.updatedAtMs ?? 0,
    ...completions.map(completion => completion.updatedAtMs),
    ...sessions.map(session => session.endedAtMs ?? 0),
  );
  return lastInputMs <= stored.computedAtMs;
}

/**
 * The range a catch-up should cover: back to the latest stored score, or to
 * yesterday if that day is not final yet, never more than CATCH_UP_MAX_DAYS.
 */
export async function catchUpRange(
  data: DataLayer,
): Promise<{ from: LocalDate; to: LocalDate }> {
  const today = data.today();
  const earliest = addLocalDays(today, -(CATCH_UP_MAX_DAYS - 1));
  const yesterday = addLocalDays(today, -1);

  const latest = await data.focusScores.getLatest();
  // No score at all: a first launch, or data restored without scores.
  const start = latest ? latest.localDate : earliest;
  const from =
    compareLocalDates(start, yesterday) < 0
      ? (await isFinal(data, start))
        ? addLocalDays(start, 1)
        : start
      : (await isFinal(data, yesterday))
      ? today
      : yesterday;

  return {
    from: compareLocalDates(from, earliest) < 0 ? earliest : from,
    to: today,
  };
}

export function createFocusScoreRefresher(
  data: DataLayer,
): FocusScoreRefresher {
  const listeners = new Set<() => void>();
  let state: FocusScoreRefreshState = {
    changeCount: 0,
    lastRunAtMs: null,
    lastReason: null,
    lastError: null,
    isRunning: false,
  };

  /** A run already in flight, so requests can wait on it instead of racing. */
  let inFlight: Promise<RecomputeOutcome | null> | null = null;
  /** At most one follow-up, upgraded to the widest scope asked for. */
  let queuedScope: RefreshScope | null = null;
  let queuedReason: FocusScoreRefreshReason | null = null;

  function publish(next: Partial<FocusScoreRefreshState>) {
    state = { ...state, ...next };
    for (const listener of listeners) {
      listener();
    }
  }

  async function execute(
    reason: FocusScoreRefreshReason,
  ): Promise<RecomputeOutcome | null> {
    publish({ isRunning: true, lastReason: reason });
    try {
      const range =
        scopeOf(reason) === 'today'
          ? { from: data.today(), to: data.today() }
          : await catchUpRange(data);

      const outcome = await recomputeFocusScores(data, range);
      const changed = outcome.scored.length > 0 || outcome.cleared.length > 0;

      // The home-screen widget reads a snapshot rather than the database, so
      // this is where it gets refreshed: every trigger — launch, foreground,
      // day rollover, a saved input — already funnels through here. Written on
      // every run, not only on a change, because the nudge and the routine
      // count move independently of the score. It resolves to null and writes
      // nothing when there is no widget bridge in the build.
      await publishWidgetSnapshot(data);

      publish({
        isRunning: false,
        lastRunAtMs: Date.now(),
        lastError: null,
        changeCount: changed ? state.changeCount + 1 : state.changeCount,
      });
      return outcome;
    } catch (cause) {
      // A scoring failure must never take the app down: the screens fall back
      // to their empty states, and the error is readable here.
      publish({
        isRunning: false,
        lastRunAtMs: Date.now(),
        lastError: cause as Error,
      });
      return null;
    }
  }

  function run(
    reason: FocusScoreRefreshReason,
  ): Promise<RecomputeOutcome | null> {
    if (inFlight) {
      // Upgrade rather than enqueue: ten taps produce one follow-up run.
      if (queuedScope !== 'catchUp') {
        queuedScope = scopeOf(reason);
        queuedReason = reason;
      }
      // The in-flight drain loop will pick the follow-up up before it
      // settles, so awaiting it yields the outcome of the LAST run.
      return inFlight;
    }

    const drain = async (): Promise<RecomputeOutcome | null> => {
      let outcome = await execute(reason);
      while (queuedScope) {
        const nextReason = queuedReason ?? 'input';
        queuedScope = null;
        queuedReason = null;
        outcome = await execute(nextReason);
      }
      return outcome;
    };

    inFlight = drain().finally(() => {
      inFlight = null;
    });
    return inFlight;
  }

  return {
    request(reason) {
      // `run` resolves rather than rejecting, but the catch keeps this from
      // ever becoming an unhandled rejection if that changes.
      run(reason).catch(() => undefined);
    },
    run,
    async whenIdle() {
      while (inFlight) {
        await inFlight;
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getState: () => state,
  };
}

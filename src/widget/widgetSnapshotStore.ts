/**
 * Writing the snapshot out to the shared App Group container.
 *
 * The native side is a tiny module with one method. It is OPTIONAL by design:
 * on Android, in Jest, and in any build where the Xcode widget target has not
 * been added yet, `NativeModules.WidgetSnapshotBridge` is simply absent and
 * every call here becomes a no-op. A missing widget must never break the app
 * that feeds it, and the setup is manual, so "not wired up yet" is a state
 * this code has to live in rather than crash in.
 */
import { isSettling, settlingRange } from '../scoring/settling';
import { NativeModules, Platform } from 'react-native';
import type { DataLayer } from '../data';
import { localMinuteOfDay } from '../data/time/localDay';
import { buildWidgetSnapshot, type WidgetSnapshot } from './widgetSnapshot';

type WidgetSnapshotNativeModule = {
  /** Writes the JSON payload and asks WidgetKit to reload. */
  write(json: string): Promise<boolean>;
  /** Clears the payload, e.g. after "Delete my data". */
  clear(): Promise<boolean>;
};

function nativeModule(): WidgetSnapshotNativeModule | null {
  if (Platform.OS !== 'ios') {
    return null;
  }
  const candidate = (
    NativeModules as {
      WidgetSnapshotBridge?: Partial<WidgetSnapshotNativeModule>;
    }
  ).WidgetSnapshotBridge;

  return typeof candidate?.write === 'function' &&
    typeof candidate?.clear === 'function'
    ? (candidate as WidgetSnapshotNativeModule)
    : null;
}

/** True when this build can actually reach the widget container. */
export function isWidgetSupported(): boolean {
  return nativeModule() !== null;
}

/** Reads everything the snapshot needs, in one pass. */
export async function readWidgetSnapshotInputs(
  data: DataLayer,
): Promise<Parameters<typeof buildWidgetSnapshot>[0]> {
  const today = data.today();

  const [latest, blocks, allBlocks, completions, journalToday, focusToday] =
    await Promise.all([
      data.focusScores.getLatest(),
      // Weekday mask applied, so a weekday-only block is absent at the weekend.
      data.routine.listBlocksForDate(today),
      data.routine.listBlocks(),
      data.routine.getCompletions(today),
      data.journal.getByDate(today),
      data.focusSessions.totalMsForDate(today),
    ]);

  const now = data.nowMs();
  const idsWith = (isWanted: (status: string) => boolean) =>
    new Set(
      completions
        .filter(({ status }) => isWanted(status))
        .map(({ blockId }) => blockId),
    );

  // Only today's score goes on the widget. An older one is still written —
  // with its own localDate — so the widget can say WHICH day it is showing
  // rather than implying it is current.
  return {
    localDate: latest?.localDate ?? today,
    score: latest?.score ?? null,
    isProvisional: latest !== null && isSettling(latest),
    range: latest === null ? null : settlingRange(latest),
    blocks,
    doneIds: idsWith(status => status === 'done'),
    markedIds: idsWith(() => true),
    hasRoutine: allBlocks.length > 0,
    hasJournalToday: journalToday !== null,
    focusMinutesToday: Math.round(focusToday / 60_000),
    writtenAtMs: now,
    nowMinute: localMinuteOfDay(now, data.timeZone()),
  };
}

/**
 * Builds and publishes the snapshot. Returns what was written, or null when
 * this build has no widget bridge.
 *
 * Never throws: it is called from the scoring refresh path, and a widget that
 * cannot be written is not a reason to fail a recompute.
 */
export async function publishWidgetSnapshot(
  data: DataLayer,
): Promise<WidgetSnapshot | null> {
  const native = nativeModule();
  if (!native) {
    return null;
  }

  try {
    const snapshot = buildWidgetSnapshot(await readWidgetSnapshotInputs(data));
    await native.write(JSON.stringify(snapshot));
    return snapshot;
  } catch {
    return null;
  }
}

/**
 * Removes the snapshot. Called from "Delete my data": the widget holds a copy
 * of the score outside the database, so wiping the database alone would leave
 * it on the home screen.
 */
export async function clearWidgetSnapshot(): Promise<boolean> {
  const native = nativeModule();
  if (!native) {
    return false;
  }
  try {
    await native.clear();
    return true;
  } catch {
    return false;
  }
}

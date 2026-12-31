/**
 * @format
 *
 * The whole loop, through the real app: input written -> engine triggered at
 * launch -> score stored in SQLite -> Home renders it, top and bottom.
 *
 * This is the test that would have caught the engine never being called. It
 * renders App itself, not a screen in isolation, so the trigger wiring in
 * App.tsx is part of what is under test.
 */
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  initialWindowMetrics: {
    frame: { x: 0, y: 0, width: 390, height: 844 },
    insets: { top: 47, left: 0, right: 0, bottom: 34 },
  },
}));

import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import App from '../../app/App';
import {
  createTestDataLayer,
  type TestDataLayer,
} from '../../data/testing/createTestDataLayer';
import { EVERY_DAY } from '../../data/models';
import { isSettling } from '../settling';
import {
  addLocalDays,
  localDateWeekday,
  startOfLocalDay,
  todayLocal,
  type LocalDate,
} from '../../data/time/localDay';

type Instance = ReactTestRenderer.ReactTestInstance;

/**
 * The REAL local day, and the real device zone. Home and its trends resolve
 * "today" from the device (`todayLocal()`), exactly as production does, so a
 * harness pinned to a fictional date would store scores under a day the
 * screens never query — which is precisely the bug this test exists to catch.
 */
const TODAY: LocalDate = todayLocal();
const back = (days: number): LocalDate => addLocalDays(TODAY, -days);
const MINUTE = 60_000;
const HOUR = 3_600_000;

/** 10:00 local on a given day, which is inside that day in every zone. */
const atTenLocal = (date: LocalDate): number =>
  startOfLocalDay(date).getTime() + 10 * HOUR;

function flatten(children: unknown): string {
  if (
    children === null ||
    children === undefined ||
    typeof children === 'boolean'
  ) {
    return '';
  }
  if (Array.isArray(children)) {
    return children.map(flatten).join('');
  }
  if (typeof children === 'object' && 'props' in (children as object)) {
    return flatten(
      (children as { props?: { children?: unknown } }).props?.children,
    );
  }
  return String(children);
}

function textOf(root: Instance): string {
  return root
    .findAllByType(Text)
    .map(node => flatten((node.props as { children?: unknown }).children))
    .join(' | ');
}

/**
 * The hero's accessible label, which carries the score as a number.
 *
 * Matched on the exact hero wordings rather than a "Focus score" prefix, and
 * asserted unique: a prefix match also caught the sparkline nested inside the
 * hero, and taking the last match hid that rather than failing.
 */
function heroLabel(root: Instance): string {
  const matches = root.findAll(
    node => {
      const label = (node.props as { accessibilityLabel?: unknown })
        .accessibilityLabel;
      return (
        typeof label === 'string' &&
        (label === 'Focus score not calculated yet.' ||
          // The hero has two states now: a settled number, or a settling
          // range. Both start "Focus score" and name a value out of 100.
          /^Focus score (holding at \d+|settling, (between \d+ and \d+|\d+)) out of 100/.test(
            label,
          ))
      );
    },
    { deep: true },
  );

  const labels = new Set(
    matches.map(
      node => (node.props as { accessibilityLabel: string }).accessibilityLabel,
    ),
  );
  if (labels.size === 0) {
    throw new Error('no focus score hero found');
  }
  if (labels.size > 1) {
    throw new Error(`ambiguous hero labels: ${[...labels].join(' / ')}`);
  }
  return [...labels][0];
}

/**
 * The nearest pressable ancestor of the text `caption`. Used for the bottom
 * tab bar, whose buttons carry no accessibilityLabel of their own — so
 * querying by label would silently find nothing.
 */
function pressableByText(root: Instance, caption: string): Instance {
  const labels = root
    .findAllByType(Text)
    .filter(
      node =>
        flatten((node.props as { children?: unknown }).children).trim() ===
        caption,
    );

  for (const label of labels) {
    let node: Instance | null = label;
    while (node) {
      if (
        typeof (node.props as { onPress?: unknown })?.onPress === 'function'
      ) {
        return node;
      }
      node = node.parent;
    }
  }
  throw new Error(`no pressable around the text "${caption}"`);
}

function pressableByLabel(root: Instance, label: string): Instance {
  const matches = root.findAll(
    node =>
      node.props?.accessibilityLabel === label &&
      typeof node.props?.onPress === 'function',
    { deep: true },
  );
  if (matches.length === 0) {
    throw new Error(`no pressable labelled "${label}"`);
  }
  return matches[matches.length - 1];
}

/**
 * Finds a rating slider by its accessible label.
 *
 * Ratings are a continuous slider now, so there is no "Focus 5" button to
 * press. This drives the slider the way a VoiceOver user does — through its
 * increment action — which means the end-to-end test also proves the
 * accessible path works, not just the drag.
 */
function sliderByLabel(root: Instance, label: string): Instance {
  const matches = root.findAll(
    node =>
      node.props?.accessibilityRole === 'adjustable' &&
      node.props?.accessibilityLabel === label &&
      typeof node.props?.onAccessibilityAction === 'function',
    { deep: true },
  );
  if (matches.length === 0) {
    throw new Error(`no adjustable labelled "${label}"`);
  }
  return matches[matches.length - 1];
}

/** One increment per step. From unset, the first lands on 1. */
async function incrementTo(
  root: Instance,
  label: string,
  target: number,
): Promise<void> {
  for (let step = 0; step < target; step += 1) {
    const slider = sliderByLabel(root, label);
    await ReactTestRenderer.act(async () => {
      slider.props.onAccessibilityAction({
        nativeEvent: { actionName: 'increment' },
      });
    });
  }
}

describe('Focus Score, end to end through the app', () => {
  let harness: TestDataLayer;
  let tree: ReactTestRenderer.ReactTestRenderer;

  /** Past onboarding, so the app opens on Home. */
  async function completeOnboarding() {
    await harness.data.settings.completeOnboarding();
  }

  /**
   * Drains the microtask queue. The chain under test is long — effect, async
   * recompute over SQLite, publish, re-render, Home's re-read, setState — so a
   * couple of passes is not enough.
   */
  async function flush(passes = 25) {
    for (let pass = 0; pass < passes; pass += 1) {
      await ReactTestRenderer.act(async () => {});
    }
  }

  async function launch() {
    await ReactTestRenderer.act(() => {
      tree = ReactTestRenderer.create(<App dataLayer={harness.data} />);
    });
    await flush();
    return tree.root;
  }

  beforeEach(async () => {
    // Real clock, device zone: the same day resolution the screens use.
    harness = await createTestDataLayer({ at: new Date() });
  });

  afterEach(async () => {
    if (tree) {
      await ReactTestRenderer.act(() => {
        tree.unmount();
      });
    }
    await harness.dispose();
  });

  it('a fresh install shows the empty state, not a fabricated score', async () => {
    await completeOnboarding();
    const root = await launch();

    expect(heroLabel(root)).toBe('Focus score not calculated yet.');
    expect(textOf(root)).toContain('--');
    // And nothing was invented in the database either.
    expect(await harness.data.focusScores.getLatest()).toBeNull();
  });

  it('computes and shows a score after a few days of real input', async () => {
    await completeOnboarding();

    // A routine, created a fortnight ago so it applies to the whole window.
    harness.time.setNow(atTenLocal(back(14)));
    const blocks = [];
    for (const label of ['No phone before 9', 'Deep work']) {
      blocks.push(
        await harness.data.routine.saveBlock({
          label,
          kind: 'focus',
          startMinute: 8 * 60,
          endMinute: 10 * 60,
          daysOfWeek: EVERY_DAY,
        }),
      );
    }
    harness.time.setNow(new Date());

    // Five days of genuine use: routine kept, soundwaves played, check-ins.
    for (let day = 4; day >= 0; day -= 1) {
      const date = back(day);
      for (const block of blocks) {
        await harness.data.routine.setCompletion(block.id, 'done', {
          localDate: date,
        });
      }
      const startedAtMs = atTenLocal(date);
      const session = await harness.data.focusSessions.start({
        kind: 'soundwave',
        startedAtMs,
      });
      await harness.data.focusSessions.end(session.id, {
        endedAtMs: startedAtMs + 30 * MINUTE,
      });
      await harness.data.journal.upsert({
        localDate: date,
        mood: 4,
        focusRating: 4,
        urgeIntensity: 1,
      });
    }

    // Nothing has computed a score yet — the engine has never run.
    expect(await harness.data.focusScores.getLatest()).toBeNull();

    const root = await launch();

    // Launch triggered the catch-up, which stored real scores.
    const stored = await harness.data.focusScores.getSeries(back(4), TODAY);
    expect(stored.map(record => record.localDate)).toEqual([
      back(4),
      back(3),
      back(2),
      back(1),
      TODAY,
    ]);
    for (const record of stored) {
      expect(record.score).toBeGreaterThan(50);
      expect(record.breakdown.contributions?.length).toBe(5);
    }

    // And Home is showing it rather than the empty state.
    const todayScore = stored[stored.length - 1].score;
    // Settled or settling, the hero must be naming the stored score.
    expect(heroLabel(root)).toMatch(new RegExp(`\\b${todayScore}\\b`));
    expect(textOf(root)).toContain(String(todayScore));
    expect(heroLabel(root)).not.toBe('Focus score not calculated yet.');
  });

  it('shows the computed trend further down the same screen', async () => {
    // The Stats tab is gone: trends are the lower half of Home now, so this
    // needs no navigation at all — the content is already mounted.
    await completeOnboarding();

    for (let day = 6; day >= 0; day -= 1) {
      await harness.data.journal.upsert({
        localDate: back(day),
        focusRating: day % 2 === 0 ? 5 : 3,
        urgeIntensity: 1,
      });
    }

    const root = await launch();

    const text = textOf(root);
    expect(text).toContain('This week');
    expect(text).not.toContain('No scores');
    // Monday to today, settled days only: the same days, read back.
    const monday = addLocalDays(TODAY, -localDateWeekday(TODAY));
    const settled = (
      await harness.data.focusScores.getSeries(monday, TODAY)
    ).filter(record => !isSettling(record));
    expect(settled.length).toBeGreaterThan(0);
    const mean =
      settled.reduce((sum, record) => sum + record.score, 0) / settled.length;
    expect(text).toContain(`${Math.round(mean)} | Avg`);
  });

  it('no longer offers a Stats tab', async () => {
    await completeOnboarding();
    const root = await launch();

    expect(() => pressableByText(root, 'Stats')).toThrow();
    // The four that remain.
    for (const tab of ['Home', 'Routine', 'Sound', 'Journal']) {
      expect(() => pressableByText(root, tab)).not.toThrow();
    }
  });

  it('recomputes when a check-in is saved, without a relaunch', async () => {
    await completeOnboarding();
    // Enough history that the day is scorable and past warm-up noise.
    for (let day = 7; day >= 1; day -= 1) {
      await harness.data.journal.upsert({
        localDate: back(day),
        focusRating: 3,
        urgeIntensity: 2,
      });
    }

    const root = await launch();
    const before = await harness.data.focusScores.getByDate(TODAY);
    expect(before).toBeNull(); // nothing recorded today yet

    // Save today's check-in through the real screen.
    await ReactTestRenderer.act(async () => {
      pressableByText(root, 'Journal').props.onPress();
    });
    await flush();

    await incrementTo(root, 'Focus', 5);
    await ReactTestRenderer.act(async () => {
      pressableByLabel(root, 'Save check-in').props.onPress();
    });
    await flush();

    // The save triggered a recompute of today, with no relaunch.
    const after = await harness.data.focusScores.getByDate(TODAY);
    expect(after).not.toBeNull();
    expect(after!.breakdown.journalFocusRating).toBe(5);
  });
});

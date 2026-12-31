/**
 * End-to-end: Home UI -> repositories -> real SQLite (node:sqlite).
 *
 * The first block is the one that matters most: a fresh install has no score,
 * no routine and no journal, and must render cleanly rather than showing NaN,
 * a chart built from one point, or a completed routine that does not exist.
 */
import React from 'react';
import { StyleSheet, Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DataProvider } from '../../../data/DataProvider';
import {
  createTestDataLayer,
  type TestDataLayer,
} from '../../../data/testing/createTestDataLayer';
import { WEEKDAY_BITS } from '../../../data/models';
import { addLocalDays, toLocalDate } from '../../../data/time/localDay';
import { HomeScreen } from '../HomeScreen';

const Stack = createNativeStackNavigator();
const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

type Instance = ReactTestRenderer.ReactTestInstance;

const today = () => toLocalDate();
const daysAgo = (n: number) => addLocalDays(today(), -n);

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

/** What a screen reader gets for the arc, which carries the score. */
function heroLabel(root: Instance): string {
  const labels = new Set(
    root
      .findAll(node => typeof node.props?.accessibilityLabel === 'string')
      .map(node => node.props.accessibilityLabel as string)
      .filter(label => /^Focus score (not|holding|settling)/.test(label)),
  );
  expect(labels.size).toBe(1);
  return [...labels][0];
}

/** Each row's label and spoken value, in order: 'Routine. 1 of 2 done.' */
function rowLabels(root: Instance): string[] {
  return root
    .findAll(
      node =>
        typeof node.type === 'string' && node.props.testID === 'today-row',
    )
    .map(node => node.props.accessibilityLabel as string);
}

describe('HomeScreen (wired to the real persistence layer)', () => {
  let harness: TestDataLayer;
  let tree: ReactTestRenderer.ReactTestRenderer;

  async function mount() {
    await ReactTestRenderer.act(() => {
      tree = ReactTestRenderer.create(
        <DataProvider dataLayer={harness.data}>
          <SafeAreaProvider initialMetrics={METRICS}>
            <NavigationContainer>
              <Stack.Navigator>
                <Stack.Screen
                  name="Home"
                  component={HomeScreen}
                  options={{ headerShown: false }}
                />
              </Stack.Navigator>
            </NavigationContainer>
          </SafeAreaProvider>
        </DataProvider>,
      );
    });
    await ReactTestRenderer.act(async () => {});
    return tree.root;
  }

  beforeEach(async () => {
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

  describe('a brand-new install', () => {
    it('renders every element in a clean empty state', async () => {
      const root = await mount();
      const text = textOf(root);

      // Hero: no score, and it says so rather than showing a number.
      expect(text).toContain('--');
      expect(text).toContain('NO READING');
      expect(heroLabel(root)).toContain('not calculated yet');
      expect(rowLabels(root)).toEqual([
        'Routine. Not set up yet.',
        'Focus time. None yet today.',
        'Check-in. Not yet today.',
        // Truthfully not built, rather than "off".
        expect.stringContaining('Blocking. Not built yet.'),
      ]);
      expect(text).toContain('Set up your routine to begin.');
    });

    it('shows no NaN, undefined or null anywhere', async () => {
      const root = await mount();
      const text = textOf(root);
      expect(text).not.toContain('NaN');
      expect(text).not.toContain('undefined');
      expect(text).not.toContain('null');
    });

    it('draws no trend chart from nothing', async () => {
      const root = await mount();
      // Gaps are baseline ticks, so there is no bar at all.
      const bars = root.findAll(
        node =>
          node.props?.testID === 'trend-bar-fill' &&
          typeof node.props?.style === 'object',
        { deep: true },
      );
      expect(bars).toHaveLength(0);
    });
  });

  describe('focus score', () => {
    it('shows today’s score with no note, and an earlier one with its day', async () => {
      await harness.data.focusScores.save({ localDate: daysAgo(1), score: 61 });
      const yesterday = await mount();
      expect(textOf(yesterday)).toContain('From yesterday');
      expect(heroLabel(yesterday)).toBe(
        'Focus score holding at 61 out of 100. From yesterday.',
      );
      await ReactTestRenderer.act(() => tree.unmount());

      await harness.data.focusScores.save({ localDate: daysAgo(0), score: 74 });
      const root = await mount();
      expect(textOf(root)).not.toContain('From yesterday');
      expect(heroLabel(root)).toBe('Focus score holding at 74 out of 100.');
    });

    it('ignores scores older than the window', async () => {
      await harness.data.focusScores.save({
        localDate: daysAgo(40),
        score: 90,
      });
      expect(heroLabel(await mount())).toContain('not calculated yet');
    });
  });

  describe('the data rows', () => {
    it('are the four in the design, in order, each opening its screen', async () => {
      const root = await mount();
      const rows = root
        .findAll(
          node =>
            typeof node.type === 'string' &&
            /^Opens /.test(node.props.accessibilityHint ?? ''),
        )
        .map(node => node.props.accessibilityLabel.split('.')[0]);
      expect(rows).toEqual(['Routine', 'Focus time', 'Check-in', 'Blocking']);
    });
  });

  describe('routine progress', () => {
    it('reads today’s completion from the database', async () => {
      const morning = await harness.data.routine.saveBlock({
        label: 'Morning',
        kind: 'no_phone',
        startMinute: 7 * 60,
        endMinute: 8 * 60,
        sortOrder: 0,
      });
      await harness.data.routine.saveBlock({
        label: 'Deep work',
        kind: 'focus',
        startMinute: 10 * 60,
        endMinute: 12 * 60,
        sortOrder: 1,
      });
      await harness.data.routine.setCompletion(morning.id, 'done');

      expect(rowLabels(await mount())[0]).toBe('Routine. 1 of 2 done.');
    });

    it('counts a finished routine as finished', async () => {
      const block = await harness.data.routine.saveBlock({
        label: 'Morning',
        kind: 'no_phone',
        startMinute: 7 * 60,
        endMinute: 8 * 60,
      });
      await harness.data.routine.setCompletion(block.id, 'done');

      const root = await mount();
      expect(rowLabels(root)[0]).toBe('Routine. 1 of 1 done.');
      expect(textOf(root)).toContain('Nothing left in your routine today.');
    });

    it('excludes a block not scheduled for today', async () => {
      // Saturday only, so on any weekday there is nothing scheduled.
      await harness.data.routine.saveBlock({
        label: 'Weekend only',
        kind: 'custom',
        startMinute: 600,
        endMinute: 660,
        daysOfWeek: WEEKDAY_BITS.saturday,
      });

      const root = await mount();
      const isSaturday = new Date().getDay() === 6;
      // Not "not set up": there is a routine, just nothing in it today.
      expect(rowLabels(root)[0]).toBe(
        isSaturday
          ? 'Routine. 0 of 1 done.'
          : 'Routine. Nothing scheduled today.',
      );
      expect(textOf(root).includes('None today')).toBe(!isSaturday);
    });
  });

  describe('blocking status', () => {
    it('never claims to be active, even mid routine window', async () => {
      const now = new Date();
      // A block that definitely covers the current minute.
      await harness.data.routine.saveBlock({
        label: 'Right now',
        kind: 'focus',
        startMinute: Math.max(0, now.getHours() * 60 + now.getMinutes() - 30),
        endMinute: Math.min(1440, now.getHours() * 60 + now.getMinutes() + 30),
      });

      const text = textOf(await mount());
      expect(text).toContain('Not built yet');
      expect(text).not.toContain('Blocking active');
    });
  });

  describe('focus time and check-in', () => {
    it('acknowledges today’s check-in', async () => {
      await harness.data.journal.upsert({ mood: 4 });
      expect(rowLabels(await mount())[2]).toBe('Check-in. Logged.');
    });

    it('reports today’s listening time from real sessions', async () => {
      // From noon: a session belongs to the day it started, so 35 minutes from
      // the real "now" landed on yesterday when run late in the evening.
      harness.time.setNow(new Date().setHours(12, 0, 0, 0));
      const session = await harness.data.focusSessions.start({
        kind: 'soundwave',
      });
      harness.time.advanceMs(35 * 60_000);
      await harness.data.focusSessions.end(session.id);

      expect(rowLabels(await mount())[1]).toBe('Focus time. 35 min.');
    });

    it('ignores a session that is still running', async () => {
      await harness.data.focusSessions.start({ kind: 'soundwave' });
      expect(rowLabels(await mount())[1]).toBe('Focus time. None yet today.');
    });
  });

  it('uses exactly one flex spacer in the first pane (the one-flex-gap rule)', async () => {
    // Scoped to the pane, because that is where the rule now applies: below
    // the fold this week stacks on ordinary spacing and have no fixed height
    // to distribute. Counting flattened styles rather than matching the
    // serialised tree, which picked up unrelated views once Home grew.
    const root = await mount();
    const pane = root.findByProps({ testID: 'home-today-pane' });

    // A SPACER, not just any flex child: `flex: 1` is used all over the
    // place for layout inside cards and rows. The gap is the one view that
    // is empty and exists only to distribute leftover height, which is
    // exactly `{ flex: 1, minHeight }` with no children.
    const spacers = pane.findAll(
      node => {
        if (typeof node.type !== 'string') {
          return false;
        }
        const props = node.props as { style?: unknown; children?: unknown };
        const style = StyleSheet.flatten(props.style as never) as
          | { flex?: number; minHeight?: number }
          | undefined;
        const empty =
          props.children === undefined ||
          (Array.isArray(props.children) && props.children.length === 0);
        return (
          style?.flex === 1 && typeof style?.minHeight === 'number' && empty
        );
      },
      { deep: true },
    );

    expect(spacers).toHaveLength(1);
  });

  it('fills at least one screenful before this week begins', async () => {
    const root = await mount();
    const pane = root.findByProps({ testID: 'home-today-pane' });
    const style = StyleSheet.flatten(
      (pane.props as { style?: unknown }).style as never,
    ) as { minHeight?: number };

    // minHeight, not height: large Dynamic Type must be able to push it
    // taller and scroll rather than clip.
    expect(style.minHeight).toBeGreaterThan(0);
    expect(pane.props as { style?: unknown } as object).not.toHaveProperty(
      'height',
    );
  });

  it('shows this week below, on the same screen', async () => {
    const text = textOf(await mount());

    for (const label of [
      'This week',
      'Time reclaimed',
      'Top trigger',
      'Kept routine',
    ]) {
      expect(text).toContain(label);
    }
  });
});

/**
 * End-to-end: Home UI -> repositories -> real SQLite (node:sqlite).
 *
 * The first block is the one that matters most: a fresh install has no score,
 * no routine and no journal, and must render cleanly rather than showing NaN,
 * a chart built from one point, or a completed routine that does not exist.
 */
import React from 'react';
import { Text } from 'react-native';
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
      .filter(label => /^(No focus score|Focus score)/.test(label))
      // The chart's own summary, further down.
      .filter(label => !/^Focus score(,| chart)/.test(label)),
  );
  expect(labels.size).toBe(1);
  return [...labels][0];
}

/** Each tile's label and spoken value, in order: 'Routine. 1 of 2 done.' */
function tileLabels(root: Instance): string[] {
  return root
    .findAll(
      node =>
        typeof node.type === 'string' && node.props.testID === 'today-tile',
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
      expect(text).toContain('Calibrating · 0 of 4');
      expect(heroLabel(root)).toBe('No focus score yet.');
      expect(tileLabels(root)).toEqual([
        'Routine. Not set up yet.',
        'Focus time. None yet today. Start your first focus session.',
        'Check-in. Not yet today. Log today’s check-in.',
      ]);
      expect(text).toContain('Set up your routine to begin.');
    });

    it('asks for something instead of showing a zero', async () => {
      const text = textOf(await mount());
      expect(text).toContain('Start your first focus session\u00A0→');
      expect(text).toContain('Log today’s check-in\u00A0→');
      expect(text).not.toContain('0 min');
      expect(text).not.toContain('Not yet');
    });

    it('carries no scaffolding and no apology', async () => {
      const text = textOf(await mount());
      for (const gone of [
        'Not built',
        'Blocking',
        'days of data',
        'after about a week',
        'Trends',
        'This week',
        'Time reclaimed',
      ]) {
        expect(text).not.toContain(gone);
      }
    });

    it('shows no NaN, undefined or null anywhere', async () => {
      const root = await mount();
      const text = textOf(root);
      expect(text).not.toContain('NaN');
      expect(text).not.toContain('undefined');
      expect(text).not.toContain('null');
    });

    it('draws no trend chart from nothing, not even its gaps', async () => {
      const root = await mount();
      expect(root.findAllByProps({ testID: 'trend-slot' })).toHaveLength(0);
    });
  });

  describe('this week', () => {
    const slots = (root: Instance) =>
      root.findAll(
        node =>
          typeof node.type === 'string' && node.props.testID === 'trend-slot',
      );

    it('waits for two scored days, then shows all of it', async () => {
      await harness.data.focusScores.save({ localDate: daysAgo(0), score: 61 });
      const one = await mount();
      expect(textOf(one)).not.toContain('This week');
      expect(slots(one)).toHaveLength(0);
      await ReactTestRenderer.act(() => tree.unmount());

      await harness.data.focusScores.save({ localDate: daysAgo(1), score: 60 });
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

    it('does not count a day with nothing recorded on it', async () => {
      for (const day of [0, 1, 2]) {
        await harness.data.focusScores.save({
          localDate: daysAgo(day),
          score: 50,
          breakdown: { daysOfData: 0, warmUpFactor: 0, rawValue: 19 },
        });
      }
      const root = await mount();
      expect(heroLabel(root)).toBe('No focus score yet.');
      expect(textOf(root)).not.toContain('This week');
    });

    it('is where the arc leads, once it is there', async () => {
      const hint = (root: Instance) =>
        root.findByProps({ testID: 'focus-score' }).props.accessibilityHint;
      expect(hint(await mount())).toBeUndefined();
      await ReactTestRenderer.act(() => tree.unmount());
      for (const day of [0, 1]) {
        await harness.data.focusScores.save({
          localDate: daysAgo(day),
          score: 60,
        });
      }
      expect(hint(await mount())).toBe('Shows this week');
    });
  });

  describe('calibrating', () => {
    const pill = (root: Instance) =>
      root.findAll(
        node =>
          node.props.testID === 'calibration-pill' &&
          typeof node.props.onPress === 'function',
      )[0];
    const calibrating = (daysOfData: number) =>
      harness.data.focusScores.save({
        localDate: daysAgo(0),
        score: 57,
        breakdown: {
          daysOfData,
          warmUpFactor: daysOfData / 7,
          breadthFactor: 1,
          rawValue: 81,
        },
      });

    it('shows one number and a pill, never a range', async () => {
      await calibrating(2);
      const text = textOf(await mount());
      expect(text).toContain('57');
      expect(text).toContain('Calibrating · 2 of 4');
      expect(text).not.toMatch(/\d–\d/);
    });

    it('opens a sheet that explains it, and closes again', async () => {
      await calibrating(2);
      const root = await mount();
      expect(textOf(root)).not.toContain('first estimate');

      await ReactTestRenderer.act(() => pill(root).props.onPress());
      expect(textOf(root)).toContain('There are two so far.');
      expect(textOf(root)).toContain('first estimate');

      const close = root.findAll(
        node =>
          node.props.accessibilityLabel === 'Got it' &&
          typeof node.props.onPress === 'function',
      )[0];
      await ReactTestRenderer.act(() => close.props.onPress());
      expect(textOf(root)).not.toContain('first estimate');
    });

    it('has no pill from the fourth day on', async () => {
      await calibrating(4);
      const root = await mount();
      expect(pill(root)).toBeUndefined();
      expect(textOf(root)).toContain('HOLDING');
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
      expect(heroLabel(await mount())).toBe('No focus score yet.');
    });
  });

  describe('the tiles', () => {
    it('are in order, each opening its screen', async () => {
      const root = await mount();
      const rows = root
        .findAll(
          node =>
            typeof node.type === 'string' &&
            /^Opens /.test(node.props.accessibilityHint ?? ''),
        )
        .map(node => node.props.accessibilityLabel.split('.')[0]);
      expect(rows).toEqual(['Routine', 'Focus time', 'Check-in']);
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

      expect(tileLabels(await mount())[0]).toBe('Routine. 1 of 2 done.');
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
      expect(tileLabels(root)[0]).toBe('Routine. 1 of 1 done.');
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
      expect(tileLabels(root)[0]).toBe(
        isSaturday
          ? 'Routine. 0 of 1 done.'
          : 'Routine. Nothing scheduled today.',
      );
      expect(textOf(root).includes('None today')).toBe(!isSaturday);
    });
  });

  describe('blocking status', () => {
    it('is not mentioned while nothing can block, even mid routine window', async () => {
      const now = new Date();
      // A block that definitely covers the current minute.
      await harness.data.routine.saveBlock({
        label: 'Right now',
        kind: 'focus',
        startMinute: Math.max(0, now.getHours() * 60 + now.getMinutes() - 30),
        endMinute: Math.min(1440, now.getHours() * 60 + now.getMinutes() + 30),
      });

      expect(textOf(await mount())).not.toMatch(/block(ing|er)/i);
    });
  });

  describe('focus time and check-in', () => {
    it('acknowledges today’s check-in', async () => {
      await harness.data.journal.upsert({ mood: 4 });
      expect(tileLabels(await mount())[2]).toBe('Check-in. Logged.');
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

      expect(tileLabels(await mount())[1]).toBe('Focus time. 35 min.');
    });

    it('ignores a session that is still running', async () => {
      await harness.data.focusSessions.start({ kind: 'soundwave' });
      expect(tileLabels(await mount())[1]).toContain('None yet today');
    });
  });
});

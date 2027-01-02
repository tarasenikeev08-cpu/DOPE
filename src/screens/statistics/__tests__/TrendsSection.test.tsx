/**
 * End-to-end: Statistics UI -> repository SQL -> real SQLite (node:sqlite).
 *
 * Data is seeded through the repositories, around a fixed Wednesday.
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
import { TrendsSection } from '../TrendsSection';

const Stack = createNativeStackNavigator();
const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

type Instance = ReactTestRenderer.ReactTestInstance;

/**
 * A Wednesday at noon, so the calendar week always has Monday and Tuesday
 * behind it. Only the clock's date is faked: SQLite and React stay real.
 */
const NOW = new Date('2026-06-10T12:00:00').getTime();
const MONDAY = '2026-06-08';
const TUESDAY = '2026-06-09';
const WEDNESDAY = '2026-06-10';

function textOf(root: Instance): string {
  return root
    .findAllByType(Text)
    .map(node => {
      const { children } = node.props as { children?: unknown };
      if (children === undefined || children === null) {
        return '';
      }
      return Array.isArray(children) ? children.join('') : String(children);
    })
    .join(' | ');
}

describe('TrendsSection (wired to the real persistence layer)', () => {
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
                  name="Statistics"
                  component={TrendsSection}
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

  async function press(root: Instance, label: string) {
    const target = root.findAll(
      node =>
        node.props?.accessibilityLabel === label &&
        typeof node.props?.onPress === 'function',
      { deep: true },
    )[0];
    if (!target) {
      throw new Error(`No pressable labelled "${label}"`);
    }
    await ReactTestRenderer.act(async () => {
      target.props.onPress();
    });
    await ReactTestRenderer.act(async () => {});
  }

  beforeEach(async () => {
    jest.spyOn(Date, 'now').mockReturnValue(NOW);
    harness = await createTestDataLayer({ at: new Date(NOW) });
  });

  afterEach(async () => {
    if (tree) {
      await ReactTestRenderer.act(() => {
        tree.unmount();
      });
    }
    await harness.dispose();
    jest.restoreAllMocks();
  });

  /** Each fact card, read out: 'Top trigger. Stress.' */
  const facts = (root: Instance) =>
    root
      .findAll(
        node =>
          typeof node.type === 'string' && node.props.testID === 'fact-card',
      )
      .map(
        card =>
          card.findAll(
            node =>
              typeof node.type === 'string' && node.props.accessibilityLabel,
          )[0].props.accessibilityLabel as string,
      );
  const bars = (root: Instance) =>
    root.findAll(
      node =>
        typeof node.type === 'string' && node.props.testID === 'trend-bar-fill',
    );

  it('has no chart at all with nothing to put in it', async () => {
    const root = await mount();
    const text = textOf(root);

    expect(text).toContain('This week');
    expect(text).toContain('No scores');
    expect(text).toContain('—');
    expect(text).toContain('Nothing scored in this range yet.');
    expect(root.findAllByProps({ testID: 'trend-slot' })).toHaveLength(0);
    expect(facts(root)).toEqual([
      'Time reclaimed. 0 min of focus time, from 0 sessions.',
      'Top trigger. No check-ins yet.',
      'Kept routine. No routine yet.',
    ]);
  });

  it('charts the week it has, under its own days', async () => {
    await harness.data.focusScores.save({ localDate: MONDAY, score: 52 });
    await harness.data.focusScores.save({ localDate: WEDNESDAY, score: 74 });
    // Last week, which is what the line underneath compares with.
    await harness.data.focusScores.save({ localDate: '2026-06-02', score: 60 });
    await harness.data.focusScores.save({ localDate: '2026-06-03', score: 60 });

    const root = await mount();
    const text = textOf(root);

    expect(bars(root)).toHaveLength(2);
    expect(text).toContain('63 | Avg');
    expect(text).toContain('+3 vs last week');
    expect(text).toContain('M | T | W | T | F | S | S');
  });

  it('ranks triggers across the range, most frequent first', async () => {
    await harness.data.journal.upsert({
      localDate: MONDAY,
      urgeIntensity: 4,
      triggers: ['Stress', 'Tired'],
    });
    await harness.data.journal.upsert({
      localDate: TUESDAY,
      urgeIntensity: 2,
      triggers: ['Stress'],
    });
    await harness.data.journal.upsert({
      localDate: WEDNESDAY,
      urgeIntensity: 1,
      triggers: ['Stress', 'Boredom'],
    });

    const root = await mount();
    expect(facts(root)[1]).toBe('Top trigger. Stress.');
    // (4 + 2 + 1) / 3, 1 being none.
    expect(textOf(root)).toContain('From 3 check-ins · average urge 2.3');
  });

  it('separates "no check-ins" from "check-ins with no tags"', async () => {
    await harness.data.journal.upsert({ localDate: TUESDAY, mood: 3 });
    expect(facts(await mount())[1]).toBe('Top trigger. None tagged.');
  });

  it('sums focus time, and counts the days the routine was kept', async () => {
    const session = await harness.data.focusSessions.start({
      kind: 'soundwave',
    });
    harness.time.advanceMs(90 * 60_000);
    await harness.data.focusSessions.end(session.id);
    harness.time.setNow(new Date('2026-06-01T09:00:00').getTime());
    const block = await harness.data.routine.saveBlock({
      label: 'Morning',
      kind: 'no_phone',
      startMinute: 420,
      endMinute: 480,
    });
    harness.time.setNow(NOW);
    for (const localDate of [MONDAY, WEDNESDAY]) {
      await harness.data.routine.setCompletion(block.id, 'done', { localDate });
    }

    const root = await mount();
    expect(facts(root)[0]).toBe(
      'Time reclaimed. 1h 30m of focus time, from 1 session.',
    );
    expect(facts(root)[2]).toBe('Kept routine. Every block done on 2 days.');
  });

  describe('range controls', () => {
    it('re-queries the database when the range changes', async () => {
      await harness.data.focusScores.save({ localDate: TUESDAY, score: 60 });
      await harness.data.focusScores.save({
        localDate: '2026-05-21',
        score: 40,
      });

      const root = await mount();
      expect(textOf(root)).toContain('From 1 scored day');
      // One bar and six gaps is not a chart.
      expect(bars(root)).toHaveLength(0);

      await press(root, 'Last 30 days');
      expect(textOf(root)).toContain('50 | Avg');
      expect(textOf(root)).toContain('From 2 scored days');
      expect(bars(root)).toHaveLength(2);
    });

    it('marks exactly one range selected for assistive technology', async () => {
      const root = await mount();
      const options = root.findAll(
        node =>
          typeof node.type === 'string' &&
          node.props.accessibilityRole === 'radio',
      );
      expect(options.map(node => node.props.accessibilityLabel)).toEqual([
        'This week',
        'Last 30 days',
        'Last 90 days',
      ]);
      expect(
        options.map(node => node.props.accessibilityState.selected),
      ).toEqual([true, false, false]);
    });
  });
});

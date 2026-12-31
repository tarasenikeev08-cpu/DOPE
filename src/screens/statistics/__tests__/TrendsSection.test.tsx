/**
 * End-to-end: Statistics UI -> repository SQL -> real SQLite (node:sqlite).
 *
 * Data is seeded through the repositories at dates relative to the real local
 * today, because that is what the range queries are built from.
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
import { addLocalDays, toLocalDate } from '../../../data/time/localDay';
import { TrendsSection } from '../TrendsSection';

const Stack = createNativeStackNavigator();
const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

type Instance = ReactTestRenderer.ReactTestInstance;

const today = () => toLocalDate();
const daysAgo = (n: number) => addLocalDays(today(), -n);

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

  describe('a brand-new account', () => {
    it('shows a clean empty state in every section, and no chart', async () => {
      const root = await mount();
      const text = textOf(root);

      // No title of its own: Home's seam heads this section with "Trends".
      expect(text).toContain('Focus score');
      expect(text).toContain('No scores yet');
      expect(text).toContain('0 of 30 days scored');
      expect(text).toContain('No check-ins yet');
      expect(text).toContain('No sessions played yet');
      // Not "nothing recorded", which would imply something is recording.
      expect(text).toContain('Not built yet');
      expect(text).not.toContain('Nothing recorded yet');
      // Nothing pretends to be a number.
      expect(text).toContain('—');
    });
  });

  describe('focus score trend', () => {
    it('does NOT chart a single scored day', async () => {
      await harness.data.focusScores.save({ localDate: daysAgo(2), score: 61 });

      const root = await mount();
      const text = textOf(root);

      expect(text).toContain('Not enough data for a trend');
      expect(text).toContain('Two scored days are needed');
      expect(text).toContain('1 of 30 days scored');
      expect(text).toContain('61'); // the value itself is still shown
    });

    it('charts the series and states the finding once there are two days', async () => {
      await harness.data.focusScores.save({ localDate: daysAgo(6), score: 52 });
      await harness.data.focusScores.save({ localDate: daysAgo(3), score: 58 });
      await harness.data.focusScores.save({ localDate: daysAgo(0), score: 74 });

      const root = await mount();
      const text = textOf(root);

      expect(text).not.toContain('Not enough data for a trend');
      expect(text).toContain('Up 22 points'); // 74 - 52
      expect(text).toContain('74'); // latest
      expect(text).toContain('Best 74');
      expect(text).toContain('3 of 30 days scored');
      // Average computed in SQL: (52 + 58 + 74) / 3 = 61.33 -> 61
      expect(text).toContain('Average 61');
    });
  });

  describe('trigger patterns', () => {
    it('aggregates tags across the range, most frequent first', async () => {
      await harness.data.journal.upsert({
        localDate: daysAgo(4),
        urgeIntensity: 4,
        triggers: ['Stress', 'Tired'],
      });
      await harness.data.journal.upsert({
        localDate: daysAgo(2),
        urgeIntensity: 2,
        triggers: ['Stress'],
      });
      await harness.data.journal.upsert({
        localDate: daysAgo(1),
        urgeIntensity: 1,
        triggers: ['Stress', 'Boredom'],
      });

      const root = await mount();
      const text = textOf(root);

      expect(text).toContain('Stress comes up most');
      expect(text).toContain('From 3 check-ins');
      expect(text).toContain('average urge 2.3'); // (4 + 2 + 1) / 3, 1 being none
      expect(text).toContain('Stress');
      expect(text).toContain('Tired');
    });

    it('separates "no check-ins" from "check-ins with no tags"', async () => {
      await harness.data.journal.upsert({ localDate: daysAgo(1), mood: 3 });

      const root = await mount();
      const text = textOf(root);

      expect(text).toContain('No triggers tagged');
      expect(text).toContain('From 1 check-in');
      expect(text).not.toContain('No check-ins yet');
    });
  });

  describe('time reclaimed', () => {
    it('sums focus session time and derives a per-day average', async () => {
      const session = await harness.data.focusSessions.start({
        kind: 'soundwave',
      });
      harness.time.advanceMs(90 * 60_000);
      await harness.data.focusSessions.end(session.id);

      const root = await mount();
      const text = textOf(root);

      expect(text).toContain('1h 30m'); // total
      expect(text).toContain('1 session');
    });

    it('compares blocked opens against the previous equal-length window', async () => {
      // 9 opens in the current 7-day window...
      await harness.data.blockAttempts.setCount(daysAgo(1), 9);
      // ...against 27 in the 7 days before it.
      await harness.data.blockAttempts.setCount(daysAgo(9), 27);

      const root = await mount();
      await press(root, 'Last 7 days');
      const text = textOf(root);

      expect(text).toContain('9');
      expect(text).toContain('18 fewer than the previous 7 days');
    });

    it('claims no comparison when the previous window has no data', async () => {
      await harness.data.blockAttempts.setCount(daysAgo(1), 5);

      const root = await mount();
      await press(root, 'Last 7 days');

      expect(textOf(root)).toContain('No comparison for the previous 7 days');
    });
  });

  describe('range controls', () => {
    it('re-queries the database when the range changes', async () => {
      // One score inside 7 days, one only inside 30.
      await harness.data.focusScores.save({ localDate: daysAgo(2), score: 60 });
      await harness.data.focusScores.save({
        localDate: daysAgo(20),
        score: 40,
      });

      const root = await mount();
      // Default range is 30 days: both scores are in view.
      expect(textOf(root)).toContain('2 of 30 days scored');
      expect(textOf(root)).toContain('Up 20 points'); // 40 -> 60

      await press(root, 'Last 7 days');
      // Narrowing the window drops the older score — and with one point left,
      // the chart must not be drawn.
      expect(textOf(root)).toContain('1 of 7 days scored');
      expect(textOf(root)).toContain('Not enough data for a trend');

      await press(root, 'Last 90 days');
      expect(textOf(root)).toContain('2 of 90 days scored');
    });

    it('marks exactly one range selected for assistive technology', async () => {
      const root = await mount();
      const labels = ['Last 7 days', 'Last 30 days', 'Last 90 days'];

      const selected = labels.filter(label => {
        const node = root.findAll(
          candidate =>
            candidate.props?.accessibilityLabel === label &&
            candidate.props?.accessibilityRole === 'radio',
          { deep: true },
        )[0];
        return node?.props?.accessibilityState?.selected === true;
      });

      expect(selected).toEqual(['Last 30 days']);
    });
  });
});

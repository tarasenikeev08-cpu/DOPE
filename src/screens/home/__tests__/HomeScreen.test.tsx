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

/**
 * The hero's accessible label, which carries the score as a number.
 *
 * Matched on the exact hero wordings rather than a "Focus score" prefix: the
 * sparkline inside it and the trends card below are both labelled too.
 */
function heroLabel(root: Instance): string {
  const matches = root.findAll(
    node => {
      const label = (node.props as { accessibilityLabel?: unknown })
        .accessibilityLabel;
      return (
        typeof label === 'string' &&
        (label === 'Focus score not calculated yet' ||
          /^Focus score \d+ out of 100/.test(label))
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
      expect(text).toContain('Focus score');
      expect(text).toContain('--');
      expect(text).toContain('No score yet');
      // Routine: not "complete", not "0 / 0".
      expect(text).toContain('No routine yet');
      expect(text).not.toContain('Routine complete');
      expect(text).not.toContain('0 of 0');
      // Blocking: truthfully not set up.
      expect(text).toContain('Not built yet');
      // Quick entries.
      expect(text).toContain('Not checked in');
      expect(text).toContain('Nothing played yet');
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
      // Gaps render as hairline ticks, so no bar carries a real height.
      //
      // Scoped by testID rather than by sweeping the whole tree for a
      // percentage height: the grain/fall-off overlay sets one too, and it is
      // not a chart bar. Same mistake the one-flex-gap test made before it was
      // rescoped to the pane.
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
    it('shows a single score without inventing a trend', async () => {
      await harness.data.focusScores.save({ localDate: daysAgo(1), score: 61 });

      const text = textOf(await mount());
      expect(text).toContain('61');
      expect(text).toContain('One day scored');
      expect(text).not.toContain('vs yesterday');
    });

    it('shows the latest score and its change once there are two', async () => {
      await harness.data.focusScores.save({ localDate: daysAgo(1), score: 70 });
      await harness.data.focusScores.save({ localDate: daysAgo(0), score: 74 });

      const text = textOf(await mount());
      expect(text).toContain('74');
      expect(text).toContain('Focus index · of 100');
      expect(text).toContain('vs yesterday');
      expect(text).toContain('Focus index · of 100');
    });

    it('says "vs previous" when the previous score is not yesterday', async () => {
      await harness.data.focusScores.save({ localDate: daysAgo(9), score: 50 });
      await harness.data.focusScores.save({ localDate: daysAgo(0), score: 62 });

      const text = textOf(await mount());
      expect(text).toContain('vs previous');
      expect(text).not.toContain('vs yesterday');
    });

    it('ignores scores older than the window', async () => {
      await harness.data.focusScores.save({
        localDate: daysAgo(40),
        score: 90,
      });

      const root = await mount();
      expect(textOf(root)).toContain('No score yet');
      // Asserted on the hero specifically: a bare "not 90" now trips on the
      // trends range selector's "90 days" button, which is unrelated.
      expect(heroLabel(root)).toBe('Focus score not calculated yet');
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

      const text = textOf(await mount());
      expect(text).toContain('1 of 2');
      expect(text).not.toContain('No routine yet');
    });

    it('says the routine is complete only when it actually is', async () => {
      const block = await harness.data.routine.saveBlock({
        label: 'Morning',
        kind: 'no_phone',
        startMinute: 7 * 60,
        endMinute: 8 * 60,
      });
      await harness.data.routine.setCompletion(block.id, 'done');

      const text = textOf(await mount());
      expect(text).toContain('1 of 1');
      expect(text).toContain('Routine complete');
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

      const text = textOf(await mount());
      if (new Date().getDay() !== 6) {
        expect(text).toContain('No routine yet');
        expect(text).not.toContain('Weekend only');
      } else {
        expect(text).toContain('0 of 1');
      }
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

  describe('quick entries', () => {
    it('acknowledges today’s check-in', async () => {
      await harness.data.journal.upsert({ mood: 4 });
      const text = textOf(await mount());
      expect(text).toContain('Checked in');
      expect(text).not.toContain('Not checked in');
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

      expect(textOf(await mount())).toContain('35 min today');
    });

    it('ignores a session that is still running', async () => {
      await harness.data.focusSessions.start({ kind: 'soundwave' });
      expect(textOf(await mount())).toContain('Nothing played yet');
    });
  });

  it('uses exactly one flex spacer in the first pane (the one-flex-gap rule)', async () => {
    // Scoped to the pane, because that is where the rule now applies: below
    // the fold the trends stack on ordinary spacing and have no fixed height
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

  it('fills at least one screenful before the trends begin', async () => {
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

  it('shows the trends section below, on the same screen', async () => {
    const text = textOf(await mount());

    expect(text).toContain('Trends');
    expect(text).toContain('How the last weeks have gone.');
    // The full trends content, not a cut-down version.
    expect(text).toContain('Triggers');
    expect(text).toContain('Focus time');
  });
});

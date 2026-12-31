/**
 * The suggestion surface, through the real Journal screen.
 *
 * This is where the rotation rules are proved against the UI rather than in
 * isolation: dismissing really does remove an item for good, and a running
 * commitment really does stop a second one being offered.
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
import { addLocalDays } from '../../../data/time/localDay';
import { JournalScreen } from '../../journal/JournalScreen';

const Stack = createNativeStackNavigator();
const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

type Instance = ReactTestRenderer.ReactTestInstance;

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

describe('practices on the Journal screen', () => {
  let harness: TestDataLayer;
  let tree: ReactTestRenderer.ReactTestRenderer;

  async function mount() {
    await ReactTestRenderer.act(async () => {
      tree = ReactTestRenderer.create(
        <SafeAreaProvider initialMetrics={METRICS}>
          <DataProvider dataLayer={harness.data}>
            <NavigationContainer>
              <Stack.Navigator>
                <Stack.Screen name="Journal" component={JournalScreen} />
              </Stack.Navigator>
            </NavigationContainer>
          </DataProvider>
        </SafeAreaProvider>,
      );
    });
    for (let pass = 0; pass < 8; pass += 1) {
      await ReactTestRenderer.act(async () => {});
    }
    return tree.root;
  }

  function findAll(root: Instance, label: string): Instance[] {
    return root.findAll(
      node =>
        node.props?.accessibilityLabel === label &&
        typeof node.props?.onPress === 'function',
      { deep: true },
    );
  }

  /**
   * Drives a rating slider through its accessibility actions.
   *
   * Ratings are a continuous slider, so there is no "Focus 4" button. This is
   * the screen-reader path, which is the only one available without a real
   * gesture — and the one that has to keep working for anyone who cannot drag.
   */
  async function setRating(root: Instance, label: string, target: number) {
    for (let step = 0; step < target; step += 1) {
      const slider = root.findAll(
        node =>
          node.props?.accessibilityRole === 'adjustable' &&
          node.props?.accessibilityLabel === label,
        { deep: true },
      )[0];
      if (!slider) {
        throw new Error(`No adjustable labelled "${label}"`);
      }
      await ReactTestRenderer.act(async () => {
        slider.props.onAccessibilityAction({
          nativeEvent: { actionName: 'increment' },
        });
      });
    }
  }

  async function press(root: Instance, label: string) {
    const matches = findAll(root, label);
    if (matches.length === 0) {
      throw new Error(`No pressable labelled "${label}"`);
    }
    await ReactTestRenderer.act(async () => {
      matches[matches.length - 1].props.onPress();
    });
    for (let pass = 0; pass < 6; pass += 1) {
      await ReactTestRenderer.act(async () => {});
    }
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

  it('offers a two-minute practice to a brand-new user', async () => {
    const root = await mount();
    const text = textOf(root);

    expect(text).toContain('Practices');
    expect(text).toContain('Worth trying');
    expect(text).toContain('A litre of water on waking');
    expect(text).toContain('2 minutes');
  });

  it('never opens with a multi-day commitment', async () => {
    const text = textOf(await mount());
    expect(text).not.toContain('Multi-day');
  });

  it('adopts the suggestion, which then appears as something to log', async () => {
    const root = await mount();
    await press(root, 'Adopt A litre of water on waking');

    const adoptions = await harness.data.activities.listAdoptions();
    expect(adoptions).toHaveLength(1);
    expect(adoptions[0].activityId).toBe('water_on_waking');

    // It has moved from "worth trying" to today's log.
    const text = textOf(root);
    expect(
      findAll(root, 'A litre of water on waking, Kept').filter(
        node => node.props.accessibilityRole === 'radio',
      ).length,
    ).toBeGreaterThan(0);
    expect(text).toContain('A litre of water on waking');
  });

  it('logs a day as kept, and lets a mis-tap be undone', async () => {
    const root = await mount();
    await press(root, 'Adopt A litre of water on waking');
    await press(root, 'A litre of water on waking, Kept');

    const today = harness.data.today();
    expect(
      (await harness.data.activities.getLogsForDate(today)).map(l => l.status),
    ).toEqual(['kept']);

    // Tapping the chosen option again clears it back to NOT RECORDED, which
    // is not the same as 'missed'.
    await press(root, 'A litre of water on waking, Kept');
    expect(await harness.data.activities.getLogsForDate(today)).toEqual([]);
  });

  it('records a missed day distinctly from an unrecorded one', async () => {
    const root = await mount();
    await press(root, 'Adopt A litre of water on waking');
    await press(root, 'A litre of water on waking, Missed');

    const logs = await harness.data.activities.getLogsForDate(
      harness.data.today(),
    );
    expect(logs.map(log => log.status)).toEqual(['missed']);
  });

  it('never offers a dismissed practice again', async () => {
    const root = await mount();
    await press(root, 'Dismiss A litre of water on waking');

    expect(await harness.data.activities.listDismissedIds()).toEqual([
      'water_on_waking',
    ]);

    // Something else is offered, and never the dismissed one — including
    // after a remount, which is the case a session-only filter would miss.
    expect(textOf(root)).not.toContain('A litre of water on waking');

    await ReactTestRenderer.act(() => {
      tree.unmount();
    });
    const second = await mount();
    expect(textOf(second)).not.toContain('A litre of water on waking');
  });

  it('varies the tier rather than offering five small habits running', async () => {
    const root = await mount();
    await press(root, 'Adopt A litre of water on waking');

    // A two-minute practice is running, so the next offer may still be
    // high-effort — but it must not be another two-minute one.
    expect(textOf(root)).toContain('One day');
  });

  it('offers no SECOND commitment while one runs, but still a small habit', async () => {
    const root = await mount();
    await press(root, 'Adopt A litre of water on waking');
    await press(root, 'Adopt A 20-minute walk, unplugged');

    // Rule 3 bars a second high-effort item, not everything: a two-minute
    // habit alongside a day-long commitment is the point of the tiers.
    const text = textOf(root);
    expect(text).toContain('Also worth trying');
    expect(text).toContain('2 minutes');
    expect(text).not.toContain('One day | A');
    expect(findAll(root, 'Adopt A 20-minute walk, unplugged')).toEqual([]);
  });

  it('explains the silence when a commitment leaves nothing offerable', async () => {
    // Every small habit already seen, so the running commitment is the only
    // thing standing between the user and a suggestion.
    for (const id of [
      'water_on_waking',
      'daylight_before_screen',
      'one_thing_on_paper',
      'phone_face_down_meal',
      'twenty_breaths',
    ]) {
      await harness.data.activities.dismiss(id);
    }
    await harness.data.activities.adopt({
      activityId: 'walk_unplugged',
      tier: 'one_day',
    });

    const text = textOf(await mount());
    expect(text).toContain('finish this one first');
    expect(text).not.toContain('Worth trying');
  });

  it('says one multi-day at a time when that is the reason', async () => {
    const today = harness.data.today();
    for (const id of [
      'water_on_waking',
      'daylight_before_screen',
      'one_thing_on_paper',
      'phone_face_down_meal',
      'twenty_breaths',
    ]) {
      await harness.data.activities.dismiss(id);
    }
    await harness.data.activities.adopt({
      activityId: 'three_days_no_social',
      tier: 'multi_day',
      endsOn: addLocalDays(today, 2),
    });

    expect(textOf(await mount())).toContain('one at a time');
  });

  it('shows multi-day progress as a span, not a tick', async () => {
    const today = harness.data.today();
    const adoption = await harness.data.activities.adopt({
      activityId: 'three_days_water_only',
      tier: 'multi_day',
      startedOn: addLocalDays(today, -1),
      endsOn: addLocalDays(today, 1),
    });
    await harness.data.activities.logDay(adoption.id, 'kept', {
      localDate: addLocalDays(today, -1),
    });

    const root = await mount();
    expect(textOf(root)).toContain('Day 2 of 3 · 1 kept');
  });

  it('drops a finished span off the log without being asked', async () => {
    const today = harness.data.today();
    await harness.data.activities.adopt({
      activityId: 'five_days_walking',
      tier: 'multi_day',
      startedOn: addLocalDays(today, -9),
      endsOn: addLocalDays(today, -5),
    });

    const root = await mount();

    expect(textOf(root)).not.toContain('Day ');
    const [adoption] = await harness.data.activities.listAdoptions();
    expect(adoption.status).toBe('completed');
  });

  it('still saves a check-in with practices on screen', async () => {
    const root = await mount();
    await press(root, 'Adopt A litre of water on waking');
    await setRating(root, 'Focus', 4);
    await press(root, 'Save check-in');

    expect((await harness.data.journal.getToday())?.focusRating).toBe(4);
  });
});

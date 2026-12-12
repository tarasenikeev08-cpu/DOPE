/**
 * End-to-end: library UI -> activityRepository -> real SQLite.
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
import { ACTIVITY_LIBRARY, findActivity } from '../../../activities';
import { ActivityLibraryScreen } from '../ActivityLibraryScreen';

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

describe('ActivityLibraryScreen', () => {
  let harness: TestDataLayer;
  let tree: ReactTestRenderer.ReactTestRenderer;

  async function mount() {
    await ReactTestRenderer.act(async () => {
      tree = ReactTestRenderer.create(
        <SafeAreaProvider initialMetrics={METRICS}>
          <DataProvider dataLayer={harness.data}>
            <NavigationContainer>
              <Stack.Navigator>
                <Stack.Screen
                  name="Library"
                  component={ActivityLibraryScreen}
                />
              </Stack.Navigator>
            </NavigationContainer>
          </DataProvider>
        </SafeAreaProvider>,
      );
    });
    for (let pass = 0; pass < 6; pass += 1) {
      await ReactTestRenderer.act(async () => {});
    }
    return tree.root;
  }

  function find(root: Instance, label: string): Instance {
    const matches = root.findAll(
      node =>
        node.props?.accessibilityLabel === label &&
        typeof node.props?.onPress === 'function',
      { deep: true },
    );
    if (matches.length === 0) {
      throw new Error(`No pressable labelled "${label}"`);
    }
    return matches[matches.length - 1];
  }

  async function press(root: Instance, label: string) {
    await ReactTestRenderer.act(async () => {
      find(root, label).props.onPress();
    });
    for (let pass = 0; pass < 5; pass += 1) {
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

  it('lists every library item, grouped by tier', async () => {
    const text = textOf(await mount());

    for (const item of ACTIVITY_LIBRARY) {
      expect({ id: item.id, shown: text.includes(item.name) }).toEqual({
        id: item.id,
        shown: true,
      });
    }
    expect(text).toContain('2 minutes');
    expect(text).toContain('One day');
    expect(text).toContain('Multi-day');
  });

  it('shows what to expect before the user commits', async () => {
    const text = textOf(await mount());

    expect(text).toContain('What to expect');
    expect(text.toLowerCase()).toContain('headache');
  });

  it('adopts a two-minute practice with no span', async () => {
    const root = await mount();
    await press(root, 'Adopt A litre of water on waking');

    const [adoption] = await harness.data.activities.listAdoptions();
    expect(adoption).toEqual(
      expect.objectContaining({
        activityId: 'water_on_waking',
        tier: 'two_minute',
        endsOn: null,
        status: 'active',
      }),
    );
  });

  it('adopts a multi-day practice with the span from the library', async () => {
    const root = await mount();
    await press(root, 'Adopt Three days of water only');

    const [adoption] = await harness.data.activities.listAdoptions();
    const span = findActivity('three_days_water_only')!.defaultDays!;

    expect(adoption.endsOn).not.toBeNull();
    // Inclusive: a 3-day practice ends on day 3, not day 4.
    const days =
      Math.round(
        (Date.parse(`${adoption.endsOn}T00:00:00Z`) -
          Date.parse(`${adoption.startedOn}T00:00:00Z`)) /
          86_400_000,
      ) + 1;
    expect(days).toBe(span);
  });

  it('marks a running practice rather than offering it twice', async () => {
    const root = await mount();
    await press(root, 'Adopt A litre of water on waking');

    expect(textOf(root)).toContain('Running now');
    expect(() => find(root, 'Adopt A litre of water on waking')).toThrow();
    expect(await harness.data.activities.listAdoptions()).toHaveLength(1);
  });

  it('offers a finished practice again, labelled as a repeat', async () => {
    const adoption = await harness.data.activities.adopt({
      activityId: 'cook_one_meal',
      tier: 'one_day',
    });
    await harness.data.activities.setAdoptionStatus(adoption.id, 'completed');

    const root = await mount();
    expect(textOf(root)).toContain('You have done this one');
    await press(root, 'Do it again Cook one meal, no screen');

    expect(await harness.data.activities.listAdoptions()).toHaveLength(2);
  });

  it('tells a dismissal apart from something done, and still offers it', async () => {
    // Browsing is not the rotation: the rule is never to SUGGEST a dismissed
    // item again, not to hide it from someone who came looking for it.
    await harness.data.activities.dismiss('twenty_breaths');

    const root = await mount();
    expect(textOf(root)).toContain('You passed on this one');
    expect(textOf(root)).not.toContain('You have done this one');

    await press(root, 'Adopt Twenty slow breaths');
    expect(await harness.data.activities.listAdoptions()).toHaveLength(1);
  });

  it('renders on a fresh install with nothing adopted', async () => {
    const text = textOf(await mount());
    expect(text).not.toContain('undefined');
    expect(text).not.toContain('NaN');
    expect(await harness.data.countAllRecords()).toBe(0);
  });
});

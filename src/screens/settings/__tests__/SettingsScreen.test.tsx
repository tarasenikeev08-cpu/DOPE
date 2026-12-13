/**
 * End-to-end: Settings UI -> repositories -> real SQLite.
 *
 * The assertions worth having here are the honesty ones. Settings is where a
 * fake control is easiest to add and hardest to notice, so there are tests
 * that the blocking rows are not tappable and that no switch exists for a
 * preference nothing reads yet.
 */
import React from 'react';
import { Pressable, Switch, Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DataProvider } from '../../../data/DataProvider';
import {
  createTestDataLayer,
  type TestDataLayer,
} from '../../../data/testing/createTestDataLayer';
import { LATEST_SCHEMA_VERSION } from '../../../data';
import { SettingsScreen } from '../SettingsScreen';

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

/** Tappable rows, by their accessible name. */
function pressableLabels(root: Instance): string[] {
  return root
    .findAllByType(Pressable)
    .map(
      node =>
        (node.props as { accessibilityLabel?: string }).accessibilityLabel ??
        '',
    )
    .filter(label => label !== '');
}

describe('SettingsScreen (wired to the real persistence layer)', () => {
  let harness: TestDataLayer;
  let tree: ReactTestRenderer.ReactTestRenderer;

  async function mount() {
    await ReactTestRenderer.act(async () => {
      tree = ReactTestRenderer.create(
        <SafeAreaProvider initialMetrics={METRICS}>
          <DataProvider dataLayer={harness.data}>
            <NavigationContainer>
              <Stack.Navigator>
                <Stack.Screen name="Settings" component={SettingsScreen} />
              </Stack.Navigator>
            </NavigationContainer>
          </DataProvider>
        </SafeAreaProvider>,
      );
    });
    return tree.root;
  }

  beforeEach(async () => {
    harness = await createTestDataLayer();
  });

  afterEach(async () => {
    if (tree) {
      await ReactTestRenderer.act(() => {
        tree.unmount();
      });
    }
    await harness.dispose();
  });

  it('renders every section a user needs to reach', async () => {
    const root = await mount();
    const text = textOf(root);

    expect(text).toContain('Manage routine');
    expect(text).toContain('Manage blocks');
    expect(text).toContain('Privacy Policy');
    expect(text).toContain('Terms of Use');
    expect(text).toContain('Disclaimer');
    expect(text).toContain('Delete my data');
  });

  it('exposes no toggle for a preference nothing reads yet', async () => {
    const root = await mount();
    // A switch here would imply the app honours it. Nothing does, yet.
    expect(root.findAllByType(Switch)).toEqual([]);
  });

  it('states plainly that blocking is not set up, and is not tappable', async () => {
    const root = await mount();

    expect(textOf(root)).toContain('Not built yet');
    expect(textOf(root)).toContain("native Screen Time module");
    // The row must not pretend to lead anywhere.
    expect(pressableLabels(root).join(' | ')).not.toContain('Manage blocks');
  });

  it('reports the real routine block count', async () => {
    await harness.data.routine.saveBlock({
      label: 'No phone before 9',
      kind: 'no_phone',
      startMinute: 6 * 60,
      endMinute: 9 * 60,
    });
    await harness.data.routine.saveBlock({
      label: 'Deep work',
      kind: 'focus',
      startMinute: 9 * 60,
      endMinute: 11 * 60,
    });

    const root = await mount();
    expect(textOf(root)).toContain('2 blocks');
  });

  it('says "No blocks yet" rather than "0 blocks" on a fresh install', async () => {
    const root = await mount();
    const text = textOf(root);

    expect(text).toContain('No blocks yet');
    expect(text).not.toContain('0 blocks');
  });

  it('singularises one block', async () => {
    await harness.data.routine.saveBlock({
      label: 'Wind down',
      kind: 'wind_down',
      startMinute: 21 * 60,
      endMinute: 22 * 60,
    });

    const root = await mount();
    expect(textOf(root)).toContain('1 block');
    expect(textOf(root)).not.toContain('1 blocks');
  });

  it('counts the records actually held on the device', async () => {
    await harness.data.journal.upsert({ mood: 4 });
    await harness.data.focusScores.save({ score: 60 });
    const expected = await harness.data.countAllRecords();

    const root = await mount();
    expect(expected).toBeGreaterThan(0);
    expect(textOf(root)).toContain(String(expected));
    expect(textOf(root)).toContain('Nothing is sent anywhere');
  });

  it('shows the live schema version, not a hardcoded one', async () => {
    const root = await mount();
    expect(textOf(root)).toContain(String(LATEST_SCHEMA_VERSION));
    expect(await harness.data.schemaVersion()).toBe(LATEST_SCHEMA_VERSION);
  });

  it('reports the blocking categories captured during onboarding', async () => {
    await harness.data.settings.update({
      blockerIntent: ['social', 'video', 'games'],
    });

    const root = await mount();
    expect(textOf(root)).toContain('Categories you chose');
    expect(textOf(root)).toContain('3');
  });

  it('survives a fresh install with nothing stored at all', async () => {
    const root = await mount();
    const text = textOf(root);

    expect(text).not.toContain('NaN');
    expect(text).not.toContain('undefined');
    expect(await harness.data.countAllRecords()).toBe(0);
  });
});

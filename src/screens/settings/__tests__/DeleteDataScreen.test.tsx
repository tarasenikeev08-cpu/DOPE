/**
 * End-to-end: Delete my data UI -> deleteAllData -> real SQLite.
 *
 * What matters here is that neither step can be skipped. The consent box gates
 * the button, the button only opens a dialog, and only the dialog's destructive
 * action erases anything — so a single stray tap cannot wipe the install.
 *
 * The onboarding return is asserted against a real navigator (a two-route
 * stack with a stub onboarding screen) rather than a mocked navigation prop,
 * so a reset to a route name that does not exist would fail here.
 */
import React from 'react';
import { Alert, Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import {
  NavigationContainer,
  createNavigationContainerRef,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DataProvider } from '../../../data/DataProvider';
import {
  createTestDataLayer,
  type TestDataLayer,
} from '../../../data/testing/createTestDataLayer';
import { Routes } from '../../../navigation/routes';
import type { RootStackParamList } from '../../../navigation/types';
import { DeleteDataScreen } from '../DeleteDataScreen';

const Stack = createNativeStackNavigator();
const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};
const CONSENT = 'I understand this cannot be undone';
const DESTRUCTIVE = 'Delete everything permanently';
const ONBOARDING_STUB = 'onboarding-stub';

type Instance = ReactTestRenderer.ReactTestInstance;
type AlertButton = { text?: string; style?: string; onPress?: () => void };

function OnboardingStub() {
  return <Text>{ONBOARDING_STUB}</Text>;
}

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

describe('DeleteDataScreen (wired to the real persistence layer)', () => {
  let harness: TestDataLayer;
  let tree: ReactTestRenderer.ReactTestRenderer;
  let alertSpy: jest.SpyInstance;
  const navigationRef = createNavigationContainerRef<RootStackParamList>();

  async function mount() {
    await ReactTestRenderer.act(async () => {
      tree = ReactTestRenderer.create(
        <SafeAreaProvider initialMetrics={METRICS}>
          <DataProvider dataLayer={harness.data}>
            <NavigationContainer ref={navigationRef}>
              <Stack.Navigator initialRouteName={Routes.DeleteData}>
                <Stack.Screen
                  name={Routes.Onboarding}
                  component={OnboardingStub}
                />
                <Stack.Screen
                  name={Routes.DeleteData}
                  component={DeleteDataScreen}
                />
              </Stack.Navigator>
            </NavigationContainer>
          </DataProvider>
        </SafeAreaProvider>,
      );
    });
    return tree.root;
  }

  /** The last match: a native stack keeps earlier screens mounted. */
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
    await ReactTestRenderer.act(async () => {});
  }

  /** Invokes the dialog's destructive action, as tapping it would. */
  async function confirmInDialog() {
    const buttons = alertSpy.mock.calls.at(-1)?.[2] as AlertButton[];
    const destructive = buttons.find(button => button.style === 'destructive');
    expect(destructive).toBeDefined();
    await ReactTestRenderer.act(async () => {
      destructive?.onPress?.();
    });
    await ReactTestRenderer.act(async () => {});
  }

  async function seed() {
    await harness.data.journal.upsert({ mood: 4, note: 'before the wipe' });
    await harness.data.focusScores.save({ score: 55 });
    await harness.data.settings.completeOnboarding();
  }

  beforeEach(async () => {
    harness = await createTestDataLayer();
    alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  });

  afterEach(async () => {
    if (tree) {
      await ReactTestRenderer.act(() => {
        tree.unmount();
      });
    }
    alertSpy.mockRestore();
    await harness.dispose();
  });

  it('spells out that the erase is irreversible', async () => {
    const root = await mount();
    const text = textOf(root);

    expect(text).toContain('cannot be undone');
    expect(text).toContain('no copy');
    expect(text).toContain(CONSENT);
  });

  it('keeps the destructive button disabled until consent is given', async () => {
    const root = await mount();

    expect(find(root, DESTRUCTIVE).props.disabled).toBe(true);
    expect(find(root, DESTRUCTIVE).props.accessibilityState).toEqual({
      disabled: true,
    });

    await press(root, CONSENT);

    expect(find(root, DESTRUCTIVE).props.disabled).toBe(false);
    expect(find(root, DESTRUCTIVE).props.accessibilityState).toEqual({
      disabled: false,
    });
  });

  it('erases nothing when only the consent box is ticked', async () => {
    await seed();
    const before = await harness.data.countAllRecords();
    const root = await mount();

    await press(root, CONSENT);

    expect(alertSpy).not.toHaveBeenCalled();
    expect(before).toBeGreaterThan(0);
    expect(await harness.data.countAllRecords()).toBe(before);
  });

  it('erases nothing when the dialog is opened but not confirmed', async () => {
    await seed();
    const before = await harness.data.countAllRecords();
    const root = await mount();

    await press(root, CONSENT);
    await press(root, DESTRUCTIVE);

    expect(alertSpy).toHaveBeenCalledTimes(1);
    expect(await harness.data.countAllRecords()).toBe(before);
  });

  it('offers a cancel alongside the destructive action', async () => {
    const root = await mount();
    await press(root, CONSENT);
    await press(root, DESTRUCTIVE);

    const call = alertSpy.mock.calls.at(-1);
    const buttons = call?.[2] as AlertButton[];
    expect(buttons.map(button => button.style)).toEqual([
      'cancel',
      'destructive',
    ]);
    expect(String(call?.[1])).toContain('cannot be undone');
  });

  it('wipes every table once the dialog is confirmed', async () => {
    await seed();
    const root = await mount();

    await press(root, CONSENT);
    await press(root, DESTRUCTIVE);
    await confirmInDialog();

    const counts = await harness.data.countRecordsByTable();
    expect(Object.entries(counts).filter(([, count]) => count > 0)).toEqual([]);
    expect(await harness.data.countAllRecords()).toBe(0);
    expect(await harness.data.settings.isOnboardingCompleted()).toBe(false);
  });

  it('returns to onboarding with nothing left on the back stack', async () => {
    await seed();
    const root = await mount();

    await press(root, CONSENT);
    await press(root, DESTRUCTIVE);
    await confirmInDialog();

    const state = navigationRef.getRootState();
    expect(state).toBeDefined();
    expect(state?.routes.map(route => route.name)).toEqual([Routes.Onboarding]);
    expect(state?.index).toBe(0);
    expect(textOf(tree.root)).toContain(ONBOARDING_STUB);
  });

  it('leaves the data intact and surfaces the error if the wipe fails', async () => {
    await seed();
    const before = await harness.data.countAllRecords();
    const failing = {
      ...harness.data,
      resetAllData: () => Promise.reject(new Error('disk is read-only')),
    };

    await ReactTestRenderer.act(async () => {
      tree = ReactTestRenderer.create(
        <SafeAreaProvider initialMetrics={METRICS}>
          <DataProvider dataLayer={failing}>
            <NavigationContainer>
              <Stack.Navigator>
                <Stack.Screen
                  name={Routes.DeleteData}
                  component={DeleteDataScreen}
                />
              </Stack.Navigator>
            </NavigationContainer>
          </DataProvider>
        </SafeAreaProvider>,
      );
    });

    await press(tree.root, CONSENT);
    await press(tree.root, DESTRUCTIVE);
    await confirmInDialog();

    expect(textOf(tree.root)).toContain('disk is read-only');
    expect(await harness.data.countAllRecords()).toBe(before);
  });
});

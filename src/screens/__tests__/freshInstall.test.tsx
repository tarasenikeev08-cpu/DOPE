/**
 * Every screen, on a brand-new install with nothing stored.
 *
 * The per-screen suites each cover their own empty state; this one sweeps all
 * of them at once against the failure modes that are easy to introduce from a
 * distance — a NaN from dividing by a zero count, an "undefined" leaking into
 * copy, a chart drawn from no points, a crash on a null read.
 *
 * It also checks the structural accessibility invariants that must hold on
 * every screen: every tappable thing has a name and a role.
 */
import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DataProvider } from '../../data/DataProvider';
import {
  createTestDataLayer,
  type TestDataLayer,
} from '../../data/testing/createTestDataLayer';
import {
  createPlaybackController,
  setPlaybackControllerForTesting,
} from '../../audio/playbackController';
import { createSilentAudioEngine } from '../../audio/silentAudioEngine';
import { HomeScreen } from '../home/HomeScreen';
import { JournalScreen } from '../journal/JournalScreen';
import { StatisticsScreen } from '../statistics/StatisticsScreen';
import { RoutineScreen } from '../routine/RoutineScreen';
import { SoundwavesScreen } from '../soundwaves/SoundwavesScreen';
import { SettingsScreen } from '../settings/SettingsScreen';
import { ActivityLibraryScreen } from '../activities/ActivityLibraryScreen';
import { PracticeReviewScreen } from '../practiceReview/PracticeReviewScreen';
import { HookStep } from '../onboarding/steps/HookStep';
import { ResetStep } from '../onboarding/steps/ResetStep';
import { BlockerStep } from '../onboarding/steps/BlockerStep';
import { RoutineStep as OnboardingRoutineStep } from '../onboarding/steps/RoutineStep';
import { PaywallStep } from '../onboarding/steps/PaywallStep';

const Stack = createNativeStackNavigator();
const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

type Instance = ReactTestRenderer.ReactTestInstance;

const SCREENS: Array<[string, React.ComponentType]> = [
  ['Home', HomeScreen],
  ['Journal', JournalScreen],
  ['Statistics', StatisticsScreen],
  ['Routine', RoutineScreen],
  ['Soundwaves', SoundwavesScreen],
  ['Settings', SettingsScreen],
  ['Activity library', ActivityLibraryScreen],
  ['Practice review', PracticeReviewScreen],
  // Every onboarding step, not just the flow's first screen.
  ['Onboarding / hook', HookStep],
  ['Onboarding / reset', ResetStep],
  ['Onboarding / blocker', BlockerStep],
  ['Onboarding / routine', OnboardingRoutineStep],
  ['Onboarding / paywall', PaywallStep],
];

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

/** Roles that denote a control a user operates. */
const CONTROL_ROLES = new Set([
  'button',
  'checkbox',
  'radio',
  'link',
  'switch',
  'adjustable',
  'tab',
]);

type A11yProps = {
  accessibilityRole?: unknown;
  accessibilityLabel?: unknown;
};

/**
 * Host elements that the accessibility tree will expose, i.e. those declaring
 * a role or a label.
 *
 * Host elements only (`typeof type === 'string'`). A composite such as <Card
 * onPress accessibilityLabel> carries the same props, but it is a React
 * element rather than a view, and the accessibility tree is built from the
 * host views it renders — so including composites double-counts every control.
 *
 * Note this cannot be keyed on `onPress`: RN's Pressable passes onPress into
 * usePressability and spreads only responder handlers onto its View, so no
 * host element ever carries onPress.
 */
function announcedElements(root: Instance): Instance[] {
  return root.findAll(
    node => {
      if (typeof node.type !== 'string') {
        return false;
      }
      const props = node.props as A11yProps;
      return (
        typeof props.accessibilityRole === 'string' ||
        (typeof props.accessibilityLabel === 'string' &&
          props.accessibilityLabel.trim() !== '')
      );
    },
    { deep: true },
  );
}

describe('a brand-new install with nothing stored', () => {
  let harness: TestDataLayer;
  let tree: ReactTestRenderer.ReactTestRenderer;

  async function mount(Component: React.ComponentType) {
    await ReactTestRenderer.act(async () => {
      tree = ReactTestRenderer.create(
        <SafeAreaProvider initialMetrics={METRICS}>
          <DataProvider dataLayer={harness.data}>
            <NavigationContainer>
              <Stack.Navigator>
                <Stack.Screen name="Screen" component={Component} />
              </Stack.Navigator>
            </NavigationContainer>
          </DataProvider>
        </SafeAreaProvider>,
      );
    });
    for (let pass = 0; pass < 5; pass += 1) {
      await ReactTestRenderer.act(async () => {});
    }
    return tree.root;
  }

  beforeEach(async () => {
    harness = await createTestDataLayer({ at: new Date() });
    // Injected so the native player is never loaded by the Soundwaves screen.
    setPlaybackControllerForTesting(
      createPlaybackController({
        data: harness.data,
        engine: createSilentAudioEngine(),
      }),
    );
  });

  afterEach(async () => {
    if (tree) {
      await ReactTestRenderer.act(() => {
        tree.unmount();
      });
    }
    setPlaybackControllerForTesting(null);
    await harness.dispose();
  });

  it('stores nothing to begin with', async () => {
    expect(await harness.data.countAllRecords()).toBe(0);
  });

  describe.each(SCREENS)('%s', (name, Component) => {
    it('renders without crashing', async () => {
      const root = await mount(Component);
      expect(root.findAllByType(Text).length).toBeGreaterThan(0);
    });

    it('shows no placeholder values leaking from empty data', async () => {
      const text = textOf(await mount(Component));

      for (const leak of [
        'NaN',
        'undefined',
        'Infinity',
        'null',
        '[object Object]',
      ]) {
        expect({ screen: name, leak, found: text.includes(leak) }).toEqual({
          screen: name,
          leak,
          found: false,
        });
      }
    });

    it('gives every control both a name and a role', async () => {
      const root = await mount(Component);

      const broken = announcedElements(root)
        .filter(node => {
          const props = node.props as A11yProps;
          const role =
            typeof props.accessibilityRole === 'string'
              ? props.accessibilityRole
              : null;
          const hasName =
            typeof props.accessibilityLabel === 'string' &&
            props.accessibilityLabel.trim() !== '';

          // A control must be named. Text and images may carry a label with no
          // role, which is normal; a control role with no name is not.
          return role !== null && CONTROL_ROLES.has(role) && !hasName;
        })
        .map(
          node =>
            `${String(node.type)} role=${String(
              (node.props as A11yProps).accessibilityRole,
            )} label=${String((node.props as A11yProps).accessibilityLabel)}`,
        );

      expect([...new Set(broken)]).toEqual([]);
    });

    it('announces at least one control, so the check above means something', async () => {
      const root = await mount(Component);
      const controls = announcedElements(root).filter(node => {
        const role = (node.props as A11yProps).accessibilityRole;
        return typeof role === 'string' && CONTROL_ROLES.has(role);
      });

      expect(controls.length).toBeGreaterThan(0);
    });
  });
});

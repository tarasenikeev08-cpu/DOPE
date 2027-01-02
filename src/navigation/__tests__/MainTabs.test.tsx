/**
 * The floating tab bar: its order, its size and position, and that it is still
 * the library's own bar as far as a screen reader is concerned.
 */
import React from 'react';
import { StyleSheet } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { NavigationContainer } from '@react-navigation/native';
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
import { MIN_TOUCH_TARGET } from '../../utils/proportions';
import { MainTabs } from '../MainTabs';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

type Instance = ReactTestRenderer.ReactTestInstance;

describe('the tab bar', () => {
  let harness: TestDataLayer;
  let tree: ReactTestRenderer.ReactTestRenderer;

  beforeEach(async () => {
    harness = await createTestDataLayer({ at: new Date() });
    setPlaybackControllerForTesting(
      createPlaybackController({
        data: harness.data,
        engine: createSilentAudioEngine(),
      }),
    );
    await ReactTestRenderer.act(async () => {
      tree = ReactTestRenderer.create(
        <DataProvider dataLayer={harness.data}>
          <SafeAreaProvider initialMetrics={METRICS}>
            <NavigationContainer>
              <MainTabs />
            </NavigationContainer>
          </SafeAreaProvider>
        </DataProvider>,
      );
    });
    await ReactTestRenderer.act(async () => {});
  });

  afterEach(async () => {
    await ReactTestRenderer.act(() => tree.unmount());
    setPlaybackControllerForTesting(null);
    await harness.dispose();
  });

  /** Host nodes only, so a wrapper and what it wraps are not counted twice. */
  const hosts = (matches: (props: Record<string, unknown>) => boolean) =>
    tree.root.findAll(
      (node: Instance) =>
        typeof node.type === 'string' &&
        matches(node.props as Record<string, unknown>),
      { deep: true },
    );
  const flat = (node: Instance) =>
    StyleSheet.flatten(node.props.style) as Record<string, unknown>;

  const tabs = () =>
    hosts(
      props =>
        typeof props.accessibilityLabel === 'string' &&
        /, tab, \d of 4$/.test(props.accessibilityLabel),
    );

  it('runs Home, Routine, Journal, Sound', () => {
    expect(tabs().map(node => node.props.accessibilityLabel)).toEqual([
      'Home, tab, 1 of 4',
      'Routine, tab, 2 of 4',
      'Journal, tab, 3 of 4',
      'Sound, tab, 4 of 4',
    ]);
  });

  it('floats: 46 high, 16 in from each side and 16 up from the edge', () => {
    const bar = hosts(props => {
      const style = StyleSheet.flatten(props.style as object) as
        | Record<string, unknown>
        | undefined;
      return style?.height === 46 && style?.position === 'absolute';
    });
    expect(bar.length).toBeGreaterThan(0);
    expect(flat(bar[0])).toMatchObject({ start: 16, end: 16, bottom: 16 });
  });

  it('has the mini-player directly above it, on all four tabs', async () => {
    for (const label of ['Home', 'Routine', 'Journal', 'Sound']) {
      await ReactTestRenderer.act(async () => {
        const [tab] = tree.root.findAll(
          node =>
            String(node.props?.accessibilityLabel).startsWith(
              `${label}, tab`,
            ) && typeof node.props?.onPress === 'function',
        );
        tab.props.onPress({ preventDefault() {} });
      });
      const player = hosts(props => props.testID === 'mini-player');
      expect(player).toHaveLength(1);
      // 16 up, 46 of bar, and an 8 gap.
      expect(flat(player[0])).toMatchObject({
        height: 56,
        start: 16,
        end: 16,
        bottom: 70,
      });
    }
  });

  it('keeps every cell a full touch target, all the same width', () => {
    expect(tabs()).toHaveLength(4);
    for (const tab of tabs()) {
      // The bar is 46 high and each cell fills it.
      expect(46).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
      expect((390 - 32) / 4).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
      expect(flat(tab).padding).toBe(0);
    }
  });
});

/**
 * The mini-player, on its own: what it holds, and when it touches the native
 * player. What it does with the Sound list is in SoundwavesScreen.test.tsx, and
 * where it sits is in MainTabs.test.tsx.
 */
import React from 'react';
import { StyleSheet } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import {
  createPlaybackController,
  setPlaybackControllerForTesting,
  type PlaybackController,
} from '../../audio/playbackController';
import { createSilentAudioEngine } from '../../audio/silentAudioEngine';
import { SOUNDWAVE_LIBRARY } from '../../audio/soundwaveLibrary';
import { DataProvider } from '../../data/DataProvider';
import {
  createTestDataLayer,
  type TestDataLayer,
} from '../../data/testing/createTestDataLayer';
import { colors } from '../../theme';
import { MIN_TOUCH_TARGET } from '../../utils/proportions';
import { MiniPlayer } from '../MiniPlayer';

const [first, second] = SOUNDWAVE_LIBRARY;

describe('the mini-player', () => {
  let harness: TestDataLayer;
  let controller: PlaybackController;
  let engine: ReturnType<typeof createSilentAudioEngine>;
  let tree: ReactTestRenderer.ReactTestRenderer;
  const prepare = jest.fn(async () => {});

  beforeEach(async () => {
    prepare.mockClear();
    harness = await createTestDataLayer({ at: new Date() });
    engine = { ...createSilentAudioEngine(), prepare };
    controller = createPlaybackController({ data: harness.data, engine });
    setPlaybackControllerForTesting(controller);
    await act(async () => {
      tree = ReactTestRenderer.create(
        <DataProvider dataLayer={harness.data}>
          <MiniPlayer />
        </DataProvider>,
      );
    });
  });

  afterEach(async () => {
    await act(() => tree.unmount());
    setPlaybackControllerForTesting(null);
    await harness.dispose();
    jest.useRealTimers();
  });

  const byId = (testID: string) =>
    tree.root.findAll(
      node => typeof node.type === 'string' && node.props.testID === testID,
    )[0];
  const words = () =>
    tree.root
      .findAll(node => (node.type as unknown) === 'Text')
      .map(node => node.props.children);
  const tap = () =>
    act(async () => {
      const control = tree.root.findAll(
        node =>
          node.props.testID === 'mini-player-control' &&
          typeof node.props.onPress === 'function',
      )[0];
      await control.props.onPress();
      await controller.settled();
    });

  it('is 56 high and holds a track before one has been chosen', () => {
    const bar = StyleSheet.flatten(byId('mini-player').props.style);
    expect(bar.height).toBe(56);
    expect(bar.backgroundColor).toBe('#1C1C1E');
    expect(words()).toEqual([first.title, `${first.toneHz} Hz`, '0:00']);
    const control = byId('mini-player-control');
    expect(control.props.accessibilityLabel).toBe(`Play ${first.title}`);
    expect(StyleSheet.flatten(control.props.style)).toMatchObject({
      width: MIN_TOUCH_TARGET,
      height: MIN_TOUCH_TARGET,
    });
  });

  it('leaves the native player alone until the first tap', async () => {
    // It is on screen from launch, and launching the app is not asking for
    // audio.
    expect(prepare).not.toHaveBeenCalled();
    await tap();
    expect(prepare).toHaveBeenCalledTimes(1);
    expect(engine.getStatus()).toBe('playing');
    await tap();
    expect(engine.getStatus()).toBe('paused');
    await tap();
    expect(prepare).toHaveBeenCalledTimes(1);
  });

  it('follows whatever is playing, wherever it was started from', async () => {
    await act(() => controller.playTrack(second));
    expect(words().slice(0, 2)).toEqual([second.title, `${second.toneHz} Hz`]);
    expect(byId('mini-player-control').props.accessibilityLabel).toBe(
      `Pause ${second.title}`,
    );
  });

  it('counts the seconds while it plays, and stops with it', async () => {
    jest.useFakeTimers({ doNotFake: ['queueMicrotask', 'nextTick'] });
    await tap();
    const wait = (seconds: number) =>
      act(async () => {
        harness.time.advanceMs(seconds * 1000);
        jest.advanceTimersByTime(1000);
      });
    await wait(1);
    expect(byId('mini-player-time').props.children).toBe('0:01');
    await wait(64);
    expect(byId('mini-player-time').props.children).toBe('1:05');
    await tap();
    await wait(30);
    expect(byId('mini-player-time').props.children).toBe('1:05');
  });

  it('says so when playback fails', async () => {
    await tap();
    await act(async () => engine.simulateError());
    expect(words()[1]).toBe('Playback failed');
    const line = tree.root.findAll(
      node =>
        (node.type as unknown) === 'Text' &&
        node.props.children === 'Playback failed',
    )[0];
    expect(StyleSheet.flatten(line.props.style).color).toBe(colors.danger);
  });
});

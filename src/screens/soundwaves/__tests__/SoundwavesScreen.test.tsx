/**
 * End-to-end: Soundwaves UI -> playback controller -> focusSessionRepository
 * -> real SQLite, driven through a fake audio engine.
 *
 * The controller is injected, so the native audio module is never loaded.
 */
import React from 'react';
import { Dimensions, StyleSheet, Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DataProvider } from '../../../data/DataProvider';
import {
  createTestDataLayer,
  type TestDataLayer,
} from '../../../data/testing/createTestDataLayer';
import { toLocalDate } from '../../../data/time/localDay';
import {
  createPlaybackController,
  setPlaybackControllerForTesting,
  type PlaybackController,
} from '../../../audio/playbackController';
import { createSilentAudioEngine } from '../../../audio/silentAudioEngine';
import {
  SOUNDWAVE_LIBRARY,
  describeTone,
  type SoundwaveTrack,
} from '../../../audio/soundwaveLibrary';
import { WAVEFORM_BARS } from '../components/Waveform';
import { SoundwavesScreen } from '../SoundwavesScreen';

const Stack = createNativeStackNavigator();
const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};
const MINUTE = 60_000;
const [first, second] = SOUNDWAVE_LIBRARY;

const playLabel = (track: SoundwaveTrack) =>
  `Play ${track.title}, ${describeTone(track)}. ${track.description}`;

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

describe('SoundwavesScreen (wired to the real persistence layer)', () => {
  let harness: TestDataLayer;
  let controller: PlaybackController;
  let tree: ReactTestRenderer.ReactTestRenderer;

  async function mount() {
    await ReactTestRenderer.act(() => {
      tree = ReactTestRenderer.create(
        <DataProvider dataLayer={harness.data}>
          <SafeAreaProvider initialMetrics={METRICS}>
            <NavigationContainer>
              <Stack.Navigator>
                <Stack.Screen
                  name="Soundwaves"
                  component={SoundwavesScreen}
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
    await ReactTestRenderer.act(async () => {
      await controller.settled();
    });
  }

  /** Jest's own window reports 2x, which is an accessibility size. */
  const setFontScale = (fontScale: number) =>
    Dimensions.set({
      window: { width: 390, height: 844, scale: 3, fontScale },
    });

  beforeEach(async () => {
    setFontScale(1);
    harness = await createTestDataLayer({ at: new Date() });
    controller = createPlaybackController({
      data: harness.data,
      engine: createSilentAudioEngine(),
    });
    setPlaybackControllerForTesting(controller);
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

  const byId = (root: Instance, testID: string) =>
    root.findAll(
      node => typeof node.type === 'string' && node.props.testID === testID,
    );

  it('lists the library, and marks the tracks as placeholders', async () => {
    const root = await mount();
    const text = textOf(root);

    expect(byId(root, 'track-row')).toHaveLength(SOUNDWAVE_LIBRARY.length);
    for (const track of SOUNDWAVE_LIBRARY) {
      // Chosen by frequency, so every row shows its own.
      expect(text).toContain(`${track.title} | ${track.toneHz} Hz | Loop`);
    }
    expect(text).toContain('Placeholder tones');
    expect(text).toContain('still to be chosen');
  });

  it('is idle until asked, with the first track ready to play', async () => {
    const root = await mount();
    expect(textOf(root)).toContain(
      `${first.title} | ${first.toneHz} | Hz | 0:00 · Loop`,
    );
    // Holding it up is not playing it: no row is marked, no session opened.
    expect(
      byId(root, 'track-row').some(
        row => row.props.accessibilityState?.selected,
      ),
    ).toBe(false);
    expect(await harness.data.focusSessions.getOpenSession()).toBeNull();

    const [control] = byId(root, 'player-control');
    expect(control.props.accessibilityLabel).toBe(
      `Play ${first.title}, ${describeTone(first)}`,
    );
    await press(root, control.props.accessibilityLabel);
    expect((await harness.data.focusSessions.getOpenSession())?.trackId).toBe(
      first.id,
    );
  });

  it('draws a waveform that is the same from either end', async () => {
    const heights = byId(await mount(), 'waveform-bar').map(
      bar => StyleSheet.flatten(bar.props.style).height,
    );
    expect(heights).toHaveLength(WAVEFORM_BARS.length);
    expect(heights).toEqual([...heights].reverse());
  });

  it('plays a picked track and logs a focus session', async () => {
    const root = await mount();
    await press(root, playLabel(second));

    const open = await harness.data.focusSessions.getOpenSession();
    expect(open?.kind).toBe('soundwave');
    expect(open?.trackId).toBe(second.id);

    // The card now holds that track, and its control pauses it.
    expect(textOf(root)).toContain(`${second.title} | ${second.toneHz} | Hz`);
    expect(byId(root, 'player-control')[0].props.accessibilityLabel).toBe(
      `Pause ${second.title}`,
    );
  });

  it('keeps everything in the player at the largest type sizes', async () => {
    setFontScale(3.1);
    const root = await mount();
    await press(root, playLabel(first));

    expect(textOf(root)).toContain(
      `${first.title} | ${first.toneHz} | Hz | 0:00 · Loop`,
    );
    expect(byId(root, 'player-control')).toHaveLength(1);
  });

  it('pauses from the player and closes the session with its duration', async () => {
    const root = await mount();
    await press(root, playLabel(first));
    harness.time.advanceMs(12 * MINUTE);

    await press(root, `Pause ${first.title}`);

    expect(await harness.data.focusSessions.getOpenSession()).toBeNull();
    const total = await harness.data.focusSessions.totalInRange(
      toLocalDate(),
      toLocalDate(),
    );
    expect(total.totalMs).toBe(12 * MINUTE);
    // The time it stopped at stays on the card.
    expect(textOf(root)).toContain('12:00 · Loop');
  });

  it('tapping the playing track pauses it', async () => {
    const root = await mount();
    await press(root, playLabel(first));
    harness.time.advanceMs(4 * MINUTE);

    // Once playing, the row's label becomes its state.
    await press(root, `${first.title}, ${describeTone(first)}, Playing`);

    expect(await harness.data.focusSessions.getOpenSession()).toBeNull();
    expect(byId(root, 'track-row')[0].props.accessibilityLabel).toBe(
      `${first.title}, ${describeTone(first)}, Paused`,
    );
  });

  it('switching track closes one session and opens another', async () => {
    const root = await mount();
    await press(root, playLabel(first));
    harness.time.advanceMs(6 * MINUTE);
    await press(root, playLabel(second));

    const open = await harness.data.focusSessions.getOpenSession();
    expect(open?.trackId).toBe(second.id);

    const sessions = await harness.data.focusSessions.listByDate(toLocalDate());
    expect(sessions).toHaveLength(2);
    const closed = sessions.find(s => s.endedAtMs !== null);
    expect(closed?.trackId).toBe(first.id);
    expect(closed?.durationMs).toBe(6 * MINUTE);
  });

  it('keeps the session running when the screen unmounts', async () => {
    const root = await mount();
    await press(root, playLabel(first));

    await ReactTestRenderer.act(() => {
      tree.unmount();
    });

    // Audio continues in the background, so the session must NOT be closed by
    // the screen going away.
    const open = await harness.data.focusSessions.getOpenSession();
    expect(open).not.toBeNull();
    expect(open?.trackId).toBe(first.id);
  });

  it('shows what is playing again after remounting', async () => {
    const root = await mount();
    await press(root, playLabel(first));
    await ReactTestRenderer.act(() => {
      tree.unmount();
    });

    const remounted = await mount();
    expect(byId(remounted, 'track-row')[0].props.accessibilityLabel).toBe(
      `${first.title}, ${describeTone(first)}, Playing`,
    );
  });
});

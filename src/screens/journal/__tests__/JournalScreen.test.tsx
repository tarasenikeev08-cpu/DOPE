/**
 * End-to-end: Journal UI -> journalRepository -> real SQLite (node:sqlite).
 *
 * Nothing is mocked except the destructive-delete Alert. Every assertion about
 * what was saved is read back through the repository, so this is a genuine
 * proof that persistence works through the UI.
 */
import React from 'react';
import {
  Alert,
  AppState,
  Text,
  TextInput,
  type AlertButton,
  type AppStateStatus,
} from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import {
  NavigationContainer,
  createNavigationContainerRef,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DataProvider } from '../../../data/DataProvider';
import { createTestDataLayer } from '../../../data/testing/createTestDataLayer';
import type { TestDataLayer } from '../../../data/testing/createTestDataLayer';
import { toLocalDate } from '../../../data/time/localDay';
import { JournalScreen } from '../JournalScreen';
import { RATING_MAX } from '../components/RatingSlider';

const Stack = createNativeStackNavigator();
const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const Elsewhere = () => null;
const navigation = createNavigationContainerRef<{
  Journal: undefined;
  Elsewhere: undefined;
}>();

type Instance = ReactTestRenderer.ReactTestInstance;

/** Finds the pressable carrying this accessibility label and fires it. */
function pressableByLabel(root: Instance, label: string): Instance {
  const matches = root.findAll(
    node =>
      node.props?.accessibilityLabel === label &&
      typeof node.props?.onPress === 'function',
    { deep: true },
  );
  if (matches.length === 0) {
    throw new Error(`No pressable labelled "${label}"`);
  }
  return matches[0];
}

/** Finds a rating slider by its accessible label. */
function sliderByLabel(root: Instance, label: string): Instance {
  const matches = root.findAll(
    node =>
      node.props?.accessibilityRole === 'adjustable' &&
      node.props?.accessibilityLabel === label &&
      typeof node.props?.onAccessibilityAction === 'function',
    { deep: true },
  );
  if (matches.length === 0) {
    throw new Error(`No adjustable labelled "${label}"`);
  }
  return matches[0];
}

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

describe('JournalScreen (wired to the real persistence layer)', () => {
  let harness: TestDataLayer;
  let tree: ReactTestRenderer.ReactTestRenderer;

  const today = () => toLocalDate();

  async function mount() {
    await ReactTestRenderer.act(() => {
      tree = ReactTestRenderer.create(
        <DataProvider dataLayer={harness.data}>
          <SafeAreaProvider initialMetrics={METRICS}>
            <NavigationContainer ref={navigation}>
              <Stack.Navigator>
                <Stack.Screen
                  name="Journal"
                  component={JournalScreen}
                  options={{ headerShown: false }}
                />
                <Stack.Screen name="Elsewhere" component={Elsewhere} />
              </Stack.Navigator>
            </NavigationContainer>
          </SafeAreaProvider>
        </DataProvider>,
      );
    });
    // Let the focus-effect read of today's entry settle.
    await ReactTestRenderer.act(async () => {});
    return tree.root;
  }

  async function press(root: Instance, label: string) {
    await ReactTestRenderer.act(async () => {
      pressableByLabel(root, label).props.onPress();
    });
  }

  /**
   * Drives a rating slider to an exact value through its accessibility actions.
   *
   * Ratings are a continuous slider, so there is no "Mood 4" button to press.
   * Incrementing and decrementing is the screen-reader path and the only one
   * available without a real gesture, so these tests exercise it — which also
   * means every one of them is proof the control works without dragging.
   *
   * Steps from wherever the slider currently is, including from unset, where
   * the first action lands on the floor of the scale.
   */
  async function setRating(root: Instance, label: string, target: number) {
    for (let guard = 0; guard < 2 * RATING_MAX; guard += 1) {
      const current = ratingValue(root, label);
      if (current === target) {
        return;
      }
      const action =
        current === null || current < target ? 'increment' : 'decrement';
      const slider = sliderByLabel(root, label);
      await ReactTestRenderer.act(async () => {
        slider.props.onAccessibilityAction({
          nativeEvent: { actionName: action },
        });
      });
    }
    throw new Error(`could not drive "${label}" to ${target}`);
  }

  /** The Clear control beside a rating's value. */
  async function clearRating(root: Instance, label: string) {
    await press(root, `Clear ${label.toLowerCase()} rating`);
  }

  /** What the slider reports to a screen reader right now. */
  function ratingValue(root: Instance, label: string): number | null {
    const value = sliderByLabel(root, label).props.accessibilityValue;
    return typeof value?.now === 'number' ? value.now : null;
  }

  beforeEach(async () => {
    // Real clock + device zone, so the screen and the repository agree on
    // which local day "today" is — exactly as they do in production.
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

  it('opens empty on a day with no entry', async () => {
    const root = await mount();
    expect(textOf(root)).toContain('Not checked in yet');
    expect(textOf(root)).toContain('Save check-in');
    expect(await harness.data.journal.getToday()).toBeNull();
  });

  it('saves a check-in to the database, keyed on the local day', async () => {
    const root = await mount();

    await setRating(root, 'Mood', 4);
    await setRating(root, 'Focus', 3);
    await setRating(root, 'Urges', 1);
    await press(root, 'Stress');
    await press(root, 'Tired');
    await press(root, 'Save check-in');

    // Read back through the repository — not from component state.
    const saved = await harness.data.journal.getToday();
    expect(saved).not.toBeNull();
    expect(saved?.localDate).toBe(today());
    expect(saved?.mood).toBe(4);
    expect(saved?.focusRating).toBe(3);
    expect(saved?.urgeIntensity).toBe(1);
    expect([...(saved?.triggers ?? [])].sort()).toEqual(['Stress', 'Tired']);
    expect(saved?.timeZone).toBeTruthy();

    // And it is the only row for the day.
    expect(await harness.data.journal.countInRange(today(), today())).toBe(1);
  });

  it('saves the typed note', async () => {
    const root = await mount();
    // The field is offered, not shown, until there is a note or one is wanted.
    expect(root.findAllByType(TextInput)).toHaveLength(0);
    await press(root, 'Add a note');
    await ReactTestRenderer.act(async () => {
      root
        .findAll(n => n.props?.accessibilityLabel === 'Note', { deep: true })[0]
        .props.onChangeText('  tired after a late night  ');
    });
    await press(root, 'Save check-in');

    expect((await harness.data.journal.getToday())?.note).toBe(
      'tired after a late night',
    );
  });

  it('reopens in edit mode showing the saved values', async () => {
    // Seed as if the user checked in earlier today.
    await harness.data.journal.upsert({
      mood: 2,
      focusRating: 5,
      triggers: ['Boredom'],
      note: 'earlier',
    });

    const root = await mount();
    const text = textOf(root);

    // Primary action reflects that an entry already exists.
    expect(text).toContain('Update check-in');
    expect(text).toContain('Delete entry');
    expect(text).not.toContain('Not checked in yet');
    expect(text).toContain('Saved');

    // The sliders report the stored values, and the one the user never
    // answered stays unset rather than resting on a default.
    expect(ratingValue(root, 'Mood')).toBe(2);
    expect(ratingValue(root, 'Focus')).toBe(5);
    expect(ratingValue(root, 'Urges')).toBeNull();
    expect(sliderByLabel(root, 'Urges').props.accessibilityValue.text).toBe(
      'Not rated',
    );
    expect(pressableByLabel(root, 'Boredom').props.accessibilityState).toEqual(
      expect.objectContaining({ checked: true }),
    );
  });

  it('updates the existing row instead of inserting a second (upsert)', async () => {
    // From noon, so an hour later is still the same day.
    harness.time.setNow(new Date().setHours(12, 0, 0, 0));
    const first = await harness.data.journal.upsert({ mood: 2 });
    harness.time.advanceMs(3_600_000);

    const root = await mount();
    await setRating(root, 'Mood', 5);
    await press(root, 'Update check-in');

    const updated = await harness.data.journal.getToday();
    expect(updated?.mood).toBe(5);
    // Still exactly one entry for the day.
    expect(await harness.data.journal.countInRange(today(), today())).toBe(1);
    // First-write time preserved, update time advanced.
    expect(updated?.recordedAtMs).toBe(first.recordedAtMs);
    expect(updated?.updatedAtMs).toBe(first.updatedAtMs + 3_600_000);
  });

  it('clears a previously-saved rating through the Clear control', async () => {
    await harness.data.journal.upsert({ mood: 3, focusRating: 4 });

    const root = await mount();
    // A slider has no chosen box to tap twice, so clearing is explicit. It
    // appears only once there is a value to clear.
    expect(ratingValue(root, 'Mood')).toBe(3);
    await clearRating(root, 'Mood');
    expect(ratingValue(root, 'Mood')).toBeNull();
    await press(root, 'Update check-in');

    const updated = await harness.data.journal.getToday();
    // ...and the null actually reaches the database.
    expect(updated?.mood).toBeNull();
    expect(updated?.focusRating).toBe(4); // untouched
  });

  it('can discard unsaved changes without writing', async () => {
    await harness.data.journal.upsert({ mood: 2 });
    const root = await mount();

    await setRating(root, 'Mood', 5);
    expect(textOf(root)).toContain('Unsaved changes');

    await press(root, 'Discard changes');

    expect(textOf(root)).not.toContain('Unsaved changes');
    // Nothing was written.
    expect((await harness.data.journal.getToday())?.mood).toBe(2);
  });

  it('writes nothing if the user never taps save', async () => {
    const root = await mount();
    await setRating(root, 'Mood', 4);
    await press(root, 'Stress');

    expect(await harness.data.journal.getToday()).toBeNull();
  });

  it('deletes today’s entry after confirmation, leaving the day empty', async () => {
    await harness.data.journal.upsert({ mood: 4 });
    const alertSpy = jest
      .spyOn(Alert, 'alert')
      .mockImplementation(() => undefined);

    try {
      const root = await mount();
      await press(root, 'Delete entry');

      // Confirmation is required before anything is removed.
      expect(alertSpy).toHaveBeenCalledTimes(1);
      expect(await harness.data.journal.getToday()).not.toBeNull();

      const buttons = alertSpy.mock.calls[0][2] as AlertButton[];
      const destructive = buttons.find(button => button.text === 'Delete');
      await ReactTestRenderer.act(async () => {
        destructive?.onPress?.();
      });

      expect(await harness.data.journal.getToday()).toBeNull();
      expect(textOf(root)).toContain('Not checked in yet');
      expect(textOf(root)).toContain('Save check-in');
    } finally {
      alertSpy.mockRestore();
    }
  });

  it('survives a remount, reading the entry back from the database', async () => {
    const root = await mount();
    await setRating(root, 'Mood', 4);
    await setRating(root, 'Urges', 1);
    await press(root, 'Save check-in');

    await ReactTestRenderer.act(() => {
      tree.unmount();
    });

    // Fresh mount against the SAME database — as if the app restarted.
    const remounted = await mount();
    expect(textOf(remounted)).toContain('Update check-in');
    expect(ratingValue(remounted, 'Mood')).toBe(4);
    // 1 is "no urges" — a real answer, and it must round-trip as one rather
    // than coming back as "Not rated".
    expect(ratingValue(remounted, 'Urges')).toBe(1);
    expect(
      sliderByLabel(remounted, 'Urges').props.accessibilityValue.text,
    ).toBe('1 of 10');
    expect((await harness.data.journal.getToday())?.urgeIntensity).toBe(1);
  });

  describe('keeping today honest', () => {
    let appState: Array<(next: AppStateStatus) => void>;

    beforeEach(() => {
      appState = [];
      jest.spyOn(AppState, 'addEventListener').mockImplementation(((
        _type: string,
        listener: (next: AppStateStatus) => void,
      ) => {
        appState.push(listener);
        return {
          remove: () => {
            appState = appState.filter(entry => entry !== listener);
          },
        };
      }) as never);
      harness.time.setNow(new Date(2026, 2, 10, 23, 50));
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    const settle = () => ReactTestRenderer.act(async () => {});
    const reopenApp = async () => {
      await ReactTestRenderer.act(async () => {
        appState.forEach(listener => listener('active'));
      });
      await settle();
    };
    const visitElsewhere = async () => {
      await ReactTestRenderer.act(async () => navigation.navigate('Elsewhere'));
      await ReactTestRenderer.act(async () => navigation.goBack());
      await settle();
    };

    it('keeps unsaved changes through a visit to another screen', async () => {
      const root = await mount();
      await setRating(root, 'Mood', 6);
      await visitElsewhere();
      expect(ratingValue(root, 'Mood')).toBe(6);
      expect(textOf(root)).toContain('Unsaved changes');
    });

    it('moves to the new day when the app is reopened next morning', async () => {
      const root = await mount();
      await setRating(root, 'Mood', 6);
      await press(root, 'Save check-in');

      harness.time.setNow(new Date(2026, 2, 11, 8, 0));
      await reopenApp();

      expect(ratingValue(root, 'Mood')).toBeNull();
      expect(textOf(root)).toContain('Not checked in yet');
    });

    it('saves to the day on screen when midnight passes first', async () => {
      const root = await mount();
      await setRating(root, 'Mood', 6);
      harness.time.setNow(new Date(2026, 2, 11, 0, 5));
      await reopenApp();
      await press(root, 'Save check-in');

      expect((await harness.data.journal.getByDate('2026-03-10'))?.mood).toBe(
        6,
      );
      expect(await harness.data.journal.getByDate('2026-03-11')).toBeNull();
    });
  });

  it('keeps every change when two arrive before a render', async () => {
    const root = await mount();
    await press(root, 'Add a note');
    const mood = sliderByLabel(root, 'Mood');
    const note = root.findByType(TextInput);
    await ReactTestRenderer.act(async () => {
      mood.props.onAccessibilityAction({
        nativeEvent: { actionName: 'increment' },
      });
      note.props.onChangeText('typed at the same time');
    });
    expect(ratingValue(root, 'Mood')).toBe(1);
    expect(root.findByType(TextInput).props.value).toBe(
      'typed at the same time',
    );
  });
});

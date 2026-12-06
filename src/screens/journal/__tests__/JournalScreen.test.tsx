/**
 * End-to-end: Journal UI -> journalRepository -> real SQLite (node:sqlite).
 *
 * Nothing is mocked except the destructive-delete Alert. Every assertion about
 * what was saved is read back through the repository, so this is a genuine
 * proof that persistence works through the UI.
 */
import React from 'react';
import { Alert, Text, type AlertButton } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DataProvider } from '../../../data/DataProvider';
import { createTestDataLayer } from '../../../data/testing/createTestDataLayer';
import type { TestDataLayer } from '../../../data/testing/createTestDataLayer';
import { toLocalDate } from '../../../data/time/localDay';
import { JournalScreen } from '../JournalScreen';

const Stack = createNativeStackNavigator();
const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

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
            <NavigationContainer>
              <Stack.Navigator>
                <Stack.Screen
                  name="Journal"
                  component={JournalScreen}
                  options={{ headerShown: false }}
                />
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

    await press(root, 'Mood 4');
    await press(root, 'Focus 3');
    await press(root, 'Urges 1');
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

    // The controls show the stored selection.
    expect(pressableByLabel(root, 'Mood 2').props.accessibilityState).toEqual(
      expect.objectContaining({ selected: true }),
    );
    expect(pressableByLabel(root, 'Mood 4').props.accessibilityState).toEqual(
      expect.objectContaining({ selected: false }),
    );
    expect(pressableByLabel(root, 'Focus 5').props.accessibilityState).toEqual(
      expect.objectContaining({ selected: true }),
    );
    expect(pressableByLabel(root, 'Boredom').props.accessibilityState).toEqual(
      expect.objectContaining({ checked: true }),
    );
  });

  it('updates the existing row instead of inserting a second (upsert)', async () => {
    const first = await harness.data.journal.upsert({ mood: 2 });
    harness.time.advanceMs(3_600_000);

    const root = await mount();
    await press(root, 'Mood 5');
    await press(root, 'Update check-in');

    const updated = await harness.data.journal.getToday();
    expect(updated?.mood).toBe(5);
    // Still exactly one entry for the day.
    expect(await harness.data.journal.countInRange(today(), today())).toBe(1);
    // First-write time preserved, update time advanced.
    expect(updated?.recordedAtMs).toBe(first.recordedAtMs);
    expect(updated?.updatedAtMs).toBe(first.updatedAtMs + 3_600_000);
  });

  it('clears a previously-saved rating when it is deselected and saved', async () => {
    await harness.data.journal.upsert({ mood: 3, focusRating: 4 });

    const root = await mount();
    // Tapping the selected value again clears it...
    await press(root, 'Mood 3');
    await press(root, 'Update check-in');

    const updated = await harness.data.journal.getToday();
    // ...and the null actually reaches the database.
    expect(updated?.mood).toBeNull();
    expect(updated?.focusRating).toBe(4); // untouched
  });

  it('can discard unsaved changes without writing', async () => {
    await harness.data.journal.upsert({ mood: 2 });
    const root = await mount();

    await press(root, 'Mood 5');
    expect(textOf(root)).toContain('Unsaved changes');

    await press(root, 'Discard changes');

    expect(textOf(root)).not.toContain('Unsaved changes');
    // Nothing was written.
    expect((await harness.data.journal.getToday())?.mood).toBe(2);
  });

  it('writes nothing if the user never taps save', async () => {
    const root = await mount();
    await press(root, 'Mood 4');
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
    await press(root, 'Mood 4');
    await press(root, 'Urges 0');
    await press(root, 'Save check-in');

    await ReactTestRenderer.act(() => {
      tree.unmount();
    });

    // Fresh mount against the SAME database — as if the app restarted.
    const remounted = await mount();
    expect(textOf(remounted)).toContain('Update check-in');
    expect(
      pressableByLabel(remounted, 'Mood 4').props.accessibilityState,
    ).toEqual(expect.objectContaining({ selected: true }));
    // 0 is a real urge value and must round-trip, not read as "unset".
    expect(
      pressableByLabel(remounted, 'Urges 0').props.accessibilityState,
    ).toEqual(expect.objectContaining({ selected: true }));
    expect((await harness.data.journal.getToday())?.urgeIntensity).toBe(0);
  });
});

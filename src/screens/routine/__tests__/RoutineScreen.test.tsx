/**
 * End-to-end: Routine UI -> routineRepository -> real SQLite (node:sqlite).
 *
 * The central assertion set is the history one: editing or removing a block
 * must leave past completion records — and therefore past adherence — exactly
 * as they were.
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
import { WEEKDAY_BITS } from '../../../data/models';
import { addLocalDays, toLocalDate } from '../../../data/time/localDay';
import { RoutineScreen } from '../RoutineScreen';

const Stack = createNativeStackNavigator();
const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

type Instance = ReactTestRenderer.ReactTestInstance;

const today = () => toLocalDate();

/**
 * Flattens a Text subtree. Needed because the progress count nests a <Text>
 * inside a <Text> ("1" + " / 2"), and a shallow join would render the inner
 * element as "[object Object]".
 */
function flattenChildren(children: unknown): string {
  if (
    children === null ||
    children === undefined ||
    typeof children === 'boolean'
  ) {
    return '';
  }
  if (Array.isArray(children)) {
    return children.map(flattenChildren).join('');
  }
  if (typeof children === 'object' && 'props' in (children as object)) {
    return flattenChildren(
      (children as { props?: { children?: unknown } }).props?.children,
    );
  }
  return String(children);
}

function textOf(root: Instance): string {
  return root
    .findAllByType(Text)
    .map(node =>
      flattenChildren((node.props as { children?: unknown }).children),
    )
    .join(' | ');
}

describe('RoutineScreen (wired to the real persistence layer)', () => {
  let harness: TestDataLayer;
  let tree: ReactTestRenderer.ReactTestRenderer;

  async function mount() {
    await ReactTestRenderer.act(() => {
      tree = ReactTestRenderer.create(
        <DataProvider dataLayer={harness.data}>
          <SafeAreaProvider initialMetrics={METRICS}>
            <NavigationContainer>
              <Stack.Navigator>
                <Stack.Screen
                  name="Routine"
                  component={RoutineScreen}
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
    return matches[0];
  }

  async function press(root: Instance, label: string) {
    await ReactTestRenderer.act(async () => {
      find(root, label).props.onPress();
    });
    await ReactTestRenderer.act(async () => {});
  }

  async function type(root: Instance, label: string, value: string) {
    const input = root.findAll(
      node => node.props?.accessibilityLabel === label,
      { deep: true },
    )[0];
    await ReactTestRenderer.act(async () => {
      input.props.onChangeText(value);
    });
  }

  /** Seeds a block straight through the repository. */
  const seedBlock = (label: string, startMinute: number, sortOrder: number) =>
    harness.data.routine.saveBlock({
      label,
      kind: 'focus',
      startMinute,
      endMinute: startMinute + 60,
      sortOrder,
    });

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

  describe('a new user with no routine', () => {
    it('guides them to build one instead of showing an empty checklist', async () => {
      const root = await mount();
      const text = textOf(root);
      expect(text).toContain('No routine yet');
      expect(text).toContain('Build your routine');
      // No fake checklist, no "0 / 0".
      expect(text).not.toContain('0 / 0');
    });

    it('shows the config empty state with a first-block prompt', async () => {
      const root = await mount();
      await press(root, 'Edit routine');
      expect(textOf(root)).toContain('No blocks yet');
      expect(textOf(root)).toContain('Add your first block');
    });
  });

  describe('configuring the routine', () => {
    it('creates a block through the editor and persists it', async () => {
      const root = await mount();
      await press(root, 'Edit routine');
      await press(root, 'Add your first block');

      // Preset type fills the name and times; adjust the start by a step.
      await press(root, 'Focus');
      await type(root, 'Block name', 'Deep work');
      await press(root, 'Start later');
      await press(root, 'Add to routine');

      const blocks = await harness.data.routine.listBlocks();
      expect(blocks).toHaveLength(1);
      expect(blocks[0].label).toBe('Deep work');
      expect(blocks[0].kind).toBe('focus');
      expect(blocks[0].startMinute).toBe(10 * 60 + 15);
      expect(blocks[0].isEnabled).toBe(true);
      expect(textOf(root)).toContain('Deep work');
    });

    it('edits a block in place rather than adding another', async () => {
      const created = await seedBlock('Morning', 7 * 60, 0);

      const root = await mount();
      await press(root, 'Edit routine');
      await press(root, `Edit Morning, 07:00 – 08:00, Every day`);
      await type(root, 'Block name', 'Morning reset');
      await press(root, 'Save changes');

      const blocks = await harness.data.routine.listBlocks();
      expect(blocks).toHaveLength(1);
      expect(blocks[0].id).toBe(created.id);
      expect(blocks[0].label).toBe('Morning reset');
    });

    it('reorders blocks and persists the new order', async () => {
      await seedBlock('First', 7 * 60, 0);
      await seedBlock('Second', 9 * 60, 1);

      const root = await mount();
      await press(root, 'Edit routine');
      await press(root, 'Move Second up');

      const blocks = await harness.data.routine.listBlocks();
      expect(blocks.map(b => b.label)).toEqual(['Second', 'First']);
    });

    it('refuses to save a block with no name', async () => {
      const root = await mount();
      await press(root, 'Edit routine');
      await press(root, 'Add your first block');
      await type(root, 'Block name', '   ');

      expect(textOf(root)).toContain('Give the block a name');
      expect(find(root, 'Add to routine').props.accessibilityState).toEqual(
        expect.objectContaining({ disabled: true }),
      );
      expect(await harness.data.routine.listBlocks()).toHaveLength(0);
    });
  });

  describe("today's checklist", () => {
    it('shows every block in one card, with its time, and what is next', async () => {
      const midday = new Date();
      midday.setHours(12, 0, 0, 0);
      harness.time.setNow(midday.getTime());
      const morning = await seedBlock('Morning', 7 * 60, 0);
      await seedBlock('Reading', 13 * 60, 1);
      await seedBlock('Wind-down', 21 * 60, 2);
      await harness.data.routine.setCompletion(morning.id, 'done');

      const root = await mount();
      const text = textOf(root);
      expect(text).toContain('1 of 3 | Kept');
      expect(text).toContain('Next block at 13:00. | Two left today.');
      expect(
        root.findAll(
          node =>
            typeof node.type === 'string' &&
            node.props.testID === 'checklist-row',
        ),
      ).toHaveLength(3);
    });

    it('writes a completion row keyed on the local day', async () => {
      const created = await seedBlock('Morning', 7 * 60, 0);

      const root = await mount();
      await press(root, 'Morning, 07:00 – 08:00');

      const completions = await harness.data.routine.getCompletions(today());
      expect(completions).toHaveLength(1);
      expect(completions[0]).toMatchObject({
        localDate: today(),
        blockId: created.id,
        status: 'done',
      });
      expect(textOf(root)).toContain('1 of 1');
    });

    it('un-checking removes the record rather than storing "not done"', async () => {
      await seedBlock('Morning', 7 * 60, 0);
      const root = await mount();

      await press(root, 'Morning, 07:00 – 08:00');
      expect(await harness.data.routine.getCompletions(today())).toHaveLength(
        1,
      );

      await press(root, 'Morning, 07:00 – 08:00');
      expect(await harness.data.routine.getCompletions(today())).toHaveLength(
        0,
      );
    });

    it('feeds the adherence Home reads', async () => {
      await seedBlock('Morning', 7 * 60, 0);
      await seedBlock('Deep work', 10 * 60, 1);

      const root = await mount();
      await press(root, 'Morning, 07:00 – 08:00');

      const adherence = await harness.data.routine.getAdherence(
        today(),
        today(),
      );
      expect(adherence).toEqual([
        {
          localDate: today(),
          done: 1,
          skipped: 0,
          missed: 0,
          recorded: 1,
        },
      ]);
      expect(textOf(root)).toContain('1 of 2');
    });

    it('excludes a weekday-only block from a weekend day', async () => {
      // Saturday bit only, so it can never match a weekday.
      await harness.data.routine.saveBlock({
        label: 'Weekend only',
        kind: 'custom',
        startMinute: 600,
        endMinute: 660,
        daysOfWeek: WEEKDAY_BITS.saturday,
      });

      const root = await mount();
      const text = textOf(root);
      const weekday = new Date().getDay(); // 0 = Sunday, 6 = Saturday

      if (weekday === 6) {
        expect(text).toContain('Weekend only');
      } else {
        // Blocks exist, but none today — a distinct state from "no routine".
        expect(text).toContain('Nothing scheduled today');
        expect(text).not.toContain('No routine yet');
      }
    });
  });

  describe('editing the routine does not rewrite history', () => {
    it('keeps a past completion when the block is renamed and retimed', async () => {
      const created = await seedBlock('Morning', 7 * 60, 0);
      const past = addLocalDays(today(), -5);
      await harness.data.routine.setCompletion(created.id, 'done', {
        localDate: past,
      });

      const before = await harness.data.routine.getCompletions(past);
      expect(before).toHaveLength(1);

      const root = await mount();
      await press(root, 'Edit routine');
      await press(root, 'Edit Morning, 07:00 – 08:00, Every day');
      await type(root, 'Block name', 'Completely different');
      await press(root, 'Start later');
      await press(root, 'Save changes');

      // The configuration changed...
      expect((await harness.data.routine.listBlocks())[0].label).toBe(
        'Completely different',
      );
      // ...and the past record is untouched.
      expect(await harness.data.routine.getCompletions(past)).toEqual(before);
      expect(await harness.data.routine.getAdherence(past, past)).toEqual([
        { localDate: past, done: 1, skipped: 0, missed: 0, recorded: 1 },
      ]);
    });

    it('keeps past completions when a block is removed from the routine', async () => {
      const created = await seedBlock('Morning', 7 * 60, 0);
      const past = addLocalDays(today(), -3);
      await harness.data.routine.setCompletion(created.id, 'done', {
        localDate: past,
      });

      const root = await mount();
      await press(root, 'Edit routine');
      await press(root, 'Edit Morning, 07:00 – 08:00, Every day');
      await press(root, 'Remove from routine');

      // Gone from the configuration and from today's checklist...
      expect(await harness.data.routine.listBlocks()).toHaveLength(0);
      expect(textOf(root)).toContain('No blocks yet');

      // ...but the history survives, because removal disables rather than
      // deletes. A hard delete would cascade these rows away.
      expect(await harness.data.routine.getCompletions(past)).toHaveLength(1);
      expect(await harness.data.routine.getAdherence(past, past)).toEqual([
        { localDate: past, done: 1, skipped: 0, missed: 0, recorded: 1 },
      ]);
      // The block itself is retained, disabled, so history stays resolvable.
      const archived = await harness.data.routine.listBlocks({
        includeDisabled: true,
      });
      expect(archived).toHaveLength(1);
      expect(archived[0].isEnabled).toBe(false);
    });

    it('confirms why: a hard delete DOES cascade history away', async () => {
      // Documents the hazard the UI deliberately avoids.
      const created = await seedBlock('Morning', 7 * 60, 0);
      const past = addLocalDays(today(), -2);
      await harness.data.routine.setCompletion(created.id, 'done', {
        localDate: past,
      });
      expect(await harness.data.routine.getCompletions(past)).toHaveLength(1);

      await harness.data.routine.deleteBlock(created.id);

      expect(await harness.data.routine.getCompletions(past)).toHaveLength(0);
      expect(await harness.data.routine.getAdherence(past, past)).toEqual([]);
    });

    it('does not create completion rows for past days when a block is added', async () => {
      const past = addLocalDays(today(), -4);
      const root = await mount();
      await press(root, 'Edit routine');
      await press(root, 'Add your first block');
      await press(root, 'Add to routine');

      expect(await harness.data.routine.getCompletions(past)).toHaveLength(0);
      expect(
        await harness.data.routine.getAdherence(
          addLocalDays(today(), -30),
          today(),
        ),
      ).toEqual([]);
    });
  });
});

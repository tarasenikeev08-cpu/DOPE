import {
  createTestDataLayer,
  type TestDataLayer,
} from '../../../data/testing/createTestDataLayer';
import { applyStarterRoutine } from '../applyStarterRoutine';
import { STARTER_BLOCKS } from '../onboardingContent';

const ALL = STARTER_BLOCKS.map(block => block.id);

describe('applyStarterRoutine', () => {
  let harness: TestDataLayer;

  beforeEach(async () => {
    harness = await createTestDataLayer({ at: new Date() });
  });

  afterEach(async () => {
    await harness.dispose();
  });

  it('creates the selected blocks in order', async () => {
    const result = await applyStarterRoutine(harness.data, ALL);

    expect(result).toEqual({ created: 3, skipped: 0 });
    const blocks = await harness.data.routine.listBlocks();
    expect(blocks.map(block => block.label)).toEqual(
      STARTER_BLOCKS.map(block => block.input.label),
    );
    expect(blocks.map(block => block.sortOrder)).toEqual([0, 1, 2]);
  });

  it('creates only what was selected', async () => {
    await applyStarterRoutine(harness.data, [STARTER_BLOCKS[1].id]);
    const blocks = await harness.data.routine.listBlocks();
    expect(blocks.map(block => block.label)).toEqual([
      STARTER_BLOCKS[1].input.label,
    ]);
  });

  it('creates nothing when nothing is selected', async () => {
    expect(await applyStarterRoutine(harness.data, [])).toEqual({
      created: 0,
      skipped: 0,
    });
    expect(await harness.data.routine.listBlocks()).toHaveLength(0);
  });

  it('is idempotent — running twice does not duplicate the routine', async () => {
    // Back navigation makes a second pass genuinely reachable.
    await applyStarterRoutine(harness.data, ALL);
    const second = await applyStarterRoutine(harness.data, ALL);

    expect(second).toEqual({ created: 0, skipped: 3 });
    expect(await harness.data.routine.listBlocks()).toHaveLength(3);
  });

  it('does not add a second block with a label the user already uses', async () => {
    await harness.data.routine.saveBlock({
      label: STARTER_BLOCKS[0].input.label,
      kind: 'custom',
      startMinute: 300,
      endMinute: 360,
    });

    const result = await applyStarterRoutine(harness.data, ALL);
    expect(result).toEqual({ created: 2, skipped: 1 });

    const blocks = await harness.data.routine.listBlocks();
    expect(
      blocks.filter(b => b.label === STARTER_BLOCKS[0].input.label),
    ).toHaveLength(1);
    // The user's own version is left exactly as it was.
    expect(
      blocks.find(b => b.label === STARTER_BLOCKS[0].input.label)?.startMinute,
    ).toBe(300);
  });

  it('counts a REMOVED starter as taken, so it cannot silently return', async () => {
    await applyStarterRoutine(harness.data, ALL);
    const [first] = await harness.data.routine.listBlocks();
    // Soft-remove it, the way the routine screen does.
    await harness.data.routine.saveBlock({
      id: first.id,
      label: first.label,
      kind: first.kind,
      startMinute: first.startMinute,
      endMinute: first.endMinute,
      isEnabled: false,
    });

    const result = await applyStarterRoutine(harness.data, ALL);
    expect(result.created).toBe(0);
    expect(
      await harness.data.routine.listBlocks({ includeDisabled: true }),
    ).toHaveLength(3);
  });

  it('appends after blocks the user already has', async () => {
    await harness.data.routine.saveBlock({
      label: 'Dog walk',
      kind: 'custom',
      startMinute: 420,
      endMinute: 450,
    });

    await applyStarterRoutine(harness.data, ALL);
    const blocks = await harness.data.routine.listBlocks();
    expect(blocks[0].label).toBe('Dog walk');
    expect(blocks).toHaveLength(4);
  });
});

import {
  EVERY_DAY,
  WEEKDAYS_ONLY,
  type RoutineBlock,
} from '../../../data/models';
import {
  applyKind,
  deriveChecklist,
  draftFromBlock,
  newDraft,
  reorderedIds,
  stepEnd,
  stepStart,
  TIME_STEP_MINUTES,
  validateDraft,
} from '../routineViewModel';

const block = (over: Partial<RoutineBlock> = {}): RoutineBlock => ({
  id: 'rb_1',
  label: 'No-phone morning',
  kind: 'no_phone',
  startMinute: 7 * 60,
  endMinute: 8 * 60,
  daysOfWeek: EVERY_DAY,
  sortOrder: 0,
  isEnabled: true,
  createdAtMs: 0,
  updatedAtMs: 0,
  ...over,
});

describe('drafts', () => {
  it('starts a new draft from the chosen type preset', () => {
    const draft = newDraft('focus');
    expect(draft.id).toBeUndefined();
    expect(draft.kind).toBe('focus');
    expect(draft.label).toBe('Focus block');
    expect(draft.daysOfWeek).toBe(EVERY_DAY);
  });

  it('round-trips an existing block', () => {
    const existing = block({ label: 'Deep work', daysOfWeek: WEEKDAYS_ONLY });
    expect(draftFromBlock(existing)).toEqual({
      id: 'rb_1',
      label: 'Deep work',
      kind: 'no_phone',
      startMinute: 420,
      endMinute: 480,
      daysOfWeek: WEEKDAYS_ONLY,
    });
  });

  it('re-suggests the label when the type changes and the label is untouched', () => {
    const draft = newDraft('no_phone');
    expect(applyKind(draft, 'wind_down').label).toBe('Wind-down');
  });

  it('never overwrites a label the user has typed', () => {
    const draft = { ...newDraft('no_phone'), label: 'Dog walk' };
    const next = applyKind(draft, 'focus');
    expect(next.kind).toBe('focus');
    expect(next.label).toBe('Dog walk');
  });

  it('fills an emptied label from the new preset', () => {
    const draft = { ...newDraft('no_phone'), label: '' };
    expect(applyKind(draft, 'focus').label).toBe('Focus block');
  });

  it('adopts the new preset times on an untouched new draft', () => {
    const next = applyKind(newDraft('no_phone'), 'focus');
    expect(next.startMinute).toBe(10 * 60);
    expect(next.endMinute).toBe(12 * 60);
  });

  it('keeps times the user has already adjusted', () => {
    const draft = { ...newDraft('no_phone'), startMinute: 500, endMinute: 560 };
    const next = applyKind(draft, 'focus');
    expect(next.kind).toBe('focus');
    expect(next.startMinute).toBe(500);
    expect(next.endMinute).toBe(560);
  });

  it('changes only the type when editing an existing block', () => {
    const existing = draftFromBlock(block({ label: 'No-phone morning' }));
    const next = applyKind(existing, 'focus');
    expect(next.kind).toBe('focus');
    // Label and times of a block already in the routine are left alone.
    expect(next.label).toBe('No-phone morning');
    expect(next.startMinute).toBe(7 * 60);
    expect(next.endMinute).toBe(8 * 60);
  });
});

describe('time stepping', () => {
  it('moves in quarter hours', () => {
    const draft = newDraft('focus'); // 10:00 - 12:00
    expect(stepStart(draft, TIME_STEP_MINUTES).startMinute).toBe(10 * 60 + 15);
    expect(stepEnd(draft, -TIME_STEP_MINUTES).endMinute).toBe(11 * 60 + 45);
  });

  it('clamps the start to the start of the day', () => {
    const draft = { ...newDraft('focus'), startMinute: 0, endMinute: 60 };
    expect(stepStart(draft, -TIME_STEP_MINUTES).startMinute).toBe(0);
  });

  it('clamps the end to midnight', () => {
    const draft = { ...newDraft('focus'), startMinute: 1380, endMinute: 1440 };
    expect(stepEnd(draft, TIME_STEP_MINUTES).endMinute).toBe(1440);
  });

  it('pushes the end along so the window never inverts', () => {
    const draft = { ...newDraft('focus'), startMinute: 600, endMinute: 615 };
    const next = stepStart(draft, TIME_STEP_MINUTES);
    expect(next.startMinute).toBe(615);
    expect(next.endMinute).toBe(630);
    expect(validateDraft(next)).toBeNull();
  });

  it('never lets the end fall to or below the start', () => {
    const draft = { ...newDraft('focus'), startMinute: 600, endMinute: 615 };
    expect(stepEnd(draft, -TIME_STEP_MINUTES).endMinute).toBe(615);
  });
});

describe('validateDraft', () => {
  it('accepts a sound draft', () => {
    expect(validateDraft(newDraft('focus'))).toBeNull();
  });

  it('requires a name', () => {
    expect(validateDraft({ ...newDraft('custom'), label: '   ' })).toMatch(
      /name/i,
    );
  });

  it('requires the end to be after the start', () => {
    expect(
      validateDraft({ ...newDraft('focus'), startMinute: 600, endMinute: 600 }),
    ).toMatch(/after the start/i);
  });
});

describe('deriveChecklist', () => {
  const a = block({ id: 'a', label: 'Morning' });
  const b = block({ id: 'b', label: 'Deep work', sortOrder: 1 });

  it('guides a user who has no routine at all', () => {
    const checklist = deriveChecklist([], [], 0);
    expect(checklist.state).toBe('no-routine');
    expect(checklist.total).toBe(0);
  });

  it('distinguishes "nothing scheduled today" from "no routine"', () => {
    // Blocks exist, but none match today's weekday.
    const checklist = deriveChecklist([], [], 2);
    expect(checklist.state).toBe('none-today');
  });

  it('marks completion from the stored rows', () => {
    const checklist = deriveChecklist(
      [a, b],
      [
        {
          localDate: '2026-06-15',
          blockId: 'a',
          status: 'done',
          completedAtMs: 1,
          updatedAtMs: 1,
        },
      ],
      2,
    );
    expect(checklist.state).toBe('ready');
    expect(checklist.total).toBe(2);
    expect(checklist.doneCount).toBe(1);
    expect(checklist.items[0].isDone).toBe(true);
    expect(checklist.items[1].isDone).toBe(false);
    expect(checklist.items[1].status).toBeNull();
  });

  it('does not count skipped or missed as done', () => {
    const checklist = deriveChecklist(
      [a, b],
      [
        {
          localDate: '2026-06-15',
          blockId: 'a',
          status: 'skipped',
          completedAtMs: null,
          updatedAtMs: 1,
        },
        {
          localDate: '2026-06-15',
          blockId: 'b',
          status: 'missed',
          completedAtMs: null,
          updatedAtMs: 1,
        },
      ],
      2,
    );
    expect(checklist.doneCount).toBe(0);
    expect(checklist.items.map(i => i.status)).toEqual(['skipped', 'missed']);
  });
});

describe('reorderedIds', () => {
  const blocks = [block({ id: 'a' }), block({ id: 'b' }), block({ id: 'c' })];

  it('swaps with the neighbour above and below', () => {
    expect(reorderedIds(blocks, 'b', -1)).toEqual(['b', 'a', 'c']);
    expect(reorderedIds(blocks, 'b', 1)).toEqual(['a', 'c', 'b']);
  });

  it('is a no-op at the ends', () => {
    expect(reorderedIds(blocks, 'a', -1)).toEqual(['a', 'b', 'c']);
    expect(reorderedIds(blocks, 'c', 1)).toEqual(['a', 'b', 'c']);
  });

  it('is a no-op for an unknown id', () => {
    expect(reorderedIds(blocks, 'zzz', 1)).toEqual(['a', 'b', 'c']);
  });
});

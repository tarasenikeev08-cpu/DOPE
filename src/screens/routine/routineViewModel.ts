/**
 * Routine — pure state and derivation. No queries here (see useRoutine.ts).
 */
import {
  EVERY_DAY,
  ROUTINE_BLOCK_KINDS,
  WEEKDAYS_ONLY,
  type RoutineBlock,
  type RoutineBlockKind,
  type RoutineCompletion,
  type RoutineCompletionStatus,
} from '../../data/models';
import { countWord, type Nudge, type RoutineAhead } from '../../utils/dayNudge';
import { formatMinuteOfDay } from '../../utils/formatTime';

/** Steppers move in quarter hours: enough control, few taps. */
export const TIME_STEP_MINUTES = 15;
export const MAX_START_MINUTE = 1439;
export const MAX_END_MINUTE = 1440;
export const LABEL_MAX_LENGTH = 40;

/**
 * Preset kinds. Picking one also suggests its label, so creating the common
 * blocks is a single tap rather than typing.
 *
 * `kind` is not decoration: no_phone / focus / wind_down are the windows
 * blocking will apply to once it is built, and `custom` is not one.
 */
export const KIND_PRESETS: {
  kind: RoutineBlockKind;
  label: string;
  suggestedLabel: string;
  defaultStart: number;
  defaultEnd: number;
}[] = [
  {
    kind: 'no_phone',
    label: 'No phone',
    suggestedLabel: 'No-phone morning',
    defaultStart: 7 * 60,
    defaultEnd: 8 * 60,
  },
  {
    kind: 'focus',
    label: 'Focus',
    suggestedLabel: 'Focus block',
    defaultStart: 10 * 60,
    defaultEnd: 12 * 60,
  },
  {
    kind: 'wind_down',
    label: 'Wind down',
    suggestedLabel: 'Wind-down',
    defaultStart: 21 * 60 + 30,
    defaultEnd: 22 * 60 + 30,
  },
  {
    kind: 'custom',
    label: 'Custom',
    suggestedLabel: '',
    defaultStart: 9 * 60,
    defaultEnd: 10 * 60,
  },
];

export const DAY_OPTIONS = [
  { value: EVERY_DAY, label: 'Every day' },
  { value: WEEKDAYS_ONLY, label: 'Weekdays' },
] as const;

/** The editor's working copy of a block. */
export type BlockDraft = {
  /** Absent for a new block. */
  id?: string;
  label: string;
  kind: RoutineBlockKind;
  startMinute: number;
  endMinute: number;
  daysOfWeek: number;
};

export function newDraft(kind: RoutineBlockKind = 'no_phone'): BlockDraft {
  const preset =
    KIND_PRESETS.find(option => option.kind === kind) ?? KIND_PRESETS[0];
  return {
    label: preset.suggestedLabel,
    kind: preset.kind,
    startMinute: preset.defaultStart,
    endMinute: preset.defaultEnd,
    daysOfWeek: EVERY_DAY,
  };
}

export function draftFromBlock(block: RoutineBlock): BlockDraft {
  return {
    id: block.id,
    label: block.label,
    kind: block.kind,
    startMinute: block.startMinute,
    endMinute: block.endMinute,
    daysOfWeek: block.daysOfWeek,
  };
}

/**
 * Switching type adopts that preset's label and times — but only for a NEW
 * block, and only for fields the user has not already changed.
 *
 * Two rules, both about not destroying intent:
 *  - a label the user typed, or times they adjusted, are never overwritten;
 *  - when EDITING an existing block, changing its type only changes the type.
 *    Silently moving the times of a block already in someone's routine would be
 *    worse than making them set it again.
 */
export function applyKind(
  draft: BlockDraft,
  kind: RoutineBlockKind,
): BlockDraft {
  const preset =
    KIND_PRESETS.find(option => option.kind === kind) ?? KIND_PRESETS[0];

  if (draft.id !== undefined) {
    return { ...draft, kind };
  }

  const labelIsUntouched =
    draft.label.trim() === '' ||
    KIND_PRESETS.some(option => option.suggestedLabel === draft.label.trim());
  const timesAreUntouched = KIND_PRESETS.some(
    option =>
      option.defaultStart === draft.startMinute &&
      option.defaultEnd === draft.endMinute,
  );

  return {
    ...draft,
    kind,
    label: labelIsUntouched ? preset.suggestedLabel : draft.label,
    startMinute: timesAreUntouched ? preset.defaultStart : draft.startMinute,
    endMinute: timesAreUntouched ? preset.defaultEnd : draft.endMinute,
  };
}

export function stepStart(draft: BlockDraft, deltaMinutes: number): BlockDraft {
  const startMinute = clamp(
    draft.startMinute + deltaMinutes,
    0,
    MAX_START_MINUTE,
  );
  // Keep the window valid by pushing the end along with the start.
  const endMinute = Math.max(
    draft.endMinute,
    Math.min(MAX_END_MINUTE, startMinute + TIME_STEP_MINUTES),
  );
  return { ...draft, startMinute, endMinute };
}

export function stepEnd(draft: BlockDraft, deltaMinutes: number): BlockDraft {
  const endMinute = clamp(
    draft.endMinute + deltaMinutes,
    draft.startMinute + TIME_STEP_MINUTES,
    MAX_END_MINUTE,
  );
  return { ...draft, endMinute };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Returns a message when the draft cannot be saved, or null when it can. */
export function validateDraft(draft: BlockDraft): string | null {
  if (draft.label.trim() === '') {
    return 'Give the block a name.';
  }
  if (!ROUTINE_BLOCK_KINDS.includes(draft.kind)) {
    return 'Pick a block type.';
  }
  if (draft.endMinute <= draft.startMinute) {
    return 'The end time has to be after the start.';
  }
  return null;
}

// ── Today's checklist ───────────────────────────────────────────────────────

export type ChecklistItem = {
  block: RoutineBlock;
  /** null when nothing has been recorded for this block today. */
  status: RoutineCompletionStatus | null;
  isDone: boolean;
};

export type ChecklistState =
  /** No blocks configured at all — guide the user to build a routine. */
  | 'no-routine'
  /** Blocks exist, but none are scheduled for today's weekday. */
  | 'none-today'
  | 'ready';

export type TodayChecklist = {
  state: ChecklistState;
  items: ChecklistItem[];
  doneCount: number;
  total: number;
};

export function deriveChecklist(
  todayBlocks: RoutineBlock[],
  completions: RoutineCompletion[],
  configuredBlockCount: number,
): TodayChecklist {
  const byBlockId = new Map(
    completions.map(completion => [completion.blockId, completion]),
  );

  const items: ChecklistItem[] = todayBlocks.map(block => {
    const completion = byBlockId.get(block.id) ?? null;
    return {
      block,
      status: completion?.status ?? null,
      isDone: completion?.status === 'done',
    };
  });

  const state: ChecklistState =
    configuredBlockCount === 0
      ? 'no-routine'
      : items.length === 0
      ? 'none-today'
      : 'ready';

  return {
    state,
    items,
    doneCount: items.filter(item => item.isDone).length,
    total: items.length,
  };
}

/** Moves a block one place up or down, returning the new id order. */
export function reorderedIds(
  blocks: RoutineBlock[],
  blockId: string,
  direction: -1 | 1,
): string[] {
  const ids = blocks.map(block => block.id);
  const index = ids.indexOf(blockId);
  const target = index + direction;
  if (index === -1 || target < 0 || target >= ids.length) {
    return ids;
  }
  const next = [...ids];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

/**
 * What is next and how many are left, under the list.
 *
 * Shorter than Home's version of the same thing: the blocks are right above it,
 * so it does not have to name them.
 */
export function routineNudge(ahead: RoutineAhead): Nudge {
  const { left, next, isOnNow, unmarkedPast } = ahead;
  if (next) {
    return [
      isOnNow
        ? `${next.label} is on now.`
        : `Next block at ${formatMinuteOfDay(next.startMinute)}.`,
      `${countWord(left)} left today.`,
    ];
  }
  return unmarkedPast > 0
    ? ['Nothing left today.', `${countWord(unmarkedPast)} not marked.`]
    : ['Nothing left today.', null];
}

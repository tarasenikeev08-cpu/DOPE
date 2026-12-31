/**
 * Routine — real reads and writes through routineRepository.
 *
 * HISTORY IS NOT REWRITTEN. `routine_completions.block_id` is declared
 * ON DELETE CASCADE, so calling `deleteBlock` would silently destroy every past
 * completion for that block and change historical adherence. "Remove" therefore
 * DISABLES the block (`isEnabled: false`) instead: it disappears from the config
 * and from today's checklist, while every completion row it ever produced stays
 * exactly as recorded. Editing a block's label, times or days likewise only
 * changes the configuration going forward — completion rows are keyed by
 * (local_date, block_id) and are never touched by a config write.
 */
import { useCallback, useState } from 'react';
import { useDayFocusEffect } from '../../utils/useDayFocusEffect';
import { useDataLayer } from '../../data/DataProvider';
import { useFocusScoreSync } from '../../scoring/FocusScoreSync';
import type { DataLayer } from '../../data';
import type { LocalDate, RoutineBlock } from '../../data/models';
import { localMinuteOfDay, todayLocal } from '../../data/time/localDay';
import {
  deriveChecklist,
  reorderedIds,
  type BlockDraft,
  type TodayChecklist,
} from './routineViewModel';

export type RoutineSnapshot = {
  today: LocalDate;
  /** Enabled blocks, in configured order. */
  blocks: RoutineBlock[];
  checklist: TodayChecklist;
  /** When this was read, so the bar can mark the block that is on now. */
  nowMinute: number;
};

async function readRoutine(data: DataLayer): Promise<RoutineSnapshot> {
  const today = todayLocal();
  const [blocks, todayBlocks, completions] = await Promise.all([
    data.routine.listBlocks(),
    // Respects each block's weekday mask, so a weekday-only block does not
    // appear in Saturday's checklist.
    data.routine.listBlocksForDate(today),
    data.routine.getCompletions(today),
  ]);
  return {
    today,
    blocks,
    checklist: deriveChecklist(todayBlocks, completions, blocks.length),
    nowMinute: localMinuteOfDay(data.nowMs(), data.timeZone()),
  };
}

export type RoutineState = {
  status: 'loading' | 'ready' | 'error';
  message: string | null;
  snapshot: RoutineSnapshot | null;
  /** True while a write is in flight. */
  busy: boolean;
};

export type RoutineActions = {
  reload: () => Promise<void>;
  saveBlock: (draft: BlockDraft) => Promise<void>;
  /** Soft-removes a block, preserving its completion history. */
  removeBlock: (block: RoutineBlock) => Promise<void>;
  moveBlock: (blockId: string, direction: -1 | 1) => Promise<void>;
  toggleDone: (blockId: string, isDone: boolean) => Promise<void>;
};

export function useRoutine(): [RoutineState, RoutineActions] {
  const data = useDataLayer();
  const { refresh: refreshFocusScore } = useFocusScoreSync();
  const [state, setState] = useState<RoutineState>({
    status: 'loading',
    message: null,
    snapshot: null,
    busy: false,
  });

  const load = useCallback(async () => {
    try {
      const snapshot = await readRoutine(data);
      setState(current => ({
        ...current,
        status: 'ready',
        message: null,
        snapshot,
      }));
    } catch (cause) {
      setState(current => ({
        ...current,
        status: 'error',
        message: (cause as Error).message,
      }));
    }
  }, [data]);

  useDayFocusEffect(
    useCallback(() => {
      let cancelled = false;
      readRoutine(data)
        .then(snapshot => {
          if (!cancelled) {
            setState({
              status: 'ready',
              message: null,
              snapshot,
              busy: false,
            });
          }
        })
        .catch((cause: unknown) => {
          if (!cancelled) {
            setState(current => ({
              ...current,
              status: 'error',
              message: (cause as Error).message,
            }));
          }
        });
      return () => {
        cancelled = true;
      };
    }, [data]),
  );

  /** Runs a write, then re-reads so the UI reflects what was actually stored. */
  const mutate = useCallback(
    async (write: () => Promise<unknown>) => {
      setState(current => ({ ...current, busy: true, message: null }));
      try {
        await write();
        await load();
        // Ticking a block, and editing the routine itself, both change what
        // today's score is computed from.
        refreshFocusScore();
      } catch (cause) {
        setState(current => ({
          ...current,
          status: 'error',
          message: (cause as Error).message,
        }));
      } finally {
        setState(current => ({ ...current, busy: false }));
      }
    },
    [load, refreshFocusScore],
  );

  const actions: RoutineActions = {
    reload: load,

    saveBlock: draft =>
      mutate(() =>
        data.routine.saveBlock({
          id: draft.id,
          label: draft.label.trim(),
          kind: draft.kind,
          startMinute: draft.startMinute,
          endMinute: draft.endMinute,
          daysOfWeek: draft.daysOfWeek,
        }),
      ),

    removeBlock: block =>
      mutate(() =>
        // Soft delete: see the note at the top of this file.
        data.routine.saveBlock({
          id: block.id,
          label: block.label,
          kind: block.kind,
          startMinute: block.startMinute,
          endMinute: block.endMinute,
          daysOfWeek: block.daysOfWeek,
          isEnabled: false,
        }),
      ),

    moveBlock: (blockId, direction) =>
      mutate(() => {
        const blocks = state.snapshot?.blocks ?? [];
        return data.routine.reorderBlocks(
          reorderedIds(blocks, blockId, direction),
        );
      }),

    toggleDone: (blockId, isDone) =>
      mutate(() =>
        isDone
          ? // Unchecking removes the record rather than storing a "not done"
            // status, so an untouched block and an un-ticked one read alike.
            data.routine.clearCompletion(todayLocal(), blockId)
          : // localDate omitted: the repository keys it to the user's local day.
            data.routine.setCompletion(blockId, 'done'),
      ),
  };

  return [state, actions];
}

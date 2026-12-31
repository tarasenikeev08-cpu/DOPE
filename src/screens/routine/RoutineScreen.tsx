/**
 * Daily routine — WIRED to the real persistence layer.
 *
 * Two states behind one control in the header:
 *   today    — how much of today is kept, the blocks to tick, and what is next.
 *              Each tick writes a routine_completions row keyed on the LOCAL
 *              day, so it feeds the adherence Home already reads.
 *   editing  — the configuration itself: add, edit, reorder, remove.
 *
 * HISTORY: removing a block disables it rather than deleting it, so past
 * completion records (and therefore past adherence) are never rewritten. See
 * useRoutine.ts for why that matters.
 *
 * LAYOUT: sizes as % of 390x844 via wp()/hp(). The number, the segments and
 * the card share both margins, and the whole page scrolls as one.
 */
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Screen, ScreenScroll } from '../../components/layout/Screen';
import { ScreenHeader } from '../../components/layout/ScreenHeader';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { EmptyState } from '../../components/EmptyState';
import { Headline } from '../../components/Headline';
import { NudgeLines } from '../../components/NudgeLines';
import { RoutineSegments } from '../../components/RoutineSegments';
import { TextAction } from '../../components/TextAction';
import { useTabBarClearance } from '../../navigation/tabBarMetrics';
import { colors, spacing, typography } from '../../theme';
import { hp, wp } from '../../utils/proportions';
import { routineAhead } from '../../utils/dayNudge';
import { routineSegmentStatus } from '../../utils/routineSegment';
import type { RoutineBlock } from '../../data/models';
import { BlockConfigRow } from './components/BlockConfigRow';
import { BlockEditorSheet } from './components/BlockEditorSheet';
import { ChecklistRow } from './components/ChecklistRow';
import {
  draftFromBlock,
  newDraft,
  routineNudge,
  type BlockDraft,
  type TodayChecklist,
} from './routineViewModel';
import { useRoutine } from './useRoutine';

export function RoutineScreen() {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState<BlockDraft | null>(null);
  const [state, actions] = useRoutine();
  const clearance = useTabBarClearance();

  const snapshot = state.snapshot;
  const blocks = snapshot?.blocks ?? [];

  const openNew = () => setDraft(newDraft());
  const openEdit = (block: RoutineBlock) => setDraft(draftFromBlock(block));
  const closeEditor = () => setDraft(null);

  const saveDraft = async () => {
    if (!draft) {
      return;
    }
    await actions.saveBlock(draft);
    setDraft(null);
  };

  const removeDraftBlock = async () => {
    const target = blocks.find(block => block.id === draft?.id);
    if (!target) {
      return;
    }
    await actions.removeBlock(target);
    setDraft(null);
  };

  return (
    <Screen section="routine" edges={['top', 'left', 'right']} wide>
      <ScreenScroll
        contentContainerStyle={{ paddingBottom: clearance + hp(spacing.lg) }}
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader
          title={isEditing ? 'Edit routine' : 'Routine'}
          trailing={
            <TextAction
              onPress={() => setIsEditing(editing => !editing)}
              accessibilityLabel={
                isEditing ? 'Done editing routine' : 'Edit routine'
              }
            >
              {isEditing ? 'Done' : 'Edit'}
            </TextAction>
          }
        />

        {state.status === 'error' && state.message ? (
          <Text style={styles.error}>{state.message}</Text>
        ) : null}

        <View style={styles.body}>
          {!snapshot ? (
            state.status === 'loading' ? (
              <EmptyState title="Loading…" />
            ) : null
          ) : isEditing ? (
            <ConfigList
              blocks={blocks}
              busy={state.busy}
              onEdit={openEdit}
              onMove={actions.moveBlock}
              onCreate={openNew}
            />
          ) : (
            <Today
              checklist={snapshot.checklist}
              nowMinute={snapshot.nowMinute}
              busy={state.busy}
              onToggle={actions.toggleDone}
              onBuild={() => {
                setIsEditing(true);
                openNew();
              }}
            />
          )}
        </View>
      </ScreenScroll>

      <BlockEditorSheet
        visible={draft !== null}
        draft={draft}
        busy={state.busy}
        onChange={setDraft}
        onSave={saveDraft}
        onCancel={closeEditor}
        onRemove={draft?.id ? removeDraftBlock : undefined}
      />
    </Screen>
  );
}

// ── Today ───────────────────────────────────────────────────────────────────

function Today({
  checklist,
  nowMinute,
  busy,
  onToggle,
  onBuild,
}: {
  checklist: TodayChecklist;
  nowMinute: number;
  busy: boolean;
  onToggle: (blockId: string, isDone: boolean) => Promise<void>;
  onBuild: () => void;
}) {
  if (checklist.state === 'no-routine') {
    return (
      <View style={styles.guide}>
        <EmptyState
          title="No routine yet"
          message="A routine is the day structure DOPE paces you through — a no-phone morning, focus blocks, a wind-down."
        />
        <Button label="Build your routine" onPress={onBuild} />
      </View>
    );
  }

  if (checklist.state === 'none-today') {
    return (
      <EmptyState
        title="Nothing scheduled today"
        message="None of your blocks fall on this day of the week. Edit the routine to include it."
      />
    );
  }

  const { doneCount, total, items } = checklist;
  const segments = items.map(({ block, status }) => ({
    id: block.id,
    status: routineSegmentStatus(block, status, nowMinute),
  }));
  const ahead = routineAhead(
    items.map(({ block }) => block),
    new Set(items.filter(item => item.status).map(({ block }) => block.id)),
    nowMinute,
  );

  return (
    <>
      <Headline
        value={`${doneCount} of ${total}`}
        label="Kept"
        accessibilityLabel={`${doneCount} of ${total} blocks kept today`}
      />
      <View style={styles.segments}>
        <RoutineSegments segments={segments} />
      </View>

      <Card style={styles.list}>
        {items.map((item, index) => (
          <ChecklistRow
            key={item.block.id}
            item={item}
            isFirst={index === 0}
            disabled={busy}
            onToggle={() => {
              onToggle(item.block.id, item.isDone);
            }}
          />
        ))}
      </Card>

      <View style={styles.nudge}>
        <NudgeLines nudge={routineNudge(ahead)} />
      </View>
    </>
  );
}

// ── Configuration ───────────────────────────────────────────────────────────

function ConfigList({
  blocks,
  busy,
  onEdit,
  onMove,
  onCreate,
}: {
  blocks: RoutineBlock[];
  busy: boolean;
  onEdit: (block: RoutineBlock) => void;
  onMove: (blockId: string, direction: -1 | 1) => Promise<void>;
  onCreate: () => void;
}) {
  if (blocks.length === 0) {
    return (
      <View style={styles.guide}>
        <EmptyState
          title="No blocks yet"
          message="Add the windows that shape your day. Start with one — you can reorder and adjust them any time."
        />
        <Button label="Add your first block" onPress={onCreate} />
      </View>
    );
  }

  return (
    <>
      <View style={styles.configList}>
        {blocks.map((block, index) => (
          <BlockConfigRow
            key={block.id}
            block={block}
            disabled={busy}
            canMoveUp={index > 0}
            canMoveDown={index < blocks.length - 1}
            onEdit={() => onEdit(block)}
            onMoveUp={() => {
              onMove(block.id, -1);
            }}
            onMoveDown={() => {
              onMove(block.id, 1);
            }}
          />
        ))}
      </View>
      <Button
        label="Add block"
        onPress={onCreate}
        disabled={busy}
        style={styles.add}
      />
    </>
  );
}

const styles = StyleSheet.create({
  error: {
    color: colors.danger,
    fontSize: wp(typography.fontSize.caption),
    marginTop: hp(spacing.sm),
  },
  body: {
    marginTop: hp(spacing.sm),
  },
  guide: {
    gap: hp(spacing.md),
  },
  segments: {
    marginTop: hp(spacing.md),
  },
  /** The rows carry the side padding, so a press fills the card's width. */
  list: {
    marginTop: hp(spacing.xl),
    padding: spacing.none,
    overflow: 'hidden',
  },
  nudge: {
    marginTop: hp(spacing.xl),
  },
  configList: {
    gap: hp(spacing.sm),
  },
  add: {
    marginTop: hp(spacing.lg),
  },
});

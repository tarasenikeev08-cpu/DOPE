/**
 * Daily routine — WIRED to the real persistence layer.
 *
 * Two modes behind one switch:
 *   Today    — the blocks scheduled for today, with completion tracking. Each
 *              tick writes a routine_completions row keyed on the LOCAL day, so
 *              it feeds the adherence Home already reads.
 *   Routine  — the configuration itself: add, edit, reorder, remove.
 *
 * HISTORY: removing a block disables it rather than deleting it, so past
 * completion records (and therefore past adherence) are never rewritten. See
 * useRoutine.ts for why that matters.
 *
 * LAYOUT: sizes as % of 390x844 via wp()/hp(), with ONE flex region between the
 * pinned header and the pinned footer. Here that region holds the list rather
 * than being an empty spacer, and scrolls when a routine outgrows the screen —
 * a configuration list cannot be capped at whatever fits.
 */
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Screen } from '../../components/layout/Screen';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { EmptyState } from '../../components/EmptyState';
import { Eyebrow } from '../../components/Eyebrow';
import { SegmentedControl } from '../../components/SegmentedControl';
import { colors, radius, spacing, typography } from '../../theme';
import { hp, wp } from '../../utils/proportions';
import { formatLocalDateLabel } from '../../utils/formatDate';
import type { RoutineBlock } from '../../data/models';
import { BlockConfigRow } from './components/BlockConfigRow';
import { BlockEditorSheet } from './components/BlockEditorSheet';
import { ChecklistRow } from './components/ChecklistRow';
import {
  draftFromBlock,
  newDraft,
  type BlockDraft,
  type TodayChecklist,
} from './routineViewModel';
import { useRoutine } from './useRoutine';

type Mode = 'today' | 'config';

const MODE_OPTIONS = [
  { value: 'today' as Mode, label: 'Today' },
  { value: 'config' as Mode, label: 'Routine' },
];

export function RoutineScreen() {
  const [mode, setMode] = useState<Mode>('today');
  const [draft, setDraft] = useState<BlockDraft | null>(null);
  const [state, actions] = useRoutine();

  const snapshot = state.snapshot;
  const blocks = snapshot?.blocks ?? [];
  const checklist = snapshot?.checklist;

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
    <Screen edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <Text style={styles.title}>Routine</Text>
        <Text style={styles.subtitle}>
          {mode === 'today' && snapshot
            ? formatLocalDateLabel(snapshot.today)
            : `${blocks.length} ${blocks.length === 1 ? 'block' : 'blocks'}`}
        </Text>
      </View>

      <SegmentedControl
        options={MODE_OPTIONS}
        value={mode}
        onChange={setMode}
        accessibilityLabel="Routine view"
      />

      {state.status === 'error' && state.message ? (
        <Text style={styles.error} numberOfLines={2}>
          {state.message}
        </Text>
      ) : null}

      {/* THE single flex region */}
      <View style={styles.body}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
        >
          {state.status === 'loading' && !snapshot ? (
            <EmptyState title="Loading…" />
          ) : mode === 'today' ? (
            <TodayList
              checklist={checklist}
              busy={state.busy}
              onToggle={actions.toggleDone}
              onBuild={() => {
                setMode('config');
                openNew();
              }}
            />
          ) : (
            <ConfigList
              blocks={blocks}
              busy={state.busy}
              onEdit={openEdit}
              onMove={actions.moveBlock}
              onCreate={openNew}
            />
          )}
        </ScrollView>
      </View>

      <View style={styles.footer}>
        {mode === 'today' ? (
          <TodayProgress checklist={checklist} />
        ) : (
          <Button label="Add block" onPress={openNew} disabled={state.busy} />
        )}
      </View>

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

function TodayList({
  checklist,
  busy,
  onToggle,
  onBuild,
}: {
  checklist: TodayChecklist | undefined;
  busy: boolean;
  onToggle: (blockId: string, isDone: boolean) => Promise<void>;
  onBuild: () => void;
}) {
  if (!checklist) {
    return null;
  }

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
        message="Your blocks are set for weekdays only. Edit the routine to include today."
      />
    );
  }

  return (
    <Card style={styles.list}>
      {checklist.items.map((item, index) => (
        <View key={item.block.id}>
          {index > 0 ? <View style={styles.divider} /> : null}
          <ChecklistRow
            item={item}
            disabled={busy}
            onToggle={() => {
              onToggle(item.block.id, item.isDone);
            }}
          />
        </View>
      ))}
    </Card>
  );
}

function TodayProgress({
  checklist,
}: {
  checklist: TodayChecklist | undefined;
}) {
  if (!checklist || checklist.state !== 'ready') {
    return <View style={styles.footerSpacer} />;
  }

  const { doneCount, total } = checklist;
  return (
    <View
      accessible
      accessibilityLabel={`${doneCount} of ${total} blocks done today`}
    >
      <View style={styles.progressHead}>
        <Eyebrow>Today</Eyebrow>
        <Text style={styles.progressCount}>
          <Text style={styles.progressDone}>{String(doneCount)}</Text>
          {` / ${total}`}
        </Text>
      </View>
      <View style={styles.progressSegments}>
        {Array.from({ length: total }, (_, index) => (
          <View
            key={index}
            style={[
              styles.progressSegment,
              index < doneCount && styles.progressSegmentDone,
            ]}
          />
        ))}
      </View>
    </View>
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
    <Card style={styles.list}>
      {blocks.map((block, index) => (
        <View key={block.id}>
          {index > 0 ? <View style={styles.divider} /> : null}
          <BlockConfigRow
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
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    minHeight: hp(40),
    gap: spacing.md,
  },
  title: {
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.h3),
    fontWeight: typography.fontWeight.semibold,
    letterSpacing: typography.letterSpacing.tight,
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
  },
  error: {
    color: colors.danger,
    fontSize: wp(typography.fontSize.micro),
    marginTop: spacing.sm,
  },
  body: {
    flex: 1,
    minHeight: hp(12),
  },
  scroll: {
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
  },
  guide: {
    gap: spacing.md,
  },
  list: {
    paddingVertical: hp(4),
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },
  footer: {
    paddingBottom: hp(10),
  },
  footerSpacer: {
    minHeight: hp(52),
  },
  progressHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  progressCount: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.caption),
    ...typography.tabularNums,
  },
  progressDone: {
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.label),
    fontWeight: typography.fontWeight.semibold,
  },
  progressSegments: {
    flexDirection: 'row',
    gap: wp(5),
    marginTop: hp(10),
  },
  progressSegment: {
    flex: 1,
    height: hp(6),
    borderRadius: radius.pill,
    backgroundColor: colors.progressTrack,
  },
  progressSegmentDone: {
    backgroundColor: colors.progressFill,
  },
});

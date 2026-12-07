/**
 * Creates the chosen starter blocks through routineRepository.
 *
 * IDEMPOTENT BY LABEL. Back navigation means this step can be completed more
 * than once, and `saveBlock` cannot be given a chosen id (it only accepts an id
 * that already exists), so a second pass would otherwise duplicate the whole
 * starter routine. Matching on label is the available key, and it also means a
 * user who already built "Focus block" by hand does not get a second one.
 */
import type { DataLayer } from '../../data';
import { STARTER_BLOCKS } from './onboardingContent';

export async function applyStarterRoutine(
  data: DataLayer,
  selectedIds: readonly string[],
): Promise<{ created: number; skipped: number }> {
  // Disabled blocks count too: a label the user removed should not silently
  // reappear with a duplicate row behind it.
  const existing = await data.routine.listBlocks({ includeDisabled: true });
  const takenLabels = new Set(existing.map(block => block.label));
  let sortOrder = existing.length;
  let created = 0;
  let skipped = 0;

  for (const starter of STARTER_BLOCKS) {
    if (!selectedIds.includes(starter.id)) {
      continue;
    }
    if (takenLabels.has(starter.input.label)) {
      skipped += 1;
      continue;
    }
    await data.routine.saveBlock({ ...starter.input, sortOrder });
    takenLabels.add(starter.input.label);
    sortOrder += 1;
    created += 1;
  }

  return { created, skipped };
}

/**
 * What one block of today's routine has come to, for the segmented bar.
 *
 * Home and Routine both draw that bar, so they take the answer from here and
 * cannot show the same block two different ways.
 */
import type { RoutineBlock, RoutineCompletionStatus } from '../data/models';

export type RoutineSegmentStatus =
  | RoutineCompletionStatus
  /** On now, and not ticked yet. */
  | 'active'
  /** Not ticked, and not on now: still to come, or already past. */
  | 'pending';

export type RoutineSegmentMark = {
  id: string;
  status: RoutineSegmentStatus;
};

export function routineSegmentStatus(
  block: Pick<RoutineBlock, 'startMinute' | 'endMinute'>,
  recorded: RoutineCompletionStatus | null,
  nowMinute: number,
): RoutineSegmentStatus {
  if (recorded) {
    return recorded;
  }
  return nowMinute >= block.startMinute && nowMinute < block.endMinute
    ? 'active'
    : 'pending';
}

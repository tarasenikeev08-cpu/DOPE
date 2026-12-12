/**
 * Assembles the practice review from date-bounded repository queries.
 *
 * WINDOW: the last 90 days. A recency bound rather than all history, so the
 * comparison is about the user's current life rather than one they had six
 * months ago — and so the "other days" side cannot be padded out with a long
 * tail of days from before they were doing any of this.
 */
import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useDataLayer } from '../../data/DataProvider';
import type { DataLayer } from '../../data';
import type { AdoptionWindowScores } from '../../data/repositories/activityAnalysisRepository';
import { addLocalDays } from '../../data/time/localDay';
import { useFocusScoreSync } from '../../scoring/FocusScoreSync';
import {
  AFTER_WINDOW_DAYS,
  derivePracticeReview,
  type PracticeReviewModel,
} from './practiceReviewViewModel';

export const REVIEW_WINDOW_DAYS = 90;

export async function loadPracticeReview(
  data: DataLayer,
): Promise<PracticeReviewModel> {
  const to = data.today();
  const from = addLocalDays(to, -(REVIEW_WINDOW_DAYS - 1));

  const [splits, overlaps, adoptions, settledDays] = await Promise.all([
    data.activityAnalysis.getScoreSplits(from, to),
    data.activityAnalysis.getOverlaps(from, to),
    data.activities.listAdoptions(),
    data.activityAnalysis.countSettledScoredDays(from, to),
  ]);

  // Only finished multi-day runs have an "after" to look at. A run still
  // going has no days following it yet, so there is nothing to report.
  const finishedSpans = adoptions.filter(
    adoption =>
      adoption.tier === 'multi_day' &&
      adoption.endsOn !== null &&
      adoption.status !== 'active',
  );

  const spanEntries = await Promise.all(
    finishedSpans.map(
      async adoption =>
        [
          adoption.id,
          await data.activityAnalysis.getAdoptionWindowScores(adoption.id, {
            afterDays: AFTER_WINDOW_DAYS,
          }),
        ] as const,
    ),
  );

  const spanScores: Record<string, AdoptionWindowScores | null> =
    Object.fromEntries(spanEntries);

  return derivePracticeReview({
    splits,
    overlaps,
    adoptions: finishedSpans,
    spanScores,
    settledDays,
    rangeDays: REVIEW_WINDOW_DAYS,
  });
}

export type PracticeReviewState = {
  status: 'loading' | 'ready' | 'error';
  message: string | null;
  model: PracticeReviewModel | null;
};

export function usePracticeReview(): PracticeReviewState {
  const data = useDataLayer();
  /** Re-read when a score is stored: the comparison is built from them. */
  const { version } = useFocusScoreSync();
  const [state, setState] = useState<PracticeReviewState>({
    status: 'loading',
    message: null,
    model: null,
  });

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      loadPracticeReview(data)
        .then(model => {
          if (!cancelled) {
            setState({ status: 'ready', message: null, model });
          }
        })
        .catch((cause: unknown) => {
          if (!cancelled) {
            setState(current => ({
              status: 'error',
              message: (cause as Error).message,
              model: current.model,
            }));
          }
        });
      return () => {
        cancelled = true;
      };
      // `version` is a re-run signal, not a value this callback reads: it
      // changes when the scoring engine stores a score, which is when these
      // queries need running again. exhaustive-deps cannot express that.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [data, version]),
  );

  return state;
}

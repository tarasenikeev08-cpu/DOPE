/**
 * Saving a step's answers, then moving on.
 *
 * Moves on only once the answers are stored. A failed save used to be swallowed
 * while the flow carried on, so the user believed they had answered — and on the
 * last step it meant onboarding would start over at the next launch. Now the
 * step stays put and says so; pressing again retries, and Skip still works.
 */
import { useCallback, useState } from 'react';

export function useStepSave(save: () => Promise<unknown>, next: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const saveAndContinue = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      await save();
    } catch {
      setError('That could not be saved on this device. Please try again.');
      return;
    } finally {
      setBusy(false);
    }
    next();
  }, [save, next]);

  return { busy, error, saveAndContinue };
}

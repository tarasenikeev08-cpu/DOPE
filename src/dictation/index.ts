/**
 * On-device dictation.
 *
 * `dictation.ts` is the bridge and the refusal rules; `useDictation.ts` is
 * the screen state. The on-device guarantee itself lives in
 * ios/DOPE/DictationEngine.swift — see its header.
 */
export {
  BLOCKER_COPY,
  DictationBlocker,
  UNSUPPORTED,
  cancelDictation,
  getAvailability,
  isDictationSupported,
  requestPermissions,
  startDictation,
  stopDictation,
  subscribeToDictation,
  type DictationAvailability,
  type DictationStartResult,
} from './dictation';

export {
  useDictation,
  type DictationActions,
  type DictationState,
  type DictationStatus,
} from './useDictation';

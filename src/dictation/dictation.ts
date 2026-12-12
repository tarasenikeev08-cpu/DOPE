/**
 * On-device dictation for the journal.
 *
 * The app side of DictationEngine.swift. It adds no recognition logic of its
 * own — the on-device guarantee is enforced natively, in one place — but it
 * does enforce the SECOND half of the rule: when on-device recognition is
 * unavailable, dictation is switched OFF and the user is told why. There is
 * deliberately no path here that retries, degrades, or asks the native side
 * to try something else.
 *
 * Like the widget bridge, the native module is optional: absent on Android,
 * under Jest, and in any build where the Xcode steps have not been done. Then
 * dictation simply reports itself unavailable and the journal is typed, which
 * is the same outcome as a device that cannot recognise speech offline.
 */
import { NativeEventEmitter, NativeModules, Platform } from 'react-native';
import type { EmitterSubscription } from 'react-native';

/**
 * Why dictation cannot run. Mirrors `DictationBlocker` in Swift; the numbers
 * are the wire format and must not be reordered.
 */
export enum DictationBlocker {
  None = 0,
  OnDeviceUnavailable = 1,
  SpeechPermissionDenied = 2,
  MicrophonePermissionDenied = 3,
  PermissionNotAsked = 4,
  RecogniserUnavailable = 5,
}

export type DictationAvailability = {
  available: boolean;
  /** False when this device or locale has no offline recogniser. */
  supportsOnDevice: boolean;
  blocker: DictationBlocker;
  locale: string;
};

/** What the UI says when dictation is off. Specific, never "try again". */
export const BLOCKER_COPY: Record<DictationBlocker, string> = {
  [DictationBlocker.None]: '',
  [DictationBlocker.OnDeviceUnavailable]:
    'Your device cannot recognise speech offline for this language, so dictation is switched off. DOPE will not send your voice away to transcribe it. Typing still works.',
  [DictationBlocker.SpeechPermissionDenied]:
    'Speech recognition is turned off for DOPE. You can allow it in Settings, or keep typing.',
  [DictationBlocker.MicrophonePermissionDenied]:
    'The microphone is turned off for DOPE. You can allow it in Settings, or keep typing.',
  [DictationBlocker.PermissionNotAsked]:
    'Dictation needs the microphone and speech recognition.',
  [DictationBlocker.RecogniserUnavailable]:
    'Speech recognition is not available right now. Typing still works.',
};

/** The state this build is in when there is no native module at all. */
export const UNSUPPORTED: DictationAvailability = {
  available: false,
  supportsOnDevice: false,
  blocker: DictationBlocker.RecogniserUnavailable,
  locale: '',
};

type DictationNativeModule = {
  getAvailability(): Promise<DictationAvailability>;
  requestPermissions(): Promise<DictationAvailability>;
  /** Resolves with the blocker code. 0 means listening. */
  start(): Promise<number>;
  stop(): Promise<string>;
  cancel(): Promise<boolean>;
};

function nativeModule(): DictationNativeModule | null {
  if (Platform.OS !== 'ios') {
    return null;
  }
  const candidate = (
    NativeModules as { DictationBridge?: Partial<DictationNativeModule> }
  ).DictationBridge;

  const complete =
    typeof candidate?.getAvailability === 'function' &&
    typeof candidate?.requestPermissions === 'function' &&
    typeof candidate?.start === 'function' &&
    typeof candidate?.stop === 'function' &&
    typeof candidate?.cancel === 'function';

  return complete ? (candidate as DictationNativeModule) : null;
}

/** True when this build can reach the native engine at all. */
export function isDictationSupported(): boolean {
  return nativeModule() !== null;
}

export async function getAvailability(): Promise<DictationAvailability> {
  const native = nativeModule();
  if (!native) {
    return UNSUPPORTED;
  }
  try {
    return await native.getAvailability();
  } catch {
    return UNSUPPORTED;
  }
}

export async function requestPermissions(): Promise<DictationAvailability> {
  const native = nativeModule();
  if (!native) {
    return UNSUPPORTED;
  }
  try {
    return await native.requestPermissions();
  } catch {
    return UNSUPPORTED;
  }
}

export type DictationStartResult =
  | { started: true }
  | { started: false; blocker: DictationBlocker };

/**
 * Begins listening.
 *
 * THE REFUSAL, restated on this side of the bridge: availability is checked
 * before the native call, and a non-zero blocker from the native side is
 * returned as a refusal rather than retried. Nothing here can turn "no
 * offline recogniser" into a server-side transcription, because nothing here
 * can ask for one — the native module exposes no such option.
 */
export async function startDictation(): Promise<DictationStartResult> {
  const native = nativeModule();
  if (!native) {
    return {
      started: false,
      blocker: DictationBlocker.RecogniserUnavailable,
    };
  }

  const availability = await getAvailability();
  if (!availability.supportsOnDevice) {
    // The one that matters. Refused here as well as natively, so a change to
    // either side alone cannot open the door.
    return { started: false, blocker: DictationBlocker.OnDeviceUnavailable };
  }
  if (!availability.available) {
    return { started: false, blocker: availability.blocker };
  }

  try {
    const blocker = (await native.start()) as DictationBlocker;
    return blocker === DictationBlocker.None
      ? { started: true }
      : { started: false, blocker };
  } catch {
    return {
      started: false,
      blocker: DictationBlocker.RecogniserUnavailable,
    };
  }
}

/** Stops and returns the transcript. Empty string when nothing was heard. */
export async function stopDictation(): Promise<string> {
  const native = nativeModule();
  if (!native) {
    return '';
  }
  try {
    return await native.stop();
  } catch {
    return '';
  }
}

/** Abandons the session. The transcript is discarded, not returned. */
export async function cancelDictation(): Promise<void> {
  const native = nativeModule();
  if (!native) {
    return;
  }
  try {
    await native.cancel();
  } catch {
    // Nothing useful to do: the session is being abandoned either way.
  }
}

export type DictationListeners = {
  onPartial: (text: string) => void;
  onError: (code: string, message: string) => void;
};

/** Subscribes to the live transcript. Returns an unsubscribe. */
export function subscribeToDictation(
  listeners: DictationListeners,
): () => void {
  const native = nativeModule();
  if (!native) {
    return () => undefined;
  }

  const emitter = new NativeEventEmitter(
    NativeModules.DictationBridge as never,
  );
  const subscriptions: EmitterSubscription[] = [
    emitter.addListener('dictationPartial', (event: { text?: unknown }) => {
      listeners.onPartial(typeof event?.text === 'string' ? event.text : '');
    }),
    emitter.addListener(
      'dictationError',
      (event: { code?: unknown; message?: unknown }) => {
        listeners.onError(
          typeof event?.code === 'string' ? event.code : 'unknown',
          typeof event?.message === 'string' ? event.message : '',
        );
      },
    ),
  ];

  return () => {
    for (const subscription of subscriptions) {
      subscription.remove();
    }
  };
}

/**
 * Dictation as a piece of screen state.
 *
 * The state machine is deliberately explicit, because the one thing a user
 * must never have to wonder is whether the microphone is still live:
 *
 *   idle        not listening, nothing pending
 *   starting    permission or engine handshake in flight
 *   listening   the microphone IS open — the UI must say so unmistakably
 *   blocked     cannot run, with a reason the UI shows verbatim
 *
 * The transcript is handed back to the caller rather than written anywhere:
 * the user reviews and edits it in the note field before the entry is saved.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import {
  BLOCKER_COPY,
  DictationBlocker,
  UNSUPPORTED,
  cancelDictation,
  getAvailability,
  requestPermissions,
  startDictation,
  stopDictation,
  subscribeToDictation,
  type DictationAvailability,
} from './dictation';

export type DictationStatus = 'idle' | 'starting' | 'listening' | 'blocked';

export type DictationState = {
  status: DictationStatus;
  /** Live transcript while listening. Cleared when a session ends. */
  partial: string;
  availability: DictationAvailability;
  /** Shown verbatim when blocked, or after a failure. */
  message: string | null;
  /** True once a session ended having heard nothing. */
  heardNothing: boolean;
};

export type DictationActions = {
  /** Asks for permission if needed, then starts. */
  begin: () => Promise<void>;
  /** Stops, hands the transcript to `onTranscript`, and returns it. */
  finish: () => Promise<string>;
  /** Abandons the session; the transcript is thrown away. */
  abandon: () => Promise<void>;
  /** Re-reads availability, e.g. after returning from Settings. */
  refresh: () => Promise<void>;
};

/** Never asked is not a refusal: the button has to work, to be able to ask. */
function statusFor(availability: DictationAvailability): DictationStatus {
  return availability.available ||
    availability.blocker === DictationBlocker.PermissionNotAsked
    ? 'idle'
    : 'blocked';
}

/**
 * @param onTranscript receives the finished text: when the user keeps it, and
 * when recognition fails part-way, so words already spoken are not lost.
 */
export function useDictation(
  onTranscript?: (text: string) => void,
): [DictationState, DictationActions] {
  const [state, setState] = useState<DictationState>({
    status: 'idle',
    partial: '',
    availability: UNSUPPORTED,
    message: null,
    heardNothing: false,
  });

  /** Mirrors `status` for listeners and unmount, which cannot read state. */
  const phase = useRef<'idle' | 'starting' | 'listening'>('idle');
  /** Counts sessions, so a start that finishes late knows it was abandoned. */
  const session = useRef(0);
  const isIdle = () => phase.current === 'idle';
  const heard = useRef('');
  const deliver = useRef(onTranscript);
  useEffect(() => {
    deliver.current = onTranscript;
  });

  const refresh = useCallback(async () => {
    const availability = await getAvailability();
    setState(current => ({
      ...current,
      availability,
      // Only re-derive the blocked state when not mid-session.
      status:
        current.status === 'listening' || current.status === 'starting'
          ? current.status
          : statusFor(availability),
      message:
        statusFor(availability) === 'idle'
          ? null
          : BLOCKER_COPY[availability.blocker],
    }));
  }, []);

  useEffect(() => {
    refresh().catch(() => undefined);
  }, [refresh]);

  const abandon = useCallback(async () => {
    if (phase.current === 'idle') {
      return;
    }
    session.current += 1;
    phase.current = 'idle';
    await cancelDictation();
    setState(current => ({
      ...current,
      status: 'idle',
      partial: '',
      heardNothing: false,
      message: null,
    }));
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', next => {
      if (next === 'background') {
        // The microphone is never open in the background. ('inactive' is not
        // background: the permission prompt itself makes the app inactive.)
        abandon().catch(() => undefined);
      } else if (next === 'active' && phase.current === 'idle') {
        // Permission can be changed in Settings meanwhile, so the blocked
        // message would otherwise be stale on return.
        refresh().catch(() => undefined);
      }
    });
    return () => subscription.remove();
  }, [abandon, refresh]);

  // Live transcript.
  useEffect(() => {
    const unsubscribe = subscribeToDictation({
      onPartial: text => {
        if (phase.current === 'listening') {
          heard.current = text;
        }
        setState(current =>
          current.status === 'listening'
            ? { ...current, partial: text }
            : current,
        );
      },
      onError: (_code, message) => {
        if (phase.current === 'idle') {
          return;
        }
        session.current += 1;
        phase.current = 'idle';
        if (heard.current.trim() !== '') {
          deliver.current?.(heard.current);
        }
        setState(current => ({
          ...current,
          status: 'idle',
          partial: '',
          message: message || 'Dictation stopped unexpectedly.',
        }));
      },
    });
    return unsubscribe;
  }, []);

  // A live microphone must not outlive the screen.
  useEffect(
    () => () => {
      session.current += 1;
      if (phase.current !== 'idle') {
        phase.current = 'idle';
        cancelDictation().catch(() => undefined);
      }
    },
    [],
  );

  const actions: DictationActions = {
    async begin() {
      if (phase.current !== 'idle') {
        return;
      }
      session.current += 1;
      const mine = session.current;
      phase.current = 'starting';
      heard.current = '';
      setState(current => ({
        ...current,
        status: 'starting',
        message: null,
        heardNothing: false,
        partial: '',
      }));

      // Ask only when it has never been asked: a denied permission is a
      // decision, and re-prompting is both futile and rude.
      let availability = await getAvailability();
      if (availability.blocker === DictationBlocker.PermissionNotAsked) {
        availability = await requestPermissions();
      }

      if (session.current !== mine) {
        return;
      }
      setState(current => ({ ...current, availability }));

      const result = await startDictation();
      if (session.current !== mine) {
        // Abandoned while it was opening. Close what just opened, unless a
        // newer session has already taken over.
        if (result.started && isIdle()) {
          await cancelDictation();
        }
        return;
      }
      if (!result.started) {
        phase.current = 'idle';
        setState(current => ({
          ...current,
          status: 'blocked',
          message: BLOCKER_COPY[result.blocker],
        }));
        return;
      }

      phase.current = 'listening';
      setState(current => ({ ...current, status: 'listening', message: null }));
    },

    async finish() {
      if (phase.current !== 'listening') {
        return '';
      }
      session.current += 1;
      phase.current = 'idle';
      const transcript = await stopDictation();
      if (transcript.trim() !== '') {
        deliver.current?.(transcript);
      }
      setState(current => ({
        ...current,
        status: 'idle',
        partial: '',
        heardNothing: transcript.trim() === '',
        message: null,
      }));
      return transcript;
    },

    abandon,

    refresh,
  };

  return [state, actions];
}

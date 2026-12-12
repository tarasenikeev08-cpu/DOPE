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
  /** Stops and returns the transcript for the caller to insert. */
  finish: () => Promise<string>;
  /** Abandons the session; the transcript is thrown away. */
  abandon: () => Promise<void>;
  /** Re-reads availability, e.g. after returning from Settings. */
  refresh: () => Promise<void>;
};

export function useDictation(): [DictationState, DictationActions] {
  const [state, setState] = useState<DictationState>({
    status: 'idle',
    partial: '',
    availability: UNSUPPORTED,
    message: null,
    heardNothing: false,
  });

  /** Mirrors `status` for listeners and unmount, which cannot read state. */
  const listening = useRef(false);

  const refresh = useCallback(async () => {
    const availability = await getAvailability();
    setState(current => ({
      ...current,
      availability,
      // Only re-derive the blocked state when not mid-session.
      status:
        current.status === 'listening' || current.status === 'starting'
          ? current.status
          : availability.available
          ? 'idle'
          : 'blocked',
      message: availability.available
        ? null
        : BLOCKER_COPY[availability.blocker],
    }));
  }, []);

  useEffect(() => {
    refresh().catch(() => undefined);
  }, [refresh]);

  // Permission can be changed in Settings while the app is backgrounded, so
  // the blocked message would otherwise be stale on return.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', next => {
      if (next === 'active' && !listening.current) {
        refresh().catch(() => undefined);
      }
    });
    return () => subscription.remove();
  }, [refresh]);

  // Live transcript.
  useEffect(() => {
    const unsubscribe = subscribeToDictation({
      onPartial: text => {
        setState(current =>
          current.status === 'listening'
            ? { ...current, partial: text }
            : current,
        );
      },
      onError: (_code, message) => {
        listening.current = false;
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
      if (listening.current) {
        listening.current = false;
        cancelDictation().catch(() => undefined);
      }
    },
    [],
  );

  const actions: DictationActions = {
    async begin() {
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

      setState(current => ({ ...current, availability }));

      const result = await startDictation();
      if (!result.started) {
        listening.current = false;
        setState(current => ({
          ...current,
          status: 'blocked',
          message: BLOCKER_COPY[result.blocker],
        }));
        return;
      }

      listening.current = true;
      setState(current => ({ ...current, status: 'listening', message: null }));
    },

    async finish() {
      const transcript = await stopDictation();
      listening.current = false;
      setState(current => ({
        ...current,
        status: 'idle',
        partial: '',
        heardNothing: transcript.trim() === '',
        message: null,
      }));
      return transcript;
    },

    async abandon() {
      await cancelDictation();
      listening.current = false;
      setState(current => ({
        ...current,
        status: 'idle',
        partial: '',
        heardNothing: false,
        message: null,
      }));
    },

    refresh,
  };

  return [state, actions];
}

/**
 * The states a user can actually get into: permission refused, permission
 * never asked, nothing heard, cancelled mid-sentence, and the one that
 * matters most — whether the microphone is still open.
 */
import React from 'react';
import { AppState, Text, type AppStateStatus } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { NativeModules } from 'react-native';
import { DictationBlocker, type DictationAvailability } from '../dictation';
import {
  useDictation,
  type DictationActions,
  type DictationState,
} from '../useDictation';

type Modules = Record<string, unknown>;

type Harness = {
  calls: string[];
  grantOnPrompt: () => void;
  /** Pushes a partial transcript as the native side would. */
  emit: (text: string) => void;
  setAvailability: (next: Partial<DictationAvailability>) => void;
  setTranscript: (text: string) => void;
};

let listeners: Array<(event: { text: string }) => void> = [];
let errorListeners: Array<(event: { code: string; message: string }) => void> =
  [];
let appStateListeners: Array<(next: AppStateStatus) => void> = [];

function installNative(initial: Partial<DictationAvailability> = {}): Harness {
  const calls: string[] = [];
  let availability: DictationAvailability = {
    available: true,
    supportsOnDevice: true,
    blocker: DictationBlocker.None,
    locale: 'en-GB',
    ...initial,
  };
  let transcript = 'it was a good day';
  let grantOnRequest = false;

  (NativeModules as Modules).DictationBridge = {
    getAvailability: () => {
      calls.push('getAvailability');
      return Promise.resolve(availability);
    },
    requestPermissions: () => {
      calls.push('requestPermissions');
      // What granting actually does on a device: the prompt resolves and
      // availability changes as a RESULT of the call, not before it.
      if (grantOnRequest) {
        availability = {
          ...availability,
          available: true,
          blocker: DictationBlocker.None,
        };
      }
      return Promise.resolve(availability);
    },
    start: () => {
      calls.push('start');
      return Promise.resolve(
        availability.available ? DictationBlocker.None : availability.blocker,
      );
    },
    stop: () => {
      calls.push('stop');
      return Promise.resolve(transcript);
    },
    cancel: () => {
      calls.push('cancel');
      return Promise.resolve(true);
    },
    // NativeEventEmitter needs these on the module in RN's test environment.
    addListener: () => undefined,
    removeListeners: () => undefined,
  };

  return {
    calls,
    /** Makes the permission prompt resolve as granted. */
    grantOnPrompt: () => {
      grantOnRequest = true;
    },
    emit: text => {
      for (const listener of listeners) {
        listener({ text });
      }
    },
    setAvailability: next => {
      availability = { ...availability, ...next };
    },
    setTranscript: text => {
      transcript = text;
    },
  };
}

/** Captures the hook's state and actions without a screen. */
function Probe({
  onRender,
  onTranscript,
}: {
  onTranscript: (text: string) => void;
  onRender: (state: DictationState, actions: DictationActions) => void;
}) {
  const [state, actions] = useDictation(onTranscript);
  onRender(state, actions);
  return <Text>{state.status}</Text>;
}

describe('useDictation', () => {
  let latest: { state: DictationState; actions: DictationActions };
  let tree: ReactTestRenderer.ReactTestRenderer;
  let delivered: string[];

  async function changeAppState(next: AppStateStatus) {
    await ReactTestRenderer.act(async () => {
      for (const listener of appStateListeners) {
        listener(next);
      }
    });
    await flush();
  }

  async function mount() {
    await ReactTestRenderer.act(async () => {
      tree = ReactTestRenderer.create(
        <Probe
          onTranscript={text => delivered.push(text)}
          onRender={(state, actions) => {
            latest = { state, actions };
          }}
        />,
      );
    });
    await flush();
  }

  async function flush(passes = 6) {
    for (let pass = 0; pass < passes; pass += 1) {
      await ReactTestRenderer.act(async () => {});
    }
  }

  beforeEach(() => {
    listeners = [];
    errorListeners = [];
    appStateListeners = [];
    delivered = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((
      _type: string,
      listener: (next: AppStateStatus) => void,
    ) => {
      appStateListeners.push(listener);
      return { remove: () => undefined };
    }) as never);
    jest
      .spyOn(
        require('react-native').NativeEventEmitter.prototype,
        'addListener',
      )
      .mockImplementation((...args: unknown[]) => {
        const [name, handler] = args as [string, (event: never) => void];
        if (name === 'dictationPartial') {
          listeners.push(handler as (event: { text: string }) => void);
        }
        if (name === 'dictationError') {
          errorListeners.push(handler as never);
        }
        return { remove: () => undefined };
      });
  });

  afterEach(async () => {
    if (tree) {
      await ReactTestRenderer.act(() => {
        tree.unmount();
      });
    }
    jest.restoreAllMocks();
    delete (NativeModules as Modules).DictationBridge;
  });

  it('starts idle when dictation is available', async () => {
    installNative();
    await mount();

    expect(latest.state.status).toBe('idle');
    expect(latest.state.message).toBeNull();
  });

  describe('permission not yet asked', () => {
    it('asks once, then starts', async () => {
      const native = installNative({
        available: false,
        blocker: DictationBlocker.PermissionNotAsked,
      });
      await mount();
      // Not 'blocked': that disables the button, and the button is the only
      // way to be asked. A first-time user could never have turned this on.
      expect(latest.state.status).toBe('idle');
      expect(latest.state.message).toBeNull();

      native.grantOnPrompt();
      await ReactTestRenderer.act(async () => {
        await latest.actions.begin();
      });
      await flush();

      expect(native.calls).toContain('requestPermissions');
      expect(latest.state.status).toBe('listening');
    });
  });

  describe('permission denied', () => {
    it('does not re-prompt, and says what to do', async () => {
      const native = installNative({
        available: false,
        blocker: DictationBlocker.SpeechPermissionDenied,
      });
      await mount();

      await ReactTestRenderer.act(async () => {
        await latest.actions.begin();
      });
      await flush();

      // A denial is a decision; asking again is futile and rude.
      expect(native.calls).not.toContain('requestPermissions');
      expect(latest.state.status).toBe('blocked');
      expect(latest.state.message).toMatch(/Settings/);
    });

    it('explains a microphone refusal separately from a speech refusal', async () => {
      installNative({
        available: false,
        blocker: DictationBlocker.MicrophonePermissionDenied,
      });
      await mount();

      expect(latest.state.message).toMatch(/microphone/i);
    });
  });

  describe('on-device unavailable', () => {
    it('is blocked, and the reason names the device rather than the user', async () => {
      installNative({
        available: false,
        supportsOnDevice: false,
        blocker: DictationBlocker.OnDeviceUnavailable,
      });
      await mount();

      expect(latest.state.status).toBe('blocked');
      expect(latest.state.message).toMatch(/cannot recognise speech offline/i);
      expect(latest.state.message).toMatch(/will not send your voice away/i);
    });
  });

  describe('a session', () => {
    it('reports listening, and shows the transcript as it arrives', async () => {
      const native = installNative();
      await mount();

      await ReactTestRenderer.act(async () => {
        await latest.actions.begin();
      });
      await flush();
      expect(latest.state.status).toBe('listening');

      await ReactTestRenderer.act(async () => {
        native.emit('it was');
      });
      expect(latest.state.partial).toBe('it was');

      await ReactTestRenderer.act(async () => {
        native.emit('it was a good day');
      });
      expect(latest.state.partial).toBe('it was a good day');
    });

    it('returns the transcript on finish and goes back to idle', async () => {
      installNative();
      await mount();

      await ReactTestRenderer.act(async () => {
        await latest.actions.begin();
      });
      await flush();

      let transcript = '';
      await ReactTestRenderer.act(async () => {
        transcript = await latest.actions.finish();
      });
      await flush();

      expect(transcript).toBe('it was a good day');
      expect(latest.state.status).toBe('idle');
      expect(latest.state.partial).toBe('');
    });

    it('says so when nothing was picked up', async () => {
      const native = installNative();
      native.setTranscript('   ');
      await mount();

      await ReactTestRenderer.act(async () => {
        await latest.actions.begin();
      });
      await flush();
      await ReactTestRenderer.act(async () => {
        await latest.actions.finish();
      });
      await flush();

      expect(latest.state.heardNothing).toBe(true);
      expect(latest.state.status).toBe('idle');
    });

    it('throws the transcript away when abandoned mid-sentence', async () => {
      const native = installNative();
      await mount();

      await ReactTestRenderer.act(async () => {
        await latest.actions.begin();
      });
      await flush();
      await ReactTestRenderer.act(async () => {
        native.emit('something half said');
      });

      await ReactTestRenderer.act(async () => {
        await latest.actions.abandon();
      });
      await flush();

      expect(native.calls).toContain('cancel');
      // Cancel, not stop: nothing is returned and nothing is kept.
      expect(native.calls).not.toContain('stop');
      expect(latest.state.partial).toBe('');
      expect(latest.state.status).toBe('idle');
      expect(latest.state.heardNothing).toBe(false);
    });
  });

  describe('the microphone closes when it should', () => {
    const begin = async () => {
      await ReactTestRenderer.act(async () => {
        await latest.actions.begin();
      });
      await flush();
    };

    it('when the app goes to the background, but not for a system prompt', async () => {
      const native = installNative();
      await mount();
      await begin();

      await changeAppState('inactive');
      expect(latest.state.status).toBe('listening');

      await changeAppState('background');
      expect(native.calls).toContain('cancel');
      expect(latest.state.status).toBe('idle');
      expect(delivered).toEqual([]);
    });

    it('when it is abandoned while still opening', async () => {
      const native = installNative();
      await mount();
      let begun: Promise<void> = Promise.resolve();
      await ReactTestRenderer.act(async () => {
        begun = latest.actions.begin();
        await latest.actions.abandon();
        await begun;
      });
      await flush();

      expect(latest.state.status).toBe('idle');
      // Either it never opened, or it was closed after opening.
      expect(native.calls.lastIndexOf('cancel')).toBeGreaterThan(
        native.calls.lastIndexOf('start'),
      );
    });
  });

  it('hands over the words already heard when recognition fails', async () => {
    const native = installNative();
    await mount();
    await ReactTestRenderer.act(async () => {
      await latest.actions.begin();
    });
    await flush();
    await ReactTestRenderer.act(async () => {
      native.emit('half a thought');
    });
    await ReactTestRenderer.act(async () => {
      for (const listener of errorListeners) {
        listener({ code: 'recognition_failed', message: 'It stopped.' });
      }
    });

    expect(delivered).toEqual(['half a thought']);
    expect(latest.state.status).toBe('idle');
    expect(latest.state.message).toBe('It stopped.');
  });

  it('never leaves the microphone open when the screen goes away', async () => {
    const native = installNative();
    await mount();

    await ReactTestRenderer.act(async () => {
      await latest.actions.begin();
    });
    await flush();
    expect(latest.state.status).toBe('listening');

    await ReactTestRenderer.act(() => {
      tree.unmount();
    });

    expect(native.calls).toContain('cancel');
  });

  it('is blocked, not crashing, with no native module at all', async () => {
    await mount();

    expect(latest.state.status).toBe('blocked');
    expect(latest.state.availability.supportsOnDevice).toBe(false);
  });
});

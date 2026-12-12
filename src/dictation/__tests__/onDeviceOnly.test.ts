/**
 * DICTATION CAN NEVER RUN IN SERVER MODE.
 *
 * The guarantee is enforced in Swift, which Jest cannot execute, so it is
 * audited two ways:
 *
 *  1. The Swift source is read and checked structurally — one request
 *     factory, the on-device flag always true, no fallback.
 *  2. The TypeScript side is exercised, proving it refuses rather than
 *     degrades when on-device recognition is unavailable.
 *
 * Neither alone is sufficient. Together they mean a change on either side of
 * the bridge that opened the door would fail the build.
 */
import fs from 'fs';
import path from 'path';
import { NativeModules } from 'react-native';
import {
  DictationBlocker,
  getAvailability,
  isDictationSupported,
  startDictation,
} from '../dictation';

const ROOT = path.join(__dirname, '..', '..', '..');
const ENGINE = fs.readFileSync(
  path.join(ROOT, 'ios/DOPE/DictationEngine.swift'),
  'utf8',
);
const BRIDGE = fs.readFileSync(
  path.join(ROOT, 'ios/DOPE/DictationBridge.m'),
  'utf8',
);

/** Swift source minus comments, so prose about the rule is not the evidence. */
function code(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}

const ENGINE_CODE = code(ENGINE);
const BRIDGE_CODE = code(BRIDGE);

describe('the native engine, audited as source', () => {
  it('creates a recognition request in exactly one place', () => {
    // More than one factory is more than one thing to keep correct.
    const initialisers =
      ENGINE_CODE.match(/SFSpeechAudioBufferRecognitionRequest\(\)/g) ?? [];
    expect(initialisers).toHaveLength(1);
  });

  it('sets requiresOnDeviceRecognition to true, and never to anything else', () => {
    const assignments =
      ENGINE_CODE.match(/requiresOnDeviceRecognition\s*[=]\s*[^\s;]+/g) ?? [];

    expect(assignments).toHaveLength(1);
    expect(assignments[0]).toMatch(/[=]\s*true$/);
    expect(ENGINE_CODE).not.toMatch(/requiresOnDeviceRecognition\s*=\s*false/);
  });

  it('sets the flag in the same factory that builds the request', () => {
    // Guards against the initialiser moving away from its flag, which would
    // leave a window where a bare request could be returned.
    const factory = ENGINE_CODE.match(
      /func makeOnDeviceRequest\(\)[\s\S]*?\n {2}\}/,
    );
    expect(factory).not.toBeNull();
    expect(factory![0]).toContain('SFSpeechAudioBufferRecognitionRequest()');
    expect(factory![0]).toContain('requiresOnDeviceRecognition = true');
  });

  it('gates starting on supportsOnDeviceRecognition', () => {
    expect(ENGINE_CODE).toContain('supportsOnDeviceRecognition');
    expect(ENGINE_CODE).toMatch(
      /guard\s+recognizer\.supportsOnDeviceRecognition\s+else/,
    );
  });

  it('has no server-side fallback anywhere', () => {
    for (const smell of [
      'requiresOnDeviceRecognition = false',
      'fallbackToServer',
      'allowServer',
      'useServer',
    ]) {
      expect({ smell, found: ENGINE_CODE.includes(smell) }).toEqual({
        smell,
        found: false,
      });
    }
  });

  it('keeps no audio: no file is ever opened or written', () => {
    for (const persistence of [
      'AVAudioFile',
      'AVAudioRecorder',
      'writeToFile',
      'FileManager',
      'Data(contentsOf',
      '.write(to',
    ]) {
      expect({
        api: persistence,
        found: ENGINE_CODE.includes(persistence),
      }).toEqual({ api: persistence, found: false });
    }
  });

  it('exposes no option that could ask for server recognition', () => {
    // The bridge takes no arguments on start at all, so there is nothing JS
    // could pass that would change the mode.
    expect(BRIDGE_CODE).toMatch(/RCT_EXPORT_METHOD\(start\s*\n?\s*:/);
    expect(BRIDGE_CODE).not.toContain('requiresOnDevice');
    expect(BRIDGE_CODE).not.toContain('SFSpeech');
  });
});

describe('the TypeScript side refuses rather than degrades', () => {
  type Modules = Record<string, unknown>;

  function install(availability: {
    available: boolean;
    supportsOnDevice: boolean;
    blocker: DictationBlocker;
  }) {
    const started: number[] = [];
    (NativeModules as Modules).DictationBridge = {
      getAvailability: () =>
        Promise.resolve({ ...availability, locale: 'en-GB' }),
      requestPermissions: () =>
        Promise.resolve({ ...availability, locale: 'en-GB' }),
      start: () => {
        started.push(1);
        return Promise.resolve(DictationBlocker.None);
      },
      stop: () => Promise.resolve('transcript'),
      cancel: () => Promise.resolve(true),
    };
    return { startCount: () => started.length };
  }

  afterEach(() => {
    delete (NativeModules as Modules).DictationBridge;
  });

  it('never calls start when on-device recognition is unavailable', async () => {
    const native = install({
      available: false,
      supportsOnDevice: false,
      blocker: DictationBlocker.OnDeviceUnavailable,
    });

    const result = await startDictation();

    expect(result).toEqual({
      started: false,
      blocker: DictationBlocker.OnDeviceUnavailable,
    });
    // The decisive assertion: the native call was never even attempted.
    expect(native.startCount()).toBe(0);
  });

  it('refuses even if the native side wrongly reports itself available', () => {
    // Defence in depth: supportsOnDevice false wins over available true, so
    // a bug on one side of the bridge cannot open the door on its own.
    const native = install({
      available: true,
      supportsOnDevice: false,
      blocker: DictationBlocker.None,
    });

    return startDictation().then(result => {
      expect(result).toEqual({
        started: false,
        blocker: DictationBlocker.OnDeviceUnavailable,
      });
      expect(native.startCount()).toBe(0);
    });
  });

  it('starts only when on-device recognition is genuinely available', async () => {
    const native = install({
      available: true,
      supportsOnDevice: true,
      blocker: DictationBlocker.None,
    });

    expect(await startDictation()).toEqual({ started: true });
    expect(native.startCount()).toBe(1);
  });

  it('is unavailable, not server-backed, when there is no native module', async () => {
    expect(isDictationSupported()).toBe(false);
    expect(await getAvailability()).toEqual(
      expect.objectContaining({ available: false, supportsOnDevice: false }),
    );
    expect(await startDictation()).toEqual({
      started: false,
      blocker: DictationBlocker.RecogniserUnavailable,
    });
  });
});

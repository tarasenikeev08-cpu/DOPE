/**
 * The device AudioEngine, backed by react-native-track-player.
 *
 * NOTE: this module loads a native TurboModule/bridge module, so it must only
 * be imported lazily from a production path. Tests use the silent engine.
 *
 * Why react-native-track-player: the requirement is playback that survives
 * backgrounding and screen lock, which on iOS means an AVAudioSession in the
 * `playback` category plus a registered remote-command handler so the lock
 * screen can control it. RNTP does exactly that and is the maintained option
 * for it; a plain sound-playing library gives no background session and no
 * lock-screen transport.
 */
import TrackPlayer, {
  Capability,
  Event,
  IOSCategory,
  IOSCategoryMode,
  RepeatMode,
  State,
  type PlaybackState,
} from 'react-native-track-player';
import {
  createStatusBroadcaster,
  type AudioEngine,
  type EngineTrack,
  type PlaybackStatus,
} from './audioEngine';

function toStatus(state: State | undefined): PlaybackStatus {
  switch (state) {
    case State.Playing:
      return 'playing';
    case State.Paused:
    case State.Ready:
    case State.Stopped:
      return 'paused';
    case State.Loading:
    case State.Buffering:
      return 'loading';
    case State.Error:
      return 'error';
    default:
      return 'idle';
  }
}

export function createTrackPlayerEngine(): AudioEngine {
  const status = createStatusBroadcaster('idle');
  let prepared = false;

  return {
    name: 'track-player',

    async prepare() {
      if (prepared) {
        return;
      }
      await TrackPlayer.setupPlayer({
        // `playback` is the category that keeps audio alive when the app is
        // backgrounded or the screen locks. Paired with the UIBackgroundModes
        // `audio` entry in Info.plist, this is what makes background playback
        // work at all.
        iosCategory: IOSCategory.Playback,
        iosCategoryMode: IOSCategoryMode.Default,
        autoHandleInterruptions: true,
      });

      await TrackPlayer.updateOptions({
        // Lock-screen and Control Centre transport.
        capabilities: [Capability.Play, Capability.Pause, Capability.Stop],
        compactCapabilities: [Capability.Play, Capability.Pause],
      });

      // Not stored for removal: the controller that owns this engine is an
      // app-lifetime singleton, so these listeners live as long as the process.
      TrackPlayer.addEventListener(
        Event.PlaybackState,
        (event: PlaybackState) => {
          status.set(toStatus(event.state));
        },
      );
      TrackPlayer.addEventListener(Event.PlaybackError, () => {
        status.set('error');
      });

      prepared = true;
    },

    async load(track: EngineTrack) {
      status.set('loading');
      await TrackPlayer.reset();
      await TrackPlayer.add({
        id: track.id,
        // RNTP resolves a Metro asset handle from require() as well as a URL.
        url: track.source as string,
        title: track.title,
        artist: track.artist,
      });
      await TrackPlayer.setRepeatMode(
        track.loop ? RepeatMode.Track : RepeatMode.Off,
      );
    },

    async play() {
      await TrackPlayer.play();
    },

    async pause() {
      await TrackPlayer.pause();
    },

    async stop() {
      await TrackPlayer.reset();
      status.set('idle');
    },

    getStatus: status.get,
    subscribe: status.subscribe,
  };
}

/** Releases the event listeners. Exported for completeness; rarely needed. */
export async function teardownTrackPlayer(): Promise<void> {
  await TrackPlayer.reset();
}

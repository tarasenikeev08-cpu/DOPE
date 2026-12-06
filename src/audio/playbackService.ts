/**
 * The react-native-track-player playback service.
 *
 * iOS delivers lock-screen and Control Centre commands to this handler, which
 * runs outside the React tree — it must be registered at app start (see
 * index.js) or remote transport controls silently do nothing.
 *
 * It only forwards transport commands to the player. Listening time is NOT
 * logged here: the controller observes playback state and owns that, so there
 * is exactly one place deciding when a focus session starts and ends.
 */
import TrackPlayer, { Event } from 'react-native-track-player';

export default async function playbackService(): Promise<void> {
  TrackPlayer.addEventListener(Event.RemotePlay, () => {
    TrackPlayer.play();
  });
  TrackPlayer.addEventListener(Event.RemotePause, () => {
    TrackPlayer.pause();
  });
  TrackPlayer.addEventListener(Event.RemoteStop, () => {
    TrackPlayer.reset();
  });
}

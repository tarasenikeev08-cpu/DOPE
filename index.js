/**
 * @format
 */

import { AppRegistry } from 'react-native';
import TrackPlayer from 'react-native-track-player';
import App from './src/app/App';
import { name as appName } from './app.json';

AppRegistry.registerComponent(appName, () => App);

// Must be registered at app start, outside the React tree: iOS delivers
// lock-screen and Control Centre transport commands to this service, and
// without it those controls appear but do nothing.
TrackPlayer.registerPlaybackService(
  () => require('./src/audio/playbackService').default,
);

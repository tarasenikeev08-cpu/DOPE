/**
 * Home-screen widget support.
 *
 * The widget itself is a Swift/WidgetKit extension under ios/DOPEWidget; this
 * directory is only the app side — the payload it reads, and the bridge that
 * writes it. See ios/DOPEWidget/README.md for the Xcode setup.
 */
export {
  WIDGET_SNAPSHOT_VERSION,
  buildWidgetSnapshot,
  deriveNudges,
  type WidgetRoutineProgress,
  type WidgetSnapshot,
  type WidgetSnapshotInputs,
} from './widgetSnapshot';

export {
  clearWidgetSnapshot,
  isWidgetSupported,
  publishWidgetSnapshot,
  readWidgetSnapshotInputs,
} from './widgetSnapshotStore';

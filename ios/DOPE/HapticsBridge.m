//
//  HapticsBridge.m
//  DOPE — ADD TO THE APP TARGET ONLY.
//
//  ══════════════════════════════════════════════════════════════════════════
//  WHY A HAND-WRITTEN MODULE AND NOT A LIBRARY
//  ══════════════════════════════════════════════════════════════════════════
//  React Native core exposes no haptics API at all. The usual answer,
//  react-native-haptic-feedback, is a CocoaPod — and this project is built by
//  hand, so every pod is a manual step and a version to keep in sync. What it
//  would provide is the thirty lines below.
//
//  Objective-C, like the other two bridges in this target, so there is no
//  bridging header to configure.
//
//  ══════════════════════════════════════════════════════════════════════════
//  SELECTION, NOT IMPACT
//  ══════════════════════════════════════════════════════════════════════════
//  UISelectionFeedbackGenerator is the one Apple's own pickers and sliders use
//  as a value passes a detent. It is a single light tick with no weight to it.
//  UIImpactFeedbackGenerator is the wrong family here: even its .light style
//  reads as a knock, and ten of them across one drag would feel like a rattle.
//
//  ══════════════════════════════════════════════════════════════════════════
//  WHAT THE SYSTEM DECIDES, NOT US
//  ══════════════════════════════════════════════════════════════════════════
//  There is no public API to read Settings > Sounds & Haptics > System
//  Haptics. There does not need to be: UIFeedbackGenerator honours it itself
//  and silently does nothing when it is off. So this module never tries to
//  guess that setting — it asks, and iOS declines where appropriate. The
//  Reduce Motion check that the JS side applies is a separate, stricter gate
//  on top of that, because a user who has asked for less movement has not
//  necessarily turned haptics off system-wide.
//
//  The generator is held as a property rather than created per tick. Creating
//  one costs a Taptic Engine warm-up, and `prepare` is what keeps the tick in
//  time with the finger instead of arriving a frame or two late.
//

#import "HapticsBridge.h"

#import <UIKit/UIKit.h>

@interface HapticsBridge ()
@property(nonatomic, strong, nullable) UISelectionFeedbackGenerator *generator;
@end

@implementation HapticsBridge

RCT_EXPORT_MODULE();

/// UIKit objects must be created on the main thread.
+ (BOOL)requiresMainQueueSetup {
  return YES;
}

/// Every method here touches UIKit.
- (dispatch_queue_t)methodQueue {
  return dispatch_get_main_queue();
}

/// Warms the Taptic Engine at the start of a gesture.
///
/// Without this the first tick of a drag lands noticeably later than the rest,
/// which reads as the control stuttering rather than as feedback. iOS keeps
/// the engine warm for a short while and powers it back down on its own, so
/// this is a hint and never a resource to release.
RCT_EXPORT_METHOD(prepare) {
  if (self.generator == nil) {
    self.generator = [UISelectionFeedbackGenerator new];
  }
  [self.generator prepare];
}

/// One tick. The value just passed a detent.
RCT_EXPORT_METHOD(selectionChanged) {
  if (self.generator == nil) {
    self.generator = [UISelectionFeedbackGenerator new];
  }
  [self.generator selectionChanged];
  // Keeps the engine warm for the next tick in the same drag.
  [self.generator prepare];
}

/// Lets the engine spin down at the end of a gesture.
///
/// Not called `release`: under ARC that name belongs to NSObject, and defining
/// it is a compile error.
RCT_EXPORT_METHOD(finish) {
  self.generator = nil;
}

@end

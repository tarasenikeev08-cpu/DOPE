//
//  DictationBridge.h
//  DOPE — ADD TO THE APP TARGET ONLY.
//
//  React Native module for on-device dictation. An event emitter, because the
//  transcript arrives progressively while the user is still speaking.
//

#import <React/RCTEventEmitter.h>
#import <React/RCTBridgeModule.h>

NS_ASSUME_NONNULL_BEGIN

@interface DictationBridge : RCTEventEmitter <RCTBridgeModule>
@end

NS_ASSUME_NONNULL_END

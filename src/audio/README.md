# Audio

## Library: react-native-track-player 4.1.2

Chosen because the requirement is playback that **survives backgrounding and
screen lock**. On iOS that means an `AVAudioSession` in the `playback` category
plus a registered remote-command handler so the lock screen and Control Centre
can drive the transport. RNTP does both and is the maintained option for it; a
plain sound-playing library gives you neither. (v4.1.2 is the current stable
line — v5 is alpha-only.)

**It is a native module.** See "iOS setup" below.

## Structure

```
audioEngine.ts         The interface. Imports nothing native.
trackPlayerEngine.ts   Device adapter (RNTP). Lazily imported.
silentAudioEngine.ts   Fake engine for tests, and the fallback if setup fails.
playbackService.ts     Lock-screen / Control Centre command handler.
playbackController.ts  Engine + listening-time logging. The only place that
                       decides when a focus session starts and ends.
soundwaveLibrary.ts     THE MANIFEST — the only file real tracks touch.
```

The engine knows nothing about focus sessions; the session logging knows nothing
about audio libraries. Swapping the library means rewriting one adapter.

The controller is a **module singleton, not owned by the screen**: audio keeps
playing when the Soundwaves tab unmounts or the app is backgrounded, so tying
the session to a component's lifetime would truncate real listening time.

## Dropping in the real tracks

1. Put the audio files in `assets/audio/`. Metro bundles `wav`, `mp3`, `m4a`,
   `aac` and `caf` out of the box, and RNTP resolves a `require()` handle.
2. Edit the entries in `soundwaveLibrary.ts`: title, description, group, icon,
   `source`, the real `specifiedHz`, and `isPlaceholder: false`.
3. Delete the placeholders from `assets/audio/`.

No player, controller or screen code changes.

### The current placeholders

Synthesised by `scripts/generate-placeholder-tones.js`, so there is no
third-party audio in this repository and no licensing question. Each is a
1-second stereo loop with the carrier on the left channel and carrier + beat on
the right — binaural beats. Every frequency is a whole number of Hz, so a
1-second loop holds a whole number of cycles in both channels and repeats
without a click. Regenerate with:

```bash
node scripts/generate-placeholder-tones.js
```

Their frequencies are whatever looped cleanly. They are **not** a
recommendation, which is why `specifiedHz` is `null`. The app does not say they
are stand-ins, so replace them before it ships.

## iOS setup

`UIBackgroundModes: [audio]` is already committed in `ios/DOPE/Info.plist`, and
the playback service is already registered in `index.js`. What remains:

```bash
cd ios && pod install && cd ..
```

Then confirm in Xcode that the capability is recognised: select the **DOPE**
target → **Signing & Capabilities** → you should see **Background Modes** with
**Audio, AirPlay, and Picture in Picture** ticked. If the section is missing,
add it with **+ Capability → Background Modes** and tick that box — it writes
the same Info.plist key that is already there, so nothing will be duplicated.

Background audio cannot be verified in the simulator in any meaningful way; test
on a device by starting a tone and locking the screen.

## Listening time

The controller writes `focus_sessions` rows through `focusSessionRepository`:
one row per continuous stretch of playback, `kind: 'soundwave'`, with the track
id. Home and Statistics already read these.

A session orphaned by the app being killed mid-playback is **discarded** on next
launch, not closed. It has no end time, so it measures nothing: ending it "now"
would bill the user for hours they may have spent asleep, and ending it at its
start would add a 0-minute session to their statistics.

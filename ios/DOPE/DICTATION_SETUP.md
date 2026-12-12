# Dictation — Xcode setup

Three files to add to the **DOPE app target**. No new dependency, no pod, no
new target, no capability. This is the shortest setup in the project.

Everything here works on the **simulator** — but see *What you cannot test on
a simulator* at the bottom, because speech recognition is one of the few
things the simulator does badly.

---

## What it is

| File | What it does |
|---|---|
| `DictationEngine.swift` | All of it. Microphone, recogniser, the on-device enforcement. |
| `DictationBridge.h` | Declares the React Native module. |
| `DictationBridge.m` | Exposes the Swift to JavaScript. No logic of its own. |

No library. Apple's own `Speech` and `AVFoundation` frameworks, which Swift
links automatically — you do **not** need to add them under "Link Binary With
Libraries".

The reason it is hand-written rather than `@react-native-voice/voice`: the
whole requirement is that recognition can never run on Apple's servers.
Owning the one file that creates the recognition request is what makes that
checkable, and a test audits it. With a third-party package the audit would
be against `node_modules`, which changes on any update.

---

## Step 1 — Open the workspace

```bash
cd ios && pod install && open DOPE.xcworkspace
```

`pod install` is **not required for this change** — nothing was added to the
Podfile. Run it only if you have not since the last `npm install`.

---

## Step 2 — Add the three files to the app target

1. In the Project Navigator, right-click the **DOPE** group — the one holding
   `AppDelegate.swift` — and choose **Add Files to "DOPE"…**
2. Navigate to `ios/DOPE/` and select all three:
   - `DictationEngine.swift`
   - `DictationBridge.h`
   - `DictationBridge.m`
3. In the options at the bottom of the dialog:
   - **Copy items if needed:** UNCHECKED — they are already in place.
   - **Add to targets:** tick **DOPE** only. **Untick DOPEWidget** if it is
     listed.
4. Click **Add**.

Do not add `DICTATION_SETUP.md`.

**Verify:** select `DictationEngine.swift`, open the File Inspector (⌥⌘1),
and check **Target Membership** shows **DOPE** ticked and nothing else.

---

## Step 3 — Confirm the permission strings

They are already written into `ios/DOPE/Info.plist`, so there is nothing to
type. Worth reading once, because these exact strings are what the system
shows the user:

- `NSMicrophoneUsageDescription`
- `NSSpeechRecognitionUsageDescription`

To see them in Xcode: select the **DOPE** target → **Info** tab. They appear
as "Privacy — Microphone Usage Description" and "Privacy — Speech Recognition
Usage Description".

A test asserts these are the **only** two usage descriptions in the plist, so
if you add a third the build's test run will tell you.

---

## Step 4 — Build and run

Scheme **DOPE**, any simulator, ⌘R. Then: Journal tab → scroll to **Note** →
**Dictate**.

You will get two permission prompts the first time, microphone and speech
recognition. Both must be allowed; refusing either disables dictation and the
screen says which one.

---

## What you cannot test on a simulator

**This is the important part.**

- The simulator has no real microphone — it uses your Mac's. That part works.
- **On-device recognition is frequently unavailable on the simulator**, and
  may be unavailable for your Mac's locale even when it would work on a real
  iPhone. When it is, you will see the app's blocked state:

  > Your device cannot recognise speech offline for this language, so
  > dictation is switched off. DOPE will not send your voice away to
  > transcribe it. Typing still works.

  **That is the feature working correctly, not a bug.** It is exactly the
  refusal the design calls for. If you see it, dictation is behaving as
  specified — it just cannot demonstrate a transcript on that machine.

- To see a transcript you may need a real device with the offline model for
  your language downloaded (iOS Settings → General → Keyboard → Dictation, or
  simply having used system dictation offline once).

- **No paid Apple account is needed** for any of this. Unlike the widget's App
  Group, microphone and speech recognition need no entitlement and no
  provisioning profile — just the two Info.plist strings, which are already
  there. This runs on a free personal team, on simulator and on device.

---

## Troubleshooting

**`'DOPE-Swift.h' file not found`** in `DictationBridge.m`
: The generated Swift header is named after the target's *Product Module
  Name*. Target → Build Settings → search `Product Module Name`, then change
  the `#import "DOPE-Swift.h"` line to match.

**`cannot find 'DictationEngine' in scope`**
: `DictationEngine.swift` is not a member of the DOPE target. Redo the Target
  Membership check in Step 2.

**`No such module 'Speech'`**
: Rare — Swift auto-links it. If it happens, target → **General** →
  **Frameworks, Libraries, and Embedded Content** → **+** → add
  `Speech.framework` and `AVFoundation.framework`.

**The Dictate button is there but does nothing, and no prompt appears**
: The module did not register. Check `DictationBridge.m` is in the target's
  **Build Phases → Compile Sources**.

**Dictation is permanently blocked saying speech recognition is off**
: iOS Settings → DOPE → toggle Speech Recognition and Microphone on. The app
  re-checks whenever it returns to the foreground, so you do not need to
  restart it.

**Audio stops when I start dictating**
: Expected. The recorder takes the audio session, which stops soundwave
  playback. Dictating over your own playing audio is not a use case, and the
  player re-establishes its session the next time you press play.

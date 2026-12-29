# Rating slider feel — haptics setup, magnetism tuning, and how to verify

Two files to add to the **DOPE app target**. No new dependency, **no pod**, no
new target, no capability, no Info.plist key. Shorter than the dictation setup.

**You cannot verify this on a simulator.** It will build and run there and feel
exactly as it does today, because the simulator has no Taptic Engine and
`UISelectionFeedbackGenerator` silently does nothing. See *Verifying on a real
device* below — and note you do **not** need a paid developer account for it.

---

## What it is

| File | What it does |
|---|---|
| `HapticsBridge.h` | Declares the React Native module. |
| `HapticsBridge.m` | All of it. Three methods over `UISelectionFeedbackGenerator`. |

No library. `UIKit`, which every iOS target already links — you do **not** need
to add anything under "Link Binary With Libraries".

### Why not `react-native-haptic-feedback`

React Native core exposes no haptics API, so something had to be written or
installed. The usual package is a CocoaPod, and you build this project by
hand: a pod is a `pod install`, a lockfile and a version to keep in step with
React Native. What it provides is the thirty lines in `HapticsBridge.m`.

**So: no pod install for this change.** If you ever do add that library
instead, `pod install` alone would be enough — it has no capability or plist
requirements either.

### Why *selection* and not *impact*

`UISelectionFeedbackGenerator` is what Apple's own pickers and sliders use as a
value passes a detent: one light tick with no weight to it.
`UIImpactFeedbackGenerator` is the wrong family — even `.light` reads as a
knock, and ten of them across one drag would feel like a rattle.

---

## Adding the files

1. Open `ios/DOPE.xcworkspace` (the **workspace**, not the project).
2. In the Project navigator, select the **`DOPE`** group (the yellow folder
   containing `AppDelegate.swift`).
3. **File ▸ Add Files to "DOPE"…**
4. Select `HapticsBridge.h` and `HapticsBridge.m` together.
5. Before clicking Add, check:
   - **Copy items if needed** — *unchecked*. They are already in place.
   - **Add to targets** — **DOPE** ticked, **DOPEWidgetExtension** unticked.
6. Click **Add**.
7. Confirm it landed: select the **DOPE** target ▸ **Build Phases** ▸ **Compile
   Sources**. `HapticsBridge.m` should be in the list. (`.h` files never
   appear there — that is correct.)
8. Build (⌘B).

That is the whole setup. The JavaScript side finds the module by name at
runtime; nothing needs registering.

### If you skip this step

The app still works. `NativeModules.HapticsBridge` is simply absent, every
call becomes a no-op, and the slider behaves exactly as it did before —
continuous, silent, and fully functional. A test covers that path. Feedback is
a refinement; its absence is not a broken build.

---

## Verifying on a real device

**You do not need a paid Apple Developer account.** Free provisioning with a
personal Apple ID runs your own builds on your own device. The certificate
expires after 7 days and the app stops launching until you rebuild — fine for
checking a haptic.

1. Xcode ▸ Settings ▸ **Accounts** ▸ **+** ▸ Apple ID, and sign in.
2. Select the **DOPE** target ▸ **Signing & Capabilities**.
   - **Automatically manage signing** ticked.
   - **Team**: your name (Personal Team).
   - **Bundle Identifier**: if it is rejected as taken, append something —
     `org.reactjs.native.example.DOPE.yourname`.
3. Plug the iPhone in, trust the computer, and pick it in the run destination
   menu.
4. Run (⌘R). The first launch fails with "Untrusted Developer": on the phone,
   **Settings ▸ General ▸ VPN & Device Management ▸ [your Apple ID] ▸ Trust**.
   Run again.

### Device requirements

| | |
|---|---|
| Hardware | **iPhone 7 or newer.** The Taptic Engine for feedback generators arrived with it. iPad has **no** haptics at all — it will be silent on every model. |
| Setting | **Settings ▸ Sounds & Haptics ▸ System Haptics** must be **on**. iOS honours this itself and the generator does nothing when it is off. |
| Silent mode | Irrelevant. The ring/silent switch does not affect haptics. |
| Low Power Mode | **Suppresses haptics on some iOS versions.** Turn it off before concluding anything is broken. |

### The checks

| Check | What you should feel |
|---|---|
| **Slow drag** | Drag a rating slowly from 1 to 10. Ten distinct light ticks, one as each number appears. The tick should land with the number change, not after it. |
| **Still continuous** | The thumb must follow your finger with no catching. It is eased gently toward whole numbers (see *Tuning the magnetism*), so expect a slight lingering on each value — but never a jump, a click, or a sense that it is resisting you. |
| **Magnetism** | Try to land on a specific number. It should feel easier than a purely linear thumb without feeling like the thumb is doing it for you. If it clicks into place, turn `MAGNETISM` down. |
| **Tap and scroll** | Tap anywhere on a track: it goes to that number. Swipe up starting on a track: the page scrolls and **no rating changes**. |
| **Inside one step** | Wiggle your finger within one number without crossing. Silence. |
| **Fast flick** | Flick across the whole track. A few ticks, not a buzz or a smear. Throttled to one per 40ms. |
| **Reduce Motion** | Settings ▸ Accessibility ▸ Motion ▸ **Reduce Motion** on. Drag again: **no ticks at all**, and the slider still works normally. Turn it off and the ticks come back **without relaunching** — it follows the system event live. |
| **System Haptics off** | Settings ▸ Sounds & Haptics ▸ System Haptics off. No ticks. |
| **VoiceOver** | Turn VoiceOver on, focus a rating, swipe up and down. The value changes and is read aloud. **No tick from us** — VoiceOver makes its own feedback and doubling it would be noise. |

---

## Tuning the magnetism

The thumb is eased toward whole numbers so a number is easier to land on. The
strength is **one constant**, and nothing else needs touching:

```
src/screens/journal/components/RatingSlider.tsx  →  export const MAGNETISM
```

| Value | How it feels |
|---|---|
| `0` | Off — a purely linear thumb. |
| **`0.3`** | **Shipped default.** 0.70x finger speed on a value, 1.15x between; 0.96pt of drift at most on a 300pt track. Barely-visible lingering. |
| `0.45` | 0.55x and 1.44pt. The next stop up if `0.3` does not help enough. |
| `0.7` | 4.5x velocity ratio, 2.25pt drift. Starts to read as sticky. |
| `1` | The thumb stops dead on each value. A notched feel — do not ship. |

Change it, save, and shake the device to reload — this is JavaScript, so there
is **no Xcode rebuild** for a tuning pass. Err downward: the brief is to be too
subtle rather than too strong.

**It cannot change which number you get.** The displayed value and the haptic
tick are both read from the raw finger position, never the eased one, so
`MAGNETISM` moves the thumb and nothing else. Tests hold that at every
strength, including `1`.

### What a simulator *can* still tell you

Everything except the sensation. The logic that decides whether to ask for a
tick is covered by tests, and on the simulator you can still confirm the
numbers change correctly, the thumb stays smooth, and nothing crashes with or
without the module added. **Magnetism is visual, so a simulator shows it
honestly** — only the haptic needs the device.

# DOPE home-screen widget — Xcode setup

The Swift and JS are written. What is left is the part only Xcode can do:
creating the extension target and granting both targets access to a shared
container. Follow this top to bottom; it assumes you have never added an
extension target before.

Everything here is **simulator-friendly except where marked**. You do not need
a paid Apple Developer account to build and run this on a simulator.

---

## What you are building

```
 ┌─────────────────────────┐        ┌──────────────────────────┐
 │ DOPE (app target)       │        │ DOPEWidget (extension)   │
 │                         │        │                          │
 │ JS computes the score   │        │ Reads the snapshot        │
 │   ↓                     │        │   ↓                      │
 │ WidgetSnapshotBridge.m  │ write  │ Renders small / medium   │
 │   ↓                     │ ─────► │                          │
 │ DopeWidgetSnapshotStore │        │ DopeWidgetSnapshotStore  │
 └──────────┬──────────────┘        └───────────┬──────────────┘
            │                                   │
            └────────► shared App Group ◄───────┘
```

The widget never opens the database. It only reads the small JSON payload the
app writes whenever the Focus Score is recomputed.

---

## Step 1 — Open the workspace (not the project)

```bash
cd ios && pod install && open DOPE.xcworkspace
```

Always `DOPE.xcworkspace`, never `DOPE.xcodeproj`, or the React Native pods
will not be linked.

---

## Step 2 — Create the widget extension target

1. In the Project Navigator (left sidebar), click the blue **DOPE** project
   icon at the very top.
2. In the editor that opens, find the **TARGETS** list on the left. At the
   bottom of that list click the **+** button.
3. A template chooser appears. Pick the **iOS** tab at the top, search for
   `Widget`, select **Widget Extension**, click **Next**.
4. Fill in:
   - **Product Name:** `DOPEWidget` — type it exactly, including the case.
   - **Team:** leave as-is (or your personal team).
   - **Include Live Activity:** **UNCHECK**.
   - **Include Configuration App Intent:** **UNCHECK**. (This matters — with
     it checked Xcode generates an `AppIntentTimelineProvider`, which does not
     match the `TimelineProvider` the code here uses.)
5. Click **Finish**.
6. Xcode asks **"Activate scheme DOPEWidget?"** — click **Cancel**. You want
   to keep running the DOPE app scheme; the widget builds along with it.

Xcode has now created a `DOPEWidget` group containing a few generated files.

---

## Step 3 — Delete the generated placeholder code

In the new `DOPEWidget` group, select these and delete them
(**Move to Trash**, not just "Remove Reference"):

- `DOPEWidget.swift`
- `DOPEWidgetBundle.swift` (if present)
- `AppIntent.swift` (if present)

**Keep** `Assets.xcassets` and `Info.plist` if Xcode created them.

If Xcode created `DOPEWidget.entitlements`, keep that too.

---

## Step 4 — Add the real widget files

The files are already on disk at `ios/DOPEWidget/`. Xcode does not know about
them yet.

1. Right-click the **DOPEWidget** group → **Add Files to "DOPE"…**
2. Navigate to `ios/DOPEWidget/` and select **both**:
   - `DopeWidget.swift`
   - `DopeWidgetViews.swift`
3. Before clicking Add, check the options at the bottom of the dialog:
   - **Copy items if needed:** UNCHECKED (they are already in place)
   - **Add to targets:** tick **DOPEWidget** only. **Untick DOPE.**
4. Click **Add**.

Do not add `README.md`.

If you added these files before the redesign, there is nothing to redo: no file
was added or renamed.

---

## Step 5 — Add the shared file to BOTH targets

This is the step people get wrong. One file has to compile into both targets.

1. Right-click the top-level **DOPE** group → **Add Files to "DOPE"…**
2. Navigate to `ios/WidgetShared/` and select `DopeWidgetSnapshot.swift`.
3. In the options at the bottom:
   - **Copy items if needed:** UNCHECKED
   - **Add to targets:** tick **BOTH `DOPE` and `DOPEWidget`**.
4. Click **Add**.

**Verify it took:** select `DopeWidgetSnapshot.swift`, open the File Inspector
(right sidebar, ⌥⌘1), and look at **Target Membership**. Both `DOPE` and
`DOPEWidget` must be ticked. If only one is, tick the other here.

---

## Step 6 — Add the bridge files to the app target

1. Right-click the **DOPE** group (the one containing `AppDelegate.swift`) →
   **Add Files to "DOPE"…**
2. Select both from `ios/DOPE/`:
   - `WidgetSnapshotBridge.h`
   - `WidgetSnapshotBridge.m`
3. Options: **Copy items if needed** UNCHECKED, **Add to targets:** tick
   **DOPE** only. **Untick DOPEWidget.**
4. Click **Add**.

---

## Step 7 — Add the App Group to BOTH targets

The App Group is the shared container. It must be identical on both targets.

**Use this identifier:**

```
group.org.reactjs.native.example.DOPE
```

It matches the project's current bundle identifier. (See *Changing the
identifier* at the bottom if you later set a real bundle id.)

### On the app target

1. Select the blue **DOPE** project icon → **TARGETS** → **DOPE**.
2. Open the **Signing & Capabilities** tab.
3. Click **+ Capability** (top left of that tab).
4. Search for and double-click **App Groups**.
5. An "App Groups" section appears with an empty list. Click the **+** under
   it.
6. Type `group.org.reactjs.native.example.DOPE` and press Enter.
7. Make sure the checkbox beside it is **ticked**.

### On the widget target

8. Still in **TARGETS**, select **DOPEWidget**.
9. **Signing & Capabilities** → **+ Capability** → **App Groups**.
10. Click **+**, then enter **the same string**. Xcode may offer it in a
    dropdown — pick it rather than retyping, so a typo cannot creep in.
11. Make sure it is **ticked**.

> **Device-only note:** on a *real device* App Groups must be registered on
> the Apple Developer portal, which needs a **paid** account. With a free
> personal team Xcode will show an error like *"Cannot create a provisioning
> profile"* when you try to run on hardware. On the **simulator** the
> container is just a local directory and this works without a paid account,
> which is why this step is simulator-friendly for now.

---

## Step 8 — Check the widget target's deployment target

Xcode sometimes gives a new extension target a much newer minimum iOS than the
project has. The code here is written to compile at **iOS 15.1**, the project's
current target, so any value works — but a mismatch is worth knowing about.

1. TARGETS → **DOPEWidget** → **General**.
2. Look at **Minimum Deployments → iOS**.
3. Leave it alone unless you want SwiftUI canvas previews (see below), in which
   case set it to **17.0**.

Nothing in the widget requires iOS 17: the two iOS 17 APIs it uses
(`containerBackground` and `contentMarginsDisabled`) are behind `#available`
checks, with an iOS 15 path beside each.

---

## Step 9 — Build and run

1. Pick scheme **DOPE** and a simulator (any iPhone), then ⌘R.
2. Xcode builds the app *and* the widget extension together.

If the build fails, see *Troubleshooting* below.

---

## Step 10 — Add the widget to the simulator home screen

1. In the running simulator, press ⇧⌘H to reach the home screen.
2. Long-press any empty area of the home screen until the icons jiggle.
3. Tap the **+** in the top-left corner.
4. Search for **DOPE** and select it.
5. Swipe between the **small** and **medium** sizes, then tap **Add Widget**.

On a fresh install the widget shows its first-run state ("Open DOPE to begin").

6. Open the DOPE app, complete onboarding, tick a routine block or save a
   check-in, then return to the home screen. The widget updates — the app
   calls `reloadAllTimelines()` as soon as it writes a new snapshot.

> Widget refreshes in the simulator can be sluggish. If it looks stuck,
> long-press the widget → **Remove Widget**, then add it again.

---

## Optional — SwiftUI canvas previews

Handy for iterating on the layout without running the app. The `#Preview`
macro is an **iOS 17 API**, and unlike a view modifier a macro cannot be put
behind an `#available` check, so it is not in the source by default. To use it:

1. Set the DOPEWidget target's Minimum Deployment to **17.0** (Step 8).
2. Paste this at the bottom of `DopeWidgetViews.swift`:

```swift
#if DEBUG
#Preview("Small — today", as: .systemSmall) {
  DopeFocusWidget()
} timeline: {
  DopeEntry.make(snapshot: .sample(score: 81), at: Date())
}

#Preview("Small — settling", as: .systemSmall) {
  DopeFocusWidget()
} timeline: {
  DopeEntry.make(
    snapshot: .sample(score: 47, range: DopeWidgetRange(low: 43, high: 57)),
    at: Date()
  )
}

#Preview("Small — first run", as: .systemSmall) {
  DopeFocusWidget()
} timeline: {
  DopeEntry.placeholder()
}

#Preview("Medium — today", as: .systemMedium) {
  DopeFocusWidget()
} timeline: {
  DopeEntry.make(snapshot: .sample(score: 81), at: Date())
}

#Preview("Medium — settling", as: .systemMedium) {
  DopeFocusWidget()
} timeline: {
  DopeEntry.make(
    snapshot: .sample(score: 47, range: DopeWidgetRange(low: 43, high: 57)),
    at: Date()
  )
}

#Preview("Medium — stale", as: .systemMedium) {
  DopeFocusWidget()
} timeline: {
  DopeEntry.make(snapshot: .sample(score: 64, daysAgo: 3), at: Date())
}

#Preview("Medium — withheld", as: .systemMedium) {
  DopeFocusWidget()
} timeline: {
  DopeEntry.make(snapshot: .sample(score: 64, daysAgo: 12), at: Date())
}
#endif
```

`DopeWidgetSnapshot.sample(score:range:daysAgo:)` is already in the file, under
`#if DEBUG`.

---

## Troubleshooting

**`'DOPE-Swift.h' file not found`** in `WidgetSnapshotBridge.m`
: The generated Swift header is named after the target's *Product Module
  Name*. Select TARGETS → DOPE → **Build Settings**, search for
  `Product Module Name`, and change the `#import "DOPE-Swift.h"` line in
  `WidgetSnapshotBridge.m` to match whatever it says.

**`cannot find 'DopeWidgetSnapshotStore' in scope`** in the widget
: `DopeWidgetSnapshot.swift` is not a member of the DOPEWidget target. Redo
  the Target Membership check in Step 5.

**`cannot find type 'DopeEntry' in scope`**
: `DopeWidget.swift` was not added to the DOPEWidget target, or the generated
  placeholder from Step 3 is still present and clashing.

**`No such module 'WidgetKit'`** in the app target
: `DopeWidget.swift` or `DopeWidgetViews.swift` was accidentally added to the
  DOPE app target. Select the file, File Inspector, untick `DOPE`. (The shared
  `DopeWidgetSnapshot.swift` is fine in both — it guards its WidgetKit import
  with `#if canImport`.)

**Widget always shows "Open DOPE to begin", even after using the app**
: The App Group strings do not match, or one target is missing the capability.
  Compare them character by character in both targets' Signing &
  Capabilities. This is the single most common cause.

**Multiple `@main` / "'main' attribute can only apply to one type"**
: The generated `DOPEWidgetBundle.swift` from Step 3 is still there. Delete
  it; `DopeWidget.swift` declares the `@main` bundle.

**`'containerBackground' is only available in iOS 17.0 or newer`**
: Should not happen — the call is inside an `#available` check. If you see it,
  something was pasted outside that shim.

**`cannot find 'DopeEntry' in scope` only in a `#Preview` block**
: Previews need the widget target at iOS 17+. See *Optional — SwiftUI canvas
  previews*.

---

## Changing the identifier later

When you set a real bundle identifier, change the App Group in **three**
places and keep them identical:

1. The app target's Signing & Capabilities.
2. The widget target's Signing & Capabilities.
3. `DopeAppGroup.identifier` in `ios/WidgetShared/DopeWidgetSnapshot.swift`.

Nothing in the JavaScript refers to the identifier, so there is nothing to
change there.

---

## What the widget shows, and when

| Snapshot age (by the score's local day) | Behaviour |
|---|---|
| Today, settled | The arc filled to the score, HOLDING below it. |
| Today, settling | A steel band over the range, the range as the number, SETTLING below it. |
| 1–6 days | The same, with "Yesterday" / "4 days ago" under the state word. |
| 7+ days | **No number.** "No recent data". |
| No snapshot at all | First-run state: "Open DOPE to begin". |

Routine, focus time and the nudge are today's, not the score's. Once the day the
app wrote them is over they show "—" and "Open DOPE to update."

The nudge names the next routine block ("Deep work at 14:00."), so that one name,
in the user's own words, can be read on the Home Screen. Nothing from the journal
is ever in the snapshot.

The arc is 40pt in radius on the small widget and 44pt on the medium, or as large
as the widget allows with the state word 14pt clear of it. The smallest phones
get a slightly smaller arc.

Refresh: the app pushes a reload every time it recomputes the score, which
costs nothing from the widget's refresh budget. The timeline itself only
schedules an entry each time a block starts or ends today, because the nudge
changes then, and one per local midnight. It asks for a new timeline at the end,
roughly weekly. There is deliberately no short polling interval.

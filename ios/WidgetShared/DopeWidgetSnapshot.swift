//
//  DopeWidgetSnapshot.swift
//  Shared between the DOPE app target and the DOPEWidget extension target.
//
//  ADD THIS FILE TO BOTH TARGETS. The app writes the snapshot; the widget
//  reads it. Nothing else crosses the boundary — in particular the widget
//  never opens the SQLite database, which is the whole point of the design:
//  a widget extension has a small memory budget and a few seconds to render,
//  and two processes writing one database file is where this gets fragile.
//

import Foundation

#if canImport(WidgetKit)
import WidgetKit
#endif

/// The App Group both targets share.
///
/// CHANGE THIS IN ONE PLACE if you change the identifier in Xcode. It must
/// match the App Group added under Signing & Capabilities on BOTH targets,
/// exactly, including the `group.` prefix.
public enum DopeAppGroup {
  public static let identifier = "group.org.reactjs.native.example.DOPE"

  /// The shared defaults, or nil when the App Group is not configured.
  ///
  /// nil is a normal state, not an error: it is what you get before the
  /// capability has been added in Xcode, and the widget shows its no-data
  /// state rather than crashing.
  public static var defaults: UserDefaults? {
    UserDefaults(suiteName: identifier)
  }
}

/// Routine progress for the day, as the widget shows it.
public struct DopeWidgetRoutine: Codable, Equatable {
  /// One per block scheduled today, in order: is it done?
  public let done: [Bool]

  public init(done: [Bool]) {
    self.done = done
  }

  public var doneCount: Int { done.filter { $0 }.count }
}

/// What is left of the day, from a given minute of it. Ready-made copy.
public struct DopeWidgetNudge: Codable, Equatable {
  /// Minutes from local midnight.
  public let fromMinute: Int
  public let line: String
  public let detail: String?

  public init(fromMinute: Int, line: String, detail: String?) {
    self.fromMinute = fromMinute
    self.line = line
    self.detail = detail
  }
}

/// The band a settling score could land in. The app works it out; the widget
/// only draws it.
public struct DopeWidgetRange: Codable, Equatable {
  public let low: Int
  public let high: Int

  public init(low: Int, high: Int) {
    self.low = low
    self.high = high
  }
}

/// The payload. Mirrors `WidgetSnapshot` in src/widget/widgetSnapshot.ts.
///
/// Every field is a primitive or nil, and `version` is checked on read: the
/// system can render an old extension against a newly written snapshot (or the
/// reverse) around an app update, so the reader has to recognise a payload it
/// does not understand instead of guessing at it.
public struct DopeWidgetSnapshot: Codable, Equatable {
  /// Must equal `DopeWidgetSnapshot.currentVersion` to be accepted.
  public let version: Int
  /// Milliseconds since the epoch, as JavaScript writes it.
  public let writtenAtMs: Double
  /// The LOCAL day the score belongs to, `yyyy-MM-dd`.
  public let localDate: String
  /// nil when the app has not computed a score yet.
  public let score: Int?
  /// The scoring engine was still hedging this number (warm-up, or thin data).
  public let isProvisional: Bool
  /// nil once settled, and when both ends are the same number.
  public let range: DopeWidgetRange?
  /// nil when no routine was scheduled that day.
  public let routine: DopeWidgetRoutine?
  /// The day's focus time, ready to show: "25 min", "1h 5m".
  public let focusTime: String
  /// Every version of the nudge the day has left, in order. The app may not run
  /// again today, and "Deep work at 14:00" is wrong at three.
  public let nudges: [DopeWidgetNudge]

  public static let currentVersion = 3

  public init(
    version: Int = DopeWidgetSnapshot.currentVersion,
    writtenAtMs: Double,
    localDate: String,
    score: Int?,
    isProvisional: Bool,
    range: DopeWidgetRange?,
    routine: DopeWidgetRoutine?,
    focusTime: String,
    nudges: [DopeWidgetNudge]
  ) {
    self.version = version
    self.writtenAtMs = writtenAtMs
    self.localDate = localDate
    self.score = score
    self.isProvisional = isProvisional
    self.range = range
    self.routine = routine
    self.focusTime = focusTime
    self.nudges = nudges
  }

  public var writtenAt: Date {
    Date(timeIntervalSince1970: writtenAtMs / 1000)
  }

  /// The nudge for a time on the day this was written.
  public func nudge(at date: Date, calendar: Calendar = .current) -> DopeWidgetNudge? {
    let minute = calendar.component(.hour, from: date) * 60
      + calendar.component(.minute, from: date)
    return nudges.last { $0.fromMinute <= minute } ?? nudges.first
  }
}

/// Reads and writes the snapshot in the shared container.
///
/// `@objc` with EXPLICIT selectors so the app's Objective-C React Native module
/// can call it through the auto-generated `DOPE-Swift.h` — no bridging header,
/// and no guessing at how Swift renamed the method. The widget target uses the
/// Swift API directly.
@objc(DopeWidgetSnapshotStore)
public final class DopeWidgetSnapshotStore: NSObject {
  private static let key = "focusScoreSnapshot.v1"

  /// Writes raw JSON produced by the app, then asks WidgetKit to redraw.
  ///
  /// The JSON is validated by decoding it before it is stored, so a malformed
  /// payload is rejected at the boundary rather than becoming a widget that
  /// silently shows nothing.
  @objc(writeJSON:) public static func write(json: String) -> Bool {
    guard let defaults = DopeAppGroup.defaults,
          let data = json.data(using: .utf8),
          let decoded = try? JSONDecoder().decode(DopeWidgetSnapshot.self, from: data),
          decoded.version == DopeWidgetSnapshot.currentVersion
    else {
      return false
    }

    defaults.set(data, forKey: key)
    reloadWidgets()
    return true
  }

  /// Removes the snapshot. Called by "Delete my data".
  @objc(clearSnapshot) public static func clear() -> Bool {
    guard let defaults = DopeAppGroup.defaults else { return false }
    defaults.removeObject(forKey: key)
    reloadWidgets()
    return true
  }

  /// The snapshot, or nil when there is none, it is unreadable, or it was
  /// written by a version this build does not know.
  public static func read() -> DopeWidgetSnapshot? {
    guard let defaults = DopeAppGroup.defaults,
          let data = defaults.data(forKey: key),
          let snapshot = try? JSONDecoder().decode(DopeWidgetSnapshot.self, from: data),
          snapshot.version == DopeWidgetSnapshot.currentVersion
    else {
      return nil
    }
    return snapshot
  }

  /// A push refresh. This does NOT spend the widget's timeline budget — it is
  /// the app telling WidgetKit that the data behind the current timeline
  /// changed, which is why the provider itself can afford to be lazy.
  @objc(reloadWidgets) public static func reloadWidgets() {
    #if canImport(WidgetKit)
    if #available(iOS 14.0, *) {
      WidgetCenter.shared.reloadAllTimelines()
    }
    #endif
  }
}

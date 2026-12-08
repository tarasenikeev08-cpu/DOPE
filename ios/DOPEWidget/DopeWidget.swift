//
//  DopeWidget.swift
//  DOPEWidget — ADD TO THE WIDGET TARGET ONLY.
//
//  The widget reads the snapshot the app wrote into the shared App Group and
//  renders it. It opens no database and makes no network call, so there is
//  nothing here that can exceed the extension's budget.
//

import SwiftUI
import WidgetKit

// MARK: - Staleness
//
// A widget can only be as fresh as the last time the app ran, so "stale" is
// the normal state for someone who has not opened DOPE in a while. The policy
// below is therefore about honesty rather than correctness:
//
//   TODAY (0 days)      Show the score plainly. It is current.
//   RECENT (1-6 days)   Show the score, but name the day it belongs to and
//                       mark it. The Focus Score IS a per-day index, so
//                       "81 on Thursday" stays true however long ago Thursday
//                       was — but a bare 81 would read as today's.
//   OLD (7+ days)       Show NO number. A week-old figure says nothing about
//                       now, and a large numeral on a home screen is read at a
//                       glance, before any caption. Showing it dimmed with a
//                       date would still mislead, so it is withheld.
//
// The alternative — hiding the score the moment it is a day old — was rejected
// because it would blank the widget for anyone who checks in every other day,
// which is most people.

enum SnapshotFreshness: Equatable {
  case today
  case recent(daysOld: Int)
  case old(daysOld: Int)

  /// Beyond this many days the score is withheld rather than shown dimmed.
  static let withholdAfterDays = 7

  static func of(
    _ snapshot: DopeWidgetSnapshot,
    now: Date,
    calendar: Calendar = .current
  ) -> SnapshotFreshness {
    guard let scoreDay = Self.parseLocalDate(snapshot.localDate, calendar: calendar) else {
      // An unparseable date is treated as old: better to prompt than to
      // present a number of unknown vintage.
      return .old(daysOld: withholdAfterDays)
    }

    let today = calendar.startOfDay(for: now)
    let days = calendar.dateComponents([.day], from: scoreDay, to: today).day ?? 0

    // A negative age means the device clock moved backwards. Treat it as
    // current rather than computing a nonsensical "in 3 days".
    if days <= 0 { return .today }
    return days >= withholdAfterDays ? .old(daysOld: days) : .recent(daysOld: days)
  }

  /// `yyyy-MM-dd` in the device's own calendar — the same local day the app
  /// keyed the score on.
  static func parseLocalDate(_ value: String, calendar: Calendar) -> Date? {
    let parts = value.split(separator: "-").compactMap { Int($0) }
    guard parts.count == 3 else { return nil }
    var components = DateComponents()
    components.year = parts[0]
    components.month = parts[1]
    components.day = parts[2]
    return calendar.date(from: components).map(calendar.startOfDay(for:))
  }

  var showsScore: Bool {
    switch self {
    case .today, .recent: return true
    case .old: return false
    }
  }
}

// MARK: - Timeline

struct DopeEntry: TimelineEntry {
  let date: Date
  /// nil before the app has ever written a snapshot.
  let snapshot: DopeWidgetSnapshot?
  let freshness: SnapshotFreshness?

  static func make(snapshot: DopeWidgetSnapshot?, at date: Date) -> DopeEntry {
    DopeEntry(
      date: date,
      snapshot: snapshot,
      freshness: snapshot.map { SnapshotFreshness.of($0, now: date) }
    )
  }

  /// What a fresh install shows, and what the gallery preview shows.
  static func placeholder(at date: Date = Date()) -> DopeEntry {
    DopeEntry(date: date, snapshot: nil, freshness: nil)
  }
}

// MARK: - Provider
//
// REFRESH POLICY, and why it is this lazy:
//
// The snapshot changes only when the app writes it, and the app calls
// `WidgetCenter.reloadAllTimelines()` at that moment. That push costs nothing
// from the widget's own refresh budget, and it is what keeps the widget
// current in ordinary use.
//
// So the timeline only has to cover what changes WITHOUT new data: the day
// turning over, which moves the snapshot from today to recent to old. One
// entry per local midnight does that exactly, and `.atEnd` then asks for a new
// timeline only once the last one is reached — about a week out.
//
// A 15-minute `.after` policy would be the reflex choice and would be wrong
// here: it spends the budget re-rendering identical content, and iOS would
// start refusing the refreshes anyway.

struct DopeProvider: TimelineProvider {
  /// How many local midnights to schedule ahead. Enough to carry the snapshot
  /// past the withholding threshold without ever asking again.
  static let scheduledDays = SnapshotFreshness.withholdAfterDays + 1

  func placeholder(in context: Context) -> DopeEntry {
    .placeholder()
  }

  func getSnapshot(in context: Context, completion: @escaping (DopeEntry) -> Void) {
    // The widget gallery previews with no real data, so show the first-run
    // state there rather than whatever this device happens to hold.
    completion(
      context.isPreview
        ? .placeholder()
        : .make(snapshot: DopeWidgetSnapshotStore.read(), at: Date())
    )
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<DopeEntry>) -> Void) {
    let now = Date()
    let snapshot = DopeWidgetSnapshotStore.read()
    let calendar = Calendar.current

    var entries: [DopeEntry] = [.make(snapshot: snapshot, at: now)]

    // One entry at each upcoming local midnight. startOfDay handles DST, so a
    // 23- or 25-hour day lands on the right instant rather than now + 86400.
    var dayStart = calendar.startOfDay(for: now)
    for _ in 0..<Self.scheduledDays {
      guard let next = calendar.date(byAdding: .day, value: 1, to: dayStart) else { break }
      dayStart = next
      entries.append(.make(snapshot: snapshot, at: next))
    }

    completion(Timeline(entries: entries, policy: .atEnd))
  }
}

// MARK: - Widget

struct DopeFocusWidget: Widget {
  let kind = "DopeFocusWidget"

  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: DopeProvider()) { entry in
      DopeWidgetView(entry: entry)
    }
    .configurationDisplayName("Focus Score")
    .description("Your Focus Score, routine progress and what is left today.")
    .supportedFamilies([.systemSmall, .systemMedium])
  }
}

@main
struct DopeWidgetBundle: WidgetBundle {
  var body: some Widget {
    DopeFocusWidget()
  }
}

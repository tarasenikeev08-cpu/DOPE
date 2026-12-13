//
//  DopeWidgetViews.swift
//  DOPEWidget — ADD TO THE WIDGET TARGET ONLY.
//
//  Deliberately plain. The app's visual direction is being reworked, so this
//  borrows only the background, text and accent values from the app's tokens
//  and spends nothing on treatment that will be redone anyway.
//

import SwiftUI
import WidgetKit

// Lifted from src/theme/colors.ts, and NAMED THE SAME. They drifted once:
// this enum's "textSecondary" held the app's textMuted, and its "textMuted"
// held neutral500 — a MARK colour the app deliberately keeps away from text
// because it measures 3.39:1 on the background. The widget was rendering its
// captions in it. A test now parses this block and compares every value to
// the app token of the same name, so the two cannot diverge again.
private enum Tokens {
  static let background = Color(red: 0x14 / 255, green: 0x12 / 255, blue: 0x11 / 255)
  static let textPrimary = Color(red: 0xE6 / 255, green: 0xDE / 255, blue: 0xD6 / 255)
  static let textSecondary = Color(red: 0xC4 / 255, green: 0xBC / 255, blue: 0xB4 / 255)
  static let textMuted = Color(red: 0x84 / 255, green: 0x7B / 255, blue: 0x74 / 255)
  static let accent = Color(red: 0xD9 / 255, green: 0xA0 / 255, blue: 0x5B / 255)
  static let border = Color(red: 0x2A / 255, green: 0x27 / 255, blue: 0x24 / 255)
  /// Slate — the settling state, matching the app's `settlingText`.
  static let settlingText = Color(red: 0x94 / 255, green: 0xA5 / 255, blue: 0xAC / 255)
}

/// Widget background, across both background APIs.
///
/// `containerBackground(for: .widget)` arrived in iOS 17 and is REQUIRED there
/// -- without it iOS 17+ draws its own default background and logs a warning.
/// This project's deployment target is 15.1, where the widget supplies its own
/// background and its own margins instead, so both paths are needed.
private extension View {
  @ViewBuilder
  func dopeWidgetBackground(_ colour: Color) -> some View {
    if #available(iOS 17.0, *) {
      // iOS 17+ applies the default content margins itself.
      self.containerBackground(for: .widget) { colour }
    } else {
      self.padding(16).background(colour)
    }
  }
}

// MARK: - Entry point

struct DopeWidgetView: View {
  @Environment(\.widgetFamily) private var family
  let entry: DopeEntry

  var body: some View {
    content.dopeWidgetBackground(Tokens.background)
  }

  @ViewBuilder private var content: some View {
    switch family {
    case .systemMedium:
      MediumView(entry: entry)
    default:
      SmallView(entry: entry)
    }
  }
}

// MARK: - Pieces

/// The numeral, or a truthful stand-in for it.
private struct ScoreNumeral: View {
  let entry: DopeEntry
  let size: CGFloat

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: 2) {
      Text(numeral)
        .font(.system(size: size, weight: .semibold, design: .default))
        // Ochre when holding, slate when settling — the same two state hues
        // the app's hero uses. Weight stays semibold: the app's hairline
        // numeral is 98pt, and a widget numeral is a third of that.
        .foregroundStyle(isSettling ? Tokens.settlingText : Tokens.accent)
        // Lets the numeral shrink rather than clip when Dynamic Type is large.
        .minimumScaleFactor(0.6)
        .lineLimit(1)
      if entry.freshness?.showsScore == true, entry.snapshot?.score != nil {
        Text("/100")
          .font(.system(size: size * 0.3, weight: .medium))
          .foregroundStyle(Tokens.textMuted)
      }
    }
  }

  /// Settling only counts when a score is actually being shown.
  private var isSettling: Bool {
    guard let snapshot = entry.snapshot,
          let freshness = entry.freshness,
          freshness.showsScore,
          snapshot.score != nil
    else {
      return false
    }
    return snapshot.isProvisional
  }

  private var numeral: String {
    guard let snapshot = entry.snapshot,
          let freshness = entry.freshness,
          freshness.showsScore,
          let score = snapshot.score
    else {
      return "--"
    }
    return String(score)
  }
}

/// The caption under the numeral: why it is what it is.
private struct ScoreCaption: View {
  let entry: DopeEntry

  var body: some View {
    Text(text)
      .font(.system(size: 11, weight: .medium))
      .foregroundStyle(colour)
      .lineLimit(2)
      .minimumScaleFactor(0.8)
  }

  private var text: String {
    guard let snapshot = entry.snapshot, let freshness = entry.freshness else {
      return "Open DOPE to begin"
    }
    switch freshness {
    case .old:
      return "No recent data"
    case .recent(let daysOld):
      return "As of \(Self.relativeDay(daysOld))"
    case .today:
      if snapshot.score == nil { return "No score yet" }
      return snapshot.isProvisional ? "Settling" : "Holding"
    }
  }

  private var colour: Color {
    switch entry.freshness {
    case .some(.today): return Tokens.textSecondary
    default: return Tokens.textMuted
    }
  }

  /// "yesterday" / "3 days ago" — names the day the score belongs to.
  static func relativeDay(_ daysOld: Int) -> String {
    daysOld == 1 ? "yesterday" : "\(daysOld) days ago"
  }
}

/// Routine progress. Absent rather than zeroed when nothing is scheduled: a
/// day with no routine is not a day with an unkept one.
private struct RoutineLine: View {
  let routine: DopeWidgetRoutine?

  var body: some View {
    if let routine, routine.scheduled > 0 {
      VStack(alignment: .leading, spacing: 4) {
        Text("Routine \(routine.done)/\(routine.scheduled)")
          .font(.system(size: 12, weight: .medium))
          .foregroundStyle(Tokens.textSecondary)
          .lineLimit(1)
          .minimumScaleFactor(0.8)
        ProgressBar(fraction: Double(routine.done) / Double(routine.scheduled))
      }
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(
        "Routine, \(routine.done) of \(routine.scheduled) blocks done"
      )
    } else {
      Text("No routine today")
        .font(.system(size: 12, weight: .medium))
        .foregroundStyle(Tokens.textMuted)
        .lineLimit(1)
    }
  }
}

private struct ProgressBar: View {
  let fraction: Double

  var body: some View {
    GeometryReader { geometry in
      ZStack(alignment: .leading) {
        Capsule().fill(Tokens.border)
        Capsule()
          .fill(Tokens.accent)
          .frame(width: geometry.size.width * min(1, max(0, fraction)))
      }
    }
    .frame(height: 4)
  }
}

private struct Nudge: View {
  let text: String
  let lineLimit: Int

  var body: some View {
    Text(text)
      .font(.system(size: 12, weight: .regular))
      .foregroundStyle(Tokens.textSecondary)
      .lineLimit(lineLimit)
      .minimumScaleFactor(0.8)
      .fixedSize(horizontal: false, vertical: true)
  }
}

// MARK: - Families

private struct SmallView: View {
  let entry: DopeEntry

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      Text("FOCUS")
        // No .tracking(): iOS 16+, and letterspacing on one eyebrow is not
        // worth an availability branch.
        .font(.system(size: 10, weight: .semibold))
        .foregroundStyle(Tokens.textMuted)

      Spacer(minLength: 2)

      ScoreNumeral(entry: entry, size: 44)
      ScoreCaption(entry: entry)

      // THE single flex gap, as on the app's screens.
      Spacer(minLength: 4)

      if let snapshot = entry.snapshot {
        RoutineLine(routine: snapshot.routine)
      } else {
        Nudge(text: "Your score appears once you check in.", lineLimit: 2)
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    .accessibilityElement(children: .combine)
  }
}

private struct MediumView: View {
  let entry: DopeEntry

  var body: some View {
    HStack(alignment: .top, spacing: 16) {
      VStack(alignment: .leading, spacing: 0) {
        Text("FOCUS")
          .font(.system(size: 10, weight: .semibold))
          .foregroundStyle(Tokens.textMuted)
        Spacer(minLength: 2)
        ScoreNumeral(entry: entry, size: 52)
        ScoreCaption(entry: entry)
        Spacer(minLength: 0)
      }
      .frame(maxWidth: .infinity, alignment: .leading)

      Divider().overlay(Tokens.border)

      VStack(alignment: .leading, spacing: 10) {
        if let snapshot = entry.snapshot {
          RoutineLine(routine: snapshot.routine)
          Nudge(text: snapshot.nudge, lineLimit: 3)
        } else {
          Text("Nothing logged yet")
            .font(.system(size: 13, weight: .semibold))
            .foregroundStyle(Tokens.textPrimary)
          Nudge(
            text: "Open DOPE, set up a routine and make your first check-in.",
            lineLimit: 3
          )
        }
        Spacer(minLength: 0)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
  }
}

// MARK: - Sample data
//
// Kept for manual checks and for the optional SwiftUI previews in README.md.
// The `#Preview` macros themselves are NOT here: they are an iOS 17 API, and
// unlike a view modifier a macro cannot be wrapped in an `#available` check,
// so including them would break the build on this project's 15.1 target.

#if DEBUG
extension DopeWidgetSnapshot {
  static func sample(score: Int?, daysAgo: Int = 0) -> DopeWidgetSnapshot {
    let day = Calendar.current.date(
      byAdding: .day, value: -daysAgo, to: Date()
    ) ?? Date()
    let formatter = DateFormatter()
    formatter.dateFormat = "yyyy-MM-dd"

    return DopeWidgetSnapshot(
      writtenAtMs: day.timeIntervalSince1970 * 1000,
      localDate: formatter.string(from: day),
      score: score,
      isProvisional: false,
      routine: DopeWidgetRoutine(done: 2, scheduled: 4),
      nudge: "2 routine blocks left today"
    )
  }
}
#endif

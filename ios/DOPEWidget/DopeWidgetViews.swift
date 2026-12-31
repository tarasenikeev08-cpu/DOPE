//
//  DopeWidgetViews.swift
//  DOPEWidget — ADD TO THE WIDGET TARGET ONLY.
//
//  The same gauge as Home, on black: the arc, the number inside it, the state
//  word below. The medium size adds three equal rows beside it: the routine, the
//  day's focus time, and what is left.
//
//  A widget cannot scroll and cannot grow, so every size here is worked out
//  from the space there is. `GaugeLayout` and `RowLayout` do that and draw
//  nothing, which is what lets them be checked without a simulator.
//

import SwiftUI
import WidgetKit

// Lifted from src/theme/colors.ts, and NAMED THE SAME. A test parses this block
// and compares every value to the app token of the same name, so the two cannot
// drift apart.
private enum Tokens {
  static let background = Color(red: 0x00 / 255, green: 0x00 / 255, blue: 0x00 / 255)
  static let textPrimary = Color(red: 0xF4 / 255, green: 0xF4 / 255, blue: 0xF5 / 255)
  static let textLabel = Color(red: 0xA1 / 255, green: 0xA1 / 255, blue: 0xAA / 255)
  static let textMuted = Color(red: 0x8A / 255, green: 0x8A / 255, blue: 0x94 / 255)
  static let scoreArc = Color(red: 0xD9 / 255, green: 0x46 / 255, blue: 0xEF / 255)
  static let scoreNumeral = Color(red: 0xFA / 255, green: 0xE8 / 255, blue: 0xFF / 255)
  static let progressTrack = Color(red: 0x6A / 255, green: 0x6A / 255, blue: 0x74 / 255)
  static let settlingText = Color(red: 0x94 / 255, green: 0xA3 / 255, blue: 0xB8 / 255)

  /// The unlit track, as light ink at low strength instead of a dark colour.
  /// On black it comes out as the app's `gaugeTrack`. On a tinted or clear Home
  /// Screen the system throws colours away and keeps only opacity, and there a
  /// solid dark track would turn as bright as the arc on top of it.
  static let trackOpacity = 0.11
  static let track = scoreNumeral.opacity(trackOpacity)
}

/// Widget background, across both background APIs.
///
/// `containerBackground(for: .widget)` arrived in iOS 17 and is REQUIRED there
/// -- without it iOS 17+ draws its own default background and logs a warning.
/// This project's deployment target is 15.1, so both paths are needed.
private extension View {
  @ViewBuilder
  func dopeWidgetBackground(_ colour: Color) -> some View {
    if #available(iOS 17.0, *) {
      self.containerBackground(for: .widget) { colour }
    } else {
      self.background(colour)
    }
  }
}

// MARK: - Geometry
//
// The same maths as src/components/gauge/gaugeGeometry.ts. Degrees, clockwise
// from three o'clock. The sweep starts at lower left and runs over the top.

enum GaugeSweep {
  static let start: Double = 135
  static let sweep: Double = 270

  /// The centres of the two round caps of a stroke.
  struct Span: Equatable {
    let from: Double
    let to: Double
  }

  static func angle(_ score: Int) -> Double {
    start + Double(min(100, max(0, score))) / 100 * sweep
  }

  /// How much of the sweep half a round cap covers.
  static func cap(radius: CGFloat, stroke: CGFloat) -> Double {
    Double(stroke / 2 / radius) * 180 / .pi
  }

  static func track(radius: CGFloat, stroke: CGFloat) -> Span {
    let half = cap(radius: radius, stroke: stroke)
    return Span(from: start + half, to: start + sweep - half)
  }

  /// A stroke covering `low` to `high` and nothing beyond it: the round caps are
  /// inside the range. A range narrower than the stroke becomes a dot.
  static func span(low: Int, high: Int, radius: CGFloat, stroke: CGFloat) -> Span {
    let half = cap(radius: radius, stroke: stroke)
    let whole = track(radius: radius, stroke: stroke)
    let from = angle(min(low, high)) + half
    let to = angle(max(low, high)) - half
    if from >= to {
      let middle = min(whole.to, max(whole.from, (from + to) / 2))
      return Span(from: middle, to: middle)
    }
    return Span(from: from, to: to)
  }

  /// How brightly the arc is lit. Only the halo uses it.
  static func light(_ score: Int) -> Double {
    pow(Double(min(100, max(0, score))) / 100, 1.6)
  }
}

/// Everything about the gauge group that depends on the space and the type size.
struct GaugeLayout: Equatable {
  let radius: CGFloat
  /// The number and a range, which is longer and so set smaller.
  let numeralSize: CGFloat
  let rangeSize: CGFloat
  let wordSize: CGFloat
  let noteSize: CGFloat

  static let stroke: CGFloat = 8
  /// From the bottom of the stroke's caps to the top of the state word.
  static let wordClearance: CGFloat = 14
  static let noteGap: CGFloat = 1

  /// Between the number and the inner edge of the stroke.
  private static let numberClearance: CGFloat = 4
  private static let lineHeight: CGFloat = 1.2
  /// Widest advance per character, in em, rounded up.
  private static let digitEm: CGFloat = 0.66
  private static let capitalEm: CGFloat = 0.86
  private static let wordBase: CGFloat = 11
  private static let maxScale: CGFloat = 1.6
  /// Type stops growing before it squeezes the arc below this.
  private static let comfortableRadius: CGFloat = 34

  var arcWidth: CGFloat { 2 * radius + Self.stroke }
  /// Down to the bottom of the two caps, not the full circle.
  var arcHeight: CGFloat { radius + radius * CGFloat(0.5).squareRoot() + Self.stroke }
  var wordHeight: CGFloat { wordSize * Self.lineHeight }
  var noteHeight: CGFloat { noteSize * Self.lineHeight }

  func height(hasNote: Bool) -> CGFloat {
    arcHeight + Self.wordClearance + wordHeight
      + (hasNote ? Self.noteGap + noteHeight : 0)
  }

  /// The arc takes what the text leaves, up to `maxRadius`. The clearance under
  /// it is fixed, so the word cannot reach the stroke at any size.
  static func fit(
    in size: CGSize,
    maxRadius: CGFloat,
    word: String,
    hasNote: Bool,
    rangeCharacters: Int,
    typeScale: CGFloat
  ) -> GaugeLayout {
    let widest = size.width / (CGFloat(word.count) * capitalEm)
    var scale = min(maxScale, max(1, typeScale))
    var layout: GaugeLayout
    repeat {
      let wordSize = min(wordBase * scale, widest)
      let noteSize = wordBase * scale
      let text = wordSize * lineHeight + (hasNote ? noteGap + noteSize * lineHeight : 0)
      let room = size.height - text - wordClearance - stroke
      let radius = min(
        maxRadius,
        (size.width - stroke) / 2,
        room / (1 + CGFloat(0.5).squareRoot())
      )
      layout = GaugeLayout(
        radius: max(stroke, radius),
        numeralSize: textSize(characters: 3, radius: radius),
        rangeSize: textSize(characters: rangeCharacters, radius: radius),
        wordSize: wordSize,
        noteSize: noteSize
      )
      scale -= 0.05
    } while scale >= 1 && layout.radius < min(maxRadius, comfortableRadius)
    return layout
  }

  /// The largest type whose box stays inside the circle the stroke leaves.
  private static func textSize(characters: Int, radius: CGFloat) -> CGFloat {
    let limit = max(0, radius - stroke / 2 - numberClearance)
    let halfWidth = CGFloat(characters) * digitEm / 2
    let halfHeight: CGFloat = 1.05 / 2
    return max(9, limit / (halfWidth * halfWidth + halfHeight * halfHeight).squareRoot())
  }
}

/// The type inside the medium widget's three rows. The rows themselves are a
/// third of the height each, whatever the type size: it is the type that gives.
struct RowLayout: Equatable {
  let labelSize: CGFloat
  let valueSize: CGFloat
  let nudgeSize: CGFloat
  /// At large type only the first line of the nudge fits.
  let showsNudgeDetail: Bool

  /// iOS's accessibility sizes start at 1.64x and its ordinary ones end at 1.35x.
  static let largeTypeFrom: CGFloat = 1.5
  static let lineHeight: CGFloat = 1.2
  /// Kept clear in every row, so that two full rows never touch.
  static let breathing: CGFloat = 4

  static func fit(rowHeight: CGFloat, typeScale: CGFloat) -> RowLayout {
    let scale = max(1, typeScale)
    let room = rowHeight - breathing
    // The value grows first. The label only takes room the value does not need.
    let label = max(10, min(10 * min(scale, 1.1), room / lineHeight - 15))
    let value = min(15 * scale, room / lineHeight - label)
    let showsDetail = scale < largeTypeFrom
    let lines: CGFloat = showsDetail ? 2 : 1
    let nudge = min(12 * min(scale, 1.6), room / (lines * lineHeight))
    return RowLayout(
      labelSize: label,
      valueSize: value,
      nudgeSize: nudge,
      showsNudgeDetail: showsDetail
    )
  }
}

// MARK: - What is being shown

private enum Reading: Equatable {
  case settled(score: Int)
  /// `low` and `high` are the same when there is only one number to show.
  case settling(low: Int, high: Int)
  case none

  init(_ entry: DopeEntry) {
    guard let snapshot = entry.snapshot,
          entry.freshness?.showsScore == true,
          let score = snapshot.score
    else {
      self = .none
      return
    }
    if snapshot.isProvisional {
      self = .settling(low: snapshot.range?.low ?? score, high: snapshot.range?.high ?? score)
    } else {
      self = .settled(score: score)
    }
  }

  var word: String {
    switch self {
    case .settled: return "HOLDING"
    case .settling: return "SETTLING"
    case .none: return "NO READING"
    }
  }

  var number: String {
    switch self {
    case .settled(let score): return String(score)
    case .settling(let low, let high): return low == high ? String(low) : "\(low)–\(high)"
    case .none: return "--"
    }
  }

  var isRange: Bool {
    if case .settling(let low, let high) = self { return low != high }
    return false
  }

  /// The arc and the word under it. Always the same colour.
  var hue: Color {
    switch self {
    case .settled: return Tokens.scoreArc
    case .settling: return Tokens.settlingText
    case .none: return Tokens.textMuted
    }
  }

  var numberColour: Color {
    if case .settled = self { return Tokens.scoreNumeral }
    return hue
  }
}

private extension DopeEntry {
  /// A line under the state word when the word alone would mislead: which day
  /// the score is from, or why there is none.
  var note: String? {
    guard let snapshot, let freshness else { return "Open DOPE to begin" }
    switch freshness {
    case .old: return "No recent data"
    case .recent(let daysOld): return daysOld == 1 ? "Yesterday" : "\(daysOld) days ago"
    case .today: return snapshot.score == nil ? "No score yet" : nil
    }
  }

  var spokenScore: String {
    let from = note.map { ". \($0)." } ?? "."
    switch Reading(self) {
    case .settled(let score):
      return "Focus score holding at \(score) out of 100\(from)"
    case .settling(let low, let high) where low != high:
      return "Focus score settling, between \(low) and \(high) out of 100\(from)"
    case .settling(let low, _):
      return "Focus score settling, \(low) out of 100\(from)"
    case .none:
      return "Focus score\(from)"
    }
  }

  /// Only while it is still today's.
  var activity: DopeWidgetSnapshot? { isActivityCurrent ? snapshot : nil }

  /// What stands where the marks would, when there are none to draw.
  var routineValue: String { activity == nil ? "—" : "None today" }

  var spokenRoutine: String {
    guard let activity else { return "Routine, not known yet today" }
    guard let routine = activity.routine else { return "No routine today" }
    return "Routine, \(routine.doneCount) of \(routine.done.count) blocks done"
  }

  /// What is left of today, in one or two lines.
  var nudge: (line: String, detail: String?) {
    if let nudge = activity?.nudge(at: date) { return (nudge.line, nudge.detail) }
    return snapshot == nil
      ? ("Open DOPE to begin.", "Set up your routine there.")
      : ("Open DOPE to update.", "This is from an earlier day.")
  }
}

// MARK: - Entry point

struct DopeWidgetView: View {
  @Environment(\.widgetFamily) private var family
  /// How far body text has been scaled. Measured on 100, not 1: a scaled value
  /// is rounded to a pixel, which on 1 would be a third of the answer.
  @ScaledMetric(relativeTo: .caption2) private var scaledHundred: CGFloat = 100
  let entry: DopeEntry

  var body: some View {
    GeometryReader { space in
      if family == .systemMedium {
        MediumView(entry: entry, size: space.size, typeScale: scaledHundred / 100)
      } else {
        SmallView(entry: entry, size: space.size, typeScale: scaledHundred / 100)
      }
    }
    .padding(family == .systemMedium ? 24 : 20)
    .dopeWidgetBackground(Tokens.background)
  }
}

// MARK: - The gauge

private struct ArcStroke: View {
  let span: GaugeSweep.Span
  let radius: CGFloat
  let width: CGFloat

  var body: some View {
    // A trim of exactly nothing draws nothing, not even its round caps, so a
    // dot is a very short arc.
    let from = (span.from - GaugeSweep.start) / 360
    let to = max((span.to - GaugeSweep.start) / 360, from + 0.0005)
    Circle()
      .trim(from: CGFloat(from), to: CGFloat(to))
      .stroke(style: StrokeStyle(lineWidth: width, lineCap: .round))
      .rotationEffect(.degrees(GaugeSweep.start))
      .frame(width: 2 * radius, height: 2 * radius)
  }
}

/// The arc with the number inside. Its frame ends at the stroke's caps.
private struct Gauge: View {
  let reading: Reading
  let layout: GaugeLayout

  /// One halo, this far past the stroke in total, and no pale line along the
  /// middle: at this size either would only wash the colour out.
  private static let glow: CGFloat = 8
  private static let glowOpacity = 0.28

  var body: some View {
    let radius = layout.radius
    let stroke = GaugeLayout.stroke
    ZStack {
      ArcStroke(
        span: GaugeSweep.track(radius: radius, stroke: stroke),
        radius: radius,
        width: stroke
      )
      .foregroundStyle(Tokens.track)

      switch reading {
      case .settled(let score) where score > 0:
        let span = GaugeSweep.span(low: 0, high: score, radius: radius, stroke: stroke)
        let light = GaugeSweep.light(score)
        ArcStroke(span: span, radius: radius, width: stroke + Self.glow)
          .foregroundStyle(Tokens.scoreArc.opacity(Self.glowOpacity * light))
        ArcStroke(span: span, radius: radius, width: stroke)
          .foregroundStyle(Tokens.scoreArc)
      case .settling(let low, let high):
        ArcStroke(
          span: GaugeSweep.span(low: low, high: high, radius: radius, stroke: stroke),
          radius: radius,
          width: stroke
        )
        .foregroundStyle(Tokens.settlingText)
      default:
        EmptyView()
      }

      Text(reading.number)
        .font(
          .system(
            size: reading.isRange ? layout.rangeSize : layout.numeralSize,
            weight: .medium
          )
          .monospacedDigit()
        )
        .foregroundStyle(reading.numberColour)
        .lineLimit(1)
        .minimumScaleFactor(0.7)
        .frame(maxWidth: 2 * (radius - stroke))
    }
    // Centred on the circle, then cut to where the arc ends.
    .frame(width: layout.arcWidth, height: layout.arcWidth)
    .frame(width: layout.arcWidth, height: layout.arcHeight, alignment: .top)
  }
}

/// The arc, the word and any note, spaced as one group.
private struct GaugeGroup: View {
  let entry: DopeEntry
  let size: CGSize
  let maxRadius: CGFloat
  let typeScale: CGFloat

  var body: some View {
    let reading = Reading(entry)
    let layout = GaugeLayout.fit(
      in: size,
      maxRadius: maxRadius,
      word: reading.word,
      hasNote: entry.note != nil,
      rangeCharacters: reading.isRange ? reading.number.count : 3,
      typeScale: typeScale
    )
    VStack(spacing: 0) {
      Gauge(reading: reading, layout: layout)
      Text(reading.word)
        .font(.system(size: layout.wordSize, weight: .semibold))
        .kerning(layout.wordSize * 0.12)
        .foregroundStyle(reading.hue)
        .lineLimit(1)
        .minimumScaleFactor(0.8)
        .frame(height: layout.wordHeight)
        .padding(.top, GaugeLayout.wordClearance)
      if let note = entry.note {
        Text(note)
          .font(.system(size: layout.noteSize))
          .foregroundStyle(Tokens.textMuted)
          .lineLimit(1)
          .minimumScaleFactor(0.6)
          .frame(height: layout.noteHeight)
          .padding(.top, GaugeLayout.noteGap)
      }
    }
    .frame(width: size.width, height: size.height)
  }
}

// MARK: - The rows

private struct RowLabel: View {
  let text: String
  let size: CGFloat

  var body: some View {
    Text(text)
      .font(.system(size: size, weight: .medium))
      .kerning(size * 0.14)
      .foregroundStyle(Tokens.textLabel)
      .lineLimit(1)
      .minimumScaleFactor(0.7)
      .frame(height: size * RowLayout.lineHeight)
  }
}

private struct RowValue: View {
  let text: String
  let size: CGFloat

  var body: some View {
    Text(text)
      .font(.system(size: size, weight: .semibold).monospacedDigit())
      .foregroundStyle(Tokens.textPrimary)
      .lineLimit(1)
      .minimumScaleFactor(0.7)
      .frame(height: size * RowLayout.lineHeight)
  }
}

/// One mark per block, sharing the column equally: solid when it is done, hollow
/// when it is not. The shape says it, so a tinted Home Screen can too.
private struct RoutineMarks: View {
  let done: [Bool]
  /// Room for the row's second line, so the marks sit where a value would.
  let height: CGFloat

  static let markHeight: CGFloat = 6

  var body: some View {
    HStack(spacing: done.count > 6 ? 4 : 8) {
      ForEach(Array(done.enumerated()), id: \.offset) { mark in
        if mark.element {
          Capsule().fill(Tokens.scoreArc)
        } else {
          Capsule().strokeBorder(Tokens.progressTrack, lineWidth: 1)
        }
      }
    }
    .frame(height: Self.markHeight)
    .frame(height: height)
  }
}

private struct RoutineRow: View {
  let entry: DopeEntry
  let layout: RowLayout

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      RowLabel(text: "ROUTINE", size: layout.labelSize)
      if let routine = entry.activity?.routine {
        RoutineMarks(done: routine.done, height: layout.valueSize * RowLayout.lineHeight)
      } else {
        RowValue(text: entry.routineValue, size: layout.valueSize)
      }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(entry.spokenRoutine)
  }
}

private struct NudgeRow: View {
  let entry: DopeEntry
  let layout: RowLayout

  var body: some View {
    let nudge = entry.nudge
    VStack(alignment: .leading, spacing: 0) {
      line(nudge.line, colour: Tokens.textPrimary)
      if layout.showsNudgeDetail, let detail = nudge.detail {
        line(detail, colour: Tokens.textLabel)
      }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel([nudge.line, nudge.detail].compactMap { $0 }.joined(separator: " "))
  }

  private func line(_ text: String, colour: Color) -> some View {
    Text(text)
      .font(.system(size: layout.nudgeSize))
      .foregroundStyle(colour)
      .lineLimit(1)
      .minimumScaleFactor(0.6)
      // A long block name gives way in the middle, so its time is still there.
      .truncationMode(.middle)
      .frame(height: layout.nudgeSize * RowLayout.lineHeight)
  }
}

private struct FocusTimeRow: View {
  let entry: DopeEntry
  let layout: RowLayout

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      RowLabel(text: "FOCUS TIME", size: layout.labelSize)
      RowValue(text: entry.activity?.focusTime ?? "—", size: layout.valueSize)
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(
      entry.activity.map { "Focus time, \($0.focusTime)" }
        ?? "Focus time, not known yet today"
    )
  }
}

// MARK: - Families

private struct SmallView: View {
  let entry: DopeEntry
  let size: CGSize
  let typeScale: CGFloat

  var body: some View {
    GaugeGroup(entry: entry, size: size, maxRadius: 40, typeScale: typeScale)
      .accessibilityElement(children: .ignore)
      // There is no room to draw the routine at this size, but there is to say it.
      .accessibilityLabel(
        entry.activity == nil
          ? entry.spokenScore
          : "\(entry.spokenScore) \(entry.spokenRoutine)."
      )
  }
}

private struct MediumView: View {
  let entry: DopeEntry
  let size: CGSize
  let typeScale: CGFloat

  private static let maxRadius: CGFloat = 44
  private static let gap: CGFloat = 32

  var body: some View {
    let gaugeWidth = 2 * Self.maxRadius + GaugeLayout.stroke
    let rowHeight = size.height / 3
    let layout = RowLayout.fit(rowHeight: rowHeight, typeScale: typeScale)

    HStack(spacing: Self.gap) {
      GaugeGroup(
        entry: entry,
        size: CGSize(width: gaugeWidth, height: size.height),
        maxRadius: Self.maxRadius,
        typeScale: typeScale
      )
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(entry.spokenScore)

      // Three rows of one height, each centred in its own. The height is set, so
      // nothing inside a row can move the others.
      VStack(spacing: 0) {
        RoutineRow(entry: entry, layout: layout).widgetRow(height: rowHeight)
        FocusTimeRow(entry: entry, layout: layout).widgetRow(height: rowHeight)
        NudgeRow(entry: entry, layout: layout).widgetRow(height: rowHeight)
      }
    }
  }
}

private extension View {
  func widgetRow(height: CGFloat) -> some View {
    frame(maxWidth: .infinity, alignment: .leading)
      .frame(height: height)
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
  /// Settled by default. Give it a range for the settling state.
  static func sample(
    score: Int?,
    range: DopeWidgetRange? = nil,
    daysAgo: Int = 0
  ) -> DopeWidgetSnapshot {
    let day = Calendar.current.date(
      byAdding: .day, value: -daysAgo, to: Date()
    ) ?? Date()
    let formatter = DateFormatter()
    formatter.dateFormat = "yyyy-MM-dd"

    return DopeWidgetSnapshot(
      writtenAtMs: day.timeIntervalSince1970 * 1000,
      localDate: formatter.string(from: day),
      score: score,
      isProvisional: range != nil,
      range: range,
      routine: DopeWidgetRoutine(done: [true, true, false, false]),
      focusTime: "32 min",
      nudges: [
        DopeWidgetNudge(
          fromMinute: 0,
          line: "Two blocks left today.",
          detail: "Deep work at 14:00."
        )
      ]
    )
  }
}
#endif

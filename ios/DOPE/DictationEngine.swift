//
//  DictationEngine.swift
//  DOPE — ADD TO THE APP TARGET ONLY.
//
//  ══════════════════════════════════════════════════════════════════════════
//  ON-DEVICE RECOGNITION IS NOT OPTIONAL HERE
//  ══════════════════════════════════════════════════════════════════════════
//  SFSpeechRecognizer will happily stream audio to Apple's servers, and that
//  is its DEFAULT. For a spoken journal that would mean the most personal
//  thing in this app leaving the device, which would make the privacy policy
//  false and break the tests that enforce it.
//
//  Three structural guarantees, in order of how much they are worth:
//
//   1. There is exactly ONE place in this file where a recognition request is
//      constructed — `makeOnDeviceRequest()` — and it sets
//      `requiresOnDeviceRecognition = true` on the line after the
//      initialiser. There is no parameter, no flag and no overload that
//      could produce a request without it. A source-audit test asserts that
//      the initialiser appears exactly once and that the property is never
//      assigned anything but `true`.
//
//   2. `start` refuses outright when `supportsOnDeviceRecognition` is false.
//      It does NOT fall back. On-device availability varies by locale and by
//      device, and the correct answer when it is missing is "dictation is
//      unavailable, type instead" — never "send it to Apple quietly".
//
//   3. The refusal is reported with a specific reason so the UI can say what
//      is wrong rather than failing silently.
//
//  ══════════════════════════════════════════════════════════════════════════
//  AUDIO IS NEVER WRITTEN DOWN
//  ══════════════════════════════════════════════════════════════════════════
//  The engine taps the input node and hands each PCM buffer straight to the
//  recogniser. No AVAudioFile, no temporary file, no data accumulated in
//  memory beyond what the recogniser holds while it works. There is nothing
//  to delete afterwards because nothing is ever kept. See the privacy policy,
//  which says exactly this.
//

import AVFoundation
import Foundation
import Speech

/// Why dictation cannot run. Mirrored by `DictationUnavailableReason` in TS.
@objc public enum DictationBlocker: Int {
  case none = 0
  case onDeviceUnavailable = 1
  case speechPermissionDenied = 2
  case microphonePermissionDenied = 3
  case permissionNotAsked = 4
  case recogniserUnavailable = 5
}

@objc(DictationEngine)
public final class DictationEngine: NSObject {
  @objc public static let shared = DictationEngine()

  private let audioEngine = AVAudioEngine()
  private var request: SFSpeechAudioBufferRecognitionRequest?
  private var task: SFSpeechRecognitionTask?
  private var recognizer: SFSpeechRecognizer?
  private var latestTranscript: String = ""
  private var isRunning = false

  private var onPartial: ((String) -> Void)?
  private var onFailure: ((String, String) -> Void)?

  // MARK: - Availability

  /// The recogniser for the device's current locale, or nil if there is none.
  private static func makeRecognizer() -> SFSpeechRecognizer? {
    SFSpeechRecognizer(locale: Locale.current) ?? SFSpeechRecognizer()
  }

  private static func blocker(for recognizer: SFSpeechRecognizer?) -> DictationBlocker {
    guard let recognizer, recognizer.isAvailable else {
      return .recogniserUnavailable
    }
    // THE gate. Everything else is secondary to this one.
    guard recognizer.supportsOnDeviceRecognition else {
      return .onDeviceUnavailable
    }

    switch SFSpeechRecognizer.authorizationStatus() {
    case .denied, .restricted:
      return .speechPermissionDenied
    case .notDetermined:
      return .permissionNotAsked
    case .authorized:
      break
    @unknown default:
      return .speechPermissionDenied
    }

    switch AVAudioSession.sharedInstance().recordPermission {
    case .denied:
      return .microphonePermissionDenied
    case .undetermined:
      return .permissionNotAsked
    case .granted:
      return .none
    @unknown default:
      return .microphonePermissionDenied
    }
  }

  /// What the JS side needs to decide whether to offer dictation at all.
  @objc(availability) public static func availability() -> [String: Any] {
    let recognizer = makeRecognizer()
    let reason = blocker(for: recognizer)

    return [
      "available": reason == .none,
      // Reported separately so the UI can distinguish "your device cannot do
      // this" from "you have not granted permission yet".
      "supportsOnDevice": recognizer?.supportsOnDeviceRecognition ?? false,
      "blocker": reason.rawValue,
      "locale": recognizer?.locale.identifier ?? Locale.current.identifier,
    ]
  }

  /// Asks for both permissions. Resolves with the resulting availability.
  @objc(requestPermissions:) public static func requestPermissions(
    completion: @escaping ([String: Any]) -> Void
  ) {
    SFSpeechRecognizer.requestAuthorization { _ in
      AVAudioSession.sharedInstance().requestRecordPermission { _ in
        DispatchQueue.main.async {
          completion(availability())
        }
      }
    }
  }

  // MARK: - The single request factory

  /// THE ONLY place a recognition request is created.
  ///
  /// Do not add another. Do not add a parameter. The audit test asserts both
  /// that `SFSpeechAudioBufferRecognitionRequest(` appears exactly once in
  /// this file and that `requiresOnDeviceRecognition` is only ever set true.
  private func makeOnDeviceRequest() -> SFSpeechAudioBufferRecognitionRequest {
    let request = SFSpeechAudioBufferRecognitionRequest()
    request.requiresOnDeviceRecognition = true
    request.shouldReportPartialResults = true
    return request
  }

  // MARK: - Session

  /// Starts listening. Returns the blocker's raw value; `.none` means started.
  @objc(startWithPartial:failure:) public func start(
    onPartial: @escaping (String) -> Void,
    onFailure: @escaping (String, String) -> Void
  ) -> Int {
    if isRunning {
      cancel()
    }

    let recognizer = DictationEngine.makeRecognizer()
    let reason = DictationEngine.blocker(for: recognizer)
    guard reason == .none, let recognizer else {
      return reason.rawValue
    }

    self.recognizer = recognizer
    self.onPartial = onPartial
    self.onFailure = onFailure
    latestTranscript = ""

    let request = makeOnDeviceRequest()
    self.request = request

    // A last, belt-and-braces check at the point of use: if this is ever
    // false the session is abandoned rather than allowed to reach Apple.
    guard request.requiresOnDeviceRecognition else {
      self.request = nil
      return DictationBlocker.onDeviceUnavailable.rawValue
    }

    do {
      let session = AVAudioSession.sharedInstance()
      // .record, not .playAndRecord: dictating over the soundwave player is
      // not a use case, and ducking other audio keeps the transcript clean.
      try session.setCategory(.record, mode: .measurement, options: .duckOthers)
      try session.setActive(true, options: .notifyOthersOnDeactivation)
    } catch {
      teardown()
      return DictationBlocker.recogniserUnavailable.rawValue
    }

    let input = audioEngine.inputNode
    let format = input.outputFormat(forBus: 0)

    input.removeTap(onBus: 0)
    input.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in
      // Straight into the recogniser. The buffer is not copied, stored or
      // written anywhere — this closure is the whole lifetime of the audio.
      request.append(buffer)
    }

    audioEngine.prepare()
    do {
      try audioEngine.start()
    } catch {
      teardown()
      return DictationBlocker.recogniserUnavailable.rawValue
    }

    task = recognizer.recognitionTask(with: request) { [weak self] result, error in
      // A task that was cancelled still reports back, late. Without this check
      // its error would tear down whichever session had started since.
      guard let self, self.request === request else { return }

      if let result {
        self.latestTranscript = result.bestTranscription.formattedString
        self.onPartial?(self.latestTranscript)
      }

      if let error {
        // A cancelled task reports an error too; that is not a failure the
        // user needs told about.
        if self.isRunning {
          self.onFailure?("recognition_failed", error.localizedDescription)
        }
        self.teardown()
      }
    }

    isRunning = true
    return DictationBlocker.none.rawValue
  }

  /// Stops and returns whatever was transcribed. Empty string if nothing was.
  @objc(stop) public func stop() -> String {
    let transcript = latestTranscript
    request?.endAudio()
    teardown()
    return transcript
  }

  /// Abandons the session and discards the transcript.
  @objc(cancel) public func cancel() {
    latestTranscript = ""
    task?.cancel()
    teardown()
  }

  @objc(isRecording) public func isRecording() -> Bool {
    isRunning
  }

  private func teardown() {
    isRunning = false

    if audioEngine.isRunning {
      audioEngine.stop()
    }
    audioEngine.inputNode.removeTap(onBus: 0)

    request = nil
    task = nil
    onPartial = nil
    onFailure = nil

    // Hand the session back so the soundwave player can re-establish its own
    // playback category the next time it starts.
    try? AVAudioSession.sharedInstance().setActive(
      false,
      options: .notifyOthersOnDeactivation
    )
  }
}

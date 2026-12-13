import AVFoundation
import Capacitor
import Foundation
import Speech

/// Speech recognition for Wordcraft.
///
/// WKWebView does not expose the Web Speech API's recognition half, so the
/// wrapped game would lose every "say it" step. This bridges SFSpeechRecognizer
/// instead, which suits the app better than the browser API ever did:
///
///  - `requiresOnDeviceRecognition` keeps audio on the device, so the app stays
///    genuinely offline and no child's voice is sent to a server. That matters
///    for App Store Kids Category review as much as for privacy.
///  - `contextualStrings` biases the recogniser toward the word actually being
///    taught, which is what rescues a five-year-old's "flower" or "chicken".
@objc(WordcraftSpeechPlugin)
public class WordcraftSpeechPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "WordcraftSpeechPlugin"
    public let jsName = "WordcraftSpeech"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "available", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestPermission", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise)
    ]

    private let audioEngine = AVAudioEngine()
    private var recognizer: SFSpeechRecognizer?
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var task: SFSpeechRecognitionTask?
    private var listening = false

    // MARK: - availability

    @objc func available(_ call: CAPPluginCall) {
        let rec = SFSpeechRecognizer(locale: Locale(identifier: "en-US"))
        let onDevice = rec?.supportsOnDeviceRecognition ?? false
        // Kids Category: never offer a recogniser that would send a child's
        // voice off the device. Without an on-device model the JS layer falls
        // back to tapping the letters, which needs no microphone at all.
        call.resolve([
            "available": (rec?.isAvailable ?? false) && onDevice,
            "onDevice": onDevice
        ])
    }

    @objc func requestPermission(_ call: CAPPluginCall) {
        SFSpeechRecognizer.requestAuthorization { status in
            guard status == .authorized else {
                call.resolve(["granted": false])
                return
            }
            // Speech authorisation alone is not enough — we also need the mic.
            // AVAudioApplication is iOS 17+; the deployment target is iOS 15,
            // so keep the older AVAudioSession path for anything earlier.
            let done: (Bool) -> Void = { micOK in call.resolve(["granted": micOK]) }
            if #available(iOS 17.0, *) {
                AVAudioApplication.requestRecordPermission(completionHandler: done)
            } else {
                AVAudioSession.sharedInstance().requestRecordPermission(done)
            }
        }
    }

    // MARK: - listening

    @objc func start(_ call: CAPPluginCall) {
        guard !listening else {
            call.resolve(["started": true])
            return
        }
        guard SFSpeechRecognizer.authorizationStatus() == .authorized else {
            call.reject("not-allowed")
            return
        }

        let target = call.getString("target") ?? ""

        let rec = SFSpeechRecognizer(locale: Locale(identifier: "en-US"))
        guard let rec = rec, rec.isAvailable, rec.supportsOnDeviceRecognition else {
            call.reject("unavailable")
            return
        }
        recognizer = rec

        do {
            // .playAndRecord so the game's own audio keeps playing while recording;
            // recording must not silence the music or the spoken prompt.
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playAndRecord, mode: .measurement,
                                    options: [.duckOthers, .defaultToSpeaker])
            try session.setActive(true, options: .notifyOthersOnDeactivation)
        } catch {
            call.reject("audio-session")
            return
        }

        let req = SFSpeechAudioBufferRecognitionRequest()
        req.shouldReportPartialResults = true
        // Unconditional. The guard above already refused devices that cannot
        // do this, so audio from a "say it" turn never leaves the iPad.
        req.requiresOnDeviceRecognition = true
        if !target.isEmpty {
            // nudge the recogniser toward the word on screen
            req.contextualStrings = target
                .split(separator: " ")
                .map(String.init) + [target]
        }
        request = req

        let input = audioEngine.inputNode
        let format = input.outputFormat(forBus: 0)
        input.removeTap(onBus: 0)
        input.installTap(onBus: 0, bufferSize: 1024, format: format) { [weak self] buffer, _ in
            self?.request?.append(buffer)
        }

        audioEngine.prepare()
        do {
            try audioEngine.start()
        } catch {
            cleanup()
            call.reject("audio-engine")
            return
        }

        listening = true
        task = rec.recognitionTask(with: req) { [weak self] result, error in
            guard let self = self else { return }
            if let result = result {
                let text = result.bestTranscription.formattedString
                if !text.isEmpty {
                    self.notifyListeners("partial", data: ["transcript": text])
                }
                if result.isFinal {
                    self.finish(text)
                }
            }
            if error != nil {
                // A no-speech timeout arrives here as an error; report whatever
                // was heard and let the JS layer decide, so silence is never
                // scored as a wrong answer.
                self.finish(nil)
            }
        }
        call.resolve(["started": true])
    }

    @objc func stop(_ call: CAPPluginCall) {
        finish(nil)
        call.resolve()
    }

    private func finish(_ transcript: String?) {
        guard listening else { return }
        listening = false
        let text = transcript ?? ""
        cleanup()
        notifyListeners("final", data: ["transcript": text])
    }

    private func cleanup() {
        if audioEngine.isRunning {
            audioEngine.stop()
        }
        audioEngine.inputNode.removeTap(onBus: 0)
        request?.endAudio()
        task?.cancel()
        request = nil
        task = nil
        // Hand the audio session back to .playback rather than just deactivating —
        // AppDelegate claims .playback at launch, and leaving the session merely
        // "inactive" after a recording pass left speechSynthesis (Listen) with no
        // guaranteed route back to audible output on the very next word.
        let session = AVAudioSession.sharedInstance()
        try? session.setActive(false, options: .notifyOthersOnDeactivation)
        try? session.setCategory(.playback, options: [.mixWithOthers])
        try? session.setActive(true)
    }
}

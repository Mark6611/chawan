import Capacitor
import UIKit
import Vision
import VisionKit

// Reads the text printed on a photographed tin. JS calls
// LabelScan.recognize({ image: <base64 or data: URL> }) and gets back
// { lines: [String], engines: [String] }. Everything runs on the device: no
// network, no key, nothing leaves the phone.
//
// Two engines, on purpose. Measured on macOS 27.2 against mock labels with the
// product name set vertically, the way most matcha tins print it:
//
//   VNRecognizeTextRequest   read every horizontal line, and NOT ONE vertical
//                            character — the name and the maker both came back
//                            missing, leaving only "抹茶 30g".
//   ImageAnalyzer (Live Text) read all of it: "丸久小山園", "永寿", "抹茶 30g".
//
// So Live Text is the engine that matters here, and Vision is the fallback for
// the devices where ImageAnalyzer.isSupported is false, or where Live Text
// finds nothing. Fallback only, never both: on the iOS 27.2 simulator Live Text
// answered in about 5 seconds and Vision then spent another 10 adding nothing,
// with the form sitting on "Reading the label…" throughout.
//
// What the text MEANS (which maker, which product, how many grams) is decided in
// src/lib/catalog/label-match.ts, where it can be unit-tested. Keep this file to
// pixels in, strings out.
@objc(LabelScanPlugin)
public class LabelScanPlugin: CAPPlugin, CAPBridgedPlugin {
	public let identifier = "LabelScanPlugin"
	public let jsName = "LabelScan"
	public let pluginMethods: [CAPPluginMethod] = [
		CAPPluginMethod(name: "recognize", returnType: CAPPluginReturnPromise)
	]

	// Japanese first: with English first, kanji are forced into Latin lookalikes.
	private static let locales = ["ja-JP", "en-US"]

	@objc func recognize(_ call: CAPPluginCall) {
		guard let raw = call.getString("image") else {
			call.reject("image is required")
			return
		}
		// A bare base64 string or a data: URL — take whatever follows "base64,".
		let encoded = raw.range(of: "base64,").map { String(raw[$0.upperBound...]) } ?? raw
		guard
			let data = Data(base64Encoded: encoded, options: .ignoreUnknownCharacters),
			let image = UIImage(data: data),
			let cgImage = image.cgImage
		else {
			call.reject("could not decode the image")
			return
		}
		let orientation = image.imageOrientation

		Task { @MainActor in
			var lines: [String] = []
			var engines: [String] = []

			if ImageAnalyzer.isSupported {
				var configuration = ImageAnalyzer.Configuration([.text])
				configuration.locales = Self.locales
				if let analysis = try? await ImageAnalyzer().analyze(
					image, orientation: orientation, configuration: configuration)
				{
					let found = Self.split(analysis.transcript)
					if !found.isEmpty { engines.append("livetext") }
					lines.append(contentsOf: found)
				}
			}

			if lines.isEmpty {
				lines = await Self.visionLines(cgImage, orientation: orientation)
				if !lines.isEmpty { engines.append("vision") }
			}

			call.resolve(["lines": lines, "engines": engines])
		}
	}

	private static func split(_ transcript: String) -> [String] {
		transcript
			.components(separatedBy: .newlines)
			.map { $0.trimmingCharacters(in: .whitespaces) }
			.filter { !$0.isEmpty }
	}

	/// Vision blocks while it works, so it runs off the main thread. A failure is
	/// an empty result, not an error: the other engine may still have read it.
	private static func visionLines(_ image: CGImage, orientation: UIImage.Orientation) async -> [String] {
		await withCheckedContinuation { continuation in
			DispatchQueue.global(qos: .userInitiated).async {
				let request = VNRecognizeTextRequest()
				request.recognitionLevel = .accurate
				request.recognitionLanguages = locales
				request.usesLanguageCorrection = true
				let handler = VNImageRequestHandler(
					cgImage: image, orientation: cgOrientation(orientation), options: [:])
				try? handler.perform([request])
				let found = (request.results ?? []).compactMap { $0.topCandidates(1).first?.string }
				continuation.resume(returning: split(found.joined(separator: "\n")))
			}
		}
	}

	// UIImage and Core Graphics number their orientations differently, and there
	// is no built-in conversion.
	private static func cgOrientation(_ orientation: UIImage.Orientation) -> CGImagePropertyOrientation {
		switch orientation {
		case .up: return .up
		case .down: return .down
		case .left: return .left
		case .right: return .right
		case .upMirrored: return .upMirrored
		case .downMirrored: return .downMirrored
		case .leftMirrored: return .leftMirrored
		case .rightMirrored: return .rightMirrored
		@unknown default: return .up
		}
	}
}

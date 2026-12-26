import SwiftUI
import WebKit

/// Same door as Android: Open, Join, Hold, Check.
/// Chain files live in the app Documents folder. Check is required.
/// Hold while the app is open. Closed-app hold is not claimed until proved.
struct HoldWebView: UIViewRepresentable {
    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.userContentController.addScriptMessageHandler(
            context.coordinator,
            contentWorld: .page,
            name: "pixelHold"
        )
        let view = WKWebView(frame: .zero, configuration: config)
        if let url = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "www") {
            view.loadFileURL(url, allowingReadAccessTo: url.deletingLastPathComponent())
        }
        return view
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKScriptMessageHandlerWithReply {
        private let folder: URL = {
            let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
            let dir = docs.appendingPathComponent("pixel-hold", isDirectory: true)
            try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
            return dir
        }()

        func userContentController(
            _ userContentController: WKUserContentController,
            didReceive message: WKScriptMessage,
            replyHandler: @escaping (Any?, String?) -> Void
        ) {
            guard let body = message.body as? [String: Any],
                  let op = body["op"] as? String
            else {
                replyHandler(nil, "bad hold message")
                return
            }
            do {
                if op == "read" {
                    let name = try safeName(body["name"] as? String)
                    let url = folder.appendingPathComponent(name)
                    let text = (try? String(contentsOf: url, encoding: .utf8)) ?? ""
                    replyHandler(text, nil)
                } else if op == "write" {
                    let name = try safeName(body["name"] as? String)
                    let contents = body["contents"] as? String ?? ""
                    let url = folder.appendingPathComponent(name)
                    try contents.write(to: url, atomically: true, encoding: .utf8)
                    replyHandler("", nil)
                } else {
                    replyHandler(nil, "unknown hold op")
                }
            } catch {
                replyHandler(nil, error.localizedDescription)
            }
        }

        private func safeName(_ name: String?) throws -> String {
            guard let name, !name.isEmpty, !name.contains(".."), !name.contains("/"), !name.contains("\\")
            else {
                throw NSError(
                    domain: "PixelHold",
                    code: 1,
                    userInfo: [NSLocalizedDescriptionKey: "bad hold file name"]
                )
            }
            return name
        }
    }
}

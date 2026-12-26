import SwiftUI

@main
struct PixelHoldApp: App {
    var body: some Scene {
        WindowGroup {
            HoldWebView()
                .ignoresSafeArea()
        }
    }
}

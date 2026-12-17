import Cocoa
import Carbon
class App: NSObject, NSApplicationDelegate {
  var window: NSWindow!, view: NSTextView!
  func applicationDidFinishLaunching(_ n: Notification) {
    window = NSWindow(contentRect: NSRect(x: 200, y: 300, width: 600, height: 300), styleMask: [.titled], backing: .buffered, defer: false)
    let scroll = NSScrollView(frame: window.contentView!.bounds)
    view = NSTextView(frame: scroll.bounds)
    view.isRichText = false
    view.isAutomaticSpellingCorrectionEnabled = false
    view.isAutomaticQuoteSubstitutionEnabled = false
    view.isAutomaticDashSubstitutionEnabled = false
    view.isAutomaticTextReplacementEnabled = false
    scroll.documentView = view
    window.contentView!.addSubview(scroll)
    window.makeKeyAndOrderFront(nil)
    window.makeFirstResponder(view)
    NSApp.activate(ignoringOtherApps: true)
    Timer.scheduledTimer(withTimeInterval: 0.02, repeats: true) { _ in
      if FileManager.default.fileExists(atPath: "/tmp/clear") {
        self.view.inputContext?.discardMarkedText(); self.view.unmarkText()
        self.view.string = ""
        try? FileManager.default.removeItem(atPath: "/tmp/clear")
      }
      if let want = try? String(contentsOfFile: "/tmp/source", encoding: .utf8) {
        try? FileManager.default.removeItem(atPath: "/tmp/source")
        let all = TISCreateInputSourceList(nil, true).takeRetainedValue() as! [TISInputSource]
        for s in all {
          let p = TISGetInputSourceProperty(s, kTISPropertyInputSourceID)
          if p != nil && (Unmanaged<CFString>.fromOpaque(p!).takeUnretainedValue() as String) == want { TISEnableInputSource(s); TISSelectInputSource(s) }
        }
      }
      let marked = self.view.hasMarkedText() ? "MARKED" : "PLAIN"
      try? (marked + (NSApp.isActive ? " active\n" : " inactive\n") + self.view.string).write(toFile: "/tmp/target.txt", atomically: true, encoding: .utf8)
    }
  }
}
let app = NSApplication.shared
let d = App()
app.delegate = d
app.setActivationPolicy(.regular)
app.run()

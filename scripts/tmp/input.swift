import Carbon
let want = CommandLine.arguments[1]
let all = TISCreateInputSourceList(nil, true).takeRetainedValue() as! [TISInputSource]
func id(_ s: TISInputSource) -> String {
  let p = TISGetInputSourceProperty(s, kTISPropertyInputSourceID)
  return p == nil ? "" : Unmanaged<CFString>.fromOpaque(p!).takeUnretainedValue() as String
}
for parent in ["com.apple.inputmethod.SCIM", "com.apple.inputmethod.Kotoeri.RomajiTyping"] {
  for s in all where id(s) == parent && want.hasPrefix(parent) { print("parent", TISEnableInputSource(s)) }
}
for s in all where id(s) == want { print("enable", TISEnableInputSource(s), "select", TISSelectInputSource(s)) }
let now = TISCopyCurrentKeyboardInputSource().takeRetainedValue()
print("now", id(now))

// Temporary experiment. Runs only on a GitHub runner.
if (!process.env.GITHUB_ACTIONS) throw Error("Runner only");
const { execFileSync } = require("node:child_process");
const { setTimeout: wait } = require("node:timers/promises");
const ffi = require("koffi");
const lib = ffi.load("/System/Library/Frameworks/ApplicationServices.framework/ApplicationServices");
const keyboard = lib.func("void *CGEventCreateKeyboardEvent(void *, uint16_t, bool)");
const unicode = lib.func("void CGEventKeyboardSetUnicodeString(void *, unsigned long, const void *)");
const flags = lib.func("void CGEventSetFlags(void *, uint64_t)");
const post = lib.func("void CGEventPost(int, void *)");
const release = lib.func("void CFRelease(void *)");
console.log("trusted", lib.func("bool AXIsProcessTrusted()")());
const event = (code, down, text) => {
  const e = keyboard(null, code, down);
  flags(e, 0);
  if (text) unicode(e, text.length, Buffer.from(text, "utf16le"));
  post(0, e);
  release(e);
};
const clusters = (t) => [...new Intl.Segmenter("und", { granularity: "grapheme" }).segment(t)].map((s) => s.segment);
const modes = {
  chunk12: (t) => t.match(/.{1,12}/gsu),
  cluster: clusters,
};
const send = async (mode, text, code = 0) => {
  const parts = modes[mode](text);
  for (let i = 0; i < parts.length; i++) {
    event(code, true, parts[i]);
    event(code, false, parts[i]);
    if (mode === "cluster" ? i % 60 === 59 : i % 5 === 4) await wait(12);
  }
};
const osa = (...lines) => {
  try {
    return execFileSync("/usr/bin/osascript", lines.flatMap((l) => ["-e", l]), { encoding: "utf8", timeout: 30000, stdio: ["ignore", "pipe", "pipe"] }).trimEnd();
  } catch (e) { return "ERR " + String(e.stderr || e.message).slice(0, 300); }
};
const input = (id) => console.log(id, execFileSync("/tmp/input", [id], { encoding: "utf8" }).replace(/\n/g, " | "));
const key = async (code) => { event(code, true); event(code, false); await wait(250); };
const text = () => osa('tell application "TextEdit" to get text of document 1');
const clear = () => osa('tell application "TextEdit" to set text of document 1 to ""');
async function edit() {
  osa('tell application "TextEdit" to activate', 'tell application "TextEdit" to if (count documents) is 0 then make new document');
  await wait(2500);
}
async function main() {
  await edit();
  const samples = ["hello, (38*12)-17.", "38*12-17=", "é é 👨‍👩‍👧‍👦🇦🇺👍🏽 नमस्ते क्षि 한국어 สวัสดี ภาษา", "你好，world\nnext\tline"];
  for (const source of ["com.apple.keylayout.ABC", "com.apple.inputmethod.SCIM.ITABC", "com.apple.inputmethod.Kotoeri.RomajiTyping.Japanese"]) {
    input(source);
    await wait(1000);
    for (const mode of ["chunk12", "cluster"])
      for (const sample of samples) {
        clear();
        await edit();
        await send(mode, sample);
        await wait(900);
        const raw = text();
        console.log(JSON.stringify({ source: source.split(".").at(-1), mode, ok: raw === sample, sample, got: raw }));
        await key(53);
        await key(53);
      }
    execFileSync("/usr/sbin/screencapture", ["-x", "/tmp/shots/" + source + ".png"]);
  }
  input("com.apple.keylayout.ABC");
  await wait(500);
  const long = "The quick brown fox jumps over the lazy dog. ".repeat(111).slice(0, 5000);
  for (const mode of ["chunk12", "cluster", "chunk12", "cluster"]) {
    clear();
    await edit();
    const start = performance.now();
    await send(mode, long);
    const sent = performance.now() - start;
    let got = "";
    for (let i = 0; i < 60 && got.length < 5000; i++) { await wait(100); got = text(); }
    console.log(JSON.stringify({ mode, sentMs: Math.round(sent), shownMs: Math.round(performance.now() - start), ok: got === long, length: got.length }));
  }
  osa('tell application "Calculator" to activate');
  await wait(4000);
  const display = () => osa('tell application "System Events" to tell process "Calculator" to get value of every static text of entire contents of window 1');
  const all = () => osa('tell application "System Events" to tell process "Calculator" to get entire contents of window 1');
  console.log("calculator", all().slice(0, 1500));
  for (const mode of ["chunk12", "cluster"]) {
    await key(53); await key(53);
    await send(mode, "38*12-17");
    await wait(800);
    execFileSync("/usr/sbin/screencapture", ["-x", "/tmp/shots/calc-" + mode + ".png"]);
    console.log(mode, JSON.stringify(display()));
    await key(36);
    console.log(mode, "enter", JSON.stringify(display()));
    execFileSync("/usr/sbin/screencapture", ["-x", "/tmp/shots/calc-" + mode + "-done.png"]);
  }
}
main().then(() => process.exit(), (e) => { console.error(e); process.exit(1); });

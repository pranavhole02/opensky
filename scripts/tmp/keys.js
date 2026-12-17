// Temporary experiment. Runs only on a GitHub runner.
if (!process.env.GITHUB_ACTIONS) throw Error("Runner only");
const { execFileSync, spawn } = require("node:child_process");
const { setTimeout: wait } = require("node:timers/promises");
const fs = require("node:fs");
const ffi = require("koffi");
const { frontWindow } = require("../../app/controls/front");
const driver = require("../../app/native");
const lib = ffi.load("/System/Library/Frameworks/ApplicationServices.framework/ApplicationServices");
const keyboard = lib.func("void *CGEventCreateKeyboardEvent(void *, uint16_t, bool)");
const source = lib.func("void *CGEventSourceCreate(int)");
const unicode = lib.func("void CGEventKeyboardSetUnicodeString(void *, unsigned long, const void *)");
const flags = lib.func("void CGEventSetFlags(void *, uint64_t)");
const post = lib.func("void CGEventPost(int, void *)");
const release = lib.func("void CFRelease(void *)");
const log = (x) => console.log("R " + JSON.stringify(x));
const variants = {
  "hid, none": [0, null],
  "session, none": [1, null],
  "hid, private": [0, source(-1)],
  "session, private": [1, source(-1)],
  "session, combined": [1, source(0)],
  "annotated, none": [2, null],
};
const event = ([tap, src], code, down, text, mask = 0) => {
  const e = keyboard(src, code, down);
  flags(e, mask);
  if (text) unicode(e, text.length, Buffer.from(text, "utf16le"));
  post(tap, e);
  release(e);
};
const put = (v, part) => { event(v, 0, true, part); event(v, 0, false, part); };
const read = () => { const t = fs.readFileSync("/tmp/target.txt", "utf8"); const n = t.indexOf("\n"); return [t.slice(0, n), t.slice(n + 1)]; };
const clear = async () => { fs.writeFileSync("/tmp/clear", ""); while (fs.existsSync("/tmp/clear")) await wait(20); await wait(150); };
const input = (id) => log(id + " " + execFileSync("/tmp/input", [id], { encoding: "utf8" }).replace(/\n/g, " | "));
async function main() {
  spawn("/tmp/target", [], { detached: true, stdio: "ignore" });
  await wait(5000);
  const text = "The quick brown fox jumps over the lazy dog. ".repeat(5);
  for (const [name, v] of Object.entries(variants)) {
    await clear();
    // The loop in main.js: check the window and the keyboard before each part.
    const seen = [];
    for (const chunk of text.match(/.{1,60}/gsu)) {
      const window = frontWindow();
      seen.push([window, driver.typing()].join(" "));
      for (const part of chunk.match(/.{1,12}/gsu)) put(v, part);
      await wait(12);
    }
    const t = performance.now(), after = [];
    while (performance.now() - t < 80) { if (driver.typing()) after.push(Math.round(performance.now() - t)); await wait(5); }
    await wait(1500);
    log({ name, typingBeforeParts: seen, after, delivered: read()[1] === text });
    // A key from anywhere else must still count, also right after ours.
    put(v, "x");
    put(variants["hid, none"], "y");
    let noticed = false;
    const t2 = performance.now();
    while (performance.now() - t2 < 60) { noticed ||= driver.typing(); await wait(3); }
    log({ name, otherKeyNoticed: noticed });
    await wait(300);
  }
  const pinyin = "com.apple.inputmethod.SCIM.ITABC";
  input(pinyin);
  await wait(1500);
  await clear();
  for (const code of [45, 34]) { event([0, null], code, true); event([0, null], code, false); await wait(200); }
  log({ control: "n i as real keys", read: read() });
  event([0, null], 53, true); event([0, null], 53, false);
  for (const [name, v] of Object.entries(variants)) {
    await clear();
    for (const c of "ni hao, (1)") put(v, c);
    await wait(600);
    log({ pinyin: name, read: read() });
  }
  input("com.apple.keylayout.ABC");
  await wait(1000);
  for (const name of ["hid, none", "session, none"])
    for (const size of [12, 24, 60, 240])
      for (const each of [12, 1]) {
        await clear();
        const sample = text.slice(0, size);
        const t = performance.now();
        for (const part of sample.match(new RegExp(".{1," + each + "}", "gsu"))) put(variants[name], part);
        const sent = performance.now() - t;
        while (read()[1].length < size && performance.now() - t < 20000) await wait(5);
        log({ name, size, each, sent: Math.round(sent), shown: Math.round(performance.now() - t), ok: read()[1] === sample });
      }
  // Do system shortcuts still work? Command Space opens Spotlight.
  execFileSync("/usr/bin/open", ["-a", "Calculator"]);
  await wait(5000);
  for (const [name, v] of Object.entries(variants)) {
    event(v, 53, true); event(v, 53, false); event(v, 53, true); event(v, 53, false);
    await wait(300);
    for (const c of "38*12-17") put(v, c);
    await wait(700);
    execFileSync("/usr/sbin/screencapture", ["-x", "/tmp/shots/calc-" + name.replace(", ", "-") + ".png"]);
  }
}
main().then(() => process.exit(), (e) => { console.error(e); process.exit(1); });

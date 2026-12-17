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
  for (const id of ["com.apple.inputmethod.SCIM.ITABC", "com.apple.inputmethod.Kotoeri.RomajiTyping.Japanese"]) {
    input(id);
    fs.writeFileSync("/tmp/source", id);
    await wait(3000);
    await clear();
    const real = async (codes) => { for (const code of codes) { event([0, null], code, true); event([0, null], code, false); await wait(250); } };
    await real([45, 34]);
    log({ control: "n i as real keys", read: read() });
    execFileSync("/usr/sbin/screencapture", ["-x", "/tmp/shots/" + id + ".png"]);
    await real([53, 53]);
    for (const name of ["hid, none", "session, none"])
      for (const sample of ["nihao, (1)", "38*12-17.5", "Anna", "你好，"])
        for (const each of [12, 1]) {
          await clear();
          for (const part of sample.match(new RegExp(".{1," + each + "}", "gsu"))) put(variants[name], part);
          await wait(900);
          const [state, got] = read();
          log({ id: id.split(".").at(-1), name, each, sample, state, got, ok: got === sample });
          await real([53, 53]);
        }
  }
}
main().then(() => process.exit(), (e) => { console.error(e); process.exit(1); });

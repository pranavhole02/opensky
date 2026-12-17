// Temporary experiment. Runs only on a GitHub runner.
const { app, BrowserWindow } = require("electron");
if (!process.env.GITHUB_ACTIONS) throw Error("Runner only");
const { execSync, spawn } = require("node:child_process");
const fs = require("node:fs");
const { setTimeout: wait } = require("node:timers/promises");
const log = (x) => console.log("R " + JSON.stringify(x));
const read = () => { const t = fs.readFileSync("/tmp/target.txt", "utf8"); const n = t.indexOf("\n"); return [t.slice(0, n), t.slice(n + 1)]; };
app.whenReady().then(async () => {
  const driver = require("../../app/native");
  const { frontApp, frontWindow } = require("../../app/controls/front");
  const ffi = require("koffi");
  const lib = ffi.load("/usr/lib/libobjc.A.dylib");
  const cls = lib.func("void *objc_getClass(const char *)");
  const sel = lib.func("void *sel_registerName(const char *)");
  const send = lib.func("objc_msgSend", "void *", ["void *", "void *"]);
  const num = lib.func("objc_msgSend", "uint64_t", ["void *", "void *"]);
  const withPid = lib.func("objc_msgSend", "void *", ["void *", "void *", "int"]);
  const activate = lib.func("objc_msgSend", "bool", ["void *", "void *", "uint64_t"]);
  const back = (pid, options = 0) => activate(withPid(cls("NSRunningApplication"), sel("runningApplicationWithProcessIdentifier:"), pid), sel("activateWithOptions:"), options);
  const everywhere = (w) => w.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
  const bar = new BrowserWindow({ type: "panel", frame: false, transparent: true, width: 240, height: 42, x: 400, y: 40, alwaysOnTop: true, skipTaskbar: true, show: false, hasShadow: false, resizable: false });
  bar.setAlwaysOnTop(true, "floating");
  everywhere(bar);
  await bar.loadURL("data:text/html,<body style=background:black>");
  spawn("/tmp/target", [], { detached: true, stdio: "ignore" });
  await wait(4000);
  const remedies = {
    none: () => {},
    "bar.blur": () => bar.blur(),
    "activate pid": (pid) => back(pid),
    "activate pid, others": (pid) => back(pid, 2),
    "app.hide": () => app.hide(),
    deactivate: () => send(send(cls("NSApplication"), sel("sharedApplication")), sel("deactivate")),
  };
  for (const type of [{}, { type: "panel" }])
    for (const [name, remedy] of Object.entries(remedies)) {
      if (app.isHidden()) app.show();
      bar.showInactive();
      const target = frontApp();
      if (target.id) execSync("pkill -f /tmp/target || true");
      spawn("/tmp/target", [], { detached: true, stdio: "ignore" });
      await wait(2500);
      const { pid } = frontApp();
      const w = new BrowserWindow({ focusable: false, frame: false, transparent: true, resizable: false, show: false, skipTaskbar: true, alwaysOnTop: true, width: 352, height: 200, x: 336, y: 90, ...type });
      w.setAlwaysOnTop(true, "floating");
      everywhere(w);
      await w.loadURL("data:text/html,<body style=background:white><button style='position:fixed;inset:0;width:100%25;height:100%25' onclick=document.title='clicked'>Allow</button>");
      const mask = num(send(ffi.decode(w.getNativeWindowHandle(), "void *"), sel("window")), sel("styleMask"));
      let at = 0;
      w.on("page-title-updated", (_, t) => {
        if (t !== "clicked" || at) return;
        at = performance.now();
        w.destroy();
        remedy(pid);
      });
      w.showInactive();
      await wait(700);
      const start = [read()[0], execSync("lsappinfo front").toString().trim()];
      const p = { x: 500, y: 190 };
      driver.move(p);
      await wait(80);
      driver.click(p, "left", 1);
      while (!at) await wait(2);
      const states = [];
      while (performance.now() - at < 1200) {
        const s = JSON.stringify([bar.isFocused() && "bar focused", frontApp()?.pid === pid ? "app in front" : "Opensky in front", read()[0]]);
        if (s !== states.at(-1)?.[1]) states.push([Math.round(performance.now() - at), s]);
        await wait(5);
      }
      driver.type("xyz");
      await wait(400);
      log({ nonactivating: !!(Number(mask) & 128), name, start, states: states.map((x) => x.join(" ")), typed: read()[1], lsapp: execSync("lsappinfo front").toString().trim() });
      if (!w.isDestroyed()) w.destroy();
    }
}).then(() => app.exit(0), (e) => { console.error("R", e); app.exit(1); });

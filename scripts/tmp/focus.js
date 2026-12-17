// Temporary experiment. Runs only on a GitHub runner.
const { app, BrowserWindow } = require("electron");
if (!process.env.GITHUB_ACTIONS) throw Error("Runner only");
const { execSync } = require("node:child_process");
const { setTimeout: wait } = require("node:timers/promises");
const log = (x) => console.log("R " + JSON.stringify(x));
app.whenReady().then(async () => {
  const driver = require("../../app/native");
  const { frontApp } = require("../../app/controls/front");
  const everywhere = (w) => w.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
  const bar = new BrowserWindow({ type: "panel", frame: false, transparent: true, width: 240, height: 42, x: 400, y: 40, alwaysOnTop: true, skipTaskbar: true, show: false, hasShadow: false, resizable: false });
  bar.setAlwaysOnTop(true, "floating");
  everywhere(bar);
  await bar.loadURL("data:text/html,<body style=background:black>");
  execSync("echo hi > /tmp/a.txt; open -a TextEdit /tmp/a.txt");
  await wait(3000);
  bar.showInactive();
  const variants = {
    "as now": [{ focusable: false }, "destroy"],
    "panel": [{ focusable: false, type: "panel" }, "destroy"],
    "panel, kept": [{ focusable: false, type: "panel" }, "keep"],
    "panel, hide first": [{ focusable: false, type: "panel" }, "hide"],
    "as now, kept": [{ focusable: false }, "keep"],
    "panel, focusable": [{ type: "panel" }, "destroy"],
    "panel, focusable, kept": [{ type: "panel" }, "keep"],
  };
  for (const dock of [true, false]) {
    if (!dock) app.dock.hide();
    await wait(1000);
    for (const barShown of [true, false])
    for (const [name, [options, end]] of Object.entries(variants)) {
      barShown ? bar.showInactive() : bar.hide();
      execSync("open -a TextEdit");
      await wait(1200);
      const w = new BrowserWindow({ frame: false, transparent: true, resizable: false, show: false, skipTaskbar: true, alwaysOnTop: true, width: 352, height: 200, x: 336, y: 90, ...options });
      w.setContentProtection(true);
      w.setAlwaysOnTop(true, "floating");
      everywhere(w);
      await w.loadURL("data:text/html,<body style=background:white><button style='position:fixed;inset:0;width:100%25;height:100%25' onclick=document.title='clicked'>Allow</button>");
      let clicked = 0;
      w.on("page-title-updated", (_, t) => {
        if (t !== "clicked" || clicked) return;
        clicked = Math.round(performance.now() - t0);
        if (end === "destroy") w.destroy();
        if (end === "hide") { w.hide(); setTimeout(() => w.isDestroyed() || w.destroy(), 400); }
      });
      w.showInactive();
      await wait(700);
      const before = frontApp()?.id;
      const p = { x: 500, y: 190 };
      driver.move(p);
      await wait(80);
      const t0 = performance.now();
      driver.click(p, "left", 1);
      const states = [];
      while (performance.now() - t0 < 1000) {
        const s = JSON.stringify([bar.isFocused() && "bar focused", frontApp()?.id.split(".").at(-1)]);
        if (s !== states.at(-1)?.[1]) states.push([Math.round(performance.now() - t0), s]);
        await wait(5);
      }
      log({ dock, barShown, name, before, clicked, states: states.map((x) => x.join(" ")) });
      if (!w.isDestroyed()) w.destroy();
      await wait(300);
    }
  }
}).then(() => app.exit(0), (e) => { console.error("R", e); app.exit(1); });

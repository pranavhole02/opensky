// Temporary experiment. Runs only on a GitHub runner.
const { app, BrowserWindow, screen, systemPreferences } = require("electron");
if (!process.env.GITHUB_ACTIONS) throw Error("Runner only");
const { execFileSync, execSync } = require("node:child_process");
const { setTimeout: wait } = require("node:timers/promises");
const { PNG } = { PNG: null };
const log = (...a) => console.log("R", ...a.map((x) => (typeof x === "string" ? x : JSON.stringify(x))));
app.whenReady().then(async () => {
  const driver = require("../../app/native");
  const { approve } = require("../../app/controls/review");
  const { frontApp, frontWindow } = require("../../app/controls/front");
  const { translate } = require("../../app/i18n");
  log("trusted", systemPreferences.isTrustedAccessibilityClient(false), app.dock?.isVisible());
  const bar = new BrowserWindow({ type: "panel", frame: false, transparent: true, width: 240, height: 42, x: 400, y: 40, alwaysOnTop: true, skipTaskbar: true, show: false, hasShadow: false, resizable: false });
  await bar.loadURL("data:text/html,<body style=background:black>");
  screen.on("display-metrics-changed", (_, d, m) => log("metrics", m, d.workArea));
  execSync("echo hi > /tmp/a.txt; open -a TextEdit /tmp/a.txt");
  await wait(3000);
  bar.showInactive();
  await wait(500);
  log("start", { bar: bar.isFocused(), front: frontApp(), window: frontWindow() });
  // 1. Does Opensky see its own keys as typing?
  for (const [name, send] of [["press", () => driver.press("right")], ["type", () => driver.type("hello world")]]) {
    const before = driver.typing();
    const t = performance.now();
    send();
    const seen = [];
    while (performance.now() - t < 120) { seen.push([Math.round(performance.now() - t), driver.typing()]); await wait(4); }
    log(name, { before, typingSeenAt: seen.filter((s) => s[1]).map((s) => s[0]) });
    await wait(300);
  }
  // 2. Is the first cursor position after a move old?
  let late = 0, until = [];
  for (let i = 0; i < 20; i++) {
    const p = { x: 300 + i * 9, y: 300 };
    driver.move(p);
    const t = performance.now();
    if (screen.getCursorScreenPoint().x !== p.x) late++;
    while (screen.getCursorScreenPoint().x !== p.x && performance.now() - t < 200) await wait(1);
    until.push(Math.round(performance.now() - t));
  }
  log("cursor", { late, of: 20, until });
  // 3. Who has the keyboard after a click on Allow?
  const frame = "data:image/jpeg;base64," + (await bar.webContents.capturePage()).resize({ width: 800, height: 500 }).toJPEG(80).toString("base64");
  for (let round = 0; round < 3; round++) {
    const controller = new AbortController();
    let shown;
    const visible = new Promise((r) => (shown = r));
    const answer = approve({ step: { action: "press", text: "enter" }, frame, signal: controller.signal, kind: "send", app: frontApp(), words: "", item: null }, (t, v) => translate("en", t, v), { display: screen.getPrimaryDisplay(), onVisible: (v) => v && shown(), onEnd: (why) => log("ended", why) });
    await Promise.race([visible, wait(8000)]);
    await wait(900);
    const panel = BrowserWindow.getAllWindows().find((w) => w !== bar);
    const r = await panel.webContents.executeJavaScript(`(()=>{const b=[...document.querySelectorAll("button")].map(b=>{const r=b.getBoundingClientRect();return{id:b.id,t:b.textContent,x:r.x+r.width/2,y:r.y+r.height/2}});return b})()`);
    const b = panel.getBounds();
    log("before click", { bar: bar.isFocused(), panel: panel.isFocused(), front: frontApp()?.id, buttons: r });
    const allow = r.find((x) => x.id === "allow") || r.at(-1);
    const p = { x: Math.round(b.x + allow.x), y: Math.round(b.y + allow.y) };
    driver.move(p);
    await wait(60);
    driver.click(p, "left", 1);
    const t = performance.now();
    const states = [];
    while (performance.now() - t < 900) {
      const s = JSON.stringify({ bar: bar.isFocused(), front: frontApp()?.id, window: frontWindow() });
      if (s !== states.at(-1)?.[1]) states.push([Math.round(performance.now() - t), s]);
      await wait(5);
    }
    log("after click", states);
    log("answer", await Promise.race([answer, wait(500).then(() => "none")]));
    controller.abort();
    execSync("open -a TextEdit");
    await wait(1500);
  }
  // 4. Does the Dock's room change on its own?
  for (const size of [30, 90]) {
    execSync(`defaults write com.apple.dock tilesize -int ${size}; killall Dock`);
    await wait(5000);
    log("dock", size, screen.getPrimaryDisplay().workArea);
  }
  execSync("defaults write com.apple.dock tilesize -int 90; killall Dock");
  await wait(4000);
  for (const name of ["Calculator", "Notes", "Music", "Photo Booth", "Mail", "Maps", "Reminders", "Calendar", "Preview", "Chess"]) {
    try { execSync(`open -a "${name}"`, { stdio: "ignore" }); } catch {}
    await wait(1500);
  }
  log("opened", screen.getPrimaryDisplay().workArea);
}).then(() => app.exit(0), (e) => { console.error("R", e); app.exit(1); });

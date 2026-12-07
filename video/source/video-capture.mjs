// Captures the screens for the how-to video at 2x. Every browser call has a timeout.
// Usage: node video-capture.mjs <chrome.exe> <extension folder> <out dir>
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const [, , chrome, extDir, out] = process.argv;
mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const limit = (name, p) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error("timed out: " + name)), 30000))]);
const APP = "http://localhost:1430/.preview/video.html";
const shots = [
  { name: "main", url: APP, w: 1280, h: 720 },
  { name: "add-download", url: APP, w: 1280, h: 720, steps: `click('.button.primary', 'Add Download'); await wait(400); type('dialog input[type=url]', 'https://download.example.org/LibreOffice_26.2_Win_x86-64.msi'); await wait(1200);` },
  { name: "confirm", url: APP + "?open=confirm", w: 1280, h: 720, steps: `await wait(1200);` },
  { name: "download-window", url: APP + "?window=download", w: 500, h: 500 },
  { name: "complete", url: APP + "?window=download&done=1", w: 500, h: 200, steps: `await wait(800);` },
  { name: "setup-tools", url: APP, w: 1280, h: 720, steps: `click('.nav-item', 'Video Downloader'); await wait(900);` },
  { name: "video-downloader", url: APP + "?tools=ok", w: 1280, h: 800, steps: `click('.nav-item', 'Video Downloader'); await wait(500); type('dialog input[type=url]', 'https://video.example.com/sprite-fright'); await wait(200); click('dialog button[type=submit]', 'Find formats'); await wait(1200);` },
];

// ---- headless, for BDM's own screens
const port = 9345;
let proc = spawn(chrome, ["--headless=new", "--disable-gpu", "--hide-scrollbars", `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "bdm-vid-"))}`, "about:blank"], { stdio: "ignore" });
let list;
for (let i = 0; i < 50 && !list; i++) { try { list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); } catch { await sleep(200); } }
const ws = new WebSocket(list.find((p) => p.type === "page").webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const pending = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
const send = (method, params = {}) => limit(method, new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); }));
for (const s of shots) {
  await send("Emulation.setDeviceMetricsOverride", { width: s.w, height: s.h, deviceScaleFactor: 2, mobile: false });
  await send("Page.navigate", { url: s.url });
  await sleep(2200);
  if (s.steps) {
    const res = await send("Runtime.evaluate", { expression: `(async () => { ${s.steps} })()`, awaitPromise: true });
    if (res.result?.exceptionDetails) console.log(s.name, "step error:", res.result.exceptionDetails.exception?.description);
  }
  const shot = await send("Page.captureScreenshot", { format: "png" });
  writeFileSync(join(out, `${s.name}.png`), Buffer.from(shot.result.data, "base64"));
  console.log("saved", s.name);
}
ws.close();
proc.kill();
await sleep(800);

// ---- a real window, for the website and chrome://extensions
const profile = mkdtempSync(join(tmpdir(), "bdm-vid-ext-"));
proc = spawn(chrome, [`--user-data-dir=${profile}`, "--remote-debugging-pipe", "--enable-unsafe-extension-debugging", "--no-first-run", "--no-default-browser-check", "--window-size=1280,720", "about:blank"], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
const NUL = String.fromCharCode(0);
let next = 1, buf = "";
const waiting = new Map();
proc.stdio[4].on("data", (d) => {
  buf += d.toString("utf8");
  let i;
  while ((i = buf.indexOf(NUL)) >= 0) {
    const m = JSON.parse(buf.slice(0, i));
    buf = buf.slice(i + 1);
    if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); }
  }
});
const pipe = (method, params = {}, sessionId) => limit(method, new Promise((res) => {
  const i = next++;
  waiting.set(i, res);
  proc.stdio[3].write(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) }) + NUL);
}));
const value = async (expression, s) => (await pipe("Runtime.evaluate", { expression, returnByValue: true }, s)).result?.result?.value;
try {
  await sleep(1500);
  const siteTarget = (await pipe("Target.createTarget", { url: "about:blank" })).result;
  const site = (await pipe("Target.attachToTarget", { targetId: siteTarget.targetId, flatten: true })).result.sessionId;
  await pipe("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 2, mobile: false }, site);
  // Not awaited: the host's browser check can hold this reply back.
  pipe("Page.navigate", { url: "https://babarify.com/babarify-download-manager" }, site).catch(() => {});
  let ready = false;
  for (let i = 0; i < 30 && !ready; i++) {
    await sleep(1000);
    const text = await value("document.body ? document.body.innerText.slice(0, 300) : ''", site).catch(() => "");
    ready = Boolean(text) && !/checking your browser/i.test(text);
    if (ready) console.log("website ready after", i + 1, "s");
  }
  if (!ready) console.log("website still checking the browser");
  await sleep(2500);
  writeFileSync(join(out, "website.png"), Buffer.from((await pipe("Page.captureScreenshot", { format: "png" }, site)).result.data, "base64"));
  console.log("saved website");

  const loaded = await pipe("Extensions.loadUnpacked", { path: extDir });
  console.log("extension loaded:", loaded.result?.id ?? JSON.stringify(loaded.error));
  const { result } = await pipe("Target.createTarget", { url: "chrome://extensions" });
  const { result: a } = await pipe("Target.attachToTarget", { targetId: result.targetId, flatten: true });
  await pipe("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 2, mobile: false }, a.sessionId);
  await sleep(1500);
  console.log("developer mode:", await value(`(() => { const t = document.querySelector('extensions-manager').shadowRoot.querySelector('extensions-toolbar').shadowRoot.querySelector('#devMode'); if (!t.checked) t.click(); return t.checked; })()`, a.sessionId));
  await sleep(800);
  console.log("other extensions hidden:", await value(`(() => { const l = document.querySelector('extensions-manager').shadowRoot.querySelector('extensions-item-list').shadowRoot; let n = 0; for (const item of l.querySelectorAll('extensions-item')) { if (!item.shadowRoot.textContent.includes('Babarify')) { item.remove(); n++; } } return n; })()`, a.sessionId));
  await sleep(500);
  writeFileSync(join(out, "chrome-extensions.png"), Buffer.from((await pipe("Page.captureScreenshot", { format: "png" }, a.sessionId)).result.data, "base64"));
  console.log("saved chrome-extensions");
} catch (e) {
  console.log("FAILED:", e.message);
} finally {
  await pipe("Browser.close").catch(() => {});
  await sleep(800);
  proc.kill();
  process.exit(0);
}

// Captures the real BDM screens the promo uses (sample data, dark theme) at full-HD sharpness.
// Needs the dev server on :1430 serving .preview/ui.html (a copy of video/source/preview-video.html).
// Usage: node capture-assets.mjs <chrome.exe>
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "assets");
const repo = join(here, "..", "..");
const [, , chrome] = process.argv;
const APP = "http://localhost:1430/.preview/ui.html";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const port = 9361;
const proc = spawn(chrome, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--allow-file-access-from-files", `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "bdm-promo-"))}`, "about:blank"], { stdio: "ignore" });
let list;
for (let i = 0; i < 50 && !list; i++) { try { list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); } catch { await sleep(200); } }
const ws = new WebSocket(list.find((p) => p.type === "page").webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const pending = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
await send("Page.enable");

async function shot(name, url, w, h, dpr, { fitBody = false, scheme = "dark" } = {}) {
  await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: dpr, mobile: false });
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: scheme }] });
  await send("Page.navigate", { url });
  await sleep(2600);
  let hh = h;
  if (fitBody) {
    const m = await send("Runtime.evaluate", { expression: "Math.ceil(document.body.getBoundingClientRect().height)", returnByValue: true });
    hh = m.result.result.value;
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: hh, deviceScaleFactor: dpr, mobile: false });
    await sleep(300);
  }
  const r = await send("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 0, width: w, height: hh, scale: 1 } });
  writeFileSync(join(out, name), Buffer.from(r.result.data, "base64"));
  console.log("captured", name, w, hh, dpr);
}

await shot("main-dark.png", `${APP}?theme=dark`, 1440, 810, 4 / 3);
await shot("main-light.png", `${APP}?theme=light`, 1440, 810, 4 / 3);
await shot("add-dark.png", `${APP}?theme=dark&open=confirm`, 1440, 810, 4 / 3);
await shot("window-dark.png", `${APP}?theme=dark&window=download`, 560, 313, 2.5);
await shot("summary-dark.png", `${APP}?theme=dark&window=download&done=1`, 560, 303, 2.5);

// The popup, connected, with two media items (stand-in browser API).
const MOCK = `
  const store = { sync: { settings: { capture: true } }, session: { "media:7": [
    { url: "https://media.example.com/hls/master.m3u8", kind: "stream", label: "Video stream (HLS)" },
    { url: "https://media.example.com/big-buck-bunny-trailer-1080p.mp4", kind: "file", label: "MP4", size: 48024780 } ] } };
  const area = (n) => ({ get: async (k) => (typeof k === "string" ? { [k]: store[n][k] } : { ...store[n] }), set: async (o) => Object.assign(store[n], o) });
  window.chrome = { runtime: { sendNativeMessage: async () => ({ ok: true, app: "running", version: "1.0.0" }), sendMessage: async () => ({ ok: true }), openOptionsPage() {} },
    storage: { sync: area("sync"), session: area("session") },
    tabs: { query: async () => [{ id: 7, url: "https://video.example.com/watch/big-buck-bunny", title: "Big Buck Bunny" }] } };`;
const mock = (await send("Page.addScriptToEvaluateOnNewDocument", { source: MOCK })).result.identifier;
await shot("popup-dark.png", pathToFileURL(join(repo, "extension/popup/popup.html")).href, 320, 600, 2.5, { fitBody: true });
await send("Page.removeScriptToEvaluateOnNewDocument", { identifier: mock });

ws.close();
proc.kill();
process.exit(0);

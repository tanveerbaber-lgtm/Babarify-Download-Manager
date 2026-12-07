// Draws each scene as a 1920x1080 PNG: heading, screen with highlight rings, caption.
// Usage: node compose.mjs <chrome.exe> [scene id]
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const [, , chrome, only] = process.argv;
const here = dirname(fileURLToPath(import.meta.url));
const ROOT = "E:/Babarify Download Manager";
const scenes = JSON.parse(readFileSync(join(here, "scenes.json"), "utf8")).filter((s) => !only || s.id === only);
const out = join(here, "frames");
mkdirSync(out, { recursive: true });
const work = mkdtempSync(join(tmpdir(), "bdm-compose-"));
const esc = (t) => t.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const imageUrl = (p) => (p.includes("E:/") ? "file:///" + p.slice(p.indexOf("E:/")) : pathToFileURL(resolve(here, p)).href);
const logo = `file:///${ROOT}/extension/icons/icon-128.png`;

const BASE = `
  * { box-sizing: border-box; margin: 0; }
  html, body { width: 1920px; height: 1080px; overflow: hidden; }
  body { background: linear-gradient(135deg, #0f172a 0%, #12305f 62%, #0b4f4a 100%); color: #fff; font-family: Arial, Helvetica, sans-serif; display: flex; flex-direction: column; }
  header { display: flex; align-items: center; gap: 18px; padding: 26px 54px 0; flex: none; }
  header img { width: 60px; height: 60px; }
  .part { font-size: 21px; font-weight: 700; color: #6ee7b7; }
  h1 { font-size: 40px; font-weight: 700; line-height: 1.15; }
  .stage { flex: 1; min-height: 0; display: flex; align-items: center; justify-content: center; padding: 18px 54px; }
  .frame { position: relative; display: block; line-height: 0; border-radius: 14px; box-shadow: 0 20px 56px rgba(2, 6, 23, .6); }
  .frame img { display: block; border-radius: 14px; }
  .crop { overflow: hidden; border-radius: 14px; position: relative; }
  .ring { position: absolute; transform: translate(-50%, -50%); border: 5px solid #34d399; border-radius: 16px; box-shadow: 0 0 0 4px rgba(16, 185, 129, .3), 0 0 26px rgba(52, 211, 153, .95); }
  .cap { flex: none; margin: 0 54px 28px; padding: 16px 28px; background: rgba(2, 6, 23, .86); border-radius: 12px; font-size: 30px; line-height: 1.32; text-align: center; }
`;

function fit(sizeW, sizeH, cropPct, capLines, maxWidth) {
  const maxW = maxWidth ?? 1812;
  const maxH = 1080 - 120 - 36 - (capLines * 40 + 32 + 28);
  const h = cropPct ? (sizeH * (cropPct[1] - cropPct[0])) / 100 : sizeH;
  const k = Math.min(maxW / sizeW, maxH / h);
  return { w: Math.round(sizeW * k), h: Math.round(h * k), full: Math.round(sizeH * k) };
}

function html(s, size) {
  const caption = s.cap ?? s.say;
  const capLines = Math.ceil(caption.length / 104);
  if (s.kind === "title") {
    return `<!doctype html><meta charset="utf-8"><style>${BASE}
      body { align-items: center; justify-content: center; text-align: center; padding: 0 120px; }
      .big { width: 190px; height: 190px; }
      h1 { margin-top: 34px; font-size: 70px; }
      h2 { margin-top: 18px; font-size: 38px; font-weight: 400; color: #cbd5e1; }
      .cap { position: absolute; bottom: 0; left: 0; right: 0; }
    </style><img class="big" src="${logo}"><h1>${esc(s.title)}</h1><h2>${esc(s.sub)}</h2><div class="cap">${esc(caption)}</div>`;
  }
  let stage;
  if (s.kind === "smartscreen") {
    stage = `<div style="width:1240px;background:#f8fafc;color:#0f172a;border-radius:16px;padding:44px 56px;box-shadow:0 20px 56px rgba(2,6,23,.6)">
      <div style="font-size:24px;color:#64748b">If Windows shows this message (illustration):</div>
      <div style="margin-top:12px;font-size:44px;font-weight:700">Windows protected your PC</div>
      <div style="margin-top:34px;display:flex;gap:26px">
        <div style="flex:1;border:4px solid #34d399;border-radius:14px;padding:26px 30px"><div style="font-size:24px;color:#047857;font-weight:700">Step 1</div><div style="margin-top:8px;font-size:38px;font-weight:700">Click More info</div></div>
        <div style="flex:1;border:4px solid #34d399;border-radius:14px;padding:26px 30px"><div style="font-size:24px;color:#047857;font-weight:700">Step 2</div><div style="margin-top:8px;font-size:38px;font-weight:700">Click Run anyway</div></div>
      </div></div>`;
  } else {
    const f = fit(size.w, size.h, s.crop, capLines, s.maxw);
    const top = s.crop ? -Math.round((f.full * s.crop[0]) / 100) : 0;
    const rings = (s.rings ?? []).map(([x, y, w, h]) => `<div class="ring" style="left:${x}%;top:${y}%;width:${w}%;height:${h}%"></div>`).join("");
    const inner = `<div class="crop" style="width:${f.w}px;height:${f.h}px"><img src="${imageUrl(s.image)}" style="width:${f.w}px;height:${f.full}px;margin-top:${top}px"></div>${rings}`;
    const zoomed = s.zoom ? `<div style="position:absolute;inset:0;overflow:hidden;border-radius:14px"><div style="position:absolute;inset:0;transform:scale(${s.zoom});transform-origin:50% 50%">${inner}</div></div>` : inner;
    stage = `<div class="frame" style="width:${f.w}px;height:${f.h}px">${zoomed}</div>`;
  }
  return `<!doctype html><meta charset="utf-8"><style>${BASE}</style>
    <header><img src="${logo}"><div><div class="part">${esc(s.part)}</div><h1>${esc(s.title)}</h1></div></header>
    <div class="stage">${stage}</div><div class="cap">${esc(caption)}</div>`;
}

const port = 9346;
const proc = spawn(chrome, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--allow-file-access-from-files", `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "bdm-compose-p-"))}`, "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let list;
for (let i = 0; i < 50 && !list; i++) { try { list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); } catch { await sleep(200); } }
const ws = new WebSocket(list.find((p) => p.type === "page").webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const pending = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
const send = (method, params = {}) => Promise.race([new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); }), new Promise((_, no) => setTimeout(() => no(new Error("timed out: " + method)), 30000))]);
await send("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
const go = async (name, content) => {
  const file = join(work, `${name}.html`);
  writeFileSync(file, content);
  await send("Page.navigate", { url: pathToFileURL(file).href });
  await sleep(700);
};
try {
  for (const s of scenes) {
    let size = null;
    if (s.image) {
      await go("probe", `<!doctype html><img id="i" src="${imageUrl(s.image)}">`);
      const r = await send("Runtime.evaluate", { expression: `(() => { const i = document.getElementById('i'); return { w: i.naturalWidth, h: i.naturalHeight }; })()`, returnByValue: true });
      size = r.result.result.value;
      if (!size.w) console.log("IMAGE NOT LOADED:", s.id, s.image);
    }
    await go(s.id, html(s, size));
    const shot = await send("Page.captureScreenshot", { format: "png" });
    writeFileSync(join(out, `${s.id}.png`), Buffer.from(shot.result.data, "base64"));
    console.log("drew", s.id);
  }
} catch (e) {
  console.log("FAILED:", e.message);
}
ws.close();
proc.kill();
process.exit(0);

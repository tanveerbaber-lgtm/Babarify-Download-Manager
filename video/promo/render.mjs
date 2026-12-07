// Renders promo.html frame by frame (headless Chrome, CDP) straight into ffmpeg, then adds music.wav.
// Usage: node render.mjs <chrome.exe> [--probe t1,t2,...]   (probe: PNG stills only, for checking)
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "..", "..");
const [, , chrome, flag, probeList] = process.argv;
const FPS = 30;
const OUT = join(here, "..", "BDM-promo-global-1080p.mp4");

// The video button's own styles and markup, so the promo shows exactly what the extension draws.
const js = readFileSync(join(repo, "extension/src/video-panel.js"), "utf8");
const BAR = Number(js.match(/const BAR_HEIGHT = (\d+);/)[1]);
const LOGO = js.match(/const LOGO = `([\s\S]*?)`;/)[1];
const STYLE = js.match(/const STYLE = `([\s\S]*?)`;/)[1].replace(/\$\{BAR_HEIGHT \+ (\d+)\}/g, (_, n) => BAR + Number(n)).replace(/\$\{BAR_HEIGHT\}/g, BAR);
const SHELL = js.match(/root\.innerHTML = `<style>\$\{STYLE\}<\/style>([\s\S]*?)`;/)[1].replace(/\$\{LOGO\}/g, LOGO);
writeFileSync(join(here, "panel.js"), `window.PANEL = ${JSON.stringify({ style: STYLE, shell: SHELL })};\n`);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const port = 9362;
const proc = spawn(chrome, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--allow-file-access-from-files", "--force-color-profile=srgb", `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "bdm-render-"))}`, "about:blank"], { stdio: "ignore" });
let list;
for (let i = 0; i < 50 && !list; i++) { try { list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); } catch { await sleep(200); } }
const ws = new WebSocket(list.find((p) => p.type === "page").webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const pending = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
await send("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
await send("Page.navigate", { url: pathToFileURL(join(here, "promo.html")).href });
await sleep(2500);
const ev = async (e) => (await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true })).result.result?.value;
const duration = await ev("window.DURATION");
const settle = () => ev("new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))");
const grab = async (format) => Buffer.from((await send("Page.captureScreenshot", { format, quality: format === "jpeg" ? 93 : undefined, clip: { x: 0, y: 0, width: 1920, height: 1080, scale: 1 } })).result.data, "base64");

if (flag === "--probe") {
  const dir = join(here, "probe");
  mkdirSync(dir, { recursive: true });
  for (const t of probeList.split(",").map(Number)) {
    await ev(`setTime(${t})`);
    await settle();
    writeFileSync(join(dir, `t${String(t).padStart(5, "0")}.png`), await grab("png"));
    console.log("probe", t);
  }
} else {
  const frames = Math.round(duration * FPS);
  const silent = join(here, "promo-silent.mp4");
  const ff = spawn("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "-",
    "-c:v", "libx264", "-preset", "slow", "-crf", "17", "-pix_fmt", "yuv420p", "-r", String(FPS), silent], { stdio: ["pipe", "inherit", "inherit"] });
  const started = Date.now();
  for (let f = 0; f < frames; f++) {
    await ev(`setTime(${(f / FPS).toFixed(4)})`);
    await settle();
    const ok = ff.stdin.write(await grab("jpeg"));
    if (!ok) await new Promise((r) => ff.stdin.once("drain", r));
    if (f % 150 === 0) console.log(`frame ${f}/${frames}  ${((Date.now() - started) / 1000).toFixed(0)} s`);
  }
  ff.stdin.end();
  await new Promise((r) => ff.on("close", r));
  // Music: trimmed to the film, faded with the final fade to black, loudness for online video (-14 LUFS).
  await new Promise((resolve, reject) => {
    const mux = spawn("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", silent, "-i", join(here, "music.wav"),
      "-filter_complex", `[1:a]atrim=0:${duration},afade=t=out:st=${duration - 2}:d=2,loudnorm=I=-14:TP=-1.5:LRA=7[a]`,
      "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-movflags", "+faststart", "-t", String(duration), OUT], { stdio: "inherit" });
    mux.on("close", (c) => (c === 0 ? resolve() : reject(new Error("mux failed " + c))));
  });
  console.log("done", OUT);
}
ws.close();
proc.kill();
process.exit(0);

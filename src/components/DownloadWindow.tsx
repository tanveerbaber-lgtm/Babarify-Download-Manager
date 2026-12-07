import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Database,
  Download as DownloadIcon,
  Folder,
  FolderOpen,
  Gauge,
  Link2,
  Minus,
  MonitorPlay,
  Pause,
  Play,
  RefreshCw,
  ShieldCheck,
  Square,
  X,
} from "lucide-react";
import { api, EVENTS } from "../lib/api";
import { useSettings } from "../hooks/useSettings";
import { digits, HERO_COLORS, Leds, usePeak } from "./LedMeter";
import { formatBytes, formatDate, formatEta, formatSpeed, progressPercent, STATUS_LABELS } from "../lib/format";
import { canPause, canResume, isMediaName } from "../lib/actions";
import type { AppError, Download, DownloadStatus, Progress } from "../lib/types";

interface DoneOptions {
  summary: boolean;
  openFile: boolean;
  openFolder: boolean;
  closeWindow: boolean;
}

const DEFAULT_DONE: DoneOptions = { summary: true, openFile: false, openFolder: false, closeWindow: false };
const DONE_KEY = "bdm.window.done";
const MB = 1024 * 1024;

function loadDone(): DoneOptions {
  try {
    return { ...DEFAULT_DONE, ...JSON.parse(localStorage.getItem(DONE_KEY) ?? "{}") };
  } catch {
    return DEFAULT_DONE;
  }
}

const SCAN_TEXT = {
  scanning: "Checking with Microsoft Defender…",
  clean: "No threats found (Microsoft Defender)",
  threat: "Threat found. Microsoft Defender dealt with the file.",
} as const;

/** "323 KB/s" as a big number and a small unit. */
function SpeedValue({ speed, running }: { speed: number; running: boolean }) {
  const d = digits(running ? speed : 0);
  return (
    <span className={running ? "dw-speed" : "dw-speed idle"}>
      {running ? d.value.replace(/^0+(?=\d)/, "") : "—"}
      {running && <small>{d.unit}</small>}
    </span>
  );
}

/** The ring around the status icon: progress in emerald and gold. */
function ProgressRing({ pct, status }: { pct: number | null; status: DownloadStatus }) {
  const gradient = useId();
  const r = 42;
  const c = 2 * Math.PI * r;
  const filled = status === "completed" ? 1 : Math.max(0, Math.min(1, (pct ?? 0) / 100));
  const icon =
    status === "completed" ? <Check size={34} strokeWidth={2.6} /> : status === "paused" ? <Pause size={30} strokeWidth={2.4} /> : <DownloadIcon size={32} strokeWidth={2.4} />;
  return (
    <div className={`dw-ring dw-ring-${status}`} aria-hidden>
      <svg viewBox="0 0 100 100">
        <defs>
          <linearGradient id={gradient} x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" stopColor="#10b981" />
            <stop offset="0.5" stopColor="#34d399" />
            <stop offset="1" stopColor="#facc15" />
          </linearGradient>
        </defs>
        <circle className="dw-ring-track" cx="50" cy="50" r={r} />
        <circle
          className="dw-ring-fill"
          cx="50"
          cy="50"
          r={r}
          stroke={`url(#${gradient})`}
          strokeDasharray={`${c * filled} ${c}`}
          transform="rotate(-90 50 50)"
        />
      </svg>
      <span className="dw-ring-icon">{icon}</span>
    </div>
  );
}

function Row({ icon, label, children, className }: { icon: ReactNode; label: string; children: ReactNode; className?: string }) {
  return (
    <div className={className ? `dw-row ${className}` : "dw-row"}>
      <span className="dw-row-icon" aria-hidden>
        {icon}
      </span>
      <span className="dw-row-label">{label}</span>
      <span className="dw-row-value">{children}</span>
    </div>
  );
}

/** Babarify title bar: logo, optional tabs and the window buttons. The empty parts move the window. */
function TitleBar() {
  const win = getCurrentWindow();
  return (
    <header className="dw-titlebar" data-tauri-drag-region>
      <div className="dw-brand" data-tauri-drag-region>
        <img src="/logo.png" alt="" width={24} height={24} draggable={false} data-tauri-drag-region />
        <span data-tauri-drag-region>Babarify</span>
      </div>
      <span className="dw-drag" data-tauri-drag-region />
      <div className="dw-winbuttons">
        <button type="button" aria-label="Minimise" title="Minimise" onClick={() => void win.minimize()}>
          <Minus size={16} />
        </button>
        <button type="button" aria-label="Maximise" title="Maximise" onClick={() => void win.toggleMaximize()}>
          <Square size={13} />
        </button>
        <button type="button" className="dw-close" aria-label="Close window" title="Close window (the download keeps going)" onClick={() => void win.close()}>
          <X size={17} />
        </button>
      </div>
    </header>
  );
}

/** Soft Babarify waves behind the buttons at the bottom. */
function Waves() {
  return (
    <svg className="dw-waves" viewBox="0 0 600 90" preserveAspectRatio="none" aria-hidden>
      <path className="dw-wave-1" d="M0 62C90 30 170 78 270 60S450 18 600 40V90H0Z" />
      <path className="dw-wave-2" d="M0 76C110 52 210 92 330 72S500 46 600 64V90H0Z" />
    </svg>
  );
}

/** The window for one download: live status, Pause/Resume and Cancel, and a summary when it completes. */
export function DownloadWindow({ id }: { id: string }) {
  useSettings(); // Applies the dark or light theme to this window.
  const [download, setDownload] = useState<Download | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done] = useState<DoneOptions>(loadDone);
  const handledCompletion = useRef(false);
  // Babarify Media Player installed? null until known. Preview of a download in progress needs it.
  const [player, setPlayer] = useState<boolean | null>(null);
  const [offerPlayer, setOfferPlayer] = useState(false);

  useEffect(() => {
    void api.getMediaPlayer().then(setPlayer, () => setPlayer(false));
  }, []);

  const refresh = useCallback(async () => {
    const d = (await api.listDownloads()).find((x) => x.id === id) ?? null;
    setDownload(d);
  }, [id]);

  useEffect(() => {
    void refresh();
    const stops = [
      listen<Download>(EVENTS.updated, ({ payload }) => payload.id === id && setDownload(payload)),
      listen<Progress>(EVENTS.progress, ({ payload }) => payload.id === id && setProgress(payload)),
      listen<string>(EVENTS.removed, ({ payload }) => payload === id && void getCurrentWindow().close()),
    ];
    return () => {
      for (const s of stops) void s.then((stop) => stop());
    };
  }, [id, refresh]);

  const status = download?.status;
  const running = status === "downloading";
  const live = running ? progress : null;
  const speed = live?.speed ?? 0;
  const { peak, scaleMb } = usePeak(speed, running);
  const downloaded = live?.downloadedBytes ?? download?.downloadedBytes ?? 0;
  const total = live?.totalBytes ?? download?.totalBytes ?? null;
  const pct = status === "completed" ? 100 : progressPercent(downloaded, total);
  const name = download ? (download.title ?? download.fileName) : "Download";

  // "37% name.mp4" as the window's title, which the taskbar shows.
  useEffect(() => {
    if (!download) return;
    const prefix = running && pct != null ? `${Math.floor(pct)}% ` : status === "completed" ? "✓ " : "";
    void getCurrentWindow().setTitle(prefix + name).catch(() => {});
  }, [download, running, status, pct, name]);

  // Completion actions run once.
  useEffect(() => {
    if (status !== "completed" || handledCompletion.current || !download) return;
    handledCompletion.current = true;
    if (done.openFile) void api.openDownload(download.id).catch(() => {});
    if (done.openFolder) void api.showInFolder(download.id).catch(() => {});
    if (done.closeWindow && !done.summary) void getCurrentWindow().close();
  }, [status, download, done]);

  // The "Download Complete" summary is short: shrink the window around it.
  const summaryRef = useRef<HTMLDivElement>(null);
  const showSummary = status === "completed" && done.summary;
  useEffect(() => {
    const el = summaryRef.current;
    if (!showSummary || !el) return;
    // The title bar and the body at their natural height (the window itself may be taller).
    const height = [...el.children].reduce((sum, child) => sum + child.getBoundingClientRect().height, 0);
    void api.fitDownloadWindow(Math.ceil(height)).catch(() => {});
  }, [showSummary, download?.scanResult, error, offerPlayer]);

  // Compact: the window is exactly as tall as what it shows, and refits whenever that changes (a status that
  // wraps onto two lines, an error, the player offer), so it never needs a scroll bar.
  const mainRef = useRef<HTMLDivElement>(null);
  const loaded = download != null;
  useEffect(() => {
    const el = mainRef.current;
    if (showSummary || !el) return;
    const bar = el.firstElementChild as HTMLElement | null;
    const body = el.lastElementChild as HTMLElement | null;
    if (!bar || !body) return;
    let last = 0;
    const fit = () => {
      // The body stretches to fill the window, so measure where its content ends, not the body itself.
      const end = body.lastElementChild as HTMLElement | null;
      if (!end) return;
      const content = end.getBoundingClientRect().bottom - body.getBoundingClientRect().top + parseFloat(getComputedStyle(body).paddingBottom);
      const height = Math.ceil(bar.getBoundingClientRect().height + content);
      if (height === last) return;
      last = height;
      void api.fitDownloadWindow(height).catch(() => {});
    };
    fit();
    const observer = new ResizeObserver(fit);
    for (const child of body.children) observer.observe(child);
    return () => observer.disconnect();
  }, [showSummary, loaded, error, offerPlayer]);

  async function act(fn: () => Promise<unknown>) {
    try {
      setError(null);
      setOfferPlayer(false);
      await fn();
    } catch (err) {
      setError((err as AppError).message);
    }
  }

  const media = download != null && isMediaName(download.fileName);

  /** Plays the file, or what has arrived so far, in Babarify Media Player. */
  function preview() {
    if (player === false && status !== "completed") {
      setError("Install Babarify Media Player to watch downloads while they're still downloading.");
      setOfferPlayer(true);
      return;
    }
    void act(() => api.previewDownload(id));
  }

  const playerOffer = offerPlayer && (
    <p className="dw-offer">
      <button type="button" className="dw-link" onClick={() => void act(() => api.openMediaPlayerPage())}>
        Get Babarify Media Player
      </button>
    </p>
  );

  if (!download || !status) {
    return (
      <div className="dw">
        <TitleBar />
        <div className="dw-empty">{error ?? "Loading…"}</div>
      </div>
    );
  }

  if (showSummary) {
    const scan = download.scanResult && download.scanResult !== "unavailable" ? download.scanResult : null;
    return (
      <div className="dw dw-summary" ref={summaryRef}>
        <TitleBar />
        <div className="dw-body">
          <div className="dw-complete-head">
            <ProgressRing pct={100} status="completed" />
            <div className="dw-complete-text">
              <h1>Download completed successfully!</h1>
              <p className="dw-name" title={name}>
                {name}
              </p>
            </div>
          </div>
          <div className="dw-card dw-cols">
            <div>
              <Row icon={<Folder size={17} />} label="File size">
                {formatBytes(download.totalBytes)}
              </Row>
              <Row icon={<Database size={17} />} label="Downloaded">
                {formatBytes(download.totalBytes ?? download.downloadedBytes)} (100%)
              </Row>
              {download.completedAt && (
                <Row icon={<Clock size={17} />} label="Finished">
                  {formatDate(download.completedAt)}
                </Row>
              )}
            </div>
            <div>
              <Row icon={<FolderOpen size={17} />} label="Saved to" className="dw-row-stack">
                <span className="dw-path">{download.savedPath}</span>
              </Row>
              {scan && (
                <Row icon={<ShieldCheck size={17} />} label="Virus scan" className="dw-row-stack">
                  <span className={scan === "threat" ? "dw-danger" : scan === "clean" ? "dw-good" : undefined}>{SCAN_TEXT[scan]}</span>
                </Row>
              )}
            </div>
          </div>
          {error && <p className="form-error">{error}</p>}
          {playerOffer}
          <footer className="dw-footer">
            <Waves />
            <span className="dw-spacer" />
            {media ? (
              <button type="button" className="dw-btn" onClick={preview} title={player ? "Play in Babarify Media Player" : undefined}>
                <MonitorPlay size={16} aria-hidden />
                Play
              </button>
            ) : (
              <button type="button" className="dw-btn" onClick={() => act(() => api.openDownload(id))}>
                Open
              </button>
            )}
            <button type="button" className="dw-btn primary" onClick={() => act(() => api.showInFolder(id))}>
              <FolderOpen size={16} aria-hidden />
              Open Folder
            </button>
            <button type="button" className="dw-btn" onClick={() => void getCurrentWindow().close()}>
              <X size={16} aria-hidden />
              Close
            </button>
          </footer>
        </div>
      </div>
    );
  }

  const stage = live?.stage ?? (status === "queued" ? "Waiting for a free slot or its queue" : null);
  const statusText = running ? (stage ?? "Receiving data…") : STATUS_LABELS[status];
  const best = digits(peak);

  return (
    <div className="dw" ref={mainRef}>
      <TitleBar />

      <div className="dw-body">
        <div className="dw-hero">
          <ProgressRing pct={pct} status={status} />
          <div className="dw-hero-main">
            <div className="dw-hero-top">
              <h1 className="dw-name" title={name}>
                {name}
              </h1>
              <SpeedValue speed={speed} running={running} />
            </div>
            <div className="dw-leds" role="meter" aria-label="Download speed" aria-valuemin={0} aria-valuemax={scaleMb} aria-valuenow={Number((speed / MB).toFixed(1))}>
              <Leds palette={HERO_COLORS} speed={speed} peak={peak} scaleMb={scaleMb} running={running} />
            </div>
            <div className="dw-scale">
              <span>0</span>
              <span>{peak > 0 ? `peak ${best.value.replace(/^0+(?=\d)/, "")} ${best.unit}` : running ? "" : "Not downloading"}</span>
              <span>{scaleMb} MB/s</span>
            </div>
          </div>
        </div>

        <div className="dw-card dw-cols">
          <div>
            <Row icon={<Link2 size={17} />} label="Address" className="dw-row-stack">
              <span className="dw-url">
                <span title={download.url}>{download.url}</span>
                <button type="button" className="dw-icon-btn" aria-label="Copy link" title="Copy link" onClick={() => void navigator.clipboard.writeText(download.url)}>
                  <Copy size={14} />
                </button>
              </span>
            </Row>
            <Row icon={<CheckCircle2 size={17} />} label="Status" className={`dw-status dw-status-${status}`}>
              {statusText}
              {download.errorMessage && !running && <span className="dw-error">{download.errorMessage}</span>}
            </Row>
            <Row icon={<Database size={17} />} label="File size">
              {formatBytes(total)}
            </Row>
            <Row icon={<DownloadIcon size={17} />} label="Downloaded">
              {formatBytes(downloaded)}
              {pct != null && ` (${pct.toFixed(1)}%)`}
            </Row>
          </div>
          <div>
            <Row icon={<Gauge size={17} />} label="Transfer rate">
              {formatSpeed(live?.speed)}
            </Row>
            <Row icon={<Clock size={17} />} label="Time left">
              {formatEta(live?.etaSeconds)}
            </Row>
            <Row icon={<RefreshCw size={17} />} label="Resume support">
              {download.kind === "media" ? "Yes (keeps partial streams)" : download.finalUrl ? (download.resumable ? "Yes" : "No — pausing restarts it") : "Checking…"}
            </Row>
            <Row icon={<Folder size={17} />} label="Save to">
              <span className="dw-path" title={download.destinationDir}>
                {download.destinationDir}
              </span>
            </Row>
          </div>
        </div>

        {error && <p className="form-error">{error}</p>}
        {playerOffer}

        <footer className="dw-footer">
          <Waves />
          {media && status !== "cancelled" && (
            <button
              type="button"
              className="dw-btn ghost"
              disabled={downloaded <= 0 && status !== "completed"}
              onClick={preview}
              title={status === "completed" ? "Play in Babarify Media Player" : "Watch what has downloaded so far in Babarify Media Player"}
            >
              <MonitorPlay size={16} aria-hidden />
              Preview
            </button>
          )}
          <span className="dw-spacer" />
          {canPause(download) && (
            <button type="button" className="dw-btn primary" onClick={() => act(() => api.pauseDownload(id))}>
              <Pause size={16} aria-hidden />
              Pause
            </button>
          )}
          {canResume(download) && (
            <button type="button" className="dw-btn primary" onClick={() => act(() => api.resumeDownload(id))}>
              <Play size={16} aria-hidden />
              {status === "pending" ? "Start" : "Resume"}
            </button>
          )}
          {status !== "completed" && status !== "cancelled" && (
            <button type="button" className="dw-btn" onClick={() => act(() => api.cancelDownload(id))}>
              <X size={16} aria-hidden />
              Cancel
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}

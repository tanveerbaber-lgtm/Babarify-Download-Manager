// BDM "Download With BDM" panel. Injected into pages only after the user
// turns the panel on in the extension's options (which grants site access).
// Everything lives in a closed shadow root so pages can't restyle or read it.
(() => {
  // After the extension is updated or reloaded, a copy injected earlier can't
  // reach BDM any more. The extension injects a fresh copy into open tabs; it
  // takes over from a disconnected one but never runs twice next to a live one.
  if (window.__bdmVideoPanel?.alive()) return;
  window.__bdmVideoPanel?.stop();
  const alive = () => Boolean(chrome.runtime?.id);
  window.__bdmVideoPanel = { alive, stop };

  const MIN_WIDTH = 240;
  const STREAM_URL = /\.(m3u8|mpd)(\?|#|$)/i;
  const FILE_URL = /\.(mp4|webm|mkv|mov|m4v)(\?|#|$)/i;
  /** Pieces of adaptive streams aren't useful on their own. */
  const SEGMENT_URL = /\.(ts|m4s)(\?|#|$)|[?&](range|bytestart)=|\/seg-?\d+/i;
  /** Most player sources tried when BDM can't read the page itself. */
  const MAX_SOURCES = 5;

  // Keep enough network entries that a stream's master playlist isn't dropped.
  try {
    performance.setResourceTimingBufferSize(1000);
  } catch {
    // Not available in this frame.
  }
  const MIN_HEIGHT = 135;
  const BAR_HEIGHT = 22;

  // The original Babarify "B" logo (assets/brand/bdm-mark.png), 72x51, inline so no page can block or detect it.
  const LOGO = `<img class="logo" alt="" width="26" height="18" draggable="false" src="data:image/png;base64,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">`;

  // Small dark button with the logo, a FAST badge and a dark quality menu.
  const STYLE = `
    :host { all: initial; }
    .wrap { position: fixed; z-index: 2147483647; font: 400 12px/1.3 Arial, "Helvetica Neue", Helvetica, sans-serif; color: #e2e8f0; display: none; -webkit-font-smoothing: antialiased; }
    .wrap.show { display: block; }
    .glass { background: #1e293b; }
    .bar { position: relative; display: flex; align-items: center; height: ${BAR_HEIGHT}px; padding: 0 2px 0 3px; border-radius: 7px; border: 1.5px solid transparent; box-sizing: border-box; background: linear-gradient(#1e293b, #1e293b) padding-box, linear-gradient(90deg, #3b82f6, #22d3ee 55%, #22c55e) border-box; box-shadow: 0 0 0 1px rgba(59, 130, 246, .25), 0 0 12px rgba(59, 130, 246, .55), 0 3px 10px rgba(2, 6, 23, .4); }
    .fast { position: absolute; top: -8px; left: 88px; display: flex; align-items: center; gap: 1px; padding: 1px 4px 1px 3px; border-radius: 4px; background: #16a34a; color: #fff; font-size: 7.5px; font-weight: 700; letter-spacing: .02em; line-height: 1; box-shadow: 0 0 6px rgba(34, 197, 94, .6); pointer-events: none; }
    button { all: unset; box-sizing: border-box; cursor: pointer; }
    .main { display: flex; align-items: center; gap: 4px; height: 18px; padding: 0 6px 0 1px; border-radius: 5px; font-size: 10.5px; font-weight: 700; color: #fff; white-space: nowrap; transition: background .15s; }
    .logo { display: block; flex: none; width: 26px; height: 18px; }
    .div { width: 1px; height: 11px; background: rgba(255, 255, 255, .3); }
    .main:hover, .main[aria-expanded="true"] { background: rgba(255, 255, 255, .1); }

    .icon { display: grid; place-items: center; width: 15px; height: 15px; border-radius: 50%; color: #94a3b8; font-size: 10px; font-weight: 700; transition: background .15s, color .15s; }
    .icon:hover { background: rgba(255, 255, 255, .12); color: #fff; }
    .sep { width: 1px; height: 11px; margin: 0 1px; background: rgba(255, 255, 255, .3); }
    :focus-visible { outline: 2px solid #60a5fa; outline-offset: 1px; }
    /* As wide as the button above it. */
    .menu { position: absolute; left: 0; right: 0; top: ${BAR_HEIGHT + 4}px; box-sizing: border-box; max-height: 320px; overflow: auto; padding: 4px; border-radius: 9px; border: 1px solid rgba(59, 130, 246, .55); background: #0f172a; box-shadow: 0 12px 28px rgba(2, 6, 23, .45); display: none; }
    .menu.show { display: block; }
    .menu::-webkit-scrollbar { width: 6px; }
    .menu::-webkit-scrollbar-thumb { background: rgba(148, 163, 184, .35); border-radius: 3px; }
    .menu::-webkit-scrollbar-button { display: none; }
    .title { padding: 3px 5px 4px; font-weight: 700; font-size: 10.5px; color: #fff; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .group { padding: 4px 5px 2px; font-size: 8.5px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: #64748b; }
    .item { display: grid; grid-template-columns: 28px 1fr auto; align-items: center; gap: 4px; width: 100%; height: 19px; padding: 0 5px; border-radius: 4px; font-size: 10.5px; color: #e2e8f0; transition: background .12s; }
    .item:hover, .item:focus-visible { background: rgba(37, 99, 235, .32); }
    .tag { justify-self: start; padding: 0 3px; height: 12px; line-height: 12px; border-radius: 3px; font-size: 8px; font-weight: 700; letter-spacing: .04em; color: #93c5fd; background: rgba(37, 99, 235, .2); }
    .item.audio .tag { color: #6ee7b7; background: rgba(16, 185, 129, .16); }
    .name { display: flex; align-items: center; gap: 5px; overflow: hidden; white-space: nowrap; }
    .res { font-weight: 600; color: #fff; }
    .fps { font-size: 9px; color: #94a3b8; }
    .badge { padding: 0 3px; height: 13px; line-height: 13px; border-radius: 3px; font-size: 8.5px; font-weight: 800; color: #0f172a; background: linear-gradient(90deg, #60a5fa, #34d399); }
    .size { color: #94a3b8; font-size: 10px; font-variant-numeric: tabular-nums; }
    .note { padding: 7px 8px; color: #94a3b8; font-size: 11.5px; }
    .ok { padding: 8px; color: #6ee7b7; font-weight: 600; }
    .err { padding: 8px; color: #fca5a5; font-size: 11.5px; }
    .signin { display: block; margin: 0 8px 8px; padding: 5px 10px; border-radius: 999px; font-weight: 600; font-size: 11.5px; color: #fff; text-align: center; background: linear-gradient(90deg, #2563eb, #10b981); }
    .signin:hover { filter: brightness(1.1); }
    .license { margin: 3px 3px 1px; padding: 4px 4px 2px; border-top: 1px solid rgba(255, 255, 255, .08); color: #6ee7b7; font-size: 10px; }
    .spinner { display: inline-block; width: 10px; height: 10px; border: 2px solid rgba(148, 163, 184, .35); border-top-color: #60a5fa; border-radius: 50%; animation: spin .8s linear infinite; vertical-align: -2px; margin-right: 6px; }
    @keyframes spin { to { transform: rotate(360deg); } }
    @media (prefers-reduced-motion: reduce) { * { transition: none !important; animation-duration: 2s !important; }  }
  `;

  // ---------------------------------------------------------------- UI shell
  const host = document.createElement("bdm-video-panel");
  const root = host.attachShadow({ mode: "closed" });
  root.innerHTML = `<style>${STYLE}</style>
    <div class="wrap" part="wrap">
      <div class="bar glass">
        <button class="main" aria-haspopup="menu" aria-expanded="false" title="Download With Babarify Download Manager">${LOGO}<span class="div" aria-hidden="true"></span><span>Download With BDM</span></button>
        <span class="fast" aria-hidden="true"><svg width="6" height="6" viewBox="0 0 24 24"><path d="M13 2 4 14h7l-1 8 9-12h-7z" fill="#fde047"/></svg>FAST</span>
        <span class="sep" aria-hidden="true"></span>
        <button class="icon help" title="About This Panel" aria-label="About This Panel">?</button>
        <button class="icon close" title="Hide For This Video" aria-label="Hide For This Video">×</button>
      </div>
      <div class="menu glass" role="menu"></div>
    </div>`;
  const wrap = root.querySelector(".wrap");
  const main = root.querySelector(".main");
  const menu = root.querySelector(".menu");

  let video = null;
  let dismissed = new WeakSet();
  let lastUrl = location.href;
  /** url → Promise of the BDM reply, so reopening the menu is instant. */
  const formats = new Map();

  function mount() {
    const parent = document.fullscreenElement ?? document.documentElement;
    if (host.parentNode !== parent) parent.appendChild(host);
  }

  // --------------------------------------------------------- video tracking
  function visibleArea(v) {
    const r = v.getBoundingClientRect();
    if (r.width < MIN_WIDTH || r.height < MIN_HEIGHT) return 0;
    const w = Math.min(r.right, innerWidth) - Math.max(r.left, 0);
    const h = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0);
    return w > 0 && h > 0 ? w * h : 0;
  }

  /** Videos inside open shadow roots (players built as web components). */
  function shadowVideos(root, out = []) {
    for (const el of root.querySelectorAll("*")) {
      if (!el.shadowRoot) continue;
      out.push(...el.shadowRoot.querySelectorAll("video"));
      shadowVideos(el.shadowRoot, out);
    }
    return out;
  }

  /** The largest visible video that has media loaded. */
  function pickVideo() {
    let best = null;
    let bestArea = 0;
    // The deeper search only runs on pages without a plain <video>.
    const plain = document.querySelectorAll("video");
    for (const v of plain.length ? plain : shadowVideos(document)) {
      if (dismissed.has(v) || v.readyState === 0) continue;
      const area = visibleArea(v);
      if (area > bestArea) {
        best = v;
        bestArea = area;
      }
    }
    return best;
  }

  function place() {
    if (!video) return;
    const r = video.getBoundingClientRect();
    const width = wrap.offsetWidth || 230;
    const left = Math.max(4, Math.min(r.right - width - 8, innerWidth - width - 4));
    // Inside the video's top-right corner, low enough for the FAST badge above
    // the button; it stays in view while the video's top is scrolled away.
    const top = Math.max(10, r.top + 12);
    wrap.style.left = `${left}px`;
    wrap.style.top = `${top}px`;
  }

  function refresh() {
    if (stopped) return;
    if (!alive()) {
      stop();
      return;
    }
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      dismissed = new WeakSet();
      closeMenu();
    }
    const next = pickVideo();
    if (next !== video) {
      video = next;
      if (!video) closeMenu();
    }
    if (video) {
      mount();
      wrap.classList.add("show");
      place();
    } else {
      wrap.classList.remove("show");
    }
  }

  // ------------------------------------------------------------------ menu
  function closeMenu() {
    menu.classList.remove("show");
    main.setAttribute("aria-expanded", "false");
  }

  function formatSize(bytes) {
    if (!(bytes > 0)) return "";
    const units = ["B", "KB", "MB", "GB"];
    let v = bytes;
    let i = 0;
    while (v >= 1024 && i < units.length - 1) {
      v /= 1024;
      i++;
    }
    return `≈ ${v.toFixed(i < 2 || v >= 100 ? 0 : 1)} ${units[i]}`;
  }

  function note(cls, text, spinner = false) {
    const div = document.createElement("div");
    div.className = cls;
    if (spinner) div.innerHTML = `<span class="spinner"></span>`;
    div.append(text);
    return div;
  }

  function send(message) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(message, (reply) => {
          resolve(chrome.runtime.lastError ? { ok: false, error: "The BDM extension was updated. Reload this page." } : reply ?? { ok: false, error: "No reply from BDM." });
        });
      } catch {
        resolve({ ok: false, error: "The BDM extension was updated. Reload this page." });
      }
    });
  }

  /** An error, plus "Use My Browser Sign-In" when that would help. */
  function showError(reply, fallback) {
    const parts = [note("err", reply.error || fallback)];
    if (reply.signIn) {
      const b = document.createElement("button");
      b.className = "signin";
      b.textContent = "Use My Browser Sign-In";
      b.title = "Let BDM use your sign-in for this site";
      b.addEventListener("click", () => {
        send(reply.signInSite ? { type: "allowSignIn", site: reply.signInSite } : { type: "allowSignIn" });
        menu.replaceChildren(note("note", "Allow the site in the page that opened, then try again here."));
      });
      parts.push(b);
    }
    menu.replaceChildren(...parts);
  }

  const usable = (u) => u && /^https?:/i.test(u) && !SEGMENT_URL.test(u);

  /** The player's own source, when it's a real address (players that build the video in the page show blob:). */
  function playerAddresses(v) {
    return v ? [v.currentSrc, v.src, ...[...v.querySelectorAll("source")].map((s) => s.src)].filter(usable) : [];
  }

  /** Streams and video files the page loaded; load order puts a master playlist before its variants. */
  function loadedMedia() {
    const loaded = performance.getEntriesByType("resource").map((e) => e.name).filter(usable);
    return [...loaded.filter((u) => STREAM_URL.test(u)), ...loaded.filter((u) => FILE_URL.test(u)).reverse()];
  }

  /** What media detection saw on this tab, main video first, and the tab's title. */
  async function detectedOnTab() {
    const reply = await send({ type: "detectedMedia" });
    return { urls: Array.isArray(reply?.media) ? reply.media.map((m) => m.url) : [], title: String(reply?.title ?? "") };
  }

  /** The page's title; a player inside a frame uses the tab's, not its own. */
  function pageTitle(tabTitle) {
    const own = document.title.trim();
    return window.top === window ? own || tabTitle : tabTitle || own;
  }

  /**
   * A result much shorter than the video being watched is probably an ad
   * (or a preview), so other sources are tried before settling for it.
   */
  function looksLikeAd(media) {
    const watching = video?.duration;
    return Number.isFinite(watching) && watching > 60 && media?.duration > 0 && media.duration < watching * 0.6;
  }

  /** Asks BDM about each player source in turn; the first it can read wins. */
  async function fromPlayer(pageUrl) {
    if (video?.mediaKeys) {
      return { ok: false, error: "This video is protected by DRM. BDM doesn't download DRM-protected content." };
    }
    // The player's own address first, then media detection's list (which
    // carries the browser's exact request headers), then what the page loaded.
    const detected = await detectedOnTab();
    const sources = [...new Set([...playerAddresses(video), ...detected.urls, ...loadedMedia()])].slice(0, MAX_SOURCES);
    if (!sources.length) {
      return { ok: false, error: "This website isn't supported, and BDM couldn't find the video file its player is using." };
    }
    let last = null;
    let short = null;
    for (const src of sources) {
      const reply = await send({ type: "formats", url: src, referrer: pageUrl });
      if (reply.ok && !looksLikeAd(reply.media)) return { ...reply, source: src, title: pageTitle(detected.title) };
      if (reply.ok) {
        short ??= { ...reply, source: src, title: pageTitle(detected.title) };
        continue;
      }
      last = reply;
      // DRM or a sign-in applies to the whole video; other sources won't help.
      if (reply.signIn || /DRM/.test(reply.error ?? "")) return reply;
    }
    return short ?? { ok: false, error: last?.error || "BDM couldn't read the video this page is playing." };
  }

  /** Formats for the page, falling back to its player when yt-dlp can't read the page. */
  async function lookUp(url) {
    const reply = await send({ type: "formats", url });
    if (reply.ok || !reply.unsupported) return reply;
    return fromPlayer(url);
  }

  async function openMenu() {
    const url = location.href;
    menu.replaceChildren(note("note", "Getting Formats From BDM…", true));
    menu.classList.add("show");
    main.setAttribute("aria-expanded", "true");

    if (!formats.has(url)) formats.set(url, lookUp(url));
    const reply = await formats.get(url);
    if (url !== location.href || !menu.classList.contains("show")) return;
    if (!reply.ok) {
      formats.delete(url); // Let the user retry.
      showError(reply, "BDM couldn't read this video.");
      return;
    }

    const media = reply.media;
    // A stream from the player has no useful title of its own; use the page's.
    const title = reply.source ? reply.title || media.title : media.title;
    const items = [];
    const heading = document.createElement("div");
    heading.className = "title";
    heading.textContent = title;
    heading.title = title;
    items.push(heading);
    if (reply.source) items.push(note("group", "From This Page's Player"));
    let group = "";
    for (const choice of media.choices) {
      if (choice.kind !== group) {
        group = choice.kind;
        items.push(note("group", group === "audio" ? "Audio" : "Video"));
      }
      const b = document.createElement("button");
      b.className = `item ${choice.kind}`;
      b.setAttribute("role", "menuitem");
      b.title = choice.label;
      b.append(...describeChoice(choice));
      b.addEventListener("click", () => download(reply.source ?? url, title, choice, reply.source ? url : undefined));
      items.push(b);
    }
    if (media.license) items.push(note("license", `License: ${media.license}`));
    menu.replaceChildren(...items);
    menu.querySelector(".item")?.focus();
  }

  /** "MP4 · 2160p (4K) 60fps" → [MP4 tag] 2160p 60 [4K] … ≈ size */
  function describeChoice(choice) {
    const [format, rest = ""] = choice.label.split(" · ");
    const tag = document.createElement("span");
    tag.className = "tag";
    tag.textContent = format;
    const name = document.createElement("span");
    name.className = "name";
    const res = document.createElement("span");
    res.className = "res";
    const height = Number(/(\d+)p/.exec(rest)?.[1] ?? 0);
    res.textContent = height ? `${height}p` : rest;
    name.append(res);
    const fps = /(\d+)fps/.exec(rest)?.[1];
    if (fps) {
      const f = document.createElement("span");
      f.className = "fps";
      f.textContent = fps;
      name.append(f);
    }
    const badgeText = height >= 2160 ? "4K" : height >= 1440 ? "2K" : height >= 720 ? "HD" : "";
    if (badgeText) {
      const badge = document.createElement("span");
      badge.className = "badge";
      badge.textContent = badgeText;
      name.append(badge);
    }
    const size = document.createElement("span");
    size.className = "size";
    size.textContent = formatSize(choice.sizeBytes);
    return [tag, name, size];
  }

  async function download(url, title, choice, referrer) {
    menu.replaceChildren(note("note", `Sending ${choice.label} To BDM…`, true));
    const reply = await send({ type: "mediaDownload", url, title, options: choice.options, label: choice.label, size: choice.sizeBytes ?? undefined, referrer });
    if (reply.ok) {
      menu.replaceChildren(note("ok", reply.asked ? `✓ Opened In BDM: Confirm ${choice.label} There` : `✓ Downloading In BDM: ${choice.label}`));
      setTimeout(closeMenu, 2500);
    } else {
      showError(reply, "BDM couldn't start the download.");
    }
  }

  // Start asking BDM as soon as the pointer reaches the bar: analysis can take
  // several seconds on some sites, so this makes the list appear sooner.
  wrap.addEventListener("pointerenter", () => {
    const url = location.href;
    if (!formats.has(url)) formats.set(url, lookUp(url));
  });

  main.addEventListener("click", (e) => {
    e.stopPropagation();
    if (menu.classList.contains("show")) closeMenu();
    else openMenu();
  });
  root.querySelector(".close").addEventListener("click", (e) => {
    e.stopPropagation();
    if (video) dismissed.add(video);
    closeMenu();
    refresh();
  });
  root.querySelector(".help").addEventListener("click", (e) => {
    e.stopPropagation();
    menu.replaceChildren(
      note("note", "Pick a format and Babarify Download Manager downloads it. BDM doesn't download DRM-protected media. You can turn this panel off in the BDM extension's options."),
    );
    menu.classList.add("show");
  });
  // Clicks inside the panel shouldn't reach the page (e.g. pausing the player).
  for (const type of ["mousedown", "mouseup", "click", "dblclick", "pointerdown", "pointerup"]) {
    wrap.addEventListener(type, (e) => e.stopPropagation());
  }
  document.addEventListener("click", (e) => {
    if (!e.composedPath().includes(host)) closeMenu();
  }, true);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeMenu();
  }, true);

  // ------------------------------------------------------------ scheduling
  let scheduled = false;
  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      refresh();
    });
  };
  addEventListener("scroll", schedule, { passive: true, capture: true });
  addEventListener("resize", schedule, { passive: true });
  document.addEventListener("fullscreenchange", schedule);
  document.addEventListener("loadedmetadata", schedule, true);
  document.addEventListener("play", schedule, true);
  // Single-page sites (e.g. YouTube) swap videos without reloading.
  const timer = setInterval(refresh, 1000);
  let stopped = false;

  /** Removes this copy: the extension was updated or reloaded, or a fresh copy took over. */
  function stop() {
    stopped = true;
    clearInterval(timer);
    host.remove();
  }

  refresh();
})();

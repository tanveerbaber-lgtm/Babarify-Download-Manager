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

  // The gold download arrow (assets/New Branding/BDM Popup Arrow Gold.jpg), 72x72, inline so no page can block or detect it.
  const LOGO = `<img class="logo" alt="" width="17" height="17" draggable="false" src="data:image/png;base64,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">`;

  // Small dark button with the logo and a dark quality menu.
  const STYLE = `
    :host { all: initial; }
    .wrap { position: fixed; z-index: 2147483647; font: 400 12px/1.3 Arial, "Helvetica Neue", Helvetica, sans-serif; color: #e2e8f0; display: none; -webkit-font-smoothing: antialiased; }
    .wrap.show { display: block; }
    .glass { background: #062018; }
    .bar { position: relative; display: flex; align-items: center; height: ${BAR_HEIGHT}px; padding: 0 2px 0 3px; border-radius: 7px; border: 1.5px solid transparent; box-sizing: border-box; background: linear-gradient(#062018, #062018) padding-box, linear-gradient(90deg, #34d399, #d4af37 55%, #facc15) border-box; box-shadow: 0 0 0 1px rgba(212, 175, 55, .25), 0 0 12px rgba(52, 211, 153, .45), 0 3px 10px rgba(0, 0, 0, .45); }
    button { all: unset; box-sizing: border-box; cursor: pointer; }
    .main { display: flex; align-items: center; gap: 4px; height: 18px; padding: 0 6px 0 1px; border-radius: 5px; font-size: 10.5px; font-weight: 700; color: #fff; white-space: nowrap; transition: background .15s; }
    .logo { display: block; flex: none; width: 17px; height: 17px; filter: brightness(1.18) saturate(1.15) drop-shadow(0 0 1px rgba(0, 0, 0, .9)) drop-shadow(0 0 3px rgba(250, 204, 21, .7)); }
    .div { width: 1px; height: 11px; background: rgba(255, 255, 255, .3); }
    .main:hover, .main[aria-expanded="true"] { background: rgba(255, 255, 255, .1); }

    .icon { display: grid; place-items: center; width: 15px; height: 15px; border-radius: 50%; color: #94a3b8; font-size: 10px; font-weight: 700; transition: background .15s, color .15s; }
    .icon:hover { background: rgba(255, 255, 255, .12); color: #fff; }
    .sep { width: 1px; height: 11px; margin: 0 1px; background: rgba(255, 255, 255, .3); }
    :focus-visible { outline: 2px solid #d4af37; outline-offset: 1px; }
    /* As wide as the button above it. */
    .menu { position: absolute; left: 0; right: 0; top: ${BAR_HEIGHT + 4}px; box-sizing: border-box; max-height: 320px; overflow: auto; padding: 4px; border-radius: 9px; border: 1px solid rgba(212, 175, 55, .5); background: #04150f; box-shadow: 0 12px 28px rgba(2, 6, 23, .45); display: none; }
    .menu.show { display: block; }
    .menu::-webkit-scrollbar { width: 6px; }
    .menu::-webkit-scrollbar-thumb { background: rgba(148, 163, 184, .35); border-radius: 3px; }
    .menu::-webkit-scrollbar-button { display: none; }
    .title { padding: 3px 5px 4px; font-weight: 700; font-size: 10.5px; color: #fff; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .group { padding: 4px 5px 2px; font-size: 8.5px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: #64748b; }
    .item { display: grid; grid-template-columns: 28px 1fr auto; align-items: center; gap: 4px; width: 100%; height: 19px; padding: 0 5px; border-radius: 4px; font-size: 10.5px; color: #e2e8f0; transition: background .12s; }
    .item:hover, .item:focus-visible { background: rgba(212, 175, 55, .22); }
    .tag { justify-self: start; padding: 0 3px; height: 12px; line-height: 12px; border-radius: 3px; font-size: 8px; font-weight: 700; letter-spacing: .04em; color: #fde68a; background: rgba(212, 175, 55, .18); }
    .item.audio .tag { color: #6ee7b7; background: rgba(16, 185, 129, .16); }
    .name { display: flex; align-items: center; gap: 5px; overflow: hidden; white-space: nowrap; }
    .res { font-weight: 600; color: #fff; }
    .fps { font-size: 9px; color: #94a3b8; }
    .badge { padding: 0 3px; height: 13px; line-height: 13px; border-radius: 3px; font-size: 8.5px; font-weight: 800; color: #2b1d02; background: linear-gradient(90deg, #34d399, #facc15); }
    .size { color: #94a3b8; font-size: 10px; font-variant-numeric: tabular-nums; }
    .note { padding: 7px 8px; color: #94a3b8; font-size: 11.5px; }
    .ok { padding: 8px; color: #6ee7b7; font-weight: 600; }
    .err { padding: 8px; color: #fca5a5; font-size: 11.5px; }
    .signin { display: block; margin: 0 8px 8px; padding: 5px 10px; border-radius: 999px; font-weight: 600; font-size: 11.5px; color: #2b1d02; text-align: center; background: linear-gradient(180deg, #f8e58c, #e0b93c 45%, #b8860b); }
    .signin:hover { filter: brightness(1.1); }
    .license { margin: 3px 3px 1px; padding: 4px 4px 2px; border-top: 1px solid rgba(255, 255, 255, .08); color: #6ee7b7; font-size: 10px; }
    .spinner { display: inline-block; width: 10px; height: 10px; border: 2px solid rgba(148, 163, 184, .35); border-top-color: #d4af37; border-radius: 50%; animation: spin .8s linear infinite; vertical-align: -2px; margin-right: 6px; }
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
    // Inside the video's top-right corner, 8 px in from both edges; it stays in
    // view while the video's top is scrolled away.
    const top = Math.max(8, r.top + 8);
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

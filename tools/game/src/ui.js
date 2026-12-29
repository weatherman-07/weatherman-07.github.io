// UI (owner: ui/input/camera agent). DOM overlay on top of the WebGL canvas, black/yellow like the site.
// Phases: "loading" (setLoading) -> "title" (show(): card over the camera fly-by) -> "play" (HUD). The pause menu sets ctx.paused.
// Parts live in ui-*.js (loading, title, hud, map, menu, card/finale); CSS is game.css, injected once and removed on dispose.
// Public API (see CONTRACT.md): canvas, root, setLoading(p, text), show(), banner(text, ms), update(dt, t), dispose()
// Additions: phase, toast(text, ms, group), announce(text); events `game:start`, `game:pause {paused}`.
// Time and weather (ctx.clock): HUD clock plate (ui-clock.js), "time and weather" menu view (ui-timeview.js), T / G shortcuts (input:time,
// input:weather), a brush banner on `clock:phase` (rate limited, never in title / finale / sunrise race / menus), and a live preview behind the
// paused time view (clock.update with time held still + atmosphere.update, only while that view is open and after a change).
import css from "./game.css";
import { h, clamp, ICON } from "./ui-kit.js";
import { createLoading } from "./ui-loading.js";
import { createTitle } from "./ui-title.js";
import { createHud } from "./ui-hud.js";
import { createMenu } from "./ui-menu.js";
import { createCards } from "./ui-card.js";

const QUALITIES = ["low", "medium", "high"];

export function createUI(ctx) {
  let style = document.getElementById("game-css"), ownStyle = false;
  if (!style) { style = document.createElement("style"); style.id = "game-css"; style.textContent = css; document.head.appendChild(style); ownStyle = true; }
  try { document.fonts && document.fonts.load("1em Anton"); document.fonts.load("1em 'Permanent Marker'"); } catch (e) {}
  const returnTo = document.activeElement;
  const offs = [], timers = new Set();
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); return id; };
  const on = (t, type, fn, opt) => { t.addEventListener(type, fn, opt); offs.push(() => t.removeEventListener(type, fn, opt)); };
  const safe = (fn) => { try { fn(); } catch (e) { if ((safe.n = (safe.n || 0) + 1) <= 6) console.error("[ui]", e); } };
  // a UI error must never abort the other modules listening to the same event
  const sub = (name, fn) => offs.push(ctx.events.on(name, (d) => safe(() => fn(d))));

  // ------------------------------------------------------------------ root
  let phase = "loading", device = ctx.touch ? "touch" : "keyboard", alive = true;
  const root = h("div", "game" + (ctx.calm ? " calm" : ""));
  root.tabIndex = -1;
  root.setAttribute("role", "dialog"); root.setAttribute("aria-modal", "true"); root.setAttribute("aria-label", "Rain World, a small 3D adventure on foot and by auto-rickshaw");
  root.dataset.phase = phase; root.dataset.dev = device; root.dataset.q = (ctx.quality && ctx.quality.level) || "high"; root.dataset.day = ctx.clock && ctx.clock.daylight > 0.6 ? "1" : "0";
  root.innerHTML =
    '<canvas class="g-canvas" role="img" aria-label="3D view of a rain-soaked temple city, a young wanderer in a blue shirt and a yellow auto-rickshaw"></canvas>' +
    '<div class="g-fx" aria-hidden="true"><i class="g-speedfx"></i><i class="g-flash"></i><i class="g-blink"></i></div>' +
    '<div class="g-banners" aria-hidden="true"></div><div class="g-toasts" aria-hidden="true"></div>' +
    '<div class="g-sr" role="status" aria-live="polite"></div>';
  document.body.appendChild(root);
  const canvas = root.querySelector(".g-canvas"), bannersEl = root.querySelector(".g-banners"), toastsEl = root.querySelector(".g-toasts"), sr = root.querySelector(".g-sr");
  const flashEl = root.querySelector(".g-flash"), blinkEl = root.querySelector(".g-blink");
  // the rest of the page is out of reach while the game is open (screen readers, Tab)
  const inerted = [];
  for (const n of document.body.children) if (n !== root && !n.inert && n.tagName !== "SCRIPT") { try { n.inert = true; inerted.push(n); } catch (e) {} }
  const layout = () => {
    const w = innerWidth, hh = innerHeight, m = Math.min(w, hh);
    root.dataset.layout = w < hh * 1.02 ? "portrait" : "landscape";
    root.dataset.size = m < 500 ? "s" : m < 820 ? "m" : "l";
  };
  layout(); on(window, "resize", layout);
  requestAnimationFrame(() => root.classList.add("on"));
  try { root.focus({ preventScroll: true }); } catch (e) {}

  // ------------------------------------------------------------------ banners, toasts, screen-reader announcements
  let announceT = 0;
  const announce = (text) => { sr.textContent = ""; clearTimeout(announceT); announceT = setTimeout(() => { sr.textContent = String(text); }, 70); };
  const pop = (box, text, ms, cls, max, group) => {
    text = String(text);
    for (const c of box.children) {
      if (c.classList.contains("bye")) continue;
      if (c.dataset.t === text || (group && c.dataset.g === group)) { clearTimeout(c._t); c.textContent = text; c.dataset.t = text; c._t = setTimeout(() => bye(c), ms); return c; }   // same text or same group: reuse the card
    }
    while (box.children.length >= max) bye(box.firstElementChild);
    const b = h("div", cls); b.textContent = text; b.dataset.t = text; if (group) b.dataset.g = group; box.appendChild(b);
    b._t = setTimeout(() => bye(b), ms); return b;
  };
  const bye = (b) => { if (!b || b.classList.contains("bye")) return; clearTimeout(b._t); b.classList.add("bye"); setTimeout(() => b.remove(), 480); };
  const banner = (text, ms = 4600) => { pop(bannersEl, text, ms, "g-banner", 3); announce(text); };
  const toast = (text, ms = 2600, group) => { pop(toastsEl, text, ms, "g-toast", 3, group); };

  // ------------------------------------------------------------------ parts
  const host = {
    ctx, root, later, on, sub, announce, banner, toast,
    get phase() { return phase; }, get device() { return device; },
    act: (name, arg) => { const f = actions[name]; if (f) f(arg); },
  };
  const loading = createLoading(ctx, host);
  const title = createTitle(ctx, host);
  const hud = createHud(ctx, host);
  const menu = createMenu(ctx, host);
  const cards = createCards(ctx, host);

  // ------------------------------------------------------------------ state + actions
  const stats = { dist: 0, top: 0 };
  let titleReadyAt = Infinity, finaleT = 0;
  let lastManual = -1e9, lastPhaseBanner = -1e9, celebrateUntil = 0, previewOn = false, tIdx = -1, dayFlag = false, dayAcc = 1;
  const setPhase = (p) => { phase = p; root.dataset.phase = p; };
  const isMuted = () => !!(ctx.audio && ctx.audio.muted);
  const setMuted = (v, quiet) => {
    if (ctx.audio && ctx.audio.setMuted) ctx.audio.setMuted(!!v);
    hud.refreshMute(); menu.refresh();
    if (!quiet) toast(v ? "sound off" : "sound on", 1500, "toggle");
  };
  const setQuality = (level) => {
    if (!QUALITIES.includes(level)) return;
    ctx.quality.level = level; root.dataset.q = level;
    if (ctx.atmosphere && ctx.atmosphere.setQuality) safe(() => ctx.atmosphere.setQuality(level));
    try { localStorage.setItem("weather-quality", level); } catch (e) {}
    menu.refresh(); toast("graphics: " + level, 1600, "toggle");
  };
  function openMenu(v) {
    if (phase !== "play" || ctx.paused) return;
    ctx.paused = true; root.classList.add("paused"); previewOn = false; menu.open(v);
    ctx.events.emit("game:pause", { paused: true }); announce("paused");
  }
  function closeMenu() {
    if (!ctx.paused) return;
    ctx.paused = false; root.classList.remove("paused"); previewOn = false; menu.close();
    ctx.events.emit("game:pause", { paused: false });
    try { root.focus({ preventScroll: true }); } catch (e) {}
  }
  function start() {
    if (phase !== "title") return;
    setPhase("play");
    title.hide(); hud.show();
    try { root.focus({ preventScroll: true }); } catch (e) {}
    ctx.events.emit("game:start");
    if (!ctx.progress.done && ctx.progress.total) later(() => {
      if (phase !== "play") return;
      const left = ctx.progress.total - ctx.progress.count;
      banner(ctx.progress.count === 0 ? "find the glowing writeups" : `${left} writeup${left === 1 ? "" : "s"} still out there`, 4200);
    }, 2400);
    later(() => { if (phase === "play" && !hud.compassOn && ctx.progress.count === 0 && ctx.progress.total) toast(device === "touch" ? "tip: tap the writeup counter for a compass" : "tip: press C for a compass", 4800); }, 32000);
  }
  const actions = {
    exit: () => ctx.events.emit("exit"),
    start, menu: () => (ctx.paused ? closeMenu() : openMenu()), resume: closeMenu,
    time: () => { if (phase !== "play" || !ctx.clock) return; if (ctx.paused) menu.show("time"); else openMenu("time"); },
    mute: () => setMuted(!isMuted()),
    compass: () => hud.toggleCompass(), map: () => hud.toggleMap(),
    quality: setQuality,
    respawn: () => { closeMenu(); ctx.events.emit("input:reset"); },
    reset: () => {
      ctx.progress.reset(); clearTimeout(finaleT); cards.reset();
      ctx.events.emit("progress:reset"); hud.onZone(); closeMenu(); toast("progress reset", 2200); announce("progress reset");
    },
  };
  root.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("[data-act]");
    if (b && root.contains(b) && actions[b.dataset.act]) { actions[b.dataset.act](b.dataset.q || undefined); }
  });

  // ------------------------------------------------------------------ events
  sub("input:any", () => { if (phase === "title" && performance.now() > titleReadyAt) start(); });
  sub("input:enter", () => { if (phase === "title" && performance.now() > titleReadyAt) start(); });
  sub("input:pause", (d) => {
    const key = d && d.key;
    if (phase !== "play") { if (key === "esc") actions.exit(); return; }          // loading / title: Esc leaves; in play it opens the menu (it never closes the game directly)
    if (menu.isOpen) { if (key === "esc" && menu.back()) return; closeMenu(); return; }
    if (key === "esc" && cards.finaleOpen) { cards.closeFinale(); return; }
    openMenu();
  });
  sub("input:back", () => { if (menu.isOpen && !menu.back()) closeMenu(); else if (!menu.isOpen && cards.finaleOpen) cards.closeFinale(); });
  sub("input:nav", (dir) => { if (menu.isOpen) menu.nav(dir); });
  sub("input:select", () => { if (menu.isOpen) menu.select(); else if (cards.finaleOpen) { const b = cards.fin.querySelector("[data-act=finale-close]"); b && b.click(); } });
  sub("input:mute", () => { if (phase === "play") setMuted(!isMuted()); });
  sub("input:compass", () => { if (phase === "play" && !ctx.paused) hud.toggleCompass(); });
  sub("input:device", (d) => { device = d; root.dataset.dev = d; title.setDevice(d); });
  sub("input:reset", () => { if (phase === "play" && !ctx.paused) { blinkEl.classList.remove("go"); void blinkEl.offsetWidth; blinkEl.classList.add("go"); } });
  sub("zone:enter", (d) => {
    if (!d || !d.zone || phase !== "play") return;
    cards.show(d.zone, d.first); hud.onZone(d.zone, d.first);
    if (d.first && !ctx.calm) { flashEl.classList.remove("go"); void flashEl.offsetWidth; flashEl.classList.add("go"); }
  });
  sub("cleared", () => {
    celebrateUntil = performance.now() + 16000; clearTimeout(finaleT);
    finaleT = later(() => { if (phase === "play") cards.finale({ time: ctx.time, dist: stats.dist, top: stats.top }); }, 3400);
  });
  sub("progress:reset", () => { cards.reset(); hud.onZone(); });
  // ---- time of day and weather (ctx.clock)
  const locked = () => !ctx.clock || phase !== "play" || (ctx.clock.lapsing && (cards.finaleOpen || performance.now() < celebrateUntil));   // the finale's sunrise race is not interrupted
  sub("clock:set", () => { lastManual = performance.now(); if (ctx.paused && menu.isOpen && menu.view === "time") previewOn = true; menu.refresh(); });
  sub("clock:weather", () => { if (ctx.paused && menu.isOpen && menu.view === "time") previewOn = true; });
  sub("clock:phase", (d) => {
    const c = ctx.clock, now = performance.now();
    if (!d || !c || phase !== "play" || ctx.paused || c.lapsing || cards.finaleOpen || now < celebrateUntil) return;     // not in the intro / title, a menu, the sunrise race or the finale
    if (now - lastManual < 3500 || now - lastPhaseBanner < 20000) return;                                                  // not right after a manual change, at most one per 20 s
    lastPhaseBanner = now; banner(String(d.label || d.phase).toLowerCase(), 2600);
  });
  sub("input:time", () => {
    if (locked()) return;
    const c = ctx.clock, P = c.PRESETS, cur = c.lapsing && tIdx >= 0 ? tIdx : Math.max(0, P.findIndex((p) => p.id === c.phase));
    tIdx = (cur + 1) % P.length; const p = P[tIdx]; lastManual = performance.now();
    c.setPreset(p.id, ctx.paused ? 0 : 1.8);                                                 // a short time-lapse while playing, instant behind the menu
    toast("time: " + p.label.toLowerCase(), 1800, "clock"); announce("time: " + p.label);
  });
  sub("input:weather", () => {
    if (locked()) return;
    const c = ctx.clock, order = ["auto"].concat(c.WEATHERS.map((w) => w.id)), next = order[(Math.max(0, order.indexOf(c.weatherMode)) + 1) % order.length];
    lastManual = performance.now(); c.setWeather(next);
    const w = c.WEATHERS.find((x) => x.id === next), txt = "weather: " + (next === "auto" ? "auto" : w ? w.label.toLowerCase() : next);
    toast(txt, 1800, "clock"); announce(txt);
  });
  on(document, "visibilitychange", () => { if (document.hidden && phase === "play") openMenu(); });
  // Tab stays inside the game (the menu while it is open); arrow keys move around in the menu
  on(window, "keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (phase === "loading" && e.key === "Escape") { e.preventDefault(); e.stopPropagation(); actions.exit(); return; }
    if (e.key === "Tab") {
      const scope = menu.isOpen ? menu.el : root;
      const list = [...scope.querySelectorAll('a[href], button, input, select, [tabindex]')].filter((n) => n.tabIndex >= 0 && !n.disabled && !n.closest("[hidden], [inert]") && n.getClientRects().length && getComputedStyle(n).visibility !== "hidden");
      e.preventDefault();
      if (!list.length) { root.focus({ preventScroll: true }); return; }
      const i = list.indexOf(document.activeElement);
      list[e.shiftKey ? (i <= 0 ? list.length - 1 : i - 1) : (i < 0 || i === list.length - 1 ? 0 : i + 1)].focus({ preventScroll: true });
    } else if (menu.isOpen) {
      const d = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" }[e.key];
      if (d) menu.nav(d); else if (menu.key(e)) e.preventDefault();
    }
  }, true);

  // ------------------------------------------------------------------ public object
  const ui = {
    root, canvas, toast, announce, banner,
    get phase() { return phase; },
    get device() { return device; },
    get stats() { return stats; },
    setLoading(p, text) { loading.set(p, text); },
    show() {
      if (phase !== "loading") return;
      setPhase("title"); titleReadyAt = performance.now() + 1700;
      try { const q = localStorage.getItem("weather-quality"); if (QUALITIES.includes(q) && q !== ctx.quality.level) { ctx.quality.level = q; ctx.atmosphere && ctx.atmosphere.setQuality && ctx.atmosphere.setQuality(q); } } catch (e) {}
      root.dataset.q = ctx.quality.level;
      hud.refreshMute(); menu.refresh();
      loading.finish(() => title.show(), () => { try { root.focus({ preventScroll: true }); } catch (e) {} });
    },
    update(dt, t) {
      if (!alive || phase === "loading") return;
      try {                                                   // inline try/catch: no closure allocated per frame
        const c = ctx.clock;
        if (c && (dayAcc += dt) > 0.4) { dayAcc = 0; const dn = dayFlag ? c.daylight > 0.45 : c.daylight > 0.6; if (dn !== dayFlag) { dayFlag = dn; root.dataset.day = dn ? "1" : "0"; } }   // CSS: brighter-scene tweaks
        if (ctx.paused && menu.isOpen) {
          menu.update();
          if (previewOn && c && menu.view === "time") {         // behind the time menu the world stays frozen but the new look is shown live
            const m = c.mode; c.mode = "fixed";                  // time holds still, weather eases, lapses finish
            try { c.update(dt); } finally { c.mode = m; }
            if (ctx.atmosphere && ctx.atmosphere.update) ctx.atmosphere.update(dt, ctx.time);
          }
        }
        hud.update(dt, t);
        if (phase === "play") {
          cards.update(dt);
          const s = ctx.vehicle && ctx.vehicle.state;
          if (s && !ctx.paused) { stats.dist += (s.speedMs != null ? s.speedMs : (s.speed || 0) / 3.6) * dt; if (s.speed > stats.top) stats.top = s.speed; }
        }
      } catch (e) { if ((safe.n = (safe.n || 0) + 1) <= 6) console.error("[ui]", e); }
    },
    dispose() {
      if (!alive) return; alive = false;
      for (const n of inerted) { try { n.inert = false; } catch (e) {} }
      for (const f of offs.splice(0).reverse()) { try { f(); } catch (e) {} }
      for (const id of timers) clearTimeout(id); timers.clear(); clearTimeout(announceT);
      for (const m of [cards, menu, hud, title, loading]) { try { m.dispose(); } catch (e) { console.error(e); } }
      root.classList.remove("on");
      setTimeout(() => {
        root.remove();
        if (ownStyle && style.isConnected) style.remove();
        try { returnTo && returnTo.isConnected && returnTo.focus && returnTo.focus({ preventScroll: true }); } catch (e) {}
      }, 420);
    },
  };
  return ui;
}

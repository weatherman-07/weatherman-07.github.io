// Pause menu (resume, controls, time and weather, sound, rain sound, graphics, respawn, reset progress, exit) with arrow-key / gamepad
// navigation. Focus trapping and Esc handling live in ui.js; this module owns the markup and the three views (menu / controls / time and weather).
import { h, ICON, CONTROLS, controlsList } from "./ui-kit.js";
import { createTimeView } from "./ui-timeview.js";

const QUALITY = ["low", "medium", "high"];
const TITLES = { main: "paused", help: "controls", time: "time and weather" };
const FOOT = {
  main: '<span data-for="keyboard">up / down to move, enter to pick, esc to resume</span><span data-for="gamepad">d-pad to move, A to pick, B to resume</span><span data-for="touch">tap an option</span>',
  help: '<span data-for="keyboard">esc to go back</span><span data-for="gamepad">B to go back</span><span data-for="touch">tap back to return</span>',
  time: '<span data-for="keyboard">up / down to move, left / right on the clock, esc to go back</span><span data-for="gamepad">d-pad to move and to slide the clock, A to pick, B to go back</span><span data-for="touch">drag the clock, tap a time or a weather</span>',
};
const GROUPS = ".g-seg, .g-tabs, .g-cyc, .g-grid";
const FOCUSABLE = "button:not([disabled]), [role=slider]";

export function createMenu(ctx, host) {
  const { root, later } = host;
  const wrap = h("div", "g-menu-wrap");
  wrap.hidden = true;
  wrap.innerHTML =
    `<div class="g-menu g-hit" role="dialog" aria-modal="true" aria-labelledby="g-mn-h" data-mode="main">` +
    `<header class="g-mn-head"><h2 id="g-mn-h" data-title>paused</h2><p>rain world</p></header>` +
    `<div class="g-mn-view" data-view="main">` +
    `<button type="button" class="g-mn-it" data-act="resume"><span>resume</span><kbd data-for="keyboard">Esc</kbd><kbd data-for="gamepad" class="pad">Start</kbd></button>` +
    `<button type="button" class="g-mn-it" data-act="help"><span>controls</span><i aria-hidden="true">&rarr;</i></button>` +
    `<button type="button" class="g-mn-it" data-act="time" data-row="time"><span>time and weather</span><small data-time-sum></small><i aria-hidden="true">&rarr;</i></button>` +
    `<div class="g-mn-row"><span id="g-mn-snd">sound</span><button type="button" class="g-sw" role="switch" aria-labelledby="g-mn-snd" aria-checked="true" data-act="mute"><b></b><span data-snd>on</span></button><kbd data-for="keyboard">M</kbd></div>` +
    `<div class="g-mn-row stack" data-row="rain" hidden><span id="g-mn-rain">rain sound</span><div class="g-cyc" role="group" aria-labelledby="g-mn-rain">` +
    `<button type="button" data-act="rain-prev" aria-label="previous rain sound">${ICON.chev.replace("g-ic ", "g-ic flip ")}</button><output data-rain-out aria-live="polite"></output><button type="button" data-act="rain-next" aria-label="next rain sound">${ICON.chev}</button></div></div>` +
    `<div class="g-mn-row"><span id="g-mn-gfx">graphics</span><div class="g-seg" role="radiogroup" aria-labelledby="g-mn-gfx">${QUALITY.map((q) => `<button type="button" role="radio" aria-checked="false" data-act="quality" data-q="${q}">${q}</button>`).join("")}</div></div>` +
    `<button type="button" class="g-mn-it" data-act="respawn"><span>respawn</span><kbd data-for="keyboard">R</kbd><kbd data-for="gamepad" class="pad">R3</kbd></button>` +
    `<button type="button" class="g-mn-it warn" data-act="reset"><span data-reset>reset progress</span></button>` +
    `<button type="button" class="g-mn-it danger" data-act="exit"><span>exit to the blog</span>${ICON.ext}</button>` +
    `</div>` +
    `<div class="g-mn-view" data-view="help" hidden>` +
    `<div class="g-tabs" role="group" aria-label="control scheme">${Object.keys(CONTROLS).map((d) => `<button type="button" data-tab="${d}" aria-pressed="false">${d}</button>`).join("")}</div>` +
    `<ul class="g-keys" data-keys></ul>` +
    `<button type="button" class="g-mn-it back" data-act="back">${ICON.back}<span>back</span><kbd data-for="keyboard">Esc</kbd></button>` +
    `</div>` +
    `<div class="g-mn-view g-tv" data-view="time" hidden></div>` +
    `<p class="g-mn-foot" data-foot>${FOOT.main}</p>` +
    `</div>`;
  root.appendChild(wrap);
  const $ = (s) => wrap.querySelector(s);
  const menuEl = $(".g-menu");
  const views = { main: $("[data-view=main]"), help: $("[data-view=help]"), time: $("[data-view=time]") };
  const title = $("[data-title]"), keysEl = $("[data-keys]"), resetLbl = $("[data-reset]"), sndLbl = $("[data-snd]"), swBtn = $("[data-act=mute]"), foot = $("[data-foot]");
  const rainRow = $("[data-row=rain]"), rainOut = $("[data-rain-out]"), timeRow = $("[data-row=time]"), timeSum = $("[data-time-sum]");
  const tv = createTimeView(ctx, host, views.time);
  let view = "main", open = false, confirmT = 0, sumKey = "";

  // focus + keep the control visible inside the scrolling panel (short landscape screens)
  const focusEl = (el) => { if (!el) return; el.focus({ preventScroll: true }); try { el.scrollIntoView({ block: "nearest", inline: "nearest" }); } catch (e) {} };
  const items = () => [...views[view].querySelectorAll(FOCUSABLE)].filter((b) => !b.closest("[hidden]"));
  const cancelConfirm = () => { if (confirmT) { clearTimeout(confirmT); confirmT = 0; } resetLbl.textContent = "reset progress"; resetLbl.parentElement.classList.remove("confirm"); };
  function setTab(d) {
    keysEl.innerHTML = controlsList(d);
    for (const b of wrap.querySelectorAll("[data-tab]")) { const on = b.dataset.tab === d; b.setAttribute("aria-pressed", String(on)); b.tabIndex = on ? 0 : -1; }
  }
  const firstStop = (v) => (v === "help" ? views.help.querySelector("[data-tab][aria-pressed=true]") : v === "time" ? views.time.querySelector("[data-scrub]") : null) || items()[0];
  function setView(v, focusFirst = true) {
    view = v; cancelConfirm();
    for (const k in views) views[k].hidden = k !== v;
    menuEl.dataset.mode = v; title.textContent = TITLES[v]; foot.innerHTML = FOOT[v];
    if (v === "help") setTab(host.device === "touch" || host.device === "gamepad" ? host.device : "keyboard");
    if (v === "time") tv.refresh();
    if (focusFirst) { const f = firstStop(v); f && focusEl(f); }
  }

  // ---- rain sound: ctx.audio.rainPresets [{id,label}], .rain (current id), .setRain(id); the row stays hidden if the audio module has no presets
  const presets = () => { const a = ctx.audio; return a && Array.isArray(a.rainPresets) && a.rainPresets.length ? a.rainPresets : null; };
  function refreshRain() {
    const p = presets(); rainRow.hidden = !p; if (!p) return;
    const i = p.findIndex((x) => x.id === ctx.audio.rain);
    rainOut.textContent = (p[i < 0 ? 0 : i].label || p[i < 0 ? 0 : i].id);
  }
  function stepRain(d) {
    const p = presets(); if (!p) return;
    let i = p.findIndex((x) => x.id === ctx.audio.rain); i = ((i < 0 ? 0 : i) + d + p.length) % p.length;
    try { ctx.audio.start && ctx.audio.start(); ctx.audio.setRain && ctx.audio.setRain(p[i].id); } catch (e) { console.error(e); }
    refreshRain();
  }
  // the "time and weather" row shows what the clock says now
  function refreshTimeRow() {
    const c = ctx.clock; timeRow.hidden = !c; if (!c) return;
    const k = c.timeString + c.phase + c.weather; if (k === sumKey) return; sumKey = k;
    timeSum.textContent = `${c.timeString} ${c.phaseLabel.toLowerCase()}, ${(c.WEATHERS.find((w) => w.id === c.weather) || { label: c.weather }).label.toLowerCase()}`;
  }
  function refresh() {
    const mu = !!(ctx.audio && ctx.audio.muted);
    swBtn.setAttribute("aria-checked", String(!mu)); sndLbl.textContent = mu ? "off" : "on"; swBtn.classList.toggle("off", mu);
    const q = (ctx.quality && ctx.quality.level) || "high";
    for (const b of wrap.querySelectorAll("[data-q]")) { const on = b.dataset.q === q; b.setAttribute("aria-checked", String(on)); b.tabIndex = on ? 0 : -1; }   // one tab stop per radio group
    refreshRain(); refreshTimeRow(); if (view === "time") tv.refresh();
  }

  // clicks that need menu-local behaviour (tabs, rain, reset confirmation); everything else goes through host.act via data-act
  wrap.addEventListener("click", (e) => {
    const t = e.target.closest("[data-tab]"); if (t) { setTab(t.dataset.tab); return; }
    const a = e.target.closest("[data-act]"); if (!a) return;
    const act = a.dataset.act;
    if (act === "reset") {
      if (!confirmT) { resetLbl.textContent = "sure? press again"; a.classList.add("confirm"); confirmT = setTimeout(cancelConfirm, 3200); e.stopPropagation(); }
      else cancelConfirm();
    } else if (act === "help" || act === "time") { setView(act); e.stopPropagation(); }
    else if (act === "back") { back(); e.stopPropagation(); }
    else if (act === "quality") { host.act("quality", a.dataset.q); refresh(); e.stopPropagation(); }
    else if (act === "mute") { host.act("mute"); refresh(); e.stopPropagation(); }
    else if (act === "rain-prev" || act === "rain-next") { stepRain(act === "rain-next" ? 1 : -1); e.stopPropagation(); }
  });

  /** escape / B: leave the controls or the time view first (focus lands on the row that opened it) */
  function back() {
    if (view === "main") return false;
    const from = view; setView("main", false);
    const f = views.main.querySelector(`[data-act=${from}]`) || items()[0]; f && focusEl(f);
    return true;
  }

  return {
    el: wrap, refresh,
    get isOpen() { return open; },
    get view() { return view; },
    open(v = "main") {
      if (open) { if (v !== view) setView(v); return; }
      open = true; refresh(); wrap.hidden = false; setView(v, false); void wrap.offsetWidth; wrap.classList.add("in");
      later(() => { if (open) { const f = firstStop(view); f && focusEl(f); } }, 30);
    },
    show(v) { if (open && v !== view) setView(v); },
    close() { if (!open) return; open = false; cancelConfirm(); wrap.classList.remove("in"); wrap.hidden = true; },
    back,
    /** per frame while open: keeps the time view and the summary row in step with the clock */
    update() { if (!open) return; if (view === "time") tv.update(); else if (view === "main") refreshTimeRow(); },
    /** PageUp / PageDown / Home / End on the focused scrubber; true if the key was used */
    key(e) { const a = document.activeElement; return !!(open && view === "time" && a && a.matches && a.matches("[role=slider]") && tv.key(e)); },
    nav(dir) {
      const cur = document.activeElement;
      if (!cur || !wrap.contains(cur)) { const f = firstStop(view); f && focusEl(f); return; }
      const horiz = dir === "left" || dir === "right";
      if (horiz && cur.matches("[role=slider]")) { tv.step(dir === "right" ? 1 : -1); return; }       // the scrubber: +-15 min per step
      const grp = cur.closest(GROUPS);
      if (grp) {
        if (grp.classList.contains("g-grid")) {                                                        // presets / weather: a 2D grid, focus only (Enter picks)
          const opts = [...grp.querySelectorAll("button:not([disabled])")], cols = +grp.dataset.cols || opts.length, i = opts.indexOf(cur);
          const j = dir === "left" ? i - 1 : dir === "right" ? i + 1 : dir === "down" ? i + cols : i - cols;
          if (j >= 0 && j < opts.length) { focusEl(opts[j]); return; }
          if (horiz) return;                                                                           // edge of the grid: stay; up / down past it leaves the grid
        } else if (horiz) {                                                                            // radio rows pick as you move
          if (grp.classList.contains("g-cyc")) { stepRain(dir === "right" ? 1 : -1); return; }
          const opts = [...grp.querySelectorAll("button")], k = opts.indexOf(cur) + (dir === "right" ? 1 : -1);
          if (k >= 0 && k < opts.length) { focusEl(opts[k]); opts[k].click(); }
          return;
        }
      }
      if (horiz) return;
      // up / down: every standalone control is a stop, a segmented / tab / cycle / grid group counts as one stop
      const stops = [], seen = new Set();
      for (const b of items()) {
        const g = b.closest(GROUPS);
        if (!g) { stops.push(b); continue; }
        if (seen.has(g)) continue; seen.add(g);
        stops.push(g.classList.contains("g-cyc") ? g.querySelector("[data-act=rain-next]") : g.querySelector("[aria-checked=true], [aria-pressed=true]") || b);
      }
      if (!stops.length) return;
      let i = stops.findIndex((b) => b === cur || (grp && b.closest(GROUPS) === grp));
      i = i < 0 ? 0 : (i + (dir === "down" ? 1 : -1) + stops.length) % stops.length;
      focusEl(stops[i]);
    },
    select() { const a = document.activeElement; if (a && wrap.contains(a) && !a.matches("[role=slider]")) a.click(); },
    dispose() { cancelConfirm(); tv.dispose(); wrap.remove(); },
  };
}

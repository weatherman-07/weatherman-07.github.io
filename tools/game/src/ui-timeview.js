// The "time and weather" view of the pause menu: a 24 h scrubber with a sun/moon thumb, the 8 time presets, play/pause for time,
// day length, and weather (Auto + the clock's weathers). Everything goes through the ctx.clock setters; the active choices are marked.
// Built lazily (the clock may not exist yet when the menu is created); navigation (arrows / d-pad) is driven by ui-menu.js.
import { h, ICON, clamp } from "./ui-kit.js";
import { skyCss, skyGradient, hhmm, wxIcon, wxLabel } from "./ui-clock.js";

const SPEEDS = [3, 6, 12, 24, 48];

export function createTimeView(ctx, host, view) {
  let built = false, key = "", dragging = -1;
  const clock = () => ctx.clock;
  let el = {};

  function build() {
    const c = clock(); if (!c || built) return;
    built = true;
    const presets = c.PRESETS.map((p) => `<button type="button" role="radio" aria-checked="false" tabindex="-1" data-preset="${p.id}"><i style="background:${skyCss(p.hour)}"></i><span>${p.label.toLowerCase()}</span><small>${hhmm(p.hour)}</small></button>`).join("");
    const wx = [{ id: "auto", label: "Auto" }].concat(c.WEATHERS).map((w) => `<button type="button" role="radio" aria-checked="false" tabindex="-1" data-wx="${w.id}"><span class="ic">${w.id === "auto" ? ICON.auto : wxIcon(w.id, false)}</span><span>${w.label.toLowerCase()}</span></button>`).join("");
    const speeds = SPEEDS.map((m) => `<button type="button" role="radio" aria-checked="false" tabindex="-1" data-cycle="${m}">${m}</button>`).join("");
    const ticks = [0, 3, 6, 9, 12, 15, 18, 21, 24].map((n) => `<span>${n}</span>`).join("");
    view.innerHTML =
      `<div class="g-tv-read"><div class="g-tv-clock"><b data-tv-time>00:00</b><span data-tv-phase></span></div>` +
      `<div class="g-tv-wx"><span class="ic" data-tv-wxi></span><span><span data-tv-wxl></span><small data-tv-auto></small></span></div></div>` +
      `<div class="g-mn-row"><span id="g-tv-flow">time</span><button type="button" class="g-sw" role="switch" aria-labelledby="g-tv-flow" aria-checked="true" data-act="time-mode"><b></b><span data-tv-mode>flowing</span></button></div>` +
      `<div class="g-scrub-wrap"><div class="g-scrub" role="slider" tabindex="0" aria-label="time of day" aria-valuemin="0" aria-valuemax="24" data-scrub>` +
      `<i class="g-scrub-track" style="background:${skyGradient()}"></i><i class="g-scrub-thumb" data-thumb><span class="s">${ICON.sun}</span><span class="m">${ICON.moon}</span></i></div>` +
      `<div class="g-scrub-ticks" aria-hidden="true">${ticks}</div></div>` +
      `<p class="g-mn-sub">jump to</p><div class="g-grid g-pre" role="radiogroup" aria-label="time of day" data-cols="4">${presets}</div>` +
      `<div class="g-mn-row"><span id="g-tv-speed">a day lasts</span><div class="g-seg" role="radiogroup" aria-labelledby="g-tv-speed">${speeds}</div><span class="g-unit">min</span></div>` +
      `<p class="g-mn-sub">weather</p><div class="g-grid g-wxg" role="radiogroup" aria-label="weather" data-cols="3">${wx}</div>` +
      `<button type="button" class="g-mn-it back" data-act="back">${ICON.back}<span>back</span><kbd data-for="keyboard">Esc</kbd></button>`;
    const q = (s) => view.querySelector(s);
    el = { time: q("[data-tv-time]"), phase: q("[data-tv-phase]"), wxi: q("[data-tv-wxi]"), wxl: q("[data-tv-wxl]"), auto: q("[data-tv-auto]"), mode: q("[data-tv-mode]"), sw: q("[data-act=time-mode]"), scrub: q("[data-scrub]"), thumb: q("[data-thumb]") };

    // clicks (presets, speed, weather, time switch)
    view.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b || !clock()) return;
      const c = clock();
      if (b.dataset.preset) c.setPreset(b.dataset.preset);
      else if (b.dataset.cycle) c.setCycleMinutes(+b.dataset.cycle);
      else if (b.dataset.wx) c.setWeather(b.dataset.wx);
      else if (b.dataset.act === "time-mode") c.setMode(c.mode === "cycle" ? "fixed" : "cycle");
      else return;
      e.stopPropagation(); refresh();
    });
    // the scrubber: drag anywhere on the track
    const fromPointer = (e) => { const r = el.scrub.getBoundingClientRect(); clock().setHour(Math.min(23.99, clamp((e.clientX - r.left) / Math.max(1, r.width), 0, 1) * 24)); refresh(); };
    el.scrub.addEventListener("pointerdown", (e) => {
      if (e.button > 0 || !clock()) return;
      dragging = e.pointerId; try { el.scrub.setPointerCapture(e.pointerId); } catch (_) {}
      try { el.scrub.focus({ preventScroll: true }); } catch (_) {}
      fromPointer(e); e.preventDefault(); e.stopPropagation();
    });
    el.scrub.addEventListener("pointermove", (e) => { if (e.pointerId === dragging) fromPointer(e); });
    const end = (e) => { if (e.pointerId === dragging) dragging = -1; };
    el.scrub.addEventListener("pointerup", end); el.scrub.addEventListener("pointercancel", end); el.scrub.addEventListener("lostpointercapture", end);
  }

  function refresh() {
    const c = clock(); if (!c) return;
    if (!built) build();
    if (!built) return;
    const night = c.night > 0.5, auto = c.weatherMode === "auto";
    el.time.textContent = c.timeString; el.phase.textContent = c.phaseLabel.toLowerCase();
    el.wxi.innerHTML = wxIcon(c.weather, night); el.wxl.textContent = wxLabel(c, c.weather); el.auto.textContent = auto ? "auto" : "set by you";
    el.thumb.style.left = (c.hour / 24 * 100).toFixed(2) + "%"; el.thumb.classList.toggle("is-night", night);
    el.scrub.setAttribute("aria-valuenow", c.hour.toFixed(2)); el.scrub.setAttribute("aria-valuetext", `${c.timeString}, ${c.phaseLabel}`);
    const flowing = c.mode === "cycle";
    el.sw.setAttribute("aria-checked", String(flowing)); el.sw.classList.toggle("off", !flowing); el.mode.textContent = flowing ? "flowing" : "frozen";
    const mark = (sel, on, roving = true) => {
      let first = null;
      for (const b of view.querySelectorAll(sel)) { const v = on(b); b.setAttribute("aria-checked", String(v)); b.classList.toggle("on", v); if (roving) b.tabIndex = v ? 0 : -1; if (!first) first = b; }
      if (roving && first && !view.querySelector(sel + ".on")) first.tabIndex = 0;
    };
    mark("[data-preset]", (b) => b.dataset.preset === c.phase);
    mark("[data-cycle]", (b) => +b.dataset.cycle === c.cycleMinutes);
    mark("[data-wx]", (b) => b.dataset.wx === c.weatherMode);
    for (const b of view.querySelectorAll("[data-wx]")) b.classList.toggle("now", auto && b.dataset.wx === c.weather);      // auto: dot on the weather that is happening now
    view.classList.toggle("frozen", !flowing);
  }

  return {
    refresh,
    /** called every frame while the view is open: only touches the DOM when something changed */
    update() {
      const c = clock(); if (!c) return;
      const k = c.timeString + c.phase + c.mode + c.cycleMinutes + c.weatherMode + c.weather + (c.night > 0.5 ? 1 : 0);
      if (k !== key || !built) { key = k; refresh(); }
    },
    /** arrow keys / d-pad on the focused scrubber: +-15 minutes per step (wraps around midnight) */
    step(sign) { const c = clock(); if (!c) return; c.setHour((((c.hour + sign * 0.25) % 24) + 24) % 24); refresh(); },
    /** PageUp/PageDown +-1 h, Home/End = start/end of the day; returns true if handled */
    key(e) {
      const c = clock(); if (!c) return false;
      if (e.key === "PageUp") c.setHour((c.hour + 1) % 24);
      else if (e.key === "PageDown") c.setHour((c.hour + 23) % 24);
      else if (e.key === "Home") c.setHour(0);
      else if (e.key === "End") c.setHour(23.99);
      else return false;
      refresh(); return true;
    },
    dispose() { view.innerHTML = ""; },
  };
}

// Shared helpers for the ui-*.js modules (owner: ui/input/camera agent): number helpers, a tiny DOM builder, inline SVG icons
// and the control-hint tables used by the title card and the pause menu.

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (cur, target, rate, dt) => target + (cur - target) * Math.exp(-rate * dt);   // frame-rate independent smoothing
export const pad = (n, w = 2) => String(Math.max(0, Math.floor(n))).padStart(w, "0");
const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ESC[c]);

/** h("div", "cls", "<inner html>") -> element */
export function h(tag, cls, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
}

/** m:ss (or h:mm:ss) from seconds */
export function clock(sec) {
  sec = Math.max(0, Math.floor(sec));
  const hh = Math.floor(sec / 3600), mm = Math.floor((sec % 3600) / 60), ss = sec % 60;
  return (hh ? hh + ":" + pad(mm) : String(mm)) + ":" + pad(ss);
}

// small seeded PRNG so generated art (rain tiles) is stable between runs
export function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }

// ---- icons: 24x24, stroked with currentColor (".fill" parts are solid)
const svg = (d, cls = "") => `<svg class="g-ic ${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${d}</svg>`;
export const ICON = {
  pause: svg('<path d="M8.5 5v14M15.5 5v14" stroke-width="3"/>'),
  sound: svg('<path class="fill" d="M3.5 9.5v5h3.6L12 18.5v-13L7.1 9.5z"/><path d="M15.4 9.2a4 4 0 0 1 0 5.6M18.2 6.4a8 8 0 0 1 0 11.2"/>'),
  mute: svg('<path class="fill" d="M3.5 9.5v5h3.6L12 18.5v-13L7.1 9.5z"/><path d="m16 9.6 5 4.8m0-4.8-5 4.8"/>'),
  close: svg('<path d="M6 6l12 12M18 6 6 18" stroke-width="2.6"/>'),
  bolt: svg('<path class="fill" d="M13.5 1 4 14h6l-1.5 9L20 9h-6.5z"/>'),
  ext: svg('<path d="M8 6h10v10M18 6 5.5 18.5" stroke-width="2.6"/>'),
  compass: svg('<circle cx="12" cy="12" r="9"/><path class="fill" d="m15.6 8.4-2.1 5.1-5.1 2.1 2.1-5.1z"/>'),
  coin: svg('<circle cx="12" cy="12" r="8.6"/><path d="M12 6.8 16 12l-4 5.2L8 12z"/>'),
  drift: svg('<path d="M3 18c6-1 9-4 10-9m0 0-4 1m4-1 1 4M21 20c-4-4-5-8-4-13"/>'),
  horn: svg('<path class="fill" d="M3 10v4h3l6 4V6L6 10z"/><path d="M16 8c2 2 2 6 0 8M19 5c4 4 4 10 0 14"/>'),
  reset: svg('<path d="M4 12a8 8 0 1 0 3-6.2M4 4v5h5"/>'),
  map: svg('<circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18" opacity=".45"/>'),
  back: svg('<path d="M10 6 4 12l6 6M4 12h16" stroke-width="2.6"/>'),
  chev: svg('<path d="m9 5 7 7-7 7" stroke-width="2.8"/>'),
  arrow: svg('<path d="M4 12h16m-6-6 6 6-6 6" stroke-width="2.6"/>'),
  sun: svg('<circle cx="12" cy="12" r="4.3"/><path d="M12 2.6v2.6M12 18.8v2.6M2.6 12h2.6M18.8 12h2.6M5.4 5.4l1.9 1.9M16.7 16.7l1.9 1.9M18.6 5.4l-1.9 1.9M7.3 16.7l-1.9 1.9"/>'),
  moon: svg('<path class="fill" d="M20.2 14.6A8.6 8.6 0 1 1 9.4 3.8a6.9 6.9 0 0 0 10.8 10.8z"/>'),
  cloudy: svg('<path d="M7 18.5h10a4 4 0 0 0 .5-7.97A5.6 5.6 0 0 0 6.9 9a4.8 4.8 0 0 0 .1 9.5z"/>'),
  drizzle: svg('<path d="M7 14h10a3.7 3.7 0 0 0 .5-7.4A5.2 5.2 0 0 0 7 5.4 4.3 4.3 0 0 0 7 14z"/><path d="M8.6 17.2 7.6 20M12.6 17.2l-1 2.8M16.6 17.2l-1 2.8"/>'),
  storm: svg('<path d="M7 14h10a3.7 3.7 0 0 0 .5-7.4A5.2 5.2 0 0 0 7 5.4 4.3 4.3 0 0 0 7 14z"/><path class="fill" d="m12.9 12.6-3.3 5.2h2.8l-1 4.3 3.7-5.5h-2.7z"/>'),
  fog: svg('<path d="M7 11h10a3.7 3.7 0 0 0 .5-7.4A5.2 5.2 0 0 0 7 2.4 4.3 4.3 0 0 0 7 11z"/><path d="M3.6 15h16.8M6 18.6h12M9 22h6"/>'),
  auto: svg('<path d="M4.2 12a7.8 7.8 0 0 1 13.4-5.4M19.8 12a7.8 7.8 0 0 1-13.4 5.4M17.8 2.8v4h-4M6.2 21.2v-4h4"/>'),
  clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 6.6V12l3.7 2.3"/>'),
  play: svg('<path class="fill" d="M7.4 4.6v14.8l12-7.4z"/>'),
  flag: svg('<path d="M6 21V4M6 5h11l-2.5 4L17 13H6" stroke-width="2.4"/>'),
  jump: svg('<path d="M12 15V3m0 0L7 8m5-5 5 5M5 21h14"/>'),
  run: svg('<path d="M5 5l7 7-7 7M13 5l7 7-7 7"/>'),
  ride: svg('<path d="M3 16v-5l3-6h9c3 1 6 5 6 8v3h-2m-4 0H9m-4 0H3M6 11h12"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>'),
  talk: svg('<path d="M4 5h16v11H11l-5 4v-4H4z"/>'),
};

// ---- control hints. `k` = keycap html, rows are [keys, label]
const cap = (s, cls = "") => `<kbd${cls ? ` class="${cls}"` : ""}>${esc(s)}</kbd>`;
const caps = (...a) => a.map((s) => cap(s)).join("");
const pad_ = (s, c) => cap(s, "pad " + c);
const chip = (name) => `<kbd class="pad tb" aria-label="${name} button">${ICON[name]}</kbd>`;   // round icon chip that mirrors a touch button
export const CONTROLS = {                      // the title card shows the first 8 rows (5 on small screens)
  keyboard: [
    [caps("W", "A", "S", "D") + '<span class="or">or</span>' + caps("\u2191", "\u2190", "\u2193", "\u2192"), "walk or drive"],
    [cap("E"), "hop in / out of the rickshaw"],
    [cap("Q"), "talk and use"],
    [cap("Shift"), "run (boost in the rickshaw)"],
    [cap("Space"), "jump (drift in the rickshaw)"],
    [cap("J"), "journal"],
    [cap("H"), "wave (horn in the rickshaw)"],
    [cap("R"), "respawn"],
    [caps("T", "G"), "time, weather"],
    [cap("hold F"), "fast-forward time"],
    [caps("C", "M"), "compass, sound"],
    [cap("Esc"), "menu"],
    [cap("drag") + '<span class="or">&amp;</span>' + cap("wheel"), "look and zoom"],
  ],
  gamepad: [
    [cap("L stick"), "walk (all the way: run) or steer"],
    [pad_("Y", "y"), "hop in / out of the rickshaw"],
    [pad_("X", "x"), "talk and use (horn in the rickshaw)"],
    [pad_("B", "b"), "run (boost in the rickshaw)"],
    [pad_("A", "a"), "jump (drift in the rickshaw)"],
    [cap("RT") + cap("LT"), "gas / brake"],
    [cap("Select"), "journal on foot, compass driving"],
    [cap("R stick"), "look (click: respawn)"],
    [cap("L3"), "wave"],
    [cap("Start"), "menu (time and weather in there)"],
  ],
  touch: [
    [cap("left thumb"), "walk (to the rim: run) or drive"],
    [chip("ride"), "hop in / out"],
    [chip("talk"), "talk and use"],
    [chip("run") + chip("bolt"), "run / boost"],
    [chip("jump") + chip("drift"), "jump / drift"],
    [chip("horn"), "honk"],
    [chip("reset") + cap("hold"), "respawn"],
    [chip("clock"), "time and weather"],
    [cap("drag"), "look around"],
    [cap("pinch"), "zoom"],
  ],
};
/** compact list of `<li>` for a device */
export function controlsList(device, max = 99) {
  return (CONTROLS[device] || CONTROLS.keyboard).slice(0, max).map(([k, l]) => `<li><span class="k">${k}</span><span class="l">${esc(l)}</span></li>`).join("");
}
/** the "start" prompt per device */
export const START_TEXT = { keyboard: "press any key to start", gamepad: "press any button to start", touch: "tap to start" };

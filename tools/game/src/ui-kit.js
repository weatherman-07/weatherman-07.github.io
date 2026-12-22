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
  flag: svg('<path d="M6 21V4M6 5h11l-2.5 4L17 13H6" stroke-width="2.4"/>'),
};

// ---- control hints. `k` = keycap html, rows are [keys, label]
const cap = (s, cls = "") => `<kbd${cls ? ` class="${cls}"` : ""}>${esc(s)}</kbd>`;
const caps = (...a) => a.map((s) => cap(s)).join("");
const pad_ = (s, c) => cap(s, "pad " + c);
const chip = (name) => `<kbd class="pad tb" aria-label="${name} button">${ICON[name]}</kbd>`;   // round icon chip that mirrors a touch button
export const CONTROLS = {
  keyboard: [
    [caps("W", "A", "S", "D") + '<span class="or">or</span>' + caps("↑", "←", "↓", "→"), "drive"],
    [cap("Space"), "drift"],
    [cap("Shift"), "boost"],
    [cap("H"), "horn"],
    [cap("R"), "respawn"],
    [cap("C"), "compass"],
    [cap("M"), "sound"],
    [cap("Esc"), "menu"],
    [cap("drag") + '<span class="or">&amp;</span>' + cap("wheel"), "look and zoom"],
  ],
  gamepad: [
    [cap("L stick"), "steer"],
    [cap("RT") + cap("LT"), "gas / brake"],
    [pad_("A", "a"), "drift"],
    [pad_("B", "b"), "boost"],
    [pad_("X", "x"), "horn"],
    [pad_("Y", "y"), "respawn"],
    [cap("R stick"), "look"],
    [cap("Select"), "compass"],
    [cap("Start"), "menu"],
  ],
  touch: [
    [cap("left thumb"), "steer and drive"],
    [chip("bolt"), "boost"],
    [chip("drift"), "drift"],
    [chip("horn"), "honk"],
    [chip("reset") + cap("hold"), "respawn"],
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

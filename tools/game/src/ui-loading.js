// Loading screen: parallax rain (CSS layers, so it keeps moving while the main thread is busy building the world),
// a flickering diya, a progress bar that eases toward whatever setLoading() reports, rotating tips, and a yellow
// slash wipe when it is time to reveal the scene.
import { h, rng, clamp } from "./ui-kit.js";

const TIPS = [
  "honk at the cow",
  "hit the bell",
  "all the writeups are somewhere out there",
  "every pillar of light is a writeup",
  "drive through the glow to read one",
  "the clay pots shatter",
  "lamps light up when you drive past them",
  "the storm ends when you have found them all",
  "ramps are for jumping",
  "stuck? respawn from the menu",
  "drift around the corners",
  "collect the gold, it all counts",
];

// one seamless 256px tile of slanted rain streaks (they fall 1 tile left / 4 tiles down per loop, so the tile wraps cleanly)
function rainTile(seed, count, lenMin, lenMax, width, alpha, color) {
  const r = rng(seed), T = 256, dx = -0.2425, dy = 0.9701;
  let s = "";
  const line = (x1, y1, x2, y2, a, w) => { s += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke-opacity="${a.toFixed(2)}" stroke-width="${w.toFixed(2)}"/>`; };
  for (let i = 0; i < count; i++) {
    const x = r() * T, y = r() * T, len = lenMin + r() * (lenMax - lenMin), a = alpha * (0.45 + r() * 0.55), w = width * (0.75 + r() * 0.5);
    const x2 = x + dx * len, y2 = y + dy * len;
    for (const ox of [0, T, -T]) for (const oy of [0, T, -T]) {          // wrap copies only where the streak leaves the tile
      const ax = x + ox, ay = y + oy, bx = x2 + ox, by = y2 + oy;
      if (Math.max(ax, bx) < 0 || Math.min(ax, bx) > T || Math.max(ay, by) < 0 || Math.min(ay, by) > T) continue;
      line(ax, ay, bx, by, a, w);
    }
  }
  const doc = `<svg xmlns="http://www.w3.org/2000/svg" width="${T}" height="${T}"><g stroke="${color}" stroke-linecap="round">${s}</g></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(doc)}")`;
}

// the diya: round clay lamp, painted dots, wick and a layered flame (animated in CSS)
const DIYA = `<svg viewBox="0 0 160 130" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="gd-clay" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d4733a"/><stop offset=".55" stop-color="#a8451f"/><stop offset="1" stop-color="#5c230f"/></linearGradient>
    <radialGradient id="gd-fl" cx=".5" cy=".78" r=".75"><stop offset="0" stop-color="#fffbe0"/><stop offset=".28" stop-color="#ffe566"/><stop offset=".62" stop-color="#ff9a1f"/><stop offset="1" stop-color="#e2461a" stop-opacity="0"/></radialGradient>
    <radialGradient id="gd-in" cx=".5" cy=".7" r=".7"><stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#fff1a8"/><stop offset="1" stop-color="#ffd60a" stop-opacity="0"/></radialGradient>
  </defs>
  <path d="M14 70c3 34 34 50 66 50s63-16 66-50z" fill="url(#gd-clay)"/>
  <path d="M30 84c10 18 28 26 50 26s40-8 50-26" fill="none" stroke="#ffe3b0" stroke-opacity=".28" stroke-width="2" stroke-dasharray="1 7" stroke-linecap="round"/>
  <ellipse cx="80" cy="70" rx="66" ry="14" fill="#e08240"/>
  <ellipse cx="80" cy="71" rx="57" ry="10" fill="#2b1107"/>
  <ellipse cx="80" cy="72" rx="44" ry="6" fill="#ffb347" opacity=".3"/>
  <rect x="77.6" y="56" width="4.8" height="16" rx="2" fill="#2a1a10"/>
  <g class="g-flame f1"><path d="M80 4c14 20 23 36 17 52-3 8-11 11-17 11s-14-3-17-11C57 40 66 24 80 4z" fill="url(#gd-fl)"/></g>
  <g class="g-flame f2"><path d="M80 28c7 11 11 20 8 29-2 5-5 7-8 7s-6-2-8-7c-3-9 1-18 8-29z" fill="url(#gd-in)"/></g>
</svg>`;

export function createLoading(ctx, host) {
  const { root, later } = host;
  const el = h("div", "g-loading");
  el.setAttribute("role", "status");
  el.style.setProperty("--rain-far", rainTile(11, 70, 9, 18, 0.9, 0.34, "#8fa6d6"));
  el.style.setProperty("--rain-mid", rainTile(23, 46, 20, 36, 1.2, 0.42, "#a9bce6"));
  el.style.setProperty("--rain-near", rainTile(37, 20, 46, 86, 1.7, 0.5, "#cfdcf5"));
  const r = rng(5);
  let ripples = "";
  for (let i = 0; i < 11; i++) ripples += `<s style="left:${(4 + r() * 92).toFixed(1)}%;bottom:${(2 + r() * 13).toFixed(1)}%;animation-delay:${(r() * 2.4).toFixed(2)}s;--w:${(30 + r() * 46).toFixed(0)}px"></s>`;
  el.innerHTML =
    `<div class="g-rain" aria-hidden="true"><i class="far"></i><i class="mid"></i><i class="near"></i><span class="g-ripples">${ripples}</span></div>` +
    `<div class="g-ld-brand" aria-hidden="true"><svg viewBox="0 0 32 32"><path d="M5 26C7 12 17 5 28 6 19 9 11 15 5 26Z"/></svg><span>weatherman07</span></div>` +
    `<div class="g-ld-center"><div class="g-diya" aria-hidden="true"><i class="g-halo"></i><i class="g-halo2"></i>${DIYA}</div>` +
    `<p class="g-ld-text"><span data-t>waking the storm</span><i class="g-caret" aria-hidden="true"></i></p>` +
    `<div class="g-ld-bar" role="progressbar" aria-label="loading" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span class="trk"><i></i></span><b>0<small>%</small></b></div></div>` +
    `<p class="g-ld-tip"><span>tip</span><em data-tip></em></p>` +
    `<button type="button" class="g-btn g-hit g-ld-exit" data-act="exit"><kbd>esc</kbd><span class="long">back to the blog</span><span class="short">exit</span></button>` +
    `<i class="g-wipe" aria-hidden="true"></i>`;
  root.appendChild(el);

  const fill = el.querySelector(".trk i"), pct = el.querySelector(".g-ld-bar b"), bar = el.querySelector(".g-ld-bar"), txt = el.querySelector("[data-t]"), tipEl = el.querySelector("[data-tip]");
  let target = 0.03, shown = 0, last = performance.now(), raf = 0, alive = true, finishing = false, tipI = Math.floor(Math.random() * TIPS.length), tipT = 0, lastPct = -1;
  tipEl.textContent = TIPS[tipI];

  const tick = (now) => {
    if (!alive) return;
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    shown += (target - shown) * (1 - Math.exp(-(finishing ? 9 : 4.2) * dt));
    if (target - shown < 0.0005) shown = target;
    fill.style.transform = `scaleX(${shown.toFixed(4)})`;
    const p = Math.round(shown * 100);
    if (p !== lastPct) { lastPct = p; pct.firstChild.nodeValue = p; bar.setAttribute("aria-valuenow", p); }
    tipT += dt;
    if (tipT > 3.4) { tipT = 0; tipEl.classList.add("out"); later(() => { tipI = (tipI + 1) % TIPS.length; tipEl.textContent = TIPS[tipI]; tipEl.classList.remove("out"); }, 320); }
  };
  raf = requestAnimationFrame(tick);

  return {
    el,
    set(p, text) {
      if (finishing) return;
      target = Math.max(target, clamp(p, 0, 1));
      if (text && txt.textContent !== text) { txt.textContent = text; txt.classList.remove("bump"); void txt.offsetWidth; txt.classList.add("bump"); }
    },
    /** fill the bar, then wipe it away; `reveal` runs when the slash covers the screen, `done` when it is gone */
    finish(reveal, done) {
      if (finishing) return; finishing = true; target = 1;
      txt.textContent = "ready";
      const t0 = performance.now();
      const go = () => {
        if (!alive) return;
        if (shown < 0.995 && performance.now() - t0 < 900) return void later(go, 60);
        el.classList.add("go");
        later(() => { el.classList.add("cover"); reveal && reveal(); }, ctx.calm ? 10 : 430);
        later(() => { el.hidden = true; done && done(); }, ctx.calm ? 350 : 1050);
      };
      later(go, 260);
    },
    dispose() { alive = false; cancelAnimationFrame(raf); el.remove(); },
  };
}

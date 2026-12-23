// Time of day + weather in the UI: the HUD clock widget (digital time, phase, a sun/moon dial, weather icon) and the shared bits the
// pause menu's "time and weather" view needs (sky colours per hour, weather icons, hour formatting). Reads ctx.clock, never owns it.
import { h, ICON, clamp, pad } from "./ui-kit.js";

// sky colour by hour (rgb): colours the dial, the scrubber track and the preset swatches
const SKY = [[0, [10, 16, 36]], [4.4, [22, 24, 60]], [5.4, [110, 66, 108]], [6.2, [240, 140, 96]], [7.4, [150, 200, 238]], [10, [96, 172, 240]], [12.5, [60, 146, 236]],
  [15.5, [108, 172, 238]], [17.2, [240, 178, 98]], [18.2, [226, 98, 60]], [19.2, [104, 48, 100]], [20.6, [28, 26, 66]], [22, [13, 20, 48]], [24, [10, 16, 36]]];
export function skyRGB(hour) {
  const t = ((hour % 24) + 24) % 24;
  let i = 1; while (i < SKY.length - 1 && SKY[i][0] < t) i++;
  const a = SKY[i - 1], b = SKY[i], k = clamp((t - a[0]) / (b[0] - a[0] || 1), 0, 1);
  return [a[1][0] + (b[1][0] - a[1][0]) * k, a[1][1] + (b[1][1] - a[1][1]) * k, a[1][2] + (b[1][2] - a[1][2]) * k];
}
export const skyCss = (hour) => { const c = skyRGB(hour); return `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`; };
export const skyGradient = () => "linear-gradient(90deg," + SKY.map(([hr, c]) => `rgb(${c[0]},${c[1]},${c[2]}) ${(hr / 24 * 100).toFixed(1)}%`).join(",") + ")";
export const hhmm = (hour) => { const t = ((hour % 24) + 24) % 24, hh = Math.floor(t), mm = Math.floor((t - hh) * 60); return pad(hh) + ":" + pad(mm); };

/** icon for a weather id (a clear night shows the moon) */
export const wxIcon = (id, night) => (id === "clear" ? (night ? ICON.moon : ICON.sun) : ICON[id === "cloudy" ? "cloudy" : id] || ICON.cloudy);
export const wxLabel = (clock, id) => { const w = clock && clock.WEATHERS && clock.WEATHERS.find((x) => x.id === id); return (w ? w.label : String(id || "")).toLowerCase(); };

// ---------------------------------------------------------------- the dial: a disc that is sky above the horizon and ground below,
// with the sun and the moon on opposite ends of a diameter that turns once per day (noon at the top, 18:00 on the right)
const rays = (cx, cy, r0, r1) => { let d = ""; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, c = Math.cos(a), s = Math.sin(a); d += `M${(cx + c * r0).toFixed(1)} ${(cy + s * r0).toFixed(1)}L${(cx + c * r1).toFixed(1)} ${(cy + s * r1).toFixed(1)}`; } return d; };
const DIAL =
  `<svg class="g-cl-dial" viewBox="0 0 44 44" aria-hidden="true" focusable="false"><defs><clipPath id="g-cl-clip"><circle cx="22" cy="22" r="20"/></clipPath></defs>` +
  `<g clip-path="url(#g-cl-clip)"><rect class="sky" x="0" y="0" width="44" height="22"/><rect class="gnd" x="0" y="22" width="44" height="22"/>` +
  `<g class="orbit"><g class="sun"><circle cx="22" cy="8" r="3.5"/><path d="${rays(22, 8, 5.2, 7)}"/></g>` +
  `<g class="moon"><path d="M20.2 14.6A8.6 8.6 0 1 1 9.4 3.8a6.9 6.9 0 0 0 10.8 10.8z" transform="translate(22 36) scale(.4) translate(-12 -12)"/></g></g></g>` +
  `<line class="hz" x1="2" y1="22" x2="42" y2="22"/><circle class="ring" cx="22" cy="22" r="20"/></svg>`;

export function createClockWidget(ctx, host) {
  const el = h("button", "g-clock g-hit");
  el.type = "button"; el.dataset.act = "time"; el.title = "time of day and weather (T and G cycle them)";
  el.innerHTML = DIAL +
    `<span class="g-cl-main"><b class="g-cl-time"><i data-hh>00</i><u>:</u><i data-mm>00</i></b><span class="g-cl-phase" data-phase></span></span>` +
    `<span class="g-cl-wx"><span class="g-cl-wxi" data-wxi></span><small data-wxl></small></span>`;
  el.hidden = !ctx.clock;
  const q = (s) => el.querySelector(s);
  const hh = q("[data-hh]"), mm = q("[data-mm]"), phaseEl = q("[data-phase]"), wxi = q("[data-wxi]"), wxl = q("[data-wxl]");
  const orbit = q(".orbit"), moon = q(".moon"), sun = q(".sun");
  let lastT = "", lastP = "", lastW = "", lastA = 1e9, acc = 1, aria = 0, flags = "";

  return {
    el,
    update(dt) {
      const c = ctx.clock; if (!c) return;
      if (c.timeString !== lastT) { lastT = c.timeString; hh.textContent = lastT.slice(0, 2); mm.textContent = lastT.slice(3, 5); }
      if (c.phaseLabel !== lastP) { lastP = c.phaseLabel; phaseEl.textContent = lastP; }
      const night = c.night > 0.5, wk = c.weather + (c.weather === "clear" && night ? "-n" : "");
      if (wk !== lastW) { lastW = wk; wxi.innerHTML = wxIcon(c.weather, night); wxi.dataset.w = c.weather; wxl.textContent = wxLabel(c, c.weather); }
      const a = (c.hour - 12) * 15;                                                    // noon = 0 deg (top), clockwise
      if (Math.abs(a - lastA) > 0.04) { lastA = a; orbit.setAttribute("transform", `rotate(${a.toFixed(2)} 22 22)`); moon.setAttribute("transform", `rotate(${(-a).toFixed(2)} 22 36)`); }
      acc += dt;
      if (acc < 0.2) return; acc = 0;                                                  // the rest changes slowly: 5 Hz
      el.style.setProperty("--sky", skyCss(c.hour));
      const f = (c.mode === "fixed" ? "f" : "c") + (c.lapsing ? "l" : "") + (c.sunElev > -0.04 ? "s" : "") + (c.sunElev < 0.04 ? "m" : "");
      if (f !== flags) {
        flags = f; el.classList.toggle("fixed", c.mode === "fixed"); el.classList.toggle("lapse", !!c.lapsing);
        sun.style.opacity = c.sunElev > -0.04 ? "1" : ".3"; moon.style.opacity = c.sunElev < 0.04 ? "1" : ".3";
      }
      if ((aria += 0.2) > 1) { aria = 0; el.setAttribute("aria-label", `time ${c.timeString}, ${c.phaseLabel}, weather ${wxLabel(c, c.weather)}. open time and weather settings`); }
    },
    dispose() { el.remove(); },
  };
}

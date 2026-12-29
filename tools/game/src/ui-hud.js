// In-game HUD: speedometer (arc gauge, spring needle, boost bar), writeup tracker + pips, collectibles counter,
// compass to the nearest unvisited writeup, mini-map host, sound/menu buttons and the speed-line overlay.
// On foot (ctx.player.state.mode "foot") the speedometer is hidden, "where am I" follows ctx.focus and a tag over the rickshaw says how to board.
import * as THREE from "three";
import { h, clamp, damp, pad, ICON } from "./ui-kit.js";
import { createMinimap } from "./ui-map.js";
import { createClockWidget } from "./ui-clock.js";

const TAU = Math.PI * 2, DEG = 180 / Math.PI;
const wrap = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const CX = 120, CY = 108, GR = 92, MAXV = 120, A0 = 135, SWEEP = 270;          // gauge geometry (km/h range 0..MAXV)
const pt = (r, deg) => [CX + r * Math.cos(deg * Math.PI / 180), CY + r * Math.sin(deg * Math.PI / 180)];
const arc = (r, d0, d1) => { const a = pt(r, d0), b = pt(r, d1); return `M${a[0].toFixed(2)} ${a[1].toFixed(2)}A${r} ${r} 0 ${d1 - d0 > 180 ? 1 : 0} 1 ${b[0].toFixed(2)} ${b[1].toFixed(2)}`; };

function gaugeSVG() {
  let ticks = "";
  for (let v = 0; v <= MAXV; v += 10) {
    const major = v % 20 === 0, a = A0 + SWEEP * v / MAXV, p0 = pt(GR - 9, a), p1 = pt(GR - (major ? 23 : 16), a);
    ticks += `<line class="${major ? "mj" : "mn"}${v >= 90 ? " rz" : ""}" x1="${p0[0].toFixed(1)}" y1="${p0[1].toFixed(1)}" x2="${p1[0].toFixed(1)}" y2="${p1[1].toFixed(1)}"/>`;
  }
  return `<svg class="g-gauge" viewBox="0 0 240 214" focusable="false">` +
    `<defs><linearGradient id="g-gg" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#ffd60a"/><stop offset=".62" stop-color="#ffd60a"/><stop offset="1" stop-color="#ff8a1f"/></linearGradient></defs>` +
    `<circle class="plate" cx="${CX}" cy="${CY}" r="${GR + 13}"/>` +
    `<path class="trk" d="${arc(GR, A0, A0 + SWEEP)}"/>` +
    `<path class="red" d="${arc(GR, A0 + SWEEP * 90 / MAXV, A0 + SWEEP)}"/>` +
    `<g class="ticks">${ticks}</g>` +
    `<path class="fill" d="${arc(GR, A0, A0 + SWEEP)}" pathLength="100" stroke-dasharray="0 100"/>` +
    `<g class="needle" transform="translate(${CX} ${CY}) rotate(${A0})"><path d="M${GR - 19} -3.4 L${GR + 7.5} -5.4 L${GR + 7.5} 5.4 L${GR - 19} 3.4 Z"/></g></svg>`;
}

export function createHud(ctx, host) {
  const { root, later } = host;
  const el = h("div", "g-hud");
  const total = () => (ctx.zones && ctx.zones.length) || ctx.progress.total || 0;
  el.innerHTML =
    `<div class="g-tl">` +
    `<button type="button" class="g-tracker g-hit" data-act="compass" aria-pressed="false" title="writeups found. click to toggle the compass">` +
    `<span class="g-tr-top"><span class="g-lbl">writeups</span><kbd data-for="keyboard">C</kbd><kbd data-for="gamepad" class="pad">Sel</kbd></span>` +
    `<span class="g-tr-num"><b data-count>0</b><i><em>/</em><span data-total>0</span></i></span>` +
    `<span class="g-pips" data-pips aria-hidden="true"></span></button>` +
    `<div class="g-coins" data-coins-wrap hidden>${ICON.coin}<b data-coins>0</b><i><em>/</em><span data-coins-total>0</span></i></div>` +
    `<div class="g-compass" data-compass hidden aria-hidden="true"><span class="g-cp-dial"><svg class="g-cp-arrow" viewBox="0 0 40 40"><path d="M20 3 32 34 20 27 8 34z"/></svg></span>` +
    `<span class="g-cp-txt"><span class="g-cp-d"><b data-dist>0</b><small>m</small></span><span class="g-cp-n" data-cp-name></span></span></div>` +
    `</div>` +
    `<div class="g-tr"><div class="g-btns">` +
    `<button type="button" class="g-ibtn g-hit" data-act="mute" aria-pressed="false" aria-label="sound" title="sound on / off"><span class="on">${ICON.sound}</span><span class="off">${ICON.mute}</span></button>` +
    `<button type="button" class="g-ibtn g-hit" data-act="menu" aria-label="pause menu" title="pause menu">${ICON.pause}</button></div>` +
    `<button type="button" class="g-map g-hit" data-act="map" title="mini-map: click to switch between nearby and the whole island" aria-label="mini-map. activate to switch between nearby and the whole island"><canvas></canvas><i class="g-map-ring" aria-hidden="true"></i></button></div>` +
    `<div class="g-speedo" aria-hidden="true">${gaugeSVG()}` +
    `<div class="g-sp-read"><span class="g-sp-num"><i class="z">0</i><i class="z">0</i><i>0</i></span><span class="g-sp-unit">km/h</span></div>` +
    `<div class="g-boost"><span class="g-lbl">${ICON.bolt}boost</span><span class="g-segs"><i></i></span></div>` +
    `<div class="g-chips"><span data-chip="drift">drift</span><span data-chip="air">air</span><span data-chip="wet">wet</span></div></div>`;
  root.appendChild(el);
  const rideTag = h("div", "g-ride");                        // "[E] hop in", floating over the parked rickshaw
  rideTag.setAttribute("aria-hidden", "true");
  rideTag.innerHTML = `<kbd data-for="keyboard">E</kbd><kbd data-for="gamepad" class="pad y">Y</kbd><span>hop in</span>`;
  el.appendChild(rideTag);
  const tagPos = new THREE.Vector3();
  let tagOn = false, lastMode = "";
  function rideHint(foot) {
    let on = false;
    const car = ctx.vehicle && ctx.vehicle.state, p = foot && ctx.focus && ctx.focus.position, cam = ctx.camera;
    if (car && p && cam && !ctx.paused && !(ctx.dialogue && ctx.dialogue.active) && !(ctx.questUI && ctx.questUI.open) && Math.hypot(car.position.x - p.x, car.position.z - p.z) < 5.5) {
      tagPos.set(car.position.x, car.position.y + 1.55, car.position.z).project(cam);
      if (tagPos.z < 1 && Math.abs(tagPos.x) < 0.95 && Math.abs(tagPos.y) < 0.95) {
        on = true;
        rideTag.style.transform = `translate(${((tagPos.x + 1) * 50).toFixed(2)}vw, ${((1 - tagPos.y) * 50).toFixed(2)}vh) translate(-50%, -100%)`;
      }
    }
    if (on !== tagOn) { tagOn = on; rideTag.classList.toggle("on", on); }
  }
  const $ = (s) => el.querySelector(s);
  const tracker = $(".g-tracker"), count = $("[data-count]"), totalEl = $("[data-total]"), pipsEl = $("[data-pips]");
  const coinsWrap = $("[data-coins-wrap]"), coinsEl = $("[data-coins]"), coinsTotal = $("[data-coins-total]");
  const compass = $("[data-compass]"), arrow = $(".g-cp-arrow"), distEl = $("[data-dist]"), cpName = $("[data-cp-name]");
  const muteBtn = $("[data-act=mute]"), speedo = $(".g-speedo"), needle = $(".needle"), fillArc = $(".g-gauge .fill");
  const digits = [...speedo.querySelectorAll(".g-sp-num i")], segs = $(".g-segs i"), boostBox = $(".g-boost");
  const chips = {}; for (const c of speedo.querySelectorAll("[data-chip]")) chips[c.dataset.chip] = c;
  const mapBtn = $(".g-map"), map = createMinimap(ctx, host, mapBtn.querySelector("canvas"));
  const fx = root.querySelector(".g-speedfx");
  const clockW = createClockWidget(ctx, host); $(".g-tr").appendChild(clockW.el);       // time of day + weather plate under the map

  // ---- state
  let needleV = 0, needleA = 0, shown = 0, boostShown = 1, lastDigits = "", lastBoostPct = -1, lastFill = -1;
  let compassOn = false, goal = null, goalT = 0, arrowA = 0, lastCount = -1, lastTotal = -1, lastPips = "", lastCoins = "", slow = 0, flipT = 0, flipHinted = -99;
  let wasBoost = false, emptyT = 0, fxOp = 0, lastFx = "", lastDist = -1, lastBoostEl = null;
  try { compassOn = localStorage.getItem("weather-compass") === "1"; } catch (e) {}

  const buildPips = () => {
    const n = total(); pipsEl.innerHTML = "";
    for (let i = 0; i < n; i++) pipsEl.appendChild(h("s"));
    totalEl.textContent = n; tracker.hidden = n === 0; lastTotal = n; lastPips = "";
  };
  const trackerLabel = () => `writeups found: ${ctx.progress.count} of ${total()}. activate to ${compassOn ? "hide" : "show"} the compass`;
  const setCompass = (on, toast) => {
    compassOn = on; try { localStorage.setItem("weather-compass", on ? "1" : "0"); } catch (e) {}
    tracker.setAttribute("aria-pressed", on ? "true" : "false"); tracker.setAttribute("aria-label", trackerLabel());
    compass.hidden = !on; el.classList.toggle("compass-on", on);
    if (toast) host.toast(on ? "compass on" : "compass off", 1600, "toggle");
  };
  setCompass(compassOn, false);
  buildPips();

  const camYaw = () => {
    const q = ctx.camera && ctx.camera.quaternion; if (!q) return 0;
    return Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y));      // = atan2(-fx, -fz) for forward (fx, fz)
  };

  function pickGoal(p) {
    let best = null, bd = 1e12;
    for (const z of ctx.zones || []) { if (ctx.progress.has(z.index)) continue; const d = (z.x - p.x) ** 2 + (z.z - p.z) ** 2; if (d < bd) { bd = d; best = z; } }
    goal = best;
  }

  function slowTick(s) {
    const n = total();
    if (n !== lastTotal) buildPips();
    const c = ctx.progress.count;
    if (c !== lastCount || lastPips === "") {
      const pips = pipsEl.children; let key = "";
      for (let i = 0; i < pips.length; i++) { const on = ctx.progress.has(i); key += on ? 1 : 0; pips[i].classList.toggle("on", on); }
      if (lastCount >= 0 && c > lastCount) { const last = [...ctx.progress.visited].pop(); const pip = pips[last]; if (pip) { pip.classList.remove("pop"); void pip.offsetWidth; pip.classList.add("pop"); } tracker.classList.remove("is-new"); void tracker.offsetWidth; tracker.classList.add("is-new"); }
      lastPips = key + "|";
      count.textContent = c; lastCount = c;
      tracker.setAttribute("aria-label", trackerLabel());
      el.classList.toggle("all", n > 0 && c >= n);
    }
    pickGoal((ctx.focus || s).position);
    const st = ctx.interactions && ctx.interactions.stats;
    if (st && st.total > 0) {
      coinsWrap.hidden = false;
      const key = st.collected + "/" + st.total;
      if (key !== lastCoins) { if (lastCoins) { coinsWrap.classList.remove("pop"); void coinsWrap.offsetWidth; coinsWrap.classList.add("pop"); } lastCoins = key; coinsEl.textContent = st.collected; coinsTotal.textContent = st.total; }
    }
    const mu = !!(ctx.audio && ctx.audio.muted);
    if (muteBtn.getAttribute("aria-pressed") !== String(mu)) refreshMute();
    // chips
    const air = !s.grounded && !s.inWater;
    chips.drift.classList.toggle("on", !!s.drifting); chips.air.classList.toggle("on", air); chips.wet.classList.toggle("on", !!s.inWater);
  }
  function refreshMute() {
    const mu = !!(ctx.audio && ctx.audio.muted);
    muteBtn.setAttribute("aria-pressed", String(mu)); muteBtn.setAttribute("aria-label", mu ? "sound is off, activate to turn it on" : "sound is on, activate to mute"); muteBtn.classList.toggle("is-muted", mu);
  }
  refreshMute();

  return {
    el, map,
    get compassOn() { return compassOn; },
    show() { el.classList.add("on"); map.resize(); },
    hide() { el.classList.remove("on"); },
    toggleCompass() { setCompass(!compassOn, true); },
    toggleMap() { const m = map.toggle(); host.toast(m === "world" ? "map: whole island" : "map: nearby", 1600, "toggle"); map.update(0, performance.now() / 1000, goal, true); },
    refreshMute, pickGoal,
    update(dt, t) {
      clockW.update(dt);
      const s = ctx.vehicle && ctx.vehicle.state; if (!s) return;
      const inp = ctx.input && ctx.input.state, F = ctx.focus || s;
      const mode = (ctx.player && ctx.player.state && ctx.player.state.mode) || "drive", foot = mode === "foot";
      if (mode !== lastMode) { lastMode = root.dataset.mode = mode; slow = 1; }            // CSS: speedometer, touch buttons
      rideHint(foot);
      // ---- needle: damped spring with a touch of overshoot
      const sp = foot ? 0 : clamp(s.speed || 0, 0, MAXV * 1.06);
      for (let n = Math.ceil(dt / 0.012), i = 0, d = dt / Math.max(n, 1); i < n; i++) { needleV += ((sp - needleA) * 150 - needleV * 15) * d; needleA += needleV * d; }
      if (needleA < 0) { needleA = 0; needleV = 0; }
      const na = A0 + SWEEP * clamp(needleA / MAXV, 0, 1.04);
      needle.setAttribute("transform", `translate(${CX} ${CY}) rotate(${na.toFixed(2)})`);
      const fp = clamp(needleA / MAXV, 0, 1) * 100;                                           // pathLength=100: the dash is a share of the arc
      if (Math.abs(fp - lastFill) > 0.05) { lastFill = fp; fillArc.setAttribute("stroke-dasharray", `${fp.toFixed(2)} 100`); }
      shown = damp(shown, sp, 16, dt);
      const v = Math.round(shown), txt = pad(v, 3);
      if (txt !== lastDigits) { lastDigits = txt; let z = true; for (let i = 0; i < 3; i++) { const ch = txt[i]; digits[i].textContent = ch; z = z && ch === "0" && i < 2; digits[i].classList.toggle("z", z); } }
      // ---- boost tank
      boostShown = damp(boostShown, clamp(s.boost == null ? 1 : s.boost, 0, 1), 9, dt);
      const bp = Math.round((1 - boostShown) * 1000) / 10;
      if (bp !== lastBoostPct) { lastBoostPct = bp; segs.style.setProperty("--r", bp + "%"); }
      const boosting = !foot && !!s.boosting;
      if (boosting !== wasBoost) { wasBoost = boosting; speedo.classList.toggle("boosting", boosting); }
      if (inp && inp.boost && (s.boost || 0) < 0.02 && !boosting) emptyT = 0.5;
      if (emptyT > 0) { emptyT -= dt; boostBox.classList.toggle("empty", emptyT > 0); }
      // touch boost button shows the tank as a ring
      if (ctx.touch || root.dataset.dev === "touch") { if (!lastBoostEl || !lastBoostEl.isConnected) lastBoostEl = root.querySelector(".g-tb-boost"); if (lastBoostEl) lastBoostEl.style.setProperty("--b", boostShown.toFixed(3)); }
      // ---- speed lines
      const fxT = clamp((sp - 42) / 75, 0, 1) * 0.42 + (boosting ? 0.5 : 0);
      fxOp = damp(fxOp, ctx.calm ? 0 : fxT, 3.5, dt);
      if (fx) { const o = fxOp < 0.015 ? "0" : fxOp.toFixed(2); if (o !== lastFx) { lastFx = o; fx.style.opacity = o; } }
      // ---- compass arrow (every frame: it has to track the camera)
      if (compassOn && goal) {
        const dx = goal.x - F.position.x, dz = goal.z - F.position.z, d = Math.hypot(dx, dz);
        const ta = camYaw() - Math.atan2(-dx, -dz);
        arrowA += wrap(ta - arrowA) * (1 - Math.exp(-14 * dt));
        arrow.style.transform = `rotate(${(arrowA * DEG).toFixed(1)}deg)`;
        const dm = Math.round(Math.max(0, d - goal.radius * 0.6));
        if (dm !== lastDist) { lastDist = dm; distEl.textContent = dm; }
        compass.classList.toggle("near", d < goal.radius * 2.2);
        const nm = "writeup " + ((goal.post && goal.post.no) || pad(goal.index + 1));
        if (cpName.textContent !== nm) cpName.textContent = nm;
        compass.classList.remove("done");
      } else if (compassOn) {
        if (!compass.classList.contains("done")) { compass.classList.add("done"); distEl.textContent = "0"; cpName.textContent = "all found"; }
      }
      // ---- slow stuff (5 Hz)
      slow += dt;
      if (slow > 0.2) { slow = 0; slowTick(s); }
      // ---- stuck on the roof: say how to get out
      if (!foot && s.upsideDown && !ctx.paused) { flipT += dt; if (flipT > 2.8 && t - flipHinted > 25) { flipHinted = t; host.toast(host.device === "touch" ? "stuck? hold the reset button" : host.device === "gamepad" ? "stuck? press R3 to respawn" : "stuck? press R to respawn", 3800); } } else flipT = 0;
      map.update(dt, performance.now() / 1000, compassOn ? goal : null);
    },
    onZone() { slow = 1; },
    dispose() { clockW.dispose(); map.dispose(); el.remove(); },
  };
}

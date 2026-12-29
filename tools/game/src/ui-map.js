// Mini-map. The static layer (shaded terrain, water, roads, buildings, world edge) is painted once into an offscreen canvas,
// time-sliced across frames so it never hitches; each refresh then just blits it rotated around the car and draws the live
// markers (zones, car). "local" mode is heading-up and zoomed, "world" mode is north-up over the whole island.
import { WORLD_RADIUS } from "./config.js";
import { clamp } from "./ui-kit.js";

const TAU = Math.PI * 2;
const SPAN = 340;          // metres covered by the base layer (world radius plus a margin)
const BASE = 800;          // base layer resolution (px)
const GRID = 120;          // terrain samples per side
const K = BASE / SPAN;     // base px per metre
const VIEW_R = 62;         // metres from the centre to the rim in local mode
const KEY = "weather-map";

export function createMinimap(ctx, host, canvas) {
  const g = canvas.getContext("2d");
  const base = document.createElement("canvas"); base.width = base.height = BASE;
  const b = base.getContext("2d");
  let cssW = 0, dpr = 1, acc = 1, mode = "local", stage = 0, row = 0, heights = null, small = null, target = null, monoFont = "700 10px monospace";
  try { if (localStorage.getItem(KEY) === "world") mode = "world"; } catch (e) {}

  function resize() {
    const w = canvas.offsetWidth | 0; if (w < 20) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const px = Math.round(w * dpr);
    if (canvas.width !== px) { canvas.width = canvas.height = px; acc = 1; }
    cssW = w;
    try { const f = getComputedStyle(host.root).getPropertyValue("--g-mono").trim(); if (f) monoFont = f; } catch (e) {}
  }
  const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null;
  if (ro) ro.observe(canvas);
  window.addEventListener("resize", resize);

  // ------------------------------------------------------------- static layer, built in slices
  const wx = (x) => (x + SPAN / 2) * K, wz = (z) => (z + SPAN / 2) * K;
  function build(budget) {
    const w = ctx.world;
    if (!w) return;
    const t0 = performance.now();
    if (stage === 0) { heights = new Float32Array(GRID * GRID); stage = 1; }
    if (stage === 1) {                                                // sample the terrain
      const cell = SPAN / GRID;
      while (row < GRID && performance.now() - t0 < budget) {
        const z = -SPAN / 2 + (row + 0.5) * cell;
        for (let i = 0; i < GRID; i++) heights[row * GRID + i] = w.heightAt ? w.heightAt(-SPAN / 2 + (i + 0.5) * cell, z) : 0;
        row++;
      }
      if (row >= GRID) stage = 2;
      return;
    }
    if (stage === 2) { compose(w); stage = 3; return; }
    if (stage === 3) { overlays(w); stage = 4; }
  }
  function compose(w) {
    const cell = SPAN / GRID, wl = typeof w.waterLevel === "number" ? w.waterLevel : null, R = (w.bounds && w.bounds.radius) || WORLD_RADIUS;
    let mn = 1e9, mx = -1e9;
    for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) {
      const x = -SPAN / 2 + (i + 0.5) * cell, z = -SPAN / 2 + (j + 0.5) * cell;
      if (x * x + z * z > R * R) continue;
      const v = heights[j * GRID + i]; if (v < mn) mn = v; if (v > mx) mx = v;
    }
    if (!(mx > mn)) { mn = 0; mx = 1; }
    small = document.createElement("canvas"); small.width = small.height = GRID;
    const sg = small.getContext("2d"), img = sg.createImageData(GRID, GRID), d = img.data;
    for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) {
      const x = -SPAN / 2 + (i + 0.5) * cell, z = -SPAN / 2 + (j + 0.5) * cell, o = (j * GRID + i) * 4;
      const v = heights[j * GRID + i];
      const hx = heights[j * GRID + Math.min(i + 1, GRID - 1)] - heights[j * GRID + Math.max(i - 1, 0)];
      const hz = heights[Math.min(j + 1, GRID - 1) * GRID + i] - heights[Math.max(j - 1, 0) * GRID + i];
      const gx = hx / (2 * cell), gz = hz / (2 * cell);
      const shade = (0.5 * gx + 0.75 + 0.43 * gz) / Math.sqrt(gx * gx + gz * gz + 1);              // light from the north-west
      const m = clamp(0.58 + (shade - 0.75) * 1.9, 0.32, 1.45);
      let r, gg, bl;
      if (x * x + z * z > R * R * 1.002) { r = 6; gg = 8; bl = 11; }
      else if (wl !== null && v < wl) { const dep = clamp((wl - v) / 3, 0, 1); r = 20 - dep * 8; gg = 52 - dep * 16; bl = 78 - dep * 20; }
      else {
        const t = clamp((v - mn) / (mx - mn), 0, 1);
        r = (24 + t * 46) * m; gg = (34 + t * 44) * m; bl = (26 + t * 32) * m;
        if (wl !== null && v < wl + 0.5) { r += 18; gg += 14; bl += 4; }                            // wet sand at the shore
      }
      d[o] = r; d[o + 1] = gg; d[o + 2] = bl; d[o + 3] = 255;
    }
    sg.putImageData(img, 0, 0);
    b.imageSmoothingEnabled = true; b.imageSmoothingQuality = "high";
    b.fillStyle = "#06080b"; b.fillRect(0, 0, BASE, BASE);
    b.drawImage(small, 0, 0, BASE, BASE);
  }
  function overlays(w) {
    const R = (w.bounds && w.bounds.radius) || WORLD_RADIUS;
    // buildings / obstacles (soft discs)
    for (const k of w.keepOut || []) {
      if (!k || !(k.r > 1.5)) continue;
      b.beginPath(); b.arc(wx(k.x), wz(k.z), k.r * K, 0, TAU);
      b.fillStyle = "rgba(190,178,146,.13)"; b.fill(); b.lineWidth = 1; b.strokeStyle = "rgba(190,178,146,.3)"; b.stroke();
    }
    // roads: dark casing + warm core
    b.lineCap = "round"; b.lineJoin = "round";
    for (const pass of [0, 1]) for (const p of w.drivePaths || []) {
      if (!p || !p.points || p.points.length < 2) continue;
      const wd = Math.max(2.2, (p.width || 4) * K);
      b.beginPath(); b.moveTo(wx(p.points[0].x), wz(p.points[0].z));
      for (let i = 1; i < p.points.length; i++) b.lineTo(wx(p.points[i].x), wz(p.points[i].z));
      b.lineWidth = pass ? wd * 0.72 : wd + 3.5; b.strokeStyle = pass ? "rgba(236,222,176,.78)" : "rgba(4,5,7,.7)"; b.stroke();
    }
    // the edge of the world
    b.beginPath(); b.arc(wx(0), wz(0), R * K, 0, TAU);
    b.setLineDash([9, 7]); b.lineWidth = 2.5; b.strokeStyle = "rgba(255,138,31,.7)"; b.stroke(); b.setLineDash([]);
    target = null;
  }

  // ------------------------------------------------------------- live layer
  function camYaw() {
    const q = ctx.camera && ctx.camera.quaternion; if (!q) return 0;
    const fx = -2 * (q.x * q.z + q.w * q.y), fz = -(1 - 2 * (q.x * q.x + q.y * q.y));
    return Math.atan2(-fx, -fz);
  }
  function draw(now, goal) {
    const s = ctx.focus || (ctx.vehicle && ctx.vehicle.state); if (!s || cssW < 20) return;      // whoever is being played
    const R = cssW / 2, local = mode === "local";
    const rot = local ? camYaw() : 0, sc = local ? R / VIEW_R : R / (WORLD_RADIUS + 12);
    const cx = local ? s.position.x : 0, cz = local ? s.position.z : 0;
    const cos = Math.cos(rot), sin = Math.sin(rot);
    const scr = (x, z) => { const dx = x - cx, dz = z - cz; return [R + (dx * cos - dz * sin) * sc, R + (dx * sin + dz * cos) * sc]; };
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, cssW, cssW);
    g.save(); g.beginPath(); g.arc(R, R, R, 0, TAU); g.clip();
    g.fillStyle = "#06080b"; g.fillRect(0, 0, cssW, cssW);
    g.save();
    g.translate(R, R); g.rotate(rot); g.scale(sc, sc); g.translate(-cx, -cz);
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "medium";                // "high" re-filters the 800px base every refresh; mip-mapped "medium" is plenty here
    if (stage >= 4) g.drawImage(base, -SPAN / 2, -SPAN / 2, SPAN, SPAN);
    // zone footprints
    const zs = ctx.zones || [], pulse = 0.5 + 0.5 * Math.sin(now * 3);
    for (const z of zs) {
      const seen = ctx.progress.has(z.index), isGoal = goal === z;
      g.beginPath(); g.arc(z.x, z.z, z.radius, 0, TAU);
      g.fillStyle = seen ? "rgba(255,214,10,.10)" : `rgba(255,214,10,${(0.2 + 0.14 * pulse).toFixed(3)})`; g.fill();
      g.lineWidth = (isGoal ? 2.2 : 1.3) / sc; g.strokeStyle = seen ? "rgba(255,214,10,.4)" : "rgba(255,214,10,.95)"; g.stroke();
    }
    g.restore();
    // zone dots + rim arrows (screen space, so they stay crisp)
    const rim = R - 11;
    for (const z of zs) {
      const seen = ctx.progress.has(z.index), isGoal = goal === z, p = scr(z.x, z.z), dx = p[0] - R, dy = p[1] - R, dd = Math.hypot(dx, dy);
      if (dd > rim) {                                               // off the map: a small arrow on the rim
        const a = Math.atan2(dy, dx), px = R + Math.cos(a) * rim, py = R + Math.sin(a) * rim;
        g.save(); g.translate(px, py); g.rotate(a);
        g.beginPath(); g.moveTo(5, 0); g.lineTo(-4, 4.2); g.lineTo(-2, 0); g.lineTo(-4, -4.2); g.closePath();
        g.fillStyle = seen ? "rgba(255,214,10,.45)" : "#ffd60a"; g.fill(); g.lineWidth = 1.4; g.strokeStyle = "rgba(0,0,0,.8)"; g.stroke(); g.restore();
      } else {
        g.beginPath(); g.arc(p[0], p[1], seen ? 2.6 : 3.6 + pulse * (isGoal ? 1.4 : 0.6), 0, TAU);
        g.fillStyle = seen ? "rgba(255,214,10,.55)" : "#ffd60a"; g.fill(); g.lineWidth = 1.3; g.strokeStyle = "rgba(0,0,0,.85)"; g.stroke();
      }
    }
    // north tick (heading-up mode)
    if (local) {
      const nx = R + Math.sin(rot) * (R - 9), ny = R - Math.cos(rot) * (R - 9);
      g.font = `700 ${Math.max(9, cssW * 0.075)}px ${monoFont}`; g.textAlign = "center"; g.textBaseline = "middle";
      g.lineWidth = 3; g.strokeStyle = "rgba(0,0,0,.85)"; g.strokeText("N", nx, ny); g.fillStyle = "#ff8a1f"; g.fillText("N", nx, ny);
    }
    // on foot: the parked rickshaw as a small yellow block
    const car = ctx.vehicle && ctx.vehicle.state, onFoot = !!car && s !== car;
    if (onFoot) {
      const p = scr(car.position.x, car.position.z), dx = p[0] - R, dy = p[1] - R, k = Math.min(1, rim / (Math.hypot(dx, dy) || 1));
      g.save(); g.translate(R + dx * k, R + dy * k); g.rotate(rot - (car.yaw || 0));
      g.fillStyle = "#0a0a0a"; g.fillRect(-4.5, -6, 9, 12); g.fillStyle = "#ffd60a"; g.fillRect(-3, -4.5, 6, 9); g.fillStyle = "#0a0a0a"; g.fillRect(-3, -1.5, 6, 2); g.restore();
    }
    drawObjective(scr, R, rim, now);
    // the player: an arrow in the rickshaw, a dot with a heading wedge on foot
    const cp = scr(s.position.x, s.position.z), ang = rot - (s.yaw || 0);
    g.save(); g.translate(cp[0], cp[1]); g.rotate(ang);
    g.fillStyle = "#ffd60a"; g.lineWidth = 2; g.lineJoin = "round"; g.strokeStyle = "#0a0a0a";
    if (onFoot) {
      g.beginPath(); g.moveTo(0, -10); g.lineTo(4.6, -3); g.lineTo(-4.6, -3); g.closePath(); g.stroke(); g.fill();
      g.beginPath(); g.arc(0, 0.5, 4.4, 0, TAU); g.fill(); g.stroke();
    } else { g.beginPath(); g.moveTo(0, -8); g.lineTo(6, 6.5); g.lineTo(0, 3.2); g.lineTo(-6, 6.5); g.closePath(); g.fill(); g.stroke(); }
    g.restore();
    g.restore();
  }
  // story objective: a cream diamond in a saffron ring, pinned to the rim when it is off the map
  function drawObjective(scr, R, rim, now) {
    const o = ctx.story && ctx.story.objective;
    if (!o || !Number.isFinite(o.x) || !Number.isFinite(o.z)) return;
    const p = scr(o.x, o.z), dx = p[0] - R, dy = p[1] - R, dd = Math.hypot(dx, dy), off = dd > rim, k = off ? rim / dd : 1;
    const beat = ctx.calm ? 0.3 : (now * 0.9) % 1;
    g.save(); g.translate(R + dx * k, R + dy * k);
    g.beginPath(); g.arc(0, 0, 6 + beat * 7, 0, TAU); g.lineWidth = 2; g.strokeStyle = `rgba(255,138,31,${(1 - beat).toFixed(2)})`; g.stroke();
    if (off) {                                                         // which way
      g.save(); g.rotate(Math.atan2(dy, dx)); g.beginPath(); g.moveTo(11, 0); g.lineTo(6, 4); g.lineTo(6, -4); g.closePath(); g.fillStyle = "#ff8a1f"; g.fill(); g.restore();
    }
    g.beginPath(); g.moveTo(0, -6.5); g.lineTo(6.5, 0); g.lineTo(0, 6.5); g.lineTo(-6.5, 0); g.closePath();
    g.lineJoin = "round"; g.lineWidth = 3.4; g.strokeStyle = "#0a0a0a"; g.stroke(); g.fillStyle = "#fff6d8"; g.fill(); g.lineWidth = 1.6; g.strokeStyle = "#ff8a1f"; g.stroke();
    g.restore();
  }

  return {
    get mode() { return mode; },
    toggle() { mode = mode === "local" ? "world" : "local"; try { localStorage.setItem(KEY, mode); } catch (e) {} acc = 1; return mode; },
    /** advance the lazy build, redraw at ~30 Hz (10 Hz on a slow frame rate) */
    update(dt, now, goal, force) {
      if (stage < 4 && ctx.world) build(stage === 1 ? 3.5 : 6);
      if (!cssW) resize();
      acc += dt;
      const every = dt > 0.04 ? 0.1 : 0.033;
      if (!force && acc < every) return;
      acc = 0; draw(now, goal);
    },
    resize,
    dispose() { if (ro) ro.disconnect(); window.removeEventListener("resize", resize); },
  };
}

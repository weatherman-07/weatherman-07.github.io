// Shared helpers for the interactions modules (owner: interactions agent): seeded rng, placement by rejection sampling,
// road data, instanced prop sets bound to Rapier bodies, merged vertex-coloured geometry, canvas textures, shared materials,
// terrain helpers, bookkeeping/disposal.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { WORLD_RADIUS, GROUP, groups, ALL } from "./config.js";

export function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const yawQ = (yaw) => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// cheap hashed value noise (3D) for baking weathering into vertex colours
const hash3 = (x, y, z) => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export const vnoise = (x, y, z) => {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(hash3(xi, yi, zi), hash3(xi + 1, yi, zi), u), l(hash3(xi, yi + 1, zi), hash3(xi + 1, yi + 1, zi), u), v),
    l(l(hash3(xi, yi, zi + 1), hash3(xi + 1, yi, zi + 1), u), l(hash3(xi, yi + 1, zi + 1), hash3(xi + 1, yi + 1, zi + 1), u), v), w);
};

const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4(), _c = new THREE.Color(), _c2 = new THREE.Color();
export const mixHex = (a, b, t) => { _c.setHex(a); _c2.setHex(b); return _c.lerp(_c2, t); };   // returns a shared Color: copy before reuse

export function createKit(ctx) {
  const { RAPIER } = ctx, world = ctx.world, phys = ctx.physics;
  const group = new THREE.Group(); group.name = "interactions"; ctx.scene.add(group);
  const owned = [], offs = [], bodies = [], statics = [], joints = [], lampHandles = [], disposers = [];
  const rng = mulberry32(20261204), rand = (a, b) => a + (b - a) * rng(), pick = (a) => a[(rng() * a.length) | 0];
  const H = (x, z) => world.heightAt(x, z);
  const BR = (world.bounds && world.bounds.radius) || WORLD_RADIUS;
  const lvl = (ctx.quality && ctx.quality.level) || "high";
  const qf = lvl === "low" ? 0.5 : lvl === "medium" ? 0.78 : 1;   // count scale for decorative things
  const own = (x) => { owned.push(x); return x; };
  const on = (name, fn) => { offs.push(ctx.events.on(name, fn)); };
  const later = (fn) => { disposers.push(fn); };

  // shared uniforms for my custom shaders (updated once per frame by tick)
  const uni = { uTime: { value: 0 }, uFog: { value: 0.012 }, uCalm: { value: ctx.calm ? 1 : 0 }, uCar: { value: new THREE.Vector3() } };
  const tick = (dt, t) => {
    uni.uTime.value = t % 3600;
    const f = ctx.scene.fog; uni.uFog.value = f ? (f.density != null ? f.density : 1.6 / Math.max(f.far || 100, 1)) : 0;
    const v = ctx.focus || (ctx.vehicle && ctx.vehicle.state); if (v) uni.uCar.value.copy(v.position);
    if (ctx.clock && typeof ctx.clock.lampLevel === "number") mats.glow.color.setScalar(0.3 + 0.7 * ctx.clock.lampLevel);
  };

  // ---------- roads: real drivePaths if the world has them, else a virtual tour spawn -> zones ----------
  // `roads` = flat list of straight segments (for distance queries); `paths` = the polylines with cumulative arc length (for walking along a road)
  const roads = [], paths = []; let roadLen = 0;
  const addPath = (pts, width) => {
    const pa = { pts, w: width || 6, cum: [0], len: 0 };
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], b = pts[i + 1], dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz);
      if (len < 0.5) { pa.cum.push(pa.len); continue; }
      roads.push({ ax: a.x, az: a.z, bx: b.x, bz: b.z, len, tx: dx / len, tz: dz / len, w: pa.w, pa, s0: pa.len }); roadLen += len; pa.len += len; pa.cum.push(pa.len);
    }
    if (pa.len > 2) paths.push(pa);
  };
  (world.drivePaths || []).forEach((p) => p && p.points && p.points.length > 1 && addPath(p.points, p.width));
  const virtualRoads = roads.length < 4;
  if (virtualRoads) { roads.length = 0; paths.length = 0; roadLen = 0; const pts = [world.spawn, ...ctx.zones].filter(Boolean); for (let i = 0; i + 1 < pts.length; i++) addPath([pts[i], pts[i + 1]], 6); }
  const pathAt = (pa, s) => {   // position, unit tangent and width at arc length s along a path
    s = clamp(s, 0, pa.len); const cum = pa.cum; let i = 0; while (i < cum.length - 2 && cum[i + 1] < s) i++;
    const a = pa.pts[i], b = pa.pts[i + 1], sl = cum[i + 1] - cum[i] || 1, t = clamp((s - cum[i]) / sl, 0, 1), dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
    return { x: a.x + dx * t, z: a.z + dz * t, tx: dx / l, tz: dz / l, w: pa.w, pa, s };
  };
  const roadPoint = () => {   // random point on a random road (length weighted) with tangent, width, path and arc length
    if (!roads.length) return null; let u = rng() * roadLen, r = roads[0];
    for (const s of roads) { if (u < s.len) { r = s; break; } u -= s.len; }
    const t = Math.min(u, r.len); return { x: r.ax + r.tx * t, z: r.az + r.tz * t, tx: r.tx, tz: r.tz, w: r.w, seg: r, t, pa: r.pa, s: r.s0 + t };
  };
  const roadDist = (x, z) => {   // distance to the nearest road edge (negative = on the road)
    let best = 1e9;
    for (const s of roads) {
      const px = x - s.ax, pz = z - s.az, t = Math.max(0, Math.min(s.len, px * s.tx + pz * s.tz));
      const d = Math.hypot(px - s.tx * t, pz - s.tz * t) - s.w / 2; if (d < best) best = d;
    }
    return best;
  };

  // ---------- terrain helpers ----------
  const footprint = (x, z, r) => {   // min/max/avg ground height over a disc
    let mn = H(x, z), mx = mn, sum = mn, n = 1;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU, c = Math.cos(a), s = Math.sin(a);
      for (const f of [0.5, 1]) { const h = H(x + c * r * f, z + s * r * f); if (h < mn) mn = h; if (h > mx) mx = h; sum += h; n++; }
    }
    return { min: mn, max: mx, avg: sum / n, range: mx - mn };
  };
  const slopeAt = (x, z, e = 1) => Math.hypot(H(x + e, z) - H(x - e, z), H(x, z + e) - H(x, z - e)) / (2 * e);
  const inWater = (x, z, y) => world.waterLevel != null && y < world.waterLevel + 0.45;

  // ---------- foliage: the world's instanced trees/bushes/rocks are not all in keepOut, so read their instance matrices once ----------
  // solid things (trunks, palms, bamboo, rocks have colliders) block placement; soft brush (low canopy blobs, ferns, grass) is cleared where I build.
  const blockers = [], bgrid = new Map(), brush = [], rgrid = new Map(), CELL = 8;
  const gkey = (x, z) => Math.floor(x / CELL) * 4096 + Math.floor(z / CELL);
  const push = (grid, arr, o) => { const i = arr.length; arr.push(o); const k = gkey(o.x, o.z); let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(i); };
  try {
    if (world.group) world.group.traverse((o) => {
      if (!o.isInstancedMesh || !/^foliage-/.test(o.name)) return;
      const nm = o.name.slice(8), e = o.instanceMatrix.array; if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); const bs = o.geometry.boundingSphere.radius;
      const solid = /^(trunks|palms|bamboo|rock\d)$/.test(nm), soft = /^(canopyLo|ferns|grass)$/.test(nm); if (!solid && !soft) return;
      for (let i = 0; i < o.count; i++) {
        const b = i * 16, sc = Math.hypot(e[b], e[b + 1], e[b + 2]); if (sc < 1e-4) continue;
        if (solid) { const r = nm === "trunks" ? 1.3 * sc : nm === "palms" ? 0.7 * sc : nm === "bamboo" ? 0.9 * sc : bs * sc * 0.8; if (r > 0.3) push(bgrid, blockers, { x: e[b + 12], z: e[b + 14], r }); }
        else push(rgrid, brush, { x: e[b + 12], z: e[b + 14], r: Math.min(3, bs * sc * 0.5), mesh: o, i });
      }
    });
  } catch (err) { /* no foliage to read */ }
  const blocked = (x, z, r) => {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL), reach = Math.ceil((r + 2.4) / CELL);
    for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) {
      const a = bgrid.get((cx + i) * 4096 + (cz + j)); if (!a) continue;
      for (const id of a) { const b = blockers[id]; if (Math.hypot(x - b.x, z - b.z) < b.r + r) return true; }
    }
    return false;
  };
  const touched = new Set();
  const clearBrush = (x, z, r) => {   // hide bushes / ferns / grass inside a circle (instances are zero-scaled; trunks and rocks stay)
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL), reach = Math.ceil((r + 3.2) / CELL);
    for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) {
      const a = rgrid.get((cx + i) * 4096 + (cz + j)); if (!a) continue;
      for (const id of a) { const b = brush[id]; if (b.dead || Math.hypot(x - b.x, z - b.z) > r + b.r * 0.4) continue; b.dead = true; const arr = b.mesh.instanceMatrix.array, o = b.i * 16; for (let k = 0; k < 16; k++) arr[o + k] = 0; touched.add(b.mesh); }
    }
  };
  const flushBrush = () => { for (const m of touched) m.instanceMatrix.needsUpdate = true; touched.clear(); };

  // physics sanity check for a site: nothing (roof, canopy, wall, statue) above the ground inside the circle, no walls at knee height
  const clearAbove = (x, z, r) => {
    const h0 = H(x, z), rr = Math.max(0.5, r * 0.8);
    for (let k = -1; k < 6; k++) {
      const dx = k < 0 ? 0 : Math.cos(k * TAU / 6) * rr, dz = k < 0 ? 0 : Math.sin(k * TAU / 6) * rr, hh = H(x + dx, z + dz);
      const hit = phys.raycast({ x: x + dx, y: hh + 26, z: z + dz }, { x: 0, y: -1, z: 0 }, 40);
      if (hit && hit.point.y > hh + 0.75) return false;
    }
    for (let k = 0; k < 8; k++) { const a = k * TAU / 8, hit = phys.raycast({ x, y: h0 + 1.1, z }, { x: Math.cos(a), y: 0, z: Math.sin(a) }, rr + 0.4); if (hit && hit.toi < rr + 0.3) return false; }
    return true;
  };

  // ---------- placement ----------
  const occ = [];   // claimed circles {x,z,r}
  const claim = (x, z, r) => { occ.push({ x, z, r }); clearBrush(x, z, r * 0.95); };
  const free = (x, z, r, o = {}) => {
    if (Math.hypot(x, z) > BR - r - 7) return false;
    const sp = world.spawn; if (!o.allowSpawn && sp && Math.hypot(x - sp.x, z - sp.z) < r + 8) return false;
    const kk = o.keepK == null ? 1 : o.keepK;
    for (const k of world.keepOut || []) { if (o.keepSkip && o.keepSkip(k)) continue; if (Math.hypot(x - k.x, z - k.z) < k.r * kk + r + 0.8) return false; }
    if (!o.inZone) for (const zn of ctx.zones) if (Math.hypot(x - zn.x, z - zn.z) < zn.radius + r + 3) return false;
    for (const c of occ) if (Math.hypot(x - c.x, z - c.z) < c.r + r) return false;
    const y = H(x, z); if (inWater(x, z, y)) return false;
    const slope = o.slope == null ? 0.45 : o.slope, e = Math.max(0.6, r * 0.7);
    if (Math.abs(H(x + e, z) - y) > slope || Math.abs(H(x - e, z) - y) > slope || Math.abs(H(x, z + e) - y) > slope || Math.abs(H(x, z - e) - y) > slope) return false;
    if (inWater(x + e, z, H(x + e, z)) || inWater(x - e, z, H(x - e, z)) || inWater(x, z + e, H(x, z + e)) || inWater(x, z - e, H(x, z - e))) return false;
    if (!o.onRoad && roads.length && roadDist(x, z) < (o.roadGap == null ? r + 0.8 : o.roadGap)) return false;
    if (!o.ignoreFoliage && blocked(x, z, r * (o.foliageK == null ? 0.8 : o.foliageK))) return false;
    if (!o.noRay && !clearAbove(x, z, r)) return false;
    return true;
  };
  // opts: r clear radius, cx/cz + minR/maxR (annulus around a centre), road:'beside'|'on', gap (extra roadside gap), slope, tries, claim
  const findSpot = (o = {}) => {
    const r = o.r || 2, tries = o.tries || 80;
    for (let i = 0; i < tries; i++) {
      let x, z, yaw = rng() * TAU, tx = 0, tz = -1;
      if (o.road) {
        const p = roadPoint(); if (!p) return null; tx = p.tx; tz = p.tz;
        if (o.road === "on") { x = p.x; z = p.z; } else {
          const side = rng() < 0.5 ? -1 : 1, d = p.w / 2 + r + 0.8 + (o.gap == null ? 1.5 : o.gap) * rng();
          x = p.x - p.tz * side * d; z = p.z + p.tx * side * d;
        }
        yaw = Math.atan2(-tx, -tz);
      } else if (o.maxR) {
        const a = rng() * TAU, d = (o.minR || 0) + Math.sqrt(rng()) * (o.maxR - (o.minR || 0)); x = o.cx + Math.cos(a) * d; z = o.cz + Math.sin(a) * d;
      } else { const a = rng() * TAU, d = Math.sqrt(rng()) * (BR - 14); x = Math.cos(a) * d; z = Math.sin(a) * d; }
      if (o.minFromCar && ctx.vehicle) { const cp = ctx.vehicle.state.position; if (Math.hypot(x - cp.x, z - cp.z) < o.minFromCar) continue; }
      if (!free(x, z, r, o)) continue;
      if (o.claim !== false) claim(x, z, r);
      return { x, z, y: H(x, z), yaw, tx, tz };
    }
    return null;
  };

  // a spot on a road with a straight stretch around it and a clear run-out beyond: {x,z,y,tx,tz,yaw,w}. o: r (footprint half length), runway (m beyond), minW, slope, tries
  const roadSpot = (o) => {
    const run = o.runway || 0, tot = paths.reduce((a, p) => a + p.len, 0);
    for (let i = 0; i < (o.tries || 160); i++) {
      let u = rng() * tot, pa = paths[0]; for (const p of paths) { if (u < p.len) { pa = p; break; } u -= p.len; }
      if (!pa || pa.w < (o.minW || 5) || pa.len < 2 * o.r + run + 4) continue;
      const s = o.r + 2 + rng() * (pa.len - 2 * o.r - 4), c = pathAt(pa, s);
      if (!free(c.x, c.z, o.r, { onRoad: true, slope: o.slope || 0.22 })) continue;
      for (const sg of rng() < 0.5 ? [1, -1] : [-1, 1]) {
        const tx = c.tx * sg, tz = c.tz * sg; let ok = true;
        for (let d = -o.r; d <= o.r + run && ok; d += 2.5) {   // straight enough, free of obstacles / water
          const q = pathAt(pa, s + sg * d), x = q.x, z = q.z, dot = q.tx * c.tx + q.tz * c.tz;
          if (dot < (Math.abs(d) <= o.r ? 0.985 : 0.88)) ok = false;
          if (ok && (Math.hypot(x, z) > BR - 8 || inWater(x, z, H(x, z)) || (d > o.r && !free(x, z, 1.2, { onRoad: true, slope: 0.6 })))) ok = false;
        }
        if (ok) return { x: c.x, z: c.z, y: H(c.x, c.z), tx, tz, yaw: Math.atan2(-tx, -tz), w: pa.w, pa, s, sg };
      }
    }
    return null;
  };

  // ---------- geometry / material / texture helpers ----------
  const std = (o) => own(new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.8, metalness: 0 }, o)));
  const geo = (g) => own(g);
  // shared vertex-coloured materials (everything chunky and slightly wet)
  const mats = {
    stone: std({ vertexColors: true, roughness: 0.86, emissive: 0x0b0c10, emissiveIntensity: 1.0 }),
    wood: std({ vertexColors: true, roughness: 0.78, emissive: 0x140a04, emissiveIntensity: 1.0 }),
    clay: std({ vertexColors: true, roughness: 0.62, emissive: 0x1e0c05, emissiveIntensity: 1.0 }),
    brass: std({ vertexColors: true, roughness: 0.34, metalness: 0.85, emissive: 0x2a1600, emissiveIntensity: 0.6 }),
    steel: std({ vertexColors: true, roughness: 0.3, metalness: 0.9, emissive: 0x10141a, emissiveIntensity: 0.5 }),
    cloth: std({ vertexColors: true, roughness: 0.92, side: THREE.DoubleSide }),
    paint: std({ vertexColors: true, roughness: 0.55, emissive: 0x120a06, emissiveIntensity: 1.0 }),
    glow: own(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })),
  };
  // merge parts [{g, c, m}] into one non-indexed geometry with vertex colours. c: hex | Color | fn(x,y,z)->hex|Color. Keeps position/normal/color only.
  const merged = (parts) => {
    const list = parts.map((p) => {
      let g = p.g.clone(); if (p.m) g.applyMatrix4(p.m); if (g.index) g = g.toNonIndexed();
      for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal") g.deleteAttribute(k);
      const pos = g.attributes.position, col = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        const v = typeof p.c === "function" ? p.c(pos.getX(i), pos.getY(i), pos.getZ(i)) : p.c;
        if (v && v.isColor) _c.copy(v); else _c.setHex(v == null ? 0xffffff : v);
        col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b;
      }
      g.setAttribute("color", new THREE.BufferAttribute(col, 3)); return g;
    });
    const g = mergeGeometries(list); list.forEach((x) => x.dispose()); g.computeBoundingSphere(); return own(g);
  };
  const mat4 = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
  const lathe = (pts, seg = 16) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), seg);
  const spline = (ctrl, n = 16) => new THREE.SplineCurve(ctrl.map((p) => new THREE.Vector2(p[0], p[1]))).getPoints(n).map((v) => [Math.max(0, v.x), v.y]);
  // weathered stone colour with moss near the ground; seed offsets the noise
  const stoneCol = (seed = 0, base = 0x7b7566, moss = 0x3d5230, mossH = 1.1) => (x, y, z) => {
    const n = vnoise(x * 2.3 + seed, y * 2.1, z * 2.3 - seed) * 0.6 + vnoise(x * 7 + seed, y * 6, z * 7) * 0.4;
    _c.setHex(base).multiplyScalar(0.62 + n * 0.62);
    const m = smooth(mossH, 0, y) * (0.35 + n * 0.9) + smooth(0.62, 0.9, vnoise(x * 3.1, y * 2.6 + seed, z * 3.1)) * 0.25 * smooth(2.6, 0.3, y);
    if (m > 0.02) _c.lerp(_c2.setHex(moss), clamp(m, 0, 0.85));
    return _c;
  };
  const fontsReady = (async () => {
    try {
      await Promise.race([
        Promise.all(['64px Anton', '40px "Permanent Marker"', '30px "JetBrains Mono"', 'bold 30px "JetBrains Mono"'].map((f) => document.fonts.load(f))),
        new Promise((r) => setTimeout(r, 1800)),
      ]);
    } catch (e) { /* fall back to system fonts */ }
  })();
  const canvasTex = (w, h, draw, o = {}) => {
    const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = o.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    t.anisotropy = o.aniso || 4; if (o.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
    t.userData.canvas = c; return own(t);
  };
  const noiseFill = (g, w, h, n, a0, a1, lo, hi) => {   // speckle noise on a canvas
    for (let i = 0; i < n; i++) { const v = (lo + rng() * (hi - lo)) | 0; g.fillStyle = `rgba(${v},${v},${v},${a0 + rng() * (a1 - a0)})`; g.fillRect(rng() * w, rng() * h, 1 + rng() * 3, 1 + rng() * 3); }
  };

  // ---------- static set dressing, merged per 56 m cell and per material (few draw calls) ----------
  const deco = (() => {
    const cells = new Map();
    return {
      // parts: [{g,c,m}] in WORLD space (apply matrices yourself); matName: key of mats
      add(matName, parts, x, z) {
        const key = matName + "|" + Math.floor(x / 56) + "|" + Math.floor(z / 56);
        let c = cells.get(key); if (!c) cells.set(key, c = { matName, parts: [] });
        for (const p of parts) c.parts.push(p);
      },
      build() {
        for (const c of cells.values()) {
          if (!c.parts.length) continue;
          const mesh = new THREE.Mesh(merged(c.parts), mats[c.matName]); mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = "deco-" + c.matName; group.add(mesh);
        }
        cells.clear();
      },
    };
  })();

  // ---------- Rapier helpers ----------
  const dynBody = (shape, o) => {
    const d = RAPIER.RigidBodyDesc.dynamic().setTranslation(o.x, o.y, o.z).setRotation(o.q || yawQ(o.yaw || 0))
      .setLinearDamping(o.ld == null ? 0.12 : o.ld).setAngularDamping(o.ad == null ? 0.5 : o.ad).setCanSleep(true);
    if (o.sleep !== false) d.setSleeping(true);
    if (o.lock) d.enabledRotations(false, o.lock === "yaw", false);
    if (o.ccd) d.setCcdEnabled(true);
    shape.setFriction(o.friction == null ? 0.7 : o.friction).setRestitution(o.rest == null ? 0.08 : o.rest);
    if (o.density != null) shape.setDensity(o.density); else if (o.mass != null) shape.setMass(o.mass);
    const r = phys.addBody(d, shape, o.kind || "prop"); bodies.push(r.body); return r;
  };
  const fixedBody = (x, y, z, q) => { const b = phys.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z).setRotation(q || { x: 0, y: 0, z: 0, w: 1 })); bodies.push(b); return b; };
  const kinBody = (x, y, z, q) => { const b = phys.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y, z).setRotation(q || { x: 0, y: 0, z: 0, w: 1 })); bodies.push(b); return b; };
  const addCollider = (desc, body, kind, o = {}) => {   // extra collider on an existing body (compound shapes), same groups as props
    desc.setCollisionGroups(groups(GROUP.PROP, ALL)); if (o.friction != null) desc.setFriction(o.friction); if (o.rest != null) desc.setRestitution(o.rest);
    if (o.density != null) desc.setDensity(o.density);
    const c = phys.world.createCollider(desc, body); phys.tag(c, kind || "prop"); return c;
  };
  const joint = (data, a, b) => { const j = phys.world.createImpulseJoint(data, a, b, true); joints.push(j); return j; };
  const addStatic = (desc, kind) => { const c = phys.addStatic(desc, kind || "world"); statics.push(c); return c; };
  const removeBody = (b) => { try { phys.world.removeRigidBody(b); } catch (e) { /* already gone */ } const i = bodies.indexOf(b); if (i >= 0) bodies.splice(i, 1); };
  const lamp = (o) => { try { const l = ctx.atmosphere.lamps.add(o); if (l) lampHandles.push(l); return l; } catch (e) { return null; } };
  const unlamp = (l) => { if (!l) return; try { l.dispose(); } catch (e) { /* ignore */ } const i = lampHandles.indexOf(l); if (i >= 0) lampHandles.splice(i, 1); };

  // ---------- instanced prop set bound to rigid bodies ----------
  // add(body, {sx,sy,sz,color}) -> item {i, body, ...}; update() writes matrices of awake bodies only; o.watch(it) runs for awake items
  const propSet = (g, m, cap, o = {}) => {
    const mesh = new THREE.InstancedMesh(g, m, cap); mesh.count = 0; mesh.frustumCulled = false;
    mesh.castShadow = o.shadow !== false; mesh.receiveShadow = true; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(mesh);
    const items = []; let dirty = true;
    const write = (it) => {
      const sc = it.hidden ? 0 : it.pop; _s.set(it.sx * sc, it.sy * sc, it.sz * sc);
      const t = it.body.translation(), r = it.body.rotation();
      _p.set(t.x, t.y, t.z); _q.set(r.x, r.y, r.z, r.w); _m.compose(_p, _q, _s); mesh.setMatrixAt(it.i, _m); dirty = true;
    };
    const set = {
      mesh, items,
      add(body, p = {}) {
        if (items.length >= cap) return null;
        const it = { i: items.length, body, sx: p.sx == null ? 1 : p.sx, sy: p.sy == null ? (p.sx == null ? 1 : p.sx) : p.sy, sz: p.sz == null ? (p.sx == null ? 1 : p.sx) : p.sz, hidden: false, pop: 1, popV: 0, dirty: true, awake: false, set: null, data: p.data || null };
        it.set = set; items.push(it); mesh.count = items.length;
        if (p.color != null) { _c.setHex(p.color); mesh.setColorAt(it.i, _c); if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; }
        write(it); return it;
      },
      setColor(it, hex) { _c.setHex(hex); mesh.setColorAt(it.i, _c); if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; },
      touch(it) { it.dirty = true; },
      hide(it, h) { it.hidden = h; it.dirty = true; },
      popIn(it) { it.pop = 0; it.popV = 0; it.dirty = true; },
      update(dt) {
        for (let k = 0; k < items.length; k++) {
          const it = items[k];
          if (it.pop < 1 && !it.hidden) { it.popV += dt * 7; it.pop = Math.min(1, it.pop + it.popV * dt * 2.4 + dt * 2.2); it.dirty = true; }   // quick pop-in on respawn
          if (it.hidden) { if (it.dirty) { write(it); it.dirty = false; } continue; }
          if (it.skip && !it.dirty && !it.awake) continue;
          const asleep = it.body.isSleeping();
          if (asleep) { if (it.awake) { it.awake = false; write(it); it.dirty = false; } else if (it.dirty) { write(it); it.dirty = false; } continue; }
          it.awake = true; write(it); it.dirty = false;
          if (o.watch) o.watch(it, dt);
        }
        if (dirty) { mesh.instanceMatrix.needsUpdate = true; dirty = false; }
      },
    };
    return set;
  };

  const car = () => (ctx.focus || ctx.vehicle.state).position;
  const dispose = () => {
    offs.forEach((f) => { try { f(); } catch (e) { /* ignore */ } }); offs.length = 0;
    disposers.forEach((f) => { try { f(); } catch (e) { /* ignore */ } }); disposers.length = 0;
    lampHandles.slice().forEach(unlamp);
    for (const j of joints) { try { phys.world.removeImpulseJoint(j, false); } catch (e) { /* ignore */ } }
    for (const b of bodies) { try { phys.world.removeRigidBody(b); } catch (e) { /* ignore */ } }
    for (const c of statics) { try { phys.world.removeCollider(c, false); } catch (e) { /* ignore */ } }
    ctx.scene.remove(group);
    group.traverse((o) => { if (o.isInstancedMesh && o.dispose) o.dispose(); });
    for (const x of owned) { try { x.dispose(); } catch (e) { /* ignore */ } }
  };

  return {
    THREE, ctx, RAPIER, group, rng, rand, pick, H, BR, lvl, qf, own, on, later, roads, paths, pathAt, roadPoint, roadDist, virtualRoads, occ, steles: [], statics, claim, free, clearAbove, blocked, clearBrush, flushBrush, findSpot, roadSpot, footprint, slopeAt, inWater,
    std, geo, mats, merged, mat4, lathe, spline, stoneCol, deco, canvasTex, noiseFill, fontsReady, dynBody, fixedBody, kinBody, addCollider, joint, addStatic, removeBody,
    lamp, unlamp, propSet, car, dispose, yawQ, uni, tick, fx: null, bodies, owned,
  };
}

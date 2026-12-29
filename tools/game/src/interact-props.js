// Physics toys (owner: interactions agent): Rapier dynamic bodies rendered as instanced meshes. Everything starts asleep, so the
// cost is ~zero until the car touches it. Vignettes: clay-pot pyramids that shatter (some hide coins), crate towers, brass lota
// rows, coconut piles, brick walls, stacked stone discs, a chai stall (tiffin towers + kulhad cups), a cricket pitch (stumps,
// bails, ball, bat) and a diya-pin bowling alley. Knocked-over props return when the car is far away (or on progress:reset);
// anything left inside a zone circle is swept away so debris never blocks a writeup.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { TAU, smooth, yawQ } from "./interact-kit.js";

const cA = new THREE.Color(), cB = new THREE.Color();

export function createProps(kit, stats, collect) {
  const { ctx, H, rng, rand, pick, mats } = kit, RAP = kit.RAPIER, CD = RAP.ColliderDesc, m4 = kit.mat4;
  const clusters = [], sets = {}, memberList = [];
  let frame = 0, awakeN = 0; const awakeList = [];
  const fx = () => kit.fx;
  const world = ctx.world;

  // ------------------------------------------------------------------ geometry builders (local space, origin = body centre)
  const lat = (pts, seg = 16) => kit.lathe(pts, seg);
  const G = {
    pot() {
      const prof = [[0, 0], ...kit.spline([[0.13, 0], [0.26, 0.07], [0.335, 0.26], [0.3, 0.42], [0.19, 0.54], [0.17, 0.6]], 44), [0.235, 0.625], [0.25, 0.665], [0.2, 0.672], [0.15, 0.64], [0.12, 0.52], [0, 0.48]];
      const g = lat(prof, 18); g.translate(0, -0.31, 0);
      return kit.merged([{ g, c: (x, y) => { y += 0.31; cA.setHex(0xf58a4e).lerp(cB.setHex(0xa8461f), smooth(0.34, 0.0, y) * 0.8); if (y > 0.335 && y < 0.37) cA.setHex(0x5a2410); else if (y > 0.385 && y < 0.45) cA.setHex(0xffeed0); else if (y > 0.5) cA.multiplyScalar(0.92); return cA; } }]);
    },
    crate() {
      const s = 0.95, h = s / 2, f = 0.1, parts = [], B = (w, hh, d) => new THREE.BoxGeometry(w, hh, d);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push({ g: B(f, s, f), c: 0x5e3b1c, m: m4(sx * (h - f / 2), 0, sz * (h - f / 2)) });
      for (const sy of [-1, 1]) for (const sz of [-1, 1]) parts.push({ g: B(s, f, f), c: 0x5e3b1c, m: m4(0, sy * (h - f / 2), sz * (h - f / 2)) });
      for (const sy of [-1, 1]) for (const sx of [-1, 1]) parts.push({ g: B(f, f, s), c: 0x5e3b1c, m: m4(sx * (h - f / 2), sy * (h - f / 2), 0) });
      const inner = s - 2 * f + 0.02;
      for (const sgn of [-1, 1]) {
        parts.push({ g: B(0.06, inner, inner), c: 0xa8743a, m: m4(sgn * (h - 0.03), 0, 0) }); parts.push({ g: B(inner, 0.06, inner), c: 0xa06c36, m: m4(0, sgn * (h - 0.03), 0) }); parts.push({ g: B(inner, inner, 0.06), c: 0xa8743a, m: m4(0, 0, sgn * (h - 0.03)) });
        for (const k of [-1, 1]) { parts.push({ g: B(0.075, inner, 0.025), c: 0x4a2e15, m: m4(sgn * (h - 0.03), 0, k * 0.15) }); parts.push({ g: B(0.025, 0.075, inner), c: 0x4a2e15, m: m4(k * 0.15, sgn * (h - 0.03), 0) }); parts.push({ g: B(inner, 0.025, 0.075), c: 0x4a2e15, m: m4(0, k * 0.15, sgn * (h - 0.03)) }); }
      }
      return kit.merged(parts);
    },
    lota() {
      const prof = [[0, 0], ...kit.spline([[0.13, 0], [0.22, 0.05], [0.265, 0.2], [0.2, 0.34], [0.1, 0.42], [0.1, 0.5]], 30), [0.17, 0.545], [0.19, 0.57], [0.15, 0.575], [0.08, 0.5], [0, 0.4]];
      const g = lat(prof, 16); g.translate(0, -0.29, 0);
      return kit.merged([{ g, c: (x, y) => { y += 0.29; cA.setHex(0xdca942).lerp(cB.setHex(0x8a5a14), smooth(0.2, 0, y) * 0.6); if (y > 0.3 && y < 0.34) cA.setHex(0xfff0a0); if (y > 0.44 && y < 0.47) cA.setHex(0xfff0a0); return cA; } }]);
    },
    coconut() {
      const g = new THREE.IcosahedronGeometry(0.19, 1);
      return kit.merged([{ g, c: (x, y, z) => { cA.setHex(0x9a6a3a).multiplyScalar(0.78 + 0.5 * Math.abs(Math.sin(x * 38 + z * 21 + y * 17))); if (y > 0.13 && Math.hypot(x, z) < 0.12 && Math.abs(Math.atan2(z, x)) > 0.2) cA.setHex(0x2e1808); return cA; } }]);
    },
    brick() {
      return kit.merged([{ g: new RoundedBoxGeometry(0.8, 0.34, 0.4, 2, 0.045), c: (x, y, z) => { cA.setHex(0xc25a34).multiplyScalar(0.85 + 0.3 * Math.abs(Math.sin(x * 9 + z * 7))); if (y > 0.14) cA.multiplyScalar(1.1); return cA; } }]);
    },
    disc() {
      const prof = [[0, 0.15], [0.86, 0.15], [0.9, 0.12], [0.86, 0.09], [0.8, 0.12], [0.96, 0.12], [1.0, 0.07], [1.0, -0.07], [0.96, -0.13], [0.86, -0.15], [0, -0.15]];
      return kit.merged([{ g: lat(prof, 28), c: (x, y, z) => { cA.setHex(0x8b8576).multiplyScalar(0.7 + 0.6 * Math.abs(Math.sin(x * 4.1 + z * 3.3))); if (y < -0.08) cA.lerp(cB.setHex(0x4d6a3a), 0.45); return cA; } }]);
    },
    tier() { return kit.merged([{ g: lat([[0, 0.1], [0.23, 0.1], [0.245, 0.08], [0.245, -0.08], [0.23, -0.1], [0, -0.1]], 18), c: (x, y) => { cA.setHex(0xd7dde2); if (Math.abs(y) < 0.025) cA.setHex(0x9aa3ab); return cA; } }]); },
    lid() { return kit.merged([{ g: lat([[0, 0.17], [0.05, 0.17], [0.06, 0.12], [0.1, 0.1], [0.25, 0.08], [0.25, -0.04], [0, -0.04]], 16), c: 0xe6ebef }]); },
    cup() { return kit.merged([{ g: lat([[0, -0.12], [0.1, -0.12], [0.17, 0.06], [0.2, 0.12], [0.18, 0.12], [0.15, 0.06], [0.08, -0.08], [0, -0.08]], 14), c: (x, y) => cA.setHex(0xcf7a46).lerp(cB.setHex(0x8f4a22), smooth(0.0, -0.12, y) * 0.7) }]); },
    pin() {
      const g = lat([[0, 0], [0.16, 0], [0.19, 0.06], [0.215, 0.28], [0.18, 0.42], [0.1, 0.56], [0.085, 0.68], [0.12, 0.76], [0.2, 0.82], [0.24, 0.88], [0.2, 0.93], [0.12, 0.92], [0, 0.88]], 16); g.translate(0, -0.45, 0);
      return kit.merged([{ g, c: (x, y) => { y += 0.45; cA.setHex(0xd9a441); if (y > 0.2 && y < 0.27) cA.setHex(0xc2271a); if (y > 0.5 && y < 0.56) cA.setHex(0xc2271a); if (y > 0.84) cA.setHex(0x7a4a1a); return cA; } }]);
    },
    stump() { const g = lat([[0, 0], [0.055, 0], [0.055, 0.94], [0.04, 0.99], [0, 1.02]], 8); g.translate(0, -0.51, 0); return kit.merged([{ g, c: (x, y) => cA.setHex(0xead9ae).lerp(cB.setHex(0xb89a60), smooth(0.2, -0.5, y)) }]); },
    bail() { return kit.merged([{ g: new THREE.CylinderGeometry(0.025, 0.025, 0.2, 6).rotateZ(Math.PI / 2), c: 0xf4e6c0 }]); },
    ball() { return kit.merged([{ g: new THREE.SphereGeometry(0.13, 12, 9), c: (x, y, z) => (Math.abs(y) < 0.014 ? 0xf2e6d0 : 0xb3202a) }]); },
    bat() { return kit.merged([{ g: new THREE.BoxGeometry(0.17, 0.62, 0.05), c: 0xe6c88a, m: m4(0, -0.17, 0) }, { g: new THREE.CylinderGeometry(0.03, 0.03, 0.42, 8), c: 0x2b2b2b, m: m4(0, 0.35, 0) }, { g: new THREE.BoxGeometry(0.19, 0.04, 0.06), c: 0xc2271a, m: m4(0, 0.12, 0) }]); },
    boulder() {
      const g = new THREE.IcosahedronGeometry(1.15, 2), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.07 * Math.sin(x * 5.1 + y * 3.7) * Math.cos(z * 4.3 + y * 2.1); p.setXYZ(i, x * k, y * k, z * k); }
      g.computeVertexNormals();
      return kit.merged([{ g, c: (x, y, z) => { cA.setHex(0x8b8576).multiplyScalar(0.7 + 0.55 * Math.abs(Math.sin(x * 4.4 + z * 3.1 + y * 2.3))); const m = 0.5 + 0.5 * Math.sin(y * 6 + x * 2); if (m > 0.7) cA.lerp(cB.setHex(0x476b36), 0.5); if (Math.abs(Math.atan2(z, x)) < 0.4 && Math.abs(y) < 0.25) cA.setHex(0xc2271a); return cA; } }]);
    },
    ironball() { return kit.merged([{ g: new THREE.IcosahedronGeometry(0.55, 2), c: (x, y, z) => { cA.setHex(0x8a826f).multiplyScalar(0.7 + 0.5 * Math.abs(Math.sin(x * 6 + y * 5 + z * 4))); return cA; } }]); },
  };
  // type table: geometry factory, material, instance capacity (shared across all vignettes), watch handler key
  const T = {
    pot: { geo: G.pot, mat: mats.clay, cap: 90 }, crate: { geo: G.crate, mat: mats.wood, cap: 72 }, lota: { geo: G.lota, mat: mats.brass, cap: 40 }, coconut: { geo: G.coconut, mat: mats.paint, cap: 64 },
    brick: { geo: G.brick, mat: mats.stone, cap: 120 }, disc: { geo: G.disc, mat: mats.stone, cap: 24 }, tier: { geo: G.tier, mat: mats.steel, cap: 48 }, lid: { geo: G.lid, mat: mats.steel, cap: 12 },
    cup: { geo: G.cup, mat: mats.clay, cap: 40 }, pin: { geo: G.pin, mat: mats.brass, cap: 24 }, stump: { geo: G.stump, mat: mats.wood, cap: 8 }, bail: { geo: G.bail, mat: mats.wood, cap: 8 },
    ball: { geo: G.ball, mat: mats.paint, cap: 4 }, boulder: { geo: G.boulder, mat: mats.stone, cap: 3 }, bat: { geo: G.bat, mat: mats.wood, cap: 4 }, ironball: { geo: G.ironball, mat: mats.stone, cap: 4 },
  };
  const setOf = (type) => sets[type] || (sets[type] = kit.propSet(kit.own(T[type].geo()), T[type].mat, T[type].cap, { watch: (it, dt) => onAwake(it, dt) }));

  // ------------------------------------------------------------------ members and clusters
  const newCluster = (name, x, z, r) => { const cl = { name, x, z, r, members: [], dirty: false, dirtyAt: 0, restSince: -1 }; clusters.push(cl); return cl; };
  // o: x,y,z (body centre), yaw|q, density, kind, friction, rest, ld, ad, sx,sy,sz, color, breakDv, treasure, shardCols
  const member = (cl, type, shape, o) => {
    const set = setOf(type); if (set.items.length >= T[type].cap) return null;
    const r = kit.dynBody(shape, o);
    const m = { cl, type, set, body: r.body, collider: r.collider, kind: o.kind || "prop", home: { x: o.x, y: o.y, z: o.z, q: o.q || yawQ(o.yaw || 0) }, breakDv: o.breakDv || 0, broken: false, banished: false, treasure: o.treasure || 0, looted: false,
      shardCols: o.shardCols, pv: { x: 0, y: 0, z: 0 }, pvF: -9, zoneT: 0, flame: null, onAwake: o.onAwake || null, it: null };
    m.it = set.add(r.body, { sx: o.sx, sy: o.sy, sz: o.sz, color: o.color, data: m }); if (!m.it) { kit.removeBody(r.body); return null; }
    cl.members.push(m); memberList.push(m); return m;
  };
  const markDirty = (cl) => { if (!cl.dirty) { cl.dirty = true; cl.dirtyAt = ctx.time; } cl.restSince = -1; };

  const smash = (m, dv) => {
    if (m.broken) return; m.broken = true;
    const t = m.body.translation(), v = m.body.linvel(), f = fx();
    m.set.hide(m.it, true); try { m.body.setEnabled(false); } catch (e) { /* ignore */ }
    const cols = m.shardCols || [0xd8693a, 0xb24a26, 0xe08a4a, 0x8a3418];
    f.shards(t.x, t.y, t.z, 10, { colors: cols, speed: 2.2 + dv * 0.22, up: 2 + dv * 0.16, size: 0.15, vx: v.x, vy: v.y, vz: v.z });
    f.puff(t.x, t.y + 0.15, t.z, 3, { color: 0xb8703c, size: 0.9, life: 0.9, speed: 1.0, alpha: 0.35 });
    ctx.events.emit("prop:smash", { kind: m.kind, x: t.x, y: t.y, z: t.z });
    if (m.treasure && !m.looted) { m.looted = true; if (collect) collect.drop(t.x, t.y + 0.3, t.z, m.treasure); }
    markDirty(m.cl);
  };
  const banish = (m) => {
    if (m.broken || m.banished) return; m.banished = true; const t = m.body.translation();
    m.set.hide(m.it, true); try { m.body.setEnabled(false); } catch (e) { /* ignore */ }
    fx().puff(t.x, t.y, t.z, 2, { color: 0x8a8a8a, size: 0.8, life: 0.8, alpha: 0.25 });
  };
  const resetCluster = (cl) => {
    for (const m of cl.members) {
      try { m.body.setEnabled(true); } catch (e) { /* ignore */ }
      const h = m.home; m.body.setTranslation({ x: h.x, y: h.y, z: h.z }, false); m.body.setRotation(h.q, false);
      m.body.setLinvel({ x: 0, y: 0, z: 0 }, false); m.body.setAngvel({ x: 0, y: 0, z: 0 }, false); m.body.sleep();
      m.broken = false; m.banished = false; m.pvF = -9; m.zoneT = 0; m.set.hide(m.it, false); m.set.popIn(m.it);
      if (m.flame) kit.fx.flames.set(m.flame, true);
    }
    cl.dirty = false; cl.restSince = -1;
  };

  // runs once per frame for every awake prop (from propSet.update)
  function onAwake(it, dt) {
    const m = it.data; if (!m) return; awakeN++; awakeList.push(m);
    if (!m.cl.dirty) markDirty(m.cl); else m.cl.restSince = -1;
    if (m.breakDv > 0 && !m.broken) {
      const v = m.body.linvel(); let dv;
      if (m.pvF === frame - 1) dv = Math.hypot(v.x - m.pv.x, v.y - m.pv.y, v.z - m.pv.z); else dv = Math.hypot(v.x, v.y, v.z);   // first awake frame: the hit itself
      m.pv.x = v.x; m.pv.y = v.y; m.pv.z = v.z; m.pvF = frame;
      if (dv > m.breakDv && dv > 9.81 * dt * 2) smash(m, dv);
    }
    if (m.onAwake) m.onAwake(m, dt);
  }

  // ------------------------------------------------------------------ set dressing helpers
  const stoneC = kit.stoneCol(5.5, 0x8a8472, 0x42602f, 0.5);
  // a low round paving that the props stand on (so stacks are flat on any terrain). Returns the top height.
  const plinth = (x, z, r, o = {}) => {
    const fp = kit.footprint(x, z, r), top = fp.max + 0.09, bot = fp.min - 0.45, hh = (top - bot) / 2, cy = (top + bot) / 2;
    const g = new THREE.CylinderGeometry(r, r * 1.05, top - bot, 28, 1); const g2 = new THREE.CylinderGeometry(r * 0.9, r * 0.97, 0.05, 28, 1);
    kit.deco.add("stone", [{ g, c: (px, py, pz) => { const c = stoneC(px - x, py - top, pz - z); return c; }, m: m4(x, cy, z) }, { g: g2, c: (px, py, pz) => { const dx = px - x, dz = pz - z, rr = Math.hypot(dx, dz) / r, a = Math.atan2(dz, dx), sec = Math.floor((a + Math.PI) / TAU * 14), ring = rr > 0.62 ? 1 : 0; cA.setHex(((sec + ring) & 1) ? 0x8a8474 : 0x6f6a5c).multiplyScalar(0.85 + 0.2 * Math.abs(Math.sin(sec * 7.3 + ring * 3))); if (rr < 0.12) cA.setHex(0xc9a24a); if (Math.abs(rr - 0.62) < 0.02) cA.setHex(0x3c3a32); return cA; }, m: m4(x, top + 0.02, z) }], x, z);
    kit.addStatic(CD.cylinder(hh, r).setTranslation(x, cy, z).setFriction(0.9), "stone");
    // painted stud border around the rim (saffron / cream / vermilion)
    if (o.garland !== false) {
      const n = Math.round(r * 8), parts = [], stud = new THREE.BoxGeometry(0.26, 0.09, 0.14);
      for (let k = 0; k < n; k++) { const a = (k / n) * TAU, px = x + Math.cos(a) * (r * 0.985), pz = z + Math.sin(a) * (r * 0.985); parts.push({ g: stud, c: k % 3 === 0 ? 0xc2271a : k % 3 === 1 ? 0xefe9d6 : 0xff8a1f, m: m4(px, top + 0.03, pz, 0, -a, 0) }); }
      kit.deco.add("paint", parts, x, z);
    }
    return top;
  };
  const W = (cx, cz, th, lx, lz) => [cx + lx * Math.cos(th) + lz * Math.sin(th), cz - lx * Math.sin(th) + lz * Math.cos(th)];

  // ------------------------------------------------------------------ vignettes
  const potPyramid = (s, rows = 3) => {
    const R = rows * 0.34 + 2.0, top = plinth(s.x, s.z, R), cl = newCluster("pots", s.x, s.z, R + 1), th = s.yaw + rand(-0.3, 0.3);
    const dx = 0.66, dy = 0.58; let n = 0; const total = rows * (rows + 1) * (2 * rows + 1) / 6, treasure = new Set([1, Math.floor(total / 2), total - 2]);
    for (let layer = 0; layer < rows; layer++) { const side = rows - layer; for (let i = 0; i < side; i++) for (let j = 0; j < side; j++) {
      const lx = (i - (side - 1) / 2) * dx, lz = (j - (side - 1) / 2) * dx, y = top + 0.31 + layer * dy + 0.01, [px, pz] = W(s.x, s.z, th, lx, lz);
      member(cl, "pot", CD.cylinder(0.28, 0.3), { x: px, y, z: pz, yaw: rng() * TAU, density: 30, kind: "pot", friction: 0.55, rest: 0.1, breakDv: 3.6, treasure: treasure.has(n) ? 2 : 0, color: pick([0xffffff, 0xfff0e0, 0xffe2cc, 0xf5d0b8, 0xffe8d8]), shardCols: [0xf58a4e, 0xb24a26, 0xffeed0, 0x8a3418] });
      if (treasure.has(n)) collect.reserve(2); n++;
    } }
    for (let k = 0; k < 6; k++) { const a = rng() * TAU, d = R * 0.7 + rng() * 0.8, px = s.x + Math.cos(a) * d, pz = s.z + Math.sin(a) * d; member(cl, "pot", CD.cylinder(0.28, 0.3), { x: px, y: top + 0.32, z: pz, yaw: rng() * TAU, density: 30, kind: "pot", breakDv: 3.6, color: pick([0xffffff, 0xfff0e0, 0xf5d0b8]), shardCols: [0xf58a4e, 0xb24a26, 0x8a3418] }); }
    return cl;
  };
  const crateTower = (s, w = 2, h = 4) => {
    const R = w * 0.5 + 2.3, top = plinth(s.x, s.z, R), cl = newCluster("crates", s.x, s.z, R + 1), th = s.yaw + rand(-0.2, 0.2);
    for (let y = 0; y < h; y++) for (let a = 0; a < w; a++) for (let b = 0; b < w; b++) {
      const [px, pz] = W(s.x, s.z, th, (a - (w - 1) / 2) * 1.0, (b - (w - 1) / 2) * 1.0);
      member(cl, "crate", CD.cuboid(0.475, 0.475, 0.475), { x: px, y: top + 0.485 + y * 0.96, z: pz, yaw: th + (y % 2) * 0.06, density: 24, kind: "crate", friction: 0.7, rest: 0.05, color: pick([0xffffff, 0xe8d8c0, 0xd8c0a0]) });
    }
    for (let k = 0; k < 3; k++) { const a = rng() * TAU, d = R * 0.7, px = s.x + Math.cos(a) * d, pz = s.z + Math.sin(a) * d; member(cl, "crate", CD.cuboid(0.475, 0.475, 0.475), { x: px, y: top + 0.485, z: pz, yaw: rng() * TAU, density: 24, kind: "crate", color: 0xe8d8c0 }); }
    return cl;
  };
  const lotaRows = (s) => {
    const R = 3.6, top = plinth(s.x, s.z, R), cl = newCluster("lotas", s.x, s.z, R + 1), th = s.yaw + Math.PI / 2;
    for (const [row, n] of [[-0.75, 8], [0.75, 7]]) for (let k = 0; k < n; k++) {
      const [px, pz] = W(s.x, s.z, th, (k - (n - 1) / 2) * 0.62 + (row > 0 ? 0.31 : 0), row);
      member(cl, "lota", CD.cylinder(0.27, 0.24), { x: px, y: top + 0.29 + 0.01, z: pz, yaw: rng() * TAU, density: 40, kind: "brass", friction: 0.35, rest: 0.2 });
    }
    return cl;
  };
  const coconutPile = (s) => {
    const R = 2.7, top = plinth(s.x, s.z, R), cl = newCluster("coconuts", s.x, s.z, R + 1), th = s.yaw, r = 0.19, d = r * 2.02;
    // tetrahedral pile: layers of triangles 4,3,2,1
    for (let layer = 0; layer < 4; layer++) {
      const n = 4 - layer, y = top + r + 0.01 + layer * d * 0.82;
      for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) {
        const lx = (i + j * 0.5 - (n - 1) / 2 * 0.99 * 1.0) * d - (n - 1) * 0 + (layer * 0), lz = j * d * 0.866 - (n - 1) * d * 0.43 + 0;
        const [px, pz] = W(s.x, s.z, th, lx - 0.0, lz); member(cl, "coconut", CD.ball(r), { x: px, y, z: pz, yaw: rng() * TAU, density: 60, kind: "coconut", friction: 0.8, rest: 0.25, ld: 0.2, ad: 0.8 });
      }
    }
    for (let k = 0; k < 9; k++) { const a = rng() * TAU, dd = 1.5 + rng() * 0.9, px = s.x + Math.cos(a) * dd, pz = s.z + Math.sin(a) * dd; member(cl, "coconut", CD.ball(r), { x: px, y: top + r + 0.01, z: pz, yaw: 0, density: 60, kind: "coconut", friction: 0.8, rest: 0.25, ld: 0.2, ad: 0.8 }); }
    return cl;
  };
  const brickWall = (s, cols = 7, rows = 6) => {
    const R = cols * 0.42 + 1.6, top = plinth(s.x, s.z, R, { garland: false }), cl = newCluster("bricks", s.x, s.z, R + 1), th = s.yaw + Math.PI / 2 + rand(-0.15, 0.15);
    for (let r = 0; r < rows; r++) for (let k = 0; k < cols + (r % 2 ? 1 : 0); k++) {
      let lx = (k - (cols - 1) / 2) * 0.82 + (r % 2 ? -0.41 : 0), len = 0.8; if (r % 2 && (k === 0 || k === cols)) { len = 0.4; lx += k === 0 ? 0.2 : -0.2; }
      const [px, pz] = W(s.x, s.z, th, lx, 0), full = len > 0.6;
      member(cl, "brick", CD.cuboid(len / 2, 0.17, 0.2), { x: px, y: top + 0.18 + r * 0.355, z: pz, yaw: th, density: 230, kind: "brick", friction: 0.75, rest: 0.03, sx: len / 0.8, color: pick([0xffffff, 0xe8c8b8, 0xf5d8c8, 0xd9a890]) });
      if (!full) continue;
    }
    return cl;
  };
  const stoneStack = (s, n = 7) => {
    const R = 2.6, top = plinth(s.x, s.z, R), cl = newCluster("stones", s.x, s.z, R + 1); let y = top;
    for (let k = 0; k < n; k++) {
      const rad = 1.05 - k * 0.085, th = 0.3;
      member(cl, "disc", CD.cylinder(0.15, rad), { x: s.x, y: y + 0.155, z: s.z, yaw: k * 0.4, density: 170, kind: "stone", friction: 0.8, rest: 0.02, sx: rad, sy: 1, sz: rad, color: pick([0xffffff, 0xe8e0d0, 0xd8d0c0]) });
      y += th + 0.005;
    }
    return cl;
  };
  const chaiStall = (s) => {
    const R = 4.2, top = plinth(s.x, s.z, R), cl = newCluster("chai", s.x, s.z, R + 1), th = s.yaw;
    // static counter + awning posts (set dressing)
    const parts = [], [cx, cz] = W(s.x, s.z, th, 0, -2.3);
    parts.push({ g: new RoundedBoxGeometry(3.4, 1.0, 0.9, 2, 0.06), c: (x, y) => cA.setHex(y - top > 0.9 ? 0xc8a064 : 0x7a4a22), m: new THREE.Matrix4().makeTranslation(cx, top + 0.5, cz).multiply(new THREE.Matrix4().makeRotationY(th)) });
    for (const sx of [-1.6, 1.6]) { const [px, pz] = W(s.x, s.z, th, sx, -2.7); parts.push({ g: new THREE.CylinderGeometry(0.07, 0.07, 3.0, 8), c: 0x5e3b1c, m: m4(px, top + 1.5, pz) }); }
    const [ax, az] = W(s.x, s.z, th, 0, -2.7); parts.push({ g: new THREE.BoxGeometry(3.8, 0.1, 1.9), c: (x) => (Math.floor(x * 1.3) & 1 ? 0xc2271a : 0xefe9d6), m: new THREE.Matrix4().makeTranslation(ax, top + 3.0, az + 0.2).multiply(new THREE.Matrix4().makeRotationY(th)) });
    kit.deco.add("wood", parts.slice(0, 3), s.x, s.z); kit.deco.add("paint", parts.slice(3), s.x, s.z);
    kit.addStatic(CD.cuboid(1.7, 0.5, 0.45).setTranslation(cx, top + 0.5, cz).setRotation(yawQ(th)), "crate");
    const lp = kit.lamp({ position: new THREE.Vector3(ax, top + 2.7, az + 0.4), color: 0xffb347, intensity: 1.0, distance: 9, flicker: 0.35, glow: 0.8 }); void lp;
    // tiffin towers (4 steel tiers + lid) standing on the ground in front of the counter
    for (let i = 0; i < 3; i++) {
      const [px, pz] = W(s.x, s.z, th, (i - 1) * 1.15, 0.2); let y = top;
      for (let k = 0; k < 4; k++) { member(cl, "tier", CD.cylinder(0.1, 0.245), { x: px, y: y + 0.105, z: pz, yaw: k * 0.3, density: 38, kind: "pan", friction: 0.4, rest: 0.08 }); y += 0.201; }
      member(cl, "lid", CD.cylinder(0.08, 0.25), { x: px, y: y + 0.07, z: pz, yaw: 0, density: 30, kind: "pan", friction: 0.4, rest: 0.08 });
    }
    // kulhad cup pyramid (4-3-2-1) that shatters
    for (let r = 0; r < 4; r++) for (let k = 0; k < 4 - r; k++) {
      const [px, pz] = W(s.x, s.z, th, (k - (3 - r) / 2) * 0.42 + 2.6, 1.0);
      member(cl, "cup", CD.cylinder(0.12, 0.17), { x: px, y: top + 0.13 + r * 0.25, z: pz, yaw: 0, density: 36, kind: "pot", friction: 0.55, rest: 0.1, breakDv: 3.2, shardCols: [0xcf7a46, 0x8f4a22, 0xe0955a] });
    }
    return cl;
  };
  const cricketPitch = (s) => {
    const R = 8.4, cl = newCluster("cricket", s.x, s.z, R + 1), th = s.yaw, L = 7.2;
    const fp = kit.footprint(s.x, s.z, 7); const y0 = fp.max + 0.04;
    kit.deco.add("stone", [{ g: new RoundedBoxGeometry(2.6, 0.12, L * 2 + 1.4, 1, 0.04), c: 0xc9b98a, m: new THREE.Matrix4().makeTranslation(s.x, y0 - 0.02, s.z).multiply(new THREE.Matrix4().makeRotationY(th)) }], s.x, s.z);
    kit.addStatic(CD.cuboid(1.3, (y0 - fp.min + 0.5) / 2, L + 0.7).setTranslation(s.x, (y0 + fp.min - 0.5) / 2, s.z).setRotation(yawQ(th)).setFriction(0.9), "stone");
    for (const sgn of [-1, 1]) {
      for (let k = -1; k <= 1; k++) { const [px, pz] = W(s.x, s.z, th, k * 0.13, sgn * L * 0.5 * 1.0); member(cl, "stump", CD.cylinder(0.51, 0.058), { x: px, y: y0 + 0.51 + 0.04, z: pz, yaw: th, density: 90, kind: "wood", friction: 0.5, rest: 0.05, ld: 0.2, ad: 0.3 }); }
      for (let k = 0; k < 2; k++) { const [px, pz] = W(s.x, s.z, th, (k - 0.5) * 0.13, sgn * L * 0.5); member(cl, "bail", CD.cuboid(0.09, 0.025, 0.025), { x: px, y: y0 + 1.04 + 0.04 + 0.025, z: pz, yaw: th + Math.PI / 2 * 0 + 0, density: 80, kind: "wood", friction: 0.6, rest: 0.05 }); }
    }
    const [bx, bz] = W(s.x, s.z, th, 0.3, -L * 0.5 + 1.8); member(cl, "ball", CD.ball(0.13), { x: bx, y: y0 + 0.14, z: bz, yaw: 0, density: 400, kind: "ball", friction: 0.6, rest: 0.45, ccd: true });
    const [tx, tz] = W(s.x, s.z, th, 1.7, 2.0); member(cl, "bat", CD.cuboid(0.085, 0.5, 0.025), { x: tx, y: y0 + 0.035, z: tz, q: new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, th + 0.6, 0, "YXZ")), density: 140, kind: "wood", friction: 0.7, rest: 0.1 });
    return cl;
  };
  const pinAlley = (s) => {
    const R = 3.6, top = plinth(s.x, s.z, R), cl = newCluster("pins", s.x, s.z, R + 1), th = s.yaw;
    let n = 0;
    for (let r = 0; r < 4; r++) for (let k = 0; k <= r; k++) {
      const [px, pz] = W(s.x, s.z, th, (k - r / 2) * 0.62, -1.0 - r * 0.55);
      const m = member(cl, "pin", CD.cylinder(0.45, 0.19), { x: px, y: top + 0.46, z: pz, yaw: 0, density: 60, kind: "brass", friction: 0.5, rest: 0.15, onAwake: pinFlame });
      if (m) { m.flame = fx().flames.add(px, top + 0.46 + 0.5, pz, 1.3); n++; }
    }
    const [bx, bz] = W(s.x, s.z, th, 0, 2.2); member(cl, "ironball", CD.ball(0.55), { x: bx, y: top + 0.56, z: bz, yaw: 0, density: 120, kind: "stone", friction: 0.6, rest: 0.1, ccd: true });
    return cl;
  };
  // a big carved stone ball resting on a natural slope: nudge it and it rolls down the hill (it returns once you are far away)
  const boulder = () => {
    for (let t = 0; t < 3000; t++) {
      const a = rng() * TAU, d = Math.sqrt(rng()) * (kit.BR - 34), x = Math.cos(a) * d, z = Math.sin(a) * d;
      const gx = H(x + 2, z) - H(x - 2, z), gz = H(x, z + 2) - H(x, z - 2), gl = Math.hypot(gx, gz) / 4; if (gl < 0.07 || gl > 0.38) continue;
      const dx = -gx / (gl * 4), dz = -gz / (gl * 4); let ok = kit.free(x, z, 2.6, { slope: 1.3 });
      for (let s = 2; ok && s <= 15; s += 2.5) if (!kit.free(x + dx * s, z + dz * s, 1.5, { slope: 1.3, onRoad: true, noRay: s > 8 })) ok = false;
      if (!ok) continue;
      const cl = newCluster("boulder", x, z, 5), y = H(x, z) + 1.17;
      member(cl, "boulder", CD.ball(1.15), { x, y, z, yaw: rng() * TAU, density: 100, kind: "stone", friction: 0.8, rest: 0.05, ld: 0.02, ad: 0.15, ccd: true });
      for (const sg of [-1, 1]) { const cx = x + dx * 1.35 - dz * sg * 0.7, cz = z + dz * 1.35 + dx * sg * 0.7, cy = H(cx, cz); kit.deco.add("stone", [{ g: new RoundedBoxGeometry(1.3, 0.5, 0.7, 2, 0.06), c: stoneC, m: new THREE.Matrix4().makeTranslation(cx, cy + 0.12, cz).multiply(new THREE.Matrix4().makeRotationY(Math.atan2(dx, dz))) }], cx, cz); }
      kit.claim(x, z, 4); kit.claim(x + dx * 11, z + dz * 11, 7);
      for (let k = 1; k <= 5; k++) collect.ground("coin", x + dx * (4 + k * 2.6), z + dz * (4 + k * 2.6));
      return cl;
    }
    return null;
  };
  boulder();
  const _q = new THREE.Quaternion(), _v = new THREE.Vector3();
  function pinFlame(m) {   // keep the flame on top of a standing pin; it goes out when the pin is knocked flat
    if (!m.flame) return; const t = m.body.translation(), r = m.body.rotation(); _q.set(r.x, r.y, r.z, r.w); _v.set(0, 0.5, 0).applyQuaternion(_q);
    fx().flames.move(m.flame, t.x + _v.x, t.y + _v.y, t.z + _v.z); fx().flames.set(m.flame, _v.y > 0.3);
  }

  // ------------------------------------------------------------------ placement of the vignettes
  const plan = [
    ["pots", potPyramid, 6.2, 4], ["crates", crateTower, 4.6, 0], ["lotas", lotaRows, 5.0, 0], ["coconuts", coconutPile, 4.4, 0], ["bricks", brickWall, 5.6, 0], ["stones", stoneStack, 4.0, 0],
    ["chai", chaiStall, 6.2, 0], ["pots", potPyramid, 5.4, 3], ["crates", crateTower, 4.2, 3], ["bricks", brickWall, 5.0, 0], ["cricket", cricketPitch, 9.0, 0], ["pins", pinAlley, 5.0, 0], ["stones", stoneStack, 4.0, 0],
    ["coconuts", coconutPile, 4.4, 0], ["lotas", lotaRows, 5.0, 0], ["pots", potPyramid, 5.4, 3], ["crates", crateTower, 4.6, 0],
  ];
  const built = {};
  for (const [name, fn, r, arg] of plan) {
    // beside a road first (so players find them), then anywhere out in the open
    let spot = kit.findSpot({ r, road: "beside", gap: 2.5, slope: 0.28, tries: 90, minFromCar: 0 }) || kit.findSpot({ r, slope: 0.3, tries: 120 });
    if (!spot) continue;
    try { if (arg) fn(spot, arg); else fn(spot); built[name] = (built[name] || 0) + 1; } catch (e) { console.error("[props] " + name + " failed", e); }
  }

  // ------------------------------------------------------------------ per-frame upkeep
  const zr = ctx.zones.map((z) => ({ x: z.x, z: z.z, r: z.radius + 1.6 }));
  let sweepT = 0;
  const api = {
    clusters, built,
    update(dt, t) {
      frame++; awakeN = 0; awakeList.length = 0;
      if ((frame & 7) === 1) {   // only poll bodies of clusters near the car (or already disturbed); sleeping far-away stacks cost nothing
        const car0 = (ctx.focus || ctx.vehicle.state).position;
        for (const cl of clusters) { const act = cl.dirty || Math.hypot(car0.x - cl.x, car0.z - cl.z) < cl.r + 26; if (act !== cl.active) { cl.active = act; for (const m of cl.members) m.it.skip = !act; } }
      }
      for (const k in sets) sets[k].update(dt);
      // too many bodies awake at once: put the nearly-still ones to sleep
      if (awakeN > 120) for (const m of awakeList) { const v = m.body.linvel(); if (v.x * v.x + v.y * v.y + v.z * v.z < 0.5) m.body.sleep(); }
      sweepT += dt; if (sweepT < 0.5) return; const dts = sweepT; sweepT = 0;
      const car = (ctx.focus || ctx.vehicle.state).position;
      for (const cl of clusters) {
        if (!cl.dirty) continue;
        let anyAwake = false;
        for (const m of cl.members) {
          if (m.broken || m.banished) continue;
          const asleep = m.body.isSleeping(); if (!asleep) anyAwake = true;
          const p = m.body.translation();
          if (p.y < H(p.x, p.z) - 6 || Math.hypot(p.x, p.z) > kit.BR + 4) { banish(m); continue; }
          let inZone = false; for (const z of zr) if ((p.x - z.x) * (p.x - z.x) + (p.z - z.z) * (p.z - z.z) < z.r * z.r) { inZone = true; break; }
          if (inZone && asleep) { m.zoneT += dts; if (m.zoneT > 5) banish(m); } else m.zoneT = 0;
        }
        const far = Math.hypot(car.x - cl.x, car.z - cl.z);
        if (!anyAwake && cl.restSince < 0) cl.restSince = t;
        if (far > 80 && t - cl.dirtyAt > 10) resetCluster(cl);
        else if (far > 38 && !anyAwake && cl.restSince >= 0 && t - cl.restSince > 45) resetCluster(cl);
      }
    },
    resetAll() { for (const cl of clusters) if (cl.dirty) resetCluster(cl); },
    // a wall of breakable clay pots (cols x rows) standing on a floor at height baseY, centred at (x,z) facing yaw (used to bar the secret room)
    potWall(x, z, yaw, cols, rows, baseY) {
      const cl = newCluster("secret-pots", x, z, cols * 0.4 + 2);
      for (let r = 0; r < rows; r++) for (let k = 0; k < cols - (r % 2 ? 1 : 0); k++) {
        const lx = (k - (cols - 1) / 2 + (r % 2 ? 0.5 : 0)) * 0.64, [px, pz] = W(x, z, yaw, lx, 0);
        member(cl, "pot", CD.cylinder(0.28, 0.3), { x: px, y: baseY + 0.31 + r * 0.58, z: pz, yaw: rng() * TAU, density: 30, kind: "pot", friction: 0.6, rest: 0.1, breakDv: 3.4, color: pick([0xffffff, 0xfff0e0, 0xf5d0b8, 0xffe2cc]), shardCols: [0xf58a4e, 0xb24a26, 0xffeed0, 0x8a3418] });
      }
      return cl;
    },
    dispose() {},
  };
  kit.on("progress:reset", () => api.resetAll());
  return api;
}

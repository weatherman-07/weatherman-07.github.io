// The Ramlila maidan: two stepped stone plinths facing each other across a flat festival ground, ringed by a low wall with gates (the avenue and the
// east/west roads pass through), stone bleachers, a mela of market stalls behind each plinth, and strings of fairy lights.
// Everything derives from ARENA (world-layout.js): move or resize the constant and this builds elsewhere. The colossi are the show module's job.
import * as THREE from "three";
import { Mesher, finish, TAU, lerp, clamp, mulberry32 } from "./world-util.js";
import { C, kuta } from "./world-gopuram.js";
import { diya } from "./world-ruins.js";
import { createStringSet } from "./world-props.js";
import { ARENA, ARENA_AXIS, ARENA_GATES, arenaAt } from "./world-layout.js";

const EM = { emit: 3.4, jit: 0, aob: 0, gao: 0, dirt: 0, vari: 0, bev: 0, wet: 0 };
const GOLD = 0xe0aa2a, facePlus = (fx, fz, tx, tz) => Math.atan2(tx - fx, tz - fz);
const lampAt = (env, m, lx, ly, lz, o) => { const w = m.toWorld(lx, ly, lz, new THREE.Vector3()); env.lamp(w.x, w.y, w.z, Object.assign({ color: 0xffb347, intensity: 1.1, distance: 10, glow: 0.8, flicker: 0.4 }, o)); };

// one stepped plinth. Local frame: origin on the floor at the plinth centre, +z = front (steps), x across (width), y up.
function plinth(env, cx, cz, yaw, sgn) {
  const A = ARENA, W = A.plinthW, D = A.plinthD, TOP = A.plinthH;
  const m = new Mesher({ ground: env.H, noise: env.noise, seed: 1710 + sgn, def: { moss: 0.3, bev: 0.07 } }), gm = new Mesher({ ground: env.H, noise: env.noise, seed: 1720 + sgn, def: { moss: 0, bev: 0.03, aob: 0.1, gao: 0, dirt: 0, wet: 0.1 } });
  m.place(cx, A.floor, cz, yaw); gm.place(cx, A.floor, cz, yaw);
  const st = C.stone, stD = C.stoneD, stL = C.stoneL;
  // foundation, moulded base, body with carved niches, frieze, cornice slab (its top is exactly plinthTop)
  m.boxb(0, -1.8, 0, W + 2.6, 1.9, D + 2.6, stD, { moss: 0.5 });
  m.boxb(0, 0, 0, W + 1.8, 0.5, D + 1.8, stD, { moss: 0.4, mason: [1.6, 0.5] });
  m.boxb(0, 0.5, 0, W + 1.1, 0.42, D + 1.1, st, { moss: 0.35, mason: [1.6, 0.5] });
  m.boxb(0, 0.92, 0, W + 0.5, 0.3, D + 0.5, stL, { moss: 0.3 });
  m.boxb(0, 1.22, 0, W, 1.15, D, st, { mason: [1.5, 0.58], moss: 0.3, seg: 4 });
  m.boxb(0, 2.62, 0, W + 1.0, TOP - 2.62, D + 1.0, 0xe2d6b4, { moss: 0.2, bev: 0.1 });
  m.colBox(0, 0.65, 0, W + 1.8, 1.3, D + 1.8, { col: "stone" }); m.colBox(0, 2.125, 0, W + 1.0, 1.75, D + 1.0, { col: "stone" });
  for (let i = 0; i < 18; i++) { const x = -W / 2 + 0.45 + i * (W - 0.9) / 17, c = i % 2 ? C.verm : C.ochre; m.boxb(x, 2.37, D / 2 + 0.02, 0.8, 0.25, 0.14, c, { bev: 0, aob: 0, moss: 0 }); m.boxb(x, 2.37, -D / 2 - 0.02, 0.8, 0.25, 0.14, c, { bev: 0, aob: 0, moss: 0 }); }
  for (let i = 0; i < 13; i++) for (const s of [-1, 1]) { const z = -D / 2 + 0.45 + i * (D - 0.9) / 12; m.boxb(s * (W / 2 + 0.02), 2.37, z, 0.14, 0.25, 0.8, i % 2 ? C.ochre : C.verm, { bev: 0, aob: 0, moss: 0 }); }
  // niches with a lamp in each (sides and back)
  const niche = (x, z, ry) => { m.boxb(x, 1.35, z, ry ? 0.14 : 1.1, 0.9, ry ? 1.1 : 0.14, C.dark, { aob: 0 }); const f = 0.08; m.boxb(x + (ry ? Math.sign(x) * f : 0), 1.42, z + (ry ? 0 : -f), 0.2, 0.22, 0.2, 0xffb347, EM); lampAt(env, m, x + (ry ? Math.sign(x) * 0.4 : 0), 1.8, z + (ry ? 0 : -0.4), { intensity: 0.55, distance: 6, glow: 0.45, flicker: 0.6 }); };
  for (const s of [-1, 1]) for (const z of [-3.6, 0, 3.6]) niche(s * (W / 2 + 0.01), z, 1);
  for (const x of [-6, -2, 2, 6]) niche(x, -D / 2 - 0.01, 0);
  // corner lamp posts on the deck
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * (W / 2 + 0.15), z = sz * (D / 2 + 0.15);
    m.boxb(x, TOP, z, 0.7, 1.3, 0.7, C.stoneL, { moss: 0.25, bev: 0.08 }); m.boxb(x, TOP + 1.3, z, 0.95, 0.2, 0.95, C.cream, { moss: 0.2 });
    m.boxb(x, TOP + 1.5, z, 0.46, 0.6, 0.46, 0xffb347, EM); m.cone(x, TOP + 2.1, z, 0.5, 0.42, 4, 0x6a3a1c, {}); gm.sph(x, TOP + 2.55, z, 0.1, 0.1, 0.1, GOLD, {}, 5, 4);
    lampAt(env, m, x, TOP + 1.8, z, { intensity: 1.4, distance: 13, glow: 1.0, flicker: 0.35 });
  }
  // steps up the front (4 treads + the deck), cheek walls, lamp rows
  const SW = 9.4, rise = TOP / (A.steps), tread = 0.95;
  for (let i = 1; i < A.steps; i++) {
    const h = rise * i, zc = D / 2 + 0.5 + tread * (A.steps - 1 - i) + tread / 2;
    m.boxb(0, -0.45, zc, SW, h + 0.45, tread + 0.04, i % 2 ? st : stL, { mason: [1.5, 0.5], moss: 0.3, bev: 0.05, col: "stone" });
    for (const s of [-1, 1]) m.boxb(s * (SW / 2 + 0.45), -0.45, zc, 0.9, h + 0.95, tread + 0.04, stD, { moss: 0.4, bev: 0.05, col: "stone" });
    for (let k = 0; k <= 5; k++) { const x = -SW / 2 + 0.55 + k * (SW - 1.1) / 5; diya(env, m, x, h, zc + tread / 2 - 0.18, { light: false }); }
    for (const s of [-1, 1]) diya(env, m, s * (SW / 2 + 0.45), h + 0.5, zc, { light: i === 2 });
  }
  m.boxb(0, -0.45, D / 2 + 0.5 + tread * (A.steps - 1) + 0.3, SW + 2.6, 0.3, 0.7, stD, { moss: 0.5, bev: 0.05 });
  for (const s of [-1, 1]) { const x = s * (SW / 2 + 0.45), zc = D / 2 + 0.5 + tread * (A.steps - 1) + 0.0; m.boxb(x, -0.45, zc + 0.2, 1.0, 1.7, 0.9, C.stoneL, { moss: 0.3, col: "stone" }); m.boxb(x, 1.25, zc + 0.2, 0.55, 0.55, 0.55, 0xffb347, EM); m.cone(x, 1.8, zc + 0.2, 0.46, 0.38, 4, 0x6a3a1c, {}); lampAt(env, m, x, 1.5, zc + 0.2, { intensity: 1.1, distance: 10, glow: 0.8 }); }
  for (let i = 0; i < 12; i++) { const x = -W / 2 - 0.2 + i * (W + 0.4) / 11; diya(env, m, x, TOP, D / 2 + 0.38, { light: i % 4 === 1 }); }
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) { const z = -D / 2 + 0.5 + i * (D - 1) / 6; diya(env, m, s * (W / 2 + 0.38), TOP, z, { light: i === 3 }); }
  finish(env, m, env.mats.struct, { name: "arena-plinth" }); finish(env, gm, env.mats.gold, { name: "arena-plinth-gold", receive: false });
  env.keepOut.push({ x: cx, z: cz, r: 12 });
}

// closed path around the rounded rectangle, sampled every ~`step` m: [{x,z,tx,tz}] (arena frame -> world)
function ringPoints(inset, step) {
  const A = ARENA, hl = A.halfL - inset, hw = A.halfW - inset, cr = Math.max(0.5, A.corner - inset), pts = [], arc = (cu, cv, a0, a1) => { const n = Math.max(2, Math.round(cr * Math.abs(a1 - a0) / step)); for (let k = 1; k <= n; k++) { const a = lerp(a0, a1, k / n); pts.push([cu + Math.cos(a) * cr, cv + Math.sin(a) * cr]); } };
  const line = (u0, v0, u1, v1) => { const n = Math.max(1, Math.round(Math.hypot(u1 - u0, v1 - v0) / step)); for (let k = 1; k <= n; k++) pts.push([lerp(u0, u1, k / n), lerp(v0, v1, k / n)]); };
  pts.push([-hl + cr, -hw]);
  line(-hl + cr, -hw, hl - cr, -hw); arc(hl - cr, -hw + cr, -Math.PI / 2, 0); line(hl, -hw + cr, hl, hw - cr); arc(hl - cr, hw - cr, 0, Math.PI / 2); line(hl - cr, hw, -hl + cr, hw); arc(-hl + cr, hw - cr, Math.PI / 2, Math.PI); line(-hl, hw - cr, -hl, -hw + cr); arc(-hl + cr, -hw + cr, Math.PI, Math.PI * 1.5);
  return pts.map(([u, v]) => arenaAt(u, v));
}
const inGate = (u, v, pad = 0) => ARENA_GATES.some((g) => (Math.abs(g.v) > ARENA.halfW - 1 ? Math.abs(u - g.u) < g.w + pad && Math.abs(v - g.v) < 3 + pad : Math.abs(v - g.v) < g.w + pad && Math.abs(u - g.u) < 3 + pad));
const toArena = (x, z) => { const dx = x - ARENA.x, dz = z - ARENA.z; return [dx * ARENA_AXIS.ax + dz * ARENA_AXIS.az, dx * ARENA_AXIS.px + dz * ARENA_AXIS.pz]; };

// market stall: counter, back shelf, striped awning with scalloped valance, goods, a hanging lantern. front = local +z
function stall(env, m, x, z, yaw, k, rnd) {
  const pal = [[C.saff, C.cream], [C.verm, C.ochre], [C.teal, C.cream], [C.ochre, C.verm], [0xb83a8a, C.cream]][k % 5], wood = 0x5a3f28, y = env.H(x, z);
  m.place(x, y, z, yaw);
  m.boxb(0, -0.2, 0.9, 3.8, 1.15, 0.85, wood, { moss: 0, bev: 0.03, wet: 0.5, col: "wood" }); m.boxb(0, 0.9, 0.9, 4.0, 0.1, 1.0, 0x7a5a38, { moss: 0, bev: 0.02 });
  m.boxb(0, -0.2, -1.1, 3.8, 2.0, 0.3, 0x4a3320, { moss: 0, bev: 0.03, col: "wood" });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.cyl(sx * 1.95, -0.2, sz * 1.35, 0.07, 0.08, 2.95, 5, wood, { moss: 0, bev: 0 });
  // awning: two sloped slabs in alternating stripes + a scalloped valance
  for (let i = 0; i < 8; i++) { const sx = -1.75 + i * 0.5, c = i % 2 ? pal[1] : pal[0]; m.box(sx, 2.95, -0.1, 0.5, 0.07, 3.3, c, { rx: 0.16, bev: 0, aob: 0, moss: 0, wet: 0.5 }); m.quad([sx - 0.25, 2.62, 1.5], [sx + 0.25, 2.62, 1.5], [sx, 2.28, 1.57], [sx, 2.28, 1.57], c, { double: true }); }
  m.boxb(0, 2.35, -1.3, 4.1, 0.6, 0.12, pal[0], { bev: 0, moss: 0 });
  // goods: pots, fruit, bangles, sweets
  const goods = [0xc2271a, 0xe2a020, 0x3d8a82, 0xffd23a, 0xff5a9a, 0x8a3a24, 0xefe9d6];
  for (let i = 0; i < 9; i++) { const gx = -1.6 + i * 0.4 + (rnd() - 0.5) * 0.1, c = goods[(i + k) % goods.length]; if (i % 3 === 0) m.sph(gx, 1.1, 0.95, 0.15, 0.16, 0.15, c, { bev: 0 }, 5, 4); else if (i % 3 === 1) m.cyl(gx, 1.0, 0.95, 0.1, 0.13, 0.26, 6, c, { bev: 0, moss: 0 }); else m.boxb(gx, 1.0, 0.95, 0.24, 0.2, 0.24, c, { bev: 0, moss: 0 }); }
  m.boxb(0, 2.0, 1.45, 0.34, 0.46, 0.34, 0xffa640, EM); m.cyl(0, 2.45, 1.45, 0.01, 0.01, 0.3, 3, 0x1a1410, { bev: 0, moss: 0 });
  if (k % 2 === 0) lampAt(env, m, 0, 1.9, 1.6, { intensity: 0.9, distance: 8, glow: 0.7, flicker: 0.5 });
  m.colBox(0, 0.4, 0.3, 4.0, 1.4, 2.6, { col: "wood" });
}

export function buildArena(env) {
  const { H, noise, level } = env, A = ARENA, rnd = mulberry32(1700), Q = level === "low" ? 0.5 : 1;
  // ---------- the two plinths, facing each other ----------
  const rv = arenaAt(-A.plinthOff, 0), rm = arenaAt(A.plinthOff, 0);
  plinth(env, rv.x, rv.z, facePlus(rv.x, rv.z, rm.x, rm.z), 1); plinth(env, rm.x, rm.z, facePlus(rm.x, rm.z, rv.x, rv.z), 2);

  // ---------- perimeter wall with gates, pilaster posts, bleachers ----------
  const m = new Mesher({ ground: H, noise, seed: 1730, def: { moss: 0.35, bev: 0.06 } }), gm = new Mesher({ ground: H, noise, seed: 1731, def: { moss: 0, bev: 0.03, aob: 0.1, gao: 0, dirt: 0, wet: 0.1 } });
  m.place(0, 0, 0, 0); gm.place(0, 0, 0, 0);
  const ring = ringPoints(0, 3.6), S = createStringSet(env, { name: "arena", lampEvery: 3 }), posts = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length], mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, [u, v] = toArena(mx, mz), len = Math.hypot(b.x - a.x, b.z - a.z), ry = Math.atan2(-(b.z - a.z), b.x - a.x);
    if (len < 0.5 || inGate(u, v, 0)) continue;
    const y = H(mx, mz);
    m.boxb(mx, y - 0.6, mz, len + 0.05, 1.65, 0.72, i % 2 ? 0x7a6e5e : 0x85796a, { ry, mason: [1.4, 0.55], moss: 0.45, col: "stone", bev: 0 });
    m.boxb(mx, y + 1.05, mz, len + 0.12, 0.16, 0.98, 0xa49680, { ry, moss: 0.3, bev: 0 });
  }
  const postEvery = 3;                                              // a pilaster + string pole every ~11 m
  for (let i = 0; i < ring.length; i += postEvery) {
    const a = ring[i], [u, v] = toArena(a.x, a.z); if (inGate(u, v, 1.2)) continue;
    const y = H(a.x, a.z); m.boxb(a.x, y - 0.6, a.z, 0.95, 2.35, 0.95, C.cream, { moss: 0.25, bev: 0.08 }); m.boxb(a.x, y + 1.75, a.z, 1.15, 0.18, 1.15, 0xa49680, { moss: 0.2 });
    m.boxb(a.x, y + 1.93, a.z, 0.4, 0.55, 0.4, 0xffb347, EM); m.cone(a.x, y + 2.48, a.z, 0.42, 0.34, 4, 0x6a3a1c, {});
    if ((i / postEvery) % 2 === 0) env.lamp(a.x, y + 2.2, a.z, { color: 0xffb347, intensity: 1.0, distance: 11, glow: 0.8, flicker: 0.4 });
    posts.push(S.pole(a.x, a.z, 4.4));
  }
  // gates: two pilasters with kuta caps, a lintel garland rail and lamps
  for (const g of ARENA_GATES) {
    const side = Math.abs(g.v) > A.halfW - 1;
    for (const s of [-1, 1]) {
      const p = side ? arenaAt(g.u + s * (g.w + 0.6), g.v) : arenaAt(g.u, g.v + s * (g.w + 0.6)), y = H(p.x, p.z), ry = side ? 0 : Math.PI / 2;
      m.boxb(p.x, y - 0.6, p.z, 1.5, 4.6, 1.5, C.stone, { mason: [1.3, 0.6], moss: 0.35, col: "stone" }); m.boxb(p.x, y + 3.9, p.z, 1.9, 0.35, 1.9, C.cream, { moss: 0.25 });
      kuta(m, p.x, y + 4.25, p.z, 1.3, 0.9, s > 0 ? C.saff : C.verm, { ry, door: false, lamp: false }); gm.sph(p.x, y + 5.75, p.z, 0.16, 0.2, 0.16, GOLD, {}, 6, 4);
      m.boxb(p.x, y + 2.6, p.z, 0.5, 0.7, 0.5, 0xffb347, EM); env.lamp(p.x, y + 3.0, p.z, { color: 0xffb347, intensity: 1.3, distance: 12, glow: 0.9, flicker: 0.35 });
    }
  }
  // bleachers: stone tiers hugging the inside of both long sides, broken by the avenue gates
  const bleach = (u0, u1, v0, dir) => {
    const mid = arenaAt((u0 + u1) / 2, v0), len = u1 - u0, ry = Math.atan2(-ARENA_AXIS.az, ARENA_AXIS.ax);
    for (let t = 0; t < 3; t++) {
      const off = 1.0 + (2 - t) * 1.05, p = arenaAt((u0 + u1) / 2, v0 + dir * -off * 1.0), h = 0.5 * (t + 1), y = H(p.x, p.z);
      m.boxb(p.x, y - 0.4, p.z, len, h + 0.4, 1.05, t % 2 ? 0x8a7d68 : 0x7a6e5e, { ry, mason: [1.5, 0.5], moss: 0.35, bev: 0.04, col: "stone" });
      for (let k = 0; k < Math.floor(len / 3.4); k++) { const q = arenaAt(u0 + 1.7 + k * 3.4, v0 + dir * -off), c = (k + t) % 3 === 0 ? C.verm : (k + t) % 3 === 1 ? C.ochre : C.cream; m.boxb(q.x, y + h, q.z, 3.0, 0.07, 0.8, c, { ry, bev: 0, moss: 0, aob: 0, wet: 0.5 }); }
    }
  };
  const gw = 9.5 + 3.5;
  for (const dir of [1, -1]) { const v = dir * A.halfW; if (dir < 0) bleach(-A.halfL + 14, -gw, v, dir); bleach(gw, A.halfL - 14, v, dir); }   // the south-west stand is left out: the Banyan Ruins station sits there
  finish(env, m, env.mats.struct, { name: "arena-wall" }); finish(env, gm, env.mats.gold, { name: "arena-gold", receive: false });

  // ---------- the mela: market stalls behind each plinth, facing the crowd ----------
  const sm = new Mesher({ ground: H, noise, seed: 1740, def: { moss: 0.1, bev: 0.02, wet: 0.5 } });
  let k = 0;
  for (const end of [-1, 1]) for (const [u, face] of [[end * (A.halfL - 6), -end], [end * (A.halfL - 13.5), end]]) for (const v of [-19, -12.5, -6, 8, 14.5, 21]) {
    if (Math.abs(v) > A.halfW - 3) continue; const g = ARENA_GATES.find((q) => Math.sign(q.u) === end && Math.abs(q.u) > 1); if (g && Math.abs(v - g.v) < g.w + 3.2) continue;
    const p = arenaAt(u, v), t = arenaAt(u + face * 10, v); if (env.S.roadEdge(p.x, p.z) < 3.8) continue; stall(env, sm, p.x, p.z, facePlus(p.x, p.z, t.x, t.z), k++, rnd);
  }
  finish(env, sm, env.mats.struct, { name: "arena-stalls" });

  // ---------- fairy lights round the wall, across the field and above the stalls ----------
  for (let i = 0; i < posts.length; i++) { const a = posts[i], b = posts[(i + 1) % posts.length]; if (Math.hypot(a[0] - b[0], a[2] - b[2]) > 16) continue; S.link(a, b, { sag: 0.55, flags: i % 2 === 0, lanterns: 5 }); }
  const cross = (u0, v0, u1, v1, h) => { const p = arenaAt(u0, v0), q = arenaAt(u1, v1); const a = S.pole(p.x, p.z, h), b = S.pole(q.x, q.z, h); S.link(a, b, { sag: 1.6, flags: true, step: 1.0, lanterns: 6 }); };
  for (const end of [-1, 1]) { cross(end * (A.halfL - 4), -A.halfW + 4, end * (A.halfL - 4), -8, 6.5); cross(end * (A.halfL - 4), 6, end * (A.halfL - 4), A.halfW - 4, 6.5); cross(end * (A.halfL - 16), -A.halfW + 4, end * (A.halfL - 16), -8, 6.5); cross(end * (A.halfL - 16), 6, end * (A.halfL - 16), A.halfW - 4, 6.5); }
  S.finalize();

  // keep-out for the stall belts and the gate approaches (the open field itself is covered in world.js)
  for (const end of [-1, 1]) for (let v = -20; v <= 20; v += 10) { const p = arenaAt(end * (A.halfL - 10), v); env.keepOut.push({ x: p.x, z: p.z, r: 8 }); }
}

// rings the life agent can walk: inside the wall, round each plinth, and the two stall belts
export function arenaWalkPaths() {
  const A = ARENA, ring = (inset, step = 6) => ringPoints(inset, step).map((p) => ({ x: p.x, z: p.z }));
  const rect = (cu, hw, hd) => [[cu - hd, -hw], [cu + hd, -hw], [cu + hd, hw], [cu - hd, hw], [cu - hd, -hw]].map(([u, v]) => arenaAt(u, v)).map((p) => ({ x: p.x, z: p.z }));
  return [{ points: ring(5), width: 4 }, { points: rect(-A.plinthOff, A.plinthW / 2 + 5, A.plinthD / 2 + 8), width: 3 }, { points: rect(A.plinthOff, A.plinthW / 2 + 5, A.plinthD / 2 + 8), width: 3 },
    { points: [-A.halfL + 8, -A.halfL + 8].map((u, i) => arenaAt(u, i ? A.halfW - 6 : -A.halfW + 6)).map((p) => ({ x: p.x, z: p.z })), width: 3 }, { points: [A.halfL - 8, A.halfL - 8].map((u, i) => arenaAt(u, i ? A.halfW - 6 : -A.halfW + 6)).map((p) => ({ x: p.x, z: p.z })), width: 3 }];
}

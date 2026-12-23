// The Ramlila maidan: two low stage plinths facing each other across a flat festival ground, two tall ziggurat plinths for the Ravana and Ram colossi in the
// north corners, a low wall with gates (the avenue and the east/west roads pass through), stone bleachers, a mela of market stalls and strings of fairy lights.
// Everything derives from ARENA (world-layout.js): move or resize the constant and this builds elsewhere. The colossi themselves are the show module's job.
import * as THREE from "three";
import { Mesher, finish, TAU, lerp, clamp, mulberry32 } from "./world-util.js";
import { C, kuta } from "./world-gopuram.js";
import { diya } from "./world-ruins.js";
import { createStringSet } from "./world-props.js";
import { ARENA, ARENA_AXIS, ARENA_GATES, COL, arenaAt, nearColossus } from "./world-layout.js";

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
  m.boxb(0, 1.22, 0, W, 1.4, D, st, { mason: [1.5, 0.58], moss: 0.3, seg: 4 });
  m.boxb(0, 2.62, 0, W + 1.0, TOP - 2.62, D + 1.0, 0xe2d6b4, { moss: 0.2, bev: 0.1 });
  m.colBox(0, 0.65, 0, W + 1.8, 1.3, D + 1.8, { col: "stone" }); m.colBox(0, 2.125, 0, W + 1.0, 1.75, D + 1.0, { col: "stone" });
  for (let i = 0; i < 18; i++) { const x = -W / 2 + 0.45 + i * (W - 0.9) / 17, c = i % 2 ? C.verm : C.ochre; m.boxb(x, 2.37, D / 2 + 0.02, 0.8, 0.25, 0.14, c, { bev: 0, aob: 0, moss: 0 }); m.boxb(x, 2.37, -D / 2 - 0.02, 0.8, 0.25, 0.14, c, { bev: 0, aob: 0, moss: 0 }); }
  for (let i = 0; i < 13; i++) for (const s of [-1, 1]) { const z = -D / 2 + 0.45 + i * (D - 0.9) / 12; m.boxb(s * (W / 2 + 0.02), 2.37, z, 0.14, 0.25, 0.8, i % 2 ? C.ochre : C.verm, { bev: 0, aob: 0, moss: 0 }); }
  // niches with a lamp in each (sides and back)
  const niche = (x, z, ry) => { m.boxb(x, 1.35, z, ry ? 0.14 : 1.1, 0.9, ry ? 1.1 : 0.14, C.dark, { aob: 0 }); const f = 0.08; m.boxb(x + (ry ? Math.sign(x) * f : 0), 1.42, z + (ry ? 0 : -f), 0.2, 0.22, 0.2, 0xffb347, EM); lampAt(env, m, x + (ry ? Math.sign(x) * 0.4 : 0), 1.8, z + (ry ? 0 : -0.4), { intensity: 0.55, distance: 6, glow: 0.45, flicker: 0.6 }); };
  for (const s of [-1, 1]) for (const z of [-3.6, 0, 3.6]) niche(s * (W / 2 + 0.01), z, 1);
  for (const x of [-6, -2, 2, 6]) niche(x, -D / 2 - 0.01, 0);
  // corner lamp posts on the rim of the cornice slab: they stand outside the W x D deck, which stays flat and bare for the fight
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * (W / 2 + 0.25), z = sz * (D / 2 + 0.25);
    m.boxb(x, TOP, z, 0.5, 1.3, 0.5, C.stoneL, { moss: 0.25, bev: 0.06 }); m.boxb(x, TOP + 1.3, z, 0.8, 0.2, 0.8, C.cream, { moss: 0.2 });
    m.boxb(x, TOP + 1.5, z, 0.4, 0.6, 0.4, 0xffb347, EM); m.cone(x, TOP + 2.1, z, 0.46, 0.42, 4, 0x6a3a1c, {}); gm.sph(x, TOP + 2.55, z, 0.1, 0.1, 0.1, GOLD, {}, 5, 4);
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
  for (let i = 0; i < 12; i++) { const x = -W / 2 + 0.7 + i * (W - 1.4) / 11; diya(env, m, x, TOP, D / 2 + 0.3, { light: i % 4 === 1 }); }
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) { const z = -D / 2 + 0.9 + i * (D - 1.8) / 6; diya(env, m, s * (W / 2 + 0.3), TOP, z, { light: i === 3 }); }
  finish(env, m, env.mats.struct, { name: "arena-plinth" }); finish(env, gm, env.mats.gold, { name: "arena-plinth-gold", receive: false });
  env.keepOut.push({ x: cx, z: cz, r: 12 });
}

// a colossus plinth: three receding tiers (a small ziggurat) under a flat deck for a 30 m figure, one wide stair on the front (the side facing the other
// colossus), lamp rows on every ledge, corner lantern pillars and niche lamps. Local frame as plinth(): origin on the floor at the centre, +z = front, x across.
// The deck (colW x colD at y = colH) is kept clear: only the four corner pillars stand on the slab's rim, outside the deck rectangle.
function colossusPlinth(env, cx, cz, yaw, sgn) {
  const A = ARENA, TOP = A.colH, { N, tread, rise, SW, W1, D1, W2, D2, W3, D3, WS, DS, DW, DD } = COL;
  const h1 = TOP * 0.28, y1 = h1 + 0.3, y2 = y1 + TOP * 0.25, y3 = y2 + 0.3, hs = TOP * 0.13, ys = TOP - hs;          // tier tops: y1 (tier 1 ledge), y3 (tier 2 ledge), slab at ys..TOP
  const m = new Mesher({ ground: env.H, noise: env.noise, seed: 1750 + sgn, def: { moss: 0.3, bev: 0.07 } }), gm = new Mesher({ ground: env.H, noise: env.noise, seed: 1760 + sgn, def: { moss: 0, bev: 0.03, aob: 0.1, gao: 0, dirt: 0, wet: 0.1 } });
  m.place(cx, A.floor, cz, yaw); gm.place(cx, A.floor, cz, yaw);
  const st = C.stone, stD = C.stoneD, stL = C.stoneL, mason = { mason: [1.5, 0.58], moss: 0.3, seg: 4 };
  // tiers: foundation, moulded foot, three bodies with cap courses, corbel and the cornice slab (its top is exactly colossusTop)
  m.boxb(0, -1.8, 0, W1 + 0.8, 1.9, D1 + 0.8, stD, { moss: 0.5 });
  m.boxb(0, 0, 0, W1 + 0.6, 0.45, D1 + 0.6, stD, { moss: 0.4, mason: [1.6, 0.5] });
  m.boxb(0, 0.45, 0, W1, h1 - 0.45, D1, st, mason); m.boxb(0, h1, 0, W1 + 0.5, 0.3, D1 + 0.5, stL, { moss: 0.25 });
  m.boxb(0, y1, 0, W2, y2 - y1, D2, st, mason); m.boxb(0, y2, 0, W2 + 0.5, 0.3, D2 + 0.5, stL, { moss: 0.25 });
  m.boxb(0, y3, 0, W3, ys - y3, D3, st, Object.assign({}, mason, { moss: 0.25 }));
  m.boxb(0, ys, 0, W3 + 0.5, hs * 0.5, D3 + 0.5, stL, { moss: 0.2 }); m.boxb(0, ys + hs * 0.5, 0, WS, hs * 0.5, DS, 0xe2d6b4, { moss: 0.2, bev: 0.1 });
  m.colBox(0, y1 / 2, 0, W1 + 0.5, y1, D1 + 0.5, { col: "stone" }); m.colBox(0, (y1 + y3) / 2, 0, W2 + 0.5, y3 - y1, D2 + 0.5, { col: "stone" }); m.colBox(0, (y3 + TOP) / 2, 0, WS, TOP - y3, DS, { col: "stone" });
  // painted tile frieze on the top body (skipping the front where the stair block stands) and dentils under the corbel
  const fy = y3 + (ys - y3) * 0.5, tile = (x, z, ry, i) => m.boxb(x, fy, z, ry ? 0.14 : 0.8, 0.28, ry ? 0.8 : 0.14, i % 2 ? C.verm : C.ochre, { bev: 0, aob: 0, moss: 0 });
  for (let i = 0; i < 18; i++) { const x = -W3 / 2 + 0.5 + i * (W3 - 1.0) / 17; tile(x, -D3 / 2 - 0.02, 0, i); if (Math.abs(x) > SW / 2 + 0.9) tile(x, D3 / 2 + 0.02, 0, i); }
  for (let i = 0; i < 13; i++) for (const s of [-1, 1]) tile(s * (W3 / 2 + 0.02), -D3 / 2 + 0.5 + i * (D3 - 1.0) / 12, 1, i);
  const dent = (x, z, ry) => m.boxb(x, ys - 0.17, z, ry ? 0.2 : 0.36, 0.17, ry ? 0.36 : 0.2, C.cream, { bev: 0, aob: 0, moss: 0 });
  for (let x = -W3 / 2 + 0.4; x < W3 / 2 - 0.3; x += 0.72) { dent(x, -D3 / 2 - 0.08, 0); if (Math.abs(x) > SW / 2 + 0.6) dent(x, D3 / 2 + 0.08, 0); }
  for (let z = -D3 / 2 + 0.4; z < D3 / 2 - 0.3; z += 0.72) for (const s of [-1, 1]) dent(s * (W3 / 2 + 0.08), z, 1);
  // niches in the first tier (dark plaque + a lit lamp), a lamp in every other one
  const niche = (x, z, nx, nz, lit) => {
    m.boxb(x + nx * 0.01, 0.55, z + nz * 0.01, nx ? 0.14 : 1.1, 0.85, nz ? 0.14 : 1.1, C.dark, { aob: 0 }); m.boxb(x + nx * 0.1, 0.62, z + nz * 0.1, 0.2, 0.22, 0.2, 0xffb347, EM);
    if (lit) lampAt(env, m, x + nx * 0.45, 1.0, z + nz * 0.45, { intensity: 0.5, distance: 6, glow: 0.4, flicker: 0.6 });
  };
  for (const s of [-1, 1]) { for (const z of [-5, 0, 5]) niche(s * (W1 / 2), z, s, 0, z === 0); niche(s * (SW / 2 + 2.9), D1 / 2, 0, 1, false); }
  for (const x of [-7.5, -2.5, 2.5, 7.5]) niche(x, -D1 / 2, 0, -1, Math.abs(x) < 3);
  // corner lantern pillars: two at the front corners of the foot (the back faces the perimeter wall) and four on the deck rim
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    let x = sx * (W1 / 2 + 0.75), z = sz * (D1 / 2 + 0.75);
    if (sz > 0) {
      m.boxb(x, -0.3, z, 0.9, 2.4, 0.9, stL, { moss: 0.3, bev: 0.08, col: "stone" }); m.boxb(x, 2.1, z, 1.15, 0.2, 1.15, C.cream, { moss: 0.2 });
      m.boxb(x, 2.3, z, 0.5, 0.6, 0.5, 0xffb347, EM); m.cone(x, 2.9, z, 0.46, 0.4, 4, 0x6a3a1c, {}); gm.sph(x, 3.35, z, 0.09, 0.09, 0.09, GOLD, {}, 5, 4);
      lampAt(env, m, x, 2.6, z, { intensity: 1.2, distance: 12, glow: 0.9, flicker: 0.35 });
    }
    x = sx * (DW / 2 + 0.45); z = sz * (DD / 2 + 0.45);
    m.boxb(x, TOP, z, 0.9, 1.7, 0.9, stL, { moss: 0.25, bev: 0.08 }); m.boxb(x, TOP + 1.7, z, 1.15, 0.22, 1.15, C.cream, { moss: 0.2 });
    m.boxb(x, TOP + 1.92, z, 0.55, 0.7, 0.55, 0xffb347, EM); m.cone(x, TOP + 2.62, z, 0.55, 0.5, 4, 0x6a3a1c, {}); gm.sph(x, TOP + 3.2, z, 0.12, 0.12, 0.12, GOLD, {}, 5, 4);
    lampAt(env, m, x, TOP + 2.2, z, { intensity: 1.8, distance: 16, glow: 1.1, flicker: 0.3 });
    // a miniature shrine on each corner of the first ledge
    kuta(m, sx * ((W2 / 2 + W1 / 2 + 0.25) / 2), y1, sz * ((D2 / 2 + D1 / 2 + 0.25) / 2), 0.95, 0.75, (sx * sz > 0) ? C.saff : C.verm, { door: false, lamp: false });
  }
  // the stair: 9 treads + the deck, cheek walls, a diya on every tread edge, lamp piers at the foot
  for (let k = 1; k < N; k++) {
    const h = rise * k, top = k === N - 1, d = top ? tread + 0.6 : tread, zc = DS / 2 + (N - 1 - k) * tread + tread / 2 - (top ? 0.3 : 0);
    m.boxb(0, -0.45, zc, SW, h + 0.45, d + 0.04, k % 2 ? st : stL, { mason: [1.5, 0.5], moss: 0.3, bev: 0.05, col: "stone" });
    for (const s of [-1, 1]) m.boxb(s * (SW / 2 + 0.45), -0.45, zc, 0.9, h + 0.95, d + 0.04, stD, { moss: 0.4, bev: 0.05, col: "stone" });
    for (let q = 0; q <= 6; q++) diya(env, m, -SW / 2 + 0.6 + q * (SW - 1.2) / 6, h, zc + d / 2 - 0.2, { light: false });
    for (const s of [-1, 1]) diya(env, m, s * (SW / 2 + 0.45), h + 0.5, zc, { light: k === 3 || k === 7 });
  }
  const zf = DS / 2 + (N - 1) * tread + 0.35;
  m.boxb(0, -0.45, zf, SW + 2.6, 0.75, 0.7, stD, { moss: 0.5, bev: 0.05 });
  for (const s of [-1, 1]) {
    const x = s * (SW / 2 + 0.45); m.boxb(x, -0.45, zf, 1.0, 2.05, 1.0, stL, { moss: 0.3, col: "stone" }); m.boxb(x, 1.6, zf, 1.25, 0.15, 1.25, C.cream, { moss: 0.2 });
    m.boxb(x, 1.75, zf, 0.55, 0.55, 0.55, 0xffb347, EM); m.cone(x, 2.3, zf, 0.46, 0.4, 4, 0x6a3a1c, {}); lampAt(env, m, x, 2.0, zf, { intensity: 1.2, distance: 11, glow: 0.9 });
  }
  // lamp rows: tier 1 ledge, tier 2 ledge, deck rim (the stair opening and the corner shrines stay free)
  const row = (x0, z0, x1, z1, y, step, lit, skip) => {
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / step));
    for (let i = 0; i <= n; i++) { const t = n ? i / n : 0.5, x = lerp(x0, x1, t), z = lerp(z0, z1, t); if (skip && skip(x, z)) continue; diya(env, m, x, y, z, { light: lit > 0 && i % lit === (lit >> 1) }); }
  };
  const ax1 = (W2 / 2 + W1 / 2 + 0.25) / 2, az1 = (D2 / 2 + D1 / 2 + 0.25) / 2, ax2 = (W3 / 2 + W2 / 2 + 0.25) / 2, az2 = (D3 / 2 + D2 / 2 + 0.25) / 2, clear = SW / 2 + 1.2;
  row(-ax1 + 1.2, -az1, ax1 - 1.2, -az1, y1, 1.1, 0); row(-ax1, -az1 + 1.2, -ax1, az1 - 1.2, y1, 1.1, 0); row(ax1, -az1 + 1.2, ax1, az1 - 1.2, y1, 1.1, 0);
  row(-ax1 + 1.2, az1, ax1 - 1.2, az1, y1, 1.1, 0, (x) => Math.abs(x) < clear);
  row(-ax2 + 0.9, -az2, ax2 - 0.9, -az2, y3, 1.1, 0); row(-ax2, -az2 + 0.9, -ax2, az2 - 0.9, y3, 1.1, 0); row(ax2, -az2 + 0.9, ax2, az2 - 0.9, y3, 1.1, 0);
  row(-ax2 + 0.9, az2, ax2 - 0.9, az2, y3, 1.1, 0, (x) => Math.abs(x) < clear);
  const rx = DW / 2 + 0.45, rz = DD / 2 + 0.45;
  row(-rx + 1.2, -rz, rx - 1.2, -rz, TOP, 1.1, 0); row(-rx, -rz + 1.2, -rx, rz - 1.2, TOP, 1.1, 0); row(rx, -rz + 1.2, rx, rz - 1.2, TOP, 1.1, 0);
  row(-rx + 1.2, rz, rx - 1.2, rz, TOP, 1.1, 0, (x) => Math.abs(x) < SW / 2 + 0.6);
  finish(env, m, env.mats.struct, { name: "arena-colossus-plinth" }); finish(env, gm, env.mats.gold, { name: "arena-colossus-gold", receive: false });
  const c0 = m.toWorld(0, 0, 0, new THREE.Vector3()), c1 = m.toWorld(0, 0, DS / 2 + (N - 1) * tread * 0.5 + 1.0, new THREE.Vector3());
  env.keepOut.push({ x: c0.x, z: c0.z, r: 13.5 }, { x: c1.x, z: c1.z, r: 6.5 });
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
  // ---------- the two stage plinths facing each other, and the two colossus plinths at the ends ----------
  const rv = arenaAt(-A.plinthOff, 0), rm = arenaAt(A.plinthOff, 0), cw = arenaAt(-A.colU, A.colV), ce = arenaAt(A.colU, A.colV);
  plinth(env, rv.x, rv.z, facePlus(rv.x, rv.z, rm.x, rm.z), 1); plinth(env, rm.x, rm.z, facePlus(rm.x, rm.z, rv.x, rv.z), 2);
  colossusPlinth(env, cw.x, cw.z, facePlus(cw.x, cw.z, ce.x, ce.z), 1); colossusPlinth(env, ce.x, ce.z, facePlus(ce.x, ce.z, cw.x, cw.z), 2);

  // ---------- perimeter wall with gates, pilaster posts, bleachers ----------
  const m = new Mesher({ ground: H, noise, seed: 1730, def: { moss: 0.35, bev: 0.06 } }), gm = new Mesher({ ground: H, noise, seed: 1731, def: { moss: 0, bev: 0.03, aob: 0.1, gao: 0, dirt: 0, wet: 0.1 } });
  m.place(0, 0, 0, 0); gm.place(0, 0, 0, 0);
  const ring = ringPoints(0, 3.6), S = createStringSet(env, { name: "arena", lampEvery: 3 }), posts = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length], mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, [u, v] = toArena(mx, mz), len = Math.hypot(b.x - a.x, b.z - a.z), ry = Math.atan2(-(b.z - a.z), b.x - a.x);
    if (len < 0.5 || inGate(u, v, 0) || nearColossus(mx, mz, 0.3, false) || nearColossus(a.x, a.z, 0.3, false) || nearColossus(b.x, b.z, 0.3, false)) continue;   // the colossus plinths replace the wall at the two north corners
    const y = H(mx, mz);
    m.boxb(mx, y - 0.6, mz, len + 0.05, 1.65, 0.72, i % 2 ? 0x7a6e5e : 0x85796a, { ry, mason: [1.4, 0.55], moss: 0.45, col: "stone", bev: 0 });
    m.boxb(mx, y + 1.05, mz, len + 0.12, 0.16, 0.98, 0xa49680, { ry, moss: 0.3, bev: 0 });
  }
  const postEvery = 3;                                              // a pilaster + string pole every ~11 m
  for (let i = 0; i < ring.length; i += postEvery) {
    const a = ring[i], [u, v] = toArena(a.x, a.z); if (inGate(u, v, 1.2) || nearColossus(a.x, a.z, 1.2, false)) continue;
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
  const gw = 9.5 + 3.5, nEnd = Math.min(A.halfL - 14, A.colU - COL.run - 3);                       // the north stands stop short of the colossus stairs
  for (const dir of [1, -1]) { const v = dir * A.halfW; if (dir < 0) bleach(-nEnd, -gw, v, dir); bleach(gw, dir < 0 ? nEnd : A.halfL - 14, v, dir); }   // the south-west stand is left out: the Banyan Ruins station sits there
  finish(env, m, env.mats.struct, { name: "arena-wall" }); finish(env, gm, env.mats.gold, { name: "arena-gold", receive: false });

  // ---------- the mela: two market lanes along each end wall (the north halves belong to the colossus plinths), facing the crowd ----------
  const sm = new Mesher({ ground: H, noise, seed: 1740, def: { moss: 0.1, bev: 0.02, wet: 0.5 } });
  let k = 0;
  const offRoad = (u, v) => [[0, 0], [0, 2.4], [0, -2.4], [2, 0], [-2, 0]].every(([du, dv]) => { const p = arenaAt(u + du, v + dv); return env.S.roadEdge(p.x, p.z) > (du || dv ? 0.8 : 3.0); });
  for (const end of [-1, 1]) for (const [u, face] of [[end * (A.halfL - 6), -end], [end * (A.halfL - 13.5), end]]) for (let v = A.halfW - 3.5; v > -A.halfW + 3; v -= 4.8) {
    const g = ARENA_GATES.find((q) => Math.sign(q.u) === end && Math.abs(q.u) > 1); if (g && Math.abs(v - g.v) < g.w + 3.2) continue;
    const p = arenaAt(u, v), t = arenaAt(u + face * 10, v); if (nearColossus(p.x, p.z, 3.6) || !offRoad(u, v)) continue;
    stall(env, sm, p.x, p.z, facePlus(p.x, p.z, t.x, t.z), k++, rnd); env.keepOut.push({ x: p.x, z: p.z, r: 3.6 });
  }
  finish(env, sm, env.mats.struct, { name: "arena-stalls" });

  // ---------- fairy lights round the wall, across the field and above the stalls ----------
  for (let i = 0; i < posts.length; i++) { const a = posts[i], b = posts[(i + 1) % posts.length]; if (Math.hypot(a[0] - b[0], a[2] - b[2]) > 16) continue; S.link(a, b, { sag: 0.55, flags: i % 2 === 0, lanterns: 5 }); }
  const cross = (u0, v0, u1, v1, h) => { const p = arenaAt(u0, v0), q = arenaAt(u1, v1); if ([p, q].some((w) => nearColossus(w.x, w.z, 1.5) || env.S.roadEdge(w.x, w.z) < 1.5)) return; const a = S.pole(p.x, p.z, h), b = S.pole(q.x, q.z, h); S.link(a, b, { sag: 1.6, flags: true, step: 1.0, lanterns: 6 }); };
  for (const end of [-1, 1]) { cross(end * (A.halfL - 4), -A.halfW + 4, end * (A.halfL - 4), -8, 6.5); cross(end * (A.halfL - 4), 6, end * (A.halfL - 4), A.halfW - 4, 6.5); cross(end * (A.halfL - 16), -A.halfW + 4, end * (A.halfL - 16), -8, 6.5); cross(end * (A.halfL - 16), 6, end * (A.halfL - 16), A.halfW - 4, 6.5); }
  S.finalize();
  // keep-out: every stall and the two plinth pairs are pushed above; the open field itself is covered in world.js
}

// rings the life agent can walk: inside the wall, round each stage plinth and the two stall lanes; cut wherever they would run into a colossus plinth or its stair
export function arenaWalkPaths() {
  const A = ARENA, ring = (inset, step = 6) => ringPoints(inset, step).map((p) => ({ x: p.x, z: p.z }));
  const rect = (cu, hw, hd) => [[cu - hd, -hw], [cu + hd, -hw], [cu + hd, hw], [cu - hd, hw], [cu - hd, -hw]].map(([u, v]) => arenaAt(u, v)).map((p) => ({ x: p.x, z: p.z }));
  const clip = (pts, width) => {
    const dense = []; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 3)); for (let q = 0; q < n; q++) dense.push({ x: lerp(a.x, b.x, q / n), z: lerp(a.z, b.z, q / n) }); }
    dense.push(pts[pts.length - 1]);
    const out = []; let cur = []; for (const p of dense) { if (nearColossus(p.x, p.z, 2.5)) { if (cur.length > 2) out.push(cur); cur = []; } else cur.push(p); }
    if (cur.length > 2) out.push(cur);
    const closed = Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].z - pts[pts.length - 1].z) < 0.5;
    if (closed && out.length > 1 && !nearColossus(dense[0].x, dense[0].z, 2.5) && !nearColossus(dense[dense.length - 1].x, dense[dense.length - 1].z, 2.5)) { const last = out.pop(); out[0] = last.concat(out[0]); }
    return out.map((points) => ({ points, width }));
  };
  const end = (u) => [-1, 1].map((sg) => arenaAt(u, sg * (A.halfW - 6))).map((p) => ({ x: p.x, z: p.z }));
  return [].concat(clip(ring(5), 4), clip(rect(-A.plinthOff, A.plinthW / 2 + 5, A.plinthD / 2 + 8), 3), clip(rect(A.plinthOff, A.plinthW / 2 + 5, A.plinthD / 2 + 8), 3), clip(end(-A.halfL + 8), 3), clip(end(A.halfL - 8), 3));
}

// Temple core: carved pillars, the pillared mandapa hall (drivable aisle, partly collapsed) and the Nagara shikhara temple
// (curvilinear tower, porch, circumambulation platform). buildShikhara is parametric so the hilltop shrine reuses it.
import * as THREE from "three";
import { Mesher, finish, TAU, lerp, sstep } from "./world-util.js";
import { C } from "./world-gopuram.js";
import { figure, kuta } from "./world-gopuram.js";
import { L } from "./world-layout.js";

const EM = { emit: 3.4, jit: 0, aob: 0, gao: 0, dirt: 0, vari: 0, bev: 0, wet: 0 };
const GOLD = 0xe0aa2a;
const PROF = [[0.5, 0], [0.5, 0.08], [0.41, 0.16], [0.41, 0.55], [0.47, 0.62], [0.47, 0.72], [0.38, 0.84], [0.36, 1.5], [0.45, 1.6], [0.45, 1.74], [0.36, 1.86], [0.34, 2.7], [0.42, 2.84], [0.42, 2.98], [0.34, 3.12], [0.32, 3.8], [0.4, 3.95], [0.5, 4.08], [0.6, 4.3], [0.52, 4.48], [0.38, 4.58]];

// carved pillar with square base + bracket capital; returns the y of the beam seat. o.cut = stop the shaft at this height (broken)
export function pillar(m, x, y0, z, rs = 1, hs = 1, c = 0x8f836d, o = {}) {
  const cut = o.cut || 0, q = { moss: 0.3, wet: 0.4, bev: 0.06 };
  m.boxb(x, y0, z, 1.15 * rs, 0.3, 1.15 * rs, 0x6d6354, q);
  let prof = PROF.map(([r, y]) => [r * rs, y * hs]);
  if (cut) { const k = prof.findIndex((p) => p[1] > cut); prof = prof.slice(0, Math.max(2, k)); prof.push([prof[prof.length - 1][0] * 0.85, cut]); prof.push([0, cut + 0.05]); }
  m.lathe(x, y0 + 0.3, z, prof, 12, c, q);
  if (cut) return y0 + 0.3 + cut;
  const top = y0 + 0.3 + 4.58 * hs;
  m.boxb(x, top, z, 1.35 * rs, 0.32, 1.35 * rs, 0xa09480, q);
  for (const sd of [-1, 1]) m.box(x + sd * 0.55 * rs, top + 0.36, z, 0.5 * rs, 0.3, 0.7 * rs, 0xa09480, Object.assign({ rz: -sd * 0.4 }, q));
  return top + 0.32;
}
// stacked hip-roof tiers (phamsana style). returns the top y
export function stepRoof(m, cx, y, cz, w, d, n, col, dw = 2.6, dd = 2.0, th = 1.05) {
  for (let i = 0; i < n; i++) {
    const W = w - i * dw, D = d - i * dd;
    m.boxb(cx, y, cz, W, th, D, col, { moss: 0.3, bev: 0.1 });
    m.boxb(cx, y + th, cz, W + 0.7, 0.28, D + 0.7, 0xcdbf9e, { moss: 0.3, bev: 0.08 });
    m.frustum(cx, y + th + 0.28, cz, W + 0.7, D + 0.7, W - 0.5, D - 0.5, 0.5, 0x655b4d, { moss: 0.45 });
    y += th + 0.78;
  }
  return y;
}

export function buildMandapa(env) {
  const { H, noise } = env, M = L.mandapa, m = new Mesher({ ground: H, noise, seed: 301, def: { moss: 0.35, bev: 0.09 } }), gm = new Mesher({ ground: H, noise, seed: 302, def: { moss: 0, bev: 0.03, aob: 0.1, gao: 0, dirt: 0, wet: 0.1 } });
  const y0 = H(M.x, M.z), hw = M.w / 2, hd = M.d / 2, F = 1.1, rnd = m.rnd;
  m.place(M.x, y0, M.z, 0); gm.place(M.x, y0, M.z, 0);
  const lampW = (lx, ly, lz, o) => { const w = m.toWorld(lx, ly, lz, new THREE.Vector3()); env.lamp(w.x, w.y, w.z, Object.assign({ color: 0xffb347, intensity: 1.1, distance: 10, glow: 0.8, flicker: 0.35 }, o)); };
  m.boxb(0, -2.8, 0, M.w + 1.8, 2.9, M.d + 1.8, C.stoneD, { moss: 0.5 });
  m.boxb(0, 0, 0, M.w + 1.0, 0.55, M.d + 1.0, C.stoneD, { moss: 0.5, mason: [1.4, 0.55] });
  m.boxb(0, 0.55, 0, M.w + 0.2, 0.55, M.d + 0.2, C.stone, { moss: 0.4, mason: [1.4, 0.55] });
  m.colBox(0, 0.55, 0, M.w + 1.0, 1.1, M.d + 1.0, { col: "stone" });
  // front and rear ramps (drivable) with visual steps
  for (const f of [1]) {
    const zb = f * (hd + 0.5), za = f * (hd + 7.5);
    m.colHull([[-4.3, -0.3, za], [4.3, -0.3, za], [-4.3, -0.3, zb], [4.3, -0.3, zb], [-4.3, F + 0.06, zb], [4.3, F + 0.06, zb], [-4.3, 0.08, za], [4.3, 0.08, za]]);
    for (let k = 0; k < 7; k++) { const hk = F * (1 - (k + 0.5) / 7); m.boxb(0, -0.4, f * (hd + 0.5 + k + 0.5), 8.6, hk + 0.4, 1.02, k % 2 ? C.stone : 0x8a7d68, { moss: 0.35, bev: 0.05 }); }
    for (const sd of [-1, 1]) { m.boxb(sd * 4.75, -0.4, f * (hd + 4.0), 0.9, 1.5, 8.2, C.stoneD, { moss: 0.5, col: "stone", ry: 0 }); }
  }
  // pillars (some broken), beams, roof slabs
  const xs = [-10.6, -7.4, -4.2, 4.2, 7.4, 10.6], zs = [-5.6, -1.9, 1.9, 5.6], broken = { "10.6,-5.6": 1.9, "7.4,-5.6": 3.1, "-10.6,-1.9": 2.4 };
  for (const x of xs) for (const z of zs) {
    const cut = broken[x + "," + z];
    pillar(m, x, F, z, 1, 1, 0x948873, cut ? { cut } : {}); m.colCyl(x, F, z, 0.55, cut ? cut + 0.3 : 5.2, { col: "stone" });
  }
  const fall = (x, z, len) => m.lathe(x, F + 0.5, z, PROF.slice(0, 17).map(([r, y]) => [r * 0.97, y * len]), 10, 0x8a7e69, { rz: Math.PI / 2, ry: 0.3, moss: 0.5, col: false });
  m.cyl(8.2, F + 0.52, -3.4, 0.48, 0.5, 2.6, 10, 0x8a7e69, { rz: Math.PI / 2, ry: 0.5, moss: 0.5, col: "stone" });
  m.cyl(11.2, F + 0.42, -2.0, 0.42, 0.42, 1.2, 10, 0x8a7e69, { rz: 0.2, rx: 1.45, ry: 0.8, moss: 0.5, col: "stone" });
  const yb = F + 5.2;
  for (const z of zs) m.boxb(0, yb, z, M.w - 0.4, 0.55, 1.3, C.stone, { moss: 0.3, mason: [1.6, 0.55], seg: 4 });
  for (const x of xs) m.boxb(x, yb + 0.55, 0, 0.9, 0.5, M.d - 0.6, C.stoneL, { moss: 0.3 });
  const nx = 5, nz = 3, sw = (M.w - 0.4) / nx, sd = (M.d - 0.4) / nz, gone = new Set(["3,0", "4,0", "4,1"]);
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const px = -hw + 0.2 + (i + 0.5) * sw, pz = -hd + 0.2 + (j + 0.5) * sd;
    if (gone.has(i + "," + j)) { if (i === 4 && j === 0) m.boxb(px - 2.5, F, pz + 1.5, sw * 0.8, 0.5, sd * 0.7, 0x7a6e5e, { ry: 0.4, rx: 0.09, moss: 0.6, col: "stone" }); continue; }
    m.boxb(px, yb + 1.05, pz, sw - 0.12, 0.5, sd - 0.12, C.stone, { moss: 0.5, mason: [1.8, 0.9], seg: 4 });
  }
  m.colBox(0, yb + 0.9, 0, M.w, 1.7, M.d, { col: "stone" });
  // cornice, hip roofs, central stepped roof with kalashas
  const yc = yb + 1.55;
  m.boxb(0, yc, 0, M.w + 1.0, 0.4, M.d + 1.0, 0xcdbf9e, { moss: 0.35 });
  m.frustum(0, yc + 0.4, 0, M.w + 1.0, M.d + 1.0, M.w - 2.0, M.d - 2.0, 0.8, 0x655b4d, { moss: 0.5 });
  const top = stepRoof(m, 0, yc + 1.2, 0, 15, 9.6, 3, C.verm, 4.4, 2.6);
  for (const dx of [-2.6, 0, 2.6]) gm.lathe(dx, top, 0, [[0, 0], [0.3, 0.02], [0.4, 0.3], [0.3, 0.7], [0.16, 0.9], [0.05, 1.6], [0, 1.9]], 9, GOLD, {});
  for (let i = -5; i <= 5; i++) kuta(m, i * 2.4, yc + 0.4, M.d / 2 - 0.4, 0.9, 0.7, i % 2 ? C.cream : C.saff, { ry: 0, door: false });
  // rear wall with an opening on the axis, niches with figures, lamps
  for (const sx of [-1, 1]) {
    m.boxb(sx * 8.2, F, -hd + 0.5, 9.6, 5.2, 0.9, C.stone, { mason: [1.4, 0.6], moss: 0.4, seg: 4 }); m.colBox(sx * 8.2, F + 2.6, -hd + 0.5, 9.6, 5.2, 0.9, { col: "stone" });
    for (let k = 0; k < 3; k++) { const x = sx * (4.9 + 3.0 * k + 1.5) - sx * 0.0; m.boxb(x, F + 0.9, -hd + 1.0, 1.5, 2.9, 0.1, C.dark, { aob: 0 }); figure(m, x, F + 1.1, -hd + 1.1, 1.7, k % 2 ? C.ochre : C.verm, { ry: 0 }); m.boxb(x, F + 1.0, -hd + 1.2, 0.3, 0.18, 0.12, 0xffb347, EM); lampW(x, F + 1.6, -hd + 1.6, { intensity: 0.7, distance: 6, glow: 0.5 }); }
  }
  m.boxb(0, F, -hd + 0.5, 6.8, 5.2, 0.9, C.stone, { mason: [1.4, 0.6], moss: 0.4, seg: 4 }); m.colBox(0, F + 2.6, -hd + 0.5, 6.8, 5.2, 0.9, { col: "stone" });
  m.boxb(0, F + 0.6, -hd + 1.0, 3.0, 3.8, 0.1, C.dark, { aob: 0 }); figure(m, 0, F + 0.8, -hd + 1.1, 2.6, C.saff, { ry: 0 }); m.boxb(0, F + 0.7, -hd + 1.25, 0.5, 0.26, 0.14, 0xffb347, EM); lampW(0, F + 2.4, -hd + 1.8, { intensity: 1.2, distance: 9, glow: 0.9 });
  // hanging lanterns along the aisle + diya row on the plinth edge
  for (let k = 0; k < 6; k++) { const z = -6 + k * 2.4; m.boxb(0, yb - 1.6, z, 0.4, 0.6, 0.4, 0x7a4a22, { bev: 0.04, moss: 0 }); m.boxb(0, yb - 1.5, z, 0.3, 0.38, 0.3, 0xffb347, EM); gm.cyl(0, yb - 1.0, z, 0.015, 0.015, 1.0, 4, 0xb8862a, {}); lampW(0, yb - 1.5, z, { intensity: 1.2, distance: 11, glow: 0.9 }); }
  for (let k = 0; k <= 10; k++) { const x = -12 + k * 2.4; m.boxb(x, F, hd + 0.35, 0.28, 0.1, 0.28, 0x6a3a1c, { bev: 0, moss: 0 }); m.boxb(x, F + 0.1, hd + 0.35, 0.14, 0.12, 0.14, 0xffb347, EM); if (k % 2 === 0) lampW(x, F + 0.35, hd + 0.5, { intensity: 0.4, distance: 3.6, glow: 0.38, flicker: 0.8 }); }
  // rubble from the collapsed corner
  for (let k = 0; k < 14; k++) { const sz = 0.5 + rnd() * 0.9; m.boxb(5 + rnd() * 7, F, -8 + rnd() * 5, sz * 1.5, sz, sz * 1.2, 0x756a5a, { ry: rnd() * 6, rx: (rnd() - 0.5) * 0.4, rz: (rnd() - 0.5) * 0.4, moss: 0.6, col: sz > 0.85 ? "stone" : false, bev: 0.08 }); }
  finish(env, m, env.mats.struct, { name: "mandapa" }); finish(env, gm, env.mats.gold, { name: "mandapa-gold", receive: false });
  env.keepOut.push({ x: M.x, z: M.z, r: 9 }, { x: M.x - 9.5, z: M.z, r: 9 }, { x: M.x + 9.5, z: M.z, r: 9 }, { x: M.x, z: M.z + 11, r: 5 }, { x: M.x, z: M.z - 11, r: 5 });
}

// Nagara temple: platform, sanctum, curvilinear tower, porch. cfg {x,z,s,platform,seed}
export function buildShikhara(env, cfg) {
  const { H, noise } = env, s = cfg.s || 1, m = new Mesher({ ground: H, noise, seed: cfg.seed || 311, def: { moss: 0.3, bev: 0.08 * s } }), gm = new Mesher({ ground: H, noise, seed: 312, def: { moss: 0, bev: 0.03, aob: 0.1, gao: 0, dirt: 0, wet: 0.1 } });
  const y0 = cfg.y == null ? H(cfg.x, cfg.z) : cfg.y, rnd = m.rnd, zc = -3 * s;
  m.place(cfg.x, y0, cfg.z, cfg.yaw || 0); gm.place(cfg.x, y0, cfg.z, cfg.yaw || 0);
  const lampW = (lx, ly, lz, o) => { const w = m.toWorld(lx, ly, lz, new THREE.Vector3()); env.lamp(w.x, w.y, w.z, Object.assign({ color: 0xffb347, intensity: 1.2, distance: 9, glow: 0.8, flicker: 0.3 }, o)); };
  const stoneCol = cfg.stone || 0xa19174, dark = 0x6d6354;
  if (cfg.platform) {   // retaining walls + coping around the platform, stairs on the south side
    const px = 15, pz = 12, ps = [[0, -pz, 2 * px + 1.2, 1.2], [0, pz, 2 * px + 1.2, 1.2]];
    for (const [x, z, w, d] of ps) { if (z > 0) { for (const sx of [-1, 1]) { m.boxb(sx * (px / 2 + 3.2), -3.5, z, px - 5.5, 3.5, d, C.stone, { mason: [1.4, 0.6], moss: 0.4 }); m.colBox(sx * (px / 2 + 3.2), -1.75, z, px - 5.5, 3.5, d, { col: "stone" }); m.boxb(sx * (px / 2 + 3.2), 0, z, px - 5.2, 0.45, d + 0.5, 0xb0a287, { moss: 0.3 }); } } else { m.boxb(0, -3.5, z, w, 3.5, d, C.stone, { mason: [1.4, 0.6], moss: 0.4 }); m.colBox(0, -1.75, z, w, 3.5, d, { col: "stone" }); m.boxb(0, 0, z, w + 0.4, 0.45, d + 0.5, 0xb0a287, { moss: 0.3 }); } }
    for (const sx of [-1, 1]) { m.boxb(sx * px, -3.5, 0, 1.2, 3.5, 2 * pz, C.stone, { mason: [1.4, 0.6], moss: 0.4 }); m.colBox(sx * px, -1.75, 0, 1.2, 3.5, 2 * pz, { col: "stone" }); m.boxb(sx * px, 0, 0, 1.6, 0.45, 2 * pz + 0.5, 0xb0a287, { moss: 0.3 }); }
    for (let k = 0; k < 10; k++) { const hk = -0.08 - 0.16 * k; m.boxb(0, -3.0, pz + 0.9 * (k + 0.5), 9.6, hk + 3.0, 0.92, k % 2 ? C.stone : 0x8a7d68, { moss: 0.3, bev: 0.05 }); }
    for (const sx of [-1, 1]) m.boxb(sx * 5.2, -3.0, pz + 4.6, 0.9, 3.0, 9.4, C.stoneD, { moss: 0.5, col: "stone" });
    for (let k = -6; k <= 6; k++) { const x = k * 2.3, ex = Math.abs(x) < 5.8; if (!ex) { m.boxb(x, 0.45, pz + 0.1, 0.3, 0.1, 0.3, 0x6a3a1c, { bev: 0, moss: 0 }); m.boxb(x, 0.55, pz + 0.1, 0.15, 0.12, 0.15, 0xffb347, EM); if (k % 2 === 0) lampW(x, 0.8, pz + 0.3, { intensity: 0.4, distance: 3.8, glow: 0.4, flicker: 0.8 }); } }
  }
  // sanctum body: moulded base, wall with pilasters/niches, cornice
  const B = 12 * s, h1 = 1.6 * s, h2 = 4.6 * s;
  m.boxb(0, -1.0, zc, B + 1.6 * s, 1.0, B + 1.6 * s, C.stoneD, { moss: 0.4 });
  m.boxb(0, 0, zc, B + 1.4 * s, 0.6 * s, B + 1.4 * s, dark, { moss: 0.4, mason: [1.4, 0.5] }); m.boxb(0, 0.6 * s, zc, B + 0.8 * s, 0.5 * s, B + 0.8 * s, 0x7a6e5e, { moss: 0.35 }); m.boxb(0, 1.1 * s, zc, B + 0.2 * s, 0.5 * s, B + 0.2 * s, dark, { moss: 0.3 });
  m.boxb(0, h1, zc, B, h2, B, stoneCol, { mason: [1.3 * s, 0.6 * s], moss: 0.3, seg: 3, bev: 0.12 * s });
  m.colBox(0, (h1 + h2) / 2, zc, B + 1.2 * s, h1 + h2, B + 1.2 * s, { col: "stone" });
  for (const [ux, uz, ry] of [[0, 1, 0], [0, -1, Math.PI], [1, 0, Math.PI / 2], [-1, 0, -Math.PI / 2]]) {
    const fx = ux * (B / 2), fz = zc + uz * (B / 2);
    for (const k of [-1, 0, 1]) {
      const px = fx + (uz !== 0 ? k * B * 0.3 : 0), pz = fz + (ux !== 0 ? k * B * 0.3 : 0);
      if (k === 0) { m.boxb(fx + ux * 0.28 * s, h1, fz + uz * 0.28 * s, uz ? 3.6 * s : 0.8 * s, h2, ux ? 3.6 * s : 0.8 * s, C.cream, { moss: 0.2, bev: 0.1 * s }); }
      m.boxb(px + ux * 0.18 * s, h1 + 0.4 * s, pz + uz * 0.18 * s, uz ? 0.7 * s : 0.3 * s, h2 - 0.4 * s, ux ? 0.7 * s : 0.3 * s, C.cream, { moss: 0.2, bev: 0.06 * s });
    }
    for (const k of [-1, 1]) {
      const nxp = fx + (uz !== 0 ? k * B * 0.3 : 0) + ux * 0.1 * s, nzp = fz + (ux !== 0 ? k * B * 0.3 : 0) + uz * 0.1 * s;
      m.boxb(nxp, h1 + 0.9 * s, nzp, uz ? 1.8 * s : 0.12, 2.6 * s, ux ? 1.8 * s : 0.12, C.dark, { aob: 0 });
      figure(m, nxp + ux * 0.15 * s, h1 + 1.0 * s, nzp + uz * 0.15 * s, 1.55 * s, k > 0 ? C.verm : C.ochre, { ry });
    }
  }
  m.boxb(0, h1 + h2, zc, B + 1.2 * s, 0.45 * s, B + 1.2 * s, 0xcdbf9e, { moss: 0.3 });
  m.frustum(0, h1 + h2 + 0.45 * s, zc, B + 1.2 * s, B + 1.2 * s, B - 1.4 * s, B - 1.4 * s, 0.6 * s, 0x655b4d, { moss: 0.5 });
  // curvilinear tower
  const NL = Math.round(32 * Math.min(1, 0.5 + s * 0.5)), dh = 0.62 * s, yb = h1 + h2 + 1.05 * s;
  for (let k = 0; k < NL; k++) {
    const t = k / (NL - 1), a = s * (0.3 + 5.0 * Math.pow(1 - Math.pow(t, 1.5), 0.6)), yk = yb + k * dh, col = k % 6 < 3 ? stoneCol : 0x9a8b70;
    m.boxb(0, yk, zc, 2 * a, dh + 0.02, 2 * a, col, { moss: 0.3, bev: 0.05 * s, aob: 0.1, seg: 6 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.boxb(sx * a, yk, zc + sz * a, 0.66 * s, dh + 0.02, 0.66 * s, 0xaa9a7c, { bev: 0, moss: 0.25, aob: 0.05 });
    const sw = Math.max(0.5 * s, 0.55 * a);
    for (const [ux, uz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) m.boxb(ux * (a + 0.12 * s), yk, zc + uz * (a + 0.12 * s), uz ? sw : 0.26 * s, dh + 0.02, ux ? sw : 0.26 * s, 0xb4a487, { bev: 0, moss: 0.2, aob: 0.05 });
    if (k % 4 === 3 && k < NL - 3) for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.cyl(sx * (a + 0.1 * s), yk + dh * 0.5, zc + sz * (a + 0.1 * s), 0.5 * s, 0.5 * s, 0.32 * s, 10, 0xb4a487, { moss: 0.25, bev: 0 });
    if (k % 5 === 2 && k < NL - 4) {
      m.boxb(0, yk, zc + a + 0.3 * s, 0.6 * s, 0.8 * s, 0.12, C.dark, { aob: 0 }); m.boxb(0, yk + 0.1 * s, zc + a + 0.34 * s, 0.26 * s, 0.34 * s, 0.1, 0xffb347, EM);
      lampW(0, yk + 0.3 * s, zc + a + 0.9 * s, { intensity: 0.9, distance: 7, glow: 0.7 });
    }
  }
  const ytop = yb + NL * dh, aTop = s * 0.55;
  m.lathe(0, ytop, zc, [[0, 0], [aTop * 3.4, 0], [aTop * 3.6, 0.22 * s], [aTop * 3.2, 0.55 * s], [aTop * 2.5, 0.78 * s], [aTop * 1.1, 0.9 * s], [0, 0.95 * s]], 16, 0xb4a487, { moss: 0.3 });
  for (let k = 0; k < 14; k++) { const a = k / 14 * TAU; m.boxb(Math.cos(a) * aTop * 3.5, ytop + 0.1 * s, zc + Math.sin(a) * aTop * 3.5, 0.3 * s, 0.6 * s, 0.34 * s, 0xc4b496, { ry: -a, bev: 0.02, moss: 0.2 }); }
  gm.lathe(0, ytop + 0.9 * s, zc, [[0, 0], [0.5 * s, 0.02], [0.66 * s, 0.4 * s], [0.5 * s, 0.9 * s], [0.25 * s, 1.15 * s], [0.4 * s, 1.35 * s], [0.12 * s, 1.55 * s], [0.07 * s, 2.5 * s], [0, 2.9 * s]], 10, GOLD, {});
  gm.cyl(0, ytop + 2.9 * s, zc, 0.025, 0.025, 1.6 * s, 4, 0xb8862a, {}); gm.quad([0, ytop + 4.4 * s, zc], [1.5 * s, ytop + 4.25 * s, zc], [1.5 * s, ytop + 3.85 * s, zc], [0, ytop + 3.7 * s, zc], 0xe0701c, { double: true });
  m.colBox(0, yb + 4.0 * s, zc, 9.4 * s, 8.0 * s, 9.4 * s, { col: "stone" }); m.colBox(0, yb + 12.5 * s, zc, 5.6 * s, 9.0 * s, 5.6 * s, { col: "stone" });
  lampW(0, ytop + 1.5 * s, zc + 2 * s, { intensity: 1.8, distance: 14, glow: 1.4, flicker: 0.2, color: 0xffc860 });
  // porch (mukhamandapa) with pillars, pyramid roof, doorway glow
  const pz = 6.4 * s, pw = 8.4 * s, pd = 6.2 * s;
  m.boxb(0, -0.6, pz, pw + 1.2 * s, 1.5, pd + 1.2 * s, C.stoneD, { moss: 0.4 }); m.boxb(0, 0.0, pz, pw + 0.6 * s, 0.9 * s, pd + 0.6 * s, dark, { moss: 0.4, mason: [1.4, 0.5] });
  m.colBox(0, 0.4 * s, pz, pw + 0.6 * s, 0.9 * s, pd + 0.6 * s, { col: "stone" });
  for (const sx of [-1, 1]) for (const k of [0, 1]) { const px = sx * pw * 0.36, ppz = pz - pd * 0.3 + k * pd * 0.6; pillar(m, px, 0.9 * s, ppz, 0.62 * s, 0.62 * s, 0x948873); m.colCyl(px, 0.9 * s, ppz, 0.4 * s, 3.4 * s, { col: "stone" }); }
  const py = 0.9 * s + 0.3 + 4.58 * 0.62 * s + 0.32 + 0.1;
  m.boxb(0, py, pz, pw + 0.4 * s, 0.6 * s, pd + 0.4 * s, C.stone, { moss: 0.3, mason: [1.4, 0.5] });
  stepRoof(m, 0, py + 0.6 * s, pz, pw + 0.6 * s, pd + 0.6 * s, 3, cfg.roof || C.verm, 2.0 * s, 1.6 * s, 0.7 * s);
  m.boxb(0, h1, zc + B / 2 + 0.05, 2.4 * s, 3.4 * s, 0.2, 0x0e0b08, { aob: 0 }); m.boxb(0, h1 + 0.4 * s, zc + B / 2 + 0.2, 1.4 * s, 2.4 * s, 0.1, 0xffa640, { emit: 2.4, jit: 0, aob: 0, gao: 0, dirt: 0, vari: 0, bev: 0, wet: 0 });
  lampW(0, h1 + 1.6 * s, zc + B / 2 + 1.2 * s, { intensity: 1.6, distance: 10, glow: 1.0, flicker: 0.5 });
  for (const sx of [-1, 1]) for (const f of [-1, 1]) { const w = m.toWorld(sx * pw * 0.36, 0.9 * s + 2.2 * s, pz + f * pd * 0.36, new THREE.Vector3()); env.lamp(w.x, w.y, w.z, { color: 0xffb347, intensity: 1.0, distance: 8, glow: 0.7, flicker: 0.4 }); }
  finish(env, m, env.mats.struct, { name: cfg.name || "shikhara" }); finish(env, gm, env.mats.gold, { name: (cfg.name || "shikhara") + "-gold", receive: false });
  env.keepOut.push({ x: cfg.x, z: cfg.z, r: cfg.platform ? 21 : 9 * s });
}

// The hero landmark: a towering nine-tier Dravidian gopuram gateway with a drivable passage, glowing lamp rows, stucco figures,
// miniature shrines, a barrel-vault crown with seven gold kalashas, plus the ruined compound walls that run off to both sides.
import * as THREE from "three";
import { Mesher, finish, goldMaterial, wallRun, lerp, TAU } from "./world-util.js";
import { L } from "./world-layout.js";

export const C = { stone: 0x85796a, stoneD: 0x5a5146, stoneL: 0xa49680, verm: 0xc2432a, ochre: 0xd09a38, saff: 0xe27826, cream: 0xe2d6b4, teal: 0x3d8a82, dark: 0x16120e, gold: 0xe0aa2a, leaf: 0x2d4a24, wood: 0x4a3626 };
const LAMP = { color: 0xffa640, intensity: 1.2, distance: 8, flicker: 0.3, glow: 0.8 };

// small stucco deity / guardian standing on a lotus pedestal (faces +z, rotated by o.ry)
export function figure(m, x, y, z, s, c, o = {}) {
  const ry = o.ry || 0, cs = Math.cos(ry), sn = Math.sin(ry), at = (dx, dz) => [x + dx * cs + dz * sn, z - dx * sn + dz * cs];
  const q = { aob: 0.1, bev: 0, moss: 0.05, wet: 0.3 };
  m.cyl(x, y, z, 0.24 * s, 0.3 * s, 0.1 * s, 6, 0xcfc3a1, q);
  m.cyl(x, y + 0.1 * s, z, 0.15 * s, 0.26 * s, 0.5 * s, 6, c, q);
  m.cyl(x, y + 0.6 * s, z, 0.14 * s, 0.17 * s, 0.34 * s, 6, c, q);
  for (const sd of [-1, 1]) { const [ax, az] = at(sd * 0.2 * s, 0.05 * s); m.box(ax, y + 0.78 * s, az, 0.07 * s, 0.34 * s, 0.07 * s, c, { bev: 0, rz: -sd * 0.45, ry, aob: 0.05 }); }
  m.sph(x, y + 1.08 * s, z, 0.12 * s, 0.13 * s, 0.12 * s, o.skin || 0xd3c5a2, q, 6, 4);
  m.cone(x, y + 1.14 * s, z, 0.11 * s, 0.26 * s, 6, o.crown || 0xc99a2e, q);
  const [hx, hz] = at(0, -0.1 * s); m.cyl(hx, y + 0.98 * s, hz, 0.3 * s, 0.3 * s, 0.04 * s, 8, o.halo || 0xb8862a, Object.assign({ rx: Math.PI / 2, ry }, q));
}
// miniature shrine (kuta) projecting from a wall: door recess + lamp + hip roof + finial. (x,y,z) = centre of its base
export function kuta(m, x, y, z, w, h, c, o = {}) {
  const ry = o.ry || 0, q = { bev: 0.05, moss: 0.15, ry };
  m.boxb(x, y, z, w, h, w * 0.9, c, q);
  m.boxb(x, y + h, z, w + 0.2, 0.12, w * 0.9 + 0.2, 0xcdbf9e, q);
  m.frustum(x, y + h + 0.12, z, w + 0.2, w * 0.9 + 0.2, w * 0.25, w * 0.2, w * 0.55, o.roof || 0x6a6052, { ry });
  m.sph(x, y + h + 0.12 + w * 0.6, z, w * 0.1, w * 0.1, w * 0.1, 0xd8a52a, { bev: 0 }, 5, 4);
  if (o.door !== false) {
    const cs = Math.cos(ry), sn = Math.sin(ry), fx = x + sn * (w * 0.46), fz = z + cs * (w * 0.46);
    m.boxb(fx, y + h * 0.12, fz, w * 0.4, h * 0.6, 0.06, 0x120e0b, { ry, wet: 0.1, aob: 0 });
    if (o.lamp) m.boxb(fx + sn * 0.03, y + h * 0.2, fz + cs * 0.03, w * 0.14, w * 0.14, 0.05, 0xffb347, { ry, emit: 3.4, jit: 0, aob: 0, gao: 0, dirt: 0, vari: 0, bev: 0 });
  }
}

export function buildGopuram(env) {
  const { H, noise } = env, g = L.gopuram, m = new Mesher({ ground: H, noise, seed: 101, def: { moss: 0.3, bev: 0.1 } });
  const gm = new Mesher({ ground: H, noise, seed: 102, def: { moss: 0, bev: 0.04, aob: 0.1, gao: 0, dirt: 0, wet: 0.1 } });
  const y0 = H(g.x, g.z), rnd = m.rnd;
  m.place(g.x, y0, g.z, 0); gm.place(g.x, y0, g.z, 0);
  const lampW = (lx, ly, lz, o) => { const w = m.toWorld(lx, ly, lz, new THREE.Vector3()); env.lamp(w.x, w.y, w.z, Object.assign({}, LAMP, o)); };
  const EM = { emit: 3.4, jit: 0, aob: 0, gao: 0, dirt: 0, vari: 0, bev: 0, wet: 0 };

  // ---------- stone base ----------
  for (const sd of [-1, 1]) { m.boxb(sd * 11.95, -2.5, 0, 16.9, 3.4, 17.6, C.stoneD, { moss: 0.5 }); m.boxb(sd * 11.7, 0.9, 0, 16.4, 0.7, 16.8, C.stoneD, { moss: 0.5 }); }
  for (const sd of [-1, 1]) {
    const cx = sd * 11.35;
    m.boxb(cx, 1.6, 0, 15.7, 7.6, 16, C.stone, { mason: [1.4, 0.62], moss: 0.4, seg: 4 });
    m.colBox(cx, 4.6, 0, 15.7, 9.2, 16, { col: "stone" });
    // pilasters + niches on both faces, 5 bays per block
    for (const f of [1, -1]) {
      const zf = f * 8, bw = 15.7 / 5, x0 = cx - 15.7 / 2;
      for (let k = 0; k <= 5; k++) {
        const x = x0 + k * bw; m.boxb(x, 1.6, f * (8.17), 0.8, 7.4, 0.38, C.cream, { moss: 0.2 });
        m.boxb(x, 1.6, f * 8.2, 1.1, 0.45, 0.5, C.stoneL, { moss: 0.3 }); m.boxb(x, 8.65, f * 8.2, 1.15, 0.5, 0.55, C.stoneL, { moss: 0.2 });
      }
      for (let k = 0; k < 5; k++) {
        const xc = x0 + (k + 0.5) * bw, ry = f > 0 ? 0 : Math.PI;
        m.boxb(xc, 2.2, f * 8.04, bw * 0.62, 5.6, 0.1, C.dark, { wet: 0.15, aob: 0 });
        m.boxb(xc, 7.7, f * 8.1, bw * 0.78, 0.36, 0.2, C.cream, { moss: 0.2 });
        figure(m, xc, 2.5, f * 8.15, 1.9, k % 2 ? C.ochre : C.verm, { ry });
        m.boxb(xc, 2.25, f * 8.2, 0.34, 0.2, 0.14, 0xffb347, EM); lampW(xc, 2.7, f * 8.45, { intensity: 0.8, distance: 6, glow: 0.55 });
      }
    }
  }
  // passage lintel, frame, kirtimukha band, ceiling beams
  m.boxb(0, 7.8, 0, 7.4, 1.4, 16, C.stone, { mason: [1.4, 0.62], moss: 0.3 });
  m.colBox(0, 8.5, 0, 7.4, 1.4, 16, { col: "stone" });
  for (const f of [1, -1]) {
    for (const sd of [-1, 1]) m.boxb(sd * 3.95, 1.6, f * 8.2, 0.7, 6.4, 0.5, C.cream, { moss: 0.2 });
    m.boxb(0, 7.5, f * 8.2, 8.6, 0.45, 0.55, C.cream, { moss: 0.2 });
    for (let k = -3; k <= 3; k++) m.boxb(k * 1.05, 8.1, f * 8.14, 0.5, 0.7, 0.2, k % 2 ? C.ochre : C.verm, { moss: 0.1 });
  }
  for (let z = -6; z <= 6; z += 3) m.boxb(0, 7.15, z, 7.0, 0.65, 0.7, 0x4a3a2c, { moss: 0.1, wet: 0.1 });
  for (const sd of [-1, 1]) for (let z = -5.5; z <= 5.5; z += 5.5) {       // lamp niches inside the passage
    m.boxb(sd * 3.44, 1.9, z, 0.12, 1.2, 0.9, C.dark, { aob: 0 }); m.boxb(sd * 3.36, 2.15, z, 0.1, 0.22, 0.3, 0xffb347, EM);
    lampW(sd * 3.0, 2.4, z, { intensity: 1.0, distance: 8, glow: 0.7 });
  }
  for (const z of [-3.5, 3.5]) { m.boxb(0, 6.6, z, 0.05, 0.05, 0.05, C.wood, { bev: 0 }); lampW(0, 6.0, z, { intensity: 1.5, distance: 11, glow: 1.0, flicker: 0.4 }); }

  // ---------- roof terrace of the base ----------
  m.boxb(0, 9.2, 0, 40.2, 0.45, 17.2, C.cream, { moss: 0.35, mason: [1.2, 0.5] });
  m.frustum(0, 9.65, 0, 40.8, 17.8, 38.2, 15.2, 0.75, C.stoneD, { moss: 0.5 });
  m.colBox(0, 9.7, 0, 40.2, 1.2, 17.2, { col: "stone" });
  let y = 10.4;

  // ---------- nine tiers ----------
  const N = 9, BANDS = [C.verm, C.ochre, C.verm, C.saff, C.ochre, C.verm, C.saff, C.ochre, C.verm];
  const tiers = [];
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1), W = lerp(30, 11.6, Math.pow(t, 0.92)), D = lerp(13, 5.0, Math.pow(t, 0.9)), h = lerp(3.8, 2.7, t), bh = h - 0.85, col = BANDS[i];
    tiers.push({ W, D, h, y });
    m.boxb(0, y, 0, W, bh, D, col, { moss: 0.16, seg: 4, jit: 0.04, bev: 0.14 });
    m.colBox(0, y + bh / 2, 0, W, bh, D, { col: "stone" });
    const nb = Math.max(3, Math.round(W / 2.9)), bw = W / nb;
    for (const f of [1, -1]) {
      const ry = f > 0 ? 0 : Math.PI;
      for (let k = 0; k <= nb; k++) m.boxb(-W / 2 + k * bw, y + 0.1, f * (D / 2 + 0.1), 0.46, bh - 0.2, 0.32, C.cream, { moss: 0.12, bev: 0.06 });
      for (let k = 0; k < nb; k++) {
        const xc = -W / 2 + (k + 0.5) * bw, zf = f * (D / 2);
        if (k % 2 === 0) {
          m.boxb(xc, y + 0.5, zf + f * 0.03, bw * 0.6, bh * 0.72, 0.08, C.dark, { aob: 0, wet: 0.1 });
          figure(m, xc, y + 0.62, zf + f * 0.12, Math.min(1.7, bh * 0.52), k % 4 ? C.cream : C.teal, { ry });
          m.boxb(xc, y + 0.55, zf + f * 0.14, 0.26, 0.16, 0.12, 0xffb347, EM);
          if (k % 4 === 0 || nb < 7) lampW(xc, y + 0.9, zf + f * 0.4, { intensity: 1.1, distance: 6, glow: 0.85, flicker: 0.3 });
        } else kuta(m, xc, y + 0.55, zf + f * 0.22, bw * 0.62, bh * 0.5, k % 3 ? C.cream : C.saff, { ry, lamp: true });
      }
    }
    // side faces: pilasters + niches with a lamp
    const ns = Math.max(2, Math.round(D / 3.3)), sw = D / ns;
    for (const sd of [-1, 1]) {
      for (let k = 0; k <= ns; k++) m.boxb(sd * (W / 2 + 0.1), y + 0.1, -D / 2 + k * sw, 0.32, bh - 0.2, 0.46, C.cream, { moss: 0.12, bev: 0.06 });
      for (let k = 0; k < ns; k++) { const zc = -D / 2 + (k + 0.5) * sw; m.boxb(sd * (W / 2 + 0.03), y + 0.55, zc, 0.08, bh * 0.66, sw * 0.58, C.dark, { aob: 0 }); m.boxb(sd * (W / 2 + 0.1), y + 0.65, zc, 0.12, 0.16, 0.26, 0xffb347, EM); }
    }
    // cornice slab + sloped roof
    m.boxb(0, y + bh, 0, W + 1.1, 0.3, D + 1.1, 0xcdbf9e, { moss: 0.25, bev: 0.09 });
    m.frustum(0, y + bh + 0.3, 0, W + 1.1, D + 1.1, W - 0.1, D - 0.1, 0.55, 0x655b4d, { moss: 0.45 });
    // corner kutas on the end ledges, a row along each side ledge
    const lw = (W - 0.1 - (i < N - 1 ? lerp(30, 11.6, Math.pow((i + 1) / (N - 1), 0.92)) : W - 2)) / 2;
    if (i < N - 1 && lw > 0.7) {
      const kx = W / 2 - lw / 2 - 0.02, nz = Math.max(2, Math.floor(D / 2.8));
      for (const sd of [-1, 1]) for (let k = 0; k < nz; k++) { if (i === 0 && sd < 0 && k === 0) continue; kuta(m, sd * kx, y + h, -D / 2 + 0.8 + k * (D - 1.6) / (nz - 1), Math.min(0.95, lw * 0.8), 1.0, k % 2 ? C.saff : C.cream, { ry: sd > 0 ? Math.PI / 2 : -Math.PI / 2, lamp: k % 2 === 0 }); }
    }
    y += h;
  }
  // ---------- crown: barrel vault (shalashikhara) with end gables and seven gold kalashas ----------
  const top = tiers[N - 1], cw = top.W - 1.2, cd = top.D - 0.9, r = cd / 2;
  m.boxb(0, y, 0, cw + 0.8, 0.5, cd + 0.5, C.cream, { moss: 0.2 });
  m.cyl(0, y + 0.5, 0, r, r, cw, 14, C.saff, Object.assign({ rz: Math.PI / 2, t0: -Math.PI / 2, tl: Math.PI, noTop: true, noBot: true, moss: 0.2, bev: 0 }, {}));
  m.boxb(0, y + 0.5, 0, cw, 0.35, cd, C.saff, { moss: 0.1 });
  for (const sd of [-1, 1]) {   // gable plates with a glowing arch window
    const pts = []; for (let a = 0; a <= 12; a++) { const th = -Math.PI / 2 + Math.PI * a / 12; pts.push([Math.cos(th) * r, Math.sin(th) * r]); }
    m.prism(sd * (cw / 2 - 0.12), y + 0.5, 0, pts, 0.28, C.verm, { rz: Math.PI / 2, rx: 0, moss: 0.1, bev: 0 });
    m.boxb(sd * (cw / 2 + 0.05), y + 0.9, 0, 0.1, 1.3, 1.1, 0x120e0b, { aob: 0 }); m.boxb(sd * (cw / 2 + 0.12), y + 1.0, 0, 0.1, 0.5, 0.4, 0xffb347, EM);
    lampW(sd * (cw / 2 + 0.6), y + 1.4, 0, { intensity: 1.6, distance: 10, glow: 1.3 });
  }
  m.colBox(0, y + 1.5, 0, cw + 0.8, 3.0, cd + 0.5, { col: "stone" });
  for (let k = 0; k < 7; k++) {
    const x = (k - 3) * (cw - 1.4) / 6, s = k === 3 ? 1.5 : 1.0;
    gm.lathe(x, y + 0.5 + r, 0, [[0.0, 0], [0.34 * s, 0.02], [0.46 * s, 0.25 * s], [0.5 * s, 0.55 * s], [0.38 * s, 0.9 * s], [0.2 * s, 1.1 * s], [0.34 * s, 1.22 * s], [0.14 * s, 1.36 * s], [0.07 * s, 1.9 * s], [0.0, 2.35 * s]], 10, C.gold, { bev: 0 });
  }
  lampW(0, y + r + 3.2, 3, { intensity: 2.2, distance: 16, glow: 1.6, flicker: 0.2, color: 0xffc860 });
  tiers.topY = y + 0.5 + r + 2.4;

  // ---------- weathering: vines, cracks, peepal saplings, rubble ----------
  const green = [0x2a4a20, 0x335a26, 0x3d6a2c];
  for (let k = 0; k < 26; k++) {
    const ti = tiers[(rnd() * 6) | 0], f = rnd() < 0.5 ? 1 : -1, x = (rnd() - 0.5) * ti.W * 0.9, yy = ti.y + ti.h - 0.4, zz = f * (ti.D / 2 + 0.7), len = 2.5 + rnd() * 5;
    const pts = [[x, yy, zz], [x + (rnd() - 0.5) * 0.5, yy - len * 0.35, zz + f * 0.25], [x + (rnd() - 0.5) * 0.9, yy - len * 0.7, zz + f * 0.2], [x + (rnd() - 0.5) * 0.7, yy - len, zz + f * 0.15]];
    m.tube(pts, 0.05, 0.025, 4, 0x24401c, { moss: 0, aob: 0, gao: 0, dirt: 0, wet: 0.5, steps: 8, cap: false });
    for (let j = 0; j < 4; j++) { const t = 0.2 + j * 0.25; m.sph(pts[0][0] + (pts[3][0] - pts[0][0]) * t, yy - len * t, zz + f * 0.2, 0.28, 0.22, 0.28, green[j % 3], { aob: 0, gao: 0, dirt: 0, bev: 0, wet: 0.5 }, 5, 4); }
  }
  for (const [ti, xx, f] of [[1, -9, 1], [2, 6, -1], [3, -4, 1], [5, 3, -1], [0, 13, 1]]) {
    const T = tiers[ti], zz = f * (T.D / 2 - 0.3), yy = T.y + T.h;
    m.cyl(xx, yy, zz, 0.08, 0.14, 1.3, 5, 0x4a3a2a, { moss: 0 });
    for (let j = 0; j < 4; j++) m.sph(xx + (rnd() - 0.5) * 0.9, yy + 1.2 + rnd() * 0.7, zz + (rnd() - 0.5) * 0.6, 0.6 + rnd() * 0.3, 0.45, 0.6, green[j % 3], { aob: 0.1, gao: 0, dirt: 0, bev: 0, wet: 0.5 }, 6, 4);
  }
  for (let k = 0; k < 9; k++) {   // cracks
    const f = rnd() < 0.5 ? 1 : -1, sd = rnd() < 0.5 ? 1 : -1, x = sd * (4.5 + rnd() * 13), yy = 2 + rnd() * 5;
    for (let j = 0; j < 4; j++) m.boxb(x + (rnd() - 0.5) * 0.3, yy - j * 0.55, f * 8.03, 0.05, 0.6, 0.04, 0x0c0a08, { bev: 0, aob: 0, gao: 0, dirt: 0, moss: 0, rz: (rnd() - 0.5) * 0.5 });
  }
  for (let k = 0; k < 16; k++) {  // fallen masonry at the broken south-west corner
    const sz = 0.5 + rnd() * 1.1, x = -16.5 - rnd() * 6, z = 9 + rnd() * 5;
    m.boxb(x, -0.1, z, sz * 1.4, sz, sz * 1.1, 0x6a6052, { ry: rnd() * 6, rx: (rnd() - 0.5) * 0.5, rz: (rnd() - 0.5) * 0.5, moss: 0.6, col: sz > 0.9 ? "stone" : false, bev: 0.08 });
  }
  const mesh = finish(env, m, env.mats.struct, { name: "gopuram" });
  const gold = finish(env, gm, env.mats.gold, { name: "gopuram-gold", receive: false });
  env.keepOut.push({ x: -14, z: g.z, r: 11 }, { x: 0, z: g.z, r: 11 }, { x: 14, z: g.z, r: 11 });
  return { height: tiers.topY, top: tiers.topY + y0 };
}

// the ruined compound wall (prakara) with lamp niches, breaches, corner shrines
export function buildCompoundWalls(env) {
  const { H, noise } = env, c = L.compound, m = new Mesher({ ground: H, noise, seed: 105, def: { moss: 0.4, bev: 0.1 } });
  m.place(0, c.y, 0, 0);
  const WH = 6.4, T = 2.6;
  wallRun(m, env, -19.4, c.zf, -c.x1 + 0, c.zf, { h: WH, t: T, ruin: 0.55, lamps: 5, lampSide: -1, gaps: [[15, 20.5]] });
  wallRun(m, env, 19.4, c.zf, c.x1, c.zf, { h: WH, t: T, ruin: 0.55, lamps: 5, lampSide: -1, gaps: [[22, 26]] });
  wallRun(m, env, -c.x1, c.zf - 1.3, -c.x1, c.zb, { h: WH, t: T, ruin: 0.6, lamps: 6, lampSide: 1, gaps: [[30, 42], [64, 68]] });
  wallRun(m, env, c.x1, c.zf - 1.3, c.x1, c.zb, { h: WH, t: T, ruin: 0.6, lamps: 6, lampSide: -1, gaps: [[8, 24], [48, 56]] });
  for (const sd of [-1, 1]) {   // corner shrines
    const x = sd * c.x1;
    m.boxb(x, 0, c.zf - 0.2, 5.4, 8.4, 5.4, 0x7a6e5e, { mason: [1.3, 0.6], moss: 0.45, col: "stone" });
    m.boxb(x, 8.4, c.zf - 0.2, 6.2, 0.4, 6.2, 0xcdbf9e, { moss: 0.3 });
    m.frustum(x, 8.8, c.zf - 0.2, 6.2, 6.2, 1.2, 1.2, 2.6, 0x655b4d, { moss: 0.5 });
    m.sph(x, 11.8, c.zf - 0.2, 0.35, 0.5, 0.35, 0xd8a52a, { bev: 0 }, 6, 5);
    env.keepOut.push({ x, z: c.zf, r: 5 });
  }
  finish(env, m, env.mats.struct, { name: "compound-walls" });
  // keep-out circles along the walls
  for (let x = -60; x <= 60; x += 9) if (Math.abs(x) > 22) env.keepOut.push({ x, z: c.zf, r: 4 });
  for (let z = c.zf - 8; z >= c.zb + 6; z -= 9) env.keepOut.push({ x: -c.x1, z, r: 4 }, { x: c.x1, z, r: 4 });
}

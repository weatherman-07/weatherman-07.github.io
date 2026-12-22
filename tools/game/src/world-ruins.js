// Ruined / sunken landmarks: the stepwell (baoli) with diya-lined steps and a two-storey arcade, the rock-cut cave temple,
// a leaning watchtower, and a fallen colonnade. Also the chhatri (domed pavilion) helper shared with the lotus pavilion.
import * as THREE from "three";
import { Mesher, finish, TAU, lerp, sstep } from "./world-util.js";
import { C, figure, kuta } from "./world-gopuram.js";
import { pillar } from "./world-halls.js";
import { L } from "./world-layout.js";

const EM = { emit: 3.4, jit: 0, aob: 0, gao: 0, dirt: 0, vari: 0, bev: 0, wet: 0 };
const GOLD = 0xe0aa2a;
const lampAt = (env, m, lx, ly, lz, o) => { const w = m.toWorld(lx, ly, lz, new THREE.Vector3()); env.lamp(w.x, w.y, w.z, Object.assign({ color: 0xffb347, intensity: 1.0, distance: 8, glow: 0.7, flicker: 0.4 }, o)); };
export const diya = (env, m, x, y, z, o = {}) => {   // clay lamp: dish + flame (+ optional light)
  m.boxb(x, y, z, 0.26, 0.07, 0.26, 0x6a3a1c, { bev: 0, moss: 0, aob: 0 }); m.boxb(x, y + 0.07, z, 0.12, 0.13, 0.12, 0xffb347, EM);
  if (o.light) lampAt(env, m, x, y + 0.3, z, { intensity: 0.4, distance: 3.6, glow: 0.38, flicker: 0.85 });
};

// domed pavilion on a round plinth
export function chhatri(env, m, gm, cx, y0, cz, r, h, o = {}) {
  const n = o.n || 8, col = o.col || 0x9a8c76, q = { moss: 0.3, wet: 0.4 };
  m.cyl(cx, y0 - 0.9, cz, r + 1.2, r + 1.4, 1.25, 16, 0x6d6354, Object.assign({ col: "stone" }, q)); m.cyl(cx, y0 + 0.35, cz, r + 0.7, r + 0.9, 0.3, 16, 0x7a6e5e, q);
  const yb = y0 + 0.65;
  for (let k = 0; k < n; k++) { const a = k / n * TAU, px = cx + Math.cos(a) * r, pz = cz + Math.sin(a) * r; m.lathe(px, yb, pz, [[0.3, 0], [0.34, 0.12], [0.24, 0.3], [0.2, h * 0.4], [0.26, h * 0.5], [0.2, h * 0.58], [0.19, h - 0.5], [0.3, h - 0.28], [0.38, h - 0.1], [0.34, h]], 10, col, q); m.colCyl(px, yb, pz, 0.3, h, { col: "stone" }); }
  m.cyl(cx, yb + h, cz, r + 0.7, r + 0.8, 0.45, 16, 0xb4a487, q);
  const dome = [[r + 0.5, 0], [r + 0.6, 0.25], [r * 0.95, 0.9], [r * 0.7, 1.6], [r * 0.42, 2.2], [r * 0.2, 2.6], [r * 0.1, 2.8], [0, 2.9]];
  m.lathe(cx, yb + h + 0.45, cz, dome.map(([a, b]) => [a, b * (o.dh || 1)]), 16, o.dome || C.cream, q);
  gm.lathe(cx, yb + h + 0.45 + 2.9 * (o.dh || 1), cz, [[0, 0], [0.22, 0.04], [0.28, 0.3], [0.18, 0.55], [0.3, 0.7], [0.08, 0.95], [0.04, 1.6], [0, 1.9]], 9, GOLD, {});
  for (let k = 0; k < n; k++) { const a = (k + 0.5) / n * TAU; m.sph(cx + Math.cos(a) * (r + 0.7), yb + h + 0.45 + 0.1, cz + Math.sin(a) * (r + 0.7), 0.26, 0.34, 0.26, C.cream, { bev: 0 }, 5, 4); }
  if (o.lamps) for (let k = 0; k < 4; k++) { const a = k / 4 * TAU + 0.4; lampAt(env, m, cx + Math.cos(a) * r * 0.5, yb + h - 0.8, cz + Math.sin(a) * r * 0.5, { intensity: 1.0, distance: 8, glow: 0.8 }); m.boxb(cx + Math.cos(a) * r * 0.5, yb + h - 1.1, cz + Math.sin(a) * r * 0.5, 0.3, 0.42, 0.3, 0xffb347, EM); }
}

export function buildStepwell(env) {
  const { H, noise } = env, sw = L.stepwell, m = new Mesher({ ground: H, noise, seed: 501, def: { moss: 0.4, bev: 0.06 } }), gm = new Mesher({ ground: H, noise, seed: 502, def: { moss: 0, bev: 0.03, aob: 0.1, gao: 0, dirt: 0, wet: 0.1 } });
  m.place(sw.x, sw.y, sw.z, 0); gm.place(sw.x, sw.y, sw.z, 0);
  const NR = 13, step = 0.56, tread = 0.74, A0 = 14.2;
  for (let k = 0; k < NR; k++) {
    const a = A0 - tread * k, ai = a - tread, yt = -step * (k + 1), col = k % 2 ? 0x8f836d : 0x7d715e, o = { mason: [1.2, 0.56], moss: 0.3 + 0.03 * k, col: "stone", bev: 0.04, wet: 0.5 };
    m.boxb(0, -7.7, -(a + ai) / 2, 2 * a, yt + 7.7, a - ai + 0.02, col, o); m.boxb(0, -7.7, (a + ai) / 2, 2 * a, yt + 7.7, a - ai + 0.02, col, o);
    m.boxb(-(a + ai) / 2, -7.7, 0, a - ai + 0.02, yt + 7.7, 2 * ai, col, o); m.boxb((a + ai) / 2, -7.7, 0, a - ai + 0.02, yt + 7.7, 2 * ai, col, o);
    if (k % 3 === 1 && k < 9) for (let s = 0; s < 4; s++) {
      const n = Math.floor(2 * ai / 1.7);
      for (let i = 0; i < n; i++) {
        const u = -ai + 0.9 + i * (2 * ai - 1.8) / Math.max(1, n - 1), d = ai + 0.12, [x, z] = s === 0 ? [u, -d] : s === 1 ? [u, d] : s === 2 ? [-d, u] : [d, u];
        diya(env, m, x, yt, z, { light: i % 4 === 0 && k === 4 });
      }
    }
  }
  // parapet ring (gap at the east entrance), corner chhatris, gate posts
  const pa = 14.7, ph = 1.05, q = { mason: [1.3, 0.5], moss: 0.5, col: "stone", bev: 0.08 };
  m.boxb(0, -0.2, -pa, 2 * pa + 0.8, ph + 0.2, 0.8, C.stone, q); m.boxb(0, -0.2, pa, 2 * pa + 0.8, ph + 0.2, 0.8, C.stone, q); m.boxb(-pa, -0.2, 0, 0.8, ph + 0.2, 2 * pa - 0.8, C.stone, q);
  for (const s of [-1, 1]) m.boxb(pa, -0.2, s * (pa + 3.2) / 2 + s * 0.2, 0.8, ph + 0.2, pa - 3.4, C.stone, q);
  for (const [sx, sz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) chhatri(env, m, gm, sx * 16.4, 0, sz * 16.4, 1.5, 3.0, { n: 4, lamps: false });
  for (const s of [-1, 1]) { m.boxb(pa + 0.4, 0, s * 3.4, 1.1, 4.6, 1.1, C.cream, { moss: 0.3, col: "stone" }); kuta(m, pa + 0.4, 4.6, s * 3.4, 1.3, 0.9, C.saff, { ry: Math.PI / 2, door: false }); }
  m.boxb(pa + 0.4, 4.2, 0, 1.2, 0.6, 8.0, C.verm, { moss: 0.2 });
  lampAt(env, m, pa + 1.2, 3.4, -3.4, { intensity: 1.2, distance: 9, glow: 0.9 }); lampAt(env, m, pa + 1.2, 3.4, 3.4, { intensity: 1.2, distance: 9, glow: 0.9 });
  // two-storey arcade on the far (west) side
  const gx = -15.6;
  m.boxb(gx - 5.8, -0.2, 0, 1.0, 8.2, 28.4, C.stone, { mason: [1.4, 0.6], moss: 0.4 }); m.colBox(gx - 3.2, 3.9, 0, 6.6, 8.2, 28.4, { col: "stone" });
  for (let k = 0; k <= 8; k++) {
    const z = -13 + k * 3.25;
    for (const yy of [0, 3.7]) m.boxb(gx + 0.5, yy, z, 0.95, 3.2, 0.95, 0x8f836d, { moss: 0.3, bev: 0.07 });
    if (k < 8) for (const [yy, hh] of [[3.0, 0.7], [6.7, 0.7]]) m.boxb(gx + 0.5, yy, z + 1.625, 0.95, hh, 3.25, C.cream, { moss: 0.3, bev: 0.06 });
    if (k < 8) { const zc = z + 1.625; m.boxb(gx - 5.2, 0.8, zc, 0.12, 2.3, 1.8, C.dark, { aob: 0 }); figure(m, gx - 5.0, 0.9, zc, 1.5, k % 2 ? C.ochre : C.verm, { ry: Math.PI / 2 }); m.boxb(gx - 4.9, 0.85, zc, 0.12, 0.18, 0.28, 0xffb347, EM); if (k % 2 === 0) lampAt(env, m, gx - 3.4, 1.9, zc, { intensity: 1.1, distance: 8, glow: 0.8 }); m.boxb(gx - 5.2, 4.5, zc, 0.12, 2.3, 1.8, C.dark, { aob: 0 }); m.boxb(gx - 5.1, 4.55, zc, 0.12, 0.2, 0.3, 0xffb347, EM); }
  }
  m.boxb(gx - 2.4, 3.1, 0, 6.2, 0.6, 27.6, C.stone, { moss: 0.3 }); m.boxb(gx - 2.4, 6.9, 0, 6.6, 0.5, 28.2, 0xcdbf9e, { moss: 0.35 });
  m.frustum(gx - 2.6, 7.4, 0, 7.4, 29, 5.2, 26.5, 0.8, 0x655b4d, { moss: 0.5 });
  for (let k = 0; k < 7; k++) kuta(m, gx - 0.6, 7.4, -11.5 + k * 3.8, 0.95, 0.8, k % 2 ? C.saff : C.cream, { ry: Math.PI / 2, door: false });
  finish(env, m, env.mats.struct, { name: "stepwell" }); finish(env, gm, env.mats.gold, { name: "stepwell-gold", receive: false });
  env.keepOut.push({ x: sw.x, z: sw.z, r: 22 }, { x: sw.x - 8, z: sw.z, r: 14 });
}

export function buildCave(env) {
  const { H, noise } = env, cv = L.cave, y0 = H(cv.x, cv.z), rock = (x, y, z) => (0.36 + 0.06 * Math.sin(y * 2.2 + x * 0.3) + 0.03 * Math.sin(y * 7.0)) , rc = (lx, ly, lz) => { const v = 0.42 + 0.05 * Math.sin(ly * 1.9) + 0.03 * Math.sin(ly * 6.3 + lx * 0.4); const r = Math.round(v * 255 * 0.98), g = Math.round(v * 255 * 0.92), b = Math.round(v * 255 * 0.8); return (r << 16) | (g << 8) | b; };
  const m = new Mesher({ ground: H, noise, seed: 601, def: { moss: 0.35, bev: 0.12 } }), gm = new Mesher({ ground: H, noise, seed: 602, def: { moss: 0, bev: 0.03, aob: 0.1, gao: 0, dirt: 0, wet: 0.1 } }), rnd = m.rnd;
  m.place(cv.x, y0, cv.z, cv.yaw); gm.place(cv.x, y0, cv.z, cv.yaw);
  // rock mass (hollow around the chamber) + wings
  const rk = { moss: 0.35, seg: 4, bev: 0.5, aob: 0.1 };
  m.boxb(-10.7, -3, -10, 8.6, 25, 20, rc, rk); m.boxb(10.7, -3, -10, 8.6, 25, 20, rc, rk); m.boxb(0, 13.2, -10, 12.8, 8.8, 20, rc, rk); m.boxb(0, -3, -19.5, 12.8, 25, 3, rc, rk);
  m.boxb(0, 7.2, -0.5, 12.8, 6.0, 1.0, rc, Object.assign({}, rk, { bev: 0.2 }));
  for (const sd of [-1, 1]) { m.boxb(sd * 20, -3, -8, 12, 17, 18, rc, { moss: 0.45, seg: 4, bev: 0.6 }); m.boxb(sd * 28, -3, -8, 10, 12, 16, rc, { moss: 0.5, seg: 4, bev: 0.6 }); m.colBox(sd * 22, 5, -8, 20, 16, 18, { col: "stone" }); m.boxb(sd * 4.05, 0, -0.5, 2.7, 7.2, 1.0, rc, { moss: 0.3, bev: 0.15 }); m.colBox(sd * 4.05, 3.6, -0.5, 2.7, 7.2, 1.0, { col: "stone" }); }
  m.colBox(-10.7, 9.5, -10, 8.6, 25, 20, { col: "stone" }); m.colBox(10.7, 9.5, -10, 8.6, 25, 20, { col: "stone" }); m.colBox(0, 17.6, -10, 12.8, 8.8, 20, { col: "stone" }); m.colBox(0, 9.5, -19.5, 12.8, 25, 3, { col: "stone" }); m.colBox(0, 10.2, -0.5, 12.8, 6.0, 1.0, { col: "stone" });
  // facade: pilaster frames, relief figures, veranda
  m.boxb(0, 0, 0.2, 30, 0.7, 0.9, 0x6d6354, { moss: 0.4 });
  for (const sd of [-1, 1]) {
    m.boxb(sd * 6.3, 0.7, 0.35, 5.2, 8.2, 0.5, 0x7a6e5e, { moss: 0.3, mason: [1.3, 0.6] }); m.boxb(sd * 6.3, 3, 0.62, 3.2, 5.0, 0.1, C.dark, { aob: 0 });
    figure(m, sd * 6.3, 3.1, 0.75, 3.4, sd < 0 ? C.verm : C.ochre, { ry: 0 }); m.boxb(sd * 6.3, 2.95, 0.85, 0.6, 0.3, 0.2, 0xffb347, EM); lampAt(env, m, sd * 6.3, 3.6, 1.6, { intensity: 1.3, distance: 10, glow: 1.0 });
    m.boxb(sd * 12.2, 0.7, 0.35, 3.4, 10.5, 0.5, 0x7a6e5e, { moss: 0.35, mason: [1.3, 0.6] });
    for (let k = 0; k < 3; k++) { m.boxb(sd * 12.2, 1.6 + k * 3.2, 0.7, 2.2, 2.2, 0.12, C.dark, { aob: 0 }); figure(m, sd * 12.2, 1.7 + k * 3.2, 0.82, 1.6, k % 2 ? C.cream : C.saff, {}); }
  }
  // door recess + frame
  m.boxb(-3.15, 0.7, 0.7, 0.8, 7.5, 0.8, C.cream, { moss: 0.3 }); m.boxb(3.15, 0.7, 0.7, 0.8, 7.5, 0.8, C.cream, { moss: 0.3 }); m.boxb(0, 7.7, 0.7, 7.2, 0.7, 0.8, C.cream, { moss: 0.3 });
  // veranda roof + round pillars
  m.boxb(0, 8.9, 3.0, 25, 0.9, 6.4, 0x7a6e5e, { moss: 0.4, mason: [1.4, 0.6] }); m.colBox(0, 9.3, 3.0, 25, 1.0, 6.4, { col: "stone" });
  for (const x of [-10.8, -7.2, -3.6, 3.6, 7.2, 10.8]) { pillar(m, x, 0, 5.4, 1.0, 1.55, 0x948873, {}); m.colCyl(x, 0, 5.4, 0.55, 8.4, { col: "stone" }); }
  m.boxb(0, 8.4, 5.4, 26, 0.5, 1.2, C.stoneL, { moss: 0.3 });
  // chaitya (horseshoe) window above
  const wy = 15.4, wr = 4.6;
  for (let k = 0; k < 19; k++) { const a = -0.35 + k / 18 * (Math.PI + 0.7), px = Math.cos(a) * wr, py = wy + Math.sin(a) * wr; m.box(px, py, 0.5, 1.15, 1.15, 1.0, C.cream, { ry: 0, rz: a + Math.PI / 2, moss: 0.35, bev: 0.08 }); }
  m.boxb(0, wy - 4.2, 0.05, 8.2, 8.4, 0.3, C.dark, { aob: 0 });
  m.boxb(0, wy - 3.6, 0.25, 6.4, 6.0, 0.2, 0xffa640, { emit: 1.6, jit: 0, aob: 0, gao: 0, dirt: 0, vari: 0, bev: 0, wet: 0 });
  for (let k = -3; k <= 3; k++) m.boxb(k * 0.95, wy - 3.6, 0.4, 0.14, 6.0, 0.2, 0x3a2a1a, { bev: 0 });
  lampAt(env, m, 0, wy - 1, 3, { intensity: 2.2, distance: 16, glow: 1.6, flicker: 0.3 });
  m.boxb(0, 20.4, 0.4, 3.4, 1.0, 1.4, C.cream, { moss: 0.3 }); for (const dx of [-1, 0, 1]) gm.lathe(dx * 1.2, 21.4, 0.4, [[0, 0], [0.3, 0.02], [0.4, 0.3], [0.25, 0.7], [0.1, 0.95], [0, 1.6]], 9, GOLD, {});
  // interior chamber: walls, vault, octagonal pillars, stupa, lamps
  m.boxb(-5.9, 0, -9.5, 1.0, 7.5, 16, 0x6a6052, { mason: [1.3, 0.6], moss: 0.35 }); m.boxb(5.9, 0, -9.5, 1.0, 7.5, 16, 0x6a6052, { mason: [1.3, 0.6], moss: 0.35 }); m.boxb(0, 0, -17.6, 12.8, 7.5, 1.0, 0x6a6052, { mason: [1.3, 0.6], moss: 0.35 });
  m.colBox(-5.9, 3.7, -9.5, 1.0, 7.5, 16, { col: "stone" }); m.colBox(5.9, 3.7, -9.5, 1.0, 7.5, 16, { col: "stone" }); m.colBox(0, 3.7, -17.6, 12.8, 7.5, 1.0, { col: "stone" });
  m.cyl(0, 7.5, -9.5, 6.4, 6.4, 17, 14, 0x756a5a, { rx: Math.PI / 2, t0: Math.PI, tl: Math.PI, noTop: true, noBot: true, moss: 0.2, bev: 0 });
  for (let k = 0; k < 6; k++) m.cyl(0, 7.5, -2.5 - k * 2.8, 6.45, 6.45, 0.35, 14, 0x8a7d68, { rx: Math.PI / 2, t0: Math.PI, tl: Math.PI, noTop: true, noBot: true, bev: 0 });
  const oct = (r) => Array.from({ length: 8 }, (_, i) => [Math.cos(i / 8 * TAU + Math.PI / 8) * r, Math.sin(i / 8 * TAU + Math.PI / 8) * r]);
  for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) { const x = sx * 3.3, z = -5.2 - k * 4.2; m.prism(x, 0, z, oct(0.62), 7.3, 0x8a7e69, { moss: 0.3, bev: 0 }); m.boxb(x, 0, z, 1.5, 0.35, 1.5, 0x6d6354, {}); m.boxb(x, 7.0, z, 1.5, 0.45, 1.5, 0x8a7e69, {}); m.colCyl(x, 0, z, 0.65, 7.2, { col: "stone" }); lampAt(env, m, x * 0.8, 1.2, z, { intensity: 0.9, distance: 7, glow: 0.6, flicker: 0.8 }); diya(env, m, x * 0.7, 0, z + 0.9, {}); }
  m.cyl(0, 0, -14.4, 2.6, 2.8, 0.7, 16, 0x6d6354, { col: "stone" }); m.lathe(0, 0.7, -14.4, [[0, 0], [2.1, 0], [2.4, 0.5], [2.35, 1.4], [1.9, 2.5], [1.2, 3.1], [0.6, 3.35], [0, 3.4]], 16, 0xb4a487, { moss: 0.25, wet: 0.6 });
  m.boxb(0, 4.1, -14.4, 1.4, 0.6, 1.4, 0xa09480, {}); for (let k = 0; k < 4; k++) m.cyl(0, 4.7 + k * 0.4, -14.4, 0.9 - k * 0.17, 0.9 - k * 0.17, 0.12, 12, 0xcdbf9e, { bev: 0 });
  m.sph(0, 2.4, -11.9, 0.4, 0.6, 0.25, 0xffb347, EM, 6, 5);
  lampAt(env, m, 0, 3.0, -11.0, { intensity: 2.0, distance: 14, glow: 1.4, flicker: 0.4 }); lampAt(env, m, 0, 2.0, -3.0, { intensity: 1.2, distance: 10, glow: 0.8 });
  // vines and shrubs on the rock
  for (let k = 0; k < 20; k++) { const x = (rnd() - 0.5) * 26, yy = 16 + rnd() * 8, len = 3 + rnd() * 7; m.tube([[x, yy, 0.6], [x + (rnd() - 0.5), yy - len * 0.5, 0.9], [x + (rnd() - 0.5) * 1.2, yy - len, 0.8]], 0.05, 0.025, 4, 0x24401c, { steps: 6, cap: false, moss: 0, aob: 0, gao: 0, dirt: 0 }); }
  for (let k = 0; k < 14; k++) m.boxb((rnd() - 0.5) * 26, 0, 6 + rnd() * 4, 0.6 + rnd() * 1.0, 0.5 + rnd() * 0.8, 0.8, 0x6a6052, { ry: rnd() * 6, moss: 0.6, col: false });
  finish(env, m, env.mats.struct, { name: "cave" }); finish(env, gm, env.mats.gold, { name: "cave-gold", receive: false });
  const fx = Math.sin(cv.yaw), fz = Math.cos(cv.yaw);
  env.keepOut.push({ x: cv.x, z: cv.z, r: 14 }, { x: cv.x - fx * 12, z: cv.z - fz * 12, r: 12 }, { x: cv.x + fx * 6 + fz * 12, z: cv.z + fz * 6 - fx * 12, r: 8 }, { x: cv.x + fx * 6 - fz * 12, z: cv.z + fz * 6 + fx * 12, r: 8 });
}

export function buildWatchtower(env) {
  const { H, noise } = env, t = L.tower, y0 = H(t.x, t.z), m = new Mesher({ ground: H, noise, seed: 701, def: { moss: 0.5, bev: 0.1 } }), rnd = m.rnd;
  m.place(t.x, y0, t.z, 0.4);
  m.boxb(0, -2, 0, 9.4, 2.6, 9.4, C.stoneD, { moss: 0.6 }); m.boxb(0, 0, 0, 8.4, 0.6, 8.4, 0x6d6354, { mason: [1.3, 0.6] });
  let y = 0.6; const floors = [[7.4, 4.8], [6.9, 4.2], [6.4, 3.8], [5.9, 3.2]];
  floors.forEach(([w, h], i) => {
    m.boxb(0, y, 0, w, h, w, i % 2 ? 0x7a6e5e : 0x85795f, { mason: [1.2, 0.55], moss: 0.5, seg: 3, col: "stone" });
    m.boxb(0, y + h, 0, w + 0.8, 0.4, w + 0.8, 0xa09480, { moss: 0.5 });
    for (let s = 0; s < 4; s++) { const a = s * Math.PI / 2, nx = Math.sin(a), nz = Math.cos(a); for (const o of [-1.6, 1.6]) { const px = nx * (w / 2 + 0.03) + nz * o, pz = nz * (w / 2 + 0.03) - nx * o; m.boxb(px, y + h * 0.35, pz, nx ? 0.1 : 0.45, 1.5, nz ? 0.1 : 0.45, 0x0c0a08, { aob: 0 }); if (i > 0 && s === 0 && o > 0) { m.boxb(px + nx * 0.06, y + h * 0.45, pz + nz * 0.06, nx ? 0.06 : 0.2, 0.3, nz ? 0.06 : 0.2, 0xffb347, EM); } } }
    y += h + 0.4;
  });
  for (let k = 0; k < 12; k++) { const a = k / 12 * TAU, r = 2.6 + rnd() * 0.5; if (rnd() < 0.45) continue; m.boxb(Math.cos(a) * r, y, Math.sin(a) * r, 1.4, 0.7 + rnd() * 1.3, 1.0, 0x7a6e5e, { ry: -a, rx: (rnd() - 0.5) * 0.3, moss: 0.6 }); }
  m.cyl(1.2, y, 0.4, 0.14, 0.22, 3.2, 6, 0x4a3a2a, { moss: 0 }); for (let j = 0; j < 5; j++) m.sph(1.2 + (rnd() - 0.5) * 1.6, y + 3 + rnd() * 1.0, 0.4 + (rnd() - 0.5) * 1.6, 1.1, 0.8, 1.1, [0x2e5a2a, 0x3a6a30, 0x2a4e26][j % 3], { aob: 0.15, gao: 0, dirt: 0, bev: 0, wet: 0.5 }, 7, 5);
  for (let k = 0; k < 18; k++) { const sz = 0.5 + rnd() * 1.1, a = rnd() * TAU, r = 5.5 + rnd() * 4; m.boxb(Math.cos(a) * r, 0, Math.sin(a) * r, sz * 1.4, sz, sz, 0x6a6052, { ry: rnd() * 6, rx: (rnd() - 0.5) * 0.5, rz: (rnd() - 0.5) * 0.5, moss: 0.6, col: sz > 0.85 ? "stone" : false }); }
  { const w = m.toWorld(0, 2.4, 4.8, new THREE.Vector3()); env.lamp(w.x, w.y, w.z, { color: 0xffa640, intensity: 1.2, distance: 9, glow: 0.8, flicker: 0.6 }); }
  m.boxb(0, 0.6, 3.75, 2.2, 3.2, 0.5, 0x0c0a08, { aob: 0 });
  finish(env, m, env.mats.struct, { name: "watchtower" }); env.keepOut.push({ x: t.x, z: t.z, r: 8 });
}

export function buildColonnade(env) {
  const { H, noise } = env, c = L.colonnade, y0 = H(c.x, c.z), m = new Mesher({ ground: H, noise, seed: 801, def: { moss: 0.5, bev: 0.08 } }), rnd = m.rnd;
  m.place(c.x, y0, c.z, 0);
  m.boxb(0, -2, 0, 29, 2.3, 13, C.stoneD, { moss: 0.6 }); m.boxb(0, 0, 0, 28, 0.28, 12, 0x6d6354, { mason: [1.5, 0.6], moss: 0.5 }); m.colBox(0, 0.14, 0, 28, 0.28, 12, { col: "stone" });
  const F = 0.28, broken = { 1: 1.6, 4: 2.9, 9: 0.9, 11: 3.4 };
  let idx = 0;
  for (let i = 0; i < 6; i++) for (const z of [-3.6, 3.6]) {
    const x = -10.5 + i * 4.2, cut = broken[idx++];
    pillar(m, x, F, z, 0.9, 0.95, 0x948873, cut ? { cut } : {}); m.colCyl(x, F, z, 0.5, cut ? cut + 0.3 : 4.9, { col: "stone" });
  }
  for (let i = 0; i < 2; i++) for (const z of [-3.6, 3.6]) { const x0 = -10.5 + i * 4.2; if (i === 0 || z > 0) m.boxb(x0 + 2.1, F + 4.7, z, 4.6, 0.55, 1.1, 0x948873, { moss: 0.5, col: "stone", ry: 0 }); }
  m.boxb(-8.4, F + 5.25, 0, 1.2, 0.5, 8.4, 0x948873, { moss: 0.5 });
  m.cyl(2.5, F + 0.45, 1.0, 0.45, 0.45, 4.2, 10, 0x8a7e69, { rz: Math.PI / 2, ry: 0.2, moss: 0.6, col: "stone" }); m.cyl(8.0, F + 0.42, -1.6, 0.42, 0.42, 3.4, 10, 0x8a7e69, { rz: Math.PI / 2, ry: -0.5, moss: 0.6, col: "stone" });
  m.cyl(-3.0, F + 0.4, 6.2, 0.4, 0.4, 2.2, 10, 0x8a7e69, { rz: Math.PI / 2, ry: 0.9, moss: 0.6, col: "stone" });
  m.boxb(12.6, F, 1.6, 2.4, 0.5, 1.4, 0x7a6e5e, { ry: 0.5, rx: 0.1, moss: 0.6, col: "stone" });
  for (let k = 0; k < 16; k++) { const sz = 0.4 + rnd() * 0.9; m.boxb(-12 + rnd() * 26, F, -5.5 + rnd() * 11, sz * 1.4, sz, sz * 1.1, 0x756a5a, { ry: rnd() * 6, rx: (rnd() - 0.5) * 0.4, rz: (rnd() - 0.5) * 0.4, moss: 0.65, col: sz > 0.8 ? "stone" : false }); }
  for (const x of [-12.6, 12.6]) for (const z of [-5.2, 5.2]) { diya(env, m, x, F, z, { light: true }); }
  for (const x of [-6.3, 6.3]) { const w = m.toWorld(x, F + 3.0, 0, new THREE.Vector3()); env.lamp(w.x, w.y, w.z, { color: 0xffb347, intensity: 1.2, distance: 11, glow: 0.9, flicker: 0.4 }); m.boxb(x, F + 2.6, 0, 0.3, 0.4, 0.3, 0xffb347, EM); }
  finish(env, m, env.mats.struct, { name: "colonnade" }); env.keepOut.push({ x: c.x, z: c.z, r: 13 }, { x: c.x - 9, z: c.z, r: 6 }, { x: c.x + 9, z: c.z, r: 6 });
}

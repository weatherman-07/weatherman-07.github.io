// Props that tie the world together: the stone arch bridge, the rope bridge, the river ghat with diya steps, banyan seat + ruined shrine,
// roadside bollards and lamp posts, string lights, prayer flags and hanging lanterns (instanced, animated in the shader).
import * as THREE from "three";
import { Mesher, finish, TAU, lerp, sstep, clamp, mulberry32 } from "./world-util.js";
import { C, figure, kuta } from "./world-gopuram.js";
import { diya, chhatri } from "./world-ruins.js";
import { L, riverZ, riverHalfW } from "./world-layout.js";
import { getWind, WIND_PARS } from "./world-wind.js";

const EM = { emit: 3.4, jit: 0, aob: 0, gao: 0, dirt: 0, vari: 0, bev: 0, wet: 0 };
const GOLD = 0xe0aa2a;

// stone arch bridge over the river on the avenue (2 segmental arches, humped deck, parapets with lantern posts)
export function buildStoneBridge(env) {
  const { H, noise } = env, b = L.bridge, zc = (b.z0 + b.z1) / 2, half = (b.z1 - b.z0) / 2, W = b.w;
  const m = new Mesher({ ground: H, noise, seed: 901, def: { moss: 0.45, bev: 0.08 } }), gm = new Mesher({ ground: H, noise, seed: 902, def: { moss: 0, bev: 0.03, aob: 0.1, gao: 0, dirt: 0, wet: 0.1 } });
  m.place(b.x, 0, zc, 0); gm.place(b.x, 0, zc, 0);
  const crest = 0.75, deckY = (z) => b.y + crest * (1 - (z / half) ** 2), slope = (z) => (deckY(z + 0.3) - deckY(z - 0.3)) / 0.6;
  const stone = 0x7d715e, stoneL = 0x948873, N = Math.round(half * 2);
  const hull = [];
  for (let k = 0; k < N; k++) {
    const z = -half + (k + 0.5) * (half * 2 / N), y = deckY(z), phi = Math.atan(slope(z));
    m.box(0, y - 0.4, z, W, 0.8, half * 2 / N + 0.12, stoneL, { rx: -phi, mason: [1.4, 0.7], moss: 0.5, bev: 0.04 });
    for (const sd of [-1, 1]) { m.box(sd * (W / 2 - 0.35), y + 0.5, z, 0.7, 1.0, half * 2 / N + 0.12, stone, { rx: -phi, mason: [1.4, 0.6], moss: 0.55, bev: 0.05 }); m.box(sd * (W / 2 - 0.35), y + 1.08, z, 0.95, 0.22, half * 2 / N + 0.12, stoneL, { rx: -phi, moss: 0.4, bev: 0.05 }); }
  }
  for (let z = -half; z <= half + 0.01; z += 2.5) { const y = deckY(z); hull.push([-W / 2, y, z], [W / 2, y, z], [-W / 2, y - 0.9, z], [W / 2, y - 0.9, z]); }
  m.colHull(hull);
  for (let k = 0; k < N; k += 2) for (const sd of [-1, 1]) { const z = -half + (k + 1) * (half * 2 / N), y = deckY(z); m.colBox(sd * (W / 2 - 0.35), y + 0.55, z, 0.7, 1.2, half * 2 / N * 2 + 0.1, { rx: -Math.atan(slope(z)), col: "stone" }); }
  // substructure: abutments + central pier + two segmental arches (stepped hole in the wall + voussoir rings on both faces)
  m.boxb(0, -2.4, 0, W + 0.6, 3.0, 1.9, 0x5c5347, { moss: 0.6 }); m.boxb(0, 0.0, 0, W, b.y + 0.3, 1.8, stone, { mason: [1.4, 0.65], moss: 0.5, seg: 3 });
  for (const sd of [-1, 1]) { m.boxb(0, -2.4, sd * 9.9, W + 0.6, 4.6, 5.0, 0x5c5347, { moss: 0.6 }); m.boxb(0, 0.0, sd * 9.9, W, b.y + 0.3, 5.0, stone, { mason: [1.4, 0.65], moss: 0.5, seg: 3 }); }
  const rr = 4.71, cy = -3.21, hs = 3.25, th = Math.asin(hs / rr);
  for (const sd of [-1, 1]) {
    const zo = sd * 4.15, ns = 6;
    for (let i = 0; i < ns; i++) {
      const ya = 0.2 + i * 1.3 / ns, yb = ya + 1.3 / ns, hw2 = Math.sqrt(Math.max(0, rr * rr - (yb - cy) ** 2));
      for (const q of [-1, 1]) m.boxb(0, ya - 0.05, zo + q * (hw2 + hs) / 2, W, 1.3 / ns + 0.05, hs - hw2 + 0.02, stone, { mason: [1.4, 0.65], moss: 0.5 });
    }
    const topY = cy + rr, ceil = deckY(zo) - 0.8;
    if (ceil - topY > 0.05) m.boxb(0, topY, zo, W, ceil - topY + 0.02, hs * 2, stone, { mason: [1.4, 0.65], moss: 0.5 });
    for (const fx of [-1, 1]) for (let k = 0; k < 15; k++) {
      const a = -th + (k + 0.5) / 15 * 2 * th, px = Math.sin(a) * (rr + 0.3), py = cy + Math.cos(a) * (rr + 0.3);
      m.box(fx * (W / 2 - 0.05), py, zo + px, 0.5, 0.62, 2 * (rr + 0.3) * Math.sin(th) / 15 + 0.12, k % 2 ? stoneL : 0x867a66, { rz: 0, rx: -a, moss: 0.5, bev: 0.04 });
    }
  }
  m.colBox(0, -0.6, 0, W, 4.0, 1.8, { col: "stone" });
  // lantern posts at the parapet ends and middle, lamps
  for (const z of [-half + 0.9, -half * 0.45, 0, half * 0.45, half - 0.9]) for (const sd of [-1, 1]) {
    const y = deckY(z); m.boxb(sd * (W / 2 - 0.35), y + 1.2, z, 0.95, 1.5, 0.95, C.cream, { moss: 0.3, bev: 0.08 }); m.boxb(sd * (W / 2 - 0.35), y + 2.7, z, 1.15, 0.2, 1.15, stoneL, { moss: 0.3 });
    m.boxb(sd * (W / 2 - 0.35), y + 2.9, z, 0.5, 0.7, 0.5, 0xffb347, EM); m.cone(sd * (W / 2 - 0.35), y + 3.6, z, 0.5, 0.45, 4, 0x6a3a1c, {});
    const w = m.toWorld(sd * (W / 2 - 0.35), y + 3.2, z, new THREE.Vector3()); env.lamp(w.x, w.y, w.z, { color: 0xffb347, intensity: 1.2, distance: 10, glow: 0.9, flicker: 0.4 });
  }
  finish(env, m, env.mats.struct, { name: "stone-bridge" });
  env.keepOut.push({ x: b.x, z: b.z0 + 4, r: 6 }, { x: b.x, z: zc, r: 7 }, { x: b.x, z: b.z1 - 4, r: 6 });
}

// plank rope bridge (rigid collider) across the narrow western gorge
export function buildRopeBridge(env) {
  const { H, noise } = env, r = L.ropeBridge, m = new Mesher({ ground: H, noise, seed: 911, def: { moss: 0.1, bev: 0.02, wet: 0.5, gao: 0.3 } }), rnd = m.rnd;
  const len = r.z1 - r.z0, zc = (r.z0 + r.z1) / 2, sag = (t) => -0.55 * 4 * t * (1 - t), W = 3.3;
  m.place(r.x, 0, zc, 0);
  const yAt = (t) => r.y + sag(t), nPl = Math.round(len / 0.34);
  for (let k = 0; k < nPl; k++) {
    const t = (k + 0.5) / nPl, z = -len / 2 + t * len, y = yAt(t), phi = Math.atan((yAt(t + 0.01) - yAt(t - 0.01)) / (0.02 * len));
    m.box((rnd() - 0.5) * 0.06, y - 0.04, z, W + (rnd() - 0.5) * 0.1, 0.08, 0.3, [0x6a4c30, 0x5a3f28, 0x76563a][k % 3], { rx: -phi, ry: (rnd() - 0.5) * 0.04, bev: 0.01, moss: 0.05 });
  }
  const nS = 9;
  for (let k = 0; k < nS; k++) {   // deck colliders along the sag
    const t0 = k / nS, t1 = (k + 1) / nS, z0 = -len / 2 + t0 * len, z1 = -len / 2 + t1 * len, y0 = yAt(t0), y1 = yAt(t1), L2 = Math.hypot(z1 - z0, y1 - y0), phi = Math.atan2(y1 - y0, z1 - z0);
    m.colBox(0, (y0 + y1) / 2 - 0.2, (z0 + z1) / 2, W, 0.4, L2 + 0.25, { rx: -phi, col: "wood" });
    for (const sd of [-1, 1]) m.colBox(sd * (W / 2 + 0.05), (y0 + y1) / 2 + 0.55, (z0 + z1) / 2, 0.14, 1.1, L2 + 0.2, { rx: -phi, col: "wood" });
  }
  for (const sd of [-1, 1]) {
    const hand = [], low = []; for (let k = 0; k <= 14; k++) { const t = k / 14; hand.push([sd * (W / 2 + 0.05), yAt(t) + 1.1, -len / 2 + t * len]); low.push([sd * (W / 2 + 0.05), yAt(t) + 0.25, -len / 2 + t * len]); }
    m.tube(hand, 0.05, 0.05, 5, 0x8a6a42, { steps: 28, moss: 0, aob: 0, gao: 0 }); m.tube(low, 0.04, 0.04, 5, 0x7a5a38, { steps: 28, moss: 0, aob: 0, gao: 0 });
    for (let k = 1; k < 14; k += 1) { const t = k / 14, z = -len / 2 + t * len; m.cyl(sd * (W / 2 + 0.05), yAt(t) - 0.02, z, 0.025, 0.025, 1.15, 4, 0x7a5a38, { bev: 0, moss: 0, aob: 0, gao: 0 }); }
    for (const [t, zs] of [[0, -1], [1, 1]]) { const z = -len / 2 + t * len; m.cyl(sd * (W / 2 + 0.3), yAt(t) - 0.5, z - zs * 0.4, 0.22, 0.26, 3.2, 8, 0x5a3f28, { moss: 0.2, col: "wood" }); m.cone(sd * (W / 2 + 0.3), yAt(t) + 2.7, z - zs * 0.4, 0.26, 0.4, 8, 0x4a3320, {}); m.sph(sd * (W / 2 + 0.3), yAt(t) + 2.55, z - zs * 0.4, 0.14, 0.14, 0.14, 0xffb347, EM, 5, 4); const w = m.toWorld(sd * (W / 2 + 0.3), yAt(t) + 2.5, z - zs * 0.4, new THREE.Vector3()); env.lamp(w.x, w.y, w.z, { color: 0xffb347, intensity: 1.0, distance: 8, glow: 0.8, flicker: 0.5 }); }
  }
  for (const zs of [-1, 1]) m.boxb(0, r.y - 1.7, zs * (len / 2 + 1.1), W + 1.4, 1.6, 1.4, 0x6d6354, { moss: 0.5 });
  finish(env, m, env.mats.struct, { name: "rope-bridge" });
  env.keepOut.push({ x: r.x, z: zc, r: 12 }, { x: r.x, z: r.z0 - 2, r: 5 }, { x: r.x, z: r.z1 + 2, r: 5 });
}

// river ghat: wide steps down to the water with rows of diyas, cheek walls, a small chhatri, bollards
export function buildGhat(env) {
  const { H, noise } = env, g = L.ghat, m = new Mesher({ ground: H, noise, seed: 921, def: { moss: 0.35, bev: 0.05 } }), gm = new Mesher({ ground: H, noise, seed: 922, def: { moss: 0, bev: 0.03, aob: 0.1, gao: 0, dirt: 0, wet: 0.1 } });
  const x0 = 22, W = 22, nSteps = 10, y0 = 2.45;
  m.place(x0, 0, 50.8, 0); gm.place(x0, 0, 50.8, 0);
  for (let k = 0; k < nSteps; k++) {
    const yt = y0 - 0.25 * (k + 1), z = -0.3 * 0 - 0.6 * (k + 0.5) * -1 * -1;
    m.boxb(0, -1.6, -0.6 * (k + 0.5), W, yt + 1.6, 0.62, k % 2 ? 0x8a7d68 : 0x7d715e, { mason: [1.5, 0.5], moss: 0.3 + 0.03 * k, col: "stone", wet: 0.6 });
    if (k % 2 === 1) for (let i = 0; i < 17; i++) { const x = -W / 2 + 0.9 + i * (W - 1.8) / 16; diya(env, m, x, yt, -0.6 * (k + 0.5) + 0.12, { light: i % 4 === 2 && k % 4 === 1 }); }
  }
  for (const sd of [-1, 1]) { m.boxb(sd * (W / 2 + 0.5), -1.6, -3.1, 1.0, y0 + 1.6 + 0.9, 7.0, 0x6d6354, { mason: [1.4, 0.55], moss: 0.5, col: "stone" }); m.boxb(sd * (W / 2 + 0.5), y0 + 0.9, -3.1, 1.3, 0.3, 7.3, C.stoneL, { moss: 0.4 }); }
  chhatri(env, m, gm, W / 2 + 4.5, y0 - 0.2, 2.0, 1.6, 3.2, { n: 4, lamps: true });
  for (let k = 0; k < 8; k++) for (const sd of [-1, 1]) { const z = 3.5 + k * 3.0; if (k < 2) continue; m.boxb(sd * (W / 2 + 0.2), y0 - 0.1, z, 0.7, 0.9, 0.7, C.stoneL, { moss: 0.3, bev: 0.06 }); }
  finish(env, m, env.mats.struct, { name: "ghat" }); finish(env, gm, env.mats.gold, { name: "ghat-gold", receive: false });
  env.keepOut.push({ x: x0, z: 49, r: 12 }, { x: x0 + 14.5, z: 52.5, r: 4 });
}

// stone seat around the banyan, small ruined shrine, red threads
export function buildBanyanRuins(env) {
  const { H, noise } = env, b = L.banyan, y0 = H(b.x, b.z), m = new Mesher({ ground: H, noise, seed: 931, def: { moss: 0.55, bev: 0.08 } }), rnd = m.rnd;
  m.place(b.x, y0, b.z, 0);
  m.cyl(0, -0.5, 0, 6.3, 6.5, 1.3, 20, 0x6d6354, { moss: 0.6, col: "stone" }); m.cyl(0, 0.8, 0, 5.8, 6.0, 0.28, 20, 0x8a7d68, { moss: 0.4 });
  m.cyl(0, 1.08, 0, 4.2, 4.4, 0.2, 20, 0x7a6e5e, { moss: 0.5 });
  for (let k = 0; k < 24; k++) { const a = k / 24 * TAU; if (k % 2 === 0) diya(env, m, Math.cos(a) * 5.7, 1.08, Math.sin(a) * 5.7, { light: k % 6 === 0 }); }
  for (const [yy, rr] of [[2.9, 2.14], [4.4, 1.98], [5.9, 1.95]]) m.cyl(0, yy, 0, rr, rr, 0.16, 14, C.verm, { moss: 0, bev: 0, wet: 0.4 });
  // ruined shrine: three walls, fallen lintel, lingam, roots over it
  m.place(b.x + 8.5, y0, b.z + 6.0, -0.5);
  m.boxb(0, -0.6, 0, 5.4, 0.9, 5.2, 0x5c5347, { moss: 0.6, col: "stone" });
  m.boxb(-2.2, 0.3, 0, 0.9, 3.2, 4.6, 0x7a6e5e, { mason: [1.2, 0.55], moss: 0.6, col: "stone" }); m.boxb(2.2, 0.3, 0, 0.9, 2.2, 4.6, 0x7a6e5e, { mason: [1.2, 0.55], moss: 0.6, col: "stone" }); m.boxb(0, 0.3, -2.2, 4.4, 3.0, 0.9, 0x7a6e5e, { mason: [1.2, 0.55], moss: 0.6, col: "stone" });
  m.boxb(0.9, 0.3, 4.2, 3.4, 0.7, 0.8, 0x7a6e5e, { ry: 0.4, rx: 0.1, moss: 0.6, col: "stone" });
  m.cyl(0, 0.3, -0.6, 0.55, 0.65, 0.5, 10, 0x6d6354, { moss: 0.4 }); m.lathe(0, 0.8, -0.6, [[0.22, 0], [0.24, 0.35], [0.2, 0.6], [0.09, 0.78], [0, 0.82]], 9, 0x8a2218, { moss: 0, wet: 0.7 });
  diya(env, m, -0.5, 0.8, 0.1, { light: true }); diya(env, m, 0.5, 0.8, 0.1, {});
  for (let k = 0; k < 8; k++) m.tube([[-2.4 + rnd() * 4.8, 3.0 + rnd(), -2.3], [-2 + rnd() * 4, 1.6, -1.2 + rnd()], [-1.5 + rnd() * 3, 0.3, 0.4 + rnd()]], 0.12 + rnd() * 0.1, 0.06, 5, 0x5a4838, { steps: 8, moss: 0.1 });
  finish(env, m, env.mats.struct, { name: "banyan-ruins" });
  env.keepOut.push({ x: b.x + 8.5, z: b.z + 6, r: 4.5 });
}

// bollards + lamp posts along the stone roads, fallen pillars scattered near the roads
export function buildRoadside(env) {
  const { H, noise, S } = env, m = new Mesher({ ground: H, noise, seed: 941, def: { moss: 0.5, bev: 0.06 } }), rnd = m.rnd;
  m.place(0, 0, 0, 0);
  const post = (x, z, ry = 0) => {
    const y = H(x, z); m.boxb(x, y - 0.3, z, 0.6, 2.2, 0.6, C.stone, { moss: 0.4, ry, col: "stone" }); m.boxb(x, y + 1.9, z, 0.8, 0.22, 0.8, C.stoneL, { moss: 0.3, ry });
    m.boxb(x, y + 2.12, z, 0.46, 0.55, 0.46, 0xffb347, EM); m.cone(x, y + 2.67, z, 0.46, 0.35, 4, 0x6a3a1c, { ry }); env.lamp(x, y + 2.4, z, { color: 0xffb347, intensity: 1.1, distance: 9, glow: 0.8, flicker: 0.45 });
  };
  for (const z of [-4, -16, 100, 86, 72]) { post(-5.6, z); post(5.6, z); }
  for (const z of [34 + 22, 8, 6]) { /* bridge ends are handled by the bridge itself */ }
  for (let z = -2; z > -40; z -= 3.4) for (const sd of [-1, 1]) { const x = sd * 5.1, y = H(x, z); if (Math.abs(z + 20) < 8 && Math.abs(x) > 4) continue; m.boxb(x, y - 0.2, z, 0.5, 0.75, 0.5, C.stoneL, { moss: 0.35, ry: rnd() * 0.4, col: false, bev: 0.06 }); }
  for (const [x, z] of [[-58, 40], [60, -34], [22, -6], [-26, -22], [48, 40], [-12, 70]]) {   // fallen pillars
    const y = H(x, z), ry = rnd() * TAU; m.cyl(x, y + 0.45, z, 0.44, 0.48, 4.2, 10, 0x8a7e69, { rz: Math.PI / 2, ry, moss: 0.6, col: "stone" });
    m.cyl(x + Math.cos(ry) * 3.6, y + 0.35, z - Math.sin(ry) * 3.6, 0.42, 0.46, 2.2, 10, 0x8a7e69, { rz: Math.PI / 2, ry: ry + 0.4, moss: 0.6, col: "stone" });
    m.boxb(x - Math.cos(ry) * 3.2, y - 0.1, z + Math.sin(ry) * 3.2, 1.2, 0.9, 1.2, 0x6d6354, { ry, moss: 0.6, col: "stone" });
  }
  finish(env, m, env.mats.struct, { name: "roadside" });
}

// ---------------------------------------------------------------------------------------------- strings of lights, flags, lanterns
const catenary = (a, b, sag, n) => { const out = []; for (let i = 0; i <= n; i++) { const t = i / n; out.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t) - sag * 4 * t * (1 - t), lerp(a[2], b[2], t)]); } return out; };

// a reusable set of pole-and-string decorations (catenary wires with bulbs / pennants / paper lanterns); call finalize() once at the end
export function createStringSet(env, opt = {}) {
  const { H, noise, sh, level } = env, group = env.group, rnd = mulberry32(31337);
  const strings = [], flags = [], lanterns = [];
  const poles = new Mesher({ ground: H, noise, seed: 951, def: { moss: 0.1, bev: 0.03, aob: 0.1 } });
  poles.place(0, 0, 0, 0);
  const pole = (x, z, h = 7.5) => { const y = H(x, z); poles.cyl(x, y - 0.3, z, 0.09, 0.14, h + 0.3, 6, 0x4a3626, { moss: 0, col: false }); poles.colCyl(x, y, z, 0.16, h, { col: "wood" }); return [x, y + h, z]; };
  const link = (a, b, o = {}) => {
    const sag = o.sag == null ? 0.9 : o.sag, n = Math.max(6, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / (o.step || 0.9)));
    const pts = catenary(a, b, sag, n); poles.tube(catenary(a, b, sag, 8), 0.012, 0.012, 3, 0x1a1410, { steps: 12, moss: 0, aob: 0, gao: 0, dirt: 0, cap: false });
    if (o.bulbs !== false) pts.forEach((p, i) => { if (i % 1 === 0) strings.push([p[0], p[1] - 0.06, p[2], i % 3]); });
    if (o.flags) pts.forEach((p, i) => { if (i % 1 === 0 && i > 0 && i < n) flags.push([p[0], p[1], p[2], Math.atan2(b[0] - a[0], b[2] - a[2]), i % 5]); });
    if (o.lanterns) for (let i = 2; i < n - 1; i += o.lanterns) lanterns.push([pts[i][0], pts[i][1] - 0.1, pts[i][2], i % 3]);
    return pts;
  };
  const finalize = () => {
  finish(env, poles, env.mats.struct, { name: (opt.name || "strings") + "-poles" });
  const q = level === "low" ? 0.5 : 1;
  // bulbs: instanced emissive spheres
  const bulbGeo = new THREE.IcosahedronGeometry(0.075, 0), bulbMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, Math.max(1, strings.length)); const cols = [new THREE.Color(1.0, 0.72, 0.28).multiplyScalar(3.2), new THREE.Color(1.0, 0.52, 0.2).multiplyScalar(3.0), new THREE.Color(1.0, 0.86, 0.5).multiplyScalar(3.4)];
  const _m = new THREE.Matrix4();
  strings.forEach((s, i) => { _m.makeTranslation(s[0], s[1], s[2]); bulbs.setMatrixAt(i, _m); bulbs.setColorAt(i, cols[s[3]]); });
  bulbs.instanceMatrix.needsUpdate = true; if (bulbs.instanceColor) bulbs.instanceColor.needsUpdate = true; bulbs.frustumCulled = true; bulbs.computeBoundingSphere(); bulbs.name = "string-bulbs"; group.add(bulbs);
  // flags: pennants of two cloth segments that stream downwind and ripple
  const wind = getWind(env), fGeo = new THREE.BufferGeometry(), fp = [], fc = [], fid = [];
  const fcols = [0xe0701c, 0xc2271a, 0xefe9d6, 0x3f8a4a, 0xe0b020].map((h) => new THREE.Color(h));
  flags.forEach((f, i) => {
    const a = f[3], sx = Math.sin(a), sz = Math.cos(a), c = fcols[f[4]];
    const at = (u, t) => [f[0] + sx * u, f[1] - 0.5 * t, f[2] + sz * u, t];
    const v = [at(-0.19, 0), at(0.19, 0), at(-0.095, 0.5), at(0.095, 0.5), at(0, 1)];
    for (const k of [0, 1, 3, 0, 3, 2, 2, 3, 4]) { const p = v[k], shade = 1 - 0.18 * p[3]; fp.push(p[0], p[1], p[2]); fc.push(c.r * shade, c.g * shade, c.b * shade); fid.push(p[3], i * 0.37, sz, -sx); }
  });
  fGeo.setAttribute("position", new THREE.Float32BufferAttribute(fp, 3)); fGeo.setAttribute("color", new THREE.Float32BufferAttribute(fc, 3)); fGeo.setAttribute("aW", new THREE.Float32BufferAttribute(fid, 4));
  const fMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: true });
  fMat.onBeforeCompile = (s) => { Object.assign(s.uniforms, wind.U); s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aW;\n" + WIND_PARS).replace("#include <begin_vertex>", `#include <begin_vertex>
    float t_ = aW.x; vec2 lean_ = windLean(position.xz, aW.y * 3.0);
    float fl_ = sin(uTime * (5.0 + uWind.z * 5.0) - t_ * 3.8 + aW.y * 7.0) * (0.035 + 0.1 * uWind.z) * t_;
    transformed.xz += lean_ * t_ * 0.27 + aW.zw * fl_;
    transformed.y += min(dot(lean_, lean_) * 0.16, 0.32) * t_ * t_ + fl_ * 0.25;`); };
  fMat.customProgramCacheKey = () => "wflags";
  const flagMesh = new THREE.Mesh(fGeo, fMat); flagMesh.name = "flags"; group.add(flagMesh);
  // lanterns: hexagonal paper lanterns swinging
  const lg = new Mesher({ ground: () => -999, seed: 7, def: { jit: 0, aob: 0, gao: 0, dirt: 0, vari: 0, moss: 0, wet: 0, bev: 0 } });
  lg.cyl(0, 0, 0, 0.24, 0.3, 0.1, 6, 0x3a2418, {}); lg.cyl(0, 0.1, 0, 0.28, 0.2, 0.5, 6, 0xffffff, {}); lg.cyl(0, 0.6, 0, 0.12, 0.3, 0.1, 6, 0x3a2418, {}); lg.cone(0, 0.7, 0, 0.3, 0.22, 6, 0x3a2418, {});
  const lGeo = lg.build(), lMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  lMat.onBeforeCompile = (s) => { Object.assign(s.uniforms, wind.U); s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\n" + WIND_PARS).replace("#include <begin_vertex>", `#include <begin_vertex>
    float ph_ = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.5; vec2 sw_ = windLean(instanceMatrix[3].xz, ph_) * 0.24 + vec2(sin(uTime * 2.1 + ph_), cos(uTime * 1.7 + ph_)) * (0.04 + 0.07 * uWind.z);
    float arm_ = 0.82 - transformed.y; transformed.xz += sw_ * arm_; transformed.y += dot(sw_, sw_) * arm_ * 0.4;`); };
  lMat.customProgramCacheKey = () => "wlantern";
  const lant = new THREE.InstancedMesh(lGeo, lMat, Math.max(1, lanterns.length)); const lcols = [0xff7a2a, 0xffa030, 0xff5a30].map((h) => new THREE.Color(h).multiplyScalar(2.4));
  lanterns.forEach((l, i) => { _m.makeTranslation(l[0], l[1] - 0.7, l[2]); lant.setMatrixAt(i, _m); lant.setColorAt(i, lcols[l[3]]); });
  lant.instanceMatrix.needsUpdate = true; if (lant.instanceColor) lant.instanceColor.needsUpdate = true; lant.computeBoundingSphere(); lant.name = "lanterns"; group.add(lant);
  lanterns.forEach((l, i) => { if (i % (opt.lampEvery || 2) === 0) env.lamp(l[0], l[1] - 0.4, l[2], { color: 0xffa040, intensity: 0.9, distance: 8, glow: 0.7, flicker: 0.45 }); });
  env.updaters.push(() => { const k = 0.1 + 0.9 * sh.U.uLamp.value; bulbMat.color.setScalar(k); lMat.color.setScalar(k); });
  env.disposers.push(() => { group.remove(bulbs, flagMesh, lant); bulbGeo.dispose(); bulbMat.dispose(); bulbs.dispose(); fGeo.dispose(); fMat.dispose(); lGeo.dispose(); lMat.dispose(); lant.dispose(); });
  };
  return { pole, link, finalize, poles };
}

export function buildStrings(env) {
  const { pole, link, finalize } = createStringSet(env);
  // avenue: pole lines on both sides in front of the gopuram, cross strings
  const ave = []; for (let z = -4; z >= -36; z -= 8) ave.push(z);
  const L1 = ave.map((z) => pole(-6.4, z, 7.2)), R1 = ave.map((z) => pole(6.4, z, 7.2));
  for (let i = 0; i < ave.length - 1; i++) { link(L1[i], L1[i + 1], { sag: 0.7 }); link(R1[i], R1[i + 1], { sag: 0.7 }); }
  for (let i = 0; i < ave.length; i += 1) link(L1[i], R1[i], { sag: 1.0, step: 1.0, flags: i % 2 === 0, lanterns: i % 2 === 1 ? 4 : 0 });
  // plaza and bridge approach: flags
  const pz = [[-10, 14], [10, 14], [-10, 4], [10, 4]].map(([x, z]) => pole(x, z, 6.4));
  link(pz[0], pz[1], { flags: true, sag: 1.2, bulbs: false }); link(pz[2], pz[3], { flags: true, sag: 1.2, bulbs: false }); link(pz[0], pz[2], { sag: 0.8 }); link(pz[1], pz[3], { sag: 0.8 });
  // courtyard: along the mandapa approach
  const cp = [[-9, -58], [9, -58], [-9, -70], [9, -70]].map(([x, z]) => pole(x, z, 6.0));
  link(cp[0], cp[1], { flags: true, sag: 1.0, lanterns: 5 }); link(cp[2], cp[3], { flags: true, sag: 1.0, lanterns: 5 }); link(cp[0], cp[2], { sag: 0.7 }); link(cp[1], cp[3], { sag: 0.7 });
  // ghat and torana grove
  const gp = [[10, 48], [34, 48], [10, 62], [34, 62]].map(([x, z]) => pole(x, z, 6.2));
  link(gp[0], gp[1], { flags: true, sag: 1.4, lanterns: 4 }); link(gp[2], gp[3], { flags: true, sag: 1.4 }); link(gp[0], gp[2], { sag: 0.8 }); link(gp[1], gp[3], { sag: 0.8 });
  const tp = [[34, 70], [54, 70], [34, 84], [54, 84]].map(([x, z]) => pole(x, z, 6.0));
  link(tp[0], tp[1], { flags: true, sag: 1.2, lanterns: 4 }); link(tp[2], tp[3], { flags: true, sag: 1.2 }); link(tp[0], tp[2], { sag: 0.8 }); link(tp[1], tp[3], { sag: 0.8 });
  // prayer flags across the river west of the stone bridge and at the rope bridge towers
  const rf = [[-14, 30], [-14, 50]].map(([x, z]) => pole(x, z, 8.5)); link(rf[0], rf[1], { flags: true, sag: 1.6, bulbs: false });
  const ps = [[-86.8, 18], [-81.2, 18], [-86.8, 44], [-81.2, 44]].map(([x, z]) => pole(x, z, 5.0)); link(ps[0], ps[2], { flags: true, sag: 1.0, bulbs: false }); link(ps[1], ps[3], { flags: true, sag: 1.0, bulbs: false });

  finalize();
}

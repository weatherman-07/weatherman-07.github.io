// More distinct temples: the Hoysala star-plan temple framed by the big western waterfall, a roadside shrine with bells and a red lingam,
// the lotus-pond pavilion with its causeway, and the hilltop shikhara with the spring that feeds the eastern cascade.
import * as THREE from "three";
import { Mesher, finish, TAU, lerp, sstep } from "./world-util.js";
import { C, figure, kuta } from "./world-gopuram.js";
import { pillar, buildShikhara, stepRoof } from "./world-halls.js";
import { chhatri, diya } from "./world-ruins.js";
import { lingam } from "./world-statues.js";
import { L } from "./world-layout.js";

const EM = { emit: 3.4, jit: 0, aob: 0, gao: 0, dirt: 0, vari: 0, bev: 0, wet: 0 };
const GOLD = 0xe0aa2a;
const star = (n, r0, r1, rot = Math.PI / 2) => Array.from({ length: 2 * n }, (_, i) => { const a = i / (2 * n) * TAU + rot, r = i % 2 ? r1 : r0; return [Math.cos(a) * r, Math.sin(a) * r]; });
const lampAt = (env, m, lx, ly, lz, o) => { const w = m.toWorld(lx, ly, lz, new THREE.Vector3()); env.lamp(w.x, w.y, w.z, Object.assign({ color: 0xffb347, intensity: 1.1, distance: 9, glow: 0.8, flicker: 0.4 }, o)); };

export function buildHoysala(env) {
  const { H, noise } = env, h = L.hoysala, y0 = H(h.x, h.z), m = new Mesher({ ground: H, noise, seed: 1201, def: { moss: 0.35, bev: 0.06 } }), gm = new Mesher({ ground: H, noise, seed: 1202, def: { moss: 0, bev: 0.03, aob: 0.1, gao: 0, dirt: 0, wet: 0.1 } });
  m.place(h.x, y0, h.z, h.yaw); gm.place(h.x, y0, h.z, h.yaw);
  const st = [0x8f8a72, 0x6f6a58, 0x9a957c, 0x7a7562, 0x8f8a72];
  // star platform (jagati) with horizontal frieze bands + front extension and steps
  m.prism(0, -1.2, 0, star(8, 9.2, 7.4), 1.3, 0x5c5347, { moss: 0.5 });
  const bands = [[0, 0.32, 9.5, 7.7], [0.32, 0.36, 9.2, 7.4], [0.68, 0.34, 9.35, 7.55], [0.98, 0.32, 9.1, 7.3]];
  bands.forEach(([yy, hh, r0, r1], i) => m.prism(0, yy, 0, star(8, r0, r1), hh, st[i % 5], { moss: 0.3, aob: 0.1, bev: 0 }));
  m.colCyl(0, -1.2, 0, 8.6, 2.5, { col: "stone" });
  m.boxb(0, -1.2, 11.0, 10.6, 2.5, 5.4, 0x5c5347, { moss: 0.5 }); m.boxb(0, 0, 11.0, 10.4, 1.3, 5.3, st[0], { moss: 0.3, mason: [1.3, 0.5] }); m.colBox(0, 0.15, 11.0, 10.6, 2.5, 5.4, { col: "stone" });
  for (let k = 0; k < 6; k++) m.boxb(0, -1.2, 13.95 + 0.5 * k, 9.0, 2.5 - 0.2 * (k + 1), 0.52, k % 2 ? st[1] : st[0], { moss: 0.4, bev: 0.04 });
  const FY = 1.3;
  // shrine walls: five stacked star prisms (frieze layers), figures at the tips, eave slab
  for (let i = 0; i < 5; i++) m.prism(0, FY + i * 1.08, 0, star(8, 5.0 - (i % 2) * 0.12, 3.9 - (i % 2) * 0.1), 1.08, st[i % 5], { moss: 0.28, aob: 0.1, bev: 0 });
  m.colCyl(0, FY, 0, 4.4, 6.6, { col: "stone" });
  for (let i = 0; i < 8; i++) { const a = Math.PI / 2 + i * Math.PI / 4, r = 5.2; figure(m, Math.cos(a) * r, FY + 0.3, Math.sin(a) * r, 2.2, i % 2 ? C.ochre : C.verm, { ry: Math.PI / 2 - a }); }
  m.prism(0, FY + 5.4, 0, star(8, 6.3, 5.0), 0.38, 0xb4a487, { moss: 0.3, bev: 0 });
  // tower: five shrinking star tiers with eave slabs, domed crown, kalasha
  for (let i = 0; i < 5; i++) {
    const r = 4.3 - i * 0.62, y = FY + 5.8 + i * 1.5;
    m.prism(0, y, 0, star(8, r, r * 0.78), 1.1, i % 2 ? st[1] : st[2], { moss: 0.3, bev: 0 });
    m.prism(0, y + 1.1, 0, star(8, r + 0.45, r * 0.78 + 0.3), 0.32, 0xb4a487, { moss: 0.3, bev: 0 });
    for (let k = 0; k < 8; k++) { const a = Math.PI / 2 + k * Math.PI / 4; kuta(m, Math.cos(a) * (r + 0.1), y, Math.sin(a) * (r + 0.1), 0.62, 0.55, C.cream, { ry: Math.PI / 2 - a, door: false }); }
  }
  const yt = FY + 5.8 + 5 * 1.5;
  m.lathe(0, yt, 0, [[0, 0], [1.9, 0], [2.0, 0.3], [1.7, 0.9], [1.2, 1.6], [0.6, 2.1], [0.3, 2.35], [0, 2.4]], 14, 0xb4a487, { moss: 0.25 });
  gm.lathe(0, yt + 2.3, 0, [[0, 0], [0.3, 0.02], [0.4, 0.3], [0.28, 0.6], [0.5, 0.78], [0.16, 1.05], [0.08, 2.0], [0, 2.6]], 10, GOLD, {});
  lampAt(env, m, 0, yt + 3.3, 2.0, { intensity: 1.8, distance: 14, glow: 1.4, flicker: 0.2, color: 0xffc860 });
  // doorway glow and porch (navaranga) with lathe-turned pillars
  m.boxb(0, FY, 4.0, 2.2, 3.4, 0.2, 0x0e0b08, { aob: 0 }); m.boxb(0, FY + 0.4, 4.1, 1.3, 2.4, 0.1, 0xffa640, { emit: 2.4, jit: 0, aob: 0, gao: 0, dirt: 0, vari: 0, bev: 0, wet: 0 });
  lampAt(env, m, 0, FY + 1.6, 5.2, { intensity: 1.6, distance: 10, glow: 1.0, flicker: 0.5 });
  for (const sx of [-1, 1]) for (const z of [7.3, 12.2]) { pillar(m, sx * 3.7, FY, z, 0.82, 0.7, 0x948873); m.colCyl(sx * 3.7, FY, z, 0.42, 3.8, { col: "stone" }); lampAt(env, m, sx * 3.0, FY + 2.8, z, { intensity: 0.9, distance: 8, glow: 0.7 }); }
  const py = FY + 0.3 + 4.58 * 0.7 + 0.35;
  m.boxb(0, py, 9.8, 10.4, 0.5, 8.2, C.stone, { moss: 0.3, mason: [1.4, 0.5] });
  stepRoof(m, 0, py + 0.5, 9.8, 10.8, 8.6, 3, C.verm, 2.6, 2.0, 0.8);
  for (let k = 0; k < 16; k++) { const a = k / 16 * TAU; if (Math.abs(Math.cos(a)) < 0.2 && Math.sin(a) < -0.3) continue; diya(env, m, Math.cos(a) * 9.0, 0.7, Math.sin(a) * 9.0, { light: k % 4 === 0 }); }
  for (let k = 0; k < 3; k++) diya(env, m, -1.0 + k, FY, 14.9 - 0.0, {});
  finish(env, m, env.mats.struct, { name: "hoysala" }); finish(env, gm, env.mats.gold, { name: "hoysala-gold", receive: false });
  env.keepOut.push({ x: h.x, z: h.z, r: 12 }, { x: h.x + Math.sin(h.yaw) * 11, z: h.z + Math.cos(h.yaw) * 11, r: 5 });
}

export function buildRoadShrine(env) {
  const { H, noise } = env, s = L.roadShrine, y0 = H(s.x, s.z), m = new Mesher({ ground: H, noise, seed: 1301, def: { moss: 0.35, bev: 0.05 } }), gm = new Mesher({ ground: H, noise, seed: 1302, def: { moss: 0, bev: 0.03, aob: 0.1, gao: 0, dirt: 0, wet: 0.1 } });
  m.place(s.x, y0, s.z, s.yaw); gm.place(s.x, y0, s.z, s.yaw);
  m.boxb(0, -0.9, 0, 6.2, 1.2, 5.8, 0x5c5347, { moss: 0.5 }); m.boxb(0, 0, 0, 5.6, 0.3, 5.2, 0x7a6e5e, { mason: [1.3, 0.5], moss: 0.4 }); m.colBox(0, 0.1, 0, 5.8, 0.6, 5.4, { col: "stone" });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { m.boxb(sx * 2.1, 0.3, sz * 1.9, 0.5, 2.8, 0.5, 0x948873, { moss: 0.3, bev: 0.06 }); m.colBox(sx * 2.1, 1.7, sz * 1.9, 0.5, 2.8, 0.5, { col: "stone" }); m.boxb(sx * 2.1, 3.1, sz * 1.9, 0.8, 0.2, 0.8, C.stoneL, {}); }
  m.boxb(0, 0.3, -2.0, 4.0, 2.8, 0.5, 0x7a6e5e, { mason: [1.2, 0.5], moss: 0.4 }); m.boxb(0, 0.9, -1.72, 1.6, 1.6, 0.1, C.dark, { aob: 0 });
  m.boxb(0, 3.3, 0, 6.0, 0.35, 5.6, 0xb4a487, { moss: 0.3 }); m.frustum(0, 3.65, 0, 6.2, 5.8, 1.2, 1.0, 2.0, 0x8a3a24, { moss: 0.5, wet: 0.7 }); m.boxb(0, 5.6, 0, 1.4, 0.2, 1.2, 0x6a3a1c, {}); gm.lathe(0, 5.8, 0, [[0, 0], [0.2, 0.02], [0.28, 0.25], [0.18, 0.5], [0.07, 0.7], [0, 1.1]], 8, GOLD, {});
  { const w = m.toWorld(0, 0.3, -0.9, new THREE.Vector3()); lingam(m, gm, w.x, w.z, w.y, 0.9); }
  m.place(s.x, y0, s.z, s.yaw); gm.place(s.x, y0, s.z, s.yaw);
  for (const x of [-0.9, 0.9]) diya(env, m, x, 0.3, -0.2, { light: x > 0 });
  // bell frame in front: two posts, a beam and nine brass bells; a big bell on its own gantry
  for (const sx of [-1, 1]) m.boxb(sx * 2.8, 0, 3.6, 0.28, 2.9, 0.28, 0x4a3626, { moss: 0, col: "wood" });
  m.boxb(0, 2.8, 3.6, 6.0, 0.22, 0.3, 0x4a3626, { moss: 0 });
  for (let k = 0; k < 9; k++) { const x = -2.4 + k * 0.6; gm.cyl(x, 2.35, 3.6, 0.012, 0.012, 0.45, 4, 0x6a5a3a, {}); gm.lathe(x, 1.75, 3.6, [[0.0, 0.6], [0.06, 0.58], [0.12, 0.5], [0.2, 0.3], [0.27, 0.0], [0.24, -0.02]], 8, 0xd8a52a, {}); gm.sph(x, 1.7, 3.6, 0.05, 0.05, 0.05, 0x6a5a3a, {}, 4, 3); }
  for (const sx of [-1, 1]) m.boxb(sx * 3.6, 0, 6.2, 0.4, 3.4, 0.4, 0x4a3626, { moss: 0, col: "wood" });
  m.boxb(0, 3.1, 6.2, 7.6, 0.28, 0.34, 0x4a3626, { moss: 0 }); gm.lathe(0, 1.6, 6.2, [[0, 1.4], [0.18, 1.35], [0.3, 1.15], [0.55, 0.6], [0.7, 0.0], [0.64, -0.05]], 10, 0xc8982a, {});
  for (let k = 0; k < 6; k++) m.quad([-2.8 + k * 1.1, 3.3, 3.55], [-2.7 + k * 1.1, 3.3, 3.55], [-2.65 + k * 1.1, 2.3, 3.55], [-2.85 + k * 1.1, 2.4, 3.55], k % 2 ? C.verm : C.saff, { double: true });
  for (const [lx, ly, lz] of [[0, 3.0, 0.2], [-2.8, 2.9, 3.6], [2.8, 2.9, 3.6]]) lampAt(env, m, lx, ly, lz, { intensity: 1.3, distance: 10, glow: 0.9 });
  m.boxb(-2.2, 0, 7.8, 1.1, 0.8, 1.7, 0xa09480, { moss: 0.4, col: "stone" }); m.sph(-2.2, 1.0, 7.8, 0.55, 0.45, 0.8, 0xa09480, { moss: 0.3 }, 8, 6);
  m.cyl(0, 0, -7, 0.55, 0.9, 8.6, 8, 0x5a4636, { moss: 0.2, col: "wood" });
  finish(env, m, env.mats.struct, { name: "road-shrine" }); finish(env, gm, env.mats.gold, { name: "road-shrine-gold", receive: false });
  env.keepOut.push({ x: s.x, z: s.z, r: 8 }, { x: s.x - Math.sin(s.yaw) * 7, z: s.z - Math.cos(s.yaw) * 7, r: 3.5 });
}

export function buildLotusPavilion(env) {
  const { H, noise } = env, p = L.pond, m = new Mesher({ ground: H, noise, seed: 1401, def: { moss: 0.4, bev: 0.06 } }), gm = new Mesher({ ground: H, noise, seed: 1402, def: { moss: 0, bev: 0.03, aob: 0.1, gao: 0, dirt: 0, wet: 0.1 } });
  const iy = 1.05;
  m.place(p.x, 0, p.z, 0); gm.place(p.x, 0, p.z, 0);
  m.cyl(0, -2.4, 0, p.island + 0.4, p.island + 0.9, 3.6, 24, 0x6d6354, { moss: 0.6, wet: 0.9, col: "stone" });
  chhatri(env, m, gm, 0, iy, 0, 3.1, 3.7, { n: 8, lamps: true, dh: 1.15 });
  m.cyl(0, iy, 0, 0.7, 0.9, 0.55, 8, 0x6d6354, { moss: 0.3 }); m.lathe(0, iy + 0.55, 0, [[0.28, 0], [0.3, 0.45], [0.25, 0.75], [0.1, 0.95], [0, 1.0]], 9, 0x8a2218, { moss: 0, wet: 0.8 });
  // causeway on piers from the west shore
  const x0 = -17, x1 = -p.island + 0.4, yA = 1.72, yB = 1.28, n = 9;
  const hull = []; for (let k = 0; k <= n; k++) { const x = lerp(x0, x1, k / n), y = lerp(yA, yB, k / n); hull.push([x, y, -2.2], [x, y, 2.2], [x, y - 0.8, -2.2], [x, y - 0.8, 2.2]); }
  m.colHull(hull);
  for (let k = 0; k < n; k++) {
    const xa = lerp(x0, x1, k / n), xb = lerp(x0, x1, (k + 1) / n), xm = (xa + xb) / 2, y = lerp(yA, yB, (k + 0.5) / n), len = (x1 - x0) / n + 0.1, ph = Math.atan2(yB - yA, x1 - x0);
    m.box(xm, y - 0.2, 0, len, 0.4, 4.6, k % 2 ? 0x8a7d68 : 0x7d715e, { rz: ph, mason: [1.4, 0.5], moss: 0.45, bev: 0.04 });
    for (const sz of [-1, 1]) { m.box(xm, y + 0.3, sz * 2.1, len, 0.7, 0.4, 0x7a6e5e, { rz: ph, moss: 0.5, bev: 0.04 }); m.box(xm, y + 0.7, sz * 2.1, len, 0.15, 0.62, C.stoneL, { rz: ph, bev: 0.04 }); m.colBox(xm, y + 0.4, sz * 2.1, len, 0.9, 0.4, { rz: ph, col: "stone" }); }
    if (k % 2 === 0) m.boxb(xm, -2.0, 0, 1.0, y + 1.9, 3.6, 0x5c5347, { moss: 0.6, wet: 0.9 });
  }
  for (const sz of [-1, 1]) for (const x of [x0 + 0.6, x1 - 0.6]) { const y = x < -10 ? yA : yB; m.boxb(x, y - 0.1, sz * 2.1, 0.7, 1.3, 0.7, C.cream, { moss: 0.3 }); m.boxb(x, y + 1.2, sz * 2.1, 0.46, 0.55, 0.46, 0xffb347, EM); lampAt(env, m, x, y + 1.5, sz * 2.1, { intensity: 1.1, distance: 9, glow: 0.8 }); }
  // coping stones round the pond + shore lamp posts
  for (let k = 0; k < 44; k++) { const a = k / 44 * TAU, r = p.r + 0.35; if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a)) - Math.PI) < 0.2) continue; const x = Math.cos(a) * r, z = Math.sin(a) * r; m.boxb(x, -0.35, z, 1.9, 0.5, 0.8, k % 2 ? 0x8a7d68 : 0x7a6e5e, { ry: -a + Math.PI / 2, moss: 0.6, wet: 0.9, bev: 0.05 }); }
  for (let k = 0; k < 8; k++) { const a = (k + 0.5) / 8 * TAU, x = Math.cos(a) * (p.r + 2.6), z = Math.sin(a) * (p.r + 2.6), y = H(p.x + x, p.z + z); m.boxb(x, y - 0.2, z, 0.5, 1.5, 0.5, C.stone, { moss: 0.4 }); m.boxb(x, y + 1.3, z, 0.34, 0.45, 0.34, 0xffb347, EM); m.cone(x, y + 1.75, z, 0.34, 0.3, 4, 0x6a3a1c, {}); lampAt(env, m, x, y + 1.55, z, { intensity: 0.9, distance: 8, glow: 0.7 }); }
  finish(env, m, env.mats.struct, { name: "lotus-pavilion" }); finish(env, gm, env.mats.gold, { name: "lotus-pavilion-gold", receive: false });
  env.keepOut.push({ x: p.x, z: p.z, r: p.r + 3 }, { x: p.x - 18, z: p.z, r: 4 });
}

export function buildHillShrine(env) {
  const { H, noise } = env, hl = L.hill, m = new Mesher({ ground: H, noise, seed: 1501, def: { moss: 0.4, bev: 0.06 } }), gm = new Mesher({ ground: H, noise, seed: 1502, def: { moss: 0, bev: 0.03, aob: 0.1, gao: 0, dirt: 0, wet: 0.1 } });
  const yaw = Math.atan2(-20, 0);
  buildShikhara(env, { x: hl.x + 1.5, z: hl.z, y: hl.y, s: 0.5, yaw, seed: 1511, name: "hill-shikhara", stone: 0xa89a80, roof: C.saff });
  m.place(hl.x, hl.y, hl.z, 0); gm.place(hl.x, hl.y, hl.z, 0);
  m.cyl(0, -1.2, 0, 8.4, 9.0, 1.4, 22, 0x6d6354, { moss: 0.5, wet: 0.7 });
  for (let k = 0; k < 16; k++) { const a = k / 16 * TAU, r = 7.8; diya(env, m, Math.cos(a) * r, 0.2, Math.sin(a) * r, { light: k % 4 === 0 }); }
  for (let k = 0; k < 4; k++) { const a = k / 4 * TAU + Math.PI / 4, x = Math.cos(a) * 7.4, z = Math.sin(a) * 7.4; m.boxb(x, 0.1, z, 0.5, 2.0, 0.5, C.stone, { moss: 0.3 }); m.boxb(x, 2.1, z, 0.36, 0.5, 0.36, 0xffb347, EM); m.cone(x, 2.6, z, 0.36, 0.3, 4, 0x6a3a1c, {}); lampAt(env, m, x, 2.35, z, { intensity: 1.0, distance: 9, glow: 0.8 }); }
  // spring basin with a carved cow-head spout (gomukhi) where the cascade begins
  const sy = H(85.5, -62.8) + 0.2; m.place(85.5, sy, -62.8, Math.atan2(-1.5, 4.8)); gm.place(85.5, sy, -62.8, 0);
  m.boxb(0, -0.9, 0, 3.6, 1.4, 3.0, 0x5c5347, { moss: 0.6, wet: 0.9 }); m.boxb(0, 0.1, -1.1, 3.4, 0.9, 0.7, 0x7a6e5e, { moss: 0.5, mason: [1.1, 0.5] }); m.boxb(-1.4, 0.1, 0.3, 0.7, 0.9, 2.4, 0x7a6e5e, { moss: 0.5 }); m.boxb(1.4, 0.1, 0.3, 0.7, 0.9, 2.4, 0x7a6e5e, { moss: 0.5 });
  m.sph(0, 0.6, -1.5, 0.45, 0.4, 0.5, 0x948873, { moss: 0.3 }, 7, 5);
  finish(env, m, env.mats.struct, { name: "hill-shrine" }); finish(env, gm, env.mats.gold, { name: "hill-shrine-gold", receive: false });
  env.keepOut.push({ x: hl.x, z: hl.z, r: 10 }, { x: 85.5, z: -62.8, r: 3.5 });
}

// canopy of the old peepal behind the roadside shrine (added after the foliage sets exist)
export function roadShrineTree(env, fol) {
  const s = L.roadShrine, y0 = env.H(s.x, s.z), tx = s.x - Math.sin(s.yaw) * 7, tz = s.z - Math.cos(s.yaw) * 7;
  for (let k = 0; k < 7; k++) { const a = k / 7 * TAU; fol.add(fol.canopy, tx + Math.cos(a) * 3.8, y0 + 8.6 + (k % 2) * 1.5, tz + Math.sin(a) * 3.8, 4.8, 3.6, 4.8, a, [0x9fd08a, 0xb4e09a, 0x8cc47c][k % 3]); }
  fol.add(fol.canopy, tx, y0 + 10.5, tz, 5.4, 3.8, 5.4, 0.3, 0xb4e09a); fol.refresh();
}

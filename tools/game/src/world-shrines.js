// More distinct temples: the Hoysala star-plan temple framed by the big western waterfall, a roadside shrine with bells and a red lingam,
// the lotus-pond pavilion with its causeway, and the hilltop shikhara with the spring that feeds the eastern cascade.
import * as THREE from "three";
import { Mesher, finish, TAU, lerp } from "./world-util.js";
import { C } from "./world-gopuram.js";
import { buildShikhara } from "./world-halls.js";
import { chhatri, diya } from "./world-ruins.js";
import { lingam } from "./world-statues.js";
import { L } from "./world-layout.js";
import { tier, put, mould, edges, starPoly, rectPoly, ngon, plinthProfile, eaveProfile, beads, dentils, petals, petalRing, band, cusped, turnedPillar, rough, creeper, tuft, stoneMaterial, BEAD, coffer, roundel } from "./world-ornament.js";
import { figureStatue, lionStatue, cowHead, frieze, panel, bead } from "./world-ornament-sculpt.js";

const EM = { emit: 3.4, jit: 0, aob: 0, gao: 0, dirt: 0, vari: 0, bev: 0, wet: 0 };
const GOLD = 0xe0aa2a;
const lampAt = (env, m, lx, ly, lz, o) => { const w = m.toWorld(lx, ly, lz, new THREE.Vector3()); env.lamp(w.x, w.y, w.z, Object.assign({ color: 0xffb347, intensity: 1.1, distance: 9, glow: 0.8, flicker: 0.4 }, o)); };
const gilded = (env, seed) => new Mesher({ ground: env.H, noise: env.noise, seed, def: { moss: 0, bev: 0.03, aob: 0.1, gao: 0, dirt: 0, wet: 0.1 } });

// miniature shrine with a ribbed dome, the unit the Hoysala towers are stacked from
function miniShrine(m, x, y, z, w, ry, color, Q, gm) {
  const poly = rectPoly(w * 0.86, w * 0.86, 0, 0).map(([a, b]) => { const c = Math.cos(ry), s = Math.sin(ry); return [x + a * c + b * s, z - a * s + b * c]; });
  mould(m, poly, [[w * 0.07, 0], [0, w * 0.08], [0, w * 0.52], [w * 0.16, w * 0.55], [w * 0.14, w * 0.64], [-w * 0.08, w * 0.72]], y, color, { cap: true });
  m.lathe(x, y + w * 0.7, z, [[w * 0.3, 0], [w * 0.42, w * 0.1], [w * 0.36, w * 0.27], [w * 0.18, w * 0.4], [w * 0.08, w * 0.43], [w * 0.11, w * 0.5], [0, w * 0.66]], Q ? 10 : 6, color, { moss: 0.35, aob: 0 });
  if (Q) { const s = Math.sin(ry), c = Math.cos(ry), f = w * 0.44; panel(m, "deity", x + s * f, y + w * 0.08, z + c * f, ry, w * 0.44, 0xa7a892, { res: 20 }); band(m, cusped(-w * 0.26, w * 0.26, w * 0.4, w * 0.17, 3, 4), w * 0.08, w * 0.435, w * 0.06, 0xb0b09a, { T: { x, y, z, ry } }); }
}

export function buildHoysala(env) {
  const { H, noise } = env, h = L.hoysala, y0 = H(h.x, h.z), Q = tier(env);
  const m = new Mesher({ ground: H, noise, seed: 1201, def: { moss: 0.16, bev: 0.06, wet: 0.1, vari: 0.06 } }), gm = gilded(env, 1202), pm = new Mesher({ ground: H, noise, seed: 1203, def: { moss: 0.05, bev: 0.04, gao: 0.4, dirt: 0.2, wet: 0.15 } });
  m.place(h.x, y0, h.z, h.yaw); gm.place(h.x, y0, h.z, h.yaw); pm.place(h.x, y0, h.z, h.yaw);
  // soapstone: green-greys
  const S1 = 0x9a9a88, S2 = 0x808272, S3 = 0xaaa994, S4 = 0x8e9080, TRIM = 0xbab8a2, R = Q === 2 ? 1 : 0.75, res = (r) => Math.round(r * R);
  // ---- star platform (jagati): mouldings, an elephant course below and a lion course above
  const J = starPoly(8, 9.2, 7.4);
  m.prism(0, -1.2, 0, J, 1.3, 0x5c5347, { moss: 0.5 });
  mould(m, J, [[0.3, 0], [0.3, 0.14], [0.16, 0.18], [0.02, 0.2], [0.02, 0.62], [0.22, 0.64], [0.22, 0.72], [0.02, 0.74], [0.02, 0.98], [0.18, 1.02], [0.3, 1.1], [0.24, 1.2], [0.14, 1.23], [0.14, 1.3]], 0, S1, { cap: true, moss: 0.3 });
  m.colCyl(0, -1.2, 0, 8.6, 2.5, { col: "stone" });
  const clear = (list) => list.filter((e) => !(Math.abs(e.x) < 5.1 && e.z > 8.2));
  if (Q) {
    frieze(m, "elephant", clear(edges(J, 0.02)), 0.2, 0.42, S3, { res: res(18) });
    frieze(m, "lion", clear(edges(J, 0.02)), 0.745, 0.235, TRIM, { res: res(13), mirror: true });
    beads(m, J, 0.25, 0.68, Q === 2 ? 0.17 : 0.3, 0.045, TRIM);
  }
  // ---- front extension, steps and curled balustrades
  m.boxb(0, -1.2, 11.0, 10.6, 1.25, 5.4, 0x5c5347, { moss: 0.5 }); m.colBox(0, 0.15, 11.0, 10.6, 2.5, 5.4, { col: "stone" });
  const E = rectPoly(10.3, 5.1, 0, 11.0);
  mould(m, E, [[0.15, 0], [0.15, 0.14], [0.02, 0.2], [0.02, 0.62], [0.13, 0.64], [0.13, 0.72], [0.02, 0.74], [0.02, 0.98], [0.1, 1.02], [0.15, 1.12], [0.06, 1.3]], 0, S4, { cap: true, moss: 0.3 });
  if (Q) { const sides = edges(E, 0.02).filter((e) => Math.abs(e.nx) > 0.5); frieze(m, "elephant", sides, 0.2, 0.42, S3, { res: res(18) }); frieze(m, "scroll", sides, 0.745, 0.235, TRIM, { res: res(13) }); }
  for (let k = 0; k < 6; k++) { m.boxb(0, -1.2, 13.95 + 0.5 * k, 9.0, 2.5 - 0.2 * (k + 1), 0.52, k % 2 ? S2 : S4, { moss: 0.4, bev: 0.04 }); if (Q) m.boxb(0, 1.3 - 0.2 * (k + 1) - 0.05, 14.2 + 0.5 * k, 9.04, 0.06, 0.06, TRIM, { bev: 0 }); }
  if (Q) for (const sd of [-1, 1]) {
    const x = sd > 0 ? 5.12 : -4.62;
    band(m, [[13.55, 1.5], [14.1, 1.42], [14.9, 1.02], [15.7, 0.58], [16.35, 0.42], [16.75, 0.56]], 0.34, 0, 0.5, TRIM, { T: { x, ry: -Math.PI / 2 }, moss: 0.3 });
    band(m, Array.from({ length: 20 }, (_, i) => { const t = i / 19, a = -1.9 + t * 8.2, r = 0.36 * (1 - t * 0.7); return [16.75 + Math.cos(a) * r, 0.82 + Math.sin(a) * r * 0.9]; }), 0.14, 0, 0.56, S3, { T: { x: x + 0.03, ry: -Math.PI / 2 }, moss: 0.3 });
    m.boxb(sd * 4.87, -0.4, 14.8, 0.44, 0.9, 2.4, S2, { moss: 0.4 });
    miniShrine(m, sd * 4.78, 1.3, 13.15, 0.82, 0, S3, Q);
  }
  const FY = 1.3;
  // ---- shrine walls: a stack of carved courses, then the great images under the eave
  const W = starPoly(8, 5.0, 3.9), cut = 4.35, t = (5.0 - cut) / (5.0 - 3.9 * Math.cos(Math.PI / 8)), px = 3.9 * Math.sin(Math.PI / 8) * t;
  W.splice(0, 1, [px, cut], [-px, cut]);
  const prof = [[0.2, 0], [0.2, 0.1], [0.07, 0.14]];
  const course = [[0.16, 0.46], [0.7, 0.32], [1.1, 0.26], [1.44, 0.4], [1.92, 0.48], [2.48, 0.28], [2.84, 0.2]];
  for (const [a, th] of course) prof.push([0, a], [0, a + th], [0.12, a + th + 0.015], [0.12, a + th + 0.055], [0, a + th + 0.07]);
  prof.push([0, 3.1], [0.16, 3.14], [0.16, 3.22], [-0.03, 3.26], [-0.03, 4.95], [0.14, 5.0], [0.06, 5.1], [0.2, 5.2], [0.2, 5.45]);
  mould(m, W, prof, FY, S1, { cap: true, moss: 0.2 });
  m.colCyl(0, FY, 0, 4.4, 6.6, { col: "stone" });
  const walls = edges(W).filter((e) => !(Math.abs(e.x) < 0.1 && e.z > 4));
  if (Q) {
    const names = ["elephant", "lion", "scroll", "horse", "dancer", "makara", "hamsa"], rs = [20, 14, 12, 17, 22, 13, 11];
    course.forEach(([a, th], i) => frieze(m, names[i], walls, FY + a, th, i % 2 ? S3 : TRIM, { res: res(rs[i]), mirror: i === 1 }));
    if (Q === 2) for (const [a, th] of course.filter((_, i) => i % 2 === 0)) beads(m, W, 0.13, FY + a + th + 0.035, 0.13, 0.024, TRIM);
  }
  // great images on every face, each on a lotus seat under a cusped canopy
  const poses = ["stand", "dance", "bless", "guard", "dance"];
  walls.forEach((e, i) => {
    if (e.len < 1.2) return;
    const fx = e.x + e.nx * 0.14, fz = e.z + e.nz * 0.14, sc = 0.74;
    if (Q) {
      figureStatue(m, null, fx, FY + 3.34, fz, e.ry, sc, { Q: 1, cell: Q === 2 ? 0.05 : 0.06, pose: poses[i % 5], mirror: i % 2 === 1, stone: 0xa9a995, gold: 0xbdb9a0 });
      petals(m, [[fx - e.nz * 0.36, fz + e.nx * 0.36], [fx + e.nz * 0.36, fz - e.nx * 0.36], [e.x + e.nz * 0.36, e.z - e.nx * 0.36], [e.x - e.nz * 0.36, e.z + e.nx * 0.36]], 0, FY + 3.2, 0.2, 0.16, TRIM, { down: true });
      band(m, cusped(-0.56, 0.56, FY + 4.55, 0.36, 5, 4), 0.1, 0, 0.26, TRIM, { T: { x: e.x, z: e.z, ry: e.ry } });
      panel(m, "kirti", e.x + e.nx * 0.02, FY + 4.83, e.z + e.nz * 0.02, e.ry, 0.2, TRIM, { res: 20 });
    } else figureStatue(m, null, fx, FY + 3.3, fz, e.ry, sc, { Q: 0, pose: poses[i % 5] });
  });
  if (Q) for (const [x, z] of W) { if (Math.abs(x) < 1 && z > 4) continue; const l = Math.hypot(x, z) || 1, d = l > 4.4 ? 0.02 : 0.06; pm.lathe(x * (1 + d / l), FY + 3.26, z * (1 + d / l), [[0.15, 0], [0.15, 0.14], [0.08, 0.2], [0.11, 0.34], [0.08, 0.46], [0.075, 1.2], [0.12, 1.3], [0.07, 1.4], [0.17, 1.52], [0.15, 1.7]], 10, S4, {}); }
  // ---- doorway: jambs, lintel, makara arch, guardians
  const dz = cut + 0.04;
  m.boxb(0, FY, cut - 0.02, 1.34, 2.9, 0.1, 0x0e0b08, { aob: 0 });
  // the open sanctum: a dim lamp-lit niche, the image on its pedestal, and the two wooden leaves swung back against the jambs
  const flat = { jit: 0, aob: 0, gao: 0, dirt: 0, vari: 0, bev: 0, wet: 0 };
  m.boxb(0, FY + 0.12, dz - 0.02, 0.86, 2.25, 0.04, 0x3a1c08, Object.assign({ emit: 0.35 }, flat));
  m.sph(0, FY + 1.32, dz + 0.01, 0.27, 0.36, 0.02, 0xff9a30, Object.assign({ emit: 1.5 }, flat), 14, 10);
  m.boxb(0, FY + 0.12, dz + 0.12, 0.46, 0.34, 0.2, S3, {});
  figureStatue(m, gm, 0, FY + 0.46, dz + 0.13, 0, 0.6, { Q: Q ? 1 : 0, cell: 0.043, pose: "bless", stone: 0x4a3c2c });
  for (const sd of [-1, 1]) {
    m.boxb(sd * 0.355, FY + 0.12, dz + 0.07, 0.15, 2.25, 0.07, 0x3f2210, { bev: 0.015 });
    if (Q) for (let k = 0; k < 6; k++) bead(m, [sd * 0.355, FY + 0.4 + k * 0.36, dz + 0.115], 0.03, GOLD);
    diya(env, m, sd * 0.2, FY + 0.12, dz + 0.24, {});
  }
  for (const sd of [-1, 1]) {
    for (const [dx, d, c] of [[0.49, 0.2, TRIM], [0.62, 0.28, S4], [0.75, 0.36, S3]]) m.boxb(sd * dx, FY, dz + d / 2 - 0.06, 0.13, 2.45, d, c, { bev: 0.03 });
    if (Q) { for (let k = 0; k < 9; k++) panel(m, "rosette", sd * 0.62, FY + 0.12 + k * 0.26, dz + 0.22, 0, 0.22, TRIM, { res: 14 }); figureStatue(m, gm, sd * 1.12, FY, 4.62, sd * 0.3, 0.72, { Q: 1, cell: 0.043, pose: "guard", mirror: sd < 0, stone: 0x9c9e8a }); }
  }
  m.boxb(0, FY + 2.45, dz + 0.1, 1.9, 0.22, 0.36, S3, {}); m.boxb(0, FY + 2.67, dz + 0.14, 2.1, 0.12, 0.46, TRIM, {});
  if (Q) {
    band(m, cusped(-0.95, 0.95, FY + 2.82, 0.75, 7, 5), 0.16, cut, 0.3, TRIM);
    panel(m, "kirti", 0, FY + 3.2, cut + 0.12, 0, 0.55, TRIM, { res: 44 });
    for (const sd of [-1, 1]) panel(m, "makara", sd * 1.02, FY + 2.78, cut + 0.26, 0, 0.5, TRIM, { res: 34, sx: -sd * 0.7 });
  }
  // ---- deep eave
  const eave = starPoly(8, 5.45, 4.3);
  mould(m, eave, eaveProfile(0.5, 0.62), FY + 5.35, 0x999b86, { cap: true, moss: 0.4 });
  if (Q) { beads(m, eave, 0.62, FY + 5.32, Q === 2 ? 0.22 : 0.4, 0.06, TRIM); dentils(m, W, 0.3, FY + 5.3, 0.26, 0.09, 0.1, 0.5, S4); }
  // ---- tower: five shrinking star tiers crowded with little shrines
  for (let i = 0; i < 5; i++) {
    const r = 4.3 - i * 0.62, y = FY + 5.8 + i * 1.5, P = starPoly(8, r, r * 0.78);
    mould(m, P, [[0.1, 0], [0.1, 0.1], [-0.05, 0.14], [-0.05, 0.84], [0.08, 0.9], [0.08, 0.98], [-0.04, 1.08], [0.38, 1.09], [0.44, 1.18], [0.3, 1.32], [0, 1.44]], y, i % 2 ? S2 : S1, { cap: true, moss: 0.35 });
    if (Q) {
      for (const e of edges(P, -0.03)) { panel(m, "deity", e.x, y + 0.16, e.z, e.ry, 0.66, TRIM, { res: res(20), sx: Math.min(1, e.len * 1.1) }); }
      beads(m, P, 0.38, y + 1.14, Q === 2 ? 0.2 : 0.36, 0.045, TRIM);
    }
    for (let k = 0; k < 8; k++) { const a = Math.PI / 2 + k * Math.PI / 4; miniShrine(m, Math.cos(a) * (r + 0.08), y + 0.1, Math.sin(a) * (r + 0.08), 0.68 - i * 0.04, Math.PI / 2 - a, S3, Q && i < 3 ? Q : 0); }
    if (Q && i % 2 === 0) { const a = 1.1 + i * 2.3; tuft(m, Math.cos(a) * r * 0.9, y + 1.42, Math.sin(a) * r * 0.9, 0.4, 40 + i); }
  }
  const yt = FY + 5.8 + 5 * 1.5;
  m.lathe(0, yt, 0, [[1.2, 0], [1.25, 0.12], [1.05, 0.2], [1.9, 0.45], [2.0, 0.66], [1.75, 1.0], [1.2, 1.6], [0.6, 2.05], [0.3, 2.3], [0, 2.4]], 20, S3, { moss: 0.35 });
  if (Q) { petalRing(m, 0, yt + 0.42, 0, 1.92, 28, 0.36, TRIM, { down: true }); for (let k = 0; k < 16; k++) { const a = k / 16 * TAU, p = (r, y) => [Math.cos(a) * r, yt + y, Math.sin(a) * r]; m.tube([p(2.02, 0.66), p(1.78, 1.02), p(1.22, 1.62), p(0.6, 2.08)], 0.085, 0.045, 5, TRIM, { steps: 8, cap: false, aob: 0 }); } petalRing(m, 0, yt + 2.14, 0, 0.55, 14, 0.3, TRIM, { lean: 0.9 }); }
  gm.lathe(0, yt + 2.3, 0, [[0, 0], [0.3, 0.02], [0.4, 0.3], [0.28, 0.6], [0.5, 0.78], [0.16, 1.05], [0.08, 2.0], [0, 2.6]], 14, GOLD, {});
  lampAt(env, m, 0, yt + 3.3, 2.0, { intensity: 1.8, distance: 14, glow: 1.4, flicker: 0.2, color: 0xffc860 });
  lampAt(env, m, 0, FY + 1.6, 5.2, { intensity: 1.6, distance: 10, glow: 1.0, flicker: 0.5 });
  // ---- porch (navaranga): lathe-turned pillars with bracket dancers, stone roof
  const ph = 3.86, py = FY + 0.3 + 4.58 * 0.7 + 0.35;
  for (const sx of [-1, 1]) for (const z of [7.3, 12.2]) {
    turnedPillar(pm, sx * 3.7, FY, z, ph, 0.36, 0x717567, { Q });
    m.colCyl(sx * 3.7, FY, z, 0.42, 3.8, { col: "stone" }); lampAt(env, m, sx * 3.0, FY + 2.8, z, { intensity: 0.9, distance: 8, glow: 0.7 });
    if (Q) {
      const front = z > 10 ? 1 : -1, bx = sx * 4.28, bz = z + front * 0.12;
      m.boxb(sx * 4.08, FY + 2.42, bz, 0.5, 0.14, 0.42, TRIM, {});
      figureStatue(m, gm, bx, FY + 2.56, bz, sx * 1.0, 0.56, { Q: 1, cell: 0.043, pose: "dance", mirror: sx < 0, stone: 0xa4a692 });
      m.tube([[sx * 3.9, FY + 2.7, bz], [sx * 4.58, FY + 2.95, bz], [sx * 4.66, FY + 3.55, bz], [sx * 4.28, FY + 3.84, bz], [sx * 3.95, FY + 3.7, bz]], 0.075, 0.06, 7, S3, { steps: 16 });
      for (let k = 0; k < 6; k++) bead(m, [sx * (4.2 + Math.sin(k / 5 * Math.PI) * 0.42), FY + 3.0 + k * 0.15, bz], 0.07, TRIM);
    }
  }
  const PR = rectPoly(10.2, 8.0, 0, 9.8);
  mould(m, PR, [[0, 0], [0.1, 0.02], [0.1, 0.08], [0.02, 0.1], [0.02, 0.42], [0.12, 0.45], [0.12, 0.5]], py, S4, { cap: true });
  m.boxb(0, py - 0.02, 9.8, 10.0, 0.1, 7.8, S2, {});
  if (Q) {
    frieze(m, "scroll", edges(PR, 0.03), py + 0.11, 0.3, TRIM, { res: res(16) });
    // coffered ceiling under the roof slab: nine bays, the middle one the great lotus
    for (let ix = 0; ix < 3; ix++) for (let iz = 0; iz < 3; iz++) {
      const w = [2.5, 4.9, 2.5][ix], x = [-3.7, 0, 3.7][ix], d = [2.3, 3.0, 2.3][iz], z = [7.15, 9.8, 12.45][iz];
      if (ix === 1 && iz === 1) { coffer(m, x, py - 0.07, z, w, d, { Q, emit: 0.5 }); roundel(m, { x, y: py - 0.12, z }, 0.78, { emit: 0.8 }); }
      else if (ix === 1) for (const sd of [-1, 1]) coffer(m, sd * w / 4, py - 0.07, z, w / 2, d, { Q });
      else coffer(m, x, py - 0.07, z, w, d, { Q });
    }
  }
  const PE = rectPoly(10.3, 8.1, 0, 9.8);
  mould(m, PE, eaveProfile(0.55, 0.75), py + 0.48, 0x999b86, { cap: true, moss: 0.4 });
  if (Q) beads(m, PE, 0.75, py + 0.46, 0.24, 0.06, TRIM);
  let ry = py + 1.03;
  for (let i = 0; i < 3; i++) {
    const w = 9.2 - i * 2.5, d = 6.9 - i * 1.9, T = rectPoly(w, d, 0, 9.8);
    mould(m, T, [[0.1, 0], [0.1, 0.14], [-0.04, 0.2], [-0.04, 0.5], [0.24, 0.56], [0.26, 0.66], [0.04, 0.8]], ry, i % 2 ? S2 : S4, { cap: true, moss: 0.4 });
    if (Q) { frieze(m, i % 2 ? "rosette" : "scroll", edges(T, -0.02), ry + 0.22, 0.26, TRIM, { res: res(12) }); dentils(m, T, 0.18, ry + 0.52, 0.28, 0.1, 0.1, 0.1, TRIM); }
    const n = 7 - i * 2;
    for (let k = 0; k < n; k++) { const x = -w / 2 + 0.4 + k * (w - 0.8) / (n - 1); for (const sd of [-1, 1]) miniShrine(m, x, ry + 0.78, 9.8 + sd * (d / 2 - 0.3), 0.56, sd > 0 ? 0 : Math.PI, S3, Q === 2 && sd > 0 && i === 0 ? Q : 0); }
    ry += 0.8;
  }
  miniShrine(m, 0, ry, 9.8, 1.5, 0, S3, Q);
  // the Hoysala crest over the porch: young Sala striking down the lion
  const ey = py + 1.0;
  m.boxb(0, ey, 13.5, 1.9, 0.22, 0.7, S4, { moss: 0.3 });
  lionStatue(m, { x: 0.42, y: ey + 0.22, z: 13.55, ry: Math.PI, s: 1.15 }, 0xa4a48e, Q);
  figureStatue(m, gm, -0.5, ey + 0.22, 13.55, Math.PI / 2 - 0.35, 0.72, { Q: Q ? 1 : 0, cell: 0.04, pose: "guard", stone: 0xa9a995 });
  m.tube([[-0.45, ey + 1.0, 13.8], [0.18, ey + 1.25, 13.75]], 0.04, 0.025, 6, TRIM, { steps: 4 });
  for (let k = 0; k < 16; k++) { const a = k / 16 * TAU; if (Math.abs(Math.cos(a)) < 0.2 && Math.sin(a) < -0.3) continue; diya(env, m, Math.cos(a) * 9.0, 0.0, Math.sin(a) * 9.0, { light: k % 4 === 0 }); }
  for (let k = 0; k < 3; k++) diya(env, m, -1.0 + k, FY, 14.9, {});
  if (Q) { creeper(m, [[-3.7, FY + 5.6, -3.4], [-3.9, FY + 4.4, -3.1], [-3.5, FY + 3.3, -3.0], [-3.8, FY + 2.2, -2.9]], 71, { out: -1, size: 0.22 }); for (let k = 0; k < 14; k++) { const a = k * 2.399, r = 8.5; if (Math.sin(a) > 0.5) continue; tuft(m, Math.cos(a) * r, 0.02, Math.sin(a) * r, 0.35, 90 + k); } }
  finish(env, m, stoneMaterial(env, "soap"), { name: "hoysala" }); finish(env, pm, stoneMaterial(env, "soap", { polish: true }), { name: "hoysala-pillars" }); finish(env, gm, env.mats.gold, { name: "hoysala-gold", receive: false });
  env.keepOut.push({ x: h.x, z: h.z, r: 12 }, { x: h.x + Math.sin(h.yaw) * 11, z: h.z + Math.cos(h.yaw) * 11, r: 5 });
}

export function buildRoadShrine(env) {
  const { H, noise } = env, s = L.roadShrine, y0 = H(s.x, s.z), Q = tier(env), m = new Mesher({ ground: H, noise, seed: 1301, def: { moss: 0.35, bev: 0.05 } }), gm = gilded(env, 1302);
  m.place(s.x, y0, s.z, s.yaw); gm.place(s.x, y0, s.z, s.yaw);
  const STONE = 0x9a8a74, TRIM = 0xb4a487;
  m.boxb(0, -0.9, 0, 6.2, 0.95, 5.8, 0x5c5347, { moss: 0.5 });
  mould(m, rectPoly(5.6, 5.2), plinthProfile(0.3, 0.3), 0, 0x7a6e5e, { cap: true, moss: 0.4 }); m.boxb(0, 0.27, 0, 5.4, 0.035, 5.0, 0x857764, { mason: [1.3, 0.8], bev: 0 }); m.colBox(0, 0.1, 0, 5.8, 0.6, 5.4, { col: "stone" });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { turnedPillar(m, sx * 2.1, 0.3, sz * 1.9, 3.0, 0.24, STONE, { Q, cushion: true }); m.colBox(sx * 2.1, 1.7, sz * 1.9, 0.5, 2.8, 0.5, { col: "stone" }); }
  // back wall: a framed niche with a kirtimukha arch and carved side panels
  m.boxb(0, 0.3, -2.0, 4.0, 2.8, 0.5, 0x7a6e5e, { mason: [1.2, 0.5], moss: 0.4 }); m.boxb(0, 0.9, -1.72, 1.6, 1.6, 0.1, C.dark, { aob: 0 });
  for (const sd of [-1, 1]) { m.boxb(sd * 0.92, 0.3, -1.68, 0.24, 2.3, 0.2, TRIM, {}); if (Q) { panel(m, "deity", sd * 1.5, 0.75, -1.74, 0, 1.6, TRIM, { res: 30 }); figureStatue(m, gm, sd * 0.92, 0.55, -1.45, 0, 0.5, { Q: 0, pose: "bless", stone: 0xb4a487 }); } }
  m.boxb(0, 2.5, -1.68, 2.2, 0.16, 0.24, TRIM, {});
  if (Q) { band(m, cusped(-0.85, 0.85, 2.0, 0.55, 5, 5), 0.13, -1.73, 0.18, C.cream); panel(m, "kirti", 0, 2.66, -1.72, 0, 0.42, C.ochre, { res: 40 }); }
  // beam, carved course, deep eave, curved tiled roof and ridge finials
  const B = rectPoly(5.0, 4.6);
  mould(m, B, [[0, 0], [0.05, 0.04], [0.05, 0.3], [0, 0.34]], 3.3, TRIM, { cap: true });
  if (Q) { for (const sd of [-1, 1]) coffer(m, sd * 1.05, 3.59, 0, 2.1, 3.2, { Q }); roundel(m, { x: 0, y: 3.5, z: 0 }, 0.5); }
  if (Q) { frieze(m, "scroll", edges(B, 0.05), 3.34, 0.24, C.cream, { res: 18 }); for (const sd of [-1, 1]) band(m, cusped(-1.9, 1.9, 2.75, 0.5, 7, 4), 0.1, sd * 1.9 - 0.05, 0.1, C.ochre); }
  mould(m, rectPoly(5.2, 4.8), eaveProfile(0.36, 0.55), 3.6, 0xa89880, { cap: true, moss: 0.4 });
  const roof = (w, d) => rectPoly(w, d);
  for (let i = 0; i < 9; i++) { const t = i / 9, w = lerp(5.7, 1.4, Math.pow(t, 0.72)), d = lerp(5.3, 1.2, Math.pow(t, 0.72)); mould(m, roof(w, d), [[0.07, 0], [0.05, 0.1], [-0.1, 0.23]], 3.9 + i * 0.2, i % 2 ? 0x84331f : 0x93422a, { cap: true, moss: 0.45 }); if (Q) dentils(m, roof(w, d), 0.07, 3.93 + i * 0.2, 0.22, 0.1, 0.09, 0.05, 0x742c1c); }
  if (Q) for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.tube(Array.from({ length: 6 }, (_, i) => { const t = Math.pow(i / 5, 1); return [sx * lerp(2.9, 0.72, Math.pow(t, 0.72)), 3.95 + t * 1.75, sz * lerp(2.7, 0.62, Math.pow(t, 0.72))]; }), 0.1, 0.07, 7, TRIM, { steps: 10 });
  mould(m, rectPoly(1.3, 1.1), plinthProfile(0.24, 0.12), 5.68, 0x6a3a1c, { cap: true });
  if (Q) petalRing(m, 0, 5.9, 0, 0.45, 12, 0.2, TRIM, { lean: 0.8 });
  gm.lathe(0, 5.9, 0, [[0, 0], [0.2, 0.02], [0.3, 0.22], [0.18, 0.45], [0.25, 0.56], [0.07, 0.72], [0, 1.1]], 12, GOLD, {});
  { const w = m.toWorld(0, 0.3, -0.9, new THREE.Vector3()); lingam(m, gm, w.x, w.z, w.y, 0.9); }
  m.place(s.x, y0, s.z, s.yaw); gm.place(s.x, y0, s.z, s.yaw);
  for (const x of [-0.9, 0.9]) diya(env, m, x, 0.3, -0.2, { light: x > 0 });
  // bell frame in front: two posts, a beam and nine brass bells; a big bell on its own gantry
  const WOOD = 0x4a3626;
  const post = (x, z, hh, r) => { m.lathe(x, 0, z, [[r * 1.5, 0], [r * 1.5, 0.18], [r, 0.26], [r, hh * 0.45], [r * 1.35, hh * 0.5], [r, hh * 0.55], [r * 0.9, hh - 0.2], [r * 1.4, hh - 0.08], [r * 1.2, hh]], Q ? 10 : 6, WOOD, { moss: 0 }); m.colBox(x, hh / 2, z, r * 2, hh, r * 2, { col: "wood" }); };
  for (const sx of [-1, 1]) post(sx * 2.8, 3.6, 2.9, 0.14);
  m.boxb(0, 2.8, 3.6, 6.0, 0.22, 0.3, WOOD, { moss: 0 });
  const BELL = [[0.02, 0.62], [0.05, 0.6], [0.04, 0.55], [0.1, 0.52], [0.15, 0.44], [0.17, 0.25], [0.21, 0.1], [0.27, 0.02], [0.27, -0.02], [0.23, -0.01], [0.2, 0.08]];
  for (let k = 0; k < 9; k++) { const x = -2.4 + k * 0.6; gm.cyl(x, 2.35, 3.6, 0.012, 0.012, 0.45, 4, 0x6a5a3a, {}); gm.lathe(x, 1.75, 3.6, BELL, Q ? 12 : 8, k % 3 ? 0xd8a52a : 0xc08a2c, {}); gm.sph(x, 1.7, 3.6, 0.05, 0.05, 0.05, 0x6a5a3a, {}, 5, 4); }
  for (const sx of [-1, 1]) post(sx * 3.6, 6.2, 3.4, 0.2);
  m.boxb(0, 3.1, 6.2, 7.6, 0.28, 0.34, WOOD, { moss: 0 });
  gm.lathe(0, 1.6, 6.2, [[0.06, 1.55], [0.1, 1.48], [0.06, 1.4], [0.2, 1.36], [0.34, 1.14], [0.38, 0.9], [0.4, 0.86], [0.44, 0.5], [0.52, 0.24], [0.66, 0.08], [0.7, -0.02], [0.66, -0.07], [0.56, 0.02], [0.45, 0.24]], Q ? 18 : 10, 0xc8982a, {});
  gm.sph(0, 1.62, 6.2, 0.14, 0.18, 0.14, 0x6a5a3a, {}, 8, 6);
  // marigold toran and hanging pennants
  if (Q) for (let k = 0; k < 40; k++) { const x = -2.7 + k * 5.4 / 39, sag = Math.abs(Math.sin(k / 39 * Math.PI * 3)); m.sph(x, 2.82 - sag * 0.3, 3.76, 0.062, 0.055, 0.062, k % 2 ? 0xe27826 : 0xf0b428, { moss: 0, gao: 0, aob: 0, bev: 0 }, 7, 5); }
  for (let k = 0; k < 6; k++) m.quad([-2.8 + k * 1.1, 3.3, 3.55], [-2.7 + k * 1.1, 3.3, 3.55], [-2.65 + k * 1.1, 2.3, 3.55], [-2.85 + k * 1.1, 2.4, 3.55], k % 2 ? C.verm : C.saff, { double: true });
  for (const [lx, ly, lz] of [[0, 3.0, 0.2], [-2.8, 2.9, 3.6], [2.8, 2.9, 3.6]]) lampAt(env, m, lx, ly, lz, { intensity: 1.3, distance: 10, glow: 0.9 });
  // boulder painted with vermilion beside the path, and the tree trunk behind
  m.colBox(-2.2, 0.4, 7.8, 1.1, 0.8, 1.7, { col: "stone" });
  rough(m, -2.2, 0.55, 7.8, 1.2, 1.2, 1.75, 0x9c907c, { res: 0.18, amp: 0.1, round: 0.5, mat: { moss: 0.45 } });
  for (let k = 0; k < 3; k++) m.boxb(-2.2, 1.12, 7.45 + k * 0.32, 0.5, 0.04, 0.08, C.verm, { bev: 0, moss: 0 });
  m.lathe(0, 0, -7, [[1.35, 0], [0.95, 0.5], [0.8, 1.6], [0.66, 3.6], [0.6, 6], [0.55, 8.6]], 12, 0x5a4636, { moss: 0.25 }); m.colCyl(0, 0, -7, 0.9, 8.6, { col: "wood" });
  if (Q) {
    for (let k = 0; k < 8; k++) { const a = k / 8 * TAU + 0.2; m.tube([[Math.cos(a) * 0.6, 2.2 + (k % 3) * 0.7, -7 + Math.sin(a) * 0.6], [Math.cos(a) * 0.95, 0.8, -7 + Math.sin(a) * 0.95], [Math.cos(a) * 1.9, -0.05, -7 + Math.sin(a) * 1.9]], 0.16, 0.05, 6, 0x584434, { steps: 10, moss: 0.3 }); }
    for (let k = 0; k < 30; k++) { const a = k / 30 * TAU; bead(m, [Math.cos(a) * 0.82, 1.5 + Math.sin(a * 6) * 0.05, -7 + Math.sin(a) * 0.82], 0.06, k % 3 ? 0xc2301e : 0xf0b428, { moss: 0 }); }
  }
  finish(env, m, stoneMaterial(env, "sand"), { name: "road-shrine" }); finish(env, gm, env.mats.gold, { name: "road-shrine-gold", receive: false });
  env.keepOut.push({ x: s.x, z: s.z, r: 8 }, { x: s.x - Math.sin(s.yaw) * 7, z: s.z - Math.cos(s.yaw) * 7, r: 3.5 });
}

export function buildLotusPavilion(env) {
  const { H, noise } = env, p = L.pond, Q = tier(env), m = new Mesher({ ground: H, noise, seed: 1401, def: { moss: 0.4, bev: 0.06 } }), gm = gilded(env, 1402);
  const iy = 1.05;
  m.place(p.x, 0, p.z, 0); gm.place(p.x, 0, p.z, 0);
  m.cyl(0, -2.4, 0, p.island + 0.4, p.island + 0.9, 3.0, 32, 0x6d6354, { moss: 0.6, wet: 0.9 }); m.colCyl(0, -2.4, 0, p.island + 0.9, 3.6, { col: "stone" });
  mould(m, ngon(32, p.island + 0.45), plinthProfile(0.62, 0.34), 0.58, 0x837662, { cap: true, moss: 0.55, wet: 0.8 });
  if (Q) { petals(m, ngon(32, p.island + 0.45), 0.2, 0.62, 0.62, 0.32, 0x9a8c76, { down: true }); beads(m, ngon(32, p.island + 0.45), 0.36, 0.9, 0.22, 0.05, 0xa89a80); }
  chhatri(env, m, gm, 0, iy, 0, 3.1, 3.7, { n: 8, lamps: true, dh: 1.15, Q });
  // the closed lotus bud at the centre
  m.cyl(0, iy, 0, 0.7, 0.9, 0.55, 12, 0x6d6354, { moss: 0.3 }); m.lathe(0, iy + 0.55, 0, [[0.2, 0], [0.3, 0.4], [0.24, 0.72], [0.1, 0.93], [0, 1.02]], 14, 0x8a2a2e, { moss: 0, wet: 0.8 });
  if (Q) for (const [r, n, hh, lean, c] of [[0.66, 16, 0.42, 1.25, 0xc4607a], [0.46, 12, 0.6, 0.55, 0xd4788c], [0.34, 9, 0.75, 0.2, 0xe08c9c]]) petalRing(m, 0, iy + 0.55, 0, r, n, hh, c, { lean });
  // causeway on arched piers from the west shore
  const x0 = -17, x1 = -p.island + 0.4, yA = 1.72, yB = 1.28, n = 9;
  const hull = []; for (let k = 0; k <= n; k++) { const x = lerp(x0, x1, k / n), y = lerp(yA, yB, k / n); hull.push([x, y, -2.2], [x, y, 2.2], [x, y - 0.8, -2.2], [x, y - 0.8, 2.2]); }
  m.colHull(hull);
  const len = (x1 - x0) / n, ph = Math.atan2(yB - yA, x1 - x0);
  for (let k = 0; k < n; k++) {
    const xm = lerp(x0, x1, (k + 0.5) / n), y = lerp(yA, yB, (k + 0.5) / n);
    m.box(xm, y - 0.2, 0, len + 0.1, 0.4, 4.6, k % 2 ? 0x8a7d68 : 0x7d715e, { rz: ph, mason: [1.4, 0.5], moss: 0.45, bev: 0.04 });
    for (const sz of [-1, 1]) {
      m.colBox(xm, y + 0.4, sz * 2.1, len + 0.1, 0.9, 0.4, { rz: ph, col: "stone" });
      m.box(xm, y + 0.09, sz * 2.1, len + 0.1, 0.2, 0.46, 0x7a6e5e, { rz: ph, moss: 0.5, bev: 0.04 }); m.box(xm, y + 0.72, sz * 2.1, len + 0.1, 0.14, 0.56, C.stoneL, { rz: ph, bev: 0.06 });
      m.box(xm, y - 0.36, sz * 2.3, len + 0.1, 0.14, 0.18, 0x9a8c76, { rz: ph, bev: 0.04 });
      const nb = Q ? 4 : 2;
      for (let i = 0; i < nb; i++) { const bx = xm - len / 2 + (i + 0.5) * len / nb, by = lerp(yA, yB, (bx - x0) / (x1 - x0)) + 0.17; m.lathe(bx, by, sz * 2.1, [[0.13, 0], [0.08, 0.07], [0.15, 0.19], [0.1, 0.33], [0.07, 0.4], [0.13, 0.5]], Q ? 9 : 5, 0x9a8c76, { moss: 0.3 }); }
      const ex = lerp(x0, x1, k / n), ey = lerp(yA, yB, k / n);
      if (k) { m.boxb(ex, ey - 0.02, sz * 2.1, 0.34, 0.86, 0.5, 0xa49680, {}); m.lathe(ex, ey + 0.84, sz * 2.1, [[0.2, 0], [0.12, 0.08], [0.18, 0.2], [0.1, 0.34], [0, 0.4]], 9, 0xb4a487, {}); }
      if (Q) panel(m, "rosette", xm, y - 0.3, sz * 2.32, sz > 0 ? 0 : Math.PI, 0.26, 0xa49680, { res: 20 });
    }
    if (k % 2 === 0) { m.boxb(xm, -2.0, 0, 0.9, y + 1.7, 3.6, 0x5c5347, { moss: 0.6, wet: 0.9 }); for (const sz of [-1, 1]) m.frustum(xm, -2.0, sz * 2.0, 0.9, 0.9, 0.2, 0.2, y + 1.5, 0x655b4d, { moss: 0.6, wet: 0.9 }); if (Q) mould(m, rectPoly(0.95, 3.7, xm, 0), [[0, 0], [0.14, 0.08], [0.14, 0.2], [0, 0.26]], y - 0.66, 0x8a7d68, { cap: true, moss: 0.5 }); }
  }
  // corbelled arches springing from the piers
  if (Q) for (let k = 0; k < n; k += 2) {
    const a = lerp(x0, x1, (k + 0.5) / n) + 0.45, b = k + 2 < n ? lerp(x0, x1, (k + 2.5) / n) - 0.45 : x1, y = lerp(yA, yB, (k + 1.5) / n);
    for (const sz of [-1, 1]) band(m, Array.from({ length: 17 }, (_, i) => { const t = i / 16; return [lerp(a, b, t), -0.35 + Math.sin(t * Math.PI) * (y - 0.2)]; }), 0.3, sz * 2.0 - 0.15, 0.3, 0x8a7d68, { moss: 0.5, wet: 0.9 });
  }
  for (const sz of [-1, 1]) for (const x of [x0 + 0.6, x1 - 0.6]) { const y = x < -10 ? yA : yB; m.boxb(x, y - 0.1, sz * 2.1, 0.66, 1.26, 0.66, C.cream, { moss: 0.3 }); mould(m, rectPoly(0.6, 0.6, x, sz * 2.1), eaveProfile(0.14, 0.14), y + 1.12, C.stoneL, { cap: true }); m.boxb(x, y + 1.26, sz * 2.1, 0.4, 0.5, 0.4, 0xffb347, EM); m.lathe(x, y + 1.76, sz * 2.1, [[0.34, 0], [0.26, 0.14], [0.1, 0.24], [0.13, 0.32], [0, 0.46]], 10, 0x9a8c76, {}); lampAt(env, m, x, y + 1.5, sz * 2.1, { intensity: 1.1, distance: 9, glow: 0.8 }); }
  // coping stones round the pond + shore lamp posts
  for (let k = 0; k < 44; k++) { const a = k / 44 * TAU, r = p.r + 0.35; if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a)) - Math.PI) < 0.2) continue; const x = Math.cos(a) * r, z = Math.sin(a) * r; rough(m, x, -0.1, z, 1.86, 0.52, 0.8, k % 2 ? 0x8a7d68 : 0x7a6e5e, { res: Q ? 0.26 : 0.8, amp: 0.035, round: 0.1, chip: 0.05, ry: -a + Math.PI / 2, mat: { moss: 0.6, wet: 0.9 } }); if (Q && k % 5 === 2) tuft(m, Math.cos(a) * (r + 0.55), -0.05, Math.sin(a) * (r + 0.55), 0.35, 500 + k); }
  for (let k = 0; k < 8; k++) { const a = (k + 0.5) / 8 * TAU, x = Math.cos(a) * (p.r + 2.6), z = Math.sin(a) * (p.r + 2.6), y = H(p.x + x, p.z + z); m.lathe(x, y - 0.2, z, [[0.36, 0], [0.36, 0.28], [0.22, 0.4], [0.17, 0.9], [0.24, 1.0], [0.16, 1.1], [0.16, 1.32], [0.34, 1.46], [0.34, 1.52]], Q ? 10 : 6, C.stone, { moss: 0.4 }); m.boxb(x, y + 1.3, z, 0.34, 0.45, 0.34, 0xffb347, EM); for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.boxb(x + sx * 0.19, y + 1.3, z + sz * 0.19, 0.07, 0.47, 0.07, 0x6a5a48, { bev: 0 }); m.lathe(x, y + 1.75, z, [[0.38, 0], [0.3, 0.1], [0.12, 0.2], [0.14, 0.28], [0, 0.42]], Q ? 10 : 6, 0x6a3a1c, {}); lampAt(env, m, x, y + 1.55, z, { intensity: 0.9, distance: 8, glow: 0.7 }); }
  finish(env, m, stoneMaterial(env, "sand"), { name: "lotus-pavilion" }); finish(env, gm, env.mats.gold, { name: "lotus-pavilion-gold", receive: false });
  env.keepOut.push({ x: p.x, z: p.z, r: p.r + 3 }, { x: p.x - 18, z: p.z, r: 4 });
}

export function buildHillShrine(env) {
  const { H, noise } = env, hl = L.hill, Q = tier(env), m = new Mesher({ ground: H, noise, seed: 1501, def: { moss: 0.4, bev: 0.06 } }), gm = gilded(env, 1502);
  const yaw = Math.atan2(-20, 0);
  buildShikhara(env, { x: hl.x + 1.5, z: hl.z, y: hl.y, s: 0.5, yaw, seed: 1511, name: "hill-shikhara", stone: 0xa89a80, roof: C.saff });
  m.place(hl.x, hl.y, hl.z, 0); gm.place(hl.x, hl.y, hl.z, 0);
  m.cyl(0, -1.2, 0, 8.4, 9.0, 1.2, 32, 0x6d6354, { moss: 0.5, wet: 0.7 });
  const P = ngon(32, 8.2);
  mould(m, P, [[0.45, 0], [0.45, 0.04], [0.2, 0.08], [0.32, 0.13], [0.2, 0.19], [0, 0.2]], 0, 0x7d715e, { cap: true, moss: 0.45 });
  if (Q) { petals(m, P, 0.42, -0.34, 0.5, 0.36, 0x94876f, { down: true }); beads(m, P, 0.34, 0.13, 0.26, 0.05, 0xa89a80); }
  for (let k = 0; k < 16; k++) { const a = k / 16 * TAU, r = 7.8; diya(env, m, Math.cos(a) * r, 0.2, Math.sin(a) * r, { light: k % 4 === 0 }); }
  for (let k = 0; k < 4; k++) {
    const a = k / 4 * TAU + Math.PI / 4, x = Math.cos(a) * 7.4, z = Math.sin(a) * 7.4;
    m.lathe(x, 0.1, z, [[0.4, 0], [0.4, 0.3], [0.24, 0.42], [0.18, 1.2], [0.27, 1.32], [0.18, 1.44], [0.17, 1.74], [0.36, 1.92], [0.36, 2.02]], Q ? 12 : 6, C.stone, { moss: 0.3 });
    m.boxb(x, 2.1, z, 0.36, 0.5, 0.36, 0xffb347, EM);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.boxb(x + sx * 0.21, 2.1, z + sz * 0.21, 0.08, 0.52, 0.08, 0x8a7d68, { bev: 0 });
    m.lathe(x, 2.6, z, [[0.42, 0], [0.34, 0.1], [0.14, 0.22], [0.17, 0.3], [0, 0.46]], Q ? 12 : 6, 0x6a3a1c, {});
    lampAt(env, m, x, 2.35, z, { intensity: 1.0, distance: 9, glow: 0.8 });
  }
  // spring basin with a carved cow-head spout (gomukhi) where the cascade begins
  const sy = H(85.5, -62.8) + 0.2, syaw = Math.atan2(-1.5, 4.8); m.place(85.5, sy, -62.8, syaw); gm.place(85.5, sy, -62.8, 0);
  m.boxb(0, -0.9, 0, 3.6, 1.4, 3.0, 0x5c5347, { moss: 0.6, wet: 0.9 });
  m.boxb(0, 0.1, -1.1, 3.4, 0.9, 0.7, 0x7a6e5e, { moss: 0.5, mason: [1.1, 0.5] }); for (const sx of [-1, 1]) m.boxb(sx * 1.4, 0.1, 0.3, 0.7, 0.9, 2.4, 0x7a6e5e, { moss: 0.5 });
  mould(m, rectPoly(3.3, 0.7, 0, -1.1), eaveProfile(0.18, 0.16), 1.0, 0x94876f, { cap: true, moss: 0.5 }); for (const sx of [-1, 1]) mould(m, rectPoly(0.66, 2.3, sx * 1.4, 0.35), eaveProfile(0.14, 0.12), 1.0, 0x94876f, { cap: true, moss: 0.55 });
  cowHead(m, { x: 0, y: 0.78, z: -0.66, s: 0.85 }, 0xa49680, Q);
  if (Q) {
    panel(m, "kirti", 0, 1.16, -0.98, 0, 0.6, 0xa49680, { res: 40 });
    for (const sx of [-1, 1]) { panel(m, "makara", sx * 1.0, 0.3, -0.73, 0, 0.55, 0x94876f, { res: 30, sx: -sx * 0.8 }); panel(m, "scroll", sx * 1.76, 0.3, 0.3, sx * Math.PI / 2, 0.5, 0x94876f, { res: 24, sx: 1.4 }); }
    for (let k = 0; k < 10; k++) tuft(m, -1.7 + k * 0.38, 0.45, k % 2 ? 1.55 : -1.5, 0.4, 700 + k);
    creeper(m, [[-1.6, 1.1, -1.4], [-1.2, 0.7, -1.5], [-1.5, 0.2, -1.52]], 711, { out: -1 });
  }
  finish(env, m, stoneMaterial(env, "granite"), { name: "hill-shrine" }); finish(env, gm, env.mats.gold, { name: "hill-shrine-gold", receive: false });
  env.keepOut.push({ x: hl.x, z: hl.z, r: 10 }, { x: 85.5, z: -62.8, r: 3.5 });
}

// canopy of the old peepal behind the roadside shrine (added after the foliage sets exist)
export function roadShrineTree(env, fol) {
  const s = L.roadShrine, y0 = env.H(s.x, s.z), tx = s.x - Math.sin(s.yaw) * 7, tz = s.z - Math.cos(s.yaw) * 7;
  for (let k = 0; k < 7; k++) { const a = k / 7 * TAU; fol.add(fol.canopy, tx + Math.cos(a) * 3.8, y0 + 8.6 + (k % 2) * 1.5, tz + Math.sin(a) * 3.8, 4.8, 3.6, 4.8, a, [0x9fd08a, 0xb4e09a, 0x8cc47c][k % 3]); }
  fol.add(fol.canopy, tx, y0 + 10.5, tz, 5.4, 3.8, 5.4, 0.3, 0xb4e09a); fol.refresh();
}

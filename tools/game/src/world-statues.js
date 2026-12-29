// Sculpture: caparisoned elephants, the black-granite Nandi, dwarapalaka guardians, the lamp tower (deepastambha),
// lingam + trident, and the carved torana gateways. Shapes come from the ornament kit; colliders stay simple boxes.
import * as THREE from "three";
import { Mesher, finish, TAU } from "./world-util.js";
import { C } from "./world-gopuram.js";
import { L } from "./world-layout.js";
import { tier, mould, rectPoly, ngon, edges, plinthProfile, petals, petalRing, beads, dentils, band, put, BEAD, stoneMaterial } from "./world-ornament.js";
import { elephantStatue, nandiStatue, figureStatue, frieze, panel, pedestal, bead } from "./world-ornament-sculpt.js";

const EM = { emit: 3.4, jit: 0, aob: 0, gao: 0, dirt: 0, vari: 0, bev: 0, wet: 0 };
const GOLD = 0xe0aa2a, IVORY = 0xe6dcc2;

export function elephant(m, gm, x, z, yaw, o = {}) {
  const y = o.y == null ? 0 : o.y, st = o.stone || 0x8d877c, cloth = o.cloth || C.verm, Q = o.Q == null ? 2 : o.Q;
  m.place(x, y, z, yaw); gm.place(x, y, z, yaw);
  // moulded pedestal with a carved course and a lotus cornice
  m.boxb(0, -1.5, 0, 4.2, 1.6, 7.2, 0x5c5347, { moss: 0.5 });
  pedestal(m, 0, 0, 0, 4.2, 7.2, 1.25, 0x6d6354, 0.3);
  m.boxb(0, 1.25, 0, 3.3, 0.35, 6.2, 0x7a6e5e, { moss: 0.4 });
  if (Q) {
    frieze(m, "rosette", edges(rectPoly(3.66, 6.66)), 0.8, 0.22, 0x8a7d68, { res: 11 });
    petals(m, rectPoly(3.3, 6.2), 0.02, 1.28, 0.3, 0.24, 0x9a8c76);
    beads(m, rectPoly(3.3, 6.2), 0.03, 1.56, 0.16, 0.035, 0xa49680);
  }
  elephantStatue(m, gm, { x: 0, y: 1.6, z: 0 }, { Q, stone: st, cloth });
  for (const sd of [-1, 1]) for (const lz of [-0.9, 1.7]) m.colCyl(sd * 0.82, 0.9, lz, 0.52, 1.75);
  const Y = 1.6;
  m.colBox(0, Y + 2.2, 0.4, 2.6, 2.8, 4.4, { col: "stone" }); m.colBox(0, Y + 2.7, -2.0, 1.9, 2.2, 1.9, { col: "stone" }); m.colBox(0, 0.3, 0, 4.2, 1.5, 7.2, { col: "stone" });
}

export function nandi(m, gm, x, z, yaw, o = {}) {
  const y = o.y == null ? 0 : o.y, Q = o.Q == null ? 2 : o.Q, bm = o.body || m;
  m.place(x, y, z, yaw); gm.place(x, y, z, yaw); if (bm !== m) bm.place(x, y, z, yaw);
  m.boxb(0, -1.5, 0, 4.4, 1.6, 6.2, 0x5c5347, { moss: 0.5 });
  pedestal(m, 0, 0, 0, 4.4, 6.2, 1.0, 0x6d6354, 0.28);
  mould(m, rectPoly(3.2, 5.0), [[0.1, 0], [0.1, 0.1], [-0.04, 0.16], [-0.04, 0.34], [0.14, 0.4], [0.14, 0.5], [0, 0.5]], 1.0, 0x7a6e5e, { cap: true, moss: 0.3 });
  if (Q) {
    petals(m, rectPoly(3.2, 5.0), 0.1, 1.17, 0.26, 0.2, 0x9a8c76);
    dentils(m, rectPoly(3.2, 5.0), -0.02, 1.28, 0.24, 0.1, 0.08, 0.06, 0x8c806b);
    frieze(m, "rosette", edges(rectPoly(3.86, 5.66)), 0.67, 0.14, 0x8a7d68, { res: 9 });
  }
  const P = 1.5;
  nandiStatue(bm, gm, { x: 0, y: P, z: 0.05 }, { Q, stone: 0x4a4a52 });
  m.colBox(0, 1.0, 0, 3.8, 2.0, 5.4, { col: "stone" }); m.colBox(0, P + 1.0, 0, 1.7, 2.0, 4.2, { col: "stone" });
}

// guardian on a plinth (faces +z, scaled by s)
export function dwarapalaka(m, gm, x, z, yaw, o = {}) {
  const y = o.y == null ? 0 : o.y, s = o.s || 1, sd0 = o.club === -1 ? -1 : 1, q = { moss: 0.25, wet: 0.4, bev: 0.05 }, Q = o.Q == null ? 2 : o.Q;
  m.place(x, y, z, yaw); gm.place(x, y, z, yaw);
  m.boxb(0, -1.2, 0, 3.4, 1.3, 3.4, 0x5c5347, { moss: 0.5 });
  pedestal(m, 0, 0, 0, 3.2, 3.2, 1.1, 0x6d6354, 0.26); m.colBox(0, 0.55, 0, 3.0, 1.1, 3.0, { col: "stone" });
  if (Q) { frieze(m, "lion", edges(rectPoly(2.72, 2.72)), 0.72, 0.16, 0x8a7d68, { res: 14 }); petalRing(m, 0, 1.08, 0, 1.15, 30, 0.2, 0x9a8c76, { lean: 0.9 }); }
  const B = 1.1;
  figureStatue(m, gm, 0, B, 0, 0, 2.75 * s, { Q, pose: "guard", mirror: sd0 < 0, stone: 0x6d7076, cloth: 0x9c3424, cell: [0.05, 0.028, 0.019][Q] });
  // the mace: turned haft, ribbed head, studs
  const cx = sd0 * 1.25 * s, cz = 0.64 * s;
  m.lathe(cx, B, cz, [[0.22, 0], [0.24, 0.08], [0.12, 0.16], [0.11, 1.6], [0.15, 1.66], [0.11, 1.74], [0.13, 2.7], [0.17, 2.8], [0.13, 2.9], [0.14, 3.1], [0.28, 3.22], [0.44, 3.5], [0.46, 3.72], [0.36, 3.98], [0.16, 4.1], [0.2, 4.18], [0.07, 4.3], [0, 4.42]].map(([r, t]) => [r * s, (t * 0.82 - 0.1) * s]), Q ? 14 : 8, 0x4f463a, q);
  if (Q) for (let k = 0; k < 10; k++) { const a = k / 10 * TAU; m.tube([[cx + Math.cos(a) * 0.29 * s, B + 2.55 * s, cz + Math.sin(a) * 0.29 * s], [cx + Math.cos(a) * 0.47 * s, B + 2.93 * s, cz + Math.sin(a) * 0.47 * s], [cx + Math.cos(a) * 0.3 * s, B + 3.18 * s, cz + Math.sin(a) * 0.3 * s]], 0.035 * s, 0.035 * s, 5, 0x6d6354, { steps: 6, aob: 0 }); }
  // aureole slab with a kirtimukha behind the head
  if (Q) {
    const arch = Array.from({ length: 33 }, (_, i) => { const a = -0.1 + i / 32 * (Math.PI + 0.2); return [-Math.cos(a) * 1.5 * s, B + 3.6 * s + Math.sin(a) * 2.1 * s]; });
    for (const [w, z0, d, c] of [[0.28, -0.56, 0.18, 0x7a6e5e], [0.1, -0.38, 0.08, 0xa49680]]) band(m, arch, w * s, z0 * s, d * s, c, { moss: 0.15 });
    for (const sd of [-1, 1]) m.boxb(sd * 1.5 * s, B, -0.47 * s, 0.26 * s, 3.6 * s, 0.18 * s, 0x7a6e5e, q);
    for (let k = 1; k < 32; k += 2) bead(m, [arch[k][0], arch[k][1], -0.3 * s], 0.055 * s, 0xa49680);
    panel(m, "kirti", 0, B + 5.62 * s, -0.5 * s, 0, 0.75 * s, 0x8c806b);
  }
  m.colBox(0, B + 2.2 * s, 0, 1.9 * s, 4.4 * s, 1.3 * s, { col: "stone" });
}

// stone lamp tower with three rings of diyas
export function deepastambha(env, m, gm, x, z, y) {
  const Q = tier(env), seg = Q ? 16 : 10;
  m.place(x, y, z, 0); gm.place(x, y, z, 0);
  m.boxb(0, -1.2, 0, 3.4, 1.3, 3.4, 0x5c5347, { moss: 0.5 });
  pedestal(m, 0, 0, 0, 3.2, 3.2, 0.9, 0x6d6354, 0.22); m.colBox(0, 0.65, 0, 2.8, 0.5, 2.8, { col: "stone" });
  mould(m, ngon(8, 1.05), plinthProfile(0.55, 0.16), 0.9, 0x7a6e5e, { cap: true });
  mould(m, ngon(8, 0.5), [[0.16, 0], [0.16, 0.25], [0.03, 0.4], [0, 0.45], [-0.03, 3.0], [-0.1, 4.6], [0.02, 4.72], [-0.1, 4.85]], 1.45, 0x8c806b, { cap: true, moss: 0.3 });
  if (Q) { petalRing(m, 0, 0.9, 0, 1.1, 24, 0.22, 0x9a8c76, { lean: 0.8 }); for (const e of edges(ngon(8, 0.5), 0.02)) panel(m, "deity", e.x, 1.95, e.z, e.ry, 0.62, 0x9a8c76, { res: 28, sx: 0.8 }); }
  m.colCyl(0, 0, 0, 0.9, 7.5, { col: "stone" });
  for (let t = 0; t < 3; t++) {
    const yy = 2.6 + t * 1.5, r = 0.9 - t * 0.08;
    m.lathe(0, yy - 0.36, 0, [[0.45, 0], [0.55, 0.1], [0.5, 0.18], [0.62, 0.26], [r * 0.95, 0.4], [r, 0.46], [r, 0.52], [r * 0.9, 0.52], [r * 0.86, 0.48], [0.3, 0.48]], seg, 0x7a6e5e, { moss: 0.2 });
    if (Q) petalRing(m, 0, yy - 0.12, 0, r * 0.78, 20, 0.18, 0x9a8c76, { lean: 0.9 });
    for (let k = 0; k < 12; k++) {
      const a = k / 12 * TAU, px = Math.cos(a) * r * 0.78, pz = Math.sin(a) * r * 0.78;
      m.lathe(px, yy + 0.14, pz, [[0.03, 0], [0.1, 0.04], [0.105, 0.075], [0.07, 0.07]], 7, 0x8a4a2a, { bev: 0, moss: 0 });
      m.sph(px, yy + 0.27, pz, 0.038, 0.075, 0.038, 0xffb347, EM, 5, 4);
    }
    for (let k = 0; k < 2; k++) env.lamp(x + (k ? 0.6 : -0.6), y + yy + 0.5, z + (k ? 0.5 : -0.5), { color: 0xffa640, intensity: 0.9, distance: 8, glow: 0.8, flicker: 0.6 });
  }
  m.lathe(0, 6.25, 0, [[0.4, 0], [0.56, 0.12], [0.8, 0.22], [0.9, 0.35], [0.82, 0.46], [0.5, 0.75], [0.34, 1.1], [0.2, 1.35], [0.24, 1.45], [0.1, 1.6]], seg, 0x6d6354, { moss: 0.2 });
  gm.lathe(0, 7.82, 0, [[0, 0], [0.22, 0.05], [0.3, 0.3], [0.2, 0.55], [0.08, 0.75], [0.14, 0.82], [0.06, 0.9], [0.0, 1.2]], 10, GOLD, {});
}

// red-painted lingam on a yoni base with a trident
export function lingam(m, gm, x, z, y, s = 1) {
  m.place(x, y, z, 0); gm.place(x, y, z, 0);
  const sc = (p) => p.map(([r, t]) => [r * s, t * s]);
  m.lathe(0, 0, 0, sc([[1.05, 0], [1.05, 0.08], [0.92, 0.12], [0.98, 0.2], [0.86, 0.29], [0.72, 0.31], [0.66, 0.37], [0.66, 0.45], [0.82, 0.5], [0.84, 0.6], [0.74, 0.62], [0.68, 0.56], [0.3, 0.56]]), 20, 0x57524c, { moss: 0.3 });
  m.boxb(0, 0.46 * s, 0.95 * s, 0.24 * s, 0.14 * s, 0.5 * s, 0x57524c, { moss: 0.2 });
  petalRing(m, 0, 0.05 * s, 0, 0.98 * s, 22, 0.17 * s, 0x7a6e5e, { lean: 0.6 });
  m.lathe(0, 0.57 * s, 0, sc([[0.29, 0], [0.29, 0.5], [0.28, 0.66], [0.24, 0.8], [0.16, 0.9], [0.06, 0.95], [0, 0.96]]), 20, 0x3a2e30, { moss: 0, wet: 0.8 });
  for (const [t, c] of [[0.52, 0xe8e2cc], [0.6, 0xe8e2cc], [0.68, 0xe8e2cc]]) for (let k = -5; k <= 5; k++) { const a = Math.PI / 2 + k * 0.13; bead(m, [Math.cos(a) * 0.29 * s, (0.57 + t) * s, Math.sin(a) * 0.29 * s], 0.022 * s, c, { moss: 0 }); }
  bead(m, [0, 1.17 * s, 0.3 * s], 0.045 * s, 0xc2301e, { moss: 0 });
  for (let k = 0; k < 28; k++) { const a = k / 28 * TAU, dip = Math.max(0, Math.sin(a)) * 0.22; bead(m, [Math.cos(a) * 0.33 * s, (0.98 - dip) * s, Math.sin(a) * 0.33 * s], 0.055 * s, k % 2 ? 0xe27826 : 0xf0b428, { moss: 0, gao: 0 }); }
  const tx = 0.78 * s;
  gm.cyl(tx, 0, 0, 0.035 * s, 0.045 * s, 1.9 * s, 8, 0xb8862a, {});
  gm.tube([[tx - 0.2 * s, 2.3 * s, 0], [tx - 0.22 * s, 2.02 * s, 0], [tx, 1.88 * s, 0], [tx + 0.22 * s, 2.02 * s, 0], [tx + 0.2 * s, 2.3 * s, 0]], 0.028 * s, 0.028 * s, 6, 0xc99a2e, { steps: 14 });
  for (const dx of [-0.2, 0, 0.2]) gm.cone(tx + dx * s, (dx ? 2.26 : 2.2) * s, 0, 0.05 * s, (dx ? 0.22 : 0.42) * s, 6, 0xc99a2e, { bev: 0 });
  gm.cyl(tx, 1.88 * s, 0, 0.025 * s, 0.025 * s, 0.34 * s, 6, 0xc99a2e, {});
  bead(gm, [tx, 1.86 * s, 0], 0.075 * s, 0xc99a2e);
}

// Sanchi-style torana: two posts, three curling architraves, wheel. width = clear span. Faces +z.
export function torana(env, m, x, z, yaw, width = 5, y0 = null) {
  const y = y0 == null ? env.H(x, z) : y0, hw = width / 2 + 0.5, q = { moss: 0.3, wet: 0.4 }, Q = tier(env);
  const SAND = 0xb59474, SAND2 = 0xa48262, TRIM = 0xc9ab84, D = width > 7 && Q === 2 ? 1 : 0.7;   // the spawn gateway gets the finest carving
  m.place(x, y, z, yaw);
  m.boxb(0, -1.5, 0, width + 3.2, 1.6, 2.2, 0x5c5347, { moss: 0.5 });
  for (const sd of [-1, 1]) {
    const px = sd * hw;
    mould(m, rectPoly(1.0, 1.0, px, 0), plinthProfile(0.62, 0.22), 0, 0x8d7258, { cap: true, moss: 0.35 });
    m.boxb(px, 0.6, 0, 0.94, 5.9, 0.94, SAND, q); m.colBox(px, 3.25, 0, 1.0, 6.5, 1.0, { col: "stone" });
    for (const yy of [0.62, 2.1, 3.58, 5.06]) mould(m, rectPoly(0.94, 0.94, px, 0), [[0.02, 0], [0.11, 0.05], [0.11, 0.13], [0.04, 0.16], [0.08, 0.2], [0.02, 0.24]], yy, TRIM, q);
    if (Q) {
      [["deity", "lion", "rosette"], ["dancer", "kirti", "elephant"]].forEach((set, face) => {
        const names = face ? ["dancer", "deity", "kirti"] : ["deity", "dancer", "rosette"], fz = face ? -0.47 : 0.47;
        names.forEach((n, k) => panel(m, n, px, 0.92 + k * 1.48, fz, face ? Math.PI : 0, 1.1, SAND, { res: Math.round(28 * D), sx: n === "kirti" ? 0.7 : n === "rosette" ? 0.78 : 1 }));
      });
      for (const side of [-1, 1]) for (let k = 0; k < 3; k++) panel(m, "rosette", px + side * 0.47, 1.08 + k * 1.48, 0, side * Math.PI / 2, 0.76, SAND2, { res: 14 });
    }
    // capital: lotus bell, abacus and addorsed elephants
    m.lathe(px, 6.3, 0, [[0.46, 0], [0.5, 0.1], [0.66, 0.22], [0.6, 0.3], [0.78, 0.42]], 16, SAND2, q);
    if (Q) petalRing(m, px, 6.34, 0, 0.56, 16, 0.34, TRIM, { down: false, lean: 0.35 });
    m.boxb(px, 6.62, 0, 1.55, 0.16, 1.35, TRIM, q);
    for (const f of [-1, 1]) {
      if (Q) elephantStatue(m, m, { x: px + f * 0.38, y: 6.76, z: 0.04 * f, s: 0.19, ry: f < 0 ? Math.PI / 2 : -Math.PI / 2 }, { mini: true, stone: SAND });
      else m.sph(px + f * 0.4, 7.05, 0, 0.35, 0.3, 0.3, TRIM, q, 6, 4);
    }
    // yakshi bracket under the lowest beam
    if (Q) {
      const bx = sd * (hw + 0.72);
      figureStatue(m, null, bx, 5.3, 0, 0, 1.02, { Q: Q === 2 ? 1 : 0, cell: 0.045, pose: "dance", mirror: sd > 0, stone: 0xc2a07c, gold: TRIM });
      m.tube([[px + sd * 0.45, 5.0, 0], [bx + sd * 0.35, 5.5, -0.12], [bx + sd * 0.4, 6.4, -0.12], [bx - sd * 0.1, 7.22, -0.08]], 0.09, 0.07, 7, SAND2, { steps: 14 });
    }
  }
  const L3 = [[7.2, width + 3.4, 0.72, C.verm], [8.55, width + 2.5, 0.72, C.ochre], [9.9, width + 1.6, 0.72, C.saff]];
  for (const [yy, len, th, col] of L3) {
    const half = len / 2 + 0.35, rise = 0.16;
    const lift = (u) => rise * (1 - (u / half) * (u / half));
    const pts = Array.from({ length: 25 }, (_, i) => { const u = -half + i / 24 * half * 2; return [u, yy + th / 2 + lift(u)]; });
    for (const ry of [0, Math.PI]) {
      band(m, pts, th * 0.82, 0, 0.34, SAND, { T: { ry }, moss: 0.25 });
      for (const e of [-1, 1]) band(m, pts.map(([u, v]) => [u, v + e * th * 0.43]), 0.11, 0, 0.43, e > 0 ? TRIM : col, { T: { ry }, moss: 0.2 });
    }
    // volutes: a spiral on each end
    for (const sd of [-1, 1]) {
      const cx = sd * (half + 0.28), cy = yy + th / 2 + 0.1;
      const sp = Array.from({ length: 30 }, (_, i) => { const t = i / 29, a = -Math.PI / 2 + t * TAU * 1.55, r = 0.46 * (1 - t * 0.74); return [cx + sd * Math.cos(a) * r, cy + Math.sin(a) * r]; });
      for (const ry of [0, Math.PI]) { const p = ry ? sp.map(([u, v]) => [-u, v]) : sp; band(m, p, 0.17, 0, 0.4, SAND2, { T: { ry }, moss: 0.3 }); }
      m.cyl(cx, cy, -0.42, 0.11, 0.11, 0.84, 10, TRIM, { rx: Math.PI / 2, bev: 0 });
    }
    if (Q) for (const f of [1, -1]) {
      const n = Math.max(3, Math.round((len - 0.6) / 0.66)), tw = (len - 0.6) / n;
      const names = ["elephant", "horse", "lion", "hamsa"], name = names[Math.round(yy) % names.length];
      for (let k = 0; k < n; k++) { const u = -(len - 0.6) / 2 + (k + 0.5) * tw; panel(m, name, u, yy + th * 0.14 + lift(u), f * 0.34, f > 0 ? 0 : Math.PI, th * 0.7, SAND, { res: Math.round((f > 0 ? 18 : 12) * D), sx: Math.min(1, tw / (th * 0.7 * 1.1)) }); }
    }
  }
  // balusters and little figures between the beams
  for (const yy of [8.0, 9.35]) for (const dx of [-1.8, -0.6, 0.6, 1.8]) {
    const px = dx * (width / 5 + 0.3);
    m.lathe(px, yy - 0.02, 0, [[0.2, 0], [0.11, 0.1], [0.16, 0.3], [0.1, 0.48], [0.2, 0.58]], 10, TRIM, q);
    if (Q === 2) panel(m, "dancer", px + (width / 5 + 0.3) * 0.6 * Math.sign(dx), yy, 0.02, 0, 0.55, SAND2, { res: 18 });
  }
  // dharma chakra and triratna finials
  const ring = (r) => Array.from({ length: 41 }, (_, i) => { const a = i / 40 * TAU; return [Math.cos(a) * r, 11.75 + Math.sin(a) * r]; });
  for (const ry of [0, Math.PI]) { band(m, ring(0.82), 0.2, 0, 0.14, TRIM, { T: { ry } }); band(m, ring(0.24), 0.14, 0, 0.19, SAND, { T: { ry } }); }
  for (let k = 0; k < 8; k++) m.box(0, 11.75, 0, 0.08, 1.56, 0.14, SAND2, Object.assign({ rz: k / 8 * Math.PI, bev: 0 }, q));
  if (Q) for (let k = 0; k < 24; k++) { const a = k / 24 * TAU; bead(m, [Math.cos(a) * 0.98, 11.75 + Math.sin(a) * 0.98, 0], 0.065, TRIM); }
  m.lathe(0, 10.66, 0, [[0.44, 0], [0.3, 0.1], [0.36, 0.22], [0.14, 0.3]], 12, SAND2, q);
  for (const sd of [-1, 1]) {
    const tx = sd * (width / 2 + 0.5);
    m.lathe(tx, 10.66, 0, [[0.3, 0], [0.18, 0.1], [0.26, 0.24], [0.12, 0.34], [0.3, 0.52], [0.24, 0.7], [0.08, 0.82], [0, 0.95]], 12, TRIM, q);
    for (const p of [-1, 1]) m.tube([[tx, 11.2, 0], [tx + p * 0.34, 11.4, 0], [tx + p * 0.3, 11.85, 0]], 0.09, 0.03, 6, SAND, { steps: 8 });
  }
  m.colBox(0, 8.5, 0, width + 3.4, 3.2, 1.2, { col: "stone" });
  m.boxb(0, 7.15, 0, width, 0.12, 0.3, 0x4a3626, {});
  for (let k = 0; k < 2; k++) { const w = m.toWorld((k ? 1 : -1) * width * 0.28, 6.7, 0.1, new THREE.Vector3()); env.lamp(w.x, w.y, w.z, { color: 0xffb347, intensity: 1.0, distance: 9, glow: 0.8, flicker: 0.4 }); m.boxb((k ? 1 : -1) * width * 0.28, 6.5, 0.1, 0.22, 0.3, 0.22, 0xffb347, EM); }
  env.keepOut.push({ x: m.bx - Math.cos(yaw) * hw, z: m.bz + Math.sin(yaw) * hw, r: 1.8 }, { x: m.bx + Math.cos(yaw) * hw, z: m.bz - Math.sin(yaw) * hw, r: 1.8 });
}

export function buildStatues(env) {
  const { H, noise } = env, g = L.gopuram, Q = tier(env);
  const m = new Mesher({ ground: H, noise, seed: 201, def: { moss: 0.3, bev: 0.08 } }), gm = new Mesher({ ground: H, noise, seed: 202, def: { moss: 0, bev: 0.03, aob: 0.1, gao: 0, dirt: 0, wet: 0.1 } });
  const nm = new Mesher({ ground: H, noise, seed: 204, def: { moss: 0.06, bev: 0.05 } });
  // elephants flank the avenue, facing the approach; guardians flank the gate
  for (const sd of [-1, 1]) {
    elephant(m, gm, sd * 8.4, -20, Math.PI, { y: H(sd * 8.4, -20), cloth: sd < 0 ? C.verm : 0xc96a1c, Q });
    env.keepOut.push({ x: sd * 8.4, z: -20, r: 4.2 });
    const dx = sd * 12.2, dz = g.z + 11.2;
    dwarapalaka(m, gm, dx, dz, 0, { y: H(dx, dz), club: sd, Q });
    env.keepOut.push({ x: dx, z: dz, r: 2.6 });
  }
  // courtyard: Nandi facing the shikhara, lamp tower, lingam shrine
  nandi(m, gm, -17.8, -63, 0, { y: H(-17.8, -63), Q, body: nm }); env.keepOut.push({ x: -17.8, z: -63, r: 3.6 });
  deepastambha(env, m, gm, 17.8, -63, H(17.8, -63)); env.keepOut.push({ x: 17.8, z: -63, r: 2.4 });
  finish(env, m, stoneMaterial(env, "granite"), { name: "statues" }); finish(env, gm, env.mats.gold, { name: "statues-gold", receive: false });
  finish(env, nm, stoneMaterial(env, "granite", { polish: true }), { name: "statues-nandi" });
  // toranas on the avenue (framing the view from the spawn) and further along the roads
  const t = new Mesher({ ground: H, noise, seed: 203, def: { moss: 0.3, bev: 0.08 } });
  torana(env, t, 0, 66, 0, 8.6);
  torana(env, t, 44, 68, 0, 6);
  torana(env, t, 58, 78.6, Math.PI / 2, 6);
  torana(env, t, -66.6, -30, 0, 5.6);
  finish(env, t, stoneMaterial(env, "sand"), { name: "toranas" });
}

// Temple core: carved composite pillars, the pillared mandapa hall (drivable aisle, partly collapsed) and the Nagara shikhara temple
// (ratha-stepped curvilinear tower with clustered spirelets, porch, circumambulation platform). buildShikhara is parametric so the
// hilltop shrine reuses it.
import * as THREE from "three";
import { Mesher, finish, TAU } from "./world-util.js";
import { C, entablature, deepam, NICHE } from "./world-gopuram.js";
import { L } from "./world-layout.js";
import { P, Pen, pen, Stamps, setLevel, detail, carvePillar, plinth, stream, lean, coffer, lantern, glow } from "./world-carve.js";
import { carveMaterial } from "./world-carve-mat.js";

const EM = { emit: 3.4, jit: 0, aob: 0, gao: 0, dirt: 0, vari: 0, bev: 0, wet: 0, moss: 0 };
const fade = (c) => (c === C.verm ? 0x8d6c58 : c === C.ochre ? P.ochre : c === C.saff ? P.terra : c === C.cream ? P.lime : c);

// carved pillar with square base + bracket capital; returns the y of the beam seat. o.cut = stop the shaft at this height (broken)
export function pillar(m, x, y0, z, rs = 1, hs = 1, c = 0x8f836d, o = {}) {
  const cut = o.cut || 0, sy = (4.58 * hs + 0.32) / 4.9;
  m.boxb(x, y0, z, 1.15 * rs, 0.3, 1.15 * rs, P.graniteD, { moss: 0.3, wet: 0.4, bev: 0.06 });
  carvePillar(new Pen(m, x, y0 + 0.3, z, 0, rs, sy, rs, { moss: 0.3, wet: 0.4, aob: 0.14 }), c, cut ? { cut: cut / sy } : {});
  return cut ? y0 + 0.3 + cut : y0 + 0.3 + 4.58 * hs + 0.32;
}
// a finger-deep niche on a roof storey (0.56 wide, 0.8 high): posts, sill, lintel, little gable and a standing image
function roofNiche(n) {
  const o = { moss: 0.1, aob: 0 };
  n.extrude([[-0.23, 0.02], [0.23, 0.02], [0.23, 0.56], [-0.23, 0.56]], -0.02, 0.02, NICHE, { o });
  for (const s of [-1, 1]) n.box(s * 0.27, 0.29, 0.05, 0.08, 0.56, 0.1, P.lime, o);
  n.box(0, 0.015, 0.07, 0.68, 0.05, 0.15, P.lime, o); n.box(0, 0.6, 0.07, 0.72, 0.07, 0.16, P.lime, o);
  n.extrude([[-0.27, 0.63], [0.27, 0.63], [0.2, 0.74], [0.07, 0.76], [0, 0.84], [-0.07, 0.76], [-0.2, 0.74]], 0.01, 0.09, P.sand, { o });
  n.loft([[0.04, 0.11, 0.04, 0, 0.07], [0.3, 0.055, 0.035, 0, 0.07], [0.37, 0.1, 0.038, 0, 0.07], [0.41, 0.025, 0.02, 0, 0.07]], 5, P.sand, { top: false });
  n.ball(0, 0.45, 0.07, 0.05, 0.058, 0.038, P.sand, 5, 3);
  n.loft([[0.49, 0.05, 0.035, 0, 0.07], [0.555, 0.008, 0.008, 0, 0.07]], 5, P.ochre, { top: false });
}
// stacked storeys of a Dravidian roof: pilastered wall, drooping eave, corner pavilions. returns the top y
export function stepRoof(m, cx, y, cz, w, d, n, col, dw = 2.6, dd = 2.0, th = 1.05) {
  const q = pen(m, { moss: 0.34, aob: 0.14 }), lv = detail(), wall = fade(col);
  for (let i = 0; i < n; i++) {
    const W = w - i * dw, D = d - i * dd;
    m.boxb(cx, y, cz, W, th, D, wall, { moss: 0.24, bev: 0.06, mason: [0.9, 0.34] });
    q.ring(cx, y, cz, W, D, [[0.14, 0], [0.14, 0.08], [0.05, 0.1], [0.12, 0.16], [0, 0.18]], P.lime);
    for (const [span, other, alongX] of [[W, D, true], [D, W, false]]) {
      const nb = Math.max(2, Math.round(span / (lv ? 1.15 : 2.2)));
      for (const f of [1, -1]) for (let k = 0; k <= nb; k++) {
        const u = -span / 2 + 0.1 + k * (span - 0.2) / nb, v = f * (other / 2 + 0.05);
        m.boxb(alongX ? cx + u : cx + v, y + 0.16, alongX ? cz + v : cz + u, 0.14, th - 0.16, 0.14, P.lime, { bev: 0, moss: 0.15 });
        if (lv && k < nb && k % 2 === 1) {
          const um = u + (span - 0.2) / nb / 2, vm = f * (other / 2 + 0.01), n = q.at(alongX ? cx + um : cx + vm, y + 0.17, alongX ? cz + vm : cz + um, alongX ? (f > 0 ? 0 : Math.PI) : f * Math.PI / 2, 1, Math.min(1, th / 1.05), 1);
          n.extrude([[0, 0.13], [0.2, 0.39], [0, 0.65], [-0.2, 0.39]], 0, 0.05, P.sand); n.extrude([[0, 0.27], [0.09, 0.39], [0, 0.51], [-0.09, 0.39]], 0.05, 0.08, P.lime);
          n.box(0, 0.04, 0.03, (span - 0.2) / nb - 0.16, 0.06, 0.06, P.lime); n.box(0, 0.75, 0.03, (span - 0.2) / nb - 0.16, 0.05, 0.06, P.lime);
        }
        if (k < nb && k % 2 === 0) {
          const um = u + (span - 0.2) / nb / 2, vm = f * (other / 2 + 0.01);
          if (!lv) m.boxb(alongX ? cx + um : cx + vm, y + 0.2, alongX ? cz + vm : cz + um, alongX ? 0.45 : 0.05, th * 0.66, alongX ? 0.05 : 0.45, NICHE, { bev: 0, aob: 0, moss: 0 });
          else roofNiche(q.at(alongX ? cx + um : cx + vm, y + 0.17, alongX ? cz + vm : cz + um, alongX ? (f > 0 ? 0 : Math.PI) : f * Math.PI / 2, Math.min(1, th / 1.05)));
        }
      }
    }
    q.ring(cx, y + th - 0.06, cz, W, D, entablature(0.38, 0.6), P.lime);
    m.boxb(cx, y + th, cz, W - 0.06, 0.76, D - 0.06, P.roof, { moss: 0.45, bev: 0.05 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const px = cx + sx * (W / 2 - 0.22), pz = cz + sz * (D / 2 - 0.22);
      m.boxb(px, y + th + 0.52, pz, 0.46, 0.3, 0.46, P.lime, { bev: 0 });
      q.at(px, y + th + 0.82, pz).loft([[0, 0.34], [0.1, 0.36], [0.25, 0.26], [0.34, 0.08], [0.4, 0.11], [0.55, 0.008]], 8, P.terra, { flat: true, rot: Math.PI / 8 });
    }
    y += th + 0.78;
  }
  return y;
}

export function buildMandapa(env) {
  const { H, noise } = env, M = L.mandapa, m = new Mesher({ ground: H, noise, seed: 301, def: { moss: 0.35, bev: 0.09 } }), gm = new Mesher({ ground: H, noise, seed: 302, def: { moss: 0, bev: 0.03, aob: 0.1, gao: 0, dirt: 0, wet: 0.1 } });
  const y0 = H(M.x, M.z), hw = M.w / 2, hd = M.d / 2, F = 1.1, rnd = stream(301, 620);
  setLevel(env.level);
  const LV = detail(), sm = new Stamps(), q = pen(m, { moss: 0.34, aob: 0.14 });
  lean(m);
  m.place(M.x, y0, M.z, 0); gm.place(M.x, y0, M.z, 0);
  const lampW = (lx, ly, lz, o) => { const w = m.toWorld(lx, ly, lz, new THREE.Vector3()); env.lamp(w.x, w.y, w.z, Object.assign({ color: 0xffb347, intensity: 1.1, distance: 10, glow: 0.8, flicker: 0.35 }, o)); };
  m.boxb(0, -2.8, 0, M.w + 1.8, 2.9, M.d + 1.8, P.graniteD, { moss: 0.5 });
  m.boxb(0, 0, 0, M.w + 0.16, 0.55, M.d + 0.16, P.graniteD, { moss: 0.3 });
  m.boxb(0, 0.55, 0, M.w + 0.2, 0.55, M.d + 0.2, P.granite, { moss: 0.34, mason: [1.4, 0.55] });
  q.ring(0, 0, 0, M.w + 0.2, M.d + 0.2, [[0.4, 0], [0.4, 0.14], [0.3, 0.16], [0.3, 0.26], [0.06, 0.27], [0.06, 0.74], [0.34, 0.76], [0.34, 0.82], [0.2, 0.84], [0.38, 0.91], [0.38, 0.98], [0.24, 1.0], [0.24, 1.1], [0, 1.1]], P.graniteL, { o: { moss: 0.45 } });
  if (LV) for (let x = -hw + 0.4; x <= hw - 0.3; x += 0.9) {
    if (Math.abs(x) > 5.5) sm.add("elephant", x, 0.28, hd + 0.3, 0, 0.64, 0.46, 0.4);
    sm.add("elephant", x, 0.28, -hd - 0.3, Math.PI, 0.64, 0.46, 0.4);
  }
  if (LV) for (const s of [-1, 1]) for (let z = -hd + 0.5; z <= hd - 0.4; z += 0.9) sm.add("elephant", s * (hw + 0.3), 0.28, z, s * Math.PI / 2, 0.64, 0.46, 0.4);
  m.colBox(0, 0.55, 0, M.w + 1.0, 1.1, M.d + 1.0, { col: "stone" });
  // front and rear ramps (drivable) with visual steps
  for (const f of [1]) {
    const zb = f * (hd + 0.5), za = f * (hd + 7.5);
    m.colHull([[-4.3, -0.3, za], [4.3, -0.3, za], [-4.3, -0.3, zb], [4.3, -0.3, zb], [-4.3, F + 0.06, zb], [4.3, F + 0.06, zb], [-4.3, 0.08, za], [4.3, 0.08, za]]);
    for (let k = 0; k < 7; k++) { const hk = F * (1 - (k + 0.5) / 7); m.boxb(0, -0.4, f * (hd + 0.5 + k + 0.5), 8.6, hk + 0.4, 1.02, k % 2 ? C.stone : 0x8a7d68, { moss: 0.35, bev: 0.05 }); }
    for (const sd of [-1, 1]) {
      m.boxb(sd * 4.75, -0.4, f * (hd + 4.0), 0.9, 1.5, 8.2, P.graniteD, { moss: 0.5, col: "stone", ry: 0 });
      // curled balustrade (hastihasta) capping the side walls, with a mask at the foot
      m.tube([[sd * 4.75, 1.22, f * (hd + 0.6)], [sd * 4.75, 1.24, f * (hd + 4)], [sd * 4.75, 1.18, f * (hd + 7.3)], [sd * 4.75, 0.8, f * (hd + 8.0)], [sd * 4.75, 0.45, f * (hd + 7.7)]], 0.3, 0.22, 7, P.graniteL, { moss: 0.3, steps: 22 });
      sm.add("vyala", sd * 4.75, 0.05, f * (hd + 8.12), 0, 1.0, 1.1, 0.8);
    }
  }
  // pillars (some broken), beams, roof slabs
  const xs = [-10.6, -7.4, -4.2, 4.2, 7.4, 10.6], zs = [-5.6, -1.9, 1.9, 5.6], broken = { "10.6,-5.6": 1.9, "7.4,-5.6": 3.1, "-10.6,-1.9": 2.4 };
  for (const x of xs) for (const z of zs) {
    const cut = broken[x + "," + z];
    m.boxb(x, F, z, 1.15, 0.3, 1.15, P.graniteD, { moss: 0.3, bev: 0.06 });
    if (cut) carvePillar(new Pen(m, x, F + 0.3, z, 0, 1, 1, 1, { moss: 0.3, aob: 0.14 }), P.granite, { cut });
    else {
      sm.add("pillar", x, F + 0.3, z, 0, 1, 1, 1, Math.abs(x + z) % 3 < 1 ? 1 : 0);
      if (z === 5.6 && LV) sm.add("yali", x, F + 1.85, z + 0.4, 0, 1.7, 2.1, 1.6);
    }
    m.colCyl(x, F, z, 0.55, cut ? cut + 0.3 : 5.2, { col: "stone" });
  }
  // fallen shafts
  m.cyl(8.2, F + 0.52, -3.4, 0.48, 0.5, 2.6, 16, P.granite, { rz: Math.PI / 2, ry: 0.5, moss: 0.5, col: "stone" });
  m.cyl(11.2, F + 0.42, -2.0, 0.42, 0.42, 1.2, 16, P.granite, { rz: 0.2, rx: 1.45, ry: 0.8, moss: 0.5, col: "stone" });
  const yb = F + 5.2;
  for (const z of zs) m.boxb(0, yb, z, M.w - 0.4, 0.55, 1.3, P.granite, { moss: 0.3, mason: [1.6, 0.55], seg: 4 });
  for (const x of xs) m.boxb(x, yb + 0.55, 0, 0.9, 0.5, M.d - 0.6, P.graniteL, { moss: 0.3 });
  q.ring(0, yb, 0, M.w - 0.4, 12.5, [[0.02, 0], [0.14, 0.05], [0.14, 0.13], [0.04, 0.17], [0.1, 0.28], [0.1, 0.42], [0.18, 0.46], [0.18, 0.55], [0, 0.55]], P.graniteL);
  if (LV) for (let x = -hw + 0.6; x <= hw - 0.5; x += 1.05) { sm.add("vyala", x, yb + 0.14, 6.36, 0, 0.3, 0.28, 0.4); sm.add("vyala", x, yb + 0.14, -6.36, Math.PI, 0.3, 0.28, 0.4); }
  const nx = 5, nz = 3, sw = (M.w - 0.4) / nx, sd = (M.d - 0.4) / nz, gone = new Set(["3,0", "4,0", "4,1"]);
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const px = -hw + 0.2 + (i + 0.5) * sw, pz = -hd + 0.2 + (j + 0.5) * sd;
    if (gone.has(i + "," + j)) { if (i === 4 && j === 0) m.boxb(px - 2.5, F, pz + 1.5, sw * 0.8, 0.5, sd * 0.7, 0x7a6e5e, { ry: 0.4, rx: 0.09, moss: 0.6, col: "stone" }); continue; }
    m.boxb(px, yb + 1.05, pz, sw - 0.12, 0.5, sd - 0.12, P.granite, { moss: 0.5, mason: [1.8, 0.9], seg: 4 });
  }
  // coffered bays between the beams (none under the fallen slabs): narrow ones between pillars, three across the aisle
  const fallen = (x, z) => gone.has(Math.floor((x + hw - 0.2) / sw) + "," + Math.floor((z + hd - 0.2) / sd));
  const BX = [[-11.93, 1.6], [-9, 2.24], [-5.8, 2.24], [-2.5, 2.46], [0, 2.46], [2.5, 2.46], [5.8, 2.24], [9, 2.24], [11.93, 1.6]];
  const BZ = [[-7.02, 1.5], [-3.75, 2.36], [0, 2.46], [3.75, 2.36], [7.02, 1.5]];
  BX.forEach(([x, w], i) => BZ.forEach(([z, d], j) => {
    if (![[-1, -1], [1, -1], [-1, 1], [1, 1]].some(([a, b]) => fallen(x + a * w / 2, z + b * d / 2))) coffer(q, sm, x, yb + 1.05, z, w, d, i + j);
  }));
  // painted beams: borders and a run of lozenges on each soffit, a band of colour along both sides
  if (LV) zs.forEach((z, j) => {
    const o = { bev: 0, moss: 0, wet: 0.05, aob: 0 }, band = j % 2 ? P.green : P.red;
    for (const s of [-1, 1]) { m.boxb(0, yb - 0.03, z + s * 0.5, M.w - 0.7, 0.04, 0.16, band, o); m.boxb(0, yb + 0.2, z + s * 0.655, M.w - 0.7, 0.14, 0.03, band, o); m.boxb(0, yb + 0.37, z + s * 0.655, M.w - 0.7, 0.04, 0.03, P.ochre, o); }
    for (let x = -hw + 0.8; x <= hw - 0.8; x += LV > 1 ? 0.8 : 1.6) m.boxb(x, yb - 0.04, z, 0.3, 0.05, 0.3, P.ochre, Object.assign({ ry: Math.PI / 4 }, o));
  });
  m.colBox(0, yb + 0.9, 0, M.w, 1.7, M.d, { col: "stone" });
  // eave, parapet of shrines, central storeyed roof with kalashas
  const yc = yb + 1.55;
  m.boxb(0, yc, 0, M.w - 0.3, 1.2, M.d - 0.3, P.roof, { moss: 0.5, bev: 0.06 });
  q.ring(0, yc - 0.45, 0, M.w - 0.2, M.d - 0.2, entablature(0.6, 0.95), P.lime, { o: { moss: 0.42 } });
  for (const f of [1, -1]) {
    for (let x = -hw + 0.7; x <= hw - 0.6; x += LV > 1 ? 1.3 : 2.4) sm.add("kudu", x, yc - 0.18, f * (hd + 0.42), f > 0 ? 0 : Math.PI, 0.55, 0.5, 1);
    if (LV > 1) for (let x = -hw + 0.4; x <= hw - 0.3; x += 1.05) sm.add("vyala", x, yc - 0.4, f * (hd + 0.02), f > 0 ? 0 : Math.PI, 0.22, 0.18, 0.4);
    const ry = f > 0 ? 0 : Math.PI, z = f * (hd - 0.5);
    for (const s of [-1, 1]) {
      sm.add("kuta", s * (hw - 0.8), yc + 0.45, z, ry, 1.35);
      sm.add("panjara", s * 10.3, yc + 0.45, z, ry, 1.2); sm.add("shala", s * 7.8, yc + 0.45, z, ry, 2.1, 1.15, 1.1); sm.add("panjara", s * 5.3, yc + 0.45, z, ry, 1.2); sm.add("kutaR", s * 3.3, yc + 0.45, z, ry, 1.15);
    }
    sm.add("shalaG", 0, yc + 0.45, z, ry, 2.8, 1.35, 1.2);
  }
  for (const s of [-1, 1]) {
    for (let z = -hd + 0.7; z <= hd - 0.6; z += LV > 1 ? 1.3 : 2.4) sm.add("kudu", s * (hw + 0.42), yc - 0.18, z, s * Math.PI / 2, 0.55, 0.5, 1);
    for (const [z, key, w] of [[-4.6, "panjara", 1.2], [-1.7, "shala", 2.3], [1.7, "shala", 2.3], [4.6, "panjara", 1.2]]) sm.add(key, s * (hw - 0.6), yc + 0.45, z, s * Math.PI / 2, w, 1.15, 1.1);
  }
  const top = stepRoof(m, 0, yc + 1.2, 0, 15, 9.6, 3, C.verm, 4.4, 2.6);
  { let y = yc + 1.2; for (let i = 0; i < 3; i++) { const W = 15 - i * 4.4, D = 9.6 - i * 2.6; for (const f of [1, -1]) { sm.add("shala", 0, y + 1.05 + 0.4, f * (D / 2 - 0.15), f > 0 ? 0 : Math.PI, Math.min(2.4, W * 0.35), 0.8, 0.8); if (LV) sm.add("kudu", 0, y + 1.15, f * (D / 2 + 0.36), f > 0 ? 0 : Math.PI, 1.5, 0.8, 1.2); } y += 1.83; } }
  for (const dx of [-2.6, 0, 2.6]) gm.lathe(dx, top, 0, [[0, 0], [0.22, 0.02], [0.2, 0.1], [0.4, 0.3], [0.44, 0.55], [0.3, 0.78], [0.14, 0.9], [0.3, 1.0], [0.1, 1.1], [0.18, 1.25], [0.05, 1.4], [0, 1.9]], LV ? 12 : 8, P.gilt, {});
  // rear wall with an opening on the axis, carved niches with images, lamps
  const niche = (x, y, z, wdt, hgt, key) => {
    m.boxb(x, y, z, wdt, hgt, 0.08, NICHE, { aob: 0, bev: 0, moss: 0 });
    m.boxb(x, y - 0.16, z + 0.14, wdt + 0.5, 0.16, 0.36, P.graniteL, { bev: 0 }); m.boxb(x, y + hgt, z + 0.12, wdt + 0.55, 0.16, 0.32, P.graniteL, { bev: 0 });
    for (const s of [-1, 1]) sm.add("pilaster", x + s * (wdt / 2 + 0.1), y, z + 0.1, 0, 0.24, hgt, 0.4);
    sm.add("kudu", x, y + hgt + 0.14, z + 0.08, 0, wdt + 0.35, hgt * 0.24, 1.3);
    sm.figure(key, x, y, z + 0.2, 0, hgt * 0.97, 0.6);
  };
  for (const sx of [-1, 1]) {
    m.boxb(sx * 8.2, F, -hd + 0.5, 9.6, 5.2, 0.9, P.granite, { mason: [1.4, 0.6], moss: 0.4, seg: 4 }); m.colBox(sx * 8.2, F + 2.6, -hd + 0.5, 9.6, 5.2, 0.9, { col: "stone" });
    for (let k = 0; k < 3; k++) {
      const x = sx * (6.4 + 3.0 * k);
      niche(x, F + 1.05, -hd + 0.99, 1.45, 2.7, ["deity", "four", "deity"][k]);
      deepam(m, x, F + 0.9, -hd + 1.35, 0.26); lampW(x, F + 1.6, -hd + 1.6, { intensity: 0.7, distance: 6, glow: 0.45 });
    }
  }
  m.boxb(0, F, -hd + 0.5, 6.8, 5.2, 0.9, P.granite, { mason: [1.4, 0.6], moss: 0.4, seg: 4 }); m.colBox(0, F + 2.6, -hd + 0.5, 6.8, 5.2, 0.9, { col: "stone" });
  niche(0, F + 0.8, -hd + 0.99, 2.5, 3.5, "four");
  for (const s of [-1, 1]) sm.figure("guard", s * 2.5, F, -hd + 1.3, 0, 3.0, 0.6);
  m.boxb(0, F + 0.62, -hd + 1.45, 0.5, 0.22, 0.14, 0xffb347, EM); lampW(0, F + 2.4, -hd + 1.8, { intensity: 1.2, distance: 9, glow: 0.9 });
  // hanging lanterns along the aisle + diya row on the plinth edge
  for (let k = 0; k < 6; k++) { const z = -6 + k * 2.4; lantern(m, 0, yb - 1.31, z, EM); gm.cyl(0, yb - 1.0, z, 0.015, 0.015, 2.0, 4, 0xb8862a, {}); lampW(0, yb - 1.5, z, { intensity: 1.2, distance: 11, glow: 0.9 }); }
  for (let k = 0; k <= 10; k++) { const x = -12 + k * 2.4; deepam(m, x, F + 0.1, hd + 0.35, 0.18); if (k % 2 === 0) lampW(x, F + 0.35, hd + 0.5, { intensity: 0.4, distance: 3.6, glow: 0.38, flicker: 0.8 }); }
  // rubble from the collapsed corner
  for (let k = 0; k < 14; k++) { const sz = 0.5 + rnd() * 0.9; m.boxb(5 + rnd() * 7, F, -8 + rnd() * 5, sz * 1.5, sz, sz * 1.2, 0x756a5a, { ry: rnd() * 6, rx: (rnd() - 0.5) * 0.4, rz: (rnd() - 0.5) * 0.4, moss: 0.6, col: sz > 0.85 ? "stone" : false, bev: 0.08 }); rnd(); rnd(); }
  const hung = []; for (let k = 0; k < 6; k++) hung.push([0, yb - 1.3, -6 + k * 2.4]);
  glow(finish(env, m, carveMaterial(env), { name: "mandapa" }), m, [{ x: [-hw + 0.25, hw - 0.25], y: [yb - 0.12, yb + 1.1], z: [-hd + 0.25, hd - 0.25], k: 0.28, lamps: hung }]); finish(env, gm, env.mats.gold, { name: "mandapa-gold", receive: false });
  sm.commit(env, "mandapa", { x: M.x, y: y0, z: M.z }, carveMaterial(env));
  env.keepOut.push({ x: M.x, z: M.z, r: 9 }, { x: M.x - 9.5, z: M.z, r: 9 }, { x: M.x + 9.5, z: M.z, r: 9 }, { x: M.x, z: M.z + 11, r: 5 }, { x: M.x, z: M.z - 11, r: 5 });
}

// Nagara temple: platform, sanctum, curvilinear tower, porch. cfg {x,z,s,platform,seed}
export function buildShikhara(env, cfg) {
  const { H, noise } = env, s = cfg.s || 1, m = new Mesher({ ground: H, noise, seed: cfg.seed || 311, def: { moss: 0.3, bev: 0.08 * s } }), gm = new Mesher({ ground: H, noise, seed: 312, def: { moss: 0, bev: 0.03, aob: 0.1, gao: 0, dirt: 0, wet: 0.1 } });
  const y0 = cfg.y == null ? H(cfg.x, cfg.z) : cfg.y, zc = -3 * s, name = cfg.name || "shikhara";
  setLevel(env.level);
  const LV = detail(), sm = new Stamps(), q = pen(m, { moss: 0.3, aob: 0.14 });
  lean(m);
  m.place(cfg.x, y0, cfg.z, cfg.yaw || 0); gm.place(cfg.x, y0, cfg.z, cfg.yaw || 0);
  const lampW = (lx, ly, lz, o) => { const w = m.toWorld(lx, ly, lz, new THREE.Vector3()); env.lamp(w.x, w.y, w.z, Object.assign({ color: 0xffb347, intensity: 1.2, distance: 9, glow: 0.8, flicker: 0.3 }, o)); };
  const stoneCol = cfg.stone || 0xa08c6c, small = s < 0.8;
  if (cfg.platform) {   // retaining walls + coping around the platform, stairs on the south side
    const px = 15, pz = 12, ps = [[0, -pz, 2 * px + 1.2, 1.2], [0, pz, 2 * px + 1.2, 1.2]];
    for (const [x, z, w, d] of ps) { if (z > 0) { for (const sx of [-1, 1]) { m.boxb(sx * (px / 2 + 3.2), -3.5, z, px - 5.5, 3.5, d, P.granite, { mason: [1.4, 0.6], moss: 0.4 }); m.colBox(sx * (px / 2 + 3.2), -1.75, z, px - 5.5, 3.5, d, { col: "stone" }); m.boxb(sx * (px / 2 + 3.2), 0, z, px - 5.2, 0.45, d + 0.5, P.graniteL, { moss: 0.3 }); } } else { m.boxb(0, -3.5, z, w, 3.5, d, P.granite, { mason: [1.4, 0.6], moss: 0.4 }); m.colBox(0, -1.75, z, w, 3.5, d, { col: "stone" }); m.boxb(0, 0, z, w + 0.4, 0.45, d + 0.5, P.graniteL, { moss: 0.3 }); } }
    for (const sx of [-1, 1]) { m.boxb(sx * px, -3.5, 0, 1.2, 3.5, 2 * pz, P.granite, { mason: [1.4, 0.6], moss: 0.4 }); m.colBox(sx * px, -1.75, 0, 1.2, 3.5, 2 * pz, { col: "stone" }); m.boxb(sx * px, 0, 0, 1.6, 0.45, 2 * pz + 0.5, P.graniteL, { moss: 0.3 }); }
    // string course, vyala heads and pilasters on the outer faces
    const ox = px + 0.6, oz = pz + 0.6, course = [[0, -0.75], [0.1, -0.7], [0.26, -0.66], [0.28, -0.52], [0.14, -0.4], [0.08, -0.22], [0, -0.2]];
    q.sweep([[-5.7, oz], [-ox, oz]].reverse(), false, course, P.graniteL);
    q.sweep([[5.7, oz], [ox, oz]], false, course, P.graniteL);
    q.sweep([[ox, oz], [ox, -oz], [-ox, -oz], [-ox, oz]], false, course, P.graniteL);
    for (const f of [1, -1]) for (let k = -6; k <= 6; k++) { const x = k * 2.35; if (f > 0 && Math.abs(x) < 6) continue; sm.add("pilaster", x, -2.0, f * oz, f > 0 ? 0 : Math.PI, 0.4, 1.3, 0.45); }
    for (const f of [1, -1]) for (let k = -4; k <= 4; k++) sm.add("pilaster", f * ox, -2.0, k * 2.6, f * Math.PI / 2, 0.4, 1.3, 0.45);
    if (LV) for (const f of [1, -1]) { for (let x = -ox + 0.6; x < ox - 0.3; x += 1.5) if (f < 0 || Math.abs(x) > 6.2) sm.add("vyala", x, -0.66, f * (oz + 0.14), f > 0 ? 0 : Math.PI, 0.34, 0.3, 0.5); for (let z = -oz + 0.6; z < oz - 0.3; z += 1.5) sm.add("vyala", f * (ox + 0.14), -0.66, z, f * Math.PI / 2, 0.34, 0.3, 0.5); }
    for (let k = 0; k < 10; k++) { const hk = -0.08 - 0.16 * k; m.boxb(0, -3.0, pz + 0.9 * (k + 0.5), 9.6, hk + 3.0, 0.92, k % 2 ? C.stone : 0x8a7d68, { moss: 0.3, bev: 0.05 }); }
    for (const sx of [-1, 1]) m.boxb(sx * 5.2, -3.0, pz + 4.6, 0.9, 3.0, 9.4, P.graniteD, { moss: 0.5, col: "stone" });
    for (const sx of [-1, 1]) { sm.add("nandi", sx * 5.2, 0, pz + 8.3, -Math.PI / 2, 0.8); sm.add("mask", sx * 5.2, -1.5, pz + 9.36, 0, 1.0, 1.3, 0.8); }
    for (let k = -6; k <= 6; k++) { const x = k * 2.3, ex = Math.abs(x) < 5.8; if (!ex) { deepam(m, x, 0.45, pz + 0.1, 0.3); if (k % 2 === 0) lampW(x, 0.8, pz + 0.3, { intensity: 0.4, distance: 3.8, glow: 0.4, flicker: 0.8 }); } }
  }
  // sanctum body: moulded base, wall with pilasters and carved niches, eave
  const B = 12 * s, h1 = 1.6 * s, h2 = 4.6 * s;
  m.boxb(0, -1.0, zc, B + 1.6 * s, 1.0, B + 1.6 * s, P.graniteD, { moss: 0.4 });
  m.boxb(0, 0, zc, B, h1, B, P.graniteD, { moss: 0.3 });
  q.ring(0, 0, zc, B, B, plinth(0.74 * s, h1), P.graniteL, { o: { moss: 0.45 } });
  m.boxb(0, h1, zc, B, h2, B, stoneCol, { mason: [1.3 * s, 0.6 * s], moss: 0.3, seg: 3, bev: 0.08 * s });
  m.colBox(0, (h1 + h2) / 2, zc, B + 1.2 * s, h1 + h2, B + 1.2 * s, { col: "stone" });
  for (const [ux, uz, ry] of [[0, 1, 0], [0, -1, Math.PI], [1, 0, Math.PI / 2], [-1, 0, -Math.PI / 2]]) {
    const face = q.at(ux * (B / 2), 0, zc + uz * (B / 2), ry), local = (u, v) => [ux * (B / 2) + uz * u + ux * v, zc + uz * (B / 2) - ux * u + uz * v];
    const stamp = (key, u, y, v, sx, sy, sz) => { const [x, z] = local(u, v); sm.add(key, x, y, z, ry, sx, sy, sz); };
    const figAt = (key, u, y, v, h) => { const [x, z] = local(u, v); sm.figure(key, x, y, z, ry, h, 0.6); };
    face.box(0, h1 + h2 / 2, 0.14 * s, 3.7 * s, h2, 0.28 * s, stoneCol, { mason: [1.1 * s, 0.5 * s] });
    for (const u of small ? [-5.65, -1.65, 1.65, 5.65] : [-5.65, -4.75, -2.45, -1.65, 1.65, 2.45, 4.75, 5.65]) stamp("pilaster", u * s, h1, (Math.abs(u) < 2 ? 0.36 : 0.08) * s, 0.42 * s, h2 - 0.05 * s, 0.5 * s);
    for (const k of [-1, 0, 1]) {
      if (k === 0 && uz > 0) continue;             // the doorway
      const u = k * 3.6 * s, v = k === 0 ? 0.28 * s : 0, w = k === 0 ? 2.3 * s : 1.7 * s, ht = k === 0 ? 3.0 * s : 2.7 * s;
      face.box(u, h1 + 0.9 * s + ht / 2, v + 0.03, w, ht, 0.06, NICHE, { aob: 0, moss: 0 });
      face.box(u, h1 + 0.82 * s, v + 0.2 * s, w + 0.5 * s, 0.16 * s, 0.45 * s, P.lime);
      face.box(u, h1 + 0.98 * s + ht, v + 0.18 * s, w + 0.55 * s, 0.16 * s, 0.4 * s, P.lime);
      for (const t of [-1, 1]) stamp("pilaster", u + t * (w / 2 + 0.06 * s), h1 + 0.9 * s, v + 0.1 * s, 0.24 * s, ht, 0.4 * s);
      stamp("kudu", u, h1 + 1.1 * s + ht, v + 0.14 * s, w * 1.1, 0.8 * s, 1.5 * s);
      figAt("deity", u, h1 + 0.9 * s, v + 0.22 * s, ht * 0.97);
    }
  }
  const ec = h1 + h2 - 0.05 * s;
  q.ring(0, ec, zc, B, B, entablature(0.7 * s, 1.15 * s), P.lime, { o: { moss: 0.4 } });
  m.boxb(0, h1 + h2, zc, B - 0.05, 1.08 * s, B - 0.05, P.roof, { moss: 0.5 });
  for (const [ux, uz, ry] of [[0, 1, 0], [0, -1, Math.PI], [1, 0, Math.PI / 2], [-1, 0, -Math.PI / 2]]) {
    const n = Math.round(B / (LV > 1 && !small ? 1.3 * s : 2.4 * s));
    for (let k = 0; k < n; k++) { const u = -B / 2 + (k + 0.5) * B / n, v = B / 2 + 0.56 * s; sm.add("kudu", ux * v + uz * u, ec + 0.32 * s, zc + uz * v - ux * u, ry, 0.7 * s, 0.6 * s, s); }
    if (LV > 1 && !small) for (let k = 0; k < 14; k++) { const u = -B / 2 + (k + 0.5) * B / 14, v = B / 2 + 0.14 * s; sm.add("vyala", ux * v + uz * u, ec + 0.04 * s, zc + uz * v - ux * u, ry, 0.34 * s, 0.26 * s, 0.4 * s); }
  }
  // curvilinear tower: every course follows a stepped (pancha-ratha) plan
  const NL = Math.round(32 * Math.min(1, 0.5 + s * 0.5)), dh = 0.62 * s, yb = h1 + h2 + 1.05 * s;
  const rad = (t) => s * (0.3 + 5.0 * Math.pow(1 - Math.pow(t, 1.5), 0.6));
  const SIDE = LV ? [[-1, 1], [-0.7, 1], [-0.7, 0.93], [-0.62, 0.93], [-0.62, 1.05], [-0.3, 1.05], [-0.3, 1.12], [0.3, 1.12], [0.3, 1.05], [0.62, 1.05], [0.62, 0.93], [0.7, 0.93], [0.7, 1]] : [[-1, 1], [-0.4, 1], [-0.4, 1.1], [0.4, 1.1], [0.4, 1]];
  const PLAN = []; for (const [c, sn] of [[1, 0], [0, -1], [-1, 0], [0, 1]]) for (const [x, z] of SIDE) PLAN.push([x * c - z * sn, x * sn + z * c]);
  for (let k = 0; k < NL; k++) {
    const t = k / (NL - 1), a = rad(t), yk = yb + k * dh, col = k % 6 < 3 ? stoneCol : 0xaa9878;
    const shrink = Math.min(a * 0.3, (k < NL - 1 ? a - rad((k + 1) / (NL - 1)) : a * 0.3) * 1.15 + 0.12 * s);
    q.sweep(PLAN.map(([x, z]) => [x * a, zc + z * a]), true, [[0, yk], [0, yk + dh * 0.56], [0.09 * s, yk + dh * 0.62], [0.09 * s, yk + dh * 0.76], [-0.08 * s, yk + dh * 0.8], [-0.08 * s, yk + dh], [-shrink, yk + dh]], col, { o: { moss: 0.22, aob: 0.2, mason: k % 2 ? undefined : [0.7 * s, 0.31 * s] } });
    for (const [ux, uz, ry] of [[0, 1, 0], [0, -1, Math.PI], [1, 0, Math.PI / 2], [-1, 0, -Math.PI / 2]]) {
      if (LV && k % 2 === 0 && k < NL - 2) sm.add("kudu", ux * a * 1.13, yk + dh * 0.12, zc + uz * a * 1.13, ry, a * 0.46, dh * 1.5, s);
      if (LV > 1 && !small && k % 2 === 1 && k < NL - 3) for (const t2 of [-0.46, 0.46]) sm.add("kudu", ux * a * 1.06 + uz * a * t2, yk + dh * 0.15, zc + uz * a * 1.06 - ux * a * t2, ry, a * 0.22, dh * 1.1, 0.8 * s);
    }
    if (k % 4 === 3 && k < NL - 3) for (const sx of [-1, 1]) for (const sz of [-1, 1]) sm.add("amalaka", sx * a * 0.87, yk + dh * 0.45, zc + sz * a * 0.87, 0, a * 0.15, dh * 1.25, a * 0.15);
    if (k % 5 === 2 && k < NL - 4) {
      const fz = zc + a * 1.12 + 0.1 * s;
      m.boxb(0, yk, fz, 0.6 * s, 0.8 * s, 0.12, NICHE, { aob: 0, moss: 0 }); m.boxb(0, yk + 0.1 * s, fz + 0.05 * s, 0.26 * s, 0.34 * s, 0.1, 0xffb347, EM);
      for (const sx of [-1, 1]) m.boxb(sx * 0.4 * s, yk - 0.05 * s, fz + 0.04 * s, 0.16 * s, 0.95 * s, 0.14 * s, P.lime, { bev: 0 });
      sm.add("kudu", 0, yk + 0.82 * s, fz, 0, 1.2 * s, 0.6 * s, s);
      lampW(0, yk + 0.3 * s, zc + a + 0.9 * s, { intensity: 0.9, distance: 7, glow: 0.7 });
    }
  }
  // clustered spirelets (urushringa) on the faces and corners, and the great gable (sukanasa) over the porch
  for (const [ux, uz, ry] of [[0, 1, 0], [0, -1, Math.PI], [1, 0, Math.PI / 2], [-1, 0, -Math.PI / 2]]) {
    if (uz <= 0) sm.add("spirelet", ux * 5.05 * s, yb - 0.1 * s, zc + uz * 5.05 * s, ry, 3.0 * s, 6.4 * s, 3.0 * s);
    sm.add("spirelet", ux * 4.85 * s, yb + 5.4 * s, zc + uz * 4.85 * s, ry, 2.1 * s, 4.4 * s, 2.1 * s);
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { sm.add("spirelet", sx * 4.9 * s, yb - 0.1 * s, zc + sz * 4.9 * s, 0, 2.3 * s, 4.0 * s, 2.3 * s); sm.add("spirelet", sx * 3.3 * s, yb - 0.1 * s, zc + sz * 5.5 * s, 0, 1.3 * s, 2.3 * s, 1.3 * s); }
  sm.add("kudu", 0, yb + 3.9 * s, zc + rad(6 / (NL - 1)) * 1.14, 0, 4.4 * s, 3.6 * s, 3 * s);
  sm.figure("deity", 0, yb + 4.45 * s, zc + rad(6 / (NL - 1)) * 1.14 + 0.36 * s, 0, 2.0 * s, 0.5);
  sm.add("vyala", 0, yb + 7.0 * s, zc + rad(10 / (NL - 1)) * 1.15, 0, 1.7 * s, 1.5 * s, s);
  const ytop = yb + NL * dh, aTop = s * 0.55;
  m.lathe(0, ytop - 0.1 * s, zc, [[0, 0], [aTop * 2.0, 0], [aTop * 2.0, 0.3 * s], [0, 0.3 * s]], 16, P.lime, { moss: 0.3 });
  sm.add("amalaka", 0, ytop + 0.18 * s, zc, 0, aTop * 3.6, 1.35 * s, aTop * 3.6);
  gm.lathe(0, ytop + 0.9 * s, zc, [[0, 0], [0.34 * s, 0.02], [0.3 * s, 0.14 * s], [0.6 * s, 0.4 * s], [0.66 * s, 0.68 * s], [0.45 * s, 0.98 * s], [0.22 * s, 1.14 * s], [0.44 * s, 1.3 * s], [0.14 * s, 1.45 * s], [0.26 * s, 1.68 * s], [0.08 * s, 1.85 * s], [0.07 * s, 2.5 * s], [0, 2.9 * s]], LV ? 14 : 8, P.gilt, {});
  gm.cyl(0, ytop + 2.9 * s, zc, 0.025, 0.025, 1.6 * s, 4, 0xb8862a, {}); gm.quad([0, ytop + 4.4 * s, zc], [1.5 * s, ytop + 4.25 * s, zc], [1.5 * s, ytop + 3.85 * s, zc], [0, ytop + 3.7 * s, zc], 0xc9601c, { double: true });
  m.colBox(0, yb + 4.0 * s, zc, 9.4 * s, 8.0 * s, 9.4 * s, { col: "stone" }); m.colBox(0, yb + 12.5 * s, zc, 5.6 * s, 9.0 * s, 5.6 * s, { col: "stone" });
  lampW(0, ytop + 1.5 * s, zc + 2 * s, { intensity: 1.8, distance: 14, glow: 1.4, flicker: 0.2, color: 0xffc860 });
  // porch (mukhamandapa) with pillars, storeyed roof, carved doorway
  const pz = 6.4 * s, pw = 8.4 * s, pd = 6.2 * s;
  m.boxb(0, -0.6, pz, pw + 1.2 * s, 1.5, pd + 1.2 * s, P.graniteD, { moss: 0.4 }); m.boxb(0, 0.0, pz, pw + 0.6 * s, 0.9 * s, pd + 0.6 * s, P.granite, { moss: 0.3, mason: [1.4, 0.5] });
  q.ring(0, 0, pz, pw + 0.6 * s, pd + 0.6 * s, plinth(0.34 * s, 0.9 * s), P.graniteL, { o: { moss: 0.45 } });
  m.colBox(0, 0.4 * s, pz, pw + 0.6 * s, 0.9 * s, pd + 0.6 * s, { col: "stone" });
  for (const sx of [-1, 1]) for (const k of [0, 1]) {
    const px = sx * pw * 0.36, ppz = pz - pd * 0.3 + k * pd * 0.6, rs = 0.62 * s;
    m.boxb(px, 0.9 * s, ppz, 1.15 * rs, 0.3, 1.15 * rs, P.graniteD, { moss: 0.3, bev: 0.05 });
    sm.add("pillar", px, 0.9 * s + 0.3, ppz, 0, rs, (4.58 * rs + 0.32) / 4.9, rs);
    m.colCyl(px, 0.9 * s, ppz, 0.4 * s, 3.4 * s, { col: "stone" });
  }
  const py = 0.9 * s + 0.3 + 4.58 * 0.62 * s + 0.32 + 0.1;
  m.boxb(0, py - 0.1, pz, pw + 0.3 * s, 0.6 * s + 0.1, pd + 0.3 * s, P.granite, { moss: 0.3, mason: [1.4, 0.5] });
  q.ring(0, py - 0.08, pz, pw + 0.3 * s, pd + 0.3 * s, entablature(0.45 * s, 0.68 * s + 0.08), P.lime);
  if (LV) {   // beams from capital to capital, painted, and two coffered bays between them
    const bh = 0.3 * s, ux = pw * 0.36, uz = pd * 0.3, o = { bev: 0, moss: 0, wet: 0.05 };
    for (const t of [-1, 1]) {
      m.boxb(t * ux, py - 0.1 - bh, pz, 0.6 * s, bh, pd + 0.1 * s, P.graniteL, o); m.boxb(0, py - 0.1 - bh, pz + t * uz, pw + 0.1 * s, bh, 0.6 * s, P.graniteL, o);
      for (const r of [-1, 1]) m.boxb(0, py - 0.13 - bh, pz + t * uz + r * 0.21 * s, pw, 0.04, 0.09 * s, P.red, o);
      coffer(q, sm, t * (ux - 0.3 * s) / 2, py - 0.1, pz, ux - 0.34 * s, 2 * uz - 0.64 * s, t + 1);
    }
  }
  for (let x = -pw / 2 + 0.4 * s; x <= pw / 2; x += 1.25 * s) sm.add("kudu", x, py + 0.12 * s, pz + pd / 2 + 0.52 * s, 0, 0.62 * s, 0.52 * s, s);
  const rt = stepRoof(m, 0, py + 0.6 * s, pz, pw + 0.6 * s, pd + 0.6 * s, 3, cfg.roof || C.verm, 2.0 * s, 1.6 * s, 0.7 * s);
  sm.add("kuta", 0, rt - 0.1, pz, 0, 2.6 * s, 1.3 * s, 1.6 * s);
  sm.add("kudu", 0, py + 0.75 * s, pz + pd / 2 + 0.5 * s, 0, 2.3 * s, 1.5 * s, 1.6 * s);
  if (LV) sm.figure("seated", 0, py + 0.93 * s, pz + pd / 2 + 0.72 * s, 0, 1.0 * s, 0.6);
  // the sanctum doorway: receding jambs, lintel image, lamp-lit cell, guardians
  const zd = zc + B / 2 + 0.3 * s;
  m.boxb(0, h1, zd, 2.4 * s, 3.4 * s, 0.12, 0x0e0b08, { aob: 0, moss: 0 }); m.boxb(0, h1 + 0.4 * s, zd + 0.09, 1.4 * s, 2.4 * s, 0.05, 0xffa640, { emit: 2.0, jit: 0.25, aob: 0, gao: 0, dirt: 0, vari: 0.4, bev: 0, wet: 0 });
  sm.figure("deity", 0, h1 + 0.4 * s, zd + 0.2 * s, 0, 2.2 * s, 0.6, 3);
  [[1.3, 0.34, P.graniteL], [1.6, 0.26, P.sand], [1.9, 0.18, P.graniteL]].forEach(([x, d, c], i) => {
    for (const sx of [-1, 1]) m.boxb(sx * x * s, h1 - 0.4 * s, zd + d * s / 2 - 0.04, 0.28 * s, 4.0 * s + i * 0.22 * s, d * s + 0.08, c, { bev: 0 });
    m.boxb(0, h1 + 3.4 * s + i * 0.22 * s, zd + d * s / 2 - 0.04, x * 2 * s + 0.28 * s, 0.22 * s, d * s + 0.08, c, { bev: 0 });
  });
  sm.figure("deity", 0, h1 + 4.06 * s, zd + 0.34 * s, 0, 0.9 * s, 0.6);
  for (const sx of [-1, 1]) { sm.figure("guard", sx * 2.75 * s, 0.9 * s, zd + 0.34 * s, 0, 3.5 * s, 0.62); sm.add("vyala", sx * 0.8 * s, h1 + 4.06 * s, zd + 0.3 * s, 0, 0.6 * s); }
  lampW(0, h1 + 1.6 * s, zc + B / 2 + 1.2 * s, { intensity: 1.6, distance: 10, glow: 1.0, flicker: 0.5 });
  for (const sx of [-1, 1]) for (const f of [-1, 1]) { const w = m.toWorld(sx * pw * 0.36, 0.9 * s + 2.2 * s, pz + f * pd * 0.36, new THREE.Vector3()); env.lamp(w.x, w.y, w.z, { color: 0xffb347, intensity: 1.0, distance: 8, glow: 0.7, flicker: 0.4 }); }
  glow(finish(env, m, carveMaterial(env), { name }), m, [{ x: [-pw / 2 - 0.16 * s, pw / 2 + 0.16 * s], y: [py - 0.75 * s, py - 0.06], z: [pz - pd / 2 - 0.16 * s, pz + pd / 2 + 0.16 * s], k: 0.27, lamps: [[-pw * 0.3, py - 1.2 * s, pz], [pw * 0.3, py - 1.2 * s, pz]] }]);
  finish(env, gm, env.mats.gold, { name: name + "-gold", receive: false });
  sm.commit(env, name, { x: cfg.x, y: y0, z: cfg.z, yaw: cfg.yaw || 0 }, carveMaterial(env));
  env.keepOut.push({ x: cfg.x, z: cfg.z, r: cfg.platform ? 21 : 9 * s });
}

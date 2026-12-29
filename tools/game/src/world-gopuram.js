// The hero landmark: a towering nine-tier Dravidian gopuram gateway with a drivable passage. Granite base (adhishthana mouldings,
// elephant frieze, two storeys of niches, carved doorframe), nine stucco talas (pilasters, niches, door bay, curved eaves with kudu
// arches, a parapet of miniature shrines), a wagon-vault crown with seven gold kalashas; plus the ruined compound walls.
import * as THREE from "three";
import { Mesher, finish, wallRun, lerp, TAU } from "./world-util.js";
import { L } from "./world-layout.js";
import { P, Pen, pen, Stamps, setLevel, detail, carveFigure, carveShrine, horseshoe, kapota, stream, lean, coffer, lantern, glow } from "./world-carve.js";
import { carveMaterial } from "./world-carve-mat.js";

export const C = { stone: 0x85796a, stoneD: 0x5a5146, stoneL: 0xa49680, verm: 0xc2432a, ochre: 0xd09a38, saff: 0xe27826, cream: 0xe2d6b4, teal: 0x3d8a82, dark: 0x16120e, gold: 0xe0aa2a, leaf: 0x2d4a24, wood: 0x4a3626 };
export const NICHE = 0x382b20;
const LAMP = { color: 0xffa640, intensity: 1.2, distance: 8, flicker: 0.3, glow: 0.8 };
const EM = { emit: 3.4, jit: 0, aob: 0, gao: 0, dirt: 0, vari: 0, bev: 0, wet: 0, moss: 0 };
// pigments faded by many monsoons, for the other modules' figures and shrines
const fade = (c) => (c === C.verm ? P.red : c === C.ochre ? P.ochre : c === C.saff ? P.terra : c === C.cream ? P.lime : c === C.teal ? P.green : c);

// clay deepam: a shallow bowl with a teardrop flame
export function deepam(m, x, y, z, w = 0.22) {
  m.cyl(x, y, z, w * 0.55, w * 0.3, w * 0.3, 6, 0x6a3a1c, { bev: 0, moss: 0 });
  m.cyl(x, y + w * 0.3, z, w * 0.02, w * 0.17, w * 0.55, 5, 0xffb347, Object.assign({ noBot: true }, EM));
}
// small carved deity on a lotus pedestal, about 1.45*s tall (faces +z, rotated by o.ry)
export function figure(m, x, y, z, s, c, o = {}) {
  const q = new Pen(m, x, y, z, o.ry || 0, s, s, s * 0.85, { aob: 0.1, moss: 0.08, wet: 0.3 });
  const kind = c === C.ochre ? "four" : c === C.teal ? "devi" : "deity";
  carveFigure(q, kind, { cloth: fade(c), skin: o.skin || P.skin, crown: o.crown, halo: o.halo });
}
// miniature shrine (kuta): niche with image, pilasters, eave, domed roof + finial. (x,y,z) = centre of its base
export function kuta(m, x, y, z, w, h, c, o = {}) {
  const ry = o.ry || 0, sx = w / 0.72, q = new Pen(m, x, y, z, ry, sx, (h + w * 0.7) / 1.15, w * 0.9 / 0.58, { moss: 0.2, aob: 0.12 });
  carveShrine(q, "kuta", fade(c) === P.lime ? P.lime : P.sand, o.roof || (c === C.cream ? P.roof : fade(c)));
  if (o.door !== false && o.lamp) { const cs = Math.cos(ry), sn = Math.sin(ry), d = w * 0.46; m.boxb(x + sn * d, y + h * 0.16, z + cs * d, w * 0.14, w * 0.12, 0.05, 0xffb347, Object.assign({ ry }, EM)); }
}

const FRIEZE_BASE = [[0.85, -0.3], [0.85, 0.05], [0.7, 0.07], [0.7, 0.2], [0.26, 0.22], [0.26, 0.82], [0.66, 0.84], [0.66, 0.94], [0.5, 0.98], [0.73, 1.05], [0.77, 1.13], [0.71, 1.22], [0.5, 1.27], [0.18, 1.29], [0.18, 1.42], [0.46, 1.43], [0.46, 1.52], [0.28, 1.53], [0.28, 1.6], [0, 1.6]];
// architrave + dentil band + drooping eave + upper band, total height h, eave projection w
export const entablature = (w, h) => [[0.1, 0], [0.1, h * 0.14], [0.2, h * 0.16], [0.2, h * 0.23], ...kapota(w, h * 0.45).slice(0, -1).map(([p, y]) => [p, y + h * 0.23]), [w * 0.34, h * 0.7], [w * 0.34, h * 0.78], [w * 0.45, h * 0.8], [w * 0.45, h], [0, h]];

export function buildGopuram(env) {
  const { H, noise } = env, g = L.gopuram, m = new Mesher({ ground: H, noise, seed: 101, def: { moss: 0.3, bev: 0.1 } });
  const gm = new Mesher({ ground: H, noise, seed: 102, def: { moss: 0, bev: 0.04, aob: 0.1, gao: 0, dirt: 0, wet: 0.1 } });
  const y0 = H(g.x, g.z), rnd = m.rnd;
  setLevel(env.level);
  const LV = detail(), sm = new Stamps(), q = pen(m, { moss: 0.34, aob: 0.14 });
  lean(m);
  m.place(g.x, y0, g.z, 0); gm.place(g.x, y0, g.z, 0);
  const lampW = (lx, ly, lz, o) => { const w = m.toWorld(lx, ly, lz, new THREE.Vector3()); env.lamp(w.x, w.y, w.z, Object.assign({}, LAMP, o)); };
  const box = (x, y, z, w, h, d, c, o) => m.boxb(x, y, z, w, h, d, c, Object.assign({ bev: 0, moss: 0.2 }, o));
  const diya = (x, y, z, w = 0.22) => deepam(m, x, y, z, w);
  const face = (f) => (f > 0 ? 0 : Math.PI);
  // a row of repeated carvings along x on a front or back face
  const row = (key, x0, x1, step, y, z, f, w, h, d = w) => { const n = Math.max(1, Math.round((x1 - x0) / step)); for (let k = 0; k < n; k++) sm.add(key, x0 + (k + 0.5) * (x1 - x0) / n, y, f * z, face(f), w, h, d); };
  const sideRow = (key, z0, z1, step, y, x, sd, w, h, d = w) => { const n = Math.max(1, Math.round((z1 - z0) / step)); for (let k = 0; k < n; k++) sm.add(key, sd * x, y, z0 + (k + 0.5) * (z1 - z0) / n, sd * Math.PI / 2, w, h, d); };

  // ---------- granite base: plinth with elephant frieze ----------
  for (const sd of [-1, 1]) {
    const cx = sd * 11.35;
    box(cx, -2.5, 0, 15.7, 4.1, 16, P.graniteD, { moss: 0.5 });
    const path = sd < 0 ? [[-3.5, -8], [-19.2, -8], [-19.2, 8], [-3.5, 8]] : [[3.5, 8], [19.2, 8], [19.2, -8], [3.5, -8]];
    q.sweep(path, false, FRIEZE_BASE, P.granite, { o: { moss: 0.45 } });
    if (LV) {
      for (const f of [1, -1]) row("elephant", cx - 7.6, cx + 7.6, LV > 1 ? 0.98 : 1.2, 0.22, 8.38, f, 0.66, 0.6, 0.6);
      sideRow("elephant", -7.9, 7.9, LV > 1 ? 0.98 : 1.2, 0.22, 19.58, sd, 0.66, 0.6, 0.6);
    }
    m.boxb(cx, 1.6, 0, 15.7, 7.6, 16, P.granite, { mason: [1.4, 0.62], moss: 0.34, seg: 4 });
    m.colBox(cx, 4.6, 0, 15.7, 9.2, 16, { col: "stone" });

    // storey cornice with vyala masks and kudu arches, then the upper storey's mouldings
    q.sweep(path, false, entablature(0.72, 0.9).map(([p, y]) => [p, y + 5.6]), P.graniteL, { o: { moss: 0.42 } });
    q.sweep(path, false, [[0.14, 6.5], [0.14, 6.58], [0.06, 6.6], [0.16, 6.68], [0.04, 6.74], [0, 6.74]], P.graniteL);
    for (const f of [1, -1]) {
      row("kudu", cx - 7.7, cx + 7.7, LV > 1 ? 1.8 : 2.6, 5.9, 8.66, f, 0.62, 0.55, 1);
      if (LV > 1) row("vyala", cx - 7.7, cx + 7.7, 0.98, 5.72, 8.2, f, 0.24, 0.2, 0.5);
    }
    sideRow("kudu", -7.6, 7.6, LV > 1 ? 1.8 : 2.6, 5.9, 19.86, sd, 0.62, 0.55, 1);

    // two storeys of pilasters and niches, 5 bays a face
    for (const f of [1, -1]) {
      const bw = 15.7 / 5, x0 = cx - 15.7 / 2, ry = face(f);
      for (let k = 0; k <= 5; k++) {
        if ((sd < 0 && k === 5) || (sd > 0 && k === 0)) continue;           // the doorframe stands here
        const x = x0 + k * bw + (k === 0 ? 0.24 : k === 5 ? -0.24 : 0);
        sm.add("pilaster", x, 1.6, f * 8.1, ry, 0.6, 4.0, 0.62); sm.add("pilaster", x, 6.5, f * 8.08, ry, 0.45, 2.15, 0.48);
      }
      for (let k = 0; k < 5; k++) {
        const xc = x0 + (k + 0.5) * bw, byDoor = (sd < 0 && k === 4) || (sd > 0 && k === 0);
        if (k % 2 === 0) {
          box(xc, 2.0, f * 8.04, 1.6, 2.85, 0.08, NICHE, { aob: 0, wet: 0.15, moss: 0 });
          box(xc, 1.82, f * 8.22, 2.1, 0.2, 0.46, P.graniteL); box(xc, 4.85, f * 8.2, 2.15, 0.18, 0.42, P.graniteL);
          for (const s of [-1, 1]) sm.add("pilaster", xc + s * 0.92, 2.02, f * 8.16, ry, 0.24, 2.84, 0.4);
          sm.add("kudu", xc, 5.0, f * 8.12, ry, 1.75, 0.66, 1.6);
          sm.figure(byDoor ? "guard" : k === 2 ? "four" : "deity", xc, 2.02, f * 8.24, ry, byDoor ? 2.8 : 2.65, 0.6);
        } else {                                                            // kumbha-panjara: pot pilaster under a little gable
          sm.add("pilaster", xc, 1.6, f * 8.08, ry, 0.72, 3.1, 0.55); sm.add("panjara", xc, 4.62, f * 8.14, ry, 1.6, 0.82, 0.75);
          for (const s of [-1, 1]) { box(xc + s * 0.92, 2.26, f * 8.16, 0.62, 0.16, 0.34, P.graniteL); if (LV) sm.figure(s * f < 0 ? "devi" : "deity", xc + s * 0.92, 2.42, f * 8.16, ry, 1.5, 0.6); }
        }
        diya(xc, 2.02, f * 8.44, 0.28); lampW(xc, 2.7, f * 8.6, { intensity: 0.8, distance: 6, glow: 0.45 });
        // upper storey
        if (k % 2 === 0) {
          box(xc, 6.74, f * 8.03, 1.2, 1.55, 0.06, NICHE, { aob: 0, moss: 0 }); box(xc, 8.3, f * 8.14, 1.6, 0.14, 0.3, P.graniteL);
          for (const s of [-1, 1]) box(xc + s * 0.68, 6.74, f * 8.1, 0.14, 1.56, 0.22, P.graniteL);
          sm.figure(k === 2 ? "seated" : "four", xc, 6.72, f * 8.18, ry, 1.55, 0.55);
          if (LV) sm.add("kudu", xc, 8.42, f * 8.14, ry, 1.1, 0.36, 1);
        } else sm.add("shala", xc, 6.72, f * 8.14, ry, 1.6, 1.45, 0.75);
      }
    }
    // outer end walls
    for (let k = 0; k <= 5; k++) { const z = -7.76 + k * 3.104; sm.add("pilaster", sd * 19.28, 1.6, z, sd * Math.PI / 2, 0.6, 4.0, 0.62); sm.add("pilaster", sd * 19.26, 6.5, z, sd * Math.PI / 2, 0.45, 2.15, 0.48); }
    for (let k = 0; k < 5; k++) {
      const z = -6.2 + k * 3.1;
      box(sd * 19.23, 2.0, z, 0.08, 2.85, 1.6, NICHE, { aob: 0, moss: 0 }); box(sd * 19.36, 4.85, z, 0.36, 0.18, 2.1, P.graniteL);
      sm.figure(k % 2 ? "devi" : "deity", sd * 19.4, 2.02, z, sd * Math.PI / 2, 2.6, 0.55); sm.add("kudu", sd * 19.3, 5.0, z, sd * Math.PI / 2, 1.7, 0.66, 1.4);
      sm.add(k % 2 ? "shala" : "panjara", sd * 19.3, 6.72, z, sd * Math.PI / 2, 1.5, 1.45, 0.75);
    }
  }

  // ---------- the gateway: lintel, stepped doorframe, carved frieze, passage ----------
  m.boxb(0, 7.8, 0, 7.4, 1.4, 16, P.granite, { mason: [1.4, 0.62], moss: 0.3 });
  m.colBox(0, 8.5, 0, 7.4, 1.4, 16, { col: "stone" });
  for (const f of [1, -1]) {
    const ry = face(f);
    for (const sd of [-1, 1]) {         // three receding jamb bands (shakhas)
      box(sd * 3.64, -0.2, f * 8.3, 0.28, 7.7, 0.66, P.graniteL); box(sd * 3.96, -0.2, f * 8.2, 0.36, 7.7, 0.48, P.sand); box(sd * 4.34, -0.2, f * 8.12, 0.4, 7.7, 0.34, P.graniteL);
      for (let k = 0; k < (LV > 1 ? 8 : 0); k++) { box(sd * 3.96, 1.66 + k * 0.72, f * 8.5, 0.4, 0.08, 0.2, P.graniteL); sm.figure("mini", sd * 3.96, 1.74 + k * 0.72, f * 8.5, ry, 0.62, 0.5); }
      for (let k = 0; k < (LV ? 12 : 0); k++) box(sd * 4.34, 1.8 + k * 0.45, f * 8.3, 0.24, 0.24, 0.08, k % 2 ? P.sand : P.graniteL, { rz: Math.PI / 4 });
    }
    box(0, 7.3, f * 8.3, 9.4, 0.22, 0.66, P.graniteL); box(0, 7.52, f * 8.2, 9.2, 0.28, 0.5, P.sand);
    box(0, 7.8, f * 8.06, 7.4, 0.82, 0.14, P.graniteD);
    for (const sd of [-1, 1]) {
      for (let k = 0; k < 4; k++) sm.add("mask", sd * (1.55 + k * 0.62), 7.86, f * 8.2, ry, 0.56, 0.68, 0.7);
      sm.add("elephant", sd * 0.82, 7.86, f * 8.32, ry - sd * f * 0.5, 0.7, 0.66, 0.6);
    }
    sm.figure("seated", 0, 7.72, f * 8.4, ry, 1.12, 0.6);
  }
  for (let z = -6; z <= 6; z += 3) { box(0, 7.3, z, 7.0, 0.5, 0.62, P.wood, { moss: 0.05, wet: 0.1 }); box(0, 7.15, z, 7.0, 0.15, 0.8, 0x5a4230, { moss: 0.05, wet: 0.1 }); }
  // coffered ceiling between the beams, painted beam soffits and corbel brackets where they meet the walls
  [-7.2, -4.5, -1.5, 1.5, 4.5, 7.2].forEach((z, i) => { const d = Math.abs(z) > 7 ? 1.55 : 2.18; for (const k of [-1, 0, 1]) coffer(q, sm, k * 2.3, 7.8, z, 2.26, d, i + k + 1); });
  if (LV) for (let z = -6; z <= 6; z += 3) {
    for (const s of [-1, 1]) {
      box(0, 7.12, z + s * 0.31, 6.9, 0.03, 0.11, P.red, { moss: 0 }); box(0, 7.3, z + s * 0.32, 6.9, 0.08, 0.04, P.ochre, { moss: 0 });
      box(s * 3.22, 6.93, z, 0.56, 0.22, 0.72, P.graniteL); box(s * 3.36, 6.7, z, 0.3, 0.23, 0.58, P.sand);
      q.at(s * 3.04, 6.68, z).loft([[0, 0.012], [0.08, 0.1], [0.17, 0.05], [0.26, 0.11]], 8, P.lime, { top: false });
    }
    for (let k = -4; k <= 4; k++) box(k * 0.68, 7.11, z, 0.24, 0.04, 0.24, k % 2 ? P.lime : P.ochre, { ry: Math.PI / 4, moss: 0 });
  }
  for (const sd of [-1, 1]) {
    const ry = -sd * Math.PI / 2;
    for (const z of [-7.4, -3.7, -1.9, 1.9, 3.7, 7.4]) sm.add("pilaster", sd * 3.55, 0.3, z, ry, 0.5, 6.7, 0.36);
    q.sweep(sd < 0 ? [[-3.5, 8], [-3.5, -8]] : [[3.5, -8], [3.5, 8]], false, [[0.14, -0.1], [0.14, 0.2], [0.06, 0.24], [0.16, 0.34], [0.05, 0.44], [0, 0.44]], P.graniteD);
    q.sweep(sd < 0 ? [[-3.5, 8], [-3.5, -8]] : [[3.5, -8], [3.5, 8]], false, [[0, 6.6], [0.08, 6.64], [0.2, 6.76], [0.2, 6.9], [0.05, 7.0], [0.05, 7.14], [0, 7.14]], P.graniteL);
    for (const z of [-2.8, 2.8]) sm.figure(z * sd > 0 ? "devi" : "guard", sd * 3.46, 1.0, z, ry, 2.3, 0.3);
    for (let z = -5.5; z <= 5.5; z += 5.5) {       // lamp niches inside the passage
      box(sd * 3.44, 1.9, z, 0.12, 1.2, 0.9, NICHE, { aob: 0, moss: 0 }); box(sd * 3.36, 2.15, z, 0.1, 0.22, 0.3, 0xffb347, EM);
      for (const s of [-1, 1]) box(sd * 3.42, 1.85, z + s * 0.54, 0.16, 1.35, 0.16, P.graniteL);
      sm.add("kudu", sd * 3.42, 3.15, z, ry, 1.25, 0.55, 0.8);
      lampW(sd * 3.0, 2.4, z, { intensity: 1.0, distance: 8, glow: 0.7 });
    }
  }
  for (const z of [-3.5, 3.5]) { box(0, 6.2, z, 0.04, 1.6, 0.04, 0x8a6a2a, { moss: 0 }); lantern(m, 0, 6.0, z, EM); lampW(0, 6.0, z, { intensity: 1.5, distance: 11, glow: 1.0, flicker: 0.4 }); }

  // ---------- roof terrace of the base, with its parapet of pavilions ----------
  q.ring(0, 8.65, 0, 38.4, 16, entablature(0.9, 1.0), P.graniteL, { o: { moss: 0.45 } });
  box(0, 9.2, 0, 38.3, 0.43, 15.9, P.graniteD, { moss: 0.5 });
  for (const f of [1, -1]) {
    row("kudu", -19.4, 19.4, LV > 1 ? 1.8 : 2.6, 9.02, 8.85, f, 0.62, 0.55, 1);
    if (LV > 1) row("vyala", -19.3, 19.3, 1.05, 8.82, 8.22, f, 0.24, 0.2, 0.5);
    for (const sd of [-1, 1]) {
      sm.add("kuta", sd * 18.2, 9.65, f * 7.5, face(f), 2.1, 1.55, 1.9);
      sm.add("panjara", sd * 15.9, 9.65, f * 7.55, face(f), 1.9, 1.3, 1.5);
      sm.add("shala", sd * 13.0, 9.65, f * 7.5, face(f), 3.1, 1.5, 1.8);
      sm.add("panjara", sd * 10.1, 9.65, f * 7.55, face(f), 1.9, 1.3, 1.5);
      sm.add("kutaR", sd * 7.9, 9.65, f * 7.5, face(f), 2.0, 1.45, 1.8);
      sm.add("shalaG", sd * 4.6, 9.65, f * 7.5, face(f), 3.3, 1.5, 1.8);
      box(sd * 11.4, 9.65, f * 7.15, 15.0, 0.55, 0.3, P.sand);
    }
  }
  for (const sd of [-1, 1]) {
    sideRow("kudu", -8, 8, LV > 1 ? 1.8 : 2.6, 9.02, 20.05, sd, 0.62, 0.55, 1);
    for (const [z, key, w] of [[-4.6, "panjara", 1.9], [-1.9, "shala", 3.0], [1.9, "shala", 3.0], [4.6, "panjara", 1.9]]) sm.add(key, sd * 18.4, 9.65, z, sd * Math.PI / 2, w, 1.4, 1.7);
  }
  m.boxb(0, 9.6, 0, 33, 0.82, 13.6, P.graniteD, { moss: 0.5, mason: [1.2, 0.4] });
  m.colBox(0, 9.7, 0, 40.2, 1.2, 17.2, { col: "stone" });
  let y = 10.4;

  // ---------- nine tiers ----------
  const N = 9, WALL = [0x8d6c58, 0x8f7a59, 0x7f7263], BAND = [P.red, P.green, P.ochre];
  const tiers = [];
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1), W = lerp(30, 11.6, Math.pow(t, 0.92)), D = lerp(13, 5.0, Math.pow(t, 0.9)), h = lerp(3.8, 2.7, t), bh = h - 0.85, wall = WALL[i % 3];
    tiers.push({ W, D, h, y });
    m.boxb(0, y, 0, W, bh, D, wall, { moss: 0.14, seg: 4, jit: 0.03, bev: 0.08, mason: [0.95, 0.36] });
    m.colBox(0, y + bh / 2, 0, W, bh, D, { col: "stone" });
    q.ring(0, y, 0, W, D, [[0.2, 0], [0.2, 0.08], [0.1, 0.1], [0.22, 0.17], [0.08, 0.23], [0, 0.24]], P.lime);
    let n = Math.max(5, Math.round(W / 2.75)); if (n % 2 === 0) n--;
    const cw = lerp(4.0, 2.5, t), half = (n - 1) / 2, bw = (W - cw) / 2 / half, nh = bh - 0.42;
    for (const f of [1, -1]) {
      const ry = face(f), zf = D / 2;
      for (const sd of [-1, 1]) {
        for (let k = 0; k <= half; k++) sm.add("pilaster", sd * (cw / 2 + k * bw - (k === half ? 0.16 : 0)), y + 0.22, f * (zf + 0.08), ry, 0.32, bh - 0.22, 0.42);
        for (let k = 0; k < half; k++) {
          const xc = sd * (cw / 2 + (k + 0.5) * bw), nw = bw - 0.44;
          if (k % 2 === 0) {       // framed niche with a torana over it
            box(xc, y + 0.3, f * (zf + 0.02), nw * 0.8, nh * 0.84, 0.05, NICHE, { aob: 0, wet: 0.1, moss: 0 });
            box(xc, y + 0.22, f * (zf + 0.14), nw * 1.04, 0.1, 0.32, P.lime);
            for (const s of [-1, 1]) box(xc + s * nw * 0.45, y + 0.3, f * (zf + 0.1), 0.11, nh * 0.83, 0.2, P.lime);
            box(xc, y + 0.3 + nh * 0.83, f * (zf + 0.12), nw * 1.08, 0.1, 0.28, P.lime);
            sm.figure(k % 4 === 0 ? (i % 2 ? "four" : "deity") : "seated", xc, y + 0.31, f * (zf + 0.18), ry, nh * 0.83, 0.6);
            sm.add("kudu", xc, y + 0.4 + nh * 0.83, f * (zf + 0.1), ry, nw * 0.96, Math.min(0.42, nh * 0.2), 1.1);
            diya(xc, y + 0.31, f * (zf + 0.34), 0.17);
            if (!(k === 2 && i % 2)) lampW(xc, y + 0.9, f * (zf + 0.55), { intensity: 1.1, distance: 6, glow: 0.6, flicker: 0.3 });
          } else {                 // a standing attendant on a corbel
            box(xc, y + 0.36, f * (zf + 0.12), nw * 0.82, 0.12, 0.26, P.sand);
            sm.figure((k + i) % 4 === 1 ? "devi" : "guard", xc, y + 0.48, f * (zf + 0.17), ry, nh * 0.82, 0.6);
            sm.add("panjara", xc, y + 0.36 + nh * 0.86, f * (zf + 0.1), ry, nw * 0.8, nh * 0.16, 0.45);
          }
          if (LV > 1 && nw > 1.5 && i < 2) for (const s of [-1, 1]) sm.figure("mini", xc + s * nw * 0.56, y + 0.26, f * (zf + 0.1), ry, nh * 0.44, 0.5);
        }
      }
      // the projecting door bay on the axis
      box(0, y, f * (zf + 0.14), cw * 0.9, bh, 0.34, P.sand, { mason: [0.95, 0.36] });
      box(0, y + 0.22, f * (zf + 0.32), cw * 0.3, bh * 0.66, 0.04, 0x0c0907, { aob: 0, moss: 0, wet: 0.1 });
      for (const s of [-1, 1]) { box(s * cw * 0.17, y + 0.22, f * (zf + 0.36), cw * 0.045, bh * 0.68, 0.12, P.wood, { moss: 0 }); sm.figure("guard", s * cw * 0.3, y + 0.22, f * (zf + 0.42), ry, bh * 0.74, 0.55); sm.add("pilaster", s * cw * 0.43, y + 0.22, f * (zf + 0.34), ry, 0.26, bh - 0.22, 0.34); }
      box(0, y + 0.22 + bh * 0.66, f * (zf + 0.36), cw * 0.46, 0.12, 0.16, P.lime);
      sm.add("mask", 0, y + 0.32 + bh * 0.66, f * (zf + 0.4), ry, cw * 0.2, bh * 0.22, 0.5);
      diya(0, y + 0.22, f * (zf + 0.4), 0.2);
      sm.add("kudu", 0, y + bh + 0.18, f * (zf + 0.68), ry, cw * 0.62, 0.78, 1.8);
    }
    // side faces
    const ns = Math.max(2, Math.round(D / 2.6)), sw = D / ns;
    for (const sd of [-1, 1]) {
      const ry = sd * Math.PI / 2;
      for (let k = 0; k <= ns; k++) sm.add("pilaster", sd * (W / 2 + 0.08), y + 0.22, -D / 2 + k * sw + (k === 0 ? 0.16 : k === ns ? -0.16 : 0), ry, 0.32, bh - 0.22, 0.42);
      for (let k = 0; k < ns; k++) {
        const zc = -D / 2 + (k + 0.5) * sw, nw = sw - 0.44;
        box(sd * (W / 2 + 0.02), y + 0.3, zc, 0.05, nh * 0.84, nw * 0.8, NICHE, { aob: 0, moss: 0 });
        box(sd * (W / 2 + 0.12), y + 0.3 + nh * 0.83, zc, 0.28, 0.1, nw * 1.04, P.lime);
        sm.figure((k + i) % 2 ? "deity" : "four", sd * (W / 2 + 0.17), y + 0.31, zc, ry, nh * 0.83, 0.55);
        sm.add("kudu", sd * (W / 2 + 0.1), y + 0.4 + nh * 0.83, zc, ry, nw * 0.9, Math.min(0.42, nh * 0.2), 1);
        diya(sd * (W / 2 + 0.3), y + 0.31, zc, 0.15);
      }
    }
    // eave: entablature, painted string band, vyala masks and kudus
    box(0, y + bh, 0, W - 0.06, h - bh - 0.02, D - 0.06, P.roof, { moss: 0.5 });
    q.ring(0, y + bh, 0, W, D, entablature(0.58, 0.85), P.lime, { o: { moss: 0.3 } });
    q.ring(0, y + bh, 0, W, D, [[0.215, 0.6], [0.215, 0.66]], BAND[i % 3], { o: { moss: 0.1 } });
    const kstep = LV > 1 ? 1.5 : LV ? 2.0 : 3.0, clear = cw * 0.34;
    for (const f of [1, -1]) for (const sd of [-1, 1]) {
      const n2 = Math.max(1, Math.round((W / 2 - clear) / kstep));
      for (let k = 0; k < n2; k++) sm.add("kudu", sd * (clear + (k + 0.6) * (W / 2 - clear) / n2), y + bh + 0.2, f * (D / 2 + 0.54), face(f), 0.55, 0.5, 1);
      if (LV > 1 && i < 6) { const n3 = Math.round(W / 2 / 1.8); for (let k = 0; k < n3; k++) sm.add("vyala", sd * (k + 0.5) * W / 2 / n3, y + bh + 0.04, f * (D / 2 + 0.2), face(f), 0.22, 0.17, 0.4); }
    }
    for (const sd of [-1, 1]) sideRow("kudu", -D / 2, D / 2, kstep, y + bh + 0.2, W / 2 + 0.54, sd, 0.55, 0.5, 1);

    // hara: the parapet of miniature shrines at the foot of the next tala
    const top = i === N - 1, hh = top ? 0.7 : lerp(1.3, 0.85, t), yy = y + h, s = hh / 1.16;
    for (const sd of [-1, 1]) for (const f of [1, -1]) sm.add(i % 2 ? "kutaR" : "kuta", sd * (W / 2 - s * 0.45), yy, f * (D / 2 - s * 0.3), face(f), s, s, s);
    if (!top) {
      const a = cw / 2 + 0.05, b = W / 2 - s * 0.9, len = b - a;
      const set = len > 8 ? [["panjara", 0.1], ["shala", 0.3], ["kuta", 0.5], ["shala", 0.7], ["panjara", 0.9]] : len > 4.6 ? [["panjara", 0.14], ["shala", 0.5], ["panjara", 0.86]] : len > 2.4 ? [["shala", 0.34], ["panjara", 0.8]] : [["shala", 0.5]];
      for (const f of [1, -1]) for (const sd of [-1, 1]) {
        for (const [key, u] of set) { const wid = key === "shala" ? Math.min(2.6, len * (set.length > 3 ? 0.17 : 0.4)) / 1.16 : s; sm.add(key === "shala" && i % 3 === 1 ? "shalaG" : key, sd * (a + u * len), yy, f * (D / 2 - 0.04), face(f), wid, s, s * 0.9); }
        box(sd * (a + len / 2), yy, f * (D / 2 - 0.3), len + 0.3, hh * 0.36, 0.2, P.sand);
      }
      for (const sd of [-1, 1]) {
        const ry = sd * Math.PI / 2;
        sm.add("shala", sd * (W / 2 - 0.3), yy, 0, ry, Math.min(3.0, D * 0.34) / 1.16, s, s);
        if (D > 7.5) for (const u of [-1, 1]) sm.add("panjara", sd * (W / 2 - 0.3), yy, u * D * 0.3, ry, s, s, s);
        box(sd * (W / 2 - 0.55), yy, 0, 0.2, hh * 0.36, D - s * 1.2, P.sand);
      }
    }
    y += h;
  }

  // ---------- crown: neck, wagon vault (shala-shikhara) with horseshoe gables and seven gold kalashas ----------
  const topT = tiers[N - 1], cw = topT.W - 1.2, cd = topT.D - 0.9, r = cd / 2, H0 = 0.7, VH = r + 0.5 - H0;
  box(0, y, 0, cw, H0, cd - 0.2, 0x8d6c58, { mason: [0.9, 0.3] });
  for (const f of [1, -1]) {
    const zf = f * (cd / 2 - 0.1), ry = face(f);
    for (let k = 0; k <= 8; k++) sm.add("pilaster", -cw / 2 + 0.2 + k * (cw - 0.4) / 8, y, zf + f * 0.05, ry, 0.26, H0 - 0.1, 0.34);
    for (let k = 0; k < 8; k++) sm.figure(k % 2 ? "seated" : "four", -cw / 2 + 0.2 + (k + 0.5) * (cw - 0.4) / 8, y, zf + f * 0.12, ry, H0 - 0.08, 0.6);
  }
  q.ring(0, y + 0.5, 0, cw, cd - 0.2, [...kapota(0.42, 0.24).slice(0, -1), [0.12, 0.24], [0, 0.24]], P.lime);
  const prof = [[1.05, 0], [1.14, 0.13], [1.15, 0.3], [1.09, 0.48], [0.95, 0.65], [0.73, 0.8], [0.47, 0.9], [0.22, 0.96], [0, 1.0]];
  const section = (k) => prof.map(([a, b]) => [a * r * k, b * VH * k]).concat(prof.slice(0, -1).reverse().map(([a, b]) => [-a * r * k, b * VH * k]));
  const along = q.at(0, y + H0, 0, Math.PI / 2);
  along.extrude(section(1), -cw / 2, cw / 2, P.terra, { back: true, o: { moss: 0.3 } });
  const nr = Math.max(4, Math.round(cw / 0.95));
  for (let k = 0; k <= nr; k++) { const x = -cw / 2 + k * cw / nr; along.extrude(section(1.045), x - 0.06, x + 0.06, P.roof, { back: true }); }
  for (const [b, c2] of [[1, P.lime], [3, P.sand], [5, P.lime]]) { const [a, h2] = prof[b]; q.ring(0, y + H0 + h2 * VH, 0, cw, 2 * a * r, [[0.05, -0.04], [0.1, 0], [0.05, 0.06], [0, 0.06]], c2); }
  box(0, y + H0 + VH - 0.06, 0, cw + 0.1, 0.14, 0.42, P.lime);
  for (const sd of [-1, 1]) {   // gable: nested horseshoe arches, flame crest, lamp-lit window, kirtimukha above
    const gq = q.at(sd * (cw / 2 + 0.02), y + H0 - 0.05, 0, sd * Math.PI / 2), w = r * 2.6, gh = VH * 1.22;
    gq.at(0, 0, 0, 0, w, gh, 1).extrude(horseshoe(0.43, 0.45, 0.52, 16), -0.1, 0.16, P.lime);
    gq.at(0, 0.02, 0, 0, w * 0.84, gh * 0.9, 1).extrude(horseshoe(0.41, 0.45, 0.45, 16), 0.14, 0.22, P.red);
    gq.at(0, 0.04, 0, 0, w * 0.66, gh * 0.78, 1).extrude(horseshoe(0.4, 0.45, 0.4, 14), 0.2, 0.28, P.sand);
    box(sd * (cw / 2 + 0.28), y + 0.95, 0, 0.1, 1.0, 0.85, 0x120e0b, { aob: 0, moss: 0 }); diya(sd * (cw / 2 + 0.36), y + 1.0, 0, 0.4);
    for (let k = 0; k <= 12; k++) { const a = -0.3 + (Math.PI + 0.6) * k / 12, cx = Math.cos(a), sy = Math.sin(a); gq.tube([[cx * w * 0.44, gh * 0.45 + sy * gh * 0.44, 0.06], [cx * w * 0.54, gh * 0.45 + sy * gh * 0.55, 0.06]], [0.13, 0.01], 4, P.lime); }
    sm.add("mask", sd * (cw / 2 + 0.2), y + H0 + gh * 0.78, 0, sd * Math.PI / 2, 1.5, 1.2, 1);
    lampW(sd * (cw / 2 + 0.7), y + 1.4, 0, { intensity: 1.6, distance: 10, glow: 1.0 });
  }
  for (const f of [1, -1]) {
    sm.add("kudu", 0, y + H0, f * (r * 1.14), face(f), 2.4, VH * 0.9, 2.2);
    sm.figure("seated", 0, y + H0 + 0.1, f * (r * 1.14 + 0.24), face(f), VH * 0.4, 0.6);
    for (const sd of [-1, 1]) sm.add("kudu", sd * cw * 0.3, y + H0 + 0.1, f * (r * 1.16), face(f), 1.1, VH * 0.5, 1.4);
  }
  m.colBox(0, y + 1.5, 0, cw + 0.8, 3.0, cd + 0.5, { col: "stone" });
  for (let k = 0; k < 7; k++) {
    const x = (k - 3) * (cw - 1.4) / 6, s = k === 3 ? 1.5 : 1.0;
    q.at(x, y + 0.42 + r, 0, 0, s).loft([[0, 0.34], [0.14, 0.4], [0.18, 0.24], [0.26, 0.3]], LV ? 10 : 6, P.lime);
    gm.lathe(x, y + 0.5 + r + 0.2 * s, 0, [[0.0, 0], [0.24 * s, 0.02], [0.27 * s, 0.09 * s], [0.15 * s, 0.14 * s], [0.4 * s, 0.3 * s], [0.46 * s, 0.52 * s], [0.4 * s, 0.74 * s], [0.18 * s, 0.9 * s], [0.14 * s, 1.0 * s], [0.34 * s, 1.08 * s], [0.34 * s, 1.14 * s], [0.12 * s, 1.22 * s], [0.2 * s, 1.34 * s], [0.08 * s, 1.46 * s], [0.06 * s, 1.75 * s], [0.0, 2.15 * s]], LV ? 14 : 8, P.gilt, { bev: 0 });
  }
  lampW(0, y + r + 3.2, 3, { intensity: 2.2, distance: 16, glow: 1.6, flicker: 0.2, color: 0xffc860 });
  tiers.topY = y + 0.5 + r + 2.4;

  // ---------- weathering: vines, peepal saplings, cracks, rubble ----------
  const green = [0x2a4a20, 0x335a26, 0x45702c];
  const LEAF = { moss: 0, aob: 0, gao: 0, dirt: 0, bev: 0, wet: 0.5, double: true, jit: 0.12 };
  const leaves = (x, yy, z, rx, ry2, rz, count, sz) => {
    for (let j = 0; j < count; j++) {
      const px = x + (rnd() - 0.5) * 2 * rx, py = yy + (rnd() - 0.5) * 2 * ry2, pz = z + (rnd() - 0.5) * 2 * rz, a = rnd() * TAU, tl = (rnd() - 0.5) * 1.6, c = Math.cos(a) * sz, sn = Math.sin(a) * sz, u = Math.sin(tl) * sz * 0.6;
      m.quad([px - c, py, pz - sn], [px - sn * 0.5, py - u, pz + c * 0.5], [px + c, py, pz + sn], [px + sn * 0.5, py + u, pz - c * 0.5], green[j % 3], LEAF);
    }
  };
  for (let k = 0; k < 22; k++) {
    const ti = tiers[(rnd() * 6) | 0], f = rnd() < 0.5 ? 1 : -1, x = (rnd() - 0.5) * ti.W * 0.9, yy = ti.y + ti.h - 0.3, zz = f * (ti.D / 2 + 0.7), len = 1.5 + rnd() * 4;
    const pts = [[x, yy, zz - f * 0.2], [x + (rnd() - 0.5) * 0.5, yy - len * 0.35, zz + f * 0.05], [x + (rnd() - 0.5) * 0.9, yy - len * 0.7, zz], [x + (rnd() - 0.5) * 0.7, yy - len, zz - f * 0.05]];
    m.tube(pts, 0.035, 0.015, 4, 0x2c3a1c, { moss: 0, aob: 0, gao: 0, dirt: 0, wet: 0.5, steps: 8, cap: false });
    for (let j = 0; j < (LV ? 5 : 2); j++) { const t = 0.1 + j * 0.2; leaves(pts[0][0] + (pts[3][0] - pts[0][0]) * t, yy - len * t, zz, 0.22, 0.25, 0.12, LV > 1 ? 9 : 5, 0.14); }
  }
  for (const [ti, xx, f] of [[1, -9, 1], [2, 6, -1], [3, -4, 1], [5, 3, -1], [0, 13, 1]]) {
    const T = tiers[ti], zz = f * (T.D / 2 + 0.3), yy = T.y + T.h;
    for (let j = 0; j < 3; j++) m.tube([[xx, yy - 0.2, zz - f * 0.3], [xx + (j - 1) * 0.35, yy + 0.6, zz], [xx + (j - 1) * 0.8, yy + 1.2 + j % 2 * 0.3, zz + f * 0.1]], 0.07, 0.015, 4, 0x6a5a44, { moss: 0.2 });
    for (let j = 0; j < 3; j++) leaves(xx + (j - 1) * 0.75, yy + 1.3 + j % 2 * 0.3, zz, 0.55, 0.4, 0.4, LV > 1 ? 34 : LV ? 20 : 8, 0.19);
    m.tube([[xx, yy, zz], [xx + 0.3, yy - 1.2, zz + f * 0.35], [xx + 0.1, yy - 2.6, zz]], 0.05, 0.01, 4, 0x8a7a60, { moss: 0 });
  }
  const rub = stream(101, 4684);
  for (let k = 0; k < 16; k++) {  // fallen masonry at the broken south-west corner
    const sz = 0.5 + rub() * 1.1, x = -16.5 - rub() * 6, z = 9 + rub() * 5, o = { ry: rub() * 6, rx: (rub() - 0.5) * 0.5, rz: (rub() - 0.5) * 0.5, moss: 0.6, col: sz > 0.9 ? "stone" : false, bev: 0.08 };
    m.boxb(x, -0.1, z, sz * 1.4, sz, sz * 1.1, 0x756b5c, o); rub(); rub();
    if (k % 3 === 0 && LV) sm.add(k % 2 ? "kudu" : "mask", x, sz * 0.8, z, o.ry, 0.9);
  }
  glow(finish(env, m, carveMaterial(env), { name: "gopuram" }), m, [{ x: [-3.53, 3.53], y: [6.5, 7.85], z: [-8.05, 8.05], k: 0.26, lamps: [[0, 6, -3.5], [0, 6, 3.5]] }]);
  finish(env, gm, env.mats.gold, { name: "gopuram-gold", receive: false });
  sm.commit(env, "gopuram", { x: g.x, y: y0, z: g.z }, carveMaterial(env));
  env.keepOut.push({ x: -14, z: g.z, r: 11 }, { x: 0, z: g.z, r: 11 }, { x: 14, z: g.z, r: 11 });
  return { height: tiers.topY, top: tiers.topY + y0 };
}

// the ruined compound wall (prakara) with lamp niches, breaches, corner shrines
export function buildCompoundWalls(env) {
  const { H, noise } = env, c = L.compound, m = new Mesher({ ground: H, noise, seed: 105, def: { moss: 0.4, bev: 0.1 } });
  setLevel(env.level);
  const LV = detail(), sm = new Stamps(), q = pen(m, { moss: 0.4, aob: 0.14 });
  lean(m);
  const gm = new Mesher({ ground: H, noise, seed: 106, def: { moss: 0, bev: 0, aob: 0.1, gao: 0, dirt: 0, wet: 0.1 } });
  m.place(0, c.y, 0, 0); gm.place(0, c.y, 0, 0);
  const WH = 6.4, T = 2.6;
  const RUNS = [
    [-19.4, c.zf, -c.x1 + 0, c.zf, { ruin: 0.55, lamps: 5, lampSide: -1, gaps: [[15, 20.5]] }],
    [19.4, c.zf, c.x1, c.zf, { ruin: 0.55, lamps: 5, lampSide: -1, gaps: [[22, 26]] }],
    [-c.x1, c.zf - 1.3, -c.x1, c.zb, { ruin: 0.6, lamps: 6, lampSide: 1, gaps: [[30, 42], [64, 68]] }],
    [c.x1, c.zf - 1.3, c.x1, c.zb, { ruin: 0.6, lamps: 6, lampSide: -1, gaps: [[8, 24], [48, 56]] }],
  ];
  for (const [x0, z0, x1, z1, o] of RUNS) wallRun(m, env, x0, z0, x1, z1, Object.assign({ h: WH, t: T, c: 0x776c5c }, o));
  for (const [x0, z0, x1, z1, o] of RUNS) {
    // mouldings and kudu string course on both faces of every standing stretch
    const Ln = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / Ln, uz = (z1 - z0) / Ln;
    let s = 0; const secs = []; for (const g of o.gaps) { secs.push([s, g[0]]); s = g[1]; } if (s < Ln) secs.push([s, Ln]);
    for (const [a, b] of secs) for (const sd of [-1, 1]) {
      const nx = -uz * sd, nz = ux * sd, at = (u) => [x0 + ux * u + nx * T / 2, z0 + uz * u + nz * T / 2];
      const path = -uz * nz - ux * nx > 0 ? [at(a), at(b)] : [at(b), at(a)];    // outward must lie left of travel
      q.sweep(path, false, [[0.24, 0.52], [0.24, 0.62], [0.14, 0.66], [0.25, 0.78], [0.24, 0.86], [0.1, 0.94], [0, 0.94]], 0x8a7e69);
      q.sweep(path, false, [[0, 5.35], [0.08, 5.4], [0.3, 5.42], [0.32, 5.52], [0.2, 5.7], [0.08, 5.78], [0, 5.8]], 0x968970);
      if (LV) for (let u = a + 1.6; u < b - 1; u += LV > 1 ? 4.2 : 7) { const [px, pz] = at(u); sm.add("kudu", px + nx * 0.28, 5.5, pz + nz * 0.28, Math.atan2(nx, nz), 0.6, 0.45, 0.8); }
    }
  }
  for (const sd of [-1, 1]) {   // corner shrines: a small square vimana on each
    const x = sd * c.x1, z = c.zf - 0.2;
    m.boxb(x, 0, z, 5.4, 8.4, 5.4, 0x7d715f, { mason: [1.3, 0.6], moss: 0.45, col: "stone" });
    q.ring(x, 0, z, 5.4, 5.4, [[0.45, 0], [0.45, 0.3], [0.3, 0.34], [0.3, 0.6], [0.44, 0.72], [0.4, 0.92], [0.14, 0.96], [0.14, 1.12], [0.32, 1.14], [0.32, 1.3], [0, 1.3]], 0x8d816c);
    q.ring(x, 5.0, z, 5.4, 5.4, entablature(0.36, 0.34), 0xa4967e);
    q.ring(x, 7.7, z, 5.4, 5.4, entablature(0.66, 1.1), 0xa4967e);
    for (let f = 0; f < 4; f++) {
      const a = f * Math.PI / 2, nx = Math.sin(a), nz = Math.cos(a), at = (u, v) => [x + nx * v + nz * u, z + nz * v - nx * u];
      for (const u of [-2.45, -1.2, 1.2, 2.45]) { const [px, pz] = at(u, 2.74); sm.add("pilaster", px, 1.3, pz, a, 0.5, 3.7, 0.5); sm.add("pilaster", px, 5.3, pz, a, 0.4, 2.4, 0.45); }
      const [dx, dz] = at(0, 2.72), [fx, fz] = at(0, 2.86), [kx, kz] = at(0, 2.8);
      m.boxb(dx, 2.0, dz, 1.6, 3.2, 0.1, P.dark, { ry: a, bev: 0, moss: 0, aob: 0 });
      sm.figure("guard", fx, 2.0, fz, a, 3.1, 0.55); sm.add("kudu", kx, 5.3, kz, a, 2.0, 1.3, 1.4);
      for (const u of [-1.6, 0, 1.6]) { const [px, pz] = at(u, 3.3); sm.add("kudu", px, 8.1, pz, a, 0.6, 0.55, 1); }
      const [sx, sz] = at(0, 2.3); sm.add("kuta", sx, 8.8, sz, a, 2.4, 1.3, 1.2);
      const [cx2, cz2] = at(2.3, 2.3); sm.add("kuta", cx2, 8.8, cz2, a, 1.2);
      const [nx2, nz2] = at(0, 1.55); sm.add("kudu", nx2, 10.6, nz2, a, 1.4, 1.2, 1.4);
    }
    q.at(x, 8.8, z).loft([[0, 1.9], [1.4, 1.85], [1.55, 2.2], [1.7, 2.15], [1.95, 2.1], [2.45, 1.75], [2.85, 1.15], [3.1, 0.55], [3.2, 0.5]], 8, P.terra, { flat: true, rot: Math.PI / 8 });
    gm.lathe(x, 11.95, z, [[0, 0], [0.3, 0.02], [0.42, 0.3], [0.3, 0.55], [0.14, 0.65], [0.24, 0.78], [0.06, 0.92], [0.04, 1.3], [0, 1.5]], LV ? 10 : 6, P.gilt, {});
    env.keepOut.push({ x, z: c.zf, r: 5 });
  }
  finish(env, m, carveMaterial(env), { name: "compound-walls" });
  finish(env, gm, env.mats.gold, { name: "compound-gold", receive: false });
  sm.commit(env, "compound", { x: 0, y: c.y, z: 0 }, carveMaterial(env));
  // keep-out circles along the walls
  for (let x = -60; x <= 60; x += 9) if (Math.abs(x) > 22) env.keepOut.push({ x, z: c.zf, r: 4 });
  for (let z = c.zf - 8; z >= c.zb + 6; z -= 9) env.keepOut.push({ x: -c.x1, z, r: 4 }, { x: c.x1, z, r: 4 });
}

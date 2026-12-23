// Ramlila show: Ravana, the ten-headed colossus (owner: show agent). Papier-mache effigy proportions: ten painted faces in a brick fan, twenty arms in
// two sunbursts (each limb segment and each weapon type is ONE InstancedMesh), black-and-gold armour, vermilion dhoti. Built in the root frame
// (feet at y=0, facing +Z, his right hand on -X), then scaled to the common colossus height.
import * as THREE from "three";
import { G, M4, aim, sweep, Mesher, COL, TAU, radial, clamp, lerp, qDir, createToyMaterial, perFigureUniforms, mulberry } from "./show-kit.js";
import { addHead } from "./show-head.js";

const HEADS = [   // dx, dy, dz (from the neck top), scale, yaw, roll, skin, crown, mood, gem; the index is also the burst order key below
  [0, 8.2, -2.6, 1.08, 0, 0, COL.vermilion, "top", "roar", COL.green],
  [-2.4, 5.5, -1.3, 0.84, -0.08, 0.04, COL.green, "tall", "grin", COL.vermilion],
  [2.4, 5.5, -1.3, 0.84, 0.08, -0.04, COL.blue, "tall", "grin", COL.marigold],
  [-6.2, 4.5, -1.1, 0.76, -0.24, 0.1, COL.ochre, "std", "smirk", COL.green],
  [6.2, 4.5, -1.1, 0.76, 0.24, -0.1, COL.vermilion, "std", "smirk", COL.green],
  [0, 2.3, 1.0, 0.92, 0, 0, COL.ochre, "low", "roar", COL.vermilion],
  [-4.3, 2.4, 0.2, 0.86, -0.12, 0.06, COL.blue, "std", "grin", COL.marigold],
  [4.3, 2.4, 0.2, 0.86, 0.12, -0.06, COL.green, "std", "grin", COL.vermilion],
  [-8.2, 1.5, -0.6, 0.72, -0.34, 0.14, COL.vermilion, "low", "roar", COL.green],
  [8.2, 1.5, -0.6, 0.72, 0.34, -0.14, COL.ochre, "low", "roar", COL.vermilion],
];
// burst order: the outer, smaller heads go first; the great top head last
export const HEAD_ORDER = [8, 9, 3, 4, 6, 7, 1, 2, 5, 0];

const NECK_Y = 18.8, CHEST_Y = 9.8, SPINE_Y = 9.0;
const HS = 1.2, HP = 1.17;                        // head scale / spread multipliers (kept as constants so the fan can be tuned in one place)
const SKIN = 0xc96f26, SKIN_DK = 0x9c4d17;        // body ochre-terracotta: deep enough to separate from the gold armour
// arms: rays in the shoulder plane, lowest to highest. alpha: ray angle above horizontal; beta: elbow bend (up); weapon names per side [left(+x), right(-x)]
const ARM_ALPHA = [-58, -47, -36, -25, -14, -3, 8, 19, 30, 40].map((d) => (d * Math.PI) / 180);
const ARM_WEAPON = [["shield", "shield"], ["mace", "mace"], ["sword", "axe"], ["bow", "sword"], ["axe", "bow"], ["discus", "discus"], ["trident", "trident"], ["sword", "spear"], ["spear", "sword"], ["trident", "trident"]];
const L1 = 5.0, L2 = 4.5, HAND = 1.7;
const WEAPONS = { shield: 2, mace: 2, sword: 4, axe: 2, bow: 2, discus: 2, trident: 4, spear: 2 };

const metalO = (o) => Object.assign({ metal: 0.9, rough: 0.3, glow: 0.1 }, o);

// ------------------------------------------------------------------------------------------------ weapons (grip at the origin, pointing +Y, front +Z)
const WB = {
  mace(M) {
    M.add(G.cap(0.3, 0.3, 6.6, 8, 2), [0, -2.2, 0], COL.woodDk, { rough: 0.6 });
    for (const y of [-1.6, 1.6, 4.0]) M.add(G.tor(0.36, 0.09, 12, 5), [0, y, 0], COL.gold, metalO());
    M.add(G.sph(1.35, 14, 10), [0, 6.3, 0], COL.charcoal, { metal: 0.55, rough: 0.4 });
    radial(8, (a) => M.add(G.cone(0.3, 0.95, 7), aim(Math.sin(a) * 1.25, 6.3, Math.cos(a) * 1.25, Math.sin(a), 0.15, Math.cos(a)), COL.gold, metalO()));
    radial(4, (a) => M.add(G.cone(0.28, 0.9, 7), aim(Math.sin(a) * 0.7, 7.3, Math.cos(a) * 0.7, Math.sin(a) * 0.55, 1, Math.cos(a) * 0.55), COL.gold, metalO()));
    M.add(G.cone(0.3, 0.9, 7), [0, 7.5, 0], COL.gold, metalO());
    M.add(G.tor(1.34, 0.15, 16, 5), [0, 6.3, 0], COL.gold, metalO());
  },
  sword(M) {
    M.add(G.cap(0.26, 0.26, 2.1, 8, 2), [0, -1.5, 0], COL.red, { rough: 0.5 });
    M.add(G.sph(0.38, 10, 8), [0, -1.8, 0], COL.gold, metalO());
    M.add(G.box(3.3, 0.42, 0.75, 0.16, 2), [0, 0.95, 0], COL.gold, metalO());
    for (const s of [-1, 1]) M.add(G.cone(0.24, 0.9, 7), [s * 1.75, 1.2, 0, 0, 0, -s * 0.5], COL.gold, metalO());
    M.add(G.extrude([[-0.55, 1.3], [-0.6, 7.4], [-0.32, 9.6], [0, 10.7], [0.32, 9.6], [0.6, 7.4], [0.55, 1.3]], 0.34, 0.07, 3), null, COL.steel, { metal: 0.92, rough: 0.22, smooth: true });
    M.add(G.box(0.16, 7.6, 0.4, 0.06, 1), [0, 5.0, 0], 0x7d8aa2, { metal: 0.9, rough: 0.3 });
  },
  trident(M) {
    M.add(G.cap(0.24, 0.24, 12.4, 8, 2), [0, -3.0, 0], COL.goldDk, metalO({ rough: 0.4 }));
    for (const y of [-1.2, 2.4, 6.0]) M.add(G.tor(0.34, 0.1, 12, 5), [0, y, 0], COL.gold, metalO());
    M.add(G.box(2.6, 0.38, 0.5, 0.14, 2), [0, 9.7, 0], COL.gold, metalO());
    M.add(G.extrude([[-0.45, 0], [-0.55, 0.9], [0, 3.2], [0.55, 0.9], [0.45, 0]], 0.3, 0.06, 3), [0, 10.0, 0], COL.steel, { metal: 0.92, rough: 0.22, smooth: true });
    for (const s of [-1, 1]) {
      M.add(sweep([[s * 1.2, 9.8, 0], [s * 1.9, 10.4, 0], [s * 2.1, 11.6, 0], [s * 1.9, 12.6, 0]], 0.2, 6, 12), null, COL.gold, metalO());
      M.add(G.extrude([[-0.32, 0], [-0.38, 0.5], [0, 1.9], [0.38, 0.5], [0.32, 0]], 0.26, 0.05, 3), [s * 1.9, 12.4, 0], COL.steel, { metal: 0.92, rough: 0.22, smooth: true });
    }
    M.add(G.extrude([[0, 0], [1.9, -0.5], [1.5, -2.2], [0.6, -1.4], [0, -3.0]], 0.08, 0.02, 2), [0.1, 9.3, 0.1], COL.vermilion, { flex: 0.9, rough: 0.6, seed: 0.3 });   // pennant
  },
  spear(M) {
    M.add(G.cap(0.2, 0.2, 15.0, 8, 2), [0, -3.0, 0], COL.wood, { rough: 0.6 });
    for (const y of [-1.0, 4.0, 9.0]) M.add(G.tor(0.3, 0.08, 12, 5), [0, y, 0], COL.gold, metalO());
    M.add(G.cyl(0.32, 0.26, 1.0, 10), [0, 12.2, 0], COL.gold, metalO());
    M.add(G.extrude([[-0.62, 0], [-0.7, 1.0], [-0.3, 2.8], [0, 4.4], [0.3, 2.8], [0.7, 1.0], [0.62, 0]], 0.3, 0.06, 3), [0, 13.1, 0], COL.steel, { metal: 0.92, rough: 0.22, smooth: true });
    M.add(G.cone(0.55, 1.7, 8), [0, 11.0, 0, Math.PI, 0, 0], COL.red, { flex: 0.6, rough: 0.6, seed: 0.7 });                  // tassel
    M.add(G.extrude([[0, 0], [2.4, -0.3], [1.9, -1.2], [2.6, -2.0], [0.8, -2.2], [0, -2.9]], 0.08, 0.02, 2), [0.1, 12.0, 0.1], COL.saffron, { flex: 0.9, rough: 0.6, seed: 0.5 });
  },
  axe(M) {
    M.add(G.cap(0.26, 0.26, 9.2, 8, 2), [0, -2.4, 0], COL.wood, { rough: 0.6 });
    for (const y of [-1.4, 5.4]) M.add(G.tor(0.34, 0.09, 12, 5), [0, y, 0], COL.gold, metalO());
    M.add(G.extrude([[0.1, 5.6], [1.5, 5.2], [2.8, 4.2], [3.4, 6.7], [2.7, 9.1], [1.5, 8.1], [0.1, 7.6]], 0.42, 0.08, 4), null, COL.steel, { metal: 0.92, rough: 0.22, smooth: true });
    M.add(G.cone(0.34, 1.4, 8), [-0.3, 6.6, 0, 0, 0, Math.PI / 2], COL.gold, metalO());
    M.add(G.cone(0.3, 1.3, 8), [0, 7.9, 0], COL.gold, metalO());
  },
  bow(M) {
    for (const s of [-1, 1]) {
      M.add(sweep([[0, 0, 0], [0, s * 2.6, -0.6], [0, s * 5.0, -1.45], [0, s * 6.6, -1.2], [0, s * 7.4, -0.5]], (t) => 0.34 * (1 - 0.7 * t), 6, 12), null, COL.wood, { rough: 0.45 });
      M.add(G.sph(0.22, 8, 6), [0, s * 7.5, -0.45], COL.gold, metalO());
          }
    M.add(G.cyl(0.4, 0.4, 1.4, 10), [0, -0.7, 0], COL.gold, metalO());
    M.add(sweep([[0, 7.5, -0.45], [0, 0, -1.5], [0, -7.5, -0.45]], 0.06, 4, 8), null, COL.cream, { rough: 0.5 });
  },
  shield(M) {
    const rot = (R) => (x, y, z) => Math.hypot(x, z) < R;                                                   // (kept for readability)
    M.add(G.lathe([[0.001, 0.7], [0.55, 0.62], [0.9, 0.4], [1.05, 0.15], [2.3, 0.15], [2.65, 0.05], [2.65, -0.15], [2.3, -0.25], [0.001, -0.25]], 20).rotateX(Math.PI / 2), null,
      (x, y, z) => { const r = Math.hypot(x, y); return r < 1.05 ? COL.gold : r > 2.3 ? COL.gold : COL.charcoal; }, { metal: 0.7, rough: 0.35, glow: 0.08 });
    M.add(G.sph(0.38, 10, 8), [0, 0, 0.85], COL.vermilion, { glow: 2.2, seed: 0.4, rough: 0.2 });
    radial(10, (a) => M.add(G.sph(0.17, 5, 4), [Math.sin(a) * 1.85, Math.cos(a) * 1.85, 0.25], COL.goldHi, metalO()));
    radial(8, (a) => M.add(G.cone(0.2, 0.7, 6), aim(Math.sin(a) * 2.6, Math.cos(a) * 2.6, 0, Math.sin(a), Math.cos(a), 0), COL.gold, metalO()));
    void rot;
  },
  discus(M) {
    M.add(G.tor(2.0, 0.3, 24, 6).rotateX(Math.PI / 2), null, COL.gold, metalO({ glow: 0.4 }));
    M.add(G.cyl(1.8, 1.8, 0.12, 20).rotateX(Math.PI / 2).translate(0, 0, -0.06), null, COL.vermilion, { glow: 0.35, rough: 0.4 });
    radial(6, (a) => M.add(G.box(0.36, 1.8, 0.2, 0.08, 1), [Math.sin(a) * 0.9, Math.cos(a) * 0.9, 0, 0, 0, -a], COL.gold, metalO()));
    radial(12, (a) => M.add(G.cone(0.2, 0.62, 5), aim(Math.sin(a) * 2.2, Math.cos(a) * 2.2, 0, Math.sin(a), Math.cos(a), 0), COL.goldHi, metalO({ glow: 0.6 })));
    M.add(G.sph(0.42, 10, 8), [0, 0, 0], COL.gold, metalO());
  },
};

// ------------------------------------------------------------------------------------------------ the limb segments shared by all twenty arms
function buildArmGeos(q) {
  const sg = (n) => Math.max(6, Math.round(n * q)), skin = SKIN, dk = SKIN_DK;
  const up = new Mesher(), fo = new Mesher(), ha = new Mesher();
  up.add(G.cap(0.98, 0.8, L1, sg(10), 3), null, skin, { ao: 0.72, rough: 0.55 });
  up.add(G.tor(1.02, 0.22, sg(16), 6), [0, 0.9, 0], COL.gold, metalO());
  up.add(G.cyl(0.92, 0.86, 1.05, sg(12)), [0, 2.75, 0], COL.black, { metal: 0.3, rough: 0.5 });
  up.add(G.tor(0.92, 0.13, sg(14), 5), [0, 3.85, 0], COL.gold, metalO());
  up.add(G.tor(0.94, 0.13, sg(14), 5), [0, 2.7, 0], COL.gold, metalO());
  fo.add(G.cap(0.8, 0.62, L2, sg(10), 3), null, skin, { ao: 0.75, rough: 0.55 });
  fo.add(G.cyl(0.78, 0.7, 1.9, sg(12)), [0, 2.1, 0], COL.black, { metal: 0.3, rough: 0.5 });
  for (const y of [1.1, 3.9]) fo.add(G.tor(0.8 - y * 0.03, 0.12, sg(14), 5), [0, y, 0], COL.gold, metalO());
  for (const y of [4.15, 4.4]) fo.add(G.tor(0.64, 0.09, sg(12), 5), [0, y, 0], COL.goldHi, metalO());
  ha.add(G.ell(0.82, 0.92, 0.8, sg(10), sg(7)), [0, 0.85, 0], dk, { ao: 0.8, rough: 0.55 });
  ha.add(G.cap(0.28, 0.25, 0.7, 7, 1), [0.7, 0.8, 0.4, 0.3, 0, -0.9], dk, { rough: 0.55 });
  ha.add(G.ell(0.78, 0.3, 0.3, 8, 5), [0, 0.5, 0.72], dk, { rough: 0.55 });
  const gU = up.build(), gF = fo.build(), gH = ha.build();
  return { gU, gF, gH, tris: up.tris + fo.tris + ha.tris };
}

export function createRavana(ctx, shared, bin, opts = {}) {
  const q = opts.q || 1, sg = (n) => Math.max(8, Math.round(n * q));
  const per = perFigureUniforms(), { mat, depth } = createToyMaterial(shared, per); bin.add(mat); bin.add(depth);
  const root = new THREE.Group(); root.name = "ravana";
  const nodes = {}, restW = {};
  const mk = (name, parent, wx, wy, wz) => { const n = new THREE.Object3D(); n.name = name; const pr = restW[parent] || new THREE.Vector3(); n.position.set(wx - pr.x, wy - pr.y, wz - pr.z); restW[name] = new THREE.Vector3(wx, wy, wz); (nodes[parent] || root).add(n); nodes[name] = n; return n; };
  let tris = 0;
  const place = (node, M, shadow = true, rebase = true) => {
    const g = M.build(); if (!g) return null; tris += M.tris; bin.add(g);
    if (rebase) { const r = restW[node.name]; g.translate(-r.x, -r.y, -r.z); g.computeBoundingSphere(); }
    const m = new THREE.Mesh(g, mat); m.castShadow = shadow; m.receiveShadow = true; m.customDepthMaterial = depth; m.name = node.name + "-mesh"; node.add(m); return m;
  };
  const spine = mk("spine", "", 0, SPINE_Y, 0), chest = mk("chest", "spine", 0, CHEST_Y, 0), neck = mk("neck", "chest", 0, NECK_Y, 0);

  // ---------------------------------------------------------------- legs, dhoti, feet (static, on the root)
  {
    const M = new Mesher(), sk = SKIN, dk = SKIN_DK;
    const hem = 4.7, waist = 10.2;
    // the dhoti: a flared bell with pleat ripples, a crisp gold border band at the hem (repeated profile rows give hard colour steps)
    const skirtPts = [[3.5, waist], [3.9, 9.6], [4.4, 8.5], [4.9, 7.2], [5.25, 6.0], [5.45, 5.3], [5.5, 5.0], [5.5, 4.99], [5.55, 4.9], [5.6, 4.89], [5.6, 4.72], [5.62, 4.71], [5.7, hem]];
    const skirt = G.lathe(skirtPts, sg(44)); const p = skirt.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), r = 1 + 0.05 * Math.cos(a * 13) * clamp((waist - p.getY(i)) / 3, 0, 1); p.setX(i, x * r); p.setZ(i, z * r * 0.86); }
    skirt.computeVertexNormals();
    M.add(skirt, null, (x, y, z) => (y < 4.995 ? (y > 4.895 ? COL.goldHi : COL.gold) : (Math.sin(Math.atan2(z, x) * 13) > 0.65 ? 0xb62a18 : COL.vermilion)), { rough: 0.6, flex: (x, y, z) => clamp((8.8 - y) / 4.6, 0, 1) * 0.85, seed: 0.1 });
    // front pallu (the hanging end of the dhoti): a green panel with gold borders, a hem band and a gold lotus medallion; flutters from the belt
    const panel = new THREE.PlaneGeometry(3.4, 6.2, 4, 12).translate(0, -3.1, 0), pp = panel.attributes.position;
    for (let i = 0; i < pp.count; i++) { const y = pp.getY(i); pp.setZ(i, 0.35 * Math.sin(y * 0.9) * clamp(-y / 6, 0, 1)); }
    panel.computeVertexNormals();
    const flexP = (x, y) => clamp((10.0 - y) / 5.5, 0, 1) * 0.9;
    M.add(panel, [0, 9.9, 4.55], COL.green, { flex: flexP, rough: 0.6, seed: 0.4 });
    for (const sx of [-1, 1]) M.add(G.box(0.34, 6.0, 0.14, 0.05, 1), [sx * 1.62, 6.9, 4.6], COL.gold, { flex: flexP, metal: 0.5, rough: 0.4, seed: 0.4 });
    M.add(G.box(3.7, 0.5, 0.14, 0.05, 1), [0, 4.15, 4.6], COL.gold, { flex: flexP, metal: 0.5, rough: 0.4, seed: 0.4 });
    M.add(G.box(3.4, 0.22, 0.12, 0.04, 1), [0, 4.85, 4.6], COL.vermilion, { flex: flexP, rough: 0.5, seed: 0.4 });
    for (const [y, r] of [[7.6, 0.8], [6.0, 0.55]]) M.add(G.cyl(r, r * 0.9, 0.12, 14).rotateX(Math.PI / 2), [0, y, 4.64], COL.gold, { flex: flexP, metal: 0.6, rough: 0.35, glow: 0.12, seed: 0.45 });
    for (const s of [-1, 1]) M.add(G.extrude([[0, 0], [1.0, -0.2], [1.5, -4.4], [0.3, -4.0], [-0.1, -2]], 0.3, 0.08, 3), [s * 3.6, 10.1, 2.6, 0, s * 0.6, 0], COL.green, { flex: (x, y) => clamp((10.1 - y) / 4, 0, 1), rough: 0.6, seed: 0.6 + s * 0.1, smooth: true });
    for (const s of [-1, 1]) {
      const k0 = [s * 3.2, 5.7, 1.0], a0 = [s * 3.7, 1.6, 0.5];
      const dir = [a0[0] - k0[0], a0[1] - k0[1], a0[2] - k0[2]], len = Math.hypot(...dir);
      M.add(G.cap(1.28, 0.92, len, sg(14), 3), aim(...k0, ...dir), sk, { ao: 0.7, rough: 0.55 });
      M.add(G.tor(1.05, 0.19, sg(16), 6), [s * 3.7, 1.7, 0.5], COL.gold, metalO());
      M.add(G.tor(0.98, 0.13, sg(16), 6), [s * 3.7, 2.15, 0.5], COL.goldHi, metalO());
      M.add(G.ell(1.4, 0.8, 2.3, sg(14), sg(10)), [s * 3.8, 0.66, 1.2], sk, { ao: 0.7, rough: 0.55 });
      for (let t = 0; t < 5; t++) M.add(G.sph(t === 2 ? 0.4 : 0.36 - Math.abs(t - 2) * 0.03, 8, 6), [s * 3.8 + (t - 2) * 0.5, 0.5, 3.35 - Math.abs(t - 2) * 0.15], dk, { rough: 0.55 });
    }
    place(root, M, true, false);
  }

  // ---------------------------------------------------------------- torso: skin core, black-gold cuirass, belt, neck, pauldrons, jewellery
  {
    const M = new Mesher(), sk = SKIN;
    const core = [[3.1, 9.9], [3.5, 11.0], [3.9, 12.6], [4.35, 14.4], [4.6, 16.0], [4.5, 17.4], [3.9, 18.4], [2.7, 19.0], [1.8, 19.3]];
    const coreR = (y) => { for (let i = 0; i < core.length - 1; i++) if (y <= core[i + 1][1]) { const t = (y - core[i][1]) / (core[i + 1][1] - core[i][1]); return lerp(core[i][0], core[i + 1][0], clamp(t, 0, 1)); } return core[core.length - 1][0]; };
    M.add(G.lathe(core, sg(30)), [0, 0, 0, 0, 0, 0, 1, 1, 0.8], sk, { ao: 0.72, rough: 0.55 });
    // cuirass
    const cu = []; for (let y = 12.7; y <= 18.2; y += 0.55) cu.push([coreR(y) + 0.32, y]);
    M.add(G.lathe(cu, sg(30)), [0, 0, 0, 0, 0, 0, 1, 1, 0.8], (x, y) => (y > 17.7 || y < 13.3 ? COL.gold : COL.black), { metal: 0.45, rough: 0.4, glow: 0.05 });
    M.add(G.tor(coreR(12.7) + 0.32, 0.22, sg(28), 5), [0, 12.7, 0, 0, 0, 0, 1, 1, 0.8], COL.gold, metalO());
    M.add(G.tor(coreR(18.2) + 0.32, 0.24, sg(28), 5), [0, 18.15, 0, 0, 0, 0, 1, 1, 0.8], COL.gold, metalO());
    const zf = (y) => (coreR(y) + 0.32) * 0.8;
    // chest sun and pectoral domes
    M.add(G.cyl(1.55, 1.5, 0.4, sg(24)).rotateX(Math.PI / 2), [0, 15.3, zf(15.3) + 0.1], COL.gold, metalO({ glow: 0.2 }));
    radial(12, (a) => M.add(G.cone(0.24, 0.8, 6), aim(Math.sin(a) * 1.6, 15.3 + Math.cos(a) * 1.6, zf(15.3) + 0.3, Math.sin(a), Math.cos(a), 0.25), COL.gold, metalO({ glow: 0.2 })));
    M.add(G.sph(0.78, 14, 10), [0, 15.3, zf(15.3) + 0.5, 0, 0, 0, 1, 1, 0.6], COL.vermilion, { glow: 2.6, seed: 0.2, rough: 0.2 });
    for (const s of [-1, 1]) {
      M.add(G.ell(1.35, 1.25, 0.65, sg(14), sg(10)), [s * 2.55, 16.9, zf(16.9) - 0.1, 0, s * 0.3, 0], COL.gold, metalO());
      M.add(G.sph(0.3, 8, 6), [s * 2.55, 16.9, zf(16.9) + 0.45], COL.red, { glow: 2.0, seed: 0.6, rough: 0.2 });
      // pauldron: gold dome with a black rim and three spikes
      M.add(G.ell(2.3, 1.9, 2.2, sg(16), sg(10)), [s * 5.0, 17.5, -0.1], COL.gold, metalO());
      M.add(G.tor(2.1, 0.32, sg(20), 6), [s * 5.0, 16.7, -0.1, 0, 0, s * 0.35], COL.black, { metal: 0.4, rough: 0.4 });
      for (let k = 0; k < 3; k++) M.add(G.cone(0.42, 1.7 - k * 0.2, 8), aim(s * (5.0 + (k - 1) * 1.1), 19.0 - Math.abs(k - 1) * 0.5, -0.1, s * (0.25 + (k - 1) * 0.35), 1, 0), COL.goldHi, metalO());
    }
    // belt with a lion-face buckle, hanging beads
    M.add(G.cyl(3.75, 3.65, 1.25, sg(36)), [0, 9.95, 0, 0, 0, 0, 1, 1, 0.82], COL.black, { metal: 0.4, rough: 0.4 });
    M.add(G.tor(3.7, 0.26, sg(28), 5), [0, 11.2, 0, 0, 0, 0, 1, 1, 0.82], COL.gold, metalO());
    M.add(G.tor(3.7, 0.26, sg(28), 5), [0, 9.95, 0, 0, 0, 0, 1, 1, 0.82], COL.gold, metalO());
    M.add(G.cyl(1.2, 1.2, 0.5, sg(20)).rotateX(Math.PI / 2), [0, 10.55, 3.2], COL.gold, metalO({ glow: 0.2 }));
    M.add(G.sph(0.52, 12, 8), [0, 10.55, 3.6], COL.green, { glow: 2.4, seed: 0.8, rough: 0.2 });
    radial(10, (a) => M.add(G.sph(0.18, 6, 5), [Math.sin(a) * 1.35, 10.55 + Math.cos(a) * 1.35, 3.4], COL.goldHi, metalO()));
    for (let i = -4; i <= 4; i++) { M.add(G.sph(0.24, 7, 6), [i * 0.8, 9.3 - Math.abs(i) * 0.05, 3.15], i % 2 ? COL.vermilion : COL.gold, metalO({ rough: 0.35 })); }
    // neck + collars + necklaces
    M.add(G.cyl(1.9, 1.5, 3.0, sg(20)), [0, 18.4, 0], sk, { ao: 0.7, rough: 0.55 });
    M.add(G.tor(2.5, 0.32, sg(26), 6), [0, 19.1, 0, 0, 0, 0, 1, 1, 0.85], COL.gold, metalO());
    M.add(G.tor(2.0, 0.26, sg(24), 6), [0, 20.0, 0, 0, 0, 0, 1, 1, 0.85], COL.goldHi, metalO());
    for (let i = 0; i < 15; i++) { const a = Math.PI * (0.12 + 0.76 * i / 14), r = 3.5; M.add(G.sph(0.34, 8, 6), [Math.cos(a) * r * (a < 0 ? 1 : 1) * -1, 17.7 - Math.sin(a) * 1.6 + 1.6, 2.9 + Math.sin(a) * 0.6 - 0.9 + 0.2], i % 3 === 1 ? COL.vermilion : COL.goldHi, metalO({ rough: 0.35 })); }
    // long mala (garland of marigold and red beads) from shoulder to belly
    const mala = [[-3.4, 18.5, 2.4], [-3.9, 15.8, 3.5], [-2.0, 12.4, 4.3], [0, 11.2, 4.5], [2.0, 12.4, 4.3], [3.9, 15.8, 3.5], [3.4, 18.5, 2.4]];
    M.add(sweep(mala, 0.17, 5, 26), null, COL.cream, { rough: 0.5 });
    for (let i = 0; i < 16; i++) { const t = (i + 0.5) / 16; const pts = new THREE.CatmullRomCurve3(mala.map((p) => new THREE.Vector3(...p))).getPointAt(t); M.add(G.sph(0.4, 8, 6), [pts.x, pts.y, pts.z], i % 2 ? COL.marigold : COL.vermilion, { rough: 0.5, glow: 0.1 }); }
    place(chest, M);
  }

  // ---------------------------------------------------------------- ten heads, each its own node (turning) and merged mesh
  const heads = [];
  HEADS.forEach((h, i) => {
    const [dx, dy, dz, s0, yaw, roll, skin, crown, mood, gem] = h, s = s0 * HS;
    const n = mk("head" + i, "neck", dx * HP, NECK_Y + dy * HP, dz * HP); n.rotation.set(0, yaw, roll);
    const M = new Mesher(); addHead(M, { kind: "ravana", skin, crown, mood, gem, seed: 0.12 + i * 0.083, q: (s0 >= 0.9 ? 0.85 : 0.66) * q }); M.scaleAll(s);
    // neck spoke from the shared neck up into the jaw
    const hm = place(n, M, s > 0.95, false); hm.castShadow = s > 0.95;
    const spoke = new Mesher(), top = new THREE.Vector3(dx * HP, NECK_Y + dy * HP - 2.2 * s, dz * HP - 0.4), base = new THREE.Vector3(dx * HP * 0.25, NECK_Y + 0.8, dz * HP * 0.2);
    spoke.add(G.cap(1.05 * s, 1.5, top.distanceTo(base), 8, 2), aim(base.x, base.y, base.z, top.x - base.x, top.y - base.y, top.z - base.z), SKIN, { ao: 0.6, rough: 0.55 });
    spoke.add(G.tor(1.15 * s, 0.22, 10, 4), aim(top.x * 0.35 + base.x * 0.65, top.y * 0.35 + base.y * 0.65, top.z * 0.35 + base.z * 0.65, top.x - base.x, top.y - base.y, top.z - base.z), COL.gold, metalO());
    place(neck, spoke, false);
    heads.push({ node: n, mesh: hm, rest: [dx * HP, NECK_Y + dy * HP, dz * HP], yaw, roll, s, hidden: false, phase: i * 1.9 + 0.7, skin });
  });

  // ---------------------------------------------------------------- twenty arms (instanced): nodes now, geometry shared
  const AG = buildArmGeos(q * 0.8); tris += AG.tris * 20; bin.add(AG.gU); bin.add(AG.gF); bin.add(AG.gH);
  const inst = {
    up: new THREE.InstancedMesh(AG.gU, mat, 20), fo: new THREE.InstancedMesh(AG.gF, mat, 20), ha: new THREE.InstancedMesh(AG.gH, mat, 20),
  };
  const wnames = Object.keys(WEAPONS), wInst = {}, wCount = {};
  for (const n of wnames) {
    const M = new Mesher(); WB[n](M); const g = M.build(); bin.add(g); tris += M.tris * WEAPONS[n];
    wInst[n] = new THREE.InstancedMesh(g, mat, WEAPONS[n]); wCount[n] = 0;
  }
  const allInst = [inst.up, inst.fo, inst.ha, ...Object.values(wInst)];
  for (const m of allInst) { m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true; m.customDepthMaterial = depth; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); root.add(m); }
  inst.up.castShadow = inst.fo.castShadow = true; wInst.shield.castShadow = wInst.mace.castShadow = true;
  const arms = [], qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), vA = new THREE.Vector3(), vB = new THREE.Vector3();
  for (let side = 0; side < 2; side++) for (let k = 0; k < 10; k++) {
    const s = side === 0 ? 1 : -1, al = ARM_ALPHA[k], idx = side * 10 + k;
    const sh = mk("sh" + idx, "chest", s * (4.3 + 0.06 * k), 15.1 + 0.3 * k, -0.2 - 0.04 * k);
    const beta = lerp(0.62, 0.2, k / 9), lz = lerp(0.12, -0.38, k / 9);
    vA.set(s * Math.cos(al), Math.sin(al), lz).normalize();
    // forearm: curve upward in the frontal plane (a fan's curved rib)
    vB.set(s * Math.cos(al + beta), Math.sin(al + beta), lz * 0.6 + 0.12).normalize();
    qDir(vA, qA); sh.quaternion.copy(qA);
    const el = new THREE.Object3D(); el.position.set(0, L1, 0); sh.add(el);
    qDir(vB, qB); el.quaternion.copy(qA).invert().multiply(qB);
    const wr = new THREE.Object3D(); wr.position.set(0, L2, 0); el.add(wr);
    // weapon node: the grip sits in the fist; orientation chosen in the root frame
    const name = ARM_WEAPON[k][side], wn = new THREE.Object3D(); wn.position.set(0, 0.85, 0); wr.add(wn);
    const out = lerp(0.45, 0.2, k / 9), fwd = lerp(0.45, 0.06, k / 9);
    const wq = new THREE.Quaternion();
    if (name === "bow") wq.setFromEuler(new THREE.Euler(0, s * 0.3, 0));
    else if (name === "shield") wq.setFromEuler(new THREE.Euler(0, s * 0.5, 0));
    else if (name === "discus") wq.setFromEuler(new THREE.Euler(0, s * 0.35, 0));
    else qDir(vA.set(s * out, 1, fwd).normalize(), wq);
    const wristQ = qB.clone();                                   // forearm orientation in the chest frame
    wn.quaternion.copy(wristQ).invert().multiply(wq);
    const slot = wCount[name]++;
    arms.push({ s, k, idx, sh, el, wr, wn, name, slot, q0: qA.clone(), q1: el.quaternion.clone(), qw: wn.quaternion.clone(), ph: idx * 2.17 + 0.5, spin: name === "discus" });
  }

  // ---------------------------------------------------------------- finish: height, uniforms, accents
  root.add(spine);
  const crownTop = NECK_Y + HEADS[0][1] * HP + 5.1 * HEADS[0][3] * HS;
  const baseH = crownTop, scale = 32 / baseH;
  root.scale.setScalar(scale); per.uHeight.value = 32; per.uBase.value = 0;
  const fig = {
    kind: "ravana", root, per, mat, nodes, heads, arms, height: 32, scale, tris, chest, neck, spine, hidden: 0, crownY: crownTop,
    anchors: { chest: new THREE.Vector3(0, 15.3, 3.4), base: new THREE.Vector3(0, 1, 0) },
    react: 0,          // 0..1 how shaken he is (set by the sequence)
    recoil: 0,         // lean back
    awake: true,
  };
  const invRoot = new THREE.Matrix4(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _qa = new THREE.Quaternion();
  const writeInst = (mesh, i, node) => { _m.multiplyMatrices(invRoot, node.matrixWorld); mesh.setMatrixAt(i, _m); };
  const cnt = {};
  fig.update = (dt, t) => {
    // idle: breathing, heads, arms, spin. react (0..1) stiffens it into flailing after the hit.
    const rc = fig.react, b = Math.sin(t * 1.15), sway = 1 + rc * 2.6;
    spine.rotation.set(-fig.recoil * 0.12 + 0.012 * Math.sin(t * 0.5), 0.03 * Math.sin(t * 0.37) + rc * 0.04 * Math.sin(t * 9), rc * 0.05 * Math.sin(t * 7.3));
    chest.scale.set(1 + 0.008 * b, 1 + 0.016 * b, 1 + 0.008 * b); chest.rotation.set(0.01 * b, 0, 0);
    for (const h of heads) {
      h.node.rotation.set(0.07 * Math.sin(t * 0.7 + h.phase) - fig.recoil * 0.3 + rc * 0.2 * Math.sin(t * 11 + h.phase), h.yaw + 0.11 * Math.sin(t * 0.43 + h.phase * 1.3) + rc * 0.25 * Math.sin(t * 6.4 + h.phase), h.roll + 0.03 * Math.sin(t * 0.9 + h.phase) + rc * 0.1 * Math.sin(t * 8 + h.phase));
    }
    for (const a of arms) {
      const sw = 0.045 * sway;
      _e.set(sw * Math.sin(t * 0.8 + a.ph), 0.5 * sw * Math.sin(t * 0.6 + a.ph * 1.3), sw * Math.sin(t * 0.9 + a.ph * 0.7)); _qa.setFromEuler(_e);
      a.sh.quaternion.copy(a.q0).multiply(_qa);
      _e.set(0.07 * sway * Math.sin(t * 1.1 + a.ph), 0, 0.06 * sway * Math.sin(t * 0.7 + a.ph * 2.0)); _qa.setFromEuler(_e);
      a.el.quaternion.copy(a.q1).multiply(_qa);
      if (a.spin) { _e.set(0, 0, t * 2.2 * (a.s > 0 ? 1 : -1)); _qa.setFromEuler(_e); a.wn.quaternion.copy(a.qw).multiply(_qa); }
    }
    root.updateMatrixWorld(true); invRoot.copy(root.matrixWorld).invert();
    for (const n of wnames) cnt[n] = 0;
    for (const a of arms) {
      writeInst(inst.up, a.idx, a.sh); writeInst(inst.fo, a.idx, a.el); writeInst(inst.ha, a.idx, a.wr);
      writeInst(wInst[a.name], a.slot, a.wn);
    }
    inst.up.instanceMatrix.needsUpdate = inst.fo.instanceMatrix.needsUpdate = inst.ha.instanceMatrix.needsUpdate = true;
    for (const n of wnames) wInst[n].instanceMatrix.needsUpdate = true;
  };
  fig.headWorld = (i, out) => { heads[i].node.updateWorldMatrix(true, false); return out.setFromMatrixPosition(heads[i].node.matrixWorld); };
  fig.hideHead = (i, on) => { const h = heads[i]; h.hidden = !on; h.node.visible = !!on; h.mesh && (h.mesh.visible = !!on); };
  fig.showAll = () => { for (let i = 0; i < heads.length; i++) fig.hideHead(i, true); };
  fig.setVisible = (v) => { root.visible = v; };
  fig.update(0, 0);
  return fig;
}

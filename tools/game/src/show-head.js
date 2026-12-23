// Ramlila show: the painted head (owner: show agent). One builder for all eleven faces: ten fierce Ravana faces (bulging eyes with glowing irises,
// angry brows, huge curled moustaches, tusks, tripundra) and Ram's serene one (lotus eyes, gentle brows, small smile, vaishnava tilak, tall mukut).
// Authored facing +Z, origin at the skull centre, 1 unit = 1 m at scale 1 (skull about 3.5 m wide, 4.2 m tall); the caller scales it to its slot.
import * as THREE from "three";
import { G, M4, aim, sweep, COL, TAU, radial, clamp } from "./show-kit.js";

const mix = (a, b, t) => { const A = new THREE.Color(a), B = new THREE.Color(b); return A.lerp(B, t).getHex(); };
const SK = { rx: 1.72, ry: 2.1, rz: 1.78, cy: 0.25 };
// z of the skull surface at (x, y): features are laid on it
const zS = (x, y) => SK.rz * Math.sqrt(Math.max(0.0001, 1 - (x / SK.rx) ** 2 - ((y - SK.cy) / SK.ry) ** 2));

// o: skin, cheek, q (detail 0.55..1), kind "ravana" | "ram", mood "roar" | "grin" | "smirk", crown "top" | "tall" | "std" | "low", gem, seed, moustache, tusks
export function addHead(M, o) {
  const q = o.q || 1, sg = (n) => Math.max(5, Math.round(n * q)), lo = q < 0.75;
  const ram = o.kind === "ram", skin = o.skin, dark = mix(skin, 0x000000, 0.28), cheekC = o.cheek || mix(skin, 0xffffff, ram ? 0.1 : 0.14);
  const sd = o.seed || 0, gem = o.gem || COL.vermilion;
  const metal = (extra) => Object.assign({ metal: 0.9, rough: 0.28, glow: 0.12, seed: sd }, extra);

  // ---- skull, jaw, cheeks, ears
  M.add(G.ell(SK.rx, SK.ry, SK.rz, sg(24), sg(16)), [0, SK.cy, 0], skin, { ao: 0.78, rough: 0.55 });
  M.add(G.ell(1.18, 0.95, 1.22, sg(18), sg(12)), [0, -1.55, 0.36], skin, { ao: 0.8, rough: 0.55 });
  for (const sx of [-1, 1]) {
    M.add(G.sph(ram ? 0.66 : 0.74, sg(12), sg(8)), [sx * 1.0, -0.62, 0.96], cheekC, { rough: 0.5 });
    M.add(G.ell(0.3, 0.78, 0.5, sg(10), sg(8)), [sx * 1.74, -0.05, -0.04, 0, 0, -sx * 0.12], dark, { rough: 0.6 });           // ear
    // earring: gold ring with a jewel
    M.add(G.tor(0.42, 0.1, sg(16), lo ? 4 : 6), [sx * 1.86, -1.05, 0, Math.PI / 2, 0, 0], COL.gold, metal());
    M.add(G.sph(0.16, lo ? 6 : 8, lo ? 4 : 6), [sx * 1.86, -1.5, 0], gem, { glow: 2.4, seed: sd + sx * 0.1, rough: 0.2 });
  }

  // ---- eyes
  const ex = ram ? 0.74 : 0.78, ey = ram ? 0.5 : 0.55, ez = ram ? 1.4 : 1.36;
  for (const sx of [-1, 1]) {
    if (ram) {
      M.add(G.ell(0.5, 0.3, 0.36, sg(12), sg(8)), [sx * ex, ey, ez + 0.02, 0, 0, -sx * 0.1], COL.cream, { rough: 0.35 });
      M.add(G.ell(0.2, 0.2, 0.12, 10, 8), [sx * (ex + 0.02), ey - 0.02, ez + 0.32], 0x0d0a08, { rough: 0.3, glow: 0.5, seed: sd });
      M.add(new THREE.SphereGeometry(0.52, sg(12), sg(5), 0, TAU, 0, Math.PI * 0.43), [sx * ex, ey - 0.02, ez + 0.01, 0.62, 0, -sx * 0.1, 1, 0.58, 0.8], skin, { rough: 0.55 });     // heavy lid
    } else {
      M.add(G.ell(0.53, 0.5, 0.5, sg(12), sg(8)), [sx * ex, ey, ez], COL.cream, { rough: 0.3 });
      M.add(G.ell(0.3, 0.3, 0.12, 10, 8), [sx * ex, ey - 0.02, ez + 0.47], mix(COL.saffron, 0xff4410, 0.35), { glow: 2.6, seed: sd + 0.3 + sx * 0.05, rough: 0.2 });
      M.add(G.ell(0.12, 0.13, 0.08, 8, 6), [sx * ex, ey - 0.02, ez + 0.56], 0x0d0807, { rough: 0.3 });
      // angry upper lid, slanted (inner end low)
      M.add(new THREE.SphereGeometry(0.56, sg(12), sg(5), 0, TAU, 0, Math.PI * 0.44), [sx * ex, ey + 0.02, ez - 0.01, 0.42, 0, sx * 0.28, 1, 1, 1], dark, { rough: 0.55 });
    }
  }
  // ---- brows
  const bz = (x, y) => zS(x, y) + 0.1;
  for (const sx of [-1, 1]) {
    const P = ram ? [[0.14, 1.0], [0.72, 1.18], [1.32, 1.05]] : [[0.1, 0.9], [0.72, 1.08], [1.4, 1.42]];
    M.add(sweep(P.map(([x, y]) => [sx * x, y, bz(x, y)]), (t) => (ram ? 0.12 : 0.27) * (0.6 + 0.9 * Math.sin(Math.PI * Math.min(1, t * 1.1 + 0.05))) + 0.05, 6, sg(14)), null, 0x120d0b, { rough: 0.7 });
  }
  // ---- nose
  M.add(G.ell(ram ? 0.3 : 0.38, ram ? 0.62 : 0.55, ram ? 0.44 : 0.5, sg(12), sg(9)), [0, -0.08, 1.78], skin, { rough: 0.5 });
  for (const sx of [-1, 1]) M.add(G.sph(ram ? 0.18 : 0.24, 8, 6), [sx * 0.27, -0.5, 1.9], skin, { rough: 0.5 });

  // ---- mouth
  const mood = o.mood || "grin";
  if (ram) {
    M.add(sweep([[-0.62, -1.08, 1.5], [-0.32, -1.24, 1.72], [0, -1.27, 1.76], [0.32, -1.24, 1.72], [0.62, -1.08, 1.5]], 0.1, 6, sg(10)), null, 0xb83a34, { rough: 0.4 });
  } else {
    const open = mood === "roar" ? 0.55 : mood === "grin" ? 0.34 : 0.14;
    M.add(G.ell(0.86, open, 0.52, sg(14), sg(8)), [0, -1.3 - open * 0.2, 1.46], 0x340a0e, { rough: 0.5 });
    M.add(sweep([[-0.98, -1.02, 1.46], [-0.5, -1.14, 1.72], [0, -1.12, 1.8], [0.5, -1.14, 1.72], [0.98, -1.02, 1.46]], 0.14, 6, sg(10)), null, 0xa8241b, { rough: 0.4 });
    M.add(sweep([[-0.84, -1.42 - open * 0.5, 1.5], [-0.42, -1.58 - open * 0.7, 1.7], [0, -1.62 - open * 0.8, 1.74], [0.42, -1.58 - open * 0.7, 1.7], [0.84, -1.42 - open * 0.5, 1.5]], 0.17, 6, sg(10)), null, 0xa8241b, { rough: 0.4 });
    if (mood !== "smirk") for (let i = lo ? -1 : -2; i <= (lo ? 1 : 2); i++) M.add(G.box(0.22, 0.26, 0.14, 0.04, 1), [i * 0.25, -1.28 - open * 0.04, 1.78 - Math.abs(i) * 0.04], COL.cream, { rough: 0.3 });
    if (o.tusks !== false) for (const sx of [-1, 1]) M.add(G.cone(0.15, 0.55, 8), [sx * 0.58, -1.58 - open * 0.5, 1.7, -0.25, 0, -sx * 0.12], COL.cream, { rough: 0.3 });
    M.add(G.cone(0.42, 1.0, sg(8)), [0, -2.12, 1.45, 0.45, 0, 0, 1, 1, 0.8], 0x120d0b, { rough: 0.7 });                                  // goatee
  }
  // ---- moustache (the big curled one)
  if (o.moustache !== false && !ram) {
    for (const sx of [-1, 1]) {
      const P = [[0.04, -0.62, 2.04], [0.55, -0.74, 1.98], [1.2, -0.72, 1.74], [1.78, -0.46, 1.34], [2.04, 0.0, 1.0], [2.0, 0.38, 0.86]];
      M.add(sweep(P.map(([x, y, z]) => [sx * x, y, z]), (t) => 0.27 * (1 - 0.85 * Math.pow(t, 1.2)) + 0.04, 7, sg(22)), null, 0x120d0b, { rough: 0.7 });
      M.add(G.sph(0.15, 8, 6), [sx * 2.0, 0.44, 0.84], COL.goldHi, metal());
    }
  }
  // ---- tilak
  if (ram) {
    for (const sx of [-1, 1]) M.add(sweep([[sx * 0.52, 1.62, zS(0.52, 1.62) + 0.03], [sx * 0.4, 1.36, zS(0.4, 1.36) + 0.04], [sx * 0.14, 1.1, zS(0.14, 1.1) + 0.04]], 0.07, 5, 10), null, COL.white, { rough: 0.5 });
    M.add(sweep([[0, 1.66, zS(0, 1.66) + 0.04], [0, 1.1, zS(0, 1.1) + 0.05]], 0.06, 5, 8), null, COL.red, { rough: 0.4 });
  } else {
    for (let i = 0; i < 3; i++) { const y = 1.17 + i * 0.14, xw = 0.72 - i * 0.04; M.add(sweep([[-xw, y, zS(xw, y) + 0.02], [0, y + 0.03, zS(0, y) + 0.04], [xw, y, zS(xw, y) + 0.02]], 0.045, 5, 8), null, COL.white, { rough: 0.5 }); }
  }

  // ---- crown
  const cr = o.crown || "std", gold = COL.gold, rim = COL.goldHi;
  const tilt = -0.14;
  if (ram) {
    // mukut: stacked gold tiers narrowing to a jewelled spire
    const pr = [[1.28, 0], [1.4, 0.25], [1.34, 0.55], [1.16, 0.62], [1.26, 0.82], [1.1, 1.05], [0.98, 1.3], [0.78, 1.38], [0.86, 1.58], [0.66, 1.9], [0.46, 2.3], [0.3, 2.62], [0.34, 2.72], [0.18, 2.9], [0.2, 3.1], [0.08, 3.32], [0.001, 3.44]];
    M.add(G.lathe(pr, sg(24)), [0, 1.42, -0.06, tilt, 0, 0], gold, metal({ glow: 0.2 }));
    for (const [y, r] of [[0.1, 1.4], [0.62, 1.2], [1.38, 0.82], [2.0, 0.55]]) M.add(G.tor(r, 0.07, sg(22), 5), [0, 1.42 + y * 0.99, -0.06 - y * 0.14, tilt, 0, 0], rim, metal());
    radial(9, (a, i) => { const r = 1.34; M.add(G.sph(0.14, 8, 6), [Math.sin(a) * r, 1.62, Math.cos(a) * r - 0.1], i % 2 ? COL.green : gem, { glow: 2.2, seed: sd + i * 0.07, rough: 0.2 }); });
    M.add(G.sph(0.22, 10, 8), [0, 3.5, -0.5], gem, { glow: 2.6, seed: sd + 0.5, rough: 0.2 });
    // petals around the brim
    radial(13, (a, i) => { M.add(G.extrude([[-0.2, 0], [-0.24, 0.3], [0, 0.66], [0.24, 0.3], [0.2, 0]], 0.12, 0.03, 3), [Math.sin(a) * 1.33, 1.68, Math.cos(a) * 1.33 - 0.08, -0.25, a, 0], rim, metal({ glow: 0.2 })); });
  } else {
    const cy = 1.78, big = cr === "top" ? 1.35 : cr === "tall" ? 1.15 : cr === "low" ? 0.78 : 0.95;
    M.add(G.cyl(1.46, 1.2, 0.74, sg(22)), [0, cy - 0.28, -0.1, tilt, 0, 0], COL.red, { rough: 0.5, glow: 0.05 });
    M.add(G.tor(1.34, 0.1, sg(20), 6), [0, cy - 0.28, -0.1, tilt, 0, 0], rim, metal());
    if (!lo) M.add(G.tor(1.12, 0.1, sg(20), 6), [0, cy + 0.44, -0.2, tilt, 0, 0], rim, metal());
    M.add(G.ell(1.16, 0.85, 1.18, sg(16), sg(8)), [0, cy + 0.5, -0.24, tilt, 0, 0], COL.red, { rough: 0.5 });
    // front jewel
    M.add(G.sph(0.26, 10, 8), [0, cy + 0.18, 1.3, 0, 0, 0, 1, 1.25, 0.7], gem, { glow: 2.8, seed: sd + 0.9, rough: 0.2 });
    const n = lo || cr === "low" ? 7 : 9;
    radial(n, (a, i) => {
      const front = 0.55 + 0.45 * Math.cos(a), h = big * (0.55 + 0.6 * front) * (1 + 0.08 * Math.sin(i * 2.3)), w = 0.3 + 0.07 * front;
      M.add(G.extrude([[-w, 0], [-w * 1.15, h * 0.4], [-w * 0.5, h * 0.78], [0, h], [w * 0.5, h * 0.78], [w * 1.15, h * 0.4], [w, 0]], 0.13, 0.035, 3), [Math.sin(a) * 1.18, cy + 0.38, Math.cos(a) * 1.18 - 0.2, tilt - 0.18, a, 0], gold, metal({ glow: 0.18 }));
      if (!lo || i % 2 === 0) M.add(G.sph(0.1, 5, 4), [Math.sin(a) * 1.26, cy + 0.38 + h * 0.5, Math.cos(a) * 1.26 - 0.2], i % 2 ? COL.green : gem, { glow: 2.0, seed: sd + i * 0.11, rough: 0.2 });
    });
    // finial
    const fh = cr === "top" ? 1.5 : 0.8;
    M.add(G.lathe([[0.001, 0], [0.34, 0.08], [0.26, 0.28], [0.34, 0.5], [0.16, 0.8], [0.12, fh * 0.8], [0.0012, fh]], sg(12)), [0, cy + 1.25, -0.3], gold, metal());
    M.add(G.sph(0.18, 8, 6), [0, cy + 1.25 + fh + 0.08, -0.3], gem, { glow: 2.6, seed: sd + 0.2, rough: 0.2 });
  }
  return M;
}

// the height (above the skull centre) of the topmost crown point, canonical units (used to normalise figure heights)
export const crownTop = (o) => (o.kind === "ram" ? 1.42 + 3.44 * 0.99 : 1.78 + 1.25 + (o.crown === "top" ? 1.5 : 0.8) + 0.26);

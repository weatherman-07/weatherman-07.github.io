// Ramlila show: the painted head (owner: show agent), second pass after iconography research (see report). One builder, two characters:
//   ravana  an imposing king-scholar: deep-set glowing eyes under a heavy brow ridge, upturned heavy moustache with gold ball tips, sideburns and goatee, two fangs,
//           tripundra with a red bindu (he was Shiva's devotee), long ear lobes with makara-style gold rings, a tall jewelled mukuta (tiers, flame petals, ear wings,
//           pearl strand). The main head wears the grandest crown.
//   ram     serene and noble: lotus-petal eyes lined with kajal, high bow-arched brows, a straight nose, a gentle smile, Vaishnava urdhva-pundra (white U with a red
//           centre line), makara-kundala, a tiered jewelled kirita-makuta with a lotus-bud finial.
// Authored facing +Z, origin at the skull centre, 1 unit = 1 m at scale 1 (skull about 3.5 m wide, 4.2 m tall); the caller scales it to its slot.
import * as THREE from "three";
import { G, M4, aim, sweep, COL, TAU, radial, clamp } from "./show-kit.js";

const mix = (a, b, t) => { const A = new THREE.Color(a), B = new THREE.Color(b); return A.lerp(B, t).getHex(); };
const SK = { rx: 1.72, ry: 2.1, rz: 1.78, cy: 0.25 };
const zS = (x, y) => SK.rz * Math.sqrt(Math.max(0.0001, 1 - (x / SK.rx) ** 2 - ((y - SK.cy) / SK.ry) ** 2));      // skull surface z at (x, y)
const BLACK = 0x120d0b;

// o: kind "ravana"|"ram", skin, q (detail 0.55..1), mood "roar"|"grin"|"smirk", crown "main"|"top"|"arc", gem, gem2, seed
export function addHead(M, o) {
  const q = o.q || 1, sg = (n) => Math.max(5, Math.round(n * q)), lo = q < 0.75;
  const ram = o.kind === "ram", skin = o.skin, dark = mix(skin, 0x000000, ram ? 0.22 : 0.32);
  const sd = o.seed || 0, gem = o.gem || COL.vermilion, gem2 = o.gem2 || COL.green;
  const metal = (extra) => Object.assign({ metal: 0.9, rough: 0.28, glow: 0.12, seed: sd }, extra);
  const jewel = (c, k = 2.4, e) => Object.assign({ glow: k, seed: sd + 0.3, rough: 0.2 }, e);

  // ---- skull, jaw, chin
  M.add(G.ell(ram ? 1.64 : SK.rx, SK.ry, ram ? 1.72 : SK.rz, sg(26), sg(18)), [0, SK.cy, 0], skin, { ao: 0.78, rough: 0.5 });
  if (ram) {
    M.add(G.ell(1.12, 0.98, 1.18, sg(18), sg(12)), [0, -1.5, 0.36], skin, { ao: 0.8, rough: 0.5 });
    M.add(G.sph(0.5, sg(10), sg(8)), [0, -2.2, 1.0], skin, { rough: 0.5 });
  } else {
    M.add(G.ell(1.34, 1.0, 1.26, sg(18), sg(12)), [0, -1.5, 0.3], skin, { ao: 0.78, rough: 0.5 });
    M.add(G.ell(0.72, 0.55, 0.8, sg(12), sg(8)), [0, -2.25, 0.95], skin, { rough: 0.5 });                                         // a strong chin
  }
  for (const sx of [-1, 1]) {
    M.add(G.sph(ram ? 0.62 : 0.66, sg(12), sg(8)), [sx * (ram ? 0.96 : 1.06), ram ? -0.5 : -0.3, 0.98], skin, { rough: 0.5 });   // cheek / cheekbone
    if (!ram) M.add(G.ell(0.6, 0.55, 0.5, sg(10), sg(7)), [sx * 1.1, -1.25, 0.72], dark, { rough: 0.55 });                                    // jowl
    // ear with a long lobe, and the ring (makara-kundala suggested as a gold ring with a curled snout and a jewel)
    M.add(G.ell(0.3, 0.8, 0.52, sg(10), sg(8)), [sx * 1.7, 0.0, -0.04, 0, 0, -sx * 0.12], dark, { rough: 0.6 });
    M.add(G.ell(0.2, 0.62, 0.3, sg(8), sg(6)), [sx * 1.76, -0.95, 0.02], dark, { rough: 0.6 });
    const ex = sx * 1.88;
    M.add(G.tor(ram ? 0.5 : 0.56, 0.11, sg(18), lo ? 4 : 6), [ex, -1.55, 0, Math.PI / 2, 0, 0], COL.gold, metal({ glow: 0.2 }));
    if (!lo) M.add(sweep([[ex, -1.05, 0.34], [ex, -1.2, 0.62], [ex, -1.42, 0.62], [ex, -1.45, 0.4]], 0.1, 6, 10), null, COL.goldHi, metal());      // the makara's curled snout
    M.add(G.sph(0.17, lo ? 6 : 8, lo ? 4 : 6), [ex, -2.05, 0], gem, jewel(gem, 2.4, { seed: sd + sx * 0.1 }));
  }

  // ---- eyes and brows
  if (ram) {
    for (const sx of [-1, 1]) {
      const x = sx * 0.78, y = 0.5, z = 1.38;
      M.add(G.ell(0.62, 0.23, 0.34, sg(14), sg(8)), [x, y, z, 0, 0, -sx * 0.1], COL.cream, { rough: 0.3 });                                  // the lotus-petal eye
      M.add(G.ell(0.2, 0.2, 0.1, 10, 8), [x + sx * 0.02, y - 0.02, z + 0.3], 0x0d0a08, { rough: 0.25, glow: 0.45, seed: sd });
      M.add(new THREE.SphereGeometry(0.5, sg(12), sg(5), 0, TAU, 0, Math.PI * 0.4), [x, y + 0.01, z + 0.01, 0.55, 0, -sx * 0.1, 1.15, 0.5, 0.8], skin, { rough: 0.5 });   // calm lid
      M.add(sweep([[sx * 0.22, y - 0.05, zS(0.22, y) + 0.06], [sx * 0.7, y + 0.15, zS(0.7, y + 0.15) + 0.14], [sx * 1.22, y + 0.12, zS(1.22, y + 0.12) + 0.1], [sx * 1.56, y + 0.0, zS(1.56, y) + 0.04]], (t) => 0.07 + 0.03 * Math.sin(t * 3), 5, sg(12)), null, BLACK, { rough: 0.6 });   // kajal line, tapering to the temple
      M.add(sweep([[sx * 0.14, 1.02, zS(0.14, 1.02) + 0.1], [sx * 0.7, 1.32, zS(0.7, 1.32) + 0.12], [sx * 1.3, 1.22, zS(1.3, 1.22) + 0.1], [sx * 1.55, 0.92, zS(1.55, 0.92) + 0.04]], (t) => 0.1 * Math.sin(Math.PI * (0.15 + 0.8 * t)) + 0.03, 5, sg(14)), null, BLACK, { rough: 0.6 });   // high bow-arched brow
    }
    M.add(G.ell(0.24, 0.64, 0.4, sg(10), sg(8)), [0, -0.05, 1.74], skin, { rough: 0.5 });                                                       // straight nose
    M.add(G.sph(0.19, 8, 6), [0, -0.5, 1.86], skin, { rough: 0.5 });
    for (const sx of [-1, 1]) M.add(G.sph(0.14, 6, 5), [sx * 0.2, -0.46, 1.8], skin, { rough: 0.5 });
    // lips: a gentle smile
    M.add(sweep([[-0.58, -1.06, 1.52], [-0.3, -1.2, 1.74], [0, -1.17, 1.8], [0.3, -1.2, 1.74], [0.58, -1.06, 1.52]], 0.1, 6, sg(10)), null, 0xa83a40, { rough: 0.4 });
    M.add(sweep([[-0.5, -1.2, 1.55], [-0.26, -1.4, 1.76], [0, -1.44, 1.8], [0.26, -1.4, 1.76], [0.5, -1.2, 1.55]], 0.13, 6, sg(10)), null, 0xc04a4e, { rough: 0.4 });
    // vaishnava tilak: two white strokes meeting at the nose bridge, a red line between
    for (const sx of [-1, 1]) M.add(sweep([[sx * 0.5, 1.68, zS(0.5, 1.68) + 0.04], [sx * 0.42, 1.4, zS(0.42, 1.4) + 0.05], [sx * 0.16, 1.1, zS(0.16, 1.1) + 0.05]], (t) => 0.1 - 0.05 * t, 5, 10), null, COL.white, { rough: 0.5 });
    M.add(sweep([[0, 1.7, zS(0, 1.7) + 0.05], [0, 1.1, zS(0, 1.1) + 0.06]], 0.06, 5, 8), null, COL.red, { rough: 0.4 });
  } else {
    const open = o.mood === "roar" ? 0.5 : o.mood === "grin" ? 0.3 : 0.1;
    M.add(G.ell(0.95, 0.3, 0.7, sg(12), sg(7)), [0, 0.9, 1.3, -0.1, 0, 0], dark, { rough: 0.55 });                                              // heavy brow shelf
    for (const sx of [-1, 1]) {
      const x = sx * 0.78, y = 0.5, z = 1.3;
      M.add(G.ell(0.48, 0.34, 0.44, sg(12), sg(8)), [x, y, z], 0xf0d9a8, { rough: 0.3 });
      M.add(G.ell(0.27, 0.27, 0.1, 10, 8), [x, y - 0.01, z + 0.4], mix(COL.saffron, 0xff4410, 0.4), { glow: 2.8, seed: sd + 0.3 + sx * 0.05, rough: 0.2 });
      M.add(G.ell(0.1, 0.12, 0.07, 8, 6), [x, y - 0.01, z + 0.48], 0x0d0807, { rough: 0.3 });
      M.add(new THREE.SphereGeometry(0.55, sg(12), sg(5), 0, TAU, 0, Math.PI * 0.46), [x, y + 0.03, z - 0.01, 0.46, 0, sx * 0.32, 1.02, 1, 1], dark, { rough: 0.55 });     // slanted upper lid
      M.add(G.ell(0.46, 0.13, 0.36, 10, 6), [x, y - 0.33, z + 0.1, -0.2, 0, 0], skin, { rough: 0.55 });                                          // lower lid
      M.add(sweep([[sx * 0.06, 0.95, zS(0.06, 0.95) + 0.22], [sx * 0.74, 1.22, zS(0.74, 1.22) + 0.26], [sx * 1.5, 1.68, zS(1.5, 1.68) + 0.12]], (t) => 0.3 * (0.55 + 0.9 * Math.sin(Math.PI * Math.min(1, t * 1.1 + 0.05))) + 0.05, 6, sg(14)), null, BLACK, { rough: 0.7 });  // the thick, angry brow
      // sideburn from the ear down the jaw
      M.add(sweep([[sx * 1.55, 0.35, 0.9], [sx * 1.52, -0.55, 1.1], [sx * 1.22, -1.4, 1.35], [sx * 0.75, -1.95, 1.55]], (t) => 0.26 * (1 - 0.6 * t) + 0.06, 6, sg(12)), null, BLACK, { rough: 0.7 });
    }
    // nose: aquiline bridge, bulbous tip, flared wings
    M.add(G.ell(0.24, 0.66, 0.34, sg(10), sg(8)), [0, 0.1, 1.72, 0.18, 0, 0], skin, { rough: 0.5 });
    M.add(G.ell(0.36, 0.34, 0.36, sg(10), sg(8)), [0, -0.4, 1.94], skin, { rough: 0.5 });
    for (const sx of [-1, 1]) M.add(G.sph(0.22, 8, 6), [sx * 0.3, -0.52, 1.84], skin, { rough: 0.5 });
    // mouth: lips, teeth, two fangs, goatee
    M.add(G.ell(0.84, open, 0.5, sg(14), sg(8)), [0, -1.3 - open * 0.2, 1.46], 0x340a0e, { rough: 0.5 });
    M.add(sweep([[-1.0, -1.04, 1.44], [-0.5, -1.15, 1.72], [0, -1.13, 1.8], [0.5, -1.15, 1.72], [1.0, -1.04, 1.44]], 0.15, 6, sg(10)), null, 0x9c2219, { rough: 0.4 });
    M.add(sweep([[-0.84, -1.42 - open * 0.5, 1.5], [-0.42, -1.58 - open * 0.7, 1.7], [0, -1.63 - open * 0.8, 1.74], [0.42, -1.58 - open * 0.7, 1.7], [0.84, -1.42 - open * 0.5, 1.5]], 0.18, 6, sg(10)), null, 0x9c2219, { rough: 0.4 });
    if (o.mood !== "smirk") for (let i = lo ? -1 : -2; i <= (lo ? 1 : 2); i++) M.add(G.box(0.22, 0.26, 0.14, 0.04, 1), [i * 0.25, -1.28 - open * 0.04, 1.78 - Math.abs(i) * 0.04], COL.cream, { rough: 0.3 });
    for (const sx of [-1, 1]) M.add(G.cone(0.14, 0.5, 7), [sx * 0.56, -1.5 - open * 0.5, 1.72, -0.2, 0, -sx * 0.1], COL.cream, { rough: 0.3 });   // the fangs
    M.add(G.cone(0.42, 1.0, sg(8)), [0, -2.2, 1.5, 0.5, 0, 0, 1, 1, 0.8], BLACK, { rough: 0.7 });
    // the great moustache, up-curled with gold ball tips
    for (const sx of [-1, 1]) {
      const P = [[0.04, -0.66, 2.06], [0.6, -0.8, 2.0], [1.3, -0.76, 1.76], [1.9, -0.45, 1.36], [2.18, 0.05, 1.0], [2.1, 0.5, 0.86]];
      M.add(sweep(P.map(([x, y, z]) => [sx * x, y, z]), (t) => 0.31 * (1 - 0.85 * Math.pow(t, 1.2)) + 0.04, 7, sg(22)), null, BLACK, { rough: 0.7 });
      M.add(G.sph(0.17, 8, 6), [sx * 2.1, 0.56, 0.84], COL.goldHi, metal());
    }
    // tripundra (three ash lines) and the red bindu
    for (let i = 0; i < 3; i++) { const y = 1.18 + i * 0.14, xw = 0.74 - i * 0.04; M.add(sweep([[-xw, y, zS(xw, y) + 0.02], [0, y + 0.03, zS(0, y) + 0.04], [xw, y, zS(xw, y) + 0.02]], 0.05, 5, 8), null, COL.white, { rough: 0.5 }); }
    M.add(G.sph(0.1, 6, 5), [0, 0.98, zS(0, 0.98) + 0.06], COL.vermilion, { rough: 0.4 });
  }

  // ---- crown
  const tilt = -0.14, gold = COL.gold, rim = COL.goldHi;
  if (ram) {
    // kirita-makuta: a jewelled band, then a tall tiered cone with fluted tiers, bead rings, flame petals and a lotus-bud finial
    const pr = [[1.3, 0], [1.4, 0.18], [1.33, 0.44], [1.1, 0.5], [1.2, 0.74], [1.0, 0.84], [0.88, 1.2], [0.66, 1.3], [0.7, 1.56], [0.48, 1.96], [0.3, 2.3], [0.34, 2.4], [0.18, 2.7], [0.22, 2.86], [0.1, 3.1], [0.001, 3.3]];
    const cone = G.lathe(pr, sg(30)), pp = cone.attributes.position;
    for (let i = 0; i < pp.count; i++) { const x = pp.getX(i), z = pp.getZ(i), a = Math.atan2(z, x), k = 1 + 0.045 * Math.cos(a * 14); pp.setX(i, x * k); pp.setZ(i, z * k); }
    cone.computeVertexNormals();
    M.add(cone, [0, 1.4, -0.06, tilt, 0, 0], gold, metal({ glow: 0.2 }));
    for (const [y, r] of [[0.16, 1.4], [0.5, 1.15], [0.86, 1.0], [1.3, 0.66], [1.7, 0.5], [2.36, 0.32]]) M.add(G.tor(r, 0.07, sg(22), 5), [0, 1.4 + y * 0.99, -0.06 - y * 0.14, tilt, 0, 0], rim, metal());
    radial(sg(11), (a, i) => { const r = 1.36; M.add(G.sph(0.12, 7, 5), [Math.sin(a) * r, 1.58, Math.cos(a) * r - 0.1], i % 2 ? gem2 : gem, jewel(gem, 2.2, { seed: sd + i * 0.07 })); });
    M.add(G.extrude([[-0.46, 0], [-0.55, 0.4], [-0.3, 0.86], [0, 1.1], [0.3, 0.86], [0.55, 0.4], [0.46, 0]], 0.16, 0.04, 3), [0, 1.62, 1.28, -0.1, 0, 0], rim, metal({ glow: 0.25 }));   // the front plate
    M.add(G.ell(0.2, 0.32, 0.1, 10, 8), [0, 2.0, 1.4], gem, jewel(gem, 2.8));                                                                    // shikhamani-style jewel
    M.add(G.sph(0.22, 10, 8), [0, 4.64, -0.5], gem, jewel(gem, 2.8, { seed: sd + 0.5 }));
    radial(sg(14), (a, i) => M.add(G.extrude([[-0.2, 0], [-0.25, 0.3], [0, 0.7], [0.25, 0.3], [0.2, 0]], 0.12, 0.03, 3), [Math.sin(a) * 1.34, 1.64, Math.cos(a) * 1.34 - 0.08, -0.25, a, 0], rim, metal({ glow: 0.2 })));
    for (const sx of [-1, 1]) { M.add(G.cyl(0.5, 0.5, 0.1, 14).rotateZ(Math.PI / 2), [sx * 1.46, 1.55, 0.2], gold, metal()); M.add(G.sph(0.17, 8, 6), [sx * 1.54, 1.55, 0.2], gem2, jewel(gem2, 2.2)); }   // ear discs of the crown
    return M;
  }
  const main = o.crown === "main", top = o.crown === "top", cy = 1.64, tall = o.tall || (main ? 0.62 : top ? 1.14 : 0.8);
  // band with a jewelled rim and bead borders
  M.add(G.cyl(1.52, 1.36, 0.72, sg(24)), [0, cy - 0.3, -0.1, tilt, 0, 0], gold, metal({ glow: 0.2 }));
  M.add(G.tor(1.5, 0.09, sg(24), 5), [0, cy - 0.3, -0.1, tilt, 0, 0], rim, metal());
  M.add(G.tor(1.38, 0.09, sg(24), 5), [0, cy + 0.42, -0.2, tilt, 0, 0], rim, metal());
  if (!lo) radial(16, (a, i) => M.add(G.sph(0.1, 6, 5), [Math.sin(a) * 1.44, cy + 0.12, Math.cos(a) * 1.44 - 0.16 + 0.04 * Math.cos(a)], i % 2 ? gem2 : gem, jewel(gem, 2.0, { seed: sd + i * 0.05 })));
  M.add(G.box(0.92, 0.74, 0.18, 0.06, 1), [0, cy - 0.02, 1.4, tilt + 0.1, 0, 0], rim, metal({ glow: 0.25 }));                                      // the front plate
  M.add(G.ell(0.28, 0.36, 0.12, 10, 8), [0, cy - 0.02, 1.52], gem, jewel(gem, 3.0, { seed: sd + 0.9 }));
  // fluted tiers up to a lotus-bud finial
  const tp = [[1.3, 0], [1.36, 0.26], [1.2, 0.74], [1.0, 1.2], [0.76, 1.66], [0.5, 2.0], [0.26, 2.3], [0.2, 2.5]].map(([r, y]) => [r, y * tall]);
  const tier = G.lathe(tp, sg(28)), tpp = tier.attributes.position;
  for (let i = 0; i < tpp.count; i++) { const x = tpp.getX(i), z = tpp.getZ(i), a = Math.atan2(z, x), k = 1 + 0.05 * Math.cos(a * 12); tpp.setX(i, x * k); tpp.setZ(i, z * k); }
  tier.computeVertexNormals();
  M.add(tier, [0, cy + 0.26, -0.2, tilt, 0, 0], gold, metal({ glow: 0.2 }));
  for (const y of [0.74, 1.4]) M.add(G.tor(1.12 - y * 0.26, 0.07, sg(22), 5), [0, cy + 0.26 + y * tall, -0.2 - y * 0.12, tilt, 0, 0], rim, metal());
  M.add(G.lathe([[0.001, 0], [0.28, 0.08], [0.22, 0.26], [0.3, 0.5], [0.14, 0.8], [0.001, 1.04]], sg(12)), [0, cy + 0.26 + 2.46 * tall, -0.2 - 0.26 * tall, tilt, 0, 0], rim, metal());
  M.add(G.sph(0.17, 8, 6), [0, cy + 0.26 + 3.56 * tall, -0.2 - 0.4 * tall], gem, jewel(gem, 2.8, { seed: sd + 0.2 }));
  // flame petals round the band (the front ones tallest), and the ear wings
  const n = lo ? 9 : 13;
  radial(n, (a, i) => {
    const front = 0.5 + 0.5 * Math.cos(a), h = (0.7 + 0.55 * front) * tall * (1 + 0.06 * Math.sin(i * 2.3)), w = 0.27 + 0.06 * front;
    M.add(G.extrude([[-w, 0], [-w * 1.15, h * 0.42], [-w * 0.5, h * 0.8], [0, h], [w * 0.5, h * 0.8], [w * 1.15, h * 0.42], [w, 0]], 0.13, 0.035, 3), [Math.sin(a) * 1.34, cy + 0.3, Math.cos(a) * 1.34 - 0.2, tilt - 0.16, a, 0], gold, metal({ glow: 0.18 }));
    if (!lo || i % 2 === 0) M.add(G.sph(0.09, 5, 4), [Math.sin(a) * 1.42, cy + 0.3 + h * 0.46, Math.cos(a) * 1.42 - 0.2], i % 2 ? gem2 : gem, jewel(gem, 2.0, { seed: sd + i * 0.11 }));
  });
  if (main) radial(lo ? 7 : 9, (a, i) => { const front = 0.5 + 0.5 * Math.cos(a), h = (1.0 + 0.7 * front) * 0.8; M.add(G.extrude([[-0.34, 0], [-0.4, h * 0.4], [-0.18, h * 0.8], [0, h], [0.18, h * 0.8], [0.4, h * 0.4], [0.34, 0]], 0.14, 0.035, 3), [Math.sin(a) * 1.06, cy + 0.7, Math.cos(a) * 1.06 - 0.28, tilt - 0.2, a, 0], rim, metal({ glow: 0.22 })); });
  if (o.parasol) addParasol(M, cy + 0.26 + 3.56 * tall + 0.1, -0.2 - 0.4 * tall, sg, sd);
  for (const sx of [-1, 1]) M.add(G.extrude([[0, 0], [0.4, 0.25], [0.74, 0.85], [0.5, 1.35], [0.1, 0.9]], 0.12, 0.03, 3), [sx * 1.4, cy - 0.1, 0.1, 0, sx * 0.45, -sx * 0.5, sx, 1, 1], rim, metal({ glow: 0.2 }));
  // pearl strand across the brow with a pendant
  M.add(sweep([[-1.36, cy - 0.58, 0.5], [-0.7, cy - 0.7, 1.28], [0, cy - 0.74, 1.46], [0.7, cy - 0.7, 1.28], [1.36, cy - 0.58, 0.5]], 0.065, 5, sg(14)), null, COL.cream, { rough: 0.35 });
  if (!lo) for (const x of [-0.6, 0, 0.6]) M.add(G.sph(0.11, 6, 5), [x, cy - 0.84, 1.38], COL.cream, { rough: 0.3 });
  return M;
}

// the royal parasol (chatra) that shelters the apex head: a gilded pole, a striped dome with a pearl fringe and a finial (the Kangra Ravana sits under one; it stands
// in for the folk-tradition donkey head, see the report). y0 / z0: where the crown's finial ends.
function addParasol(M, y0, z0, sg, sd) {
  const metal = { metal: 0.9, rough: 0.28, glow: 0.14, seed: sd }, R = 2.5, H = 1.15, py = y0 + 0.9;
  M.add(G.cyl(0.12, 0.09, 1.1, 8), [0, y0, z0], COL.goldDk, metal);
  const dome = G.lathe([[0.001, H], [0.4, H - 0.03], [1.1, H - 0.25], [1.8, H - 0.62], [R, H - 0.92], [R + 0.14, H - 1.04], [R - 0.08, H - 1.1]], sg(28));
  M.add(dome, [0, py, z0], (x, y, z) => (Math.floor(((Math.atan2(z - z0, x) + Math.PI) / TAU) * 12) % 2 ? COL.vermilion : COL.goldHi), { rough: 0.45, metal: 0.35, glow: 0.12, seed: sd });
  M.add(G.tor(R, 0.09, sg(28), 5), [0, py + H - 1.0, z0], COL.gold, metal);
  radial(sg(22), (a, i) => { const x = Math.sin(a) * (R + 0.05), z = Math.cos(a) * (R + 0.05) + z0; for (let k = 0; k < 3; k++) M.add(G.sph(0.09 - k * 0.012, 5, 4), [x, py + H - 1.2 - k * 0.26, z], COL.cream, { rough: 0.3 }); });
  M.add(G.sph(0.22, 8, 6), [0, py + H + 0.14, z0], COL.goldHi, metal);
  M.add(G.cone(0.12, 0.6, 6), [0, py + H + 0.2, z0], COL.goldHi, metal);
}

// height of the topmost crown point above the skull centre (canonical units)
export const crownTop = (o) => (o.kind === "ram" ? 1.4 + 3.3 * 0.99 : 1.64 + 0.26 + 3.56 * (o.tall || (o.crown === "main" ? 0.62 : o.crown === "top" ? 1.14 : 0.8)) + 0.2 + (o.parasol ? 2.5 : 0));

// Things for the Mathura match: the elephant Kuvalayapida, Kamsa's royal dais, the arena dressing, Govardhan hill,
// cows and a bull, the crane demon's head, the whirlwind demon, butter pots, a crown and floating music notes.
// Procedural; geometry is merged per part and vertex coloured. dispose() frees everything made here.
import * as THREE from "three";
import { part, merge } from "./arena-props.js";

const PI = Math.PI, TAU = PI * 2;

const sph = (r, w = 12, h = 9) => new THREE.SphereGeometry(r, w, h);
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
const cyl = (a, b, h, n = 12, open = false) => new THREE.CylinderGeometry(a, b, h, n, 1, open);
const cone = (r, h, n = 10) => new THREE.ConeGeometry(r, h, n);
const tor = (r, t, arc = TAU, seg = 24) => new THREE.TorusGeometry(r, t, 6, seg, arc);
const dome = (r) => new THREE.SphereGeometry(r, 16, 8, 0, TAU, 0, PI / 2);

export function createMathuraProps() {
  const geos = [], mats = [], texs = [];
  const own = (list, x) => { list.push(x); return x; };
  const std = (o = {}) => own(mats, new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, roughness: 0.75, emissive: 0x000000, side: THREE.DoubleSide }, o)));
  const lit = (m, k = 0.24) => { m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * ${k.toFixed(2)};`); }; m.customProgramCacheKey = () => "mathura-" + k; return m; };
  const soft = lit(std()), gilt = lit(std({ roughness: 0.32, metalness: 0.65 }), 0.3);
  const mesh = (parts, mat = soft) => { const m = new THREE.Mesh(own(geos, merge(parts)), mat); m.castShadow = true; return m; };
  const group = (...children) => { const g = new THREE.Group(); if (children.length) g.add(...children); return g; };
  const cache = new Map();
  // a shared mesh: the geometry is built once, every call returns a new light object
  const made = (key, build, mat = soft) => { let g = cache.get(key); if (!g) cache.set(key, g = own(geos, merge(build()))); const m = new THREE.Mesh(g, mat); m.castShadow = true; return m; };

  // ------------------------------------------------------------------ small things
  const matki = () => group(made("matki", () => [
    part(sph(0.26), 0xa85a2a, { s: [1, 0.9, 1], p: [0, 0.2, 0] }),
    part(cyl(0.13, 0.16, 0.1), 0x8a461c, { p: [0, 0.44, 0] }),
    part(tor(0.15, 0.028), 0xd08a4a, { r: [PI / 2, 0, 0], p: [0, 0.5, 0] }),
    part(sph(0.14), 0xfffdf0, { s: [1.05, 0.7, 1.05], p: [0, 0.52, 0] }),
    part(sph(0.07), 0xffffff, { p: [0.06, 0.6, 0.02] }),
    part(tor(0.262, 0.018), 0xfff0c0, { r: [PI / 2, 0, 0], p: [0, 0.22, 0] }),
    part(sph(0.04), 0xe0243c, { p: [0, 0.22, -0.26] }),
  ]));
  const splat = () => group(made("splat", () => [
    part(cyl(0.9, 0.95, 0.03, 18), 0xfffbe8), ...[0, 1, 2, 3, 4, 5, 6].map((k) => part(sph(0.2 + (k % 3) * 0.07), 0xfff6da, { s: [1, 0.18, 1], p: [Math.cos(k * 0.9) * 0.95, 0.02, Math.sin(k * 0.9) * 0.95] })),
  ]));

  const crown = () => group(made("crown", () => [
    part(cyl(0.19, 0.19, 0.09, 16, true), 0xecb33a, { p: [0, 0.05, 0] }),
    part(cyl(0.13, 0.17, 0.16), 0xf2c450, { p: [0, 0.17, 0] }),
    part(cyl(0.08, 0.12, 0.12), 0xecb33a, { p: [0, 0.3, 0] }),
    part(sph(0.05), 0xffd86a, { p: [0, 0.39, 0] }),
    part(sph(0.045), 0xd0102c, { p: [0, 0.14, -0.17] }),
    ...[...Array(10).keys()].map((k) => part(cone(0.03, 0.11, 6), 0xffd060, { p: [Math.sin((k / 10) * TAU) * 0.18, 0.14, Math.cos((k / 10) * TAU) * 0.18] })),
  ], gilt));

  const cowParts = (hide, patch, horn, hump) => [
    part(sph(0.5), hide, { s: [0.85, 0.85, 1.35], p: [0, 0.95, 0.05] }),
    part(sph(0.22), patch, { s: [1, 0.8, 1.2], p: [0.3, 1.12, 0.22] }), part(sph(0.18), patch, { s: [1, 0.9, 1.2], p: [-0.34, 0.92, -0.2] }),
    part(sph(hump), hide, { p: [0, 1.35, -0.32] }),
    part(sph(0.3), hide, { s: [0.9, 1, 1.05], p: [0, 1.25, -0.78] }),
    part(sph(0.17), 0xe8a0a0, { s: [1.1, 0.8, 0.9], p: [0, 1.12, -1.03] }),
    ...[-1, 1].flatMap((s) => [
      part(sph(0.045), 0x181008, { p: [s * 0.13, 1.32, -1.03] }),
      part(cone(0.06, 0.34, 7), horn, { r: [0, 0, -s * 0.7], p: [s * 0.24, 1.55, -0.74] }),
      part(sph(0.1), hide, { s: [1.6, 0.55, 0.7], p: [s * 0.33, 1.28, -0.7] }),
      part(cyl(0.11, 0.08, 0.66, 8), hide, { p: [s * 0.27, 0.33, -0.42] }), part(cyl(0.11, 0.08, 0.66, 8), hide, { p: [s * 0.27, 0.33, 0.52] }),
      part(cyl(0.09, 0.1, 0.1, 8), 0x2a1c12, { p: [s * 0.27, 0.05, -0.42] }), part(cyl(0.09, 0.1, 0.1, 8), 0x2a1c12, { p: [s * 0.27, 0.05, 0.52] }),
    ]),
    part(cyl(0.035, 0.035, 0.8, 6), hide, { r: [0.35, 0, 0], p: [0, 0.75, 0.82] }), part(sph(0.1), patch, { s: [0.8, 1.3, 0.8], p: [0, 0.36, 0.95] }),
    part(tor(0.27, 0.05), 0xff8a1a, { r: [0.5, 0, 0], p: [0, 1.12, -0.55] }), part(sph(0.085), 0xecb33a, { p: [0, 0.88, -0.72] }),
  ];
  const cow = () => group(made("cow", () => cowParts(0xfbf6ea, 0xb87a48, 0x8a7458, 0.2)));
  const bull = () => group(made("bull", () => cowParts(0x3a2622, 0x1c1210, 0xece0c0, 0.34)));

  // Bakasura: a giant crane's head and neck; the two halves of the beak are separate so it can be forced apart
  const crane = () => {
    const head = made("crane-head", () => [
      part(cyl(0.34, 0.5, 2.4), 0xf2f4f6, { r: [-0.9, 0, 0], p: [0, -0.75, 0.9] }),
      part(sph(0.6), 0xf8fafc, { s: [1, 1, 1.15] }),
      ...[-1, 1].flatMap((s) => [part(sph(0.14), 0xffd21a, { p: [s * 0.46, 0.18, -0.38] }), part(sph(0.07), 0xd0102c, { p: [s * 0.56, 0.19, -0.46] }), part(box(0.34, 0.07, 0.1), 0x20242c, { r: [0, 0, s * 0.45], p: [s * 0.42, 0.4, -0.42] })]),
      ...[-2, -1, 0, 1, 2].map((k) => part(cone(0.07, 0.7, 6), 0xc8d2dc, { r: [0.9, 0, k * 0.16], p: [k * 0.13, 0.55, 0.38] })),
    ]);
    const jaw = (up) => made("crane-jaw" + up, () => [part(cone(0.34, 2.2, 8), up > 0 ? 0xf0a020 : 0xd88a10, { r: [-PI / 2, 0, 0], s: [1, 0.55, 1], p: [0, 0, -1.1] })]);
    const top = jaw(1), bottom = jaw(-1);
    top.position.set(0, 0.04, -0.5); bottom.position.set(0, -0.24, -0.5);
    const g = group(head, top, bottom);
    g.userData.open = (u) => { top.rotation.x = 0.5 * u; bottom.rotation.x = -0.5 * u; };
    return g;
  };

  // Trinavarta: a funnel of spinning rings of dust
  const whirlwind = () => {
    const dust = own(mats, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }));
    const g = group();
    for (let i = 0; i < 9; i++) {
      const r = 0.35 + i * 0.19;
      const ring = made("twist" + i, () => [part(tor(r, 0.1 + i * 0.012, PI * 1.7), i & 1 ? 0xb89a70 : 0x8a7458, { r: [PI / 2, 0, 0] }), part(sph(0.13 + i * 0.01), 0x6a5238, { p: [r, 0.12, 0] })], dust);
      ring.position.y = 0.25 + i * 0.46; g.add(ring);
    }
    for (const s of [-1, 1]) g.add(made("twist-eye" + s, () => [part(sph(0.17), 0xff3a1a, { p: [s * 0.45, 3.2, -1.5] })]));
    g.userData.spin = (t) => g.children.forEach((o, i) => { if (i < 9) { o.rotation.y = t * (14 - i * 0.6) + i; o.position.x = Math.sin(t * 5 + i * 0.6) * 0.09 * i; } });
    return g;
  };

  // Govardhan: a green hill with rocks, trees and a little shrine, lifted on one finger
  const govardhan = () => group(made("hill", () => {
    let seed = 5; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const out = [part(new THREE.ConeGeometry(2.6, 1.7, 14), 0x4a8a3a, { p: [0, 0.85, 0], flat: true }), part(new THREE.ConeGeometry(1.7, 1.5, 11), 0x5a9a44, { p: [-0.55, 1.35, 0.2], flat: true }),
      part(new THREE.ConeGeometry(1.3, 1.1, 9), 0x3f7a32, { p: [0.95, 1.05, -0.3], flat: true }), part(new THREE.ConeGeometry(2.65, 0.9, 14), 0x7a5a3a, { r: [PI, 0, 0], p: [0, -0.42, 0], flat: true })];
    for (let i = 0; i < 26; i++) { const a = r() * TAU, d = 0.5 + r() * 1.8, y = 1.55 - d * 0.55; out.push(part(cyl(0.05, 0.07, 0.3, 5), 0x5a3a1c, { p: [Math.cos(a) * d, y, Math.sin(a) * d] }), part(sph(0.24, 7, 6), i % 3 ? 0x2f7a2a : 0x56a83a, { p: [Math.cos(a) * d, y + 0.33, Math.sin(a) * d], flat: true })); }
    for (let i = 0; i < 14; i++) { const a = r() * TAU; out.push(part(new THREE.IcosahedronGeometry(0.22 + r() * 0.2, 0), 0x8a7a68, { p: [Math.cos(a) * (1.6 + r() * 0.8), 0.1 + r() * 0.4, Math.sin(a) * (1.6 + r() * 0.8)], flat: true })); }
    out.push(part(box(0.4, 0.35, 0.4), 0xf4ead0, { p: [-0.5, 2.2, 0.2] }), part(cone(0.32, 0.5, 4), 0xd0502a, { p: [-0.5, 2.62, 0.2] }));
    return out;
  }));

  // ------------------------------------------------------------------ the elephant
  function elephant() {
    const SKIN = 0x7c7480, DARK = 0x645c68, PINK = 0xb08a8c;
    const root = group(), body = group(); root.add(body);
    body.add(made("el-body", () => [
      part(sph(1.35, 18, 13), SKIN, { s: [1, 0.98, 1.3], p: [0, 2.55, 0.25] }),
      part(sph(1.0), SKIN, { p: [0, 2.9, -0.75] }),
      // a saddle cloth draped over the back, gold-edged, with a small cushion
      part(new THREE.SphereGeometry(1.4, 18, 7, 0, TAU, 0, PI * 0.3), 0xa3101c, { s: [1, 0.99, 1.2], p: [0, 2.55, 0.3] }),
      part(tor(1.133, 0.06, TAU, 30), 0xecb33a, { r: [PI / 2, 0, 0], s: [1, 1.2, 1], p: [0, 3.37, 0.3] }),
      part(sph(0.5), 0x8a1c30, { s: [1, 0.45, 1.1], p: [0, 3.95, 0.4] }), part(tor(0.46, 0.05), 0xecb33a, { r: [PI / 2, 0, 0], p: [0, 3.98, 0.4] }),
    ]));
    const head = group(made("el-head", () => [
      part(sph(0.82, 16, 12), SKIN, { s: [1, 1.1, 0.95] }),
      part(sph(0.42), SKIN, { p: [-0.3, 0.55, -0.15] }), part(sph(0.42), SKIN, { p: [0.3, 0.55, -0.15] }),
      part(box(0.55, 0.85, 0.06), 0xecb33a, { r: [-0.25, 0, 0], p: [0, 0.3, -0.8] }), part(sph(0.11), 0xd0102c, { p: [0, 0.35, -0.86] }),
      ...[-1, 1].flatMap((s) => [part(sph(0.09), 0x14080a, { p: [s * 0.44, 0.1, -0.68] }), part(sph(0.03), 0xff3a1a, { p: [s * 0.46, 0.12, -0.76] }), part(box(0.4, 0.09, 0.1), DARK, { r: [0, 0, s * 0.5], p: [s * 0.42, 0.3, -0.7] })]),
    ]));
    head.position.set(0, 3.0, -1.6); body.add(head);
    const ears = [-1, 1].map((s) => {
      const e = group(made("el-ear" + s, () => [part(sph(0.85), DARK, { s: [1, 1.1, 0.12], p: [s * 0.72, -0.1, 0] }), part(sph(0.62), PINK, { s: [1, 1.1, 0.12], p: [s * 0.66, -0.12, -0.07] })]));
      e.position.set(s * 0.55, 0.15, 0.15); head.add(e); return e;
    });
    const trunk = []; let at = head;
    for (let i = 0; i < 7; i++) {
      const r = 0.34 - i * 0.033, seg = group(made("el-trunk" + i, () => [part(cyl(r, r - 0.03, 0.44, 10), i & 1 ? SKIN : DARK, { p: [0, -0.2, 0] }), part(sph(r - 0.028), SKIN, { p: [0, -0.42, 0] })]));
      seg.position.set(0, i ? -0.4 : -0.3, i ? 0 : -0.66); at.add(seg); trunk.push(seg); at = seg;
    }
    const tusks = [-1, 1].map((s) => {
      const t = group(made("el-tusk" + s, () => [part(new THREE.TorusGeometry(0.85, 0.11, 7, 14, PI * 0.42), 0xf8f0da, { r: [0, -PI / 2, PI * 1.08], p: [0, 0.72, -0.12] }), part(cone(0.09, 0.3, 8), 0xfffaf0, { r: [-1.85, 0, 0], p: [0, 0.15, -0.88] }), part(tor(0.135, 0.045), 0xecb33a, { r: [1.1, 0, 0], p: [0, -0.1, -0.1] })]));
      t.position.set(s * 0.4, -0.42, -0.62); head.add(t); return t;
    });
    const legs = [[-0.78, -0.7], [0.78, -0.7], [-0.78, 1.2], [0.78, 1.2]].map(([x, z], i) => {
      const leg = group(made("el-leg", () => [part(cyl(0.42, 0.36, 1.75, 12), SKIN, { p: [0, -0.85, 0] }), part(cyl(0.4, 0.44, 0.22, 12), DARK, { p: [0, -1.74, 0] }), part(tor(0.4, 0.05), 0xecb33a, { r: [PI / 2, 0, 0], p: [0, -1.45, 0] }),
        ...[-1, 0, 1].map((k) => part(sph(0.1), 0xf0e8d8, { p: [k * 0.2, -1.76, -0.4] }))]));
      leg.position.set(x, 1.85, z); body.add(leg); return leg;
    });
    const tail = group(made("el-tail", () => [part(cyl(0.11, 0.06, 1.5, 8), SKIN, { p: [0, -0.7, 0] }), part(sph(0.17), 0x2a2428, { s: [0.8, 1.6, 0.8], p: [0, -1.55, 0] })]));
    tail.position.set(0, 3.0, 1.95); tail.rotation.x = -0.35; body.add(tail);
    root.userData = {
      tusks, tail,
      // walk: how fast the legs go (0 = standing); rear: trunk raised to trumpet (0..1)
      pose(t, walk = 0, rear = 0) {
        legs.forEach((l, i) => { l.rotation.x = Math.sin(t * 7 + (i === 0 || i === 3 ? 0 : PI)) * 0.42 * walk; });
        ears.forEach((e, i) => { e.rotation.y = (i ? -1 : 1) * (0.28 + Math.sin(t * (walk ? 8 : 2.4)) * 0.22 + rear * 0.3); });
        trunk.forEach((seg, i) => { seg.rotation.x = (i ? 0.02 : 0.25) + rear * (i < 2 ? 0.75 : 0.34) + Math.sin(t * 2.6 - i * 0.55) * 0.07; seg.rotation.z = Math.sin(t * 1.9 - i * 0.6) * 0.09; });
        head.rotation.x = rear * 0.28 + Math.sin(t * 7) * 0.04 * walk;
      },
    };
    root.userData.pose(0);
    return root;
  }

  // ------------------------------------------------------------------ Kamsa's dais and the festival dressing
  /** stands north of the sand; `floor` is its height, the throne is at local z = -0.7 */
  function dais(floor) {
    const g = group();
    g.add(mesh([
      part(box(6.2, floor, 2.6), 0xd8b684, { p: [0, floor / 2, 0] }),
      part(box(6.4, 0.16, 2.8), 0xf0dcae, { p: [0, floor - 0.06, 0] }),
      part(box(6.3, 0.24, 2.7), 0x8a1c30, { p: [0, floor * 0.5, 0] }),
      ...[...Array(9).keys()].map((i) => part(sph(0.14), 0xecb33a, { p: [-2.8 + i * 0.7, floor * 0.5, 1.37] })),
      part(box(2.3, floor * 0.66, 0.4), 0xc8a272, { p: [0, floor * 0.33, 1.5] }), part(box(2.3, floor * 0.33, 0.4), 0xd8b684, { p: [0, floor * 0.165, 1.9] }),
      part(box(1.1, 0.05, 1.5), 0xa3101c, { p: [0, floor + 0.03, 0.4] }),
      ...[-2.85, 2.85].map((x) => part(cyl(0.13, 0.16, 5.0), 0x8a1c30, { p: [x, floor + 2.5, -0.9] })),
      ...[-2.85, 2.85].map((x) => part(cyl(0.13, 0.16, 5.0), 0x8a1c30, { p: [x, floor + 2.5, 0.9] })),
      part(box(6.3, 0.18, 2.4), 0xa3101c, { p: [0, floor + 5.05, 0] }),
      ...[...Array(13).keys()].map((i) => part(cone(0.24, 0.42, 4), i & 1 ? 0xecb33a : 0xa3101c, { r: [PI, 0, 0], p: [-3 + i * 0.5, floor + 4.78, 1.2] })),
      part(dome(1.0), 0xecb33a, { p: [0, floor + 5.14, 0] }), part(cone(0.13, 0.55, 8), 0xffd86a, { p: [0, floor + 6.38, 0] }),
      ...[-2.4, 2.4].flatMap((x) => [part(dome(0.45), 0xecb33a, { p: [x, floor + 5.14, 0] }), part(sph(0.1), 0xffd86a, { p: [x, floor + 5.66, 0] })]),
    ]));
    // the throne: lion legs, a high back and a sunburst
    g.add(mesh([
      part(box(1.5, 0.55, 0.95), 0xecb33a, { p: [0, floor + 0.3, -0.72] }),
      part(box(1.3, 0.14, 0.85), 0xa3101c, { p: [0, floor + 0.64, -0.68] }),
      part(box(1.5, 1.6, 0.18), 0xecb33a, { p: [0, floor + 1.35, -1.18] }), part(box(1.15, 1.25, 0.06), 0x8a1c30, { p: [0, floor + 1.3, -1.07] }),
      part(cyl(0.75, 0.75, 0.14, 24), 0xffd060, { r: [PI / 2, 0, 0], p: [0, floor + 2.25, -1.22] }),
      ...[-1, 1].flatMap((s) => [part(box(0.22, 0.55, 0.9), 0xecb33a, { p: [s * 0.85, floor + 0.75, -0.72] }), part(sph(0.19), 0xf2c450, { p: [s * 0.85, floor + 1.1, -0.32] })]),
    ], gilt));
    return g;
  }

  // garland strings, flags and ribbons round the arena, as the text describes it (10.42.33)
  function dressing(floor) {
    const flower = [0xff8a1a, 0xffc21a, 0xfff6e6, 0xe0243c], out = [];
    const spans = [];
    for (let a = 100; a < 262; a += 18) spans.push(a);
    for (const a0 of spans) {
      for (let i = 0; i <= 14; i++) {
        const u = i / 14, a = (a0 + u * 18) * PI / 180, r = 10.9, y = floor + 2.7 - Math.sin(u * PI) * 0.75;
        out.push(part(sph(0.12, 7, 6), flower[(i + (a0 / 18 | 0)) % 4], { p: [Math.sin(a) * r, y, Math.cos(a) * r] }));
      }
      const a = a0 * PI / 180, x = Math.sin(a) * 10.9, z = Math.cos(a) * 10.9;
      out.push(part(cyl(0.05, 0.05, 3.4, 6), 0x7a4a24, { p: [x, floor + 1.7, z] }), part(sph(0.11), 0xecb33a, { p: [x, floor + 3.45, z] }),
        part(cone(0.34, 1.0, 3), a0 % 36 ? 0xff8a18 : 0x1f8a55, { r: [0, 0, -PI / 2], s: [1, 1, 0.14], p: [x + 0.52, floor + 3.1, z] }));
    }
    return group(mesh(out));
  }

  // a floating music note
  let noteTex = null;
  function note() {
    if (!noteTex) {
      const c = document.createElement("canvas"); c.width = c.height = 128;
      const g = c.getContext("2d"); g.font = "900 104px serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round";
      g.lineWidth = 12; g.strokeStyle = "#3a2400"; g.strokeText("\u266B", 64, 68); g.fillStyle = "#ffe27a"; g.fillText("\u266B", 64, 68);
      noteTex = own(texs, new THREE.CanvasTexture(c)); noteTex.colorSpace = THREE.SRGBColorSpace;
    }
    const s = new THREE.Sprite(own(mats, new THREE.SpriteMaterial({ map: noteTex, transparent: true, depthWrite: false, fog: false, toneMapped: false })));
    s.scale.set(0.8, 0.8, 1);
    return s;
  }

  return {
    matki, splat, crown, cow, bull, crane, whirlwind, govardhan, elephant, dais, dressing, note,
    dispose() { for (const list of [geos, mats, texs]) { for (const x of list) x.dispose(); list.length = 0; } cache.clear(); },
  };
}

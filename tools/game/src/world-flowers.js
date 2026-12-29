// Flowers everywhere: marigold beds in stone planters, wildflower meadows, hibiscus / jasmine / oleander bushes, bougainvillea spilling over walls,
// frangipani trees, lotus on the ponds and in the stepwell, and marigold garlands. Everything is instanced, sways in the wind, and carries an
// emissive hint (flower heads glow a little in lamp light). Heads are flagged by a vertex mask and tinted per instance.
import * as THREE from "three";
import { Mesher, finish, mulberry32, sstep, lerp, clamp, TAU } from "./world-util.js";
import { L, ZONES, WL, ROADS, ARENA, ARENA_AXIS, ARENA_GATES, COL, arenaAt } from "./world-layout.js";
import { C } from "./world-gopuram.js";
import { getWind, WIND_PARS } from "./world-wind.js";
import { soup } from "./world-foliage.js";

const proto = (seed) => new Mesher({ ground: () => -999, seed, def: { jit: 0, aob: 0, gao: 0, dirt: 0, vari: 0, moss: 0, wet: 0, bev: 0 } });
const W = 0xffffff, STEM = 0x2c5a24, LEAF = 0x2a5a22, LEAF2 = 0x336a2a;

// how the flowers move; wp = world position, ip_ = instance origin
const MOVE = {
  plant: `float h_ = max(wp.y - ip_.y, 0.0); wp.xz += lean_ * h_ * 0.26; wp.xz += sin(uTime * 4.1 + dot(transformed, vec3(8.0, 5.0, 7.0)) + ph_) * 0.022 * h_ * (0.3 + uWind.z);
    wp.xz += vec2(sin(uTime * 2.1 + ph_ * 2.0 + transformed.y * 3.0), cos(uTime * 1.7 + ph_ * 3.0 + transformed.x * 3.0)) * 0.02 * min(h_, 1.0);
    wp.xyz = plantBend(wp.xyz, ip_.xz, min(h_, 1.0));`,
  tree: `float h_ = max(wp.y - ip_.y, 0.0) / 3.5; wp.xz += lean_ * h_ * h_ * 0.16; wp.xyz += sin(uTime * 3.6 + dot(transformed, vec3(8.0, 5.0, 7.0)) + ph_) * 0.014 * uWind.z * h_;`,
  hang: `wp.xz += lean_ * 0.07;`,
  still: ``,
};
function flowerMaterial(env, mode) {
  const wind = getWind(env);
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.8 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, wind.U);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float aMask; attribute vec3 aTint; varying float vMask; varying vec3 vTint;\n" + WIND_PARS)
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvMask = aMask; vTint = aTint;")
      .replace("#include <project_vertex>", `
      vec4 wp = instanceMatrix * vec4(transformed, 1.0); vec3 ip_ = instanceMatrix[3].xyz;
      float ph_ = ip_.x * 0.21 + ip_.z * 0.17; vec2 lean_ = windLean(ip_.xz, ph_);
      { ${MOVE[mode]} }
      vec4 mvPosition = modelViewMatrix * wp;
      gl_Position = projectionMatrix * mvPosition;`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vMask; varying vec3 vTint; uniform float uDay;")
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vTint * (0.25 + 0.75 * diffuseColor.r), vMask);")
      .replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal = normalize(vNormal);")   // petals and leaves keep their rounded normals
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vTint * vMask * 0.45 * (1.0 - 0.85 * uDay);");
  };
  m.customProgramCacheKey = () => "wflower-" + mode;
  return m;
}
const withMask = (g) => { const c = g.attributes.color, a = new Float32Array(c.count); for (let i = 0; i < c.count; i++) a[i] = c.getX(i) > 0.5 && c.getY(i) > 0.5 && c.getZ(i) > 0.5 ? 1 : 0; g.setAttribute("aMask", new THREE.BufferAttribute(a, 1)); return g; };
const col = (h) => new THREE.Color(h);

function marigoldGeo() {
  const m = proto(1), r = mulberry32(2);
  for (let k = 0; k < 5; k++) { const a = r() * TAU, d = 0.1 + r() * 0.22, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 0.28 + r() * 0.2; m.cyl(x, 0, z, 0.012, 0.016, h, 3, STEM, { noTop: true, noBot: true }); m.sph(x, h + 0.02, z, 0.1, 0.065, 0.1, W, {}, 4, 2); }
  for (let k = 0; k < 4; k++) { const a = k / 4 * TAU; m.quad([0, 0.02, 0], [Math.cos(a) * 0.3, 0.2, Math.sin(a) * 0.3], [Math.cos(a + 0.4) * 0.34, 0.12, Math.sin(a + 0.4) * 0.34], [Math.cos(a + 0.2) * 0.12, 0.02, Math.sin(a + 0.2) * 0.12], LEAF2, {}); }
  return withMask(m.build());
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UPV = new THREE.Vector3(0, 1, 0);
const PETAL = new THREE.Color(1, 1, 1), THROAT = new THREE.Color(0.55, 0.55, 0.55), POLLEN = new THREE.Color(0xd89a10);
// an open five-petalled flower facing n
function blossom(s, c, n, r, turn = 0) {
  const u = V(0, 0, 0).crossVectors(n, Math.abs(n.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0)).normalize(), v = V(0, 0, 0).crossVectors(n, u);
  const at = (a, d, lift) => c.clone().addScaledVector(u, Math.cos(a) * d).addScaledVector(v, Math.sin(a) * d).addScaledVector(n, lift);
  for (let k = 0; k < 5; k++) {
    const a = turn + k * TAU / 5, l = at(a - 0.55, r * 0.75, r * 0.22), t = at(a, r * 1.1, r * 0.3), rr = at(a + 0.55, r * 0.75, r * 0.22);
    for (const [p, col] of [[c, THROAT], [l, PETAL], [t, PETAL], [c, THROAT], [t, PETAL], [rr, PETAL]]) s.vert(p, n, col);
  }
  for (let k = 0; k < 3; k++) { s.vert(at(turn + k * TAU / 3, r * 0.22, r * 0.12), n, POLLEN); s.vert(at(turn + (k + 1) * TAU / 3, r * 0.22, r * 0.12), n, POLLEN); s.vert(c.clone().addScaledVector(n, r * 0.45), n, POLLEN); }
}
// a pointed leaf from p along d (length l, half width w), lit with normal n
function leafBlade(s, p, d, l, w, n, ca, cb) {
  const side = V(0, 0, 0).crossVectors(d, n).normalize(), mid = p.clone().addScaledVector(d, l * 0.38).addScaledVector(n, w * 0.45), tip = p.clone().addScaledVector(d, l), a = mid.clone().addScaledVector(side, w), b = mid.clone().addScaledVector(side, -w);
  for (const [q, c] of [[p, ca], [a, ca], [tip, cb], [p, ca], [tip, cb], [b, ca]]) s.vert(q, n, c);
}
function wildGeo() {
  const s = soup(), r = mulberry32(4), stem = col(STEM), leafC = col(0x3f7a2c);
  for (let k = 0; k < 4; k++) {
    const a = r() * TAU, d = r() * 0.24, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 0.22 + r() * 0.3, lx = (r() - 0.5) * 0.14, lz = (r() - 0.5) * 0.14, top = V(x + lx, h, z + lz);
    for (const [p, c] of [[V(x - 0.008, 0, z), stem], [V(x + 0.008, 0, z), stem], [top, leafC]]) s.vert(p, V(0, 1, 0), c);
    blossom(s, top, V(lx * 2, 1, lz * 2).normalize(), 0.055 + r() * 0.02, r() * 6);
    leafBlade(s, V(x, 0.02, z), V(Math.cos(a + 1.3), 0.8, Math.sin(a + 1.3)).normalize(), 0.18 + r() * 0.1, 0.022, V(0, 1, 0), stem, leafC);
  }
  return withMask(s.build());
}
function bushGeo(lo) {   // used by the low setting
  const s = soup(), r = mulberry32(6), dark = col(0x1d421a), mid = col(0x2f6426), pale = col(0x5c9c38), nL = lo ? 60 : 230;
  const core = new THREE.IcosahedronGeometry(0.4, 1), p = core.attributes.position, q = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i); s.vert(V(q.x, 0.62 + q.y * 0.8, q.z), q.clone().normalize(), dark); }
  core.dispose();
  const shell = (k, n) => { const y = 1 - 1.55 * (k + 0.2) / n, rr = Math.sqrt(Math.max(0, 1 - y * y)), a = k * 2.39996 + r() * 0.7; return V(Math.cos(a) * rr, y, Math.sin(a) * rr); };
  for (let k = 0; k < nL; k++) {
    const d = shell(k, nL), rad = 0.48 + r() * 0.55, at = V(d.x * rad, 0.66 + d.y * rad * 0.82, d.z * rad), n = V(d.x, d.y + 0.45, d.z).normalize();
    const dir = V(r() - 0.5, r() - 0.5, r() - 0.5).addScaledVector(d, 0.45).normalize(), t = sstep(-0.5, 0.9, d.y), c = dark.clone().lerp(mid, 0.35 + 0.65 * t);
    leafBlade(s, at, dir, (lo ? 0.4 : 0.27) + r() * 0.14, (lo ? 0.14 : 0.072) + r() * 0.025, n, c, c.clone().lerp(pale, t * 0.8));
  }
  for (let k = 0; k < (lo ? 8 : 16); k++) { const d = shell(k, lo ? 8 : 16), rad = 1.02 + r() * 0.1; blossom(s, V(d.x * rad, 0.68 + d.y * rad * 0.82, d.z * rad), V(d.x, d.y + 0.3, d.z).normalize(), 0.11 + r() * 0.04, r() * 6); }
  return withMask(s.build());
}
function bougainGeo() {
  const m = proto(7), r = mulberry32(8);
  for (let k = 0; k < 6; k++) { const x = (k - 2.5) * 0.3 + (r() - 0.5) * 0.1; let y = 0; for (let j = 0; j < 5; j++) { const s = 0.26 - j * 0.02, ox = (r() - 0.5) * 0.1, z = 0.05 + r() * 0.12; m.quad([x + ox, y, z], [x + ox + s * 0.6, y - s * 0.5, z + 0.02], [x + ox, y - s, z], [x + ox - s * 0.6, y - s * 0.5, z - 0.02], W, {}); if (j % 2 === 0) m.quad([x + ox, y - 0.1, z + 0.05], [x + ox + 0.22, y - 0.3, z + 0.08], [x + ox + 0.08, y - 0.46, z + 0.05], [x + ox - 0.1, y - 0.28, z], LEAF2, {}); y -= s * 0.8; } }
  return withMask(m.build());
}
function frangiGeo() {
  const m = proto(9), r = mulberry32(10), ends = [];
  m.tube([[0, 0, 0], [0.1, 1.2, 0.05], [0.0, 2.2, -0.1]], 0.2, 0.13, 6, 0x6e665a, { steps: 4 });
  for (let k = 0; k < 5; k++) { const a = k / 5 * TAU + 0.4, dx = Math.cos(a), dz = Math.sin(a), l = k === 4 ? 0.45 : 1; m.tube([[0, 2.0, -0.1], [dx * 0.7 * l, 2.7, dz * 0.7 * l - 0.1], [dx * 1.4 * l, 3.2 + (1 - l), dz * 1.4 * l - 0.1]], 0.1, 0.05, 4, 0x6e665a, { steps: 3 }); ends.push([dx * 1.4 * l, 3.2 + (1 - l), dz * 1.4 * l - 0.1]); }
  const s = soup(); s.add(m.build());
  const a0 = col(0x24521f), a1 = col(0x559438);
  for (const [x, y, z] of ends) {
    for (let j = 0; j < 17; j++) { const a = j * 2.39996, up = 0.55 - (j / 17) * 0.8, d = V(Math.cos(a), up, Math.sin(a)).normalize(); leafBlade(s, V(x, y - j * 0.012, z), d, 0.55 + r() * 0.22, 0.11, V(d.x * 0.4, 1, d.z * 0.4).normalize(), a0, a1.clone().multiplyScalar(0.85 + r() * 0.3)); }
    for (let j = 0; j < 6; j++) { const a = r() * TAU, d = r() * 0.3; blossom(s, V(x + Math.cos(a) * d, y + 0.18 + r() * 0.2, z + Math.sin(a) * d), V(Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5).normalize(), 0.09 + r() * 0.025, r() * 6); }
  }
  return withMask(s.build());
}
function lotusLeafGeo() { const m = proto(11); m.cyl(0, 0, 0, 0.55, 0.62, 0.025, 11, 0x2d6a38, {}); m.cyl(0, 0.0, 0, 0.12, 0.12, 0.05, 6, 0x3a7a44, {}); return withMask(m.build()); }
function lotusFlowerGeo() {
  const m = proto(12); m.cyl(0, 0, 0, 0.012, 0.016, 0.5, 4, STEM, {});
  for (let ring = 0; ring < 2; ring++) for (let k = 0; k < 8; k++) { const a = k / 8 * TAU + ring * 0.4, lean = 0.55 - ring * 0.25, rr = 0.04 + ring * 0.035; m.cone(Math.cos(a) * rr, 0.5, Math.sin(a) * rr, 0.07, 0.3 - ring * 0.04, 4, W, { rx: Math.sin(a) * lean, rz: -Math.cos(a) * lean }); }
  m.cyl(0, 0.5, 0, 0.04, 0.04, 0.12, 6, 0xd8a52a, {});
  return withMask(m.build());
}
// ---------- the fuller plants of the medium and high settings (low keeps the cheap shapes above) ----------
const INNER = new THREE.Color(0.74, 0.74, 0.74);
// a rounded, curved leaf from p along d (length l, half width w) facing f, lit with normal n: four triangles
function curvedLeaf(s, p, d, l, w, f, n, ca, cb) {
  const side = V(0, 0, 0).crossVectors(d, f).normalize(), cm = ca.clone().lerp(cb, 0.45);
  const at = (t, sw, lift) => p.clone().addScaledVector(d, l * t).addScaledVector(side, w * sw).addScaledVector(f, lift);
  const nl = n.clone().addScaledVector(side, 0.4).normalize(), nr = n.clone().addScaledVector(side, -0.4).normalize(), nt = n.clone().addScaledVector(d, 0.45).normalize();
  const a = [p, n, ca], l1 = [at(0.3, 0.92, w * 0.3), nl, cm], r1 = [at(0.3, -0.92, w * 0.3), nr, cm], l2 = [at(0.68, 0.74, w * 0.2), nl, cb], r2 = [at(0.68, -0.74, w * 0.2), nr, cb], t = [at(1, 0, -l * 0.12), nt, cb];
  for (const v of [a, l1, r1, l1, l2, r1, r1, l2, r2, l2, t, r2]) s.vert(v[0], v[1], v[2]);
}
// a flower with five broad, cupped petals; layered adds a second, smaller whorl inside
function rosette(s, c, n, r, turn = 0, layered = false) {
  const u = V(0, 0, 0).crossVectors(n, Math.abs(n.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0)).normalize(), v = V(0, 0, 0).crossVectors(n, u);
  const at = (a, d, lift) => c.clone().addScaledVector(u, Math.cos(a) * d).addScaledVector(v, Math.sin(a) * d).addScaledVector(n, lift);
  const cup = (a) => n.clone().addScaledVector(u, -Math.cos(a) * 0.35).addScaledVector(v, -Math.sin(a) * 0.35).normalize();
  for (let k = 0; k < 5; k++) {
    const a = turn + k * TAU / 5, m = cup(a), A = at(a - 0.64, r * 0.74, r * 0.2), T = at(a - 0.25, r * 1.08, r * 0.3), U = at(a + 0.25, r * 1.08, r * 0.3), B = at(a + 0.64, r * 0.74, r * 0.2);
    for (const [p, q] of [[A, T], [T, U], [U, B]]) { s.vert(c, n, THROAT); s.vert(p, m, PETAL); s.vert(q, m, PETAL); }
  }
  if (layered) for (let k = 0; k < 5; k++) {
    const a = turn + (k + 0.5) * TAU / 5, m = cup(a), base = at(a, 0, r * 0.12), A = at(a - 0.55, r * 0.46, r * 0.36), T = at(a, r * 0.68, r * 0.5), B = at(a + 0.55, r * 0.46, r * 0.36);
    for (const [p, q] of [[A, T], [T, B]]) { s.vert(base, n, THROAT); s.vert(p, m, INNER); s.vert(q, m, PETAL); }
  }
  const lift = layered ? 0.32 : 0.1;
  for (let k = 0; k < 3; k++) { s.vert(at(turn + k * TAU / 3, r * 0.2, r * lift), n, POLLEN); s.vert(at(turn + (k + 1) * TAU / 3, r * 0.2, r * lift), n, POLLEN); s.vert(c.clone().addScaledVector(n, r * (lift + 0.45)), n, POLLEN); }
}
// a marigold pom-pom: a coarse sphere with every corner pushed in or out, the dips a little darker
function ruffled(rx, ry, ws, hs) {
  const g = new THREE.SphereGeometry(1, ws, hs); g.scale(rx, ry, rx); g.deleteAttribute("uv");
  const p = g.attributes.position, c = new THREE.BufferAttribute(new Float32Array(p.count * 3), 3); g.setAttribute("color", c);
  for (let i = 0; i < p.count; i++) {   // the offset depends only on the position, so shared corners move together and no seam opens
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), h = Math.sin(Math.round(x * 500) * 12.9898 + Math.round(y * 500) * 78.233 + Math.round(z * 500) * 37.719) * 43758.5453, f = h - Math.floor(h);
    const k = 0.78 + f * 0.48, shade = 0.54 + 0.46 * f; p.setXYZ(i, x * k, y * k, z * k); c.setXYZ(i, shade, shade, shade);
  }
  g.computeVertexNormals(); return g;
}
// a marigold head: whorls of ragged petals, deeper in colour towards the heart
function pom(s, c, r, rnd) {
  const deep = new THREE.Color(0.52, 0.52, 0.52), body = new THREE.Color(0.8, 0.8, 0.8);
  for (const [e, n, len, turn] of [[-0.2, 8, 1.0, 0], [0.28, 8, 1.02, 0.4], [0.75, 6, 0.9, 0.1], [1.2, 4, 0.72, 0.7]]) for (let k = 0; k < n; k++) {
    const a = turn + k / n * TAU, d = V(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)), side = V(-Math.sin(a), 0, Math.cos(a)), up = V(0, 0, 0).crossVectors(side, d);
    const at = (l, w, h) => c.clone().addScaledVector(d, r * l).addScaledVector(side, r * w).addScaledVector(up, r * h);
    const base = at(0.15, 0, 0), L = at(len * 0.9, 0.42, (rnd() - 0.5) * 0.4), R = at(len * 0.9, -0.42, (rnd() - 0.5) * 0.4), tip = at(len * (0.95 + rnd() * 0.22), 0, (rnd() - 0.3) * 0.3), m = V(d.x, d.y + 0.55, d.z).normalize();
    s.vert(base, m, deep); s.vert(L, m, body); s.vert(tip, m, PETAL); s.vert(base, m, deep); s.vert(tip, m, PETAL); s.vert(R, m, body);
  }
}
function marigoldFine() {
  const s = soup(), stems = proto(1), r = mulberry32(2), heads = [], la = col(0x24521f), lb = col(0x4c8c34);
  for (let k = 0; k < 5; k++) { const a = r() * TAU, d = k ? 0.1 + r() * 0.22 : 0.02, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 0.28 + r() * 0.2; stems.cyl(x, 0, z, 0.012, 0.016, h, 3, STEM, { noTop: true, noBot: true }); heads.push([x, h + 0.02, z, 0.8 + r() * 0.35]); }
  s.add(stems.build());
  for (const [x, y, z, k] of heads) pom(s, V(x, y, z), 0.105 * k, r);
  for (let k = 0; k < 14; k++) {
    const a = k * 2.39996, d = V(Math.cos(a), 0.5 + r() * 0.8, Math.sin(a)).normalize(), f = V(-d.x * d.y, 1 - d.y * d.y, -d.z * d.y).normalize();
    curvedLeaf(s, V(d.x * 0.05, 0.02 + r() * 0.22, d.z * 0.05), d, 0.2 + r() * 0.13, 0.04 + r() * 0.015, f, V(d.x * 0.5, 1, d.z * 0.5).normalize(), la, lb);
  }
  return withMask(s.build());
}
function wildFine() {
  const s = soup(), r = mulberry32(4), stem = col(STEM), leafC = col(0x3f7a2c);
  for (let k = 0; k < 4; k++) {
    const a = r() * TAU, d = r() * 0.24, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 0.22 + r() * 0.3, lx = (r() - 0.5) * 0.14, lz = (r() - 0.5) * 0.14, top = V(x + lx, h, z + lz);
    for (const [p, c] of [[V(x - 0.008, 0, z), stem], [V(x + 0.008, 0, z), stem], [top, leafC]]) s.vert(p, V(0, 1, 0), c);
    rosette(s, top, V(lx * 2, 1, lz * 2).normalize(), 0.052 + r() * 0.02, r() * 6);
    for (const turn of [1.3, -1.9]) { const dir = V(Math.cos(a + turn), 0.55 + r() * 0.6, Math.sin(a + turn)).normalize(); curvedLeaf(s, V(x, 0.02, z), dir, 0.14 + r() * 0.1, 0.024, V(0, 1, 0), V(0, 1, 0), stem, leafC); }
  }
  return withMask(s.build());
}
// a dense round bush: two shells of overlapping leaves over a small dark core, sprigs breaking the outline, blooms in threes
function bushFine(medium) {
  const s = soup(), r = mulberry32(6), dark = col(0x20471d), mid = col(0x2f6427), pale = col(0x558e32), nL = medium ? 220 : 330, nB = medium ? 10 : 14;
  const core = new THREE.IcosahedronGeometry(0.46, 1), p = core.attributes.position, q = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i); s.vert(V(q.x, 0.6 + q.y * 0.8, q.z), q.clone().normalize(), dark); }
  core.dispose();
  const shell = (k, n, depth) => { const y = 1 - depth * (k + 0.5) / n, rr = Math.sqrt(Math.max(0, 1 - y * y)), a = k * 2.39996 + r() * 0.5; return V(Math.cos(a) * rr, y, Math.sin(a) * rr); };
  const lobe = (d) => 1 + 0.13 * Math.sin(d.x * 5.1 + 1.3) * Math.sin(d.z * 4.3 - 0.7) + 0.09 * Math.sin(d.y * 6 + d.x * 3);
  const place = (d, rad) => V(d.x * rad, 0.66 + d.y * rad * 0.82, d.z * rad);
  const leaf = (d, rad, out, deep) => {
    const dir = V(r() - 0.5, r() - 0.5, r() - 0.5); dir.addScaledVector(d, -dir.dot(d)).normalize().addScaledVector(d, out); dir.y -= 0.22; dir.normalize();
    const face = d.clone().addScaledVector(dir, -d.dot(dir)).normalize(), n = V(d.x, Math.max(d.y, -0.05) + 0.55, d.z).addScaledVector(face, 0.45).normalize();
    const t = sstep(-0.9, 0.9, d.y), c = dark.clone().lerp(mid, deep ? 0.15 + 0.3 * t : 0.45 + 0.55 * t).multiplyScalar(0.85 + r() * 0.3), l = 0.23 + r() * 0.11;
    curvedLeaf(s, place(d, rad).addScaledVector(dir, -l * 0.45), dir, l, 0.063 + r() * 0.022, face, n, c, c.clone().lerp(pale, deep ? 0.15 : t * 0.75));
  };
  for (let k = 0; k < nL; k++) { const d = shell(k, nL, 1.62), deep = k % 4 === 0; leaf(d, (deep ? 0.56 + r() * 0.14 : 0.76 + r() * 0.2) * lobe(d), 0.4, deep); }
  for (let k = 0; k < 26; k++) { const d = shell(k, 26, 1.4); leaf(d, (1.0 + r() * 0.08) * lobe(d), 0.9 + r() * 0.7, false); }
  for (let k = 0; k < nB; k++) {
    const d = shell(k, nB, 1.35), n = V(d.x, d.y + 0.35, d.z).normalize(), c = place(d, (1.02 + r() * 0.07) * lobe(d));
    rosette(s, c, n, 0.125 + r() * 0.035, r() * 6, true);
    const u = V(0, 0, 0).crossVectors(n, UPV).normalize(), v = V(0, 0, 0).crossVectors(n, u), a0 = r() * TAU;
    for (const a of [a0, a0 + 2.3]) {
      const c2 = c.clone().addScaledVector(u, Math.cos(a) * 0.17).addScaledVector(v, Math.sin(a) * 0.17).addScaledVector(n, -0.035);
      rosette(s, c2, n.clone().addScaledVector(u, Math.cos(a) * 0.6).addScaledVector(v, Math.sin(a) * 0.6).normalize(), 0.066 + r() * 0.024, r() * 6);
    }
  }
  return withMask(s.build());
}
// bougainvillea: a draped mass of small leaves and three-bract flower heads, longer in some places than others (instances are stretched downwards)
function bougainFine() {
  const s = soup(), r = mulberry32(8), la = col(0x24521f), lb = col(0x559438), out = V(0, 0.45, 1).normalize();
  const drape = () => { const x = (r() - 0.5) * 1.85, low = 0.4 + 0.3 * (1 + Math.sin(x * 5.3 + 2)) * (1 - Math.abs(x) * 0.35), t = Math.pow(r(), 1.15); return V(x, 0.12 - t * (low + 0.12), 0.05 + (1 - t * 0.7) * r() * 0.26); };
  for (let k = 0; k < 42; k++) {
    const d = V(r() - 0.5, -0.25 - r() * 0.6, 0.35 + r() * 0.4).normalize(), f = V(0, 0.4, 1).addScaledVector(d, -d.dot(V(0, 0.4, 1))).normalize();
    curvedLeaf(s, drape(), d, 0.17 + r() * 0.08, 0.058 + r() * 0.02, f, out, la, lb);
  }
  for (let k = 0; k < 50; k++) {
    const c = drape(); c.z += 0.05;
    const turn = r() * TAU, size = 0.085 + r() * 0.04, n = V((r() - 0.5) * 0.9, 0.3 + r() * 0.5, 1).normalize();
    for (let j = 0; j < 3; j++) {
      const a = turn + j * TAU / 3, at = (da, d, z) => V(c.x + Math.cos(a + da) * d, c.y + Math.sin(a + da) * d * 0.62, c.z + z);
      const A = at(-0.75, size * 0.72, 0.035), T = at(0, size * 1.15, 0.015), B = at(0.75, size * 0.72, 0.035);
      for (const [p, col] of [[c, THROAT], [A, PETAL], [T, PETAL], [c, THROAT], [T, PETAL], [B, PETAL]]) s.vert(p, n, col);
    }
  }
  return withMask(s.build());
}
function frangiFine() {
  const m = proto(9), r = mulberry32(10), ends = [];
  m.tube([[0, 0, 0], [0.1, 1.2, 0.05], [0.0, 2.2, -0.1]], 0.2, 0.13, 6, 0x6e665a, { steps: 4 });
  for (let k = 0; k < 5; k++) { const a = k / 5 * TAU + 0.4, dx = Math.cos(a), dz = Math.sin(a), l = k === 4 ? 0.45 : 1; m.tube([[0, 2.0, -0.1], [dx * 0.7 * l, 2.7, dz * 0.7 * l - 0.1], [dx * 1.4 * l, 3.2 + (1 - l), dz * 1.4 * l - 0.1]], 0.1, 0.05, 4, 0x6e665a, { steps: 3 }); ends.push([dx * 1.4 * l, 3.2 + (1 - l), dz * 1.4 * l - 0.1]); }
  const s = soup(); s.add(m.build());
  const a0 = col(0x24521f), a1 = col(0x559438);
  for (const [x, y, z] of ends) {
    for (let j = 0; j < 30; j++) {
      const a = j * 2.39996, up = 0.7 - (j / 30) * 1.05, d = V(Math.cos(a), up, Math.sin(a)).normalize(), f = V(-d.x * d.y, 1 - d.y * d.y, -d.z * d.y).normalize();
      curvedLeaf(s, V(x, y - j * 0.008, z), d, 0.44 + r() * 0.3, 0.1 + r() * 0.025, f, V(d.x * 0.4, 1, d.z * 0.4).normalize(), a0, a1.clone().multiplyScalar(0.85 + r() * 0.3));
    }
    for (let j = 0; j < 8; j++) { const a = j * 2.39996 + r(), d = 0.07 + 0.3 * Math.sqrt(j / 8); rosette(s, V(x + Math.cos(a) * d, y + 0.36 - d * 0.45 + r() * 0.05, z + Math.sin(a) * d), V(Math.cos(a) * d * 2, 1, Math.sin(a) * d * 2).normalize(), 0.1 + r() * 0.025, r() * 6); }
  }
  return withMask(s.build());
}
// an open lotus: three whorls of pointed petals curling up round the seed head
function lotusFine() {
  const s = soup(), stem = proto(12); stem.cyl(0, 0, 0, 0.012, 0.016, 0.5, 4, STEM, {}); stem.cyl(0, 0.5, 0, 0.05, 0.035, 0.09, 7, 0xd8a52a, {}); s.add(stem.build());
  for (const [n, open, len, turn, base] of [[9, 1.15, 0.3, 0, THROAT], [8, 0.72, 0.27, 0.35, THROAT], [6, 0.32, 0.22, 0.1, INNER]]) for (let k = 0; k < n; k++) {
    const a = k / n * TAU + turn, rad = V(Math.cos(a), 0, Math.sin(a)), side = V(-rad.z, 0, rad.x);
    const at = (t, w) => { const ang = open * (1.15 - 0.55 * t); return V(0, 0.5, 0).addScaledVector(rad, 0.035 + Math.sin(ang) * len * t).addScaledVector(side, w * len).add(V(0, Math.cos(ang) * len * t, 0)); };
    const nrm = V(0, Math.sin(open), 0).addScaledVector(rad, -Math.cos(open)).add(V(0, 0.3, 0)).normalize();
    const p0 = at(0, 0), L = at(0.5, 0.24), R = at(0.5, -0.24), T = at(1, 0), M = at(0.5, 0);
    M.addScaledVector(rad, 0.022);
    for (const v of [[p0, base], [L, PETAL], [M, PETAL], [p0, base], [M, PETAL], [R, PETAL], [L, PETAL], [T, PETAL], [M, PETAL], [M, PETAL], [T, PETAL], [R, PETAL]]) s.vert(v[0], nrm, v[1]);
  }
  return withMask(s.build());
}
function beadGeo(low) {   // one marigold head on a garland: round and ruffled; the low setting keeps the cheap diamond
  if (!low) return withMask(ruffled(0.115, 0.098, 7, 4));
  const m = proto(13); m.sph(0, 0, 0, 0.11, 0.095, 0.11, W, {}, 4, 2); return withMask(m.build());
}

export function buildFlowers(env, fol) {
  const { H, S, sh, level, group, noise } = env, Q = level === "low" ? 0.45 : level === "medium" ? 0.75 : 1, rnd = mulberry32(8080), R = (a, b) => a + (b - a) * rnd();
  const mat = flowerMaterial(env, "plant"), matLotus = flowerMaterial(env, "still"), matTree = flowerMaterial(env, "tree"), matBead = flowerMaterial(env, "hang");
  const sets = [], free = fol.free;
  const mk = (geo, mt, cap, shadow = false, perCell = 0) => {   // perCell: explicit instances per cell (the garlands of the maidan all land in the centre cell)
    const NC = 3, per = perCell || Math.ceil(cap / (NC * NC) * 2.4) + 6, cells = [];
    for (let c = 0; c < NC * NC; c++) {
      const g = geo.clone(), mesh = new THREE.InstancedMesh(g, mt, per), tint = new Float32Array(per * 3); g.setAttribute("aTint", new THREE.InstancedBufferAttribute(tint, 3)); mesh.count = 0; mesh.castShadow = shadow; mesh.receiveShadow = false; mesh.name = "flowers"; group.add(mesh);
      cells.push({ mesh, tint, g });
    }
    const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _m4 = new THREE.Matrix4();
    const set = { cells, add(x, y, z, s, ry, c, sy = s, rx = 0, rz = 0) {
      const cell = cells[clamp(Math.floor((z + 165) / 110), 0, NC - 1) * NC + clamp(Math.floor((x + 165) / 110), 0, NC - 1)], mesh = cell.mesh; if (mesh.count >= per) return false;
      _e.set(rx, ry, rz, "YXZ"); _q.setFromEuler(_e); _m4.compose(_p.set(x, y, z), _q, _s.set(s, sy, s)); mesh.setMatrixAt(mesh.count, _m4); cell.tint[mesh.count * 3] = c.r; cell.tint[mesh.count * 3 + 1] = c.g; cell.tint[mesh.count * 3 + 2] = c.b; mesh.count++; return true; } };
    geo.dispose(); sets.push(set); return set;
  };
  const lo = level === "low";
  const marigold = mk(lo ? marigoldGeo() : marigoldFine(), mat, 520), wild = mk(lo ? wildGeo() : wildFine(), mat, Math.round(420 * Q) + 20), bush = mk(lo ? bushGeo(true) : bushFine(level === "medium"), mat, 180), bougain = mk(lo ? bougainGeo() : bougainFine(), mat, 110), frangi = mk(lo ? frangiGeo() : frangiFine(), matTree, 40, !0), leaf = mk(lotusLeafGeo(), matLotus, 220), lotus = mk(lo ? lotusFlowerGeo() : lotusFine(), matLotus, 90), bead = mk(beadGeo(lo), matBead, 0, false, 4300);
  const MARI = ["ffb000", "ff8a00", "ffd23a", "ff9a10", "ffc21a"].map((h) => col(parseInt(h, 16))), WILD = [0xffffff, 0xffe23a, 0xb06aff, 0xff7ab8, 0x6aa8ff, 0xffa83a].map(col), HIB = [0xff1f3a, 0xff3a5a, 0xff6a2a, 0xff3a8a].map(col), JAS = [0xffffff, 0xfff4d8].map(col), OLE = [0xff5a9a, 0xff7ab0, 0xffa0c8].map(col), BOU = [0xff1a8a, 0xff3aa8, 0xd81a7a, 0xff5ab4].map(col), FR = [0xffffff, 0xfff0a0, 0xffd0e0, 0xffe880].map(col), LOT = [0xff8ab4, 0xffffff, 0xffb0cc, 0xff6a9a].map(col);
  const pick = (a) => a[(rnd() * a.length) | 0];
  const planters = new Mesher({ ground: H, noise, seed: 1601, def: { moss: 0.3, bev: 0.05 } }); planters.place(0, 0, 0, 0);

  // ---------- marigold beds in stone planters ----------
  const bed = (x0, z0, x1, z1, o = {}) => {   // straight planter from (x0,z0) to (x1,z1)
    const len = Math.hypot(x1 - x0, z1 - z0), ang = Math.atan2(-(z1 - z0), x1 - x0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, y = Math.max(H(cx, cz), H(x0, z0), H(x1, z1)), w = o.w || 1.3;
    planters.boxb(cx, y - 0.5, cz, len + 0.5, 0.95, w + 0.4, 0x7a6e5e, { ry: ang, moss: 0.4, mason: [1.2, 0.4], col: false }); planters.boxb(cx, y + 0.3, cz, len + 0.1, 0.12, w, 0x2a1f16, { ry: ang, moss: 0, bev: 0 });
    const n = Math.max(1, Math.round(len / 0.85));
    for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, x = lerp(x0, x1, t) + (rnd() - 0.5) * 0.25, z = lerp(z0, z1, t) + (rnd() - 0.5) * 0.25, rowOff = (k % 2 ? 1 : -1) * w * 0.18; marigold.add(x - Math.sin(ang) * rowOff, y + 0.38, z - Math.cos(ang) * rowOff, R(0.95, 1.4), rnd() * TAU, pick(MARI)); }
  };
  const g0 = L.gopuram;
  for (const sd of [-1, 1]) { bed(sd * 6.2, -31.2, sd * 10.2, -31.2, { w: 1.1 }); bed(sd * 5.4, -74.7, sd * 12.4, -74.7); bed(sd * 6.8, -116.9, sd * 14.4, -116.9, { w: 1.1 }); }
  bed(12, 53.4, 32, 53.4); bed(10, 46, 10, 52, { w: 1.1 }); bed(34, 46, 34, 52, { w: 1.1 });
  for (let k = 0; k < 8; k++) { const a = k / 8 * TAU + 0.2, x = Math.cos(a) * 12.6, z = 10 + Math.sin(a) * 12.6; if (Math.abs(x) < 6 && (z < 2 || z > 18)) continue; if (z > 14.2 && z < 19) continue; bed(x - Math.sin(a) * 1.6, z + Math.cos(a) * 1.6, x + Math.sin(a) * 1.6, z - Math.cos(a) * 1.6, { w: 1.0 }); }
  const hy = L.hoysala; for (const sd of [-1, 1]) { const lx = sd * 5.2, lz = 14.5, x = hy.x + Math.cos(hy.yaw) * lx + Math.sin(hy.yaw) * lz, z = hy.z - Math.sin(hy.yaw) * lx + Math.cos(hy.yaw) * lz; bed(x - Math.sin(hy.yaw) * 1.2, z - Math.cos(hy.yaw) * 1.2, x + Math.sin(hy.yaw) * 1.2, z + Math.cos(hy.yaw) * 1.2, { w: 1.2 }); }
  { const b = L.banyan; for (let k = 0; k < 22; k++) { const a = k / 22 * TAU, r = 6.9; marigold.add(b.x + Math.cos(a) * r, H(b.x, b.z) + 0.55, b.z + Math.sin(a) * r, R(1.0, 1.4), rnd() * TAU, pick(MARI)); } }
  for (const [x, z] of [[-5.4, 54], [5.4, 54], [-4.8, 90], [4.8, 90], [66, 66], [70, 74], [84, 66]]) for (let k = 0; k < 5; k++) { const cx = x + R(-1.6, 1.6), cz = z + R(-1.6, 1.6); marigold.add(cx, H(cx, cz), cz, R(1, 1.5), rnd() * TAU, pick(MARI)); }
  // Ramlila plinths: marigold beds flanking the steps (the garlands are strung further down)
  for (const sg of [-1, 1]) {
    const c = arenaAt(sg * ARENA.plinthOff, 0), fx = -sg * ARENA_AXIS.ax, fz = -sg * ARENA_AXIS.az, sx = ARENA_AXIS.px, sz = ARENA_AXIS.pz, P = (lx, lz) => [c.x + sx * lx + fx * lz, c.z + sz * lx + fz * lz];
    for (const s of [-1, 1]) { const a = P(s * 7.6, ARENA.plinthD / 2 + 0.8), b = P(s * 7.6, ARENA.plinthD / 2 + 5.4); bed(a[0], a[1], b[0], b[1], { w: 1.3 }); const a2 = P(s * 9.3, ARENA.plinthD / 2 + 0.8), b2 = P(s * 9.3, ARENA.plinthD / 2 + 3.4); bed(a2[0], a2[1], b2[0], b2[1], { w: 1.1 }); }
  }
  // colossus plinths: a bed on each side of the stair foot, in the free floor between the stair and the corner pillars
  for (const sg of [-1, 1]) {
    const c = arenaAt(sg * ARENA.colU, ARENA.colV), fx = -sg * ARENA_AXIS.ax, fz = -sg * ARENA_AXIS.az, sx = ARENA_AXIS.px, sz = ARENA_AXIS.pz, P = (lx, lz) => [c.x + sx * lx + fx * lz, c.z + sz * lx + fz * lz];
    for (const s of [-1, 1]) { const a = P(s * (COL.SW / 2 + 2.2), COL.D1 / 2 + 1.4), b = P(s * (COL.SW / 2 + 2.2), COL.D1 / 2 + 6.4); bed(a[0], a[1], b[0], b[1], { w: 1.3 }); const a2 = P(s * (COL.SW / 2 + 4.0), COL.D1 / 2 + 1.4), b2 = P(s * (COL.SW / 2 + 4.0), COL.D1 / 2 + 4.4); bed(a2[0], a2[1], b2[0], b2[1], { w: 1.1 }); }
  }
  finish(env, planters, env.mats.struct, { name: "planters", cast: false });

  // ---------- wildflower meadows ----------
  const nWild = Math.round(380 * Q);
  for (let tries = 0, n = 0; n < nWild && tries < nWild * 30; tries++) {
    const a = rnd() * TAU, d = Math.sqrt(rnd()) * 122, x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (noise.fbm(x * 0.045 + 17, z * 0.045 - 4, 2) < 0.12) continue;
    if (!free(x, z, 0.4, { slope: 0.5, road: 0.6, corr: true, minY: 0.9 })) continue;
    const c = rnd() < 0.55 ? WILD[(noise.fbm(x * 0.2, z * 0.2, 1) > 0 ? 0 : 3) + ((rnd() * 2) | 0)] : pick(WILD);
    if (wild.add(x, H(x, z) - 0.02, z, R(0.9, 1.5), rnd() * TAU, c)) n++;
  }
  // ---------- hibiscus, jasmine, oleander ----------
  const bushAt = (x, z, cs, s = R(0.8, 1.3)) => { if (!free(x, z, 1.0, { slope: 0.6, road: 0.2, corr: true, minY: 0.9 })) return false; return bush.add(x, H(x, z), z, s, rnd() * TAU, pick(cs)); };
  const around = (cx, cz, r0, r1, n, cs) => { for (let k = 0, p = 0; p < n && k < n * 12; k++) { const a = rnd() * TAU, d = R(r0, r1); if (bushAt(cx + Math.cos(a) * d, cz + Math.sin(a) * d, cs)) p++; } };
  around(L.hoysala.x, L.hoysala.z, 12, 19, Math.round(10 * Q), HIB); around(L.roadShrine.x, L.roadShrine.z, 6, 12, Math.round(6 * Q), HIB); around(0, 12, 14, 22, Math.round(8 * Q), HIB); around(L.ghat.x, L.ghat.z, 12, 18, Math.round(5 * Q), JAS);
  around(L.pond.x, L.pond.z, 15, 22, Math.round(14 * Q), JAS); around(L.stepwell.x, L.stepwell.z, 17, 24, Math.round(10 * Q), JAS); around(L.cave.x, L.cave.z, 10, 20, Math.round(5 * Q), HIB); around(L.banyan.x, L.banyan.z, 9, 16, Math.round(6 * Q), HIB);
  around(0, -60, 20, 40, Math.round(8 * Q), HIB); around(40, -70, 8, 18, Math.round(4 * Q), JAS);
  for (const r of ROADS) { if (r.kind !== "dirt") continue; const pts = r.pts; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.floor(len / 11); for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, x = lerp(a[0], b[0], t), z = lerp(a[1], b[1], t), nx = -(b[1] - a[1]) / len, nz = (b[0] - a[0]) / len, side = (k + i) % 2 ? 1 : -1, d = r.w / 2 + R(1.6, 2.6); bushAt(x + nx * d * side, z + nz * d * side, OLE, R(0.7, 1.1)); } } }

  // ---------- bougainvillea over the compound walls ----------
  const cw = L.compound, WH = 6.4, wy = cw.y + WH;
  const strip = (x0, z0, x1, z1, nx, nz, skip = []) => { const len = Math.hypot(x1 - x0, z1 - z0), n = Math.round(len / 2.7), ry = Math.atan2(nx, nz); for (let k = 0; k < n; k++) { const s = (k + 0.5) / n * len; if (skip.some(([a, b]) => s > a - 1 && s < b + 1)) continue; const t = s / len, x = lerp(x0, x1, t), z = lerp(z0, z1, t); bougain.add(x + nx * 1.45, wy - 0.15 - rnd() * 0.5, z + nz * 1.45, R(1.2, 1.9), ry, pick(BOU), R(1.2, 2.1)); } };
  strip(-19.4, cw.zf + 1.3, -cw.x1, cw.zf + 1.3, 0, 1, [[15, 20.5]]); strip(19.4, cw.zf + 1.3, cw.x1, cw.zf + 1.3, 0, 1, [[22, 26]]);
  strip(-cw.x1 - 1.3, cw.zf - 1.3, -cw.x1 - 1.3, cw.zb, -1, 0, [[30, 42], [64, 68]]); strip(cw.x1 + 1.3, cw.zf - 1.3, cw.x1 + 1.3, cw.zb, 1, 0, [[8, 24], [48, 56]]);
  strip(-cw.x1 + 1.3, cw.zf - 1.3, -cw.x1 + 1.3, cw.zb, 1, 0, [[30, 42], [64, 68]]); strip(cw.x1 - 1.3, cw.zf - 1.3, cw.x1 - 1.3, cw.zb, -1, 0, [[8, 24], [48, 56]]);
  for (const [x, z, ry] of [[-17.5, -38.8, 0], [17.5, -38.8, 0], [-19.6, -43, -Math.PI / 2], [19.6, -43, Math.PI / 2]]) bougain.add(x, L.gopuram.y + 8.6 - rnd(), z, 1.8, ry, pick(BOU), 2.4);
  // ---------- frangipani trees ----------
  const tree = (x, z) => { if (!free(x, z, 1.4, { slope: 0.5, road: 0.8, corr: true, minY: 0.9 })) return false; const s = R(0.9, 1.4), y = H(x, z); frangi.add(x, y - 0.1, z, s, rnd() * TAU, pick(FR)); env.colliders.push(env.ctx.physics.addStatic(env.ctx.RAPIER.ColliderDesc.cylinder(1.4, 0.3 * s).setTranslation(x, y + 1.4, z), "wood")); return true; };
  const treesAround = (cx, cz, r0, r1, n) => { for (let k = 0, p = 0; p < n && k < n * 14; k++) { const a = rnd() * TAU, d = R(r0, r1); if (tree(cx + Math.cos(a) * d, cz + Math.sin(a) * d)) p++; } };
  treesAround(L.hoysala.x, L.hoysala.z, 12, 20, 3); treesAround(L.roadShrine.x, L.roadShrine.z, 8, 14, 2); treesAround(L.pond.x, L.pond.z, 15, 23, 3); treesAround(0, -62, 14, 30, 4); treesAround(L.stepwell.x, L.stepwell.z, 18, 26, 3); treesAround(L.ghat.x, L.ghat.z, 13, 19, 2); treesAround(0, 14, 17, 24, 3); treesAround(L.cave.x, L.cave.z, 12, 20, 2);
  // ---------- lotus: pond ring, stepwell pit ----------
  const p = L.pond; for (let k = 0, n = 0; n < Math.round(90 * Q) && k < 600; k++) { const a = rnd() * TAU, d = R(L.pond.island + 0.9, p.r - 0.9), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (Math.abs(a - Math.PI) < 0.14 && d < 11) continue; if (leaf.add(x, WL + 0.04, z, R(0.8, 1.7), rnd() * TAU, col(0x4a9a58))) n++; if (rnd() < 0.32) lotus.add(x + R(-0.3, 0.3), WL + 0.03, z + R(-0.3, 0.3), R(0.8, 1.3), rnd() * TAU, pick(LOT)); }
  const sw = L.stepwell; for (let k = 0; k < 24; k++) { const x = sw.x + R(-3.8, 3.8), z = sw.z + R(-3.8, 3.8); leaf.add(x, WL + 0.04, z, R(0.9, 1.5), rnd() * TAU, col(0x4a9a58)); if (k % 3 === 0) lotus.add(x, WL + 0.03, z, R(0.8, 1.1), rnd() * TAU, pick(LOT)); }
  // ---------- marigold garlands (swags of beads) ----------
  const swag = (a, b, sag, step = 0.2, tintSet = MARI) => { const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(4, Math.round(len / step)); for (let i = 0; i <= n; i++) { const t = i / n; bead.add(lerp(a[0], b[0], t), lerp(a[1], b[1], t) - sag * 4 * t * (1 - t), lerp(a[2], b[2], t), R(0.9, 1.25), rnd() * TAU, i % 5 === 0 ? col(0xff5a10) : pick(tintSet)); } };
  const gy = H(0, -40) + 7.2; swag([-3.5, gy, -39.6], [3.5, gy, -39.6], 1.0); swag([-3.5, gy - 0.5, -39.6], [3.5, gy - 0.5, -39.6], 0.8); swag([-3.5, gy, -56.4], [3.5, gy, -56.4], 1.0);
  for (const [tx, tz, hw] of [[0, 66, 5.1], [44, 68, 3.5], [-64, -34, 3.2]]) { const ty = H(tx, tz) + 7.0; swag([tx - hw, ty, tz], [tx, ty - 0.2, tz], 0.6); swag([tx, ty - 0.2, tz], [tx + hw, ty, tz], 0.6); swag([tx - hw, ty + 1.3, tz], [tx + hw, ty + 1.3, tz], 1.2); }
  { const my = H(0, -84) + 5.0; for (const [a, b] of [[-10.6, -7.4], [-7.4, -4.2], [4.2, 7.4], [7.4, 10.6]]) swag([a, my, -78.4], [b, my, -78.4], 0.7); }
  const rs = L.roadShrine; { const y = H(rs.x, rs.z) + 3.1; for (const sd of [-1, 1]) swag([rs.x + Math.cos(rs.yaw) * 2.1 * sd + Math.sin(rs.yaw) * 1.9, y, rs.z - Math.sin(rs.yaw) * 2.1 * sd + Math.cos(rs.yaw) * 1.9], [rs.x + Math.sin(rs.yaw) * 1.9, y - 0.2, rs.z + Math.cos(rs.yaw) * 1.9], 0.5); }
  const hh = L.hoysala; { const y = H(hh.x, hh.z) + 5.8; for (const sd of [-1, 1]) { const ax = hh.x + Math.cos(hh.yaw) * 3.7 * sd + Math.sin(hh.yaw) * 7.3, az = hh.z - Math.sin(hh.yaw) * 3.7 * sd + Math.cos(hh.yaw) * 7.3, bx = hh.x + Math.cos(hh.yaw) * 3.7 * sd + Math.sin(hh.yaw) * 12.2, bz = hh.z - Math.sin(hh.yaw) * 3.7 * sd + Math.cos(hh.yaw) * 12.2; swag([ax, y, az], [bx, y, bz], 0.8); } }
  // Ramlila garlands: deck lip and sides of both plinths, the step cheeks, and a swag over every gate of the perimeter wall
  { const W = ARENA.plinthW, D = ARENA.plinthD, y = ARENA.floor + ARENA.plinthH;
    for (const sg of [-1, 1]) {
      const c = arenaAt(sg * ARENA.plinthOff, 0), fx = -sg * ARENA_AXIS.ax, fz = -sg * ARENA_AXIS.az, sx = ARENA_AXIS.px, sz = ARENA_AXIS.pz, P = (lx, ly, lz) => [c.x + sx * lx + fx * lz, ly, c.z + sz * lx + fz * lz];
      swag(P(-W / 2 - 0.25, y + 1.2, D / 2 + 0.25), P(W / 2 + 0.25, y + 1.2, D / 2 + 0.25), 1.3); swag(P(-W / 2 - 0.25, y + 0.55, D / 2 + 0.6), P(W / 2 + 0.25, y + 0.55, D / 2 + 0.6), 1.0);
      for (const s of [-1, 1]) { swag(P(s * (W / 2 + 0.25), y + 1.2, -D / 2 - 0.25), P(s * (W / 2 + 0.25), y + 1.2, D / 2 + 0.25), 1.0); swag(P(s * 5.2, y - 0.6, D / 2 + 0.7), P(s * 5.2, ARENA.floor + 0.9, D / 2 + 4.0), 0.4, 0.2); }
    }
    // colossus plinths: swags hung on the faces under the ledges of the first tier, the second tier and the cornice slab (the deck itself stays bare)
    const T = ARENA.colH, h1 = T * 0.28, y2 = h1 + 0.3 + T * 0.25, span = (a, b, n) => { const out = []; for (let i = 0; i < n; i++) out.push([a + (b - a) * i / n, a + (b - a) * (i + 1) / n]); return out; };
    for (const sg of [-1, 1]) {
      const c = arenaAt(sg * ARENA.colU, ARENA.colV), fx = -sg * ARENA_AXIS.ax, fz = -sg * ARENA_AXIS.az, sx = ARENA_AXIS.px, sz = ARENA_AXIS.pz, P = (lx, ly, lz) => [c.x + sx * lx + fx * lz, ARENA.floor + ly, c.z + sz * lx + fz * lz];
      const face = (hw, hd, y, sag, front) => {        // a rectangle of swags round a tier face (hw x hd half sizes), front skipped between +-SW/2 + 1
        const sw = (a, b) => swag(a, b, sag, 0.26);
        for (const [a, b] of span(-hw + 0.5, hw - 0.5, Math.max(2, Math.round((2 * hw - 1) / 3.2)))) sw(P(a, y, -hd), P(b, y, -hd));
        for (const s of [-1, 1]) for (const [a, b] of span(-hd + 0.5, hd - 0.5, Math.max(2, Math.round((2 * hd - 1) / 3.2)))) sw(P(s * hw, y, a), P(s * hw, y, b));
        if (front) for (const s of [-1, 1]) { const x0 = COL.SW / 2 + 1.2, x1 = hw - 0.5, n = Math.max(1, Math.round((x1 - x0) / 3.2)); for (const [a, b] of span(x0, x1, n)) sw(P(s * a, y, hd), P(s * b, y, hd)); }
      };
      face(COL.W1 / 2 + 0.13, COL.D1 / 2 + 0.13, h1 - 0.12, 0.5, true); face(COL.W2 / 2 + 0.13, COL.D2 / 2 + 0.13, y2 - 0.12, 0.45, true); face(COL.WS / 2 + 0.13, COL.DS / 2 + 0.13, ARENA.colH - 0.12, 0.42, false);
      for (const [dy, sag] of [[1.7, 1.5], [1.1, 1.1]]) swag(P(-COL.DW / 2 - 0.45, ARENA.colH + dy, COL.DD / 2 + 0.45), P(COL.DW / 2 + 0.45, ARENA.colH + dy, COL.DD / 2 + 0.45), sag, 0.26);   // malas between the front corner pillars, over the stair head
    }
    for (const g of ARENA_GATES) {
      const side = Math.abs(g.v) > ARENA.halfW - 1, a = side ? arenaAt(g.u - g.w - 0.6, g.v) : arenaAt(g.u, g.v - g.w - 0.6), b = side ? arenaAt(g.u + g.w + 0.6, g.v) : arenaAt(g.u, g.v + g.w + 0.6), gy = H((a.x + b.x) / 2, (a.z + b.z) / 2) + 3.5;
      swag([a.x, gy, a.z], [b.x, gy, b.z], 1.5); swag([a.x, gy - 0.5, a.z], [b.x, gy - 0.5, b.z], 1.2);
    }
  }
  for (const s of sets) for (const c of s.cells) { c.mesh.instanceMatrix.needsUpdate = true; c.g.attributes.aTint.needsUpdate = true; if (c.mesh.count) c.mesh.computeBoundingSphere(); else c.mesh.visible = false; }
  env.disposers.push(() => { for (const s of sets) for (const c of s.cells) { group.remove(c.mesh); c.g.dispose(); c.mesh.dispose(); } mat.dispose(); matLotus.dispose(); matTree.dispose(); matBead.dispose(); });
}

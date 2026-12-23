// Jungle: instanced peepal/palm/bamboo trees, the great banyan with aerial roots, dense rim jungle, ferns, grass, reeds, boulders.
// Everything is InstancedMesh with baked vertex-colour gradients + per-instance tint and a shader wind sway. Trunks get Rapier colliders.
import * as THREE from "three";
import { Mesher, finish, createNoise, mulberry32, sstep, lerp, clamp, TAU } from "./world-util.js";
import { L, ZONES, WL, BOUNDS, GRID, COLOSSEUM } from "./world-layout.js";

const hexC = (h) => new THREE.Color(h);

export function makeFoliageMaterial(sh, o = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: o.rough || 0.62, metalness: 0, side: o.side || THREE.FrontSide, envMapIntensity: 0.7 });
  const sway = o.sway == null ? 1 : o.sway;
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = sh.U.uTime; s.uniforms.uDay = sh.U.uDay; s.uniforms.uSway = { value: sway };
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uTime, uSway;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 ip_ = vec3(instanceMatrix[3]);
      #else
        vec3 ip_ = vec3(0.0);
      #endif
      float ph_ = ip_.x * 0.13 + ip_.z * 0.11, hh_ = max(position.y + ${o.base == null ? "1.0" : o.base.toFixed(2)}, 0.0);
      float amp_ = uSway * hh_ * ${o.amp || "0.035"};
      transformed.x += sin(uTime * 1.25 + ph_ + position.y * 0.4) * amp_ + sin(uTime * 2.9 + ph_ * 2.0) * amp_ * 0.35;
      transformed.z += cos(uTime * 1.05 + ph_ * 1.3 + position.y * 0.3) * amp_ * 0.8;`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uDay;").replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      totalEmissiveRadiance += diffuseColor.rgb * ${o.lift || "0.05"} * (1.0 - 0.75 * uDay);`);
  };
  m.customProgramCacheKey = () => "wfoliage" + (o.key || "");
  return m;
}

// low-poly leaf blob with a baked dark-underside gradient
function blobGeo(seed, detail = 1, light = 0x3f6e2d, dark = 0x14301a) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, n = createNoise(seed), cA = hexC(dark), cB = hexC(light), col = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = 1 + 0.24 * n.n3(x * 1.6 + 3, y * 1.6, z * 1.6);
    p.setXYZ(i, x * r, y * r * 0.78, z * r);
    c.copy(cA).lerp(cB, sstep(-0.8, 0.85, y * r)); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
}
function rockGeo(seed) {
  const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position, n = createNoise(seed), col = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = 1 + 0.32 * n.n3(x * 1.3 + 7, y * 1.3, z * 1.3); p.setXYZ(i, x * r, y * r * 0.72, z * r); }
  g.computeVertexNormals(); const nr = g.attributes.normal;
  for (let i = 0; i < p.count; i++) { const up = clamp(nr.getY(i), 0, 1), v = 0.5 + 0.5 * n.n3(p.getX(i) * 2, p.getY(i) * 2, p.getZ(i) * 2); c.setRGB(0.19 + 0.08 * v, 0.17 + 0.07 * v, 0.14 + 0.06 * v); c.lerp(hexC(0x2f4a22), sstep(0.55, 0.95, up) * 0.85); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3)); return g;
}
const mergeInto = (list) => { // merge Mesher-free BufferGeometries (non-indexed) into one with colours
  let n = 0; for (const g of list) n += g.attributes.position.count;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3); let o = 0;
  for (const g of list) { const c = g.attributes.position.count; P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); C.set(g.attributes.color.array, o * 3); o += c; }
  const r = new THREE.BufferGeometry(); r.setAttribute("position", new THREE.BufferAttribute(P, 3)); r.setAttribute("normal", new THREE.BufferAttribute(N, 3)); r.setAttribute("color", new THREE.BufferAttribute(C, 3)); return r;
};
// uses the Mesher for hand-built prototypes (no ground AO), returns the geometry
const protoMesher = (seed) => new Mesher({ ground: () => -999, seed, def: { jit: 0, aob: 0.15, gao: 0, dirt: 0, vari: 0, moss: 0, wet: 0, bev: 0 } });

function palmProto() {
  const m = protoMesher(11), bark = 0x6a5a44;
  const pts = [[0, 0, 0], [0.25, 2.8, 0.1], [0.6, 5.6, 0.0], [0.9, 8.2, -0.2]];
  m.tube(pts, 0.34, 0.2, 7, bark, { steps: 14, aob: 0.2, rf: (t) => 1 + 0.12 * Math.sin(t * 60) });
  const top = pts[3];
  for (let k = 0; k < 13; k++) {
    const a = k / 13 * TAU + 0.3, dx = Math.cos(a), dz = Math.sin(a), len = 3.2 + (k % 3) * 0.5, up = 0.55 + (k % 2) * 0.35, c = k % 2 ? 0x2c5a2a : 0x35682f;
    const f = [[top[0], top[1] - 0.1, top[2]], [top[0] + dx * len * 0.35, top[1] + up * len * 0.45, top[2] + dz * len * 0.35], [top[0] + dx * len * 0.75, top[1] + up * len * 0.3 - 0.2, top[2] + dz * len * 0.75], [top[0] + dx * len, top[1] - len * 0.35, top[2] + dz * len]];
    // frond: two-sided strip
    const nx = -dz * 0.5, nz = dx * 0.5;
    for (let j = 0; j < 3; j++) { const w0 = (1 - j / 3) * 0.55, w1 = (1 - (j + 1) / 3) * 0.55, a0 = f[j], a1 = f[j + 1]; m.quad([a0[0] - nx * w0, a0[1], a0[2] - nz * w0], [a0[0] + nx * w0, a0[1], a0[2] + nz * w0], [a1[0] + nx * w1, a1[1], a1[2] + nz * w1], [a1[0] - nx * w1, a1[1], a1[2] - nz * w1], c, { aob: 0.1 }); }
  }
  for (let k = 0; k < 4; k++) m.sph(top[0] + Math.cos(k * 1.6) * 0.3, top[1] - 0.4, top[2] + Math.sin(k * 1.6) * 0.3, 0.22, 0.26, 0.22, 0x5a4a22, {}, 6, 4);
  return m.build();
}
function bambooProto() {
  const m = protoMesher(12), rnd = mulberry32(5);
  for (let k = 0; k < 8; k++) {
    const a = rnd() * TAU, r = Math.sqrt(rnd()) * 1.4, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 8 + rnd() * 6, lean = 0.5 + rnd() * 1.4, lx = Math.cos(a) * lean, lz = Math.sin(a) * lean;
    const pts = [[x, 0, z], [x + lx * 0.1, h * 0.35, z + lz * 0.1], [x + lx * 0.4, h * 0.7, z + lz * 0.4], [x + lx, h, z + lz]];
    m.tube(pts, 0.1, 0.05, 5, k % 3 ? 0x7a8a3a : 0x6a7a30, { steps: 9, aob: 0.1, rf: (t) => 1 + 0.18 * Math.sin(t * 52) });
    for (let j = 0; j < 4; j++) { const t = 0.58 + j * 0.11, px = x + lx * t * t * 1.05, pz = z + lz * t * t * 1.05, py = h * t, la = rnd() * TAU; m.cone(px, py, pz, 0.28, 1.4 + rnd() * 0.5, 4, 0x4f7a2a, { rz: Math.cos(la) * 1.25, rx: Math.sin(la) * 1.25, aob: 0.1 }); }
  }
  return m.build();
}
function fernProto() {
  const m = protoMesher(13);
  for (let k = 0; k < 8; k++) {
    const a = k / 8 * TAU + (k % 2) * 0.3, dx = Math.cos(a), dz = Math.sin(a), len = 1.5 + (k % 3) * 0.25, nx = -dz * 0.22, nz = dx * 0.22;
    for (let j = 0; j < 4; j++) {
      const t0 = j / 4, t1 = (j + 1) / 4, p = (t) => [dx * len * t, 0.15 + Math.sin(t * 1.9) * len * 0.55 - t * t * 0.4, dz * len * t], p0 = p(t0), p1 = p(t1), w0 = 0.26 * (1 - t0 * 0.85), w1 = 0.26 * (1 - t1 * 0.85);
      m.quad([p0[0] - nx * w0 * 4, p0[1], p0[2] - nz * w0 * 4], [p0[0] + nx * w0 * 4, p0[1], p0[2] + nz * w0 * 4], [p1[0] + nx * w1 * 4, p1[1], p1[2] + nz * w1 * 4], [p1[0] - nx * w1 * 4, p1[1], p1[2] - nz * w1 * 4], k % 2 ? 0x2f6a2a : 0x3d7a30, { aob: 0.2 });
    }
  }
  return m.build();
}
function grassProto() {
  const m = protoMesher(14), rnd = mulberry32(9);
  for (let k = 0; k < 6; k++) {
    const a = rnd() * TAU, r = rnd() * 0.25, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.55 + rnd() * 0.5, w = 0.09, ba = rnd() * TAU, bx = Math.cos(ba) * h * 0.5, bz = Math.sin(ba) * h * 0.5, ux = -Math.sin(ba) * w, uz = Math.cos(ba) * w;
    m.quad([x - ux, 0, z - uz], [x + ux, 0, z + uz], [x + ux * 0.6 + bx * 0.5, h * 0.55, z + uz * 0.6 + bz * 0.5], [x - ux * 0.6 + bx * 0.5, h * 0.55, z - uz * 0.6 + bz * 0.5], 0x1c3d16, { aob: 0 });
    m.quad([x - ux * 0.6 + bx * 0.5, h * 0.55, z - uz * 0.6 + bz * 0.5], [x + ux * 0.6 + bx * 0.5, h * 0.55, z + uz * 0.6 + bz * 0.5], [x + bx, h, z + bz], [x + bx, h, z + bz], 0x4f8a2a, { aob: 0 });
  }
  return m.build();
}

export function buildFoliage(env) {
  const { ctx, H, S, sh, keepOut, noise, level } = env, group = env.group;
  const Q = level === "low" ? 0.4 : level === "medium" ? 0.7 : 1, rnd = mulberry32(777), R = (a, b) => a + (b - a) * rnd();
  const matSway = makeFoliageMaterial(sh), matStill = makeFoliageMaterial(sh, { sway: 0.15, key: "s" }), matSway2 = makeFoliageMaterial(sh, { side: THREE.DoubleSide, key: "d" }), matGrass = makeFoliageMaterial(sh, { side: THREE.DoubleSide, amp: "0.16", base: 0.0, lift: "0.1", key: "g", rough: 0.7 }), matRock = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, envMapIntensity: 0.8 });
  env.disposers.push(() => { matSway.dispose(); matSway2.dispose(); matStill.dispose(); matGrass.dispose(); matRock.dispose(); });
  const geos = { blob: blobGeo(1, 1), blobLo: blobGeo(2, 0, 0x2e5a26, 0x10281a), rock: [rockGeo(1), rockGeo(2), rockGeo(3)], palm: palmProto(), bamboo: bambooProto(), fern: fernProto(), grass: grassProto() };
  const trunkM = new Mesher({ ground: () => -999, seed: 21, def: { jit: 0, aob: 0.3, gao: 0, dirt: 0, vari: 0, moss: 0, wet: 0, bev: 0 } });
  trunkM.lathe(0, 0, 0, [[0, 0], [1.9, 0], [1.35, 0.35], [1.0, 1.1], [0.74, 2.2], [0.62, 4], [0.52, 7], [0.46, 10], [0.0, 10.05]], 7, 0x5a4636, { aob: 0.3 });
  geos.trunk = trunkM.build();
  env.disposers.push(() => { for (const k in geos) { const v = geos[k]; (Array.isArray(v) ? v : [v]).forEach((g) => g.dispose()); } });

  const sets = {};
  const inst = (key, geo, mat, cap, o = {}) => {
    const mesh = new THREE.InstancedMesh(geo, mat, cap); mesh.count = 0; mesh.castShadow = o.cast !== false; mesh.receiveShadow = !!o.receive; mesh.name = "foliage-" + key;
    mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage); group.add(mesh); sets[key] = mesh;
    env.disposers.push(() => { group.remove(mesh); mesh.dispose(); }); return mesh;
  };
  // heavy sets are split into a 3x3 grid of meshes so the frustum can cull whole cells
  const multi = (key, geo, mat, cap, o = {}) => {
    const NC = 3, cells = [], per = Math.ceil(cap / (NC * NC) * 2.2) + 8;
    for (let i = 0; i < NC * NC; i++) cells.push(inst(key + i, geo, mat, per, o));
    return { cells, get count() { let n = 0; for (const c of cells) n += c.count; return n; }, pick(x, z) { const i = clamp(Math.floor((z + 165) / 110), 0, NC - 1), j = clamp(Math.floor((x + 165) / 110), 0, NC - 1); return cells[i * NC + j]; } };
  };
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
  let hidden = false;                                               // set while scattering something too close to the arena
  const inArena = (x, z, pad = 0) => Math.hypot(x - COLOSSEUM.x, z - COLOSSEUM.z) < COLOSSEUM.r + pad;
  const add = (mesh0, x, y, z, sx, sy, sz, ry, color, rx = 0, rz = 0) => {
    if (hidden || inArena(x, z)) return true;
    const mesh = mesh0.cells ? mesh0.pick(x, z) : mesh0;
    if (mesh.count >= mesh.instanceMatrix.count) return false;
    _e.set(rx, ry, rz, "YXZ"); _q.setFromEuler(_e); _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz)); mesh.setMatrixAt(mesh.count, _m);
    if (color != null) { _c.set(color); mesh.setColorAt(mesh.count, _c); } mesh.count++; return true;
  };
  const finishSet = (mesh) => { mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; mesh.computeBoundingSphere(); };
  const refresh = () => { for (const k in sets) finishSet(sets[k]); };

  const nCanopy = Math.round(1700 * Q), nTrunk = Math.round(220 * Q), nPalm = Math.round(34 * Q), nBam = Math.round(18 * Q), nFern = Math.round(340 * Q), nGrass = Math.round(1900 * Q), nRock = Math.round(110 * Q), nShrub = Math.round(100 * Q);
  const canopy = multi("canopy", geos.blob, matSway, 1500), canopyLo = multi("canopyLo", geos.blobLo, matSway, nCanopy + 400, { cast: false }), trunks = multi("trunks", geos.trunk, matStill, nTrunk + 60), palms = multi("palms", geos.palm, matSway2, nPalm + 10), bamboo = multi("bamboo", geos.bamboo, matSway2, nBam + 4, { cast: false }), ferns = multi("ferns", geos.fern, matSway2, nFern + 20, { cast: false }), grass = multi("grass", geos.grass, matGrass, nGrass + 50, { cast: false });
  const rocks = geos.rock.map((g, i) => inst("rock" + i, g, matRock, Math.round(nRock / 3) + 20, { receive: true }));
  const GREENS = [0x9fd08a, 0xb4e09a, 0x8cc47c, 0xc2e8a0, 0x7fb870, 0xd0e8a0];

  const zones = ZONES;
  const colTree = (x, y, z, r, h, kind = "wood") => { env.colliders.push(ctx.physics.addStatic(ctx.RAPIER.ColliderDesc.cylinder(h / 2, r).setTranslation(x, y + h / 2, z), kind)); };
  const corridor = (x, z) => Math.abs(x) < 13 && z > -44 && z < 125;
  const free = (x, z, r, o = {}) => {
    const Rr = Math.hypot(x, z); if (Rr > (o.maxR || BOUNDS * 0.85)) return false;
    if (corridor(x, z) && !o.corr) return false;
    const y = H(x, z); if (y < (o.minY == null ? 0.9 : o.minY)) return false;
    if (S.slopeAt(x, z) > (o.slope == null ? 0.42 : o.slope)) return false;
    if (S.roadEdge(x, z) < r + (o.road == null ? 1.6 : o.road)) return false;
    if (S.paveAt(x, z) > 0.12) return false;
    for (const k of keepOut) { const d = Math.hypot(x - k.x, z - k.z); if (d < k.r + r) return false; }
    for (const q of zones) if (Math.hypot(x - q.x, z - q.z) < q.radius + 2.5 + r) return false;
    return true;
  };
  const spots = (n, r, o = {}) => {
    const out = []; let tries = 0;
    while (out.length < n && tries++ < n * 40) {
      const a = rnd() * TAU, d = Math.sqrt(rnd()) * (o.maxR || BOUNDS * 0.85), x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (o.density && noise.fbm(x * o.density, z * o.density, 2) < (o.thr == null ? -0.05 : o.thr)) continue;
      if (free(x, z, r, o)) out.push([x, z]);
    }
    return out;
  };

  // ---------- peepal / jungle trees in the valley ----------
  const nTrees = Math.round(82 * Q);
  for (const [x, z] of spots(nTrees, 3.0, { density: 0.02, thr: -0.12 })) {
    const y = H(x, z), s = R(0.75, 1.25), th = 6 + 5 * s, ry = rnd() * TAU;
    hidden = inArena(x, z, 4);
    add(trunks, x, y - 0.3, z, s * R(0.8, 1.1), th / 10 * R(0.9, 1.15), s * R(0.8, 1.1), ry, null);
    if (!hidden) colTree(x, y, z, 0.7 * s, th);
    const nb = 5 + ((rnd() * 3) | 0);
    for (let k = 0; k < nb; k++) { const a = rnd() * TAU, d = rnd() * 3.2 * s, rr = R(2.6, 4.2) * s; add(canopy, x + Math.cos(a) * d, y + th + R(-1.5, 2.2) * s, z + Math.sin(a) * d, rr, rr * R(0.75, 1.0), rr, rnd() * 6, GREENS[(rnd() * GREENS.length) | 0]); }
    if (rnd() < 0.5) for (let k = 0; k < 2; k++) add(canopy, x + R(-3, 3), y + th * 0.55, z + R(-3, 3), 2.2, 1.7, 2.2, rnd() * 6, GREENS[(rnd() * GREENS.length) | 0]);
  }
  hidden = false;
  // ---------- palms ----------
  for (const [x, z] of spots(nPalm, 1.2, { density: 0.03, thr: -0.2 })) { const y = H(x, z), s = R(0.8, 1.3); hidden = inArena(x, z, 4); add(palms, x, y - 0.1, z, s, s * R(0.9, 1.2), s, rnd() * TAU, [0xd8e8c0, 0xffffff, 0xc8dca8][(rnd() * 3) | 0]); if (!hidden) colTree(x, y, z, 0.4 * s, 7); hidden = false; }
  // ---------- bamboo groves ----------
  const groves = [[96, -14], [112, -30], [84, -46], [108, -48], [-42, 60], [-64, 70], [58, 100], [30, 104]];
  for (let g = 0; g < groves.length; g++) {
    const [gx, gz] = groves[g]; let placed = 0;
    for (let t = 0; t < 60 && placed < Math.max(2, Math.round(nBam / groves.length)); t++) { const x = gx + R(-9, 9), z = gz + R(-9, 9); if (!free(x, z, 1.8)) continue; const y = H(x, z), s = R(0.85, 1.2); hidden = inArena(x, z, 5); add(bamboo, x, y - 0.1, z, s, s * R(0.9, 1.15), s, rnd() * TAU, [0xd0e0a0, 0xffffff, 0xb8d890][(rnd() * 3) | 0]); if (!hidden) colTree(x, y, z, 1.4 * s, 10, "wood"); hidden = false; placed++; }
  }
  // ---------- shrubs ----------
  for (const [x, z] of spots(nShrub, 1.0, { density: 0.04, thr: -0.25, slope: 0.6 })) { const y = H(x, z), s = R(0.9, 2.0); add(canopy, x, y + s * 0.5, z, s * 1.4, s * 0.9, s * 1.4, rnd() * 6, GREENS[(rnd() * GREENS.length) | 0]); }
  // ---------- dense rim jungle (not reachable: hills + cliffs) ----------
  const rimN = Math.round(620 * Q);
  let placedRim = 0, tries = 0;
  while (placedRim < rimN && tries++ < rimN * 10) {
    const a = rnd() * TAU, d = R(BOUNDS * 0.68, BOUNDS * 1.08), x = Math.cos(a) * d, z = Math.sin(a) * d; if (Math.abs(x) > GRID.half - 2 || Math.abs(z) > GRID.half - 2) continue;
    if (S.roadEdge(x, z) < 6) continue; const y = H(x, z); if (y < 2.5) continue;
    if (S.slopeAt(x, z) > 1.9) continue;
    if (d < 124) { let bad = false; for (const k of keepOut) if (Math.hypot(x - k.x, z - k.z) < k.r + 5) { bad = true; break; } if (bad) continue; if (corridor(x, z)) continue; }
    const rr = R(3.0, 6.2), nb = 2 + ((rnd() * 2) | 0);
    if (rnd() < 0.1 && trunks.count < nTrunk + 40) add(trunks, x, y - 0.5, z, 1.3, R(0.7, 1.2), 1.3, rnd() * TAU, null);
    for (let k = 0; k < nb; k++) if (canopyLo.count < nCanopy + 380) add(canopyLo, x + R(-2.5, 2.5), y + rr * R(0.2, 0.55) + R(0, 1.4), z + R(-2.5, 2.5), rr, rr * R(0.6, 0.85), rr, rnd() * 6, [0x6a9e5a, 0x7ab068, 0x5a8a4c, 0x88b878][(rnd() * 4) | 0]);
    placedRim++;
  }
  // ---------- ferns + grass tufts ----------
  for (const [x, z] of spots(nFern, 0.6, { density: 0.05, thr: -0.2, slope: 0.6, road: 0.2, corr: true })) { const s = R(0.8, 1.7); add(ferns, x, H(x, z) - 0.05, z, s, s * R(0.8, 1.2), s, rnd() * TAU, [0xb0e090, 0xffffff, 0x98d080][(rnd() * 3) | 0]); }
  for (let k = 0, n = 0; n < nGrass && k < nGrass * 6; k++) {
    const a = rnd() * TAU, d = Math.sqrt(rnd()) * BOUNDS * 0.93, x = Math.cos(a) * d, z = Math.sin(a) * d, y = H(x, z);
    if (y < 0.7 || S.slopeAt(x, z) > 0.7 || S.paveAt(x, z) > 0.1 || S.roadEdge(x, z) < 0.4) continue;
    let bad = false; for (const kk of keepOut) if (Math.hypot(x - kk.x, z - kk.z) < kk.r * 0.8) { bad = true; break; } if (bad) continue;
    const dense = noise.fbm(x * 0.05 + 4, z * 0.05, 2); if (dense < -0.25 && rnd() < 0.8) continue;
    const s = R(0.8, 1.6); add(grass, x, y - 0.03, z, s, s * R(0.8, 1.5), s, rnd() * TAU, [0xb8e8a0, 0xffffff, 0xa0d888, 0xd0f0a8][(rnd() * 4) | 0]); n++;
  }
  // ---------- boulders ----------
  for (const [x, z] of spots(nRock, 1.4, { slope: 0.8, road: 2.4, density: 0.03, thr: -0.3 })) {
    const i = (rnd() * 3) | 0, s = Math.pow(rnd(), 1.8) * 2.4 + 0.45, y = H(x, z);
    add(rocks[i], x, y + s * 0.2, z, s * R(0.9, 1.4), s * R(0.7, 1.1), s * R(0.9, 1.4), rnd() * TAU, [0xffffff, 0xe8e0d0, 0xd8e0d0][(rnd() * 3) | 0], R(-0.2, 0.2), R(-0.2, 0.2));
    if (s > 0.95 && !inArena(x, z)) env.colliders.push(ctx.physics.addStatic(ctx.RAPIER.ColliderDesc.ball(s * 0.82).setTranslation(x, y + s * 0.15, z), "stone"));
  }
  refresh();
  return { Q, sets, free, spots, add, canopy, canopyLo, geos, matSway, matStill, matGrass, colTree, refresh };
}

// The great banyan: buttressed trunk, branches, thick pillar roots, hanging rope roots, a stone seat and a ruined shrine swallowed by roots.
export function buildBanyan(env, fol) {
  const { H, noise } = env, b = L.banyan, y0 = H(b.x, b.z), m = new Mesher({ ground: () => -999, seed: 401, def: { jit: 0.04, aob: 0.2, gao: 0, dirt: 0, vari: 0.06, moss: 0, wet: 0, bev: 0 } });
  const rnd = mulberry32(4242), R = (a, c) => a + (c - a) * rnd();
  m.place(b.x, y0, b.z, 0);
  const bark = 0x5a4838, bark2 = 0x6a5844;
  m.lathe(0, -0.5, 0, [[0, 0], [3.6, 0], [2.7, 0.7], [2.2, 2.0], [1.9, 4], [1.85, 7], [2.1, 9], [1.6, 10.2], [0, 10.4]], 12, bark, { aob: 0.3 });
  // buttress roots
  for (let k = 0; k < 7; k++) { const a = k / 7 * TAU + R(-0.2, 0.2), dx = Math.cos(a), dz = Math.sin(a); m.tube([[dx * 1.2, 3.4, dz * 1.2], [dx * 2.6, 1.1, dz * 2.6], [dx * 4.6, 0.1, dz * 4.6], [dx * 6.0, -0.4, dz * 6.0]], 0.5, 0.18, 6, bark2, { steps: 10 }); }
  // main branches
  const tips = [];
  for (let k = 0; k < 6; k++) {
    const a = k / 6 * TAU + R(-0.3, 0.3), dx = Math.cos(a), dz = Math.sin(a), len = R(11, 16), h0 = 8.5 + R(0, 1.5);
    const pts = [[dx * 1.0, h0, dz * 1.0], [dx * len * 0.35, h0 + 2.6, dz * len * 0.35], [dx * len * 0.7, h0 + 3.8, dz * len * 0.7], [dx * len, h0 + 3.4, dz * len]];
    m.tube(pts, 0.85, 0.28, 7, bark, { steps: 12 }); tips.push(pts);
  }
  // aerial pillar roots dropping from the branches
  const roots = [];
  for (let k = 0; k < 20; k++) {
    const br = tips[(rnd() * tips.length) | 0], t = R(0.35, 0.95), px = lerp(br[0][0], br[3][0], t) + R(-1, 1), pz = lerp(br[0][2], br[3][2], t) + R(-1, 1), py = lerp(br[0][1], br[3][1], t) + 1.5 - t;
    const r = R(0.18, 0.45) * (1.4 - t * 0.5), sway = R(-0.5, 0.5);
    m.tube([[px, py, pz], [px + sway * 0.4, py * 0.65, pz + sway * 0.3], [px + sway * 0.7, py * 0.3, pz + sway * 0.6], [px + sway, -0.3, pz + sway * 0.8]], r * 0.7, r * 1.3, 6, bark2, { steps: 10 });
    if (r > 0.28) roots.push([px + sway, pz + sway * 0.8, r]);
  }
  for (let k = 0; k < 70; k++) {   // thin hanging roots
    const br = tips[(rnd() * tips.length) | 0], t = R(0.2, 1), px = lerp(br[0][0], br[3][0], t) + R(-1.5, 1.5), pz = lerp(br[0][2], br[3][2], t) + R(-1.5, 1.5), py = lerp(br[0][1], br[3][1], t) + 1.0, len = R(3, 8.5);
    m.tube([[px, py, pz], [px + R(-0.2, 0.2), py - len * 0.5, pz + R(-0.2, 0.2)], [px + R(-0.3, 0.3), py - len, pz + R(-0.3, 0.3)]], 0.06, 0.025, 4, 0x5a4a38, { steps: 5, cap: false });
  }
  const g = m.build(), mesh = new THREE.Mesh(g, fol.matStill); mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = "banyan"; env.group.add(mesh); env.disposers.push(() => { env.group.remove(mesh); g.dispose(); });
  env.colliders.push(env.ctx.physics.addStatic(env.ctx.RAPIER.ColliderDesc.cylinder(5, 2.4).setTranslation(b.x, y0 + 5, b.z), "wood"));
  for (const [rx, rz, rr] of roots) env.colliders.push(env.ctx.physics.addStatic(env.ctx.RAPIER.ColliderDesc.cylinder(2.5, Math.max(0.3, rr)).setTranslation(b.x + rx, y0 + 2.5, b.z + rz), "wood"));
  // canopy
  const cm = fol.canopy;
  for (let k = 0; k < 64; k++) {
    const a = rnd() * TAU, d = Math.sqrt(rnd()) * 20, x = b.x + Math.cos(a) * d, z = b.z + Math.sin(a) * d, hy = 15 + R(0, 7) - d * 0.15, rr = R(4.5, 8.5);
    fol.add(cm, x, y0 + hy, z, rr, rr * R(0.55, 0.8), rr, rnd() * 6, [0x4a7a3c, 0x588a48, 0x3e6a34, 0x66965a][(rnd() * 4) | 0]);
  }
  fol.refresh();
  env.keepOut.push({ x: b.x, z: b.z, r: 9 }, { x: b.x + 9, z: b.z + 3, r: 6 }, { x: b.x - 9, z: b.z - 3, r: 6 });
}

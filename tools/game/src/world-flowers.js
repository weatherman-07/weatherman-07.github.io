// Flowers everywhere: marigold beds in stone planters, wildflower meadows, hibiscus / jasmine / oleander bushes, bougainvillea spilling over walls,
// frangipani trees, lotus on the ponds and in the stepwell, and marigold garlands. Everything is instanced, sways in the wind, and carries an
// emissive hint (flower heads glow a little in lamp light). Heads are flagged by a vertex mask and tinted per instance.
import * as THREE from "three";
import { Mesher, finish, mulberry32, sstep, lerp, clamp, TAU } from "./world-util.js";
import { L, ZONES, WL, ROADS, ARENA, ARENA_AXIS, ARENA_GATES, COL, arenaAt } from "./world-layout.js";
import { C } from "./world-gopuram.js";

const proto = (seed) => new Mesher({ ground: () => -999, seed, def: { jit: 0, aob: 0, gao: 0, dirt: 0, vari: 0, moss: 0, wet: 0, bev: 0 } });
const W = 0xffffff, STEM = 0x2c5a24, LEAF = 0x2a5a22, LEAF2 = 0x336a2a;

function flowerMaterial(sh, amp = "0.12") {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.8 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = sh.U.uTime; s.uniforms.uDay = sh.U.uDay;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float aMask; attribute vec3 aTint; varying float vMask; varying vec3 vTint; uniform float uTime;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
      vMask = aMask; vTint = aTint; vec3 ip_ = vec3(instanceMatrix[3]); float ph_ = ip_.x * 0.21 + ip_.z * 0.17;
      float hh_ = max(position.y, 0.0), amp_ = hh_ * ${amp};
      transformed.x += sin(uTime * 1.7 + ph_ + position.y * 2.0) * amp_ + sin(uTime * 3.3 + ph_ * 2.0) * amp_ * 0.3; transformed.z += cos(uTime * 1.4 + ph_ * 1.3) * amp_ * 0.8;`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vMask; varying vec3 vTint; uniform float uDay;")
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vTint, vMask);")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vTint * vMask * 0.45 * (1.0 - 0.85 * uDay);");
  };
  m.customProgramCacheKey = () => "wflower" + amp;
  return m;
}
const withMask = (g) => { const c = g.attributes.color, a = new Float32Array(c.count); for (let i = 0; i < c.count; i++) a[i] = c.getX(i) > 0.8 && c.getY(i) > 0.8 && c.getZ(i) > 0.8 ? 1 : 0; g.setAttribute("aMask", new THREE.BufferAttribute(a, 1)); return g; };
const col = (h) => new THREE.Color(h);

function marigoldGeo() {
  const m = proto(1), r = mulberry32(2);
  for (let k = 0; k < 5; k++) { const a = r() * TAU, d = 0.1 + r() * 0.22, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 0.28 + r() * 0.2; m.cyl(x, 0, z, 0.012, 0.016, h, 3, STEM, { noTop: true, noBot: true }); m.sph(x, h + 0.02, z, 0.1, 0.065, 0.1, W, {}, 4, 2); }
  for (let k = 0; k < 4; k++) { const a = k / 4 * TAU; m.quad([0, 0.02, 0], [Math.cos(a) * 0.3, 0.2, Math.sin(a) * 0.3], [Math.cos(a + 0.4) * 0.34, 0.12, Math.sin(a + 0.4) * 0.34], [Math.cos(a + 0.2) * 0.12, 0.02, Math.sin(a + 0.2) * 0.12], LEAF2, {}); }
  return withMask(m.build());
}
function wildGeo() {
  const m = proto(3), r = mulberry32(4);
  for (let k = 0; k < 2; k++) { const a = r() * TAU, d = r() * 0.2, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 0.3 + r() * 0.3; m.cyl(x, 0, z, 0.008, 0.012, h, 3, STEM, { noTop: true, noBot: true }); m.sph(x, h, z, 0.055, 0.04, 0.055, W, {}, 4, 2); }
  return withMask(m.build());
}
function bushGeo() {
  const m = proto(5), r = mulberry32(6);
  m.sph(0, 0.72, 0, 1.0, 0.78, 1.0, 0x20481f, { aob: 0.3 }, 7, 4);
  for (let k = 0; k < 10; k++) { const a = r() * TAU, e = 0.25 + r() * 1.0, rx = Math.cos(a) * Math.cos(e) * 1.02, rz = Math.sin(a) * Math.cos(e) * 1.02; m.sph(rx, 0.72 + Math.sin(e) * 0.8, rz, 0.17, 0.12, 0.17, W, {}, 4, 2); }
  return withMask(m.build());
}
function bougainGeo() {
  const m = proto(7), r = mulberry32(8);
  for (let k = 0; k < 6; k++) { const x = (k - 2.5) * 0.3 + (r() - 0.5) * 0.1; let y = 0; for (let j = 0; j < 5; j++) { const s = 0.26 - j * 0.02, ox = (r() - 0.5) * 0.1, z = 0.05 + r() * 0.12; m.quad([x + ox, y, z], [x + ox + s * 0.6, y - s * 0.5, z + 0.02], [x + ox, y - s, z], [x + ox - s * 0.6, y - s * 0.5, z - 0.02], W, {}); if (j % 2 === 0) m.quad([x + ox, y - 0.1, z + 0.05], [x + ox + 0.22, y - 0.3, z + 0.08], [x + ox + 0.08, y - 0.46, z + 0.05], [x + ox - 0.1, y - 0.28, z], LEAF2, {}); y -= s * 0.8; } }
  return withMask(m.build());
}
function frangiGeo() {
  const m = proto(9), r = mulberry32(10);
  m.tube([[0, 0, 0], [0.1, 1.2, 0.05], [0.0, 2.2, -0.1]], 0.2, 0.13, 5, 0x6e665a, { steps: 4 });
  for (let k = 0; k < 4; k++) { const a = k / 4 * TAU + 0.4, dx = Math.cos(a), dz = Math.sin(a); m.tube([[0, 2.0, -0.1], [dx * 0.7, 2.7, dz * 0.7 - 0.1], [dx * 1.5, 3.2, dz * 1.5 - 0.1]], 0.1, 0.05, 4, 0x6e665a, { steps: 3 });
    for (let j = 0; j < 2; j++) { const lx = dx * (1.2 + j * 0.4), lz = dz * (1.2 + j * 0.25) - 0.1; m.sph(lx, 3.0 + j * 0.12, lz, 0.55, 0.14, 0.2, 0x2f5f2a, { rz: dx * 0.3, ry: -a }, 5, 3); }
    for (let j = 0; j < 3; j++) { const lx = dx * (1.1 + r() * 0.8) + (r() - 0.5) * 0.4, lz = dz * (1.1 + r() * 0.8) + (r() - 0.5) * 0.4 - 0.1; m.cyl(lx, 3.15 + r() * 0.3, lz, 0.17, 0.12, 0.03, 5, W, {}); } }
  return withMask(m.build());
}
function lotusLeafGeo() { const m = proto(11); m.cyl(0, 0, 0, 0.55, 0.62, 0.025, 11, 0x2d6a38, {}); m.cyl(0, 0.0, 0, 0.12, 0.12, 0.05, 6, 0x3a7a44, {}); return withMask(m.build()); }
function lotusFlowerGeo() {
  const m = proto(12); m.cyl(0, 0, 0, 0.012, 0.016, 0.5, 4, STEM, {});
  for (let ring = 0; ring < 2; ring++) for (let k = 0; k < 8; k++) { const a = k / 8 * TAU + ring * 0.4, lean = 0.55 - ring * 0.25, rr = 0.04 + ring * 0.035; m.cone(Math.cos(a) * rr, 0.5, Math.sin(a) * rr, 0.07, 0.3 - ring * 0.04, 4, W, { rx: Math.sin(a) * lean, rz: -Math.cos(a) * lean }); }
  m.cyl(0, 0.5, 0, 0.04, 0.04, 0.12, 6, 0xd8a52a, {});
  return withMask(m.build());
}
function beadGeo() { const m = proto(13); m.sph(0, 0, 0, 0.11, 0.08, 0.11, W, {}, 4, 2); return withMask(m.build()); }

export function buildFlowers(env, fol) {
  const { H, S, sh, level, group, noise } = env, Q = level === "low" ? 0.45 : level === "medium" ? 0.75 : 1, rnd = mulberry32(8080), R = (a, b) => a + (b - a) * rnd();
  const mat = flowerMaterial(sh), matLotus = flowerMaterial(sh, "0.0"), matTree = flowerMaterial(sh, "0.03");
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
  const marigold = mk(marigoldGeo(), mat, 520), wild = mk(wildGeo(), mat, Math.round(420 * Q) + 20), bush = mk(bushGeo(), mat, 180), bougain = mk(bougainGeo(), mat, 110), frangi = mk(frangiGeo(), matTree, 40, true), leaf = mk(lotusLeafGeo(), matLotus, 220), lotus = mk(lotusFlowerGeo(), matLotus, 90), bead = mk(beadGeo(), mat, 0, false, 4300);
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
  env.disposers.push(() => { for (const s of sets) for (const c of s.cells) { group.remove(c.mesh); c.g.dispose(); c.mesh.dispose(); } mat.dispose(); matLotus.dispose(); matTree.dispose(); });
}

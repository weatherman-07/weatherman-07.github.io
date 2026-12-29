// Jungle: instanced peepal/palm/bamboo trees, the great banyan with aerial roots, dense rim jungle, ferns, reeds, boulders
// (the grass carpet is world-grass.js). Crowns are clusters of leaf cards, palms and ferns are built leaflet by leaflet; everything
// sways in the wind of world-wind.js. Trunks get Rapier colliders.
import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Mesher, createNoise, mulberry32, sstep, lerp, clamp, TAU } from "./world-util.js";
import { L, ZONES, BOUNDS, GRID, FALLS } from "./world-layout.js";
import { PLACES } from "./story-places.js";
import { getWind, WIND_PARS } from "./world-wind.js";
import { buildGrass } from "./world-grass.js";

const hexC = (h) => new THREE.Color(h);
const UP = new THREE.Vector3(0, 1, 0);

// how each kind of plant moves; wp = world position, ip_ = instance origin, lean_ = wind lean for a unit of flexibility
const MOVE = {
  trunk: `float h_ = max(wp.y - ip_.y, 0.0) * 0.1; wp.xz += lean_ * h_ * h_ * 0.1;`,
  leaf: `wp.xz += lean_ * 0.24; wp.y += sin(uTime * 1.9 + ph_ * 3.0) * 0.07 * uWind.z;
    float f_ = sin(uTime * (3.5 + uWind.z * 3.0) + dot(transformed, vec3(9.1, 7.3, 8.7)) + ph_ * 5.0) * (0.018 + 0.05 * uWind.z * windGust(ip_.xz));
    wp.xyz += vec3(f_, f_ * 0.7, -f_);`,
  palm: `float h_ = max(wp.y - ip_.y, 0.0) * 0.12; wp.xz += lean_ * h_ * h_ * 0.55;
    float r_ = length(transformed.xz) * step(6.3, transformed.y); wp.xz += lean_ * r_ * 0.16;
    wp.y += sin(uTime * 3.1 + r_ * 1.8 + atan(transformed.z, transformed.x + 1e-4) * 3.0 + ph_) * 0.055 * r_ * (0.25 + uWind.z);`,
  bamboo: `float h_ = max(wp.y - ip_.y, 0.0) / 11.0; wp.xz += lean_ * h_ * h_ * 1.5;
    wp.xz += sin(uTime * 4.3 + dot(transformed, vec3(5.0, 3.0, 4.0))) * 0.035 * uWind.z * h_;`,
  plant: `float h_ = max(wp.y - ip_.y, 0.0); wp.xz += lean_ * h_ * 0.3; wp.y -= dot(lean_, lean_) * h_ * 0.05;
    wp.xz += sin(uTime * 3.7 + dot(transformed, vec3(6.0, 2.0, 5.0)) + ph_) * 0.02 * h_;
    wp.xyz = plantBend(wp.xyz, ip_.xz, h_);`,
};

export function makeFoliageMaterial(env, kind, o = {}) {
  const wind = getWind(env);
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: o.rough || 0.68, metalness: 0, side: o.side || THREE.FrontSide, envMapIntensity: 0.75 });
  if (o.map) { m.map = o.map; m.alphaTest = 0.45; }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, wind.U);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\n" + WIND_PARS + "varying float vBack;")
      .replace("#include <project_vertex>", `
      vec4 wp = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        wp = instanceMatrix * wp; vec3 ip_ = instanceMatrix[3].xyz;
      #else
        vec3 ip_ = vec3(0.0);
      #endif
      float ph_ = ip_.x * 0.13 + ip_.z * 0.11 + ip_.y * 0.37;
      vec2 lean_ = windLean(ip_.xz, ph_);
      { ${MOVE[kind]} }
      vBack = pow(max(dot(normalize(wp.xyz - cameraPosition), uSun), 0.0), 3.0);
      vec4 mvPosition = modelViewMatrix * wp;
      gl_Position = projectionMatrix * mvPosition;`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uDay; varying float vBack;").replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      totalEmissiveRadiance += diffuseColor.rgb * (vec3(1.0, 0.95, 0.5) * vBack * uDay * ${(o.trans || 0).toFixed(2)} + ${(o.lift == null ? 0.05 : o.lift).toFixed(2)} * (1.0 - 0.75 * uDay));`);
    // two-sided leaves keep their rounded (crown) normals on both faces
    if (o.side === THREE.DoubleSide) s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal = normalize(vNormal);");
    // far-away mips lose alpha coverage: boost it so crowns do not thin out with distance
    if (o.map) s.fragmentShader = s.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>
      { vec2 tc_ = vMapUv * 256.0; diffuseColor.a *= 1.0 + max(0.0, 0.5 * log2(max(dot(dFdx(tc_), dFdx(tc_)), dot(dFdy(tc_), dFdy(tc_))))) * 0.3; }`);
  };
  if (kind === "trunk") { const base = m.onBeforeCompile; m.onBeforeCompile = (s) => {      // furrowed bark
    base(s); s.uniforms.uNzW = wind.U.uNzW;
    s.vertexShader = s.vertexShader.replace("varying float vBack;", "varying float vBack; varying vec3 vBark;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvBark = transformed;");
    s.fragmentShader = s.fragmentShader.replace("varying float vBack;", "varying float vBack; varying vec3 vBark; uniform sampler2D uNzW;").replace("#include <color_fragment>", `#include <color_fragment>
      { vec2 q_ = vec2((vBark.x - vBark.z) * 1.35, vBark.y * 0.09); float a_ = texture2D(uNzW, q_).g, b_ = texture2D(uNzW, q_ * vec2(2.7, 3.1) + 0.31).r;
        diffuseColor.rgb *= 0.5 + 0.75 * a_ + 0.45 * b_; }`); }; }
  m.customProgramCacheKey = () => "wfoliage-" + kind + (o.map ? "m" : "") + (o.side === THREE.DoubleSide ? "2" : "1") + (o.trans || 0);
  return m;
}

// ------------------------------------------------------------------------------------------------- generated leaf texture
// a spray of pointed leaves (pale, so vertex and instance colours tint it) with a solid heart
function leafTexture() {
  const S = 256, d = new Uint8Array(S * S * 4), rnd = mulberry32(99);
  for (let i = 0; i < S * S; i++) { d[i * 4] = 160; d[i * 4 + 1] = 188; d[i * 4 + 2] = 130; }
  const leaf = (cx, cy, len, wid, ang, tone) => {
    const ca = Math.cos(ang), sa = Math.sin(ang), r = len / 2 + 1;
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(S - 1, cy + r); y++) for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(S - 1, cx + r); x++) {
      const u = (x - cx) * ca + (y - cy) * sa, v = -(x - cx) * sa + (y - cy) * ca, t = u / len + 0.5;
      if (t < 0 || t > 1 || Math.abs(v) > wid * Math.pow(Math.sin(Math.PI * Math.min(0.999, t * 0.92 + 0.04)), 0.75)) continue;
      const k = tone * (Math.abs(v) < 0.8 ? 1.14 : v < 0 ? 0.86 : 1.02) * (0.82 + 0.3 * t), o = (y * S + x) * 4;
      d[o] = Math.min(255, k * 0.86); d[o + 1] = Math.min(255, k); d[o + 2] = Math.min(255, k * 0.68); d[o + 3] = 255;
    }
  };
  for (let k = 0; k < 34; k++) { const a = rnd() * TAU, r = Math.sqrt(rnd()) * 42; leaf(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 40 + rnd() * 16, 12 + rnd() * 4, rnd() * TAU, 130 + rnd() * 60); }
  for (let k = 0; k < 78; k++) { const a = rnd() * TAU, r = 30 + Math.sqrt(rnd()) * 74; leaf(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 30 + rnd() * 18, 8 + rnd() * 5, a + (rnd() - 0.5) * 1.6, 165 + rnd() * 90); }
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

// ------------------------------------------------------------------------------------------------------------- geometry
// triangle soup with per-vertex colour (and optionally uv) for hand-built plants
export function soup() {
  const P = [], N = [], C = [], U = [];
  const vert = (p, n, c, u) => { P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z); C.push(c.r, c.g, c.b); if (u) U.push(u[0], u[1]); };
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), fn = new THREE.Vector3();
  const tri = (a, b, c, ca, cb = ca, cc = cb) => { fn.crossVectors(e1.subVectors(b, a), e2.subVectors(c, a)).normalize(); if (fn.y < 0) fn.negate(); vert(a, fn, ca); vert(b, fn, cb); vert(c, fn, cc); };
  const add = (g) => { const p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color, idx = g.index; const cnt = idx ? idx.count : p.count; for (let k = 0; k < cnt; k++) { const i = idx ? idx.getX(k) : k; P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); C.push(c.getX(i), c.getY(i), c.getZ(i)); } g.dispose(); };
  const build = () => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); if (U.length) g.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2)); return g; };
  return { vert, tri, add, build };
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const mix = (a, b, t) => a.clone().lerp(b, t);

// a crown / bush: leaf cards scattered over a squashed sphere round a small dark core, lit as one rounded mass
function clusterGeo(seed, cards, size, coreR, light = 0x749a48, dark = 0x2b4a27) {
  const s = soup(), rnd = mulberry32(seed), cA = hexC(dark), cB = hexC(light), dir = V(0, 0, 0), n = V(0, 0, 0), u = V(0, 0, 0), v = V(0, 0, 0), c = V(0, 0, 0);
  const uvs = [[0, 0], [1, 0], [1, 1], [0, 1]], sg = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let k = 0; k < cards; k++) {
    const y = 1 - 2 * (k + 0.5) / cards, r = Math.sqrt(1 - y * y), a = k * 2.39996 + rnd() * 0.9, rad = 0.6 + rnd() * 0.42;
    dir.set(Math.cos(a) * r, y, Math.sin(a) * r);
    c.copy(dir).multiplyScalar(rad); c.y *= 0.78;
    n.set(dir.x + (rnd() - 0.5) * 1.3, dir.y + (rnd() - 0.5) * 1.3 + 0.35, dir.z + (rnd() - 0.5) * 1.3).normalize();
    u.crossVectors(n, UP); if (u.lengthSq() < 0.01) u.set(1, 0, 0); u.normalize(); v.crossVectors(n, u);
    const roll = rnd() * TAU, h = size * (0.78 + rnd() * 0.44);
    u.applyAxisAngle(n, roll).multiplyScalar(h); v.applyAxisAngle(n, roll).multiplyScalar(h);
    const tone = 0.82 + rnd() * 0.36;
    const q = sg.map(([i, j]) => c.clone().addScaledVector(u, i).addScaledVector(v, j));
    const vs = q.map((p) => ({ p, n: p.clone().sub(c).multiplyScalar(0.55).add(dir).add(V(0, 0.35, 0)).normalize(), c: mix(cA, cB, sstep(-0.75, 0.75, p.y) * (0.35 + 0.65 * rad)).multiplyScalar(tone) }));
    for (const i of [0, 1, 2, 0, 2, 3]) s.vert(vs[i].p, vs[i].n, vs[i].c, uvs[i]);
  }
  const ico = new THREE.IcosahedronGeometry(coreR, 0), p = ico.attributes.position, mid = [0.5, 0.5], w = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) { w.fromBufferAttribute(p, i); w.y *= 0.72; s.vert(w, w.clone().normalize(), mix(cA, cB, sstep(-0.6, 0.6, w.y) * 0.45), mid); }
  ico.dispose();
  return s.build();
}
function rockGeo(seed, detail) {
  const n = createNoise(seed), c = new THREE.Color(), moss = hexC(0x2f4a22);
  const shape = (d, fine) => {
    const g = new THREE.IcosahedronGeometry(1, d), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = 1 + 0.32 * n.n3(x * 1.3 + 7, y * 1.3, z * 1.3) + fine * n.n3(x * 4.2, y * 4.2 + 3, z * 4.2); p.setXYZ(i, x * r, y * r * 0.72, z * r); }
    return g;
  };
  let g = shape(detail, detail > 1 ? 0.09 : 0);
  if (detail > 1) { g.deleteAttribute("normal"); g.deleteAttribute("uv"); g = mergeVertices(g); }
  g.computeVertexNormals(); const nr = g.attributes.normal, p = g.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const up = clamp(nr.getY(i), 0, 1), v = 0.5 + 0.5 * n.n3(p.getX(i) * 2, p.getY(i) * 2, p.getZ(i) * 2), grain = 1 + 0.22 * n.n3(p.getX(i) * 6, p.getY(i) * 6, p.getZ(i) * 6); c.setRGB((0.19 + 0.08 * v) * grain, (0.17 + 0.07 * v) * grain, (0.14 + 0.06 * v) * grain); c.lerp(moss, sstep(0.55, 0.95, up + (v - 0.5) * 0.3) * 0.85); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  // the interactions module sizes its keep-clear circles from this sphere: keep the coarse boulder's, so nothing it places moves
  const coarse = shape(1, 0); coarse.computeBoundingSphere(); g.boundingSphere = coarse.boundingSphere.clone(); coarse.dispose();
  return g;
}
// uses the Mesher for hand-built prototypes (no ground AO), returns the geometry
const protoMesher = (seed) => new Mesher({ ground: () => -999, seed, def: { jit: 0, aob: 0.15, gao: 0, dirt: 0, vari: 0, moss: 0, wet: 0, bev: 0 } });

function palmProto(detail) {
  const m = protoMesher(11), bark = 0x6a5a44, rnd = mulberry32(3);
  const pts = [[0, 0, 0], [0.25, 2.8, 0.1], [0.6, 5.6, 0.0], [0.9, 8.2, -0.2]];
  m.tube(pts, 0.34, 0.2, 7, bark, { steps: 14, aob: 0.2, rf: (t) => 1 + 0.12 * Math.sin(t * 60) });
  const top = pts[3];
  for (let k = 0; k < 4; k++) m.sph(top[0] + Math.cos(k * 1.6) * 0.3, top[1] - 0.4, top[2] + Math.sin(k * 1.6) * 0.3, 0.22, 0.26, 0.22, 0x5a4a22, {}, 6, 4);
  const s = soup(); s.add(m.build());
  const nF = 15, nL = detail;
  for (let k = 0; k < nF; k++) {
    const a = k / nF * TAU + 0.3 + rnd() * 0.25, dx = Math.cos(a), dz = Math.sin(a), len = 3.2 + rnd() * 1.1, up = 0.3 + (k % 3) * 0.32, col = hexC([0x376c2c, 0x447c32, 0x2f5f2c][k % 3]), pale = mix(col, hexC(0x9cbc50), 0.45);
    const cv = new THREE.CatmullRomCurve3([V(top[0], top[1] - 0.1, top[2]), V(top[0] + dx * len * 0.35, top[1] + up * len * 0.45, top[2] + dz * len * 0.35), V(top[0] + dx * len * 0.75, top[1] + up * len * 0.35 - 0.25, top[2] + dz * len * 0.75), V(top[0] + dx * len, top[1] + up * len * 0.1 - len * 0.38, top[2] + dz * len)]);
    const side = V(-dz, 0, dx);
    for (let i = 0; i < nL; i++) {
      const t = (i + 0.6) / nL, p = cv.getPoint(t), q = cv.getPoint(Math.min(1, t + 0.9 / nL)), tg = cv.getTangent(t), base = p.clone().addScaledVector(tg, 0.15), ll = 1.05 * Math.sin(Math.PI * (0.12 + t * 0.8));
      s.tri(p.clone().addScaledVector(side, -0.03), q, p.clone().addScaledVector(side, 0.03), col);            // midrib
      for (const sd of [-1, 1]) s.tri(p, nL < 10 ? q : base, p.clone().addScaledVector(side, sd * ll * 0.82).addScaledVector(tg, ll * 0.5).add(V(0, -ll * 0.3, 0)), col, col, pale);
    }
  }
  return s.build();
}
function bambooProto(leaves) {
  const m = protoMesher(12), rnd = mulberry32(5), culms = [];
  for (let k = 0; k < 8; k++) {
    const a = rnd() * TAU, r = Math.sqrt(rnd()) * 1.4, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 8 + rnd() * 6, lean = 0.5 + rnd() * 1.4, lx = Math.cos(a) * lean, lz = Math.sin(a) * lean;
    const pts = [[x, 0, z], [x + lx * 0.1, h * 0.35, z + lz * 0.1], [x + lx * 0.4, h * 0.7, z + lz * 0.4], [x + lx, h, z + lz]];
    m.tube(pts, 0.1, 0.04, 5, k % 3 ? 0x829440 : 0x6e8234, { steps: 10, aob: 0.1, rf: (t) => 1 + 0.18 * Math.sin(t * 52) });
    culms.push({ x, z, h, lx, lz });
  }
  const s = soup(); s.add(m.build());
  const cA = hexC(0x3f6e24), cB = hexC(0x8db44a);
  for (const c of culms) for (let j = 0; j < 7; j++) {
    const t = 0.45 + j * 0.092, base = V(c.x + c.lx * t * t, c.h * t, c.z + c.lz * t * t), ta = rnd() * TAU, twig = base.clone().add(V(Math.cos(ta) * 0.45, 0.1 + rnd() * 0.25, Math.sin(ta) * 0.45));
    s.tri(base.clone().add(V(0, 0.03, 0)), twig, base.clone().add(V(0, -0.03, 0)), cA);
    for (let l = 0; l < leaves; l++) {
      const la = ta + (rnd() - 0.5) * 3.2, d = V(Math.cos(la), -0.15 - rnd() * 0.55, Math.sin(la)).normalize(), len = 0.55 + rnd() * 0.4, side = V(-Math.sin(la), 0, Math.cos(la)).multiplyScalar(0.075);
      const p0 = twig.clone().add(V((rnd() - 0.5) * 0.25, (rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.25)), mid = p0.clone().addScaledVector(d, len * 0.4), tip = p0.clone().addScaledVector(d, len), col = mix(cA, cB, rnd());
      s.tri(p0, mid.clone().add(side), tip, col); s.tri(p0, tip, mid.clone().sub(side), col);
    }
  }
  return s.build();
}
// arching fronds: a tapering stalk with pairs of pointed leaflets angled towards the tip
function fernFine(pairs) {
  const s = soup(), rnd = mulberry32(13), cA = hexC(0x23491c), cB = hexC(0x74b044), stalk = hexC(0x3c5a22), T = V(0, 0, 0), N = V(0, 0, 0), S = V(0, 0, 0), D = V(0, 0, 0);
  const frond = (a, len, rise, bow, n, tone) => {
    const dx = Math.cos(a), dz = Math.sin(a), side = V(-dz, 0, dx);
    const at = (t) => V(dx * len * t, 0.05 + Math.sin(t * bow) * len * rise, dz * len * t);
    const frame = (t) => { T.set(dx * len, Math.cos(t * bow) * bow * len * rise, dz * len).normalize(); N.crossVectors(side, T).normalize(); if (N.y < 0) N.negate(); };
    for (let i = 0; i < 5; i++) {
      const t = i / 5, t1 = (i + 1) / 5, p = at(t), q = at(t1), w = 0.017 * (1 - t) + 0.003, w1 = 0.017 * (1 - t1) + 0.003; frame(t);
      const a0 = p.clone().addScaledVector(side, -w), a1 = p.clone().addScaledVector(side, w), b0 = q.clone().addScaledVector(side, -w1), b1 = q.clone().addScaledVector(side, w1);
      for (const v of [a0, b0, a1, a1, b0, b1]) s.vert(v, N, stalk);
    }
    for (let i = 0; i <= n; i++) {
      const t = 0.1 + 0.9 * i / (n + 0.4), p = at(t), L = len * 0.27 * (1 - t * 0.72) * sstep(0.0, 0.3, t) + 0.045, col = mix(cA, cB, t * 0.75).multiplyScalar(tone), tipc = mix(cA, cB, Math.min(1, t + 0.4)).multiplyScalar(tone);
      frame(t);
      for (const sd of i === n ? [0] : [-1, 1]) {
        S.copy(side).multiplyScalar(sd);
        D.copy(S).addScaledVector(T, sd ? 0.55 : 1).addScaledVector(N, -0.12).normalize();
        const along = sd ? T : side, w = L * 0.23, mid = p.clone().addScaledVector(D, L * 0.42), tip = p.clone().addScaledVector(D, L).addScaledVector(N, -L * 0.24);
        const b = mid.clone().addScaledVector(along, -w), f = mid.clone().addScaledVector(along, w);
        const nb = N.clone().addScaledVector(along, -0.35).addScaledVector(S, 0.15).normalize(), nf = N.clone().addScaledVector(along, 0.35).addScaledVector(S, 0.15).normalize(), nt = N.clone().addScaledVector(D, 0.5).normalize();
        s.vert(p, N, col); s.vert(b, nb, col); s.vert(tip, nt, tipc); s.vert(p, N, col); s.vert(tip, nt, tipc); s.vert(f, nf, tipc);
      }
    }
  };
  for (let k = 0; k < 7; k++) frond(k / 7 * TAU + rnd() * 0.45, 0.82 + rnd() * 0.42, 0.4 + rnd() * 0.22, 2.55 + rnd() * 0.35, pairs, 0.85 + rnd() * 0.3);
  for (let k = 0; k < 3; k++) frond(k / 3 * TAU + 0.5 + rnd() * 0.6, 0.45 + rnd() * 0.25, 0.8 + rnd() * 0.35, 1.9, Math.round(pairs * 0.6), 1.05 + rnd() * 0.25);
  return s.build();
}
function fernProto(pairs) {
  const s = soup(), rnd = mulberry32(13), cA = hexC(0x23491c), cB = hexC(0x6ca53c);
  for (let k = 0; k < 9; k++) {
    const a = k / 9 * TAU + rnd() * 0.5, dx = Math.cos(a), dz = Math.sin(a), len = 0.8 + rnd() * 0.4, rise = 0.75 + rnd() * 0.45, side = V(-dz, 0, dx), tone = 0.85 + rnd() * 0.3;
    const at = (t) => V(dx * len * t, 0.06 + Math.sin(t * 2.3) * len * 0.5 * rise, dz * len * t);
    for (let i = 0; i < pairs; i++) {
      const t = i / pairs, t1 = (i + 1) / pairs, p = at(t), q = at(t1), col = mix(cA, cB, t).multiplyScalar(tone), tipc = mix(cA, cB, Math.min(1, t + 0.35)).multiplyScalar(tone), ll = len * 0.3 * (1 - t * 0.75) * sstep(-0.1, 0.25, t);
      s.tri(p.clone().addScaledVector(side, -0.014), q, p.clone().addScaledVector(side, 0.014), col);
      for (const sd of [-1, 1]) s.tri(p, q, p.clone().addScaledVector(side, sd * ll).add(V(dx * ll * 0.5, -ll * 0.3, dz * ll * 0.5)), col, col, tipc);
    }
    s.tri(at(1).addScaledVector(side, -0.03), at(1.09), at(1).addScaledVector(side, 0.03), cB);
  }
  return s.build();
}
function reedProto(lo) {
  const s = soup(), rnd = mulberry32(31), cA = hexC(0x2c4a1a), cB = hexC(0x97a94e), brown = hexC(0x5a3416), stalk = hexC(0x6f8038);
  const nB = lo ? 11 : 18, nS = lo ? 3 : 4;
  for (let k = 0; k < nB; k++) {
    const a = rnd() * TAU, r = Math.sqrt(rnd()) * 0.42, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.7 + rnd() * 0.9, ba = a + (rnd() - 0.5) * 2, bx = Math.cos(ba), bz = Math.sin(ba), bend = 0.15 + rnd() * 0.45, w = 0.022;
    const at = (t) => V(x + bx * bend * h * t * t, h * (t - bend * bend * 0.4 * t * t * t), z + bz * bend * h * t * t), side = V(-bz, 0, bx);
    let p = at(0), pw = w;
    for (let i = 1; i <= nS; i++) {
      const t = i / nS, q = at(t), qw = w * (1 - t * t), c0 = mix(cA, cB, (i - 1) / nS), c1 = mix(cA, cB, t);
      const a0 = p.clone().addScaledVector(side, -pw), a1 = p.clone().addScaledVector(side, pw), b0 = q.clone().addScaledVector(side, -qw), b1 = q.clone().addScaledVector(side, qw);
      s.tri(a0, a1, b1, c0, c0, c1); if (i < nS) s.tri(a0, b1, b0, c0, c1, c1);
      p = q; pw = qw;
    }
  }
  for (let k = 0; k < 3; k++) {       // cat-tails
    const a = rnd() * TAU, x = Math.cos(a) * 0.2, z = Math.sin(a) * 0.2, h = 1.2 + rnd() * 0.5;
    if (!lo) {   // a thin stalk, a rounded velvet head and a fine spike
      s.tri(V(x - 0.007, 0, z), V(x + 0.007, 0, z), V(x, h - 0.2, z), stalk);
      const rings = [[-0.21, 0.006], [-0.18, 0.023], [-0.02, 0.023], [0.01, 0.005]], at = (j, i) => V(x + Math.cos(j * TAU / 6) * rings[i][1], h + rings[i][0], z + Math.sin(j * TAU / 6) * rings[i][1]), nr = (j, i) => V(Math.cos(j * TAU / 6), (i - 1.5) * 0.4, Math.sin(j * TAU / 6)).normalize();
      for (let j = 0; j < 6; j++) for (let i = 0; i < 3; i++) for (const [u, v] of [[j, i], [j + 1, i], [j + 1, i + 1], [j, i], [j + 1, i + 1], [j, i + 1]]) s.vert(at(u, v), nr(u, v), brown);
      s.tri(V(x - 0.004, h, z), V(x + 0.004, h, z), V(x, h + 0.1, z), cB);
      continue;
    }
    s.tri(V(x - 0.012, 0, z), V(x + 0.012, 0, z), V(x, h, z), stalk);
    for (let j = 0; j < 4; j++) { const a0 = j * TAU / 4, a1 = (j + 1) * TAU / 4, p0 = V(x + Math.cos(a0) * 0.035, h - 0.28, z + Math.sin(a0) * 0.035), p1 = V(x + Math.cos(a1) * 0.035, h - 0.28, z + Math.sin(a1) * 0.035), q0 = p0.clone().setY(h), q1 = p1.clone().setY(h); s.tri(p0, p1, q1, brown); s.tri(p0, q1, q0, brown); s.tri(q0, q1, V(x, h + 0.14, z), stalk); }
  }
  return s.build();
}

export function buildFoliage(env) {
  const { ctx, H, S, sh, keepOut, noise, level } = env, group = env.group;
  const Q = level === "low" ? 0.4 : level === "medium" ? 0.7 : 1, rnd = mulberry32(777), R = (a, b) => a + (b - a) * rnd();
  const lo = level === "low", leafTex = leafTexture(), DS = THREE.DoubleSide;
  const matSway = makeFoliageMaterial(env, "leaf", { map: leafTex, side: DS, trans: 0.7, lift: 0.06 }), matStill = makeFoliageMaterial(env, "trunk"), matPalm = makeFoliageMaterial(env, "palm", { side: DS, trans: 0.8 }),
    matBamboo = makeFoliageMaterial(env, "bamboo", { side: DS, trans: 0.8 }), matPlant = makeFoliageMaterial(env, "plant", { side: DS, trans: 0.9, lift: 0.07 }), matRock = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, envMapIntensity: 0.8 });
  env.disposers.push(() => { for (const m of [matSway, matStill, matPalm, matBamboo, matPlant, matRock]) m.dispose(); leafTex.dispose(); });
  const geos = { blob: clusterGeo(1, lo ? 24 : level === "medium" ? 36 : 48, lo ? 0.5 : level === "medium" ? 0.44 : 0.38, 0.5), blobLo: clusterGeo(2, lo ? 7 : level === "medium" ? 11 : 15, lo ? 0.75 : 0.62, 0.62, 0x688c44, 0x264024),
    rock: [1, 2, 3].map((k) => rockGeo(k, lo ? 1 : 3)), palm: palmProto(lo ? 6 : 16), bamboo: bambooProto(lo ? 2 : 6), fern: lo ? fernProto(4) : fernFine(level === "medium" ? 7 : 9), reed: reedProto(lo) };
  const trunkM = new Mesher({ ground: () => -999, seed: 21, def: { jit: 0, aob: 0.3, gao: 0, dirt: 0, vari: 0.14, moss: 0, wet: 0, bev: 0 } });
  trunkM.lathe(0, 0, 0, [[0, 0], [1.9, 0], [1.35, 0.35], [1.0, 1.1], [0.74, 2.2], [0.62, 4], [0.52, 7], [0.46, 10], [0.0, 10.05]], lo ? 7 : 8, 0x5a4636, { aob: 0.3 });
  if (!lo) for (let k = 0; k < 4; k++) { const a = k * 2.4 + 0.6, dx = Math.cos(a), dz = Math.sin(a), h = 5.6 + k * 0.75; trunkM.tube([[0, h, 0], [dx * 1.2, h + 1.3, dz * 1.2], [dx * 2.3, h + 2.1, dz * 2.3], [dx * 3.3, h + 3.2, dz * 3.3]], 0.3 - k * 0.02, 0.06, 4, 0x57432f, { steps: 3, aob: 0.1, cap: false }); }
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
  const add = (mesh0, x, y, z, sx, sy, sz, ry, color, rx = 0, rz = 0) => {
    const mesh = mesh0.cells ? mesh0.pick(x, z) : mesh0;
    if (mesh.count >= mesh.instanceMatrix.count) return false;
    _e.set(rx, ry, rz, "YXZ"); _q.setFromEuler(_e); _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz)); mesh.setMatrixAt(mesh.count, _m);
    if (color != null) { _c.set(color); mesh.setColorAt(mesh.count, _c); } mesh.count++; return true;
  };
  const finishSet = (mesh) => { mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; mesh.computeBoundingSphere(); };
  const refresh = () => { for (const k in sets) finishSet(sets[k]); };

  const nCanopy = Math.round(1700 * Q), nTrunk = Math.round(220 * Q), nPalm = Math.round(34 * Q), nBam = Math.round(18 * Q), nFern = Math.round(340 * Q), nGrass = Math.round(1900 * Q), nReed = lo ? 90 : Math.round(380 * Q), nRock = Math.round(110 * Q), nShrub = Math.round(100 * Q);
  const canopy = multi("canopy", geos.blob, matSway, 1500), canopyLo = multi("canopyLo", geos.blobLo, matSway, nCanopy + 400, { cast: false }), trunks = multi("trunks", geos.trunk, matStill, nTrunk + 60), palms = multi("palms", geos.palm, matPalm, nPalm + 10), bamboo = multi("bamboo", geos.bamboo, matBamboo, nBam + 4, { cast: false }), ferns = multi("ferns", geos.fern, matPlant, nFern + 20, { cast: false }), reeds = multi("reeds", geos.reed, matPlant, nReed + 10, { cast: false });
  const rocks = geos.rock.map((g, i) => inst("rock" + i, g, matRock, Math.round(nRock / 3) + 20, { receive: true }));
  const GREENS = [0xb8d8a0, 0xd4e8b0, 0xa8cc9c, 0xece8a8, 0x98c098, 0xe8f4bc];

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
    add(trunks, x, y - 0.3, z, s * R(0.8, 1.1), th / 10 * R(0.9, 1.15), s * R(0.8, 1.1), ry, null);
    colTree(x, y, z, 0.7 * s, th);
    const nb = 5 + ((rnd() * 3) | 0);
    for (let k = 0; k < nb; k++) { const a = rnd() * TAU, d = rnd() * 3.2 * s, rr = R(2.6, 4.2) * s; add(canopy, x + Math.cos(a) * d, y + th + R(-1.5, 2.2) * s, z + Math.sin(a) * d, rr, rr * R(0.75, 1.0), rr, rnd() * 6, GREENS[(rnd() * GREENS.length) | 0]); }
    if (rnd() < 0.5) for (let k = 0; k < 2; k++) add(canopy, x + R(-3, 3), y + th * 0.55, z + R(-3, 3), 2.2, 1.7, 2.2, rnd() * 6, GREENS[(rnd() * GREENS.length) | 0]);
  }
  // ---------- palms ----------
  for (const [x, z] of spots(nPalm, 1.2, { density: 0.03, thr: -0.2 })) { const y = H(x, z), s = R(0.8, 1.3); add(palms, x, y - 0.1, z, s, s * R(0.9, 1.2), s, rnd() * TAU, [0xd8e8c0, 0xffffff, 0xc8dca8][(rnd() * 3) | 0]); colTree(x, y, z, 0.4 * s, 7); }
  // ---------- bamboo groves ----------
  const groves = [[96, -14], [112, -30], [84, -46], [108, -48], [-42, 60], [-64, 70], [58, 100], [30, 104]];
  for (let g = 0; g < groves.length; g++) {
    const [gx, gz] = groves[g]; let placed = 0;
    for (let t = 0; t < 60 && placed < Math.max(2, Math.round(nBam / groves.length)); t++) { const x = gx + R(-9, 9), z = gz + R(-9, 9); if (!free(x, z, 1.8)) continue; const y = H(x, z), s = R(0.85, 1.2); add(bamboo, x, y - 0.1, z, s, s * R(0.9, 1.15), s, rnd() * TAU, [0xd0e0a0, 0xffffff, 0xb8d890][(rnd() * 3) | 0]); colTree(x, y, z, 1.4 * s, 10, "wood"); placed++; }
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
    for (let k = 0; k < nb; k++) if (canopyLo.count < nCanopy + 380) add(canopyLo, x + R(-2.5, 2.5), y + rr * R(0.2, 0.55) + R(0, 1.4), z + R(-2.5, 2.5), rr, rr * R(0.6, 0.85), rr, rnd() * 6, [0x86b872, 0x9acc80, 0x74a464, 0xaed090][(rnd() * 4) | 0]);
    placedRim++;
  }
  // ---------- ferns (the draws after them used to place grass tufts) ----------
  for (const [x, z] of spots(nFern, 0.6, { density: 0.05, thr: -0.2, slope: 0.6, road: 0.2, corr: true })) { const s = R(0.8, 1.7); add(ferns, x, H(x, z) - 0.05, z, s, s * R(0.8, 1.2), s, rnd() * TAU, [0xc8f0a0, 0xffffff, 0xb0e898][(rnd() * 3) | 0]); }
  for (let k = 0, n = 0; n < nGrass && k < nGrass * 6; k++) {
    const a = rnd() * TAU, d = Math.sqrt(rnd()) * BOUNDS * 0.93, x = Math.cos(a) * d, z = Math.sin(a) * d, y = H(x, z);
    if (y < 0.7 || S.slopeAt(x, z) > 0.7 || S.paveAt(x, z) > 0.1 || S.roadEdge(x, z) < 0.4) continue;
    let bad = false; for (const kk of keepOut) if (Math.hypot(x - kk.x, z - kk.z) < kk.r * 0.8) { bad = true; break; } if (bad) continue;
    const dense = noise.fbm(x * 0.05 + 4, z * 0.05, 2); if (dense < -0.25 && rnd() < 0.8) continue;
    R(0.8, 1.6); R(0.8, 1.5); rnd(); rnd(); n++;   // four draws per former grass tuft
  }
  // ---------- boulders ----------
  for (const [x, z] of spots(nRock, 1.4, { slope: 0.8, road: 2.4, density: 0.03, thr: -0.3 })) {
    const i = (rnd() * 3) | 0, s = Math.pow(rnd(), 1.8) * 2.4 + 0.45, y = H(x, z);
    add(rocks[i], x, y + s * 0.2, z, s * R(0.9, 1.4), s * R(0.7, 1.1), s * R(0.9, 1.4), rnd() * TAU, [0xffffff, 0xe8e0d0, 0xd8e0d0][(rnd() * 3) | 0], R(-0.2, 0.2), R(-0.2, 0.2));
    if (s > 0.95) env.colliders.push(ctx.physics.addStatic(ctx.RAPIER.ColliderDesc.ball(s * 0.82).setTranslation(x, y + s * 0.15, z), "stone"));
  }
  // ---------- reed beds along the water, and jungle clinging to the far cliffs (own random streams: nothing else moves) ----------
  { const r2 = mulberry32(5150), R2 = (a, b) => a + (b - a) * r2(), sw = L.stepwell, places = Object.values(PLACES);
    for (let n = 0, k = 0; n < nReed && k < nReed * 120; k++) {
      const x = R2(-BOUNDS, BOUNDS), z = R2(-BOUNDS, BOUNDS), y = H(x, z);
      if (y < -0.3 || y > 0.75 || Math.hypot(x, z) > BOUNDS * 0.93 || noise.fbm(x * 0.09 + 31, z * 0.09, 2) < -0.05) continue;
      if (S.roadEdge(x, z) < 2.5 || S.paveAt(x, z) > 0.1 || (Math.abs(x - sw.x) < sw.half + 3 && Math.abs(z - sw.z) < sw.half + 3)) continue;
      if (keepOut.some((q) => Math.hypot(x - q.x, z - q.z) < q.r * 0.75) || places.some((q) => Math.hypot(x - q.x, z - q.z) < 4.5) || Math.hypot(x - 47, z - 42) < 9) continue;
      const s = R2(0.75, 1.3); if (add(reeds, x, y - 0.08, z, s, s * R2(0.8, 1.25), s, r2() * TAU, [0xffffff, 0xd8e8b8, 0xf0e8b0][(r2() * 3) | 0])) n++;
    }
    if (!lo) {
      const nFar = Math.round(850 * Q), cliff = multi("jungleFar", geos.blobLo, matSway, nFar, { cast: false });
      for (let n = 0, k = 0; n < nFar && k < nFar * 30; k++) {
        const a = r2() * TAU, d = R2(BOUNDS * 0.8, BOUNDS * 1.12), x = Math.cos(a) * d, z = Math.sin(a) * d;
        if (Math.abs(x) > GRID.half - 2 || Math.abs(z) > GRID.half - 2 || noise.fbm(x * 0.05 - 7, z * 0.05, 2) < -0.12) continue;
        const y = H(x, z), sl = S.slopeAt(x, z); if (y < 4 || sl > 4 || S.roadEdge(x, z) < 6 || Math.hypot(x - L.cave.x, z - L.cave.z) < 30 || FALLS.some((f) => Math.hypot(x - f.x, z - f.z) < 17)) continue;
        const rr = R2(1.4, 3.4); if (add(cliff, x, y - rr * 0.1, z, rr, rr * R2(0.55, 0.95), rr, r2() * 6, [0x7aa86a, 0x8cbc74, 0x6a9860, 0xa0c47c][(r2() * 4) | 0])) n++;
      }
    } }
  refresh();

  // ---------- the grass carpet; once it knows where paths and props are, ferns standing on them are hidden too ----------
  const grass = buildGrass(env), _v = new THREE.Vector3(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
  grass.onMask((clearAt) => {
    for (const mesh of ferns.cells) {
      for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, _m); _v.setFromMatrixPosition(_m); if (clearAt(_v.x, _v.z) < 0.45) mesh.setMatrixAt(i, zero); }
      mesh.instanceMatrix.needsUpdate = true;
    }
  });
  return { Q, sets, free, spots, add, canopy, canopyLo, geos, matSway, matStill, colTree, refresh };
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
    fol.add(cm, x, y0 + hy, z, rr, rr * R(0.55, 0.8), rr, rnd() * 6, [0x7aaa64, 0x8cbc70, 0x6a9a58, 0x9cc884][(rnd() * 4) | 0]);
  }
  fol.refresh();
  env.keepOut.push({ x: b.x, z: b.z, r: 9 }, { x: b.x + 9, z: b.z + 3, r: 6 }, { x: b.x - 9, z: b.z - 3, r: 6 });
}

// Ramlila show kit (owner: show agent). Shared by the two colossi:
//   Mesher        merges primitives into ONE vertex-coloured BufferGeometry (colour, metal, glow, cloth-flex and flicker-seed per vertex)
//   G             primitive geometry factories (y-up, limbs run along +Y), sweep() = variable-radius tube along a curve
//   toyMaterial   one patched MeshStandardMaterial for every figure part: jewel glow scaled by the lamp level, cloth flutter in the vertex
//                 shader, self-lit toy "lift" + fresnel rim + a warm lamp wash from below, a world-space burn / ember-dissolve (the effigy
//                 burns away top-down and re-forms from the embers bottom-up), matching depth material so shadows dissolve too.
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const easeOut = (t) => { t = clamp(t, 0, 1); return 1 - (1 - t) * (1 - t) * (1 - t); };
export const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);
export const pick = (arr) => arr[(Math.random() * arr.length) | 0];
export const mulberry = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// the painted palette (sRGB hex; THREE converts to linear)
export const COL = {
  gold: 0xf0b32a, goldHi: 0xffd65c, goldDk: 0xb9801a, ochre: 0xdb9a33, ochreDk: 0xb9741f, vermilion: 0xd0361e, red: 0xb81f1a, green: 0x3f9d4a, blue: 0x2f72d6,
  black: 0x16110f, charcoal: 0x2a2320, cream: 0xf3ead2, steel: 0xc9d4e4, wood: 0x7a3a1c, woodDk: 0x4d2412, saffron: 0xf2801c, white: 0xfaf4e6,
  ramSkin: 0x2f62cc, ramSkinDk: 0x244aa8, yellow: 0xf7c61e, marigold: 0xff9b1a, plum: 0x7b2a6e, teal: 0x1f8a78,
};

// ------------------------------------------------------------------------------------------------ transforms
const _e = new THREE.Euler(0, 0, 0, "YXZ"), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
export function M4(px = 0, py = 0, pz = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx, out = new THREE.Matrix4()) {
  _e.set(rx, ry, rz, "YXZ"); _q.setFromEuler(_e); return out.compose(_p.set(px, py, pz), _q, _s.set(sx, sy, sz));
}
// matrix that carries +Y onto the direction (dx,dy,dz) (limbs, spikes) and then translates to (px,py,pz)
const _a = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
export function aim(px, py, pz, dx, dy, dz, sx = 1, sy = sx, sz = sx, out = new THREE.Matrix4()) {
  _a.set(dx, dy, dz).normalize(); _q.setFromUnitVectors(_up, _a); return out.compose(_p.set(px, py, pz), _q, _s.set(sx, sy, sz));
}

// ------------------------------------------------------------------------------------------------ primitives
export const G = {
  sph: (r = 1, w = 16, h = 12) => new THREE.SphereGeometry(r, w, h),
  ell: (rx, ry, rz, w = 16, h = 12) => new THREE.SphereGeometry(1, w, h).scale(rx, ry, rz),
  cyl: (rb, rt, h, seg = 12, cap = true) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, !cap).translate(0, h / 2, 0),     // base on y=0
  cone: (r, h, seg = 10) => new THREE.CylinderGeometry(0.001, r, h, seg, 1, false).translate(0, h / 2, 0),
  lathe: (pts, seg = 16) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), seg),
  tor: (R, r, seg = 24, tseg = 8) => new THREE.TorusGeometry(R, r, tseg, seg).rotateX(Math.PI / 2),                          // lies flat (axis +Y)
  box: (w, h, d, r = 0.12, seg = 2) => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3)),
  disc: (r, seg = 20) => new THREE.CircleGeometry(r, seg).rotateX(-Math.PI / 2),
  // tapered capsule along +Y: end spheres are centred at y=0 (radius r0) and y=len (radius r1): limbs meet in round joints
  cap(r0, r1, len, seg = 12, rings = 3) {
    const pts = [];
    for (let i = 0; i <= rings; i++) { const a = -Math.PI / 2 + (i / rings) * (Math.PI / 2); pts.push([Math.max(1e-3, r0 * Math.cos(a)), r0 * Math.sin(a)]); }
    for (let i = 0; i <= rings; i++) { const a = (i / rings) * (Math.PI / 2); pts.push([Math.max(1e-3, r1 * Math.cos(a)), len + r1 * Math.sin(a)]); }
    return G.lathe(pts, seg);
  },
  // extruded 2D outline (x,y) with depth along z (centred), optional rounded bevel
  extrude(pts, depth, bevel = 0.08, curve = 6) {
    const sh = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1])));
    const g = new THREE.ExtrudeGeometry(sh, { depth: Math.max(0.001, depth - 2 * bevel), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelSegments: 1, curveSegments: curve });
    return g.translate(0, 0, -(depth - 2 * bevel) / 2);
  },
};

// variable-radius tube along a Catmull-Rom path. radii: number | (t)=>r. Both ends are closed with a rounded-ish tip.
export function sweep(points, radii, seg = 8, n = 0, closed = false) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])), closed, "catmullrom", 0.5);
  const N = n || Math.max(8, points.length * 6), fr = curve.computeFrenetFrames(N, closed);
  const rad = typeof radii === "function" ? radii : () => radii;
  const pos = [], nor = [], idx = [], P = new THREE.Vector3();
  for (let i = 0; i <= N; i++) {
    const t = i / N; curve.getPointAt(t, P); const r = rad(t), nn = fr.normals[i], bb = fr.binormals[i];
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * TAU, c = Math.cos(a), s = Math.sin(a), nx = nn.x * c + bb.x * s, ny = nn.y * c + bb.y * s, nz = nn.z * c + bb.z * s;
      pos.push(P.x + nx * r, P.y + ny * r, P.z + nz * r); nor.push(nx, ny, nz);
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + ((j + 1) % seg), c = (i + 1) * seg + j, d = (i + 1) * seg + ((j + 1) % seg); idx.push(a, c, b, b, c, d); }
  if (!closed) for (const [end, sgn] of [[0, -1], [N, 1]]) {         // pointed caps
    curve.getPointAt(end / N, P); const tg = fr.tangents[end], r = rad(end / N), base = pos.length / 3;
    pos.push(P.x + tg.x * r * 0.7 * sgn, P.y + tg.y * r * 0.7 * sgn, P.z + tg.z * r * 0.7 * sgn); nor.push(tg.x * sgn, tg.y * sgn, tg.z * sgn);
    for (let j = 0; j < seg; j++) { const a = end * seg + j, b = end * seg + ((j + 1) % seg); if (sgn > 0) idx.push(a, base, b); else idx.push(a, b, base); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
  return g;
}
// point on the same Catmull-Rom path (for placing beads / flowers along garlands)
export function pathPoints(points, count) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])), false, "catmullrom", 0.5), out = [];
  for (let i = 0; i < count; i++) { const v = curve.getPointAt(count === 1 ? 0.5 : i / (count - 1)); out.push([v.x, v.y, v.z]); }
  return out;
}

// ------------------------------------------------------------------------------------------------ the mesher
const _c = new THREE.Color(), _c0 = new THREE.Color(), _m = new THREE.Matrix4();
export class Mesher {
  constructor() { this.parts = []; this.tris = 0; }
  // geo: consumed. T: Matrix4 | [px,py,pz,rx,ry,rz,sx,sy,sz]. col: hex | Color | (x,y,z,nx,ny,nz)=>hex|Color.
  // o: metal 0..1, glow (>0 emissive multiplier of the colour), rough (-1 = material default), flex (cloth: number | (x,y,z)=>0..1), seed (flicker),
  //    ao (darkens the geometry's lower end: 0.6 = down to 60 %), smooth (re-smooth normals of non-indexed geometry)
  add(geo, T, col = 0xffffff, o = {}) {
    let g = geo; g.deleteAttribute("uv"); if (g.attributes.uv1) g.deleteAttribute("uv1");
    if (!g.index) { if (o.smooth) { g.deleteAttribute("normal"); g = mergeVertices(g, 1e-4); g.computeVertexNormals(); } else g = mergeVertices(g, 1e-4); }
    const pa = g.attributes.position, n = pa.count;
    let ao = null;
    if (o.ao !== undefined) { g.computeBoundingBox(); const b = g.boundingBox, h = Math.max(1e-4, b.max.y - b.min.y); ao = new Float32Array(n); for (let i = 0; i < n; i++) ao[i] = o.ao + (1 - o.ao) * Math.pow(clamp((pa.getY(i) - b.min.y) / h, 0, 1), 0.7); }
    if (T) g.applyMatrix4(T.isMatrix4 ? T : M4(...T));
    const pos = g.attributes.position, nor = g.attributes.normal, color = new Float32Array(n * 3), mat = new Float32Array(n * 4), seed = new Float32Array(n);
    const fn = typeof col === "function", metal = o.metal || 0, glow = o.glow || 0, rough = o.rough === undefined ? -1 : o.rough, sd = o.seed || 0;
    if (!fn) _c0.set(col);
    for (let i = 0; i < n; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      if (fn) { const r = col(x, y, z, nor.getX(i), nor.getY(i), nor.getZ(i)); if (typeof r === "number") _c.set(r); else _c.copy(r); } else _c.copy(_c0);
      const k = ao ? ao[i] : 1;
      color[i * 3] = _c.r * k; color[i * 3 + 1] = _c.g * k; color[i * 3 + 2] = _c.b * k;
      mat[i * 4] = metal; mat[i * 4 + 1] = glow; mat[i * 4 + 2] = rough; mat[i * 4 + 3] = typeof o.flex === "function" ? o.flex(x, y, z) : (o.flex || 0);
      seed[i] = sd;
    }
    g.setAttribute("color", new THREE.BufferAttribute(color, 3)); g.setAttribute("aMat", new THREE.BufferAttribute(mat, 4)); g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
    for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal" && k !== "color" && k !== "aMat" && k !== "aSeed") g.deleteAttribute(k);
    this.parts.push(g); this.tris += g.index.count / 3;
    return this;
  }
  // uniform scale of everything added so far (a head authored at size 1 is scaled to its slot)
  scaleAll(s) { for (const g of this.parts) g.scale(s, s, s); return this; }
  translateAll(x, y, z) { for (const g of this.parts) g.translate(x, y, z); return this; }
  build() {
    if (!this.parts.length) return null;
    const g = mergeGeometries(this.parts, false); g.computeBoundingSphere(); g.computeBoundingBox();
    for (const p of this.parts) p.dispose(); this.parts.length = 0;
    return g;
  }
}

// repeat helper: fn(angle, index) for n evenly spaced angles
export const radial = (n, fn, a0 = 0) => { for (let i = 0; i < n; i++) fn(a0 + (i / n) * TAU, i); };

// two-bone IK (all vectors in one frame). Writes the elbow into `outE` and returns the (clamped) reach point in `outT`.
const _d = new THREE.Vector3(), _pp = new THREE.Vector3();
export function ik2(S, T, a, b, pole, outE, outT) {
  _d.subVectors(T, S); let dist = _d.length(); _d.multiplyScalar(1 / Math.max(dist, 1e-5));
  dist = clamp(dist, Math.abs(a - b) + 0.02, a + b - 0.02);
  const ca = (a * a + dist * dist - b * b) / (2 * a * dist), sa = Math.sqrt(Math.max(0, 1 - ca * ca));
  _pp.copy(pole).addScaledVector(_d, -pole.dot(_d)); if (_pp.lengthSq() < 1e-6) _pp.set(0, 0, 1).addScaledVector(_d, -_d.z); _pp.normalize();
  outE.copy(S).addScaledVector(_d, a * ca).addScaledVector(_pp, a * sa);
  outT.copy(S).addScaledVector(_d, dist);
}
// quaternion carrying +Y onto dir
const _Y = new THREE.Vector3(0, 1, 0);
export const qDir = (dir, out = new THREE.Quaternion()) => out.setFromUnitVectors(_Y, dir);

// ------------------------------------------------------------------------------------------------ the toy material
const VERT_HEAD = /* glsl */`
attribute vec4 aMat; attribute float aSeed;
uniform float uTime; uniform float uWind;
varying vec4 vMat; varying float vSeed; varying vec3 vShW;
`;
const VERT_BODY = /* glsl */`
vMat = aMat; vSeed = aSeed;
if ( aMat.w > 0.001 ) {
  float shPh = transformed.y * 0.5 + transformed.x * 0.31 + aSeed * 5.0;
  float shAm = aMat.w * ( 0.2 + 0.9 * uWind );
  transformed.x += sin( uTime * 1.7 + shPh ) * shAm;
  transformed.z += cos( uTime * 1.25 + shPh * 1.3 ) * shAm * 1.2;
  transformed.y += sin( uTime * 2.3 + shPh * 1.7 ) * shAm * 0.12;
}
`;
const VERT_WORLD = /* glsl */`
{ vec4 shW = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  shW = instanceMatrix * shW;
#endif
  vShW = ( modelMatrix * shW ).xyz; }
`;
const NOISE = /* glsl */`
float shH( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float shN( vec3 x ) {
  vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( shH( i ), shH( i + vec3( 1.0, 0.0, 0.0 ) ), f.x ), mix( shH( i + vec3( 0.0, 1.0, 0.0 ) ), shH( i + vec3( 1.0, 1.0, 0.0 ) ), f.x ), f.y ),
              mix( mix( shH( i + vec3( 0.0, 0.0, 1.0 ) ), shH( i + vec3( 1.0, 0.0, 1.0 ) ), f.x ), mix( shH( i + vec3( 0.0, 1.0, 1.0 ) ), shH( i + vec3( 1.0, 1.0, 1.0 ) ), f.x ), f.y ), f.z );
}
`;
const FRAG_HEAD = /* glsl */`
uniform float uTime, uGlow, uBase, uHeight, uDissolve, uFire, uLift, uRim;
uniform vec3 uFlood; uniform vec4 uBurn;
varying vec4 vMat; varying float vSeed; varying vec3 vShW;
${NOISE}
`;
const FRAG_BODY = /* glsl */`
{
  float shn = shN( vShW * 0.38 );
  if ( uDissolve < 1.5 ) {
    float shHh = ( vShW.y - uBase ) / uHeight + ( shn - 0.5 ) * 0.2;
    if ( shHh > uDissolve ) discard;
    float eg = 1.0 - smoothstep( 0.0, 0.07, uDissolve - shHh );
    diffuseColor.rgb *= 1.0 - 0.85 * eg;
    totalEmissiveRadiance += vec3( 1.0, 0.4, 0.07 ) * eg * ( 2.2 + 3.0 * shn );
  }
  if ( uBurn.w > 0.0 ) {
    float bd = distance( vShW, uBurn.xyz );
    float bu = smoothstep( uBurn.w + 2.0, uBurn.w - 3.0, bd + ( shn - 0.5 ) * 7.0 );
    float crk = smoothstep( 0.58, 0.8, shN( vShW * 1.5 + vec3( 0.0, uTime * 0.5, 0.0 ) ) );
    float front = bu * ( 1.0 - bu ) * 4.0;
    diffuseColor.rgb *= 1.0 - 0.86 * bu * uFire;
    totalEmissiveRadiance += vec3( 1.0, 0.26, 0.03 ) * uFire * ( bu * ( 0.05 + 0.6 * crk ) + front * 0.9 );
  }
  vec3 shWN = inverseTransformDirection( normal, viewMatrix );
  float shFr = pow( 1.0 - saturate( dot( normalize( normal ), normalize( vViewPosition ) ) ), 2.2 );
  totalEmissiveRadiance += diffuseColor.rgb * ( uLift + uRim * shFr );
  totalEmissiveRadiance += diffuseColor.rgb * uFlood * exp( - max( vShW.y - uBase, 0.0 ) / 15.0 ) * ( 0.55 + 0.45 * shWN.y );
  float shFl = 0.8 + 0.2 * sin( uTime * ( 3.0 + vSeed * 6.0 ) + vSeed * 40.0 ) * sin( uTime * 1.7 + vSeed * 13.0 );
  totalEmissiveRadiance += diffuseColor.rgb * vMat.y * uGlow * shFl;
  metalnessFactor = clamp( metalnessFactor + vMat.x, 0.0, 1.0 );
  if ( vMat.z >= 0.0 ) roughnessFactor = vMat.z;
}
`;
const DEPTH_FRAG = /* glsl */`
uniform float uBase, uHeight, uDissolve; varying vec3 vShW;
${NOISE}
`;
const DEPTH_MAIN = /* glsl */`
if ( uDissolve < 1.5 ) { float dN = shN( vShW * 0.38 ); if ( ( vShW.y - uBase ) / uHeight + ( dN - 0.5 ) * 0.2 > uDissolve ) discard; }
`;

// shared (all figures): time, wind, jewel glow, lift/rim, lamp wash. per figure: base height, figure height, dissolve (2 = intact), burn centre/radius, fire.
export function createToyShared() {
  return { uTime: { value: 0 }, uWind: { value: 0.3 }, uGlow: { value: 0 }, uLift: { value: 0.16 }, uRim: { value: 0.5 }, uFlood: { value: new THREE.Vector3(0.5, 0.3, 0.12) } };
}
export function createToyMaterial(shared, per) {
  const U = Object.assign({}, shared, per);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0, envMapIntensity: 1.1 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\n" + VERT_HEAD).replace("#include <begin_vertex>", "#include <begin_vertex>\n" + VERT_BODY).replace("#include <project_vertex>", "#include <project_vertex>\n" + VERT_WORLD);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\n" + FRAG_HEAD).replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n" + FRAG_BODY);
  };
  mat.customProgramCacheKey = () => "show-toy-v1";
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uBase: per.uBase, uHeight: per.uHeight, uDissolve: per.uDissolve });
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vShW;").replace("#include <project_vertex>", "#include <project_vertex>\n" + VERT_WORLD);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\n" + DEPTH_FRAG).replace("void main() {", "void main() {\n" + DEPTH_MAIN);
  };
  depth.customProgramCacheKey = () => "show-toy-depth-v1";
  return { mat, depth, uniforms: U };
}
export const perFigureUniforms = () => ({ uBase: { value: 0 }, uHeight: { value: 32 }, uDissolve: { value: 2 }, uFire: { value: 0 }, uBurn: { value: new THREE.Vector4(0, 0, 0, 0) } });

// a small registry so a module can dispose everything it made in one call
export class Bin {
  constructor() { this.items = []; }
  add(x) { this.items.push(x); return x; }
  dispose() { for (const x of this.items) { try { x.dispose && x.dispose(); } catch (e) { /* already gone */ } } this.items.length = 0; }
}

// Shared toolbox for the world modules (owner: world agent): math, seeded noise, tileable noise textures, and the `Mesher`
// that batches chamfered boxes / lathes / tubes into one vertex-coloured, weathered BufferGeometry (plus matching colliders).
import * as THREE from "three";

export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const mulberry32 = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const faceYaw = (fx, fz, tx, tz) => Math.atan2(-(tx - fx), -(tz - fz));   // yaw so that forward (-sin,-cos) points from f to t

// ---------------------------------------------------------------------------------------------------------------- noise
export function createNoise(seed = 1) {
  const rnd = mulberry32(seed), p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) { const j = (rnd() * (i + 1)) | 0, t = p[i]; p[i] = p[j]; p[j] = t; }
  const perm = new Uint8Array(512); for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const GX = [1, -1, 1, -1, 1, -1, 0, 0], GY = [1, 1, -1, -1, 0, 0, 1, -1];
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const n2 = (x, y) => {
    const X = Math.floor(x), Y = Math.floor(y), xf = x - X, yf = y - Y, xi = X & 255, yi = Y & 255;
    const a = perm[perm[xi] + yi] & 7, b = perm[perm[xi] + yi + 1] & 7, c = perm[perm[xi + 1] + yi] & 7, d = perm[perm[xi + 1] + yi + 1] & 7;
    const u = fade(xf), v = fade(yf);
    const x1 = (GX[a] * xf + GY[a] * yf) + u * ((GX[c] * (xf - 1) + GY[c] * yf) - (GX[a] * xf + GY[a] * yf));
    const x2 = (GX[b] * xf + GY[b] * (yf - 1)) + u * ((GX[d] * (xf - 1) + GY[d] * (yf - 1)) - (GX[b] * xf + GY[b] * (yf - 1)));
    return x1 + v * (x2 - x1);
  };
  const grad3 = (h, x, y, z) => { h &= 15; const u = h < 8 ? x : y, v = h < 4 ? y : (h === 12 || h === 14 ? x : z); return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v); };
  const n3 = (x, y, z) => {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); x -= X; y -= Y; z -= Z;
    const xi = X & 255, yi = Y & 255, zi = Z & 255, u = fade(x), v = fade(y), w = fade(z);
    const A = perm[xi] + yi, AA = perm[A] + zi, AB = perm[A + 1] + zi, B = perm[xi + 1] + yi, BA = perm[B] + zi, BB = perm[B + 1] + zi;
    const l = (a, b, t) => a + (b - a) * t;
    return l(l(l(grad3(perm[AA], x, y, z), grad3(perm[BA], x - 1, y, z), u), l(grad3(perm[AB], x, y - 1, z), grad3(perm[BB], x - 1, y - 1, z), u), v),
      l(l(grad3(perm[AA + 1], x, y, z - 1), grad3(perm[BA + 1], x - 1, y, z - 1), u), l(grad3(perm[AB + 1], x, y - 1, z - 1), grad3(perm[BB + 1], x - 1, y - 1, z - 1), u), v), w) * 0.9;
  };
  const fbm = (x, y, oct = 4, gain = 0.5) => { let s = 0, a = 1, t = 0, f = 1; for (let i = 0; i < oct; i++) { s += a * n2(x * f + i * 17.3, y * f - i * 9.1); t += a; a *= gain; f *= 2.03; } return s / t; };
  const ridge = (x, y, oct = 4) => { let s = 0, a = 1, t = 0, f = 1; for (let i = 0; i < oct; i++) { s += a * (1 - Math.abs(n2(x * f + i * 5.7, y * f + i * 3.3))); t += a; a *= 0.5; f *= 2.1; } return s / t; };
  return { n2, n3, fbm, ridge };
}

// ------------------------------------------------------------------------------------------- tileable noise textures
function tileLattice(period, seed) {
  const r = mulberry32(seed * 7919 + period * 31), v = new Float32Array(period * period);
  for (let i = 0; i < v.length; i++) v[i] = r();
  return (x, y) => {
    const X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y;
    const x0 = ((X % period) + period) % period, y0 = ((Y % period) + period) % period, x1 = (x0 + 1) % period, y1 = (y0 + 1) % period;
    const u = fx * fx * (3 - 2 * fx), w = fy * fy * (3 - 2 * fy);
    const a = v[y0 * period + x0], b = v[y0 * period + x1], c = v[y1 * period + x0], d = v[y1 * period + x1];
    return a + (b - a) * u + (c - a) * w + (a - b - c + d) * u * w;
  };
}
function tileFbm(size, freq, oct, seed) {
  const out = new Float32Array(size * size), fns = [];
  for (let k = 0; k < oct; k++) fns.push(tileLattice(freq * (1 << k), seed + k * 13));
  let mn = 9, mx = -9;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let s = 0, a = 1, t = 0;
    for (let k = 0; k < oct; k++) { const p = freq * (1 << k) / size; s += a * fns[k](x * p, y * p); t += a; a *= 0.5; }
    s /= t; out[y * size + x] = s; if (s < mn) mn = s; if (s > mx) mx = s;
  }
  const inv = 1 / (mx - mn || 1); for (let i = 0; i < out.length; i++) out[i] = (out[i] - mn) * inv;
  return out;
}
function worleyTex(size, cells, seed) {
  const r = mulberry32(seed), fx = new Float32Array(cells * cells), fy = new Float32Array(cells * cells), id = new Float32Array(cells * cells);
  for (let i = 0; i < cells * cells; i++) { fx[i] = 0.1 + r() * 0.8; fy[i] = 0.1 + r() * 0.8; id[i] = r(); }
  const F1 = new Float32Array(size * size), ED = new Float32Array(size * size), ID = new Float32Array(size * size);
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    const u = px / size * cells, v = py / size * cells, cx = Math.floor(u), cy = Math.floor(v);
    let f1 = 9, f2 = 9, ib = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const gx = cx + dx, gy = cy + dy, ix = ((gx % cells) + cells) % cells, iy = ((gy % cells) + cells) % cells, k = iy * cells + ix;
      const ddx = u - (gx + fx[k]), ddy = v - (gy + fy[k]), d = Math.sqrt(ddx * ddx + ddy * ddy);
      if (d < f1) { f2 = f1; f1 = d; ib = id[k]; } else if (d < f2) f2 = d;
    }
    const o = py * size + px; F1[o] = Math.min(1, f1); ED[o] = Math.min(1, (f2 - f1) * 1.6); ID[o] = ib;
  }
  return { F1, ED, ID };
}
export function makeNoiseTextures() {
  const S = 256, mk = (data) => { const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat, THREE.UnsignedByteType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; };
  const r = tileFbm(S, 3, 5, 1), g = tileFbm(S, 6, 4, 2), v = tileFbm(S, 5, 4, 3), a = tileFbm(S, 16, 3, 4);
  const A = new Uint8Array(S * S * 4);
  for (let i = 0; i < S * S; i++) {
    const vein = Math.pow(1 - Math.abs(2 * v[i] - 1), 3);
    A[i * 4] = r[i] * 255; A[i * 4 + 1] = g[i] * 255; A[i * 4 + 2] = vein * 255; A[i * 4 + 3] = a[i] * 255;
  }
  const w = worleyTex(S, 9, 5), fine = tileFbm(S, 24, 3, 6), B = new Uint8Array(S * S * 4);
  for (let i = 0; i < S * S; i++) { B[i * 4] = w.F1[i] * 255; B[i * 4 + 1] = w.ED[i] * 255; B[i * 4 + 2] = w.ID[i] * 255; B[i * 4 + 3] = fine[i] * 255; }
  return { A: mk(A), B: mk(B) };
}

// ------------------------------------------------------------------------------------------------------ shared uniforms
export function createShared() {
  const tex = makeNoiseTextures();
  const U = { uTime: { value: 0 }, uWet: { value: 1 }, uDay: { value: 0 }, uLamp: { value: 1 }, uNzA: { value: tex.A }, uNzB: { value: tex.B }, uClear: { value: 0 } };
  return { tex, U, dispose() { tex.A.dispose(); tex.B.dispose(); } };
}

// GLSL used by the injected material shaders
const GLSL_COMMON = /* glsl */`
float hash21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec3 bumpN(vec3 sp, vec3 sn, vec2 dH, float fd){
  vec3 sx = normalize(dFdx(sp)), sy = normalize(dFdy(sp)), r1 = cross(sy, sn), r2 = cross(sn, sx);
  float det = dot(sx, r1) * fd; vec3 g = sign(det) * (dH.x * r1 + dH.y * r2);
  return normalize(abs(det) * sn - g);
}
vec4 triS(sampler2D t, vec3 p, vec3 w, float s){ return texture2D(t, p.zy * s) * w.x + texture2D(t, p.xz * s) * w.y + texture2D(t, p.xy * s) * w.z; }
`;

// Weathered stone / stucco / wood: base colour from vertex colours, grain + stains + moss + masonry courses + wet streaks in the shader.
// aSurf = (masonry, wet, moss, emissive), aUV = masonry coordinates in block units.
export function makeStructMaterial(sh, o = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, envMapIntensity: o.env == null ? 0.9 : o.env, side: o.side || THREE.FrontSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uNzA: sh.U.uNzA, uWet: sh.U.uWet, uTime: sh.U.uTime, uDay: sh.U.uDay, uLamp: sh.U.uLamp });
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 aSurf; attribute vec2 aUV; varying vec4 vSurf; varying vec2 vUV; varying vec3 vWP; varying vec3 vWN;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSurf = aSurf; vUV = aUV; vWP = (modelMatrix * vec4(position, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * normal + vec3(0.0, 1e-4, 0.0));");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform sampler2D uNzA; uniform float uWet, uTime, uDay, uLamp; varying vec4 vSurf; varying vec2 vUV; varying vec3 vWP; varying vec3 vWN;\n" + GLSL_COMMON)
      .replace("#include <color_fragment>", /* glsl */`#include <color_fragment>
      vec3 wn_ = normalize(vWN); vec3 tw_ = pow(abs(wn_), vec3(4.0)); tw_ /= (tw_.x + tw_.y + tw_.z);
      vec4 nC_ = triS(uNzA, vWP, tw_, 0.11); vec4 nF_ = triS(uNzA, vWP, tw_, 0.83);
      float emitK_ = vSurf.w; float lit_ = 1.0 - clamp(emitK_, 0.0, 1.0);
      float blot_ = nC_.r * 0.55 + nC_.g * 0.45, grain_ = nF_.r * 0.5 + nF_.a * 0.5;
      vec3 alb_ = diffuseColor.rgb * (0.72 + 0.56 * blot_) * (0.84 + 0.32 * grain_) * mix(1.22, 0.8, uDay);
      float hgt_ = grain_ * 0.35 + nF_.g * 0.2; float mortar_ = 1.0;
      if (vSurf.x > 0.5) {
        vec2 b_ = vUV; float row_ = floor(b_.y); b_.x += hash21(vec2(row_, 3.7)) * 4.0;
        vec2 f_ = fract(b_), id_ = floor(b_);
        float d_ = min(min(f_.x * 0.55, (1.0 - f_.x) * 0.55), min(f_.y, 1.0 - f_.y));
        mortar_ = smoothstep(0.012, 0.075, d_);
        float bt_ = hash21(id_ + 11.0);
        alb_ *= (0.78 + 0.4 * bt_) * mix(0.5, 1.0, mortar_);
        hgt_ += mortar_ * 0.55 + smoothstep(0.02, 0.22, d_) * 0.25;
      }
      float streak_ = texture2D(uNzA, vec2((vWP.x + vWP.z) * 0.63, vWP.y * 0.06)).g;
      float wet_ = clamp(vSurf.y * uWet * (0.55 + 0.9 * streak_), 0.0, 1.0);
      float mn_ = nC_.g * 0.5 + nF_.b * 0.5;
      float mm_ = smoothstep(0.36, 0.6, mn_ + (vSurf.z - 0.5) * 1.15);
      vec3 mc_ = mix(vec3(0.04, 0.095, 0.028), vec3(0.11, 0.2, 0.055), nF_.r);
      alb_ = mix(alb_ * (1.0 - 0.3 * wet_), mc_, mm_ * 0.94);
      hgt_ += mm_ * nF_.a * 0.5;
      diffuseColor.rgb = alb_ * lit_;`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
      roughnessFactor = mix(0.92, 0.36, wet_); roughnessFactor = mix(roughnessFactor, 0.98, mm_); roughnessFactor = mix(roughnessFactor, 0.5, step(0.01, emitK_));`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
      normal = bumpN(-vViewPosition, normal, vec2(dFdx(hgt_), dFdy(hgt_)) * 2.2, faceDirection);`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      totalEmissiveRadiance += vColor.rgb * emitK_ * (0.18 + 0.82 * uLamp);`);
  };
  m.customProgramCacheKey = () => "wstruct" + (o.side === THREE.DoubleSide ? "2" : "1");
  return m;
}

// --------------------------------------------------------------------------------------------------------------- Mesher
const S = { P: new Float32Array(3 * 4096), N: new Float32Array(3 * 4096), UV: new Float32Array(2 * 4096), I: new Uint32Array(6 * 4096), nv: 0, ni: 0 };
const ensure = (nv, ni) => {
  if (S.P.length < nv * 3) { const c = Math.max(nv, S.P.length / 3 * 2); S.P = new Float32Array(c * 3); S.N = new Float32Array(c * 3); S.UV = new Float32Array(c * 2); }
  if (S.I.length < ni) S.I = new Uint32Array(Math.max(ni, S.I.length * 2));
};
const vtx = (px, py, pz, nx, ny, nz, u = 0, v = 0) => {
  const k = S.nv++; ensure(S.nv, S.ni + 6);
  S.P[k * 3] = px; S.P[k * 3 + 1] = py; S.P[k * 3 + 2] = pz; S.N[k * 3] = nx; S.N[k * 3 + 1] = ny; S.N[k * 3 + 2] = nz; S.UV[k * 2] = u; S.UV[k * 2 + 1] = v; return k;
};
const tri = (a, b, c) => { ensure(S.nv, S.ni + 3); S.I[S.ni++] = a; S.I[S.ni++] = b; S.I[S.ni++] = c; };
// triangle whose winding is flipped if needed so that it faces the given direction
const triN = (a, b, c, nx, ny, nz) => {
  const P = S.P, ax = P[b * 3] - P[a * 3], ay = P[b * 3 + 1] - P[a * 3 + 1], az = P[b * 3 + 2] - P[a * 3 + 2], bx = P[c * 3] - P[a * 3], by = P[c * 3 + 1] - P[a * 3 + 1], bz = P[c * 3 + 2] - P[a * 3 + 2];
  const d = (ay * bz - az * by) * nx + (az * bx - ax * bz) * ny + (ax * by - ay * bx) * nz;
  if (d >= 0) tri(a, b, c); else tri(a, c, b);
};
const quadN = (a, b, c, d, nx, ny, nz) => { triN(a, b, c, nx, ny, nz); triN(a, c, d, nx, ny, nz); };
const T3 = [0, 0, 0], N3 = [0, 0, 0];

// chamfered box centred at the origin; (ox,oy,oz) offsets uv generation so that masonry courses line up across parts
function genBox(sx, sy, sz, bev, seg, ox, oy, oz) {
  S.nv = 0; S.ni = 0;
  const h = [sx / 2, sy / 2, sz / 2], bv = Math.max(0, Math.min(bev, h[0] * 0.96, h[1] * 0.96, h[2] * 0.96));
  const uvOf = (x, y, z, nx, ny, nz) => (Math.abs(ny) > 0.7 ? [x + ox, z + oz] : (Math.abs(nx) > Math.abs(nz) ? [z + oz, y + oy] : [x + ox, y + oy]));
  const V = (x, y, z, nx, ny, nz) => { const uv = uvOf(x, y, z, nx, ny, nz); return vtx(x, y, z, nx, ny, nz, uv[0], uv[1]); };
  for (let a = 0; a < 3; a++) for (let s = -1; s <= 1; s += 2) {
    const b = (a + 1) % 3, c = (a + 2) % 3, hb = h[b] - bv, hc = h[c] - bv;
    const nb = Math.max(1, Math.ceil(2 * hb / seg)), nc = Math.max(1, Math.ceil(2 * hc / seg)), base = S.nv;
    N3[0] = N3[1] = N3[2] = 0; N3[a] = s;
    for (let j = 0; j <= nc; j++) for (let i = 0; i <= nb; i++) { T3[a] = s * h[a]; T3[b] = -hb + 2 * hb * i / nb; T3[c] = -hc + 2 * hc * j / nc; V(T3[0], T3[1], T3[2], N3[0], N3[1], N3[2]); }
    for (let j = 0; j < nc; j++) for (let i = 0; i < nb; i++) { const q = base + j * (nb + 1) + i; quadN(q, q + 1, q + nb + 2, q + nb + 1, N3[0], N3[1], N3[2]); }
  }
  if (bv > 0) {
    const k = Math.SQRT1_2;
    for (let a = 0; a < 3; a++) for (let b = a + 1; b < 3; b++) for (let sa = -1; sa <= 1; sa += 2) for (let sb = -1; sb <= 1; sb += 2) {
      const c = 3 - a - b, hc = h[c] - bv, nrm = [0, 0, 0]; nrm[a] = sa * k; nrm[b] = sb * k;
      const ids = [];
      for (const [da, db] of [[0, bv], [bv, 0]]) for (const sc of [-1, 1]) { T3[a] = sa * (h[a] - da); T3[b] = sb * (h[b] - db); T3[c] = sc * hc; ids.push(V(T3[0], T3[1], T3[2], nrm[0], nrm[1], nrm[2])); }
      quadN(ids[0], ids[1], ids[3], ids[2], nrm[0], nrm[1], nrm[2]);
    }
    for (let sx_ = -1; sx_ <= 1; sx_ += 2) for (let sy_ = -1; sy_ <= 1; sy_ += 2) for (let sz_ = -1; sz_ <= 1; sz_ += 2) {
      const k3 = 0.5773503, nx = sx_ * k3, ny = sy_ * k3, nz = sz_ * k3;
      const p1 = V(sx_ * h[0], sy_ * (h[1] - bv), sz_ * (h[2] - bv), nx, ny, nz), p2 = V(sx_ * (h[0] - bv), sy_ * h[1], sz_ * (h[2] - bv), nx, ny, nz), p3 = V(sx_ * (h[0] - bv), sy_ * (h[1] - bv), sz_ * h[2], nx, ny, nz);
      triN(p1, p2, p3, nx, ny, nz);
    }
  }
}
function genCyl(rt, rb, h, seg, capT, capB, t0 = 0, tl = TAU, flat = false) {
  S.nv = 0; S.ni = 0;
  const sl = (rb - rt) / (h || 1), ln = Math.sqrt(1 + sl * sl);
  const open = tl < TAU - 1e-4;
  const base = S.nv;
  for (let i = 0; i <= seg; i++) {
    const a = t0 + tl * i / seg, c = Math.cos(a), s = Math.sin(a), nx = c / ln, ny = sl / ln, nz = s / ln;
    vtx(c * rt, h, s * rt, nx, ny, nz, i / seg, 1); vtx(c * rb, 0, s * rb, nx, ny, nz, i / seg, 0);
  }
  for (let i = 0; i < seg; i++) { const q = base + i * 2; quadN(q, q + 1, q + 3, q + 2, Math.cos(t0 + tl * (i + 0.5) / seg), sl, Math.sin(t0 + tl * (i + 0.5) / seg)); }
  const cap = (r, y, ny) => {
    if (r <= 1e-4) return; const c0 = vtx(0, y, 0, 0, ny, 0), b0 = S.nv;
    for (let i = 0; i <= seg; i++) { const a = t0 + tl * i / seg; vtx(Math.cos(a) * r, y, Math.sin(a) * r, 0, ny, 0); }
    for (let i = 0; i < seg; i++) triN(c0, b0 + i, b0 + i + 1, 0, ny, 0);
  };
  if (capT && !open) cap(rt, h, 1); if (capB && !open) cap(rb, 0, -1);
}
// profile: [[r, y], ...] bottom to top (outward normal on the right of travel). hard corners (turn > ~40deg) get split normals.
function genLathe(profile, seg, t0 = 0, tl = TAU) {
  S.nv = 0; S.ni = 0;
  const n = profile.length, segN = [];
  for (let i = 0; i < n - 1; i++) { const dr = profile[i + 1][0] - profile[i][0], dy = profile[i + 1][1] - profile[i][1], l = Math.hypot(dr, dy) || 1; segN.push([dy / l, -dr / l]); }
  const rings = []; // per segment: [startRing, endRing] vertex bases
  const mkRing = (r, y, nr, ny) => { const b = S.nv; for (let i = 0; i <= seg; i++) { const a = t0 + tl * i / seg, c = Math.cos(a), s = Math.sin(a); vtx(c * r, y, s * r, c * nr, ny, s * nr, i / seg, y); } return b; };
  const pr = new Array(n - 1), nx_ = new Array(n - 1);
  for (let i = 0; i < n; i++) {
    const [r, y] = profile[i], a = segN[i - 1], b = segN[i];
    if (a && b) {
      const dot = a[0] * b[0] + a[1] * b[1];
      if (dot < 0.78) { nx_[i - 1] = mkRing(r, y, a[0], a[1]); pr[i] = mkRing(r, y, b[0], b[1]); }
      else { let nr = a[0] + b[0], ny = a[1] + b[1]; const l = Math.hypot(nr, ny) || 1; const q = mkRing(r, y, nr / l, ny / l); nx_[i - 1] = q; pr[i] = q; }
    } else if (b) pr[i] = mkRing(r, y, b[0], b[1]); else nx_[i - 1] = mkRing(r, y, a[0], a[1]);
  }
  for (let i = 0; i < n - 1; i++) {
    const A = pr[i], B = nx_[i];
    for (let k = 0; k < seg; k++) {
      const am = t0 + tl * (k + 0.5) / seg; quadN(A + k, A + k + 1, B + k + 1, B + k, Math.cos(am) * segN[i][0], segN[i][1], Math.sin(am) * segN[i][0]);
    }
  }
}
function genSphere(ws, hs) {
  S.nv = 0; S.ni = 0;
  for (let j = 0; j <= hs; j++) { const v = j / hs, th = v * Math.PI, y = Math.cos(th), r = Math.sin(th); for (let i = 0; i <= ws; i++) { const u = i / ws, ph = u * TAU; vtx(Math.cos(ph) * r, y, Math.sin(ph) * r, Math.cos(ph) * r, y, Math.sin(ph) * r, u, v); } }
  for (let j = 0; j < hs; j++) for (let i = 0; i < ws; i++) { const a = j * (ws + 1) + i; quadN(a, a + 1, a + ws + 2, a + ws + 1, 0, 0, 0); }
}

const _c = new THREE.Color(), _m = new THREE.Matrix4(), _pm = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _sc = new THREE.Vector3(), _n3 = new THREE.Matrix3();
const col3 = (c) => { if (typeof c === "number") _c.setHex(c); else if (c && c.isColor) _c.copy(c); else _c.setHex(0x888888); return _c; };

export class Mesher {
  constructor(o = {}) {
    this.ground = o.ground || null; this.noise = o.noise || createNoise(7); this.rnd = mulberry32(o.seed || 1);
    this.cap = 8192; this.nv = 0; this.ni = 0;
    this.Pa = new Float32Array(this.cap * 3); this.Na = new Float32Array(this.cap * 3); this.Ca = new Float32Array(this.cap * 3); this.Sa = new Float32Array(this.cap * 4); this.Ua = new Float32Array(this.cap * 2); this.Ia = new Uint32Array(this.cap * 6);
    this.base = new THREE.Matrix4(); this.baseYaw = 0; this.bx = 0; this.by = 0; this.bz = 0;
    this.def = Object.assign({ jit: 0.05, aob: 0.22, gao: 1, dirt: 0.5, moss: 0, wet: 0.35, emit: 0, vari: 0.12, bev: 0.07, seg: 3 }, o.def || {});
    this.cols = [];
  }
  place(x, y, z, yaw = 0) { this.bx = x; this.by = y; this.bz = z; this.baseYaw = yaw; this.base.makeRotationY(yaw); this.base.setPosition(x, y, z); return this; }
  toWorld(lx, ly, lz, out = _p) { return out.set(lx, ly, lz).applyMatrix4(this.base); }
  _grow(nv, ni) {
    if (this.nv + nv > this.cap || this.ni + ni > this.Ia.length) {
      const cap = Math.max(this.cap * 2, this.nv + nv);
      const g = (a, k) => { const b = new Float32Array(cap * k); b.set(a.subarray(0, this.nv * k)); return b; };
      this.Pa = g(this.Pa, 3); this.Na = g(this.Na, 3); this.Ca = g(this.Ca, 3); this.Sa = g(this.Sa, 4); this.Ua = g(this.Ua, 2);
      const I = new Uint32Array(Math.max(cap * 6, this.ni + ni)); I.set(this.Ia.subarray(0, this.ni)); this.Ia = I; this.cap = cap;
    }
  }
  // part frame -> world: base * T(cx,cy,cz) * R(yaw,pitch,roll)
  _mat(cx, cy, cz, o) {
    _e.set(o.rx || 0, o.ry || 0, o.rz || 0, "YXZ"); _q.setFromEuler(_e); _p.set(cx, cy, cz); _sc.set(1, 1, 1);
    _pm.compose(_p, _q, _sc); return _m.multiplyMatrices(this.base, _pm);
  }
  // push scratch geometry S into the buffers with colouring/weathering
  _emit(M, o, cx, cy, cz) {
    const nv = S.nv, ni = S.ni; if (!nv) return; this._grow(nv, ni);
    const e = M.elements; _n3.getNormalMatrix(M); const ne = _n3.elements, rnd = this.rnd, noise = this.noise;
    let y0 = 1e9, y1 = -1e9; for (let k = 0; k < nv; k++) { const y = S.P[k * 3 + 1]; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const ih = 1 / Math.max(0.2, y1 - y0), fn = typeof o.c === "function";
    let r0 = 0.5, g0 = 0.5, b0 = 0.5;
    if (!fn) { const c = col3(o.c); const j = 1 + (rnd() - 0.5) * 2 * o.jit, jw = (rnd() - 0.5) * o.jit * 0.9; r0 = c.r * j * (1 + jw); g0 = c.g * j; b0 = c.b * j * (1 - jw); }
    const mason = o.mason, bw = mason ? 1 / mason[0] : 0, bh = mason ? 1 / mason[1] : 0, ground = this.ground, ibase = this.nv;
    for (let k = 0; k < nv; k++) {
      const lx = S.P[k * 3], ly = S.P[k * 3 + 1], lz = S.P[k * 3 + 2], nx = S.N[k * 3], ny = S.N[k * 3 + 1], nz = S.N[k * 3 + 2];
      const wx = e[0] * lx + e[4] * ly + e[8] * lz + e[12], wy = e[1] * lx + e[5] * ly + e[9] * lz + e[13], wz = e[2] * lx + e[6] * ly + e[10] * lz + e[14];
      let wnx = ne[0] * nx + ne[3] * ny + ne[6] * nz, wny = ne[1] * nx + ne[4] * ny + ne[7] * nz, wnz = ne[2] * nx + ne[5] * ny + ne[8] * nz;
      const il = 1 / (Math.sqrt(wnx * wnx + wny * wny + wnz * wnz) || 1); wnx *= il; wny *= il; wnz *= il;
      let r = r0, g = g0, b = b0;
      if (fn) { const c = col3(o.c(lx + cx, ly + cy, lz + cz, nx, ny, nz)); r = c.r; g = c.g; b = c.b; }
      const gy = ground ? ground(wx, wz) : this.by, hh = wy - gy, t = (ly - y0) * ih;
      const nz3 = noise.n3(wx * 0.17, wy * 0.17, wz * 0.17);
      let shade = (1 - o.aob * (1 - sstep(0, 0.4, t))) * (1 - 0.5 * o.gao * sstep(2.6, 0, hh)) * (1 + o.vari * nz3);
      const dirt = o.dirt * sstep(1.3, 0, hh) * 0.55; r += (0.16 - r) * dirt; g += (0.12 - g) * dirt; b += (0.08 - b) * dirt;
      const up = wny > 0 ? wny : 0;
      let moss = o.moss > 0 ? o.moss * (0.1 + 0.9 * up * up + 0.55 * sstep(2.4, 0, hh)) * (0.6 + 0.5 * nz3) : 0;
      const wet = Math.min(1, o.wet + 0.4 * sstep(2.5, 0, hh));
      const i = this.nv + k;
      this.Pa[i * 3] = wx; this.Pa[i * 3 + 1] = wy; this.Pa[i * 3 + 2] = wz; this.Na[i * 3] = wnx; this.Na[i * 3 + 1] = wny; this.Na[i * 3 + 2] = wnz;
      this.Ca[i * 3] = r * shade; this.Ca[i * 3 + 1] = g * shade; this.Ca[i * 3 + 2] = b * shade;
      this.Sa[i * 4] = mason ? 1 : 0; this.Sa[i * 4 + 1] = wet; this.Sa[i * 4 + 2] = Math.min(1, moss); this.Sa[i * 4 + 3] = o.emit;
      this.Ua[i * 2] = mason ? S.UV[k * 2] * bw : 0; this.Ua[i * 2 + 1] = mason ? S.UV[k * 2 + 1] * bh : 0;
    }
    for (let k = 0; k < ni; k++) this.Ia[this.ni + k] = S.I[k] + ibase;
    this.nv += nv; this.ni += ni;
  }
  _o(o) { return o ? Object.assign({}, this.def, o) : Object.assign({}, this.def); }
  // ---- primitives (all coordinates in the landmark frame set by place()) ----
  box(cx, cy, cz, sx, sy, sz, c, o) {
    o = this._o(o); o.c = c; const mn = Math.min(sx, sy, sz); let bev = o.bev; if (mn < 0.25) bev = 0; else bev = Math.min(bev, mn * 0.2);
    genBox(sx, sy, sz, bev, o.seg, cx, cy, cz); this._emit(this._mat(cx, cy, cz, o), o, cx, cy, cz);
    if (o.col) this.colBox(cx, cy, cz, sx, sy, sz, o); return this;
  }
  boxb(cx, y0, cz, sx, sy, sz, c, o) { return this.box(cx, y0 + sy / 2, cz, sx, sy, sz, c, o); }
  cyl(cx, y0, cz, rt, rb, h, seg, c, o) {
    o = this._o(o); o.c = c; genCyl(rt, rb, h, seg, !o.noTop, !o.noBot, o.t0 || 0, o.tl || TAU);
    this._emit(this._mat(cx, y0, cz, o), o, cx, y0, cz); if (o.col) this.colCyl(cx, y0, cz, Math.max(rt, rb), h, o); return this;
  }
  lathe(cx, y0, cz, prof, seg, c, o) {
    o = this._o(o); o.c = c; genLathe(prof, seg, o.t0 || 0, o.tl || TAU); this._emit(this._mat(cx, y0, cz, o), o, cx, y0, cz);
    if (o.col) { let r = 0, h = 0; for (const p of prof) { r = Math.max(r, p[0]); h = Math.max(h, p[1]); } this.colCyl(cx, y0, cz, r * (o.colR || 1), h, o); } return this;
  }
  sph(cx, cy, cz, rx, ry, rz, c, o, ws = 10, hs = 7) {
    o = this._o(o); o.c = c; genSphere(ws, hs);
    for (let k = 0; k < S.nv; k++) { const px = S.P[k * 3], py = S.P[k * 3 + 1], pz = S.P[k * 3 + 2]; S.P[k * 3] = px * rx; S.P[k * 3 + 1] = py * ry; S.P[k * 3 + 2] = pz * rz; let nx = px / rx, ny = py / ry, nz = pz / rz; const l = Math.hypot(nx, ny, nz) || 1; S.N[k * 3] = nx / l; S.N[k * 3 + 1] = ny / l; S.N[k * 3 + 2] = nz / l; }
    this._emit(this._mat(cx, cy, cz, o), o, cx, cy, cz); if (o.col) this.colBall(cx, cy, cz, Math.max(rx, ry, rz), o); return this;
  }
  cone(cx, y0, cz, r, h, seg, c, o) { return this.cyl(cx, y0, cz, 0, r, h, seg, c, o); }
  // rectangular frustum (roofs/cornices): base wB x dB at y0, top wT x dT at y0+h
  frustum(cx, y0, cz, wB, dB, wT, dT, h, c, o) {
    o = this._o(o); o.c = c; S.nv = 0; S.ni = 0;
    const hb = [wB / 2, dB / 2], ht = [wT / 2, dT / 2];
    const cn = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let f = 0; f < 4; f++) {
      const a = cn[f], b = cn[(f + 1) % 4];
      const A0 = [a[0] * hb[0], 0, a[1] * hb[1]], B0 = [b[0] * hb[0], 0, b[1] * hb[1]], A1 = [a[0] * ht[0], h, a[1] * ht[1]], B1 = [b[0] * ht[0], h, b[1] * ht[1]];
      const ux = B0[0] - A0[0], uz = B0[2] - A0[2], vx = A1[0] - A0[0], vy = h, vz = A1[2] - A0[2];
      let nx = vy * uz, ny = vz * ux - vx * uz, nz = -vy * ux; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      const q = [vtx(A0[0], A0[1], A0[2], nx, ny, nz, A0[0] + cx, 0), vtx(B0[0], B0[1], B0[2], nx, ny, nz, B0[0] + cx, 0), vtx(B1[0], B1[1], B1[2], nx, ny, nz, B1[0] + cx, h), vtx(A1[0], A1[1], A1[2], nx, ny, nz, A1[0] + cx, h)];
      quadN(q[0], q[1], q[2], q[3], nx, ny, nz);
    }
    if (wT > 0.01 && dT > 0.01) { const q = cn.map((a) => vtx(a[0] * ht[0], h, a[1] * ht[1], 0, 1, 0, a[0] * ht[0] + cx, a[1] * ht[1] + cz)); quadN(q[0], q[1], q[2], q[3], 0, 1, 0); }
    const q = cn.map((a) => vtx(a[0] * hb[0], 0, a[1] * hb[1], 0, -1, 0)); quadN(q[0], q[1], q[2], q[3], 0, -1, 0);
    this._emit(this._mat(cx, y0, cz, o), o, cx, y0, cz); return this;
  }
  // extruded convex/star-shaped polygon [[x,z],...] from y0 to y0+h
  prism(cx, y0, cz, poly, h, c, o) {
    o = this._o(o); o.c = c; S.nv = 0; S.ni = 0; const n = poly.length; let mx = 0, mz = 0, ar = 0; for (let i = 0; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n]; mx += a[0]; mz += a[1]; ar += a[0] * b[1] - b[0] * a[1]; } mx /= n; mz /= n; const sg = ar >= 0 ? 1 : -1;
    for (let i = 0; i < n; i++) {
      const a = poly[i], b = poly[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, nx = sg * dz / l, nz = -sg * dx / l;
      const q = [vtx(a[0], 0, a[1], nx, 0, nz, a[0], 0), vtx(b[0], 0, b[1], nx, 0, nz, b[0], 0), vtx(b[0], h, b[1], nx, 0, nz, b[0], h), vtx(a[0], h, a[1], nx, 0, nz, a[0], h)];
      quadN(q[0], q[1], q[2], q[3], nx, 0, nz);
    }
    for (const [y, ny] of [[h, 1], [0, -1]]) { const c0 = vtx(mx, y, mz, 0, ny, 0), b0 = S.nv; for (const p of poly) vtx(p[0], y, p[1], 0, ny, 0); for (let i = 0; i < n; i++) triN(c0, b0 + i, b0 + (i + 1) % n, 0, ny, 0); }
    this._emit(this._mat(cx, y0, cz, o), o, cx, y0, cz); return this;
  }
  // a single quad (corners in part frame, CCW seen from the front); double:true adds the back side
  quad(p0, p1, p2, p3, c, o) {
    o = this._o(o); o.c = c; S.nv = 0; S.ni = 0;
    const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2], vx = p3[0] - p0[0], vy = p3[1] - p0[1], vz = p3[2] - p0[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz); if (l < 1e-8) { nx = 0; ny = 1; nz = 0; } else { nx /= l; ny /= l; nz /= l; }
    const ps = [p0, p1, p2, p3], a = ps.map((p) => vtx(p[0], p[1], p[2], nx, ny, nz)); quadN(a[0], a[1], a[2], a[3], nx, ny, nz);
    if (o.double) { const b = ps.map((p) => vtx(p[0], p[1], p[2], -nx, -ny, -nz)); quadN(b[0], b[1], b[2], b[3], -nx, -ny, -nz); }
    this._emit(this._mat(0, 0, 0, o), o, 0, 0, 0); return this;
  }
  // tapered tube along a Catmull-Rom path through pts [[x,y,z],...]; radius r0 -> r1; rf(t) optional extra radius multiplier
  tube(pts, r0, r1, sides, c, o) {
    o = this._o(o); o.c = c; const cv = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])), false, "centripetal");
    const nseg = o.steps || Math.max(4, pts.length * 3), P = cv.getSpacedPoints(nseg), rf = o.rf || null;
    S.nv = 0; S.ni = 0;
    // parallel-transport frames
    const tg = P.map((p, i) => (i < nseg ? P[i + 1] : p).clone().sub(i > 0 ? P[i - 1] : p).normalize());
    let nrm = new THREE.Vector3(0, 1, 0); if (Math.abs(tg[0].y) > 0.9) nrm.set(1, 0, 0);
    nrm.sub(tg[0].clone().multiplyScalar(nrm.dot(tg[0]))).normalize();
    const ring = [];
    for (let i = 0; i <= nseg; i++) {
      if (i > 0) { const ax = new THREE.Vector3().crossVectors(tg[i - 1], tg[i]); const s = ax.length(); if (s > 1e-5) { ax.normalize(); nrm.applyAxisAngle(ax, Math.asin(Math.min(1, s))); } }
      const bn = new THREE.Vector3().crossVectors(tg[i], nrm).normalize(); nrm.crossVectors(bn, tg[i]).normalize();
      const t = i / nseg, r = (r0 + (r1 - r0) * t) * (rf ? rf(t) : 1), base = S.nv;
      for (let k = 0; k <= sides; k++) { const a = k / sides * TAU, ca = Math.cos(a), sa = Math.sin(a), dx = nrm.x * ca + bn.x * sa, dy = nrm.y * ca + bn.y * sa, dz = nrm.z * ca + bn.z * sa; vtx(P[i].x + dx * r, P[i].y + dy * r, P[i].z + dz * r, dx, dy, dz, k / sides, t * nseg); }
      ring.push(base);
    }
    for (let i = 0; i < nseg; i++) for (let k = 0; k < sides; k++) quadN(ring[i] + k, ring[i] + k + 1, ring[i + 1] + k + 1, ring[i + 1] + k, 0, 0, 0);
    if (o.cap !== false) for (const [i, d] of [[nseg, 1], [0, -1]]) { const cc = vtx(P[i].x, P[i].y, P[i].z, tg[i].x * d, tg[i].y * d, tg[i].z * d), b0 = ring[i]; for (let k = 0; k < sides; k++) triN(cc, b0 + k, b0 + k + 1, tg[i].x * d, tg[i].y * d, tg[i].z * d); }
    this._emit(this._mat(0, 0, 0, o), o, 0, 0, 0); return this;
  }
  // any THREE.BufferGeometry (already in the part frame)
  geom(g, cx, cy, cz, c, o) {
    o = this._o(o); o.c = c; const pa = g.attributes.position, na = g.attributes.normal; S.nv = 0; S.ni = 0;
    for (let k = 0; k < pa.count; k++) vtx(pa.getX(k), pa.getY(k), pa.getZ(k), na ? na.getX(k) : 0, na ? na.getY(k) : 1, na ? na.getZ(k) : 0);
    if (g.index) for (let k = 0; k < g.index.count; k += 3) tri(g.index.getX(k), g.index.getX(k + 1), g.index.getX(k + 2));
    else for (let k = 0; k < pa.count; k += 3) tri(k, k + 1, k + 2);
    this._emit(this._mat(cx, cy, cz, o), o, cx, cy, cz); return this;
  }
  // ---- colliders ----
  _q(ry, rx, rz) { _e.set(rx || 0, ry || 0, rz || 0, "YXZ"); _q.setFromEuler(_e); const bq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.baseYaw); return bq.multiply(_q.clone()); }
  colBox(cx, cy, cz, sx, sy, sz, o = {}) {
    const w = this.toWorld(cx, cy, cz, new THREE.Vector3()), q = this._q(o.ry, o.rx, o.rz);
    this.cols.push({ t: "box", x: w.x, y: w.y, z: w.z, a: sx / 2, b: sy / 2, c: sz / 2, q: [q.x, q.y, q.z, q.w], kind: o.col === true || !o.col ? "stone" : o.col, fr: o.fr }); return this;
  }
  colCyl(cx, y0, cz, r, h, o = {}) {
    const w = this.toWorld(cx, y0 + h / 2, cz, new THREE.Vector3()), q = this._q(o.ry, o.rx, o.rz);
    this.cols.push({ t: "cyl", x: w.x, y: w.y, z: w.z, a: h / 2, b: r, q: [q.x, q.y, q.z, q.w], kind: o.col === true || !o.col ? "stone" : o.col }); return this;
  }
  colBall(cx, cy, cz, r, o = {}) { const w = this.toWorld(cx, cy, cz, new THREE.Vector3()); this.cols.push({ t: "ball", x: w.x, y: w.y, z: w.z, a: r, kind: o.col === true || !o.col ? "stone" : o.col }); return this; }
  colCap(cx, cy, cz, hh, r, o = {}) {   // capsule standing along local Y
    const w = this.toWorld(cx, cy, cz, new THREE.Vector3()), q = this._q(o.ry, o.rx, o.rz);
    this.cols.push({ t: "cap", x: w.x, y: w.y, z: w.z, a: hh, b: r, q: [q.x, q.y, q.z, q.w], kind: o.col === true || !o.col ? "stone" : o.col }); return this;
  }
  colHull(ptsLocal, kind = "stone") {   // convex hull from landmark-frame points [[x,y,z],...]
    const f = new Float32Array(ptsLocal.length * 3), v = new THREE.Vector3();
    ptsLocal.forEach((p, i) => { v.set(p[0], p[1], p[2]).applyMatrix4(this.base); f[i * 3] = v.x; f[i * 3 + 1] = v.y; f[i * 3 + 2] = v.z; });
    this.cols.push({ t: "hull", pts: f, kind }); return this;
  }
  build() {
    const nv = this.nv, g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.Pa.slice(0, nv * 3), 3)); g.setAttribute("normal", new THREE.BufferAttribute(this.Na.slice(0, nv * 3), 3));
    g.setAttribute("color", new THREE.BufferAttribute(this.Ca.slice(0, nv * 3), 3)); g.setAttribute("aSurf", new THREE.BufferAttribute(this.Sa.slice(0, nv * 4), 4)); g.setAttribute("aUV", new THREE.BufferAttribute(this.Ua.slice(0, nv * 2), 2));
    g.setIndex(new THREE.BufferAttribute(nv > 65535 ? this.Ia.slice(0, this.ni) : new Uint16Array(this.Ia.subarray(0, this.ni)), 1));
    g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
  get triangles() { return this.ni / 3; }
}

// Create the Rapier colliders described by Mesher.cols; returns the collider handles (so the owner can remove them).
export function commitColliders(ctx, cols, out) {
  const { RAPIER } = ctx;
  for (const c of cols) {
    let d;
    if (c.t === "box") d = RAPIER.ColliderDesc.cuboid(c.a, c.b, c.c);
    else if (c.t === "cyl") d = RAPIER.ColliderDesc.cylinder(c.a, c.b);
    else if (c.t === "ball") d = RAPIER.ColliderDesc.ball(c.a);
    else if (c.t === "cap") d = RAPIER.ColliderDesc.capsule(c.a, c.b);
    else if (c.t === "hull") { d = RAPIER.ColliderDesc.convexHull(c.pts); if (!d) continue; }
    else if (c.t === "tri") d = RAPIER.ColliderDesc.trimesh(c.v, c.i);
    if (!d) continue;
    if (c.t !== "hull" && c.t !== "tri") d.setTranslation(c.x, c.y, c.z);
    if (c.q) d.setRotation({ x: c.q[0], y: c.q[1], z: c.q[2], w: c.q[3] });
    d.setFriction(c.fr == null ? 0.6 : c.fr).setRestitution(0.1);
    out.push(ctx.physics.addStatic(d, c.kind || "stone"));
  }
}

// ----------------------------------------------------------------------------------------------------- misc helpers
// Catmull-Rom resample of 2D/3D control points to roughly even spacing. pts: [[x,z,(h)],...] -> [{x,z,h?,s}]
export function samplePath(pts, step = 2) {
  const v = pts.map((p) => new THREE.Vector3(p[0], p[2] == null ? 0 : p[2], p[1]));
  const cv = new THREE.CatmullRomCurve3(v, false, "centripetal"); const len = cv.getLength(), n = Math.max(2, Math.ceil(len / step));
  const out = []; const pins = pts.map((p) => p[2] != null);
  const sp = cv.getSpacedPoints(n);
  for (let i = 0; i <= n; i++) out.push({ x: sp[i].x, z: sp[i].z, s: i * len / n });
  // pinned heights: find nearest samples to each control point
  const pinned = [];
  pts.forEach((p, k) => { if (p[2] == null) return; let bi = 0, bd = 1e9; out.forEach((o, i) => { const d = Math.hypot(o.x - p[0], o.z - p[1]); if (d < bd) { bd = d; bi = i; } }); pinned.push({ s: out[bi].s, h: p[2] }); });
  return { pts: out, length: len, pins: pinned };
}

// ------------------------------------------------------------------------------------------------- scene assembly helpers
export function goldMaterial(o = {}) {
  return new THREE.MeshStandardMaterial({ vertexColors: true, color: 0xffffff, metalness: 0.85, roughness: o.rough == null ? 0.34 : o.rough, emissive: 0x3a2204, emissiveIntensity: 0.6, envMapIntensity: 1.7 });
}
// turn a Mesher into a mesh in env.group (+ its colliders); returns the mesh
export function finish(env, m, mat, o = {}) {
  const g = m.build(), mesh = new THREE.Mesh(g, mat);
  mesh.castShadow = o.cast !== false; mesh.receiveShadow = o.receive !== false; mesh.name = o.name || "struct"; env.group.add(mesh);
  commitColliders(env.ctx, m.cols, env.colliders);
  env.disposers.push(() => { env.group.remove(mesh); g.dispose(); });
  env.stats = env.stats || { tris: 0, meshes: 0 }; env.stats.tris += m.triangles; env.stats.meshes++;
  return mesh;
}
// ruined wall along a straight run (landmark frame). o: h, t, gaps [[s0,s1]], ruin 0..1, lamps (spacing, 0 = none), lampSide +-1, c (colour)
export function wallRun(m, env, x0, z0, x1, z1, o = {}) {
  const h = o.h || 6, t = o.t || 2.4, dx = x1 - x0, dz = z1 - z0, Ln = Math.hypot(dx, dz), ry = Math.atan2(-dz, dx), ux = dx / Ln, uz = dz / Ln, nxs = -uz, nzs = ux;
  const gaps = (o.gaps || []).slice().sort((a, b) => a[0] - b[0]), rnd = m.rnd, ruin = o.ruin || 0, c = o.c || 0x6f6455, cap = o.cap || 0x8a7d68;
  const secs = []; let s = 0; for (const g of gaps) { if (g[0] > s) secs.push([s, g[0]]); s = g[1]; } if (s < Ln) secs.push([s, Ln]);
  const P = (u, v) => [x0 + ux * u + nxs * v, z0 + uz * u + nzs * v];
  for (const [a, b] of secs) {
    const len = b - a, mid = (a + b) / 2, [cx, cz] = P(mid, 0), hb = h - 0.55;
    m.boxb(cx, 0, cz, len, hb, t, c, { ry, mason: [1.5, 0.62], moss: 0.45, col: "stone", bev: 0.1 });
    m.boxb(cx, 0, cz, len + 0.1, 0.55, t + 0.5, 0x5b5247, { ry, moss: 0.5, bev: 0.1 });                       // plinth
    // broken capstone course
    const nCh = Math.max(1, Math.round(len / 2.3)), cl = len / nCh;
    for (let k = 0; k < nCh; k++) {
      const [px, pz] = P(a + (k + 0.5) * cl, 0), r = rnd();
      if (r < ruin * 0.35) continue;                                          // missing chunk
      const hh = r < ruin ? 0.22 : 0.5;
      m.boxb(px, hb, pz, cl + 0.04, hh, t + 0.5, cap, { ry, moss: 0.4, bev: 0.09 });
      if (hh > 0.4) m.boxb(px, hb + hh, pz, cl - 0.3, 0.22, t - 0.5, 0x6a5f50, { ry, moss: 0.5, bev: 0.06 });
    }
    // pilasters
    const nP = Math.floor(len / 6);
    for (let k = 0; k <= nP; k++) {
      const u = a + (nP === 0 ? len / 2 : k * len / nP); if (u - a < 0.5 || b - u < 0.5) continue;
      for (const sd of [-1, 1]) { const [px, pz] = P(u, sd * (t / 2 + 0.12)); m.boxb(px, 0.5, pz, 0.9, hb - 0.5, 0.5, 0x8c806b, { ry, moss: 0.3, bev: 0.1 }); }
    }
    // lamp niches (deepa maadam) along one face
    if (o.lamps) {
      const nL = Math.floor(len / o.lamps);
      for (let k = 0; k < nL; k++) {
        const u = a + (k + 0.5) * len / nL, [px, pz] = P(u, (o.lampSide || 1) * (t / 2 + 0.02)), side = (o.lampSide || 1);
        m.boxb(px, 1.3, pz, 0.8, 1.0, 0.16, 0x16120e, { ry, moss: 0, wet: 0.2 });
        const [fx, fz] = P(u, side * (t / 2 + 0.14)); m.boxb(fx, 1.35, fz, 0.2, 0.2, 0.1, 0xffb347, { ry, emit: 3.2, jit: 0, aob: 0, gao: 0, dirt: 0, vari: 0 });
        const w = m.toWorld(fx, 1.5, fz, new THREE.Vector3()); env.lamp(w.x, w.y + 0.1, w.z, { color: 0xffa640, intensity: 0.5, distance: 4.5, flicker: 0.7, glow: 0.4 });
      }
    }
  }
  // rubble at the ends of every gap
  for (const g of gaps) for (const u of [g[0], g[1]]) for (let k = 0; k < 4; k++) {
    const [px, pz] = P(u + (rnd() - 0.5) * 3, (rnd() - 0.5) * t * 1.6), sz = 0.5 + rnd() * 1.0;
    if (u < 0.1 || u > Ln - 0.1) continue;
    m.boxb(px, 0, pz, sz * 1.3, sz, sz, 0x6a6052, { ry: rnd() * 6, rx: (rnd() - 0.5) * 0.4, rz: (rnd() - 0.5) * 0.4, moss: 0.6, col: sz > 0.8 ? "stone" : false, bev: 0.08 });
  }
}

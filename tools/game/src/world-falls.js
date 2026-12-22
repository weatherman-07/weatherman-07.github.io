// Waterfalls: layered animated water sheets (one merged shader mesh), flowing ledge water, churning foam at every landing, rising mist,
// plus the rock overhang and the cave shrine hidden behind the big western fall. The terrain channels themselves are carved in world-terrain.
import * as THREE from "three";
import { Mesher, finish, samplePath, lerp, clamp, sstep, TAU } from "./world-util.js";
import { CHANNELS, FALLS, WL } from "./world-layout.js";
import { C, figure } from "./world-gopuram.js";
import { diya } from "./world-ruins.js";

const lin = (a, s) => { if (s <= a[0][0]) return a[0][1]; for (let i = 1; i < a.length; i++) if (s <= a[i][0]) { const t = (s - a[i - 1][0]) / (a[i][0] - a[i - 1][0]); return a[i - 1][1] + (a[i][1] - a[i - 1][1]) * t; } return a[a.length - 1][1]; };
const EM = { emit: 3.4, jit: 0, aob: 0, gao: 0, dirt: 0, vari: 0, bev: 0, wet: 0 };

const SHEET_V = /* glsl */`
attribute vec4 aInfo; varying vec2 vUv; varying vec4 vInfo; varying vec3 vWP;
#include <fog_pars_vertex>
void main() {
  vUv = uv; vInfo = aInfo; vec4 wp = modelMatrix * vec4(position, 1.0); vWP = wp.xyz;
  vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const SHEET_F = /* glsl */`
uniform sampler2D uNz; uniform float uTime; uniform vec3 uGlowPos, uTint;
varying vec2 vUv; varying vec4 vInfo; varying vec3 vWP;
#include <fog_pars_fragment>
void main() {
  float W = vInfo.x, Ln = vInfo.y, ty = vInfo.z, sd = vInfo.w;
  float x = vUv.x * W, y = vUv.y * Ln, fall = step(ty, 0.5), sp = mix(1.1, 2.6, fall);
  float f1 = texture2D(uNz, vec2(x * 0.16 + sd, y * 0.05 - uTime * sp * 0.05)).g;
  float f2 = texture2D(uNz, vec2(x * 0.41 + 0.37 + sd, y * 0.1 - uTime * sp * 0.1)).r;
  float f3 = texture2D(uNz, vec2(x * 0.9 + sd * 2.0, y * 0.22 - uTime * sp * 0.2)).a;
  float body = f1 * 0.45 + f2 * 0.33 + f3 * 0.22;
  float edge = smoothstep(0.0, 0.1 + 0.08 * f3, vUv.x) * smoothstep(1.0, 0.9 - 0.08 * f3, vUv.x);
  float topF = mix(1.0, smoothstep(0.0, 0.05, vUv.y), fall), botF = mix(smoothstep(1.0, 0.8, vUv.y), 1.0, fall);
  float foam = mix(smoothstep(0.66, 0.97, f1 * f2 * 2.0 + f3 * 0.15), smoothstep(0.8, 1.0, vUv.y) * (0.6 + 0.6 * f3) + smoothstep(0.78, 0.93, body) * 0.45, fall);
  float streak = smoothstep(0.48, 0.86, body);
  vec3 deep = vec3(0.03, 0.17, 0.2) * uTint, hi = vec3(0.82, 0.93, 1.0);
  vec3 col = mix(deep, hi, clamp(streak * 0.8 + foam * 0.7, 0.0, 1.0)) + hi * pow(streak, 3.0) * 1.6 * fall;
  vec3 d = vWP - uGlowPos; float glow = exp(-dot(d, d) / 26.0);
  col += vec3(1.0, 0.5, 0.15) * glow * (0.5 + streak * 1.4) * 1.5;
  float a = clamp((0.42 + 0.55 * body) * edge * topF * botF + foam * 0.45 * edge, 0.0, 0.93);
  gl_FragColor = vec4(col, a);
  #include <fog_fragment>
}`;

export function buildFalls(env) {
  const { sh, H, group } = env, level = env.level, Q = level === "low" ? 0.5 : level === "medium" ? 0.75 : 1;
  const paths = CHANNELS.map((c) => ({ c, sp: samplePath(c.pts, 0.5) }));
  const at = (ci, s) => { const { sp } = paths[ci], P = sp.pts, i = clamp(Math.round(s / 0.5), 0, P.length - 2), a = P[i], b = P[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, f = paths[ci].c.flowDir; return { x: a.x, z: a.z, dx: (b.x - a.x) / l * f, dz: (b.z - a.z) / l * f }; };
  const P = [], U = [], I = [], X = []; let nv = 0;
  const addGrid = (pf, nu, nvv, info) => {   // pf(u,v) -> [x,y,z]
    const b = nv;
    for (let j = 0; j <= nvv; j++) for (let i = 0; i <= nu; i++) { const p = pf(i / nu, j / nvv); P.push(p[0], p[1], p[2]); U.push(i / nu, j / nvv); I.push(info[0], info[1], info[2], info[3]); nv++; }
    for (let j = 0; j < nvv; j++) for (let i = 0; i < nu; i++) { const a = b + j * (nu + 1) + i; X.push(a, a + 1, a + nu + 2, a, a + nu + 2, a + nu + 1); }
  };
  const mist = [], foams = [];
  const drops = [
    { ch: 0, sT: 32.4, sB: 31.1, w: 9.4, vx: 1.2 }, { ch: 0, sT: 28.6, sB: 27.4, w: 9.9, vx: 1.2 }, { ch: 0, sT: 24.7, sB: 23.4, w: 11.4, vx: 0.5, shift: 3.7, yT: 5.3, yB: 0.0 },
    { ch: 1, sT: 1.2, sB: 2.2, w: 3.8, vx: 0.6 }, { ch: 1, sT: 3.6, sB: 4.6, w: 4.0, vx: 0.6 }, { ch: 1, sT: 6.0, sB: 7.0, w: 4.2, vx: 0.6 }, { ch: 1, sT: 8.4, sB: 9.4, w: 4.4, vx: 0.6 }, { ch: 1, sT: 9.4, sB: 10.7, w: 5.2, vx: 0.7, yB: -0.1 },
  ];
  drops.forEach((d, di) => {
    const a = at(d.ch, d.sT), b = at(d.ch, d.sB), shift = d.shift || 0, yT = d.yT != null ? d.yT : H(a.x, a.z) + 0.05, yB = d.yB != null ? d.yB : H(b.x, b.z) + 0.05, h = Math.max(1, yT - yB);
    const lx = a.x + a.dx * shift, lz = a.z + a.dz * shift, tt = Math.sqrt(2 * h / 9.8), cx = -a.dz, cz = a.dx;
    addGrid((u, v) => { const off = 0.22 + d.vx * tt * Math.sqrt(v), w = d.w * (1 + 0.1 * v) * (u - 0.5); return [lx + a.dx * off + cx * w, yT - (yT - yB) * v, lz + a.dz * off + cz * w]; }, 8, Math.max(4, Math.round(h * 1.2)), [d.w, h, 0, di * 0.173]);
    const px = lx + a.dx * (0.22 + d.vx * tt), pz = lz + a.dz * (0.22 + d.vx * tt);
    foams.push([px, Math.max(yB, WL) + 0.08, pz, d.w * 1.0, Math.min(5, 1.8 + h * 0.4), Math.atan2(a.dx, a.dz)]);
    const n = Math.round((4 + h * 1.4) * Q); for (let k = 0; k < n; k++) mist.push([px + (Math.random() - 0.5) * d.w * 0.8 * a.dz - (Math.random() - 0.5) * 2 * a.dx, Math.max(yB, WL) + 0.3, pz - (Math.random() - 0.5) * d.w * 0.8 * a.dx + (Math.random() - 0.5) * 2 * a.dz, Math.min(2.2, 0.6 + h * 0.18), Math.random() * 100, Math.min(1, 0.35 + h * 0.07)]);
  });
  // ledge / upstream flowing water
  const flats = [[0, 24.7, 27.4, 6.2, 1], [0, 28.6, 31.1, 6.2, 1], [0, 32.4, 62, 5.4, 1], [1, 0, 1.1, 3.6, 1], [1, 2.3, 3.5, 3.8, 1], [1, 4.7, 5.9, 4.0, 1], [1, 7.1, 8.3, 4.2, 1]];
  flats.forEach(([ch, s0, s1, w, _], fi) => {
    const len = s1 - s0, n = Math.max(2, Math.round(len / 1.5)), fd = paths[ch].c.flowDir;
    addGrid((u, v) => { const s = fd < 0 ? s1 - v * len : s0 + v * len, p = at(ch, s), cx = -p.dz, cz = p.dx, ww = (lin(paths[ch].c.hw, s) * 1.75) * (u - 0.5), x = p.x + cx * ww, z = p.z + cz * ww; return [x, H(x, z) + 0.12, z]; }, 8, n, [w * 1.6, len, 1, fi * 0.31]);
  });
  const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2)); geo.setAttribute("aInfo", new THREE.Float32BufferAttribute(I, 4)); geo.setIndex(X);
  const glowPos = new THREE.Vector3(); { const a = at(0, 24.7); glowPos.set(a.x + a.dx * 2.3, 1.8, a.z + a.dz * 2.3); }
  const mat = new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uNz: sh.U.uNzA, uTime: sh.U.uTime, uGlowPos: { value: glowPos }, uTint: { value: new THREE.Vector3(1, 1, 1) } }]), vertexShader: SHEET_V, fragmentShader: SHEET_F, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true });
  const mesh = new THREE.Mesh(geo, mat); mesh.renderOrder = 3; mesh.frustumCulled = false; mesh.name = "waterfalls"; group.add(mesh);

  // foam churn at each landing (flat quads, animated noise)
  const fg = new THREE.PlaneGeometry(1, 1); fg.rotateX(-Math.PI / 2);
  const fm = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uNz: sh.U.uNzA, uTime: sh.U.uTime }]), transparent: true, depthWrite: false, fog: true,
    vertexShader: `attribute vec4 aF; varying vec2 vUv; varying float vSd;
      #include <fog_pars_vertex>
      void main() { vUv = uv; vSd = aF.x; float c = cos(aF.w), s = sin(aF.w); vec3 p = vec3(position.x * aF.y, 0.0, position.z * aF.z); p = vec3(p.x * c + p.z * s, 0.0, -p.x * s + p.z * c);
        vec4 wp = modelMatrix * instanceMatrix * vec4(p, 1.0); vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex> }`,
    fragmentShader: `uniform sampler2D uNz; uniform float uTime; varying vec2 vUv; varying float vSd;
      #include <fog_pars_fragment>
      void main() {
        vec2 p = vUv * 2.0 - 1.0; float r = length(p * vec2(0.9, 1.0)); float k = vSd * 0.37;
        float n1 = texture2D(uNz, p * 0.9 + vec2(uTime * 0.07 + k, uTime * 0.05)).g, n2 = texture2D(uNz, p * 1.9 - vec2(uTime * 0.09, uTime * 0.06 + k)).r, n3 = texture2D(uNz, p * 4.0 + vec2(k, uTime * 0.2)).a;
        float f = smoothstep(0.42, 0.75, n1 * n2 * 2.3 + n3 * 0.25 + (1.0 - r) * 0.55) * smoothstep(1.0, 0.45, r);
        gl_FragColor = vec4(vec3(0.82, 0.92, 0.98) * (0.65 + n3 * 1.2), f * 0.9);
        #include <fog_fragment>
      }`,
  });
  const fa = new Float32Array(foams.length * 4); foams.forEach((f, i) => { fa[i * 4] = i; fa[i * 4 + 1] = f[3]; fa[i * 4 + 2] = f[4]; fa[i * 4 + 3] = f[5]; });
  fg.setAttribute("aF", new THREE.InstancedBufferAttribute(fa, 4));
  const foam = new THREE.InstancedMesh(fg, fm, foams.length), _m = new THREE.Matrix4();
  foams.forEach((f, i) => { _m.makeTranslation(f[0], f[1], f[2]); foam.setMatrixAt(i, _m); }); foam.renderOrder = 4; foam.frustumCulled = false; group.add(foam);

  // mist / spray billboards
  const mg = new THREE.PlaneGeometry(1, 1), ma = new Float32Array(mist.length * 4), mb = new Float32Array(mist.length * 4);
  mist.forEach((m, i) => { ma[i * 4] = m[0]; ma[i * 4 + 1] = m[1]; ma[i * 4 + 2] = m[2]; ma[i * 4 + 3] = m[4]; mb[i * 4] = m[3]; mb[i * 4 + 1] = m[5]; mb[i * 4 + 2] = 0.8 + Math.random() * 0.8; mb[i * 4 + 3] = 3 + Math.random() * 5; });
  mg.setAttribute("aBase", new THREE.InstancedBufferAttribute(ma, 4)); mg.setAttribute("aPar", new THREE.InstancedBufferAttribute(mb, 4));
  const mm = new THREE.ShaderMaterial({
    uniforms: { uTime: sh.U.uTime, uCol: { value: new THREE.Color(0.6, 0.78, 0.86) } }, transparent: true, depthWrite: false, fog: false,
    vertexShader: `attribute vec4 aBase, aPar; uniform float uTime; varying vec2 vUv; varying float vA;
      void main() {
        vUv = position.xy * 2.0; float life = fract(uTime * 0.13 * aPar.z + aBase.w * 0.07); float rise = life * aPar.w * aPar.x;
        vec3 c = aBase.xyz + vec3(sin(aBase.w + uTime * 0.4) * 0.8 * life, rise, cos(aBase.w * 1.7 + uTime * 0.3) * 0.8 * life);
        float size = aPar.x * (1.2 + life * 3.2); vA = sin(life * 3.14159) * aPar.y * 0.22 * (1.0 - smoothstep(70.0, 120.0, distance(cameraPosition, c)));
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        gl_Position = projectionMatrix * viewMatrix * vec4(c + (right * position.x + up * position.y) * size * 2.0, 1.0);
      }`,
    fragmentShader: `uniform vec3 uCol; varying vec2 vUv; varying float vA; void main() { float r = dot(vUv, vUv); if (r > 1.0 || vA < 0.003) discard; gl_FragColor = vec4(uCol * 1.2, vA * pow(1.0 - r, 1.6)); }`,
  });
  const mi = new THREE.InstancedMesh(mg, mm, Math.max(1, mist.length)); for (let i = 0; i < mist.length; i++) { _m.identity(); mi.setMatrixAt(i, _m); } mi.frustumCulled = false; mi.renderOrder = 7; group.add(mi);
  env.disposers.push(() => { group.remove(mesh, foam, mi); geo.dispose(); mat.dispose(); fg.dispose(); fm.dispose(); foam.dispose(); mg.dispose(); mm.dispose(); mi.dispose(); });

  // ---------- rock overhang + cave shrine behind the big western fall ----------
  const a = at(0, 24.7), rm = new Mesher({ ground: H, noise: env.noise, seed: 1101, def: { moss: 0.5, bev: 0.35, wet: 0.9 } }), gm = new Mesher({ ground: H, noise: env.noise, seed: 1102, def: { moss: 0, bev: 0.03, aob: 0.1, gao: 0, dirt: 0, wet: 0.2 } });
  const yaw = Math.atan2(a.dx, a.dz), rc = (lx, ly, lz) => { const v = 0.3 + 0.05 * Math.sin(ly * 1.7 + lx * 0.5) + 0.03 * Math.sin(ly * 5.3); return (Math.round(v * 255 * 0.95) << 16) | (Math.round(v * 255 * 0.98) << 8) | Math.round(v * 255 * 0.9); };
  const y0 = 5.2; rm.place(a.x, 0, a.z, yaw); gm.place(a.x, 0, a.z, yaw);
  rm.boxb(0, y0 - 1.1, 1.9, 12.4, 1.1, 4.6, rc, { moss: 0.5, bev: 0.5, seg: 4 }); rm.boxb(0, y0 - 1.8, 2.6, 11.6, 0.8, 3.5, rc, { moss: 0.45, bev: 0.4 });
  for (const sd of [-1, 1]) { rm.sph(sd * 6.4, 1.8, 1.9, 2.4, 4.6, 2.6, rc, { moss: 0.5 }, 9, 7); rm.sph(sd * 5.6, 3.8, 3.0, 1.8, 2.0, 1.8, rc, { moss: 0.55 }, 8, 6); rm.sph(sd * 7.4, 0.2, 0.2, 2.6, 3.2, 2.6, rc, { moss: 0.5 }, 8, 6); }
  rm.colBox(0, y0 - 0.55, 1.9, 12.4, 1.1, 4.6, { col: "stone" });
  rm.boxb(0, -2.9, 2.3, 8.4, 3.7, 2.2, rc, { moss: 0.4, bev: 0.25, col: "stone" });          // islet the shrine stands on
  rm.boxb(0, 0.8, 2.3, 7.6, 0.25, 1.9, 0x7a6e5e, { moss: 0.3, bev: 0.05 });
  // shrine: lingam on a yoni base, trident, bell, diyas, tiny niche
  rm.cyl(0, 1.05, 2.4, 0.78, 0.9, 0.3, 10, 0x6d6354, { moss: 0.3 }); rm.lathe(0, 1.35, 2.4, [[0.26, 0], [0.28, 0.4], [0.24, 0.66], [0.11, 0.86], [0, 0.9]], 9, 0x8a2218, { moss: 0, wet: 0.8 });
  gm.cyl(0.9, 1.05, 2.0, 0.03, 0.04, 1.8, 6, 0xb8862a, {}); for (const dx of [-1, 0, 1]) gm.cone(0.9 + dx * 0.15, 2.85, 2.0, 0.045, 0.36, 5, 0xc99a2e, { bev: 0 });
  gm.lathe(-1.4, 2.05, 2.6, [[0.0, 0], [0.22, 0.02], [0.3, 0.2], [0.26, 0.4], [0.06, 0.45], [0, 0.46]], 8, 0xd8a52a, {}); gm.cyl(-1.4, 2.5, 2.6, 0.02, 0.02, 0.4, 4, 0x6a5a3a, {});
  for (const x of [-2.6, -1.7, 1.7, 2.6]) diya(env, rm, x, 1.05, 2.9, { light: Math.abs(x) < 2 });
  figure(rm, -3.0, 1.05, 1.7, 1.7, C.verm, { ry: 0 }); figure(rm, 3.0, 1.05, 1.7, 1.7, C.ochre, { ry: 0 });
  for (const [lx, ly, lz, it, di] of [[0, 2.6, 2.2, 2.4, 16], [-2.2, 2.2, 2.0, 1.4, 10], [2.2, 2.2, 2.0, 1.4, 10]]) { const w = rm.toWorld(lx, ly, lz, new THREE.Vector3()); env.lamp(w.x, w.y, w.z, { color: 0xffa850, intensity: it, distance: di, glow: 1.0, flicker: 0.45 }); }
  // vines over the lip
  for (let k = 0; k < 22; k++) { const x = (Math.random() - 0.5) * 11, len = 2 + Math.random() * 6; rm.tube([[x, y0 - 0.2, 4.1], [x + (Math.random() - 0.5) * 0.6, y0 - len * 0.5, 4.2], [x + (Math.random() - 0.5), y0 - len, 4.1]], 0.04, 0.02, 4, 0x24401c, { steps: 5, cap: false, moss: 0, aob: 0, gao: 0, dirt: 0 }); }
  finish(env, rm, env.mats.struct, { name: "falls-rock" }); finish(env, gm, env.mats.gold, { name: "falls-gold", receive: false });
  env.keepOut.push({ x: FALLS[0].x + 8, z: FALLS[0].z, r: 12 }, { x: FALLS[1].x, z: FALLS[1].z - 4, r: 8 });
  return { waterfalls: FALLS.map((f) => ({ x: f.x, y: f.y + f.height * 0.4, z: f.z, strength: f.strength, width: f.width })) };
}

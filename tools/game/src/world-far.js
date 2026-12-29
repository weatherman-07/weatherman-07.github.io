// Distant scenery and ambient motion (nothing here is collidable): layered misty ridges with a far-temple skyline and distant lights,
// drifting fog banks over the lowlands, fireflies, falling leaves. All animation runs in the shaders; update() only pushes a few uniforms.
import * as THREE from "three";
import { Mesher, createNoise, mulberry32, sstep, lerp, clamp, TAU } from "./world-util.js";
import { L, riverZ, BOUNDS, GRID } from "./world-layout.js";
import { getWind } from "./world-wind.js";

const HILL_V = /* glsl */`
varying float vH; varying vec2 vUv;
void main() { vH = uv.y; vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const HILL_F = /* glsl */`
uniform vec3 uHaze, uCol; uniform float uMix, uTime, uDay; uniform sampler2D uNz;
varying float vH; varying vec2 vUv;
void main() {
  float n = texture2D(uNz, vUv * vec2(6.0, 4.0) + vec2(0.0, 0.1)).r, n2 = texture2D(uNz, vUv * vec2(21.0, 14.0)).g;
  float n3 = texture2D(uNz, vUv * vec2(57.0, 36.0)).r;
  float forest = 0.78 + 0.3 * n + 0.14 * (n2 - 0.5) + 0.2 * (n3 - 0.5) + 0.14 * smoothstep(0.55, 0.95, vH);   // crowns catch light along the top
  float mist = smoothstep(0.0, 0.62, vH);               // base of the curtain dissolves into haze
  float rim = smoothstep(0.88, 1.0, vH) * 0.1;
  vec3 c = mix(uHaze, uCol * (1.0 + uDay * 2.4) * forest + rim * uHaze, uMix * mist);
  c = mix(c, uHaze, (1.0 - mist) * 0.85);
  c = mix(c, uHaze, smoothstep(0.35, 0.8, texture2D(uNz, vUv * vec2(0.8, 0.9)).r) * (1.0 - smoothstep(0.45, 0.85, vH)) * 0.4);   // drifting mist pockets between the ridges
  gl_FragColor = vec4(c, 1.0);
}`;

export function buildFar(env) {
  const { ctx, sh, noise, level, group } = env, rnd = mulberry32(1357), R = (a, b) => a + (b - a) * rnd();
  const Q = level === "low" ? 0.45 : level === "medium" ? 0.7 : 1;
  const disp = [], addMesh = (o) => { group.add(o); disp.push(() => group.remove(o)); return o; };
  const haze = new THREE.Color(0x1b4352);
  const fogCol = () => (ctx.scene.fog && ctx.scene.fog.color ? ctx.scene.fog.color : haze);

  // ---------- layered ridges ----------
  const WS = BOUNDS / 148, layers = [[320 * WS, 110, 60, 0x0b1a26, 0.78], [430 * WS, 150, 80, 0x0d2030, 0.62], [570 * WS, 190, 100, 0x10283a, 0.46], [720 * WS, 230, 120, 0x143246, 0.32]], hillMats = [];
  layers.forEach(([rad, base, amp, col, mix], li) => {
    const seg = level === "low" ? 300 : 1400, pos = [], uvs = [], idx = [], n2 = createNoise(100 + li * 17);
    let cw = 0, cj = 0, ch = 0;       // tree crowns along the skyline: width, position, height
    for (let i = 0; i <= seg; i++) {
      const a = i / seg * TAU, ca = Math.cos(a), sa = Math.sin(a);
      let h = base + amp * (0.55 * n2.fbm(ca * 1.6 + li * 3, sa * 1.6, 3) + 0.45 * n2.fbm(ca * 5.5 + 9, sa * 5.5 + li, 3) + 0.15 * n2.ridge(ca * 3, sa * 3 + li, 3));
      h = Math.max(h, base * 0.55);
      if (seg > 300) { if (cj >= cw) { cj = 0; cw = 3 + ((rnd() * 7) | 0); ch = n2.fbm(ca * 7, sa * 7, 2) > -0.15 ? 1.5 + rnd() * cw * 0.75 : 0.4; } const u = (++cj / cw) * 2 - 1; h += ch * Math.sqrt(Math.max(0, 1 - u * u)) * (1 - li * 0.12) + rnd() * 0.9; }
      pos.push(ca * rad, -40, sa * rad, ca * rad, h, sa * rad); uvs.push(i / seg * 14, 0, i / seg * 14, 1);
    }
    for (let i = 0; i < seg; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx);
    const m = new THREE.ShaderMaterial({ uniforms: { uHaze: { value: new THREE.Color() }, uCol: { value: new THREE.Color(col) }, uMix: { value: mix }, uDay: { value: 0 }, uTime: sh.U.uTime, uNz: sh.U.uNzA }, vertexShader: HILL_V, fragmentShader: HILL_F, side: THREE.DoubleSide, fog: false, depthWrite: true });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = -5; mesh.name = "far-hills-" + li; addMesh(mesh); hillMats.push(m); disp.push(() => { g.dispose(); m.dispose(); });
  });

  // ---------- far temple skyline + distant lights (silhouettes in the haze colour of their layer) ----------
  const sky = new Mesher({ ground: () => -9999, seed: 61, def: { jit: 0, aob: 0, gao: 0, dirt: 0, vari: 0, moss: 0, wet: 0, bev: 0, seg: 99 } });
  const farTemple = (ang, rad, kind) => {
    const x = Math.cos(ang) * rad, z = Math.sin(ang) * rad, base = 95 + 20 * noise.fbm(ang * 2, 1, 2);
    sky.place(x, base, z, -ang + Math.PI / 2);
    const C_ = 0x0a1822;
    if (kind === 0) {       // tiered gopuram: storeys with jutting cornices, a barrel roof and its row of finials
      for (let i = 0; i < 9; i++) { const w = lerp(46, 17, i / 8), d = lerp(19, 8, i / 8); sky.boxb(0, i * 6.6, 0, w, 5.2, d, C_, {}); sky.boxb(0, i * 6.6 + 5.2, 0, w + 2.6, 1.4, d + 1.6, C_, {}); for (let k = -3; k <= 3; k++) sky.sph(k * w / 7, i * 6.6 + 7.2, 0, w / 22, 1.4, 1.5, C_, {}, 6, 4); }
      sky.cyl(9, 62, 0, 4.4, 4.4, 18, 10, C_, { rz: Math.PI / 2 }); sky.sph(-9, 62, 0, 2.5, 6.6, 4, C_, {}, 8, 6); sky.sph(9, 62, 0, 2.5, 6.6, 4, C_, {}, 8, 6);
      for (let k = -2; k <= 2; k++) sky.cone(k * 3.6, 65.5, 0, 0.8, 5, 6, C_, {});
    } else {                // curved shikhara with amalaka, kalash and two lesser spires
      for (const [ox, sc] of [[0, 1], [-17, 0.55], [16, 0.45]]) {
        sky.lathe(ox, 0, 0, [[13 * sc, 0], [12.6 * sc, 16 * sc], [11.2 * sc, 30 * sc], [9 * sc, 43 * sc], [6.4 * sc, 53 * sc], [3.6 * sc, 60 * sc], [2 * sc, 62 * sc]], 12, C_, {});
        for (let i = 1; i < 10; i++) { const t = i / 10, r = lerp(13.6, 4.6, Math.pow(t, 1.7)) * sc; sky.cyl(ox, t * 58 * sc, 0, r, r, 0.9 * sc, 12, C_, {}); }
        sky.sph(ox, 64 * sc, 0, 5.4 * sc, 2.4 * sc, 5.4 * sc, C_, {}, 10, 6); sky.cone(ox, 65.5 * sc, 0, 2 * sc, 7 * sc, 8, C_, {});
      }
      sky.boxb(0, -2, 0, 52, 14, 18, C_, {});
    }
  };
  [[-1.45, 560, 0], [-0.25, 600, 1], [0.95, 540, 0], [2.2, 620, 1], [3.5, 580, 0], [4.5, 560, 1]].forEach(([a, r, k]) => farTemple(a, r, k));
  const skyG = sky.build(), skyM = new THREE.ShaderMaterial({ uniforms: { uHaze: { value: new THREE.Color() }, uCol: { value: new THREE.Color(0x0b1c28) }, uMix: { value: 0.5 }, uTime: sh.U.uTime, uNz: sh.U.uNzA }, vertexShader: "void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }", fragmentShader: "uniform vec3 uHaze, uCol; uniform float uMix; void main(){ gl_FragColor = vec4(mix(uHaze, uCol, uMix), 1.0); }", fog: false });
  const skyMesh = new THREE.Mesh(skyG, skyM); skyMesh.frustumCulled = false; skyMesh.renderOrder = -4; addMesh(skyMesh); disp.push(() => { skyG.dispose(); skyM.dispose(); }); hillMats.push(skyM);
  // distant lights: tiny additive glints on the ridges and far temples
  const nl = Math.round(90 * Q), lp = new Float32Array(nl * 3), lg = new THREE.PlaneGeometry(1, 1), lm = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, fog: false, depthWrite: false });
  const lights = new THREE.InstancedMesh(lg, lm, nl), _m = new THREE.Matrix4(), _c = new THREE.Color();
  for (let i = 0; i < nl; i++) { const a = R(0, TAU), r = R(330, 600), y = R(8, 60) + (i % 7 === 0 ? 40 : 0); _m.compose(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a + Math.PI / 2), new THREE.Vector3(1.8 + R(0, 2.4), 1.8 + R(0, 2.4), 1)); lights.setMatrixAt(i, _m); _c.setRGB(1, 0.62 + R(0, 0.2), 0.25 + R(0, 0.15)).multiplyScalar(2.2 + R(0, 2)); lights.setColorAt(i, _c); }
  lights.frustumCulled = false; lights.renderOrder = -3; addMesh(lights); env.updaters.push(() => lm.color.setScalar(0.05 + 0.95 * sh.U.uLamp.value)); disp.push(() => { lg.dispose(); lm.dispose(); lights.dispose(); });

  // ---------- fog banks ----------
  const nf = Math.round(26 * Q), fogGeo = new THREE.PlaneGeometry(1, 1), fa = new Float32Array(nf * 4);
  for (let i = 0; i < nf; i++) { const a = R(0, TAU), d = Math.sqrt(R(0.05, 1)) * BOUNDS * 0.85; fa[i * 4] = Math.cos(a) * d; fa[i * 4 + 1] = R(1.2, 5); fa[i * 4 + 2] = Math.sin(a) * d; fa[i * 4 + 3] = R(38, 80); }
  const riverBank = (i) => { const x = R(-GRID.half * 0.88, GRID.half * 0.88); fa[i * 4] = x; fa[i * 4 + 1] = R(0.6, 2.2); fa[i * 4 + 2] = riverZ(x) + R(-8, 8); fa[i * 4 + 3] = R(40, 70); };
  for (let i = 0; i < Math.floor(nf * 0.4); i++) riverBank(i);
  fogGeo.setAttribute("aBank", new THREE.InstancedBufferAttribute(fa, 4));
  const fogMat = new THREE.ShaderMaterial({
    uniforms: { uTime: sh.U.uTime, uCol: { value: new THREE.Color(0x2a5a6c) }, uNz: sh.U.uNzA },
    vertexShader: `attribute vec4 aBank; uniform float uTime; varying vec2 vUv; varying float vFade;
      void main() {
        vUv = uv; vec3 c = aBank.xyz; float s = aBank.w;
        c.x += sin(uTime * 0.05 + aBank.x * 0.1) * 6.0 + uTime * 0.35; c.x = mod(c.x + ${GRID.half.toFixed(1)}, ${(GRID.half * 2).toFixed(1)}) - ${GRID.half.toFixed(1)}; c.z += cos(uTime * 0.04 + aBank.z * 0.1) * 5.0; c.y += sin(uTime * 0.2 + aBank.x) * 0.4;
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 wp = c + right * position.x * s + vec3(0.0, position.y * s * 0.13, 0.0);
        float dist = distance(cameraPosition, c); vFade = smoothstep(7.0, 26.0, dist) * (1.0 - smoothstep(150.0, 260.0, dist));
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }`,
    fragmentShader: `uniform vec3 uCol; uniform float uTime; uniform sampler2D uNz; varying vec2 vUv; varying float vFade;
      void main() {
        vec2 p = vUv * 2.0 - 1.0; float r = dot(p * vec2(0.9, 1.7), p * vec2(0.9, 1.7));
        float n = texture2D(uNz, vUv * 1.7 + vec2(uTime * 0.01, 0.0)).r * 0.6 + texture2D(uNz, vUv * 3.1 - vec2(uTime * 0.015, 0.2)).g * 0.4;
        float a = smoothstep(1.0, 0.0, r) * (0.35 + 0.9 * n) * 0.34 * vFade;
        gl_FragColor = vec4(uCol * (0.8 + 0.6 * n), a);
      }`,
    transparent: true, depthWrite: false, fog: false,
  });
  const fogMesh = new THREE.InstancedMesh(fogGeo, fogMat, nf); for (let i = 0; i < nf; i++) { _m.identity(); fogMesh.setMatrixAt(i, _m); }
  fogMesh.frustumCulled = false; fogMesh.renderOrder = 6; addMesh(fogMesh); disp.push(() => { fogGeo.dispose(); fogMat.dispose(); fogMesh.dispose(); });

  // ---------- fireflies ----------
  const nff = Math.round(230 * Q), ffGeo = new THREE.PlaneGeometry(1, 1), ffa = new Float32Array(nff * 4), ffb = new Float32Array(nff * 4);
  const homes = [[80, 4, 14], [-38, 22, 22], [-88, -12, 14], [0, 40, 40], [-100, 14, 20], [60, -40, 30], [-40, -60, 30], [30, 70, 30], [100, -30, 14], [0, -110, 25]];
  for (let i = 0; i < nff; i++) {
    const h = homes[i % homes.length], a = R(0, TAU), d = Math.sqrt(R(0, 1)) * h[2], x = h[0] + Math.cos(a) * d, z = h[1] + Math.sin(a) * d, y = env.H(x, z);
    ffa[i * 4] = x; ffa[i * 4 + 1] = Math.max(y, 0) + R(0.6, 3.2); ffa[i * 4 + 2] = z; ffa[i * 4 + 3] = R(0, 100); ffb[i * 4] = R(0.8, 2.6); ffb[i * 4 + 1] = R(0.5, 1.6); ffb[i * 4 + 2] = R(0.4, 1.4); ffb[i * 4 + 3] = R(0.5, 1.2);
  }
  ffGeo.setAttribute("aHome", new THREE.InstancedBufferAttribute(ffa, 4)); ffGeo.setAttribute("aMot", new THREE.InstancedBufferAttribute(ffb, 4));
  const ffMat = new THREE.ShaderMaterial({
    uniforms: { uTime: sh.U.uTime, uDay: sh.U.uDay }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: `attribute vec4 aHome, aMot; uniform float uTime, uDay; varying vec2 vUv; varying float vI;
      void main() {
        vUv = position.xy * 2.0; float t = uTime * aMot.w + aHome.w;
        vec3 c = aHome.xyz + vec3(sin(t * 0.7) * aMot.x + sin(t * 1.9) * 0.3, sin(t * 0.9 + 2.0) * aMot.y, cos(t * 0.6) * aMot.z + cos(t * 1.7) * 0.3);
        float blink = pow(max(0.0, sin(uTime * (1.3 + aMot.y) + aHome.w * 3.0)), 6.0);
        float dist = distance(cameraPosition, c); vI = blink * (1.0 - smoothstep(60.0, 110.0, dist)) * (1.0 - uDay);
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        float s = 0.1 + dist * 0.004;
        gl_Position = projectionMatrix * viewMatrix * vec4(c + (right * position.x + up * position.y) * s * 2.0, 1.0);
      }`,
    fragmentShader: `varying vec2 vUv; varying float vI; void main() { float r = length(vUv); if (r > 1.0 || vI < 0.01) discard; float g = pow(1.0 - r, 2.5); gl_FragColor = vec4(vec3(0.75, 1.0, 0.3) * (g * 2.6 + exp(-r * r * 40.0) * 3.0) * vI, 1.0); }`,
  });
  const ff = new THREE.InstancedMesh(ffGeo, ffMat, nff); for (let i = 0; i < nff; i++) { _m.identity(); ff.setMatrixAt(i, _m); }
  ff.frustumCulled = false; ff.renderOrder = 8; addMesh(ff); disp.push(() => { ffGeo.dispose(); ffMat.dispose(); ff.dispose(); });

  // ---------- leaves and petals drifting on the wind, around the camera ----------
  const wind = getWind(env), nlv = Math.round((level === "low" ? 100 : 260) * Q), lvGeo = new THREE.InstancedBufferGeometry(), lva = new Float32Array(nlv * 4);
  { // a pointed leaf, folded a little along its midrib
    const p = [0, -0.5, 0, 0.27, -0.08, 0.07, 0, 0.55, 0, -0.27, -0.08, 0.07], idx = [0, 1, 2, 0, 2, 3];
    lvGeo.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); lvGeo.setIndex(idx); }
  for (let i = 0; i < nlv; i++) { lva[i * 4] = R(0, 34); lva[i * 4 + 1] = R(0, 14); lva[i * 4 + 2] = R(0, 34); lva[i * 4 + 3] = R(0, 100); }
  lvGeo.setAttribute("aSeed", new THREE.InstancedBufferAttribute(lva, 4)); lvGeo.instanceCount = nlv;
  const lvMat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uCam: { value: new THREE.Vector3() } }]), side: THREE.DoubleSide, fog: true,
    vertexShader: `attribute vec4 aSeed; uniform float uTime, uDay; uniform vec2 uWindOff; uniform vec3 uCam, uWind; varying vec3 vCol;
      #include <fog_pars_vertex>
      void main() {
        float t = uTime + aSeed.w, petal = step(0.62, fract(aSeed.w * 2.9)), pace = 0.45 + fract(aSeed.w * 7.3) * 0.5;
        vec3 p = aSeed.xyz + vec3(uWindOff.x * 0.55 * pace, -t * (0.3 + fract(aSeed.w * 5.1) * 0.45), uWindOff.y * 0.55 * pace);
        p.x += sin(t * 0.9 + aSeed.w) * 1.1; p.z += cos(t * 0.7 + aSeed.w * 2.0) * 1.1; p.y += sin(t * 1.7 + aSeed.w * 3.0) * 0.4 * uWind.z;
        vec3 q = mod(p - uCam + vec3(17.0, 8.0, 17.0), vec3(34.0, 14.0, 34.0)) - vec3(17.0, 8.0, 17.0);
        float a = t * (1.5 + fract(aSeed.w * 3.1) + uWind.z * 2.0) + aSeed.w * 6.0, ca = cos(a), sa = sin(a), cb = cos(a * 0.63), sb = sin(a * 0.63);
        vec3 loc = position * mix(0.17, 0.085, petal) * vec3(1.0, mix(1.0, 0.75, petal), 1.0);
        loc.yz = mat2(ca, sa, -sa, ca) * loc.yz; loc.xz = mat2(cb, sb, -sb, cb) * loc.xz;
        vec4 mvPosition = viewMatrix * vec4(uCam + q + loc, 1.0);
        float k = fract(aSeed.w * 5.7);
        vCol = petal > 0.5 ? (k < 0.45 ? vec3(0.85, 0.36, 0.03) : k < 0.75 ? vec3(0.8, 0.12, 0.3) : vec3(0.85, 0.8, 0.66)) : (k < 0.4 ? vec3(0.19, 0.27, 0.05) : k < 0.75 ? vec3(0.34, 0.22, 0.05) : vec3(0.1, 0.19, 0.05));
        vCol *= (0.22 + 0.78 * uDay) * (0.7 + 0.5 * abs(sa));
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `varying vec3 vCol;
      #include <fog_pars_fragment>
      void main() { gl_FragColor = vec4(vCol, 1.0);
        #include <fog_fragment>
      }`,
  });
  Object.assign(lvMat.uniforms, { uTime: sh.U.uTime, uDay: sh.U.uDay, uWindOff: wind.U.uWindOff, uWind: wind.U.uWind });   // shared objects (merge() would copy them)
  const lv = new THREE.Mesh(lvGeo, lvMat); lv.name = "drift-leaves"; lv.frustumCulled = false; addMesh(lv); disp.push(() => { lvGeo.dispose(); lvMat.dispose(); });

  env.updaters.push((dt, t) => {
    const fc = fogCol(); for (const m of hillMats) { m.uniforms.uHaze.value.copy(fc); if (m.uniforms.uDay) m.uniforms.uDay.value = sh.U.uDay.value; }
    fogMat.uniforms.uCol.value.copy(fc).multiplyScalar(1.5); lvMat.uniforms.uCam.value.copy(ctx.camera.position);
  });
  env.disposers.push(() => { for (const f of disp) f(); });
}

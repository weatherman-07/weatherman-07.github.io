// Vehicle effects (owner: vehicle agent): exhaust puffs, tyre spray, drift smoke, skid marks, boost flame + speed streaks, landing dust,
// sparks, water splashes. Two pooled Points systems (alpha-blended puffs, additive glow), one skid-mark ring buffer, one streak mesh.
// No per-frame allocations: everything lives in typed arrays and scratch vectors.
import * as THREE from "three";
import { canvasTex, clamp, smooth } from "./vehicle-geo.js";

const PV = `attribute float aSize; attribute float aAlpha; attribute vec3 aColor; attribute float aRot;
uniform float uScale; varying float vA; varying vec3 vC; varying float vR; varying float vDepth;
#include <fog_pars_vertex>
void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  gl_PointSize = clamp(aSize * uScale / max(0.2, -mvPosition.z), 0.0, 220.0);
  vA = aAlpha; vC = aColor; vR = aRot; vDepth = -mvPosition.z;
  #include <fog_vertex>
}`;
const PF = (additive) => `uniform sampler2D uMap; uniform float uFogK; varying float vA; varying vec3 vC; varying float vR; varying float vDepth;
#include <fog_pars_fragment>
void main() {
  vec2 uv = gl_PointCoord - 0.5; float c = cos(vR), s = sin(vR); uv = vec2(c * uv.x - s * uv.y, s * uv.x + c * uv.y) + 0.5;
  float m = texture2D(uMap, uv).a; float a = m * vA; if (a < 0.004) discard;
  gl_FragColor = vec4(vC, a);
  ${additive ? "gl_FragColor.a *= exp(-uFogK * uFogK * vDepth * vDepth);" : ""}
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  ${additive ? "" : "#include <fog_fragment>"}
}`;

const rnd = Math.random;
class Pool {
  constructor(max, map, additive, parent) {
    this.max = max; this.next = 0;
    const n = max;
    this.px = new Float32Array(n * 3); this.vx = new Float32Array(n * 3); this.life = new Float32Array(n); this.age = new Float32Array(n);
    this.s0 = new Float32Array(n); this.s1 = new Float32Array(n); this.a0 = new Float32Array(n); this.drag = new Float32Array(n); this.grav = new Float32Array(n); this.rv = new Float32Array(n);
    this.col = new Float32Array(n * 3); this.size = new Float32Array(n); this.alpha = new Float32Array(n); this.rot = new Float32Array(n);
    this.life.fill(0);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.px, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("aColor", new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("aSize", new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("aAlpha", new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("aRot", new THREE.BufferAttribute(this.rot, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo = g;
    const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uMap: { value: map }, uScale: { value: 800 }, uFogK: { value: 0 } }]);
    this.mat = new THREE.ShaderMaterial({ uniforms, vertexShader: PV, fragmentShader: PF(additive), transparent: true, depthWrite: false, fog: !additive, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = additive ? 12 : 10; this.points.raycast = () => {};
    parent.add(this.points);            // stays visible until the first update so the shader compiles with the loading frames
    this.live = 0;
  }
  // r,g,b may exceed 1 (additive pool: bloom). Returns nothing; oldest particle is overwritten when the ring is full.
  spawn(x, y, z, vx, vy, vz, life, s0, s1, a0, r, g, b, drag = 0.5, grav = 0, rv = 0) {
    const i = this.next; this.next = (i + 1) % this.max; const i3 = i * 3;
    this.px[i3] = x; this.px[i3 + 1] = y; this.px[i3 + 2] = z; this.vx[i3] = vx; this.vx[i3 + 1] = vy; this.vx[i3 + 2] = vz;
    this.life[i] = life; this.age[i] = 0; this.s0[i] = s0; this.s1[i] = s1; this.a0[i] = a0; this.drag[i] = drag; this.grav[i] = grav; this.rv[i] = rv; this.rot[i] = rnd() * 6.283;
    this.col[i3] = r; this.col[i3 + 1] = g; this.col[i3 + 2] = b; this.size[i] = s0; this.alpha[i] = 0;
  }
  update(dt) {
    const { life, age, px, vx, s0, s1, a0, size, alpha, rot, rv, drag, grav } = this; let live = 0;
    for (let i = 0; i < this.max; i++) {
      const L = life[i]; if (L <= 0) continue;
      const a = age[i] + dt; if (a >= L) { life[i] = 0; size[i] = 0; alpha[i] = 0; continue; }
      age[i] = a; live++;
      const i3 = i * 3, k = Math.exp(-drag[i] * dt);
      vx[i3] *= k; vx[i3 + 1] = vx[i3 + 1] * k + grav[i] * dt; vx[i3 + 2] *= k;
      px[i3] += vx[i3] * dt; px[i3 + 1] += vx[i3 + 1] * dt; px[i3 + 2] += vx[i3 + 2] * dt;
      const t = a / L, u = 1 - t;
      size[i] = s0[i] + (s1[i] - s0[i]) * Math.sqrt(t); alpha[i] = a0[i] * Math.min(1, t * 9) * u * u; rot[i] += rv[i] * dt;
    }
    this.live = live; const at = this.geo.attributes; at.position.needsUpdate = at.aColor.needsUpdate = at.aSize.needsUpdate = at.aAlpha.needsUpdate = at.aRot.needsUpdate = live > 0 || this._dirty;
    this._dirty = live > 0; this.points.visible = live > 0 || this._dirty;
  }
  clear() { this.life.fill(0); this.size.fill(0); this.alpha.fill(0); this._dirty = true; }
  dispose() { this.geo.dispose(); this.mat.dispose(); }
}

const puffTex = () => canvasTex(64, 64, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  for (let i = 0; i < 9; i++) { const x = w / 2 + (Math.sin(i * 2.4) * w) * 0.16, y = h / 2 + (Math.cos(i * 1.7) * h) * 0.16, r = w * (0.2 + 0.08 * ((i * 5) % 3)); const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, "rgba(255,255,255,0.5)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
}, { srgb: false });
const dotTex = () => canvasTex(64, 64, (g, w, h) => {
  g.clearRect(0, 0, w, h); const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.25, "rgba(255,255,255,0.75)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, w, h);
}, { srgb: false });

export function createVehicleFx(ctx, model) {
  const lvl = (ctx.quality && ctx.quality.level) || "high"; let RK = lvl === "low" ? 0.45 : lvl === "medium" ? 0.75 : 1;
  const group = new THREE.Group(); group.name = "vehicle-fx"; ctx.scene.add(group);
  const textures = [puffTex(), dotTex()];
  const smoke = new Pool(lvl === "low" ? 220 : 420, textures[0], false, group), glow = new Pool(lvl === "low" ? 200 : 360, textures[1], true, group);

  // ------------------------------------------------------------------------------------------------ skid marks (ring buffer of quads)
  const SEG = lvl === "low" ? 0 : 520, skid = { geo: null, mesh: null, mat: null };
  const sPos = new Float32Array(SEG * 4 * 3), sB = new Float32Array(SEG * 4), sA = new Float32Array(SEG * 4), sIdx = new Uint16Array(SEG * 6);
  let sNext = 0, sDirty = false; const mkChain = () => ({ has: false, a: 0, x: 0, y: 0, z: 0, lx: 0, ly: 0, lz: 0, rx: 0, ry: 0, rz: 0 }), chain = [mkChain(), mkChain(), mkChain()];
  if (SEG) {
    for (let i = 0; i < SEG; i++) { const v = i * 4; sIdx.set([v, v + 1, v + 2, v + 2, v + 1, v + 3], i * 6); sB.fill(-1e4, v, v + 4); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(sPos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute("aBirth", new THREE.BufferAttribute(sB, 1).setUsage(THREE.DynamicDrawUsage)); g.setAttribute("aA", new THREE.BufferAttribute(sA, 1).setUsage(THREE.DynamicDrawUsage)); g.setIndex(new THREE.BufferAttribute(sIdx, 1));
    skid.mat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uNow: { value: 0 }, uLife: { value: 26 } }]), fog: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      vertexShader: `attribute float aBirth; attribute float aA; uniform float uNow; uniform float uLife; varying float vA;
        #include <fog_pars_vertex>
        void main() { vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition; float age = uNow - aBirth; vA = aA * (1.0 - smoothstep(uLife * 0.45, uLife, age)) * step(0.0, age);
        #include <fog_vertex>
        }`,
      fragmentShader: `varying float vA;
        #include <fog_pars_fragment>
        void main() {
          gl_FragColor = vec4(0.015, 0.014, 0.012, vA * 0.8); if (gl_FragColor.a < 0.01) discard;
          #include <fog_fragment>
        }`,
    });
    skid.geo = g; skid.mesh = new THREE.Mesh(g, skid.mat); skid.mesh.frustumCulled = false; skid.mesh.renderOrder = 4; skid.mesh.raycast = () => {}; group.add(skid.mesh);
  }
  const pushSkid = (w, px, py, pz, nx, ny, nz, rx, ry, rz, a, now) => {
    if (!SEG) return; const c = chain[w];
    // lateral edge points: wheel right vector projected onto the ground plane, half track width 0.13
    const d = rx * nx + ry * ny + rz * nz; let ex = rx - nx * d, ey = ry - ny * d, ez = rz - nz * d; const l = Math.hypot(ex, ey, ez) || 1; ex = ex / l * 0.13; ey = ey / l * 0.13; ez = ez / l * 0.13;
    const ox = nx * 0.022, oy = ny * 0.022, oz = nz * 0.022;
    const Lx = px - ex + ox, Ly = py - ey + oy, Lz = pz - ez + oz, Rx = px + ex + ox, Ry = py + ey + oy, Rz = pz + ez + oz;
    if (c.has) {
      if ((px - c.x) ** 2 + (py - c.y) ** 2 + (pz - c.z) ** 2 < 0.04) return;                       // not far enough from the last point yet
      if ((px - c.x) ** 2 + (py - c.y) ** 2 + (pz - c.z) ** 2 > 9) c.has = false;                    // jumped (teleport): start a new strip
    }
    if (c.has) {
      const v = sNext * 4, p = sPos; sNext = (sNext + 1) % SEG;
      let o = v * 3; p[o++] = c.lx; p[o++] = c.ly; p[o++] = c.lz; p[o++] = c.rx; p[o++] = c.ry; p[o++] = c.rz; p[o++] = Lx; p[o++] = Ly; p[o++] = Lz; p[o++] = Rx; p[o++] = Ry; p[o++] = Rz;
      sB[v] = sB[v + 1] = sB[v + 2] = sB[v + 3] = now; sA[v] = sA[v + 1] = c.a; sA[v + 2] = sA[v + 3] = a; sDirty = true;
    }
    c.has = true; c.x = px; c.y = py; c.z = pz; c.lx = Lx; c.ly = Ly; c.lz = Lz; c.rx = Rx; c.ry = Ry; c.rz = Rz; c.a = a;
  };

  // ------------------------------------------------------------------------------------------------ speed streaks (camera-facing quads)
  const NS = lvl === "low" ? 0 : 56, stPos = new Float32Array(NS * 4 * 3), stA = new Float32Array(NS * 4), stIdx = new Uint16Array(NS * 6);
  const st = { x: new Float32Array(NS), y: new Float32Array(NS), z: new Float32Array(NS), dx: new Float32Array(NS), dy: new Float32Array(NS), dz: new Float32Array(NS), len: new Float32Array(NS), life: new Float32Array(NS), age: new Float32Array(NS) };
  let stNext = 0, streakMesh = null, streakMat = null, streakGeo = null;
  if (NS) {
    for (let i = 0; i < NS; i++) { const v = i * 4; stIdx.set([v, v + 1, v + 2, v + 2, v + 1, v + 3], i * 6); }
    streakGeo = new THREE.BufferGeometry(); streakGeo.setAttribute("position", new THREE.BufferAttribute(stPos, 3).setUsage(THREE.DynamicDrawUsage)); streakGeo.setAttribute("aA", new THREE.BufferAttribute(stA, 1).setUsage(THREE.DynamicDrawUsage)); streakGeo.setIndex(new THREE.BufferAttribute(stIdx, 1));
    streakMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uCol: { value: new THREE.Color(1.6, 1.25, 0.7) } },
      vertexShader: "attribute float aA; varying float vA; void main() { vA = aA; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "uniform vec3 uCol; varying float vA;\nvoid main() {\n if (vA < 0.01) discard;\n gl_FragColor = vec4(uCol, vA);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" });
    streakMesh = new THREE.Mesh(streakGeo, streakMat); streakMesh.frustumCulled = false; streakMesh.renderOrder = 13; streakMesh.raycast = () => {}; group.add(streakMesh);
  }

  // ------------------------------------------------------------------------------------------------ helpers / state
  const wp = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], ex = new THREE.Vector3(), tmp = new THREE.Vector3(), up = new THREE.Vector3(), rt = new THREE.Vector3(), fw = new THREE.Vector3();
  const amb = new THREE.Color(0.35, 0.37, 0.42);
  const pex = new THREE.Vector3(), pcp = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], pcpOk = [false, false, false]; let havePrev = false;
  const P = (a, b, u) => (havePrev ? a + (b - a) * u : b), Pw = (i, k, cur, u) => (pcpOk[i] ? pcp[i][k] + (cur - pcp[i][k]) * u : cur);   // spawn anywhere between last frame's emitter position and this one
  const acc = { exhaust: 0, spray: [0, 0, 0], drift: [0, 0], flame: 0, streak: 0, mist: 0, water: 0, spark: 0 };
  let lastNow = 0;
  const ambient = () => { const fc = ctx.scene.fog && ctx.scene.fog.color, L = fc ? 0.3 * fc.r + 0.59 * fc.g + 0.11 * fc.b : 0.06, b = Math.min(0.8, L * 3 + 0.16); amb.r = b * 0.96; amb.g = b * 0.99; amb.b = b * 1.04; };      // neutral smoke that follows the scene brightness

  const sparks = (x, y, z, nx, ny, nz, strength = 0.6) => {
    const n = Math.round((6 + 16 * clamp(strength, 0, 1.5)) * RK);
    for (let i = 0; i < n; i++) {
      const sp = 2 + rnd() * 5 * (0.5 + strength), ux = nx * (1 + rnd() * 2) + (rnd() - 0.5) * 2.6, uy = ny * (1 + rnd() * 2) + rnd() * 1.4, uz = nz * (1 + rnd() * 2) + (rnd() - 0.5) * 2.6;
      glow.spawn(x, y, z, ux * sp * 0.5, uy * sp * 0.5 + 1, uz * sp * 0.5, 0.3 + rnd() * 0.45, 0.07 + rnd() * 0.05, 0.015, 1, 3.2, 1.7 + rnd() * 0.6, 0.45, 0.3, -9.8, 0);
    }
  };
  const splash = (x, y, z, speed = 8, strength = 1) => {
    ambient(); const n = Math.round((14 + speed * 2) * RK * clamp(strength, 0.4, 2));
    for (let i = 0; i < n; i++) { const a = rnd() * 6.283, r = 1 + rnd() * 3.2 + speed * 0.1; smoke.spawn(x, y, z, Math.cos(a) * r, 2.2 + rnd() * (2 + speed * 0.3), Math.sin(a) * r, 0.5 + rnd() * 0.5, 0.07 + rnd() * 0.06, 0.03, 0.75, 0.75 * amb.r + 0.2, 0.85 * amb.g + 0.2, 0.95 * amb.b + 0.2, 0.2, -9.8, 0); }
    for (let i = 0; i < 6; i++) { const a = rnd() * 6.283; smoke.spawn(x, y + 0.1, z, Math.cos(a) * 1.4, 0.8 + rnd(), Math.sin(a) * 1.4, 0.9 + rnd() * 0.5, 0.3, 1.1 + rnd() * 0.5, 0.45, amb.r * 0.9 + 0.2, amb.g * 0.9 + 0.2, amb.b * 0.9 + 0.2, 1.8, 0.4, (rnd() - 0.5) * 2); }
  };
  const landing = (x, y, z, strength) => {
    ambient(); const n = Math.round((8 + 14 * clamp(strength, 0, 1.4)) * RK);
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + rnd() * 0.3, r = 2.4 + rnd() * 3 * strength; smoke.spawn(x + Math.cos(a) * 0.5, y + 0.1, z + Math.sin(a) * 0.5, Math.cos(a) * r, 0.25 + rnd() * 0.5, Math.sin(a) * r, 0.7 + rnd() * 0.5, 0.2, 0.8 + rnd() * 0.5 * strength, 0.4, amb.r * 0.8 + 0.1, amb.g * 0.78 + 0.1, amb.b * 0.75 + 0.1, 2.6, 0.2, (rnd() - 0.5) * 2); }
    for (let i = 0; i < Math.round(12 * strength * RK); i++) { const a = rnd() * 6.283, r = 1 + rnd() * 2.5; smoke.spawn(x, y + 0.1, z, Math.cos(a) * r, 2 + rnd() * 2.5 * strength, Math.sin(a) * r, 0.5 + rnd() * 0.4, 0.06, 0.025, 0.7, amb.r * 0.8 + 0.3, amb.g * 0.85 + 0.3, amb.b * 0.95 + 0.3, 0.3, -9.8, 0); }
  };

  // ------------------------------------------------------------------------------------------------ per-frame update
  // f: { now, pos, quat, vel, speed, fwd (unit horizontal), grounded, contact[3], cp[3][3], cn[3][3], skid, skidRear, skidFront, drifting, driftAmt,
  //      throttle, rpm, boosting, braking, inWater, waterLevel, scrape, landed, handbrake, cam }
  function update(dt, f) {
    ambient(); lastNow = f.now;
    { const q = ctx.quality && ctx.quality.level; RK = q === "low" ? 0.45 : q === "medium" ? 0.75 : 1; }
    const cam = ctx.camera, rend = ctx.renderer;
    if (rend && cam) { const h = rend.domElement.height || 800; const sc = h / (2 * Math.tan((cam.fov * Math.PI) / 360)); smoke.mat.uniforms.uScale.value = glow.mat.uniforms.uScale.value = sc; }
    const fogd = ctx.scene.fog && ctx.scene.fog.density ? ctx.scene.fog.density : 0; glow.mat.uniforms.uFogK.value = fogd;
    const root = model.root; root.updateMatrixWorld();
    const A = model.anchors; ex.copy(A.exhaust).applyMatrix4(root.matrixWorld);
    for (let i = 0; i < 3; i++) wp[i].copy(A.wheels[i]).applyMatrix4(root.matrixWorld);
    fw.set(f.fwd.x, 0, f.fwd.z); rt.set(-fw.z, 0, fw.x);                      // horizontal forward / right (right = (-fz, 0, fx))
    const sp = f.speed, vx = f.vel.x, vz = f.vel.z, car = f.pos;

    // exhaust putt-putt: pulses locked to the engine
    const rate = f.parked ? 0 : (5 + 22 * f.rpm) * (0.7 + 0.5 * f.throttle) * RK; acc.exhaust += dt * rate;
    while (acc.exhaust >= 1) {
      acc.exhaust -= 1; const big = f.boosting ? 1.6 : 0.6 + 0.9 * Math.max(0, f.throttle), dark = f.boosting ? 0.1 : 0.55 + 0.25 * (1 - Math.max(0, f.throttle));
      const u = rnd(); smoke.spawn(P(pex.x, ex.x, u), P(pex.y, ex.y, u), P(pex.z, ex.z, u), -fw.x * (1.2 + rnd()) * big + vx * 0.3 + (rnd() - 0.5) * 0.4, 0.5 + rnd() * 0.5, -fw.z * (1.2 + rnd()) * big + vz * 0.3 + (rnd() - 0.5) * 0.4, 0.8 + rnd() * 0.9, 0.05 + 0.03 * big, 0.26 + 0.18 * big, 0.3 + 0.14 * big, amb.r * dark * 1.3, amb.g * dark * 1.3, amb.b * dark * 1.3, 0.8, 0.25, (rnd() - 0.5) * 1.5);
    }
    // boost flame + sparks at the pipe
    if (f.boosting) {
      acc.flame += dt * 230 * RK;
      while (acc.flame >= 1) {
        acc.flame -= 1; const t = rnd(), u = rnd();
        glow.spawn(P(pex.x, ex.x, u) + (rnd() - 0.5) * 0.04, P(pex.y, ex.y, u) + (rnd() - 0.5) * 0.04, P(pex.z, ex.z, u) + (rnd() - 0.5) * 0.04, -fw.x * (7 + rnd() * 5) + vx * 0.9, (rnd() - 0.5) * 0.7, -fw.z * (7 + rnd() * 5) + vz * 0.9, 0.12 + rnd() * 0.14, 0.2 + 0.1 * rnd(), 0.05, 0.95, 3.2 - 1.4 * t, 1.5 - 1.1 * t, 0.3 - 0.25 * t, 1.5, 0, 0);
      }
      glow.spawn(ex.x - fw.x * 0.05, ex.y, ex.z - fw.z * 0.05, vx, 0, vz, 0.06, 0.55 + 0.1 * rnd(), 0.4, 0.55, 2.2, 1.0, 0.25, 0, 0, 0);
    }
    // wheels: spray / mist / drift smoke / skid marks
    for (let i = 0; i < 3; i++) {
      const on = f.contact[i]; const cp = f.cp[i], cn = f.cn[i];
      if (on && sp > 2.5) {
        const rear = i > 0, depthSplash = f.inWater ? 2.2 : 1;
        acc.spray[i] += dt * Math.min(70, (sp - 2.5) * (rear ? 3.4 : 1.6) * depthSplash) * RK;
        while (acc.spray[i] >= 1) {
          acc.spray[i] -= 1; const side = (rnd() - 0.5) * 2, u = rnd();
          smoke.spawn(Pw(i, 0, cp[0], u) + rt.x * side * 0.12, Pw(i, 1, cp[1], u) + 0.05, Pw(i, 2, cp[2], u) + rt.z * side * 0.12, vx * (rear ? 0.25 : 0.12) + rt.x * side * 1.6, 1.2 + rnd() * (1.2 + sp * 0.12), vz * (rear ? 0.25 : 0.12) + rt.z * side * 1.6, 0.3 + rnd() * 0.4, 0.045 + rnd() * 0.03, 0.02, 0.7, amb.r * 0.9 + 0.22, amb.g * 0.95 + 0.24, amb.b * 1.0 + 0.27, 0.5, -9.8, 0);
        }
        if (rear && sp > 7) {
          acc.mist += dt * (sp - 5) * 0.5 * RK;
          while (acc.mist >= 1) { acc.mist -= 1; const u = rnd(); smoke.spawn(Pw(i, 0, cp[0], u), Pw(i, 1, cp[1], u) + 0.12, Pw(i, 2, cp[2], u), vx * 0.35 + (rnd() - 0.5) * 0.8, 0.5 + rnd() * 0.6, vz * 0.35 + (rnd() - 0.5) * 0.8, 0.8 + rnd() * 0.6, 0.18, 0.75 + rnd() * 0.4, 0.12, amb.r * 0.9 + 0.12, amb.g * 0.9 + 0.13, amb.b * 0.95 + 0.15, 1.2, 0.0, (rnd() - 0.5)); }
        }
      }
      if (i > 0 && on && f.skidRear > 0.18) {
        acc.drift[i - 1] += dt * 46 * f.skidRear * RK;
        while (acc.drift[i - 1] >= 1) { acc.drift[i - 1] -= 1; const u = rnd(); smoke.spawn(Pw(i, 0, cp[0], u) + (rnd() - 0.5) * 0.3, Pw(i, 1, cp[1], u) + 0.12, Pw(i, 2, cp[2], u) + (rnd() - 0.5) * 0.3, vx * 0.1 + (rnd() - 0.5) * 2.2, 0.5 + rnd() * 1.3, vz * 0.1 + (rnd() - 0.5) * 2.2, 1.1 + rnd() * 0.9, 0.3, 1.3 + rnd() * 0.9, 0.26 * f.skidRear + 0.05, amb.r * 1.1 + 0.05, amb.g * 1.1 + 0.05, amb.b * 1.1 + 0.05, 0.8, 0.18, (rnd() - 0.5) * 1.6); }
      }
      const sk = i === 0 ? f.skidFront : f.skidRear;
      if (on && sk > 0.28 && sp > 2) pushSkid(i, cp[0], cp[1], cp[2], cn[0], cn[1], cn[2], rt.x, rt.y, rt.z, clamp(sk * 1.2, 0.2, 1), f.now);
      else chain[i].has = false;
    }
    for (let i = 0; i < 3; i++) { const cp = f.cp[i]; if (f.contact[i]) { pcp[i][0] = cp[0]; pcp[i][1] = cp[1]; pcp[i][2] = cp[2]; pcpOk[i] = true; } else pcpOk[i] = false; }
    pex.copy(ex); havePrev = true;
    // speed streaks
    if (NS) {
      const want = ctx.calm ? 0 : f.boosting ? 85 : sp > 24 ? 20 : 0; acc.streak += dt * want * RK;
      while (acc.streak >= 1) {
        acc.streak -= 1; const i = stNext; stNext = (stNext + 1) % NS; const inv = 1 / Math.max(sp, 1);
        const a = rnd() * 6.283, r = 1.3 + rnd() * 2.4, ahead = 1 + rnd() * 9;
        st.x[i] = car.x + vx * inv * ahead + Math.cos(a) * r * rt.x * 1.3 + Math.sin(a) * 0.0; st.y[i] = car.y + 0.2 + rnd() * 2.2; st.z[i] = car.z + vz * inv * ahead + Math.cos(a) * r * rt.z * 1.3;
        st.dx[i] = vx * inv; st.dy[i] = 0; st.dz[i] = vz * inv; st.len[i] = (0.9 + rnd() * 1.6) * clamp(sp / 22, 0.8, 1.6); st.life[i] = 0.25 + rnd() * 0.2; st.age[i] = 0;
      }
      let any = false;
      for (let i = 0; i < NS; i++) {
        const v = i * 4;
        if (st.life[i] <= 0) { if (stA[v + 3] !== 0) { stA.fill(0, v, v + 4); any = true; } continue; }
        st.age[i] += dt; const t = st.age[i] / st.life[i]; if (t >= 1) { st.life[i] = 0; stA.fill(0, v, v + 4); any = true; continue; }
        const hx = st.x[i], hy = st.y[i], hz = st.z[i], tx = hx - st.dx[i] * st.len[i], ty = hy, tz = hz - st.dz[i] * st.len[i];
        tmp.set(hx - cam.position.x, hy - cam.position.y, hz - cam.position.z); const sx = st.dy[i] * tmp.z - st.dz[i] * tmp.y, sy = st.dz[i] * tmp.x - st.dx[i] * tmp.z, sz = st.dx[i] * tmp.y - st.dy[i] * tmp.x, sl = Math.hypot(sx, sy, sz) || 1, w = 0.018 / sl;
        const p = stPos; let o = v * 3;
        p[o++] = hx + sx * w; p[o++] = hy + sy * w; p[o++] = hz + sz * w; p[o++] = hx - sx * w; p[o++] = hy - sy * w; p[o++] = hz - sz * w;
        p[o++] = tx + sx * w * 0.2; p[o++] = ty + sy * w * 0.2; p[o++] = tz + sz * w * 0.2; p[o++] = tx - sx * w * 0.2; p[o++] = ty - sy * w * 0.2; p[o++] = tz - sz * w * 0.2;
        const a = Math.sin(Math.PI * t) * 0.55; stA[v] = stA[v + 1] = a; stA[v + 2] = stA[v + 3] = 0; any = true;
      }
      if (any) { streakGeo.attributes.position.needsUpdate = true; streakGeo.attributes.aA.needsUpdate = true; }
    }
    // water: foam + spray around the car
    if (f.inWater && sp > 1.5) {
      acc.water += dt * (10 + sp * 5) * RK;
      while (acc.water >= 1) {
        acc.water -= 1; const w = (rnd() * 3) | 0, p = wp[w], a = rnd() * 6.283, y = f.waterLevel + 0.03;
        smoke.spawn(p.x + Math.cos(a) * 0.3, y, p.z + Math.sin(a) * 0.3, vx * 0.2 + Math.cos(a) * 1.5, 1.5 + rnd() * (1.5 + sp * 0.15), vz * 0.2 + Math.sin(a) * 1.5, 0.45 + rnd() * 0.4, 0.07 + rnd() * 0.05, 0.03, 0.8, amb.r * 0.8 + 0.3, amb.g * 0.9 + 0.32, amb.b * 1.0 + 0.34, 0.3, -9.8, 0);
        if (rnd() < 0.3) smoke.spawn(p.x, y, p.z, vx * 0.15, 0.3, vz * 0.15, 1.1, 0.25, 0.9, 0.35, amb.r * 0.9 + 0.2, amb.g * 0.9 + 0.22, amb.b * 0.95 + 0.25, 1.2, 0, (rnd() - 0.5));
      }
    }
    // belly / body scrape sparks
    if (f.scrape > 0.05) { acc.spark += dt * 90 * f.scrape * RK; while (acc.spark >= 1) { acc.spark -= 1; sparks(car.x + (rnd() - 0.5) * 0.6, car.y - 0.38, car.z + (rnd() - 0.5) * 0.6, -fw.x * 0.5, 0.7, -fw.z * 0.5, 0.2); } }
    smoke.update(dt); glow.update(dt);
    if (SEG) { skid.mat.uniforms.uNow.value = f.now; if (sDirty) { const at = skid.geo.attributes; at.position.needsUpdate = at.aBirth.needsUpdate = at.aA.needsUpdate = true; sDirty = false; } }
  }

  return {
    update, sparks, splash, landing, pools: { smoke, glow },
    clear() { havePrev = false; pcpOk[0] = pcpOk[1] = pcpOk[2] = false; smoke.clear(); glow.clear(); chain[0].has = chain[1].has = chain[2].has = false; stA.fill(0); st.life.fill(0); if (SEG) { sB.fill(-1e4); skid.geo.attributes.aBirth.needsUpdate = true; } },
    dispose() {
      ctx.scene.remove(group); smoke.dispose(); glow.dispose(); for (const t of textures) t.dispose();
      if (skid.geo) { skid.geo.dispose(); skid.mat.dispose(); } if (streakGeo) { streakGeo.dispose(); streakMat.dispose(); }
    },
  };
}

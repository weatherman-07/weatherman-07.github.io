// Pooled visual effects for the interactions modules (owner: interactions agent).
//   fx.petals / shards / sparks / puff / ring / light       fire-and-forget bursts
// Everything is preallocated: glow + dust point sprites (CPU simulated, soft round, fog aware), instanced marigold petals,
// instanced debris shards that bounce on the real terrain height, instanced expanding ground rings.
import * as THREE from "three";
import { TAU } from "./interact-kit.js";

const R = Math.random;
const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _v2 = new THREE.Vector2(), _ax = new THREE.Vector3();

const PT_VERT = /* glsl */`
attribute vec3 aCol; attribute vec2 aSA;
uniform float uScale, uFog;
varying vec3 vCol; varying float vA;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float d = max(-mv.z, 0.05);
  gl_PointSize = clamp(aSA.x * uScale / d, 0.0, 180.0);
  float f = 1.0 - exp(-uFog * uFog * d * d);
  vCol = aCol; vA = aSA.y * (1.0 - 0.7 * f);
  gl_Position = projectionMatrix * mv;
}`;
const PT_FRAG = /* glsl */`
varying vec3 vCol; varying float vA;
void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0; float r2 = dot(c, c);
  if (r2 > 1.0 || vA < 0.004) discard;
  float s = exp(-r2 * 3.2) * (1.0 - r2);
  gl_FragColor = vec4(vCol, s * vA);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const RING_VERT = /* glsl */`
attribute vec4 aA; attribute vec4 aB; attribute vec3 aCol;
varying vec2 vUv; varying vec3 vCol; varying float vI; varying vec2 vRW; varying float vD;
uniform float uFog;
void main() {
  float age = aA.w, e = 1.0 - pow(1.0 - age, 2.2);
  float r = mix(aB.x, aB.y, e), w = aB.z * (1.0 - 0.5 * age), outer = r + w;
  vec3 wp = vec3(aA.x + position.x * outer, aA.y, aA.z + position.z * outer);
  vUv = position.xz; vCol = aCol; vRW = vec2(r / outer, w / outer);
  vI = aB.w * (1.0 - age) * (1.0 - age) * smoothstep(0.0, 0.06, age);
  vec4 mv = viewMatrix * vec4(wp, 1.0); vD = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const RING_FRAG = /* glsl */`
varying vec2 vUv; varying vec3 vCol; varying float vI; varying vec2 vRW; varying float vD;
uniform float uFog;
void main() {
  float d = length(vUv);
  float ring = smoothstep(vRW.x - vRW.y, vRW.x, d) * (1.0 - smoothstep(vRW.x, vRW.x + vRW.y * 0.6, d));
  float f = 1.0 - exp(-uFog * uFog * vD * vD);
  float k = ring * vI * (1.0 - 0.75 * f);
  if (k < 0.003) discard;
  gl_FragColor = vec4(vCol * k, 0.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function createFx(kit) {
  const { ctx, group, H, own, uni } = kit;
  const lvlK = kit.qf;
  const disposers = [];

  // ---------------------------------------------------------------- point-sprite particle systems (glow = additive, puff = alpha)
  function pointSystem(cap, additive, order) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(cap * 3), col = new Float32Array(cap * 3), sa = new Float32Array(cap * 2);
    const aP = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage), aC = new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage), aS = new THREE.BufferAttribute(sa, 2).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("position", aP); geo.setAttribute("aCol", aC); geo.setAttribute("aSA", aS);
    geo.setDrawRange(0, 0); geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 800 }, uFog: uni.uFog }, vertexShader: PT_VERT, fragmentShader: PT_FRAG, transparent: true, depthWrite: false, fog: false,
      blending: additive ? THREE.CustomBlending : THREE.NormalBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: additive ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
    });
    const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = order; pts.name = additive ? "fx-glow" : "fx-puff"; group.add(pts);
    pts.onBeforeRender = (renderer, scene, camera) => {
      const rt = renderer.getRenderTarget(), h = rt ? rt.height : renderer.getDrawingBufferSize(_v2).y;
      mat.uniforms.uScale.value = h / (2 * Math.tan((camera.fov || 60) * Math.PI / 360)); mat.uniformsNeedUpdate = true;
    };
    own(geo); own(mat);
    const x = new Float32Array(cap), y = new Float32Array(cap), z = new Float32Array(cap), vx = new Float32Array(cap), vy = new Float32Array(cap), vz = new Float32Array(cap);
    const life = new Float32Array(cap), max = new Float32Array(cap), s0 = new Float32Array(cap), s1 = new Float32Array(cap), a0 = new Float32Array(cap);
    const cr = new Float32Array(cap), cg = new Float32Array(cap), cb = new Float32Array(cap), grav = new Float32Array(cap), drag = new Float32Array(cap);
    let n = 0;
    return {
      pts,
      spawn(px, py, pz, ax, ay, az, lf, size0, size1, r, g, b, alpha, gv, dr) {
        if (n >= cap) return;
        const i = n++; x[i] = px; y[i] = py; z[i] = pz; vx[i] = ax; vy[i] = ay; vz[i] = az; life[i] = max[i] = lf; s0[i] = size0; s1[i] = size1;
        cr[i] = r; cg[i] = g; cb[i] = b; a0[i] = alpha; grav[i] = gv; drag[i] = dr;
      },
      update(dt) {
        for (let i = 0; i < n;) {
          life[i] -= dt;
          if (life[i] <= 0) {
            n--; if (i !== n) { x[i] = x[n]; y[i] = y[n]; z[i] = z[n]; vx[i] = vx[n]; vy[i] = vy[n]; vz[i] = vz[n]; life[i] = life[n]; max[i] = max[n]; s0[i] = s0[n]; s1[i] = s1[n]; a0[i] = a0[n]; cr[i] = cr[n]; cg[i] = cg[n]; cb[i] = cb[n]; grav[i] = grav[n]; drag[i] = drag[n]; }
            continue;
          }
          vy[i] -= grav[i] * dt; const k = Math.max(0, 1 - drag[i] * dt); vx[i] *= k; vy[i] *= k; vz[i] *= k;
          x[i] += vx[i] * dt; y[i] += vy[i] * dt; z[i] += vz[i] * dt; i++;
        }
        for (let i = 0; i < n; i++) {
          const u = 1 - life[i] / max[i], fade = Math.min(1, u * 14) * Math.pow(1 - u, 1.4);
          pos[i * 3] = x[i]; pos[i * 3 + 1] = y[i]; pos[i * 3 + 2] = z[i];
          col[i * 3] = cr[i]; col[i * 3 + 1] = cg[i]; col[i * 3 + 2] = cb[i];
          sa[i * 2] = s0[i] + (s1[i] - s0[i]) * u; sa[i * 2 + 1] = a0[i] * fade;
        }
        aP.needsUpdate = aC.needsUpdate = aS.needsUpdate = true; geo.setDrawRange(0, n);
      },
      get count() { return n; },
    };
  }
  const glow = pointSystem(Math.round(900 * Math.max(0.6, lvlK)), true, 9);
  const dust = pointSystem(360, false, 7);

  // ---------------------------------------------------------------- instanced marigold petals
  const PET_CAP = Math.round(260 * Math.max(0.6, lvlK));
  const petalGeo = (() => {
    const L = 0.15, w = 0.062, c = 0.018;
    const v = [0, 0, 0, -w, L * 0.42, c, 0, L * 0.5, -0.004, w, L * 0.42, c, 0, L, 0];
    const idx = [0, 1, 2, 0, 2, 3, 2, 1, 4, 2, 4, 3];
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setIndex(idx);
    const cols = [0.75, 0.32, 0.02, 1, 0.62, 0.1, 1, 0.78, 0.12, 1, 0.62, 0.1, 1, 0.9, 0.3];
    g.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3)); g.computeVertexNormals(); return own(g);
  })();
  const petalMat = own(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, color: new THREE.Color(1.45, 1.35, 1.2) }));
  const petalMesh = new THREE.InstancedMesh(petalGeo, petalMat, PET_CAP); petalMesh.count = 0; petalMesh.frustumCulled = false; petalMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); petalMesh.name = "fx-petals"; group.add(petalMesh);
  petalMesh.setColorAt(0, _c.set(0xffffff)); petalMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  const pt = { n: 0, x: new Float32Array(PET_CAP), y: new Float32Array(PET_CAP), z: new Float32Array(PET_CAP), vx: new Float32Array(PET_CAP), vy: new Float32Array(PET_CAP), vz: new Float32Array(PET_CAP),
    rx: new Float32Array(PET_CAP), ry: new Float32Array(PET_CAP), rz: new Float32Array(PET_CAP), wx: new Float32Array(PET_CAP), wy: new Float32Array(PET_CAP), wz: new Float32Array(PET_CAP),
    ph: new Float32Array(PET_CAP), age: new Float32Array(PET_CAP), life: new Float32Array(PET_CAP), sc: new Float32Array(PET_CAP), land: new Uint8Array(PET_CAP), col: new Float32Array(PET_CAP * 3) };
  const PET_COLS = [0xff8a1f, 0xffb000, 0xffc61a, 0xf26a0f, 0xffd60a, 0xff9d2e, 0xe8560c];
  const ROSE_COLS = [0xff3d7f, 0xff6fa0, 0xe01f63, 0xffd0dc, 0xffffff];
  const petalSpawn = (px, py, pz, ax, ay, az, hex, sc) => {
    if (pt.n >= PET_CAP) { // recycle the oldest landed petal
      let best = -1, ba = -1; for (let i = 0; i < pt.n; i++) if (pt.land[i] && pt.age[i] > ba) { ba = pt.age[i]; best = i; }
      if (best < 0) return; petalSwapRemove(best);
    }
    const i = pt.n++; pt.x[i] = px; pt.y[i] = py; pt.z[i] = pz; pt.vx[i] = ax; pt.vy[i] = ay; pt.vz[i] = az;
    pt.rx[i] = R() * TAU; pt.ry[i] = R() * TAU; pt.rz[i] = R() * TAU; pt.wx[i] = (R() - 0.5) * 9; pt.wy[i] = (R() - 0.5) * 6; pt.wz[i] = (R() - 0.5) * 9;
    pt.ph[i] = R() * TAU; pt.age[i] = 0; pt.life[i] = 5.5 + R() * 4; pt.sc[i] = sc * (0.8 + R() * 0.7); pt.land[i] = 0;
    _c.setHex(hex); pt.col[i * 3] = _c.r; pt.col[i * 3 + 1] = _c.g; pt.col[i * 3 + 2] = _c.b;
  };
  const petalSwapRemove = (i) => {
    const n = --pt.n; if (i === n) return;
    for (const k of ["x", "y", "z", "vx", "vy", "vz", "rx", "ry", "rz", "wx", "wy", "wz", "ph", "age", "life", "sc", "land"]) pt[k][i] = pt[k][n];
    pt.col[i * 3] = pt.col[n * 3]; pt.col[i * 3 + 1] = pt.col[n * 3 + 1]; pt.col[i * 3 + 2] = pt.col[n * 3 + 2];
  };
  const petalUpdate = (dt, t) => {
    for (let i = 0; i < pt.n;) {
      pt.age[i] += dt;
      if (pt.age[i] > pt.life[i]) { petalSwapRemove(i); continue; }
      if (!pt.land[i]) {
        // floaty fall: low terminal speed, sideways flutter, tumbling
        pt.vy[i] += (-3.2 - pt.vy[i] * 3.4 + 3.4 * 0) * dt; const dr = Math.max(0, 1 - 1.6 * dt); pt.vx[i] *= dr; pt.vz[i] *= dr;
        const fl = Math.sin(t * 3.1 + pt.ph[i]) * 0.9; pt.x[i] += (pt.vx[i] + fl * 0.35) * dt; pt.z[i] += (pt.vz[i] + Math.cos(t * 2.6 + pt.ph[i]) * 0.5 * 0.35) * dt; pt.y[i] += pt.vy[i] * dt;
        pt.rx[i] += pt.wx[i] * dt; pt.ry[i] += pt.wy[i] * dt; pt.rz[i] += pt.wz[i] * dt;
        const gy = H(pt.x[i], pt.z[i]) + 0.03;
        if (pt.y[i] <= gy) { pt.y[i] = gy; pt.land[i] = 1; pt.rx[i] = -Math.PI / 2 + (R() - 0.5) * 0.3; pt.rz[i] = (R() - 0.5) * 0.3; pt.age[i] = Math.max(pt.age[i], pt.life[i] - 3.2); }
      }
      i++;
    }
    for (let i = 0; i < pt.n; i++) {
      const left = pt.life[i] - pt.age[i], pop = Math.min(1, pt.age[i] * 7), sc = pt.sc[i] * pop * Math.min(1, left * 1.4);
      _e.set(pt.rx[i], pt.ry[i], pt.rz[i]); _q.setFromEuler(_e); _p.set(pt.x[i], pt.y[i], pt.z[i]); _s.set(sc, sc, sc);
      _m.compose(_p, _q, _s); petalMesh.setMatrixAt(i, _m);
      petalMesh.instanceColor.setXYZ(i, pt.col[i * 3], pt.col[i * 3 + 1], pt.col[i * 3 + 2]);
    }
    petalMesh.count = pt.n; petalMesh.instanceMatrix.needsUpdate = true; petalMesh.instanceColor.needsUpdate = true;
  };

  // ---------------------------------------------------------------- instanced debris shards (clay, wood, brick, stone)
  const SH_CAP = Math.round(220 * Math.max(0.6, lvlK));
  const shardGeo = own(new THREE.TetrahedronGeometry(1, 0));
  const shardMat = own(new THREE.MeshStandardMaterial({ roughness: 0.8, flatShading: true }));
  const shardMesh = new THREE.InstancedMesh(shardGeo, shardMat, SH_CAP); shardMesh.count = 0; shardMesh.frustumCulled = false; shardMesh.castShadow = true; shardMesh.receiveShadow = true;
  shardMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); shardMesh.name = "fx-shards"; group.add(shardMesh);
  shardMesh.setColorAt(0, _c.set(0xffffff)); shardMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  const sh = { n: 0, x: new Float32Array(SH_CAP), y: new Float32Array(SH_CAP), z: new Float32Array(SH_CAP), vx: new Float32Array(SH_CAP), vy: new Float32Array(SH_CAP), vz: new Float32Array(SH_CAP),
    q: Array.from({ length: SH_CAP }, () => new THREE.Quaternion()), ax: new Float32Array(SH_CAP), ay: new Float32Array(SH_CAP), az: new Float32Array(SH_CAP), w: new Float32Array(SH_CAP),
    sx: new Float32Array(SH_CAP), sy: new Float32Array(SH_CAP), sz: new Float32Array(SH_CAP), age: new Float32Array(SH_CAP), life: new Float32Array(SH_CAP), rest: new Uint8Array(SH_CAP), col: new Float32Array(SH_CAP * 3) };
  const shardSwapRemove = (i) => {
    const n = --sh.n; if (i === n) return;
    for (const k of ["x", "y", "z", "vx", "vy", "vz", "ax", "ay", "az", "w", "sx", "sy", "sz", "age", "life", "rest"]) sh[k][i] = sh[k][n];
    sh.q[i].copy(sh.q[n]); sh.col[i * 3] = sh.col[n * 3]; sh.col[i * 3 + 1] = sh.col[n * 3 + 1]; sh.col[i * 3 + 2] = sh.col[n * 3 + 2];
  };
  const shardUpdate = (dt) => {
    for (let i = 0; i < sh.n;) {
      sh.age[i] += dt;
      if (sh.age[i] > sh.life[i]) { shardSwapRemove(i); continue; }
      if (!sh.rest[i]) {
        sh.vy[i] -= 11 * dt; sh.vx[i] *= 1 - 0.12 * dt; sh.vz[i] *= 1 - 0.12 * dt;
        sh.x[i] += sh.vx[i] * dt; sh.y[i] += sh.vy[i] * dt; sh.z[i] += sh.vz[i] * dt;
        _ax.set(sh.ax[i], sh.ay[i], sh.az[i]); _q2.setFromAxisAngle(_ax, sh.w[i] * dt); sh.q[i].premultiply(_q2);
        const gy = H(sh.x[i], sh.z[i]) + sh.sy[i] * 0.5;
        if (sh.y[i] < gy) {
          sh.y[i] = gy;
          if (sh.vy[i] < -1.6) { sh.vy[i] *= -0.32; sh.vx[i] *= 0.72; sh.vz[i] *= 0.72; sh.w[i] *= 0.65; }
          else { sh.rest[i] = 1; sh.vx[i] = sh.vy[i] = sh.vz[i] = 0; }
        }
      }
      i++;
    }
    for (let i = 0; i < sh.n; i++) {
      const left = sh.life[i] - sh.age[i], k = Math.min(1, left * 1.6);
      _p.set(sh.x[i], sh.y[i], sh.z[i]); _s.set(sh.sx[i] * k, sh.sy[i] * k, sh.sz[i] * k);
      _m.compose(_p, sh.q[i], _s); shardMesh.setMatrixAt(i, _m); shardMesh.instanceColor.setXYZ(i, sh.col[i * 3], sh.col[i * 3 + 1], sh.col[i * 3 + 2]);
    }
    shardMesh.count = sh.n; shardMesh.instanceMatrix.needsUpdate = true; shardMesh.instanceColor.needsUpdate = true;
  };

  // ---------------------------------------------------------------- instanced ground rings
  const RING_CAP = 28;
  const ringGeo = (() => { const g = new THREE.PlaneGeometry(2, 2); g.rotateX(-Math.PI / 2); const a = new THREE.InstancedBufferAttribute(new Float32Array(RING_CAP * 4), 4).setUsage(THREE.DynamicDrawUsage), b = new THREE.InstancedBufferAttribute(new Float32Array(RING_CAP * 4), 4).setUsage(THREE.DynamicDrawUsage), c = new THREE.InstancedBufferAttribute(new Float32Array(RING_CAP * 3), 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute("aA", a); g.setAttribute("aB", b); g.setAttribute("aCol", c); g.instanceCount = 0; return own(g); })();
  const ringMat = own(new THREE.ShaderMaterial({ uniforms: { uFog: uni.uFog }, vertexShader: RING_VERT, fragmentShader: RING_FRAG, transparent: true, depthWrite: false, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  const ringMesh = new THREE.Mesh(ringGeo, ringMat); ringMesh.frustumCulled = false; ringMesh.renderOrder = 6; ringMesh.name = "fx-rings"; group.add(ringMesh);
  const rings = [];   // {x,y,z, t, life, r0,r1,w,i, c:[r,g,b]}
  const ringUpdate = (dt) => {
    const a = ringGeo.attributes.aA, b = ringGeo.attributes.aB, c = ringGeo.attributes.aCol;
    for (let i = rings.length - 1; i >= 0; i--) { rings[i].t += dt; if (rings[i].t >= rings[i].life) rings.splice(i, 1); }
    for (let i = 0; i < rings.length; i++) {
      const r = rings[i];
      a.setXYZW(i, r.x, r.y, r.z, r.t / r.life); b.setXYZW(i, r.r0, r.r1, r.w, r.i); c.setXYZ(i, r.c[0], r.c[1], r.c[2]);
    }
    a.needsUpdate = b.needsUpdate = c.needsUpdate = true; ringGeo.instanceCount = rings.length;
  };

  // ---------------------------------------------------------------- transient lamps (light surges)
  const surges = [];
  const surgeUpdate = (dt) => {
    for (let i = surges.length - 1; i >= 0; i--) {
      const s = surges[i]; s.t += dt; const u = s.t / s.life;
      if (u >= 1) { kit.unlamp(s.h); surges.splice(i, 1); continue; }
      try { s.h.setIntensity(s.i0 * Math.min(1, u * 8) * Math.pow(1 - u, 1.6)); } catch (e) { /* lamp gone */ }
    }
  };

  // ---------------------------------------------------------------- static flickering flames (diyas, lamp posts, shrines, lanterns)
  const FL_CAP = 520;
  const flameGeo = (() => {
    const g = new THREE.LatheGeometry([[0, 0], [0.42, 0.1], [0.62, 0.32], [0.5, 0.58], [0.24, 0.84], [0, 1]].map((p) => new THREE.Vector2(p[0], p[1])), 8);
    const p = g.attributes.position, cols = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i); let r, gg, b;
      if (y < 0.25) { const k = y / 0.25; r = 1.5 + 1.4 * k; gg = 1.4 + 0.5 * k; b = 2.0 - 1.5 * k; } else { const k = (y - 0.25) / 0.75; r = 2.9 + 0.3 * k; gg = 1.9 - 0.9 * k; b = 0.5 - 0.35 * k; }
      cols[i * 3] = r; cols[i * 3 + 1] = gg; cols[i * 3 + 2] = b;
    }
    g.setAttribute("color", new THREE.BufferAttribute(cols, 3)); return own(g);
  })();
  const flameMat = own(new THREE.MeshBasicMaterial({ vertexColors: true }));
  const flameMesh = new THREE.InstancedMesh(flameGeo, flameMat, FL_CAP); flameMesh.count = 0; flameMesh.frustumCulled = false; flameMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); flameMesh.name = "fx-flames"; group.add(flameMesh);
  const flames = [];
  const flameUpdate = (dt, t) => {
    flameMat.color.setScalar(0.3 + 0.7 * (ctx.clock ? ctx.clock.lampLevel : 1));   // a diya flame is still lit by day, just much less glaring
    const who = ctx.focus || (ctx.vehicle && ctx.vehicle.state), cp = who && who.position;
    for (let k = 0; k < flames.length; k++) {
      const f = flames[k];
      f.lvl += (f.on - f.lvl) * Math.min(1, dt * (f.on > f.lvl ? 5 : 3));
      if (cp && Math.abs(f.x - cp.x) + Math.abs(f.z - cp.z) > 150 && f.done) continue;
      const fl = 1 + 0.16 * Math.sin(t * 13 + f.ph * 9) + 0.1 * Math.sin(t * 23 + f.ph * 31) + 0.06 * Math.sin(t * 41 + f.ph * 5);
      const s = f.s * f.lvl * (f.lvl > 0.01 ? 1 : 0);
      _p.set(f.x, f.y, f.z); _e.set(0.07 * Math.sin(t * 8 + f.ph * 4), 0, 0.07 * Math.sin(t * 7.3 + f.ph * 2)); _q.setFromEuler(_e); _s.set(0.095 * s * (1.1 - 0.15 * fl), 0.24 * s * fl, 0.095 * s * (1.1 - 0.15 * fl));
      _m.compose(_p, _q, _s); flameMesh.setMatrixAt(f.i, _m); f.done = Math.abs(f.lvl - f.on) < 0.01;
    }
    if (flames.length) flameMesh.instanceMatrix.needsUpdate = true;
  };
  const rgb = (hex) => { _c.setHex(hex); return [_c.r, _c.g, _c.b]; };
  const fx = {
    // diya-style flames. add(x, y, z, scale, startOn) -> handle; set(handle, on)
    flames: {
      add(x, y, z, s = 1, on = true) {
        if (flames.length >= FL_CAP) return null;
        const f = { i: flames.length, x, y, z, s, on: on ? 1 : 0, lvl: on ? 1 : 0, ph: R() * TAU, done: false }; flames.push(f); flameMesh.count = flames.length; return f;
      },
      set(f, on) { if (f) { f.on = on ? 1 : 0; f.done = false; } },
      move(f, x, y, z) { if (f) { f.x = x; f.y = y; f.z = z; f.done = false; } },
    },
  };
  Object.assign(fx, {
    // marigold (default) or rose petals raining out of a point. o: {spread, up, speed, palette, scale}
    petals(x, y, z, n, o = {}) {
      n = Math.round(n * Math.max(0.5, lvlK)); const pal = o.palette === "rose" ? ROSE_COLS : PET_COLS, sp = o.spread == null ? 3.2 : o.spread, up = o.up == null ? 4.5 : o.up;
      for (let i = 0; i < n; i++) {
        const a = R() * TAU, r = Math.sqrt(R()) * sp;
        petalSpawn(x + Math.cos(a) * r * 0.2, y + R() * 0.4, z + Math.sin(a) * r * 0.2, Math.cos(a) * r * (0.6 + R() * 0.6), up * (0.55 + R() * 0.8), Math.sin(a) * r * (0.6 + R() * 0.6), pal[(R() * pal.length) | 0], o.scale || 1);
      }
    },
    // debris chunks. o: {colors:[hex], speed, up, size, vx,vy,vz (inherited velocity), life}
    shards(x, y, z, n, o = {}) {
      const cols = o.colors || [0xc4552b], sp = o.speed == null ? 3.2 : o.speed, up = o.up == null ? 3.4 : o.up, size = o.size || 0.12;
      for (let k = 0; k < n && sh.n < SH_CAP; k++) {
        const i = sh.n++, a = R() * TAU, s = sp * (0.35 + R() * 0.9);
        sh.x[i] = x + (R() - 0.5) * 0.3; sh.y[i] = y + R() * 0.3; sh.z[i] = z + (R() - 0.5) * 0.3;
        sh.vx[i] = Math.cos(a) * s + (o.vx || 0) * 0.5; sh.vy[i] = up * (0.4 + R() * 0.9) + (o.vy || 0) * 0.3; sh.vz[i] = Math.sin(a) * s + (o.vz || 0) * 0.5;
        sh.q[i].setFromEuler(_e.set(R() * TAU, R() * TAU, R() * TAU)); _ax.set(R() - 0.5, R() - 0.5, R() - 0.5).normalize(); sh.ax[i] = _ax.x; sh.ay[i] = _ax.y; sh.az[i] = _ax.z; sh.w[i] = 4 + R() * 12;
        const f = size * (0.6 + R() * 0.9); sh.sx[i] = f * (0.8 + R() * 0.7); sh.sy[i] = f * (0.25 + R() * 0.4); sh.sz[i] = f * (0.7 + R() * 0.6);
        sh.age[i] = 0; sh.life[i] = (o.life || 6.5) + R() * 3; sh.rest[i] = 0;
        _c.setHex(cols[(R() * cols.length) | 0]).multiplyScalar(0.75 + R() * 0.5); sh.col[i * 3] = _c.r; sh.col[i * 3 + 1] = _c.g; sh.col[i * 3 + 2] = _c.b;
      }
    },
    // additive glowing sparks / embers. o: {color, speed, size, life, gravity, up, spread, alpha, drag}
    sparks(x, y, z, n, o = {}) {
      n = Math.round(n * Math.max(0.5, lvlK)); const c = rgb(o.color == null ? 0xffc23a : o.color), sp = o.speed == null ? 3 : o.speed, up = o.up == null ? 2 : o.up;
      for (let i = 0; i < n; i++) {
        const a = R() * TAU, e = (R() - 0.35) * 1.6, s = sp * (0.3 + R() * 0.9);
        glow.spawn(x + (R() - 0.5) * (o.spread || 0.2), y + (R() - 0.5) * (o.spread || 0.2), z + (R() - 0.5) * (o.spread || 0.2), Math.cos(a) * Math.cos(e) * s, Math.sin(e) * s + up * R(), Math.sin(a) * Math.cos(e) * s,
          (o.life || 0.9) * (0.6 + R() * 0.8), (o.size || 0.22) * (0.7 + R() * 0.6), (o.size || 0.22) * 0.25, c[0] * (o.boost || 1.6), c[1] * (o.boost || 1.6), c[2] * (o.boost || 1.6), o.alpha == null ? 1 : o.alpha, o.gravity == null ? 6 : o.gravity, o.drag == null ? 1.2 : o.drag);
      }
    },
    // soft glow blob that stays put (flash/halo). o: {color,size,life,alpha}
    flash(x, y, z, o = {}) {
      const c = rgb(o.color == null ? 0xffd27a : o.color); glow.spawn(x, y, z, 0, 0, 0, o.life || 0.35, (o.size || 2.5) * 0.4, o.size || 2.5, c[0] * 1.4, c[1] * 1.4, c[2] * 1.4, o.alpha == null ? 0.85 : o.alpha, 0, 0);
    },
    // alpha-blended dust/smoke puffs. o: {color,size,life,rise,speed,alpha}
    puff(x, y, z, n, o = {}) {
      const c = rgb(o.color == null ? 0x8a8070 : o.color);
      for (let i = 0; i < n; i++) {
        const a = R() * TAU, s = (o.speed == null ? 1.1 : o.speed) * (0.3 + R());
        dust.spawn(x + (R() - 0.5) * 0.4, y + R() * 0.2, z + (R() - 0.5) * 0.4, Math.cos(a) * s, (o.rise == null ? 0.7 : o.rise) * (0.5 + R()), Math.sin(a) * s,
          (o.life || 1.1) * (0.7 + R() * 0.6), (o.size || 0.7) * 0.5, (o.size || 0.7) * (1.4 + R() * 0.8), c[0], c[1], c[2], o.alpha == null ? 0.42 : o.alpha, -0.4, 1.6);
      }
    },
    // expanding additive ring on the ground. o: {color, r0, r1, w, life, intensity}
    ring(x, y, z, o = {}) {
      if (rings.length >= RING_CAP) rings.shift();
      const c = rgb(o.color == null ? 0xffc23a : o.color);
      rings.push({ x, y: y + 0.1, z, t: 0, life: o.life || 1.1, r0: o.r0 == null ? 0.4 : o.r0, r1: o.r1 == null ? 5 : o.r1, w: o.w || 0.35, i: o.intensity == null ? 1.6 : o.intensity, c });
    },
    // temporary warm light that fades out (goes through the atmosphere lamp pool)
    light(x, y, z, o = {}) {
      if (surges.length >= 5) { const s = surges.shift(); kit.unlamp(s.h); }
      const h = kit.lamp({ position: new THREE.Vector3(x, y, z), color: o.color == null ? 0xffc060 : o.color, intensity: o.intensity || 3, distance: o.distance || 16, flicker: 0, glow: o.glow == null ? false : o.glow });
      if (h) surges.push({ h, t: 0, life: o.life || 1.6, i0: o.intensity || 3 });
    },
    update(dt, t) {
      glow.update(dt); dust.update(dt); petalUpdate(dt, t); shardUpdate(dt); ringUpdate(dt); surgeUpdate(dt); flameUpdate(dt, t);
    },
    dispose() {
      for (const s of surges) kit.unlamp(s.h); surges.length = 0;
      petalMesh.dispose(); shardMesh.dispose(); flameMesh.dispose();
      disposers.forEach((f) => f());
    },
  });
  return fx;
}

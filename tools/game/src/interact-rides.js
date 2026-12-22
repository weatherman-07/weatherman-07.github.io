// Things you drive over (owner: interactions agent): glowing lotus boost pads (-> vehicle.addBoost + `boost:pad`), wooden jump ramps and
// stone whoop humps with coin arcs, a spring launcher, a seesaw plank that tips under the car, and marigold-bead garlands that swing
// aside (verlet ropes pushed by the car).
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import * as LAYOUT from "./world-layout.js";
import { TAU, clamp, smooth, yawQ } from "./interact-kit.js";

const cA = new THREE.Color(), cB = new THREE.Color();
const PAD_VERT = /* glsl */`
varying vec2 vUv; varying float vD;
void main() { vUv = uv * 2.0 - 1.0; vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }`;
const PAD_FRAG = /* glsl */`
varying vec2 vUv; varying float vD;
uniform float uTime, uFlash, uFog, uCalm, uAsp;
void main() {
  vec2 p = vec2(vUv.x * uAsp, vUv.y);                       // x across (scaled to metres-ish), y along the travel direction
  vec2 q = abs(vec2(vUv.x, vUv.y)) - vec2(0.92, 0.94);
  float box = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
  float edge = 1.0 - smoothstep(0.0, 0.05, abs(box + 0.04));
  float inside = 1.0 - smoothstep(-0.02, 0.0, box);
  float sp = mix(1.0, 0.5, uCalm);
  float ph = fract(vUv.y * 1.4 - abs(vUv.x) * 0.5 - uTime * 1.4 * sp);
  float chev = smoothstep(0.0, 0.08, ph) * (1.0 - smoothstep(0.2, 0.3, ph));
  chev *= smoothstep(1.0, 0.55, abs(vUv.x));
  float lot = 0.5 + 0.5 * sin(uTime * 3.0 * sp + vUv.y * 4.0);
  vec3 c = vec3(1.0, 0.62, 0.08) * (chev * (1.1 + 0.6 * lot)) + vec3(1.0, 0.85, 0.3) * edge * 1.5;
  c *= inside * (1.0 + 1.6 * uFlash);
  c += vec3(0.5, 0.25, 0.02) * inside * 0.18;
  float f = 1.0 - exp(-uFog * uFog * vD * vD);
  float a = inside * 0.7 * (1.0 - 0.8 * f);
  gl_FragColor = vec4(c * (1.0 - 0.8 * f), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function createRides(kit, stats, collect) {
  const { ctx, H, rng, rand, pick, uni, mats } = kit, RAP = kit.RAPIER, CD = RAP.ColliderDesc, m4 = kit.mat4, world = ctx.world;
  const fx = () => kit.fx, vehicle = () => ctx.vehicle;
  const pads = [], seesaws = [], launchers = [], garlands = [], ramps = [];
  let nowT = 0;
  const car = () => ctx.vehicle.state;

  const roadSpot = kit.roadSpot;
  // conforming grid mesh over a rectangle (world space), for decals that follow the terrain
  const gridMesh = (cx, cz, yaw, hw, hl, nu, nv, lift) => {
    const pos = [], uv = [], idx = [], c = Math.cos(yaw), s = Math.sin(yaw);
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, lx = (u * 2 - 1) * hw, lz = -(v * 2 - 1) * hl;     // v along travel (-z)
      const x = cx + lx * c + lz * s, z = cz - lx * s + lz * c; pos.push(x, H(x, z) + lift, z); uv.push(u, v);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, d = a + nu + 1, e = d + 1; idx.push(a, b, d, b, e, d); }
    const g = kit.own(new THREE.BufferGeometry()); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
  };

  // ------------------------------------------------------------------ boost pads
  const buildPad = (sp, w, len) => {
    const g = gridMesh(sp.x, sp.z, sp.yaw, w / 2, len / 2, 4, 10, 0.09);
    const u = { uTime: uni.uTime, uFog: uni.uFog, uCalm: uni.uCalm, uFlash: { value: 0 }, uAsp: { value: w / len } };
    const m = kit.own(new THREE.ShaderMaterial({ uniforms: u, vertexShader: PAD_VERT, fragmentShader: PAD_FRAG, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 3; mesh.name = "boost-pad"; kit.group.add(mesh);
    // two little lotus lamps on stone posts flank the pad
    const parts = [], fl = [];
    for (const sg of [-1, 1]) {
      const lx = sg * (w / 2 + 0.55), px = sp.x + lx * Math.cos(sp.yaw), pz = sp.z - lx * Math.sin(sp.yaw), y = H(px, pz);
      parts.push({ g: new THREE.CylinderGeometry(0.16, 0.22, 0.9, 8), c: 0x8a8270, m: m4(px, y + 0.45, pz) }, { g: new THREE.SphereGeometry(0.2, 8, 6), c: 0xff8a1f, m: m4(px, y + 1.0, pz) });
      fl.push(fx().flames.add(px, y + 1.02, pz, 1.4));
      kit.lamp({ position: new THREE.Vector3(px, y + 1.1, pz), color: 0xffa030, intensity: 0.8, distance: 7, flicker: 0.4, glow: 0.7 });
    }
    kit.deco.add("stone", parts, sp.x, sp.z);
    pads.push({ x: sp.x, z: sp.z, y: H(sp.x, sp.z), yaw: sp.yaw, hw: w / 2, hl: len / 2, u, cool: 0, flash: 0, c: Math.cos(sp.yaw), s: Math.sin(sp.yaw) });
    kit.claim(sp.x, sp.z, len / 2 + 1);
  };
  const nPads = Math.round(8 * (kit.lvl === "low" ? 0.7 : 1));
  for (let k = 0, tries = 0; k < nPads && tries < 60; tries++) {
    const sp = roadSpot({ r: 4, runway: 0, minW: 6 }); if (!sp) continue;
    if (pads.some((p) => Math.hypot(p.x - sp.x, p.z - sp.z) < 38)) continue;
    buildPad(sp, Math.min(4.4, sp.w * 0.6), 6.2); k++;
    for (let j = 1; j <= 4; j++) collect.ground("coin", sp.x + sp.tx * (4.5 + j * 2.3), sp.z + sp.tz * (4.5 + j * 2.3));
  }
  const triggerPad = (pd) => {
    const v = vehicle(), st = v.state;
    pd.cool = 1.1; pd.flash = 1;
    try { v.addBoost(0.4); } catch (e) { /* vehicle without boost */ }
    const f = fx(); f.ring(pd.x, pd.y, pd.z, { color: 0xffb020, r0: 0.5, r1: 6.5, w: 0.5, life: 0.9, intensity: 2.0 });
    f.sparks(st.position.x, st.position.y - 0.3, st.position.z, 22, { color: 0xffc030, speed: 4.5, up: 1.5, size: 0.24, life: 0.8, gravity: 2 });
    ctx.events.emit("boost:pad", { x: pd.x, y: pd.y, z: pd.z });
  };

  // ------------------------------------------------------------------ wooden ramps
  const woodCol = (a, b) => (x, y, z) => { cA.setHex(a).lerp(cB.setHex(b), 0.5 + 0.5 * Math.sin(x * 23 + z * 31)); return cA; };
  const buildRamp = (sp, W, L, Hh) => {
    const th = sp.yaw, ang = Math.atan(Hh / L), sl = Math.hypot(L, Hh), parts = [], base = H(sp.x, sp.z);
    // local frame: forward = -Z, ground at z=+L/2, lip at z=-L/2 at height Hh (frame origin at ground level under the middle)
    const N = 16, step = sl / N;
    for (let k = 0; k < N; k++) {
      const t = (k + 0.5) / N, z = L / 2 - t * L, y = t * Hh - 0.07;
      parts.push({ g: new THREE.BoxGeometry(W, 0.14, step * 0.95), c: woodCol(k % 2 ? 0xb4813f : 0xa6742f, 0x8a5a24), m: m4(0, y, z, ang, 0, 0) });
    }
    for (const sg of [-1, 1]) {   // side beams (hazard stripes) + posts
      const bx = sg * (W / 2 + 0.12);
      parts.push({ g: new THREE.BoxGeometry(0.22, 0.34, sl), c: (x, y, z) => (Math.floor((z + y * 3) * 2.2) & 1 ? 0xffd60a : 0x16130c), m: m4(bx, Hh / 2 - 0.05, 0, ang, 0, 0) });
      for (const t of [0.15, 0.5, 0.85]) { const z = L / 2 - t * L, hgt = t * Hh; parts.push({ g: new THREE.BoxGeometry(0.2, hgt + 0.9, 0.2), c: 0x5a3a1c, m: m4(bx, hgt / 2 - 0.45, z) }); }
    }
    parts.push({ g: new THREE.BoxGeometry(W + 0.5, 0.5, 0.5), c: 0x5a3a1c, m: m4(0, Hh * 0.5 - 0.5, -L / 2 + 0.15) });   // under-lip beam
    const M = new THREE.Matrix4().makeTranslation(sp.x, base, sp.z).multiply(new THREE.Matrix4().makeRotationY(th));
    kit.deco.add("wood", parts.map((p) => ({ g: p.g, c: p.c, m: M.clone().multiply(p.m) })), sp.x, sp.z);
    const pts = new Float32Array([-W / 2, -1.2, L / 2, W / 2, -1.2, L / 2, -W / 2, 0.02, L / 2, W / 2, 0.02, L / 2, -W / 2, Hh, -L / 2, W / 2, Hh, -L / 2, -W / 2, -1.2, -L / 2, W / 2, -1.2, -L / 2]);
    const d = CD.convexHull(pts); if (d) kit.addStatic(d.setTranslation(sp.x, base, sp.z).setRotation(yawQ(th)).setFriction(0.8), "wood");
    // coin arc over the jump (landing about 11 m beyond the lip at ~17 m/s)
    const lipx = sp.x + sp.tx * (L / 2), lipz = sp.z + sp.tz * (L / 2);
    collect.arc("coin", lipx, base + Hh, lipz, sp.tx, sp.tz, 15, 5.2, 14.2, 7, 0.8);
    ramps.push({ kind: "ramp", x: sp.x, z: sp.z, yaw: th }); kit.claim(sp.x, sp.z, L / 2 + 1.5); kit.claim(sp.x + sp.tx * (L / 2 + 9), sp.z + sp.tz * (L / 2 + 9), 5);
  };
  // stone whoop-hump: a smooth cos bump (trimesh) merging into the terrain
  const buildHump = (sp, W, L, Hh) => {
    const nx = 12, nz = 28, th = sp.yaw, c = Math.cos(th), s = Math.sin(th), pos = [], idx = [];
    const bump = (u, v) => { const a = 0.5 - 0.5 * Math.cos(TAU * v), b = Math.pow(Math.sin(Math.PI * clamp((u + 1) / 2, 0, 1)), 0.6); return Hh * a * b; };
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const u = (i / nx) * 2 - 1, v = j / nz, lx = u * W / 2, lz = -(v * 2 - 1) * L / 2, x = sp.x + lx * c + lz * s, z = sp.z - lx * s + lz * c;
      pos.push(x, H(x, z) + 0.02 + bump(u, v), z);
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, d = a + nx + 1, e = d + 1; idx.push(a, b, d, b, e, d); }
    const verts = new Float32Array(pos), g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(verts, 3)); g.setIndex(idx); g.computeVertexNormals();
    kit.addStatic(CD.trimesh(verts, new Uint32Array(idx)).setFriction(0.9), "stone");
    const col = kit.merged([{ g, c: (x, y, z) => { const n = Math.sin(x * 2.1) * Math.sin(z * 1.9); cA.setHex(0x8f8978).multiplyScalar(0.8 + 0.3 * Math.abs(n)); if (((Math.floor(x * 1.1) + Math.floor(z * 1.1)) & 1)) cA.multiplyScalar(0.9); return cA; } }]);
    const mesh = new THREE.Mesh(col, mats.stone); mesh.castShadow = true; mesh.receiveShadow = true; kit.group.add(mesh);
    collect.arc("coin", sp.x + sp.tx * (L * 0.1), H(sp.x, sp.z) + Hh, sp.z + sp.tz * (L * 0.1), sp.tx, sp.tz, 16, 3.6, 14.2, 6, 0.5);
    ramps.push({ kind: "hump", x: sp.x, z: sp.z, yaw: th }); kit.claim(sp.x, sp.z, L / 2 + 1); kit.claim(sp.x + sp.tx * (L / 2 + 6), sp.z + sp.tz * (L / 2 + 6), 4);
  };
  for (let k = 0, tries = 0; k < 2 && tries < 30; tries++) { const sp = roadSpot({ r: 6, runway: 20, minW: 6 }); if (sp) { buildRamp(sp, 4.4, 8.6, 2.0); k++; } }
  for (let k = 0, tries = 0; k < 2 && tries < 30; tries++) { const sp = roadSpot({ r: 7, runway: 16, minW: 6 }); if (sp) { buildHump(sp, 6.0, 13, 1.25); k++; } }
  // coin arcs over the world's own ramps (layout data), if it has them
  try {
    for (const r of LAYOUT.RAMPS || []) { const tx = -Math.sin(r.yaw), tz = -Math.cos(r.yaw); collect.arc("coin", r.x + tx * r.len * 0.5, H(r.x, r.z) + r.rise, r.z + tz * r.len * 0.5, tx, tz, 15, 5.4, 14.2, 7, 0.82); }
  } catch (e) { /* no layout ramps */ }

  // ------------------------------------------------------------------ launcher (spring plate)
  const buildLauncher = (sp) => {
    const r = 2.1, y = H(sp.x, sp.z), parts = [], plate = [], top = kit.footprint(sp.x, sp.z, r).max + 0.12;
    parts.push({ g: new THREE.CylinderGeometry(r + 0.35, r + 0.55, top - y + 0.6, 24), c: kit.stoneCol(3.3), m: m4(sp.x, (top + y - 0.6) / 2 - 0.0, sp.z) });
    // ring of petals around the rim
    for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU; parts.push({ g: new THREE.ConeGeometry(0.22, 0.7, 6), c: k % 2 ? 0xff8a1f : 0xffd60a, m: m4(sp.x + Math.cos(a) * (r + 0.1), top + 0.2, sp.z + Math.sin(a) * (r + 0.1), Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5) }); }
    kit.deco.add("stone", parts.slice(0, 1), sp.x, sp.z); kit.deco.add("paint", parts.slice(1), sp.x, sp.z);
    kit.addStatic(CD.cylinder((top - y + 0.6) / 2, r + 0.4).setTranslation(sp.x, (top + y - 0.6) / 2, sp.z).setFriction(0.9), "stone");
    // the plate pops up when triggered
    const pg = kit.merged([{ g: new THREE.CylinderGeometry(r - 0.1, r - 0.1, 0.16, 28), c: (px, py, pz) => (Math.hypot(px, pz) > r - 0.45 ? 0xffd60a : 0xdca942) }, { g: new THREE.TorusGeometry(r - 0.7, 0.07, 6, 24).rotateX(Math.PI / 2), c: 0x7a4a14, m: m4(0, 0.1, 0) },
      { g: new THREE.ConeGeometry(0.55, 1.0, 3).rotateX(-Math.PI / 2), c: 0xc2271a, m: m4(0, 0.1, 0, 0, 0, 0) }]);
    const mesh = new THREE.Mesh(pg, mats.brass); mesh.position.set(sp.x, top + 0.04, sp.z); mesh.rotation.y = sp.yaw; mesh.castShadow = true; kit.group.add(mesh);
    const lp = kit.lamp({ position: new THREE.Vector3(sp.x, top + 1.6, sp.z), color: 0xffc030, intensity: 1.2, distance: 9, flicker: 0.3, glow: 0.9 }); void lp;
    launchers.push({ x: sp.x, z: sp.z, y: top, r, mesh, t: 9, cool: 0, base: top + 0.04 });
    // a sky trail of marigolds in the aiming direction (approximately where a 12 m/s launch lands)
    collect.arc("marigold", sp.x, top + 0.6, sp.z, sp.tx, sp.tz, 14, 9, 14.2, 7, 1.15);
    kit.claim(sp.x, sp.z, r + 2); kit.claim(sp.x + sp.tx * 14, sp.z + sp.tz * 14, 7);
  };
  { const sp = roadSpot({ r: 3.5, runway: 30, minW: 6 }); if (sp) buildLauncher(sp); }
  const triggerLauncher = (L) => {
    const v = vehicle(), st = v.state; L.t = 0; L.cool = 1.6;
    const f = st.forward, sp = Math.max(4, st.speedMs);
    try { v.impulse({ x: f.x * Math.min(6, sp * 0.4), y: 10.5, z: f.z * Math.min(6, sp * 0.4) }); v.addBoost(0.15); } catch (e) { /* ignore */ }
    const fxs = fx(); fxs.ring(L.x, L.y, L.z, { color: 0xffd23a, r0: 0.6, r1: 7, w: 0.6, life: 1.0, intensity: 2.2 }); fxs.sparks(L.x, L.y + 0.4, L.z, 40, { color: 0xffd23a, speed: 6, up: 6, size: 0.3, life: 1.2, gravity: 5 });
    fxs.petals(L.x, L.y + 0.6, L.z, 40, { spread: 2.5, up: 7 });
    ctx.events.emit("boost:pad", { x: L.x, y: L.y, z: L.z, launch: true });
  };

  // ------------------------------------------------------------------ seesaw
  const buildSeesaw = (sp) => {
    const Lp = 7.2, Wp = 3.2, th = sp.yaw, fp = kit.footprint(sp.x, sp.z, 3.6), py = fp.max + 0.95;
    const parts = [];
    for (let k = 0; k < 14; k++) parts.push({ g: new THREE.BoxGeometry(Wp, 0.2, Lp / 14 * 0.93), c: woodCol(k % 2 ? 0xc89448 : 0xb98238, 0x8a5a24), m: m4(0, 0, -Lp / 2 + (k + 0.5) * Lp / 14) });
    for (const sg of [-1, 1]) parts.push({ g: new THREE.BoxGeometry(0.2, 0.3, Lp), c: (x, y, z) => (Math.floor(z * 1.6) & 1 ? 0xffd60a : 0x16130c), m: m4(sg * (Wp / 2 + 0.05), 0.12, 0) });
    parts.push({ g: new THREE.CylinderGeometry(0.2, 0.2, Wp + 0.4, 10).rotateZ(Math.PI / 2), c: 0x2b2b2b, m: m4(0, -0.2, 0) });
    const geom = kit.merged(parts), mesh = new THREE.Mesh(geom, mats.wood); mesh.castShadow = true; mesh.receiveShadow = true; kit.group.add(mesh);
    const body = kit.kinBody(sp.x, py, sp.z, yawQ(th));
    kit.addCollider(CD.cuboid(Wp / 2 + 0.15, 0.12, Lp / 2), body, "wood", { friction: 0.9 });
    // fulcrum block under the middle (decor + collider, below the plank)
    const fy = fp.min - 0.3;
    kit.deco.add("stone", [{ g: new THREE.BoxGeometry(Wp * 0.55, py - 0.3 - fy, 0.9), c: kit.stoneCol(9.1), m: new THREE.Matrix4().makeTranslation(sp.x, (py - 0.3 + fy) / 2, sp.z).multiply(new THREE.Matrix4().makeRotationY(th)) }], sp.x, sp.z);
    kit.addStatic(CD.cuboid(Wp * 0.275, (py - 0.3 - fy) / 2, 0.45).setTranslation(sp.x, (py - 0.3 + fy) / 2, sp.z).setRotation(yawQ(th)), "stone");
    seesaws.push({ x: sp.x, z: sp.z, y: py, th, L: Lp, W: Wp, body, mesh, ang: -0.18, w: 0, max: 0.21, ax: sp.tx, az: sp.tz, last: 0, dustT: 0 });
    mesh.position.set(sp.x, py, sp.z); mesh.rotation.set(0, th, 0, "YXZ"); mesh.rotation.x = -0.18;
    kit.claim(sp.x, sp.z, Lp / 2 + 1.5);
  };
  { const sp = roadSpot({ r: 4.2, runway: 6, minW: 6, slope: 0.18 }); if (sp) buildSeesaw(sp); }
  const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _e = new THREE.Euler();
  const seesawStep = (S, dt) => {
    const st = car(), dx = st.position.x - S.x, dz = st.position.z - S.z, along = dx * S.ax + dz * S.az, across = dx * -S.az + dz * S.ax;
    const onIt = Math.abs(along) < S.L / 2 + 0.3 && Math.abs(across) < S.W / 2 + 0.1 && st.position.y > S.y - 0.4 && st.position.y < S.y + 2.0;
    let target = S.ang > 0 ? S.max : -S.max;
    if (onIt) target = -clamp(along * 0.7, -1, 1) * S.max;
    // spring-damper toward the target tilt
    S.w += (46 * (target - S.ang) - 8.5 * S.w) * dt; S.ang += S.w * dt;
    if (Math.abs(S.ang) > S.max) { const hit = Math.abs(S.w) > 0.5; S.ang = Math.sign(S.ang) * S.max; if (hit && nowT - S.last > 0.4) { S.last = nowT; const ex = S.x + S.ax * Math.sign(S.ang) * -S.L / 2, ez = S.z + S.az * Math.sign(S.ang) * -S.L / 2; fx().puff(ex, S.y - 0.6, ez, 4, { color: 0x9a9080, size: 0.9, life: 0.8, alpha: 0.3 }); } S.w *= -0.25; }
    _e.set(S.ang, S.th, 0, "YXZ"); _qa.setFromEuler(_e);
    S.body.setNextKinematicRotation({ x: _qa.x, y: _qa.y, z: _qa.z, w: _qa.w }); S.mesh.quaternion.copy(_qa);
  };

  // ------------------------------------------------------------------ garlands (verlet ropes of marigold beads)
  const GN = 24, beadGeo = kit.own(new THREE.SphereGeometry(0.1, 6, 4)), beadMat = kit.own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, emissive: 0x3a1a00, emissiveIntensity: 0.9 }));
  beadGeo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(beadGeo.attributes.position.count * 3).fill(1), 3));
  const nGar = 3, beads = new THREE.InstancedMesh(beadGeo, beadMat, nGar * GN); beads.frustumCulled = false; beads.castShadow = true; beads.instanceMatrix.setUsage(THREE.DynamicDrawUsage); beads.name = "garlands"; kit.group.add(beads);
  const buildGarland = (sp, gi) => {
    const half = 3.5, hgt = 2.5, fx0 = -sp.tz, fz0 = sp.tx;   // across the road
    const ax = sp.x - fx0 * half, az = sp.z - fz0 * half, bx = sp.x + fx0 * half, bz = sp.z + fz0 * half, ay = H(ax, az) + hgt, by = H(bx, bz) + hgt;
    const dist = Math.hypot(bx - ax, by - ay, bz - az), len = dist * 1.1, seg = len / (GN - 1);
    const p = new Float32Array(GN * 3), o = new Float32Array(GN * 3);
    for (let k = 0; k < GN; k++) { const u = k / (GN - 1); p[k * 3] = ax + (bx - ax) * u; p[k * 3 + 1] = ay + (by - ay) * u - Math.sin(u * Math.PI) * 0.9; p[k * 3 + 2] = az + (bz - az) * u; o[k * 3] = p[k * 3]; o[k * 3 + 1] = p[k * 3 + 1]; o[k * 3 + 2] = p[k * 3 + 2]; }
    for (let k = 0; k < GN; k++) { cA.setHex(k % 5 === 4 ? 0xc2271a : k % 2 ? 0xff8a1f : 0xffc61a); beads.setColorAt(gi * GN + k, cA); }
    const posts = [];
    for (const [px, pz, py] of [[ax, az, ay], [bx, bz, by]]) { const gy = H(px, pz); posts.push({ g: new THREE.CylinderGeometry(0.1, 0.14, py - gy + 0.4, 8), c: 0x6a4424, m: m4(px, (py + gy) / 2 - 0.0, pz) }, { g: new THREE.SphereGeometry(0.2, 8, 6), c: 0xffd60a, m: m4(px, py + 0.25, pz) }); kit.addStatic(CD.cylinder((py - gy) / 2, 0.16).setTranslation(px, (py + gy) / 2, pz), "wood"); }
    kit.deco.add("wood", posts.filter((_, i) => i % 2 === 0), sp.x, sp.z); kit.deco.add("paint", posts.filter((_, i) => i % 2 === 1), sp.x, sp.z);
    garlands.push({ gi, p, o, seg, ax, ay, az, bx, by, bz, x: sp.x, z: sp.z });
    kit.claim(sp.x, sp.z, half + 1);
  };
  for (let k = 0, tries = 0; k < nGar && tries < 40; tries++) { const sp = roadSpot({ r: 4.5, runway: 0, minW: 6, minSeg: 12 }); if (sp && !garlands.some((g) => Math.hypot(g.x - sp.x, g.z - sp.z) < 25)) { buildGarland(sp, k); k++; } }
  const _m = new THREE.Matrix4(), _s = new THREE.Vector3(1, 1, 1), _pp = new THREE.Vector3(), _qi = new THREE.Quaternion();
  const garlandStep = (g, dt) => {
    const st = car(), f = st.forward, cx = st.position.x, cy = st.position.y, cz = st.position.z;
    const near = Math.hypot(cx - g.x, cz - g.z) < 12;
    const p = g.p, o = g.o, d2 = dt * dt;
    if (near || g.moving) {
      let maxV = 0;
      for (let k = 1; k < GN - 1; k++) {
        const i = k * 3, vx = (p[i] - o[i]) * 0.985, vy = (p[i + 1] - o[i + 1]) * 0.985, vz = (p[i + 2] - o[i + 2]) * 0.985;
        o[i] = p[i]; o[i + 1] = p[i + 1]; o[i + 2] = p[i + 2]; p[i] += vx; p[i + 1] += vy - 9 * d2; p[i + 2] += vz;
        if (Math.abs(vx) + Math.abs(vy) + Math.abs(vz) > maxV) maxV = Math.abs(vx) + Math.abs(vy) + Math.abs(vz);
      }
      for (let it = 0; it < 4; it++) {
        for (let k = 0; k < GN - 1; k++) {
          const a = k * 3, b = a + 3, dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2], dl = Math.hypot(dx, dy, dz) || 1e-4, diff = (dl - g.seg) / dl * 0.5;
          const wa = k === 0 ? 0 : 1, wb = k === GN - 2 ? 0 : 1, sum = wa + wb || 1;
          p[a] += dx * diff * 2 * wa / sum; p[a + 1] += dy * diff * 2 * wa / sum; p[a + 2] += dz * diff * 2 * wa / sum; p[b] -= dx * diff * 2 * wb / sum; p[b + 1] -= dy * diff * 2 * wb / sum; p[b + 2] -= dz * diff * 2 * wb / sum;
        }
        p[0] = g.ax; p[1] = g.ay; p[2] = g.az; p[(GN - 1) * 3] = g.bx; p[(GN - 1) * 3 + 1] = g.by; p[(GN - 1) * 3 + 2] = g.bz;
        // car body = three spheres along its axis
        if (near) for (const off of [-0.95, 0, 0.95]) {
          const sx = cx + f.x * off, sz = cz + f.z * off, sy = cy + 0.15, rad = off === 0 ? 1.0 : 0.82;
          for (let k = 1; k < GN - 1; k++) { const i = k * 3, dx = p[i] - sx, dy = p[i + 1] - sy, dz = p[i + 2] - sz, dl = Math.hypot(dx, dy, dz); if (dl < rad && dl > 1e-4) { const push = (rad - dl) / dl; p[i] += dx * push; p[i + 1] += dy * push; p[i + 2] += dz * push; } }
        }
      }
      g.moving = maxV > 0.002 || near;
    }
    for (let k = 0; k < GN; k++) { _pp.set(p[k * 3], p[k * 3 + 1], p[k * 3 + 2]); _m.compose(_pp, _qi, _s); beads.setMatrixAt(g.gi * GN + k, _m); }
  };
  garlands.forEach((g) => garlandStep(g, 0.016));
  if (beads.instanceColor) beads.instanceColor.needsUpdate = true;
  beads.count = garlands.length * GN;

  // ------------------------------------------------------------------ per frame
  return {
    pads, seesaws, launchers, garlands, ramps,
    update(dt, t) {
      nowT = t; const st = car(), cx = st.position.x, cz = st.position.z;
      for (const pd of pads) {
        pd.cool = Math.max(0, pd.cool - dt); pd.flash = Math.max(0, pd.flash - dt * 1.6); pd.u.uFlash.value = pd.flash;
        if (pd.cool > 0) continue; const dx = cx - pd.x, dz = cz - pd.z, lx = dx * pd.c - dz * pd.s, lz = dx * pd.s + dz * pd.c;
        if (Math.abs(lx) < pd.hw && Math.abs(lz) < pd.hl && st.position.y - pd.y < 2.2 && st.speedMs > 1.5) triggerPad(pd);
      }
      for (const L of launchers) {
        L.cool = Math.max(0, L.cool - dt); L.t += dt; const e = L.t < 0.12 ? L.t / 0.12 : Math.max(0, 1 - (L.t - 0.12) / 0.5); L.mesh.position.y = L.base + 0.75 * e * (L.t < 0.12 ? 1 : e);
        if (L.cool <= 0 && Math.hypot(cx - L.x, cz - L.z) < L.r - 0.2 && st.position.y - L.y < 1.6 && st.speedMs > 1.2) triggerLauncher(L);
      }
      for (const S of seesaws) { if (Math.abs(cx - S.x) < 40 && Math.abs(cz - S.z) < 40) seesawStep(S, Math.min(dt, 0.05)); }
      for (const g of garlands) if (Math.abs(cx - g.x) < 40 && Math.abs(cz - g.z) < 40) garlandStep(g, Math.min(dt, 0.033));
      if (garlands.length) beads.instanceMatrix.needsUpdate = true;
    },
    dispose() {},
  };
}

// Lightning: strike scheduler, flash envelope with double flicker, real branching bolt geometry in the distance (camera-facing
// ribbons built from midpoint displacement, additive HDR so it blooms) and the numbers the rest of the atmosphere reacts to
// (flash level, direction toward the bolt). Respects calm: no bolt, one slow soft swell, low intensity.
import * as THREE from "three";

const BOLT_VERT = /* glsl */`
attribute vec3 aB; attribute vec2 aCorner; attribute vec2 aW;
uniform float uLevel, uPx, uFogD;
varying vec2 vUv; varying float vI;
void main() {
  vec3 a = (viewMatrix * vec4(position, 1.0)).xyz, b = (viewMatrix * vec4(aB, 1.0)).xyz;
  vec3 m = 0.5 * (a + b);
  float dist = max(-m.z, 1.0);
  vec3 side = cross(b - a, m);
  float sl = length(side); side = sl > 1e-5 ? side / sl : vec3(1.0, 0.0, 0.0);
  float w = max(aW.x * dist * 0.0011, dist * uPx * 1.1) * 3.0;       // quad half-width = 3x the core radius (room for the halo)
  vec3 p = mix(a, b, aCorner.y) + side * aCorner.x * w;
  gl_Position = projectionMatrix * vec4(p, 1.0);
  vUv = aCorner;
  vI = uLevel * aW.y * exp(-pow(dist * uFogD * 0.4, 2.0));
}`;
const BOLT_FRAG = /* glsl */`
varying vec2 vUv; varying float vI;
void main() {
  float u = abs(vUv.x);
  float core = exp(-pow(u / 0.3, 2.0));
  float halo = exp(-u * 3.4) * (1.0 - smoothstep(0.75, 1.0, u)) * 0.22;
  float a = (core + halo) * vI;
  if (a < 0.004) discard;
  gl_FragColor = vec4(mix(vec3(0.5, 0.66, 1.0), vec3(1.0, 0.98, 0.95), core) * a, 1.0);
}`;

const CAP = 480;                         // max bolt segments

export function createLightning(ctx, sky) {
  const { scene, camera } = ctx;
  const R = Math.random;
  // ---- bolt geometry (pooled, rewritten on each strike)
  const geo = new THREE.BufferGeometry();
  const pA = new Float32Array(CAP * 4 * 3), pB = new Float32Array(CAP * 4 * 3), pC = new Float32Array(CAP * 4 * 2), pW = new Float32Array(CAP * 4 * 2);
  const idx = new Uint32Array(CAP * 6);
  for (let s = 0; s < CAP; s++) {
    const v = s * 4;
    idx.set([v, v + 1, v + 2, v, v + 2, v + 3], s * 6);
    pC.set([-1, 0, 1, 0, 1, 1, -1, 1], s * 8);
  }
  const attrA = new THREE.BufferAttribute(pA, 3).setUsage(THREE.DynamicDrawUsage), attrB = new THREE.BufferAttribute(pB, 3).setUsage(THREE.DynamicDrawUsage), attrW = new THREE.BufferAttribute(pW, 2).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("position", attrA); geo.setAttribute("aB", attrB); geo.setAttribute("aCorner", new THREE.BufferAttribute(pC, 2)); geo.setAttribute("aW", attrW);
  geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.setDrawRange(0, 0);
  const U = { uLevel: { value: 0 }, uPx: { value: 0.0011 }, uFogD: { value: 0.013 } };
  const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: BOLT_VERT, fragmentShader: BOLT_FRAG, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, fog: false, toneMapped: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 30; mesh.visible = false; mesh.name = "bolt";
  scene.add(mesh);

  let nSeg = 0;
  const addSeg = (ax, ay, az, bx, by, bz, w, i) => {
    if (nSeg >= CAP) return;
    const s = nSeg++, fl = i * (0.8 + 0.2 * R());
    for (let k = 0; k < 4; k++) {
      const o = (s * 4 + k) * 3;
      pA[o] = ax; pA[o + 1] = ay; pA[o + 2] = az; pB[o] = bx; pB[o + 1] = by; pB[o + 2] = bz;
      pW[(s * 4 + k) * 2] = w; pW[(s * 4 + k) * 2 + 1] = fl;
    }
  };
  // jagged polyline by recursive midpoint displacement into `pts` (flat xyz), returns point count
  const pts = new Float32Array(3 * 140);
  let np = 0;
  const jag = (ax, ay, az, bx, by, bz, disp, lvl) => {
    if (lvl === 0) { pts[np * 3] = ax; pts[np * 3 + 1] = ay; pts[np * 3 + 2] = az; np++; return; }
    let dx = bx - ax, dy = by - ay, dz = bz - az;
    const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
    // two perpendicular axes
    let px = -dz, py = 0, pz = dx; const pl = Math.hypot(px, pz); if (pl < 1e-3) { px = 1; pz = 0; } else { px /= pl; pz /= pl; }
    const qx = dy * pz - dz * py, qy = dz * px - dx * pz, qz = dx * py - dy * px;
    const r1 = (R() * 2 - 1) * disp, r2 = (R() * 2 - 1) * disp * 0.8;
    const mx = (ax + bx) / 2 + px * r1 + qx * r2, my = (ay + by) / 2 + py * r1 + qy * r2, mz = (az + bz) / 2 + pz * r1 + qz * r2;
    jag(ax, ay, az, mx, my, mz, disp * 0.56, lvl - 1); jag(mx, my, mz, bx, by, bz, disp * 0.56, lvl - 1);
  };
  const emit = (ax, ay, az, bx, by, bz, disp, lvl, w, inten) => {
    np = 0; jag(ax, ay, az, bx, by, bz, disp, lvl);
    pts[np * 3] = bx; pts[np * 3 + 1] = by; pts[np * 3 + 2] = bz; np++;
    for (let i = 0; i + 1 < np; i++) addSeg(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2], pts[i * 3 + 3], pts[i * 3 + 4], pts[i * 3 + 5], w, inten);
    return np;
  };
  const trunk = new Float32Array(3 * 70);
  function buildBolt(tx, ty, tz, gx, gy, gz) {
    nSeg = 0;
    const len = Math.hypot(tx - gx, ty - gy, tz - gz);
    const n = emit(tx, ty, tz, gx, gy, gz, len * 0.12, 6, 1.0, 1.0);
    trunk.set(pts.subarray(0, Math.min(n, 70) * 3));
    const tn = Math.min(n, 70);
    const branches = 5 + Math.floor(R() * 5);
    for (let b = 0; b < branches; b++) {
      const i = Math.floor(tn * (0.12 + R() * 0.7));
      const sx = trunk[i * 3], sy = trunk[i * 3 + 1], sz = trunk[i * 3 + 2];
      const a = R() * 6.2832, bl = len * (0.1 + R() * 0.22);
      const ex = sx + Math.cos(a) * bl * 0.9, ey = sy - bl * (0.35 + R() * 0.65), ez = sz + Math.sin(a) * bl * 0.9;
      const bn = emit(sx, sy, sz, ex, Math.max(ey, gy), ez, bl * 0.14, 4, 0.55, 0.6);
      if (R() < 0.45 && bn > 4) {                       // a short twig off the branch
        const j = Math.floor(bn * (0.3 + R() * 0.4)), ox = pts[j * 3], oy = pts[j * 3 + 1], oz = pts[j * 3 + 2];
        const a2 = R() * 6.2832, tl = bl * (0.25 + R() * 0.3);
        emit(ox, oy, oz, ox + Math.cos(a2) * tl, Math.max(oy - tl * (0.4 + R() * 0.5), gy), oz + Math.sin(a2) * tl, tl * 0.15, 3, 0.32, 0.38);
      }
    }
    geo.setDrawRange(0, nSeg * 6);
    attrA.needsUpdate = attrB.needsUpdate = attrW.needsUpdate = true;
  }

  // ---- strike state
  const out = { level: 0, bolt: 0, dir: new THREE.Vector3(0, 0.6, -0.8), dist: 0, x: 0, z: 0, active: false };
  const pulses = [];               // {t0, peak, tau, sharp}
  let age = 0, timer = 3.5 + R() * 2.5, calmSwell = null;
  const fwd = new THREE.Vector3(), tmp = new THREE.Vector3();

  function strike(env, intensity, opts = {}) {
    const calm = env.calm;
    camera.getWorldDirection(fwd); fwd.y = 0; if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1); fwd.normalize();
    const cx = camera.position.x, cz = camera.position.z;
    const baseAz = Math.atan2(fwd.x, -fwd.z);        // heading of the camera (0 = -Z)
    const az = opts.azimuth !== undefined ? opts.azimuth : (R() < 0.72 ? baseAz + (R() * 2 - 1) * 1.15 : R() * 6.2832);
    const dist = opts.distance !== undefined ? opts.distance : 75 + Math.pow(R(), 1.4) * 330;
    const x = cx + Math.sin(az) * dist, z = cz - Math.cos(az) * dist;
    const gy = Math.max(-4, env.heightAt ? env.heightAt(x, z) : 0);
    const top = 205 + R() * 70;
    const I = Math.min(1, intensity * (1.1 - dist / 520)) * (calm ? 0.35 : 1);
    out.x = x; out.z = z; out.dist = dist; out.intensity = I;
    // light direction: from the focus toward the upper part of the bolt
    const f = env.focus; tmp.set(x - f.x, top * 0.7 - f.y, z - f.z); out.dir.copy(tmp).normalize();
    pulses.length = 0; age = 0; out.active = true;
    if (calm) {
      pulses.push({ t0: 0, peak: I, tau: 0.9, sharp: false, swell: true });
      mesh.visible = false;
    } else {
      pulses.push({ t0: 0, peak: 1.0 * I, tau: 0.07, sharp: true });
      const t1 = 0.1 + R() * 0.07; pulses.push({ t0: t1, peak: (0.55 + R() * 0.35) * I, tau: 0.08, sharp: true });
      let tl = t1;
      if (R() < 0.55) { tl += 0.09 + R() * 0.12; pulses.push({ t0: tl, peak: (0.35 + R() * 0.3) * I, tau: 0.12, sharp: true }); }
      if (R() < 0.35) { tl += 0.2 + R() * 0.3; pulses.push({ t0: tl, peak: (0.4 + R() * 0.3) * I, tau: 0.2, sharp: true }); }
      pulses.push({ t0: 0.04, peak: 0.3 * I, tau: 0.6, sharp: false });                  // afterglow inside the clouds
      buildBolt(x + (R() - 0.5) * 30, top, z + (R() - 0.5) * 30, x, gy, z);
      mesh.visible = true;
    }
    // sky: lit around the bolt
    sky.U.uFlashDir.value.copy(tmp.set(x - cx, top * 0.55, z - cz).normalize());
    ctx.events.emit("lightning", { intensity: I, distance: Math.hypot(x - cx, z - cz), x, z });
  }

  function envelope(dt) {
    age += dt;
    let lvl = 0, bolt = 0, live = false;
    for (let i = 0; i < pulses.length; i++) {
      const p = pulses[i], t = age - p.t0;
      if (t < 0) { live = true; continue; }
      let v;
      if (p.swell) { const s = Math.min(1, t / (p.tau * 2)); v = p.peak * 0.45 * Math.sin(Math.PI * s) ** 2; if (t < p.tau * 2) live = true; }
      else { v = p.peak * Math.min(1, t / 0.012) * Math.exp(-t / p.tau); if (t < p.tau * 6) live = true; }
      lvl += v; if (p.sharp) bolt += v;
    }
    out.level = Math.min(1, lvl); out.bolt = bolt;
    if (!live) { out.active = false; out.level = 0; out.bolt = 0; mesh.visible = false; }
  }

  return {
    out, mesh, uniforms: U,
    // env: { storm, clearing, calm, focus, heightAt }
    update(dt, env) {
      if (out.active) envelope(dt);
      else if (env.storm > 0.2 && env.clearing < 0.38) {
        timer -= dt * (0.6 + env.storm * 0.8);
        if (timer <= 0) {
          strike(env, 0.55 + R() * 0.45);
          timer = (R() < 0.3 ? 1.1 + R() * 2.4 : 7 + R() * 9) * (env.calm ? 1.8 : 1);      // sometimes a quick follow-up
          if (out.active) envelope(0);
        }
      }
      U.uLevel.value = out.bolt * 11;
      return out;
    },
    strike(env, intensity = 1, opts) { strike(env, intensity, opts); envelope(0); },
    setPx(px, fogD) { U.uPx.value = px; U.uFogD.value = fogD; },
    dispose() { scene.remove(mesh); geo.dispose(); mat.dispose(); },
  };
}

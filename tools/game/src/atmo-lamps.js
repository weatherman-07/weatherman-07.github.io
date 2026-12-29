// Lamp system: hundreds of lamps, each with an additive instanced glow billboard (flicker in the shader, fog aware);
// only the K nearest the focus get a real shadowless PointLight, handed over with smooth cross-fades (no popping).
import * as THREE from "three";

const VERT = /* glsl */`
attribute vec3 aPos; attribute vec3 aCol; attribute vec4 aMisc;   // misc: size, level, flicker, phase
uniform float uTime, uFogDensity, uFlashDim;
varying vec2 vUv; varying vec3 vCol; varying float vInt;
void main() {
  vec3 vp = (viewMatrix * vec4(aPos, 1.0)).xyz;
  float dist = -vp.z;
  float ph = aMisc.w;
  float fl = 1.0 + aMisc.z * (0.45 * sin(uTime * (7.0 + ph * 5.0) + ph * 40.0) + 0.3 * sin(uTime * 19.0 + ph * 91.0) + 0.25 * sin(uTime * 41.0 + ph * 13.0));
  float size = max(aMisc.x * (0.92 + 0.08 * fl), dist * 0.0055);
  vp.z += min(size * 0.5, 0.9);                       // pull toward the camera so glows are not clipped by the lamp's own housing
  vp.xy += position.xy * size;
  float fogF = 1.0 - exp(-pow(uFogDensity * dist, 2.0) * 0.5);
  vInt = aMisc.y * fl * (1.0 - 0.7 * fogF) * smoothstep(0.35, 2.2, dist) * (dist < 320.0 ? 1.0 : 0.0) * uFlashDim;
  vUv = position.xy; vCol = aCol;
  gl_Position = projectionMatrix * vec4(vp, 1.0);
}
`;
const FRAG = /* glsl */`
varying vec2 vUv; varying vec3 vCol; varying float vInt;
void main() {
  float r = length(vUv);
  if (r > 1.0 || vInt < 0.002) discard;
  float halo = pow(1.0 - r, 3.2) * 0.5;
  float core = exp(-r * r * 70.0) * 2.6;
  float stk = (exp(-abs(vUv.x) * 11.0) * exp(-abs(vUv.y) * 90.0) + exp(-abs(vUv.y) * 11.0) * exp(-abs(vUv.x) * 90.0)) * 0.22;
  vec3 c = vCol * (halo + stk) + mix(vCol, vec3(1.0), 0.55) * core;
  gl_FragColor = vec4(c * vInt, 1.0);
}
`;

export function createLamps(ctx, S, maxLights) {
  const CAP0 = 512;
  let cap = CAP0, count = 0;
  const free = [];
  const lamps = [];                       // slot -> record | null
  const col = new THREE.Color();
  const quad = new THREE.InstancedBufferGeometry();
  quad.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  quad.setIndex([0, 1, 2, 0, 2, 3]);
  let aPos, aCol, aMisc;
  const alloc = (n) => {
    const keep = (old, size) => { const a = new Float32Array(n * size); if (old) a.set(old.array.subarray(0, Math.min(old.array.length, a.length))); return new THREE.InstancedBufferAttribute(a, size).setUsage(THREE.DynamicDrawUsage); };
    aPos = keep(aPos, 3); aCol = keep(aCol, 3); aMisc = keep(aMisc, 4);
    quad.setAttribute("aPos", aPos); quad.setAttribute("aCol", aCol); quad.setAttribute("aMisc", aMisc);
  };
  alloc(cap);
  const uniforms = { uTime: { value: 0 }, uFogDensity: { value: 0.013 }, uFlashDim: { value: 1 } };
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, fog: false, toneMapped: false });
  const mesh = new THREE.Mesh(quad, mat); mesh.frustumCulled = false; mesh.renderOrder = 10; mesh.name = "lamp-glows";
  quad.instanceCount = 0; ctx.scene.add(mesh);

  // real lights
  const K = maxLights, lights = [], slots = [];
  for (let i = 0; i < K; i++) {
    const l = new THREE.PointLight(0xffb347, 0, 12, 2); l.castShadow = false; ctx.scene.add(l); lights.push(l);
    slots.push({ id: -1, w: 0 });
  }
  let activeK = K;
  // lamp-lit uniforms shared with rain / mist so drops catch the lamplight
  const LP = Array.from({ length: K }, () => new THREE.Vector4()), LC = Array.from({ length: K }, () => new THREE.Vector3());
  const lightUniforms = { uLP: { value: LP }, uLC: { value: LC } };
  const best = new Int32Array(K), bestD = new Float32Array(K);
  const POINT_GAIN = 38;                 // candela per unit lamp intensity (physical units, decay 2)

  const writeLamp = (L) => {
    const i = L.slot;
    aPos.setXYZ(i, L.pos.x, L.pos.y, L.pos.z); aCol.setXYZ(i, L.col.r, L.col.g, L.col.b);
    aMisc.setXYZ(i, L.size, L.level * L.glowOn, L.flicker); aMisc.array[i * 4 + 3] = L.phase;
    dirty = true;
  };
  let dirty = false;
  const api = {
    add(o = {}) {
      const slot = free.length ? free.pop() : count++;
      if (slot >= cap) { cap *= 2; alloc(cap); }
      const p = o.position || o.pos || { x: 0, y: 0, z: 0 };
      const intensity = o.intensity === undefined ? 1 : o.intensity;
      const dist = o.distance === undefined ? 10 : o.distance;
      const L = {
        slot, pos: new THREE.Vector3(p.x, p.y, p.z), col: new THREE.Color(o.color === undefined ? 0xffb347 : o.color), intensity, distance: dist,
        flicker: o.flicker === undefined ? 0.25 : o.flicker, on: true, level: 0, target: intensity, glowOn: o.glow === false ? 0 : 1,
        size: typeof o.glow === "number" ? o.glow : Math.min(2.6, 0.7 + 0.5 * Math.sqrt(intensity) + dist * 0.04), phase: Math.random(), pop: 1,
      };
      lamps[slot] = L; writeLamp(L);
      quad.instanceCount = count;
      return {
        set(on) { if (L.dead) return; if (on && !L.on) L.pop = 1.9; L.on = !!on; },
        setIntensity(v) { if (!L.dead) L.target = v; },
        setPosition(x, y, z) { if (L.dead) return; L.pos.set(x, y, z); aPos.setXYZ(slot, x, y, z); dirty = true; },     // carried lamps
        dispose() {
          if (L.dead) return; L.dead = true; L.target = 0; L.on = false; L.level = 0; writeLamp(L);
          for (const s of slots) if (s.id === slot) { s.id = -1; s.w = 0; }
          lamps[slot] = null; free.push(slot);
        },
      };
    },
  };

  // smooth per-lamp level (fade in/out + pop when lit) and light hand-over
  function update(dt, t, focus, brightness) {
    uniforms.uTime.value = t % 1000;
    const kk = 1 - Math.exp(-dt * 7);
    for (let i = 0; i < count; i++) {
      const L = lamps[i]; if (!L) continue;
      // brightness is clock.lampLevel: lamps do not all switch at the same instant, each one has its own threshold (dusk lights up one by one)
      const b = Math.min(1, Math.max(0, (brightness - L.phase * 0.45) / 0.55)), want = L.on ? L.target * b : 0;
      const prev = L.level * L.pop;
      L.level += (want - L.level) * kk;
      if (L.pop > 1) L.pop = Math.max(1, L.pop - dt * 2.2);
      const eff = L.level * L.pop;
      if (Math.abs(eff - prev) > 1e-4) { aMisc.array[i * 4 + 1] = eff * L.glowOn; dirty = true; }
    }
    if (dirty) { aPos.needsUpdate = aCol.needsUpdate = aMisc.needsUpdate = true; dirty = false; }

    // pick K nearest lit lamps (insertion into a tiny sorted list; O(N*K))
    let nb = 0;
    const fx = focus.x, fy = focus.y, fz = focus.z;
    for (let i = 0; i < count; i++) {
      const L = lamps[i]; if (!L || L.level < 0.02) continue;
      const dx = L.pos.x - fx, dy = L.pos.y - fy, dz = L.pos.z - fz, d = (dx * dx + dy * dy + dz * dz) / (0.5 + L.distance * 0.1);
      if (nb < activeK) { let j = nb++; while (j > 0 && bestD[j - 1] > d) { bestD[j] = bestD[j - 1]; best[j] = best[j - 1]; j--; } bestD[j] = d; best[j] = i; }
      else if (d < bestD[nb - 1]) { let j = nb - 1; while (j > 0 && bestD[j - 1] > d) { bestD[j] = bestD[j - 1]; best[j] = best[j - 1]; j--; } bestD[j] = d; best[j] = i; }
    }
    const kf = 1 - Math.exp(-dt * 9);
    for (let s = 0; s < K; s++) {
      const sl = slots[s];
      let wanted = false;
      if (sl.id >= 0 && s < activeK) for (let j = 0; j < nb; j++) if (best[j] === sl.id) { wanted = true; break; }
      if (sl.id >= 0 && !lamps[sl.id]) { sl.id = -1; sl.w = 0; }
      sl.w += ((wanted ? 1 : 0) - sl.w) * kf;
      if (!wanted && sl.w < 0.02) {
        sl.id = -1; sl.w = 0;
        if (s < activeK) for (let j = 0; j < nb; j++) {       // adopt a candidate nobody holds yet
          const id = best[j]; let held = false;
          for (let q = 0; q < K; q++) if (slots[q].id === id) { held = true; break; }
          if (!held) { sl.id = id; break; }
        }
      }
      const l = lights[s], L = sl.id >= 0 ? lamps[sl.id] : null;
      if (L) {
        const f = 1 + L.flicker * (0.5 * Math.sin(t * (9 + L.phase * 5) + L.phase * 40) + 0.3 * Math.sin(t * 23 + L.phase * 91) + 0.2 * Math.sin(t * 47 + L.phase * 7));
        l.position.set(L.pos.x, L.pos.y, L.pos.z); l.color.copy(L.col); l.distance = L.distance * 1.6; l.intensity = L.level * f * sl.w * POINT_GAIN * Math.min(1.5, 0.6 + L.distance * 0.06);
        LP[s].set(L.pos.x, L.pos.y, L.pos.z, L.distance); LC[s].set(L.col.r, L.col.g, L.col.b).multiplyScalar(L.level * f * sl.w);
      } else { l.intensity = 0; LC[s].set(0, 0, 0); }
    }
  }

  return {
    api, update, uniforms, lightUniforms,
    setActiveLights(n) { activeK = Math.max(0, Math.min(K, n)); },
    get count() { return count - free.length; },
    dispose() { ctx.scene.remove(mesh); quad.dispose(); mat.dispose(); for (const l of lights) { ctx.scene.remove(l); l.dispose && l.dispose(); } lamps.length = 0; },
  };
}

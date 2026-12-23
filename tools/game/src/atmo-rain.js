// Rain: camera-following GPU streaks on a world-fixed periodic lattice (no per-frame CPU work per drop; streaks lean with wind gusts
// and with the camera's own speed), ground ripples/splashes pooled around the focus, spark bursts on the vehicle's roof.
// Everything is additive, lit by the moon, the nearest lamps and lightning, and faded by the fog. No per-frame allocation.
import * as THREE from "three";

const LIGHT = /* glsl */`
uniform vec3 uAmb, uMoonDir, uMoonCol;
uniform float uFlash;
uniform vec4 uLP[LIGHTS]; uniform vec3 uLC[LIGHTS];
vec3 rainLight(vec3 wp, vec3 vdir) {
  vec3 L = uAmb + uMoonCol * pow(max(dot(vdir, uMoonDir), 0.0), 5.0);
  for (int i = 0; i < LIGHTS; i++) {
    float q = clamp(1.0 - length(uLP[i].xyz - wp) / (uLP[i].w * 1.7 + 0.01), 0.0, 1.0);
    L += uLC[i] * (q * q * 1.4);
  }
  return L + vec3(0.55, 0.66, 1.0) * uFlash * 2.2;
}
`;

const STREAK_VERT = /* glsl */`
attribute vec4 aSeed;
uniform float uLen, uWidth, uPx, uAlpha, uFogD;
uniform vec3 uCam, uOff, uBox, uVel;
varying vec2 vUv; varying vec3 vCol; varying float vA;
${LIGHT}
void main() {
  vUv = position.xy;
  vec3 w0 = aSeed.xyz * uBox + uOff;
  vec3 rel = mod(w0 - uCam + uBox * 0.5, uBox) - uBox * 0.5;     // nearest lattice copy to the box centre
  vec3 wp = uCam + rel;
  float spd = max(length(uVel), 0.1);
  float len = uLen * (0.75 + 0.5 * fract(aSeed.x * 17.3 + aSeed.z * 5.1)) * min(spd * 0.07, 1.9);
  vec3 a = (viewMatrix * vec4(wp, 1.0)).xyz;
  vec3 b = (viewMatrix * vec4(wp - uVel / spd * len, 1.0)).xyz;
  float dist = max(-a.z, 0.01);
  vec3 side = cross(b - a, a);
  float sl = length(side);
  side = sl > 1e-5 ? side / sl : vec3(1.0, 0.0, 0.0);
  float w = max(uWidth, dist * uPx * 1.15);                        // never thinner than about a pixel
  vec3 pv = mix(a, b, position.y * 0.5 + 0.5) + side * position.x * w;
  gl_Position = projectionMatrix * vec4(pv, 1.0);
  float ex = max(abs(rel.x) / (uBox.x * 0.5), abs(rel.z) / (uBox.z * 0.5));
  float fade = (1.0 - smoothstep(0.55, 0.98, ex)) * (1.0 - smoothstep(0.72, 0.98, abs(rel.y) / (uBox.y * 0.5))) * (0.3 + 0.7 * smoothstep(1.6, 9.0, dist)) * smoothstep(0.6, 2.6, dist);
  float fogF = exp(-pow(dist * uFogD, 2.0));
  vCol = rainLight(wp, normalize(wp - cameraPosition));
  vA = uAlpha * fade * fogF * (uWidth / w) * (0.65 + 0.7 * aSeed.w);
}
`;
const STREAK_FRAG = /* glsl */`
varying vec2 vUv; varying vec3 vCol; varying float vA;
void main() {
  float t = vUv.y * 0.5 + 0.5;                                        // 0 head .. 1 tail
  float across = 1.0 - smoothstep(0.0, 1.0, abs(vUv.x)); across *= across;
  float along = smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(0.4, 1.0, t));
  float a = across * along * vA;
  if (a < 0.002) discard;
  gl_FragColor = vec4(vCol * a, 1.0);
}
`;

const RIPPLE_VERT = /* glsl */`
attribute vec4 aInfo; attribute float aRand;
uniform float uTime, uLife, uAlpha, uFogD;
varying vec2 vUv; varying float vAge; varying float vFade; varying vec3 vCol;
${LIGHT}
void main() {
  float age = (uTime - aInfo.w) / uLife;
  vAge = age; vUv = position.xy;
  if (age < 0.0 || age > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vFade = 0.0; vCol = vec3(0.0); return; }
  float S = 0.3 + 0.32 * aRand;
  vec3 wp = aInfo.xyz + vec3(position.x * S, 0.035, position.y * S);
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mv;
  float dist = -mv.z;
  vFade = uAlpha * exp(-pow(dist * uFogD, 2.0)) * smoothstep(0.3, 1.5, dist);
  vCol = rainLight(wp, normalize(wp - cameraPosition)) * 0.8 + vec3(0.04, 0.06, 0.09);
}
`;
const RIPPLE_FRAG = /* glsl */`
varying vec2 vUv; varying float vAge; varying float vFade; varying vec3 vCol;
void main() {
  float r = length(vUv), k = 1.0 - vAge;
  float rr = 0.2 + 0.8 * (1.0 - k * k);
  float ring = exp(-pow((r - rr) / 0.075, 2.0)) * k * k;
  float ring2 = exp(-pow((r - rr * 0.6) / 0.05, 2.0)) * k * 0.55;
  float spark = exp(-r * r * 90.0) * (1.0 - smoothstep(0.0, 0.3, vAge)) * 1.6;
  float a = (ring + ring2 + spark) * vFade * (1.0 - smoothstep(0.8, 1.0, r));
  if (a < 0.002) discard;
  gl_FragColor = vec4(vCol * a, 1.0);
}
`;

const BURST_VERT = /* glsl */`
attribute vec4 aInfo; attribute float aRand;
uniform float uTime, uAlpha, uFogD;
uniform mat4 uCar;
varying vec2 vUv; varying float vAge; varying float vFade; varying float vRand; varying vec3 vCol;
${LIGHT}
void main() {
  float age = (uTime - aInfo.w) / 0.3;
  vAge = age; vUv = position.xy; vRand = aRand;
  if (age < 0.0 || age > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vFade = 0.0; vCol = vec3(0.0); return; }
  vec3 lp = aInfo.xyz + vec3(0.0, age * 0.06, 0.0);
  vec4 mv = viewMatrix * (uCar * vec4(lp, 1.0));
  float dist = -mv.z;
  mv.xy += position.xy * (0.085 + 0.05 * aRand);
  gl_Position = projectionMatrix * mv;
  vFade = uAlpha * exp(-pow(dist * uFogD, 2.0));
  vCol = rainLight((uCar * vec4(lp, 1.0)).xyz, normalize(mv.xyz)) * 0.9 + vec3(0.1, 0.13, 0.18);
}
`;
const BURST_FRAG = /* glsl */`
varying vec2 vUv; varying float vAge; varying float vFade; varying float vRand; varying vec3 vCol;
void main() {
  float r = length(vUv), ang = atan(vUv.y, vUv.x);
  float k = 1.0 - vAge;
  float spokes = pow(abs(cos(ang * 3.0 + vRand * 6.28)), 10.0);
  float rad = 0.25 + 0.7 * vAge;
  float streaks = spokes * exp(-pow((r - rad) / 0.16, 2.0)) * k;
  float core = exp(-r * r * 40.0) * k * k * 1.3;
  float a = (streaks + core) * vFade;
  if (a < 0.003) discard;
  gl_FragColor = vec4(vCol * a, 1.0);
}
`;

export function createRain(ctx, shared, maxLights) {
  const { renderer, scene } = ctx;
  const NS = 9000, NR = 256, NB = 48;
  const BOX = new THREE.Vector3(46, 26, 46);
  const quadPos = new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3);
  const mkGeo = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", quadPos); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
  const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

  const U = {
    uTime: { value: 0 }, uCam: { value: V3() }, uOff: { value: V3() }, uBox: { value: BOX }, uVel: { value: V3(0, -10, 0) },
    uLen: { value: 1 }, uWidth: { value: 0.0105 }, uPx: { value: 0.0011 }, uAlpha: { value: 0 }, uFogD: { value: 0.013 }, uLife: { value: 0.7 },
    uAmb: { value: V3(0.1, 0.13, 0.19) }, uMoonDir: { value: V3(0, 0.3, -1) }, uMoonCol: { value: V3(0.5, 0.6, 0.9) }, uFlash: { value: 0 },
    uCar: { value: new THREE.Matrix4() },
    uLP: shared.uLP, uLC: shared.uLC,
  };
  const defs = { LIGHTS: maxLights };
  const mkMat = (vs, fs) => new THREE.ShaderMaterial({ uniforms: U, defines: defs, vertexShader: vs, fragmentShader: fs, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, fog: false, toneMapped: false, side: THREE.DoubleSide });

  // streaks
  const sg = mkGeo(), seeds = new Float32Array(NS * 4);
  for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
  sg.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds, 4));
  sg.instanceCount = NS;
  const streaks = new THREE.Mesh(sg, mkMat(STREAK_VERT, STREAK_FRAG)); streaks.frustumCulled = false; streaks.renderOrder = 20; streaks.name = "rain";

  // ripples (ring buffer of splashes: xyz + birth time)
  const rg = mkGeo(), rInfo = new Float32Array(NR * 4), rRand = new Float32Array(NR);
  for (let i = 0; i < NR; i++) { rInfo[i * 4 + 3] = -100; rRand[i] = Math.random(); }
  const rAttr = new THREE.InstancedBufferAttribute(rInfo, 4).setUsage(THREE.DynamicDrawUsage);
  rg.setAttribute("aInfo", rAttr); rg.setAttribute("aRand", new THREE.InstancedBufferAttribute(rRand, 1)); rg.instanceCount = NR;
  const ripples = new THREE.Mesh(rg, mkMat(RIPPLE_VERT, RIPPLE_FRAG)); ripples.frustumCulled = false; ripples.renderOrder = 21; ripples.name = "ripples";

  // roof bursts (local to the vehicle)
  const bg = mkGeo(), bInfo = new Float32Array(NB * 4), bRand = new Float32Array(NB);
  for (let i = 0; i < NB; i++) { bInfo[i * 4 + 3] = -100; bRand[i] = Math.random(); }
  const bAttr = new THREE.InstancedBufferAttribute(bInfo, 4).setUsage(THREE.DynamicDrawUsage);
  bg.setAttribute("aInfo", bAttr); bg.setAttribute("aRand", new THREE.InstancedBufferAttribute(bRand, 1)); bg.instanceCount = NB;
  const bursts = new THREE.Mesh(bg, mkMat(BURST_VERT, BURST_FRAG)); bursts.frustumCulled = false; bursts.renderOrder = 22; bursts.name = "roof-splashes";
  scene.add(streaks, ripples, bursts);

  const wind = new THREE.Vector2(), vel = V3(), camVel = V3(), lastCam = V3(), fwd = V3();
  let T = 0, rHead = 0, bHead = 0, rAcc = 0, bAcc = 0, density = 1, ripScale = 1, started = false;
  const roof = { y: 1.02, x: 0.5, z: 0.6, zr: 0.55 };           // roof patch in the vehicle's local frame (vehicle may tune it)

  const api = {
    wind, roof, uniforms: U,
    setQuality(d, rip) { density = d; ripScale = rip; sg.instanceCount = Math.max(0, Math.round(NS * d)); },
    // o: { intensity 0..1, camera, focus Vector3, flash, moonDir, moonCol, amb, fogD, vehicle, heightAt, windScale }
    update(dt, o) {
      T += dt;
      const camera = o.camera, k = o.intensity;
      // wind: slowly turning base + sharp gusts
      const ang = 0.9 + 0.55 * Math.sin(T * 0.05), g = Math.max(0, Math.sin(T * 0.37) * Math.sin(T * 0.23 + 1.7)), wk = o.wind === undefined ? 0.9 : o.wind;
      const ws = (0.5 + 2.4 * wk + 0.6 * Math.sin(T * 0.13 + 1.0) * wk + g * g * (1 + 7 * wk)) * Math.min(1, 0.25 + k * 1.2) * (o.windScale === undefined ? 1 : o.windScale);
      wind.set(Math.cos(ang) * ws, Math.sin(ang) * ws);
      // camera velocity (smoothed) makes streaks lean backwards when driving fast
      if (!started) { lastCam.copy(camera.position); started = true; }
      if (dt > 1e-4) camVel.lerp(fwd.copy(camera.position).sub(lastCam).multiplyScalar(1 / dt).clampLength(0, 40), 1 - Math.exp(-dt * 6));
      lastCam.copy(camera.position);
      const fall = 10.5;
      vel.set(wind.x * 0.85 - camVel.x * 0.8, -fall - camVel.y * 0.8, wind.y * 0.85 - camVel.z * 0.8);
      // the lattice drifts with fall + wind (wrapped so precision never degrades)
      const off = U.uOff.value;
      off.x = ((off.x + wind.x * 0.85 * dt) % BOX.x + BOX.x) % BOX.x;
      off.y = ((off.y - fall * dt) % BOX.y + BOX.y) % BOX.y;
      off.z = ((off.z + wind.y * 0.85 * dt) % BOX.z + BOX.z) % BOX.z;
      camera.getWorldDirection(fwd); fwd.y = 0; if (fwd.lengthSq() > 1e-6) fwd.normalize();
      U.uCam.value.set(camera.position.x + fwd.x * 8, camera.position.y + 1.5, camera.position.z + fwd.z * 8);
      U.uVel.value.copy(vel);
      const h = renderer.domElement.height || 720, fov = camera.fov || 60;
      U.uPx.value = 2 * Math.tan((fov * Math.PI) / 360) / h;
      U.uTime.value = T; U.uAlpha.value = k * (o.alpha === undefined ? 0.5 : o.alpha); U.uFogD.value = o.fogD;
      U.uFlash.value = o.flash || 0;
      U.uAmb.value.copy(o.amb); U.uMoonDir.value.copy(o.moonDir); U.uMoonCol.value.copy(o.moonCol);
      streaks.visible = ripples.visible = bursts.visible = k > 0.01;
      if (k <= 0.01) return;
      sg.instanceCount = Math.max(1, Math.round(NS * density * (0.16 + 0.84 * Math.min(1, k * 1.15))));      // drizzle = fewer drops, a storm = all of them

      // ground ripples around the focus and the vehicle
      const f = o.focus, hAt = o.heightAt;
      rAcc += dt * 150 * k * ripScale;
      while (rAcc >= 1) {
        rAcc -= 1;
        const near = Math.random() < 0.62;
        const rad = near ? 7.5 * Math.sqrt(Math.random()) : 26 * Math.sqrt(Math.random());
        const a = Math.random() * 6.2832;
        const cx = near ? f.x : camera.position.x + fwd.x * 9, cz = near ? f.z : camera.position.z + fwd.z * 9;
        const x = cx + Math.cos(a) * rad, z = cz + Math.sin(a) * rad;
        const i = rHead; rHead = (rHead + 1) % NR;
        let y = hAt ? hAt(x, z) : 0; if (typeof o.waterLevel === "number" && y < o.waterLevel) y = o.waterLevel;          // rings sit on the water surface
        rInfo[i * 4] = x; rInfo[i * 4 + 1] = y; rInfo[i * 4 + 2] = z; rInfo[i * 4 + 3] = T;
        rRand[i] = Math.random();
      }
      rAttr.needsUpdate = true; rg.attributes.aRand.needsUpdate = true;
      // roof sparks
      const veh = o.vehicle;
      if (veh && veh.group) {
        bAcc += dt * 55 * k * ripScale;
        while (bAcc >= 1) {
          bAcc -= 1;
          const i = bHead; bHead = (bHead + 1) % NB;
          bInfo[i * 4] = (Math.random() * 2 - 1) * roof.x; bInfo[i * 4 + 1] = roof.y; bInfo[i * 4 + 2] = roof.z + (Math.random() * 2 - 1) * roof.zr; bInfo[i * 4 + 3] = T;
          bRand[i] = Math.random();
        }
        U.uCar.value.compose(veh.group.position, veh.group.quaternion, fwd.set(1, 1, 1));
        bAttr.needsUpdate = true; bg.attributes.aRand.needsUpdate = true;
        bursts.visible = true;
      } else bursts.visible = false;
    },
    dispose() {
      scene.remove(streaks, ripples, bursts);
      for (const m of [streaks, ripples, bursts]) { m.geometry.dispose(); m.material.dispose(); }
    },
  };
  api.setQuality(1, 1);
  return api;
}

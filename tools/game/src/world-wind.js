// Wind shared by everything that moves in it (grass, ferns, reeds, flowers, leaves, palms, bamboo, bunting, lanterns).
// Gusts are patches of noise that travel downwind across the valley; strength follows ctx.clock.wind. Plants also lean away
// from whoever the player is controlling (ctx.focus). One updater, no per-frame allocations.
import * as THREE from "three";

export function getWind(env) {
  if (env.wind) return env.wind;
  const { ctx, sh } = env;
  const U = {
    uTime: sh.U.uTime, uDay: sh.U.uDay, uNzW: sh.U.uNzA,
    uWind: { value: new THREE.Vector3(0.86, 0.5, 0.4) },      // dir.x, dir.z, strength
    uWindOff: { value: new THREE.Vector2() },                 // how far the gust field has travelled
    uBend: { value: new THREE.Vector4(0, -999, 0, 1) },       // focus position + bend radius
    uSun: { value: new THREE.Vector3(0.3, 0.85, -0.4) },
  };
  env.updaters.push((dt, t) => {
    const ck = ctx.clock, w = ck ? ck.wind : 0.3, a = 0.52 + 0.35 * Math.sin(t * 0.021), dx = Math.cos(a), dz = Math.sin(a);
    U.uWind.value.set(dx, dz, (0.24 + 0.95 * w) * (ctx.calm ? 0.45 : 1));
    const off = U.uWindOff.value, sp = (ctx.calm ? 1.5 : 3.2) + 9 * w;
    off.x += dx * sp * dt; off.y += dz * sp * dt;
    if (ck && ck.sunDir) U.uSun.value.copy(ck.sunDir);
    const f = ctx.focus;
    if (f && f.position) { const p = f.position; U.uBend.value.set(p.x, p.y, p.z, f.mode === "foot" ? 0.95 : 2.3); }
  });
  env.wind = { U };
  return env.wind;
}

// vertex-shader declarations; add getWind(env).U to the shader's uniforms
export const WIND_PARS = /* glsl */`
uniform float uTime; uniform sampler2D uNzW; uniform vec3 uWind; uniform vec2 uWindOff; uniform vec4 uBend; uniform vec3 uSun;
float windGust(vec2 p){
  vec2 q = p - uWindOff;
  float a = texture2D(uNzW, q * 0.017).r, b = texture2D(uNzW, q * 0.047 + 0.37).g;
  return smoothstep(0.36, 0.74, a * 0.65 + b * 0.35);
}
// horizontal lean (world xz) of something with unit flexibility rooted at p
vec2 windLean(vec2 p, float ph){
  float g = windGust(p), s = uWind.z, q = min(s, 0.6);
  float w = s * (0.25 + 1.25 * g) + sin(uTime * 1.7 + ph) * (0.035 + 0.25 * q) + sin(uTime * 3.9 + ph * 2.3) * 0.05 * (s + g) * 0.7;
  float c = sin(uTime * 2.2 + ph * 1.7) * (0.025 + 0.15 * q);
  return uWind.xy * w + vec2(-uWind.y, uWind.x) * c;
}
// lean plants away from the walker / rickshaw; h = height of this vertex above the plant's root
vec3 plantBend(vec3 wp, vec2 root, float h){
  vec2 d = root - uBend.xz; float l = length(d);
  float k = (1.0 - smoothstep(uBend.w * 0.3, uBend.w, l)) * step(abs(wp.y - uBend.y - 0.3), 2.2);
  wp.xz += d / max(l, 0.05) * k * h * 0.95; wp.y -= k * h * 0.55;
  return wp;
}
`;

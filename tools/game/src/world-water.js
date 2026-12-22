// Water: one big plane at the global water level (it only shows where the terrain dips below it: river, lotus pond, stepwell).
// The shader reads a baked depth texture for shallows/foam, flows along the river analytically, and reflects scene.environment.
import * as THREE from "three";
import { GRID, WL } from "./world-layout.js";

export function createWater(env) {
  const { sh, depthTex } = env, half = GRID.half, n1 = GRID.N + 1;
  const geo = new THREE.PlaneGeometry(half * 2, half * 2, 1, 1); geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({ color: 0x0a2326, roughness: 0.05, metalness: 0.0, transparent: true, depthWrite: false, envMapIntensity: 1.6 });
  const GL = `
  float hash21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  vec3 bumpN(vec3 sp, vec3 sn, vec2 dH, float fd){
    vec3 sx = normalize(dFdx(sp)), sy = normalize(dFdy(sp)), r1 = cross(sy, sn), r2 = cross(sn, sx);
    float det = dot(sx, r1) * fd; vec3 g = sign(det) * (dH.x * r1 + dH.y * r2);
    return normalize(abs(det) * sn - g);
  }`;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: sh.U.uTime, uNzA: sh.U.uNzA, uDepth: { value: depthTex }, uFlow: { value: env.flowTex }, uClear: sh.U.uClear });
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWP;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvWP = (modelMatrix * vec4(position, 1.0)).xyz;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\nuniform sampler2D uNzA, uDepth, uFlow; uniform float uTime, uClear; varying vec3 vWP;\n${GL}`)
      .replace("#include <color_fragment>", /* glsl */`#include <color_fragment>
      float cellH_ = ${(0.5 / n1).toFixed(6)}; vec2 duv_ = (vWP.xz + ${half.toFixed(1)}) / ${(half * 2).toFixed(1)} * ${((n1 - 1) / n1).toFixed(6)} + cellH_;
      float depth_ = texture2D(uDepth, duv_).r * 4.6 - 0.6;
      vec2 fl_ = (texture2D(uFlow, duv_).rg - 0.5) * 2.0; float flowM_ = clamp(length(fl_), 0.0, 1.0); vec2 fdir_ = fl_;
      vec2 u1_ = vWP.xz * 0.31 - fdir_ * uTime * 0.9 + vec2(uTime * 0.011, uTime * 0.007);
      vec2 u2_ = vWP.xz * 0.77 - fdir_ * uTime * 1.5 + vec2(-uTime * 0.017, uTime * 0.013);
      vec2 u3_ = vWP.xz * 2.1 + fdir_ * uTime * 0.4 + vec2(uTime * 0.03, -uTime * 0.02);
      float h1_ = texture2D(uNzA, u1_).g, h2_ = texture2D(uNzA, u2_).a, h3_ = texture2D(uNzA, u3_).r;
      float rip_ = h1_ * 0.55 + h2_ * 0.3 + h3_ * 0.15;
      float shallow_ = smoothstep(0.0, 1.1, depth_);
      float foam_ = smoothstep(0.32, 0.0, depth_ + (h2_ - 0.5) * 0.28) * smoothstep(-0.08, 0.02, depth_) + smoothstep(0.8, 0.95, h1_ * h2_ * 1.5) * flowM_ * 0.2;
      vec3 deep_ = vec3(0.006, 0.03, 0.036), shal_ = vec3(0.045, 0.08, 0.06);
      diffuseColor.rgb = mix(shal_, deep_, shallow_) + vec3(0.7, 0.75, 0.78) * foam_ * 0.55;
      diffuseColor.a = clamp(mix(0.25, 0.93, shallow_) + foam_ * 0.5, 0.0, 1.0) * step(-0.02, depth_);`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
      roughnessFactor = mix(0.045, 0.5, clamp(foam_, 0.0, 1.0));`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
      normal = bumpN(-vViewPosition, normal, vec2(dFdx(rip_), dFdy(rip_)) * mix(0.55, 1.5, flowM_), faceDirection);`);
  };
  mat.customProgramCacheKey = () => "wwater";
  const mesh = new THREE.Mesh(geo, mat); mesh.position.y = WL; mesh.renderOrder = 2; mesh.frustumCulled = false; mesh.name = "water";
  env.group.add(mesh);
  return { mesh, dispose() { env.group.remove(mesh); geo.dispose(); mat.dispose(); } };
}

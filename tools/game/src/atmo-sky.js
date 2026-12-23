// Procedural sky dome: gradient, warm horizon glow, stars, moon + halo, sun disc, layered scrolling clouds that
// light up on lightning. One shader serves the visible dome and the (cheaper) PMREM environment scene.
import * as THREE from "three";

const GLSL = /* glsl */`
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float h31(vec3 p){ p = fract(p * vec3(443.897, 441.423, 437.195)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < OCT; i++) { s += a * vn(p); p = p * 2.03 + vec2(17.1, 9.2); a *= 0.5; } return s; }
`;

// The visible dome is drawn AFTER the opaque pass with its depth pinned to the far plane, so early-z rejects every sky pixel that
// terrain/props already cover (the cloud shader is the expensive part); the env-map copy ignores depth entirely.
const VERT = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
#ifndef ENV_PASS
  gl_Position.z = gl_Position.w * 0.99999;
#endif
}
`;

const FRAG = /* glsl */`
uniform float uTime, uClear, uFlash, uCover, uStar, uMoonVis, uSunVis, uDawnGlow, uStarDens, uMoonR, uCloudEdge, uHazeH, uRayAmt;
uniform vec3 uZenith, uMid, uHorizon, uGround, uGlowCol, uMoonDir, uMoonCol, uSunDir, uSunCol, uCloudDark, uCloudLit, uFlashDir, uFlashCol;
uniform vec2 uWind;
varying vec3 vDir;
${GLSL}

float cloudDensity(vec3 dir, float t) {
  float h = max(dir.y, 0.0);
  vec2 uv = dir.xz / (h + 0.22);
  vec2 w = uWind * t;
  float n1 = fbm(uv * 0.55 + w * 0.55);
  float n2 = fbm(uv * 1.35 + vec2(5.2, 1.3) + w * 1.1 + n1 * 0.9);
  float n = mix(n1, n2, 0.55);
  float thr = 1.0 - uCover;
  float d = smoothstep(thr - 0.10 * uCloudEdge, thr + 0.24 * uCloudEdge, n);
#ifndef ENV_PASS
  // thin high cirrus layer drifting the other way
  float n3 = fbm(uv * 2.4 + vec2(-w.y, w.x) * 1.6 + 11.0);
  d = 1.0 - (1.0 - d) * (1.0 - smoothstep(thr + 0.05, thr + 0.35, n3) * 0.45 * uCover);
#endif
  return d * smoothstep(0.0, 0.16, dir.y);
}

void main() {
  vec3 dir = normalize(vDir);
  float h = dir.y, hh = max(h, 0.0);
  // base gradient: horizon -> mid -> zenith
  vec3 col = mix(uHorizon, uMid, smoothstep(0.0, uHazeH, hh));
  col = mix(col, uZenith, smoothstep(0.08, 0.75, hh));
  // warm glow hugging the horizon, strongest toward the sun / far lights
  vec2 az = normalize(dir.xz + 1e-5), saz = normalize(uSunDir.xz + 1e-5);
  float azf = 0.35 + 0.65 * pow(max(dot(az, saz), 0.0), 2.0);
  col += uGlowCol * exp(-hh * 7.0) * azf;
  col += uGlowCol * 0.5 * exp(-hh * 2.4) * azf * azf * uDawnGlow;
  col = mix(col, uGround, smoothstep(0.1, 0.55, -h));

  float md = dot(dir, uMoonDir), sd = dot(dir, uSunDir);
  float D = 0.0;
#ifdef ENV_PASS
  D = uCover * 0.85 * smoothstep(0.0, 0.16, h);     // the IBL only needs the average cloud tint, not the pattern
#else
  if (h > -0.02) D = cloudDensity(dir, uTime);
#endif

  // stars (3D cell hash: a few per cell, twinkle), hidden by clouds, moon glare and dawn
#ifndef ENV_PASS
  if (h > 0.0 && uStar > 0.01) {
    vec3 p = dir * 90.0, id = floor(p), f = fract(p) - 0.5;
    float r = h31(id), r2 = h31(id + 7.7);
    vec3 off = (vec3(h31(id + 1.3), h31(id + 2.9), h31(id + 4.1)) - 0.5) * 0.55;
    float s = (1.0 - smoothstep(0.0, 0.17 + 0.07 * r2, length(f - off))) * step(1.0 - uStarDens, r);
    s *= 0.65 + 0.35 * sin(uTime * (2.0 + r2 * 4.0) + r * 60.0);
    vec3 sc = mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.9, 0.7), r2);
    col += sc * s * (2.0 + 5.0 * r2) * uStar * smoothstep(0.0, 0.15, h) * (1.0 - D) * (1.0 - smoothstep(0.9, 0.995, md));
  }
#endif

  // moon: shaded disc with maria + halo
  float mr = uMoonR, cm = cos(mr);
  if (uMoonVis > 0.01) {
    vec3 tx = normalize(cross(vec3(0.0, 1.0, 0.0), uMoonDir)), ty = cross(uMoonDir, tx);
    vec2 mu = vec2(dot(dir, tx), dot(dir, ty)) / sin(mr);
    float rr = length(mu);
    float disc = smoothstep(cm - 0.00018, cm + 0.00006, md);
    vec3 nrm = vec3(mu, sqrt(max(1.0 - rr * rr, 0.0)));
    float n = fbm(mu * 2.2 + 3.0), n2 = vn(mu * 9.0);
    float mare = smoothstep(0.42, 0.62, n) * 0.78 + n2 * 0.14;
    float lit = smoothstep(-0.55, 0.45, dot(nrm, normalize(vec3(-0.55, 0.3, 0.78)))) * 0.92 + 0.08;
    vec3 moon = mix(vec3(1.0, 0.96, 0.86), vec3(0.34, 0.41, 0.56), mare) * lit;
    col = mix(col, moon * 2.3 * uMoonCol, disc * uMoonVis * (1.0 - D * 0.9));
    float g = max(1.0 - md, 0.0);
    col += uMoonCol * uMoonVis * (exp(-g * 420.0) * 0.55 + exp(-g * 55.0) * 0.14 + exp(-g * 9.0) * 0.045) * (0.45 + 0.55 * D);
  }

  // sun disc + wide warm bloom + crude light shafts
  if (uSunVis > 0.01) {
    float disc = smoothstep(0.99895, 0.99935, sd);
    col = mix(col, uSunCol * 8.0, disc * uSunVis * (1.0 - D * 0.85));
    float g = max(1.0 - sd, 0.0);
    float ang = atan(dot(dir, normalize(cross(uSunDir, vec3(0.0, 1.0, 0.0)))), dot(dir, normalize(cross(cross(uSunDir, vec3(0.0, 1.0, 0.0)), uSunDir))));
    float rays = mix(1.0, 0.65 + 0.35 * sin(ang * 11.0 + vn(vec2(ang * 3.0, uTime * 0.05)) * 6.0), uRayAmt);
    col += uSunCol * uSunVis * (exp(-g * 300.0) * 0.8 + exp(-g * 38.0) * 0.28 + exp(-g * 7.0) * 0.18 * rays) * (1.0 - D * 0.45);
  }

  // clouds: dark bodies, silver edges near the moon, warm underlight at dawn, white-blue flash
  if (D > 0.002) {
    vec3 cc = mix(uCloudLit, uCloudDark, smoothstep(0.1, 0.9, D));
    float mg = max(md, 0.0), sg = max(sd, 0.0);
    cc += uMoonCol * (pow(mg, 5.0) * 0.28 + pow(mg, 40.0) * 0.8) * uMoonVis * (1.15 - D * 0.55);
    cc += uSunCol * (pow(sg, 3.0) * 0.55 + pow(sg, 24.0) * 1.3) * uSunVis * (1.1 - D * 0.5);
    cc += uGlowCol * 2.2 * exp(-hh * 4.0) * azf * (1.0 - D * 0.35);
    float fa = pow(max(dot(dir, uFlashDir), 0.0), 2.5);
    cc += uFlashCol * uFlash * (0.55 + 3.2 * fa) * (0.35 + 0.65 * (1.0 - D * 0.6));
    col = mix(col, cc, D * (0.97 - 0.12 * uClear));
  }
  // sky behind the clouds also catches a little flash
  col += uFlashCol * uFlash * 0.3 * (0.4 + 0.6 * pow(max(dot(dir, uFlashDir), 0.0), 2.0)) * (1.0 - D);
  gl_FragColor = vec4(col, 1.0);
}
`;

export function createSky(ctx) {
  const C = (h) => new THREE.Color(h), V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const U = {
    uTime: { value: 0 }, uClear: { value: 0 }, uFlash: { value: 0 }, uCover: { value: 0.6 }, uStar: { value: 1 }, uMoonVis: { value: 1 }, uSunVis: { value: 0 }, uDawnGlow: { value: 0 }, uStarDens: { value: 0.03 }, uMoonR: { value: 0.072 }, uCloudEdge: { value: 1 }, uHazeH: { value: 0.2 }, uRayAmt: { value: 1 },
    uZenith: { value: C(0x0b1030) }, uMid: { value: C(0x13284a) }, uHorizon: { value: C(0x1d4452) }, uGround: { value: C(0x0a1114) }, uGlowCol: { value: C(0x331808) },
    uMoonDir: { value: V3(-0.5, 0.3, -0.8).normalize() }, uMoonCol: { value: C(0xa9c0f0) }, uSunDir: { value: V3(0.5, 0.1, -0.8).normalize() }, uSunCol: { value: C(0xffb070) },
    uCloudDark: { value: C(0x0b1222) }, uCloudLit: { value: C(0x2b3a58) }, uFlashDir: { value: V3(0, 0.5, -1).normalize() }, uFlashCol: { value: C(0xb8ccff) }, uWind: { value: new THREE.Vector2(0.01, 0.004) },
  };
  const mk = (defs, depthTest) => new THREE.ShaderMaterial({ uniforms: U, defines: defs, vertexShader: VERT, fragmentShader: FRAG, side: THREE.BackSide, depthTest, depthWrite: false, fog: false, toneMapped: false });
  const mat = mk({ OCT: 5 }, true), envMat = mk({ OCT: 3, ENV_PASS: "" }, false);
  const geo = new THREE.SphereGeometry(1, 40, 22), mesh = new THREE.Mesh(geo, mat);
  mesh.scale.setScalar(420); mesh.renderOrder = 1000; mesh.frustumCulled = false; mesh.name = "sky";
  const envScene = new THREE.Scene(), envMesh = new THREE.Mesh(geo, envMat); envMesh.scale.setScalar(50); envScene.add(envMesh);
  return {
    mesh, envScene, U,
    follow(camera) { mesh.position.copy(camera.position); },
    setCloudQuality(oct) { if (mat.defines.OCT !== oct) { mat.defines.OCT = oct; mat.needsUpdate = true; } },
    dispose() { geo.dispose(); mat.dispose(); envMat.dispose(); },
  };
}

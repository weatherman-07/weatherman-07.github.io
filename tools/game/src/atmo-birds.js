// Dawn birds: a few small flocks circling lazily over the valley once the storm has passed. Pure vertex-shader animation (path,
// heading and wing flap are functions of time), instanced silhouettes, faded into the haze with distance. Costs nothing while hidden.
import * as THREE from "three";

const VERT = /* glsl */`
attribute vec4 aSeed;                      // x flock, y radius variation, z phase, w speed variation
uniform float uTime, uFogD, uVis;
uniform vec3 uFocus;
varying float vFog; varying float vShade;
void main() {
  float fl = floor(aSeed.x * 3.0);
  float ph = aSeed.z * 6.2832;
  float a = uTime * (0.1 + 0.05 * aSeed.w) + ph;
  // each flock drifts along a slow line; the centre is wrapped around the focus so birds are always somewhere over the player
  vec3 ctr = vec3(sin(fl * 2.4 + 1.0) * 70.0, 0.0, cos(fl * 3.1) * 70.0) + vec3(-2.6 + fl * 1.9, 0.0, 1.8 - fl * 1.4) * uTime;
  ctr.xz = mod(ctr.xz - uFocus.xz + 130.0, 260.0) - 130.0 + uFocus.xz;
  float R = 13.0 + 17.0 * aSeed.y;
  vec3 p = ctr + vec3(cos(a) * R, uFocus.y + 20.0 + fl * 8.0 + 4.0 * sin(a * 2.0 + ph), sin(a) * R * 0.62);
  vec3 f = normalize(vec3(-sin(a) * R, 0.35 * cos(a * 2.0 + ph), cos(a) * R * 0.62));
  vec3 r = normalize(cross(f, vec3(0.0, 1.0, 0.0)));
  vec3 u = cross(r, f);
  float flap = sin(uTime * (6.5 + 2.0 * aSeed.w) + ph * 3.0);
  float S = 1.3;
  vec3 wp = p + r * position.x * S + f * position.y * S + u * (flap * abs(position.x) * 0.55 * S + 0.0);
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mv;
  float dist = -mv.z;
  vFog = 1.0 - exp(-pow(dist * uFogD * 0.8, 2.0));
  vShade = uVis * smoothstep(8.0, 30.0, dist);
}
`;
const FRAG = /* glsl */`
uniform vec3 uTint, uFogCol;
varying float vFog; varying float vShade;
void main() {
  float a = vShade * (1.0 - vFog);
  if (a < 0.01) discard;
  gl_FragColor = vec4(mix(uTint, uFogCol, vFog * 0.7), a);
}
`;

export function createBirds(ctx) {
  const N = 21;
  // silhouette in (span x, along-flight y): head, body, two swept wings, tail
  const tri = [
    0, 0.55, 0, -0.09, -0.1, 0, 0.09, -0.1, 0,            // body
    -0.1, -0.1, 0, 0.1, -0.1, 0, 0, -0.5, 0,              // tail
    0, 0.3, 0, -1.0, -0.12, 0, 0, -0.18, 0,               // left wing
    0, 0.3, 0, 0, -0.18, 0, 1.0, -0.12, 0,                // right wing
  ];
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(tri, 3));
  const seeds = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) { seeds[i * 4] = (i % 3) / 3 + 0.01; seeds[i * 4 + 1] = Math.random(); seeds[i * 4 + 2] = Math.random(); seeds[i * 4 + 3] = Math.random(); }
  g.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds, 4));
  g.instanceCount = N;
  const U = { uTime: { value: 0 }, uFogD: { value: 0.01 }, uVis: { value: 0 }, uFocus: { value: new THREE.Vector3() }, uTint: { value: new THREE.Color(0x1b1218) }, uFogCol: { value: new THREE.Color(0xffbf86) } };
  const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide, fog: false, toneMapped: false });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 15; mesh.visible = false; mesh.name = "birds";
  ctx.scene.add(mesh);
  return {
    uniforms: U,
    update(t, vis, focus, fogD, fogCol) {
      mesh.visible = vis > 0.01;
      if (!mesh.visible) return;
      U.uTime.value = t; U.uVis.value = vis; U.uFogD.value = fogD; U.uFocus.value.copy(focus); U.uFogCol.value.copy(fogCol);
    },
    dispose() { ctx.scene.remove(mesh); g.dispose(); mat.dispose(); },
  };
}

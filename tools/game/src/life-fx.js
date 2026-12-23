// Soft puffs for the life agent (owner: life agent): kettle steam, dust-off clouds, hop dust, splashes. One instanced billboard
// draw call, 96 particles, CPU simulated, no per-frame allocation.
import * as THREE from "three";

const VERT = /* glsl */`
attribute vec3 aPos; attribute vec3 aCol; attribute vec2 aMisc;
varying vec2 vUv; varying vec3 vCol; varying float vA;
void main() {
  vec3 vp = (viewMatrix * vec4(aPos, 1.0)).xyz;
  vp.xy += position.xy * aMisc.x;
  vUv = position.xy; vCol = aCol; vA = aMisc.y;
  gl_Position = projectionMatrix * vec4(vp, 1.0);
}`;
const FRAG = /* glsl */`
varying vec2 vUv; varying vec3 vCol; varying float vA;
void main() {
  float r = length(vUv);
  if (r > 1.0 || vA < 0.003) discard;
  gl_FragColor = vec4(vCol, pow(1.0 - r, 1.7) * vA);
}`;

export function createFx(ctx) {
  const CAP = 96;
  const quad = new THREE.InstancedBufferGeometry();
  quad.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  quad.setIndex([0, 1, 2, 0, 2, 3]);
  const aPos = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const aCol = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const aMisc = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 2), 2).setUsage(THREE.DynamicDrawUsage);
  quad.setAttribute("aPos", aPos); quad.setAttribute("aCol", aCol); quad.setAttribute("aMisc", aMisc); quad.instanceCount = CAP;
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, depthTest: true, fog: false, toneMapped: false });
  const mesh = new THREE.Mesh(quad, mat); mesh.frustumCulled = false; mesh.renderOrder = 8; mesh.name = "life-puffs"; ctx.scene.add(mesh);

  const P = { x: new Float32Array(CAP), y: new Float32Array(CAP), z: new Float32Array(CAP), vx: new Float32Array(CAP), vy: new Float32Array(CAP), vz: new Float32Array(CAP),
    age: new Float32Array(CAP).fill(9), life: new Float32Array(CAP).fill(1), s0: new Float32Array(CAP), s1: new Float32Array(CAP), a0: new Float32Array(CAP), drag: new Float32Array(CAP), rise: new Float32Array(CAP) };
  let next = 0; const col = new THREE.Color();

  const api = {
    // o: vx,vy,vz, size (start), grow (end size), life, color, alpha, drag, rise (upward accel)
    puff(x, y, z, o = {}) {
      const i = next; next = (next + 1) % CAP;
      P.x[i] = x; P.y[i] = y; P.z[i] = z; P.vx[i] = o.vx || 0; P.vy[i] = o.vy || 0; P.vz[i] = o.vz || 0;
      P.age[i] = 0; P.life[i] = o.life || 1; P.s0[i] = o.size || 0.2; P.s1[i] = o.grow || (o.size || 0.2) * 2.4; P.a0[i] = o.alpha == null ? 0.4 : o.alpha; P.drag[i] = o.drag == null ? 1.5 : o.drag; P.rise[i] = o.rise || 0;
      col.set(o.color === undefined ? 0xb4a98f : o.color); aCol.setXYZ(i, col.r, col.g, col.b);
    },
    dust(x, y, z, n = 6, o = {}) {
      for (let k = 0; k < n; k++) { const a = Math.random() * 6.283, s = (o.speed || 1.2) * (0.4 + Math.random() * 0.7); api.puff(x + Math.cos(a) * 0.15, y + 0.1, z + Math.sin(a) * 0.15, { vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: 0.5 + Math.random() * 0.7, size: 0.12 + Math.random() * 0.1, grow: 0.5 + Math.random() * 0.4, life: 0.7 + Math.random() * 0.5, color: o.color === undefined ? 0x8f8670 : o.color, alpha: o.alpha || 0.4, drag: 3, rise: 0.2 }); }
    },
    steam(x, y, z) { api.puff(x + (Math.random() - 0.5) * 0.06, y, z + (Math.random() - 0.5) * 0.06, { vx: (Math.random() - 0.3) * 0.12, vy: 0.45, vz: (Math.random() - 0.5) * 0.12, size: 0.07, grow: 0.34, life: 1.7, color: 0xe6ecf2, alpha: 0.3, drag: 0.5, rise: 0.12 }); },
    splash(x, y, z, n = 8) { for (let k = 0; k < n; k++) { const a = Math.random() * 6.283, s = 0.8 + Math.random() * 1.5; api.puff(x, y + 0.05, z, { vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: 1.5 + Math.random() * 2, size: 0.07, grow: 0.16, life: 0.6, color: 0xbcd4e6, alpha: 0.55, drag: 0.3, rise: -9 }); } },
    update(dt) {
      for (let i = 0; i < CAP; i++) {
        if (P.age[i] >= P.life[i]) { if (aMisc.array[i * 2 + 1] !== 0) { aMisc.array[i * 2] = 0; aMisc.array[i * 2 + 1] = 0; } continue; }
        const a = (P.age[i] += dt), k = a / P.life[i], dr = Math.exp(-P.drag[i] * dt);
        P.vx[i] *= dr; P.vz[i] *= dr; P.vy[i] = P.vy[i] * dr + P.rise[i] * dt;
        P.x[i] += P.vx[i] * dt; P.y[i] += P.vy[i] * dt; P.z[i] += P.vz[i] * dt;
        aPos.setXYZ(i, P.x[i], P.y[i], P.z[i]);
        aMisc.array[i * 2] = P.s0[i] + (P.s1[i] - P.s0[i]) * Math.sqrt(k);
        aMisc.array[i * 2 + 1] = P.a0[i] * Math.min(1, k / 0.12) * Math.pow(Math.max(0, 1 - k), 1.4);
      }
      aPos.needsUpdate = aCol.needsUpdate = aMisc.needsUpdate = true;
    },
    dispose() { ctx.scene.remove(mesh); quad.dispose(); mat.dispose(); },
  };
  return api;
}

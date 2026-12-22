// Geometry / texture / spring helpers for the rickshaw model (owner: vehicle agent). Procedural only.
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt);

const _v = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _c = new THREE.Color();

// Rounded box that never asks for a radius larger than the box allows.
export const rbox = (w, h, d, r = 0.05, seg = 3) => new RoundedBoxGeometry(w, h, d, seg, Math.max(0.002, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3)));

// Collects transformed, vertex-coloured geometry and merges it into one mesh (one draw call per material).
export class Bucket {
  constructor() { this.list = []; }
  // o: x,y,z (position) rx,ry,rz (euler) s | sx,sy,sz (scale) color (hex) flat (keep geometry normals) warp(v) (deform in local space)
  //    shade(x,y,z,nx,ny,nz,color) (per-vertex tint in the final space)
  put(geo, o = {}) {
    let g = geo.clone();
    g.deleteAttribute("uv");
    if (o.warp) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { _v.fromBufferAttribute(p, i); o.warp(_v); p.setXYZ(i, _v.x, _v.y, _v.z); } }
    if (!o.flat) { g.deleteAttribute("normal"); g = mergeVertices(g, 1e-4); g.computeVertexNormals(); }
    else if (!g.attributes.normal) g.computeVertexNormals();
    _e.set(o.rx || 0, o.ry || 0, o.rz || 0); _q.setFromEuler(_e);
    const s = o.s === undefined ? 1 : o.s;
    _m.compose(_v.set(o.x || 0, o.y || 0, o.z || 0), _q, _s.set(o.sx === undefined ? s : o.sx, o.sy === undefined ? s : o.sy, o.sz === undefined ? s : o.sz));
    g.applyMatrix4(_m);
    if (g.index) g = g.toNonIndexed();
    const n = g.attributes.position.count, col = new Float32Array(n * 3), pos = g.attributes.position.array, nor = g.attributes.normal.array;
    _c.set(o.color === undefined ? 0xffffff : o.color);
    for (let i = 0; i < n; i++) {
      let r = _c.r, gg = _c.g, b = _c.b;
      if (o.shade) { const t = _tint; t.r = r; t.g = gg; t.b = b; o.shade(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2], t); r = t.r; gg = t.g; b = t.b; }
      col[i * 3] = r; col[i * 3 + 1] = gg; col[i * 3 + 2] = b;
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    this.list.push(g);
    return this;
  }
  geometry() {
    if (!this.list.length) return new THREE.BufferGeometry();
    const geo = mergeGeometries(this.list, false);
    for (const g of this.list) g.dispose();
    this.list.length = 0;
    return geo;
  }
  mesh(material, name = "") {
    const m = new THREE.Mesh(this.geometry(), material); m.name = name; m.castShadow = true; m.receiveShadow = true; return m;
  }
}
const _tint = { r: 0, g: 0, b: 0 };

// Baked "hemisphere" lighting into vertex colours: darker low down and on undersides, a touch brighter on top. Gives the toy look
// even under flat light and replaces ambient occlusion.
export function bakeAO(geo, { low = -0.45, high = 0.55, dark = 0.6, under = 0.14 } = {}) {
  const p = geo.attributes.position, n = geo.attributes.normal, c = geo.attributes.color;
  for (let i = 0; i < p.count; i++) {
    const k = (dark + (1 - dark) * smooth(low, high, p.getY(i))) * (1 - under + under * (0.5 + 0.5 * n.getY(i)));
    c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k);
  }
  return geo;
}

export function canvasTex(w, h, draw, { aniso = 4, srgb = true } = {}) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = aniso; t.needsUpdate = true; return t;
}

// 2D damped spring driven by an acceleration: x'' = -k x - c x' - ax (units: metres). Sub-stepped for stability.
export class Spring2 {
  constructor(k = 60, c = 7, lim = 0.2) { this.k = k; this.c = c; this.lim = lim; this.x = 0; this.z = 0; this.vx = 0; this.vz = 0; }
  step(dt, ax, az, k = this.k, c = this.c) {
    const n = Math.ceil(dt / 0.012), h = dt / n;
    for (let i = 0; i < n; i++) {
      this.vx += (-k * this.x - c * this.vx - ax) * h; this.vz += (-k * this.z - c * this.vz - az) * h;
      this.x += this.vx * h; this.z += this.vz * h;
      const l = Math.hypot(this.x, this.z);
      if (l > this.lim) { const s = this.lim / l; this.x *= s; this.z *= s; const vr = (this.vx * this.x + this.vz * this.z) / (this.lim * this.lim); if (vr > 0) { this.vx -= this.x * vr; this.vz -= this.z * vr; } }
    }
  }
  kick(x, z) { this.vx += x; this.vz += z; }
}

// Orient a unit-height (Y axis) mesh so it spans from a to b (Vector3s).
const _up = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3();
export function spanMesh(mesh, a, b) {
  _d.subVectors(b, a); const len = _d.length() || 1e-4;
  mesh.position.addVectors(a, b).multiplyScalar(0.5); mesh.quaternion.setFromUnitVectors(_up, _d.multiplyScalar(1 / len)); mesh.scale.y = len; return len;
}
export const dispose = (root) => {
  root.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (const m of ms) { for (const k in m) { const v = m[k]; if (v && v.isTexture) v.dispose(); } m.dispose(); }
  });
};

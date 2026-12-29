// Ornament toolbox for the shrine / ruin / statue builders: carved-stone materials (procedural canvas height -> normal maps),
// mitred profile mouldings, beads and petals, weathered rock and broken blocks, turned pillars, arches and creepers.
// Everything is pushed into the ordinary world `Mesher`, so it batches and weathers like the rest of the world.
import * as THREE from "three";
import { makeStructMaterial, mulberry32, TAU, clamp, sstep } from "./world-util.js";

let LITE = false, MID = false;
export const reliefScale = () => (MID ? 0.7 : 1);   // medium gets coarser friezes and panels   // "low": profiles and arcs are thinned (the level is one per page load)
export const tier = (env) => { const t = env.level === "low" ? 0 : env.level === "medium" ? 1 : 2; LITE = t === 0; MID = t === 1; return t; };
const thin = (a, min) => (LITE && a.length > min ? a.filter((_, i) => i % 2 === 0 || i === a.length - 1) : a);

// ---------------------------------------------------------------------------------------------------- push into a Mesher
const _b = new THREE.Matrix4(), _t = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _n = new THREE.Matrix3(), _c = new THREE.Color();
const linear = new Map();
const lin = (hex) => { let c = linear.get(hex); if (!c) { _c.setHex(hex); c = [_c.r, _c.g, _c.b]; linear.set(hex, c); } return c; };

// geo = { p: [x,y,z...], n: [...], i: [...], h?: per-vertex carve height 0..1 (shades the hollows) }, T = {x,y,z,ry,rx,rz,s,sx,sy,sz}
export function put(m, geo, T, color, o) {
  o = m._o(o);
  const nv = geo.p.length / 3, ni = geo.i.length; if (!nv || !ni) return m;
  m._grow(nv, ni);
  const s = T.s == null ? 1 : T.s, sx = s * (T.sx == null ? 1 : T.sx), sy = s * (T.sy == null ? 1 : T.sy), sz = s * (T.sz == null ? 1 : T.sz);
  _e.set(T.rx || 0, T.ry || 0, T.rz || 0, "YXZ"); _q.setFromEuler(_e);
  _t.compose(_v.set(T.x || 0, T.y || 0, T.z || 0), _q, _s.set(sx, sy, sz)); _b.multiplyMatrices(m.base, _t);
  const e = _b.elements, ne = _n.getNormalMatrix(_b).elements, flip = _b.determinant() < 0;
  let y0 = 1e9, y1 = -1e9;
  if (o.aob) for (let k = 1; k < geo.p.length; k += 3) { const y = geo.p[k]; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const ih = 1 / Math.max(0.2, y1 - y0), fn = typeof color === "function", h = geo.h, noise = m.noise, ground = m.ground;
  const j = 1 + (m.rnd() - 0.5) * 2 * o.jit, base = m.nv, P = geo.p, N = geo.n, carve = o.carve == null ? 0.42 : o.carve;
  let c = fn ? null : lin(color);
  for (let k = 0; k < nv; k++) {
    const lx = P[k * 3], ly = P[k * 3 + 1], lz = P[k * 3 + 2], nx = N[k * 3], ny = N[k * 3 + 1], nz = N[k * 3 + 2];
    const wx = e[0] * lx + e[4] * ly + e[8] * lz + e[12], wy = e[1] * lx + e[5] * ly + e[9] * lz + e[13], wz = e[2] * lx + e[6] * ly + e[10] * lz + e[14];
    let ax = ne[0] * nx + ne[3] * ny + ne[6] * nz, ay = ne[1] * nx + ne[4] * ny + ne[7] * nz, az = ne[2] * nx + ne[5] * ny + ne[8] * nz;
    const il = 1 / (Math.sqrt(ax * ax + ay * ay + az * az) || 1); ax *= il; ay *= il; az *= il;
    if (fn) c = lin(color(lx, ly, lz, nx, ny, nz));
    let r = c[0] * j, g = c[1] * j, b = c[2] * j;
    const hh = wy - (ground ? ground(wx, wz) : m.by), nz3 = noise.n3(wx * 0.17, wy * 0.17, wz * 0.17);
    let shade = (1 - (o.aob ? o.aob * (1 - sstep(0, 0.4, (ly - y0) * ih)) : 0)) * (1 - 0.5 * o.gao * sstep(2.6, 0, hh)) * (1 + o.vari * nz3);
    if (h) shade *= 1 - carve + carve * 1.3 * h[k];
    const dirt = o.dirt * sstep(1.3, 0, hh) * 0.55; r += (0.16 - r) * dirt; g += (0.12 - g) * dirt; b += (0.08 - b) * dirt;
    const up = ay > 0 ? ay : 0, moss = o.moss > 0 ? o.moss * (0.1 + 0.9 * up * up + 0.55 * sstep(2.4, 0, hh)) * (0.6 + 0.5 * nz3) : 0;
    const i = base + k;
    m.Pa[i * 3] = wx; m.Pa[i * 3 + 1] = wy; m.Pa[i * 3 + 2] = wz; m.Na[i * 3] = ax; m.Na[i * 3 + 1] = ay; m.Na[i * 3 + 2] = az;
    m.Ca[i * 3] = r * shade; m.Ca[i * 3 + 1] = g * shade; m.Ca[i * 3 + 2] = b * shade;
    m.Sa[i * 4] = 0; m.Sa[i * 4 + 1] = Math.min(1, o.wet + 0.4 * sstep(2.5, 0, hh)); m.Sa[i * 4 + 2] = Math.min(1, moss); m.Sa[i * 4 + 3] = o.emit;
    m.Ua[i * 2] = 0; m.Ua[i * 2 + 1] = 0;
  }
  const I = geo.i, off = m.ni;
  for (let k = 0; k < ni; k += 3) { m.Ia[off + k] = I[k] + base; m.Ia[off + k + 1] = I[k + (flip ? 2 : 1)] + base; m.Ia[off + k + 2] = I[k + (flip ? 1 : 2)] + base; }
  m.nv += nv; m.ni += ni;
  return m;
}

export const Geo = () => ({ p: [], n: [], i: [] });
export function pushV(g, x, y, z, nx, ny, nz) { g.p.push(x, y, z); g.n.push(nx, ny, nz); return g.p.length / 3 - 1; }
// triangle wound so that it faces the stored normal of its first vertex
export function pushT(g, a, b, c) {
  const P = g.p, ax = P[b * 3] - P[a * 3], ay = P[b * 3 + 1] - P[a * 3 + 1], az = P[b * 3 + 2] - P[a * 3 + 2], bx = P[c * 3] - P[a * 3], by = P[c * 3 + 1] - P[a * 3 + 1], bz = P[c * 3 + 2] - P[a * 3 + 2];
  const d = (ay * bz - az * by) * g.n[a * 3] + (az * bx - ax * bz) * g.n[a * 3 + 1] + (ax * by - ay * bx) * g.n[a * 3 + 2];
  if (d >= 0) g.i.push(a, b, c); else g.i.push(a, c, b);
}
export const pushQ = (g, a, b, c, d) => { pushT(g, a, b, c); pushT(g, a, c, d); };

// ------------------------------------------------------------------------------------------- polygons and mouldings
export const starPoly = (n, r0, r1, rot = Math.PI / 2) => Array.from({ length: 2 * n }, (_, i) => { const a = i / (2 * n) * TAU + rot, r = i % 2 ? r1 : r0; return [Math.cos(a) * r, Math.sin(a) * r]; });
export const rectPoly = (w, d, cx = 0, cz = 0) => [[cx - w / 2, cz - d / 2], [cx + w / 2, cz - d / 2], [cx + w / 2, cz + d / 2], [cx - w / 2, cz + d / 2]];
export const ngon = (n, r, rot = Math.PI / n, cx = 0, cz = 0) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU + rot; return [cx + Math.cos(a) * r, cz + Math.sin(a) * r]; });

const polyInfo = (poly) => {
  const n = poly.length; let ar = 0; for (let i = 0; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n]; ar += a[0] * b[1] - b[0] * a[1]; }
  const sg = ar >= 0 ? 1 : -1;
  const en = poly.map((a, i) => { const b = poly[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [sg * dz / l, -sg * dx / l, l]; });
  const miter = poly.map((_, i) => { const a = en[(i + n - 1) % n], b = en[i], k = Math.max(0.3, 1 + a[0] * b[0] + a[1] * b[1]); return [(a[0] + b[0]) / k, (a[1] + b[1]) / k]; });
  return { n, en, miter };
};
// every edge of a polygon as {x,z (middle), ry (yaw facing out), len, nx, nz}; grow = outward offset
export function edges(poly, grow = 0) {
  const { n, en, miter } = polyInfo(poly);
  return poly.map((a, i) => {
    const b = poly[(i + 1) % n], ax = a[0] + miter[i][0] * grow, az = a[1] + miter[i][1] * grow, j = (i + 1) % n, bx = b[0] + miter[j][0] * grow, bz = b[1] + miter[j][1] * grow;
    return { x: (ax + bx) / 2, z: (az + bz) / 2, ax, az, bx, bz, len: Math.hypot(bx - ax, bz - az), ry: Math.atan2(en[i][0], en[i][1]), nx: en[i][0], nz: en[i][1], i };
  });
}
// sweep a moulding profile [[outward offset, height], ...] (bottom to top) round a polygon, mitred; cap closes the top
export function mould(m, poly, prof, y, color, o = {}) {
  prof = thin(thin(prof, 7), 6);
  const { n, en, miter } = polyInfo(poly), g = Geo(), np = prof.length;
  const sn = []; for (let k = 0; k < np - 1; k++) { const dr = prof[k + 1][0] - prof[k][0], dy = prof[k + 1][1] - prof[k][1], l = Math.hypot(dr, dy) || 1; sn.push([dy / l, -dr / l]); }
  const at = (k, smooth) => (smooth == null || sn[k][0] * sn[smooth][0] + sn[k][1] * sn[smooth][1] < 0.75 ? sn[k] : [(sn[k][0] + sn[smooth][0]) / 2, (sn[k][1] + sn[smooth][1]) / 2]);
  for (let k = 0; k < np - 1; k++) {
    const n0 = at(k, k > 0 ? k - 1 : null), n1 = at(k, k < np - 2 ? k + 1 : null);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, [ex, ez] = en[i];
      const V = (v, p, nn) => pushV(g, poly[v][0] + miter[v][0] * prof[p][0], prof[p][1], poly[v][1] + miter[v][1] * prof[p][0], ex * nn[0], nn[1], ez * nn[0]);
      pushQ(g, V(i, k, n0), V(j, k, n0), V(j, k + 1, n1), V(i, k + 1, n1));
    }
  }
  if (o.cap) {
    let cx = 0, cz = 0; for (const p of poly) { cx += p[0] / n; cz += p[1] / n; }
    const [off, h] = prof[np - 1], c = pushV(g, cx, h, cz, 0, 1, 0), b = g.p.length / 3;
    poly.forEach((p, i) => pushV(g, p[0] + miter[i][0] * off, h, p[1] + miter[i][1] * off, 0, 1, 0));
    for (let i = 0; i < n; i++) pushT(g, c, b + i, b + (i + 1) % n);
    if (prof[1][1] < prof[0][1]) {   // an eave is seen from underneath: close it with a soffit
      const [o0, h0] = prof[0], d = pushV(g, cx, h0, cz, 0, -1, 0), e = g.p.length / 3;
      poly.forEach((p, i) => pushV(g, p[0] + miter[i][0] * o0, h0, p[1] + miter[i][1] * o0, 0, -1, 0));
      for (let i = 0; i < n; i++) pushT(g, d, e + (i + 1) % n, e + i);
    }
  }
  return put(m, g, { y }, color, Object.assign({ aob: 0, bev: 0 }, o));
}
// plinth mouldings: flat foot, fascia, round torus (kumuda), recess, projecting band. h = total height, p = projection
export const plinthProfile = (h, p) => [[p, 0], [p, h * 0.16], [p * 0.55, h * 0.2], [p * 0.55, h * 0.3], [p * 0.85, h * 0.36], [p, h * 0.46], [p * 0.85, h * 0.57], [p * 0.45, h * 0.63], [p * 0.1, h * 0.66], [p * 0.1, h * 0.8], [p * 0.75, h * 0.82], [p * 0.75, h * 0.94], [p * 0.35, h], [0, h]];
// deep curved eave (chajja / kapota)
export const eaveProfile = (h, p) => [[0, 0], [p * 0.86, -h * 0.12], [p, -h * 0.02], [p, h * 0.14], [p * 0.82, h * 0.3], [p * 0.55, h * 0.62], [p * 0.25, h * 0.88], [0, h]];

// -------------------------------------------------------------------------------------------------------- tiny parts
const solid = (pos, idx) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); if (idx) g.setIndex(idx); const f = g.index ? g.toNonIndexed() : g; f.computeVertexNormals(); const n = f.attributes.position.count; return { p: Array.from(f.attributes.position.array), n: Array.from(f.attributes.normal.array), i: Array.from({ length: n }, (_, k) => k) }; };
export const BEAD = (() => { const g = Geo(), v = [[1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1], [0, 1, 0], [0, -1, 0]]; for (const p of v) pushV(g, p[0], p[1], p[2], p[0], p[1], p[2]); for (let k = 0; k < 4; k++) { pushT(g, k, (k + 1) % 4, 4); pushT(g, k, (k + 1) % 4, 5); } return g; })();
// lotus petal: unit wide, unit tall, bulging toward +z, tip bent out
export const PETAL = solid([-0.5, 0, 0, 0, 0, 0.22, 0.5, 0, 0, -0.42, 0.55, 0.06, 0, 0.6, 0.3, 0.42, 0.55, 0.06, 0, 1, 0.2], [0, 1, 4, 0, 4, 3, 1, 2, 5, 1, 5, 4, 3, 4, 6, 4, 5, 6]);
export const LEAF = solid([-0.5, 0, 0, 0, -0.6, 0.18, 0.5, 0, 0, 0, 0.6, 0.12], [0, 1, 3, 1, 2, 3]);
export const BLOCK = solid([-0.5, -0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, -0.5, -0.5, 0.5, -0.5, -0.5, -0.5, 0.5, 0.5, -0.5, 0.5, 0.5, 0.5, 0.5, -0.5, 0.5, 0.5], [4, 5, 6, 4, 6, 7, 1, 0, 3, 1, 3, 2, 5, 1, 2, 5, 2, 6, 0, 4, 7, 0, 7, 3, 7, 6, 2, 7, 2, 3, 0, 1, 5, 0, 5, 4]);

const flat = { aob: 0, bev: 0 };
// a row of small beads / dentils / petals round a polygon
export function beads(m, poly, off, y, spacing, r, color, o) {
  for (const e of edges(poly, off)) { const n = Math.max(1, Math.round(e.len / spacing)); for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; put(m, BEAD, { x: e.ax + (e.bx - e.ax) * t, y, z: e.az + (e.bz - e.az) * t, s: r, ry: e.ry }, color, Object.assign({}, flat, o)); } }
}
export function dentils(m, poly, off, y, spacing, w, h, d, color, o) {
  for (const e of edges(poly, off)) { const n = Math.max(1, Math.round(e.len / spacing)); for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; put(m, BLOCK, { x: e.ax + (e.bx - e.ax) * t, y, z: e.az + (e.bz - e.az) * t, sx: w, sy: h, sz: d, ry: e.ry }, color, Object.assign({}, flat, o)); } }
}
export function petals(m, poly, off, y, spacing, h, color, o = {}) {
  for (const e of edges(poly, off)) { const n = Math.max(1, Math.round(e.len / spacing)), w = e.len / n; for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; put(m, PETAL, { x: e.ax + (e.bx - e.ax) * t, y, z: e.az + (e.bz - e.az) * t, sx: w * 0.96, sy: h, sz: h * 0.45, ry: e.ry, rz: o.down ? Math.PI : 0 }, color, Object.assign({}, flat, o)); } }
}
export function petalRing(m, cx, y, cz, r, n, h, color, o = {}) {
  for (let k = 0; k < n; k++) { const a = k / n * TAU, ry = Math.PI / 2 - a; put(m, PETAL, { x: cx + Math.cos(a) * r, y, z: cz + Math.sin(a) * r, sx: TAU * r / n * 1.04, sy: h, sz: h * 0.5, ry, rx: o.lean || 0, rz: o.down ? Math.PI : 0 }, color, Object.assign({}, flat, o)); }
}

// ------------------------------------------------------------------------------------------- weathered rock and blocks
// a box with rounded, eroded edges and a noisy surface. o: res (grid metres), amp, round, chip, flat (faceted), damp(x,y,z)
export function rough(m, cx, cy, cz, sx, sy, sz, color, o = {}) {
  const res = o.res || 0.5, amp = o.amp == null ? 0.08 : o.amp, round = Math.min(o.round == null ? 0.12 : o.round, sx * 0.3, sy * 0.3, sz * 0.3), chip = o.chip || 0;
  const h = [sx / 2, sy / 2, sz / 2], size = [sx, sy, sz], noise = m.noise, f = o.freq || 1.1;
  const cnt = size.map((v) => clamp(Math.ceil(v / res), o.min || 2, 48)), g = Geo();
  const warp = (x, y, z, out) => {
    const qx = clamp(x, -h[0] + round, h[0] - round), qy = clamp(y, -h[1] + round, h[1] - round), qz = clamp(z, -h[2] + round, h[2] - round);
    let dx = x - qx, dy = y - qy, dz = z - qz; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
    const wx = cx + x, wy = cy + y, wz = cz + z;
    let d = amp * (noise.n3(wx * f, wy * f, wz * f) * 1.4 + noise.n3(wx * f * 2.7, wy * f * 2.7, wz * f * 2.7) * 0.6);
    if (o.strata) d += o.strata * (Math.abs(noise.n3(wx * 0.11, wy * 1.7, wz * 0.11)) - 0.25);
    if (chip) { const edge = (Math.abs(x) > h[0] - round * 2) + (Math.abs(y) > h[1] - round * 2) + (Math.abs(z) > h[2] - round * 2); if (edge >= 2) d -= chip * Math.max(0, noise.n3(wx * 2.3 + 7, wy * 2.3, wz * 2.3)) * 2.2; }
    if (o.damp) d *= o.damp(wx, wy, wz);
    out[0] = qx + dx * (round + d); out[1] = qy + dy * (round + d); out[2] = qz + dz * (round + d);
  };
  const a = [0, 0, 0], tmp = [0, 0, 0];
  for (let ax = 0; ax < 3; ax++) for (let sd = -1; sd <= 1; sd += 2) {
    if (o.skip && o.skip(ax, sd)) continue;
    const b = (ax + 1) % 3, c = (ax + 2) % 3, nb = cnt[b], nc = cnt[c], pts = [];
    for (let j = 0; j <= nc; j++) for (let i = 0; i <= nb; i++) { a[ax] = sd * h[ax]; a[b] = -h[b] + size[b] * i / nb; a[c] = -h[c] + size[c] * j / nc; warp(a[0], a[1], a[2], tmp); pts.push(tmp[0], tmp[1], tmp[2]); }
    const out = [0, 0, 0]; out[ax] = sd;
    const P = (k) => [pts[k * 3], pts[k * 3 + 1], pts[k * 3 + 2]];
    const cross = (p, q, r) => { const ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2], vx = r[0] - p[0], vy = r[1] - p[1], vz = r[2] - p[2]; let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; if (x * out[0] + y * out[1] + z * out[2] < 0) { x = -x; y = -y; z = -z; } return [x, y, z]; };
    if (o.flat) {
      for (let j = 0; j < nc; j++) for (let i = 0; i < nb; i++) {
        const k = j * (nb + 1) + i;
        for (const t of [[k, k + 1, k + nb + 2], [k, k + nb + 2, k + nb + 1]]) {
          const p = P(t[0]), q = P(t[1]), r = P(t[2]), n = cross(p, q, r), l = Math.hypot(n[0], n[1], n[2]) || 1;
          const v = [p, q, r].map((u) => pushV(g, u[0], u[1], u[2], n[0] / l, n[1] / l, n[2] / l)); pushT(g, v[0], v[1], v[2]);
        }
      }
    } else {
      const base = g.p.length / 3;
      for (let j = 0; j <= nc; j++) for (let i = 0; i <= nb; i++) {
        const k = j * (nb + 1) + i, p = P(k), u = P(j * (nb + 1) + Math.min(nb, i + 1)), ud = P(j * (nb + 1) + Math.max(0, i - 1)), v = P(Math.min(nc, j + 1) * (nb + 1) + i), vd = P(Math.max(0, j - 1) * (nb + 1) + i);
        const n = cross([0, 0, 0], [u[0] - ud[0], u[1] - ud[1], u[2] - ud[2]], [v[0] - vd[0], v[1] - vd[1], v[2] - vd[2]]), l = Math.hypot(n[0], n[1], n[2]) || 1;
        pushV(g, p[0], p[1], p[2], n[0] / l, n[1] / l, n[2] / l);
      }
      for (let j = 0; j < nc; j++) for (let i = 0; i < nb; i++) { const q = base + j * (nb + 1) + i; pushQ(g, q, q + 1, q + nb + 2, q + nb + 1); }
    }
  }
  return put(m, g, { x: cx, y: cy, z: cz, ry: o.ry, rx: o.rx, rz: o.rz }, color, Object.assign({ aob: 0, bev: 0 }, o.mat));
}

// ----------------------------------------------------------------------------------------------------- turned pillar
// Hoysala / rock-cut style lathe-turned column of total height H: square foot, ringed shaft, bell, cushion and abacus
export function turnedPillar(m, x, y0, z, H, r, color, o = {}) {
  const Q = o.Q == null ? 2 : o.Q, seg = Q === 2 ? 20 : Q ? 14 : 8, sq = o.foot || 0.16;
  mould(m, rectPoly(r * 2.5, r * 2.5, x, z), plinthProfile(H * sq, r * 0.22), y0, color, { cap: true, moss: 0.25 });
  const ring = (y, r0, r1, t) => [[r0, y - t], [r1, y - t * 0.55], [r1, y + t * 0.55], [r0, y + t]];
  const shaft = o.cushion
    ? [[r * 1.02, 0.16], [r * 0.96, 0.2], ...ring(0.24, r * 0.92, r * 1.08, 0.022), [r * 0.88, 0.3], [r * 0.82, 0.6], ...ring(0.64, r * 0.82, r, 0.022), [r * 0.8, 0.69], [r * 0.82, 0.71], [r * 1.22, 0.75], [r * 1.34, 0.79], [r * 1.18, 0.83], [r * 0.72, 0.86]]
    : [[r * 0.95, 0.16], [r * 1.04, 0.19], [r * 0.82, 0.22], ...ring(0.25, r * 0.82, r * 1.02, 0.018), [r * 0.66, 0.29], [r * 0.72, 0.34], [r * 1.02, 0.4], [r * 1.06, 0.44], [r * 0.9, 0.48], [r * 0.68, 0.51], ...ring(0.54, r * 0.66, r * 0.9, 0.014), ...ring(0.59, r * 0.64, r * 0.84, 0.012), [r * 0.6, 0.63], [r * 0.56, 0.72], ...ring(0.74, r * 0.56, r * 0.76, 0.012), [r * 0.6, 0.77], [r * 1.18, 0.81], [r * 1.26, 0.835], [r * 0.8, 0.855]];
  m.lathe(x, y0, z, shaft.map(([a, t]) => [a, t * H]), seg, color, { moss: 0.12, aob: 0.08, jit: 0.02 });
  mould(m, rectPoly(r * 2.4, r * 2.4, x, z), [[-r * 0.3, 0], [0, H * 0.04], [0, H * 0.075], [r * 0.12, H * 0.09], [r * 0.12, H * 0.145]], y0 + H * 0.855, color, { cap: true, moss: 0.2 });
  if (Q) {
    for (const t of [0.25, 0.74]) for (let k = 0; k < (Q === 2 ? 22 : 12); k++) { const a = k / (Q === 2 ? 22 : 12) * TAU, rr = r * (t < 0.5 ? 1.04 : 0.78); put(m, BEAD, { x: x + Math.cos(a) * rr, y: y0 + t * H, z: z + Math.sin(a) * rr, s: r * 0.075 }, color, flat); }
    if (!o.cushion) petalRing(m, x, y0 + H * 0.775, z, r * 0.74, 14, H * 0.04, color, { down: false, lean: 0.5 });
  }
}

// ------------------------------------------------------------------------------------------------------------ arches
// flat arch band in the XY plane (facing +z): points = centreline [[x,y],...], w = band width, d = depth
export function band(m, points, w, z, d, color, o = {}) {
  points = thin(points, 6);
  const g = Geo(), n = points.length;
  const nrm = points.map((_, i) => { const a = points[Math.max(0, i - 1)], b = points[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [dy / l, -dx / l]; });
  const P = (i, s) => [points[i][0] + nrm[i][0] * s * w / 2, points[i][1] + nrm[i][1] * s * w / 2];
  for (let i = 0; i < n - 1; i++) {
    const a = P(i, -1), b = P(i + 1, -1), c = P(i + 1, 1), e = P(i, 1);
    pushQ(g, pushV(g, a[0], a[1], z + d, 0, 0, 1), pushV(g, b[0], b[1], z + d, 0, 0, 1), pushV(g, c[0], c[1], z + d, 0, 0, 1), pushV(g, e[0], e[1], z + d, 0, 0, 1));
    for (const [p, q, s] of [[a, b, -1], [e, c, 1]]) { const nx = nrm[i][0] * s, ny = nrm[i][1] * s; pushQ(g, pushV(g, p[0], p[1], z, nx, ny, 0), pushV(g, q[0], q[1], z, nx, ny, 0), pushV(g, q[0], q[1], z + d, nx, ny, 0), pushV(g, p[0], p[1], z + d, nx, ny, 0)); }
  }
  return put(m, g, o.T || {}, color, Object.assign({ aob: 0, bev: 0 }, o));
}
// horseshoe (chaitya) arch centreline with the little ogee point on top
export function horseshoe(cx, cy, r, n = 36, under = 0.42, point = 0.2) {
  return Array.from({ length: n + 1 }, (_, i) => { const a = -under + i / n * (Math.PI + 2 * under), up = Math.max(0, 1 - Math.abs(a - Math.PI / 2) / 0.42); return [cx - Math.cos(a) * r, cy + Math.sin(a) * r + up * up * r * point]; });
}
// cusped (multifoil) arch between x0 and x1, springing at y, rising h
export function cusped(x0, x1, y, h, lobes = 5, n = 6) {
  const out = [], cx = (x0 + x1) / 2, w = (x1 - x0) / 2;
  for (let l = 0; l < lobes; l++) for (let k = 0; k <= n; k++) {
    if (k === 0 && l) continue;
    const t = (l + k / n) / lobes, a = Math.PI * (1 - t), bulge = Math.sin(Math.PI * k / n) * 0.11;
    out.push([cx + Math.cos(a) * w * (1 - bulge * 0.7), y + Math.sin(a) * h * (1 + bulge * 0.3) - bulge * h * 0.45 + Math.max(0, 1 - Math.abs(t - 0.5) * 7) * h * 0.14]);
  }
  return out;
}

// ----------------------------------------------------------------------------------------------------------- creepers
export function creeper(m, pts, seed, o = {}) {
  const rnd = mulberry32(seed), out = o.out || 1, cols = [0x3c6a2a, 0x4a7c30, 0x335a26, 0x5a8434];
  m.tube(pts, o.r || 0.045, 0.012, 4, 0x3a3220, { steps: pts.length * 4, cap: false, moss: 0, aob: 0, gao: 0, dirt: 0 });
  const n = o.leaves == null ? 40 : o.leaves;
  for (let k = 0; k < n; k++) {
    const t = rnd() * (pts.length - 1), i = Math.min(pts.length - 2, t | 0), f = t - i, a = pts[i], b = pts[i + 1], s = (o.size || 0.2) * (0.6 + rnd() * 0.8);
    put(m, LEAF, { x: a[0] + (b[0] - a[0]) * f + (rnd() - 0.5) * s * 2.2, y: a[1] + (b[1] - a[1]) * f + (rnd() - 0.5) * s, z: a[2] + (b[2] - a[2]) * f + out * rnd() * 0.08, s, ry: (rnd() - 0.5) * 1.4 + (out < 0 ? Math.PI : 0), rz: (rnd() - 0.5) * 2, rx: (rnd() - 0.5) * 0.7 }, cols[(rnd() * 4) | 0], { aob: 0, gao: 0, dirt: 0, moss: 0, wet: 0.6 });
  }
}
// a low clump of grass / fern blades growing out of a crevice
export function tuft(m, x, y, z, s, seed) {
  const rnd = mulberry32(seed), cols = [0x4a7a2c, 0x5c8c34, 0x3a6224];
  for (let k = 0; k < 9; k++) { const a = rnd() * TAU, lean = 0.2 + rnd() * 0.6, h = s * (0.6 + rnd() * 0.7); put(m, LEAF, { x: x + Math.cos(a) * s * 0.25, y: y + h * 0.4, z: z + Math.sin(a) * s * 0.25, sx: s * 0.16, sy: h, ry: Math.PI / 2 - a, rx: lean, s: 1 }, cols[k % 3], { aob: 0, gao: 0, dirt: 0, moss: 0 }); }
}

// ------------------------------------------------------------------------------------------- carved-stone materials
// One RGBA texture per stone: RG = normal from a canvas-painted height map, B = albedo mottling, A = pale lichen.
function stoneTexture(kind, N) {
  const cv = document.createElement("canvas"); cv.width = cv.height = N;
  const g = cv.getContext("2d", { willReadFrequently: true }), rnd = mulberry32(kind.length * 977 + kind.charCodeAt(0)), k = N / 512;
  g.fillStyle = "rgb(128,128,128)"; g.fillRect(0, 0, N, N);
  const wrap = (x, y, r, fn) => { for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { const px = x + ox, py = y + oy; if (px > -r && px < N + r && py > -r && py < N + r) fn(px, py); } };
  const blob = (x, y, r, v, a) => wrap(x, y, r, (px, py) => { const gr = g.createRadialGradient(px, py, 0, px, py, r); gr.addColorStop(0, `rgba(${v},${v},${v},${a})`); gr.addColorStop(1, `rgba(${v},${v},${v},0)`); g.fillStyle = gr; g.beginPath(); g.arc(px, py, r, 0, TAU); g.fill(); });
  const many = (n, fn) => { for (let i = 0; i < n; i++) fn(rnd() * N, rnd() * N); };
  many(170, (x, y) => blob(x, y, (14 + rnd() * 60) * k, rnd() < 0.5 ? 40 : 220, 0.2));
  if (kind === "sand") for (let y = 0; y < N; y += (4 + rnd() * 13) * k) { g.fillStyle = rnd() < 0.5 ? "rgba(60,60,60,0.2)" : "rgba(200,200,200,0.16)"; g.fillRect(0, y, N, (2 + rnd() * 6) * k); }
  many(kind === "soap" ? 900 : 2600, (x, y) => blob(x, y, (1.2 + rnd() * (kind === "granite" ? 3.4 : 2.4)) * k, rnd() < 0.55 ? 30 : 235, kind === "soap" ? 0.3 : 0.55));
  g.lineCap = "round";
  many(kind === "soap" ? 420 : 260, (x, y) => {   // chisel marks
    const a = (kind === "rock" ? 1.1 : 0.6) + (rnd() - 0.5) * 0.5, l = (6 + rnd() * 18) * k; g.lineWidth = (1 + rnd() * 1.6) * k; g.strokeStyle = rnd() < 0.7 ? "rgba(45,45,45,0.32)" : "rgba(215,215,215,0.3)";
    wrap(x, y, l, (px, py) => { g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); g.stroke(); });
  });
  many(kind === "rock" ? 26 : kind === "soap" ? 5 : 11, (x, y) => {   // cracks
    const path = [[0, 0]]; let a = rnd() * TAU, px = 0, py = 0;
    for (let s = 0; s < 7 + rnd() * 9; s++) { a += (rnd() - 0.5) * 1.1; px += Math.cos(a) * 13 * k; py += Math.sin(a) * 13 * k; path.push([px, py]); }
    g.lineWidth = (1 + rnd() * 1.8) * k; g.strokeStyle = "rgba(20,20,20,0.6)";
    wrap(x, y, 220 * k, (ox, oy) => { g.beginPath(); path.forEach((p, i) => (i ? g.lineTo(ox + p[0], oy + p[1]) : g.moveTo(ox + p[0], oy + p[1]))); g.stroke(); });
  });
  const src = g.getImageData(0, 0, N, N).data, H = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) H[i] = src[i * 4] / 255;
  // lichen / mineral stains
  g.fillStyle = "#000"; g.fillRect(0, 0, N, N);
  many(46, (x, y) => { const r = (5 + rnd() * 26) * k; for (let j = 0; j < 9; j++) blob(x + (rnd() - 0.5) * r * 1.8, y + (rnd() - 0.5) * r * 1.8, r * (0.25 + rnd() * 0.5), 255, 0.7); });
  const lic = g.getImageData(0, 0, N, N).data, out = new Uint8Array(N * N * 4), at = (x, y) => H[((y + N) % N) * N + ((x + N) % N)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, dx = (at(x + 1, y) - at(x - 1, y)) * 2.6, dy = (at(x, y + 1) - at(x, y - 1)) * 2.6, l = Math.hypot(dx, dy, 1);
    out[i * 4] = 127.5 - dx / l * 127; out[i * 4 + 1] = 127.5 - dy / l * 127; out[i * 4 + 2] = clamp(128 + (H[i] - 0.5) * 200, 0, 255); out[i * 4 + 3] = lic[i * 4];
  }
  const t = new THREE.DataTexture(out, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
const cache = new WeakMap();
// the world's weathered struct material plus a triplanar stone normal map. kind: granite | sand | soap | rock. Low quality: plain struct.
export function stoneMaterial(env, kind, o = {}) {
  const Q = tier(env); if (!Q) return env.mats.struct;
  let c = cache.get(env); if (!c) { c = { mats: new Map(), tex: new Map() }; cache.set(env, c); env.disposers.push(() => { for (const x of c.mats.values()) x.dispose(); for (const x of c.tex.values()) x.dispose(); cache.delete(env); }); }
  const key = kind + (o.polish ? "-p" : "");
  if (c.mats.has(key)) return c.mats.get(key);
  let tex = c.tex.get(kind); if (!tex) { tex = stoneTexture(kind, Q === 2 ? 512 : 256); c.tex.set(kind, tex); }
  const mat = makeStructMaterial(env.sh), base = mat.onBeforeCompile;
  const U = { uCarve: { value: tex }, uCarveP: { value: new THREE.Vector4(o.scale || (kind === "rock" ? 0.17 : 0.42), o.bump || (kind === "soap" ? 0.75 : kind === "rock" ? 1.5 : 1.1), o.polish ? 1 : 0, kind === "soap" ? 0.5 : 0.8) } };
  mat.onBeforeCompile = (s, r) => {
    base(s, r); Object.assign(s.uniforms, U);
    s.fragmentShader = s.fragmentShader
      .replace("uniform sampler2D uNzA;", "uniform sampler2D uNzA; uniform sampler2D uCarve; uniform vec4 uCarveP;")
      .replace("diffuseColor.rgb = alb_ * lit_;", /* glsl */`vec4 cx_ = texture2D(uCarve, vWP.zy * uCarveP.x), cy_ = texture2D(uCarve, vWP.xz * uCarveP.x), cz_ = texture2D(uCarve, vWP.xy * uCarveP.x);
      vec4 cv_ = cx_ * tw_.x + cy_ * tw_.y + cz_ * tw_.z;
      alb_ *= 1.0 + (cv_.b - 0.5) * 0.9 * uCarveP.w;
      alb_ = mix(alb_, vec3(0.34, 0.36, 0.27), cv_.a * uCarveP.w * (1.0 - mm_) * smoothstep(0.42, 0.7, nC_.r));
      alb_ *= mix(1.0, 0.72, smoothstep(0.55, 0.8, texture2D(uNzA, vec2((vWP.x + vWP.z) * 0.21, vWP.y * 0.035)).r) * (1.0 - tw_.y));
      diffuseColor.rgb = alb_ * lit_;`)
      .replace("roughnessFactor = mix(roughnessFactor, 0.98, mm_);", "roughnessFactor = mix(roughnessFactor, 0.34, uCarveP.z); roughnessFactor = mix(roughnessFactor, 0.98, mm_);")
      .replace("vec2(dFdx(hgt_), dFdy(hgt_)) * 2.2, faceDirection);", /* glsl */`vec2(dFdx(hgt_), dFdy(hgt_)) * 2.2, faceDirection);
      { vec2 tx_ = cx_.rg * 2.0 - 1.0, ty_ = cy_.rg * 2.0 - 1.0, tz_ = cz_.rg * 2.0 - 1.0;
        vec3 pw_ = vec3(0.0, tx_.y, tx_.x) * tw_.x + vec3(ty_.x, 0.0, ty_.y) * tw_.y + vec3(tz_.x, tz_.y, 0.0) * tw_.z;
        normal = normalize(normal + (viewMatrix * vec4(pw_ * uCarveP.y, 0.0)).xyz * (1.0 - 0.6 * mm_)); }`);
  };
  mat.customProgramCacheKey = () => "wornstone1";   // must not collide with world-carve-mat.js
  c.mats.set(key, mat);
  return mat;
}

// ------------------------------------------------------------------------------------------- painted, carved ceilings
// Nothing lights a ceiling from below, so these carry their own warm "lamp glow" as vertex emissive (no real lights).
const glow = (emit) => ({ jit: 0.04, aob: 0, gao: 0, dirt: 0, moss: 0, wet: 0, vari: 0.08, bev: 0, emit: emit * 0.5, carve: 0 });
// a lotus roundel of radius 1 hanging below y = 0: boss, two rings of petals and a beaded rim
const lotus = (rings, rim) => {
  const g = Geo(); g.h = null;
  const M = new THREE.Matrix4(), N = new THREE.Matrix3(), v = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const add = (src, x, y, z, sx, sy, sz, rx, ry) => {
    e.set(rx, ry, 0, "YXZ"); M.compose(v.set(x, y, z), q.setFromEuler(e), new THREE.Vector3(sx, sy, sz)); N.getNormalMatrix(M);
    const base = g.p.length / 3, flip = M.determinant() < 0;
    for (let k = 0; k < src.p.length; k += 3) { v.set(src.p[k], src.p[k + 1], src.p[k + 2]).applyMatrix4(M); g.p.push(v.x, v.y, v.z); v.set(src.n[k], src.n[k + 1], src.n[k + 2]).applyMatrix3(N).normalize(); g.n.push(v.x, v.y, v.z); }
    for (let k = 0; k < src.i.length; k += 3) g.i.push(base + src.i[k], base + src.i[k + (flip ? 2 : 1)], base + src.i[k + (flip ? 1 : 2)]);
  };
  for (const [n, r, len, drop, off] of rings)
    for (let k = 0; k < n; k++) { const a = (k + off) / n * TAU; add(PETAL, Math.cos(a) * r, -drop, Math.sin(a) * r, TAU * r / n * 1.25, len, len * 0.5, Math.PI / 2 - 0.18, Math.PI / 2 - a); }
  for (let k = 0; k < rim; k++) { const a = k / rim * TAU; add(BEAD, Math.cos(a) * 0.98, -0.02, Math.sin(a) * 0.98, 0.06, 0.05, 0.06, 0, -a); }
  add(BEAD, 0, -0.14, 0, 0.19, 0.14, 0.19, 0, 0);
  return g;
};
const ROUNDEL = lotus([[14, 0.56, 0.44, 0.05, 0], [9, 0.24, 0.36, 0.11, 0.5]], 20), ROUNDEL_SMALL = lotus([[10, 0.54, 0.46, 0.05, 0], [6, 0.22, 0.36, 0.11, 0.5]], 8);
// T = {x,y,z,rx,rz}: centre of the roundel on the ceiling, r its radius
export function roundel(m, T, r, o = {}) {
  const gold = o.gold || 0xe8b050, pink = o.petal || 0xc87850, rim = o.rim || 0xd8b880;
  return put(m, r < 0.6 ? ROUNDEL_SMALL : ROUNDEL, Object.assign({ s: r }, T), (x, y, z) => { const d = Math.hypot(x, z); return d < 0.3 ? gold : d < 0.82 ? pink : rim; }, glow(o.emit == null ? 0.55 : o.emit));
}
// one coffer of a flat ceiling: y is the underside of the slab; w x d the cell. Nested turned squares round a lotus.
export function coffer(m, cx, y, cz, w, d, o = {}) {
  const s = Math.min(w, d), emit = o.emit == null ? 0.42 : o.emit, lite = o.Q === 1;
  const bar = (x, yy, z, sx, sy, sz, ry, c, e) => put(m, BLOCK, { x, y: yy, z, sx, sy, sz, ry }, c, glow(e));
  bar(cx, y - 0.008, cz, w, 0.012, d, 0, o.back || 0x8a4630, emit * 0.8);
  // ribs between coffers
  for (const k of [-1, 1]) { bar(cx + k * (w / 2 - 0.07), y - 0.075, cz, 0.14, 0.15, d, 0, 0xb0946a, emit * 0.6); bar(cx, y - 0.074, cz + k * (d / 2 - 0.07), w - 0.28, 0.148, 0.14, 0, 0xb0946a, emit * 0.6); }
  const frames = [[s - 0.46, 0, 0.11, 0xd8ac68], [(s - 0.46) * 0.72, Math.PI / 4, 0.085, 0x9c5a38], [(s - 0.46) * 0.52, 0, 0.06, 0xd8b880]];
  frames.forEach(([side, ang, depth, col], i) => {
    if (lite && i === 1) return;
    for (let k = 0; k < 4; k++) { const a = ang + k * Math.PI / 2; bar(cx + Math.cos(a) * side / 2, y - depth / 2, cz + Math.sin(a) * side / 2, side + 0.07, depth, 0.07, a + Math.PI / 2, col, emit * (0.9 + i * 0.18)); }
  });
  roundel(m, { x: cx, y: y - 0.015, z: cz }, (s - 0.46) * 0.25, { emit: emit * 1.5 });
  if (!lite) for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(m, BEAD, { x: cx + sx * (s - 0.46) * 0.37, y: y - 0.03, z: cz + sz * (s - 0.46) * 0.37, sx: 0.09, sy: 0.05, sz: 0.09 }, 0xe8b050, glow(emit));
}

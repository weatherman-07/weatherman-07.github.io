// Stone-carving kit for the temples: mitred profile mouldings, lofted / extruded sculpture primitives, carved prototypes (deities,
// guardians, miniature shrines, kudu arches, pilasters, friezes, pillars) and the instancer that repeats them. Detail scales with quality.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Mesher, TAU, mulberry32 } from "./world-util.js";

let LV = 2;                                   // 2 high, 1 medium, 0 low
export const setLevel = (level) => { LV = level === "low" ? 0 : level === "medium" ? 1 : 2; };
export const detail = () => LV;
const pick = (lo, mid, hi) => (LV === 0 ? lo : LV === 1 ? mid : hi);

// muted, weathered temple palette: stone first, pigments faded to a memory of themselves
export const P = {
  granite: 0x8d8272, graniteD: 0x655c50, graniteL: 0xa89b86, lime: 0xc2b498, sand: 0xab8f6e, terra: 0x97654e,
  ochre: 0xae8a4c, red: 0x8d4636, green: 0x647864, blue: 0x5b6f7c, roof: 0x776a5a, gilt: 0xb0893a, dark: 0x1a1410, wood: 0x4a3425, skin: 0xc6b294,
};

// -------------------------------------------------------------------------------------------------------------- the pen
// Draws primitives in local units into a Mesher, under a translate / yaw / non-uniform scale frame.
const attr = (a) => ({ count: a.length / 3, getX: (i) => a[i * 3], getY: (i) => a[i * 3 + 1], getZ: (i) => a[i * 3 + 2] });
export class Pen {
  constructor(m, x = 0, y = 0, z = 0, ry = 0, sx = 1, sy = sx, sz = sx, o = null) { Object.assign(this, { m, x, y, z, ry, sx, sy, sz, o }); }
  // child frame at a local position
  at(x, y, z, ry = 0, sx = 1, sy = sx, sz = sx) {
    const c = Math.cos(this.ry), s = Math.sin(this.ry), px = x * this.sx, pz = z * this.sz;
    return new Pen(this.m, this.x + px * c + pz * s, this.y + y * this.sy, this.z - px * s + pz * c, this.ry + ry, this.sx * sx, this.sy * sy, this.sz * sz, this.o);
  }
  raw(pos, nrm, idx, col, o) {
    const c = Math.cos(this.ry), s = Math.sin(this.ry), { sx, sy, sz } = this;
    for (let i = 0; i < pos.length; i += 3) {
      const px = pos[i] * sx, py = pos[i + 1] * sy, pz = pos[i + 2] * sz, nx = nrm[i] / sx, ny = nrm[i + 1] / sy, nz = nrm[i + 2] / sz, l = 1 / (Math.hypot(nx, ny, nz) || 1);
      pos[i] = this.x + px * c + pz * s; pos[i + 1] = this.y + py; pos[i + 2] = this.z - px * s + pz * c;
      nrm[i] = (nx * c + nz * s) * l; nrm[i + 1] = ny * l; nrm[i + 2] = (nz * c - nx * s) * l;
    }
    this.m.geom({ attributes: { position: attr(pos), normal: attr(nrm) }, index: { count: idx.length, getX: (i) => idx[i] } }, 0, 0, 0, col, Object.assign({ bev: 0 }, this.o, o));
    return this;
  }
  // stacked elliptical rings [y, rx, rz = rx, cx = 0, cz = 0] joined into a surface of revolution-like shape
  loft(rings, seg, col, o = {}) {
    const pos = [], nrm = [], idx = [], rot = o.rot || 0, flat = !!o.flat, mod = o.mod || null;
    const R = rings.map((r) => [r[0], r[1], r[2] == null ? r[1] : r[2], r[3] || 0, r[4] || 0]);
    const tri = (a, b, c) => {
      const ux = pos[b * 3] - pos[a * 3], uy = pos[b * 3 + 1] - pos[a * 3 + 1], uz = pos[b * 3 + 2] - pos[a * 3 + 2], vx = pos[c * 3] - pos[a * 3], vy = pos[c * 3 + 1] - pos[a * 3 + 1], vz = pos[c * 3 + 2] - pos[a * 3 + 2];
      const d = (uy * vz - uz * vy) * nrm[a * 3] + (uz * vx - ux * vz) * nrm[a * 3 + 1] + (ux * vy - uy * vx) * nrm[a * 3 + 2];
      if (d >= 0) idx.push(a, b, c); else idx.push(a, c, b);
    };
    const V = (x, y, z, nx, ny, nz) => { pos.push(x, y, z); nrm.push(nx, ny, nz); return pos.length / 3 - 1; };
    const point = (r, a) => { const k = mod ? mod(a) : 1; return [r[3] + Math.cos(a) * r[1] * k, r[0], r[4] + Math.sin(a) * r[2] * k]; };
    for (let i = 0; i < R.length - 1; i++) {
      const A = R[i], B = R[i + 1], dy = B[0] - A[0], dr = (B[1] + B[2] - A[1] - A[2]) / 2, l = Math.hypot(dy, dr) || 1, nr = dy / l, ny = -dr / l;
      const normal = (a, r) => { const nx = Math.cos(a) / Math.max(1e-3, r[1]), nz = Math.sin(a) / Math.max(1e-3, r[2]), k = 1 / (Math.hypot(nx, nz) || 1); return [nx * k * nr, ny, nz * k * nr]; };
      for (let j = 0; j < seg; j++) {
        const a0 = rot + j / seg * TAU, a1 = rot + (j + 1) / seg * TAU, am = (a0 + a1) / 2;
        const n0 = normal(flat ? am : a0, A), n1 = normal(flat ? am : a1, A);
        const q = [[point(A, a0), n0], [point(A, a1), n1], [point(B, a1), n1], [point(B, a0), n0]].map(([p, n]) => V(p[0], p[1], p[2], n[0], n[1], n[2]));
        tri(q[0], q[1], q[2]); tri(q[0], q[2], q[3]);
      }
    }
    for (const [r, ny, on] of [[R[0], -1, o.base === true], [R[R.length - 1], 1, o.top !== false]]) {
      if (!on || r[1] < 0.006) continue;
      const c = V(r[3], r[0], r[4], 0, ny, 0), ids = [];
      for (let j = 0; j <= seg; j++) { const p = point(r, rot + j / seg * TAU); ids.push(V(p[0], p[1], p[2], 0, ny, 0)); }
      for (let j = 0; j < seg; j++) tri(c, ids[j], ids[j + 1]);
    }
    return this.raw(pos, nrm, idx, col, o.o);
  }
  // square-section stack: rings [y, halfX, halfZ?, cx?, cz?]
  sq(rings, col, o = {}) {
    const k = Math.SQRT2;
    return this.loft(rings.map((r) => [r[0], r[1] * k, (r[2] == null ? r[1] : r[2]) * k, r[3], r[4]]), 4, col, Object.assign({ rot: Math.PI / 4, flat: true }, o));
  }
  box(cx, cy, cz, w, h, d, col, o) { return this.sq([[cy - h / 2, w / 2, d / 2, cx, cz], [cy + h / 2, w / 2, d / 2, cx, cz]], col, { base: true, o }); }
  // a limb: round section swept along a polyline with per-point radius
  tube(pts, radii, sides, col, o) {
    const pos = [], nrm = [], idx = [], n = pts.length, V3 = THREE.Vector3;
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], t = new V3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      const u = new V3(0, 0, 1); if (Math.abs(t.z) > 0.9) u.set(1, 0, 0);
      const v = new V3().crossVectors(t, u).normalize(); u.crossVectors(v, t).normalize();
      const r = Array.isArray(radii) ? radii[i] : radii;
      for (let k = 0; k <= sides; k++) { const g = k / sides * TAU, dx = u.x * Math.cos(g) + v.x * Math.sin(g), dy = u.y * Math.cos(g) + v.y * Math.sin(g), dz = u.z * Math.cos(g) + v.z * Math.sin(g); pos.push(pts[i][0] + dx * r, pts[i][1] + dy * r, pts[i][2] + dz * r); nrm.push(dx, dy, dz); }
    }
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < sides; k++) { const q = i * (sides + 1) + k, w = q + sides + 1; idx.push(q, w + 1, w, q, q + 1, w + 1); }
    return this.raw(pos, nrm, idx, col, o);
  }
  ball(cx, cy, cz, rx, ry, rz, col, ws = 8, hs = 5, o) {
    const pos = [], nrm = [], idx = [];
    for (let j = 0; j <= hs; j++) { const th = j / hs * Math.PI, y = Math.cos(th), r = Math.sin(th); for (let i = 0; i <= ws; i++) { const ph = i / ws * TAU, x = Math.cos(ph) * r, z = Math.sin(ph) * r; pos.push(cx + x * rx, cy + y * ry, cz + z * rz); const nx = x / rx, ny = y / ry, nz = z / rz, l = Math.hypot(nx, ny, nz) || 1; nrm.push(nx / l, ny / l, nz / l); } }
    for (let j = 0; j < hs; j++) for (let i = 0; i < ws; i++) { const a = j * (ws + 1) + i, b = a + ws + 1; if (j > 0) idx.push(a, a + 1, b + 1); if (j < hs - 1) idx.push(a, b + 1, b); }
    return this.raw(pos, nrm, idx, col, o);
  }
  // flat outline [[x,y],...] given a thickness from z0 to z1 (front faces +z); the back is left open unless o.back
  extrude(outline, z0, z1, col, o = {}) {
    const pos = [], nrm = [], idx = [], pts = outline.map((p) => new THREE.Vector2(p[0], p[1]));
    let area = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a.x * b.y - b.x * a.y; }
    if (area < 0) pts.reverse();
    const faces = THREE.ShapeUtils.triangulateShape(pts.slice(), []);
    const cap = (z, nz) => { const b = pos.length / 3; for (const p of pts) { pos.push(p.x, p.y, z); nrm.push(0, 0, nz); } for (const f of faces) { const A = pts[f[0]], B = pts[f[1]], C = pts[f[2]], ccw = (B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x) > 0; if (ccw === nz > 0) idx.push(b + f[0], b + f[1], b + f[2]); else idx.push(b + f[0], b + f[2], b + f[1]); } };
    cap(z1, 1); if (o.back) cap(z0, -1);
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], c = pts[(i + 1) % pts.length], l = Math.hypot(c.x - a.x, c.y - a.y) || 1, nx = (c.y - a.y) / l, ny = -(c.x - a.x) / l, b = pos.length / 3;
      pos.push(a.x, a.y, z0, c.x, c.y, z0, c.x, c.y, z1, a.x, a.y, z1); for (let k = 0; k < 4; k++) nrm.push(nx, ny, 0);
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    return this.raw(pos, nrm, idx, col, o.o);
  }
  // mitred moulding: profile [[outward, y], ...] (bottom to top) swept along a plan polyline [[x,z],...].
  // Order the path so that "outward" is to the left of travel: front edge heading +x, right edge heading -z, and so on.
  sweep(path, closed, profile, col, o = {}) {
    const pos = [], nrm = [], idx = [], n = path.length, E = closed ? n : n - 1;
    const en = []; for (let e = 0; e < E; e++) { const a = path[e], b = path[(e + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; en.push([-dz / l, dx / l]); }
    const miter = path.map((_, i) => { const p = closed ? en[(i - 1 + E) % E] : en[i - 1], q = closed ? en[i % E] : en[i]; if (!p) return q; if (!q) return p; const k = 1 / Math.max(0.3, 1 + p[0] * q[0] + p[1] * q[1]); return [(p[0] + q[0]) * k, (p[1] + q[1]) * k]; });
    const sn = []; for (let i = 0; i < profile.length - 1; i++) { const dp = profile[i + 1][0] - profile[i][0], dy = profile[i + 1][1] - profile[i][1], l = Math.hypot(dp, dy) || 1; sn.push([dy / l, -dp / l]); }
    const smooth = (i, j) => { const a = sn[i], b = sn[j]; if (!b || a[0] * b[0] + a[1] * b[1] < 0.6) return a; const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
    for (let i = 0; i < profile.length - 1; i++) {
      const n0 = smooth(i, i - 1), n1 = smooth(i, i + 1);
      for (let e = 0; e < E; e++) {
        const j = (e + 1) % n, b = pos.length / 3;
        for (const [v, pr, nn] of [[e, profile[i], n0], [j, profile[i], n0], [j, profile[i + 1], n1], [e, profile[i + 1], n1]]) { pos.push(path[v][0] + miter[v][0] * pr[0], pr[1], path[v][1] + miter[v][1] * pr[0]); nrm.push(en[e][0] * nn[0], nn[1], en[e][1] * nn[0]); }
        idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      }
    }
    if (!closed && o.caps !== false) for (const [v, dir] of [[0, -1], [n - 1, 1]]) {   // end sections of an open run
      const e = en[v === 0 ? 0 : E - 1], tx = e[1] * dir, tz = -e[0] * dir;
      for (let i = 0; i < profile.length - 1; i++) {
        const b = pos.length / 3, A = profile[i], B = profile[i + 1];
        for (const [pr, y] of [[0, A[1]], [A[0], A[1]], [B[0], B[1]], [0, B[1]]]) { pos.push(path[v][0] + miter[v][0] * pr, y, path[v][1] + miter[v][1] * pr); nrm.push(tx, 0, tz); }
        const ux = pos[(b + 1) * 3] - pos[b * 3], uz = pos[(b + 1) * 3 + 2] - pos[b * 3 + 2], wy = pos[(b + 2) * 3 + 1] - pos[b * 3 + 1];
        if (-uz * wy * tx + ux * wy * tz >= 0) idx.push(b, b + 1, b + 2, b, b + 2, b + 3); else idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
      }
    }
    return this.raw(pos, nrm, idx, col, o.o);
  }
  // moulding round a w x d rectangle centred at (cx, cz), profile heights relative to y
  ring(cx, y, cz, w, d, profile, col, o) {
    const hw = w / 2, hd = d / 2;
    return this.sweep([[cx - hw, cz + hd], [cx + hw, cz + hd], [cx + hw, cz - hd], [cx - hw, cz - hd]], true, profile.map(([p, h]) => [p, y + h]), col, o);
  }
}
export const pen = (m, o) => new Pen(m, 0, 0, 0, 0, 1, 1, 1, o);
// on "low" the masonry loses its chamfers and subdivisions (a sixth of the triangles for the same silhouette)
export const lean = (m) => { if (LV === 0) { const box = m.box; m.box = (cx, cy, cz, sx, sy, sz, c, o) => box.call(m, cx, cy, cz, sx, sy, sz, c, Object.assign({}, o, { bev: 0, seg: 1000 })); } return m; };
// a seeded stream skipped ahead, so that collidable rubble keeps its positions however much carving is added before it
export const stream = (seed, skip) => { const r = mulberry32(seed); for (let i = 0; i < skip; i++) r(); return r; };

// ----------------------------------------------------------------------------------------------------- moulding profiles
// curved drooping eave (kapota), `w` = projection, `h` = height
export const kapota = (w, h) => (LV === 0 ? [[0, 0], [w, h * 0.15], [w * 0.55, h * 0.7], [0, h]]
  : [[0, 0], [w * 0.2, h * 0.04], [w * 0.2, h * 0.2], [w * 0.92, h * 0.16], [w, h * 0.3], [w * 0.93, h * 0.48], [w * 0.7, h * 0.68], [w * 0.42, h * 0.8], [w * 0.36, h * 0.86], [w * 0.36, h], [0, h]]);
// plinth mouldings (adhishthana): upana, jagati, rounded kumuda, recessed kantha, pattika. total height h, max projection w
export const plinth = (w, h) => (LV === 0 ? [[w, 0], [w, h * 0.3], [w * 0.4, h * 0.5], [w * 0.4, h * 0.82], [w * 0.65, h * 0.82], [w * 0.65, h], [0, h]]
  : [[w, 0], [w, h * 0.14], [w * 0.8, h * 0.16], [w * 0.8, h * 0.38], [w * 0.62, h * 0.4], [w * 0.84, h * 0.46], [w * 0.9, h * 0.52], [w * 0.84, h * 0.59], [w * 0.62, h * 0.65], [w * 0.22, h * 0.66], [w * 0.22, h * 0.8], [w * 0.6, h * 0.82], [w * 0.6, h * 0.93], [w * 0.38, h * 0.93], [w * 0.38, h], [0, h]]);

// ------------------------------------------------------------------------------------------------------------ sculpture
// A carved figure on a lotus seat, about 1.45 units tall, facing +z. kind: deity | four | guard | devi | seated
export function carveFigure(q, kind, c = {}, d = LV) {
  if (LV === 0) {
    q.loft([[0, 0.24, 0.16], [0.62, 0.11, 0.08]], 4, c.cloth || P.red, { top: false });
    q.loft([[0.62, 0.11, 0.08], [0.95, 0.18, 0.09], [1.0, 0.05]], 4, c.skin || P.skin, { top: false });
    q.ball(0, 1.11, 0, 0.09, 0.11, 0.09, c.skin || P.skin, 4, 3);
    q.loft([[1.18, 0.11], [1.47, 0.01]], 4, c.crown || c.gold || P.gilt, { top: false });
    return;
  }
  const pick = (lo, mid, hi) => (d === 0 ? lo : d === 1 ? mid : hi);
  const skin = c.skin || P.skin, cloth = c.cloth || P.red, gold = c.gold || P.gilt, crown = c.crown || gold, halo = c.halo || P.sand;
  const seg = pick(5, 5, 5), limb = pick(3, 4, 4), seat = kind === "seated";
  if (kind !== "guard") q.loft(d === 0 ? [[0, 0.27, 0.18], [0.13, 0.25, 0.17]] : [[0, 0.25, 0.17], [0.035, 0.29, 0.2], [0.07, 0.22, 0.15], [0.12, 0.28, 0.19], [0.135, 0.22, 0.15]], seg, P.lime);
  else q.sq([[0, 0.34, 0.2], [0.09, 0.3, 0.17], [0.12, 0.27, 0.15]], P.graniteL);
  const up = seat ? q.at(0, -0.36, 0) : q, hip = kind === "devi" ? 0.04 : 0, head = kind === "devi" ? -0.02 : 0, bulk = kind === "guard" ? 1.2 : kind === "devi" ? 0.88 : 1;
  const L = (a, r, col, sides = limb) => q.tube(a, r, sides, col);
  if (seat) {
    q.sq([[0.1, 0.24, 0.15], [0.24, 0.2, 0.13]], P.lime);
    L([[0.07, 0.25, 0], [0.29, 0.25, 0.09], [0.0, 0.24, 0.17]], [0.08, 0.065, 0.035], cloth);
    L([[-0.07, 0.25, 0], [-0.2, 0.24, 0.15], [-0.18, 0.04, 0.2]], [0.08, 0.06, 0.032], cloth);
  } else {
    if (kind === "guard") { L([[-0.09, 0.56, 0], [-0.21, 0.42, 0.13], [-0.21, 0.19, 0.1]], [0.075, 0.055, 0.036], skin); L([[0.09, 0.56, 0], [0.13, 0.35, 0.01], [0.14, 0.13, 0]], [0.075, 0.055, 0.038], skin); }
    else for (const s of [-1, 1]) L([[s * 0.075 + hip, 0.55, 0], [s * 0.078, 0.34, 0.012], [s * 0.082, 0.13, 0]], [0.066, 0.048, 0.032], kind === "devi" ? cloth : skin);
    for (const s of [-1, 1]) if (d) q.ball(s * (kind === "guard" && s < 0 ? 0.2 : 0.085), kind === "guard" && s < 0 ? 0.17 : 0.14, 0.05, 0.042, 0.025, 0.07, skin, 4, 2);
    const hem = kind === "devi" ? 0.19 : kind === "guard" ? 0.4 : 0.32;
    q.loft([[hem, 0.125 * bulk, 0.09 * bulk], [hem + 0.05, 0.13 * bulk, 0.093 * bulk], [0.5, 0.158 * bulk, 0.112 * bulk, hip], [0.6, 0.138 * bulk, 0.1, hip]], seg, cloth);
    if (d > 1) q.extrude([[hip - 0.028, 0.6], [hip + 0.028, 0.6], [0.055, hem - 0.07], [-0.055, hem - 0.07]], 0.08, 0.122, P.ochre);
  }
  up.loft([[0.575, 0.152 * bulk, 0.112, hip], [0.605, 0.162 * bulk, 0.118, hip], [0.635, 0.135 * bulk, 0.1, hip]], seg, gold, { top: false });
  up.loft([[0.62, 0.118 * bulk, 0.085, hip], [0.7, 0.103 * bulk, 0.075, hip * 0.6], [0.8, 0.135 * bulk, 0.098], [0.89, 0.17 * bulk, 0.105], [0.95, 0.172 * bulk, 0.088], [0.99, 0.07, 0.06]], seg, skin);
  up.loft([[0.98, 0.045], [1.05, 0.042, 0.042, head]], limb, skin, { top: false });
  up.ball(head, 1.12, 0.005, 0.084, 0.1, 0.09, skin, pick(5, 6, 7), pick(3, 4, 4));
  if (d) {
    up.tube([[-0.1, 0.97, 0.06], [-0.055, 0.9, 0.1], [0, 0.865, 0.112], [0.055, 0.9, 0.1], [0.1, 0.97, 0.06]], 0.017, 4, gold);
    for (const s of [-1, 1]) { up.ball(head + s * 0.096, 1.085, 0, 0.026, 0.038, 0.022, gold, 4, 2); up.ball(s * 0.175 * bulk, 0.945, 0, 0.05, 0.04, 0.05, gold, 4, 2); }
    if (kind === "devi") for (const s of [-1, 1]) up.ball(s * 0.06, 0.865, 0.075, 0.053, 0.05, 0.05, skin, 6, 4);
    if (kind === "guard") up.box(head, 1.078, 0.085, 0.075, 0.016, 0.014, P.dark);
  }
  if (kind === "devi") { up.ball(head - 0.03, 1.21, -0.055, 0.085, 0.072, 0.075, P.wood, pick(5, 7, 7), pick(3, 4, 4)); up.loft([[1.175, 0.093, 0.088, head], [1.21, 0.085, 0.078, head], [1.25, 0.015, 0.015, head]], seg, crown, { top: false }); }
  else up.loft(d === 0 ? [[1.17, 0.1], [1.45, 0.02]]
    : [[1.172, 0.102, 0.095], [1.2, 0.11, 0.102], [1.215, 0.078, 0.073], [1.27, 0.073, 0.068], [1.285, 0.087, 0.08], [1.31, 0.058, 0.054], [1.39, 0.045, 0.041], [1.47, 0.006]], seg, crown);
  // arms
  const arm = (a, b, d) => { up.tube([a, b, d], [0.047 * bulk, 0.037, 0.027], limb, skin); if (d) { up.ball(d[0], d[1], d[2], 0.033, 0.045, 0.026, skin, 4, 2); up.ball((b[0] + d[0]) / 2, (b[1] + d[1]) / 2, (b[2] + d[2]) / 2, 0.04, 0.022, 0.04, gold, 4, 2); } };
  if (kind === "guard") {
    up.tube([[-0.2, 0.2, 0.17], [-0.17, 0.76, 0.16]], [0.04, 0.028], limb, P.graniteD); up.ball(-0.2, 0.2, 0.17, 0.095, 0.11, 0.095, P.graniteD, 8, 5);
    arm([-0.2, 0.93, 0], [-0.3, 0.74, 0.05], [-0.17, 0.77, 0.16]); arm([0.2, 0.93, 0], [0.34, 0.78, 0.03], [0.27, 0.99, 0.1]);
  } else if (kind === "devi") {
    arm([-0.14, 0.93, 0], [-0.27, 0.8, 0.04], [-0.2, 1.02, 0.1]); arm([0.14, 0.93, 0], [0.22, 0.72, 0.0], [0.23, 0.5, 0.04]);
    if (d) { up.ball(-0.2, 1.085, 0.11, 0.045, 0.06, 0.045, P.terra, 6, 4); up.ball(-0.2, 1.05, 0.11, 0.065, 0.02, 0.065, P.green, 6, 3); }
  } else {
    arm([-0.17, 0.93, 0], [-0.26, 0.73, 0.02], [-0.19, 0.82, 0.14]);
    arm([0.17, 0.93, 0], [0.25, 0.73, 0.01], seat ? [0.21, 0.62, 0.12] : [0.2, 0.55, 0.07]);
    if (kind === "four" || seat) for (const s of [-1, 1]) { arm([s * 0.15, 0.93, -0.04], [s * 0.31, 0.86, -0.04], [s * 0.3, 1.05, -0.01]); if (d) up.ball(s * 0.3, 1.12, -0.01, 0.055, 0.055, 0.022, gold, 6, 2); }
  }
  // prabhavali: the flaming arch behind the image
  if (d && kind !== "devi") {
    const N = pick(6, 7, 8), pts = [];
    for (let i = 0; i <= N; i++) { const a = -0.42 + (Math.PI + 0.84) * i / N; pts.push([Math.cos(a) * 0.39, 0.88 + Math.sin(a) * 0.67, -0.085]); }
    up.tube(pts, 0.028, 4, halo);
    if (d > 1) for (let i = 2; i < N; i += 2) { const p = pts[i]; up.tube([p, [p[0] * 1.2, 0.88 + (p[1] - 0.88) * 1.13, -0.085]], [0.032, 0.004], 3, halo); }
  }
}

// horseshoe outline used by kudu arches, gables and shrine roofs: width 2 r, centre height cy, with flared feet at y = 0
export function horseshoe(r, cy, foot, n = 10) {
  const pts = [[foot, 0]];
  for (let i = 0; i <= n; i++) { const a = -0.55 + (Math.PI + 1.1) * i / n; pts.push([Math.cos(a) * r, cy + Math.sin(a) * r]); }
  pts.push([-foot, 0]);
  return pts;
}
// kudu / nasi: the small horseshoe window that punctuates every eave. width 1, height ~0.95
export function carveKudu(q, c = P.lime) {
  if (LV === 0) { q.extrude([[-0.5, 0], [0.5, 0], [0.2, 0.75], [0, 0.95], [-0.2, 0.75]], -0.04, 0.08, c); return; }
  q.extrude(horseshoe(0.38, 0.42, 0.5, pick(5, 6, 6)), -0.06, 0.07, c);
  q.extrude(horseshoe(0.24, 0.42, 0.22, pick(4, 5, 5)), 0.06, 0.1, P.dark);
  if (!LV) return;
  q.ball(0, 0.42, 0.09, 0.11, 0.13, 0.08, P.sand, 4, 3);
  q.tube([[0, 0.79, 0.02], [0, 1.0, 0.03]], [0.09, 0.008], 4, c);
}
// pilaster, 1 high x 1 wide (scale to fit): base, shaft, pot capital, abacus and corbel
export function carvePilaster(q, c = P.graniteL) {
  if (LV === 0) { q.sq([[0, 0.34, 0.32], [0.84, 0.3, 0.28]], c, { top: false }); q.sq([[0.84, 0.3, 0.28], [1, 0.66, 0.46]], c); return; }
  q.sq([[0, 0.52, 0.45], [0.055, 0.52, 0.45], [0.065, 0.4, 0.36], [0.105, 0.46, 0.4], [0.12, 0.32, 0.3]], c);
  q.sq([[0.11, 0.31, 0.3], [0.7, 0.3, 0.29]], c);
  if (!LV) { q.sq([[0.7, 0.3], [0.86, 0.55, 0.45], [1, 0.62, 0.45]], c); return; }
  q.loft([[0.7, 0.34], [0.73, 0.34], [0.76, 0.47, 0.4], [0.825, 0.26], [0.87, 0.54, 0.45]], pick(4, 5, 5), c);
  q.sq([[0.87, 0.55, 0.46], [0.915, 0.58, 0.48]], c);
  q.extrude([[-0.42, 0.915], [0.42, 0.915], [0.78, 0.97], [0.78, 1.0], [-0.78, 1.0], [-0.78, 0.97]], -0.28, 0.32, c);
}
// miniature shrines of the hara, ~1 wide, ~0.75 deep, ~1.05 tall. kuta = square corner pavilion, shala = wagon-roofed, panjara = narrow gabled
export function carveShrine(q, kind, c = P.lime, roof = P.roof) {
  const hw = kind === "shala" ? 0.46 : kind === "panjara" ? 0.3 : 0.34, hd = 0.28;
  if (LV === 0) {
    q.sq([[0, hw, hd], [0.5, hw - 0.04, hd - 0.04]], c, { top: false }); q.sq([[0.5, hw + 0.1, hd + 0.1], [0.62, hw, hd]], c, { top: false });
    q.sq(kind === "shala" ? [[0.62, hw, hd], [0.95, hw - 0.06, 0.04]] : [[0.62, hw, hd], [1.1, 0.03]], roof);
    return;
  }
  q.sq([[0, hw + 0.06, hd + 0.06], [0.05, hw + 0.06, hd + 0.06], [0.07, hw, hd], [0.09, hw + 0.04, hd + 0.04], [0.12, hw - 0.04, hd - 0.04]], c);
  q.sq([[0.11, hw - 0.05, hd - 0.05], [0.46, hw - 0.05, hd - 0.05]], c);
  if (LV) for (const s of [-1, 1]) for (const f of [1]) q.sq([[0.11, 0.035, 0.035, s * (hw - 0.05), f * (hd - 0.05)], [0.4, 0.028, 0.028, s * (hw - 0.05), f * (hd - 0.05)], [0.46, 0.065, 0.065, s * (hw - 0.05), f * (hd - 0.05)]], c, { top: false });
  q.extrude([[-0.13, 0.13], [0.13, 0.13], [0.13, 0.36], [0.07, 0.42], [-0.07, 0.42], [-0.13, 0.36]], hd - 0.08, hd - 0.035, P.dark);
  if (LV) { q.ball(0, 0.25, hd - 0.02, 0.055, 0.09, 0.035, P.skin, 5, 3); q.ball(0, 0.37, hd - 0.02, 0.035, 0.042, 0.032, P.skin, 4, 3); }
  q.sq([[0.46, hw - 0.04, hd - 0.04], [0.47, hw + 0.11, hd + 0.11], [0.5, hw + 0.12, hd + 0.12], [0.55, hw + 0.06, hd + 0.06], [0.58, hw - 0.05, hd - 0.05]], c);
  q.sq([[0.57, hw - 0.1, hd - 0.09], [0.66, hw - 0.1, hd - 0.09]], P.sand);
  if (kind === "shala") {
    const n = pick(4, 6, 9), half = [];
    for (let i = 0; i <= n; i++) { const t = i / n; half.push([Math.cos(t * Math.PI / 2 - 0.35 * (1 - t)) * 0.33, 0.66 + 0.09 * (1 - t) + Math.sin(t * Math.PI / 2 - 0.35 * (1 - t)) * 0.27]); }
    const sec = half.concat(half.slice(0, -1).reverse().map(([x, y]) => [-x, y]));
    q.at(0, 0, 0, Math.PI / 2).extrude(sec, -hw + 0.02, hw - 0.02, roof, { back: true });
    for (const s of [-1, 1]) q.at(s * (hw - 0.01), 0.62, 0, s * Math.PI / 2, 0.62, 0.48, 0.5).extrude(horseshoe(0.38, 0.42, 0.52, 7), -0.05, 0.05, c);
    if (LV) for (const x of [-0.22, 0, 0.22]) q.at(x, 0, 0).loft([[0.91, 0.045], [0.96, 0.062], [1.01, 0.022], [1.1, 0.004]], 5, P.gilt, { o: { moss: 0 } });
  } else if (kind === "panjara") {
    q.at(0, 0.6, 0.06, 0, 0.72, 0.58, 1).extrude(horseshoe(0.4, 0.42, 0.52, pick(5, 7, 10)), -0.3, 0.2, roof);
    q.at(0, 0.65, 0.27, 0, 0.42, 0.4, 0.6).extrude(horseshoe(0.3, 0.42, 0.32, 7), -0.02, 0.05, P.dark);
    q.tube([[0, 1.05, 0.02], [0, 1.2, 0.02]], [0.05, 0.005], 4, P.gilt);
  } else {
    q.sq(LV === 0 ? [[0.66, hw + 0.04], [0.98, 0.04]] : [[0.66, hw - 0.02, hd - 0.0], [0.7, hw + 0.07, hd + 0.07], [0.76, hw + 0.06, hd + 0.06], [0.86, hw - 0.03, hd - 0.03], [0.94, hw * 0.55, hd * 0.55], [0.98, 0.06, 0.06]], roof);
    q.loft([[0.97, 0.05], [1.0, 0.075], [1.04, 0.075], [1.07, 0.025], [1.1, 0.04], [1.19, 0.004]], pick(4, 5, 6), P.gilt);
    if (LV) q.at(0, 0.7, hd + 0.05, 0, 0.3, 0.26, 0.5).extrude(horseshoe(0.38, 0.42, 0.5, 7), -0.05, 0.06, c);
  }
}
// elephant of the plinth frieze, head-on: ~1 wide, 1 tall
export function carveElephant(q, c = P.graniteL) {
  const seg = pick(4, 5, 5);
  q.ball(0, 0.58, -0.02, 0.27, 0.34, 0.22, c, seg + 1, 5);
  for (const s of [-1, 1]) {
    q.ball(s * 0.31, 0.6, -0.08, 0.17, 0.31, 0.07, c, seg, 4);
    q.tube([[s * 0.2, 0.34, 0.02], [s * 0.22, 0.0, 0.05]], [0.1, 0.11], seg - 1, c);
    q.tube([[s * 0.13, 0.42, 0.18], [s * 0.17, 0.25, 0.27], [s * 0.15, 0.17, 0.34]], [0.033, 0.024, 0.006], 4, P.lime);
  }
  q.tube([[0, 0.62, 0.17], [0, 0.34, 0.27], [0.03, 0.14, 0.25], [0.12, 0.09, 0.28]], [0.13, 0.085, 0.06, 0.04], seg, c);
  if (LV > 1) for (const s of [-1, 1]) q.ball(s * 0.11, 0.84, 0.03, 0.14, 0.11, 0.12, c, 4, 3);
}
// vyala / kirtimukha mask: bulging eyes, gaping jaw, curling mane. ~1 wide
export function carveMask(q, c = P.sand, eye = P.lime, e = 1) {
  q.ball(0, 0.5, 0, 0.34, 0.3, 0.18, c, pick(6, 7, 10), pick(4, 4, 6));
  for (const s of [-1, 1]) {
    q.ball(s * 0.16, 0.6, 0.16, 0.1 * e, 0.09 * e, 0.08 * e, eye, 6, 4); q.ball(s * 0.16, 0.6, 0.16 + 0.07 * e, 0.038 * e, 0.038 * e, 0.025, P.dark, 5, 3);
    q.tube([[s * 0.14, 0.74, 0.08], [s * 0.34, 0.9, 0.04], [s * 0.46, 0.84, 0.02]], [0.08, 0.05, 0.01], 4, c);
    q.tube([[s * 0.3, 0.42, 0.04], [s * 0.48, 0.36, 0.03], [s * 0.5, 0.18, 0.02], [s * 0.38, 0.14, 0.02]], [0.09, 0.07, 0.05, 0.015], 4, c);
    q.tube([[s * 0.12, 0.32, 0.18], [s * 0.1, 0.17, 0.2]], [0.035, 0.004], 4, P.lime);
  }
  q.ball(0, 0.47, 0.19, 0.08, 0.075, 0.09, c, 6, 4); q.ball(0, 0.27, 0.11, 0.21, 0.11, 0.1, P.dark, 8, 4); q.ball(0, 0.15, 0.1, 0.19, 0.06, 0.1, c, 7, 4);
}
// the small lion heads strung under every eave
export function carveVyala(q, c = P.sand) {
  q.ball(0, 0.5, 0, 0.34, 0.34, 0.22, c, 6, 3);
  for (const s of [-1, 1]) { q.ball(s * 0.15, 0.58, 0.2, 0.08, 0.08, 0.07, P.lime, 4, 2); q.tube([[s * 0.2, 0.72, 0.05], [s * 0.48, 0.66, 0.02]], [0.11, 0.015], 3, c); }
  q.box(0, 0.3, 0.17, 0.3, 0.13, 0.1, P.dark); q.box(0, 0.17, 0.16, 0.28, 0.08, 0.12, c);
}
// rearing yali for the front pillars, ~1 high, projects about 0.36 forward
export function carveYali(q, c = 0x7b7062) {
  const seg = pick(5, 6, 8);
  q.sq([[0, 0.2, 0.16], [0.08, 0.17, 0.14]], c);
  for (const s of [-1, 1]) {
    q.tube([[s * 0.1, 0.4, -0.02], [s * 0.13, 0.26, 0.11], [s * 0.11, 0.08, 0.04]], [0.07, 0.045, 0.035], seg - 1, c);
    q.tube([[s * 0.09, 0.62, 0.08], [s * 0.12, 0.55, 0.26], [s * 0.1, 0.66, 0.33]], [0.05, 0.035, 0.03], seg - 1, c);
  }
  q.tube([[0, 0.36, -0.05], [0, 0.52, 0.02], [0, 0.68, 0.09], [0, 0.77, 0.14]], [0.1, 0.14, 0.11, 0.08], seg, c);
  carveMask(q.at(0, 0.66, 0.16, 0, 0.34), c, c, 0.65);
  q.tube([[0, 0.8, 0.23], [0, 0.73, 0.33], [0, 0.62, 0.34], [0, 0.6, 0.4]], [0.045, 0.034, 0.025, 0.012], 5, c);
  for (const s of [-1, 1]) { q.tube([[s * 0.05, 0.75, 0.24], [s * 0.09, 0.69, 0.34], [s * 0.08, 0.73, 0.4]], [0.017, 0.012, 0.003], 4, P.lime); if (LV) q.tube([[s * 0.07, 0.9, 0.14], [s * 0.19, 0.98, 0.05], [s * 0.2, 0.9, -0.05], [s * 0.15, 0.86, 0.0]], [0.04, 0.03, 0.02, 0.006], 4, P.sand); }
  q.tube([[0, 0.34, -0.08], [0.02, 0.24, -0.18], [0.02, 0.45, -0.2], [0, 0.62, -0.13]], [0.035, 0.03, 0.025, 0.008], 4, c);
  if (LV > 1) q.tube([[0, 0.72, 0.05], [0, 0.86, 0.04], [0, 0.93, 0.12]], [0.1, 0.07, 0.02], 6, c);
}
// couchant Nandi for wall copings, ~1.4 long along x
export function carveNandi(q, c = P.graniteL) {
  const seg = pick(6, 7, 9);
  q.sq([[0, 0.66, 0.3], [0.1, 0.6, 0.26]], P.graniteD);
  q.ball(-0.05, 0.38, 0, 0.5, 0.28, 0.25, c, seg, 5); q.ball(0.18, 0.6, 0, 0.17, 0.15, 0.13, c, 6, 4);
  q.tube([[0.34, 0.45, 0], [0.5, 0.66, 0], [0.55, 0.78, 0]], [0.2, 0.13, 0.11], seg - 2, c);
  q.tube([[0.52, 0.8, 0], [0.66, 0.73, 0], [0.76, 0.64, 0]], [0.11, 0.09, 0.065], seg - 2, c);
  for (const s of [-1, 1]) {
    q.tube([[0.52, 0.88, s * 0.07], [0.5, 0.98, s * 0.13], [0.55, 1.04, s * 0.12]], [0.03, 0.022, 0.006], 4, P.lime);
    q.ball(0.47, 0.81, s * 0.14, 0.04, 0.03, 0.08, c, 5, 3);
    q.tube([[0.2, 0.3, s * 0.2], [0.55, 0.15, s * 0.22], [0.36, 0.13, s * 0.24]], [0.09, 0.055, 0.04], 5, c);
    q.ball(-0.36, 0.26, s * 0.17, 0.22, 0.17, 0.12, c, 6, 4);
  }
}
// ribbed amalaka disc, radius 1, height 0.55
export function carveAmalaka(q, c = P.graniteL) {
  const ribs = pick(8, 12, 14);
  q.loft([[0, 0.55], [0.08, 0.86], [0.24, 1.0], [0.42, 0.86], [0.52, 0.55]], ribs * 2, c, { flat: true, base: true, mod: (a) => 1 - 0.11 * Math.pow(Math.abs(Math.sin(a * ribs / 2)), 4) * 1.4 + 0.02 });
}
// urushringa: a half-scale spire that clusters against a Nagara tower, coursed on the same stepped plan as the tower
// itself with a horseshoe window on alternate courses. height 1, half width 0.5
export function carveSpirelet(q, c = 0x948266) {
  const n = pick(4, 5, 5), side = LV === 0 ? [[-1, 1]] : [[-1, 1], [-0.45, 1], [-0.45, 1.13], [0.45, 1.13], [0.45, 1]];
  const plan = []; for (const [cs, sn] of [[1, 0], [0, -1], [-1, 0], [0, 1]]) for (const [x, z] of side) plan.push([x * cs - z * sn, x * sn + z * cs]);
  const rad = (k) => 0.11 + 0.37 * Math.pow(1 - Math.pow(k / n, 1.6), 0.6), h = 0.82 / n;
  for (let k = 0; k < n; k++) {
    const a = rad(k), y = k * h, shrink = a - rad(k + 1) + 0.04;
    q.sweep(plan.map(([x, z]) => [x * a, z * a]), true, [[0, y], [0, y + h * 0.6], [0.028, y + h * 0.68], [-0.03, y + h], [-shrink, y + h]], k % 2 ? c : 0x7d6e58, { o: { aob: 0.25 } });
    if (LV > 1 && k % 2 === 0) for (let f = 0; f < 4; f++) {
      const face = q.at(0, y + h * 0.08, 0, f * Math.PI / 2), w = a * 0.66;
      face.extrude([[-w / 2, 0], [w / 2, 0], [w * 0.36, h * 0.5], [0, h * 0.84], [-w * 0.36, h * 0.5]], a * 1.1, a * 1.13 + 0.02, P.sand);
      face.extrude([[-w / 5, 0.01], [w / 5, 0.01], [w / 5, h * 0.3], [0, h * 0.46], [-w / 5, h * 0.3]], a * 1.13, a * 1.13 + 0.024, P.dark);
    }
  }
  carveAmalaka(q.at(0, 0.82, 0, 0, 0.17, 0.19, 0.17), P.granite);
  q.loft([[0.91, 0.07], [0.95, 0.09], [0.98, 0.03], [1.08, 0.004]], pick(4, 5, 8), P.gilt);
}
// ceiling rosette (hangs below y = 0), radius 1: painted disc, two rings of pointed petals, a hanging bud
export function carveLotus(q, c = P.lime) {
  const n = pick(6, 8, 8);
  q.loft([[-0.05, 1.0], [0, 1.02]], n * 2, P.red, { base: true, top: false });
  for (let i = 0; i < n; i++) {
    q.at(0, -0.06, 0, i / n * TAU).ball(0.68, 0, 0, 0.32, 0.05, 0.17, c, 4, 2);
    q.at(0, -0.11, 0, (i + 0.5) / n * TAU).ball(0.38, 0, 0, 0.26, 0.05, 0.13, P.ochre, 4, 2);
  }
  q.loft([[-0.34, 0.015], [-0.26, 0.13], [-0.19, 0.08], [-0.1, 0.24]], n, P.gilt, { top: false });
}
// a coffered bay hung under a flat ceiling at height y, w x d: stepped frame, painted border, the corbelled
// square-within-a-turned-square of South Indian mandapa roofs, and a rosette in the middle
export function coffer(q, sm, cx, y, cz, w, d, tone = 0) {
  if (LV === 0) return;
  const paint = [P.red, P.green, P.ochre][tone % 3], o = { moss: 0, wet: 0.05, aob: 0 };
  const frame = (f, fw, fd, t, drop, col) => {
    for (const s of [-1, 1]) {
      f.box(0, -drop / 2, s * (fd / 2 - t / 2), fw, drop, t, col, o);
      f.box(s * (fw / 2 - t / 2), -drop / 2, 0, t, drop, fd - 2 * t, col, o);
    }
  };
  const f = q.at(cx, y, cz), side = Math.min(w, d);
  frame(f, w, d, 0.13, 0.17, P.graniteL);
  frame(f, w - 0.26, d - 0.26, 0.11, 0.07, paint);
  if (side < 1.3) return;
  const turned = side * 0.56, inner = turned * 0.7;
  frame(q.at(cx, y, cz, Math.PI / 4), turned, turned, 0.1, 0.12, P.lime);
  frame(f, inner, inner, 0.08, 0.17, P.sand);
  if (LV > 1) for (const sx of [-1, 1]) for (const sz of [-1, 1]) q.at(cx + sx * (w / 2 - 0.42), y, cz + sz * (d / 2 - 0.42), Math.PI / 4).box(0, -0.03, 0, 0.2, 0.06, 0.2, P.ochre, o);
  sm.add("lotus", cx, y - 0.01, cz, 0, inner * 0.44);
}
// hanging brass lamp: pyramidal hood, four posts round a lit core, a drop finial. (x, y, z) = centre of the flame
export function lantern(m, x, y, z, emit) {
  const brass = 0x9a7632, o = { bev: 0, moss: 0, wet: 0.1 };
  m.box(x, y, z, 0.22, 0.34, 0.22, 0xffb347, emit);
  if (LV === 0) { m.box(x, y + 0.24, z, 0.42, 0.14, 0.42, brass, o); m.box(x, y - 0.22, z, 0.36, 0.1, 0.36, brass, o); return; }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box(x + sx * 0.15, y, z + sz * 0.15, 0.04, 0.4, 0.04, brass, o);
  m.cyl(x, y + 0.19, z, 0.05, 0.3, 0.2, 8, brass, o); m.cyl(x, y - 0.25, z, 0.23, 0.17, 0.07, 8, brass, o); m.cyl(x, y - 0.37, z, 0.09, 0.01, 0.12, 6, brass, o);
}
// warm bounce and lamp glow baked into ceilings (no real lights): raises the material glow of the faces inside each
// zone (mesher frame) that look down or sideways. zone = { x: [a, b], y: [a, b], z: [a, b], k, lamps: [[x, y, z]] }.
// Stored in aSurf.x: masonry 1 + g, otherwise -g
export function glow(mesh, m, zones) {
  const g = mesh.geometry, p = g.attributes.position, n = g.attributes.normal, s = g.attributes.aSurf, inv = new THREE.Matrix4().copy(m.base).invert(), v = new THREE.Vector3(), u = new THREE.Vector3();
  const inside = (z) => v.x >= z.x[0] && v.x <= z.x[1] && v.y >= z.y[0] && v.y <= z.y[1] && v.z >= z.z[0] && v.z <= z.z[1];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(inv); const zone = zones.find(inside); if (!zone) continue;
    u.fromBufferAttribute(n, i).transformDirection(inv); const face = u.y < -0.5 ? 1 : u.y > 0.5 ? 0 : 0.55; if (!face) continue;
    let near = 0; for (const l of zone.lamps || []) near = Math.max(near, 1 - Math.hypot(v.x - l[0], (v.y - l[1]) * 0.6, v.z - l[2]) / 4.5);
    const gl = face * zone.k * (0.75 + 1.1 * Math.max(0, near) ** 2);
    s.setX(i, s.getX(i) > 0.5 ? 1 + gl : -gl);
  }
}
// Dravidian composite pillar, base of shaft at y = 0 up to the beam seat at 4.9 (x rs, x hs). o.cut breaks it off
export function carvePillar(q, c = P.granite, o = {}) {
  const n = pick(8, 10, 12), L = P.graniteL, top = o.cut || 99;
  const part = (y0, f) => { if (y0 < top - 0.05) f(); };
  part(0, () => {   // square block (sadurama) with a carved panel on each face
    q.sq([[0, 0.5], [0.08, 0.5], [0.12, 0.44], [0.18, 0.47], [0.22, 0.4]], c);
    q.sq([[0.2, 0.39], [Math.min(1.25, top), 0.39]], c);
  });
  part(0.4, () => { if (LV) for (let f = 0; f < 4; f++) { const r = q.at(0, 0, 0, f * Math.PI / 2); r.extrude([[-0.27, 0.36], [0.27, 0.36], [0.27, 0.86], [0.13, 1.06], [-0.13, 1.06], [-0.27, 0.86]], 0.38, 0.415, L); r.ball(0, 0.54, 0.415, 0.17, 0.06, 0.04, c, 6, 3); r.ball(0, 0.66, 0.415, 0.085, 0.13, 0.04, c, 6, 3); r.ball(0, 0.83, 0.42, 0.052, 0.058, 0.035, c, 5, 3); r.tube([[0, 0.87, 0.42], [0, 0.98, 0.42]], [0.05, 0.006], 4, c); r.tube([[-0.19, 0.48, 0.42], [-0.17, 0.86, 0.42], [0, 1.02, 0.42], [0.17, 0.86, 0.42], [0.19, 0.48, 0.42]], 0.016, 3, c); } });
  part(1.25, () => q.sq([[1.22, 0.39], [1.26, 0.47], [1.36, 0.47], [1.4, 0.4], [1.44, 0.44], [1.5, 0.3]], L));
  part(1.5, () => q.loft([[1.48, 0.37], [Math.min(1.95, top), 0.36]], 8, c, { flat: true, rot: Math.PI / 8 }));
  part(1.95, () => { q.loft([[1.93, 0.38], [1.97, 0.42], [2.03, 0.42], [2.07, 0.33]], n, L); q.loft([[2.06, 0.335], [Math.min(3.05, top), 0.315]], n, c, { flat: true }); });
  part(3.05, () => {
    q.loft([[3.03, 0.32], [3.08, 0.41], [3.14, 0.41], [3.18, 0.34]], n, L);
    q.sq([[3.17, 0.34], [3.22, 0.39], [3.5, 0.39], [3.55, 0.32]], c);
  });
  part(3.55, () => q.loft([[3.54, 0.31], [3.58, 0.37], [3.64, 0.29], [3.74, 0.27], [3.82, 0.4], [3.94, 0.46], [4.06, 0.42], [4.14, 0.29], [4.18, 0.33], [4.26, 0.35], [4.34, 0.5], [4.42, 0.56], [4.46, 0.42]], n, c));
  part(4.45, () => {
    q.sq([[4.44, 0.5], [4.48, 0.57], [4.6, 0.57], [4.62, 0.44]], L);
    for (let f = 0; f < 4; f++) {
      const r = q.at(0, 0, 0, f * Math.PI / 2 + Math.PI / 2);   // potika corbel arm
      r.extrude([[0, 4.6], [0.34, 4.6], [0.56, 4.68], [0.7, 4.78], [0.72, 4.9], [0, 4.9]], -0.17, 0.17, L, { back: true });
      if (LV) r.ball(0.57, 4.63, 0, 0.075, 0.1, 0.075, P.sand, 6, 4);
    }
    q.sq([[4.6, 0.36], [4.9, 0.36]], L);
  });
  if (o.cut) { q.loft([[o.cut - 0.02, 0.33], [o.cut + 0.07, 0.24, 0.2, 0.05, -0.03], [o.cut + 0.19, 0.05, 0.05, 0.11, -0.07]], 6, P.graniteD, { flat: true }); }
}

// ------------------------------------------------------------------------------------------------------------ instancing
const PROTOS = {
  deity: (q) => carveFigure(q, "deity", { cloth: P.red }),
  four: (q) => carveFigure(q, "four", { skin: 0x93a09c, cloth: P.ochre }),
  guard: (q) => carveFigure(q, "guard", { skin: 0xab9c80, cloth: P.green, halo: P.sand }),
  devi: (q) => carveFigure(q, "devi", { skin: 0xc3a684, cloth: P.green }),
  mini: (q) => carveFigure(q, "devi", { skin: 0xc3a684, cloth: P.terra }, 0),
  vyala: (q) => carveVyala(q),
  seated: (q) => carveFigure(q, "seated", { cloth: P.blue }),
  kuta: (q) => carveShrine(q, "kuta", P.lime, P.roof),
  shala: (q) => carveShrine(q, "shala", P.lime, P.terra),
  panjara: (q) => carveShrine(q, "panjara", P.lime, P.roof),
  kudu: (q) => carveKudu(q),
  pilaster: (q) => carvePilaster(q),
  elephant: (q) => carveElephant(q),
  mask: (q) => carveMask(q),
  yali: (q) => carveYali(q),
  nandi: (q) => carveNandi(q),
  amalaka: (q) => carveAmalaka(q),
  spirelet: (q) => carveSpirelet(q),
  lotus: (q) => carveLotus(q),
  pillar: (q) => carvePillar(q),
};
function proto(env, key) {
  const cache = env.protos || (env.protos = new Map());
  let g = cache.get(key);
  if (!g) {
    const m = new Mesher({ ground: () => -20, noise: env.noise, seed: 4000 + cache.size, def: { jit: 0.02, aob: 0.16, gao: 0, dirt: 0, moss: 0.2, wet: 0.25, vari: 0.2, bev: 0 } });
    PROTOS[key](pen(m)); g = m.build(); cache.set(key, g);
    if (key === "lotus") { const s = g.attributes.aSurf; for (let i = 0; i < s.count; i++) s.setX(i, -0.55); }   // ceiling only: bounce-lit
    env.disposers.push(() => { g.dispose(); cache.delete(key); });
  }
  return g;
}
const TINTS = [[1, 1, 1], [1.07, 0.99, 0.9], [0.88, 0.9, 0.92], [1.0, 0.9, 0.84], [0.93, 0.98, 0.9], [1.1, 1.07, 1.0]];

// collects instance placements (landmark frame) and turns each prototype into one InstancedMesh
export class Stamps {
  constructor() { this.map = new Map(); this.k = 0; }
  add(key, x, y, z, ry = 0, sx = 1, sy = sx, sz = sx, tint) {
    if (LV === 0 && (key === "vyala" || key === "lotus" || key === "mini" || (key === "kudu" && sx < 1 && (this.n = (this.n || 0) + 1) % 3))) return this;
    if (key === "kutaR") { key = "kuta"; tint = 3; } else if (key === "shalaG") { key = "shala"; tint = 4; }
    let a = this.map.get(key); if (!a) this.map.set(key, (a = []));
    a.push([x, y, z, ry, sx, sy, sz, tint == null ? (this.k = (this.k * 7 + 3) % 17) % TINTS.length : tint]);
    return this;
  }
  // a figure of total height h standing with its pedestal base at y
  figure(key, x, y, z, ry, h, flat = 0.82, tint) { const s = h / 1.55; return this.add(key, x, y, z, ry, s, s, s * flat, tint); }
  // place = { x, y, z, yaw }. o.cast(key) / o.fine(key): which prototypes cast shadows / may be hidden when quality drops
  commit(env, name, place, mat) {
    const fine = [], M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
    env.stats = env.stats || { tris: 0, meshes: 0 };
    if (LV === 0) {   // "low": bake every stamp of the group into one mesh, one draw call instead of one per prototype
      const parts = [];
      for (const [key, list] of this.map) for (const [x, y, z, ry, sx, sy, sz, t] of list) {
        const g = proto(env, key).clone().applyMatrix4(M.compose(V.set(x, y, z), Q.setFromAxisAngle(Y, ry), S.set(sx, sy, sz))), a = g.attributes.color, k = TINTS[t];
        for (let i = 0; i < a.count; i++) a.setXYZ(i, a.getX(i) * k[0], a.getY(i) * k[1], a.getZ(i) * k[2]);
        parts.push(g);
      }
      if (!parts.length) return;
      const g = mergeGeometries(parts), mesh = new THREE.Mesh(g, mat);
      for (const p of parts) p.dispose();
      mesh.position.set(place.x, place.y, place.z); mesh.rotation.y = place.yaw || 0; mesh.name = name + "-carve"; mesh.receiveShadow = true; env.group.add(mesh);
      env.disposers.push(() => { env.group.remove(mesh); g.dispose(); });
      env.stats.tris += g.index.count / 3; env.stats.meshes++;
      return;
    }
    for (const [key, list] of this.map) {
      const g = proto(env, key), mesh = new THREE.InstancedMesh(g, mat, list.length);
      list.forEach(([x, y, z, ry, sx, sy, sz, t], i) => { M.compose(V.set(x, y, z), Q.setFromAxisAngle(Y, ry), S.set(sx, sy, sz)); mesh.setMatrixAt(i, M); const c = TINTS[t]; mesh.setColorAt(i, col.setRGB(c[0], c[1], c[2])); });
      mesh.position.set(place.x, place.y, place.z); mesh.rotation.y = place.yaw || 0; mesh.name = name + "-carve-" + key;
      mesh.castShadow = LV > 1 ? !/kudu|mask|vyala|mini|lotus/.test(key) : LV === 1 && /pillar|kuta|shala|spirelet|amalaka/.test(key); mesh.receiveShadow = true;
      mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere(); env.group.add(mesh);
      if (/kudu|mask|vyala|mini|elephant|lotus|panjara|devi/.test(key)) fine.push(mesh);
      env.disposers.push(() => { env.group.remove(mesh); mesh.dispose(); });
      env.stats.tris += g.index.count / 3 * list.length; env.stats.meshes++;
    }
    // the adaptive quality ladder may drop to "low" while playing: shed the smallest ornament then
    if (LV > 0 && fine.length) env.updaters.push(() => { const on = !(env.ctx.quality && env.ctx.quality.level === "low"); if (fine[0].visible !== on) for (const m of fine) m.visible = on; });
  }
}

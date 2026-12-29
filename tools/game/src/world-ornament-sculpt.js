// Sculpture kit: smooth statues from blended distance fields (surface nets), low-relief carvings for friezes and panels,
// and the figures / animals built from them. Geometry is cached per (name, resolution) and stamped with `put`.
import { TAU, clamp } from "./world-util.js";
import { simplify } from "./world-ornament-simplify.js";
import { Geo, pushV, pushQ, put, BEAD, band, mould, rectPoly, plinthProfile, reliefScale } from "./world-ornament.js";

// ------------------------------------------------------------------------------------------------------ distance fields
// round cone from a to b with radii ra -> rb
export const cone = (a, b, ra, rb, k = 0.12, sub = false) => {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2] || 1e-6, R = Math.max(ra, rb);
  return { k, sub, lo: [Math.min(a[0], b[0]) - R, Math.min(a[1], b[1]) - R, Math.min(a[2], b[2]) - R], hi: [Math.max(a[0], b[0]) + R, Math.max(a[1], b[1]) + R, Math.max(a[2], b[2]) + R],
    f: (x, y, z) => { const px = x - a[0], py = y - a[1], pz = z - a[2]; let t = (px * d[0] + py * d[1] + pz * d[2]) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = px - d[0] * t, ey = py - d[1] * t, ez = pz - d[2] * t; return Math.sqrt(ex * ex + ey * ey + ez * ez) - (ra + (rb - ra) * t); } };
};
// a chain of round cones through pts with radii
export const chain = (pts, radii, k = 0.1) => pts.slice(1).map((p, i) => cone(pts[i], p, radii[i], radii[i + 1], k));
// ellipsoid, optionally rotated (ry then rx then rz)
export const ell = (c, r, k = 0.12, rot = null, sub = false) => {
  const R = Math.max(r[0], r[1], r[2]), [ax, ay, az] = rot || [0, 0, 0], cx = Math.cos(ax), sx = Math.sin(ax), cy = Math.cos(ay), sy = Math.sin(ay), cz = Math.cos(az), sz = Math.sin(az);
  return { k, sub, lo: [c[0] - R, c[1] - R, c[2] - R], hi: [c[0] + R, c[1] + R, c[2] + R],
    f: (x, y, z) => {
      let px = x - c[0], py = y - c[1], pz = z - c[2];
      if (rot) { let t = cy * px - sy * pz; pz = sy * px + cy * pz; px = t; t = cx * py + sx * pz; pz = -sx * py + cx * pz; py = t; t = cz * px + sz * py; py = -sz * px + cz * py; px = t; }
      const k0 = Math.hypot(px / r[0], py / r[1], pz / r[2]), k1 = Math.hypot(px / (r[0] * r[0]), py / (r[1] * r[1]), pz / (r[2] * r[2]));
      return k1 > 1e-9 ? k0 * (k0 - 1) / k1 : -Math.min(r[0], r[1], r[2]);
    } };
};
export const field = (prims, x, y, z) => {
  let d = 1e3;
  for (let i = 0; i < prims.length; i++) {
    const p = prims[i], k = p.k || 1e-4; let v = p.f(x, y, z);
    if (p.sub) { v = -v; const h = clamp(0.5 - 0.5 * (v - d) / k, 0, 1); d = v + (d - v) * h + k * h * (1 - h); }
    else { const h = clamp(0.5 + 0.5 * (v - d) / k, 0, 1); d = v + (d - v) * h - k * h * (1 - h); }
  }
  return d;
};
// distance along dir from origin o (inside) to the surface
export function surface(prims, o, dir, max = 4) {
  const l = Math.hypot(dir[0], dir[1], dir[2]), dx = dir[0] / l, dy = dir[1] / l, dz = dir[2] / l;
  let lo = 0, hi = max;
  for (let t = 0.06; t <= max; t += 0.06) if (field(prims, o[0] + dx * t, o[1] + dy * t, o[2] + dz * t) > 0) { hi = t; lo = t - 0.06; break; }
  for (let i = 0; i < 8; i++) { const m = (lo + hi) / 2; if (field(prims, o[0] + dx * m, o[1] + dy * m, o[2] + dz * m) > 0) hi = m; else lo = m; }
  return [o[0] + dx * hi, o[1] + dy * hi, o[2] + dz * hi];
}
// naive surface nets over the union's bounds; mod(d,x,y,z) post-processes the field
export function sculpt(prims, cell, o = {}) {
  cell *= 1.22;   // the collapse below keeps silhouettes, so the sampling grid can stay coarse
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const p of o.bounds ? [o.bounds] : prims) { if (p.sub) continue; for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p.lo[a]); hi[a] = Math.max(hi[a], p.hi[a]); } }
  for (let a = 0; a < 3; a++) { lo[a] -= cell * 2.5; hi[a] += cell * 2.5; }
  const n = [0, 1, 2].map((a) => Math.ceil((hi[a] - lo[a]) / cell) + 1), [nx, ny, nz] = n, V = new Float32Array(nx * ny * nz).fill(1e3), B = 6;
  for (let bk = 0; bk < nz; bk += B) for (let bj = 0; bj < ny; bj += B) for (let bi = 0; bi < nx; bi += B) {
    const b0 = [lo[0] + bi * cell, lo[1] + bj * cell, lo[2] + bk * cell], pad = cell * 2;
    const local = prims.filter((p) => { const m = pad + p.k; for (let a = 0; a < 3; a++) if (p.lo[a] - m > b0[a] + B * cell || p.hi[a] + m < b0[a]) return false; return true; });
    if (!local.some((p) => !p.sub)) continue;
    for (let k = bk; k < Math.min(nz, bk + B); k++) for (let j = bj; j < Math.min(ny, bj + B); j++) for (let i = bi; i < Math.min(nx, bi + B); i++) {
      const x = lo[0] + i * cell, y = lo[1] + j * cell, z = lo[2] + k * cell; let d = field(local, x, y, z); if (o.mod) d = o.mod(d, x, y, z); V[(k * ny + j) * nx + i] = d;
    }
  }
  const g = Geo(), id = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1), off = [0, 1, nx, nx + 1, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1], v = new Float64Array(8);
  const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const base = (k * ny + j) * nx + i; let mask = 0; for (let c = 0; c < 8; c++) { v[c] = V[base + off[c]]; if (v[c] < 0) mask |= 1 << c; }
    if (!mask || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, cnt = 0;
    for (const [a, b] of EDGES) { if ((v[a] < 0) === (v[b] < 0)) continue; const t = v[a] / (v[a] - v[b]); sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; sz += ((a >> 2) & 1) + (((b >> 2) & 1) - ((a >> 2) & 1)) * t; cnt++; }
    id[(k * (ny - 1) + j) * (nx - 1) + i] = pushV(g, lo[0] + (i + sx / cnt) * cell, lo[1] + (j + sy / cnt) * cell, lo[2] + (k + sz / cnt) * cell, 0, 0, 0);
  }
  const C = (i, j, k) => id[(k * (ny - 1) + j) * (nx - 1) + i];
  const quad = (a, b, c, d, inside) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (inside) g.i.push(a, b, c, a, c, d); else g.i.push(a, c, b, a, d, c); };
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const s = V[(k * ny + j) * nx + i] < 0;
    if (j && k && s !== V[(k * ny + j) * nx + i + 1] < 0) quad(C(i, j - 1, k - 1), C(i, j, k - 1), C(i, j, k), C(i, j - 1, k), s);
    if (i && k && s !== V[(k * ny + j + 1) * nx + i] < 0) quad(C(i - 1, j, k - 1), C(i - 1, j, k), C(i, j, k), C(i, j, k - 1), s);
    if (i && j && s !== V[((k + 1) * ny + j) * nx + i] < 0) quad(C(i - 1, j - 1, k), C(i, j - 1, k), C(i, j, k), C(i - 1, j, k), s);
  }
  smoothNormals(g);
  return simplify(g, o.keep || 0.36);
}
export function smoothNormals(g) {
  const P = g.p, N = g.n; N.fill(0);
  for (let t = 0; t < g.i.length; t += 3) {
    const a = g.i[t] * 3, b = g.i[t + 1] * 3, c = g.i[t + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const q of [a, b, c]) { N[q] += nx; N[q + 1] += ny; N[q + 2] += nz; }
  }
  for (let k = 0; k < N.length; k += 3) { const l = Math.hypot(N[k], N[k + 1], N[k + 2]) || 1; N[k] /= l; N[k + 1] /= l; N[k + 2] /= l; }
}
const geos = new Map();
export const cached = (key, make) => { let g = geos.get(key); if (!g) { g = make(); geos.set(key, g); } return g; };

// position of a statue-local point after scale s, yaw ry and translation
export const local = (x, y, z, ry, s = 1) => { const c = Math.cos(ry), sn = Math.sin(ry); return (lx, ly, lz) => [x + (lx * c + lz * sn) * s, y + ly * s, z + (-lx * sn + lz * c) * s]; };
const flat = { aob: 0, bev: 0 };
export const bead = (m, p, s, color, o) => put(m, BEAD, { x: p[0], y: p[1], z: p[2], s }, color, Object.assign({}, flat, o));
// a necklace / anklet: beads laid on the surface of `prims` round `axis` through `c`, between angles a0..a1
export function wrap(prims, c, axis, n, a0 = 0, a1 = TAU, lift = 0.02) {
  const al = Math.hypot(...axis), a = axis.map((v) => v / al);
  let u = Math.abs(a[1]) < 0.9 ? [a[2], 0, -a[0]] : [1, 0, 0];
  const ul = Math.hypot(...u); u = u.map((v) => v / ul);
  const w = [a[1] * u[2] - a[2] * u[1], a[2] * u[0] - a[0] * u[2], a[0] * u[1] - a[1] * u[0]];
  return Array.from({ length: n }, (_, i) => { const t = a0 + (a1 - a0) * (i + 0.5) / n, d = [0, 1, 2].map((k) => u[k] * Math.cos(t) + w[k] * Math.sin(t)), p = surface(prims, c, d); return p.map((v, k) => v + d[k] * lift); });
}

// ------------------------------------------------------------------------------------------------------------ elephant
// standing elephant, feet on y = 0, facing -z (about 4 tall, 5.6 long)
const elephantPrims = () => {
  const p = [
    ell([0, 2.5, 0.55], [1.16, 1.14, 1.75], 0.4), ell([0, 2.5, 1.55], [0.98, 1.06, 0.95], 0.3), ell([0, 2.7, -0.55], [1.02, 1.16, 0.95], 0.35),
    cone([0, 2.85, -0.9], [0, 3.05, -1.75], 0.82, 0.68, 0.3), ell([0, 3.05, -1.95], [0.74, 0.86, 0.72], 0.2), ell([0, 2.55, -2.15], [0.46, 0.52, 0.5], 0.2),
    ...chain([[0, 2.85, -2.45], [0, 2.1, -2.9], [0, 1.35, -3.0], [0.02, 0.8, -2.92], [0.14, 0.46, -2.68], [0.36, 0.46, -2.44], [0.46, 0.68, -2.36]], [0.46, 0.34, 0.26, 0.21, 0.16, 0.125, 0.1], 0.1),
    ...chain([[0, 3.05, 2.3], [0, 2.3, 2.68], [0.02, 1.2, 2.66]], [0.17, 0.09, 0.055], 0.12), ell([0.02, 0.98, 2.66], [0.11, 0.3, 0.11], 0.08),
  ];
  for (const sd of [-1, 1]) {
    p.push(ell([sd * 0.34, 3.66, -2.1], [0.42, 0.4, 0.42], 0.18));                                            // forehead domes
    p.push(ell([sd * 1.02, 2.98, -1.42], [0.11, 0.88, 0.7], 0.07, [0, sd * 0.5, sd * 0.12]), ell([sd * 0.98, 2.45, -1.28], [0.09, 0.55, 0.44], 0.1, [0, sd * 0.5, -sd * 0.16]));   // ears
    p.push(ell([sd * 0.5, 2.55, -2.5], [0.14, 0.14, 0.22], 0.1));                                            // tusk sockets
    for (const [z, knee] of [[-0.78, -0.09], [1.62, 0.14]]) {
      p.push(cone([sd * 0.66, 2.35, z], [sd * 0.78, 1.15, z + knee], 0.54, 0.34, 0.22), cone([sd * 0.78, 1.15, z + knee], [sd * 0.8, 0.3, z], 0.34, 0.33, 0.12), ell([sd * 0.8, 0.22, z - 0.04], [0.43, 0.27, 0.45], 0.14));
    }
  }
  return p;
};
export function elephantStatue(m, gm, T, o) {
  const { Q = 2, stone, cloth } = o, cell = [0.19, 0.12, 0.088][Q], P = elephantPrims();
  if (o.mini) {   // the little capital elephants: body and tusks only
    put(m, cached("ele-mini", () => sculpt(P, 0.27)), T, stone, { aob: 0, moss: 0.14, wet: 0.45 });
    const a = local(T.x, T.y, T.z, T.ry || 0, T.s || 1);
    for (const sd of [-1, 1]) m.tube([[sd * 0.5, 2.55, -2.55], [sd * 0.68, 1.9, -3.4], [sd * 0.56, 2.22, -4.0]].map((q) => a(...q)), 0.13 * (T.s || 1), 0.03 * (T.s || 1), 4, 0xe9dfc4, { steps: 5, cap: false, moss: 0, aob: 0, gao: 0, dirt: 0 });
    return;
  }
  const ground = (d, x, y) => Math.max(d, -y);
  const body = cached("ele" + Q, () => sculpt(P, cell, { mod: (d, x, y, z) => { if (z < -2.45 && y < 2.35 && y > 0.3) d += 0.013 * Math.sin(y * 30 + z * 6); return ground(d, x, y); } }));
  put(m, body, T, stone, Object.assign({ aob: 0, moss: 0.14, wet: 0.45 }, o.q));
  const at = local(T.x, T.y, T.z, T.ry || 0), ry = T.ry || 0;
  // draped caparison with a gold-ochre border and a lattice of lozenges
  const box = (x, y, z) => Math.max(-0.42 - z, z - 1.36, 2.02 + 0.1 * Math.sin((z + 0.42) * 10.5) * (z > -0.3 && z < 1.3 ? 1 : 0) - y);
  const drape = cached("ele-cloth" + Q, () => sculpt(P, cell * 0.95, { bounds: { lo: [-1.4, 1.95, -0.5], hi: [1.4, 3.75, 1.45] }, mod: (d, x, y, z) => Math.max(d - 0.07, box(x, y, z)) }));
  put(m, drape, T, (x, y, z) => (z < -0.24 || z > 1.18 || y < 2.3 ? 0xd09a38 : Math.abs(((z * 2.6 + y * 2.6) % 1 + 1) % 1 - 0.5) < 0.1 || Math.abs(((z * 2.6 - y * 2.6) % 1 + 1) % 1 - 0.5) < 0.1 ? 0x8a2a1c : cloth), { aob: 0, moss: 0, wet: 0.2, vari: 0.08 });
  // gilt forehead plate (nettipattam), tusk rings, neck bells, anklets, tassels
  const plate = cached("ele-plate" + Q, () => sculpt(P, cell * 0.8, { bounds: { lo: [-0.6, 2.2, -3.1], hi: [0.6, 4.2, -2.2] }, mod: (d, x, y, z) => Math.max(d - 0.045, Math.abs(x) - (0.1 + 0.36 * clamp((y - 2.25) / 1.3, 0, 1)), y - 3.98, 2.25 - y, z + 2.25) }));
  put(gm, plate, T, 0xd8a52a, { aob: 0 });
  for (const sd of [-1, 1]) {
    const tusk = [[sd * 0.5, 2.55, -2.55], [sd * 0.66, 1.98, -3.05], [sd * 0.68, 1.9, -3.62], [sd * 0.56, 2.22, -4.0]].map((q) => at(...q));
    m.tube(tusk, 0.13, 0.025, Q ? 9 : 5, 0xe9dfc4, { moss: 0, wet: 0.5, aob: 0, gao: 0, dirt: 0, jit: 0.01, steps: Q ? 16 : 6 });
    for (const t of [0.12, 0.42]) { const p = at(...[sd * (0.55 + t * 0.3), 2.5 - t * 1.5, -2.62 - t * 1.0]); bead(gm, p, 0.13 - t * 0.06, 0xc99a2e, {}); }
    const eye = surface(P, [sd * 0.3, 3.12, -2.2], [sd * 1, 0.05, -0.55]);
    bead(m, at(...eye), 0.085, 0x14100c, { moss: 0 });
    bead(m, at(eye[0], eye[1] + 0.11, eye[2]), 0.075, stone, { moss: 0 });
    if (!Q) continue;
    for (const z of [-0.78, 1.62]) {
      for (const p of wrap(P, [sd * 0.8, 0.56, z], [0, 1, 0], 18)) bead(gm, at(...p), 0.065, 0xd8a52a);
      for (let k = -1; k <= 1; k++) put(m, BEAD, { ...xyz(at(...surface(P, [sd * 0.8, 0.14, z - 0.04], [k * 0.55, -0.1, -1]))), sx: 0.11, sy: 0.14, sz: 0.06, ry: ry - k * 0.5 }, 0xd9cfb4, flat);
    }
    for (let k = 0; k < 11; k++) { const z = -0.34 + k * 0.165, p = surface(P, [0, 2.0, z], [sd, 0, 0]); bead(gm, at(p[0] + sd * 0.09, 1.95, z), 0.05, 0xd8a52a); put(m, BEAD, { ...xyz(at(p[0] + sd * 0.09, 1.82, z)), sx: 0.035, sy: 0.11, sz: 0.035 }, 0xd09a38, flat); }
  }
  if (!Q) return;
  const neck = wrap(P, [0, 2.85, -1.05], [0, 0.18, -1], 34, -0.2, Math.PI + 0.2, 0.05);
  neck.forEach((p, k) => { bead(gm, at(...p), 0.07, 0xd8a52a); if (k % 4 === 2) { const q = at(p[0] * 1.02, p[1] - 0.24, p[2]); gm.lathe(q[0], q[1], q[2], [[0.12, 0], [0.09, 0.05], [0.07, 0.16], [0, 0.2]], 8, 0xc99a2e, {}); } });
  for (const p of wrap(P, [0, 2.75, -0.75], [0, 0.1, -1], 40, -0.35, Math.PI + 0.35, 0.08)) bead(m, at(...p), 0.085, 0xe27826, { moss: 0 });
}
const xyz = (p) => ({ x: p[0], y: p[1], z: p[2] });

// --------------------------------------------------------------------------------------------------------------- Nandi
// reclining bull on y = 0, facing -z, head up (about 2.5 tall, 4.3 long)
const nandiPrims = () => {
  const p = [
    ell([0, 0.82, 0.35], [0.76, 0.7, 1.3], 0.3), ell([0, 0.88, -0.55], [0.64, 0.74, 0.66], 0.3), ell([0, 0.8, 1.15], [0.64, 0.66, 0.7], 0.3),
    ell([0, 1.56, -0.42], [0.3, 0.42, 0.44], 0.22),                                                                           // hump
    cone([0, 1.1, -0.85], [0, 1.66, -1.45], 0.46, 0.27, 0.22), ell([0, 0.98, -1.2], [0.085, 0.62, 0.4], 0.16, [-0.55, 0, 0]),   // neck, dewlap
    ell([0, 1.78, -1.58], [0.31, 0.32, 0.34], 0.14), cone([0, 1.76, -1.7], [0, 1.4, -2.1], 0.25, 0.165, 0.12), ell([0, 1.35, -2.13], [0.21, 0.165, 0.18], 0.07),
    cone([0, 1.5, -1.55], [0, 1.24, -2.02], 0.17, 0.11, 0.1),
    ...chain([[0, 1.2, 1.78], [0.45, 0.98, 1.88], [0.77, 0.52, 1.5], [0.86, 0.26, 1.05]], [0.1, 0.085, 0.065, 0.05], 0.06), ell([0.87, 0.22, 0.82], [0.1, 0.11, 0.27], 0.06),
  ];
  for (const sd of [-1, 1]) {
    p.push(ell([sd * 0.19, 1.9, -1.76], [0.12, 0.065, 0.16], 0.07, [0, 0, -sd * 0.25]));                                      // brow
    p.push(ell([sd * 0.11, 1.37, -2.31], [0.055, 0.04, 0.05], 0.025, null, true));                                           // nostril
    p.push(ell([sd * 0.47, 1.78, -1.46], [0.25, 0.1, 0.13], 0.05, [0, sd * 0.25, -sd * 0.3]), ell([sd * 0.52, 1.77, -1.56], [0.17, 0.05, 0.07], 0.03, [0, sd * 0.25, -sd * 0.3], true));
    p.push(ell([sd * 0.6, 0.6, 1.12], [0.3, 0.52, 0.62], 0.2, [0.45, 0, 0]));                                                // haunch
    p.push(...chain([[sd * 0.66, 0.34, 1.55], [sd * 0.82, 0.18, 1.1], [sd * 0.8, 0.13, 0.55]], [0.2, 0.15, 0.11], 0.08), ell([sd * 0.8, 0.11, 0.42], [0.12, 0.11, 0.17], 0.04));
  }
  // right foreleg stretched forward and bent back (ready to rise), left one folded under the chest
  p.push(...chain([[0.48, 0.66, -0.6], [0.56, 0.3, -1.2], [0.54, 0.17, -1.55]], [0.27, 0.19, 0.14], 0.12), ...chain([[0.54, 0.16, -1.55], [0.5, 0.11, -1.0]], [0.13, 0.1], 0.04), ell([0.5, 0.11, -0.88], [0.12, 0.11, 0.16], 0.04));
  p.push(...chain([[-0.48, 0.66, -0.65], [-0.62, 0.22, -1.28], [-0.55, 0.14, -0.62]], [0.27, 0.19, 0.11], 0.1), ell([-0.54, 0.12, -0.48], [0.12, 0.11, 0.16], 0.04));
  return p;
};
export function nandiStatue(m, gm, T, o) {
  const { Q = 2, stone } = o, cell = [0.12, 0.075, 0.052][Q], P = nandiPrims();
  const body = cached("nandi" + Q, () => sculpt(P, cell, { mod: (d, x, y, z) => { if (z < -0.9 && z > -1.45 && y > 1.0 && y < 1.6) d += 0.008 * Math.sin((y * 0.7 - z) * 46); return Math.max(d, -y); } }));
  put(m, body, T, stone, Object.assign({ aob: 0, moss: 0.06, wet: 0.5, gao: 0.5, dirt: 0.2 }, o.q));
  const at = local(T.x, T.y, T.z, T.ry || 0);
  const drape = cached("nandi-cloth" + Q, () => sculpt(P, cell, { bounds: { lo: [-1, 0.75, -0.05], hi: [1, 1.7, 1.0] }, mod: (d, x, y, z) => Math.max(d - 0.045, -z, z - 0.95, 0.82 + 0.07 * Math.abs(Math.sin(z * 14)) - y) }));
  put(m, drape, T, (x, y, z) => (z < 0.13 || z > 0.82 || y < 0.99 ? 0xd09a38 : Math.abs(((z * 4 + x * 4) % 1 + 1) % 1 - 0.5) < 0.12 ? 0xd09a38 : 0xa8321f), { aob: 0, moss: 0, vari: 0.08 });
  for (const sd of [-1, 1]) {
    const horn = [[sd * 0.19, 2.0, -1.54], [sd * 0.37, 2.22, -1.46], [sd * 0.4, 2.42, -1.55], [sd * 0.3, 2.55, -1.68]].map((q) => at(...q));
    m.tube(horn, 0.095, 0.03, Q ? 9 : 5, 0x6e6455, { moss: 0, aob: 0, gao: 0, dirt: 0, steps: Q ? 12 : 5 });
    gm.lathe(horn[3][0], horn[3][1] - 0.05, horn[3][2], [[0.05, 0], [0.045, 0.05], [0.06, 0.09], [0.02, 0.15], [0, 0.2]], 8, 0xd8a52a, {});
    const eye = surface(P, [sd * 0.1, 1.79, -1.75], [sd, 0.02, -0.5]);
    put(m, BEAD, { ...xyz(at(...eye)), sx: 0.06, sy: 0.045, sz: 0.075, ry: (T.ry || 0) - sd * 0.45 }, 0xd8d0bc, flat);
    bead(m, at(eye[0] + sd * 0.028, eye[1], eye[2] - 0.022), 0.032, 0x0c0a08, { moss: 0 });
    if (Q) {
      for (const p of wrap(P, [sd * 0.54, 0.17, -1.42], [0, 0.1, -1], 14)) bead(gm, at(...p), 0.035, 0xd8a52a);
      for (const p of wrap(P, [sd * 0.81, 0.14, 0.64], [0, 0, 1], 14)) bead(gm, at(...p), 0.035, 0xd8a52a);
      for (let k = 0; k < 7; k++) { const p = surface(P, [sd * 0.05, 1.93, -1.55], [sd * k * 0.16, 0.6 - k * 0.06, -1]); bead(gm, at(...p), 0.028, 0xd8a52a); }
    }
  }
  // jewelled forehead, bell necklace, marigold garland, rope round the hump
  const brow = surface(P, [0, 1.76, -1.65], [0, 0.55, -1]); put(gm, BEAD, { ...xyz(at(...brow)), sx: 0.085, sy: 0.1, sz: 0.04, ry: T.ry || 0 }, 0xd8a52a, flat);
  const ax = [0, 0.56, -0.6];
  for (const [t, n, r, lift] of [[0.62, 30, 0.045, 0.02], [0.3, 38, 0.05, 0.035]]) wrap(P, [0, 1.1 + 0.56 * t, -0.85 - 0.6 * t], ax, n, 0, TAU, lift).forEach((p, k) => {
    bead(gm, at(...p), r, 0xd8a52a);
    if (t < 0.5 && k % 3 === 0) { const q = at(p[0], p[1] - 0.15, p[2]); gm.lathe(q[0], q[1], q[2], [[0.075, 0], [0.058, 0.03], [0.045, 0.1], [0, 0.13]], 8, 0xc99a2e, {}); }
  });
  if (Q) wrap(P, [0, 0.92, -0.8], [0, 0.42, -0.75], 60, 0, TAU, 0.07).forEach((p, k) => bead(m, at(...p), 0.085, k % 5 === 4 ? 0xe8e2cc : k % 2 ? 0xe27826 : 0xd9641a, { moss: 0, aob: 0, gao: 0, dirt: 0 }));
  for (const p of wrap(P, [0, 1.62, -0.42], [0, 1, -0.15], 30, 0, TAU, 0.015)) bead(gm, at(...p), 0.028, 0xb8862a);
}

// --------------------------------------------------------------------------------------------------- human figures
// a standing figure 1.75 tall (feet on y = 0, facing +z), posed by the positions of its joints
const POSES = {
  stand: { sway: 0, handR: [0.3, 1.2, 0.22], elbR: [0.34, 1.02, 0.02], handL: [-0.3, 0.82, 0.08], elbL: [-0.33, 1.08, -0.02], legR: [0.13, 0.52, 0.02, 0.14, 0.02], legL: [-0.13, 0.52, 0.02, -0.14, 0.02] },
  dance: { sway: 0.075, handR: [0.16, 1.86, 0.06], elbR: [0.46, 1.6, 0.02], handL: [-0.08, 1.2, 0.3], elbL: [-0.38, 1.14, 0.08], legR: [0.16, 0.52, 0.06, 0.07, 0.0], legL: [-0.26, 0.56, 0.2, -0.05, 0.16] },
  guard: { sway: 0.05, handR: [0.45, 0.84, 0.21], elbR: [0.43, 1.12, -0.02], handL: [-0.3, 1.42, 0.24], elbL: [-0.42, 1.12, 0.02], legR: [0.15, 0.52, 0.02, 0.17, 0.02], legL: [-0.22, 0.53, 0.16, 0.0, 0.14] },
  bless: { sway: -0.04, handR: [0.24, 1.3, 0.24], elbR: [0.37, 1.04, 0.04], handL: [-0.24, 1.06, 0.26], elbL: [-0.36, 1.06, 0.02], legR: [0.11, 0.52, 0.02, 0.1, 0.02], legL: [-0.13, 0.52, 0.04, -0.13, 0.03] },
};
const figurePrims = (pose) => {
  const q = POSES[pose], s = q.sway, hip = [s, 0.93, 0], chest = [s * 0.2, 1.27, 0.01], head = [-s * 0.45, 1.62, 0.02];
  const p = [
    ell(hip, [0.17, 0.12, 0.12], 0.06), cone([s * 0.9, 0.99, 0], chest, 0.12, 0.13, 0.08), ell(chest, [0.2, 0.17, 0.125], 0.08), cone([chest[0], 1.38, 0.01], head, 0.065, 0.06, 0.04),
    ell(head, [0.11, 0.14, 0.115], 0.025), ell([head[0], head[1] - 0.012, 0.135], [0.018, 0.038, 0.022], 0.012), ell([head[0], head[1] - 0.075, 0.095], [0.04, 0.018, 0.022], 0.01),
  ];
  for (const sd of [-1, 1]) {
    const hand = sd > 0 ? q.handR : q.handL, elb = sd > 0 ? q.elbR : q.elbL, leg = sd > 0 ? q.legR : q.legL, sh = [chest[0] + sd * 0.215, 1.38, 0];
    p.push(ell(sh, [0.085, 0.07, 0.075], 0.07), cone(sh, elb, 0.062, 0.045, 0.02), cone(elb, hand, 0.045, 0.031, 0.02), ell(hand, [0.047, 0.062, 0.035], 0.02));
    const knee = [leg[0], leg[1], leg[2] + 0.02], foot = [leg[3], 0.07, leg[4]];
    p.push(cone([hip[0] + sd * 0.09, 0.9, 0], knee, 0.105, 0.062, 0.03), cone(knee, foot, 0.062, 0.038, 0.025), ell([foot[0], 0.045, foot[2] + 0.055], [0.058, 0.042, 0.115], 0.025));
  }
  return { p, q, hip, chest, head };
};
const clothPrims = (pose) => {
  const q = POSES[pose], s = q.sway, p = [ell([s, 0.95, 0], [0.19, 0.13, 0.14], 0.05)];
  for (const sd of [-1, 1]) { const leg = sd > 0 ? q.legR : q.legL; p.push(cone([s + sd * 0.09, 0.92, 0], [leg[0], leg[1] - 0.06, leg[2] + 0.02], 0.125, 0.082, 0.07)); }
  p.push(cone([s, 0.9, 0.09], [s * 0.4, 0.3, 0.1], 0.06, 0.028, 0.04));   // the pleated front fold
  return p;
};
// stamps a figure at (x, y, z) with yaw ry and height 1.75 * s; gm (optional) receives the gilt jewellery and crown
export function figureStatue(m, gm, x, y, z, ry, s, o = {}) {
  const pose = o.pose || "stand", Q = o.Q == null ? 2 : o.Q, cell = o.cell || [0.05, 0.032, 0.022][Q], stone = o.stone || 0x948873, gold = o.gold || 0xc99a2e;
  const F = figurePrims(pose), T = { x, y, z, ry, s, sx: o.mirror ? -1 : 1 }, at = local(x, y, z, ry, s), mx = o.mirror ? -1 : 1;
  const body = cached("fig" + pose + cell, () => sculpt(F.p, cell));
  const q = { aob: 0, moss: 0.05, wet: 0.35, gao: 0.3, dirt: 0.25 };
  put(m, body, T, stone, q);
  const cloth = cached("figc" + pose + cell, () => sculpt(clothPrims(pose), cell * 1.05, { mod: (d, px, py, pz) => d + 0.006 * Math.sin(px * 95 + pz * 40) * (py < 0.86 ? 1 : 0) }));
  put(m, cloth, T, o.cloth || stone, q);
  const M = gm || m, G = gm ? gold : stone, P = (a) => at(a[0] * mx, a[1], a[2]), h = F.head;
  // crown (kirita makuta), ear discs, necklaces, belt, armlets
  const top = P([h[0], h[1] + 0.085, 0]);
  M.lathe(top[0], top[1], top[2], [[0.125, 0], [0.135, 0.03], [0.105, 0.05], [0.11, 0.1], [0.082, 0.12], [0.086, 0.17], [0.056, 0.19], [0.05, 0.24], [0.02, 0.27], [0, 0.31]].map(([r, t]) => [r * s, t * s]), Q ? 12 : 7, G, {});
  // gilded figures are painted icons: give them a face that reads from the road (eyes, brows, lips, a moustache for guardians)
  if (gm) {
    const front = (dx, dy, lift) => { const sf = surface(F.p, [h[0] + dx, h[1] + dy, 0], [0, 0, 1]); return P([sf[0], sf[1], sf[2] + lift]); };
    const dot = (p, r, wide, color) => put(m, BEAD, { x: p[0], y: p[1], z: p[2], ry, s: r * s, sx: wide }, color, { aob: 0, moss: 0, gao: 0, dirt: 0, jit: 0, vari: 0, bev: 0, wet: 0 });
    for (const sd of [-1, 1]) {
      dot(front(sd * 0.042, 0.022, 0.001), 0.019, 1.45, 0xece6d4);
      dot(front(sd * 0.042, 0.022, 0.018), 0.01, 1, 0x14100c);
      m.tube([front(sd * 0.012, 0.047, 0.006), front(sd * 0.044, 0.062, 0.008), front(sd * 0.078, 0.047, 0.006)], 0.007 * s, 0.005 * s, 4, 0x14100c, { aob: 0, moss: 0 });
      if (pose === "guard") m.tube([front(sd * 0.006, -0.044, 0.01), front(sd * 0.042, -0.058, 0.012), front(sd * 0.076, -0.036, 0.008)], 0.012 * s, 0.004 * s, 5, 0x14100c, { aob: 0, moss: 0 });
    }
    dot(front(0, -0.068, 0.002), 0.012, 2.1, 0x93392c);
  }
  if (!Q) return;
  for (const sd of [-1, 1]) {
    bead(M, P([h[0] + sd * 0.112, h[1] - 0.035, 0.01]), 0.032 * s, G);
    const hand = sd > 0 ? F.q.handR : F.q.handL, elb = sd > 0 ? F.q.elbR : F.q.elbL;
    for (const t of [0.82, 1]) for (const p of wrap(F.p, elb.map((v, k) => v + (hand[k] - v) * t * 0.82), [0, 1, 0], 9, 0, TAU, 0.006)) bead(M, P(p), 0.012 * s, G);
  }
  for (const [cy, n, r] of [[1.4, 16, 0.017], [1.31, 22, 0.014]]) for (let k = 0; k < n; k++) {
    const t = k / (n - 1) * 2 - 1, px = F.chest[0] + t * 0.13, py = cy - (1 - t * t) * 0.09, sf = surface(F.p, [px, py, 0], [0, 0, 1]);
    bead(M, P([sf[0], sf[1], sf[2] + 0.008]), r * s, G);
  }
  for (const p of wrap(cloth && clothPrims(pose), [F.hip[0], 1.01, 0], [0, 1, 0], 34, 0, TAU, 0.008)) bead(M, P(p), 0.024 * s, G);
  if (o.halo) { const hp = P([h[0], 1.0, -0.14]); band(M, Array.from({ length: 29 }, (_, i) => { const a = -0.25 + i / 28 * (Math.PI + 0.5); return [-Math.cos(a) * 0.46, Math.sin(a) * 0.95]; }), 0.055, 0, 0.05, o.haloColor || G, { T: { x: hp[0], y: hp[1], z: hp[2], ry, s } }); }
}

// ------------------------------------------------------------------------------------------------- lions and cow heads
export function lionStatue(m, T, color, Q = 2) {   // rampant lion, about 1 tall, facing +x
  const cell = [0.07, 0.045, 0.028][Q];
  const g = cached("lion" + Q, () => {
    const p = [...chain([[-0.22, 0.3, 0], [0, 0.48, 0], [0.12, 0.66, 0]], [0.17, 0.14, 0.16], 0.1), ell([0.14, 0.74, 0], [0.19, 0.2, 0.16], 0.06), ell([0.27, 0.8, 0], [0.12, 0.11, 0.1], 0.04), ell([0.37, 0.76, 0], [0.07, 0.055, 0.07], 0.03)];
    for (const sd of [-1, 1]) {
      p.push(...chain([[-0.22, 0.32, sd * 0.11], [-0.02, 0.18, sd * 0.13], [-0.14, 0.05, sd * 0.13], [0.02, 0.04, sd * 0.13]], [0.1, 0.065, 0.045, 0.045], 0.04), ...chain([[0.1, 0.56, sd * 0.11], [0.3, 0.46, sd * 0.13], [0.42, 0.58 + sd * 0.06, sd * 0.12]], [0.07, 0.045, 0.045], 0.03));
      p.push(ell([0.2, 0.93, sd * 0.09], [0.035, 0.055, 0.035], 0.02), ell([0.34, 0.83, sd * 0.065], [0.025, 0.025, 0.025], 0.008));
    }
    p.push(...chain([[-0.34, 0.3, 0], [-0.46, 0.5, 0], [-0.36, 0.72, 0], [-0.24, 0.7, 0]], [0.035, 0.03, 0.03, 0.055], 0.02));
    return sculpt(p, cell, { mod: (d, x, y, z) => (x > 0.02 && y > 0.55 && x < 0.25 ? d + 0.012 * Math.sin(y * 70) * Math.sin(z * 60) : d) });
  });
  put(m, g, T, color, { aob: 0, moss: 0.08, gao: 0 });
}
export function cowHead(m, T, color, Q = 2) {   // gomukhi spout: cow's head, mouth toward +z
  const cell = [0.09, 0.055, 0.035][Q];
  const g = cached("cow" + Q, () => {
    const p = [ell([0, 0, 0], [0.36, 0.38, 0.34], 0.1), cone([0, 0, 0.1], [0, -0.3, 0.52], 0.27, 0.18, 0.12), ell([0, -0.33, 0.54], [0.23, 0.18, 0.18], 0.06), cone([0, 0, -0.1], [0, -0.1, -0.5], 0.33, 0.36, 0.14)];
    for (const sd of [-1, 1]) p.push(ell([sd * 0.45, 0.02, -0.02], [0.24, 0.1, 0.13], 0.06, [0, 0, -sd * 0.35]), ell([sd * 0.2, 0.15, 0.22], [0.13, 0.07, 0.14], 0.06), ...chain([[sd * 0.2, 0.26, 0.02], [sd * 0.4, 0.48, 0.0], [sd * 0.34, 0.66, 0.08]], [0.09, 0.055, 0.02], 0.04), ell([sd * 0.11, -0.31, 0.72], [0.05, 0.04, 0.06], 0.02, null, true), ell([sd * 0.3, 0.06, 0.27], [0.05, 0.045, 0.05], 0.015));
    p.push(ell([0, -0.42, 0.66], [0.13, 0.035, 0.14], 0.02, null, true));
    return sculpt(p, cell);
  });
  put(m, g, T, color, { aob: 0, moss: 0.2, gao: 0 });
}

// -------------------------------------------------------------------------------------------------------- low relief
// 2D shapes -> a rounded heightfield carved toward +z. x in [-w/2, w/2], y in [0, h].
export const rc = (x1, y1, r1, x2, y2, r2, d) => ({ d, bev: Math.max(r1, r2), lo: [Math.min(x1 - r1, x2 - r2), Math.min(y1 - r1, y2 - r2)], hi: [Math.max(x1 + r1, x2 + r2), Math.max(y1 + r1, y2 + r2)],
  f: (x, y) => { const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy || 1e-9; let t = ((x - x1) * dx + (y - y1) * dy) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t; return Math.hypot(x - x1 - dx * t, y - y1 - dy * t) - (r1 + (r2 - r1) * t); } });
export const el = (cx, cy, rx, ry, d, a = 0) => { const R = Math.max(rx, ry), c = Math.cos(a), s = Math.sin(a); return { d, bev: Math.min(rx, ry), lo: [cx - R, cy - R], hi: [cx + R, cy + R], f: (x, y) => { const px = (x - cx) * c + (y - cy) * s, py = -(x - cx) * s + (y - cy) * c, k0 = Math.hypot(px / rx, py / ry), k1 = Math.hypot(px / (rx * rx), py / (ry * ry)); return k1 > 1e-9 ? k0 * (k0 - 1) / k1 : -Math.min(rx, ry); } }; };
export const bx = (cx, cy, hw, hh, d, bev = 0.02) => ({ d, bev, lo: [cx - hw, cy - hh], hi: [cx + hw, cy + hh], f: (x, y) => Math.max(Math.abs(x - cx) - hw, Math.abs(y - cy) - hh) });
export const arcS = (cx, cy, R, a0, a1, r0, r1, d, n = 8) => Array.from({ length: n }, (_, i) => { const t = i / n, u = (i + 1) / n, p = a0 + (a1 - a0) * t, q = a0 + (a1 - a0) * u; return rc(cx + Math.cos(p) * R, cy + Math.sin(p) * R, r0 + (r1 - r0) * t, cx + Math.cos(q) * R, cy + Math.sin(q) * R, r0 + (r1 - r0) * u, d); });
export function relief(shapes, w, h, cell) {
  cell *= 1.18;
  const nx = Math.max(2, Math.ceil(w / cell)), ny = Math.max(2, Math.ceil(h / cell)), dx = w / nx, dy = h / ny, H = new Float32Array((nx + 1) * (ny + 1));
  let top = 1e-4;
  for (const s of shapes) {
    const i0 = Math.max(0, Math.floor((s.lo[0] + w / 2) / dx)), i1 = Math.min(nx, Math.ceil((s.hi[0] + w / 2) / dx)), j0 = Math.max(0, Math.floor(s.lo[1] / dy)), j1 = Math.min(ny, Math.ceil(s.hi[1] / dy));
    if (s.d > top) top = s.d;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const d = s.f(-w / 2 + i * dx, j * dy); if (d >= 0) continue;
      const t = Math.min(1, -d / s.bev), z = s.d * (0.45 + 0.55 * Math.sqrt(t * (2 - t))), k = j * (nx + 1) + i; if (z > H[k]) H[k] = z;
    }
  }
  const g = Geo(), id = new Int32Array(H.length).fill(-1), hn = [];
  const at = (i, j) => H[clamp(j, 0, ny) * (nx + 1) + clamp(i, 0, nx)];
  const vert = (i, j) => {
    const k = j * (nx + 1) + i; if (id[k] >= 0) return id[k];
    const gx = (at(i + 1, j) - at(i - 1, j)) / (2 * dx), gy = (at(i, j + 1) - at(i, j - 1)) / (2 * dy), l = Math.hypot(gx, gy, 1);
    hn.push(Math.min(1, H[k] / top));
    return (id[k] = pushV(g, -w / 2 + i * dx, j * dy, H[k], -gx / l, -gy / l, 1 / l));
  };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * (nx + 1) + i; if (!H[k] && !H[k + 1] && !H[k + nx + 1] && !H[k + nx + 2]) continue;
    pushQ(g, vert(i, j), vert(i + 1, j), vert(i + 1, j + 1), vert(i, j + 1));
  }
  g.h = hn; g.w = w;
  return simplify(g, 0.135, 0.6);
}

// ------------------------------------------------------------------------------ carved tiles (height 1, any width)
const TILES = {
  elephant: { w: 1.12, shapes: () => [el(-0.06, 0.56, 0.36, 0.27, 0.2), el(0.3, 0.63, 0.19, 0.22, 0.25), el(0.2, 0.6, 0.11, 0.19, 0.31, 0.25), rc(0.4, 0.6, 0.085, 0.5, 0.34, 0.06, 0.22), rc(0.5, 0.34, 0.06, 0.45, 0.14, 0.045, 0.2), rc(0.45, 0.14, 0.045, 0.53, 0.14, 0.035, 0.18), rc(0.42, 0.48, 0.03, 0.55, 0.36, 0.012, 0.28),
    rc(-0.3, 0.45, 0.11, -0.34, 0.1, 0.075, 0.19), rc(-0.14, 0.45, 0.1, -0.1, 0.1, 0.07, 0.13), rc(0.1, 0.45, 0.1, 0.06, 0.1, 0.07, 0.13), rc(0.24, 0.45, 0.095, 0.29, 0.1, 0.07, 0.19), rc(-0.4, 0.62, 0.03, -0.47, 0.26, 0.022, 0.12), bx(-0.08, 0.66, 0.15, 0.11, 0.27, 0.03), rc(-0.23, 0.54, 0.018, 0.07, 0.54, 0.018, 0.3), el(0.36, 0.7, 0.028, 0.022, 0.32), bx(0, 0.035, 0.56, 0.035, 0.14)] },
  horse: { w: 1.1, shapes: () => [el(-0.08, 0.5, 0.27, 0.14, 0.18, 0.18), rc(0.1, 0.55, 0.1, 0.26, 0.78, 0.065, 0.2), rc(0.26, 0.8, 0.065, 0.42, 0.66, 0.035, 0.22), rc(0.26, 0.85, 0.02, 0.29, 0.95, 0.008, 0.2), ...arcS(0.12, 0.67, 0.14, 1.9, 0.6, 0.03, 0.02, 0.25, 4),
    rc(0.12, 0.46, 0.055, 0.34, 0.42, 0.035, 0.17), rc(0.34, 0.42, 0.035, 0.32, 0.24, 0.022, 0.17), rc(0.06, 0.42, 0.05, 0.2, 0.22, 0.03, 0.1), rc(0.2, 0.22, 0.03, 0.14, 0.08, 0.022, 0.1), rc(-0.28, 0.46, 0.07, -0.18, 0.26, 0.035, 0.18), rc(-0.18, 0.26, 0.035, -0.3, 0.07, 0.022, 0.18), rc(-0.22, 0.42, 0.06, -0.38, 0.24, 0.03, 0.1), rc(-0.38, 0.24, 0.03, -0.42, 0.07, 0.022, 0.1), ...arcS(-0.36, 0.38, 0.17, 1.7, 3.6, 0.05, 0.015, 0.15, 5),
    rc(-0.08, 0.62, 0.06, -0.04, 0.8, 0.065, 0.28), el(-0.03, 0.9, 0.055, 0.065, 0.3), rc(-0.03, 0.96, 0.035, -0.03, 0.99, 0.01, 0.27), rc(-0.04, 0.77, 0.028, 0.16, 0.68, 0.02, 0.32), rc(-0.08, 0.6, 0.04, 0.05, 0.44, 0.028, 0.32), rc(-0.1, 0.78, 0.014, -0.34, 0.95, 0.008, 0.22), bx(0, 0.025, 0.55, 0.025, 0.12)] },
  lion: { w: 1.0, shapes: () => [rc(-0.22, 0.4, 0.14, 0.06, 0.6, 0.16, 0.2), el(0.14, 0.7, 0.19, 0.2, 0.25), el(0.27, 0.74, 0.11, 0.1, 0.31), el(0.36, 0.7, 0.07, 0.05, 0.3), el(0.29, 0.79, 0.03, 0.03, 0.36), rc(0.18, 0.88, 0.03, 0.22, 0.97, 0.008, 0.25),
    rc(0.14, 0.52, 0.065, 0.36, 0.46, 0.04, 0.22), rc(0.36, 0.46, 0.04, 0.42, 0.62, 0.035, 0.22), rc(0.08, 0.45, 0.06, 0.24, 0.3, 0.035, 0.14), rc(-0.24, 0.36, 0.1, -0.06, 0.22, 0.06, 0.22), rc(-0.06, 0.22, 0.05, -0.2, 0.07, 0.035, 0.22), rc(-0.2, 0.07, 0.035, -0.06, 0.06, 0.03, 0.18), rc(-0.3, 0.34, 0.07, -0.28, 0.07, 0.035, 0.12),
    ...arcS(-0.3, 0.6, 0.17, 3.9, 0.9, 0.035, 0.03, 0.17, 8), el(-0.2, 0.74, 0.06, 0.09, 0.2, 0.4), ...arcS(0.11, 0.69, 0.2, 2.2, 4.3, 0.035, 0.03, 0.22, 5), bx(0, 0.025, 0.5, 0.025, 0.12)] },
  scroll: { w: 1.5, shapes: () => { const s = []; for (const [cx, up] of [[-0.375, 1], [0.375, -1]]) { const cy = 0.5 + up * 0.04; s.push(...arcS(cx, cy, 0.33, up > 0 ? Math.PI : -Math.PI, 0, 0.055, 0.055, 0.2, 10), ...arcS(cx + 0.06, cy, 0.22, 0, -up * 2.6, 0.048, 0.035, 0.18, 8), ...arcS(cx - 0.01, cy - up * 0.02, 0.1, -up * 2.6, -up * 6.0, 0.04, 0.03, 0.22, 8), el(cx, cy, 0.05, 0.05, 0.26)); for (let k = 0; k < 5; k++) { const a = up * (Math.PI - 0.4 - k * 0.6); s.push(el(cx + Math.cos(a) * 0.4, cy + Math.sin(a) * 0.4, 0.09, 0.04, 0.14, a + up * 1.0)); } s.push(el(cx + 0.28, 0.5 - up * 0.32, 0.1, 0.05, 0.15, up * 0.8), el(cx - 0.27, 0.5 - up * 0.27, 0.09, 0.045, 0.14, -up * 0.7)); } return s; } },
  dancer: { w: 0.7, shapes: () => [bx(-0.3, 0.46, 0.035, 0.42, 0.17), bx(0.3, 0.46, 0.035, 0.42, 0.17), el(-0.3, 0.9, 0.06, 0.035, 0.2), el(0.3, 0.9, 0.06, 0.035, 0.2), ...arcS(0, 0.72, 0.29, 0.1, Math.PI - 0.1, 0.035, 0.035, 0.15, 10),
    el(0.02, 0.77, 0.058, 0.07, 0.24), rc(0.02, 0.84, 0.045, 0.02, 0.93, 0.012, 0.22), rc(0.01, 0.66, 0.085, 0.04, 0.5, 0.055, 0.21), el(0.045, 0.43, 0.095, 0.065, 0.23), rc(-0.05, 0.67, 0.032, -0.19, 0.6, 0.026, 0.16), rc(-0.19, 0.6, 0.026, -0.1, 0.5, 0.022, 0.18), rc(0.07, 0.68, 0.032, 0.2, 0.74, 0.026, 0.16), rc(0.2, 0.74, 0.026, 0.11, 0.9, 0.022, 0.16),
    rc(0.07, 0.4, 0.055, 0.1, 0.25, 0.035, 0.19), rc(0.1, 0.25, 0.035, 0.05, 0.08, 0.025, 0.18), rc(0.01, 0.4, 0.05, -0.17, 0.3, 0.035, 0.19), rc(-0.17, 0.3, 0.035, -0.03, 0.2, 0.022, 0.21), bx(0, 0.04, 0.35, 0.04, 0.18)] },
  hamsa: { w: 0.95, shapes: () => [el(-0.04, 0.42, 0.24, 0.17, 0.19, 0.12), rc(0.14, 0.48, 0.08, 0.2, 0.66, 0.042, 0.2), rc(0.2, 0.66, 0.042, 0.16, 0.8, 0.045, 0.2), el(0.2, 0.82, 0.075, 0.065, 0.22), rc(0.26, 0.82, 0.03, 0.36, 0.74, 0.008, 0.2), ...[0, 1, 2, 3].map((k) => rc(-0.22, 0.46, 0.05, -0.34 - k * 0.025, 0.86 - k * 0.14, 0.022, 0.12 + k * 0.015)), el(-0.02, 0.45, 0.15, 0.08, 0.27, 0.45), rc(0.0, 0.3, 0.025, 0.03, 0.08, 0.018, 0.14), rc(-0.1, 0.3, 0.025, -0.1, 0.08, 0.018, 0.1), bx(0, 0.03, 0.475, 0.03, 0.13)] },
  makara: { w: 1.3, shapes: () => [rc(-0.1, 0.45, 0.2, 0.2, 0.5, 0.18, 0.2), rc(0.2, 0.56, 0.13, 0.5, 0.62, 0.06, 0.24), ...arcS(0.5, 0.71, 0.085, -1.57, 2.4, 0.055, 0.03, 0.24, 8), rc(0.18, 0.36, 0.09, 0.46, 0.3, 0.04, 0.22), el(0.2, 0.66, 0.055, 0.055, 0.34), ...[0, 1, 2, 3].map((k) => rc(0.28 + k * 0.055, 0.46, 0.02, 0.3 + k * 0.055, 0.39, 0.004, 0.2)), ...arcS(-0.34, 0.56, 0.24, -0.6, 4.3, 0.12, 0.03, 0.18, 12), ...arcS(-0.34, 0.56, 0.09, 4.3, 7.2, 0.035, 0.025, 0.23, 7), rc(0.0, 0.3, 0.05, 0.1, 0.1, 0.03, 0.18), rc(0.1, 0.1, 0.03, 0.2, 0.09, 0.02, 0.18), bx(0, 0.025, 0.65, 0.025, 0.12)] },
  rosette: { w: 1.0, shapes: () => { const s = [el(0, 0.5, 0.11, 0.11, 0.26)]; for (let k = 0; k < 10; k++) { const a = k / 10 * TAU; s.push(el(Math.cos(a) * 0.23, 0.5 + Math.sin(a) * 0.23, 0.15, 0.062, 0.18, a)); } for (let k = 0; k < 24; k++) { const a = k / 24 * TAU; s.push(el(Math.cos(a) * 0.43, 0.5 + Math.sin(a) * 0.43, 0.043, 0.043, 0.14)); } for (const x of [-0.42, 0.42]) for (const y of [0.08, 0.92]) s.push(el(x, y, 0.08, 0.08, 0.12)); return s; } },
  kirti: { w: 1.1, shapes: () => { const s = [el(0, 0.5, 0.27, 0.27, 0.2), el(0, 0.45, 0.07, 0.09, 0.34), rc(-0.2, 0.3, 0.05, 0.2, 0.3, 0.05, 0.28), el(0, 0.2, 0.13, 0.07, 0.18)]; for (const sd of [-1, 1]) { s.push(el(sd * 0.13, 0.57, 0.085, 0.075, 0.31), el(sd * 0.13, 0.57, 0.035, 0.035, 0.42), ...arcS(sd * 0.13, 0.57, 0.11, 0.3, 2.85, 0.03, 0.03, 0.34, 6), rc(sd * 0.1, 0.29, 0.028, sd * 0.11, 0.18, 0.004, 0.33), ...arcS(sd * 0.3, 0.72, 0.14, sd > 0 ? 3.6 : -0.5, sd > 0 ? -0.3 : 3.4, 0.05, 0.018, 0.22, 7), ...arcS(sd * 0.4, 0.34, 0.11, sd > 0 ? 2.6 : 0.5, sd > 0 ? -2.0 : 5.1, 0.045, 0.015, 0.16, 7)); } for (let k = 0; k < 5; k++) s.push(el((k - 2) * 0.1, 0.8 + (2 - Math.abs(k - 2)) * 0.035, 0.045, 0.085, 0.24, -(k - 2) * 0.3)); return s; } },
  deity: { w: 0.8, shapes: () => [el(0, 0.77, 0.062, 0.072, 0.24), rc(0, 0.84, 0.052, 0, 0.95, 0.014, 0.22), el(0, 0.77, 0.15, 0.15, 0.06), rc(0, 0.66, 0.1, 0, 0.5, 0.065, 0.2), el(0, 0.43, 0.11, 0.07, 0.22), ...[-1, 1].flatMap((sd) => [rc(sd * 0.1, 0.66, 0.035, sd * 0.2, 0.52, 0.027, 0.16), rc(sd * 0.2, 0.52, 0.027, sd * 0.13, sd > 0 ? 0.64 : 0.4, 0.022, 0.19), rc(sd * 0.06, 0.4, 0.06, sd * 0.08, 0.23, 0.038, 0.19), rc(sd * 0.08, 0.23, 0.035, sd * 0.09, 0.08, 0.025, 0.17), bx(sd * 0.33, 0.45, 0.03, 0.4, 0.15)]), ...arcS(0, 0.63, 0.34, 0.15, Math.PI - 0.15, 0.04, 0.04, 0.17, 12), rc(0, 0.4, 0.03, 0, 0.1, 0.014, 0.2), bx(0, 0.04, 0.38, 0.04, 0.2)] },
};
// a carved tile of unit height; res: cells per unit height
const STEPS = [10, 14, 19, 26, 36, 46];   // few resolutions, so tiles are shared and built once
export const tile = (name, r, res = STEPS.reduce((a, b) => (Math.abs(b - r * reliefScale()) < Math.abs(a - r * reliefScale()) ? b : a))) => cached("tile" + name + res, () => relief(TILES[name].shapes(), TILES[name].w, 1, 1 / res));
// run a tile along wall edges (from `edges()`), each tile `h` tall
export function frieze(m, name, list, y, h, color, o = {}) {
  const res = o.res || 26, g = tile(name, res), w = TILES[name].w;
  for (const e of list) {
    const n = Math.max(1, Math.round(e.len / (w * h))), tw = e.len / n;
    for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; put(m, g, { x: e.ax + (e.bx - e.ax) * t, y, z: e.az + (e.bz - e.az) * t, ry: e.ry, s: h, sx: (tw / (w * h)) * (o.mirror && k % 2 ? -1 : 1) }, color, Object.assign({ aob: 0, bev: 0, moss: 0.1 }, o.q)); }
  }
}
// a single carved panel facing yaw ry, h tall
export function panel(m, name, x, y, z, ry, h, color, o = {}) { put(m, tile(name, o.res || 40), { x, y, z, ry, s: h, sx: o.sx || 1 }, color, Object.assign({ aob: 0, bev: 0, moss: 0.08 }, o.q)); }
// moulded pedestal helper
export const pedestal = (m, x, y, z, w, d, h, color, p = 0.18) => mould(m, rectPoly(w - p * 2, d - p * 2, x, z), plinthProfile(h, p), y, color, { cap: true, moss: 0.3 });

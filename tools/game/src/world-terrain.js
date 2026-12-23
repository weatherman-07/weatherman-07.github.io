// Terrain: analytic height model baked to a 257x257 grid (shared by the render mesh, the Rapier heightfield and heightAt),
// roads / terraces / river / pond / stepwell carved in, plus vertex masks painted for the terrain shader.
import * as THREE from "three";
import { clamp, lerp, sstep, createNoise, samplePath } from "./world-util.js";
import { WL, GRID, BOUNDS, RIVER, riverZ, riverHalfW, riverDist, L, ROADS, PLATEAUS, RAMPS, ZONES, CLIFFS, DIPS, CHANNELS } from "./world-layout.js";

const sdfRect = (p, x, z) => {   // optional p.rot (rotation of the rect about Y) and p.corner (corner radius)
  let dx = x - p.x, dz = z - p.z; if (p.rot) { const c = Math.cos(p.rot), s = Math.sin(p.rot), lx = c * dx - s * dz; dz = s * dx + c * dz; dx = lx; }
  const cr = p.corner || 0, qx = Math.abs(dx) - (p.rx - cr), qz = Math.abs(dz) - (p.rz - cr);
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - cr;
};
const sdfOf = (p, x, z) => (p.r ? Math.hypot(x - p.x, z - p.z) - p.r : sdfRect(p, x, z));

const lin = (a, s) => { if (s <= a[0][0]) return a[0][1]; for (let i = 1; i < a.length; i++) if (s <= a[i][0]) { const t = (s - a[i - 1][0]) / (a[i][0] - a[i - 1][0]); return a[i - 1][1] + (a[i][1] - a[i - 1][1]) * t; } return a[a.length - 1][1]; };

export function buildTerrainData() {
  const noise = createNoise(20261204), fbm = noise.fbm;
  const N = GRID.N, n1 = N + 1, cell = GRID.cell, half = GRID.half, cnt = n1 * n1;
  const H = new Float32Array(cnt), pave = new Float32Array(cnt), slab = new Float32Array(cnt), mud = new Float32Array(cnt), dip = new Float32Array(cnt);
  const roadD = new Float32Array(cnt).fill(1e9), roadH = new Float32Array(cnt), roadW = new Float32Array(cnt), roadK = new Uint8Array(cnt);
  const gx = (j) => -half + j * cell, gz = (i) => -half + i * cell;

  const softMax = (h, f) => { const d = h - f; return f + 0.5 * (d + Math.sqrt(d * d + 0.25)); };
  const base = (x, z) => {
    const R = Math.hypot(x, z), ang = Math.atan2(z, x), ca = Math.cos(ang), sa = Math.sin(ang);
    let h = 1.9 + 1.25 * fbm(x * 0.010 + 11.3, z * 0.010 + 4.7, 4) + 0.3 * fbm(x * 0.045 + 3.1, z * 0.045 - 8.2, 3) + 0.1 * fbm(x * 0.13, z * 0.13, 2) - 0.006 * z;
    h = softMax(h, 0.95);
    const bk = BOUNDS / 148, rs = bk * (108 + 7 * fbm(ca * 1.3 + 7, sa * 1.3, 2)), t = sstep(rs, 152 * bk, R);
    const crest = 33 + 13 * fbm(ca * 2.2 + 2, sa * 2.2 - 1, 3) + (z < 0 ? 14 * sstep(-70, -140, z) : 0);
    h += t * t * crest + t * 5 + sstep(122 * bk, 152 * bk, R) * 7 * noise.ridge(x * 0.03 + 9, z * 0.03, 4);
    return h;
  };
  const platW = (p, x, z) => 1 - sstep(0, p.blend, Math.max(0, sdfOf(p, x, z)));
  const bp = (x, z) => {   // base + terraces (point-wise)
    let h = base(x, z);
    for (const p of PLATEAUS) { const w = platW(p, x, z); if (w > 0) h = lerp(h, p.h + (p.pave ? 0 : 0.07 * fbm(x * 0.2 + 5, z * 0.2, 2)), w); }
    return h;
  };

  // ---- pass 1: base + terraces + paving masks ----
  for (let i = 0; i < n1; i++) for (let j = 0; j < n1; j++) {
    const x = gx(j), z = gz(i), k = i * n1 + j; H[k] = bp(x, z);
    for (const p of PLATEAUS) {
      if (p.pave) { const d = sdfOf(p, x, z), pv = 1 - sstep(-1.5, 3.0, d); if (pv > pave[k]) { pave[k] = pv; slab[k] = p.pave === 2 ? 1 : 0; } }
      if (p.mud) { const d = sdfOf(p, x, z), mv = (1 - sstep(-3, 2.5, d)) * p.mud; if (mv > mud[k]) mud[k] = mv; }
    }
  }
  const sampleH = (x, z) => { const fx = clamp((x + half) / cell, 0, N - 1e-4), fz = clamp((z + half) / cell, 0, N - 1e-4), j = Math.floor(fx), i = Math.floor(fz), tx = fx - j, tz = fz - i; const a = H[i * n1 + j], b = H[i * n1 + j + 1], c = H[(i + 1) * n1 + j], d = H[(i + 1) * n1 + j + 1]; return a + (b - a) * tx + (c - a) * tz + (a - b - c + d) * tx * tz; };

  // ---- pass 2: roads. Profile = smoothed terrain along the path, pinned at chosen heights, then splatted into the grid ----
  const paths = [];
  for (const r of ROADS) {
    const sp = samplePath(r.pts, 2), P = sp.pts, n = P.length, h = P.map((p) => bp(p.x, p.z));
    if (r.profile === "pins" && sp.pins.length > 1) {
      const pn = sp.pins; for (let i = 0; i < n; i++) h[i] = lin(pn.map((q) => [q.s, q.h]), P[i].s);
      for (let pass = 0; pass < 3; pass++) { const c = h.slice(); for (let i = 0; i < n; i++) { let s = 0, w = 0; for (let d = -2; d <= 2; d++) { s += c[clamp(i + d, 0, n - 1)]; w++; } h[i] = s / w; } }
    } else {
      for (let pass = 0; pass < 4; pass++) { const c = h.slice(); for (let i = 0; i < n; i++) { let s = 0, w = 0; for (let d = -3; d <= 3; d++) { const q = clamp(i + d, 0, n - 1); s += c[q]; w++; } h[i] = s / w; } }
      for (const pin of sp.pins) for (let i = 0; i < n; i++) { const w = 1 - sstep(0, 18, Math.abs(P[i].s - pin.s)); if (w > 0) h[i] = lerp(h[i], pin.h, w); }
    }
    paths.push({ r, P, h });
    const m = r.w / 2 + 6;
    for (let s = 0; s < n - 1; s++) {
      const a = P[s], b = P[s + 1], dx = b.x - a.x, dz = b.z - a.z, len2 = dx * dx + dz * dz || 1;
      const j0 = Math.max(0, Math.floor((Math.min(a.x, b.x) - m + half) / cell)), j1 = Math.min(N, Math.ceil((Math.max(a.x, b.x) + m + half) / cell));
      const i0 = Math.max(0, Math.floor((Math.min(a.z, b.z) - m + half) / cell)), i1 = Math.min(N, Math.ceil((Math.max(a.z, b.z) + m + half) / cell));
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const x = gx(j), z = gz(i), t = clamp(((x - a.x) * dx + (z - a.z) * dz) / len2, 0, 1), d = Math.hypot(x - (a.x + dx * t), z - (a.z + dz * t)), k = i * n1 + j;
        if (d < m && d < roadD[k]) { roadD[k] = d; roadH[k] = h[s] + (h[s + 1] - h[s]) * t; roadW[k] = r.w; roadK[k] = r.kind === "stone" ? 1 : 2; }
      }
    }
  }
  for (let k = 0; k < cnt; k++) {
    if (roadD[k] > 1e8) continue; const w = roadW[k], d = roadD[k];
    const wr = 1 - sstep(w / 2 + 0.3, w / 2 + 5.5, d); H[k] = lerp(H[k], roadH[k], wr);
    if (roadK[k] === 1) { const pv = 1 - sstep(w / 2 - 0.6, w / 2 + 0.9, d); if (pv > pave[k]) { pave[k] = pv; slab[k] = 0; } }
    else { const mv = 1 - sstep(w / 2 - 1.2, w / 2 + 1.4, d); if (mv > mud[k]) mud[k] = mv; }
  }

  // ---- pass 3: jump ramps ----
  for (const rp of RAMPS) {
    const dx = -Math.sin(rp.yaw), dz = -Math.cos(rp.yaw), px = -dz, pz = dx, m = rp.len + rp.wid + 6;
    const j0 = Math.max(0, Math.floor((rp.x - m + half) / cell)), j1 = Math.min(N, Math.ceil((rp.x + m + half) / cell)), i0 = Math.max(0, Math.floor((rp.z - m + half) / cell)), i1 = Math.min(N, Math.ceil((rp.z + m + half) / cell));
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const rx = gx(j) - rp.x, rz = gz(i) - rp.z, u = rx * dx + rz * dz, v = rx * px + rz * pz;
      let y = 0; if (u < 0 && u > -rp.len) y = rp.rise * Math.pow(1 + u / rp.len, 1.4); else if (u >= 0 && u < 3.5) y = rp.rise * (1 - sstep(0, 3.5, u));
      if (y > 0) { const lat = 1 - sstep(rp.wid / 2 - 0.5, rp.wid / 2 + 2, Math.abs(v)); H[i * n1 + j] += y * lat; }
    }
  }

  // ---- pass 3b: cliff walls behind facades, visual dips ----
  for (const c of CLIFFS) {
    const cs = Math.cos(c.yaw), sn = Math.sin(c.yaw);
    for (let i = 0; i < n1; i++) for (let j = 0; j < n1; j++) {
      const dx = gx(j) - c.x, dz = gz(i) - c.z, lx = dx * cs - dz * sn, lz = dx * sn + dz * cs, behind = -lz;
      if (behind < c.from - 2) continue;
      const lat = 1 - sstep(c.w / 2 - 8, c.w / 2 + 12, Math.abs(lx)), k = i * n1 + j;
      const hh = c.y + c.h * sstep(c.from, c.from + c.len, behind) * lat * (1 - sstep(c.from + c.len + 18, c.from + c.len + 40, behind)); if (hh > H[k]) H[k] = hh;
    }
  }
  for (const dp of DIPS) {
    const j0 = Math.max(0, Math.floor((dp.x - dp.rx - 3 + half) / cell)), j1 = Math.min(N, Math.ceil((dp.x + dp.rx + 3 + half) / cell)), i0 = Math.max(0, Math.floor((dp.z - dp.rz - 3 + half) / cell)), i1 = Math.min(N, Math.ceil((dp.z + dp.rz + 3 + half) / cell));
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const d = sdfRect({ x: dp.x, z: dp.z, rx: dp.rx, rz: dp.rz }, gx(j), gz(i)), w = 1 - sstep(-0.5, 1.2, d); if (w > 0) dip[i * n1 + j] = Math.max(dip[i * n1 + j], dp.d * w); }
  }

  // ---- pass 4: flat pads under every zone ----
  for (const z of ZONES) {
    const target = sampleH(z.x, z.z), r0 = z.radius + 2, bl = 5, m = r0 + bl;
    const j0 = Math.max(0, Math.floor((z.x - m + half) / cell)), j1 = Math.min(N, Math.ceil((z.x + m + half) / cell)), i0 = Math.max(0, Math.floor((z.z - m + half) / cell)), i1 = Math.min(N, Math.ceil((z.z + m + half) / cell));
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const d = Math.hypot(gx(j) - z.x, gz(i) - z.z), w = 1 - sstep(r0, r0 + bl, d); if (w > 0) H[i * n1 + j] = lerp(H[i * n1 + j], target, w); }
  }
  // ---- pass 4b: plateaus flagged `late` (the colossus aprons) go on after the zone pads so a neighbouring pad cannot bury them; a road keeps its own bed ----
  for (const p of PLATEAUS) {
    if (!p.late) continue;
    for (let i = 0; i < n1; i++) for (let j = 0; j < n1; j++) {
      const x = gx(j), z = gz(i), k = i * n1 + j, w = platW(p, x, z); if (w <= 0) continue;
      const wr = roadD[k] < 1e8 ? 1 - sstep(roadW[k] / 2 + 0.3, roadW[k] / 2 + 5.5, roadD[k]) : 0;
      H[k] = lerp(H[k], p.h + (p.pave ? 0 : 0.07 * fbm(x * 0.2 + 5, z * 0.2, 2)), w * (1 - wr));
    }
  }

  // ---- pass 5: water: river, lotus pond, stepwell pit ----
  const sw = L.stepwell, pd = L.pond;
  const chD = new Float32Array(cnt).fill(1e9), chS = new Float32Array(cnt), chI = new Int8Array(cnt).fill(-1), chTx = new Float32Array(cnt), chTz = new Float32Array(cnt);
  CHANNELS.forEach((ch, ci) => {
    const sp = samplePath(ch.pts, 1.5), P = sp.pts, m = Math.max(...ch.hw.map((a) => a[1])) + ch.bank + 2;
    for (let q = 0; q < P.length - 1; q++) {
      const a = P[q], b = P[q + 1], dx = b.x - a.x, dz = b.z - a.z, len2 = dx * dx + dz * dz || 1, ln = Math.sqrt(len2);
      const j0 = Math.max(0, Math.floor((Math.min(a.x, b.x) - m + half) / cell)), j1 = Math.min(N, Math.ceil((Math.max(a.x, b.x) + m + half) / cell));
      const i0 = Math.max(0, Math.floor((Math.min(a.z, b.z) - m + half) / cell)), i1 = Math.min(N, Math.ceil((Math.max(a.z, b.z) + m + half) / cell));
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const x = gx(j), z = gz(i), t = clamp(((x - a.x) * dx + (z - a.z) * dz) / len2, 0, 1), dd = Math.hypot(x - (a.x + dx * t), z - (a.z + dz * t)), k = i * n1 + j;
        if (dd < m && dd < chD[k]) { chD[k] = dd; chS[k] = a.s + (b.s - a.s) * t; chI[k] = ci; chTx[k] = dx / ln * ch.flowDir; chTz[k] = dz / ln * ch.flowDir; }
      }
    }
  });
  const flowX = new Float32Array(cnt), flowZ = new Float32Array(cnt);
  for (let i = 0; i < n1; i++) for (let j = 0; j < n1; j++) {
    const x = gx(j), z = gz(i), k = i * n1 + j; let h = H[k];
    // river
    const hw = riverHalfW(x), dr = riverDist(x, z);
    if (x >= RIVER.xEnd && dr < hw + 5) { const u = Math.min(1, dr / hw), bed = -1.55 * Math.pow(Math.max(0, 1 - u * u), 0.85); h = dr < hw ? bed : lerp(0, H[k], sstep(hw, hw + 5, dr)); }
    if (x >= RIVER.xEnd - 1 && dr < hw + 1.5) { const w = 1 - sstep(hw * 0.75, hw + 1.5, dr), sl = riverZ(x + 0.5) - riverZ(x - 0.5), il = 1 / Math.sqrt(1 + sl * sl); flowX[k] += il * w; flowZ[k] += sl * il * w; }
    if (chI[k] >= 0) {
      const ch = CHANNELS[chI[k]], s = chS[k], d = chD[k], cw = lin(ch.hw, s), roadHere = roadD[k] < 1e8 && roadD[k] < roadW[k] / 2 + 1.4;
      if (d < cw + ch.bank && !roadHere) {
        const bed = lin(ch.bed, s), b = Math.min(bed, h - 0.3), u = Math.min(1, d / cw);
        h = d < cw ? b - 0.18 * (1 - u * u) : lerp(b, h, sstep(cw, cw + ch.bank, d));
        const w = 1 - sstep(cw * 0.7, cw + 1.2, d); flowX[k] += chTx[k] * w; flowZ[k] += chTz[k] * w;
      }
    }
    // lotus pond with a central island
    const dp = Math.hypot(x - pd.x, z - pd.z);
    if (dp < pd.r + 5) {
      const bowl = -1.25 * (1 - sstep(9.5, pd.r, dp)), inner = lerp(1.05, bowl, sstep(pd.island - 0.8, 9.6, dp));
      h = dp < pd.r ? inner : lerp(0, h, sstep(pd.r, pd.r + 4.5, dp));
    }
    // stepwell: square pit with linear sides (the stepped stonework is a separate mesh), floor below the water level
    const dx = Math.abs(x - sw.x), dz = Math.abs(z - sw.z), dc = Math.max(dx, dz);
    if (dc < sw.half + 1.6) {
      const prof = lerp(sw.floor, sw.y, clamp((dc - 4.4) / (sw.half - 0.6 - 4.4), 0, 1)), t = sstep(sw.half - 0.6, sw.half + 1.4, dc);
      h = lerp(prof, h, t); if (dc < sw.half) dip[k] = Math.max(dip[k], 0.6 * (1 - sstep(sw.half - 1.2, sw.half - 0.1, dc)));
    }
    H[k] = h;
  }
  // water-level mask for painting / depth texture
  return { N, n1, cell, half, H, pave, slab, mud, dip, roadD, roadW, roadK, noise, paths, flowX, flowZ };
}

// bilinear lookups on the baked grid
export function makeSampler(d) {
  const { N, n1, cell, half, H } = d;
  const heightAt = (x, z) => {
    const fx = clamp((x + half) / cell, 0, N - 1e-4), fz = clamp((z + half) / cell, 0, N - 1e-4), j = Math.floor(fx), i = Math.floor(fz), tx = fx - j, tz = fz - i;
    const a = H[i * n1 + j], b = H[i * n1 + j + 1], c = H[(i + 1) * n1 + j], e = H[(i + 1) * n1 + j + 1];
    return a + (b - a) * tx + (c - a) * tz + (a - b - c + e) * tx * tz;
  };
  const slopeAt = (x, z) => { const e = 1; return Math.hypot(heightAt(x + e, z) - heightAt(x - e, z), heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e); };
  // distance from (x,z) to the nearest road edge (<0 on the road); uses the splatted road distance grid
  const roadEdge = (x, z) => {
    const fx = clamp((x + half) / cell, 0, N - 1e-4), fz = clamp((z + half) / cell, 0, N - 1e-4), j = Math.round(fx), i = Math.round(fz), k = Math.min(n1 - 1, i) * n1 + Math.min(n1 - 1, j);
    return d.roadD[k] > 1e8 ? 99 : d.roadD[k] - d.roadW[k] / 2;
  };
  const paveAt = (x, z) => { const j = clamp(Math.round((x + half) / cell), 0, N), i = clamp(Math.round((z + half) / cell), 0, N); return d.pave[i * n1 + j]; };
  return { heightAt, slopeAt, roadEdge, paveAt };
}

// ------------------------------------------------------------------------------------------------ render mesh + material
export function buildTerrainGeometry(d, noise) {
  const { N, n1, cell, half, H, pave, slab, mud, dip, roadD, roadW, roadK } = d, cnt = n1 * n1, fbm = noise.fbm;
  const pos = new Float32Array(cnt * 3), nor = new Float32Array(cnt * 3), col = new Float32Array(cnt * 3), s1 = new Float32Array(cnt * 4), s2 = new Float32Array(cnt * 4);
  const hv = (i, j) => { i = clamp(i, 0, N); j = clamp(j, 0, N); const k = i * n1 + j; return H[k] - dip[k]; };
  for (let i = 0; i < n1; i++) for (let j = 0; j < n1; j++) {
    const k = i * n1 + j, x = -half + j * cell, z = -half + i * cell, h = H[k], hvis = h - dip[k];
    pos[k * 3] = x; pos[k * 3 + 1] = hvis; pos[k * 3 + 2] = z;
    const dhx = (hv(i, j + 1) - hv(i, j - 1)) / (2 * cell), dhz = (hv(i + 1, j) - hv(i - 1, j)) / (2 * cell), il = 1 / Math.sqrt(dhx * dhx + dhz * dhz + 1);
    nor[k * 3] = -dhx * il; nor[k * 3 + 1] = il; nor[k * 3 + 2] = -dhz * il;
    const slope = Math.hypot(dhx, dhz), R = Math.hypot(x, z);
    const rock = sstep(0.62, 1.15, slope), nearWater = sstep(1.5, 0.15, h - WL);
    const roadMask = roadD[k] > 1e8 ? 0 : 1 - sstep(roadW[k] / 2 - 0.4, roadW[k] / 2 + 1.5, roadD[k]);
    const lush = sstep(-0.35, 0.45, fbm(x * 0.028 + 3, z * 0.028 - 9, 3));
    const pv = pave[k] * (1 - 0.35 * sstep(0.2, 0.9, fbm(x * 0.09, z * 0.09, 2)) * (slab[k] > 0.5 ? 1 : 0.4));
    const grass = (1 - rock) * (0.5 + 0.5 * lush) * (1 - roadMask * 0.9) * (1 - pv) * (1 - nearWater * 0.85) * (1 - mud[k] * 0.9);
    const wet = clamp(0.28 + nearWater * 0.7 + mud[k] * 0.45 + pv * 0.55, 0, 1);
    s1[k * 4] = pv; s1[k * 4 + 1] = wet; s1[k * 4 + 2] = grass; s1[k * 4 + 3] = rock;
    s2[k * 4] = slab[k]; s2[k * 4 + 1] = Math.max(mud[k], nearWater * 0.8); s2[k * 4 + 2] = sstep(BOUNDS * 0.68, BOUNDS * 1.01, R); s2[k * 4 + 3] = 0;
    // vertex tint: soft AO in hollows, slightly lighter on rises, darker toward the rim
    const hollow = clamp(0.5 - (hv(i + 2, j) + hv(i - 2, j) + hv(i, j + 2) + hv(i, j - 2) - 4 * hvis) * 0.12, 0.45, 1.15);
    const tint = hollow * (1 - 0.12 * sstep(BOUNDS * 0.74, BOUNDS * 1.01, R));
    col[k * 3] = tint; col[k * 3 + 1] = tint; col[k * 3 + 2] = tint;
  }
  const idx = new Uint32Array(N * N * 6); let q = 0;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const a = i * n1 + j, b = a + 1, c = a + n1, e = c + 1; idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = e; }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.setAttribute("aSurf", new THREE.BufferAttribute(s1, 4)); g.setAttribute("aSurf2", new THREE.BufferAttribute(s2, 4)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}

const TGLSL = /* glsl */`
float hash21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec3 bumpN(vec3 sp, vec3 sn, vec2 dH, float fd){
  vec3 sx = normalize(dFdx(sp)), sy = normalize(dFdy(sp)), r1 = cross(sy, sn), r2 = cross(sn, sx);
  float det = dot(sx, r1) * fd; vec3 g = sign(det) * (dH.x * r1 + dH.y * r2);
  return normalize(abs(det) * sn - g);
}
vec4 triS(sampler2D t, vec3 p, vec3 w, float s){ return texture2D(t, p.zy * s) * w.x + texture2D(t, p.xz * s) * w.y + texture2D(t, p.xy * s) * w.z; }
`;

export function makeTerrainMaterial(sh) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, envMapIntensity: 0.9 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uNzA: sh.U.uNzA, uNzB: sh.U.uNzB, uWet: sh.U.uWet, uTime: sh.U.uTime, uDay: sh.U.uDay });
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 aSurf; attribute vec4 aSurf2; varying vec4 vSurf; varying vec4 vSurf2; varying vec3 vWP; varying vec3 vWN;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSurf = aSurf; vSurf2 = aSurf2; vWP = (modelMatrix * vec4(position, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * normal);");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform sampler2D uNzA, uNzB; uniform float uWet, uTime, uDay; varying vec4 vSurf; varying vec4 vSurf2; varying vec3 vWP; varying vec3 vWN;\n" + TGLSL)
      .replace("#include <color_fragment>", /* glsl */`#include <color_fragment>
      vec3 wn_ = normalize(vWN); vec3 tw_ = pow(abs(wn_), vec3(4.0)); tw_ /= (tw_.x + tw_.y + tw_.z);
      vec4 m1_ = texture2D(uNzA, vWP.xz * 0.031);
      vec4 m2_ = triS(uNzA, vWP, tw_, 0.21);
      vec4 m3_ = triS(uNzA, vWP, tw_, 1.31);
      float pave_ = vSurf.x, wetV_ = vSurf.y, grass_ = vSurf.z, rock_ = vSurf.w, slabT_ = vSurf2.x, mud_ = vSurf2.y;
      // layers
      vec3 mudC = mix(vec3(0.052, 0.036, 0.025), vec3(0.105, 0.078, 0.052), m2_.g * 0.6 + m3_.a * 0.4);
      vec3 grassC = mix(vec3(0.026, 0.066, 0.02), vec3(0.092, 0.17, 0.04), smoothstep(0.25, 0.75, m2_.r * 0.5 + m3_.a * 0.5));
      grassC = mix(grassC, vec3(0.13, 0.19, 0.05), smoothstep(0.78, 0.95, m3_.g) * 0.5);
      float strata_ = 0.5 + 0.5 * sin(vWP.y * 1.9 + m2_.g * 5.0 + m1_.b * 3.0);
      vec3 rockC = mix(vec3(0.075, 0.07, 0.06), vec3(0.17, 0.15, 0.125), m2_.b * 0.5 + strata_ * 0.5) * (0.75 + 0.5 * m3_.a);
      rockC = mix(rockC, vec3(0.05, 0.1, 0.035), smoothstep(0.55, 0.8, m1_.g) * (1.0 - rock_) * 0.0 + smoothstep(0.62, 0.8, m2_.r) * 0.35 * step(0.3, tw_.y));
      vec4 w1_ = texture2D(uNzB, vWP.xz * 0.43);
      float cb_ = smoothstep(0.025, 0.2, w1_.g);
      vec3 stoneC = mix(vec3(0.19, 0.17, 0.135), vec3(0.3, 0.27, 0.22), w1_.b) * (0.7 + 0.55 * m3_.a);
      vec3 cobble_ = mix(mix(vec3(0.03, 0.035, 0.02), vec3(0.04, 0.07, 0.025), m2_.r), stoneC, cb_);
      vec2 sg_ = vWP.xz / vec2(2.1, 1.35); float row_ = floor(sg_.y); sg_.x += hash21(vec2(row_, 1.7)) * 5.0;
      vec2 sf_ = fract(sg_), sid_ = floor(sg_); float se_ = min(min(sf_.x, 1.0 - sf_.x) * 0.75, min(sf_.y, 1.0 - sf_.y));
      float sb_ = smoothstep(0.008, 0.045, se_);
      vec3 slab_ = mix(vec3(0.03, 0.04, 0.02), mix(vec3(0.17, 0.155, 0.125), vec3(0.28, 0.255, 0.21), hash21(sid_ + 3.0)) * (0.65 + 0.6 * m2_.b) * (0.8 + 0.4 * m3_.a), sb_);
      vec3 pav_ = mix(cobble_, slab_, slabT_);
      float pM_ = smoothstep(0.42, 0.58, pave_ + (m2_.g - 0.5) * 0.22);
      vec3 alb_ = mudC;
      alb_ = mix(alb_, grassC, smoothstep(0.3, 0.62, grass_ + (m1_.r - 0.5) * 0.6 + (m3_.a - 0.5) * 0.18));
      alb_ = mix(alb_, rockC, smoothstep(0.28, 0.55, rock_ + (m2_.r - 0.5) * 0.3));
      alb_ = mix(alb_, pav_, pM_);
      float pud_ = smoothstep(0.52, 0.7, m1_.g * 0.8 + m2_.a * 0.2 + wetV_ * 0.55 - 0.45) * (1.0 - pM_ * 0.55) * (1.0 - rock_) * smoothstep(0.1, 0.5, mud_ + pave_ * 0.6 + wetV_ * 0.2);
      float wetK_ = clamp((wetV_ * 0.55 + pud_) * uWet, 0.0, 1.0);
      alb_ *= 1.0 - 0.38 * wetK_;
      float hg_ = m3_.r * 0.45 + m3_.g * 0.25 + m2_.a * 0.3;
      hg_ += pM_ * (slabT_ < 0.5 ? cb_ * 0.9 : sb_ * 0.8) * 1.4;
      hg_ *= (1.0 - pud_);
      diffuseColor.rgb *= alb_ * mix(3.0, 1.55, uDay);`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
      roughnessFactor = mix(0.97, 0.5, clamp(wetV_ * uWet, 0.0, 1.0)); roughnessFactor = mix(roughnessFactor, 0.06, pud_ * uWet);`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
      normal = bumpN(-vViewPosition, normal, vec2(dFdx(hg_), dFdy(hg_)) * 1.6, faceDirection);`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      totalEmissiveRadiance += vec3(0.010, 0.026, 0.040) * (0.35 + vSurf2.z * 1.2) * (0.5 + rock_) * (1.0 - uDay);`);
  };
  m.customProgramCacheKey = () => "wterrain";
  return m;
}

// water depth texture (R8): depth below WL remapped, used by the water shader for shallows / foam / absorption
export function makeDepthTexture(d) {
  const { n1, H } = d, a = new Uint8Array(n1 * n1);
  for (let k = 0; k < n1 * n1; k++) a[k] = clamp((WL - H[k] + 0.6) / 4.6, 0, 1) * 255;
  const t = new THREE.DataTexture(a, n1, n1, THREE.RedFormat, THREE.UnsignedByteType);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; return t;
}

// flow field texture (RG8: 0.5 = still), samples water direction/speed for the water shader
export function makeFlowTexture(d) {
  const { n1, flowX, flowZ } = d, a = new Uint8Array(n1 * n1 * 2);
  for (let k = 0; k < n1 * n1; k++) { let x = flowX[k], z = flowZ[k]; const l = Math.hypot(x, z); if (l > 1) { x /= l; z /= l; } a[k * 2] = clamp(x * 0.5 + 0.5, 0, 1) * 255; a[k * 2 + 1] = clamp(z * 0.5 + 0.5, 0, 1) * 255; }
  const t = new THREE.DataTexture(a, n1, n1, THREE.RGFormat, THREE.UnsignedByteType);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; return t;
}

// split the terrain index buffer into nc x nc chunks (own bounding spheres) so the frustum and the shadow camera can cull them
export function chunkTerrain(g, d, nc = 4) {
  const { N, n1 } = d, step = N / nc, out = [];
  for (let ci = 0; ci < nc; ci++) for (let cj = 0; cj < nc; cj++) {
    const idx = new Uint32Array(step * step * 6); let q = 0;
    for (let i = ci * step; i < (ci + 1) * step; i++) for (let j = cj * step; j < (cj + 1) * step; j++) { const a = i * n1 + j, b = a + 1, c = a + n1, e = c + 1; idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = e; }
    const cg = new THREE.BufferGeometry(); for (const k of ["position", "normal", "color", "aSurf", "aSurf2"]) cg.setAttribute(k, g.attributes[k]); cg.setIndex(new THREE.BufferAttribute(idx, 1));
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9; const P = g.attributes.position.array;
    for (let i = ci * step; i <= (ci + 1) * step; i++) for (let j = cj * step; j <= (cj + 1) * step; j++) { const k = (i * n1 + j) * 3, x = P[k], y = P[k + 1], z = P[k + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    cg.boundingBox = new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1)); cg.boundingSphere = new THREE.Sphere(new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + 0.5); out.push(cg);
  }
  return out;
}

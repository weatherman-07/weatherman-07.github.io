// Quadric-error edge collapse for the carved and sculpted geometry ({ p, n, i, h? } arrays): the generators work on fine
// uniform grids, and this keeps the silhouette and relief while dropping most of the triangles.
export function simplify(g, ratio, border = 2) {
  const P = g.p.slice(), I = g.i.slice(), H = g.h ? g.h.slice() : null, nv = P.length / 3, nf = I.length / 3;
  if (nf < 40) return g;
  const Q = new Float64Array(nv * 10), faces = Array.from({ length: nv }, () => []), alive = new Uint8Array(nf).fill(1), ver = new Uint32Array(nv), dead = new Uint8Array(nv);
  const plane = (v, a, b, c, d, w) => { const q = v * 10; Q[q] += w * a * a; Q[q + 1] += w * a * b; Q[q + 2] += w * a * c; Q[q + 3] += w * a * d; Q[q + 4] += w * b * b; Q[q + 5] += w * b * c; Q[q + 6] += w * b * d; Q[q + 7] += w * c * c; Q[q + 8] += w * c * d; Q[q + 9] += w * d * d; };
  const normal = (a, b, c) => { const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2], vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2]; return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; };
  const edgeUse = new Map(), key = (a, b) => (a < b ? a * nv + b : b * nv + a);
  for (let f = 0; f < nf; f++) {
    const t = [I[f * 3], I[f * 3 + 1], I[f * 3 + 2]], n = normal(...t), l = Math.hypot(n[0], n[1], n[2]) || 1e-12, a = n[0] / l, b = n[1] / l, c = n[2] / l, d = -(a * P[t[0] * 3] + b * P[t[0] * 3 + 1] + c * P[t[0] * 3 + 2]);
    for (let k = 0; k < 3; k++) { faces[t[k]].push(f); plane(t[k], a, b, c, d, l); const e = key(t[k], t[(k + 1) % 3]); edgeUse.set(e, edgeUse.has(e) ? null : [t[k], t[(k + 1) % 3], a, b, c, l]); }
  }
  for (const e of edgeUse.values()) {   // hold open borders with a plane standing on them
    if (!e) continue;
    const [u, v, a, b, c, area] = e, dx = P[v * 3] - P[u * 3], dy = P[v * 3 + 1] - P[u * 3 + 1], dz = P[v * 3 + 2] - P[u * 3 + 2];
    let x = dy * c - dz * b, y = dz * a - dx * c, z = dx * b - dy * a; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
    const d = -(x * P[u * 3] + y * P[u * 3 + 1] + z * P[u * 3 + 2]); plane(u, x, y, z, d, area * border); plane(v, x, y, z, d, area * border);
  }
  const err = (a, b, x, y, z) => { const i = a * 10, j = b * 10, q = (k) => Q[i + k] + Q[j + k]; return q(0) * x * x + 2 * q(1) * x * y + 2 * q(2) * x * z + 2 * q(3) * x + q(4) * y * y + 2 * q(5) * y * z + 2 * q(6) * y + q(7) * z * z + 2 * q(8) * z + q(9); };
  const heap = [];
  const push = (e) => { let i = heap.length; heap.push(e); while (i) { const p = (i - 1) >> 1; if (heap[p].c <= e.c) break; heap[i] = heap[p]; i = p; } heap[i] = e; };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { let i = 0; const n = heap.length; for (;;) { let k = 2 * i + 1; if (k >= n) break; if (k + 1 < n && heap[k + 1].c < heap[k].c) k++; if (heap[k].c >= last.c) break; heap[i] = heap[k]; i = k; } heap[i] = last; } return top; };
  const consider = (a, b) => {
    let best = 1e30, bt = 0;
    for (const t of [0.5, 0, 1]) { const c = err(a, b, P[a * 3] + (P[b * 3] - P[a * 3]) * t, P[a * 3 + 1] + (P[b * 3 + 1] - P[a * 3 + 1]) * t, P[a * 3 + 2] + (P[b * 3 + 2] - P[a * 3 + 2]) * t); if (c < best) { best = c; bt = t; } }
    const dx = P[a * 3] - P[b * 3], dy = P[a * 3 + 1] - P[b * 3 + 1], dz = P[a * 3 + 2] - P[b * 3 + 2];
    push({ c: best + 1e-9 * (dx * dx + dy * dy + dz * dz), a, b, t: bt, va: ver[a], vb: ver[b] });
  };
  for (const e of edgeUse.keys()) consider(Math.floor(e / nv), e % nv);
  let left = nf; const target = Math.max(24, Math.floor(nf * ratio));
  while (left > target && heap.length) {
    const { a, b, t, va, vb } = pop();
    if (dead[a] || dead[b] || ver[a] !== va || ver[b] !== vb) continue;
    const old = [P[a * 3], P[a * 3 + 1], P[a * 3 + 2]], oldB = [P[b * 3], P[b * 3 + 1], P[b * 3 + 2]], to = [0, 1, 2].map((k) => old[k] + (oldB[k] - old[k]) * t);
    // refuse collapses that would fold a face over
    let ok = true;
    for (const v of [a, b]) {
      for (const f of faces[v]) {
        if (!alive[f]) continue;
        const tri = [I[f * 3], I[f * 3 + 1], I[f * 3 + 2]]; if (tri.includes(a) && tri.includes(b)) continue;
        const n0 = normal(...tri), keep = [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]];
        P[v * 3] = to[0]; P[v * 3 + 1] = to[1]; P[v * 3 + 2] = to[2];
        const n1 = normal(...tri); P[v * 3] = keep[0]; P[v * 3 + 1] = keep[1]; P[v * 3 + 2] = keep[2];
        if (n0[0] * n1[0] + n0[1] * n1[1] + n0[2] * n1[2] <= 0.2 * Math.hypot(...n0) * Math.hypot(...n1)) { ok = false; break; }
      }
      if (!ok) break;
    }
    if (!ok) continue;
    P[a * 3] = to[0]; P[a * 3 + 1] = to[1]; P[a * 3 + 2] = to[2]; if (H) H[a] += (H[b] - H[a]) * t;
    for (let k = 0; k < 10; k++) Q[a * 10 + k] += Q[b * 10 + k];
    for (const f of faces[b]) {
      if (!alive[f]) continue;
      const tri = [I[f * 3], I[f * 3 + 1], I[f * 3 + 2]];
      if (tri.includes(a)) { alive[f] = 0; left--; } else { I[f * 3 + tri.indexOf(b)] = a; faces[a].push(f); }
    }
    dead[b] = 1; ver[a]++;
    faces[a] = faces[a].filter((f) => alive[f]);
    const near = new Set(); for (const f of faces[a]) for (let k = 0; k < 3; k++) if (I[f * 3 + k] !== a) near.add(I[f * 3 + k]);
    for (const v of near) consider(a, v);
  }
  const out = { p: [], n: [], i: [], w: g.w }, map = new Int32Array(nv).fill(-1); if (H) out.h = [];
  for (let f = 0; f < nf; f++) {
    if (!alive[f]) continue;
    for (let k = 0; k < 3; k++) {
      const v = I[f * 3 + k];
      if (map[v] < 0) { map[v] = out.p.length / 3; out.p.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); out.n.push(0, 0, 0); if (H) out.h.push(H[v]); }
      out.i.push(map[v]);
    }
  }
  const p = out.p, n = out.n;
  for (let f = 0; f < out.i.length; f += 3) {
    const a = out.i[f] * 3, b = out.i[f + 1] * 3, c = out.i[f + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    for (const q of [a, b, c]) { n[q] += uy * vz - uz * vy; n[q + 1] += uz * vx - ux * vz; n[q + 2] += ux * vy - uy * vx; }
  }
  for (let k = 0; k < n.length; k += 3) { const l = Math.hypot(n[k], n[k + 1], n[k + 2]) || 1; n[k] /= l; n[k + 1] /= l; n[k + 2] /= l; }
  return out;
}

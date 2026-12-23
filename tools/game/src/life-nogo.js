// Off-limits ground for the crowd (owner: life agent): the two fight stages of the Ramlila maidan with their steps and a ringside apron, and the two
// colossus plinths at the ends of the field. Nobody on foot (pedestrian, cameo, kid, spectator, pandit routing, animal) may stand there.
// Pure geometry (no three, no rapier) so it is easy to test: oriented rectangles in each plinth's own frame (forward = the way its steps face),
//   makeNoGo(arena, COL?) -> { rects, count, inside(x, z, pad), push(x, z, pad, out), detour(points, pad) }
//   inside  true when (x, z) is within `pad` metres of a rectangle (or inside it)
//   push    nearest spot outside the rectangle inflated by `pad` (written to out); returns the distance moved, 0 when the point was already free
//   detour  a walk path (array of {x, z}) rerouted round the rectangles (hugging their edge `pad` metres out), or cut where it begins / ends inside:
//           returns the list of resulting polylines (the input itself, untouched, when nothing was in the way)
// `arena` is ctx.world.arena: stages [{x, z, yaw, w, d}] (the plinth decks) and ravana / ram (the colossus plinths, which carry a `top`); `COL`
// (optional) are the colossus plinth dimensions of world-layout.js, otherwise they are estimated from arena.colossusPlinth.
const APRON = 6;          // metres of open ground kept clear in front of the foot of each stage's steps (the ringside area)
const STEPS = 5.6;        // how far the steps and their lamp piers reach beyond the deck's front edge
const MARGIN = 2.4;       // beside and behind a stage: the moulded foundation (1.3 m) plus some room for the lamp posts
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function makeNoGo(A, COL) {
  const rects = [];
  const add = (id, o, hw, back, front) => {
    const yaw = o.yaw || 0, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    rects.push({ id, x: o.x, z: o.z, fx, fz, rx: -fz, rz: fx, hw, back, front, r: Math.hypot(hw, Math.max(back, front)) });
  };
  if (A && isFinite(A.x)) {
    const stages = Array.isArray(A.stages) ? A.stages.filter((s) => s && isFinite(s.x) && isFinite(s.z)) : [];
    const dims = A.plinth || {}, w0 = dims.width || 16, d0 = dims.depth || 12;
    if (stages.length) {
      for (const s of stages) { const w = s.w || w0, d = s.d || d0; add(s.id || "stage", s, w / 2 + MARGIN, d / 2 + MARGIN, d / 2 + STEPS + APRON); }
      const cp = A.colossusPlinth || {};
      for (const [id, k] of [["ravana", A.ravana], ["ram", A.ram]]) {          // the colossus plinths: tiers, corner pillars and the long stair on the front
        if (!k || !isFinite(k.x) || stages.some((s) => s.x === k.x && s.z === k.z)) continue;
        const hw = COL ? COL.W1 / 2 + 1.3 : (cp.width || 16) / 2 + 3.3, back = COL ? COL.D1 / 2 + 1.3 : (cp.depth || 12) / 2 + 3.3, front = COL ? COL.run + 0.4 : (cp.depth || 12) / 2 + 10.4;
        add(id, k, hw, back, front);
      }
    } else {                                                                     // an older world: ravana / ram were the two stage plinths
      for (const [id, k] of [["ravana", A.ravana], ["ram", A.ram]]) if (k && isFinite(k.x)) add(id, k, w0 / 2 + MARGIN, d0 / 2 + MARGIN, d0 / 2 + STEPS + APRON);
    }
  }
  const n = rects.length, _l = { lx: 0, lf: 0 };

  const inside = (x, z, pad = 0) => {
    for (let i = 0; i < n; i++) {
      const g = rects[i], dx = x - g.x, dz = z - g.z, rr = g.r + pad;
      if (dx * dx + dz * dz > rr * rr) continue;
      const lf = dx * g.fx + dz * g.fz, lx = dx * g.rx + dz * g.rz;
      if (Math.abs(lx) < g.hw + pad && lf > -g.back - pad && lf < g.front + pad) return true;
    }
    return false;
  };
  const push = (x, z, pad, out) => {
    out.x = x; out.z = z;
    for (let i = 0; i < n; i++) {
      const g = rects[i], dx = x - g.x, dz = z - g.z, rr = g.r + pad;
      if (dx * dx + dz * dz > rr * rr) continue;
      const lx = dx * g.rx + dz * g.rz, lf = dx * g.fx + dz * g.fz, X = g.hw + pad, Bk = g.back + pad, F = g.front + pad;
      if (Math.abs(lx) >= X || lf <= -Bk || lf >= F) continue;
      const eL = lx + X, eR = X - lx, eB = lf + Bk, eF = F - lf, m = Math.min(eL, eR, eB, eF);
      let nx = lx, nf = lf;
      if (m === eL) nx = -X - 0.05; else if (m === eR) nx = X + 0.05; else if (m === eB) nf = -Bk - 0.05; else nf = F + 0.05;
      out.x = g.x + nx * g.rx + nf * g.fx; out.z = g.z + nx * g.rz + nf * g.fz;
      return m + 0.05;
    }
    return 0;
  };

  // ---- path routing: distance along the edge of an (inflated) rectangle, counter-clockwise from its back-left corner
  const perim = (X, Bk, F, lx, lf) => {
    const qx = clamp(lx, -X, X), qf = clamp(lf, -Bk, F), dB = Math.abs(qf + Bk), dR = Math.abs(qx - X), dF = Math.abs(qf - F), dL = Math.abs(qx + X), m = Math.min(dB, dR, dF, dL), H = Bk + F;
    if (m === dB) return qx + X;
    if (m === dR) return 2 * X + (qf + Bk);
    if (m === dF) return 2 * X + H + (X - qx);
    return 4 * X + H + (F - qf);
  };
  const perimAt = (X, Bk, F, s, o) => {
    const H = Bk + F, L = 4 * X + 2 * H; s = ((s % L) + L) % L;
    if (s < 2 * X) { o.lx = -X + s; o.lf = -Bk; } else if (s < 2 * X + H) { o.lx = X; o.lf = -Bk + (s - 2 * X); } else if (s < 4 * X + H) { o.lx = X - (s - 2 * X - H); o.lf = F; } else { o.lx = -X; o.lf = F - (s - 4 * X - H); }
    return o;
  };
  const trace = (g, pad, sA, dir, d, step, skip) => {              // points along the edge of the inflated rectangle, `d` metres from sA in direction `dir`
    const X = g.hw + pad, Bk = g.back + pad, F = g.front + pad, H = Bk + F, L = 4 * X + 2 * H, ts = [0, d], pts = [];
    for (let t = step; t < d - 0.3; t += step) ts.push(t);
    for (const sc of [0, 2 * X, 2 * X + H, 4 * X + H]) { const t = dir > 0 ? (sc - sA + L) % L : (sA - sc + L) % L; if (t > 0.3 && t < d - 0.3) ts.push(t); }
    ts.sort((p, q) => p - q);
    let hits = 0;
    for (const t of ts) { perimAt(X, Bk, F, sA + dir * t, _l); const p = { x: g.x + _l.lx * g.rx + _l.lf * g.fx, z: g.z + _l.lx * g.rz + _l.lf * g.fz }; pts.push(p); if (skip && skip(p)) hits++; }
    return { pts, hits };
  };
  // the way round rectangle g from A_ to B_ (both outside it): the shorter side, unless that side runs into another rectangle
  const route = (g, pad, A_, B_, out, step = 2.5) => {
    const X = g.hw + pad, Bk = g.back + pad, F = g.front + pad, H = Bk + F, L = 4 * X + 2 * H;
    let dx = A_.x - g.x, dz = A_.z - g.z; const sA = perim(X, Bk, F, dx * g.rx + dz * g.rz, dx * g.fx + dz * g.fz);
    dx = B_.x - g.x; dz = B_.z - g.z; const sB = perim(X, Bk, F, dx * g.rx + dz * g.rz, dx * g.fx + dz * g.fz);
    const dccw = (sB - sA + L) % L, others = (p) => { for (let i = 0; i < n; i++) if (rects[i] !== g && inG(rects[i], p.x, p.z, pad - 0.01)) return true; return false; };
    const a = trace(g, pad, sA, 1, dccw, step, others), b = trace(g, pad, sA, -1, L - dccw, step, others);
    const pick = a.hits !== b.hits ? (a.hits < b.hits ? a : b) : (dccw <= L / 2 ? a : b);
    for (const p of pick.pts) out.push(p);
  };
  const inG = (g, x, z, pad) => { const dx = x - g.x, dz = z - g.z, lf = dx * g.fx + dz * g.fz; return Math.abs(dx * g.rx + dz * g.rz) < g.hw + pad && lf > -g.back - pad && lf < g.front + pad; };
  const containing = (x, z, pad) => { for (let i = 0; i < n; i++) if (inG(rects[i], x, z, pad)) return rects[i]; return null; };

  const detourOnce = (pts, pad) => {                                 // one pass: [polylines] or null when nothing was in the way
    const dense = [];                                                // resample (<= 2.5 m between points) so that thin crossings are noticed
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[i + 1]; dense.push({ x: a.x, z: a.z });
      if (b) { const d = Math.hypot(b.x - a.x, b.z - a.z), k = Math.floor(d / 2.5); for (let q = 1; q <= k; q++) dense.push({ x: a.x + (b.x - a.x) * q / (k + 1), z: a.z + (b.z - a.z) * q / (k + 1) }); }
    }
    const tol = pad - 0.01;                                          // points sitting exactly on an inflated edge (our own detours) count as outside
    if (!dense.some((p) => containing(p.x, p.z, tol))) return null;
    const out = []; let cur = [], i = 0; const m = dense.length;
    while (i < m) {
      const p = dense[i], g = containing(p.x, p.z, tol);
      if (!g) { cur.push(p); i++; continue; }
      let j = i; while (j < m && inG(g, dense[j].x, dense[j].z, tol)) j++;
      if (i === 0 || j >= m) { if (cur.length >= 2) out.push(cur); cur = []; i = j; continue; }        // starts or ends inside: cut
      route(g, pad, dense[i - 1], dense[j], cur);
      i = j;
    }
    if (cur.length >= 2) out.push(cur);
    return out;
  };
  const detour = (pts, pad = 1.5) => {
    if (!n || !pts || pts.length < 2) return [pts];
    let parts = detourOnce(pts, pad); if (!parts) return [pts];
    for (let pass = 0; pass < 3; pass++) {                           // a detour can run into the next rectangle: go round that one too
      let again = false; const next = [];
      for (const p of parts) { const r = detourOnce(p, pad); if (r) { again = true; for (const q of r) next.push(q); } else next.push(p); }
      parts = next; if (!again) break;
    }
    return parts;
  };

  return { rects, count: n, inside, push, detour, APRON, STEPS, MARGIN };
}

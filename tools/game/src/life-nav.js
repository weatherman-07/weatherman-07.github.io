// World analysis for the life agent (owner: life agent): walkability, water, shorelines, walk paths as "runs" with junctions,
// ground height by raycast (bridges, steps), perches on wall tops found by scanning the colliders. Everything is derived from the
// public world API (heightAt, waterLevel, keepOut, walkPaths / drivePaths, zoneSlots) + physics.raycast, so it adapts to whatever
// the world agent builds.
import { GROUP, groups } from "./config.js";
import * as LAYOUT from "./world-layout.js";
import { clamp, TAU, tick } from "./life-util.js";
import { makeNoGo } from "./life-nogo.js";

const CELL = 2;                      // water mask resolution (m)
const STATIC_KINDS = new Set(["world", "stone", "wall", "step", "pillar", "statue", "rock", "brick", "roof", "ruin", "temple", "gate"]);

export async function createNav(ctx, rng) {
  const W = ctx.world, phys = ctx.physics;
  const H = (x, z) => W.heightAt(x, z);
  const WL = typeof W.waterLevel === "number" ? W.waterLevel : -1e9;
  const R = (W.bounds && W.bounds.radius) || 148;
  const keep = W.keepOut || [];
  const ro = { x: 0, y: 0, z: 0 }, rd = { x: 0, y: -1, z: 0 }, rh = { x: 1, y: 0, z: 0 };
  const canCast = !!(phys && typeof phys.raycast === "function");

  // ---------------------------------------------------------------- keepOut spatial grid
  const KC = 16, kgrid = new Map(), AR = W.arena || null;
  // the Ramlila maidan is covered by a tiling of big keepOut circles (r = 16, no props on the field), but its open ground is for people and
  // animals: leave those tile circles out of the lookup grid (the plinths, bleachers and stalls are still solid colliders / small circles)
  const isArena = (k) => {
    if (!AR || !AR.halfLength) return false;
    const fx = -Math.sin(AR.yaw), fz = -Math.cos(AR.yaw), dx = k.x - AR.x, dz = k.z - AR.z, u = dx * fx + dz * fz, v = -dx * fz + dz * fx;
    return k.r > 15.5 && k.r < 16.5 && Math.abs(u) <= AR.halfLength + 4 && Math.abs(v) <= AR.halfWidth + 4;
  };
  // off limits to everybody on foot: the two fight stages (deck, steps and a 6 m ringside apron) and the two colossus plinths (life-nogo.js)
  const noGo = makeNoGo(AR, LAYOUT.COL);
  keep.forEach((k, i) => {
    if (isArena(k)) return;
    const x0 = Math.floor((k.x - k.r) / KC), x1 = Math.floor((k.x + k.r) / KC), z0 = Math.floor((k.z - k.r) / KC), z1 = Math.floor((k.z + k.r) / KC);
    for (let a = x0; a <= x1; a++) for (let b = z0; b <= z1; b++) { const key = a * 4096 + b; let l = kgrid.get(key); if (!l) kgrid.set(key, l = []); l.push(i); }
  });
  const blocked = (x, z, pad = 0) => {
    if (noGo.count && noGo.inside(x, z, pad)) return true;
    const l = kgrid.get(Math.floor(x / KC) * 4096 + Math.floor(z / KC)); if (!l) return false;
    for (let q = 0; q < l.length; q++) { const k = keep[l[q]]; const dx = x - k.x, dz = z - k.z, rr = k.r + pad; if (dx * dx + dz * dz < rr * rr) return true; }
    return false;
  };

  // ---------------------------------------------------------------- water mask + clusters
  const half = R + 14, N = Math.ceil((half * 2) / CELL), mask = new Uint8Array(N * N), wet = new Uint8Array(N * N), label = new Int32Array(N * N).fill(-1);
  const ci = (v) => Math.floor((v + half) / CELL);
  const cx = (i) => -half + (i + 0.5) * CELL;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) mask[j * N + i] = H(cx(i), cx(j)) < WL + 0.3 ? 1 : 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {      // dilate by one cell (2 m): "wet margin"
    let w = 0; for (let b = -1; b <= 1 && !w; b++) for (let a = -1; a <= 1; a++) { const ii = i + a, jj = j + b; if (ii >= 0 && jj >= 0 && ii < N && jj < N && mask[jj * N + ii]) { w = 1; break; } }
    wet[j * N + i] = w;
  }
  const inGrid = (x, z) => { const i = ci(x), j = ci(z); return i >= 0 && j >= 0 && i < N && j < N; };
  const isWater = (x, z) => { const i = ci(x), j = ci(z); return i >= 0 && j >= 0 && i < N && j < N ? mask[j * N + i] === 1 : false; };
  const wetNear = (x, z) => { const i = ci(x), j = ci(z); return i >= 0 && j >= 0 && i < N && j < N ? wet[j * N + i] === 1 : false; };
  const clusters = [];
  for (let j0 = 0; j0 < N; j0++) for (let i0 = 0; i0 < N; i0++) {
    if (!mask[j0 * N + i0] || label[j0 * N + i0] >= 0) continue;
    const id = clusters.length, st = [j0 * N + i0], cl = { id, area: 0, sx: 0, sz: 0, cells: [], minx: 1e9, maxx: -1e9, minz: 1e9, maxz: -1e9 };
    label[j0 * N + i0] = id;
    while (st.length) {
      const c = st.pop(), i = c % N, j = (c / N) | 0, x = cx(i), z = cx(j);
      cl.area += CELL * CELL; cl.sx += x; cl.sz += z; cl.cells.push(c);
      if (x < cl.minx) cl.minx = x; if (x > cl.maxx) cl.maxx = x; if (z < cl.minz) cl.minz = z; if (z > cl.maxz) cl.maxz = z;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + a, jj = j + b; if (ii < 0 || jj < 0 || ii >= N || jj >= N) continue; const q = jj * N + ii; if (mask[q] && label[q] < 0) { label[q] = id; st.push(q); } }
    }
    cl.x = cl.sx / (cl.cells.length || 1); cl.z = cl.sz / (cl.cells.length || 1); cl.r = Math.max(cl.maxx - cl.minx, cl.maxz - cl.minz) / 2;
    clusters.push(cl);
  }
  // ponds: compact water bodies (not the long river)
  const ponds = clusters.filter((c) => c.area >= 60 && c.area < 4500 && c.r < 40);
  for (const p of ponds) {   // deep cells (>= 2 cells from the shore) for fish
    p.deep = [];
    for (const c of p.cells) { const i = c % N, j = (c / N) | 0; let ok = true; for (let b = -2; b <= 2 && ok; b++) for (let a = -2; a <= 2; a++) { const ii = i + a, jj = j + b; if (ii < 0 || jj < 0 || ii >= N || jj >= N || !mask[jj * N + ii]) { ok = false; break; } } if (ok) p.deep.push(c); }
    p.shore = [];                  // dry cells touching the water: frog / egret spots
    const seen = new Set();
    for (const c of p.cells) { const i = c % N, j = (c / N) | 0; for (const [a, b] of [[2, 0], [-2, 0], [0, 2], [0, -2], [2, 2], [-2, -2], [2, -2], [-2, 2]]) { const ii = i + a, jj = j + b; if (ii < 0 || jj < 0 || ii >= N || jj >= N) continue; const q = jj * N + ii; if (mask[q] || seen.has(q)) continue; seen.add(q); const x = cx(ii), z = cx(jj); if (H(x, z) > WL + 0.5 && !blocked(x, z, 0.5)) p.shore.push({ x, z }); } }
  }

  // ---------------------------------------------------------------- slope / walkability / roads
  const slopeOk = (x, z, y, e = 0.8, lim = 0.55) => Math.abs(H(x + e, z) - y) < lim && Math.abs(H(x - e, z) - y) < lim && Math.abs(H(x, z + e) - y) < lim && Math.abs(H(x, z - e) - y) < lim;
  const walkable = (x, z, pad = 0.4) => {
    if (x * x + z * z > (R - 6) * (R - 6)) return false;
    const y = H(x, z); if (y < WL + 0.4 || wetNear(x, z)) return false;
    if (blocked(x, z, pad)) return false;
    return slopeOk(x, z, y);
  };

  // ---------------------------------------------------------------- raycast helpers
  const castDown = (x, y, z, maxToi, mask) => { if (!canCast) return null; ro.x = x; ro.y = y; ro.z = z; return phys.raycast(ro, rd, maxToi, mask === undefined ? GROUP.WORLD : mask); };
  // standing height at (x,z) given where the feet were: finds bridge decks / steps / plinths the heightfield does not know about
  const ground = (x, z, yHint) => {
    const h = H(x, z); if (!canCast) return h;
    const hit = castDown(x, yHint + 1.8, z, 5.4);
    if (hit && hit.normal && hit.normal.y > 0.5 && hit.point.y > h - 0.6) return hit.point.y;
    return h;
  };
  const deckAt = (x, z) => {
    const hit = castDown(x, 9, z, 14); if (!hit || !hit.normal || hit.normal.y < 0.85) return null;
    const y = hit.point.y; return y > H(x, z) + 0.8 && y < 8 && y > WL + 0.8 ? y : null;
  };
  // is the straight line (at knee height) free of colliders? (trees, walls, rocks)
  const clearLine = (x0, z0, x1, z1, y) => {
    if (!canCast) return true;
    const dx = x1 - x0, dz = z1 - z0, d = Math.hypot(dx, dz); if (d < 0.05) return true;
    ro.x = x0; ro.y = y + 0.55; ro.z = z0; rh.x = dx / d; rh.z = dz / d;
    const hit = phys.raycast(ro, rh, d, GROUP.WORLD);
    return !hit;
  };

  // y of a flat static surface (bleacher step, plinth, low wall) between minUp and maxUp above the terrain, else null
  const surfaceTop = (x, z, minUp, maxUp) => {
    if (noGo.count && noGo.inside(x, z, 0.3)) return null;                // never the stages / colossus plinths themselves
    const h = H(x, z), hit = castDown(x, h + maxUp + 3, z, maxUp + 4);
    if (!hit || !hit.normal || hit.normal.y < 0.9 || !STATIC_KINDS.has(hit.kind)) return null;
    const up = hit.point.y - h; return up >= minUp && up <= maxUp ? hit.point.y : null;
  };
  // is a ball of radius r (floating just above the ground) free of props and buildings? used so heavy bodies never spawn inside other things
  let qWorld = false;
  const R_ = ctx.RAPIER, QR = { x: 0, y: 0, z: 0, w: 1 }, QP = { x: 0, y: 0, z: 0 }, ballCache = new Map();
  const freeOf = (x, z, r, y0) => {
    if (!canCast || !R_ || !phys.world || typeof phys.world.intersectionWithShape !== "function") return true;
    try {
      if (!qWorld) { qWorld = true; if (typeof phys.world.updateSceneQueries === "function") phys.world.updateSceneQueries(); }
      const key = Math.round(r * 10); let ball = ballCache.get(key); if (!ball) ballCache.set(key, ball = new R_.Ball(r));
      QP.x = x; QP.y = (y0 === undefined ? H(x, z) : y0) + r + 0.55; QP.z = z;
      return !phys.world.intersectionWithShape(QP, QR, ball, undefined, groups(0xffff, GROUP.PROP | GROUP.WORLD));
    } catch (e) { return true; }
  };

  // ---------------------------------------------------------------- runs (walkable polylines)
  const runs = [];
  const addRun = (pts, width, kind, closed) => {
    const n = pts.length; if (n < 2) return null;
    const x = new Float32Array(n), z = new Float32Array(n), cum = new Float32Array(n);
    for (let i = 0; i < n; i++) { x[i] = pts[i].x; z[i] = pts[i].z; if (i) cum[i] = cum[i - 1] + Math.hypot(x[i] - x[i - 1], z[i] - z[i - 1]); }
    const len = cum[n - 1]; if (len < 6) return null;
    const tx = new Float32Array(n - 1), tz = new Float32Array(n - 1);
    for (let i = 0; i < n - 1; i++) { const l = cum[i + 1] - cum[i] || 1; tx[i] = (x[i + 1] - x[i]) / l; tz[i] = (z[i + 1] - z[i]) / l; }
    const run = { id: runs.length, x, z, cum, n, len, tx, tz, width: width || 4, kind: kind || "path", closed: !!closed, junctions: [], ends: [[], []] };
    runs.push(run); return run;
  };
  const dryPt = (x, z) => H(x, z) > WL + 0.45 || deckAt(x, z) !== null;
  const ingest = (paths, kind) => {
    for (const p of paths || []) {
      if (!p || !p.points || p.points.length < 2) continue;
      // keep every path off the fight stages and the colossus plinths: reroute round them (hugging the edge of the forbidden ground), or cut where it starts / ends inside
      const parts = noGo.count ? noGo.detour(p.points, (p.width || 4) * 0.25 + 1.4) : [p.points];
      for (const part of parts) {
        const closed = !!p.closed && part === p.points;
        // resample very sparse lines so lateral offsets follow curves
        const pts = []; for (let i = 0; i < part.length; i++) {
          const a = part[i]; pts.push({ x: a.x, z: a.z });
          const b = part[i + 1]; if (b) { const d = Math.hypot(b.x - a.x, b.z - a.z), k = Math.floor(d / 5); for (let q = 1; q <= k; q++) pts.push({ x: a.x + (b.x - a.x) * q / (k + 1), z: a.z + (b.z - a.z) * q / (k + 1) }); }
        }
        let cur = [];
        const flush = () => { if (cur.length >= 3) addRun(cur, p.width, kind, closed); cur = []; };
        for (const q of pts) { if (dryPt(q.x, q.z)) cur.push(q); else flush(); }
        flush();
      }
    }
  };
  const wp = W.walkPaths && W.walkPaths.length ? W.walkPaths : null;
  ingest(wp || W.drivePaths, wp ? "walk" : "road");
  if (wp) ingest(W.drivePaths, "road");
  const nWorldRuns = runs.length;

  // circumambulation loops around the biggest buildings (pradakshina), only where the ring is actually walkable
  const loops = [];
  const big = keep.filter((k) => k.r >= 6.5 && k.r <= 40 && Math.hypot(k.x, k.z) < R - 20 && !isArena(k)).sort((a, b) => b.r - a.r);
  for (const k of big) {
    if (loops.length >= 5) break;
    if (loops.some((l) => Math.hypot(l.x - k.x, l.z - k.z) < l.r * 0.8 + 6)) continue;
    const rr = k.r + 2.6, pts = []; let ok = 0; const n = Math.max(20, Math.round(rr * TAU / 2.5));
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU, x = k.x + Math.cos(a) * rr, z = k.z + Math.sin(a) * rr; pts.push({ x, z }); if (walkable(x, z, 0.6) || (H(x, z) > WL + 0.8 && !wetNear(x, z) && !blocked(x, z, -0.2))) ok++; }
    if (ok < n * 0.97) continue;
    pts.push({ x: pts[0].x, z: pts[0].z });
    const run = addRun(pts, 2.6, "loop", true); if (run) loops.push({ x: k.x, z: k.z, r: k.r, run });
  }

  // junctions: where one run's end touches another run, walkers may switch over
  const nearestVertex = (run, x, z) => { let bi = 0, bd = 1e9; for (let i = 0; i < run.n; i++) { const d = (run.x[i] - x) ** 2 + (run.z[i] - z) ** 2; if (d < bd) { bd = d; bi = i; } } return { i: bi, d: Math.sqrt(bd) }; };
  for (const a of runs) {
    if (a.closed) continue;
    for (let e = 0; e < 2; e++) {
      const ex = e ? a.x[a.n - 1] : a.x[0], ez = e ? a.z[a.n - 1] : a.z[0], es = e ? a.len : 0;
      for (const b of runs) {
        if (b === a) continue;
        const v = nearestVertex(b, ex, ez); if (v.d > 8) continue;
        const bs = b.cum[v.i];
        a.ends[e].push({ run: b, s: bs, dir: 1 });                       // at a's end, hop onto b (either direction)
        if (!b.closed && (bs > 4 && bs < b.len - 4)) b.junctions.push({ s: bs, run: a, toS: es, toDir: e ? -1 : 1 });
      }
    }
  }
  const sampleRun = (run, s, out) => {      // position + tangent at distance s (clamped / wrapped)
    if (run.closed) { s = ((s % run.len) + run.len) % run.len; } else s = clamp(s, 0, run.len);
    let lo = 0, hi = run.n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (run.cum[m] <= s) lo = m; else hi = m; }
    const seg = lo, l = run.cum[seg + 1] - run.cum[seg] || 1, t = (s - run.cum[seg]) / l;
    out.x = run.x[seg] + (run.x[seg + 1] - run.x[seg]) * t; out.z = run.z[seg] + (run.z[seg + 1] - run.z[seg]) * t; out.tx = run.tx[seg]; out.tz = run.tz[seg]; out.seg = seg;
    return out;
  };
  const roadDist = (x, z) => {   // distance to the nearest world path edge (negative = on it)
    let best = 1e9;
    for (let r = 0; r < nWorldRuns; r++) {
      const run = runs[r];
      for (let i = 0; i < run.n - 1; i++) {
        const px = x - run.x[i], pz = z - run.z[i], l = run.cum[i + 1] - run.cum[i] || 1, t = clamp(px * run.tx[i] + pz * run.tz[i], 0, l);
        const d = Math.hypot(px - run.tx[i] * t, pz - run.tz[i] * t) - run.width / 2; if (d < best) best = d;
      }
    }
    return best;
  };

  // ---------------------------------------------------------------- spots
  const spot = (o = {}) => {
    const tries = o.tries || 60, pad = o.pad == null ? 0.6 : o.pad;
    for (let k = 0; k < tries; k++) {
      let x, z;
      if (o.cx !== undefined) { const a = rng.f() * TAU, d = (o.minR || 0) + Math.sqrt(rng.f()) * ((o.maxR || 10) - (o.minR || 0)); x = o.cx + Math.cos(a) * d; z = o.cz + Math.sin(a) * d; }
      else { const a = rng.f() * TAU, d = Math.sqrt(rng.f()) * (R - 14); x = Math.cos(a) * d; z = Math.sin(a) * d; }
      if (!walkable(x, z, pad)) continue;
      if (o.roadMin !== undefined && roadDist(x, z) < o.roadMin) continue;
      if (o.roadMax !== undefined && roadDist(x, z) > o.roadMax) continue;
      if (o.avoid) { let bad = false; for (const q of o.avoid) if (Math.hypot(q.x - x, q.z - z) < (o.avoidR || 3)) { bad = true; break; } if (bad) continue; }
      if (o.ok && !o.ok(x, z)) continue;
      return { x, z, y: H(x, z) };
    }
    return null;
  };
  const zones = W.zoneSlots || [];
  const zone = (re) => zones.find((z) => re.test(z.name || "")) || null;

  // ---------------------------------------------------------------- perches (wall tops, plinths, rooftops) by scanning the colliders
  await tick();
  const perches = [];
  if (canCast) {
    const step = 3.4, hit0 = (x, z) => castDown(x, 46, z, 60);
    let cnt = 0;
    for (let x = -R + 6; x <= R - 6; x += step) {
      for (let z = -R + 6; z <= R - 6; z += step) {
        if (x * x + z * z > (R - 6) * (R - 6)) continue;
        if (noGo.count && noGo.inside(x, z, 0.6)) continue;                    // no perches on the fight stages and the colossus plinths
        const hit = hit0(x, z); if (!hit || !hit.normal || hit.normal.y < 0.93 || !STATIC_KINDS.has(hit.kind)) continue;
        const top = hit.point.y, gy = H(x, z);
        if (top - gy < 1.1 || top - gy > 26 || top < WL + 1.2) continue;
        let flat = true;                                                   // at least ~1.8 m of flat top
        for (const [a, b] of [[0.9, 0], [-0.9, 0], [0, 0.9], [0, -0.9]]) { const h2 = castDown(x + a, top + 1.0, z + b, 2.4); if (!h2 || Math.abs(h2.point.y - top) > 0.22) { flat = false; break; } }
        if (!flat) continue;
        perches.push({ x, y: top, z, h: top - gy });
        if ((++cnt & 63) === 0) await tick();
      }
    }
  }
  const pg = new Map(), PC = 10;
  perches.forEach((p, i) => { const key = Math.floor(p.x / PC) * 4096 + Math.floor(p.z / PC); let l = pg.get(key); if (!l) pg.set(key, l = []); l.push(i); });
  const perchNear = (x, z, r, out, minH = 0, maxH = 99) => {
    out.length = 0; const c0 = Math.floor((x - r) / PC), c1 = Math.floor((x + r) / PC), d0 = Math.floor((z - r) / PC), d1 = Math.floor((z + r) / PC);
    for (let a = c0; a <= c1; a++) for (let b = d0; b <= d1; b++) { const l = pg.get(a * 4096 + b); if (!l) continue; for (const i of l) { const p = perches[i]; if (p.h < minH || p.h > maxH) continue; if ((p.x - x) ** 2 + (p.z - z) ** 2 <= r * r) out.push(i); } }
    return out;
  };

  return {
    H, WL, R, runs, nWorldRuns, loops, ponds, clusters, perches, zones, zone, blocked, isWater, wetNear, walkable, ground, deckAt, clearLine, sampleRun, roadDist, spot, perchNear, slopeOk, inGrid, freeOf, surfaceTop,
    noGo,                                                              // off-limits rectangles (life-nogo.js): inside(x, z, pad), push(x, z, pad, out), detour(points, pad), rects
    offLimits: (x, z, pad = 0) => noGo.count > 0 && noGo.inside(x, z, pad),
    pushOut: (x, z, pad, out) => noGo.push(x, z, pad, out),
    deepAt(x, z) { const i = ci(x), j = ci(z); if (i < 2 || j < 2 || i >= N - 2 || j >= N - 2) return false; return mask[j * N + i] && mask[j * N + i + 1] && mask[j * N + i - 1] && mask[(j + 1) * N + i] && mask[(j - 1) * N + i] ? true : false; },
    cell: (c) => ({ x: cx(c % N), z: cx((c / N) | 0) }),
    stats() { return { runs: runs.length, worldRuns: nWorldRuns, loops: loops.length, ponds: ponds.length, perches: perches.length, clusters: clusters.length, offLimits: noGo.count }; },
  };
}

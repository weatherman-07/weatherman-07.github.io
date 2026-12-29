// Ruined / sunken landmarks: the stepwell (baoli) with diya-lined steps and a two-storey arcade, the rock-cut cave temple,
// a leaning watchtower, and a fallen colonnade. Also the chhatri (domed pavilion) helper shared with the lotus pavilion.
import * as THREE from "three";
import { Mesher, finish, TAU, lerp, clamp, mulberry32 } from "./world-util.js";
import { C, kuta } from "./world-gopuram.js";
import { pillar } from "./world-halls.js";
import { L } from "./world-layout.js";
import { tier, put, BLOCK, Geo, pushV, pushT, mould, edges, rectPoly, ngon, plinthProfile, eaveProfile, beads, dentils, petals, petalRing, band, horseshoe, cusped, turnedPillar, rough, creeper, tuft, stoneMaterial, coffer, roundel } from "./world-ornament.js";
import { figureStatue, frieze, panel, bead } from "./world-ornament-sculpt.js";

// fallen blocks: [x, z, size, ry, rx, rz]
const TOWER_RUBBLE = [[3.906,-5.79,0.97,1.532,-0.043,-0.008],[-0.703,5.47,1.01,4.438,-0.082,0.06],[2.592,-5.972,0.722,0.019,-0.2,-0.062],[7.599,3.63,1.457,2.686,0.097,0.003],[8.3,3.865,1.401,3.949,-0.083,-0.163],[-7.837,3.896,1.406,2.556,-0.242,0.173],[-7.986,1.607,1.039,4.721,-0.15,-0.145],[-1.395,5.481,1.522,0.515,-0.221,-0.171],[-5.89,4.719,0.991,2.355,-0.059,-0.037],[-7.032,-5.699,1.205,4.064,0.204,0.144],[6.191,-4.127,1.053,0.643,0.136,0.196],[6.585,6.68,1.184,2.475,0.199,-0.061],[6.041,-3.589,0.676,3.66,-0.158,0.098],[-7.41,0.838,1.345,0.662,-0.218,-0.127],[5.561,-1.578,0.666,5.938,0.096,-0.007],[-7.422,1.343,1.332,2.34,-0.146,-0.172],[-4.2,-4.846,0.629,4.591,0.162,-0.21],[1.219,-8.915,1.526,1.678,-0.247,0.101]];
const HALL_RUBBLE = [[2.934,2.583,0.839,3.101,-0.01,-0.011],[-3.582,-4.781,0.817,4.581,0.118,0.049],[4.275,-0.962,1.063,2.708,0.172,0.141],[10.027,3.009,0.795,1.436,-0.134,0.167],[8.203,-3.722,1.185,0.498,0.103,0.13],[-1.332,-0.48,0.608,4.639,0,0.069],[-8.326,-4.879,0.485,4.32,0.144,-0.199],[12.967,3.037,0.535,0.144,0.157,0.07],[-5.119,-4.632,1.202,4.628,-0.113,-0.08],[9.869,1.169,1.211,3.448,0.128,-0.018],[-1.762,3.147,1.254,5.724,0.062,-0.18],[8.505,0.765,1.132,3.645,-0.123,0.068],[-3.498,-0.381,0.831,0.13,0.106,-0.124],[0.467,-3.054,0.639,5.926,0.147,-0.177],[4.334,1.655,0.522,5.397,-0.046,0.08],[3.024,-1.556,0.91,3.613,-0.147,0.004]];
const mixHex = (a, b, t) => { const f = (sh) => Math.round(((a >> sh) & 255) + (((b >> sh) & 255) - ((a >> sh) & 255)) * t); return (f(16) << 16) | (f(8) << 8) | f(0); };
const EM = { emit: 3.4, jit: 0, aob: 0, gao: 0, dirt: 0, vari: 0, bev: 0, wet: 0 };
const GOLD = 0xe0aa2a;
const lampAt = (env, m, lx, ly, lz, o) => { const w = m.toWorld(lx, ly, lz, new THREE.Vector3()); env.lamp(w.x, w.y, w.z, Object.assign({ color: 0xffb347, intensity: 1.0, distance: 8, glow: 0.7, flicker: 0.4 }, o)); };
export const diya = (env, m, x, y, z, o = {}) => {   // clay lamp: dish + flame (+ optional light)
  m.boxb(x, y, z, 0.26, 0.07, 0.26, 0x6a3a1c, { bev: 0, moss: 0, aob: 0 }); m.boxb(x, y + 0.07, z, 0.12, 0.13, 0.12, 0xffb347, EM);
  if (o.light) lampAt(env, m, x, y + 0.3, z, { intensity: 0.4, distance: 3.6, glow: 0.38, flicker: 0.85 });
};

// domed pavilion on a round plinth
export function chhatri(env, m, gm, cx, y0, cz, r, h, o = {}) {
  const n = o.n || 8, col = o.col || 0x9a8c76, q = { moss: 0.3, wet: 0.4 }, Q = o.Q == null ? tier(env) : o.Q, dh = o.dh || 1;
  m.cyl(cx, y0 - 0.9, cz, r + 1.2, r + 1.4, 1.25, 32, 0x6d6354, Object.assign({ col: "stone" }, q));
  mould(m, ngon(32, r + 0.7, 0, cx, cz), [[0.2, 0], [0.2, 0.06], [0.04, 0.1], [0.14, 0.2], [0.06, 0.28], [0, 0.3]], y0 + 0.35, 0x8a7d68, { cap: true, moss: 0.35 });
  if (Q) beads(m, ngon(32, r + 0.7, 0, cx, cz), 0.13, y0 + 0.47, 0.19, 0.045, 0xa89a80);
  const yb = y0 + 0.65;
  for (let k = 0; k < n; k++) {
    const a = k / n * TAU, px = cx + Math.cos(a) * r, pz = cz + Math.sin(a) * r;
    m.colCyl(px, yb, pz, 0.3, h, { col: "stone" });
    if (Q) turnedPillar(m, px, yb, pz, h, 0.23, col, { Q: 1, cushion: true });
    else m.lathe(px, yb, pz, [[0.3, 0], [0.34, 0.12], [0.24, 0.3], [0.2, h * 0.4], [0.26, h * 0.5], [0.2, h * 0.58], [0.19, h - 0.5], [0.3, h - 0.28], [0.38, h - 0.1], [0.34, h]], 8, col, q);
  }
  // cusped arches between the pillars
  for (let k = 0; k < n; k++) {
    const a = (k + 0.5) / n * TAU, rc = r * Math.cos(Math.PI / n), half = r * Math.sin(Math.PI / n) - 0.16, T = { x: cx + Math.cos(a) * rc, z: cz + Math.sin(a) * rc, ry: Math.PI / 2 - a };
    const rise = Math.min(0.75, half * 0.8), arch = cusped(-half, half, yb + h - rise - 0.16, rise, Q ? 5 : 3, Q ? 4 : 2);
    band(m, arch, 0.14, -0.09, 0.18, C.cream, { T, moss: 0.2 });
    if (Q) { band(m, arch, 0.14, -0.09, 0.18, C.cream, { T: { x: T.x, z: T.z, ry: T.ry + Math.PI }, moss: 0.2 }); if (half > 0.6) panel(m, "rosette", cx + Math.cos(a) * (rc + 0.1), yb + h - 0.34, cz + Math.sin(a) * (rc + 0.1), T.ry, 0.32, C.cream, { res: 18 }); }
  }
  mould(m, ngon(n * 2, r + 0.22, 0, cx, cz), [[0, 0], [0.06, 0.04], [0.06, 0.22], [0, 0.26]], yb + h - 0.05, 0xa89880, { cap: true });
  const eave = ngon(n * 2, r + 0.32, 0, cx, cz);
  mould(m, eave, eaveProfile(0.42, 0.66), yb + h + 0.14, 0xb4a487, { cap: true, moss: 0.4 });
  if (Q) { beads(m, eave, 0.66, yb + h + 0.1, 0.2, 0.05, C.cream); dentils(m, eave, 0.14, yb + h + 0.12, 0.3, 0.08, 0.09, 0.34, 0x8a7d68); }
  // the ceiling seen from inside: painted rings round a great lotus
  if (Q) {
    const cy = yb + h + 0.14, ring = (rr, w, c, e, drop) => { for (let k = 0; k < n * 2; k++) { const a = (k + 0.5) / (n * 2) * TAU; put(m, BLOCK, { x: cx + Math.cos(a) * rr, y: cy - drop / 2, z: cz + Math.sin(a) * rr, sx: TAU * rr / (n * 2) * 1.03, sy: drop, sz: w, ry: Math.PI / 2 - a }, c, { emit: e * 0.5, aob: 0, gao: 0, dirt: 0, moss: 0, wet: 0, bev: 0 }); } };
    ring(r * 0.86, r * 0.3, 0x8a4630, 0.34, 0.02); ring(r * 0.66, 0.1, 0xd8ac68, 0.46, 0.08); ring(r * 0.99, 0.1, 0xd8ac68, 0.46, 0.08);
    roundel(m, { x: cx, y: cy - 0.01, z: cz }, r * 0.6, { emit: 0.6 });
    for (let k = 0; k < n; k++) { const a = k / n * TAU; roundel(m, { x: cx + Math.cos(a) * r * 0.86, y: cy - 0.03, z: cz + Math.sin(a) * r * 0.86 }, r * 0.11, { emit: 0.55 }); }
  }
  // ribbed dome with a lotus skirt and crown
  const by = yb + h + 0.45, dome = [[r + 0.3, 0], [r + 0.42, 0.14], [r + 0.3, 0.3], [r * 0.95, 0.9], [r * 0.7, 1.6], [r * 0.42, 2.2], [r * 0.2, 2.6], [r * 0.1, 2.8], [0, 2.9]];
  m.lathe(cx, by, cz, dome.map(([a, b]) => [a, b * dh]), Q ? 28 : 16, o.dome || C.cream, q);
  if (Q) {
    petalRing(m, cx, by + 0.12 * dh, cz, r + 0.36, n * 3, 0.42, 0xd2c4a2, { lean: -0.42 });
    for (let k = 0; k < n * 2; k++) { const a = k / (n * 2) * TAU; m.tube(dome.slice(2, 8).map(([ra, b]) => [cx + Math.cos(a) * (ra + 0.02), by + b * dh, cz + Math.sin(a) * (ra + 0.02)]), 0.055, 0.03, 4, 0xd2c4a2, { steps: 8, cap: false, aob: 0 }); }
    petalRing(m, cx, by + 2.66 * dh, cz, r * 0.2 + 0.04, 12, 0.3, 0xd2c4a2, { lean: 1.15 });
  }
  gm.lathe(cx, by + 2.9 * dh, cz, [[0, 0], [0.22, 0.04], [0.28, 0.3], [0.18, 0.55], [0.3, 0.7], [0.08, 0.95], [0.04, 1.6], [0, 1.9]], 12, GOLD, {});
  for (let k = 0; k < n; k++) { const a = (k + 0.5) / n * TAU; m.lathe(cx + Math.cos(a) * (r + 0.66), by - 0.02, cz + Math.sin(a) * (r + 0.66), [[0.17, 0], [0.1, 0.08], [0.21, 0.22], [0.18, 0.38], [0.06, 0.48], [0.08, 0.55], [0, 0.66]], Q ? 9 : 5, C.cream, { bev: 0 }); }
  if (o.lamps) for (let k = 0; k < 4; k++) { const a = k / 4 * TAU + 0.4; lampAt(env, m, cx + Math.cos(a) * r * 0.5, yb + h - 0.8, cz + Math.sin(a) * r * 0.5, { intensity: 1.0, distance: 8, glow: 0.8 }); m.boxb(cx + Math.cos(a) * r * 0.5, yb + h - 1.1, cz + Math.sin(a) * r * 0.5, 0.3, 0.42, 0.3, 0xffb347, EM); if (Q) { m.boxb(cx + Math.cos(a) * r * 0.5, yb + h - 0.66, cz + Math.sin(a) * r * 0.5, 0.025, 0.66, 0.025, 0x6a5a3a, { bev: 0 }); m.boxb(cx + Math.cos(a) * r * 0.5, yb + h - 0.7, cz + Math.sin(a) * r * 0.5, 0.42, 0.06, 0.42, 0x6a4a22, { bev: 0 }); } }
}

export function buildStepwell(env) {
  const { H, noise } = env, sw = L.stepwell, Q = tier(env), m = new Mesher({ ground: H, noise, seed: 501, def: { moss: 0.4, bev: 0.06 } }), gm = new Mesher({ ground: H, noise, seed: 502, def: { moss: 0, bev: 0.03, aob: 0.1, gao: 0, dirt: 0, wet: 0.1 } });
  m.place(sw.x, sw.y, sw.z, 0); gm.place(sw.x, sw.y, sw.z, 0);
  const rand = mulberry32(5031);
  const NR = 13, step = 0.56, tread = 0.74, A0 = 14.2;
  // The terrain's pit is a straight slope that lies above the old tiers and buried them. The colliders stay as they were
  // (the slope is what one walks on); the stonework is drawn so that each riser stands SHOW metres out of the slope.
  const SHOW = 0.4, slope = (d) => lerp(sw.floor, sw.y, clamp((d - 4.4) / (sw.half - 0.6 - 4.4), 0, 1)), rise = tread * (sw.y - sw.floor) / (sw.half - 0.6 - 4.4);
  for (let k = 0; k < NR; k++) {
    const a = A0 - tread * k, ai = a - tread, yc = -step * (k + 1), yt = Math.min(0, slope(A0 - tread * (k + 1)) + SHOW - sw.y), // dry warm stone at the top, darkening and greening down to the water (level 0, i.e. y = -sw.y here)
      wetT = clamp((yt + sw.y - 0.2) / 3.0, 0, 1), col = mixHex(k % 2 ? 0x58533f : 0x4a4636, k % 2 ? 0xae9e7e : 0x9a8b6e, wetT), o = { mason: [1.2, 0.56], moss: 0.12 + 0.42 * (1 - wetT), bev: 0.04, seg: 7, wet: 0.5 };
    for (const [x, z, w, d] of [[0, -(a + ai) / 2, 2 * a, a - ai + 0.02], [0, (a + ai) / 2, 2 * a, a - ai + 0.02], [-(a + ai) / 2, 0, a - ai + 0.02, 2 * ai], [(a + ai) / 2, 0, a - ai + 0.02, 2 * ai]]) m.colBox(x, (yc - 7.7) / 2, z, w, yc + 7.7, d, { col: "stone" });
    m.boxb(0, -7.7, -(a + ai) / 2, 2 * a, yt + 7.7, a - ai + 0.02, col, o); m.boxb(0, -7.7, (a + ai) / 2, 2 * a, yt + 7.7, a - ai + 0.02, col, o);
    m.boxb(-(a + ai) / 2, -7.7, 0, a - ai + 0.02, yt + 7.7, 2 * ai, col, o); m.boxb((a + ai) / 2, -7.7, 0, a - ai + 0.02, yt + 7.7, 2 * ai, col, o);
    if (Q) {
      const inner = rectPoly(2 * ai, 2 * ai), strip = (off0, y0, off1, y1, c, extra) => mould(m, inner, [[off0, y0], [off1, y1]], yt, c, Object.assign({ jit: 0.03, aob: 0, gao: 0, dirt: 0, moss: 0, vari: 0.1, carve: 0 }, extra));
      // the riser: a hard shadow under the lip, and another where it meets the tread below
      strip(-0.008, -0.11, -0.008, -0.235, 0x1c1812, { wet: 0.2 }); strip(-0.008, -SHOW + 0.075, -0.008, -rise, 0x262018, { wet: 0.5 });
      // wet stain and a ragged green tide line just above the water
      const hi = yt + sw.y, lo = hi - rise;
      if (lo < 1.15 && hi > -0.6) {
        const wetTop = Math.min(-0.12, 1.15 - hi), algaeTop = Math.min(-0.12, 0.34 - hi);
        if (wetTop > -rise) strip(-0.012, wetTop, -0.012, -rise, 0x23241a, { wet: 1, moss: 0.25 });
        if (algaeTop > -rise) strip(-0.018, algaeTop, -0.018, -rise, 0x35521f, { wet: 1, moss: 0.85 });
      }
      // nosing: separate worn stones, uneven and here and there broken away
      if (k < 11) for (let sd = 0; sd < 4; sd++) {
        let u = -ai;
        while (u < ai - 0.3) {
          const len = Math.min(ai - u, 1.0 + rand() * 1.5), pr = 0.065 + rand() * 0.06, drop = rand() * 0.022, um = u + len / 2, d = ai + (0.07 - pr) / 2, broken = rand() < 0.11;
          const [x, z] = sd === 0 ? [um, -d] : sd === 1 ? [um, d] : sd === 2 ? [-d, um] : [d, um], side = sd < 2;
          const c = mixHex(0x5c5a42, [0xc4b492, 0xb6a684, 0xccbc98][(rand() * 3) | 0], wetT);
          if (!broken) put(m, BLOCK, { x, y: yt - 0.055 - drop + 0.012, z, sx: side ? len - 0.035 : 0.07 + pr, sy: 0.11, sz: side ? 0.07 + pr : len - 0.035, rz: side ? (rand() - 0.5) * 0.016 : 0, rx: side ? 0 : (rand() - 0.5) * 0.016 }, c, { jit: 0.06, aob: 0.3, gao: 0, dirt: 0, moss: 0.08 + 0.3 * (1 - wetT), wet: 0.35 + 0.6 * (1 - wetT), carve: 0 });
          else if (k < NR - 2) rough(m, x * (1 - 0.28 / ai), yt - SHOW + 0.05, z * (1 - 0.28 / ai), side ? len * 0.35 : 0.24, 0.14, side ? 0.24 : len * 0.35, c, { res: 0.3, amp: 0.035, round: 0.04, ry: (rand() - 0.5) * 0.7, mat: { moss: 0.35 } });
          u += len;
        }
      }
      // little arched niches let into the risers between the flights of stairs
      if (k % 2 === 0 && k < 9) for (let sd = 0; sd < 4; sd++) {
        const span0 = 2 * ai - 1.6, nf0 = Math.max(1, Math.floor(span0 / 3.3));
        for (let i = 0; i <= nf0; i++) {
          const u = (i === 0 ? -0.5 : i === nf0 ? 0.5 : -0.5 + i / nf0) * span0 * (i === 0 || i === nf0 ? 0.86 : 1), ry = [0, Math.PI, Math.PI / 2, -Math.PI / 2][sd], nx = Math.sin(ry), nz = Math.cos(ry);
          const bx = -nx * ai + nz * u, bz = -nz * ai - nx * u, part = (du, yy, dn, sx, sy, sz, c, extra) => put(m, BLOCK, { x: bx + nz * du + nx * dn, y: yt - SHOW + yy * 0.72, z: bz - nx * du + nz * dn, sx, sy: sy * 0.72, sz, ry }, c, Object.assign({ jit: 0.04, aob: 0, gao: 0, dirt: 0, moss: 0.15, wet: 0.4, carve: 0 }, extra));
          const stone = mixHex(0x6a664c, 0xbcab88, wetT);
          part(0, 0.21, 0.012, 0.42, 0.34, 0.02, 0x0e0b08, { moss: 0 });
          for (const e of [-1, 1]) part(e * 0.255, 0.2, 0.045, 0.09, 0.36, 0.09, stone);
          part(0, 0.025, 0.07, 0.66, 0.05, 0.14, stone); part(0, 0.405, 0.06, 0.66, 0.05, 0.12, stone);
          band(m, [[-0.27, 0.31], [-0.13, 0.34], [0, 0.4], [0.13, 0.34], [0.27, 0.31]], 0.05, 0, 0.09, stone, { T: { x: bx, y: yt - SHOW, z: bz, ry } });
          if ((i + sd + k / 2) % 2 === 0) part(0, 0.1, 0.03, 0.08, 0.1, 0.03, 0xffa640, { emit: 1.8, moss: 0 });
        }
      }
      // Chand Baori style: little criss-cross flights against the riser, staggered from tier to tier
      const span = 2 * ai - 1.6, nf = Math.max(1, Math.floor(span / 3.3));
      if (k < 10) for (let s = 0; s < 4; s++) for (let i = 0; i < nf; i++) {
        const u = -span / 2 + (i + 0.5 + (k % 2 ? 0.22 : -0.22)) * span / nf, d = ai - 0.15;
        for (const [wd, yy] of [[1.65, 0], [0.98, 0.187], [0.36, 0.373]]) { const [x, z] = s === 0 ? [u, -d] : s === 1 ? [u, d] : s === 2 ? [-d, u] : [d, u]; m.boxb(x, yt - rise + yy, z, s < 2 ? wd : 0.3, 0.19, s < 2 ? 0.3 : wd, k % 2 ? 0x938770 : 0x857964, { moss: 0.3 + 0.03 * k, wet: 0.55, bev: 0 }); }
      }
      if (k % 4 === 2) for (let i = 0; i < 6; i++) { const s = (i + k) % 4, u = -ai * 0.85 + ((i * 2.9 + k) % (ai * 1.7)), [x, z] = s === 0 ? [u, -ai - 0.02] : s === 1 ? [u, ai + 0.02] : s === 2 ? [-ai - 0.02, u] : [ai + 0.02, u]; tuft(m, x * 0.992, yt - SHOW, z * 0.992, 0.3, 900 + k * 9 + i); }
    }
    if (k % 3 === 1 && k < 9) for (let s = 0; s < 4; s++) {
      const n = Math.floor(2 * ai / 1.7);
      for (let i = 0; i < n; i++) {
        const u = -ai + 0.9 + i * (2 * ai - 1.8) / Math.max(1, n - 1), d = ai + 0.12, [x, z] = s === 0 ? [u, -d] : s === 1 ? [u, d] : s === 2 ? [-d, u] : [d, u];
        diya(env, m, x, yt, z, { light: i % 4 === 0 && k === 4 });
      }
    }
  }
  // parapet ring (gap at the east entrance), corner chhatris, gate posts
  const pa = 14.7, ph = 1.05, q = { mason: [1.3, 0.5], moss: 0.5, col: "stone", bev: 0.08, seg: 6 };
  const walls = [[0, -pa, 2 * pa + 0.8, 0.8], [0, pa, 2 * pa + 0.8, 0.8], [-pa, 0, 0.8, 2 * pa - 0.8], [pa, -((pa + 3.2) / 2 + 0.2), 0.8, pa - 3.4], [pa, (pa + 3.2) / 2 + 0.2, 0.8, pa - 3.4]];
  for (const [x, z, w, d] of walls) {
    m.boxb(x, -0.2, z, w, ph + 0.2, d, C.stone, q);
    if (!Q) continue;
    const P = rectPoly(w, d, x, z);
    mould(m, P, [[0, 0], [0.12, 0.03], [0.14, 0.11], [0.05, 0.18], [-0.06, 0.2]], ph - 0.04, 0x9a8c76, { cap: true, moss: 0.5 });
    mould(m, P, [[0.1, 0], [0.1, 0.12], [0.02, 0.18]], 0, 0x7a6e5e, { moss: 0.55 });
    frieze(m, "rosette", edges(P, 0.01).filter((e) => e.len > 2 && (e.nx * e.x + e.nz * e.z > 0)), 0.22, 0.66, 0x8a7d68, { res: 13 });
  }
  for (const [sx, sz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) chhatri(env, m, gm, sx * 16.4, 0, sz * 16.4, 1.5, 3.0, { n: 4, lamps: false, Q: Math.min(Q, 1) });
  for (const s of [-1, 1]) {
    const gx0 = pa + 0.4, gz = s * 3.4;
    m.boxb(gx0, 0, gz, 1.0, 4.6, 1.0, C.cream, { moss: 0.3 }); kuta(m, gx0, 4.9, gz, 1.3, 0.9, C.saff, { ry: Math.PI / 2, door: false });
    m.colBox(gx0, 2.3, gz, 1.1, 4.6, 1.1, { col: "stone" });
    const P = rectPoly(1.0, 1.0, gx0, gz);
    mould(m, P, plinthProfile(0.7, 0.18), 0, 0xb0a287, { cap: true });
    for (const yy of [1.95, 3.35]) mould(m, P, [[0, 0], [0.11, 0.05], [0.11, 0.14], [0.02, 0.2]], yy, 0xc4b496, {});
    mould(m, P, eaveProfile(0.32, 0.28), 4.58, 0xc4b496, { cap: true });
    if (Q) for (const [dx, dz, ry] of [[0.5, 0, Math.PI / 2], [-0.5, 0, -Math.PI / 2], [0, -s * 0.5, s > 0 ? Math.PI : 0]]) { panel(m, "deity", gx0 + dx, 0.75, gz + dz, ry, 1.15, C.cream, { res: 30 }); panel(m, "rosette", gx0 + dx, 2.3, gz + dz, ry, 0.9, C.cream, { res: 20 }); panel(m, "kirti", gx0 + dx, 3.62, gz + dz, ry, 0.75, C.cream, { res: 22 }); }
  }
  m.boxb(pa + 0.4, 4.2, 0, 1.1, 0.6, 8.0, C.verm, { moss: 0.2 });
  if (Q) {
    const P = rectPoly(1.1, 8.0, pa + 0.4, 0);
    mould(m, P, eaveProfile(0.26, 0.3), 4.78, 0xc4b496, { cap: true }); beads(m, P, 0.3, 4.76, 0.24, 0.05, C.cream);
    for (const [fx, ry] of [[pa + 0.96, Math.PI / 2], [pa - 0.16, -Math.PI / 2]]) {
      for (let k = 0; k < 6; k++) panel(m, "elephant", fx, 4.26, -2.5 + k, ry, 0.46, C.ochre, { res: 18, sx: k < 3 ? 1 : -1 });
      band(m, cusped(-2.85, 2.85, 3.3, 0.8, 7, 5), 0.18, 0, 0.14, C.cream, { T: { x: fx - (ry > 0 ? 0.3 : -0.3), ry } });
    }
  }
  lampAt(env, m, pa + 1.2, 3.4, -3.4, { intensity: 1.2, distance: 9, glow: 0.9 }); lampAt(env, m, pa + 1.2, 3.4, 3.4, { intensity: 1.2, distance: 9, glow: 0.9 });
  // two-storey arcade on the far (west) side
  const gx = -15.6;
  m.boxb(gx - 5.8, -0.2, 0, 1.0, 8.2, 28.4, C.stone, { mason: [1.4, 0.6], moss: 0.4 }); m.colBox(gx - 3.2, 3.9, 0, 6.6, 8.2, 28.4, { col: "stone" });
  const face = Math.PI / 2;
  for (let k = 0; k <= 8; k++) {
    const z = -13 + k * 3.25;
    for (const yy of [0, 3.7]) {
      if (!Q) { m.boxb(gx + 0.5, yy, z, 0.95, 3.2, 0.95, 0x8f836d, { moss: 0.3, bev: 0.07 }); continue; }
      const px = gx + 0.5;
      mould(m, rectPoly(0.82, 0.82, px, z), plinthProfile(0.5, 0.12), yy, 0x8a7d68, { cap: true, moss: 0.4 });
      m.boxb(px, yy + 0.48, z, 0.74, 0.8, 0.74, 0x8f836d, { moss: 0.3, bev: 0.05 });
      m.lathe(px, yy + 1.26, z, [[0.36, 0], [0.42, 0.06], [0.3, 0.12], [0.29, 0.9], [0.36, 0.96], [0.29, 1.02], [0.29, 1.2], [0.46, 1.36], [0.47, 1.46], [0.3, 1.54]], 8, 0x9a8c76, { moss: 0.2 });
      mould(m, rectPoly(0.72, 0.72, px, z), [[-0.06, 0], [0.08, 0.12], [0.08, 0.18], [0.13, 0.2], [0.13, 0.4]], yy + 2.8, 0x9a8c76, { cap: true });
      for (const sd of [-1, 1]) { if ((k === 0 && sd < 0) || (k === 8 && sd > 0)) continue; m.tube([[px, yy + 2.45, z + sd * 0.3], [px, yy + 2.62, z + sd * 0.6], [px, yy + 2.95, z + sd * 0.72], [px, yy + 3.05, z + sd * 0.95]], 0.12, 0.07, 6, 0x8a7d68, { steps: 8 }); }
      for (const [w, t] of [[0.05, 1.3]]) beads(m, rectPoly(0.6, 0.6, px, z), w, yy + t, 0.14, 0.04, 0xb4a487);
    }
    if (k < 8) for (const [yy, hh] of [[3.0, 0.7], [6.7, 0.7]]) m.boxb(gx + 0.5, yy + 0.2, z + 1.625, 0.9, hh - 0.2, 3.25, C.cream, { moss: 0.3, bev: 0.06 });
    if (k < 8) {
      const zc = z + 1.625;
      for (const yy of [0, 3.7]) {
        if (Q) { band(m, cusped(-1.25, 1.25, yy + 2.3, 0.82, 7, 4), 0.16, 0, 0.2, C.cream, { T: { x: gx + 0.66, z: zc, ry: face }, moss: 0.25 }); panel(m, "rosette", gx + 0.97, yy + 2.82, zc, face, 0.3, C.cream, { res: 18 }); }
        m.boxb(gx - 5.22, yy + 0.8, zc, 0.1, 2.3, 1.6, C.dark, { aob: 0 });
        for (const sd of [-1, 1]) m.boxb(gx - 5.18, yy + 0.7, zc + sd * 0.92, 0.3, 2.5, 0.24, 0x9a8c76, { bev: 0.05 });
        m.boxb(gx - 5.18, yy + 3.14, zc, 0.34, 0.18, 2.3, C.cream, {}); m.boxb(gx - 5.12, yy + 0.62, zc, 0.44, 0.18, 2.3, C.cream, {});
        if (Q) band(m, horseshoe(0, 3.16, 0.55, 18, 0.2, 0.3), 0.14, 0, 0.14, C.cream, { T: { x: gx - 5.24, y: yy, z: zc, ry: face } });
      }
      figureStatue(m, gm, gx - 4.92, 0.8, zc, face, 1.14, { Q: Q ? 1 : 0, cell: [0.075, 0.055, 0.044][Q], pose: ["stand", "dance", "bless", "guard"][k % 4], mirror: k > 3, stone: 0xa89a80 });
      if (Q) panel(m, k % 2 ? "dancer" : "deity", gx - 5.16, 4.55, zc, face, 2.2, 0x9a8c76, { res: 30 });
      m.boxb(gx - 4.6, 0.82, zc, 0.12, 0.18, 0.28, 0xffb347, EM); if (k % 2 === 0) lampAt(env, m, gx - 3.4, 1.9, zc, { intensity: 1.1, distance: 8, glow: 0.8 });
      m.boxb(gx - 4.9, 4.55, zc, 0.12, 0.2, 0.3, 0xffb347, EM);
    }
  }
  m.boxb(gx - 2.4, 3.1, 0, 6.2, 0.6, 27.6, C.stone, { moss: 0.3 }); m.boxb(gx - 2.4, 6.9, 0, 6.6, 0.5, 28.2, 0xcdbf9e, { moss: 0.35 });
  if (Q) {
    for (const [w, d, y] of [[6.3, 27.7, 3.36], [6.7, 28.3, 7.1]]) { const P = rectPoly(w, d, gx - 2.4, 0); mould(m, P, eaveProfile(0.34, 0.45), y, 0xb4a487, { cap: true, moss: 0.4 }); dentils(m, P, 0.14, y - 0.03, 0.34, 0.11, 0.12, 0.26, 0x8a7d68); }
    // gallery railing
    for (let k = 0; k < 53; k++) m.lathe(gx + 0.92, 3.72, -13 + k * 0.5, [[0.09, 0], [0.05, 0.08], [0.11, 0.24], [0.05, 0.44], [0.09, 0.52]], 7, 0x9a8c76, { moss: 0.3 });
    m.boxb(gx + 0.92, 4.23, 0, 0.24, 0.1, 26.4, C.cream, { bev: 0.03 });
    for (let k = 0; k < 9; k++) creeper(m, [[gx + 1.2, 7.3, -12 + k * 3.1], [gx + 1.15, 6.3 - (k % 3) * 0.5, -11.7 + k * 3.1], [gx + 1.1, 5.4 - (k % 4) * 0.7, -12.2 + k * 3.1]], 930 + k, { leaves: 22, size: 0.18 });
  }
  if (Q) for (let k = 0; k < 8; k++) for (const y of [3.1, 6.9]) coffer(m, gx - 2.0, y, -13 + k * 3.25 + 1.625, 3.4, 3.1, { Q: 1, emit: 0.4 });
  m.frustum(gx - 2.6, 7.4, 0, 7.4, 29, 5.2, 26.5, 0.8, 0x655b4d, { moss: 0.5 });
  for (let k = 0; k < 7; k++) kuta(m, gx - 0.6, 7.4, -11.5 + k * 3.8, 0.95, 0.8, k % 2 ? C.saff : C.cream, { ry: Math.PI / 2, door: false });
  finish(env, m, stoneMaterial(env, "sand"), { name: "stepwell" }); finish(env, gm, env.mats.gold, { name: "stepwell-gold", receive: false });
  env.keepOut.push({ x: sw.x, z: sw.z, r: 22 }, { x: sw.x - 8, z: sw.z, r: 14 });
}

// flat fill of a horseshoe opening, facing +z
function archFill(m, points, z, color, o) {
  const g = Geo(); let cx = 0, cy = 0; for (const p of points) { cx += p[0] / points.length; cy += p[1] / points.length; }
  const c = pushV(g, cx, cy, z, 0, 0, 1); points.forEach((p) => pushV(g, p[0], p[1], z, 0, 0, 1));
  for (let i = 0; i < points.length; i++) pushT(g, c, 1 + i, 1 + (i + 1) % points.length);
  put(m, g, {}, color, Object.assign({ aob: 0, bev: 0 }, o));
}

export function buildCave(env) {
  const { H, noise } = env, cv = L.cave, y0 = H(cv.x, cv.z), Q = tier(env);
  const rc = (ly) => { const v = 0.54 + 0.05 * Math.sin(ly * 1.9) + 0.035 * Math.sin(ly * 6.3) + 0.03 * Math.sin(ly * 0.7); return (Math.round(v * 250) << 16) | (Math.round(v * 232) << 8) | Math.round(v * 205); };
  const m = new Mesher({ ground: H, noise, seed: 601, def: { moss: 0.3, bev: 0.12 } }), gm = new Mesher({ ground: H, noise, seed: 602, def: { moss: 0, bev: 0.03, aob: 0.1, gao: 0, dirt: 0, wet: 0.1 } }), rk = new Mesher({ ground: H, noise, seed: 603, def: { moss: 0.22, wet: 0.2 } }), rnd = m.rnd;
  m.place(cv.x, y0, cv.z, cv.yaw); gm.place(cv.x, y0, cv.z, cv.yaw); rk.place(cv.x, y0, cv.z, cv.yaw);
  // rock mass (hollow around the chamber) + wings: faceted, bedded stone rather than cubes
  const dressed = (wx, wy, wz) => { const dx = wx - cv.x, dz = wz - cv.z, s = Math.sin(cv.yaw), c = Math.cos(cv.yaw), lx = dx * c - dz * s, lz = dx * s + dz * c; return Math.abs(lx) < 15 && wy - y0 < 21.5 && lz > -1.6 ? 0.1 : 1; };
  const rock = (x, y0_, z, sx, sy, sz, o = {}) => { const cy = y0_ + sy / 2; rough(rk, x, cy, z, sx, sy, sz, C.stone, Object.assign({ res: [2.2, 1.4, 1.3][Q], amp: [0.25, 0.4, 0.5][Q], strata: 0.55, round: 0.8, freq: 0.55, flat: true, damp: dressed }, o)); };
  const tint = (x, y, z, sx, sy, sz, o) => { const before = rk.nv; rock(x, y, z, sx, sy, sz, o); for (let i = before; i < rk.nv; i++) { const ly = rk.Pa[i * 3 + 1] - y0, c = rc(ly), f = ((c >> 16) & 255) / 130; rk.Ca[i * 3] *= f * 0.9; rk.Ca[i * 3 + 1] *= f * 0.9; rk.Ca[i * 3 + 2] *= f * 0.86; } };
  tint(-10.7, -3, -10, 8.6, 25, 20); tint(10.7, -3, -10, 8.6, 25, 20); tint(0, 14.0, -10, 12.8, 8.0, 20); tint(0, -3, -19.5, 12.8, 25, 3);
  m.boxb(0, 7.2, -0.5, 12.8, 6.9, 1.0, rc(10), { moss: 0.3, bev: 0.2 });
  for (const sd of [-1, 1]) {
    tint(sd * 20, -3, -8, 12, 17, 18); tint(sd * 28, -3, -8, 10, 12, 16); m.colBox(sd * 22, 5, -8, 20, 16, 18, { col: "stone" });
    m.boxb(sd * 4.05, 0, -0.5, 2.7, 7.2, 1.0, rc(4), { moss: 0.3, bev: 0.15 }); m.colBox(sd * 4.05, 3.6, -0.5, 2.7, 7.2, 1.0, { col: "stone" });
  }
  // weathered crags breaking up the skyline
  if (Q) for (let k = 0; k < 22; k++) { const x = -31 + k * 2.95 + (rnd() - 0.5), ax = Math.abs(x), top = ax < 15 ? 21.4 : ax < 26 ? 13.6 : 8.6, sz = 2.2 + rnd() * 3.4; tint(x, top - sz * 0.4, -3.5 - rnd() * 12, sz * 1.5, sz * (0.7 + rnd() * 0.7), sz * 1.3, { ry: rnd() * 3, rz: (rnd() - 0.5) * 0.4, round: 1.1, amp: 0.6, damp: null }); }
  m.colBox(-10.7, 9.5, -10, 8.6, 25, 20, { col: "stone" }); m.colBox(10.7, 9.5, -10, 8.6, 25, 20, { col: "stone" }); m.colBox(0, 17.6, -10, 12.8, 8.8, 20, { col: "stone" }); m.colBox(0, 9.5, -19.5, 12.8, 25, 3, { col: "stone" }); m.colBox(0, 10.2, -0.5, 12.8, 6.0, 1.0, { col: "stone" });
  // ---- facade: moulded base, framed guardians, tiers of relief niches
  const ROCK = 0x857863, CARVE = 0xa08f76, PALE = 0xb4a487;
  for (const sd of [-1, 1]) mould(m, rectPoly(11.6, 0.9, sd * 9.0, 0.2), plinthProfile(0.72, 0.16), 0, 0x736856, { cap: true, moss: 0.4 });
  m.boxb(0, 0, 0.2, 6.6, 0.1, 0.9, 0x6d6354, { moss: 0.3 });
  const kudu = (x, y, z, r, seg = 20) => { band(m, horseshoe(0, 0, r, seg, 0.5, 0.35), r * 0.34, 0, r * 0.3, PALE, { T: { x, y, z } }); if (Q) { band(m, horseshoe(0, 0, r * 0.64, seg, 0.5, 0.3), r * 0.14, 0, r * 0.2, CARVE, { T: { x, y, z } }); panel(m, "kirti", x, y - r * 0.55, z, 0, r * 1.05, CARVE, { res: 16 }); } };
  for (const sd of [-1, 1]) {
    m.boxb(sd * 6.3, 0.7, 0.35, 5.2, 8.2, 0.5, ROCK, { moss: 0.25 }); m.boxb(sd * 6.3, 2.7, 0.62, 3.2, 5.3, 0.06, C.dark, { aob: 0 });
    for (const e of [-1, 1]) turnedPillar(m, sd * 6.3 + e * 1.95, 0.7, 0.72, 7.4, 0.24, CARVE, { Q: Q ? 1 : 0, cushion: true });
    mould(m, rectPoly(3.3, 0.7, sd * 6.3, 0.75), plinthProfile(2.0, 0.14), 0.7, CARVE, { cap: true, moss: 0.3 });
    if (Q) { frieze(m, "elephant", [{ ax: sd * 6.3 - 1.6, az: 1.11, bx: sd * 6.3 + 1.6, bz: 1.11, len: 3.2, ry: 0 }], 1.15, 0.62, CARVE, { res: 24 }); petalRing(m, sd * 6.3, 2.68, 0.85, 0.62, 18, 0.24, PALE, { lean: 0.8 }); }
    figureStatue(m, gm, sd * 6.3, 2.72, 0.92, -sd * 0.12, 2.35, { Q: Q ? Q : 0, cell: [0.06, 0.032, 0.022][Q], pose: "guard", mirror: sd < 0, stone: 0x9c8a70 });
    if (Q) for (const e of [-1, 1]) panel(m, "dancer", sd * 6.3 + e * 1.18, 3.2, 0.66, 0, 1.8, CARVE, { res: 30 });
    m.boxb(sd * 6.3, 7.95, 0.75, 4.3, 0.3, 0.55, PALE, {}); kudu(sd * 6.3, 8.55, 0.62, 0.7);
    m.boxb(sd * 6.3, 2.5, 1.3, 0.3, 0.2, 0.2, 0xffb347, EM); lampAt(env, m, sd * 6.3, 3.6, 1.6, { intensity: 1.3, distance: 10, glow: 1.0 });
    m.boxb(sd * 12.2, 0.7, 0.35, 3.4, 10.5, 0.5, ROCK, { moss: 0.3 });
    for (let k = 0; k < 3; k++) {
      const y = 1.6 + k * 3.2, x = sd * 12.2;
      m.boxb(x, y, 0.62, 2.1, 2.2, 0.06, C.dark, { aob: 0 });
      panel(m, k === 1 ? "dancer" : "deity", x, y + 0.04, 0.64, 0, 2.15, CARVE, { res: Q === 2 ? 36 : 20, sx: k === 1 ? 1.2 : 1.1 });
      for (const e of [-1, 1]) m.boxb(x + e * 1.2, y - 0.1, 0.72, 0.28, 2.4, 0.34, CARVE, { bev: 0.05 });
      mould(m, rectPoly(2.7, 0.4, x, 0.68), eaveProfile(0.28, 0.26), y + 2.24, PALE, { cap: true }); m.boxb(x, y - 0.26, 0.74, 2.8, 0.2, 0.5, PALE, {});
      if (Q) for (let i = -1; i <= 1; i++) kudu(x + i * 0.82, y + 2.66, 0.66, 0.22, 10);
    }
  }
  // ---- door: stepped jambs with rosettes, a carved lintel
  for (const sd of [-1, 1]) {
    for (const [x, z, w, c] of [[3.15, 0.7, 0.8, PALE], [2.83, 0.45, 0.22, CARVE]]) m.boxb(sd * x, 0.1, z, w, 7.9, z, c, { moss: 0.3 });
    if (Q) for (let k = 0; k < 9; k++) panel(m, "rosette", sd * 3.15, 0.6 + k * 0.8, 1.06, 0, 0.68, CARVE, { res: 20 });
  }
  m.boxb(0, 7.7, 0.7, 7.2, 0.7, 0.8, PALE, { moss: 0.3 });
  if (Q) { frieze(m, "elephant", [{ ax: -3.4, az: 1.1, bx: 3.4, bz: 1.1, len: 6.8, ry: 0 }], 7.74, 0.62, CARVE, { res: 26 }); band(m, cusped(-2.7, 2.7, 6.4, 1.15, 9, 5), 0.22, 0.5, 0.35, PALE); for (const sd of [-1, 1]) panel(m, "makara", sd * 2.15, 6.1, 0.9, 0, 0.9, PALE, { res: 30, sx: sd * -0.8 }); }
  // ---- veranda roof with its curved eave, dentil kudus and railing; cushion-capital columns
  m.boxb(0, 8.9, 3.0, 25, 0.9, 6.4, 0x7a6e5e, { moss: 0.4, mason: [1.4, 0.6] }); m.colBox(0, 9.3, 3.0, 25, 1.0, 6.4, { col: "stone" });
  const V = rectPoly(25, 6.4, 0, 3.0);
  mould(m, V, eaveProfile(0.62, 0.7), 9.0, 0x8f8069, { cap: true, moss: 0.35 });
  for (let k = 0; k < 9; k++) kudu(-11.2 + k * 2.8, 9.3, 6.86, 0.38, 14);
  if (Q) {
    beads(m, V, 0.7, 8.97, 0.3, 0.075, PALE); dentils(m, V, 0.18, 8.93, 0.42, 0.13, 0.16, 0.4, CARVE);
    for (let k = 0; k <= 60; k++) m.boxb(-12.3 + k * 0.41, 9.8, 6.05, 0.14, 0.62, 0.14, CARVE, { bev: 0.03 });
    for (const [y, h] of [[10.05, 0.09], [10.4, 0.16]]) m.boxb(0, y, 6.05, 24.9, h, 0.22, PALE, { bev: 0.04 });
  }
  for (const x of [-10.8, -7.2, -3.6, 3.6, 7.2, 10.8]) {
    turnedPillar(m, x, 0, 5.4, 8.4, 0.52, 0x948873, { Q, cushion: true }); m.colCyl(x, 0, 5.4, 0.55, 8.4, { col: "stone" });
    if (Q) for (const sd of [-1, 1]) m.tube([[x + sd * 0.5, 6.9, 5.4], [x + sd * 1.0, 7.3, 5.4], [x + sd * 1.15, 7.95, 5.4], [x + sd * 1.55, 8.4, 5.4]], 0.17, 0.1, 6, CARVE, { steps: 10 });
  }
  m.boxb(0, 8.4, 5.4, 26, 0.5, 1.2, C.stoneL, { moss: 0.3 });
  if (Q) frieze(m, "scroll", [{ ax: -12.9, az: 6.01, bx: 12.9, bz: 6.01, len: 25.8, ry: 0 }], 8.42, 0.45, CARVE, { res: 16 });
  // ---- the great chaitya (horseshoe) window: concentric mouldings, vault ribs and a timber-style lattice
  const wy = 15.4, wr = 4.6, arc = (r, n = 48) => horseshoe(0, wy, r, n, 0.55, 0.26);
  m.boxb(0, wy - 6.6, 0.1, 13.4, 3.6, 0.5, ROCK, { moss: 0.3 });
  for (const [r, w, z, d, c] of [[5.35, 0.5, 0.2, 0.55, ROCK], [4.75, 0.6, 0.2, 1.0, PALE], [4.22, 0.3, 0.2, 0.75, CARVE], [3.86, 0.3, 0.2, 0.5, PALE]]) band(m, arc(r), w, z, d, c, { moss: 0.3 });
  if (Q) for (const p of arc(5.05, 56)) bead(m, [p[0], p[1], 0.95], 0.11, CARVE);
  archFill(m, arc(3.8, 32), 0.24, C.dark, {}); archFill(m, arc(3.1, 32), 0.3, 0xffa640, { emit: 1.5, jit: 0, gao: 0, dirt: 0, vari: 0, wet: 0, moss: 0 });
  for (const r of [3.1, 2.15, 1.15]) band(m, arc(r, 30), 0.14, 0.3, 0.2, 0x4a3420, { moss: 0 });
  for (let k = -3; k <= 3; k++) { const x = k * 0.82; m.boxb(x, wy - 2.4, 0.42, 0.1, 2.4 + Math.sqrt(Math.max(0, 3.1 * 3.1 - x * x)), 0.14, 0x3a2a1a, { bev: 0 }); }
  for (const y of [wy - 1.2, wy + 0.5]) m.boxb(0, y, 0.45, 6.2, 0.12, 0.14, 0x3a2a1a, { bev: 0 });
  if (Q) for (let k = 1; k < 16; k++) { const a = k / 16 * Math.PI; m.boxb(-Math.cos(a) * 3.48, wy + Math.sin(a) * 3.48 - 0.11, 0.7, 0.22, 0.22, 0.7, CARVE, { bev: 0.04 }); }
  for (const sd of [-1, 1]) { panel(m, "makara", sd * 4.9, wy - 3.3, 0.6, 0, 1.7, PALE, { res: 36, sx: -sd }); kudu(sd * 8.4, 13.6, 0.55, 1.25, 26); kudu(sd * 12.2, 12.6, 0.55, 0.65, 18); }
  panel(m, "kirti", 0, wy + 4.6, 0.95, 0, 1.6, PALE, { res: 46 });
  if (Q) { frieze(m, "dancer", [{ ax: -6.6, az: 0.62, bx: 6.6, bz: 0.62, len: 13.2, ry: 0 }], 10.0, 1.15, CARVE, { res: 24 }); for (const sd of [-1, 1]) frieze(m, "horse", [{ ax: sd * 6.2 - 2, az: 0.62, bx: sd * 6.2 + 2, bz: 0.62, len: 4, ry: 0 }], 11.6, 0.8, CARVE, { res: 22 }); }
  lampAt(env, m, 0, wy - 1, 3, { intensity: 2.2, distance: 16, glow: 1.6, flicker: 0.3 });
  m.boxb(0, 21.2, 0.4, 3.4, 0.4, 1.4, PALE, { moss: 0.3 }); for (const dx of [-1, 0, 1]) gm.lathe(dx * 1.2, 21.6, 0.4, [[0, 0], [0.3, 0.02], [0.4, 0.3], [0.25, 0.7], [0.1, 0.95], [0, 1.6]], 12, GOLD, {});
  // ---- interior chamber: walls, vault, octagonal pillars, stupa, lamps
  const IN = 0x6a6052;
  m.boxb(-5.9, 0, -9.5, 1.0, 7.5, 16, IN, { mason: [1.3, 0.6], moss: 0.35 }); m.boxb(5.9, 0, -9.5, 1.0, 7.5, 16, IN, { mason: [1.3, 0.6], moss: 0.35 }); m.boxb(0, 0, -17.6, 12.8, 7.5, 1.0, IN, { mason: [1.3, 0.6], moss: 0.35 });
  m.colBox(-5.9, 3.7, -9.5, 1.0, 7.5, 16, { col: "stone" }); m.colBox(5.9, 3.7, -9.5, 1.0, 7.5, 16, { col: "stone" }); m.colBox(0, 3.7, -17.6, 12.8, 7.5, 1.0, { col: "stone" });
  m.cyl(0, 7.5, -9.5, 6.4, 6.4, 17, 28, 0x756a5a, { rx: Math.PI / 2, t0: Math.PI, tl: Math.PI, noTop: true, noBot: true, moss: 0.2, bev: 0 });
  const vault = Array.from({ length: 29 }, (_, i) => { const a = i / 28 * Math.PI; return [-Math.cos(a) * 5.7, 7.5 + Math.sin(a) * 5.7]; });
  for (let k = 0; k < 7; k++) { const z = -2.2 - k * 2.4; band(m, vault, 0.3, z, 0.26, 0x8a7d68, { moss: 0.15 }); if (Q) band(m, vault.map(([x, y]) => [x * 0.985, 7.5 + (y - 7.5) * 0.985]), 0.09, z - 0.02, 0.32, 0x9a8c76, {}); }
  if (Q) for (const sd of [-1, 1]) {
    for (let k = 0; k < 6; k++) panel(m, ["deity", "dancer", "deity"][k % 3], sd * 5.38, 1.4, -2.8 - k * 2.6, -sd * Math.PI / 2, 2.6, 0x93846d, { res: 22 });
    const wall = sd < 0 ? { ax: -5.38, az: -1.4, bx: -5.38, bz: -16.8, ry: Math.PI / 2 } : { ax: 5.38, az: -16.8, bx: 5.38, bz: -1.4, ry: -Math.PI / 2 };
    wall.len = 15.4;
    frieze(m, "elephant", [wall], 0.3, 0.7, 0x8a7d68, { res: 16 }); frieze(m, "scroll", [wall], 4.6, 0.6, 0x8a7d68, { res: 14 });
  }
  // the painted vault (seen from inside), coffered between the ribs, and the lunette over the back wall
  {
    const R = 5.86, na = Q ? 24 : 12, g = Geo();
    for (let i = 0; i <= na; i++) { const a = i / na * Math.PI, c = -Math.cos(a), s = Math.sin(a); pushV(g, c * R, 7.5 + s * R, -1.0, -c, -s, 0); pushV(g, c * R, 7.5 + s * R, -17.1, -c, -s, 0); }
    for (let i = 0; i < na; i++) { pushT(g, i * 2, i * 2 + 1, i * 2 + 3); pushT(g, i * 2, i * 2 + 3, i * 2 + 2); }
    put(m, g, {}, 0x6a3a28, { emit: 0.15, aob: 0, gao: 0, dirt: 0, moss: 0, wet: 0, bev: 0 });
    archFill(m, Array.from({ length: 25 }, (_, i) => { const a = i / 24 * Math.PI; return [-Math.cos(a) * 5.8, 7.5 + Math.sin(a) * 5.8]; }), -17.08, 0x7a4a34, { emit: 0.14, moss: 0, wet: 0, gao: 0, dirt: 0 });
  }
  if (Q) {
    roundel(m, { x: 0, y: 9.8, z: -17.0, rx: -Math.PI / 2 }, 1.7, { emit: 0.6 });
    const nc = 7, seg = Math.PI / nc, R = 5.82, warm = { aob: 0, gao: 0, dirt: 0, moss: 0, wet: 0, bev: 0 };
    for (let b = 0; b < 6; b++) for (let i = 0; i < nc; i++) {
      const a = (i + 0.5) * seg, z = -3.4 - b * 2.4, x = -Math.cos(a) * R, y = 7.5 + Math.sin(a) * R, rz = Math.PI / 2 - a, tx = Math.sin(a), ty = Math.cos(a), cw = R * seg;
      put(m, BLOCK, { x, y, z, sx: cw - 0.34, sy: 0.04, sz: 1.72, rz }, (b + i) % 2 ? 0xb8864c : 0x96503a, Object.assign({ emit: 0.17 }, warm));
      for (const k of [-1, 1]) {
        put(m, BLOCK, { x: x + tx * k * (cw / 2 - 0.12), y: y + ty * k * (cw / 2 - 0.12), z, sx: 0.1, sy: 0.14, sz: 1.9, rz }, 0xd8b880, Object.assign({ emit: 0.21 }, warm));
        put(m, BLOCK, { x: x * 0.999, y: 7.5 + (y - 7.5) * 0.999, z: z + k * 0.91, sx: cw - 0.14, sy: 0.14, sz: 0.1, rz }, 0xd8b880, Object.assign({ emit: 0.21 }, warm));
      }
      roundel(m, { x: x * 0.992, y: 7.5 + (y - 7.5) * 0.992, z, rz }, i === 3 ? 0.66 : 0.46, { emit: (b + i) % 2 ? 0.45 : 0.6 });
    }
    // veranda ceiling
    for (let k = 0; k < 6; k++) coffer(m, -9 + k * 3.6, 8.9, 2.9, 3.6, 4.6, { Q, emit: 0.4 });
    for (const x of [-11.6, 11.6]) coffer(m, x, 8.9, 2.9, 1.6, 4.6, { Q: 1 });
  }
  const oct = (r) => Array.from({ length: 8 }, (_, i) => [Math.cos(i / 8 * TAU + Math.PI / 8) * r, Math.sin(i / 8 * TAU + Math.PI / 8) * r]);
  for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) {
    const x = sx * 3.3, z = -5.2 - k * 4.2;
    m.prism(x, 0, z, oct(0.56), 7.3, 0x8a7e69, { moss: 0.3, bev: 0 });
    mould(m, rectPoly(1.3, 1.3, x, z), plinthProfile(0.75, 0.13), 0, 0x6d6354, { cap: true });
    m.lathe(x, 5.7, z, [[0.54, 0], [0.64, 0.08], [0.54, 0.16], [0.62, 0.5], [0.86, 0.8], [0.9, 0.95], [0.72, 1.15], [0.55, 1.24]], 16, 0x8a7e69, {});
    m.boxb(x, 6.92, z, 1.5, 0.53, 1.5, 0x8a7e69, {});
    if (Q) for (const y of [1.6, 3.6]) { mould(m, oct(0.56).map(([a, b]) => [x + a, z + b]), [[0, 0], [0.09, 0.06], [0.09, 0.16], [0, 0.22]], y, 0x9a8c76, {}); beads(m, oct(0.56).map(([a, b]) => [x + a, z + b]), 0.02, y + 0.4, 0.13, 0.045, 0x9a8c76); }
    m.colCyl(x, 0, z, 0.65, 7.2, { col: "stone" }); lampAt(env, m, x * 0.8, 1.2, z, { intensity: 0.9, distance: 7, glow: 0.6, flicker: 0.8 }); diya(env, m, x * 0.7, 0, z + 0.9, {});
  }
  m.cyl(0, 0, -14.4, 2.6, 2.8, 0.7, 32, 0x6d6354, { col: "stone" });
  m.lathe(0, 0.7, -14.4, [[0, 0], [2.1, 0], [2.35, 0.15], [2.2, 0.3], [2.38, 0.55], [2.35, 1.4], [2.45, 1.45], [2.45, 1.62], [2.25, 1.7], [1.9, 2.5], [1.2, 3.1], [0.6, 3.35], [0, 3.4]], 32, 0xb4a487, { moss: 0.25, wet: 0.6 });
  if (Q) { const S = ngon(32, 2.4, 0, 0, -14.4); beads(m, S, 0.05, 2.24, 0.2, 0.05, PALE); petals(m, ngon(24, 2.62, 0, 0, -14.4), 0, 0.1, 0.56, 0.5, 0x9a8c76, {}); for (let k = -3; k <= 3; k++) { const a = Math.PI / 2 + k * 0.34; panel(m, "rosette", Math.cos(a) * 2.37, 1.35, -14.4 + Math.sin(a) * 2.37, -k * 0.34, 0.66, CARVE, { res: 18 }); } }
  mould(m, rectPoly(1.2, 1.2, 0, -14.4), [[0, 0], [0, 0.3], [0.22, 0.48], [0.22, 0.62]], 4.0, 0xa09480, { cap: true });
  m.cyl(0, 4.6, -14.4, 0.09, 0.12, 1.7, 8, 0x8a7d68, {});
  for (let k = 0; k < 4; k++) m.lathe(0, 4.85 + k * 0.4, -14.4, [[0.1, 0], [0.95 - k * 0.18, 0.02], [0.9 - k * 0.18, 0.12], [0.1, 0.2]], 16, 0xcdbf9e, { bev: 0 });
  band(m, horseshoe(0, 2.5, 0.7, 22, 0.55, 0.3), 0.2, -12.2, 0.35, PALE); archFill(m, horseshoe(0, 2.5, 0.62, 20, 0.55, 0.3), -12.06, C.dark, {});
  figureStatue(m, gm, 0, 1.85, -11.9, 0, 0.66, { Q: Q ? 1 : 0, cell: 0.04, pose: "bless", stone: 0xc0ae8c });
  m.sph(0, 1.8, -11.55, 0.14, 0.1, 0.14, 0xffb347, EM, 6, 5);
  lampAt(env, m, 0, 3.0, -11.0, { intensity: 2.0, distance: 14, glow: 1.4, flicker: 0.4 }); lampAt(env, m, 0, 2.0, -3.0, { intensity: 1.2, distance: 10, glow: 0.8 });
  // ---- creepers, ferns in the ledges and fallen boulders
  for (let k = 0; k < 22; k++) { const x = (rnd() - 0.5) * 28, yy = 17 + rnd() * 5, len = 3 + rnd() * 7, z = Math.abs(x) < 5.8 ? 0.25 : 0.75; creeper(m, [[x, yy, -0.1], [x + (rnd() - 0.5), yy - len * 0.35, z], [x + (rnd() - 0.5) * 1.4, yy - len * 0.7, z + 0.1], [x + (rnd() - 0.5) * 1.6, yy - len, z]], 640 + k, { leaves: Q === 2 ? 46 : Q ? 24 : 8, size: 0.3 }); }
  if (Q) for (let k = 0; k < 46; k++) { const x = (rnd() - 0.5) * 29, y = [0.72, 8.9, 9.8, 1.35][k % 4]; if (Math.abs(x) < 3.6 && y < 2) continue; tuft(m, x, y, k % 4 === 1 || k % 4 === 2 ? 0.55 : 0.72, 0.28 + rnd() * 0.2, 800 + k); }
  for (let k = 0; k < 14; k++) { const x = (rnd() - 0.5) * 26, z = 6 + rnd() * 4, sx = 0.6 + rnd() * 1.0, sy = 0.5 + rnd() * 0.8; rough(rk, x, sy * 0.42, z, sx, sy, 0.8, 0x6a6052, { res: Q ? 0.28 : 0.8, amp: 0.13, round: 0.25, ry: rnd() * 6, flat: true, mat: { moss: 0.6 } }); }
  const rockMat = stoneMaterial(env, "rock");
  finish(env, m, stoneMaterial(env, "sand"), { name: "cave" }); finish(env, rk, rockMat, { name: "cave-rock" }); finish(env, gm, env.mats.gold, { name: "cave-gold", receive: false });
  const fx = Math.sin(cv.yaw), fz = Math.cos(cv.yaw);
  env.keepOut.push({ x: cv.x, z: cv.z, r: 14 }, { x: cv.x - fx * 12, z: cv.z - fz * 12, r: 12 }, { x: cv.x + fx * 6 + fz * 12, z: cv.z + fz * 6 - fx * 12, r: 8 }, { x: cv.x + fx * 6 - fz * 12, z: cv.z + fz * 6 + fx * 12, r: 8 });
}

export function buildWatchtower(env) {
  const { H, noise } = env, t = L.tower, y0 = H(t.x, t.z), Q = tier(env), m = new Mesher({ ground: H, noise, seed: 701, def: { moss: 0.5, bev: 0.1 } }), rnd = m.rnd;
  m.place(t.x, y0, t.z, 0.4);
  m.boxb(0, -2, 0, 9.4, 2.6, 9.4, C.stoneD, { moss: 0.6 }); m.boxb(0, 0, 0, 8.4, 0.6, 8.4, 0x6d6354, { mason: [1.3, 0.6] });
  mould(m, rectPoly(8.5, 8.5), plinthProfile(0.62, 0.34), 0, 0x736856, { cap: true, moss: 0.55 });
  let y = 0.6; const floors = [[7.4, 4.8], [6.9, 4.2], [6.4, 3.8], [5.9, 3.2]];
  floors.forEach(([w, h], i) => {
    m.boxb(0, y, 0, w, h, w, i % 2 ? 0x7a6e5e : 0x85795f, { mason: [1.2, 0.55], moss: 0.5, seg: 3, col: "stone" });
    const P = rectPoly(w, w);
    mould(m, P, [[0, 0], [0.1, 0.06], [0.1, 0.18], [0.04, 0.22], [0.34, 0.34], [0.42, 0.36], [0.4, 0.5], [0.12, 0.56], [-0.05, 0.58]], y + h - 0.18, 0xa09480, { cap: true, moss: 0.55 });
    if (Q) {
      dentils(m, P, 0.14, y + h + 0.06, 0.5, 0.2, 0.3, 0.34, 0x8c806b);
      mould(m, P, [[0, 0], [0.09, 0.04], [0.09, 0.16], [0, 0.2]], y + 0.12, 0x8c806b, { moss: 0.5 });
      // corner shafts and odd stones standing proud of the courses
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.lathe(sx * w / 2, y, sz * w / 2, [[0.24, 0], [0.18, 0.2], [0.17, h - 0.6], [0.26, h - 0.35], [0.2, h - 0.2]], 10, 0x94876f, { moss: 0.45 });
      for (let k = 0; k < 34; k++) { const s = (rnd() * 4) | 0, u = (rnd() - 0.5) * (w - 1), yy = y + 0.3 + rnd() * (h - 0.8), a = s * Math.PI / 2, nx = Math.sin(a), nz = Math.cos(a); if (Math.abs(Math.abs(u) - 1.6) < 0.7 || (i === 0 && s === 0 && Math.abs(u) < 1.6)) continue; rough(m, nx * (w / 2) + nz * u, yy, nz * (w / 2) - nx * u, 0.5 + rnd() * 0.5, 0.34, 0.14, [0x8a7d68, 0x736856, 0x968a72][k % 3], { res: 0.16, amp: 0.025, round: 0.05, chip: 0.03, ry: a, mat: { moss: 0.5 } }); }
    }
    for (let s = 0; s < 4; s++) {
      const a = s * Math.PI / 2, nx = Math.sin(a), nz = Math.cos(a);
      for (const o of [-1.6, 1.6]) {
        const px = nx * (w / 2 + 0.03) + nz * o, pz = nz * (w / 2 + 0.03) - nx * o;
        m.boxb(px, y + h * 0.35, pz, nx ? 0.1 : 0.45, 1.5, nz ? 0.1 : 0.45, 0x0c0a08, { aob: 0 });
        if (Q) { const T = { x: nx * (w / 2) + nz * o, z: nz * (w / 2) - nx * o, ry: a }; band(m, cusped(-0.3, 0.3, y + h * 0.35 + 1.4, 0.34, 3, 4), 0.12, 0, 0.18, 0xa49680, { T }); for (const e of [-1, 1]) m.box(px + nz * e * 0.3, y + h * 0.35 + 0.72, pz - nx * e * 0.3, nx ? 0.2 : 0.13, 1.46, nz ? 0.2 : 0.13, 0x9a8c76, { bev: 0.03 }); m.box(px + nx * 0.06, y + h * 0.35 - 0.06, pz + nz * 0.06, nx ? 0.3 : 0.84, 0.14, nz ? 0.3 : 0.84, 0xa49680, { bev: 0.03 }); }
        if (i > 0 && s === 0 && o > 0) m.boxb(px + nx * 0.06, y + h * 0.45, pz + nz * 0.06, nx ? 0.06 : 0.2, 0.3, nz ? 0.06 : 0.2, 0xffb347, EM);
      }
    }
    y += h + 0.4;
  });
  // broken parapet
  if (Q) for (let s = 0; s < 4; s++) { const a = s * Math.PI / 2, nx = Math.sin(a), nz = Math.cos(a); for (let k = 0; k < 8; k++) { if (rnd() < 0.35) continue; const u = -2.5 + k * 0.72, hh = 0.3 + rnd() * rnd() * 1.4; rough(m, nx * 2.85 + nz * u, y + hh / 2 - 0.05, nz * 2.85 - nx * u, 0.62, hh, 0.45, k % 2 ? 0x8a7d68 : 0x7a6e5e, { res: 0.2, amp: 0.05, round: 0.08, chip: 0.1, ry: a, mat: { moss: 0.6 } }); } }
  for (let k = 0; k < 12; k++) { const a = k / 12 * TAU, r = 2.0 + rnd() * 0.4; if (rnd() < 0.45) continue; rough(m, Math.cos(a) * r, y + 0.5, Math.sin(a) * r, 1.4, 0.7 + rnd() * 1.3, 1.0, 0x7a6e5e, { res: Q ? 0.3 : 0.9, amp: 0.13, round: 0.15, chip: 0.14, ry: -a, rx: (rnd() - 0.5) * 0.3, mat: { moss: 0.6 } }); }
  // a sapling that has split the roof
  m.tube([[1.2, y - 0.2, 0.4], [1.0, y + 1.4, 0.55], [1.35, y + 2.4, 0.3], [1.2, y + 3.3, 0.45]], 0.24, 0.1, 7, 0x4a3a2a, { moss: 0.2 });
  for (let j = 0; j < 5; j++) { const x = 1.2 + (rnd() - 0.5) * 1.6, yy = y + 3 + rnd() * 1.0, z = 0.4 + (rnd() - 0.5) * 1.6; m.sph(x, yy, z, 0.85, 0.62, 0.85, [0x2e5a2a, 0x3a6a30, 0x2a4e26][j % 3], { aob: 0.15, gao: 0, dirt: 0, bev: 0, wet: 0.5 }, 9, 6); if (Q) creeper(m, [[x - 1, yy, z], [x, yy + 0.7, z], [x + 1, yy, z + 0.4], [x + 1.2, yy - 0.8, z + 0.6]], 720 + j, { leaves: 60, size: 0.3 }); }
  TOWER_RUBBLE.forEach(([x, z, sz, ry, rx, rz], k) => {
    const o = { ry, rx, rz };
    if (sz > 0.85) m.colBox(x, sz / 2, z, sz * 1.4, sz, sz, Object.assign({ col: "stone" }, o));
    rough(m, x, sz / 2, z, sz * 1.4, sz, sz, 0x6a6052, Object.assign({ res: Q ? 0.24 : 0.9, amp: 0.06, round: 0.1, chip: 0.1, mat: { moss: 0.6 } }, o));
    if (Q && k % 3 === 0) tuft(m, x + sz * 0.8, 0, z, 0.45, 760 + k);
  });
  { const w = m.toWorld(0, 2.4, 4.8, new THREE.Vector3()); env.lamp(w.x, w.y, w.z, { color: 0xffa640, intensity: 1.2, distance: 9, glow: 0.8, flicker: 0.6 }); }
  m.boxb(0, 0.6, 3.75, 2.2, 3.2, 0.5, 0x0c0a08, { aob: 0 });
  // doorway: pilaster jambs and a pointed cusped arch
  for (const sd of [-1, 1]) { if (Q) turnedPillar(m, sd * 1.3, 0.6, 4.05, 2.9, 0.19, 0x9a8c76, { Q: 1, cushion: true }); else m.boxb(sd * 1.3, 0.6, 4.05, 0.4, 2.9, 0.4, 0x9a8c76, {}); }
  band(m, cusped(-1.3, 1.3, 3.45, 0.95, 7, 4), 0.24, 3.9, 0.34, 0xa49680); m.boxb(0, 4.45, 3.95, 3.3, 0.22, 0.55, 0xa09480, {});
  if (Q) {
    panel(m, "kirti", 0, 4.66, 4.05, 0, 0.75, 0x94876f, { res: 30 });
    for (let k = 0; k < 8; k++) { const s = k % 4, a = s * Math.PI / 2, nx = Math.sin(a), nz = Math.cos(a), u = (k < 4 ? -1 : 1) * (2.2 + rnd() * 1.2), top = 6 + rnd() * 9, w = top > 10 ? 6.9 : 7.4; creeper(m, [[nx * (w / 2 + 0.1) + nz * u, 0.3, nz * (w / 2 + 0.1) - nx * u], [nx * (w / 2 + 0.14) + nz * (u + 0.5), top * 0.4, nz * (w / 2 + 0.14) - nx * (u + 0.5)], [nx * (w / 2 - 0.1) + nz * (u - 0.3), top * 0.75, nz * (w / 2 - 0.1) - nx * (u - 0.3)], [nx * (w / 2 - 0.3) + nz * u, top, nz * (w / 2 - 0.3) - nx * u]], 740 + k, { leaves: Q === 2 ? 70 : 30, size: 0.3, out: s === 2 || s === 3 ? -1 : 1 }); }
  }
  finish(env, m, stoneMaterial(env, "granite"), { name: "watchtower" }); env.keepOut.push({ x: t.x, z: t.z, r: 8 });
}

export function buildColonnade(env) {
  const { H, noise } = env, c = L.colonnade, y0 = H(c.x, c.z), Q = tier(env), m = new Mesher({ ground: H, noise, seed: 801, def: { moss: 0.5, bev: 0.08 } }), rnd = m.rnd;
  m.place(c.x, y0, c.z, 0);
  m.boxb(0, -2, 0, 29, 2.0, 13, C.stoneD, { moss: 0.6 }); m.boxb(0, 0, 0, 28, 0.28, 12, 0x6d6354, { mason: [1.5, 0.6], moss: 0.5 }); m.colBox(0, 0.14, 0, 28, 0.28, 12, { col: "stone" });
  const base = rectPoly(28.4, 12.4);
  mould(m, base, [[0.3, 0], [0.3, 0.06], [0.16, 0.1], [0.24, 0.18], [0.12, 0.24], [-0.2, 0.27]], 0, 0x736856, { moss: 0.6 });
  if (Q) petals(m, base, 0.25, -0.28, 0.6, 0.3, 0x8a7d68, { down: true });
  const F = 0.28, broken = { 1: 1.6, 4: 2.9, 9: 0.9, 11: 3.4 };
  let idx = 0;
  for (let i = 0; i < 6; i++) for (const z of [-3.6, 3.6]) {
    const x = -10.5 + i * 4.2, cut = broken[idx++];
    pillar(m, x, F, z, 0.9, 0.95, 0x948873, cut ? { cut } : {}); m.colCyl(x, F, z, 0.5, cut ? cut + 0.3 : 4.9, { col: "stone" });
    if (!Q) continue;
    if (cut) {   // splintered stump, its moss and the drum lying beside it
      rough(m, x, F + cut + 0.22, z, 0.56, 0.34, 0.56, 0x8a7e69, { res: 0.09, amp: 0.13, round: 0.18, flat: true, ry: idx, mat: { moss: 0.6 } });
      tuft(m, x, F + cut + 0.34, z, 0.3, 820 + idx);
      m.lathe(x + 0.9, F + 0.36, z + (z > 0 ? 1.2 : -1.2), [[0, 0], [0.3, 0.02], [0.38, 0.14], [0.3, 0.26], [0.34, 0.7], [0.4, 0.82], [0.3, 0.94], [0.28, 1.4], [0, 1.5]], 14, 0x8a7e69, { rz: Math.PI / 2, ry: idx * 1.3, moss: 0.6 });
    } else {
      frieze(m, "rosette", edges(rectPoly(1.06, 1.06, x, z)), F + 0.02, 0.26, 0x9a8c76, { res: 13 });
      creeper(m, [[x + 0.46, F, z + 0.3], [x + 0.1, F + 1.4, z + 0.44], [x - 0.4, F + 2.6, z + 0.14], [x - 0.1, F + 3.8, z - 0.4], [x + 0.35, F + 4.6, z - 0.1]], 840 + idx, { leaves: idx % 3 ? 12 : 44, size: 0.2, r: idx % 3 ? 0.02 : 0.045 });
    }
  }
  for (let i = 0; i < 2; i++) for (const z of [-3.6, 3.6]) {
    const x0 = -10.5 + i * 4.2; if (!(i === 0 || z > 0)) continue;
    m.boxb(x0 + 2.1, F + 4.7, z, 4.6, 0.55, 1.1, 0x948873, { moss: 0.5, col: "stone", ry: 0 });
    const P = rectPoly(4.6, 1.1, x0 + 2.1, z);
    mould(m, P, eaveProfile(0.26, 0.26), F + 5.2, 0x8a7d68, { cap: true, moss: 0.6 });
    if (Q) frieze(m, "scroll", edges(P, 0.01).filter((e) => e.len > 2), F + 4.76, 0.4, 0xa09480, { res: 18 });
  }
  m.boxb(-8.4, F + 5.25, 0, 1.2, 0.5, 8.4, 0x948873, { moss: 0.5 });
  if (Q) frieze(m, "elephant", edges(rectPoly(1.2, 8.4, -8.4, 0), 0.01).filter((e) => e.len > 2), F + 5.3, 0.4, 0xa09480, { res: 16 });
  // fallen drums with their broken mouldings
  const drum = (x, y, z, r, len, ry) => {
    m.colCyl(x, y, z, r, len, { rz: Math.PI / 2, ry, col: "stone" });
    const o = { rz: Math.PI / 2, ry, moss: 0.6 };
    m.cyl(x, y, z, r * 0.9, r * 0.9, len, Q ? 18 : 10, 0x8a7e69, o);
    if (Q) { const c2 = Math.cos(ry), s2 = Math.sin(ry); for (const t of [0.04, 0.2, 0.5, 0.8, 0.96]) m.cyl(x - c2 * len * t, y, z + s2 * len * t, r, r, 0.16, 18, 0x9a8c76, o); }
  };
  drum(2.5, F + 0.45, 1.0, 0.45, 4.2, 0.2); drum(8.0, F + 0.42, -1.6, 0.42, 3.4, -0.5); drum(-3.0, F + 0.4, 6.2, 0.4, 2.2, 0.9);
  m.colBox(12.6, F + 0.25, 1.6, 2.4, 0.5, 1.4, { ry: 0.5, rx: 0.1, col: "stone" });
  rough(m, 12.6, F + 0.25, 1.6, 2.4, 0.5, 1.4, 0x7a6e5e, { res: Q ? 0.2 : 0.8, amp: 0.035, round: 0.07, chip: 0.08, ry: 0.5, rx: 0.1, mat: { moss: 0.6 } });
  if (Q) { put(m, ringGeo(), { x: 12.6, y: F + 0.56, z: 1.6, ry: 0.5, rx: 0.1 }, 0x8a7d68, {}); panel(m, "kirti", -5.5, F + 0.06, 4.9, 0.3, 0.9, 0x9a8c76, { res: 32 }); }
  for (const [x, z, sz, ry, rx, rz] of HALL_RUBBLE) {
    const o = { ry, rx, rz };
    if (sz > 0.8) m.colBox(x, F + sz / 2, z, sz * 1.4, sz, sz * 1.1, Object.assign({ col: "stone" }, o));
    rough(m, x, F + sz / 2, z, sz * 1.4, sz, sz * 1.1, 0x756a5a, Object.assign({ res: Q ? 0.2 : 0.8, amp: 0.05, round: 0.09, chip: 0.09, mat: { moss: 0.65 } }, o));
  }
  if (Q) for (let k = 0; k < 60; k++) { const a = k * 2.399, x = Math.cos(a) * (6 + (k % 9)), z = Math.sin(a) * 5.6; tuft(m, x, F - 0.02, z, 0.2 + (k % 4) * 0.06, 860 + k); }
  for (const x of [-12.6, 12.6]) for (const z of [-5.2, 5.2]) { diya(env, m, x, F, z, { light: true }); }
  for (const x of [-6.3, 6.3]) { const w = m.toWorld(x, F + 3.0, 0, new THREE.Vector3()); env.lamp(w.x, w.y, w.z, { color: 0xffb347, intensity: 1.2, distance: 11, glow: 0.9, flicker: 0.4 }); m.boxb(x, F + 2.6, 0, 0.3, 0.4, 0.3, 0xffb347, EM); }
  finish(env, m, stoneMaterial(env, "granite"), { name: "colonnade" }); env.keepOut.push({ x: c.x, z: c.z, r: 13 }, { x: c.x - 9, z: c.z, r: 6 }, { x: c.x + 9, z: c.z, r: 6 });
}

// a low carved ring (medallion rim) lying flat
function ringGeo() {
  const g = Geo(), n = 32;
  for (let i = 0; i <= n; i++) { const a = i / n * TAU, c = Math.cos(a), s = Math.sin(a); for (const [r, y, nr, ny] of [[0.62, 0, 0.7, 0.7], [0.54, 0.07, 0, 1], [0.46, 0, -0.7, 0.7]]) pushV(g, c * r, y, s * r, c * nr, ny, s * nr); }
  for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { const a = i * 3 + j; pushT(g, a, a + 3, a + 4); pushT(g, a, a + 4, a + 1); }
  return g;
}

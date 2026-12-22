// Small shared helpers for the life modules (owner: life agent): math, easing, seeded rng.
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const angDiff = (to, from) => { let d = (to - from) % TAU; if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU; return d; };
export const dampAng = (cur, target, k, dt) => cur + angDiff(target, cur) * (1 - Math.exp(-k * dt));
export const turnToward = (cur, target, maxStep) => { const d = angDiff(target, cur); return Math.abs(d) <= maxStep ? target : cur + Math.sign(d) * maxStep; };
export const yawOf = (dx, dz) => Math.atan2(-dx, -dz);                 // forward = (-sin yaw, -cos yaw)
export const tri = (x) => { const f = x - Math.floor(x); return f < 0.5 ? f * 4 - 1 : 3 - f * 4; };   // triangle wave -1..1 with period 1
export const outBack = (t) => { const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
export const outQuad = (t) => 1 - (1 - t) * (1 - t);
export const hash2 = (a, b) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

export function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function makeRng(seed) {
  const f = mulberry32(seed);
  return {
    f, range: (a, b) => a + (b - a) * f(), int: (n) => (f() * n) | 0, chance: (p) => f() < p,
    pick: (arr) => arr[(f() * arr.length) | 0], sign: () => (f() < 0.5 ? -1 : 1),
    shuffle: (arr) => { for (let i = arr.length - 1; i > 0; i--) { const j = (f() * (i + 1)) | 0; const t = arr[i]; arr[i] = arr[j]; arr[j] = t; } return arr; },
  };
}
export const tick = () => new Promise((r) => setTimeout(r, 0));

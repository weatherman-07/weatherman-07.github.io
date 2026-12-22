// Chunky, toy-like stone statues: elephants, Nandi, dwarapalaka guardians, the lamp tower (deepastambha), lingam + trident, torana arches.
import * as THREE from "three";
import { Mesher, finish, TAU, lerp } from "./world-util.js";
import { C } from "./world-gopuram.js";
import { L } from "./world-layout.js";

const EM = { emit: 3.4, jit: 0, aob: 0, gao: 0, dirt: 0, vari: 0, bev: 0, wet: 0 };
const GOLD = 0xe0aa2a, IVORY = 0xe6dcc2;

export function elephant(m, gm, x, z, yaw, o = {}) {
  const y = o.y == null ? 0 : o.y, st = o.stone || 0x9b8f7a, cloth = o.cloth || C.verm, q = { moss: 0.3, wet: 0.4, bev: 0.06 };
  m.place(x, y, z, yaw); gm.place(x, y, z, yaw);
  m.boxb(0, -1.5, 0, 4.2, 2.6, 7.2, 0x5c5347, { moss: 0.5 }); m.boxb(0, 0.7, 0, 3.8, 0.55, 6.8, 0x6d6354, { moss: 0.5 });
  m.boxb(0, 1.25, 0, 3.3, 0.35, 6.2, 0x7a6e5e, { moss: 0.4 });
  const Y = 1.6;
  m.sph(0, Y + 2.5, 0.5, 1.3, 1.25, 2.1, st, q);                           // barrel body
  m.sph(0, Y + 2.9, -1.95, 1.0, 1.1, 1.0, st, q);                          // head
  for (const sd of [-1, 1]) {
    m.sph(sd * 0.45, Y + 3.7, -2.2, 0.5, 0.42, 0.45, st, q);              // forehead domes
    m.sph(sd * 1.1, Y + 3.0, -1.5, 0.16, 0.85, 0.75, 0x8a7e6a, Object.assign({ ry: sd * 0.4 }, q));   // ears
    for (let k = 0; k < 2; k++) {                                          // legs
      const lz = k ? 1.7 : -0.9;
      m.cyl(sd * 0.82, 0.9, lz, 0.46, 0.52, 1.75, 8, st, Object.assign({ col: true }, q)); m.cyl(sd * 0.82, 0.9, lz, 0.55, 0.58, 0.18, 8, 0xcfc3a1, q);
    }
    m.tube([[sd * 0.62, Y + 2.35, -2.6], [sd * 0.74, Y + 1.8, -3.25], [sd * 0.7, Y + 1.95, -3.95]], 0.14, 0.04, 6, IVORY, { moss: 0, wet: 0.5 });
    m.sph(sd * 0.5, Y + 3.0, -2.75, 0.1, 0.1, 0.1, 0x14100c, { bev: 0 }, 5, 4);   // eyes
  }
  m.tube([[0, Y + 2.7, -2.5], [0, Y + 1.7, -3.25], [0, Y + 0.7, -3.4], [0.1, Y + 0.25, -3.0], [0.45, Y + 0.75, -2.55]], 0.5, 0.13, 8, st, Object.assign({ steps: 16 }, q));
  m.tube([[0, Y + 3.2, 2.6], [0.1, Y + 2.2, 2.85], [0.05, Y + 1.1, 2.8]], 0.12, 0.05, 5, 0x7a6e5e, q);
  // caparison, fringe, forehead jewel
  m.box(0, Y + 3.62, 0.55, 2.35, 0.14, 2.9, cloth, { moss: 0, wet: 0.2, bev: 0.04 });
  for (const sd of [-1, 1]) { m.box(sd * 1.31, Y + 2.65, 0.55, 0.12, 1.6, 2.9, cloth, { moss: 0, wet: 0.2, bev: 0.04 }); m.box(sd * 1.33, Y + 1.78, 0.55, 0.14, 0.16, 2.9, C.ochre, { moss: 0, bev: 0.03 }); m.box(sd * 1.33, Y + 3.2, 0.55, 0.14, 0.12, 2.9, C.ochre, { moss: 0, bev: 0.03 }); }
  m.box(0, Y + 3.8, -1.4, 0.8, 0.12, 1.2, cloth, { moss: 0, bev: 0.04 });
  for (let k = 0; k < 9; k++) for (const sd of [-1, 1]) gm.sph(sd * 1.36, Y + 1.55, -0.7 + k * 0.33, 0.08, 0.1, 0.08, GOLD, {}, 5, 4);
  gm.sph(0, Y + 3.95, -2.75, 0.17, 0.25, 0.1, GOLD, {}, 6, 5);
  m.colBox(0, Y + 2.2, 0.4, 2.6, 2.8, 4.4, { col: "stone" }); m.colBox(0, Y + 2.7, -2.0, 1.9, 2.2, 1.9, { col: "stone" }); m.colBox(0, 0.3, 0, 4.2, 1.5, 7.2, { col: "stone" });
}

export function nandi(m, gm, x, z, yaw, o = {}) {
  const y = o.y == null ? 0 : o.y, st = 0xb0a48a, q = { moss: 0.25, wet: 0.45, bev: 0.05 };
  m.place(x, y, z, yaw); gm.place(x, y, z, yaw);
  m.boxb(0, -1.5, 0, 4.4, 2.5, 6.2, 0x5c5347, { moss: 0.5 }); m.boxb(0, 0.5, 0, 4.0, 0.5, 5.8, 0x6d6354, { moss: 0.5 }); m.boxb(0, 1.0, 0, 3.4, 0.5, 5.2, 0x7a6e5e, { moss: 0.4 });
  const P = 1.5;
  m.sph(0, P + 0.95, 0.15, 0.8, 0.72, 1.5, st, q); m.sph(0, P + 1.55, -0.45, 0.42, 0.36, 0.55, st, q);
  m.sph(0, P + 1.25, -1.05, 0.52, 0.58, 0.65, st, q); m.sph(0, P + 1.3, -1.72, 0.36, 0.43, 0.52, st, q); m.sph(0, P + 1.1, -2.18, 0.26, 0.24, 0.3, st, q);
  for (const sd of [-1, 1]) {
    m.sph(sd * 0.44, P + 1.62, -1.5, 0.22, 0.07, 0.12, st, Object.assign({ rz: sd * 0.3 }, q));
    m.tube([[sd * 0.3, P + 1.62, -1.62], [sd * 0.52, P + 1.9, -1.56], [sd * 0.4, P + 2.2, -1.7]], 0.08, 0.03, 5, IVORY, { moss: 0, wet: 0.4 });
    m.sph(sd * 0.22, P + 1.45, -2.0, 0.07, 0.07, 0.07, 0x14100c, { bev: 0 }, 5, 4);
    m.box(sd * 0.55, P + 0.28, -0.95, 0.4, 0.34, 1.0, st, q); m.sph(sd * 0.6, P + 0.42, 0.95, 0.42, 0.36, 0.58, st, q);
  }
  m.box(0, P + 1.55, 0.35, 1.3, 0.08, 1.0, C.verm, { moss: 0, bev: 0.03 });
  for (let k = 0; k < 11; k++) { const a = k / 11 * TAU; gm.sph(Math.cos(a) * 0.58, P + 1.1 + Math.sin(a) * 0.5, -1.2, 0.07, 0.07, 0.07, GOLD, {}, 5, 4); }
  m.tube([[0, P + 1.2, 1.6], [0.1, P + 0.9, 1.75], [0.05, P + 0.4, 1.7]], 0.07, 0.03, 5, 0x7a6e5e, q);
  m.colBox(0, 1.0, 0, 3.8, 2.0, 5.4, { col: "stone" }); m.colBox(0, P + 1.0, 0, 1.7, 2.0, 4.2, { col: "stone" });
}

// guardian on a plinth (faces +z, scaled by s)
export function dwarapalaka(m, gm, x, z, yaw, o = {}) {
  const y = o.y == null ? 0 : o.y, s = o.s || 1, sd0 = o.club === -1 ? -1 : 1, q = { moss: 0.25, wet: 0.4, bev: 0.05 }, st = 0x5d6670, red = C.verm;
  m.place(x, y, z, yaw); gm.place(x, y, z, yaw);
  m.boxb(0, -1.2, 0, 3.4, 2.2, 3.4, 0x5c5347, { moss: 0.5 }); m.boxb(0, 0.0, 0, 3.0, 1.1, 3.0, 0x6d6354, { moss: 0.5, col: "stone" });
  const B = 1.1;
  for (const sd of [-1, 1]) m.cyl(sd * 0.55 * s, B, 0.05, 0.3 * s, 0.36 * s, 1.7 * s, 8, st, q);
  m.cyl(0, B + 1.5 * s, 0, 0.58 * s, 1.0 * s, 1.2 * s, 10, red, { moss: 0.1, wet: 0.3 });
  gm.cyl(0, B + 2.6 * s, 0, 0.8 * s, 0.82 * s, 0.14 * s, 12, GOLD, {});
  m.sph(0, B + 3.35 * s, 0, 0.85 * s, 0.85 * s, 0.55 * s, st, q);
  gm.sph(0, B + 3.5 * s, 0.4 * s, 0.5 * s, 0.32 * s, 0.14 * s, GOLD, {}, 8, 5);
  for (const sd of [-1, 1]) {
    m.sph(sd * 1.0 * s, B + 3.45 * s, 0, 0.3 * s, 0.3 * s, 0.3 * s, st, q);
    const hold = sd === sd0;
    m.tube([[sd * 1.0 * s, B + 3.4 * s, 0], [sd * 1.35 * s, B + 2.7 * s, 0.15 * s], [sd * 1.25 * s, B + (hold ? 2.2 : 2.0) * s, 0.55 * s]], 0.22 * s, 0.17 * s, 6, st, q);
    gm.sph(sd * 1.25 * s, B + (hold ? 2.2 : 2.0) * s, 0.55 * s, 0.2 * s, 0.2 * s, 0.2 * s, GOLD, {}, 6, 4);
  }
  // club
  const cx = sd0 * 1.25 * s;
  m.cyl(cx, 0.55, 0.62 * s, 0.14 * s, 0.17 * s, 4.1 * s, 7, 0x4a4036, q); m.sph(cx, 0.55 + 4.3 * s, 0.62 * s, 0.42 * s, 0.5 * s, 0.42 * s, 0x4a4036, q, 8, 6);
  for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; m.cone(cx + Math.cos(a) * 0.38 * s, 0.55 + 4.3 * s, 0.62 * s + Math.sin(a) * 0.38 * s, 0.1 * s, 0.22 * s, 5, 0x6d6354, { rz: Math.cos(a) * -1.3, rx: Math.sin(a) * 1.3, bev: 0 }); }
  // head: eyes, moustache, crown
  m.sph(0, B + 4.25 * s, 0.05, 0.42 * s, 0.46 * s, 0.4 * s, 0x6a7580, q, 9, 6);
  for (const sd of [-1, 1]) { m.sph(sd * 0.17 * s, B + 4.35 * s, 0.34 * s, 0.1 * s, 0.1 * s, 0.07 * s, 0xefe9d6, { bev: 0 }, 6, 4); m.sph(sd * 0.17 * s, B + 4.35 * s, 0.4 * s, 0.045 * s, 0.045 * s, 0.03 * s, 0x100c08, { bev: 0 }, 4, 3); m.box(sd * 0.22 * s, B + 4.1 * s, 0.38 * s, 0.34 * s, 0.07 * s, 0.1 * s, 0x14100c, { bev: 0, rz: -sd * 0.25 }); gm.sph(sd * 0.46 * s, B + 4.1 * s, 0, 0.1 * s, 0.14 * s, 0.1 * s, GOLD, {}, 5, 4); }
  gm.lathe(0, B + 4.55 * s, 0, [[0.45 * s, 0], [0.4 * s, 0.25 * s], [0.3 * s, 0.6 * s], [0.18 * s, 0.95 * s], [0.0, 1.3 * s]], 9, 0xc99a2e, {});
  m.colBox(0, B + 2.2 * s, 0, 1.9 * s, 4.4 * s, 1.3 * s, { col: "stone" });
}

// stone lamp tower with three rings of diyas
export function deepastambha(env, m, gm, x, z, y) {
  m.place(x, y, z, 0); gm.place(x, y, z, 0);
  m.boxb(0, -1.2, 0, 3.4, 2.0, 3.4, 0x5c5347, { moss: 0.5 }); m.boxb(0, 0.4, 0, 2.8, 0.5, 2.8, 0x6d6354, { moss: 0.4, col: "stone" }); m.boxb(0, 0.9, 0, 2.2, 0.5, 2.2, 0x7a6e5e, { moss: 0.3 });
  m.boxb(0, 1.4, 0, 1.1, 4.8, 1.1, 0x8c806b, { moss: 0.3, mason: [0.9, 0.5], bev: 0.12 });
  m.colCyl(0, 0, 0, 0.9, 7.5, { col: "stone" });
  for (let t = 0; t < 3; t++) {
    const yy = 2.6 + t * 1.5, r = 0.9 - t * 0.08;
    m.cyl(0, yy, 0, r, r * 0.9, 0.16, 12, 0x6d6354, { moss: 0.2 });
    m.boxb(0, yy + 0.16, 0, 0.5, 0.6, 0.5, 0x8c806b, {});
    for (let k = 0; k < 12; k++) {
      const a = k / 12 * TAU, px = Math.cos(a) * r * 0.78, pz = Math.sin(a) * r * 0.78;
      m.cyl(px, yy + 0.16, pz, 0.09, 0.07, 0.06, 6, 0x7a4a2a, { bev: 0, moss: 0 });
      m.sph(px, yy + 0.27, pz, 0.045, 0.07, 0.045, 0xffb347, EM, 4, 3);
    }
    for (let k = 0; k < 2; k++) env.lamp(x + (k ? 0.6 : -0.6), y + yy + 0.5, z + (k ? 0.5 : -0.5), { color: 0xffa640, intensity: 0.9, distance: 8, glow: 0.8, flicker: 0.6 });
  }
  m.cone(0, 7.3, 0, 0.9, 0.6, 12, 0x6d6354, { moss: 0.2 }); gm.lathe(0, 7.85, 0, [[0, 0], [0.22, 0.05], [0.3, 0.3], [0.2, 0.55], [0.08, 0.75], [0.0, 1.2]], 8, GOLD, {});
}

// red-painted lingam on a yoni base with a trident
export function lingam(m, gm, x, z, y, s = 1) {
  m.place(x, y, z, 0); gm.place(x, y, z, 0);
  m.cyl(0, 0, 0, 0.9 * s, 1.05 * s, 0.35 * s, 10, 0x6d6354, { moss: 0.3 }); m.cyl(0, 0.35 * s, 0, 0.5 * s, 0.7 * s, 0.22 * s, 10, 0x7a6e5e, { moss: 0.2 });
  m.lathe(0, 0.57 * s, 0, [[0.28 * s, 0], [0.3 * s, 0.4 * s], [0.26 * s, 0.7 * s], [0.12 * s, 0.9 * s], [0, 0.96 * s]], 10, 0x8a2218, { moss: 0, wet: 0.7 });
  gm.cyl(0.78 * s, 0, 0.0, 0.035 * s, 0.045 * s, 2.0 * s, 6, 0xb8862a, {});
  for (const dx of [-1, 0, 1]) gm.cone(0.78 * s + dx * 0.16 * s, 2.0 * s, 0, 0.05 * s, 0.4 * s, 5, 0xc99a2e, { bev: 0 });
  gm.box(0.78 * s, 1.95 * s, 0, 0.5 * s, 0.05 * s, 0.05 * s, 0xc99a2e, { bev: 0 });
}

// Sanchi-style torana: two posts, three curling architraves, wheel. width = clear span. Faces +z.
export function torana(env, m, x, z, yaw, width = 5, y0 = null) {
  const y = y0 == null ? env.H(x, z) : y0, hw = width / 2 + 0.5, q = { moss: 0.3, wet: 0.4 };
  m.place(x, y, z, yaw);
  m.boxb(0, -1.5, 0, width + 3.2, 1.6, 2.2, 0x5c5347, { moss: 0.5 });
  for (const sd of [-1, 1]) {
    m.boxb(sd * hw, 0, 0, 1.0, 6.5, 1.0, C.stone, Object.assign({ mason: [0.9, 0.5], col: "stone" }, q));
    m.boxb(sd * hw, 0, 0, 1.4, 0.5, 1.4, 0x6d6354, q); m.boxb(sd * hw, 1.9, 0, 1.15, 0.28, 1.15, C.cream, q); m.boxb(sd * hw, 4.3, 0, 1.15, 0.28, 1.15, C.cream, q);
    m.boxb(sd * hw, 6.5, 0, 1.9, 0.7, 1.5, C.stoneL, q);
    for (const f of [-1, 1]) { m.sph(sd * (hw + 0.2 * f), 7.25, 0.62, 0.35, 0.3, 0.3, C.cream, q, 6, 4); }
  }
  const L3 = [[7.2, width + 3.4, 0.72, C.verm], [8.55, width + 2.5, 0.72, C.ochre], [9.9, width + 1.6, 0.72, C.saff]];
  for (const [yy, len, th, col] of L3) {
    m.boxb(0, yy, 0, len, th, 0.9, col, q);
    for (const sd of [-1, 1]) {
      m.box(sd * (len / 2 + 0.25), yy + th * 0.5 + 0.2, 0, 0.9, th, 0.9, col, Object.assign({ rz: sd * 0.55 }, q));
      m.cyl(sd * (len / 2 + 0.6), yy + th * 0.5 + 0.55, -0.55, 0.42, 0.42, 1.1, 10, C.cream, Object.assign({ rx: Math.PI / 2, bev: 0 }, q));
    }
  }
  for (const yy of [7.9, 9.25]) for (const dx of [-1.8, -0.6, 0.6, 1.8]) m.boxb(dx * (width / 5 + 0.3), yy, 0, 0.35, 0.65, 0.5, C.cream, q);
  m.cyl(0, 10.7, 0, 0.9, 0.9, 0.22, 14, C.cream, Object.assign({ rx: Math.PI / 2, bev: 0 }, q));
  for (let k = 0; k < 8; k++) m.box(0, 11.6, 0, 0.12, 1.75, 0.14, C.stoneL, Object.assign({ rz: k / 8 * Math.PI, bev: 0 }, q));
  m.colBox(0, 8.5, 0, width + 3.4, 3.2, 1.2, { col: "stone" });
  m.boxb(0, 7.15, 0, width, 0.12, 0.3, 0x4a3626, {});
  for (let k = 0; k < 2; k++) { const w = m.toWorld((k ? 1 : -1) * width * 0.28, 6.7, 0.1, new THREE.Vector3()); env.lamp(w.x, w.y, w.z, { color: 0xffb347, intensity: 1.0, distance: 9, glow: 0.8, flicker: 0.4 }); m.boxb((k ? 1 : -1) * width * 0.28, 6.5, 0.1, 0.22, 0.3, 0.22, 0xffb347, EM); }
  env.keepOut.push({ x: m.bx - Math.cos(yaw) * hw, z: m.bz + Math.sin(yaw) * hw, r: 1.8 }, { x: m.bx + Math.cos(yaw) * hw, z: m.bz - Math.sin(yaw) * hw, r: 1.8 });
}

export function buildStatues(env) {
  const { H, noise } = env, g = L.gopuram;
  const m = new Mesher({ ground: H, noise, seed: 201, def: { moss: 0.3, bev: 0.08 } }), gm = new Mesher({ ground: H, noise, seed: 202, def: { moss: 0, bev: 0.03, aob: 0.1, gao: 0, dirt: 0, wet: 0.1 } });
  // elephants flank the avenue, facing the approach; guardians flank the gate
  for (const sd of [-1, 1]) {
    elephant(m, gm, sd * 8.4, -20, Math.PI, { y: H(sd * 8.4, -20), cloth: sd < 0 ? C.verm : C.saff });
    env.keepOut.push({ x: sd * 8.4, z: -20, r: 4.2 });
    const dx = sd * 12.2, dz = g.z + 11.2;
    dwarapalaka(m, gm, dx, dz, 0, { y: H(dx, dz), club: sd });
    env.keepOut.push({ x: dx, z: dz, r: 2.6 });
  }
  // courtyard: Nandi facing the shikhara, lamp tower, lingam shrine
  nandi(m, gm, -17.8, -63, 0, { y: H(-17.8, -63) }); env.keepOut.push({ x: -17.8, z: -63, r: 3.6 });
  deepastambha(env, m, gm, 17.8, -63, H(17.8, -63)); env.keepOut.push({ x: 17.8, z: -63, r: 2.4 });
  finish(env, m, env.mats.struct, { name: "statues" }); finish(env, gm, env.mats.gold, { name: "statues-gold", receive: false });
  // toranas on the avenue (framing the view from the spawn) and further along the roads
  const t = new Mesher({ ground: H, noise, seed: 203, def: { moss: 0.3, bev: 0.08 } });
  torana(env, t, 0, 66, 0, 8.6);
  torana(env, t, 44, 68, 0, 6);
  torana(env, t, 58, 78.6, Math.PI / 2, 6);
  torana(env, t, -66.6, -30, 0, 5.6);
  finish(env, t, env.mats.struct, { name: "toranas" });
}

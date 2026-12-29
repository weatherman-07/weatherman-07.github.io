// The big ones (owner: life agent): the decorated temple elephant with its mahout, and a bullock cart that rolls along the main road.
// Both have real Rapier colliders (a heavy dynamic body for the elephant, a kinematic body for the cart) so the car bumps into them.
import { rig, compile } from "./life-kit.js";
import { buildHuman, humanPalette, poseHuman } from "./life-human.js";
import { buildCow, bodySync, bodyDrive, bodyOff, smoothPose, hopStep, poseCowExport as poseCow, ANIMAL_LINES } from "./life-animals.js";
import { makeAgent, senseCar, lookAtCar, applyRoot, groundUpdate } from "./life-agent.js";
import { clamp, damp, dampAng, angDiff, yawOf, TAU, lerp } from "./life-util.js";
import { GROUP, groups, ALL } from "./config.js";
import { gestureTick } from "./life-talk.js";

const BRASS = 0xd9a02a;
const set3 = (arr, j, x, y, z) => { arr[j * 3] = x; arr[j * 3 + 1] = y; arr[j * 3 + 2] = z; };

// ================================================================================================================ elephant
export function buildElephant() {
  const b = rig();
  const body = b.J("body", 0, [0, 1.78, 0]), head = b.J("head", body, [0, 0.5, -1.6]);
  const earL = b.J("earL", head, [-0.5, 0.35, 0.18]), earR = b.J("earR", head, [0.5, 0.35, 0.18]);
  const t1 = b.J("t1", head, [0, -0.15, -0.78]), t2 = b.J("t2", t1, [0, -0.38, 0]), t3 = b.J("t3", t2, [0, -0.36, 0]), t4 = b.J("t4", t3, [0, -0.34, 0]), t5 = b.J("t5", t4, [0, -0.32, 0]);
  const tail = b.J("tail", body, [0, 0.55, 1.55]), mahout = b.J("mahout", body, [0, 1.0, -0.95]), bellL = b.J("bellL", head, [-0.62, -0.25, 0.05]), bellR = b.J("bellR", head, [0.62, -0.25, 0.05]);
  const flL = b.J("flL", body, [-0.58, -0.72, -0.95]), flR = b.J("flR", body, [0.58, -0.72, -0.95]), hlL = b.J("hlL", body, [-0.58, -0.72, 0.95]), hlR = b.J("hlR", body, [0.58, -0.72, 0.95]);
  const M = (j, s, p, z, r, c, t) => b.P(j, s, "m", p, z, r, c, t), G = (j, s, p, z, r, c) => b.P(j, s, "g", p, z, r, c);
  const R90 = [Math.PI / 2, 0, 0];
  M(body, "pill", [0, 0, 0], [1.75, 3.2, 1.85], R90, "skin"); M(body, "sph", [0, 0.15, -0.9], [1.7, 1.7, 1.2], null, "skin"); M(body, "sph", [0, 0.1, 0.95], [1.6, 1.65, 1.3], null, "skin*0.96");
  for (const [j, sx] of [[flL, -1], [flR, 1], [hlL, -1], [hlR, 1]]) {
    M(j, "pill", [0, -0.56, 0], [0.7, 1.2, 0.7], null, "skin*0.96", "leg"); M(j, "cyl", [0, -1.1, -0.02], [0.78, 0.16, 0.84], null, "nail", "leg"); G(j, "tor", [0, -0.9, 0], [0.74, 0.13, 0.74], null, BRASS);
    for (let k = -1; k <= 1; k++) M(j, "sph", [k * 0.22, -1.12, -0.38], [0.15, 0.12, 0.13], null, "nail*1.05", "leg");
  }
  for (const sx of [-1, 1]) { M(body, "sph", [sx * 0.55, -0.68, -0.9], [0.8, 0.6, 1.1], null, "skin*0.94", "fold"); M(body, "sph", [sx * 0.55, -0.68, 0.95], [0.8, 0.6, 1.1], null, "skin*0.94", "fold"); }
  // head, domes, eyes, tusks
  M(head, "sph", [0, 0.0, -0.3], [1.15, 1.3, 1.25], null, "skin"); M(head, "sph", [-0.24, 0.5, -0.25], [0.68, 0.62, 0.7], null, "skin*1.03"); M(head, "sph", [0.24, 0.5, -0.25], [0.68, 0.62, 0.7], null, "skin*1.03");
  for (const sx of [-1, 1]) {
    M(head, "sph", [sx * 0.46, 0.12, -0.7], [0.15, 0.17, 0.1], null, "eyeW"); M(head, "sph", [sx * 0.47, 0.12, -0.76], [0.08, 0.1, 0.06], null, "dark");
    M(head, "cone", [sx * 0.4, -0.42, -0.95], [0.2, 1.0, 0.2], [-1.77, 0, -sx * 0.3], "tusk"); M(head, "cone", [sx * 0.55, -0.4, -1.55], [0.12, 0.42, 0.12], [-1.2, 0, -sx * 0.3], "tusk*0.96"); G(head, "tor", [sx * 0.37, -0.38, -0.72], [0.28, 0.07, 0.28], [-1.77, 0, -sx * 0.3], BRASS);
  }
  // ears (hinged at the head): big soft discs
  M(earL, "sph", [-0.12, -0.35, 0.1], [0.12, 1.3, 1.05], [0, 0.15, 0.1], "ear"); M(earR, "sph", [0.12, -0.35, 0.1], [0.12, 1.3, 1.05], [0, -0.15, -0.1], "ear");
  M(earL, "sph", [-0.17, -0.38, 0.06], [0.08, 1.0, 0.78], [0, 0.15, 0.1], "earIn"); M(earR, "sph", [0.17, -0.38, 0.06], [0.08, 1.0, 0.78], [0, -0.15, -0.1], "earIn");
  // trunk: five soft segments that taper
  const tw = [0.52, 0.47, 0.41, 0.36, 0.3];
  [t1, t2, t3, t4, t5].forEach((j, i) => M(j, "pill", [0, -0.14 - (i === 4 ? 0.0 : 0.0), 0], [tw[i], i === 4 ? 0.56 : 0.62, tw[i]], null, i % 2 ? "skin*0.97" : "skin"));
  M(t5, "sph", [0, -0.36, -0.06], [0.2, 0.14, 0.2], null, "skin*0.9"); M(t1, "box", [0, 0.1, -0.2], [0.3, 0.05, 0.05], null, "paintW"); M(t1, "box", [0, -0.06, -0.26], [0.28, 0.05, 0.05], null, "paintR");
  M(tail, "pillL", [0, -0.5, 0.0], [0.1, 1.1, 0.1], null, "skin*0.9"); M(tail, "sph", [0, -1.1, 0], [0.16, 0.3, 0.16], null, "dark");
  // finery: jhool (back cloth), forehead plate, face paint, garlands, bells, mahout seat
  M(body, "box", [0, 0.93, 0.05], [1.9, 0.1, 2.3], null, "cloth"); M(body, "box", [0, 0.96, 0.05], [1.4, 0.1, 1.8], null, "cloth2"); M(body, "box", [0, 0.99, 0.05], [0.7, 0.1, 1.2], null, "cloth");
  for (const sx of [-1, 1]) {
    M(body, "box", [sx * 0.98, 0.35, 0.05], [0.1, 1.15, 2.3], null, "cloth"); M(body, "box", [sx * 0.99, 0.55, 0.05], [0.1, 0.12, 2.3], null, "cloth2"); M(body, "box", [sx * 0.99, 0.0, 0.05], [0.1, 0.1, 2.3], null, "cloth2");
    for (let k = 0; k < 6; k++) G(body, "sph", [sx * 0.99, -0.28, -0.95 + k * 0.4], [0.16, 0.16, 0.16], null, BRASS);
  }
  M(head, "box", [0, 0.28, -0.9], [0.55, 0.07, 0.75], [-0.55, 0, 0], "cloth"); G(head, "box", [0, 0.28, -0.9], [0.4, 0.04, 0.55], [-0.55, 0, 0], BRASS); M(head, "sph", [0, 0.37, -1.0], [0.14, 0.14, 0.1], null, "gem");
  M(head, "box", [0, 0.07, -0.99], [0.36, 0.06, 0.05], null, "paintW"); M(head, "box", [0, -0.1, -1.02], [0.3, 0.06, 0.05], null, "paintR");
  for (const sx of [-1, 1]) { M(head, "box", [sx * 0.3, 0.12, -0.93], [0.06, 0.4, 0.05], [0, 0, sx * 0.25], "paintW"); M(head, "sph", [sx * 0.19, -0.2, -1.0], [0.09, 0.09, 0.07], null, "paintR"); }
  M(head, "tor", [0, -0.1, 0.45], [1.5, 0.2, 1.4], R90, "garland"); M(head, "tor", [0, -0.35, 0.0], [1.4, 0.18, 1.3], [1.2, 0, 0], "garland*0.92");
  G(bellL, "sph", [0, -0.12, 0], [0.22, 0.22, 0.22], null, BRASS); G(bellL, "cyl", [0, 0.0, 0], [0.03, 0.2, 0.03], null, BRASS); G(bellR, "sph", [0, -0.12, 0], [0.22, 0.22, 0.22], null, BRASS); G(bellR, "cyl", [0, 0.0, 0], [0.03, 0.2, 0.03], null, BRASS);
  M(body, "sph", [0, 1.0, -0.95], [0.7, 0.3, 0.7], null, "cloth2");
  return compile(b);
}
const ELE_PAL = { skin: 0x7d7a78, nail: 0xe2d6bb, ear: 0x8a8683, earIn: 0xc9a59a, eyeW: 0xefe8d8, dark: 0x16110d, tusk: 0xf1e8d0, paintW: 0xf2ecde, paintR: 0xc2271a, cloth: 0xc2271a, cloth2: 0xffd54a, gem: 0x1fa2e0, garland: 0xff9a1a };

function poseElephant(a, env, dt) {
  const P = a.pup, rot = P.rot, pos = P.pos, scl = P.scl, n = a.j, t = a.t, wk = a.wk, sw = Math.sin(a.ph), lie = 0;
  P.resetPose();
  const A = 0.38 * wk;
  rot[n.flL * 3] = sw * A; rot[n.hlR * 3] = sw * A; rot[n.flR * 3] = -sw * A; rot[n.hlL * 3] = -sw * A;
  // weight shift: now and then one foot lifts a little
  const lift = Math.max(0, Math.sin(t * 0.35 + a.t0)) ** 6 * (1 - wk);
  rot[n.flR * 3] += -lift * 0.35; rot[n.hlL * 3] += lift * 0.25; pos[n.body * 3 + 1] += Math.abs(sw) * 0.04 * wk;
  rot[n.body * 3 + 2] = Math.sin(t * 0.55 + a.t0) * 0.018 * (1 - wk) + sw * 0.03 * wk + a.wob * 0.05 * Math.sin(t * 15); rot[n.body * 3] = a.wob * 0.03 * Math.sin(t * 12);
  const tr = a.trumpet;        // 0..1 trunk raised, head up
  rot[n.head * 3] = -0.1 * tr + 0.05 * Math.sin(t * 0.7 + a.t0) + 0.06 * Math.sin(a.ph * 2) * wk; rot[n.head * 3 + 1] = a.look * 0.6;
  // trunk: lazy sway; trumpet curls it up
  const s1 = Math.sin(t * 0.9 + a.t0), s2 = Math.sin(t * 1.3 + a.t0 + 1), sw2 = a.swing;
  rot[n.t1 * 3] = lerp(0.05 + s1 * 0.1 - sw2 * 0.35, -0.9, tr); rot[n.t2 * 3] = lerp(-0.12 + s2 * 0.1, -0.7, tr); rot[n.t3 * 3] = lerp(-0.14 + s1 * 0.12, -0.55, tr); rot[n.t4 * 3] = lerp(-0.2 + s2 * 0.12, -0.5, tr); rot[n.t5 * 3] = lerp(-0.3 + s1 * 0.15, -0.6, tr);
  rot[n.t1 * 3 + 1] = Math.sin(t * 0.6 + a.t0) * 0.15 + sw2 * Math.sin(t * 2.2) * 0.5; rot[n.t3 * 3 + 1] = sw2 * Math.sin(t * 2.2 + 1) * 0.5; rot[n.t1 * 3 + 2] = Math.sin(t * 0.8) * 0.1;
  // ears: slow flaps, wide open when excited
  const fl = Math.sin(t * (1.2 + 2.5 * a.exc) + a.t0) * (0.14 + 0.25 * a.exc) + 0.1 + 0.5 * tr;
  rot[n.earL * 3 + 1] = fl; rot[n.earR * 3 + 1] = -fl;
  rot[n.tail * 3] = 0.1 + Math.sin(t * 0.8) * 0.12; rot[n.tail * 3 + 2] = Math.sin(t * 1.5 + a.t0) * 0.35;
  rot[n.bellL * 3 + 2] = Math.sin(a.ph + 1) * 0.3 * wk + Math.sin(t * 15) * 0.2 * tr + Math.sin(t * 1.1) * 0.05; rot[n.bellR * 3 + 2] = Math.sin(a.ph) * 0.3 * wk - Math.sin(t * 14) * 0.2 * tr;
  smoothPose(a, dt, 10);
}
function thinkElephant(a, env, dt) {
  const def = a.def, car = env.car;
  a.t += dt; a.talk -= dt; a.wob = Math.max(0, a.wob - dt * 0.7); a.greetCool -= dt; a.shove = Math.max(0, a.shove - dt);
  senseCar(a, env); bodySync(a, env, dt);
  lookAtCar(a, env, dt, 26, 0.9);
  const near = a.dCar < 16;
  a.exc = damp(a.exc, near && car.sp > 2 ? 1 : 0, 2.5, dt);
  if (a.shoveNew) { a.shoveNew = false; a.wob = 1; a.trumpetT = 1.8; env.sound("elephant", a, true); env.sayKey(a, "hit", "shout", true); }
  if (a.honkR > 0) { a.honkR -= dt; if (a.dCar < 28 && a.trumpetT <= 0 && a.greetCool < 0) { a.trumpetT = 2.0; a.greetCool = 8; env.sound("elephant", a, true); env.sayKey(a, "honk", "shout"); } }
  // greet a slow, close car with a trumpet
  if (a.dCar < 13 && car.sp < 7 && a.greetCool <= 0 && a.trumpetT <= 0) { a.trumpetT = 2.2; a.greetCool = 24 + env.rng.f() * 14; env.sound("elephant", a); env.sayKey(a, env.rng.chance(0.3) ? "joke" : "wave", env.rng.chance(0.3) ? "joke" : "say"); }
  a.trumpetT -= dt; a.trumpet = damp(a.trumpet, a.trumpetT > 0 ? 1 : 0, 4, dt);
  a.swingT -= dt; if (a.swingT < -14) a.swingT = 3 + env.rng.f() * 2; a.swing = damp(a.swing, a.swingT > 0 ? 1 : 0, 3, dt);
  if (a.state === "walk") { /* reserved for a stroll */ }
  a.sp = a.sp || 0; a.wk = damp(a.wk, clamp(a.sp / 0.8, 0, 1), 5, dt); a.ph += a.sp * dt * 2.4;
  a.hx = a.x; a.hz = a.z;
  // mahout: waves at a nearby car
  const m = a.mahout; m.t += dt; m.waving = damp(m.waving, a.dCar < 22 && car.sp < 9 ? 1 : 0, 5, dt); m.state = m.waving > 0.2 ? "watch" : "idle"; m.wave = true; m.look = a.look * 0.8; m.sp = 0;
  if (m.convo && m.convo.active) { gestureTick(m, dt); m.state = "chat"; m.look = clamp(angDiff(yawOf(car.x - a.x, car.z - a.z), a.yaw), -1.5, 1.5); }
}
function renderElephant(a, env, dt) {
  poseElephant(a, env, dt); applyRoot(a); a.pup.write();
  const m = a.mahout, J = a.pup.J, j = a.j.mahout * 16, r = m.pup.root;
  r.x = J[j + 12]; r.y = J[j + 13]; r.z = J[j + 14]; r.yaw = a.yaw + Math.sin(a.t * 0.55 + a.t0) * 0.02; r.s = 1.0; r.pitch = a.pup.root.pitch; r.roll = Math.sin(a.t * 0.55 + a.t0) * 0.03;
  poseHuman(m, env, dt); m.pup.write();
}

// ================================================================================================================ bullock cart
export function buildCart() {
  const b = rig();
  const M = (j, s, p, z, r, c) => b.P(j, s, "m", p, z, r, c), G = (j, s, p, z, r, c) => b.P(j, s, "g", p, z, r, c), E = (j, s, p, z, r, c, t) => b.P(j, s, "e", p, z, r, c, t);
  const wL = b.J("wheelL", 0, [-0.72, 0.52, 0.15]), wR = b.J("wheelR", 0, [0.72, 0.52, 0.15]), lantern = b.J("lantern", 0, [0, 1.15, 1.22]);
  M(0, "box", [0, 0.8, 0.1], [1.3, 0.1, 2.0], null, "wood"); M(0, "box", [0, 0.86, 0.1], [1.2, 0.04, 1.9], null, "woodLight");
  for (const sx of [-1, 1]) { M(0, "box", [sx * 0.64, 1.0, 0.1], [0.07, 0.34, 2.0], null, "wood"); M(0, "cyl", [sx * 0.62, 1.3, -0.7], [0.06, 0.9, 0.06], null, "wood"); M(0, "cyl", [sx * 0.62, 1.3, 0.85], [0.06, 0.9, 0.06], null, "wood"); }
  M(0, "box", [0, 1.0, 1.1], [1.3, 0.34, 0.07], null, "wood");
  M(0, "hemi", [0, 1.3, 0.1], [1.45, 0.85, 1.9], null, "straw"); M(0, "tor", [0, 1.28, 0.1], [1.45, 0.08, 1.9], null, "strawDark");
  M(0, "pillL", [0, 0.88, -1.9], [0.1, 2.9, 0.1], [Math.PI / 2, 0, 0], "wood"); M(0, "box", [0, 0.9, -0.88], [1.25, 0.07, 0.5], null, "woodLight");
  M(0, "cyl", [0, 1.42, -3.25], [0.1, 1.9, 0.1], [0, 0, Math.PI / 2], "wood");
  for (const w of [wL, wR]) {
    M(w, "tor", [0, 0, 0], [1.04, 0.11, 1.04], [0, 0, Math.PI / 2], "wheel"); M(w, "cyl", [0, 0, 0], [0.2, 0.18, 0.2], [0, 0, Math.PI / 2], "wood");
    for (let k = 0; k < 3; k++) M(w, "box", [0, 0, 0], [0.06, 0.96, 0.06], [k * 1.047, 0, 0], "wood");
  }
  M(lantern, "cyl", [0, 0.2, 0], [0.01, 0.4, 0.01], null, "wood"); G(lantern, "cyl", [0, -0.06, 0], [0.18, 0.04, 0.18], null, BRASS); E(lantern, "sph", [0, 0.06, 0], [0.18, 0.22, 0.18], null, "lamp*3.4"); G(lantern, "cone", [0, 0.2, 0], [0.22, 0.1, 0.22], null, BRASS);
  // sacks / pots on the bed
  M(0, "sph", [-0.3, 1.0, 0.7], [0.5, 0.4, 0.5], null, "sack"); M(0, "sph", [0.25, 0.98, 0.55], [0.42, 0.36, 0.45], null, "sack*0.9"); M(0, "sph", [0.0, 1.03, 0.95], [0.4, 0.38, 0.4], null, "clay");
  return compile(b);
}
const CART_PAL = { wood: 0x5a3a20, woodLight: 0x8a6238, straw: 0xc9a65a, strawDark: 0x8a6a30, wheel: 0x3a2516, lamp: 0xffcf80, sack: 0xcdb98f, clay: 0xb5532a };
const OX_PAL = { coat: 0x7a5232, patch: 0x5a3a22, muzzle: 0x2a2018, hoof: 0x1a1410, dark: 0x1a1410, horn: 0xe9dfc2, garland: 0xff9a1a, decor: 0xc2271a, decor2: 0xffd54a };

function pseudoHuman(env, spec, pal, opts) {
  const pup = env.kit.spawn(spec, pal), rng = env.rng;
  return Object.assign({ pup, sm: new Float32Array(spec.restRot), t: rng.f() * 10, t0: rng.f() * 10, wk: 0, ph: 0, hold: opts.hold || "none", kid: false, seated: true, crouch: 0, work: 1, waving: 0, wave: true, state: "idle", look: 0, bike: false, stars: false, def: {}, kickT: 0, bump: null, pourAmt: 0, sp: 0 }, opts);
}

function thinkCart(a, env, dt) {
  const car = env.car, nav = env.nav, run = a.run;
  a.t += dt; hopStep(a, dt);
  if (a.kin && !a.kinOn) { a.kin.setEnabled(true); a.kinOn = true; }
  // brake for the car ahead / near
  const dx = car.x - a.x, dz = car.z - a.z, fx = -Math.sin(a.yaw), fz = -Math.cos(a.yaw), ahead = dx * fx + dz * fz, side = Math.abs(-dx * fz + dz * fx), dist = Math.hypot(dx, dz);
  let want = a.speed;
  if (car.foot ? (ahead > -1 && ahead < 4.5 && side < 1.8) || dist < 2.6 : (ahead > -1 && ahead < 9 && side < 3.5) || dist < 4.5) want = 0;
  const talking = !!(a.driver.convo && a.driver.convo.active);
  if (talking) want = 0;
  if (a.turning > 0 && !talking) want = 0.5;
  a.sp = damp(a.sp, want, 2.5, dt);
  if (run) {
    if (a.turning > 0) { if (!talking) a.turning -= dt; a.yaw = dampAng(a.yaw, a.turnTo, 1.2, dt); if (a.turning <= 0) { a.dir = -a.dir; a.latOff = -a.latOff; } }
    else {
      a.s += a.dir * a.sp * dt;
      if (a.s > run.len - 6 || a.s < 6) { a.turning = 4.5; a.turnTo = a.yaw + Math.PI; a.s = clamp(a.s, 5.9, run.len - 5.9); }
      nav.sampleRun(run, a.s, _s); const nx = -_s.tz, nz = _s.tx;
      a.x = _s.x + nx * a.latOff; a.z = _s.z + nz * a.latOff; a.yaw = dampAng(a.yaw, yawOf(_s.tx * a.dir, _s.tz * a.dir), 2.5, dt);
    }
  }
  a.gt -= dt; if (a.gt <= 0) { a.gt = 0.15; a.gy = nav.ground(a.x, a.z, a.y); } a.y += (a.gy - a.y) * Math.min(1, dt * 8);
  const wd = a.sp * dt / 0.52; a.wheel -= wd; a.ph += a.sp * dt * 3.2;
  // horns / bell: the oxen look at a slow car, the driver waves
  senseCar(a, env); const dr = a.driver; dr.t += dt; dr.waving = damp(dr.waving, a.dCar < 14 && car.sp < 8 ? 1 : 0, 5, dt); dr.state = dr.waving > 0.2 ? "watch" : "idle"; dr.look = 0;
  if (talking) { gestureTick(dr, dt); dr.state = "chat"; dr.look = clamp(angDiff(yawOf(dx, dz), a.yaw), -1.5, 1.5); }
  if (a.dCar < 12 && car.sp < 8 && a.waveT <= 0) { a.waveT = 14 + env.rng.f() * 8; env.sayKey(a, "wave", "say"); }
  a.waveT -= dt; a.talk -= dt; if (a.talk <= 0) { a.talk = 24 + env.rng.f() * 20; if (a.dCar < 30) { env.sound("cow", a); } }
  // kinematic bodies follow
  if (a.kin) { const q = { x: 0, y: Math.sin(a.yaw / 2), z: 0, w: Math.cos(a.yaw / 2) }; a.kin.setNextKinematicTranslation({ x: a.x, y: a.y + 0.62, z: a.z }); a.kin.setNextKinematicRotation(q); }
  a.hx = a.x; a.hz = a.z; a.wk = clamp(a.sp / 1.3, 0, 1);
}
const _s = { x: 0, z: 0, tx: 0, tz: 0, seg: 0 };
function renderCart(a, env, dt) {
  const P = a.pup, n = P.spec.names, r = P.root;
  P.resetPose(); P.rot[n.wheelL * 3] = a.wheel; P.rot[n.wheelR * 3] = a.wheel; P.rot[n.lantern * 3 + 2] = Math.sin(a.t * 2.2) * 0.12 * (0.3 + a.wk); P.rot[n.lantern * 3] = Math.sin(a.t * 1.7) * 0.1 * (0.3 + a.wk);
  r.x = a.x; r.y = a.y + Math.abs(Math.sin(a.ph)) * 0.015 * a.wk; r.z = a.z; r.yaw = a.yaw; r.s = 1; P.write();
  const c = Math.cos(a.yaw), s = Math.sin(a.yaw);
  const place = (lx, lz) => ({ x: a.x + lx * c + lz * s, z: a.z - lx * s + lz * c });
  // oxen walk in front, side by side
  a.oxen.forEach((ox, i) => {
    const pos = place((i ? 1 : -1) * 0.58, -3.55); ox.x = pos.x; ox.z = pos.z; ox.yaw = a.yaw; ox.y = a.y; ox.t += dt; ox.sp = a.sp; ox.wk = a.wk; ox.ph = a.ph + i * 0.3; ox.look = 0; ox.graze = 0; ox.chew = a.sp < 0.05; ox.alert = 0;
    ox.pitch = 0; ox.hop = 0; ox.bump = null; ox.flick = Math.max(0, ox.flick - dt); if (env.rng.f() < dt * 0.1) ox.flick = 1;
    poseCow(ox, env, dt); applyRoot(ox); ox.pup.write();
  });
  const d = a.driver, dp = place(0.0, -0.88); const dr = d.pup.root; dr.x = dp.x; dr.y = a.y + 0.9 + Math.abs(Math.sin(a.ph)) * 0.015 * a.wk; dr.z = dp.z; dr.yaw = a.yaw; dr.s = 1.1; dr.pitch = 0; dr.roll = 0;
  poseHuman(d, env, dt); d.pup.write();
}

// ================================================================================================================ spawning
export function spawnBig(env) {
  const { nav, rng, kit } = env, out = [], R = env.RAPIER;
  const used = env.used || (env.used = []);
  // ---- the temple elephant, near "Elephant Avenue", a few metres off the road
  const zone = nav.zone(/elephant|avenue/i) || nav.zone(/gopuram|gate/i);
  const sp = nav.spot({ cx: zone ? zone.x : 0, cz: zone ? zone.z : -10, minR: 8, maxR: 20, roadMin: 3.2, roadMax: 10, pad: 3.8, tries: 300, avoid: used, avoidR: 8, ok: (x, z) => nav.freeOf(x, z, 2.7) });
  if (sp) {
    const spec = buildElephant();
    const pup = kit.spawn(spec, ELE_PAL);
    const road = nav.roadDist(sp.x, sp.z);
    // face the road
    let ry = 0, bd = 1e9; for (let r = 0; r < nav.nWorldRuns; r++) { const run = nav.runs[r]; for (let i = 0; i < run.n; i += 2) { const d = (run.x[i] - sp.x) ** 2 + (run.z[i] - sp.z) ** 2; if (d < bd) { bd = d; ry = yawOf(run.x[i] - sp.x, run.z[i] - sp.z); } } }
    const DEF = { kind: "elephant", generic: false, lines: ANIMAL_LINES.elephant, speed: 0.8, headY: 3.9, radius: 1.5, pivot: 1.2, think: thinkElephant, render: renderElephant, phys: "elephant", maxSp: 2.5 };
    const a = makeAgent(env, DEF, pup, sp.x, sp.z, ry, 1.12);
    const mpal = humanPalette(rng, { outfit: "kurta", bottom: 0xf1ecdc, cloth: 0xefe9d6 }); mpal.turban = 0xc2271a; mpal.top = 0xffa534;
    const mah = pseudoHuman(env, buildHuman({ seated: true, outfit: "kurta", hair: "short", stache: true, hat: "turban", hold: "none" }), mpal, {});
    Object.assign(a, { j: spec.names, sm: new Float32Array(spec.restRot), t0: rng.f() * 20, lieAmt: 0, wob: 0, shove: 0, trumpet: 0, trumpetT: 0, exc: 0, swing: 0, swingT: 4, greetCool: 6, honkR: 0, mahout: mah, stars: false, spd: 1 });
    a.think = DEF.think; a.render = DEF.render; a.onEvent = (ag, e, name) => { if (name === "honk" && ag.dCar < 32) ag.honkR = 1.2; else if (name === "wave" && ag.dCar < 24) { ag.trumpetT = 1.8; e.sound("elephant", ag, true); } else if (name === "showStart" && e.arena && Math.hypot(ag.x - e.arena.x, ag.z - e.arena.z) < 220) { ag.trumpetT = 2.4; e.sound("elephant", ag, true); } else if (name === "burst" && ag.dCar < 80 && e.rng.chance(0.06)) { ag.trumpetT = 1.4; e.sound("elephant", ag); } }; a.onHide = bodyOff; a.extra = [mah.pup]; a.hy = 1.2;
    const bdesc = R.RigidBodyDesc.dynamic().setTranslation(a.x, a.y + 1.25 + 0.05, a.z).lockRotations().setLinearDamping(4.5).setCanSleep(true);
    const cdesc = R.ColliderDesc.cuboid(0.95, 1.2, 1.75).setDensity(120).setFriction(0.5).setRestitution(0.03);
    const rb = env.addBody(bdesc, cdesc, "elephant"); a.body = rb.body; a.collider = rb.collider; a.hy = 1.2; a.bodyOn = true; a.mass = rb.body.mass(); a.lastYaw = 1e9; a.safeX = a.x; a.safeZ = a.z; a.safeT = 0;
    // head collider (the trunk + head stick out in front)
    try { const w = env.ctx.physics.world, hc = w.createCollider(R.ColliderDesc.ball(0.7).setTranslation(0, 0.3, -2.0).setDensity(1).setCollisionGroups(groups(GROUP.PROP, ALL)), a.body); env.ctx.physics.tag(hc, "elephant"); } catch (e) { /* optional */ }
    a.y0 = a.y; env.add(a); out.push(a); used.push({ x: sp.x, z: sp.z }); used.push({ x: sp.x, z: sp.z });
  }
  // ---- the bullock cart on the longest wide road
  const runs = nav.runs.filter((r) => r.kind !== "loop" && r.width >= 6 && r.len > 70).sort((p, q) => q.len - p.len);
  if (runs.length) {
    const run = runs[0], spec = buildCart(), pup = kit.spawn(spec, CART_PAL), s0 = run.len * (0.25 + rng.f() * 0.5);
    nav.sampleRun(run, s0, _s);
    const DEF = { kind: "cart", generic: false, lines: { wave: ["Chalo, chalo!", "Namaste!", "Careful, beta!"], hit: ["Oye!"] }, headY: 2.4, radius: 1.6, think: thinkCart, render: renderCart };
    const a = makeAgent(env, DEF, pup, _s.x, _s.z, yawOf(_s.tx, _s.tz), 1);
    Object.assign(a, { run, s: s0, dir: 1, latOff: 1.4, speed: 1.35, wheel: 0, turning: 0, turnTo: 0, sp: 0, waveT: 4, talk: 8, hy: 0.6 });
    const oxSpec = buildCow({ ox: true, garland: true, decor: true });
    a.oxen = [0, 1].map((i) => { const ox = makeAgent(env, { kind: "ox", generic: false, lines: {}, headY: 1.6, radius: 0.8 }, kit.spawn(oxSpec, Object.assign({}, OX_PAL, i ? { coat: 0x6a4730 } : {})), a.x, a.z, a.yaw, 1.0); Object.assign(ox, { j: oxSpec.names, sm: new Float32Array(oxSpec.restRot), t0: rng.f() * 20, lieAmt: 0, lieFlag: false, graze: 0, chew: false, flick: 0, wob: 0, mouth: 0, alert: 0, lookTilt: 0, stars: false }); return ox; });
    const dpal = humanPalette(rng, { outfit: "dhoti", cloth: 0xe0407a }); dpal.turban = 0xff8a1f;
    a.driver = pseudoHuman(env, buildHuman({ seated: true, outfit: "dhoti", hair: "short", stache: true, hat: "turban", hold: "staff" }), dpal, { hold: "staff" });
    a.extra = [a.oxen[0].pup, a.oxen[1].pup, a.driver.pup];
    a.think = DEF.think; a.render = DEF.render; a.onEvent = null; a.onHide = (ag) => { if (ag.kin && ag.kinOn) { ag.kin.setEnabled(false); ag.kinOn = false; } }; a.gt = 0; a.kinOn = true;
    try {
      const bd = R.RigidBodyDesc.kinematicPositionBased().setTranslation(a.x, a.y + 0.62, a.z);
      const r = env.addBody(bd, R.ColliderDesc.cuboid(0.7, 0.62, 1.05).setTranslation(0, 0, 0.1), "cart"); a.kin = r.body;
      const w = env.ctx.physics.world;
      for (const sx of [-1, 1]) { const c = w.createCollider(R.ColliderDesc.cuboid(0.4, 0.55, 0.85).setTranslation(sx * 0.58, 0.0, -3.55).setCollisionGroups(groups(GROUP.PROP, ALL)), a.kin); env.ctx.physics.tag(c, "cow"); }
    } catch (e) { console.error("[life] cart body", e); }
    env.add(a); out.push(a);
  }
  return out;
}
export { poseElephant };

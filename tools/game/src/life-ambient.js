// Ambient fauna (owner: life agent): birds that burst away from the car, egrets at the ponds, frogs that croak and dive, koi that
// follow a slow car along the bank, butterflies, and bats circling the towers until dawn. Small rigs from the shared kit; all of
// them go through the same agent loop (distance LOD, hidden when far).
import { rig, compile } from "./life-kit.js";
import { makeAgent, senseCar, applyRoot, wanderStep, pickTarget, groundUpdate } from "./life-agent.js";
import { clamp, damp, dampAng, angDiff, yawOf, TAU, lerp, sstep } from "./life-util.js";
import { smoothPose, hopStep } from "./life-animals.js";

const specs = {}; const spec = (k, f) => specs[k] || (specs[k] = f());
const DEFS = {};
const mk = (env, key, def, spec_, pal, x, z, yaw, scale) => {
  const pup = env.kit.spawn(spec_, pal), a = makeAgent(env, def, pup, x, z, yaw, scale);
  Object.assign(a, { j: spec_.names, sm: new Float32Array(spec_.restRot), t0: env.rng.f() * 20, honkR: 0, lightR: 0, hasTarget: false, spd: 0.85 + env.rng.f() * 0.3 });
  a.think = def.think; a.render = def.render; a.onEvent = def.onEvent || null; env.add(a); return a;
};
const evBird = (a, env, name) => { if (name === "honk" && a.dCar < 28) a.honkR = 1.0; else if (name === "lightning" && a.dCar < 60 && env.rng.chance(0.7)) a.lightR = 1.0; else if (name === "showStart" && env.rng.chance(0.8)) a.lightR = 1.0; else if (name === "burst" && a.dCar < 90 && env.rng.chance(0.08)) a.lightR = 0.8; };

// ============================================================================================================== BIRDS
export function buildBird() {
  const b = rig();
  const body = b.J("body", 0, [0, 0.14, 0]), head = b.J("head", body, [0, 0.07, -0.1]), wingL = b.J("wingL", body, [-0.07, 0.03, -0.01]), wingR = b.J("wingR", body, [0.07, 0.03, -0.01]), tail = b.J("tail", body, [0, 0.0, 0.1]);
  const M = (j, s, p, z, r, c) => b.P(j, s, "m", p, z, r, c);
  M(body, "sph", [0, 0, 0], [0.15, 0.15, 0.27], null, "coat"); M(body, "sph", [0, -0.03, -0.03], [0.13, 0.1, 0.2], null, "belly");
  M(head, "sph", [0, 0.02, -0.02], [0.115, 0.115, 0.12], null, "head"); M(head, "cone", [0, 0.0, -0.09], [0.045, 0.075, 0.04], [-Math.PI / 2, 0, 0], "beak");
  for (const sx of [-1, 1]) { M(head, "sph", [sx * 0.045, 0.04, -0.06], [0.022, 0.024, 0.02], null, "dark"); M(body, "cyl", [sx * 0.03, -0.11, 0.0], [0.012, 0.09, 0.012], null, "leg"); }
  M(wingL, "sph", [-0.12, 0, 0.0], [0.26, 0.02, 0.17], null, "wing"); M(wingR, "sph", [0.12, 0, 0.0], [0.26, 0.02, 0.17], null, "wing"); M(tail, "box", [0, 0, 0.08], [0.08, 0.016, 0.19], null, "tail");
  return compile(b);
}
const BIRD_PAL = [
  { coat: 0x24242c, belly: 0x2c2c34, head: 0x1d1d24, beak: 0x6a6a60, dark: 0xe8e0c8, leg: 0x3a3a3a, wing: 0x1b1b22, tail: 0x1b1b22 },          // crow
  { coat: 0xd6d3cc, belly: 0xece9e0, head: 0xc9c6bf, beak: 0xd9a0a0, dark: 0x1a1410, leg: 0xc87a7a, wing: 0xb4b1ab, tail: 0xc4c1ba },             // dove
  { coat: 0x2fb04a, belly: 0x7acb62, head: 0x2fb04a, beak: 0xe0402a, dark: 0x111111, leg: 0x8a7a60, wing: 0x1f8f3a, tail: 0x1f8f3a },             // parakeet
  { coat: 0x6a4a2a, belly: 0x8a6a40, head: 0x2a2018, beak: 0xe8b030, dark: 0xf0f0f0, leg: 0xe8b030, wing: 0x5a3c20, tail: 0x4a3018 },             // myna
];
function poseBird(a, env, dt) {
  const P = a.pup, rot = P.rot, pos = P.pos, n = a.j, t = a.t, fl = a.fly;
  P.resetPose();
  const fw = Math.sin(t * 24 + a.t0) * 0.95 * fl * (a.glide > 0.5 ? 0.15 : 1) + (1 - fl) * (a.flutter > 0 ? Math.sin(t * 40) * 0.5 : 0);
  rot[n.wingR * 3 + 2] = fw + (1 - fl) * -0.5 + (a.glide > 0.5 ? 0.3 : 0); rot[n.wingL * 3 + 2] = -fw + (1 - fl) * 0.5 - (a.glide > 0.5 ? 0.3 : 0);
  rot[n.body * 3] = -fl * 0.25 + a.peck * 0.5; rot[n.head * 3] = a.peck * 0.7 - fl * 0.1; rot[n.head * 3 + 1] = a.look * 0.9 + Math.sin(t * 1.3 + a.t0) * 0.15 * (1 - fl); rot[n.tail * 3] = 0.2 + fl * 0.2;
  pos[n.body * 3 + 1] += Math.abs(Math.sin(a.ph)) * 0.02 * a.wk;
  smoothPose(a, dt, 18);
}
function chooseFlightTarget(a, env, minD, maxD, awayFromCar) {
  const nav = env.nav, car = env.car; let best = null, bs = -1e9;
  for (let k = 0; k < 14; k++) {
    let x, y, z;
    if (a.ground || nav.perches.length < 6 || env.rng.chance(0.25)) { const sp = nav.spot({ cx: a.x, cz: a.z, minR: minD, maxR: maxD, pad: 0.5, tries: 3 }); if (!sp) continue; x = sp.x; z = sp.z; y = sp.y; }
    else { const p = nav.perches[(env.rng.f() * nav.perches.length) | 0]; const d = Math.hypot(p.x - a.x, p.z - a.z); if (d < minD || d > maxD || p.h > 14) continue; x = p.x; y = p.y; z = p.z; }
    let sc = env.rng.f(); if (awayFromCar) sc += Math.hypot(x - car.x, z - car.z) * 0.08; if (sc > bs) { bs = sc; best = { x, y, z }; }
  }
  return best;
}
function takeOff(a, env, awayFromCar) {
  const tg = chooseFlightTarget(a, env, 14, 46, awayFromCar); if (!tg) return false;
  const f = a.f || (a.f = {}); f.sx = a.x; f.sy = a.y; f.sz = a.z; f.tx = tg.x; f.ty = tg.y; f.tz = tg.z; const d = Math.hypot(tg.x - a.x, tg.z - a.z);
  f.u = 0; f.dur = Math.max(1.6, d / 7.5); f.apex = 4 + d * 0.12 + env.rng.f() * 3; a.state = "fly"; a.cool = 4 + env.rng.f() * 4; a.glide = 0;
  env.sound("bird", a); return true;
}
function thinkBird(a, env, dt) {
  const car = env.car, def = a.def;
  a.t += dt; a.cool = Math.max(0, a.cool - dt); a.talk -= dt; a.peck = damp(a.peck, a.pecking ? 1 : 0, 10, dt); a.flutter = Math.max(0, a.flutter - dt); senseCar(a, env);
  if (a.honkR > 0) a.honkR -= dt; if (a.lightR > 0) a.lightR -= dt;
  const scare = (a.dCar < 13 && car.sp > 3) || (a.honkR > 0) || a.lightR > 0 || a.threat;
  if (a.state === "fly") {
    const f = a.f; f.u += dt / f.dur; const u = clamp(f.u, 0, 1), e = u * u * (3 - 2 * u);
    const px = a.x, pz = a.z;
    a.x = lerp(f.sx, f.tx, e); a.z = lerp(f.sz, f.tz, e); a.y = lerp(f.sy, f.ty, e) + Math.sin(u * Math.PI) * f.apex + Math.sin(a.t * 3 + a.t0) * 0.25;
    const dx = a.x - px, dz = a.z - pz; if (dx * dx + dz * dz > 1e-6) a.yaw = dampAng(a.yaw, yawOf(dx, dz), 10, dt);
    a.fly = damp(a.fly, 1, 12, dt); a.glide = u > 0.78 || u < 0.08 ? 0 : (Math.sin(a.t * 0.8 + a.t0) > 0.6 ? 1 : 0); a.pitch = -0.3 * Math.cos(u * Math.PI);
    if (f.u >= 1) { a.state = "perch"; a.x = f.tx; a.z = f.tz; a.y = f.ty; a.fly = 0; a.pitch = 0; a.flutter = 0.5; a.st = 4 + env.rng.f() * 8; a.glide = 0; }
  } else {
    a.fly = damp(a.fly, 0, 14, dt); a.pitch = 0; a.st -= dt;
    if (a.ground) {                                           // pecking and hopping around
      if (a.st <= 0) { a.pecking = env.rng.chance(0.6); a.st = 0.5 + env.rng.f() * 2; if (!a.pecking && env.rng.chance(0.5)) { a.hasTarget = pickTarget(a, env, 0.6, 2.2, { x: a.x0, z: a.z0 }); } }
      if (a.hasTarget) { const r = wanderStep(a, env, dt, 1.0, 8); a.sp = damp(a.sp, 1.0, 6, dt); if (r) { a.hasTarget = false; a.sp = 0; } } else a.sp = damp(a.sp, 0, 8, dt);
      groundUpdate(a, env, dt, a.sp > 0.1); a.wk = clamp(a.sp, 0, 1); a.ph += a.sp * dt * 14;
    } else { if (a.st <= 0) { a.st = 2 + env.rng.f() * 6; a.look = (env.rng.f() - 0.5) * 2; if (env.rng.chance(0.2)) a.yaw += (env.rng.f() - 0.5) * 2; } a.look = damp(a.look, a.look, 1, dt); a.pecking = false; a.wk = 0; }
    if (scare && a.cool <= 0) { if (takeOff(a, env, true) && env.rng.chance(0.6)) env.sound("bird", a); }
    else if (env.day > 0.35 && a.cool <= 0 && env.rng.f() < dt * (0.012 + 0.03 * (env.phase === "dawn" || env.phase === "morning" ? 1 : 0))) takeOff(a, env, false);       // the dawn chorus: restless birds
    if (a.talk <= 0) { a.talk = 9 + env.rng.f() * 14; if (a.dCar < 34 && env.day > 0.15 && env.rain < 0.7) env.sound("bird", a); }
  }
}
function renderBird(a, env, dt) { poseBird(a, env, dt); applyRoot(a); a.pup.write(); }
DEFS.bird = { kind: "bird", generic: false, lines: {}, headY: 0.3, radius: 0.15, think: thinkBird, render: renderBird, onEvent: evBird };

// ============================================================================================================== EGRETS
export function buildEgret() {
  const b = rig();
  const body = b.J("body", 0, [0, 0.66, 0]), n1 = b.J("n1", body, [0, 0.1, -0.22]), n2 = b.J("n2", n1, [0, 0.2, 0]), n3 = b.J("n3", n2, [0, 0.2, 0]), head = b.J("head", n3, [0, 0.14, 0]);
  const wingL = b.J("wingL", body, [-0.1, 0.06, -0.05]), wingR = b.J("wingR", body, [0.1, 0.06, -0.05]), legL = b.J("legL", body, [-0.05, -0.1, 0.02]), legR = b.J("legR", body, [0.05, -0.1, 0.02]);
  const M = (j, s, p, z, r, c) => b.P(j, s, "m", p, z, r, c);
  M(body, "sph", [0, 0, 0], [0.22, 0.24, 0.48], [0.25, 0, 0], "white"); M(body, "sph", [0, 0.02, 0.24], [0.16, 0.12, 0.26], [0.3, 0, 0], "white*0.96");
  M(n1, "pill", [0, 0.07, 0.0], [0.07, 0.24, 0.07], [0.5, 0, 0], "white"); M(n2, "pill", [0, 0.07, 0.0], [0.065, 0.24, 0.065], [-0.7, 0, 0], "white"); M(n3, "pill", [0, 0.06, 0.0], [0.06, 0.2, 0.06], [0.5, 0, 0], "white");
  M(head, "sph", [0, 0.02, -0.02], [0.08, 0.08, 0.13], null, "white"); M(head, "cone", [0, 0.0, -0.18], [0.035, 0.22, 0.035], [-Math.PI / 2, 0, 0], "beak"); for (const sx of [-1, 1]) M(head, "sph", [sx * 0.032, 0.035, -0.06], [0.02, 0.022, 0.02], null, "dark");
  M(wingL, "sph", [-0.24, 0, 0.0], [0.52, 0.025, 0.26], null, "white*0.97"); M(wingR, "sph", [0.24, 0, 0.0], [0.52, 0.025, 0.26], null, "white*0.97");
  for (const lg of [legL, legR]) { M(lg, "cyl", [0, -0.27, 0], [0.026, 0.54, 0.026], null, "leg"); M(lg, "sph", [0, -0.55, -0.04], [0.05, 0.03, 0.14], null, "leg"); }
  return compile(b);
}
const EGRET_PAL = { white: 0xf3f0e8, beak: 0xf0c020, dark: 0x16110d, leg: 0x2a2620 };
function poseEgret(a, env, dt) {
  const P = a.pup, rot = P.rot, pos = P.pos, n = a.j, t = a.t, fl = a.fly, sw = Math.sin(a.ph), st = a.strike;
  P.resetPose();
  rot[n.legL * 3] = sw * 0.5 * a.wk * (1 - fl) + fl * 1.4; rot[n.legR * 3] = -sw * 0.5 * a.wk * (1 - fl) + fl * 1.45;
  rot[n.n1 * 3] = lerp(0.1 + Math.sin(t * 0.7 + a.t0) * 0.04, 0.9, fl) + st * -0.7; rot[n.n2 * 3] = lerp(-0.1, -0.5, fl) + st * 0.6; rot[n.n3 * 3] = lerp(0.05, 0.9, fl) - st * 0.4;
  rot[n.head * 3] = -0.2 * (1 - fl); rot[n.n1 * 3 + 1] = a.look * 0.5; rot[n.head * 3 + 1] = a.look * 0.5;
  const fw = Math.sin(t * 8 + a.t0) * 0.9 * fl; rot[n.wingR * 3 + 2] = fw - (1 - fl) * 0.95; rot[n.wingL * 3 + 2] = -fw + (1 - fl) * 0.95;
  rot[n.body * 3] = -0.2 * fl; pos[n.body * 3 + 1] += -0.05 * fl + Math.abs(sw) * 0.02 * a.wk;
  smoothPose(a, dt, 12);
}
function thinkEgret(a, env, dt) {
  const car = env.car, nav = env.nav;
  a.t += dt; a.cool = Math.max(0, a.cool - dt); a.strike = damp(a.strike, a.striking ? 1 : 0, 14, dt); senseCar(a, env); if (a.honkR > 0) a.honkR -= dt; if (a.lightR > 0) a.lightR -= dt;
  const scare = (a.dCar < 14 && car.sp > 3) || a.honkR > 0 || a.lightR > 0 || a.threat;
  if (a.state === "fly") {
    const f = a.f; f.u += dt / f.dur; const u = clamp(f.u, 0, 1), e = u * u * (3 - 2 * u), px = a.x, pz = a.z;
    a.x = lerp(f.sx, f.tx, e); a.z = lerp(f.sz, f.tz, e); a.y = lerp(f.sy, f.ty, e) + Math.sin(u * Math.PI) * f.apex;
    const dx = a.x - px, dz = a.z - pz; if (dx * dx + dz * dz > 1e-6) a.yaw = dampAng(a.yaw, yawOf(dx, dz), 6, dt);
    a.fly = damp(a.fly, 1, 8, dt); if (f.u >= 1) { a.state = "stand"; a.fly = 0; a.st = 3; a.x = f.tx; a.z = f.tz; a.y = f.ty; }
  } else {
    a.fly = damp(a.fly, 0, 10, dt); a.st -= dt;
    if (a.state === "walk") { const r = a.hasTarget ? wanderStep(a, env, dt, 0.45, 3) : 1; a.sp = damp(a.sp, r ? 0 : 0.45, 4, dt); a.ph += a.sp * dt * 5; a.wk = clamp(a.sp / 0.45, 0, 1); if (r || a.st <= 0) { a.state = "stand"; a.st = 2 + env.rng.f() * 5; a.hasTarget = false; a.sp = 0; } }
    else {
      a.sp = damp(a.sp, 0, 6, dt); a.wk = damp(a.wk, 0, 6, dt); a.striking = a.strikeT > 0; a.strikeT -= dt;
      if (a.st <= 0) { const r = env.rng.f(); if (r < 0.3) { a.strikeT = 0.25; a.st = 2 + env.rng.f() * 4; } else if (r < 0.7) { a.hasTarget = pickTarget(a, env, 1, 4, { x: a.x0, z: a.z0 }); if (a.hasTarget) { a.state = "walk"; a.st = 8; } else a.st = 2; } else { a.look = (env.rng.f() - 0.5) * 1.6; a.st = 2 + env.rng.f() * 4; } }
      a.look = damp(a.look, a.look, 1, dt);
    }
    groundUpdate(a, env, dt, a.sp > 0.1);
    if (scare && a.cool <= 0) {
      const tg = chooseFlightTarget(a, env, 14, 40, true); if (tg) { const f = a.f || (a.f = {}); f.sx = a.x; f.sy = a.y; f.sz = a.z; f.tx = tg.x; f.ty = tg.y; f.tz = tg.z; const d = Math.hypot(tg.x - a.x, tg.z - a.z); f.u = 0; f.dur = Math.max(2.2, d / 5.5); f.apex = 3 + d * 0.1; a.state = "fly"; a.cool = 8; env.sound("bird", a); }
    }
  }
}
function renderEgret(a, env, dt) { poseEgret(a, env, dt); applyRoot(a); a.pup.write(); }
DEFS.egret = { kind: "egret", generic: false, lines: {}, headY: 1.3, radius: 0.25, think: thinkEgret, render: renderEgret, onEvent: evBird, start: "stand" };

// ============================================================================================================== FROGS
export function buildFrog() {
  const b = rig();
  const body = b.J("body", 0, [0, 0.08, 0]), throat = b.J("throat", body, [0, -0.01, -0.17]), hindL = b.J("hindL", body, [-0.09, 0.0, 0.1]), hindR = b.J("hindR", body, [0.09, 0.0, 0.1]), frL = b.J("frL", body, [-0.07, -0.03, -0.1]), frR = b.J("frR", body, [0.07, -0.03, -0.1]);
  const M = (j, s, p, z, r, c) => b.P(j, s, "m", p, z, r, c);
  M(body, "sph", [0, 0, 0.0], [0.2, 0.14, 0.27], null, "skin"); M(body, "sph", [0, 0.01, -0.13], [0.17, 0.11, 0.14], null, "skin*1.05"); M(body, "box", [0, 0.07, 0.0], [0.03, 0.01, 0.2], null, "stripe"); M(body, "sph", [0, -0.04, -0.03], [0.15, 0.08, 0.2], null, "belly");
  for (const sx of [-1, 1]) { M(body, "sph", [sx * 0.065, 0.075, -0.15], [0.065, 0.065, 0.065], null, "skin*1.1"); M(body, "sph", [sx * 0.065, 0.085, -0.18], [0.04, 0.045, 0.03], null, "eye"); M(body, "sph", [sx * 0.065, 0.085, -0.2], [0.022, 0.03, 0.02], null, "dark"); }
  M(throat, "sph", [0, 0, 0], [0.09, 0.07, 0.09], null, "belly");
  for (const [h, sx] of [[hindL, -1], [hindR, 1]]) { M(h, "pill", [sx * 0.03, 0.0, 0.07], [0.07, 0.18, 0.07], [Math.PI / 2 - 0.2, 0, sx * 0.4], "skin*0.95"); M(h, "sph", [sx * 0.1, -0.03, 0.0], [0.05, 0.03, 0.12], null, "skin*0.9"); }
  for (const [f, sx] of [[frL, -1], [frR, 1]]) M(f, "pill", [0, -0.03, 0], [0.04, 0.1, 0.04], null, "skin*0.95");
  return compile(b);
}
const FROG_PALS = [{ skin: 0x4f9b3c, belly: 0xc8d9a0, stripe: 0xd8e06a, eye: 0xe6c53a, dark: 0x111111 }, { skin: 0x6aa84a, belly: 0xd9e3b0, stripe: 0xe8e580, eye: 0xe6c53a, dark: 0x111111 }, { skin: 0x3f8f4c, belly: 0xbfd7a0, stripe: 0xc7e070, eye: 0xf0d050, dark: 0x111111 }];
function poseFrog(a, env, dt) {
  const P = a.pup, rot = P.rot, pos = P.pos, n = a.j, t = a.t, h = a.hopU;
  P.resetPose();
  const sit = 1 - h; rot[n.hindL * 3] = -0.1 + h * 1.1; rot[n.hindR * 3] = -0.1 + h * 1.1; rot[n.body * 3] = h * 0.55; rot[n.frL * 3] = h * -0.8; rot[n.frR * 3] = h * -0.8;
  const pulse = 1 + Math.sin(t * (a.croak > 0 ? 18 : 3) + a.t0) * (a.croak > 0 ? 0.55 : 0.12); P.scl[n.throat * 3] = P.scl[n.throat * 3 + 1] = P.scl[n.throat * 3 + 2] = pulse * (1 + a.croak * 0.7);
  smoothPose(a, dt, 20);
}
function thinkFrog(a, env, dt) {
  const car = env.car, nav = env.nav;
  a.t += dt; a.talk -= dt; a.croak = Math.max(0, a.croak - dt); senseCar(a, env);
  if (a.gone > 0) { a.gone -= dt; if (a.gone <= 0) { a.x = a.x0; a.z = a.z0; a.y = nav.H(a.x, a.z); a.state = "sit"; env.fx.splash(a.x, a.y, a.z, 3); } a.skipRender = true; return; }
  a.skipRender = false;
  if (a.state === "hop") {
    a.u += dt / a.dur; const u = clamp(a.u, 0, 1); a.x = lerp(a.ax, a.tx, u); a.z = lerp(a.az, a.tz, u); a.y = lerp(a.ay, a.ty, u) + Math.sin(u * Math.PI) * a.apex; a.hopU = Math.sin(u * Math.PI);
    if (a.u >= 1) { a.hopU = 0; a.y = a.ty; if (a.diving) { env.fx.splash(a.x, nav.WL, a.z, 8); env.sound("frog", a); a.gone = 9 + env.rng.f() * 8; a.diving = false; a.state = "sit"; a.pup.hide(); a.skipRender = true; } else { a.state = "sit"; a.st = 2 + env.rng.f() * 4; } }
  } else {
    a.hopU = damp(a.hopU, 0, 12, dt); a.st -= dt;
    const scare = (a.dCar < 7 && car.sp > 1.5) || a.honkR > 0; if (a.honkR > 0) a.honkR -= dt;
    if (scare && a.cool <= 0) { // dive into the nearest water
      let best = null; for (let k = 0; k < 8; k++) { const ang = k * TAU / 8, x = a.x + Math.cos(ang) * 2.4, z = a.z + Math.sin(ang) * 2.4; if (nav.isWater(x, z)) { best = { x, z }; break; } }
      if (best) { hopTo(a, env, best.x, best.z, true); a.cool = 12; }
      else { const L = Math.hypot(a.rx, a.rz) || 1, x = a.x + (a.rx / L) * 1.6, z = a.z + (a.rz / L) * 1.6; if (nav.walkable(x, z, 0.3)) { hopTo(a, env, x, z, false); a.cool = 2; } }
    } else if (a.st <= 0) { a.st = 3 + env.rng.f() * 7; if (env.rng.chance(0.3)) { const ang = env.rng.f() * TAU, d = 0.6 + env.rng.f() * 1.2, x = a.x + Math.cos(ang) * d, z = a.z + Math.sin(ang) * d; if (nav.walkable(x, z, 0.1) && !nav.isWater(x, z)) hopTo(a, env, x, z, false); } }
    if (a.talk <= 0) { a.talk = 6 + env.rng.f() * 12; if (a.dCar < 30) { a.croak = 0.7; env.sound("frog", a); } }
    a.cool = Math.max(0, a.cool - dt);
  }
  a.gy = a.y;
}
function hopTo(a, env, x, z, dive) {
  a.state = "hop"; a.u = 0; a.ax = a.x; a.az = a.z; a.ay = a.y; a.tx = x; a.tz = z; a.ty = dive ? env.nav.WL - 0.05 : env.nav.H(x, z); const d = Math.hypot(x - a.x, z - a.z);
  a.dur = 0.3 + d * 0.12; a.apex = 0.15 + d * 0.18; a.diving = dive; a.yaw = yawOf(x - a.x, z - a.z);
}
function renderFrog(a, env, dt) { if (a.skipRender) return; poseFrog(a, env, dt); applyRoot(a); a.pup.write(); }
DEFS.frog = { kind: "frog", generic: false, lines: {}, headY: 0.2, radius: 0.15, think: thinkFrog, render: renderFrog, onEvent: (a, e, name) => { if (name === "honk" && a.dCar < 16) a.honkR = 0.8; } };

// ============================================================================================================== KOI
export function buildKoi() {
  const b = rig();
  const body = b.J("body", 0, [0, 0, 0]), t1 = b.J("t1", body, [0, 0, 0.26]), t2 = b.J("t2", t1, [0, 0, 0.14]), finL = b.J("finL", body, [-0.08, -0.03, -0.1]), finR = b.J("finR", body, [0.08, -0.03, -0.1]);
  const M = (j, s, p, z, r, c) => b.P(j, s, "m", p, z, r, c);
  M(body, "pill", [0, 0, 0], [0.17, 0.62, 0.18], [Math.PI / 2, 0, 0], "base"); M(body, "sph", [0, 0.07, -0.02], [0.12, 0.05, 0.26], null, "patch"); M(body, "sph", [0.04, 0.05, 0.12], [0.09, 0.05, 0.16], null, "patch2");
  M(body, "box", [0, 0.1, 0.06], [0.015, 0.1, 0.18], [0.3, 0, 0], "fin"); for (const sx of [-1, 1]) M(body, "sph", [sx * 0.05, 0.02, -0.18], [0.03, 0.05, 0.03], null, "dark");
  M(t1, "pill", [0, 0, 0.05], [0.1, 0.22, 0.1], [Math.PI / 2, 0, 0], "base"); M(t2, "box", [0, 0, 0.1], [0.018, 0.22, 0.22], [0.0, 0, 0], "fin");
  M(finL, "sph", [-0.06, 0, 0.0], [0.14, 0.015, 0.08], [0, 0.3, 0.2], "fin"); M(finR, "sph", [0.06, 0, 0.0], [0.14, 0.015, 0.08], [0, -0.3, -0.2], "fin");
  return compile(b);
}
const KOI_PALS = [{ base: 0xff7a1a, patch: 0xffb040, patch2: 0xf0f0e8, fin: 0xff9a40, dark: 0x111111 }, { base: 0xf1ede0, patch: 0xff6a1a, patch2: 0xffa030, fin: 0xf8f4e8, dark: 0x111111 }, { base: 0xffc530, patch: 0xffe070, patch2: 0xff8a1a, fin: 0xffd860, dark: 0x111111 }, { base: 0xf1ede0, patch: 0x2a2a2a, patch2: 0xff6a1a, fin: 0xeee8d8, dark: 0x111111 }];
function poseKoi(a, env, dt) {
  const P = a.pup, rot = P.rot, n = a.j, w = a.t * (3 + a.sp * 6) + a.t0;
  P.resetPose(); rot[n.t1 * 3 + 1] = Math.sin(w) * 0.5; rot[n.t2 * 3 + 1] = Math.sin(w - 1.0) * 0.8; rot[n.body * 3 + 1] = Math.sin(w + 0.5) * 0.12; rot[n.finL * 3 + 2] = Math.sin(w * 0.5) * 0.3; rot[n.finR * 3 + 2] = -Math.sin(w * 0.5) * 0.3;
  rot[n.body * 3] = a.dive * 0.4;
}
function thinkKoi(a, env, dt) {
  const car = env.car, nav = env.nav;
  a.t += dt; senseCar(a, env); a.st -= dt;
  // slow car at the bank: curious fish gather near it; fast car: they scatter
  let want = a.base, tx = a.tx, tz = a.tz;
  const slowNear = a.dCar < 12 && car.sp < 4, scare = a.dCar < 7 && car.sp > 5;
  if (slowNear && nav.isWater(car.x, car.z) === false) { tx = car.x; tz = car.z; want = 0.55; }
  else if (a.st <= 0) { a.st = 2 + env.rng.f() * 4; const ang = env.rng.f() * TAU, d = 2 + env.rng.f() * 5; tx = a.x + Math.cos(ang) * d; tz = a.z + Math.sin(ang) * d; if (!nav.deepAt(tx, tz)) { tx = a.hx0 + (env.rng.f() - 0.5) * 6; tz = a.hz0 + (env.rng.f() - 0.5) * 6; } }
  if (scare) { want = 2.8; tx = a.x + a.rx * 2; tz = a.z + a.rz * 2; a.dive = 1; } else a.dive = damp(a.dive, 0, 2, dt);
  a.tx = tx; a.tz = tz;
  const dx = tx - a.x, dz = tz - a.z, d = Math.hypot(dx, dz);
  a.yaw = dampAng(a.yaw, yawOf(dx, dz), scare ? 6 : 1.8, dt);
  a.sp = damp(a.sp, d < 0.5 ? 0.15 : want, 2, dt);
  const nx = a.x - Math.sin(a.yaw) * a.sp * dt, nz = a.z - Math.cos(a.yaw) * a.sp * dt;
  if (nav.deepAt(nx, nz)) { a.x = nx; a.z = nz; } else { a.yaw += dt * 3; a.st = 0; }
  a.y = nav.WL - 0.02 - (a.dive > 0.5 ? 0.18 : 0);
  // an occasional leap with a splash
  if (a.leapT > 0) { a.leapT -= dt; const u = 1 - a.leapT / 0.7; a.y = nav.WL - 0.02 + Math.sin(u * Math.PI) * 0.6; a.pitch = Math.cos(u * Math.PI) * 0.7; if (a.leapT <= 0) { a.pitch = 0; env.fx.splash(a.x, nav.WL, a.z, 6); } }
  else { a.pitch = 0; if (a.dCar < 20 && env.rng.f() < dt * 0.012) { a.leapT = 0.7; env.fx.splash(a.x, nav.WL, a.z, 5); } }
}
function renderKoi(a, env, dt) { poseKoi(a, env, dt); applyRoot(a); a.pup.write(); }
DEFS.koi = { kind: "koi", generic: false, lines: {}, headY: 0.2, radius: 0.2, think: thinkKoi, render: renderKoi };

// ============================================================================================================== BUTTERFLIES + BATS
export function buildButterfly() {
  const b = rig();
  const body = b.J("body", 0, [0, 0, 0]), wL = b.J("wL", body, [-0.012, 0.005, 0]), wR = b.J("wR", body, [0.012, 0.005, 0]);
  const M = (j, s, p, z, r, c) => b.P(j, s, "m", p, z, r, c), E = (j, s, p, z, r, c) => b.P(j, s, "e", p, z, r, c);
  M(body, "pill", [0, 0, 0], [0.03, 0.13, 0.03], [Math.PI / 2, 0, 0], "dark");
  E(wL, "sph", [-0.065, 0, -0.025], [0.13, 0.008, 0.11], null, "wing"); E(wL, "sph", [-0.05, 0, 0.045], [0.09, 0.008, 0.08], null, "wing2"); E(wR, "sph", [0.065, 0, -0.025], [0.13, 0.008, 0.11], null, "wing"); E(wR, "sph", [0.05, 0, 0.045], [0.09, 0.008, 0.08], null, "wing2");
  return compile(b);
}
const BUTTER_PALS = [{ dark: 0x1a1410, wing: [3.2, 1.7, 0.2], wing2: [2.6, 1.0, 0.1] }, { dark: 0x1a1410, wing: [3.0, 2.6, 0.4], wing2: [2.4, 1.8, 0.2] }, { dark: 0x1a1410, wing: [2.6, 2.5, 2.3], wing2: [1.6, 1.8, 2.4] }, { dark: 0x1a1410, wing: [3.0, 0.7, 1.4], wing2: [2.4, 0.5, 1.8] }, { dark: 0x1a1410, wing: [0.5, 2.0, 2.6], wing2: [0.3, 1.2, 2.2] }];
function thinkButterfly(a, env, dt) {
  const car = env.car, nav = env.nav;
  a.t += dt; senseCar(a, env);
  const t = a.t * a.spd + a.t0;
  if (a.dCar < 6 && car.sp > 2) { a.hx += (a.rx / (a.dCar || 1)) * 7 * dt; a.hz += (a.rz / (a.dCar || 1)) * 7 * dt; a.up = damp(a.up, 2.5, 3, dt); } else a.up = damp(a.up, 0, 1, dt);
  a.x = a.hx + Math.sin(t * 0.43) * 2.4 + Math.sin(t * 1.1) * 0.5; a.z = a.hz + Math.sin(t * 0.31 + 1.3) * 2.4 + Math.cos(t * 0.9) * 0.5;
  a.gt -= dt; if (a.gt <= 0) { a.gt = 0.4; a.gy = nav.H(a.x, a.z); }
  a.y = a.gy + 1.0 + Math.sin(t * 0.7) * 0.4 + Math.sin(t * 3.1) * 0.12 + a.up;
  a.yaw = yawOf(Math.cos(t * 0.43) * 2.4 * 0.43 + 0.1, -Math.sin(t * 0.31 + 1.3) * 2.4 * 0.31 - 0.1);
  if (a.dCar > 45) { /* far: nothing */ }
}
function renderButterfly(a, env, dt) {
  const P = a.pup, rot = P.rot, n = a.j; P.resetPose();
  const f = Math.sin(a.t * 17 + a.t0) * (0.8 + 0.3 * Math.sin(a.t * 2)) + 0.5; rot[n.wR * 3 + 2] = f; rot[n.wL * 3 + 2] = -f;
  applyRoot(a); P.write();
}
DEFS.butterfly = { kind: "butterfly", generic: false, lines: {}, headY: 0.1, radius: 0.1, think: thinkButterfly, render: renderButterfly };

export function buildBat() {
  const b = rig();
  const body = b.J("body", 0, [0, 0, 0]), wL = b.J("wL", body, [-0.05, 0.02, -0.02]), wL2 = b.J("wL2", wL, [-0.22, 0, 0]), wR = b.J("wR", body, [0.05, 0.02, -0.02]), wR2 = b.J("wR2", wR, [0.22, 0, 0]);
  const M = (j, s, p, z, r, c) => b.P(j, s, "m", p, z, r, c);
  M(body, "sph", [0, 0, 0], [0.11, 0.1, 0.17], null, "fur"); M(body, "sph", [0, 0.02, -0.1], [0.085, 0.08, 0.09], null, "fur"); for (const sx of [-1, 1]) M(body, "cone", [sx * 0.03, 0.08, -0.1], [0.03, 0.07, 0.025], [0.0, 0, sx * -0.2], "fur*0.8");
  M(wL, "box", [-0.11, 0, 0.03], [0.24, 0.01, 0.15], [0, 0, 0], "wing"); M(wL2, "box", [-0.12, 0, 0.06], [0.26, 0.008, 0.1], [0, -0.35, 0], "wing*0.9"); M(wR, "box", [0.11, 0, 0.03], [0.24, 0.01, 0.15], [0, 0, 0], "wing"); M(wR2, "box", [0.12, 0, 0.06], [0.26, 0.008, 0.1], [0, 0.35, 0], "wing*0.9");
  return compile(b);
}
const BAT_PAL = { fur: 0x2a2030, wing: 0x1c1524 };
function thinkBat(a, env, dt) {
  const nav = env.nav;
  a.t += dt;
  const dawn = env.day > 0.45;                       // bats retire when the sun is up and come out again at dusk
  if (dawn) { a.alt += dt * 5; if (a.alt > a.alt0 + 45) { a.gone = true; return; } } else if (a.gone) { a.gone = false; a.alt = a.alt0; }
  a.th += dt * a.omega; const k = a.th;
  a.x = a.cx + Math.cos(k) * a.rad + Math.sin(k * 2.7) * 1.2; a.z = a.cz + Math.sin(k) * a.rad * 0.8 + Math.cos(k * 3.1) * 1.2; a.y = a.alt + Math.sin(k * 1.7 + a.t0) * 2.2 + Math.sin(a.t * 6) * 0.1;
  const dx = -Math.sin(k) * a.rad * a.omega, dz = Math.cos(k) * a.rad * 0.8 * a.omega; a.yaw = yawOf(dx * Math.sign(a.omega), dz * Math.sign(a.omega));
  a.roll = clamp(a.omega * 0.35, -0.5, 0.5) * -1; a.pitch = -0.1;
}
function renderBat(a, env, dt) {
  if (a.gone) { a.pup.hide(); return; }
  const P = a.pup, rot = P.rot, n = a.j; P.resetPose();
  const f = Math.sin(a.t * 14 + a.t0) * 0.85, f2 = Math.sin(a.t * 14 + a.t0 - 0.9) * 0.7;
  rot[n.wR * 3 + 2] = f; rot[n.wL * 3 + 2] = -f; rot[n.wR2 * 3 + 2] = f2; rot[n.wL2 * 3 + 2] = -f2;
  applyRoot(a); P.write();
}
DEFS.bat = { kind: "bat", generic: false, lines: {}, headY: 0.1, radius: 0.1, think: thinkBat, render: renderBat };

// ============================================================================================================== spawning
export function spawnAmbient(env) {
  const { nav, rng } = env, out = [], q = env.pop, N = (n) => Math.max(1, Math.round(n * q));
  const near = (x, z, d) => { for (let k = 0; k < 8; k++) { const a = k * TAU / 8; if (nav.isWater(x + Math.cos(a) * d, z + Math.sin(a) * d)) return true; } return false; };
  const used = env.used || (env.used = []);
  // ---- birds: rooftops / walls (perches) + a few on the ground in the plazas
  const birdSpec = spec("bird", buildBird), roof = nav.perches.filter((p) => p.h > 2.5 && p.h < 22 && Math.hypot(p.x - env.spawn.x, p.z - env.spawn.z) > 25);
  for (let i = 0; i < N(10) && roof.length; i++) {
    const p = rng.pick(roof), pal = BIRD_PAL[i % BIRD_PAL.length];
    const a = mk(env, "bird", DEFS.bird, birdSpec, pal, p.x, p.z, rng.f() * TAU, 1.2); a.y = p.y; a.gy = p.y; a.state = "perch"; a.st = rng.f() * 6; a.fly = 0; a.glide = 0; a.flutter = 0; a.peck = 0; a.pecking = false; out.push(a);
  }
  const gz = [nav.zone(/bridge|plaza/i), nav.zone(/ghat/i), nav.zone(/torana/i)].filter(Boolean);
  for (let i = 0; i < N(4); i++) {
    const anc = gz.length ? gz[i % gz.length] : null, sp = nav.spot({ cx: anc ? anc.x : undefined, cz: anc ? anc.z : undefined, minR: anc ? anc.radius + 1 : 0, maxR: 16, pad: 0.6, tries: 80 }); if (!sp) continue;
    const a = mk(env, "bird", DEFS.bird, birdSpec, BIRD_PAL[1 + (i % 3 === 1 ? 2 : i % 2)], sp.x, sp.z, rng.f() * TAU, 1.2); a.ground = true; a.state = "perch"; a.st = rng.f() * 3; a.fly = 0; a.glide = 0; a.flutter = 0; a.peck = 0; a.pecking = false; a.x0 = sp.x; a.z0 = sp.z; out.push(a);
  }
  // ---- ponds: egrets, frogs, koi
  const egSpec = spec("egret", buildEgret), frogSpec = spec("frog", buildFrog), koiSpec = spec("koi", buildKoi);
  let ne = N(4), nf = N(8), nk = N(10);
  for (const pond of nav.ponds) {
    const shore = pond.shore.filter((s) => walkOk(nav, s.x, s.z));
    for (let k = 0; k < 2 && ne > 0 && shore.length; k++, ne--) {
      const s = rng.pick(shore); const a = mk(env, "egret", DEFS.egret, egSpec, EGRET_PAL, s.x, s.z, rng.f() * TAU, 1.1); a.state = "stand"; a.st = 1 + rng.f() * 4; a.fly = 0; a.strike = 0; a.striking = false; a.strikeT = 0; a.x0 = s.x; a.z0 = s.z; out.push(a);
    }
    // frogs close to the water's edge
    const edge = []; for (let tries = 0; tries < 200 && edge.length < 6; tries++) { const s = shore.length ? rng.pick(shore) : null; if (!s) break; const ang = rng.f() * TAU, d = 0.6 + rng.f() * 3; const x = s.x + Math.cos(ang) * d, z = s.z + Math.sin(ang) * d; if (nav.walkable(x, z, 0.2) && !nav.isWater(x, z) && near(x, z, 2.8)) edge.push({ x, z }); }
    for (let k = 0; k < 3 && nf > 0 && edge.length; k++, nf--) {
      const s = edge.pop(), a = mk(env, "frog", DEFS.frog, frogSpec, FROG_PALS[k % FROG_PALS.length], s.x, s.z, rng.f() * TAU, 1.1); a.state = "sit"; a.st = rng.f() * 4; a.croak = 0; a.hopU = 0; a.gone = 0; a.cool = 0; a.talk = rng.f() * 8; a.x0 = s.x; a.z0 = s.z; out.push(a);
    }
    // koi: in the deep part of the pond
    if (pond.deep && pond.deep.length > 6) {
      const cnt = Math.min(nk, Math.max(2, Math.round(pond.area / 120)));
      for (let k = 0; k < cnt && nk > 0; k++, nk--) {
        const c = nav.cell(rng.pick(pond.deep)), a = mk(env, "koi", DEFS.koi, koiSpec, KOI_PALS[k % KOI_PALS.length], c.x, c.z, rng.f() * TAU, 0.9 + rng.f() * 0.5); a.y = nav.WL - 0.02; a.base = 0.35 + rng.f() * 0.3; a.hx0 = c.x; a.hz0 = c.z; a.dive = 0; a.leapT = 0; a.st = rng.f() * 3; a.tx = c.x; a.tz = c.z; out.push(a);
      }
    }
  }
  // ---- waterfalls: koi in the plunge pool, an egret and frogs on the bank; koi also gather at the ghat steps
  const addKoi = (x, z, k) => { const a = mk(env, "koi", DEFS.koi, koiSpec, KOI_PALS[k % KOI_PALS.length], x, z, rng.f() * TAU, 0.9 + rng.f() * 0.5); a.y = nav.WL - 0.02; a.base = 0.35 + rng.f() * 0.3; a.hx0 = x; a.hz0 = z; a.dive = 0; a.leapT = 0; a.st = rng.f() * 3; a.tx = x; a.tz = z; out.push(a); };
  const deepSpot = (cx, cz, r0, r1) => { for (let t = 0; t < 60; t++) { const ang = rng.f() * TAU, d = r0 + rng.f() * (r1 - r0), x = cx + Math.cos(ang) * d, z = cz + Math.sin(ang) * d; if (nav.deepAt(x, z)) return { x, z }; } return null; };
  const wfs = (env.ctx.world && env.ctx.world.waterfalls) || [];
  for (const wf of wfs) {
    for (let k = 0; k < 3; k++) { const p = deepSpot(wf.x, wf.z, 3, 17); if (p) addKoi(p.x, p.z, k + 1); }
    const bank = nav.spot({ cx: wf.x, cz: wf.z, minR: 4, maxR: 20, pad: 0.5, tries: 120, avoid: used, avoidR: 5, ok: (x, z) => near(x, z, 3.5) });
    if (bank) { const a = mk(env, "egret", DEFS.egret, egSpec, EGRET_PAL, bank.x, bank.z, rng.f() * TAU, 1.1); a.state = "stand"; a.st = 1 + rng.f() * 4; a.fly = 0; a.strike = 0; a.striking = false; a.strikeT = 0; a.x0 = bank.x; a.z0 = bank.z; out.push(a); used.push({ x: bank.x, z: bank.z }); }
    for (let k = 0; k < 2; k++) { const f = nav.spot({ cx: wf.x, cz: wf.z, minR: 4, maxR: 20, pad: 0.3, tries: 80, ok: (x, z) => near(x, z, 2.6) }); if (!f) continue; const a = mk(env, "frog", DEFS.frog, frogSpec, FROG_PALS[k % FROG_PALS.length], f.x, f.z, rng.f() * TAU, 1.1); a.state = "sit"; a.st = rng.f() * 4; a.croak = 0; a.hopU = 0; a.gone = 0; a.cool = 0; a.talk = rng.f() * 8; a.x0 = f.x; a.z0 = f.z; out.push(a); }
  }
  const gh = nav.zone(/ghat/i);
  if (gh) for (let k = 0; k < 3; k++) { const p = deepSpot(gh.x, gh.z, 3, 14); if (p) addKoi(p.x, p.z, k); }
  // ---- butterflies around flower areas: near the zone slots and along the roads
  const bSpec = spec("butter", buildButterfly), anchors = [];
  for (const z of nav.zones) anchors.push({ x: z.x, z: z.z });
  for (let i = 0; i < N(16); i++) {
    const anc = anchors.length ? rng.pick(anchors) : { x: 0, z: 0 }, sp = nav.spot({ cx: anc.x, cz: anc.z, minR: 3, maxR: 14, pad: 0.4, tries: 40 }) || { x: anc.x, z: anc.z };
    const pal = BUTTER_PALS[i % BUTTER_PALS.length], pal2 = { dark: pal.dark, wing: { r: pal.wing[0], g: pal.wing[1], b: pal.wing[2], isColor: true }, wing2: { r: pal.wing2[0], g: pal.wing2[1], b: pal.wing2[2], isColor: true } };
    const a = mk(env, "butterfly", DEFS.butterfly, bSpec, pal2, sp.x, sp.z, rng.f() * TAU, 1.3); a.hx = sp.x; a.hz = sp.z; a.up = 0; a.gt = 0; a.spd = 0.7 + rng.f() * 0.6; out.push(a);
  }
  // ---- bats around the tallest structures
  const batSpec = spec("bat", buildBat), roosts = [];
  const tall = nav.perches.filter((p) => p.y > 11 && p.h > 4).sort((p, q) => q.y - p.y);
  for (const p of tall) { if (roosts.length >= 3) break; if (roosts.every((r) => Math.hypot(r.x - p.x, r.z - p.z) > 28)) roosts.push(p); }
  if (!roosts.length) roosts.push({ x: 0, z: -48, y: 22 });
  for (let i = 0; i < N(10); i++) {
    const r = roosts[i % roosts.length], a = mk(env, "bat", DEFS.bat, batSpec, BAT_PAL, r.x, r.z, 0, 1.4);
    Object.assign(a, { cx: r.x, cz: r.z, rad: 5 + rng.f() * 9, omega: (rng.chance(0.5) ? 1 : -1) * (0.45 + rng.f() * 0.4), th: rng.f() * TAU, alt: r.y + 2 + rng.f() * 7, gone: false }); a.alt0 = a.alt; out.push(a);
  }
  return out;
}
const walkOk = (nav, x, z) => nav.walkable(x, z, 0.3);
export { DEFS as AMBIENT_DEFS };

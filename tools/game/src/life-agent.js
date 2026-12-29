// Shared agent machinery for people and animals (owner: life agent): agent record, car sensing + dodging, path following,
// ground following, wander steps and the "ragdoll-lite" bump (launch, tumble, lie dazed, get up, dust off). Nobody is ever hurt.
import { clamp, damp, dampAng, angDiff, yawOf, TAU, lerp } from "./life-util.js";

const _s = { x: 0, z: 0, tx: 0, tz: 0, seg: 0 };

export function makeAgent(env, def, pup, x, z, yaw, scale = 1) {
  const y = env.nav.H(x, z);
  const a = {
    def, kind: def.kind, pup, x, y, z, yaw: yaw || 0, scale, vx: 0, vz: 0, sp: 0, wk: 0, ph: Math.random() * TAU, ph2: Math.random() * TAU,
    gy: y, gt: Math.random() * 0.3, state: def.start || "idle", st: 0, d: 999, lod: 2, acc: 0, awake: false, t: Math.random() * 100,
    bump: null, cool: 0, talk: 4 + Math.random() * 9, honk: 0, hop: 0, hopV: 0, pitch: 0, roll: 0, sq: 0, look: 0, lookP: 0,
    ox: 0, oz: 0, ovx: 0, ovz: 0, thrT: 9, dodgeSign: 0, tyaw: yaw || 0,
    run: null, s: 0, dir: 1, side: Math.random() < 0.5 ? -1 : 1, latOff: 0, hx: x, hz: z, tx: x, tz: z, spd: 0.85 + Math.random() * 0.3,
    rx: 0, rz: 0, dCar: 99, threat: false, lat_: 0, along: 0, tc: 9, waveT: 3 + Math.random() * 6, mood: 0, body: null,
    headY: (def.headY || 1.7) * scale, r: (def.radius || 0.4) * scale, x0: x, z0: z,
  };
  a.bx = a; // bubble anchor reads x,y,z,headY straight off the agent
  return a;
}

// -------------------------------------------------------------------------------------------- ground
export function groundUpdate(a, env, dt, moving) {
  a.gt -= dt;
  if (a.gt <= 0) { a.gt = moving ? 0.1 : 0.6; a.gy = env.nav.ground(a.x, a.z, a.y); }
  a.y += (a.gy - a.y) * Math.min(1, dt * 12);
}

// -------------------------------------------------------------------------------------------- the car
// "The car" is whoever the player is (ctx.focus). On foot the distances the behaviours see are stretched by FOOT_SCALE, so every
// look / greet / react radius shrinks accordingly, and c.sp is halved so only a runner counts as "fast".
export const FOOT_SCALE = 2.2;
export function senseCar(a, env) {
  const c = env.car, rx = a.x - c.x, rz = a.z - c.z, d = Math.sqrt(rx * rx + rz * rz);
  a.rx = rx; a.rz = rz; a.dCar = c.foot ? d * FOOT_SCALE : d; a.threat = false;
  if (c.foot) {
    if (d < 2.2 && Math.abs(a.y - c.y) < 2) {
      const walkingInto = a.sp > 0.25 && d < 1.3 && (rx * Math.sin(a.yaw) + rz * Math.cos(a.yaw)) > 0.6 * d;
      const rundown = c.raw > 5.5 && (rx * c.fx + rz * c.fz) > 0.4 * d;
      if (walkingInto || rundown) { a.threat = true; a.along = d; a.lat_ = -rx * c.fz + rz * c.fx; a.tc = 0.1; }
    }
  } else if (c.sp > 2.2 && a.dCar < 12 + c.sp * 1.7 && Math.abs(a.y - c.y) < 3) {
    const along = rx * c.fx + rz * c.fz, lat = -rx * c.fz + rz * c.fx;
    if (along > -1.2 && along < 7 + c.sp * 1.4 && Math.abs(lat) < 2.8) { a.threat = true; a.along = along; a.lat_ = lat; a.tc = Math.max(0.05, along) / c.sp; }
  }
  if (a.threat) a.thrT = 0; else a.thrT += env.dt;
}
// step aside: an impulse along the car's lateral axis (decays), so the walker leaves the lane and drifts back afterwards
export function startDodge(a, env, strength = 1) {
  const c = env.car;
  if (c.foot) {                                      // a polite half step to whichever side of the walker we are already on
    const px = Math.cos(a.yaw), pz = -Math.sin(a.yaw), v = (a.rx * px + a.rz * pz >= 0 ? 2.6 : -2.6) * strength;
    a.ovx = px * v; a.ovz = pz * v; return;
  }
  if (!a.dodgeSign || Math.abs(a.lat_) > 0.35) a.dodgeSign = Math.abs(a.lat_) > 0.35 ? Math.sign(a.lat_) : (Math.random() < 0.5 ? -1 : 1);
  const need = a.dodgeSign * 3.7 - a.lat_, v = clamp(need * 2.5 * strength, -7, 7);
  a.ovx = -c.fz * v; a.ovz = c.fx * v;
}
export function offsetStep(a, env, dt, baseX, baseZ) {
  a.ox += a.ovx * dt; a.oz += a.ovz * dt;
  const dr = Math.exp(-2.4 * dt); a.ovx *= dr; a.ovz *= dr;
  if (a.thrT > 1.3) { const k = Math.min(1, dt * 0.8); a.ox -= a.ox * k; a.oz -= a.oz * k; }
  if (a.ox * a.ox + a.oz * a.oz > 0.04 && !env.nav.walkable(baseX + a.ox, baseZ + a.oz, 0.15)) { a.ox *= 0.6; a.oz *= 0.6; a.ovx = a.ovz = 0; }
}
export const offsetMag = (a) => Math.sqrt(a.ox * a.ox + a.oz * a.oz);

// head turns towards the car (a.look is a yaw relative to the body, used by poses)
export function lookAtCar(a, env, dt, range = 24, maxTurn = 1.15) {
  let target = Math.sin(a.t * 0.37 + a.ph2) * 0.38 * (a.state === "idle" || a.state === "work" || a.state === "sit" ? 1 : 0.4), tp = 0;   // a lazy look-around when nobody is watching
  const ar = env.arena;
  if (a.spectate && ar && env.show.on) {                 // during the Ramlila everybody looks at the figures (and the sky above them)
    const dx = ar.x - a.x, dz = ar.z - a.z, rel = angDiff(yawOf(dx, dz), a.yaw);
    target = clamp(rel, -maxTurn, maxTurn); tp = clamp(Math.atan2(15, Math.max(Math.sqrt(dx * dx + dz * dz), 10)), 0.1, 0.55);
  } else if (a.dCar < range) { const rel = angDiff(yawOf(-a.rx, -a.rz), a.yaw); if (Math.abs(rel) < 2.5) target = clamp(rel, -maxTurn, maxTurn); }
  a.look = damp(a.look, target, 5, dt); a.lookP = damp(a.lookP, tp, 4, dt);
}

// -------------------------------------------------------------------------------------------- paths
export function assignRun(a, run, s, dir) {
  a.run = run; a.s = s; a.dir = dir === undefined ? (Math.random() < 0.5 ? 1 : -1) : dir;
  a.latOff = a.side * a.dir * (0.12 + Math.random() * 0.3) * run.width * 0.5;
}
// advance along the run; sets a.x/z (path point + lateral lane + dodge offset) and a.tyaw (heading)
export function followRun(a, env, dt, speed) {
  let run = a.run; if (!run) return;
  const prev = a.s; a.s += a.dir * speed * dt;
  let end = 0;
  if (run.closed) a.s = ((a.s % run.len) + run.len) % run.len;
  else if (a.s >= run.len) { a.s = run.len; end = 1; } else if (a.s <= 0) { a.s = 0; end = -1; }
  else if (run.junctions.length) {
    for (const j of run.junctions) if ((prev - j.s) * (a.s - j.s) <= 0 && Math.random() < 0.3) { a.run = run = j.run; a.s = j.toS; a.dir = j.toDir; a.latOff = a.side * a.dir * (0.12 + Math.random() * 0.3) * run.width * 0.5; break; }
  }
  if (end) {
    const cand = run.ends[end > 0 ? 1 : 0];
    if (cand.length && Math.random() < 0.85) {
      const c = cand[(Math.random() * cand.length) | 0];
      a.run = run = c.run; a.s = c.s;
      a.dir = c.s < 3 ? 1 : c.s > run.len - 3 ? -1 : (Math.random() < 0.5 ? 1 : -1);
    } else a.dir = -a.dir;
    a.latOff = a.side * a.dir * (0.12 + Math.random() * 0.3) * run.width * 0.5;
  }
  env.nav.sampleRun(run, a.s, _s);
  const nx = -_s.tz, nz = _s.tx;
  a.hx = _s.x + nx * a.latOff; a.hz = _s.z + nz * a.latOff;          // the "carrot" before dodge offsets
  offsetStep(a, env, dt, a.hx, a.hz);
  a.x = a.hx + a.ox; a.z = a.hz + a.oz;
  a.tyaw = yawOf(_s.tx * a.dir, _s.tz * a.dir);
}
// a random point on a random run that is not inside a keepOut circle and not too close to the car
export function randomOnRuns(env, filter) {
  const runs = env.nav.runs; if (!runs.length) return null;
  for (let k = 0; k < 40; k++) {
    const run = filter ? env.rng.pick(runs.filter(filter)) : env.rng.pick(runs); if (!run) return null;
    const s = env.rng.f() * run.len; env.nav.sampleRun(run, s, _s);
    if (env.nav.blocked(_s.x, _s.z, 0.5)) continue;
    return { run, s, x: _s.x, z: _s.z };
  }
  return null;
}

// after a bump the walker stands somewhere off the path: hook back onto the nearest point of the run, keeping the position (offset relaxes)
export function rejoinRun(a, env) {
  const run = a.run; if (!run) return;
  let bi = 0, bd = 1e9;
  for (let i = 0; i < run.n; i++) { const d = (run.x[i] - a.x) ** 2 + (run.z[i] - a.z) ** 2; if (d < bd) { bd = d; bi = i; } }
  a.s = run.cum[bi]; env.nav.sampleRun(run, a.s, _s);
  a.hx = _s.x + -_s.tz * a.latOff; a.hz = _s.z + _s.tx * a.latOff; a.ox = a.x - a.hx; a.oz = a.z - a.hz; a.ovx = a.ovz = 0; a.thrT = 0.5;
}

// -------------------------------------------------------------------------------------------- wander (off-path)
export function pickTarget(a, env, minR, maxR, home) {
  const hx = home ? home.x : a.x0, hz = home ? home.z : a.z0;
  const sp = env.nav.spot({ cx: hx, cz: hz, minR, maxR, pad: 0.6, tries: 24, ok: (x, z) => env.nav.clearLine(a.x, a.z, x, z, a.y) });
  if (sp) { a.tx = sp.x; a.tz = sp.z; return true; }
  return false;
}
// returns 0 moving, 1 arrived, 2 blocked
export function wanderStep(a, env, dt, speed, turn = 5) {
  const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.sqrt(dx * dx + dz * dz);
  if (d < 0.4) return 1;
  a.yaw = dampAng(a.yaw, yawOf(dx, dz), turn, dt);
  const sp = Math.min(speed, d / Math.max(dt, 0.016) * 0.9), nx = a.x + -Math.sin(a.yaw) * sp * dt, nz = a.z + -Math.cos(a.yaw) * sp * dt;
  if (!env.nav.walkable(nx, nz, 0.15)) return 2;
  a.x = nx; a.z = nz; return 0;
}

// -------------------------------------------------------------------------------------------- bump (ragdoll-lite)
const GRAV = 13;
export function startBump(a, env, dx, dz, str, o = {}) {
  const pw = o.power || 1, sp = clamp(3 + str * 7, 3.5, 11.5) * pw, sgn = Math.random() < 0.5 ? -1 : 1, hh = (a.def.pivot || 0.75) * a.scale;
  a.bump = { ph: 0, vx: dx * sp, vz: dz * sp, vy: (3.0 + str * 4.0) * pw, cy: a.y + hh, hh, wp: sgn * (5 + str * 6), wr: -sgn * (2 + str * 5), bounces: 0, t: 0, lieT: 1.0 + Math.random() * 0.8, pT: 0, rT: 0, kp: 0, quad: !!a.def.quad, ls: 0, cy0: 0 };
  a.state = "bumped"; a.cool = 4.5; a.pitch = 0; a.roll = 0; a.hop = 0; a.sq = 0; a.ovx = a.ovz = a.ox = a.oz = 0;
  a.pup.setTag("stars", false);
  env.emit("life:bump", { kind: a.kind, x: a.x, y: a.y + 0.8, z: a.z, strength: str, speed: env.car.sp });
  env.sound(a.def.hurt || "yelp", a, true);
  env.fx.dust(a.x, a.y, a.z, 5, { speed: 2 });
  env.sayKey(a, "hit", "shout", true);
}
// returns true while the bump sequence owns the agent. Phases: 0 flight, 1 lying dazed (stars), 2 getting up, then "dust" state
export function updateBump(a, env, dt) {
  const b = a.bump; if (!b) return false;
  b.t += dt;
  if (b.ph === 0) {
    b.vy -= GRAV * dt; b.cy += b.vy * dt;
    let nx = a.x + b.vx * dt, nz = a.z + b.vz * dt;
    if (!env.nav.walkable(nx, nz, 0.1)) { b.vx *= 0.15; b.vz *= 0.15; nx = a.x; nz = a.z; }   // never into water / buildings
    a.x = nx; a.z = nz; a.pitch += b.wp * dt; a.roll += b.wr * dt;
    const g = env.nav.ground(a.x, a.z, Math.max(a.y, b.cy - b.hh)); a.gy = g; a.y += (g - a.y) * Math.min(1, dt * 14);
    if (b.cy <= g + 0.2 * a.scale && b.vy < 0) {
      if (b.bounces === 0 && b.vy < -3.2) { b.vy = -b.vy * 0.36; b.vx *= 0.65; b.vz *= 0.65; b.bounces++; b.cy = g + 0.2 * a.scale; env.fx.dust(a.x, g, a.z, 6, { speed: 1.8 }); env.sound("thud", a); }
      else {
        b.ph = 1; b.t = 0; b.cy = g + 0.2 * a.scale;
        if (b.quad) { b.ls = a.def.lieSide ? (Math.PI / 2) * (Math.random() < 0.5 ? -1 : 1) : Math.PI; b.pT = TAU * Math.round(a.pitch / TAU); b.rT = b.ls + TAU * Math.round((a.roll - b.ls) / TAU); }
        else { b.kp = Math.round((a.pitch - Math.PI / 2) / TAU); b.pT = Math.PI / 2 + TAU * b.kp; b.rT = TAU * Math.round(a.roll / TAU); }
        env.fx.dust(a.x, g, a.z, 8, { speed: 2.2 }); env.sound("thud", a);
      }
    }
    return true;
  }
  if (b.ph === 1) {                                                // lying dazed (stars circle the head); a.x/z is the body centre here
    const k = 1 - Math.exp(-14 * dt); a.pitch += (b.pT - a.pitch) * k; a.roll += (b.rT - a.roll) * k;
    if (b.t < 0.05) a.pup.setTag("stars", true);
    const g = env.nav.ground(a.x, a.z, a.y); a.gy = g; a.y += (g - a.y) * Math.min(1, dt * 12);
    b.cy += (g + (a.def.lie || 0.14) * a.scale - b.cy) * k;
    if (b.t > b.lieT && b.quad) { b.ph = 2; b.t = 0; a.pitch = 0; a.roll = b.ls; b.cy0 = b.cy; }
    else if (b.t > b.lieT) {
      // switch to the feet pivot: the body lies along its facing direction, so the feet are one body length behind the centre
      b.ph = 2; b.t = 0; a.pitch = Math.PI / 2; a.roll = 0;
      const fx = a.x - Math.sin(a.yaw) * b.hh, fz = a.z - Math.cos(a.yaw) * b.hh;
      if (env.nav.walkable(fx, fz, 0.1)) { a.x = fx; a.z = fz; }
    }
    return true;
  }
  if (b.ph === 2 && b.quad) {                                      // animals roll back onto their feet about the body centre
    const u = clamp(b.t / 0.6, 0, 1), e = u * u * (3 - 2 * u), g = env.nav.ground(a.x, a.z, a.y); a.gy = g; a.y += (g - a.y) * Math.min(1, dt * 12);
    a.roll = b.ls * (1 - e); a.pitch = 0; b.cy = b.cy0 + (g + b.hh - b.cy0) * e; a.sq = Math.sin(u * Math.PI) * 0.1;
    if (u >= 1) { a.pitch = 0; a.roll = 0; a.sq = 0; a.state = a.def.afterBump || "dust"; a.st = 1.4; a.pup.setTag("stars", false); env.fx.dust(a.x, a.y, a.z, 5, { speed: 1 }); a.bump = null; return false; }
    return true;
  }
  if (b.ph === 2) {                                                // get up (pivot about the feet)
    const u = clamp(b.t / 0.7, 0, 1), e = u * u * (3 - 2 * u);
    a.pitch = (Math.PI / 2) * (1 - e); a.roll = 0; a.sq = Math.sin(u * Math.PI) * 0.12;
    a.gy = env.nav.ground(a.x, a.z, a.y); a.y += (a.gy - a.y) * Math.min(1, dt * 12);
    if (u >= 1) { b.ph = 3; a.pitch = 0; a.sq = 0; a.state = "dust"; a.st = 1.5; a.pup.setTag("stars", false); env.fx.dust(a.x, a.y, a.z, 5, { speed: 1 }); a.bump = null; return false; }
    return true;
  }
  a.bump = null; return false;
}

// -------------------------------------------------------------------------------------------- root transform
const _v = { x: 0, y: 0, z: 0 };
export function applyRoot(a) {
  const r = a.pup.root, b = a.bump;
  r.s = a.scale; r.yaw = a.yaw; r.pitch = a.pitch; r.roll = a.roll; r.sq = a.sq;
  if (b && (b.ph <= 1 || b.quad)) {       // tumbling / lying: rotate about the body centre (a.x, b.cy, a.z), not the feet
    const h = b.hh, c = Math.cos(a.roll), s = Math.sin(a.roll), cb = Math.cos(a.pitch), sb = Math.sin(a.pitch), ca = Math.cos(a.yaw), sa = Math.sin(a.yaw);
    _v.x = -h * s * ca + h * c * sb * sa; _v.y = h * c * cb; _v.z = h * s * sa + h * c * sb * ca;
    r.x = a.x - _v.x; r.y = b.cy - _v.y; r.z = a.z - _v.z;
  } else if (b) {                         // getting up about the feet, lifted so the lying body clears the ground
    r.x = a.x; r.y = a.y + (a.def.lie || 0.14) * a.scale * Math.max(0, Math.sin(a.pitch)); r.z = a.z;
  } else { r.x = a.x; r.y = a.y + a.hop; r.z = a.z; }
}

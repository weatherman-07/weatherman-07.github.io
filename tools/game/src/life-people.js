// Pedestrians (owner: life agent): who they are, how they behave, where they stand. Rigs come from life-human.js, movement and
// the "bumped" sequence from life-agent.js. Roles: devotees with diyas and flower plates, women with brass pots, an umbrella
// uncle, kids with a ball, a cyclist, a priest with a hand bell, a sadhu, a chaiwala with his stall and customers.
import * as THREE from "three";
import { rig, compile } from "./life-kit.js";
import { buildHuman, humanPalette, poseHuman, HJ } from "./life-human.js";
import { makeAgent, groundUpdate, senseCar, startDodge, followRun, assignRun, lookAtCar, startBump, updateBump, applyRoot, offsetStep, rejoinRun, pickTarget, wanderStep } from "./life-agent.js";
import { clamp, damp, dampAng, angDiff, yawOf, TAU } from "./life-util.js";
import { CAMEOS } from "./life-cameos.js";

// ------------------------------------------------------------------------------------------------ dialogue
export const GENERIC_LINES = {
  hit: ["Oye!", "Arrey baap re!", "Dhyan se, beta!", "Ouch ji!", "Hai Ram!", "Slow down, beta!"],
  dodge: ["Oye!", "Whoa!", "Careful!", "Eek!", "Arrey!"],
  wave: ["Namaste!", "Hello ji!", "Wah!", "Hi hi!", "Jai ho!"],
  honk: ["Beep beep to you too!", "My ears, beta!", "So loud, arrey!", "Honk honk!"],
  dust: ["I'm fine, I'm fine.", "Tch tch tch.", "Rickshaw license?", "Back to work!"],
  cheer: ["Yay!", "Wah wah!", "Jai ho!"],
  smash: ["My pots!", "Arrey, my matka!", "That was my chai cup!", "Careful, beta!"],
  show: ["Jai Shri Ram!", "Wah wah!", "Ooh, fireworks!", "Look at that!", "Beautiful!", "Vijayadashami ki jai!"],
  cleared: ["The storm has passed!", "Dawn! Jai ho!", "Wah, sunrise!", "We did it!", "Namaste, sunshine!"],
  duck: ["Baap re!", "Thunder!", "Hai Ram!"],
};
// what people call out to someone on foot (keyed by agent kind, then by line key)
export const FOOT_LINES = {
  wave: ["Namaste ji!", "Stay dry, beta!", "Nice shirt!", "Out walking, is it?", "Had your food?"],
  dodge: ["Arrey, slowly!", "Sorry, sorry!", "After you, ji.", "Oho, running!", "Mind the puddle!"],
  kid: ["White shoes!", "Can I come?", "Race you!", "Hello hello!", "Where you going?"],
  devotee: ["Om Namah Shivaya.", "Darshan done, beta?", "Namaskaram!"],
  chaiwala: ["Chai, garam chai!", "Sit, sit, one chai!", "Ginger chai, fresh!"],
};
const L = {
  devotee: { wave: ["Om Namah Shivaya!", "Jai Mata Di!", "Namaste!"], hit: ["Hey Ram!", "Om... ouch!"], honk: ["Shh! Prayer!", "Om... beep?"] },
  woman: { wave: ["Namaste!", "Careful, beta!", "Chai?"], joke: ["Beta, enable 2FA!", "Never click unknown links, beta."], hit: ["My pot!", "Arrey beta!"] },
  aunty: { wave: ["Eat something, beta!", "Namaste!"], joke: ["Beta, enable 2FA!", "Use a password manager, beta."] },
  uncle: { wave: ["Rain? What rain?", "Namaste!"], joke: ["My umbrella has a firewall.", "It's only a drizzle."], hit: ["My umbrella!", "Arrey!"] },
  kid: { wave: ["Tuk-tuk!", "Beep beep!", "Race you!", "Hello bhaiya!"], hit: ["Ayyo!", "My ball!"], honk: ["Beep beep!", "Again, again!"], cheer: ["Goal!", "Yaaay!"], dodge: ["Eek!", "Whoa!"] },
  priest: { wave: ["Om Shanti.", "Blessings, child!"], joke: ["Have you patched your kernel?", "Rotate your keys, my child.", "Om... have you tried turning it off and on?"], honk: ["Shhh! Sanctum!", "Om... beep."] },
  sadhu: { wave: ["Bless you, child.", "Namaste."], joke: ["I am root.", "chmod 777 my soul", "sudo enlightenment"], honk: ["Be at peace...", "Om."] },
  chai: { wave: ["Chai, chai, garam chai!", "One chai, sir?", "Fresh chai!"], joke: ["sudo make me chai", "chai --no-sugar --force", "Chai > coffee. Fight me."], honk: ["Chai? Chai!", "Customer!"] },
  cyclist: { wave: ["Ting ting!", "Race?"], hit: ["Ting ting! Arrey!"], dodge: ["Ting ting!", "Move!"] },
};

// ------------------------------------------------------------------------------------------------ rig cache
const specCache = new Map();
const specFor = (key, o) => { let s = specCache.get(key); if (!s) specCache.set(key, s = buildHuman(o)); return s; };

// ------------------------------------------------------------------------------------------------ definitions
const DEFS = {
  devotee: { kind: "devotee", opts: { outfit: "dhoti", hold: "plate", hair: "short", garland: true, tilak: true }, speed: 0.78, lines: L.devotee, headY: 1.72, radius: 0.36, pauses: true },
  devoteeF: { kind: "devotee", opts: { outfit: "sari", hold: "plate", hair: "bun", garland: true, bindi: true, bangles: true, flowerHair: true }, speed: 0.76, lines: L.devotee, headY: 1.72, radius: 0.36, pauses: true },
  prayM: { kind: "devotee", opts: { outfit: "dhoti", hold: "none", hair: "short", garland: true, tilak: true }, speed: 0, lines: L.devotee, headY: 1.72, radius: 0.36 },
  prayF: { kind: "devotee", opts: { outfit: "sari", hold: "none", hair: "bun", garland: true, bindi: true, bangles: true, flowerHair: true }, speed: 0, lines: L.devotee, headY: 1.72, radius: 0.36 },
  womanHead: { kind: "woman", opts: { outfit: "sari", hold: "potHead", hair: "bun", bindi: true, bangles: true }, speed: 0.9, lines: L.woman, headY: 2.0, radius: 0.36, pauses: true },
  womanHip: { kind: "woman", opts: { outfit: "sari", hold: "potHip", hair: "long", bindi: true, bangles: true, flowerHair: true }, speed: 0.95, lines: L.woman, headY: 1.72, radius: 0.4, pauses: true },
  aunty: { kind: "aunty", opts: { outfit: "sari", hold: "umbrella", hair: "bun", bindi: true, bangles: true }, speed: 0.95, lines: L.aunty, headY: 1.72, radius: 0.38, pauses: true },
  uncle: { kind: "uncle", opts: { outfit: "lungi", hold: "umbrella", hair: "short", stache: true, belly: true }, speed: 0.95, lines: L.uncle, headY: 1.72, radius: 0.55, pauses: true, stride: 0.9 },
  elder: { kind: "uncle", opts: { outfit: "dhoti", hold: "staff", hair: "short", stache: true, beard: true, hat: "cap", longSleeves: true }, speed: 0.7, lines: L.uncle, headY: 1.72, radius: 0.38, pauses: true, stride: 0.8 },
  kid: { kind: "kid", opts: { outfit: "shorts", hold: "none", hair: "short" }, speed: 1.9, lines: L.kid, headY: 1.55, radius: 0.34, pauses: true, kid: true, stride: 1.2 },
  cyclist: { kind: "cyclist", opts: { outfit: "kurta", hold: "none", hair: "short", stache: true, bike: true, hat: "cap" }, speed: 3.4, lines: L.cyclist, headY: 2.0, radius: 0.7, pauses: false, bike: true },
  priest: { kind: "priest", opts: { outfit: "dhoti", hold: "bell", hair: "none", hat: "tuft", garland: true, tilak: true, beads: true, belly: true, bare: true, bangles: true }, speed: 0, lines: L.priest, headY: 1.72, radius: 0.38, work: true },
  sadhu: { kind: "sadhu", opts: { outfit: "robe", seated: true, hat: "jata", beard: true, hair: "short", beads: true, tilak: true }, speed: 0, lines: L.sadhu, headY: 1.1, radius: 0.5, seated: true, pivot: 0.45, lie: 0.2 },
  chaiwala: { kind: "chaiwala", opts: { outfit: "kurta", hold: "kettle", hair: "short", stache: true, towel: true, hat: "cap" }, speed: 0, lines: L.chai, headY: 1.72, radius: 0.4, work: true },
  watcherM: { kind: "watcher", opts: { outfit: "kurta", hold: "none", hair: "short", stache: true }, speed: 0, lines: L.uncle, headY: 1.72, radius: 0.38 },
  watcherF: { kind: "watcher", opts: { outfit: "sari", hold: "none", hair: "bun", bindi: true, bangles: true, flowerHair: true }, speed: 0, lines: L.aunty, headY: 1.72, radius: 0.38 },
  watcherK: { kind: "watcher", opts: { outfit: "shorts", hold: "none", hair: "short" }, speed: 0, lines: L.kid, headY: 1.55, radius: 0.34, kid: true },
  customer: { kind: "customer", opts: { outfit: "kurta", hold: "glass", hair: "short", stache: true }, speed: 0, lines: L.uncle, headY: 1.72, radius: 0.38 },
};

function makePerson(env, key, x, z, yaw, o = {}) {
  const def = DEFS[key], rng = env.rng;
  const spec = specFor(key, def.opts);
  const pal = humanPalette(rng, Object.assign({ outfit: def.opts.outfit, bare: def.opts.bare, grey: key === "elder" || key === "sadhu", longSleeves: def.opts.longSleeves }, o.pal || {}));
  if (key === "sadhu") Object.assign(pal, { top: 0xff7a14, bottom: 0xff7a14, trim: 0xffd54a, hair: 0x2a2018, beard: 0xe9e4d8, sleeve: 0xff7a14, arm: pal.skin, skin: 0x8a5a3c });
  if (key === "priest") Object.assign(pal, { bottom: 0xf4efe0, top: pal.skin, sleeve: pal.skin, flower: 0xff9a1a, hair: 0x2a2018 });
  if (key === "chaiwala") Object.assign(pal, { top: 0xe9e2cc, trim: 0xc2271a, turban: 0xefe9d6, sleeve: 0xe9e2cc });
  if (key === "kid") Object.assign(pal, { top: rng.pick([0xffd60a, 0xe53935, 0x2c5be0, 0x16a34a, 0xff8a1f]), bottom: rng.pick([0x2c3e8a, 0x1b1b1b, 0xc2271a, 0x6a4a2a]), sleeve: undefined });
  if (key === "kid") pal.sleeve = pal.top;
  if (def.palette) Object.assign(pal, def.palette);
  const pup = env.kit.spawn(spec, pal);
  const scale = (o.scale || 1) * (def.scale || 1) * (def.kid ? 0.74 : 1.22 + rng.range(-0.05, 0.07));
  const a = makeAgent(env, def, pup, x, z, yaw, scale);
  a.hold = def.poseHold || def.opts.hold; a.kid = !!def.kid; a.seated = !!def.opts.seated; a.bike = !!def.opts.bike; a.crouch = 0; a.work = def.work ? 1 : 0; a.waving = 0; a.wave = false; a.t0 = rng.f() * 20; a.stars = true;
  a.sm = new Float32Array(spec.restRot); a.wheel = 0; a.kickT = 0; a.react = null; a.after = "walk"; a.pourAmt = 0; a.ringT = 3 + rng.f() * 6; a.nameIdx = o.idx || 0;
  a.stepSnd = 0; a.hx0 = x; a.hz0 = z; a.yawHome = yaw; a.umbAmt = 0; a.coverAmt = 0; a.umbShown = undefined; a.spectate = false; a.lastCheer = -9;
  a.reactT = rng.chance(key.indexOf("devotee") === 0 ? 0.4 : 0.14) ? 0.22 + rng.f() * 0.25 : def.kid ? 1.2 + rng.f() * 0.5 : key === "elder" ? 0.6 + rng.f() * 0.3 : 0.7 + rng.f() * 0.9;   // some are lost in thought and notice the car late
  a.think = def.work || def.seated || key === "customer" || key === "prayM" || key === "prayF" || key === "watcherM" || key === "watcherF" || key === "watcherK" ? thinkStatic : thinkWalker; a.render = render; a.onEvent = onEventPerson;
  if (o.state) a.state = o.state;
  a.spd = 0.85 + rng.f() * 0.3;
  env.add(a);
  return a;
}

// ------------------------------------------------------------------------------------------------ behaviour
const hopStep = (a, dt) => { if (a.hop > 0 || a.hopV !== 0) { a.hopV -= 15 * dt; a.hop += a.hopV * dt; if (a.hop <= 0) { a.hop = 0; a.hopV = 0; } } };

// shared prologue: timers, bump sequence, car sensing, hits, reactions to world events. Returns false when the frame was consumed.
function pre(a, env, dt) {
  a.t += dt; a.cool = Math.max(0, a.cool - dt); a.talk -= dt; a.waveT -= dt; a.kickT = Math.max(0, a.kickT - dt); a.chaseCool = Math.max(0, (a.chaseCool || 0) - dt);
  hopStep(a, dt);
  if (a.bump) { updateBump(a, env, dt); if (a.bump) { a.sp = 0; a.wk = damp(a.wk, 0, 8, dt); return false; } if (a.run) rejoinRun(a, env); }
  senseCar(a, env);
  if (a.cool <= 0 && env.hit(a)) { startBump(a, env, env.hx, env.hz, env.hs); return false; }
  if (a.react) {
    const r = a.react; a.react = null;
    if (r === "startle" && a.state !== "dust") { a.state = "startle"; a.st = 0; a.hopV = 3.6; if (env.rng.chance(0.55)) env.sayKey(a, a.honked ? "honk" : "dodge", "shout"); }
    else if (r === "cheer") { a.state = "cheer"; a.st = 0; a.hopV = 3.0; a.cheerT = 2.5 + env.rng.f() * 1.5; if (env.rng.chance(a.cheerKey === "cleared" ? 0.7 : 0.5)) env.sayKey(a, a.cheerKey || "cheer", "shout"); }
    else if (r === "duck") { a.state = "duck"; a.st = 0; if (env.rng.chance(0.4)) env.sayKey(a, "duck", "shout"); }
    else if (r === "spectate") { if (a.state === "walk" || a.state === "idle" || a.state === "watch" || a.state === "dodge") { a.state = "spectate"; a.st = 0; } }
    a.honked = false;
  }
  return true;
}
// shared epilogue: ground, gait, gaze, pose, write
function post(a, env, dt, lookRange = 24) {
  if (env.car.foot && a.state === "dodge") a.hop = a.hopV = 0;              // stepping aside for a walker needs no leap
  groundUpdate(a, env, dt, a.sp > 0.1);
  const moving = a.sp > 0.08;
  a.wk = damp(a.wk, clamp(a.sp / 1.05, 0, 1.7), 8, dt);
  if (moving) a.ph += a.sp * dt * (a.bike ? 2.4 : 4.4);
  a.wheel -= a.sp * dt / 0.34;
  a.crouch = damp(a.crouch, a.state === "duck" ? 1 : 0, 10, dt);
  a.waving = damp(a.waving, a.state === "watch" && a.wave ? 1 : 0, 9, dt);
  a.coverAmt = damp(a.coverAmt, a.hold === "none" && !a.bike && !a.seated && env.rain > (a.coverAmt > 0.5 ? 0.35 : 0.5) && (a.state === "walk" || a.state === "dodge" || a.state === "chase" || a.state === "idle" || a.state === "work" || a.state === "spectate") ? 1 : 0, 4, dt);
  if (a.hold === "umbrella") a.umbAmt = damp(a.umbAmt, env.rain > (a.umbAmt > 0.5 ? 0.3 : 0.4) ? 1 : 0, 4.5, dt);     // opens in the rain, furled otherwise
  if (a.spectate && env.show.on && env.arena && a.sp < 0.3 && !a.bump && a.state !== "dodge" && a.state !== "return" && !a.def.seated) a.yaw = dampAng(a.yaw, yawOf(env.arena.x - a.x, env.arena.z - a.z), 1.4, dt);
  if (a.state === "walk" || a.state === "idle" || a.state === "watch" || a.state === "work" || a.state === "pray" || a.state === "play" || a.state === "sit" || a.state === "spectate" || (a.state === "cheer" && a.spectate)) lookAtCar(a, env, dt, lookRange); else { a.look = damp(a.look, 0, 6, dt); a.lookP = damp(a.lookP, 0, 6, dt); }
}
function render(a, env, dt) {
  poseHuman(a, env, dt); if (a.def.pose) a.def.pose(a, a.pup.rot, dt); applyRoot(a);
  if (a.bike) { const n = a.pup.spec.names, rot = a.pup.rot; rot[n.wheelF * 3] = a.wheel; rot[n.wheelR * 3] = a.wheel; rot[n.crank * 3] = a.ph * 1.6; rot[n.bars * 3 + 1] = a.look * 0.25; }
  a.pup.write();
}
const facingCar = (a) => Math.abs(angDiff(yawOf(-a.rx, -a.rz), a.yaw)) < 2.0;
function enterWatch(a, env) {
  a.state = "watch"; a.st = 2.4 + env.rng.f() * 1.6; a.wave = env.rng.chance(0.7); a.waveT = 16 + env.rng.f() * 12;
  if (a.def.chatty || env.rng.chance(0.7)) env.sayKey(a, "wave", "say");
  if (a.def.kid && env.rng.chance(0.6)) env.sound("laugh", a);
}
// after being knocked about, the stall holders / kids / devotees stroll back to their post; true when they have arrived
function walkHome(a, env, dt) {
  const dx = a.hx0 - a.x, dz = a.hz0 - a.z, d = Math.sqrt(dx * dx + dz * dz);
  if (d < 0.25) { a.sp = damp(a.sp, 0, 8, dt); a.yaw = dampAng(a.yaw, a.yawHome, 6, dt); return Math.abs(angDiff(a.yawHome, a.yaw)) < 0.3; }
  a.yaw = dampAng(a.yaw, yawOf(dx, dz), 7, dt); a.sp = damp(a.sp, 1.3, 5, dt);
  const k = Math.min(a.sp * dt, d) / d; a.x += dx * k; a.z += dz * k; return false;
}
// free (off-path) dodge: slide the position directly
function freeOffsets(a, env, dt) {
  if (a.ovx * a.ovx + a.ovz * a.ovz < 0.01) return;
  const nx = a.x + a.ovx * dt, nz = a.z + a.ovz * dt;
  if (env.nav.walkable(nx, nz, 0.15)) { a.x = nx; a.z = nz; } else a.ovx = a.ovz = 0;
  const dr = Math.exp(-2.6 * dt); a.ovx *= dr; a.ovz *= dr;
}

// ---- walkers: follow a run or wander around home
function thinkWalker(a, env, dt) {
  const def = a.def, car = env.car;
  if (!pre(a, env, dt)) { post(a, env, dt, 0); return; }
  const onRun = !!a.run;
  switch (a.state) {
    case "walk": case "dodge": {
      a.st -= dt;
      if (a.threat && a.tc < a.reactT && a.state === "walk" && !def.noDodge) { startDodge(a, env, def.bike ? 1.2 : 1); a.state = "dodge"; a.st = 1.0; a.hopV = def.bike ? 0 : 3.4; if (env.rng.chance(0.7)) env.sayKey(a, "dodge", "shout"); }
      else if (a.state === "dodge" && a.st <= 0) a.state = a.spectate && env.show.on ? "spectate" : "walk";
      let want = a.spd * def.speed * (a.state === "dodge" ? 0.55 : 1) * (1 + 0.3 * a.coverAmt);
      a.sp = damp(a.sp, want, 3, dt);
      if (onRun) { followRun(a, env, dt, a.sp); a.yaw = dampAng(a.yaw, a.tyaw, 7, dt); }
      else {
        if (!a.hasTarget) a.hasTarget = pickTarget(a, env, 3, def.kid ? 9 : 14);
        const r = a.hasTarget ? wanderStep(a, env, dt, a.sp) : 1;
        if (r) { a.hasTarget = false; a.state = "idle"; a.st = 1 + env.rng.f() * 4; }
        freeOffsets(a, env, dt);
      }
      if (a.state === "walk" && a.noticed > env.ctx.time && !a.threat) { a.state = "watch"; a.st = 0.7; a.wave = false; }     // the player is about to speak to us
      else if (a.state === "walk" && !a.threat) {
        if (def.kid && a.chaseCool <= 0 && a.dCar < 11 && car.sp > 1.5 && car.sp < 10) { a.state = "chase"; a.st = 3 + env.rng.f() * 2.5; a.chaseCool = 16 + env.rng.f() * 12; env.sayKey(a, "wave", "shout"); env.sound("laugh", a); }
        else if (a.dCar < 14 && car.sp < 7 && a.waveT <= 0 && facingCar(a) && !def.bike) enterWatch(a, env);
        else if (a.st <= 0) { if (def.pauses && env.rng.chance(0.7)) { a.state = "idle"; a.st = 2 + env.rng.f() * 5; } else a.st = 6 + env.rng.f() * 10; }
        if (a.talk <= 0 && !def.chatty) { a.talk = 14 + env.rng.f() * 20; if (a.dCar < 30 && env.rng.chance(0.25)) env.sayKey(a, "joke", "joke"); }
      }
      break;
    }
    case "chase": {                                     // kids run after a slow tuk-tuk, whooping
      a.st -= dt; a.tx = car.x; a.tz = car.z;
      if (a.dCar > 3.2) { wanderStep(a, env, dt, 3.6, 9); a.sp = damp(a.sp, 3.6, 5, dt); } else a.sp = damp(a.sp, 0, 6, dt);
      if (a.hop === 0 && a.sp > 2) a.hopV = 1.4;
      freeOffsets(a, env, dt);
      if (a.threat && a.tc < 0.8) { startDodge(a, env); a.state = "dodge"; a.st = 1.0; a.hopV = 3.4; }
      else if (a.st <= 0 || a.dCar > 22 || car.sp > 11) { a.state = "walk"; a.st = 4 + env.rng.f() * 4; if (onRun) rejoinRun(a, env); }
      break;
    }
    case "idle": {
      a.st -= dt; a.sp = damp(a.sp, 0, 7, dt);
      if (onRun) { offsetStep(a, env, dt, a.hx, a.hz); a.x = a.hx + a.ox; a.z = a.hz + a.oz; } else freeOffsets(a, env, dt);
      if (a.threat && a.tc < a.reactT && !def.noDodge) { startDodge(a, env); a.state = "dodge"; a.st = 1.0; a.hopV = 3.2; if (env.rng.chance(0.6)) env.sayKey(a, "dodge", "shout"); }
      else if (a.dCar < 14 && car.sp < 7 && a.waveT <= 0 && facingCar(a)) enterWatch(a, env);
      else if (a.st <= 0) { a.state = "walk"; a.st = 6 + env.rng.f() * 10; if (onRun && env.rng.chance(0.3)) { a.dir = -a.dir; a.latOff = a.side * a.dir * Math.abs(a.latOff); } }
      break;
    }
    case "watch": {
      a.st -= dt; a.sp = damp(a.sp, 0, 7, dt);
      if (a.noticed > env.ctx.time) a.st = Math.max(a.st, 0.6);
      a.yaw = dampAng(a.yaw, yawOf(-a.rx, -a.rz), 4, dt);
      if (onRun) { offsetStep(a, env, dt, a.hx, a.hz); a.x = a.hx + a.ox; a.z = a.hz + a.oz; } else freeOffsets(a, env, dt);
      if (a.threat && a.tc < a.reactT && !def.noDodge) { startDodge(a, env); a.state = "dodge"; a.st = 1.0; a.hopV = 3.2; if (env.rng.chance(0.6)) env.sayKey(a, "dodge", "shout"); }
      else if (a.st <= 0 || a.dCar > 26) { a.state = "walk"; a.st = 5 + env.rng.f() * 8; }
      break;
    }
    case "startle": case "cheer": case "duck": {
      a.st += dt; a.sp = damp(a.sp, 0, 8, dt);
      if (onRun) { offsetStep(a, env, dt, a.hx, a.hz); a.x = a.hx + a.ox; a.z = a.hz + a.oz; } else freeOffsets(a, env, dt);
      const lim = a.state === "startle" ? 0.9 : a.state === "cheer" ? a.cheerT : 1.3;
      if (a.state === "cheer" && a.hop === 0 && a.st < lim - 0.3) a.hopV = 2.4;
      if (a.st >= lim) { if (a.spectate && env.show.on) { a.state = "spectate"; a.st = 0; } else { a.state = "walk"; a.st = 3 + env.rng.f() * 6; } }
      break;
    }
    case "spectate": {                                   // the Ramlila is on: stop and watch the figures, cheer at the bursts (see onEventPerson)
      a.sp = damp(a.sp, 0, 6, dt);
      if (onRun) { offsetStep(a, env, dt, a.hx, a.hz); a.x = a.hx + a.ox; a.z = a.hz + a.oz; } else freeOffsets(a, env, dt);
      if (a.threat && a.tc < a.reactT && !def.noDodge) { startDodge(a, env); a.state = "dodge"; a.st = 1.0; a.hopV = 3.2; }
      else if (!env.show.on || !a.spectate) { a.spectate = false; a.state = "walk"; a.st = 3 + env.rng.f() * 5; }
      break;
    }
    case "dust": {
      a.st -= dt; a.sp = damp(a.sp, 0, 8, dt);
      if (onRun) { a.x = a.hx + a.ox; a.z = a.hz + a.oz; }
      if (a.st > 1.1 && a.st < 1.2 && env.rng.chance(0.5)) env.sayKey(a, "dust", "say");
      if (a.st > 0.2 && env.rng.f() < dt * 6) env.fx.dust(a.x, a.y + 1.0 * a.scale, a.z, 1, { speed: 0.6, alpha: 0.3 });
      if (a.st <= 0) { a.state = "walk"; a.st = 3; }
      break;
    }
    default: a.state = "walk";
  }
  // cameos speak up whenever you are around, whether walking, standing or watching; a refused bubble is retried soon
  if (def.chatty && a.talk <= 0 && !a.threat && (a.state === "walk" || a.state === "idle" || a.state === "watch"))
    a.talk = a.dCar < 24 && env.sayKey(a, "joke", "say") ? 6 + env.rng.f() * 4 : 1;
  post(a, env, dt, a.state === "walk" ? 24 : 30);
}

// ---- static roles ---------------------------------------------------------------------------------------
function thinkStatic(a, env, dt) {
  const def = a.def, car = env.car, kind = def.kind;
  if (!pre(a, env, dt)) { post(a, env, dt, 0); return; }
  if (a.state !== "return") a.sp = damp(a.sp, 0, 8, dt);
  if (a.threat && a.tc < a.reactT && !a.seated && !def.noDodge && a.state !== "dodge") { startDodge(a, env); a.state = "dodge"; a.st = 1.0; a.hopV = 3.4; if (env.rng.chance(0.7)) env.sayKey(a, "dodge", "shout"); }
  if (a.state === "dodge") { a.st -= dt; freeOffsets(a, env, dt); if (a.st <= 0) a.state = a.homeState || "work"; }
  else if (a.state === "watch") {
    a.st -= dt; a.yaw = dampAng(a.yaw, yawOf(-a.rx, -a.rz), 3, dt);
    if (a.st <= 0 || a.dCar > 24) { a.state = a.homeState || "work"; }
  } else if (a.state === "startle" || a.state === "cheer" || a.state === "duck") {
    a.st += dt; const lim = a.state === "startle" ? 0.9 : a.state === "cheer" ? (a.cheerT || 2.5) : 1.3; if (a.st >= lim) a.state = a.homeState || "work";
  } else if (a.state === "dust") { a.st -= dt; if (a.st <= 0) a.state = "return"; }
  else if (a.state === "return") { if (walkHome(a, env, dt)) a.state = a.homeState || "work"; }
  else {
    // home behaviours: work loops, turn to face the car when it is near
    if (a.state !== a.homeState) a.state = a.homeState || "work";
    if (a.dCar < 16 && car.sp < 8 && a.waveT <= 0 && facingCarWide(a) && !a.noWave) { a.state = "watch"; a.st = 2.8 + env.rng.f() * 1.5; a.wave = env.rng.chance(0.8); a.waveT = 15 + env.rng.f() * 10; if (env.rng.chance(0.8)) env.sayKey(a, env.rng.chance(0.35) ? "joke" : "wave", env.rng.chance(0.35) ? "joke" : "say"); }
    if (kind === "priest") {                       // ring the hand bell in bursts; long and frequent at dawn and sunset (arati)
      const arati = env.phase === "dawn" || env.phase === "sunset", len = arati ? 9 : 4.2, gap = arati ? 3 : 8;
      a.ringT -= dt;
      if (a.ringT < 0 && a.ringT > -len) { a.work = damp(a.work, 1, 10, dt); a.ringPulse = (a.ringPulse || 0) - dt; if (a.ringPulse <= 0) { a.ringPulse = 0.55; env.sound("bell", a); } }
      else { a.work = damp(a.work, 0, 6, dt); if (a.ringT <= -len) a.ringT = gap + env.rng.f() * gap * 1.2; }
    }
  }
  if (kind === "sadhu") a.yaw = dampAng(a.yaw, a.yawHome + (a.state === "watch" ? a.look * 0.3 : 0), 3, dt);
  post(a, env, dt, 22);
  if (kind === "chaiwala") {
    a.work = damp(a.work, a.state === "watch" ? 0 : 1, 4, dt);
    if (a.stall && a.lod === 0 && (a.steamT = (a.steamT || 0) - dt) <= 0) { a.steamT = 0.2; env.fx.steam(a.stall.steam.x, a.stall.steam.y, a.stall.steam.z); }
  }
}
const facingCarWide = (a) => Math.abs(angDiff(yawOf(-a.rx, -a.rz), a.yaw)) < 2.6;

function onEventPerson(a, env, name, d) {
  if (a.bump || a.state === "dust" || (a.convo && a.convo.active)) return;
  if (name === "wave") {                                  // the player waved: wave back
    if (a.dCar < 20 && !a.def.seated && (a.state === "walk" || a.state === "idle" || a.state === "watch" || a.state === "work" || a.state === "pray" || a.state === "play" || a.state === "chase")) {
      a.state = "watch"; a.st = 2.6 + env.rng.f(); a.wave = true; a.waveT = 10; if (env.rng.chance(0.7)) env.sayKey(a, "wave", "say", true);
    }
  }
  else if (name === "honk") { if (a.dCar < 24 && env.rng.chance(a.def.kid ? 0.9 : 0.55)) { a.react = "startle"; a.honked = true; } }
  else if (name === "lightning") { if (!a.def.seated && env.rng.chance(0.4)) a.react = "duck"; }
  else if (name === "showStart") { const ar = env.arena; if (ar && !a.def.seated && Math.hypot(a.x - ar.x, a.z - ar.z) < 260) { a.spectate = true; if (a.think === thinkWalker) a.react = "spectate"; } }
  else if (name === "showEnd") { a.spectate = false; }
  else if (name === "burst") {
    if (a.spectate && env.time - a.lastCheer > 2.4 && env.rng.chance(a.def.kid ? 0.7 : 0.4)) { a.lastCheer = env.time; a.react = "cheer"; a.cheerKey = "show"; if (a.def.kid) env.sound("laugh", a); }
  }
  else if (name === "zone" || name === "cleared") { if (a.dCar < (name === "cleared" ? 90 : 30) && !a.def.seated) { a.react = "cheer"; a.cheerKey = name === "cleared" ? "cleared" : "cheer"; if (a.def.kid) env.sound("laugh", a); } }
}

// ------------------------------------------------------------------------------------------------ the chai stall (static prop)
function buildStall() {
  const b = rig(), M = (s, p, z, r, c, t) => b.P(0, s, "m", p, z, r, c, t), E = (s, p, z, r, c, t) => b.P(0, s, "e", p, z, r, c, t), G = (s, p, z, r, c) => b.P(0, s, "g", p, z, r, c);
  M("box", [0, 0.46, 0], [2.0, 0.92, 0.8], null, "wood"); M("box", [0, 0.95, 0], [2.12, 0.07, 0.92], null, "woodLight"); M("box", [0, 0.5, -0.405], [1.7, 0.46, 0.02], null, "yellow");
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) M("cyl", [sx * 1.0, 1.2, sz * 0.46], [0.07, 2.4, 0.07], null, "wood");
  for (let k = 0; k < 7; k++) { M("box", [-1.2 + k * 0.4, 2.42, -0.02], [0.4, 0.07, 1.72], [0.16, 0, 0], k % 2 ? "cream" : "saffron"); M("sph", [-1.2 + k * 0.4, 2.3, -0.9], [0.2, 0.14, 0.2], null, k % 2 ? "cream" : "saffron"); }
  M("box", [0, 1.62, 0.56], [1.9, 0.05, 0.3], null, "wood"); M("box", [0, 1.16, 0.6], [1.9, 0.05, 0.3], null, "wood");
  for (let k = 0; k < 4; k++) { M("cyl", [-0.7 + k * 0.45, 1.74, 0.56], [0.2, 0.2, 0.2], null, "glassJar"); M("cyl", [-0.7 + k * 0.45, 1.86, 0.56], [0.22, 0.05, 0.22], null, k % 2 ? "red" : "yellow"); }
  M("box", [0.62, 1.1, 0.08], [0.55, 0.26, 0.42], null, "dark"); E("box", [0.62, 1.24, 0.08], [0.38, 0.03, 0.28], null, "ember*2.6", "ember");
  G("cyl", [0.62, 1.4, 0.08], [0.32, 0.3, 0.32], null, 0xc9ccd2); G("sph", [0.62, 1.56, 0.08], [0.14, 0.09, 0.14], null, 0xc9ccd2); G("cone", [0.82, 1.5, 0.08], [0.08, 0.22, 0.08], [0, 0, -1.0], 0xc9ccd2); G("tor", [0.62, 1.55, 0.08], [0.26, 0.04, 0.26], [Math.PI / 2, 0, 0], 0xc9ccd2);
  M("cyl", [-0.55, 0.995, -0.12], [0.55, 0.02, 0.42], null, "cream"); for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; M("cyl", [-0.55 + Math.cos(a) * 0.14, 1.04, -0.12 + Math.sin(a) * 0.1], [0.055, 0.08, 0.055], null, "glassJar"); E("cyl", [-0.55 + Math.cos(a) * 0.14, 1.05, -0.12 + Math.sin(a) * 0.1], [0.045, 0.05, 0.045], null, "tea"); }
  for (let k = 0; k < 3; k++) M("pillL", [-0.85 + k * 0.09, 2.0, -0.78], [0.07, 0.36, 0.07], [0.35 + k * 0.1, 0, 0.1 * k], "banana");
  E("sph", [-0.85, 2.18, -0.55], [0.15, 0.17, 0.15], null, "bulb*3.2", "bulb"); E("sph", [0.85, 2.18, 0.4], [0.12, 0.14, 0.12], null, "bulb*2.6");
  M("box", [1.15, 0.28, -0.2], [0.34, 0.34, 0.34], null, "red"); M("box", [-1.15, 0.28, -0.1], [0.3, 0.3, 0.3], null, "wood");
  return compile(b);
}
function buildFire() {
  const b = rig(), M = (s, p, z, r, c) => b.P(0, s, "m", p, z, r, c), E = (j, s, p, z, c, t) => b.P(j, s, "e", p, z, null, c, t);
  for (let k = 0; k < 7; k++) { const a = (k / 7) * TAU; M("sph", [Math.cos(a) * 0.36, 0.07, Math.sin(a) * 0.36], [0.2, 0.15, 0.2], null, "stone"); }
  M("pillL", [0, 0.1, 0], [0.09, 0.62, 0.09], [0.0, 0.5, Math.PI / 2 - 0.1], "log"); M("pillL", [0, 0.12, 0], [0.09, 0.62, 0.09], [0.0, -0.9, Math.PI / 2 + 0.12], "log");
  const f = b.J("flame", 0, [0, 0.12, 0]), f2 = b.J("flame2", 0, [0.06, 0.1, 0.05]), f3 = b.J("flame3", 0, [-0.07, 0.1, -0.04]);
  E(f, "cone", [0, 0.2, 0], [0.26, 0.5, 0.26], "flame*2.6"); E(f2, "cone", [0, 0.15, 0], [0.18, 0.36, 0.18], "flame*3"); E(f3, "cone", [0, 0.13, 0], [0.16, 0.3, 0.16], "core*3"); E(f, "sph", [0, 0.06, 0], [0.34, 0.14, 0.34], "core*2.4");
  return compile(b);
}
function signTexture(THREE_, text, sub) {
  const c = document.createElement("canvas"); c.width = 512; c.height = 190; const g = c.getContext("2d");
  g.fillStyle = "#ffd60a"; g.fillRect(0, 0, 512, 190); g.strokeStyle = "#0a0a0a"; g.lineWidth = 12; g.strokeRect(6, 6, 500, 178);
  g.fillStyle = "#0a0a0a"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = '112px "Anton", "Permanent Marker", Impact, sans-serif'; g.fillText(text, 256, 82);
  g.font = '700 34px ui-monospace, Menlo, Consolas, monospace'; g.fillText(sub, 256, 152);
  const t = new THREE_.CanvasTexture(c); t.colorSpace = THREE_.SRGBColorSpace; return t;
}

// ------------------------------------------------------------------------------------------------ kids' ball game
function buildBall() {
  const b = rig();
  b.P(0, "sph", "m", [0, 0, 0], [0.27, 0.27, 0.27], null, "ball"); b.P(0, "tor", "m", [0, 0, 0], [0.275, 0.05, 0.275], [0, 0, 0], "ballBand"); b.P(0, "tor", "m", [0, 0, 0], [0.275, 0.05, 0.275], [Math.PI / 2, 0, 0.6], "ballBand");
  return compile(b);
}

// ------------------------------------------------------------------------------------------------ spawning
export function spawnPeople(env) {
  const { nav, rng, kit } = env, q = env.pop, out = [];
  const N = (n) => Math.max(1, Math.round(n * q));
  const used = env.used || (env.used = []);
  const free = (x, z, r) => { for (const u of used) if ((u.x - x) ** 2 + (u.z - z) ** 2 < r * r) return false; return true; };
  const claim = (x, z) => used.push({ x, z });
  const yawTo = (x, z, tx, tz) => yawOf(tx - x, tz - z);
  const zoneOf = (re) => nav.zone(re);
  const roadRuns = nav.runs.filter((r) => r.kind !== "loop");

  // ---- walkers spread over the path network
  const place = (key, count, o = {}) => {
    for (let n = 0; n < count; n++) {
      const run0 = o.runs && o.runs.length ? o.runs : roadRuns; if (!run0.length) return;
      let spot = null;
      for (let k = 0; k < 40 && !spot; k++) {
        const r = rng.pick(run0), s = rng.f() * r.len; nav.sampleRun(r, s, tmp);
        if (nav.blocked(tmp.x, tmp.z, 0.8) || !free(tmp.x, tmp.z, o.gap || 13)) continue;
        if (Math.hypot(tmp.x - env.spawn.x, tmp.z - env.spawn.z) < 22) continue;
        spot = { r, s, x: tmp.x, z: tmp.z };
      }
      if (!spot) continue;
      const a = makePerson(env, o.keys ? rng.pick(o.keys) : key, spot.x, spot.z, 0, { idx: n });
      assignRun(a, spot.r, spot.s, rng.chance(0.5) ? 1 : -1); a.state = "walk"; a.st = rng.range(2, 12);
      followRun(a, env, 0, 0); a.yaw = a.tyaw; a.homeState = "walk"; claim(spot.x, spot.z); out.push(a);
    }
  };
  const tmp = { x: 0, z: 0, tx: 0, tz: 0, seg: 0 };

  // pradakshina: devotees circle the big temples (closed loops)
  for (const lp of nav.loops) {
    const n = N(2);
    for (let k = 0; k < n; k++) {
      const key = rng.chance(0.55) ? "devotee" : "devoteeF", s = (k / n + rng.f() * 0.2) * lp.run.len; nav.sampleRun(lp.run, s, tmp);
      const a = makePerson(env, key, tmp.x, tmp.z, 0); assignRun(a, lp.run, s, 1); a.state = "walk"; a.st = rng.range(4, 14); a.dir = 1; a.latOff = 0;
      followRun(a, env, 0, 0); a.yaw = a.tyaw; a.homeState = "walk"; claim(tmp.x, tmp.z); out.push(a);
    }
  }
  const roadDevotees = nav.loops.length ? N(3) : N(6); place("devotee", roadDevotees, { keys: ["devotee", "devoteeF"] });
  place("womanHead", N(3), {}); place("womanHip", N(2), {}); place("aunty", N(3), {}); place("uncle", N(2), {}); place("elder", N(1), {});
  place("kid", N(3), {});
  const bigRoads = roadRuns.filter((r) => r.width >= 4 && r.len > 50);
  if (bigRoads.length) place("cyclist", N(2), { runs: bigRoads, gap: 40 });

  // ---- chai stall near the plaza / first big open space
  try { spawnChai(env, out, used); } catch (e) { console.error("[life] chai stall", e); }
  // ---- priest at the gateway, sadhu by the cave / banyan, devotees at shrines
  try {
    const gate = zoneOf(/gopuram|gate/i) || zoneOf(/mandapa/i), sum = zoneOf(/shikhara|sanctum/i);
    const shrine = zoneOf(/roadside|shrine/i), falls = zoneOf(/waterfall/i);
    for (const [zn, key] of [[gate, "priest"], [sum, "priest"], [shrine && shrine !== sum ? shrine : null, "priest"]]) {
      if (!zn) continue;
      const sp = nav.spot({ cx: zn.x, cz: zn.z, minR: zn.radius + 1.2, maxR: zn.radius + 6, roadMin: 1.2, roadMax: 5, tries: 80, avoid: used, avoidR: 6 });
      if (!sp) continue;
      const a = makePerson(env, key, sp.x, sp.z, yawTo(sp.x, sp.z, zn.x, zn.z)); a.state = "work"; a.homeState = "work"; a.work = 0; a.ringT = 2 + rng.f() * 5; claim(sp.x, sp.z); out.push(a);
      env.addLamp(sp.x - Math.sin(a.yaw) * 0.5 - Math.cos(a.yaw) * 0.25, a.y + 1.2, sp.z - Math.cos(a.yaw) * 0.5 + Math.sin(a.yaw) * 0.25, { color: 0xffa640, intensity: 0.55, distance: 5, flicker: 0.5, glow: 0.4 });
      // a couple of praying devotees beside him
      for (let k = 0; k < N(4); k++) {
        const s2 = nav.spot({ cx: sp.x, cz: sp.z, minR: 1.6, maxR: 5.5, roadMin: 0.6, tries: 40, avoid: used, avoidR: 1.6 });
        if (!s2) continue; const d = makePerson(env, rng.chance(0.5) ? "prayM" : "prayF", s2.x, s2.z, yawTo(s2.x, s2.z, zn.x, zn.z));
        d.state = "pray"; d.homeState = "pray"; d.work = 0.6 + rng.f() * 0.4; claim(s2.x, s2.z); out.push(d);
      }
    }
    for (const cave of [zoneOf(/cave/i) || zoneOf(/banyan/i), falls]) {
      if (!cave) continue;
      const sp = nav.spot({ cx: cave.x, cz: cave.z, minR: cave.radius + 2, maxR: cave.radius + 9, roadMin: 2.5, tries: 100, avoid: used, avoidR: 6 });
      if (sp) {
        const a = makePerson(env, "sadhu", sp.x, sp.z, yawTo(sp.x, sp.z, cave.x, cave.z)); a.state = "sit"; a.homeState = "sit"; a.yawHome = a.yaw; claim(sp.x, sp.z); out.push(a);
        const fx = sp.x - Math.sin(a.yaw) * 1.05, fz = sp.z - Math.cos(a.yaw) * 1.05, fy = nav.H(fx, fz);
        env.addLamp(fx, fy + 0.45, fz, { color: 0xff8a2a, intensity: 0.95, distance: 8, flicker: 0.6 });
        const fire = kit.spawn(buildFire(), { stone: 0x5a5448, log: 0x3a2616, flame: 0xff7a1a, core: 0xffd23a });
        fire.root.x = fx; fire.root.y = fy; fire.root.z = fz; env.props.push({ pup: fire, flicker: true, x: fx, y: fy, z: fz });
      }
    }
  } catch (e) { console.error("[life] roles", e); }
  // ---- devotees at the river ghat, lighting diyas at the water's edge
  try {
    const gh = zoneOf(/ghat/i);
    if (gh) {
      const wd = (x, z, d) => { for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU; if (nav.isWater(x + Math.cos(a) * d, z + Math.sin(a) * d)) return a; } return null; };
      for (let k = 0; k < N(4); k++) {
        const sp = nav.spot({ cx: gh.x, cz: gh.z, minR: 3, maxR: 16, roadMin: 0.8, pad: 1.0, tries: 160, avoid: used, avoidR: 2.4, ok: (x, z) => wd(x, z, 4.2) !== null });
        if (!sp) continue;
        const wa = wd(sp.x, sp.z, 4.2), yaw = yawOf(Math.cos(wa), Math.sin(wa));
        const a = makePerson(env, k % 2 ? "devotee" : "devoteeF", sp.x, sp.z, yaw); a.think = thinkStatic; a.state = "work"; a.homeState = "work"; a.noWave = false; claim(sp.x, sp.z); out.push(a);
        env.addLamp(sp.x - Math.sin(yaw) * 0.55, a.y + 1.15, sp.z - Math.cos(yaw) * 0.55, { color: 0xffa640, intensity: 0.5, distance: 5, flicker: 0.5, glow: 0.4 });
      }
    }
  } catch (e) { console.error("[life] ghat", e); }
  // ---- kids playing ball
  try { spawnBallGame(env, out, used); } catch (e) { console.error("[life] ball game", e); }
  // ---- the evening crowd around the Ramlila arena
  try { spawnSpectators(env, out, used); } catch (e) { console.error("[life] spectators", e); }
  // ---- cameo characters: ordinary walkers on the path network, one of each
  for (const c of CAMEOS) {
    try {
      DEFS[c.id] = c.def;
      const before = out.length;
      for (const gap of [12, 6, 2]) { if (out.length === before) place(c.id, 1, { gap }); }
      if (out.length > before && c.create) {
        const fx = c.create(env, out[before]);
        if (fx && fx.update) env.hooks.push(fx.update);
        if (fx && fx.dispose) env.disposers.push(fx.dispose);
      }
    } catch (e) { console.error("[life] cameo " + c.id, e); }
  }
  return out;
}

// A small crowd that gathers around the Ramlila maidan in the evening: on bleacher steps if the world built any, otherwise along the sides
// of the arena, never in the line of sight between the two plinths. They turn to the arena and cheer during the show.
function spawnSpectators(env, out, used) {
  const { nav, rng } = env, ar = env.arena; if (!ar) return;
  const want = Math.max(5, Math.round(14 * env.pop)), hl = ar.halfLength || ar.radius || 60, hw = ar.halfWidth || hl * 0.4;
  const fx = -Math.sin(ar.yaw || 0), fz = -Math.cos(ar.yaw || 0), sx = -fz, sz = fx;                 // arena axis (ravana -> ram) and its perpendicular
  const at = (u, v) => ({ x: ar.x + fx * u + sx * v, z: ar.z + fz * u + sz * v });
  const seats = [], ground = [];
  // bleacher tiers: scan the two long sides for flat raised stone (the world builds three low tiers there)
  for (const dir of [-1, 1]) for (let v = hw - 4.6; v <= hw - 0.4; v += 0.5) for (let u = -hl + 10; u <= hl - 10; u += 0.7) {
    const p = at(u, dir * v), top = nav.surfaceTop(p.x, p.z, 0.25, 3.2);
    if (top !== null && nav.freeOf(p.x, p.z, 0.42, top)) seats.push({ x: p.x, z: p.z, y: top });
  }
  if (seats.length < want * 2) {                                                  // no bleachers (yet): stand along the sides of the field instead
    for (let k = 0; k < 600 && ground.length < 120; k++) {
      const u = (rng.f() * 2 - 1) * (hl - 12), v = (rng.chance(0.5) ? 1 : -1) * (hw - 3 - rng.f() * 8), p = at(u, v);
      if (Math.abs(u) < hl * 0.5 + 14 && Math.abs(v) < 14) continue;
      if (nav.walkable(p.x, p.z, 0.7) && nav.freeOf(p.x, p.z, 0.45)) ground.push({ x: p.x, z: p.z, y: nav.H(p.x, p.z) });
    }
  }
  const pool = seats.length >= want ? seats : seats.concat(ground), picked = [];
  const taken = (c) => picked.some((q) => (q.x - c.x) ** 2 + (q.z - c.z) ** 2 < 1.15 * 1.15) || used.some((q) => (q.x - c.x) ** 2 + (q.z - c.z) ** 2 < 1.5 * 1.5);
  let guard = 0;
  while (picked.length < want && pool.length && guard++ < 400) {                  // little groups: a seat plus its neighbours
    const c = pool[(rng.f() * pool.length) | 0]; if (taken(c)) continue; picked.push(c);
    const near = pool.filter((q) => q !== c && (q.x - c.x) ** 2 + (q.z - c.z) ** 2 < 4.2 * 4.2 && !taken(q)).sort(() => rng.f() - 0.5);
    for (const q of near.slice(0, rng.int(3))) if (picked.length < want && !taken(q)) picked.push(q);
  }
  picked.forEach((c, i) => {
    const key = i % 5 === 4 ? "watcherK" : i % 2 ? "watcherF" : "watcherM", yaw = yawOf(ar.x - c.x, ar.z - c.z) + (rng.f() - 0.5) * 0.5;
    const a = makePerson(env, key, c.x, c.z, yaw); a.y = c.y; a.gy = c.y; a.actKey = "spectator"; a.state = "work"; a.homeState = "work"; a.noWave = rng.chance(0.6); a.yawHome = yaw; a.hx0 = c.x; a.hz0 = c.z; out.push(a);
  });
}

function spawnChai(env, out, used) {
  const { nav, rng, kit } = env;
  const pz = nav.zone(/bridge|plaza|avenue/i);
  const cx = pz ? pz.x : 0, cz = pz ? pz.z : 10;
  let best = null;
  for (let k = 0; k < 220 && !best; k++) {
    const a = rng.f() * TAU, d = 9 + rng.f() * 12, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
    if (!nav.walkable(x, z, 3.2) || nav.roadDist(x, z) < 2.0 || nav.roadDist(x, z) > 9) continue;
    if (!nav.walkable(x + 2, z, 1.2) || !nav.walkable(x - 2, z, 1.2) || !nav.walkable(x, z + 2, 1.2) || !nav.walkable(x, z - 2, 1.2)) continue;
    if (Math.hypot(x - env.spawn.x, z - env.spawn.z) < 25) continue;
    best = { x, z };
  }
  if (!best) return;
  // face the nearest road point
  let ry = 0, bd = 1e9;
  for (let r = 0; r < nav.nWorldRuns; r++) { const run = nav.runs[r]; for (let i = 0; i < run.n; i += 2) { const d = (run.x[i] - best.x) ** 2 + (run.z[i] - best.z) ** 2; if (d < bd) { bd = d; ry = yawOf(run.x[i] - best.x, run.z[i] - best.z); } } }
  const spec = buildStall();
  const pal = { wood: 0x4a321f, woodLight: 0x8a6238, yellow: 0xffd60a, cream: 0xefe9d6, saffron: 0xff8a1f, glassJar: 0xdde6ea, red: 0xc2271a, dark: 0x1a1512, ember: 0xff5a14, tea: 0xe08a2a, banana: 0xf2c819, bulb: 0xffd890 };
  const pup = kit.spawn(spec, pal);
  const y = nav.H(best.x, best.z);
  const stall = { pup, x: best.x, y, z: best.z, yaw: ry, spec };
  env.props.push(stall);
  env.addStatic(env.RAPIER.ColliderDesc.cuboid(1.35, 0.62, 0.56).setTranslation(best.x, y + 0.62, best.z).setRotation({ x: 0, y: Math.sin(ry / 2), z: 0, w: Math.cos(ry / 2) }), "wood");
  const r = pup.root; r.x = best.x; r.y = y; r.z = best.z; r.yaw = ry; r.s = 1.3;
  // sign board
  const tex = signTexture(THREE, "CHAI", "sudo make chai");
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.46), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, side: THREE.DoubleSide }));
  const cs = Math.cos(ry), sn = Math.sin(ry), sc = 1.3; // local (x,z) -> world: Ry(yaw)
  const lw = (lx, ly, lz) => ({ x: best.x + (lx * cs + lz * sn) * sc, y: y + ly * sc, z: best.z + (-lx * sn + lz * cs) * sc });
  const sp = lw(0, 1.98, -0.9); sign.position.set(sp.x, sp.y, sp.z); sign.rotation.y = ry; sign.rotation.x = -0.12; sign.scale.setScalar(1.3); env.group.add(sign);
  env.disposers.push(() => { env.group.remove(sign); sign.geometry.dispose(); sign.material.dispose(); tex.dispose(); });
  stall.steam = lw(0.82, 1.62, 0.08); stall.bulb = lw(-0.85, 2.18, -0.55);
  env.addLamp(stall.bulb.x, stall.bulb.y, stall.bulb.z, { color: 0xffb347, intensity: 1.25, distance: 12, flicker: 0.3 });
  const em = lw(0.62, 1.26, 0.08); env.addLamp(em.x, em.y, em.z, { color: 0xff7a2a, intensity: 0.5, distance: 5, flicker: 0.7, glow: 0.5 });
  used.push({ x: best.x, z: best.z }); used.push({ x: best.x, z: best.z });
  // the chaiwala behind the counter, customers in front
  const behind = lw(0, 0, 0.95), a = makePerson(env, "chaiwala", behind.x, behind.z, ry);
  a.y = y; a.gy = y; a.state = "work"; a.homeState = "work"; a.waveT = 3; out.push(a); a.stall = stall;
  a.yaw = ry; a.yawHome = ry;                                            // faces the customers (the counter's -Z side)
  for (let k = 0; k < 2; k++) {
    const f = lw(-0.6 + k * 1.3, 0, -1.55), c = makePerson(env, "customer", f.x, f.z, ry);
    c.state = "work"; c.homeState = "work"; c.yaw = yawOf(best.x - f.x, best.z - f.z); c.noWave = k === 1; out.push(c);
  }
}

function spawnBallGame(env, out, used) {
  const { nav, rng, kit } = env;
  const pz = nav.zone(/ghat|lotus|pavilion/i) || nav.zone(/torana|banyan/i);
  const cx = pz ? pz.x : 0, cz = pz ? pz.z : 10;
  let c = null;
  for (let k = 0; k < 200 && !c; k++) { const sp = nav.spot({ cx, cz, minR: (pz ? pz.radius : 6) + 2, maxR: 22, roadMin: 1.5, tries: 1, avoid: used, avoidR: 8 }); if (sp && nav.walkable(sp.x + 3, sp.z, 0.8) && nav.walkable(sp.x - 3, sp.z + 2, 0.8) && nav.walkable(sp.x, sp.z - 3, 0.8)) c = sp; }
  if (!c) return;
  const ball = kit.spawn(buildBall(), { ball: 0xf6e7b0, ballBand: 0xc2271a });
  const kids = [];
  const nk = Math.max(2, Math.round(3 * env.pop));
  for (let k = 0; k < nk; k++) {
    const a0 = (k / nk) * TAU + 0.4, x = c.x + Math.cos(a0) * 2.7, z = c.z + Math.sin(a0) * 2.7;
    const kid = makePerson(env, "kid", x, z, yawOf(c.x - x, c.z - z), { scale: 1 }); kid.state = "play"; kid.homeState = "play"; kid.def = Object.assign({}, kid.def, { play: true }); kid.noWave = false; kids.push(kid); out.push(kid); kid.think = thinkKid; kid.game = null;
  }
  used.push({ x: c.x, z: c.z });
  const game = { ball, kids, x: c.x, y: nav.H(c.x, c.z), z: c.z, holder: 0, st: "wait", t: 1.2, dur: 1, from: { x: 0, y: 0, z: 0 }, to: { x: 0, y: 0, z: 0 }, roll: 0 };
  const g0 = kids[0]; game.bx = g0.x - Math.sin(g0.yaw) * 0.45; game.bz = g0.z - Math.cos(g0.yaw) * 0.45; game.by = nav.H(game.bx, game.bz) + 0.135;
  for (const k of kids) k.game = game;
  env.hooks.push((dt) => stepBall(game, env, dt));
  env.props.push({ pup: ball, ball: true, game });
}
function stepBall(g, env, dt) {
  const kids = g.kids, r = g.ball.root, nav = env.nav;
  let kid = kids[g.holder];
  if (kid.away) { const nx = kids.findIndex((k) => !k.away); if (nx < 0) { if (!g.ball.hidden) g.ball.hide(); return; } g.holder = nx; kid = kids[nx]; g.t = 1; g.st = "wait"; }     // some kids have gone home for the night
  const near = kid.lod === 0 || kids.some((k) => k.lod === 0);
  if (!near) return;
  g.t -= dt;
  if (g.st === "wait") {
    const hx = kid.x - Math.sin(kid.yaw) * 0.5, hz = kid.z - Math.cos(kid.yaw) * 0.5;
    g.bx += (hx - g.bx) * Math.min(1, dt * 6); g.bz += (hz - g.bz) * Math.min(1, dt * 6); g.by = nav.H(g.bx, g.bz) + 0.135;
    if (g.t <= 0 && kid.state === "play") {
      const others = kids.filter((k, i) => !k.away && i !== g.holder); if (!others.length) return;
      const tgt = others[(Math.random() * others.length) | 0];
      kid.kickT = 0.45; g.st = "kick"; g.t = 0.2; g.next = kids.indexOf(tgt); kid.yaw = yawOf(tgt.x - kid.x, tgt.z - kid.z);
    }
  } else if (g.st === "kick") {
    if (g.t <= 0) {
      const tgt = kids[g.next]; g.st = "fly"; g.t = 0; g.dur = 0.9 + Math.hypot(tgt.x - g.bx, tgt.z - g.bz) * 0.08;
      g.from.x = g.bx; g.from.y = g.by; g.from.z = g.bz; g.to.x = tgt.x - Math.sin(tgt.yaw) * 0.4; g.to.z = tgt.z - Math.cos(tgt.yaw) * 0.4; g.to.y = nav.H(g.to.x, g.to.z) + 0.135; g.fly = 0;
      env.sound("thud", kid); if (Math.random() < 0.3) env.sayKey(kid, "cheer", "say");
    }
  } else if (g.st === "fly") {
    g.fly += dt; const u = Math.min(1, g.fly / g.dur);
    g.bx = g.from.x + (g.to.x - g.from.x) * u; g.bz = g.from.z + (g.to.z - g.from.z) * u; g.by = g.from.y + (g.to.y - g.from.y) * u + Math.sin(u * Math.PI) * 1.1;
    if (u >= 1) { g.st = "wait"; g.t = 1.4 + Math.random() * 1.6; g.holder = g.next; env.fx.dust(g.bx, g.to.y, g.bz, 2, { speed: 0.8, alpha: 0.25 }); }
  }
  r.x = g.bx; r.y = g.by; r.z = g.bz; r.pitch = (r.pitch || 0) + dt * 7; r.s = 1; g.ball.write();
}
function thinkKid(a, env, dt) {
  const def = a.def, car = env.car;
  if (!pre(a, env, dt)) { post(a, env, dt, 0); return; }
  if (a.state !== "return") a.sp = damp(a.sp, 0, 8, dt);
  if (a.threat && a.tc < a.reactT && a.state !== "dodge") { startDodge(a, env); a.state = "dodge"; a.st = 1.0; a.hopV = 3.4; if (env.rng.chance(0.7)) env.sayKey(a, "dodge", "shout"); }
  if (a.state === "dodge") { a.st -= dt; freeOffsets(a, env, dt); if (a.st <= 0) a.state = "play"; }
  else if (a.state === "startle" || a.state === "cheer" || a.state === "duck") { a.st += dt; freeOffsets(a, env, dt); const lim = a.state === "startle" ? 0.9 : a.state === "cheer" ? (a.cheerT || 2.5) : 1.3; if (a.st >= lim) a.state = a.spectate && env.show.on ? "spectate" : "play"; }
  else if (a.state === "dust") { a.st -= dt; if (a.st <= 0) a.state = "return"; }
  else if (a.state === "return") { if (walkHome(a, env, dt)) a.state = "play"; }
  else if (a.state === "watch") { a.st -= dt; a.yaw = dampAng(a.yaw, yawOf(-a.rx, -a.rz), 4, dt); if (a.st <= 0 || a.dCar > 24) a.state = "play"; }
  else if (a.spectate && env.show.on) { a.state = "spectate"; freeOffsets(a, env, dt); }
  else {
    a.state = "play";
    if (a.game) a.yaw = dampAng(a.yaw, yawOf(a.game.bx - a.x, a.game.bz - a.z), 4, dt);
    if (a.dCar < 16 && car.sp < 9 && a.waveT <= 0 && !a.threat) { a.state = "watch"; a.st = 2.5 + env.rng.f() * 1.5; a.wave = true; a.waveT = 14 + env.rng.f() * 8; env.sayKey(a, "wave", "shout"); }
    freeOffsets(a, env, dt);
  }
  post(a, env, dt, 22);
}

export { thinkWalker, thinkStatic, thinkKid, onEventPerson, render as renderPerson, DEFS as PERSON_DEFS };

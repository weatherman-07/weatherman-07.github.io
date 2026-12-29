// Pandits (owner: life agent): the priest-scholars who hand over the writeups, one per zone (CONTRACT round 4). Each has his own rig
// (white dhoti and angavastram in a personal accent colour, sacred thread, tilak, sikha or turban, beard, round glasses on a few) and
// carries a palm-leaf manuscript. They idle reading, look up and step out with a namaste when the car approaches, hold the manuscript
// out and speak on `zone:enter`, bless first discoveries with a raised palm, nod on revisits, cheer on `cleared` and during the show.
// A pandit is a sensor: no collider, never bumped, never pushed. `ctx.life.pandits = [{name, zoneIndex, x, y, z}]` is read by the UI.
import { buildHuman, humanPalette, HJ } from "./life-human.js";
import { makeAgent, groundUpdate, senseCar, lookAtCar, applyRoot } from "./life-agent.js";
import { clamp, damp, dampAng, angDiff, yawOf, TAU, lerp } from "./life-util.js";

// name, accent (angavastram / dhoti border), look: [hat, beard, glasses, belly, tilak, skin]
const ROSTER = [
  ["Pandit Shastri", 0xc2271a, "tuft", "short", true, true, "shaiva", 0x9a6a45],
  ["Pandit Iyer", 0x2c5be0, "turban", "long", false, false, "vaishnava", 0x7a4b32],
  ["Pandit Bhatt", 0xff8a1f, "tuft", "none", false, false, "shaiva", 0xa06c46],
  ["Pandit Acharya", 0x14a06a, "turban", "short", true, false, "shaiva", 0x8a5a3c],
  ["Pandit Joshi", 0xd81b60, "tuft", "long", false, true, "vaishnava", 0xb07a4f],
  ["Pandit Nambudiri", 0x7b3fd0, "tuft", "none", false, false, "shaiva", 0xb98558],
  ["Pandit Tripathi", 0x00a3b0, "turban", "none", true, true, "vaishnava", 0x92603f],
  ["Pandit Dikshit", 0xe9b800, "tuft", "short", false, false, "shaiva", 0x6d4430],
  ["Pandit Rao", 0x8a1c2b, "turban", "long", false, false, "vaishnava", 0x9b6a45],
  ["Pandit Murthy", 0x1e7f8c, "tuft", "short", true, false, "shaiva", 0xa87048],
  ["Pandit Vyas", 0xe0407a, "tuft", "long", false, true, "vaishnava", 0x7a4b32],
  ["Pandit Krishnan", 0x3b6fd8, "turban", "none", false, false, "shaiva", 0x8d5a3b],
  ["Pandit Mishra", 0xf06a1a, "tuft", "short", false, false, "vaishnava", 0xb07a4f],
  ["Pandit Sundaram", 0x4caf50, "tuft", "none", true, false, "shaiva", 0x9a6a45],
  ["Pandit Govind", 0x9c27b0, "turban", "short", false, true, "shaiva", 0x6d4430],
  ["Pandit Narayan", 0xd9a02a, "tuft", "long", false, false, "vaishnava", 0xa06c46],
  ["Pandit Venkat", 0x0097a7, "turban", "none", true, false, "shaiva", 0x8a5a3c],
  ["Pandit Ganesh", 0xb71c1c, "tuft", "short", false, false, "vaishnava", 0x92603f],
];

const LINES = {
  enter: ["Namaste! A writeup for you, beta.", "Take it, take it, it is a good one.", "Mind the kernel, beta.", "I am {n}. Please, read this one.", "Fresh from the scroll. Handle with care!", "Namaste! Knowledge shared is knowledge doubled."],
  joke: ["Have you rotated your keys today?", "sudo give-writeup --beta", "No bugs were harmed in this scroll.", "Never click unknown links, beta."],
  bless: ["Ayushman bhava, beta!", "May your uptime be eternal.", "May your logs always be clean.", "Go well. Patch often!"],
  revisit: ["Back again? Good, good.", "Read it again, beta.", "Still patched, I hope?", "A returning scholar. Wah!"],
  greet: ["Namaste!", "Come, come, beta.", "Welcome, welcome!", "Om... namaste."],
  cleared: ["The storm has passed!", "Dawn! It is all in the writeups.", "Wah, wah! We did it, beta."],
  show: ["Jai Shri Ram!", "Wah! What a sight.", "Vijayadashami ki jai!", "Beautiful, beautiful."],
};
const KEYS = ["read", "present", "raise", "namaste", "bless"];
// arm keyframes solved offline for the human rig: right arm [shoulder rx, shoulder rz, elbow rx] (the left mirrors rz), manuscript [x, y, z, rx, ry, rz]
const KF = {
  read: { R: [0.12, -0.18, 1.88], ms: [0, 0.37, -0.3, 0.7, 0, 0] },
  present: { R: [0.96, -0.06, 0.88], ms: [0, 0.44, -0.5, -1.0, 0, 0] },
  raise: { R: [2.48, -0.1, 0.8], ms: [0, 1.02, -0.12, -0.5, 0, 0] },
  namaste: { R: [0.2, -0.82, 1.72], ms: [-0.3, 0.1, -0.02, 0, 0, 1.5] },
  bless: { R: [1.36, 0.42, 1.68], L: [-0.04, -0.06, 1.84], ms: [-0.12, 0.28, -0.28, 0.5, 0, 0.5] },
};
const specCache = new Map();
const DEF = { kind: "pandit", generic: false, lines: LINES, headY: 1.95, radius: 0.4, sensor: true, speed: 1.15 };

function makePandit(env, idx, x, y, z, yaw, lect) {
  const R = ROSTER[idx % ROSTER.length], rng = env.rng;
  const [name, accent, hat, beard, glasses, belly, tilak, skin] = R;
  const opts = { outfit: "dhoti", hold: "none", hair: "none", hat, beard: beard === "none" ? false : beard, belly, bare: true, pandit: { glasses, tilak }, bangles: false, stache: beard === "none" && rng.chance(0.5) };
  const key = [hat, beard, glasses ? 1 : 0, belly ? 1 : 0, tilak].join("|");
  let spec = specCache.get(key); if (!spec) specCache.set(key, spec = buildHuman(opts));
  const pal = humanPalette(rng, { outfit: "dhoti", bare: true, skin, grey: beard === "long" });
  Object.assign(pal, { skin, top: skin, sleeve: skin, arm: skin, legs: skin, foot: skin, bottom: 0xf4efe0, hair: 0x16110d, beard: beard === "long" ? 0xe9e4d8 : beard === "short" ? (rng.chance(0.5) ? 0xcfc9bc : 0x2a2420) : 0x2a2420, turban: rng.chance(0.6) ? 0xf2eee2 : accent, accent, accent2: 0xffd54a, red: 0xc2271a, white: 0xf2eee2, wood: 0x4a2f1b, leaf: 0xe8d9a0, leaf2: 0xd2bf80, cord: 0xb3202a, frame: 0x2a2018, dark: 0x120d0a });
  const pup = env.kit.spawn(spec, pal);
  const a = makeAgent(env, Object.assign({}, DEF, { name }), pup, x, z, yaw, 1.25);
  if (y !== undefined && isFinite(y)) { a.y = y; a.gy = y; }
  Object.assign(a, { name, accent, kid: false, seated: false, hold: "none", bike: false, crouch: 0, work: 1, waving: 0, wave: false, t0: rng.f() * 20, stars: false, sm: new Float32Array(spec.restRot), wheel: 0, kickT: 0,
    hx0: x, hz0: z, yawHome: yaw, stoop: beard === "long" ? 0.08 : 0, w: { read: 1, present: 0, raise: 0, namaste: 0, bless: 0 }, wt: { read: 1, present: 0, raise: 0, namaste: 0, bless: 0 }, nodAmt: 0, up: 0, evt: null, spectate: false, cheerT: 0, greetCool: 0, lastCheer: -9, state: "read", st: 0, pageT: 3 + rng.f() * 4 });
  // the spot he steps out to: beside the lectern, towards the car's side
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw), sx = -fz, sz = fx;          // forward and right-hand side of the pandit
  let side = 1;
  if (lect && isFinite(lect.x)) { const dxl = lect.x - x, dzl = lect.z - z; side = (dxl * sx + dzl * sz) > 0 ? -1 : 1; }      // away from the lectern's side if it is off-centre
  a.stepX = x + sx * side * 1.25 + fx * 0.55; a.stepZ = z + sz * side * 1.25 + fz * 0.55; a.goalX = x; a.goalZ = z;
  a.lect = lect || null;
  a.def = Object.assign({}, a.def);                                              // own copy so lines/names never leak
  a.think = thinkPandit; a.render = renderPandit; a.onEvent = onEventPandit;
  env.add(a);
  return a;
}

// ------------------------------------------------------------------------------------------------ behaviour
const say = (a, env, key, kind = "say", force = false) => {
  const lines = LINES[key]; if (!lines) return false;
  const text = env.rng.pick(lines).replace("{n}", a.name);
  const ok = env.bubbles.say(a, text, kind, { force, life: Math.min(4.6, 2.2 + text.length * 0.05) }); if (ok) a.talkCool = env.ctx.time + 3;
  return ok;
};
function setState(a, st, dur = 0) { a.state = st; a.st = dur; }
function toWeights(a, k) { for (const q of KEYS) a.wt[q] = q === k ? 1 : 0; }
// blend the arm keyframes towards one pose (also used by life-talk.js while a pandit is in conversation)
export function blendPandit(a, k, dt) {
  toWeights(a, k);
  let sum = 0; for (let i = 0; i < KEYS.length; i++) { const q = KEYS[i]; a.w[q] = damp(a.w[q], a.wt[q], 7, dt); sum += a.w[q]; }
  if (sum > 0.001) for (let i = 0; i < KEYS.length; i++) a.w[KEYS[i]] /= sum;
}

function startPresent(a, env, first) {
  a.first = first; setState(a, "present", 2.3); a.goalX = a.stepX; a.goalZ = a.stepZ;
  const line = !first && env.rng.chance(0.7) ? "revisit" : env.rng.chance(0.28) ? "joke" : "enter";
  say(a, env, line, line === "joke" ? "joke" : "say", true); env.sound("pandit", a, true);
}

function thinkPandit(a, env, dt) {
  const car = env.car, now = env.ctx.time;
  a.t += dt; a.talk -= dt; a.greetCool -= dt; a.pageT -= dt; hopStep(a, dt);
  senseCar(a, env);
  const zone = env.ctx.zones && env.ctx.zones[a.zoneIndex]; a.inZone = !!(zone && zone.inside);
  const near = a.dCar < 22, far = a.dCar > 30;
  if (a.evt) { const e = a.evt; a.evt = null; startPresent(a, env, e.first); }
  switch (a.state) {
    case "read": {
      toWeights(a, "read"); a.goalX = a.hx0; a.goalZ = a.hz0; a.nodAmt = damp(a.nodAmt, 0, 6, dt);
      if (a.spectate && env.show.on && env.arena) setState(a, "spectate");
      else if (near && a.greetCool <= 0) { setState(a, "greet"); a.goalX = a.stepX; a.goalZ = a.stepZ; a.greeted = false; }
      break;
    }
    case "greet": {
      a.goalX = a.stepX; a.goalZ = a.stepZ; a.st += dt;
      const arrived = Math.hypot(a.goalX - a.x, a.goalZ - a.z) < 0.3;
      toWeights(a, arrived ? "namaste" : "read");
      if (arrived && !a.greeted) { a.greeted = true; a.hopV = 0; if (env.rng.chance(0.75)) say(a, env, "greet"); if (env.rng.chance(0.8)) env.sound("pandit", a); }
      if (far || (!near && a.st > 4)) { setState(a, "return"); a.greetCool = 6; }
      if (a.spectate && env.show.on && env.arena) setState(a, "spectate");
      break;
    }
    case "present": {
      toWeights(a, "present"); a.st -= dt; a.goalX = a.stepX; a.goalZ = a.stepZ;
      if (a.st <= 0) { if (a.first) { setState(a, "bless", 2.7); say(a, env, "bless"); env.sound("pandit", a, true); } else { setState(a, "nod", 1.8); } }
      break;
    }
    case "bless": {
      toWeights(a, "bless"); a.st -= dt; a.goalX = a.stepX; a.goalZ = a.stepZ;
      if (a.st <= 0) setState(a, a.dCar < 26 ? "greet" : "return");
      break;
    }
    case "nod": {
      toWeights(a, "read"); a.nodAmt = damp(a.nodAmt, 1, 8, dt); a.st -= dt; a.goalX = a.stepX; a.goalZ = a.stepZ;
      if (a.st <= 0) { a.nodAmt = 0; setState(a, a.dCar < 26 ? "greet" : "return"); a.greeted = true; }
      break;
    }
    case "cheer": {
      toWeights(a, "raise"); a.st -= dt; if (a.hop === 0 && a.st > 0.4) a.hopV = 3.0;
      if (a.st <= 0) setState(a, a.spectate && env.show.on ? "spectate" : near ? "greet" : "return");
      break;
    }
    case "spectate": {
      toWeights(a, "namaste"); a.goalX = a.hx0; a.goalZ = a.hz0;
      if (!env.show.on || !a.spectate) setState(a, "return");
      break;
    }
    default: {                                                  // return to the post
      toWeights(a, "read"); a.goalX = a.hx0; a.goalZ = a.hz0; a.nodAmt = damp(a.nodAmt, 0, 6, dt);
      if (Math.hypot(a.goalX - a.x, a.goalZ - a.z) < 0.15 && Math.abs(angDiff(a.yawHome, a.yaw)) < 0.25) setState(a, "read");
    }
  }
  // blend weights, walk to the goal
  let sum = 0; for (const k of KEYS) { a.w[k] = damp(a.w[k], a.wt[k], 7, dt); sum += a.w[k]; }
  if (sum > 0.001) for (const k of KEYS) a.w[k] /= sum;
  const dx = a.goalX - a.x, dz = a.goalZ - a.z, d = Math.sqrt(dx * dx + dz * dz), moving = d > 0.12;
  a.sp = damp(a.sp, moving ? DEF.speed : 0, 5, dt);
  if (moving) { const k = Math.min(a.sp * dt, d) / d; a.x += dx * k; a.z += dz * k; }
  // facing: the car while greeting / presenting / blessing, the arena while spectating, otherwise his post's direction
  let want = a.yawHome;
  if (a.state === "greet" || a.state === "present" || a.state === "bless" || a.state === "nod" || a.state === "cheer") want = yawOf(-a.rx, -a.rz);
  else if (a.state === "spectate" && env.arena) want = yawOf(env.arena.x - a.x, env.arena.z - a.z);
  else if (moving) want = yawOf(dx, dz);
  a.yaw = dampAng(a.yaw, want, moving ? 6 : 3.2, dt);
  groundUpdate(a, env, dt, moving);
  a.wk = damp(a.wk, clamp(a.sp / 1.05, 0, 1.3), 8, dt); if (a.sp > 0.08) a.ph += a.sp * dt * 4.2;
  a.up = damp(a.up, a.dCar < 26 || a.state === "spectate" ? 1 : 0, 3, dt);
  lookAtCar(a, env, dt, 28, 1.1);
  const e = env.pandits[a.zoneIndex]; if (e) { e.x = a.x; e.y = a.y; e.z = a.z; }
}

function onEventPandit(a, env, name, d) {
  if (name === "zoneEnter") { if (d && d.zone && d.zone.index === a.zoneIndex) a.evt = { first: !!d.first }; }
  else if (name === "cleared") { setState(a, "cheer", 3 + env.rng.f() * 1.5); a.goalX = a.stepX; a.goalZ = a.stepZ; say(a, env, "cleared", "shout", true); env.sound("pandit", a, true); }
  else if (name === "wave") { if (a.dCar < 20 && a.state !== "present" && a.state !== "bless") { setState(a, "greet"); a.greeted = false; a.greetCool = 0; a.goalX = a.stepX; a.goalZ = a.stepZ; say(a, env, "greet", "say", true); env.sound("pandit", a, true); a.greeted = true; } }
  else if (name === "showStart") { a.spectate = true; }
  else if (name === "showEnd") { a.spectate = false; }
  else if (name === "burst") {
    const now = env.ctx.time;
    if (a.spectate && now - a.lastCheer > 3.5 && env.rng.chance(0.4) && a.state !== "present" && a.state !== "bless") { a.lastCheer = now; setState(a, "cheer", 1.6); if (env.rng.chance(0.5)) say(a, env, "show", "shout"); }
  }
}

function hopStep(a, dt) { if (a.hop > 0 || a.hopV !== 0) { a.hopV -= 15 * dt; a.hop += a.hopV * dt; if (a.hop <= 0) { a.hop = 0; a.hopV = 0; } } }

// ------------------------------------------------------------------------------------------------ pose
function posePandit(a, env, dt) {
  const P = a.pup, rot = P.rot, pos = P.pos, scl = P.scl, n = P.spec.names, t = a.t, w = a.w, I = HJ;
  P.resetPose();
  let ra = 0, rc = 0, re = 0, la = 0, lc = 0, le = 0, mx = 0, my = 0, mz = 0, mrx = 0, mry = 0, mrz = 0;
  for (let i = 0; i < KEYS.length; i++) {
    const q = w[KEYS[i]]; if (q < 0.002) continue; const f = KF[KEYS[i]], L = f.L || f.R;
    ra += q * f.R[0]; rc += q * f.R[1]; re += q * f.R[2]; la += q * L[0]; lc += q * L[1]; le += q * L[2];
    mx += q * f.ms[0]; my += q * f.ms[1]; mz += q * f.ms[2]; mrx += q * f.ms[3]; mry += q * f.ms[4]; mrz += q * f.ms[5];
  }
  // fidgets: a page turn now and then, a little wave while blessing
  const turn = Math.max(0, Math.sin(t * 0.6 + a.t0) - 0.85) * 6 * w.read; ra += 0.28 * turn; re -= 0.3 * turn;
  re += w.bless * Math.sin(t * 3.3) * 0.08; rc += w.bless * Math.sin(t * 2.1) * 0.05;
  rot[I.shR * 3] = ra; rot[I.shR * 3 + 2] = rc; rot[I.elR * 3] = re;
  rot[I.shL * 3] = la; rot[I.shL * 3 + 2] = -lc; rot[I.elL * 3] = le;
  const ms = n.ms; pos[ms * 3] = mx; pos[ms * 3 + 1] = my; pos[ms * 3 + 2] = mz; rot[ms * 3] = mrx; rot[ms * 3 + 1] = mry; rot[ms * 3 + 2] = mrz;
  // legs, bob and sway
  const sw = Math.sin(a.ph), fl = a.wk, br = Math.sin(t * 1.5 + a.t0);
  rot[I.hipL * 3] = sw * 0.6 * fl; rot[I.hipR * 3] = -sw * 0.6 * fl;
  pos[I.hips * 3 + 1] += (1 - Math.abs(sw)) * 0.03 * fl; rot[I.hips * 3 + 2] = sw * 0.04 * fl + Math.sin(t * 0.7 + a.t0) * 0.012; rot[I.torso * 3 + 1] = -sw * 0.1 * fl;
  rot[I.torso * 3] = -0.04 * fl - a.stoop - 0.14 * w.namaste - 0.05 * w.read; scl[I.torso * 3] = scl[I.torso * 3 + 2] = 1 + br * 0.012; scl[I.torso * 3 + 1] = 1 + br * 0.02;
  // head: down at the manuscript, up at the car; nods
  const nod = a.nodAmt * Math.sin(t * 7.5) * 0.22 + Math.sin(t * 1.2 + a.t0) * 0.04 * w.read;
  rot[I.head * 3] = -0.42 * w.read * (1 - a.up) + 0.08 * a.up + a.lookP - 0.12 * w.namaste + nod;
  rot[I.head * 3 + 1] += a.look * 0.75; rot[I.torso * 3 + 1] += a.look * 0.2; rot[I.head * 3 + 2] = 0.04 * Math.sin(t * 0.9 + a.t0);
  scl[I.head * 3] = scl[I.head * 3 + 1] = scl[I.head * 3 + 2] = 1.1;
  if (a.convo && a.convo.active && a.convo.g === 8) rot[I.head * 3 + 2] += Math.sin(t * 8.5) * 0.17;     // the head wobble that means "yes, yes"
  const sm = a.sm, k = 1 - Math.exp(-16 * Math.min(dt, 0.1)), nj = P.spec.nJ * 3;
  for (let i = 3; i < nj; i++) { sm[i] += (rot[i] - sm[i]) * k; rot[i] = sm[i]; }
}
function renderPandit(a, env, dt) { posePandit(a, env, dt); applyRoot(a); a.pup.write(); }

// ------------------------------------------------------------------------------------------------ spawning
export function spawnPandits(env) {
  const ctx = env.ctx, nav = env.nav, zones = ctx.zones || [], anchors = (ctx.interactions && ctx.interactions.zoneAnchors) || [], out = [];
  env.pandits = env.pandits || []; env.pandits.length = 0;
  const used = env.used || (env.used = []);
  zones.forEach((z, i) => {
    const an = anchors[i] && anchors[i].pandit, lect = anchors[i] && anchors[i].lectern;
    let x, zz, yaw, y;
    if (an && isFinite(an.x) && isFinite(an.z)) { x = an.x; zz = an.z; yaw = an.yaw || 0; y = an.y; }
    else { const fx = -Math.sin(z.yaw || 0), fz = -Math.cos(z.yaw || 0); x = z.x + fx * 2.4; zz = z.z + fz * 2.4; yaw = (z.yaw || 0) + Math.PI; }
    const a = makePandit(env, i, x, y, zz, yaw, lect); a.zoneIndex = i; a.state = "read";
    env.pandits[i] = { name: a.name, zoneIndex: i, x: a.x, y: a.y, z: a.z };
    used.push({ x, z: zz }); used.push({ x: a.stepX, z: a.stepZ }); out.push(a);
  });
  return out;
}

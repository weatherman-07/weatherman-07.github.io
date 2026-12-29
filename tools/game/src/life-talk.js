// Conversations, the body-language side (owner: life agent). While ctx.talk runs a dialogue, the person stops, turns to the player
// and gestures, then goes back to whatever they were doing. life.js calls talkStep() instead of the agent's own think while held.
// Gesture ids are read by the poses (life-human.js chatPose, life-pandit.js).
import { groundUpdate, rejoinRun } from "./life-agent.js";
import { blendPandit } from "./life-pandit.js";
import { clamp, damp, dampAng, angDiff, yawOf } from "./life-util.js";

export const GESTURE = { rest: 0, open: 1, both: 2, point: 3, chest: 4, namaste: 5, finger: 6, laugh: 7, wobble: 8, listen: 9 };
const PANDIT_POSE = ["read", "present", "present", "bless", "namaste", "namaste", "bless", "read", "read", "read"];

const stateOf = (a) => a.convo || (a.convo = { active: false, g: 0, gt: 0, dur: 0, x: 0, z: 0 });

export function gesture(a, g, dur = 2.6) { const c = stateOf(a); c.g = g; c.gt = 0; c.dur = dur; }
export function gestureTick(a, dt) { const c = a.convo; if (!c) return; c.gt += dt; if (c.gt > c.dur) c.g = GESTURE.rest; }

export function hold(a) {
  const c = stateOf(a);
  if (c.active) return;
  c.active = true; gesture(a, GESTURE.namaste, 1.5);
  a.state = "chat"; a.threat = false; a.react = null; a.hasTarget = false; a.ovx = a.ovz = 0; a.hop = 0; a.hopV = 0; a.noticed = 0;
  if (a.insT) a.insT = 0;
}

export function release(a, env) {
  const c = a.convo;
  if (!c || !c.active) return;
  c.active = false; c.g = GESTURE.rest;
  if (a.kind === "pandit") { a.state = "greet"; a.st = 0; a.greeted = true; }
  else if (a.run) { rejoinRun(a, env); a.state = "walk"; a.st = 3 + Math.random() * 5; }
  else a.state = a.homeState || "walk";
  a.waveT = 18 + Math.random() * 10; a.talk = 12 + Math.random() * 10; a.talkCool = env.ctx.time + 6;
}

export function talkStep(a, env, dt) {
  const c = a.convo, p = env.car;
  a.t += dt; a.cool = 0.5;
  gestureTick(a, dt);
  if (a.hop > 0 || a.hopV !== 0) { a.hopV -= 15 * dt; a.hop += a.hopV * dt; if (a.hop <= 0) { a.hop = 0; a.hopV = 0; } }
  if (c.g === GESTURE.laugh && a.kid && a.hop === 0 && c.gt < 1.2) a.hopV = 1.8;
  const dx = p.x - a.x, dz = p.z - a.z, d = Math.sqrt(dx * dx + dz * dz), want = yawOf(dx, dz);
  a.rx = -dx; a.rz = -dz; a.dCar = d * 2.2; a.threat = false; a.sp = damp(a.sp, 0, 10, dt);
  // seated people only twist at the waist; cyclists keep the bicycle where it is and turn their heads
  if (a.seated) a.yaw = dampAng(a.yaw, a.yawHome + clamp(angDiff(want, a.yawHome), -0.9, 0.9), 4, dt);
  else if (a.bike) a.yaw = dampAng(a.yaw, a.yaw + clamp(angDiff(want, a.yaw) * 0.5, -1, 1), 2, dt);
  else a.yaw = dampAng(a.yaw, want, 6, dt);
  a.look = damp(a.look, clamp(angDiff(want, a.yaw), -1, 1), 6, dt);
  a.lookP = damp(a.lookP, a.kid ? 0.3 : a.seated ? 0.34 : 0.02, 4, dt);
  groundUpdate(a, env, dt, false);
  a.wk = damp(a.wk, 0, 9, dt);
  if (a.kind === "pandit") {
    blendPandit(a, PANDIT_POSE[c.g], dt);
    a.up = damp(a.up, 1, 3, dt);
    a.nodAmt = damp(a.nodAmt, c.g === GESTURE.listen || c.g === GESTURE.laugh ? 0.8 : 0, 6, dt);
    const e = env.pandits[a.zoneIndex]; if (e) { e.x = a.x; e.y = a.y; e.z = a.z; }
    return;
  }
  a.ph2 = a.ph2 || 0;
  a.crouch = damp(a.crouch, 0, 10, dt); a.waving = damp(a.waving, 0, 9, dt); a.coverAmt = damp(a.coverAmt, 0, 6, dt); a.work = damp(a.work, 0, 6, dt);
  if (a.hold === "umbrella") a.umbAmt = damp(a.umbAmt, env.rain > 0.35 ? 1 : 0, 4.5, dt);
}

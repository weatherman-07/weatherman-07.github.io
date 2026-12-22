// Life (owner: life agent): pedestrians and animals that make the temple valley feel inhabited. See CONTRACT.md "life (G)".
// This file wires the parts together: shared services (`env`) for the people / animals / ambient modules, distance LOD (animate only
// near the camera, hide + sleep far away), the car as seen by the crowd, speech bubbles, sounds, events. Parts live in life-*.js:
//   life-kit (puppet rigs on instanced shapes), life-human + life-people, life-animals, life-ambient, life-nav (world analysis),
//   life-agent (dodge / bump / paths), life-bubbles, life-fx, life-big (elephant + bullock cart).
// ctx.life = { update, dispose } plus, for debugging: kit, env (shared services), nav, agents, bubbles, fx.
// Events listened to: vehicle:honk, lightning, zone:enter, cleared, bell, prop:smash, impact. Emitted: life:sound, life:bump.
// A part that throws while building or updating is logged and switched off, so one bug can never take the game down.
import * as THREE from "three";
import { createKit } from "./life-kit.js";
import { createFx } from "./life-fx.js";
import { createBubbles } from "./life-bubbles.js";
import { createNav } from "./life-nav.js";
import { applyRoot } from "./life-agent.js";
import { spawnPeople, GENERIC_LINES } from "./life-people.js";
import { spawnAnimals, wireAnimalEvents } from "./life-animals.js";
import { spawnBig } from "./life-big.js";
import { spawnAmbient } from "./life-ambient.js";
import { makeRng, clamp, tick } from "./life-util.js";

const FLAMES = [["flame", 0], ["flame2", 1.7], ["flame3", 3.1]];
const NEAR = 64, FAR = 108;                  // metres: full animation / reduced rate / hidden + asleep
const SOUNDS = new Set(["cow", "dog", "monkey", "peacock", "goat", "elephant", "bird", "frog", "yelp", "laugh", "bell"]);

export async function createLife(ctx) {
  let life = null;
  try { life = await buildLife(ctx); } catch (e) { console.error("[life] failed to start (the world stays empty)", e); }
  return life || { update() {}, dispose() {} };
}

async function buildLife(ctx) {
  const T0 = performance.now(), world = ctx.world;
  if (!world || !world.heightAt) return null;
  const rng = makeRng(20261222), level = (ctx.quality && ctx.quality.level) || "high";
  const pop = level === "low" ? 0.5 : level === "medium" ? 0.75 : 1;
  const kit = createKit(ctx), fx = createFx(ctx), bubbles = createBubbles(ctx);
  const offs = [], lampHandles = [], bodies = [], colliders = [], disposers = [], hooks = [], props = [], agents = [];
  let nav;
  try { nav = await createNav(ctx, rng); } catch (e) { bubbles.dispose(); fx.dispose(); kit.dispose(); throw e; }
  const T1 = performance.now();
  try {
  const car = { x: 0, y: 0, z: 0, px: 0, pz: 0, vx: 0, vz: 0, sp: 0, fx: 0, fz: -1, wx: 0, wz: -1, yaw: 0, first: true, air: false, honkAge: 99 };
  const lamps = ctx.atmosphere && ctx.atmosphere.lamps;
  let frame = 0, ids = 0, disposed = false, lastSnd = {}, sndCount = 0, sndWin = 0;

  const env = {
    ctx, THREE, RAPIER: ctx.RAPIER, used: [], kit, fx, bubbles, nav, rng, car, pop, group: kit.group, agents, props, hooks, disposers, spawn: world.spawn || { x: 0, z: 0 },
    dt: 0.016, time: 0, hx: 0, hz: 0, hs: 0, clearing: 0, storm: 1, level,
    add(a) { a.id = ids++; agents.push(a); return a; },
    emit: (n, d) => ctx.events.emit(n, d),
    addLamp(x, y, z, o) {
      if (!lamps) return null;
      try { const h = lamps.add(Object.assign({ position: new THREE.Vector3(x, y, z) }, o)); if (h) lampHandles.push(h); return h; } catch (e) { return null; }
    },
    addStatic(desc, kind) { try { const c = ctx.physics.addStatic(desc, kind || "world"); colliders.push(c); return c; } catch (e) { return null; } },
    addBody(bodyDesc, colliderDesc, kind) { const r = ctx.physics.addBody(bodyDesc, colliderDesc, kind); bodies.push(r.body); return r; },
    sound(kind, a, force) {
      if (!SOUNDS.has(kind)) return;
      const now = ctx.time; if (!force && now - (lastSnd[kind] || -9) < 0.2) return;
      if (now - sndWin > 1) { sndWin = now; sndCount = 0; } if (++sndCount > 9) return;
      lastSnd[kind] = now; ctx.events.emit("life:sound", { kind, x: a.x, y: a.y + (a.headY || 1) * 0.7, z: a.z });
    },
    // pick a line from the agent's dialogue (or the generic people lines) and show a bubble
    sayKey(a, key, kind = "say", force = false) {
      const lines = (a.def.lines && a.def.lines[key]) || (a.def.generic === false ? null : GENERIC_LINES[key]);
      if (!lines || !lines.length) return false;
      if (!force && a.talkCool > ctx.time) return false;
      const ok = bubbles.say(a, rng.pick(lines), key === "joke" ? "joke" : kind, { force });
      if (ok) a.talkCool = ctx.time + 5;
      return ok;
    },
    // swept capsule test: the car (previous -> current position, 2.4 m long, 0.8 m radius) against an agent's circle
    hit(a, extra = 0) {
      const c = car;
      if (c.sp < 1.3 || Math.abs(a.y - c.y) > 2.4) return false;
      const ax = c.px - c.wx * 1.1, az = c.pz - c.wz * 1.1, bx = c.x + c.wx * 1.2, bz = c.z + c.wz * 1.2, abx = bx - ax, abz = bz - az, l2 = abx * abx + abz * abz + 1e-6;
      const t = clamp(((a.x - ax) * abx + (a.z - az) * abz) / l2, 0, 1), dx = a.x - (ax + abx * t), dz = a.z - (az + abz * t), rr = 0.8 + a.r + extra;
      if (dx * dx + dz * dz > rr * rr) return false;
      const d = Math.sqrt(dx * dx + dz * dz) || 1, hx = c.fx * 0.75 + (dx / d) * 0.65, hz = c.fz * 0.75 + (dz / d) * 0.65, hl = Math.hypot(hx, hz) || 1;
      env.hx = hx / hl; env.hz = hz / hl; env.hs = clamp(c.sp / 13, 0.18, 1.3);
      return true;
    },
    // keep agents from standing inside a slow / parked car
    separate(a, dt) {
      const c = car; if (c.sp >= 1.3 || a.dCar > 3.5 || Math.abs(a.y - c.y) > 2.4) return;
      const ax = c.x - c.wx * 1.1, az = c.z - c.wz * 1.1, bx = c.x + c.wx * 1.2, bz = c.z + c.wz * 1.2, abx = bx - ax, abz = bz - az, l2 = abx * abx + abz * abz + 1e-6;
      const t = clamp(((a.x - ax) * abx + (a.z - az) * abz) / l2, 0, 1), dx = a.x - (ax + abx * t), dz = a.z - (az + abz * t), rr = 0.85 + a.r, d2 = dx * dx + dz * dz;
      if (d2 < rr * rr) { const d = Math.sqrt(d2) || 0.01, push = Math.min(rr - d, 2.5 * dt + 0.02); a.x += (dx / d) * push; a.z += (dz / d) * push; }
    },
  };

  // ------------------------------------------------------------------ populate (each part is isolated)
  const parts = [];
  const add = (name, fn) => { try { const r = fn(env); if (r && r.update) parts.push({ name, p: r, errors: 0 }); } catch (e) { console.error("[life] " + name + " failed to build", e); } };
  add("people", spawnPeople);
  await tick();
  add("animals", spawnAnimals);
  add("big", spawnBig);
  await tick();
  add("ambient", spawnAmbient);
  try { offs.push(wireAnimalEvents(env)); } catch (e) { console.error("[life] animal events", e); }

  // initial transforms so the first finalize writes everything at the right place
  for (const a of agents) { try { applyRoot(a); } catch (e) { /* ignore */ } }
  kit.finalize();
  { const k = kit.stats(); console.info("[life] " + agents.length + " agents, " + k.puppets + " puppets, " + k.instances + " instances in " + k.meshes + " meshes; nav " + Math.round(T1 - T0) + " ms, total " + Math.round(performance.now() - T0) + " ms", nav.stats()); }

  // ------------------------------------------------------------------ events
  const onNear = (name, d, range) => {
    for (const a of agents) { if (!a.awake || !a.onEvent) continue; try { a.onEvent(a, env, name, d); } catch (e) { /* ignore */ } }
  };
  offs.push(ctx.events.on("vehicle:honk", () => { car.honkAge = 0; onNear("honk"); }));
  offs.push(ctx.events.on("lightning", (d) => onNear("lightning", d)));
  offs.push(ctx.events.on("zone:enter", (d) => { if (d && d.first) onNear("zone", d); }));
  offs.push(ctx.events.on("cleared", () => onNear("cleared")));
  // a temple bell clangs: birds nearby burst into the air
  offs.push(ctx.events.on("bell", (d) => {
    if (!d || d.x === undefined) return;
    for (const a of agents) { if (!a.awake || (a.kind !== "bird" && a.kind !== "egret")) continue; if ((a.x - d.x) ** 2 + (a.z - d.z) ** 2 < 24 * 24 && Math.random() < 0.7) a.lightR = 0.8; }
  }));
  // somebody always complains when pots smash nearby
  let lastSmash = -9;
  offs.push(ctx.events.on("prop:smash", (d) => {
    if (!d || ctx.time - lastSmash < 4) return;
    let best = null, bd = 15 * 15;
    for (const a of agents) { if (!a.awake || !a.def.opts || a.bump || a.def.seated) continue; const dd = (a.x - d.x) ** 2 + (a.z - d.z) ** 2; if (dd < bd) { bd = dd; best = a; } }
    if (best && env.sayKey(best, "smash", "shout")) lastSmash = ctx.time;
  }));

  // ------------------------------------------------------------------ per frame
  const cam = ctx.camera, vtmp = new THREE.Vector3();
  const updateCar = (dt) => {
    const v = ctx.vehicle && ctx.vehicle.state; if (!v) return;
    if (car.first) { car.px = v.position.x; car.pz = v.position.z; car.first = false; } else { car.px = car.x; car.pz = car.z; }
    car.x = v.position.x; car.y = v.position.y - 0.5; car.z = v.position.z; car.vx = v.velocity.x; car.vz = v.velocity.z; car.sp = Math.hypot(car.vx, car.vz);
    car.wx = v.forward.x; car.wz = v.forward.z; car.yaw = v.yaw; car.air = !v.grounded; car.honkAge += dt;
    if (car.sp > 1.2) { car.fx = car.vx / car.sp; car.fz = car.vz / car.sp; } else { car.fx = car.wx; car.fz = car.wz; }
    if (Math.hypot(car.x - car.px, car.z - car.pz) > 12) { car.px = car.x; car.pz = car.z; }      // teleport / respawn: no sweep
  };
  const hideAgent = (a) => { if (a.pup.hidden && !a.awake) return; if (a.onHide) a.onHide(a); a.pup.hide(); if (a.extra) for (const e of a.extra) e.hide(); a.awake = false; };

  const api = {
    kit, env, nav, agents, bubbles, fx,
    update(dt, t) {
      if (disposed) return;
      env.dt = dt; env.time = t; frame++;
      updateCar(dt);
      const at = ctx.atmosphere && ctx.atmosphere.state; env.clearing = at ? at.clearing || 0 : 0; env.storm = at ? at.storm : 1;
      kit.setLook(env.clearing);
      if ((frame & 127) === 0) kit.setShadows((ctx.quality && ctx.quality.level) !== "low");
      const cx = cam.position.x, cz = cam.position.z;
      for (let i = 0; i < agents.length; i++) {
        const a = agents[i];
        const dc = Math.hypot(a.x - car.x, a.z - car.z), dm = Math.hypot(a.x - cx, a.z - cz), d = Math.min(dc, dm);
        const lod = d < NEAR ? 0 : d < FAR ? 1 : 2; a.d = d;
        if (lod === 2) { if (a.awake || !a.pup.hidden) hideAgent(a); a.lod = 2; continue; }
        let step = dt;
        if (lod === 1) { a.acc += dt; if ((frame + a.id) % 3 !== 0 && a.awake) continue; step = Math.min(a.acc, 0.25); a.acc = 0; } else if (a.acc > 0) { step = Math.min(dt + a.acc, 0.25); a.acc = 0; }
        a.lod = lod; a.awake = true;
        try { env.separate(a, step); a.think(a, env, step); a.render(a, env, step); }
        catch (e) { if ((a.errs = (a.errs || 0) + 1) <= 2) console.error("[life] agent " + a.kind, e); if (a.errs >= 3) { a.think = () => {}; a.render = () => {}; hideAgent(a); } }
      }
      for (const h of hooks) { try { h(dt); } catch (e) { /* a broken hook must not stop the show */ } }
      for (const p of props) {
        if (!p.flicker || Math.hypot(p.x - car.x, p.z - car.z) > 70) continue;
        const P = p.pup, n = P.spec.names; P.resetPose(); const s = P.scl, tt = t * (ctx.calm ? 4 : 9), ck = ctx.calm ? 0.35 : 1;
        for (let q = 0; q < FLAMES.length; q++) { const nm = FLAMES[q][0], k = FLAMES[q][1], j = n[nm] * 3; s[j] = 1 - 0.08 * ck + 0.16 * ck * Math.sin(tt + k); s[j + 1] = 1 + ck * (0.28 * Math.sin(tt * 1.3 + k * 2) + 0.12 * Math.sin(tt * 3.1 + k)); s[j + 2] = s[j]; }
        P.write();
      }
      for (const q of parts) { if (q.off) continue; try { q.p.update(dt, t); } catch (e) { if (++q.errors <= 3) console.error("[life] " + q.name + " update", e); if (q.errors >= 3) q.off = true; } }
      fx.update(dt); bubbles.update(dt); kit.flush();
    },
    dispose() {
      if (disposed) return; disposed = true;
      for (const f of offs.splice(0)) { try { f(); } catch (e) { /* ignore */ } }
      for (const q of parts) { try { q.p.dispose && q.p.dispose(); } catch (e) { console.error(e); } }
      for (const f of disposers.splice(0)) { try { f(); } catch (e) { /* ignore */ } }
      for (const h of lampHandles) { try { h.dispose(); } catch (e) { /* gone */ } }
      for (const b of bodies) { try { ctx.physics.world.removeRigidBody(b); } catch (e) { /* world already freed */ } }
      for (const c of colliders) { try { ctx.physics.world.removeCollider(c, false); } catch (e) { /* ditto */ } }
      try { bubbles.dispose(); fx.dispose(); kit.dispose(); } catch (e) { console.error(e); }
    },
  };
  return api;
  } catch (e) {                           // never leave half a crowd behind in the scene
    try { bubbles.dispose(); fx.dispose(); kit.dispose(); } catch (e2) { /* ignore */ }
    for (const h of lampHandles) { try { h.dispose(); } catch (e2) { /* gone */ } }
    for (const b of bodies) { try { ctx.physics.world.removeRigidBody(b); } catch (e2) { /* ignore */ } }
    for (const c of colliders) { try { ctx.physics.world.removeCollider(c, false); } catch (e2) { /* ignore */ } }
    throw e;
  }
}

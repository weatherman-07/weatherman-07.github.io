// Life (owner: life agent): pedestrians and animals that make the temple valley feel inhabited. See CONTRACT.md "life (G)".
// This file wires the parts together: shared services (`env`) for the people / animals / ambient modules, distance LOD (animate only
// near the camera, hide + sleep far away), the car as seen by the crowd, speech bubbles, sounds, events. Parts live in life-*.js:
//   life-kit (puppet rigs on instanced shapes), life-human + life-people, life-animals, life-ambient, life-nav (world analysis),
//   life-agent (dodge / bump / paths), life-bubbles, life-fx, life-big (elephant + bullock cart).
// ctx.life = { update, dispose } plus, for debugging: kit, env (shared services), nav, agents, bubbles, fx.
// ctx.life.chat = { hold(agent), release(agent), gesture(agent, id, seconds) } (life-talk.js; used by ctx.talk). "The car" below is
// ctx.focus: the walker or the rickshaw.
// ctx.life.pandits = [{name, zoneIndex, x, y, z}] (one pandit per writeup zone, life-pandit.js; read by the UI for the discovery card).
// The crowd follows ctx.clock (who is out by hour, umbrellas in rain) and ctx.world.arena (spectators + the show reactions).
// Events listened to: vehicle:honk, lightning, zone:enter, cleared, bell, prop:smash, impact, show:start / show:burst / show:end. Emitted: life:sound (incl. kind "pandit"), life:bump.
// A part that throws while building or updating is logged and switched off, so one bug can never take the game down.
import * as THREE from "three";
import { createKit } from "./life-kit.js";
import { createFx } from "./life-fx.js";
import { createBubbles } from "./life-bubbles.js";
import { createNav } from "./life-nav.js";
import { applyRoot } from "./life-agent.js";
import { spawnPeople, GENERIC_LINES, FOOT_LINES } from "./life-people.js";
import { hold, release, talkStep, gesture } from "./life-talk.js";
import { spawnPandits } from "./life-pandit.js";
import { spawnAnimals, wireAnimalEvents } from "./life-animals.js";
import { spawnBig } from "./life-big.js";
import { spawnAmbient } from "./life-ambient.js";
import { makeRng, clamp, tick } from "./life-util.js";

const FLAMES = [["flame", 0], ["flame2", 1.7], ["flame3", 3.1]];
const NEAR = 64, FAR = 108;                  // metres: full animation / reduced rate / hidden + asleep
const SOUNDS = new Set(["cow", "dog", "monkey", "peacock", "goat", "elephant", "bird", "frog", "yelp", "laugh", "bell", "pandit"]);
// how many of each group are out and about, by hour of the day (0..1); every agent has a fixed random threshold, so the crowd thins and
// thickens gradually: few people at midnight, devotees thronging at dawn and sunset (arati), a crowd around the arena in the evening
const ACT = {
  people: [[0, 0.18], [4.4, 0.2], [5.6, 0.62], [8, 0.95], [12, 0.82], [16, 0.95], [18, 0.9], [20, 0.62], [22, 0.4], [24, 0.18]],
  devotee: [[0, 0.12], [4.4, 0.4], [5.4, 1], [7.2, 0.85], [10, 0.5], [14, 0.4], [16.2, 0.7], [17.2, 1], [19.4, 0.95], [21, 0.5], [22.6, 0.3], [24, 0.12]],
  kid: [[0, 0], [5.8, 0.02], [7, 0.55], [8.5, 0.95], [17.5, 0.9], [19.5, 0.55], [21, 0.14], [22, 0], [24, 0]],
  vendor: [[0, 0.1], [5, 0.14], [6, 0.9], [8, 1], [21, 1], [23, 0.5], [24, 0.1]],
  spectator: [[0, 0], [16.8, 0], [17.6, 0.3], [18.8, 0.8], [19.6, 1], [21.8, 1], [22.8, 0.35], [23.6, 0], [24, 0]],
};
const KIND_ACT = { devotee: "devotee", woman: "people", aunty: "people", uncle: "people", cyclist: "people", kid: "kid", chaiwala: "vendor", customer: "vendor", butterfly: "butterfly" };
const HOME_X = ["x0", "hx0", "goalX", "stepX", "tx"], HOME_Z = ["z0", "hz0", "goalZ", "stepZ", "tz"];     // where an agent considers "home" (moved with it when it is relocated at spawn)
const curve = (pts, h) => { for (let i = 1; i < pts.length; i++) if (h <= pts[i][0]) { const a = pts[i - 1], b = pts[i], u = (h - a[0]) / (b[0] - a[0] || 1); return a[1] + (b[1] - a[1]) * u; } return pts[pts.length - 1][1]; };
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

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
  const car = { x: 0, y: 0, z: 0, px: 0, pz: 0, vx: 0, vz: 0, sp: 0, raw: 0, foot: false, fx: 0, fz: -1, wx: 0, wz: -1, yaw: 0, first: true, air: false, honkAge: 99 };
  const parked = { x: 0, y: 0, z: 0, wx: 0, wz: -1 };                          // the rickshaw while the player is walking
  const lamps = ctx.atmosphere && ctx.atmosphere.lamps;
  let frame = 0, ids = 0, disposed = false, lastSnd = {}, sndCount = 0, sndWin = 0;
  const trng = makeRng(777);

  const env = {
    ctx, THREE, RAPIER: ctx.RAPIER, used: [], kit, fx, bubbles, nav, rng, car, pop, group: kit.group, agents, props, hooks, disposers, spawn: world.spawn || { x: 0, z: 0 },
    dt: 0.016, time: 0, hx: 0, hz: 0, hs: 0, clearing: 0, storm: 1, level,
    // the world clock as the crowd sees it (refreshed every frame): hour, rain, daylight, night, twilight, phase, "bright" (for the self-lit lift)
    hour: ctx.clock ? ctx.clock.hour : 22.5, rain: ctx.clock ? ctx.clock.rain : 0.6, day: ctx.clock ? ctx.clock.daylight : 0, night: ctx.clock ? ctx.clock.night : 1, twilight: 0, phase: ctx.clock ? ctx.clock.phase : "night", bright: 0,
    act: { people: 1, devotee: 1, kid: 1, vendor: 1, spectator: 0, butterfly: 1, bat: 0 },
    show: { on: false, t0: 0, bursts: 0 }, arena: world.arena || null, pandits: [],
    add(a) { a.id = ids++; if (a.actKey === undefined) a.actKey = KIND_ACT[a.kind] || null; a.thr = trng.f(); a.away = false; agents.push(a); return a; },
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
      let lines = (a.def.lines && a.def.lines[key]) || (a.def.generic === false ? null : GENERIC_LINES[key]);
      if (car.foot && a.def.opts && !a.def.chatty && (key === "wave" || key === "dodge")) lines = (key === "wave" && FOOT_LINES[a.def.kid ? "kid" : a.kind]) || FOOT_LINES[key];
      if (!lines || !lines.length) return false;
      if (!force && a.talkCool > ctx.time) return false;
      const ok = bubbles.say(a, rng.pick(lines), key === "joke" ? "joke" : kind, { force });
      if (ok) a.talkCool = ctx.time + 5;
      return ok;
    },
    // swept capsule test: the car (previous -> current position, 2.4 m long, 0.8 m radius) against an agent's circle
    hit(a, extra = 0) {
      const c = car;
      if (c.foot || c.sp < 1.3 || Math.abs(a.y - c.y) > 2.4) return false;
      const ax = c.px - c.wx * 1.1, az = c.pz - c.wz * 1.1, bx = c.x + c.wx * 1.2, bz = c.z + c.wz * 1.2, abx = bx - ax, abz = bz - az, l2 = abx * abx + abz * abz + 1e-6;
      const t = clamp(((a.x - ax) * abx + (a.z - az) * abz) / l2, 0, 1), dx = a.x - (ax + abx * t), dz = a.z - (az + abz * t), rr = 0.8 + a.r + extra;
      if (dx * dx + dz * dz > rr * rr) return false;
      const d = Math.sqrt(dx * dx + dz * dz) || 1, hx = c.fx * 0.75 + (dx / d) * 0.65, hz = c.fz * 0.75 + (dz / d) * 0.65, hl = Math.hypot(hx, hz) || 1;
      env.hx = hx / hl; env.hz = hz / hl; env.hs = clamp(c.sp / 13, 0.18, 1.3);
      return true;
    },
    // keep agents from standing inside a slow / parked car (and out of the walker's shoes)
    separate(a, dt) {
      let c = car;
      if (c.foot) {
        const dx = a.x - c.x, dz = a.z - c.z, rr = 0.3 + a.r * 0.85, d2 = dx * dx + dz * dz;
        if (d2 < rr * rr && Math.abs(a.y - c.y) < 2) { const d = Math.sqrt(d2) || 0.01, push = Math.min(rr - d, 2 * dt + 0.01); a.x += (dx / d) * push; a.z += (dz / d) * push; }
        c = parked;
        if (Math.abs(a.x - c.x) > 3 || Math.abs(a.z - c.z) > 3 || Math.abs(a.y - c.y) > 2.4) return;
      } else if (c.sp >= 1.3 || a.dCar > 3.5 || Math.abs(a.y - c.y) > 2.4) return;
      const ax = c.x - c.wx * 1.1, az = c.z - c.wz * 1.1, bx = c.x + c.wx * 1.2, bz = c.z + c.wz * 1.2, abx = bx - ax, abz = bz - az, l2 = abx * abx + abz * abz + 1e-6;
      const t = clamp(((a.x - ax) * abx + (a.z - az) * abz) / l2, 0, 1), dx = a.x - (ax + abx * t), dz = a.z - (az + abz * t), rr = 0.85 + a.r, d2 = dx * dx + dz * dz;
      if (d2 < rr * rr) { const d = Math.sqrt(d2) || 0.01, push = Math.min(rr - d, 2.5 * dt + 0.02); a.x += (dx / d) * push; a.z += (dz / d) * push; }
    },
  };

  // ------------------------------------------------------------------ off limits (life-nogo.js)
  // Nobody on foot may stand on the two fight stages (deck, steps, 6 m ringside apron) or the two colossus plinths. Spawn spots and paths already steer clear
  // (life-nav.js); this catches the rest: shoved by the car, a kid chasing the player, a physics body pushed about, a pandit's step. An agent found inside is put
  // back on the nearest legal spot: it slides out when somebody can see it, and is moved at once when it is off camera.
  const nogo = nav.noGo, safe = { x: 0, z: 0 }, guard = nogo.count > 0; let moved = 0;
  const airborne = (a) => a.kind === "butterfly" || a.kind === "bat" || ((a.kind === "bird" || a.kind === "egret") && a.state === "fly");
  const keepOff = (a, dt, hidden, rehome) => {
    if (!guard || airborne(a) || !nogo.inside(a.x, a.z, 0)) return false;
    nogo.push(a.x, a.z, a.r + 0.35, safe);
    let nx = safe.x, nz = safe.z;
    if (hidden === undefined) hidden = !visible(a, a.d);
    if (!hidden) { const dx = nx - a.x, dz = nz - a.z, d = Math.sqrt(dx * dx + dz * dz), st = 4.5 * Math.max(dt, 0.016); if (d > st) { nx = a.x + (dx / d) * st; nz = a.z + (dz / d) * st; } }
    const mx = nx - a.x, mz = nz - a.z; a.x = nx; a.z = nz; moved++;
    if (a.run && !a.bump) { a.ox += mx; a.oz += mz; }                                   // path walkers: the lateral offset carries the correction
    if (a.body && a.bodyOn) { try { const t = a.body.translation(); a.body.setTranslation({ x: nx, y: t.y, z: nz }, true); a.body.setLinvel({ x: 0, y: 0, z: 0 }, true); } catch (e) { /* body gone */ } }
    if (rehome) { for (const k of HOME_X) if (a[k] !== undefined) a[k] += mx; for (const k of HOME_Z) if (a[k] !== undefined) a[k] += mz; }   // at spawn: the post moves too
    return true;
  };

  // ------------------------------------------------------------------ populate (each part is isolated)
  const parts = [];
  const add = (name, fn) => { try { const r = fn(env); if (r && r.update) parts.push({ name, p: r, errors: 0 }); } catch (e) { console.error("[life] " + name + " failed to build", e); } };
  add("pandits", spawnPandits);
  add("people", spawnPeople);
  await tick();
  add("animals", spawnAnimals);
  add("big", spawnBig);
  await tick();
  add("ambient", spawnAmbient);
  try { offs.push(wireAnimalEvents(env)); } catch (e) { console.error("[life] animal events", e); }

  // anybody who was placed on forbidden ground is relocated before the first frame (with its home post)
  for (const a of agents) { try { keepOff(a, 0, true, true); } catch (e) { /* ignore */ } }
  if (moved) console.info("[life] " + moved + " agent(s) moved off the fight stages at spawn");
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
  offs.push(ctx.events.on("player:wave", () => onNear("wave")));
  offs.push(ctx.events.on("zone:enter", (d) => { if (!d) return; onNear("zoneEnter", d); if (d.first) onNear("zone", d); }));
  offs.push(ctx.events.on("cleared", () => onNear("cleared")));
  // the Ramlila show: everybody turns towards the arena and cheers at the bursts
  offs.push(ctx.events.on("show:start", () => { env.show.on = true; env.show.t0 = ctx.time; env.show.bursts = 0; onNear("showStart"); }));
  offs.push(ctx.events.on("show:end", () => { env.show.on = false; onNear("showEnd"); }));
  offs.push(ctx.events.on("show:burst", (d) => { env.show.bursts++; onNear("burst", d); }));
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
    const v = ctx.focus || (ctx.vehicle && ctx.vehicle.state); if (!v || !v.position) return;
    const foot = v.mode === "foot";
    if (foot !== car.foot) { car.foot = foot; car.first = true; }
    if (car.first) { car.px = v.position.x; car.pz = v.position.z; car.first = false; } else { car.px = car.x; car.pz = car.z; }
    car.x = v.position.x; car.y = v.position.y - 0.5; car.z = v.position.z; car.vx = v.velocity ? v.velocity.x : 0; car.vz = v.velocity ? v.velocity.z : 0; car.raw = Math.hypot(car.vx, car.vz);
    car.sp = foot ? car.raw * 0.5 : car.raw;
    car.wx = v.forward ? v.forward.x : 0; car.wz = v.forward ? v.forward.z : -1; car.yaw = v.yaw || 0; car.air = !v.grounded; car.honkAge += dt;
    if (car.raw > 1.2) { car.fx = car.vx / car.raw; car.fz = car.vz / car.raw; } else { car.fx = car.wx; car.fz = car.wz; }
    const veh = foot && ctx.vehicle && ctx.vehicle.state;
    if (veh) { parked.x = veh.position.x; parked.y = veh.position.y - 0.5; parked.z = veh.position.z; parked.wx = veh.forward.x; parked.wz = veh.forward.z; }
    if (Math.hypot(car.x - car.px, car.z - car.pz) > 12) { car.px = car.x; car.pz = car.z; }      // teleport / respawn: no sweep
  };
  const frustum = new THREE.Frustum(), pmat = new THREE.Matrix4(), sph = new THREE.Sphere(new THREE.Vector3(), 2.6); let fFrame = -1;
  const visible = (a, d) => {                         // would the player see this agent right now? (frustum + a small safety radius)
    if (d < 9) return true;
    if (fFrame !== frame) { fFrame = frame; pmat.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); frustum.setFromProjectionMatrix(pmat); }
    sph.center.set(a.x, a.y + 1, a.z); return frustum.intersectsSphere(sph);
  };
  const hideAgent = (a) => { if (a.pup.hidden && !a.awake) return; if (a.onHide) a.onHide(a); a.pup.hide(); if (a.extra) for (const e of a.extra) e.hide(); a.awake = false; };

  const api = {
    kit, env, nav, agents, bubbles, fx, pandits: env.pandits,
    chat: { hold, release: (a) => release(a, env), gesture },
    get offLimitsFixes() { return moved; },            // how many times an agent had to be pushed off the stages at runtime (debugging; paths and spawn spots avoid them already)
    update(dt, t) {
      if (disposed) return;
      env.dt = dt; env.time = t; frame++;
      updateCar(dt);
      const ck = ctx.clock, at = ctx.atmosphere && ctx.atmosphere.state; env.clearing = at ? at.clearing || 0 : 0; env.storm = at ? at.storm : 1;
      if (ck) { env.hour = ck.hour; env.rain = ck.rain; env.day = ck.daylight; env.night = ck.night; env.twilight = ck.twilight; env.phase = ck.phase; env.bright = clamp(ck.daylight * (1 - 0.45 * (ck.overcast || 0)), 0, 1); }
      else { env.bright = env.clearing; env.day = env.clearing; env.night = 1 - env.clearing; }
      kit.setLook(env.bright);
      if ((frame & 15) === 1) {                       // refresh the "who is out" levels (cheap, 4 times a second)
        const A = env.act, h = env.hour, wet = clamp(env.rain, 0, 1);
        A.people = curve(ACT.people, h) * (1 - 0.4 * wet); A.devotee = curve(ACT.devotee, h) * (1 - 0.2 * wet); A.kid = curve(ACT.kid, h) * (1 - 0.6 * wet); A.vendor = curve(ACT.vendor, h) * (1 - 0.3 * wet); A.spectator = curve(ACT.spectator, h) * (1 - 0.3 * wet);
        A.butterfly = clamp((env.day - 0.2) * 1.6, 0, 1) * (1 - 0.85 * wet); A.bat = 1 - sstep(0.3, 0.6, env.day);
      }
      if ((frame & 127) === 0) kit.setShadows((ctx.quality && ctx.quality.level) !== "low");
      const cx = cam.position.x, cz = cam.position.z;
      for (let i = 0; i < agents.length; i++) {
        const a = agents[i];
        const dc = Math.hypot(a.x - car.x, a.z - car.z), dm = Math.hypot(a.x - cx, a.z - cz), d = Math.min(dc, dm);
        const lod = d < NEAR ? 0 : d < FAR ? 1 : 2; a.d = d;
        // the crowd follows the clock: whoever is not "out" at this hour slips away, but never in front of the player's eyes
        const held = !!(a.convo && a.convo.active);
        if (a.actKey && ((frame + a.id) & 15) === 0 && !a.bump && !held) {
          const want = env.act[a.actKey] > a.thr;
          if (want === a.away && (a.d > 70 || !visible(a, d))) { a.away = !want; if (a.away) { hideAgent(a); a.lod = 2; } }
        }
        if (a.away) { if (guard && ((frame + a.id) & 31) === 0) keepOff(a, 0, true); continue; }
        if (lod === 2) { if (a.awake || !a.pup.hidden) hideAgent(a); a.lod = 2; if (guard && ((frame + a.id) & 31) === 0) keepOff(a, 0, true); continue; }
        let step = dt;
        if (lod === 1) { a.acc += dt; if ((frame + a.id) % 3 !== 0 && a.awake) continue; step = Math.min(a.acc, 0.25); a.acc = 0; } else if (a.acc > 0) { step = Math.min(dt + a.acc, 0.25); a.acc = 0; }
        if (!a.awake && a.onEvent) {                      // waking up near the player: catch up with a show that started (or ended) while far away
          if (env.show.on && !a.spectate) { try { a.onEvent(a, env, "showStart"); } catch (e) { /* ignore */ } }
          else if (!env.show.on && a.spectate) { try { a.onEvent(a, env, "showEnd"); } catch (e) { /* ignore */ } }
        }
        a.lod = lod; a.awake = true;
        try { if (held) talkStep(a, env, step); else { if (!a.def.sensor) env.separate(a, step); a.think(a, env, step); } if (guard) keepOff(a, step); a.render(a, env, step); }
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

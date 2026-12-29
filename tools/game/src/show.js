// The Ramlila show (owner: show agent). Two 32 m colossi on the maidan's plinths, non-interactable (no colliders): Ravana with ten heads and twenty arms, and Ram
// the archer. At dusk (clock phase "evening"), on `ctx.show.play()`, and shortly after the player first drives into the arena, Ram draws a flaming arrow, Ravana
// burns head by head, collapses in a tower of fire and the whole city fills with fireworks; the effigy then re-forms from the embers.
//   show-kit / show-head      mesh builder, painted-toy material (burn + dissolve), faces        show-ravana / show-ram      the figures
//   show-parts                GPU particle pools                                                  show-fireworks / show-fire  recipes + the display / the burning
//   show-arrow                the arrow                                                           show-sequence               the timeline
// Reads ctx.world.arena at creation time (x, z, ravana/ram {x,z,top}); falls back to a spot off the avenue with its own plinths when the world has none.
import * as THREE from "three";
import { WORLD_RADIUS } from "./config.js";
import { Bin, createToyShared, Mesher, G, clamp } from "./show-kit.js";
import { createRavana } from "./show-ravana.js";
import { createRam } from "./show-ram.js";
import { createParts } from "./show-parts.js";
import { createFireworks } from "./show-fireworks.js";
import { createArrow } from "./show-arrow.js";
import { createFire } from "./show-fire.js";
import { createSequence, makeTL } from "./show-sequence.js";

const stub = () => ({ play() { return false; }, stop() {}, update() {}, dispose() {}, playing: false });

// where the show happens: from world.arena when it exists, else a made-up maidan 60 m off the avenue
function resolveArena(ctx) {
  const w = ctx.world, a = w && w.arena, hAt = w && w.heightAt ? w.heightAt : () => 0;
  if (a && a.ravana && a.ram) {
    const top = (p) => (typeof p.top === "number" ? p.top : typeof a.plinthTop === "number" ? a.plinthTop : hAt(p.x, p.z) + 3);
    return { x: a.x, z: a.z, halfL: a.halfLength || a.radius || 60, halfW: a.halfWidth || a.radius || 25, rav: { x: a.ravana.x, z: a.ravana.z, y: top(a.ravana) }, ram: { x: a.ram.x, z: a.ram.z, y: top(a.ram) }, fromWorld: true };
  }
  const cx = -45, cz = 80, y = hAt(cx, cz) + 3;
  return { x: cx, z: cz, halfL: 60, halfW: 25, rav: { x: cx - 30, z: cz, y }, ram: { x: cx + 30, z: cz, y }, fromWorld: false };
}

async function build(ctx) {
  const level = (ctx.quality && ctx.quality.level) || "high", bin = new Bin();
  const A = resolveArena(ctx), shared = createToyShared(), lamps = ctx.atmosphere && ctx.atmosphere.lamps;
  const q = { high: 1, medium: 0.85, low: 0.7 }[level] || 1;
  const yieldTick = () => new Promise((r) => setTimeout(r, 0));

  // ---- the figures
  const rav = createRavana(ctx, shared, bin, { q }); await yieldTick();
  const ram = createRam(ctx, shared, bin, { q }); await yieldTick();
  const group = new THREE.Group(); group.name = "ramlila"; ctx.scene.add(group); group.add(rav.root, ram.root);
  if (level === "low") for (const f of [rav, ram]) f.root.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  const axis = new THREE.Vector2(A.ram.x - A.rav.x, A.ram.z - A.rav.z), span = axis.length(); axis.normalize();
  const perp = new THREE.Vector2(-axis.y, axis.x), sp = ctx.world && ctx.world.spawn ? ctx.world.spawn : { x: 0, z: 90 };
  const aud = perp.clone(); if (aud.x * (sp.x - A.x) + aud.y * (sp.z - A.z) < 0) aud.negate();      // the side the player arrives from: the figures turn their fronts that way
  // Ravana faces Ram, his chest opened ~30 degrees toward the audience so the fan of heads and arms is seen from the avenue
  { const tw = 0.5, f = new THREE.Vector2().addScaledVector(axis, Math.cos(tw)).addScaledVector(aud, Math.sin(tw)); rav.root.rotation.y = Math.atan2(f.x, f.y); }
  rav.root.position.set(A.rav.x, A.rav.y, A.rav.z);
  // Ram: shoots along +X of his rig; mirrored when that puts his chest away from the audience
  { const T = axis.clone().negate(); let th = Math.atan2(-T.y, T.x), c = new THREE.Vector2(Math.sin(th), Math.cos(th)), mirror = false;
    if (c.dot(aud) < 0) { mirror = true; th = Math.atan2(T.y, -T.x); }
    ram.root.rotation.y = th; ram.mirror = mirror; if (mirror) ram.root.scale.x *= -1; ram.root.position.set(A.ram.x, A.ram.y, A.ram.z); }
  rav.per.uBase.value = A.rav.y; ram.per.uBase.value = A.ram.y;               // the burn / dissolve work in world height above the plinth
  rav.root.updateMatrixWorld(true); ram.root.updateMatrixWorld(true);

  // a fallback world gets its own simple plinths (a real arena brings its own, with colliders)
  if (!A.fromWorld) {
    const M = new Mesher(), st = 0x8a7b64;
    for (const p of [A.rav, A.ram]) { const y0 = p.y - 3; M.add(G.box(17.6, 1.2, 13.6, 0.2, 2), [p.x, y0 + 0.6, p.z], 0x6f6354, {}); M.add(G.box(16.4, 1.1, 12.4, 0.2, 2), [p.x, y0 + 1.75, p.z], st, {}); M.add(G.box(15.2, 0.9, 11.2, 0.2, 2), [p.x, y0 + 2.55, p.z], 0xa39573, {}); }
    const g = M.build(), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }); bin.add(g); bin.add(mat);
    const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; group.add(m);
  }

  // ---- particle pools, fireworks, fire, arrow
  const parts = createParts(ctx, level); bin.add(parts);
  let now = 0, flashLevel = 0, flashApplied = 1;
  const sched = [];
  const hooks = {
    at(t, fn) { sched.push({ t, fn }); },
    emit(name, data) { ctx.events.emit(name, data); },
    flash(l) { if (!ctx.calm) flashLevel = Math.min(1, flashLevel + l * 0.55); },
  };
  const fw = createFireworks(ctx, parts, hooks);
  const fire = createFire(ctx, parts, lamps, bin);
  const arrow = createArrow(ctx, bin, parts, lamps); bin.add(arrow);

  // fire emitters on the effigy's joints, and its static glow lamps
  for (let i = 0; i < rav.heads.length; i++) fire.attach(rav.heads[i].node, [0, 0.5 * rav.heads[i].s, 0.4], 1.1, "head");
  for (const a of rav.arms) { fire.attach(a.wr, [0, 1.2, 0.3], 0.62, "hand"); if (a.k % 2 === 0) fire.attach(a.el, [0, 0.4, 0.5], 0.42, "arm"); }
  for (const [x, y, z, w] of [[-2.6, 15.6, 3.4, 1.0], [2.6, 15.6, 3.4, 1.0], [0, 17.6, 3.2, 1.0], [-3.8, 13.2, 3, 0.9], [3.8, 13.2, 3, 0.9], [0, 12.6, 3.6, 1.0], [-4.6, 17.6, 0, 0.9], [4.6, 17.6, 0, 0.9], [0, 15.6, -3.4, 0.8], [-2.4, 11.6, 0, 0.8], [2.4, 11.6, 0, 0.8]]) fire.attach(rav.chest, [x, y - 9.8, z], w, "body");
  for (const s of [-1, 1]) { fire.attach(rav.root, [s * 3.6, 1.2, 1.2], 1.2, "base"); fire.attach(rav.root, [s * 3.6, 5.4, 1.0], 0.9, "leg"); fire.attach(rav.root, [s * 5.2, 8.5, 1.5], 0.9, "skirt"); }
  fire.lights([{ ...pos(rav.root, rav.anchors.chest), k: 1.5, dist: 40, glow: 5 }, { ...pos(rav.root, { x: 0, y: 27, z: 0 }), k: 1.2, dist: 46, glow: 5.5 }, { ...pos(rav.root, { x: 0, y: 5, z: 4 }), k: 1.3, dist: 38, glow: 4.5 }]);
  function pos(root, p) { const v = new THREE.Vector3(p.x, p.y, p.z); root.localToWorld(v); return { x: v.x, y: v.y, z: v.z }; }
  // warm gem accents (always on at dusk): chest jewel + crown of Ravana, crown + chest jewel of Ram
  if (lamps) {
    const gem = (v, o) => { const h = lamps.add(Object.assign({ position: v, color: 0xff6a3a, intensity: 0.7, distance: 6, glow: 2.6, flicker: 0.45 }, o)); bin.add({ dispose() { h && h.dispose(); } }); };
    const w = new THREE.Vector3();
    gem(rav.root.localToWorld(w.set(0, 15.3, 4.3)).clone()); gem(rav.root.localToWorld(w.set(0, rav.crownY + 0.2, -2.6)).clone(), { color: 0xffb03a, glow: 2.2 });
    gem(ram.root.localToWorld(w.set(0, 18.4, 2.7)).clone(), { color: 0x66e6d8, intensity: 0.55 }); gem(ram.root.localToWorld(w.set(0, 31.6, -0.4)).clone(), { color: 0xffb03a, glow: 2.2 });
  }

  // ---- the flight: the nocked pose is deterministic, so the arrow's light chain can be laid out once, now
  const chest = new THREE.Vector3();
  const tl = makeTL(); const flightFor = () => { rav.root.localToWorld(chest.copy(rav.anchors.chest)); return clamp(ram.root.position.distanceTo(chest) / 24, 2.4, 5.0); };
  tl.flight = flightFor(); tl.recompute();
  Object.assign(ram.pose, { raise: 1, extend: 1, hand: 3, look: 1, loose: -1, drop: 0 }); ram.update(0, 0);
  arrow.plan(ram.hand, ram.aimDir, chest, tl.flight, 0.4); arrow.makeLights(lamps);
  Object.assign(ram.pose, { raise: 0, extend: 0, hand: 0, look: 0, loose: -1, drop: 0 }); ram.update(0, 0);
  arrow.hide();

  const bounds = (ctx.world && ctx.world.bounds && ctx.world.bounds.radius) || WORLD_RADIUS;
  const seq = createSequence({ ctx, rav, ram, arrow, parts, fw, fire, hooks, arena: A, lamps, bounds, wind: () => (ctx.clock ? ctx.clock.wind : 0.3) * 1.5, tl });

  // ---- sky flash hint: the shared IBL gain (atmosphere.debug.tune.ibl) pulses with each burst, composed multiplicatively with whoever else uses it
  const tune = ctx.atmosphere && ctx.atmosphere.debug && ctx.atmosphere.debug.tune;
  const applyFlash = (dt) => {
    flashLevel *= Math.exp(-dt * 3.6); if (flashLevel < 0.003) flashLevel = 0;
    if (!tune) return; const want = 1 + flashLevel * 1.0, cur = tune.ibl;
    if (typeof cur === "number" && isFinite(cur)) { tune.ibl = (cur / flashApplied) * want; flashApplied = want; }
  };

  // ---- triggers
  let disposed = false, lastEnd = -1e9, lastAuto = -1e9, entered = false, entryT = 0;
  const play = (o) => { if (disposed || seq.playing) return false; parts.setNow(now); const ok = seq.start(o); if (ok && o && o.at) debugSeek(o.at); lastAuto = ctx.time; return ok; };
  const off = [ctx.events.on("clock:phase", (d) => { if (d && d.phase === "evening" && !seq.playing && !(ctx.clock && ctx.clock.lapsing) && ctx.time - lastAuto > 45) play(); })];
  const inArena = (p) => { const dx = p.x - A.x, dz = p.z - A.z, u = dx * axis.x + dz * axis.y, v = dx * perp.x + dz * perp.y; return Math.abs(u) < A.halfL - 4 && Math.abs(v) < A.halfW - 2; };

  // ---- sleeping: only animate a figure that is in view and not absurdly far (the schedule always runs)
  const frustum = new THREE.Frustum(), pm = new THREE.Matrix4(), sph = new THREE.Sphere();
  const awakeFig = (f, always) => {
    if (always) return true; const c = ctx.camera; sph.center.copy(f.root.position); sph.center.y += 16; sph.radius = 34;
    if (c.position.distanceTo(sph.center) > 360) return false;
    return frustum.intersectsSphere(sph);
  };

  function step(dt) {
    now += dt; parts.setNow(now);
    const clk = ctx.clock;
    if (clk) {
      const lamp = clk.lampLevel, day = clk.daylight;
      shared.uTime.value = now; shared.uWind.value = clk.wind; shared.uGlow.value = 0.12 + 0.95 * lamp; shared.uLift.value = 0.035 + 0.125 * (1 - day); shared.uRim.value = 0.18 + 0.4 * (1 - day);
      shared.uFlood.value.set(0.62, 0.36, 0.14).multiplyScalar(0.25 + 0.75 * lamp); parts.U.uDay.value = day; parts.U.uGain.value = 1 - 0.3 * day;
    } else shared.uTime.value = now;
    // scheduled one-shots (fireworks bursts, launch events)
    for (let i = 0; i < sched.length; i++) { const s = sched[i]; if (s.t <= now) { sched.splice(i, 1); i--; try { s.fn(); } catch (e) { console.error(e); } } }
    // the player arrives in the arena: a show shortly after (once per session, if none ran in the last ~4 minutes)
    const who = ctx.focus || (ctx.vehicle && ctx.vehicle.state);
    if (!entered && who) { if (inArena(who.position)) { entryT += dt; if (entryT > 3 && !seq.playing && ctx.time - lastAuto > 240) { entered = true; play(); } else if (entryT > 3 && seq.playing) entered = true; } else entryT = 0; }
    ctx.camera.updateMatrixWorld(); pm.multiplyMatrices(ctx.camera.projectionMatrix, ctx.camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pm);
    const playing = seq.playing;
    seq.update(dt, now);
    const aw = awakeFig(rav, playing), am = awakeFig(ram, playing);
    if (aw || playing) rav.update(dt, now);
    if (am && !playing) ram.update(dt, now);
    applyFlash(dt);
    parts.update(0);
  }

  function debugSeek(t) { if (!seq.playing || t < seq.T) { sched.length = 0; seq.finish(); parts.clear(); fire.stop(); parts.setNow(now); seq.start(); } let n = 0; while (seq.playing && seq.T < t && n++ < 20000) step(1 / 30); parts.flushAll(); }

  const api = {
    play, arena: A, figures: { ravana: rav, ram }, particles: parts,
    get playing() { return seq.playing; }, get time() { return seq.T; },
    stop() { sched.length = 0; seq.finish(); parts.clear(); fire.stop(); },
    update(dt) { if (!disposed) step(Math.min(dt, 0.05)); },
    debugSeek,
    debug: { seq, fw, fire, arrow, parts, rav, ram, step, sched, tl, shared, group },
    dispose() {
      disposed = true; for (const o of off) o(); sched.length = 0; seq.finish(); fire.stop();
      if (tune && flashApplied) { tune.ibl = tune.ibl / flashApplied; flashApplied = 1; }
      ctx.scene.remove(group); for (const f of [rav, ram]) f.root.traverse((o) => { if (o.isInstancedMesh) o.dispose(); });
      parts.dispose(); bin.dispose();
    },
  };
  console.info("[show] ravana " + Math.round(rav.tris / 1000) + "k tris, ram " + Math.round(ram.tris / 1000) + "k tris, arena " + (A.fromWorld ? "from world" : "fallback") + ", span " + span.toFixed(0) + " m, flight " + tl.flight.toFixed(1) + " s");
  return api;
}

export async function createShow(ctx) {
  try { return await build(ctx); } catch (e) { console.error("show: the Ramlila could not be built, continuing without it", e); return stub(); }
}

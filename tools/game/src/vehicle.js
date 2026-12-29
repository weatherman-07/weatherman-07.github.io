// The player's auto-rickshaw (owner: vehicle+physics agent). Glue between the dynamics (Rapier raycast vehicle + our tyre model, run inside
// every fixed physics step), the procedural model, the effects and the event bus. See CONTRACT.md for the public interface.
//   ctx.vehicle = { group, body, state, update, sync, reset, summon, setParked, addBoost, impulse, honk, toggleHeadlights, tune, dyn, model, fx, dispose }
// Parked (the player is on foot, `state.parked`): engine off, no driver, no exhaust, held still; headlights keep following the clock.
// Extras on `state` (beyond the contract): braking, reversing, throttle, slip/skid 0..1, driftAngle, driftAmt, airtime, honking, bottomed.
import { createDynamics } from "./vehicle-dynamics.js";
import { createRickshawModel } from "./vehicle-model.js";
import { createVehicleFx } from "./vehicle-fx.js";
import { SPEC } from "./vehicle-spec.js";
import { clamp } from "./vehicle-geo.js";

export async function createVehicle(ctx) {
  const { THREE } = ctx, phys = ctx.physics, world = ctx.world, bus = ctx.events;
  try { await Promise.race([Promise.all(['40px Anton', '40px "Permanent Marker"'].map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, 1200))]); } catch (e) { /* decals fall back to system fonts */ }
  const gy = (x, z) => (world && world.heightAt ? world.heightAt(x, z) : 0);
  const sp = (world && world.spawn) || { x: 0, z: 0, yaw: 0 };
  const spawn = { x: sp.x, y: gy(sp.x, sp.z) + 0.95, z: sp.z, yaw: sp.yaw || 0 };

  const dyn = createDynamics({ RAPIER: ctx.RAPIER, world: phys.world, tag: phys.tag, spawn });
  const body = dyn.body, model = createRickshawModel({ quality: ctx.quality });
  const group = model.root; group.position.set(spawn.x, spawn.y, spawn.z); ctx.scene.add(group);
  if (ctx.quality && ctx.quality.level === "low") { model.spot.visible = false; }
  const fx = createVehicleFx(ctx, model);
  try { const rr = ctx.atmosphere && ctx.atmosphere.rain && ctx.atmosphere.rain.roof; if (rr) { rr.y = 1.17; rr.x = 0.62; rr.z = 0.3; rr.zr = 0.92; } } catch (e) { /* atmosphere without roof splashes */ }   // rain splashes land on our canvas roof

  const state = {
    speed: 0, speedMs: 0, position: new THREE.Vector3(spawn.x, spawn.y, spawn.z), forward: new THREE.Vector3(-Math.sin(spawn.yaw), 0, -Math.cos(spawn.yaw)), velocity: new THREE.Vector3(),
    yaw: spawn.yaw, grounded: true, drifting: false, boosting: false, boost: 1, steer: 0, rpm: 0.2, upsideDown: false, inWater: false, headlights: true,
    braking: false, reversing: false, throttle: 0, skid: 0, driftAngle: 0, driftAmt: 0, airtime: 0, honking: false, bottomed: false, quaternion: new THREE.Quaternion(),
    parked: false, engineOn: true,
  };
  const offs = [];
  let disposed = false, manualLights = false;

  // a settled, parked rickshaw keeps only its vertical freedom
  let held = false, settleN = 0;
  function hold(on) {
    held = on; settleN = 0;
    body.setEnabledTranslations(!on, true, !on, true); body.setEnabledRotations(!on, !on, !on, true);
    if (on) { body.setLinvel({ x: 0, y: 0, z: 0 }, true); body.setAngvel({ x: 0, y: 0, z: 0 }, true); }
  }

  // ------------------------------------------------------------------------------------------------ pose interpolation + per-step hooks
  const prevP = new THREE.Vector3(spawn.x, spawn.y, spawn.z), curP = prevP.clone(), prevQ = new THREE.Quaternion(), curQ = new THREE.Quaternion(), rq = new THREE.Quaternion();
  const readPose = (p, q) => { const t = body.translation(), r = body.rotation(); p.set(t.x, t.y, t.z); q.set(r.x, r.y, r.z, r.w); };
  readPose(curP, curQ); prevP.copy(curP); prevQ.copy(curQ);
  const inp = { throttle: 0, steer: 0, handbrake: false, boost: false };
  const acc = { x: 0, y: 0, z: 0 }, lastV = new THREE.Vector3(), tmpV = new THREE.Vector3(), tmpW = new THREE.Vector3();
  let waterF = 0, boosting = false, boostLocked = false, boostIdle = 0, padBoost = 0, hornT = 0, lastHonk = -9, flipCount = 0;
  const PS = typeof phys.addPreStep === "function";
  if (PS) {
    offs.push(phys.addPreStep((dt) => {
      const lv = body.linvel();
      if (lastV.lengthSq() > 0 || state.speedMs > 0) {
        const ax = (lv.x - lastV.x) / dt, ay = (lv.y - lastV.y) / dt, az = (lv.z - lastV.z) / dt, r = dyn.right, u = dyn.up, f = dyn.fwd;
        const cx = clamp(ax * r[0] + ay * r[1] + az * r[2], -40, 40), cy = clamp(ax * u[0] + ay * u[1] + az * u[2], -40, 40), cz = clamp(-(ax * f[0] + ay * f[1] + az * f[2]), -40, 40);
        const k = Math.min(1, dt * 12); acc.x += (cx - acc.x) * k; acc.y += (cy - acc.y) * k; acc.z += (cz - acc.z) * k;
      }
      lastV.set(lv.x, lv.y, lv.z);
      if (waterF > 0) {                                                  // water: partial buoyancy
        const J = SPEC.mass * 9.81 * SPEC.gravityScale * 0.5 * waterF * dt; body.applyImpulse({ x: 0, y: J, z: 0 }, true);
      }
      dyn.step(dt, inp);
      if (state.parked && !held) {                                         // parked: once it has settled, pin it so the walker cannot shove it around
        const v = body.linvel();
        settleN = dyn.grounded && v.x * v.x + v.z * v.z < 0.8 && Math.abs(v.y) < 0.35 ? settleN + 1 : 0;
        if (settleN > 25) hold(true);
      }
    }));
    offs.push(phys.addPostStep(() => { prevP.copy(curP); prevQ.copy(curQ); readPose(curP, curQ); }));
  }

  // ------------------------------------------------------------------------------------------------ respawn bookkeeping
  const safe = [], SAFE_N = 10; let safeT = 0, boundsT = 0;
  const pickSafe = () => {
    for (let i = safe.length - 1; i >= 0; i--) if (ctx.time - safe[i].t >= 1.6) return safe[i];
    return safe[0] || { x: spawn.x, y: spawn.y, z: spawn.z, yaw: spawn.yaw };
  };
  function reset(pos) {
    let x, y, z, yaw = state.yaw;
    if (pos && typeof pos.x === "number" && typeof pos.z === "number") {
      x = pos.x; z = pos.z; y = typeof pos.y === "number" ? pos.y : gy(x, z) + 0.95; if (typeof pos.yaw === "number") yaw = pos.yaw;
    } else { const s = pickSafe(); x = s.x; z = s.z; y = s.y + 0.55; yaw = s.yaw; }
    hold(false); dyn.teleport(x, y, z, yaw);
    curP.set(x, y, z); prevP.copy(curP); curQ.set(0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)); prevQ.copy(curQ);
    lastV.set(0, 0, 0); acc.x = acc.y = acc.z = 0; padBoost = 0; boosting = false; waterF = 0; dyn.setWater(0);
    state.position.set(x, y, z); state.yaw = yaw; state.forward.set(-Math.sin(yaw), 0, -Math.cos(yaw)); state.velocity.set(0, 0, 0); state.upsideDown = false; state.drifting = false;
    group.position.copy(curP); group.quaternion.copy(curQ);
    fx.clear(); bus.emit("vehicle:reset", { x, y, z, yaw });
  }
  const honk = () => {
    if (disposed || ctx.time - lastHonk < 0.14) return; lastHonk = ctx.time; hornT = 0.4; state.honking = true; model.honk();
    bus.emit("vehicle:honk", { x: state.position.x, y: state.position.y, z: state.position.z, yaw: state.yaw });
  };
  // the player steps out / in
  function setParked(on) {
    state.parked = !!on; state.engineOn = !on; model.drv.group.visible = !on;
    if (!on) hold(false); else settleN = 0;
    if (on) { padBoost = 0; hornT = 0; state.honking = false; }
  }
  // fetched by the walker: appear at `pos` in a puff of road dust with a peep of the horn
  function summon(pos, yaw) {
    reset({ x: pos.x, y: pos.y, z: pos.z, yaw: yaw !== undefined ? yaw : pos.yaw });
    safe.length = 0; safe.push({ x: pos.x, y: state.position.y - 0.55, z: pos.z, yaw: state.yaw, t: ctx.time - 2 });
    fx.landing(state.position.x, state.position.y - 0.85, state.position.z, 0.9);
    lastHonk = -9; honk();
  }
  const toggleHeadlights = () => { manualLights = true; state.headlights = !state.headlights; return state.headlights; };
  const onKey = (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || (e.key !== "l" && e.key !== "L") || ctx.paused) return;
    const t = e.target; if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
    toggleHeadlights();
  };
  window.addEventListener("keydown", onKey, true); offs.push(() => window.removeEventListener("keydown", onKey, true));
  offs.push(bus.on("input:honk", honk), bus.on("input:reset", () => { if (!(ctx.player && ctx.player.state && ctx.player.state.mode === "foot")) reset(); }), bus.on("input:lights", toggleHeadlights));
  // hard hits on the car: sparks + the hanging bits swing
  offs.push(bus.on("impact", (d) => {
    if (!d || d.other !== "vehicle" && d.kind !== "vehicle") return;
    const dx = d.x - state.position.x, dz = d.z - state.position.z, l = Math.hypot(dx, dz) || 1, c = Math.cos(state.yaw), s = Math.sin(state.yaw);
    const lx = (dx * c - dz * s) / l, lz = (dx * s + dz * c) / l;                        // impact direction in the car frame (x right, z back)
    model.kick(-lx * Math.min(2, d.strength * 3), -lz * Math.min(2, d.strength * 3));
    if (d.strength > 0.28 && (d.kind === "world" || d.kind === "stone" || d.kind === "bell" || d.kind === "wall" || d.kind === "metal")) fx.sparks(d.x, d.y, d.z, -lx * 0.5, 0.6, -lz * 0.5, d.strength);
  }));

  // ------------------------------------------------------------------------------------------------ per-frame
  const spin = [0, 0, 0], wheelV = [0, 0, 0], mf = { steerAngle: 0, susp: dyn.susp, spin, ax: 0, ay: 0, az: 0, speed: 0, rpm: 0.2, throttle: 0, braking: false, reversing: false, boosting: false, headlights: true, night: 1, grounded: true, drifting: false, landed: 0, hazard: false, handbrake: false };
  const ff = { now: 0, pos: state.position, vel: state.velocity, fwd: state.forward, speed: 0, contact: dyn.contact, cp: dyn.cp, cn: dyn.cn, skid: 0, skidRear: 0, skidFront: 0, drifting: false, driftAmt: 0, throttle: 0, rpm: 0.2, boosting: false, braking: false, inWater: false, waterLevel: 0, scrape: 0 };
  let wasDrift = false, wasBoost = false, wasWater = false, gearSm = 0, rpmSm = 0.2, groundedSm = 0.2, splashT = 0, rpmGear = 0;

  function update(dt, t, input) {
    if (disposed) return;
    inp.throttle = clamp((input && input.throttle) || 0, -1, 1); inp.steer = clamp((input && input.steer) || 0, -1, 1); inp.handbrake = !!(input && input.handbrake);
    state.throttle = inp.throttle;
    // boost tank: drains while held, recharges after a short pause (faster while drifting); an empty tank locks until the key is released
    const key = !!(input && input.boost);
    if (!key) boostLocked = false;
    let on = false;
    if (padBoost > 0) { on = true; padBoost -= dt; }
    else if (key && !boostLocked && !state.upsideDown && dyn.flipping <= 0 && state.boost > 0.015) { on = true; state.boost = Math.max(0, state.boost - dt * 0.27); boostIdle = 0; if (state.boost <= 0.001) boostLocked = true; }
    if (!on) { boostIdle += dt; if (boostIdle > 0.6) state.boost = Math.min(1, state.boost + dt * (0.1 + 0.3 * state.driftAmt)); }
    else if (padBoost <= 0 && state.boost > 0.001) { /* tank drain handled above */ }
    boosting = on; inp.boost = on;
    if (boosting !== wasBoost) { wasBoost = boosting; bus.emit("vehicle:boost", { on: boosting }); }
    state.boosting = boosting;
    if (hornT > 0) { hornT -= dt; if (hornT <= 0) state.honking = false; }
    // water
    const wl = world && typeof world.waterLevel === "number" ? world.waterLevel : null;
    if (wl !== null) {
      const depth = wl - (state.position.y - 0.52); waterF = clamp(depth / 0.5, 0, 1); dyn.setWater(waterF);
      const inW = depth > 0.1;
      if (inW && !wasWater && state.speedMs > 1.5) { const p = { x: state.position.x, y: wl, z: state.position.z, speed: state.speedMs }; bus.emit("vehicle:splash", p); fx.splash(p.x, p.y + 0.05, p.z, state.speedMs, 1); splashT = 0.5; }
      else if (inW && state.speedMs > 6) { splashT -= dt; if (splashT <= 0) { splashT = 0.45; bus.emit("vehicle:splash", { x: state.position.x, y: wl, z: state.position.z, speed: state.speedMs * 0.5 }); } }
      wasWater = inW; state.inWater = inW;
    } else { waterF = 0; dyn.setWater(0); state.inWater = false; }
    // tipped over: flip back after a second
    if (dyn.rolledTimer > 1.0 && dyn.flipping <= 0) { hold(false); dyn.startFlip(); flipCount++; bus.emit("vehicle:flip", { count: flipCount }); }
    // safe spots + falling out of the world
    safeT += dt;
    if (safeT > 0.45 && dyn.grounded && dyn.upDot > 0.85 && !state.inWater && dyn.speed < 35) {
      safeT = 0; const p = state.position; safe.push({ x: p.x, y: p.y, z: p.z, yaw: state.yaw, t: ctx.time }); if (safe.length > SAFE_N) safe.shift();
    }
    boundsT += dt;
    if (boundsT > 0.3) {
      boundsT = 0; const p = state.position, R = (world && world.bounds && world.bounds.radius) || 150;
      if (p.y < gy(p.x, p.z) - 22 || p.y < -60 || Math.hypot(p.x, p.z) > R + 28) reset();
    }
    if (!PS) dyn.step(dt, inp);                                           // fallback when the physics module has no step hooks
    // follow the atmosphere: lamps on at night, off when the dawn arrives (unless the player toggled them)
    const dark = ctx.clock ? ctx.clock.lampLevel : 1;              // 1 at night, 0 in bright daylight (the world clock decides)
    if (!manualLights) state.headlights = dark > 0.35;
    mf.night = clamp(dark, 0.12, 1);
  }

  function sync(dt, t) {
    if (disposed) return;
    const a = PS ? phys.alpha : 1;
    rq.slerpQuaternions(prevQ, curQ, a); tmpV.lerpVectors(prevP, curP, a);
    group.position.copy(tmpV); group.quaternion.copy(rq);
    state.position.copy(tmpV); state.quaternion.copy(rq);
    const lv = body.linvel(); state.velocity.set(lv.x, lv.y, lv.z);
    tmpW.set(0, 0, -1).applyQuaternion(rq); tmpW.y = 0; if (tmpW.lengthSq() > 1e-4) { tmpW.normalize(); state.forward.copy(tmpW); }
    state.yaw = Math.atan2(-state.forward.x, -state.forward.z);
    state.speedMs = state.velocity.length(); state.speed = state.speedMs * 3.6;
    state.grounded = dyn.airtime < 0.09; state.upsideDown = dyn.upsideDown; state.steer = dyn.steerNorm;
    state.drifting = dyn.drifting; state.driftAngle = dyn.driftAngle; state.driftAmt = dyn.driftAmt; state.airtime = dyn.airtime; state.braking = dyn.braking; state.reversing = dyn.reversing;
    state.skid = dyn.skid; state.bottomed = !!dyn.bottomed;
    if (state.drifting !== wasDrift) { wasDrift = state.drifting; bus.emit("vehicle:drift", { on: state.drifting }); }
    const landed = dyn.landed; if (landed) { dyn.landed = 0; if (landed > 0.12) { bus.emit("vehicle:land", { strength: landed }); fx.landing(state.position.x, state.position.y - 0.5, state.position.z, landed); } }

    // engine: a three-speed gearbox gives the audio its putt-putt rise and fall
    const v = Math.abs(dyn.vf), airborne = !state.grounded;
    const g = v < 5.2 ? 0 : v < 11 ? 1 : 2, lo = [0, 4.0, 8.6][g], hi = [5.8, 12, 24][g];
    if (g !== gearSm) { gearSm = g; rpmSm -= 0.16; }
    const load = clamp(state.throttle, -1, 1), target = airborne ? 0.3 + 0.62 * Math.max(0, load) : 0.2 + 0.6 * clamp((v - lo) / (hi - lo), 0, 1) + 0.12 * Math.max(0, load) + (state.boosting ? 0.1 : 0);
    rpmSm += (clamp(target, 0.14, 1) - rpmSm) * Math.min(1, dt * (airborne ? 9 : 7)); state.rpm = clamp(rpmSm, 0.12, 1);
    if (state.parked) { state.rpm = 0; state.throttle = 0; state.braking = false; state.reversing = false; rpmSm = 0.14; }

    // wheel spin angles (rolling forward = decreasing angle about +X)
    for (let i = 0; i < 3; i++) {
      let wv = dyn.contact[i] ? dyn.wheelV[i] : wheelV[i] * (1 - Math.min(1, dt * 0.6));
      if (i > 0) {
        if (dyn.handbrakeOn && v > 1) wv = 0; else if (dyn.rearGround && state.throttle > 0.5 && v < 7) wv += (1 - v / 7) * 8 * state.throttle; else if (airborne) wv = wv + (state.throttle * 14 - wv) * Math.min(1, dt * 3);
      }
      wheelV[i] = wv; spin[i] -= wv * dt / SPEC.wheelR;
    }

    // model + fx
    mf.steerAngle = dyn.steerAngle; mf.ax = acc.x; mf.ay = acc.y; mf.az = acc.z; mf.speed = state.speedMs; mf.rpm = state.rpm; mf.throttle = state.throttle;
    mf.braking = state.braking || (state.throttle < -0.1 && dyn.vf > 0.5); mf.reversing = state.reversing; mf.boosting = state.boosting; mf.headlights = state.headlights; mf.grounded = state.grounded; mf.drifting = state.drifting;
    mf.landed = landed; mf.hazard = state.upsideDown; mf.handbrake = dyn.handbrakeOn; mf.calm = !!ctx.calm; mf.parked = state.parked;
    model.update(mf, dt, t);
    ff.now = t; ff.speed = state.speedMs; ff.skid = dyn.skid; ff.skidRear = dyn.skidRear; ff.skidFront = dyn.skidFront; ff.drifting = state.drifting; ff.driftAmt = state.driftAmt;
    ff.throttle = Math.max(0, state.throttle); ff.rpm = state.rpm; ff.boosting = state.boosting; ff.braking = state.braking; ff.inWater = state.inWater; ff.waterLevel = (world && world.waterLevel) || 0;
    ff.scrape = dyn.bottomed && state.speedMs > 7 ? 0.5 : 0; ff.contact = dyn.contact; ff.parked = state.parked;
    fx.update(dt, ff);
  }

  return {
    group, body, state, dyn, model, fx, tune: SPEC.handling, spec: SPEC,
    update, sync, reset, summon, setParked, honk, toggleHeadlights,
    addBoost(amount = 0.25) {
      state.boost = Math.min(1, state.boost + Math.max(0, amount)); padBoost = Math.max(padBoost, 0.5 + 2.2 * amount);
      const f = state.forward, J = SPEC.mass * (3 + 6 * amount); body.applyImpulse({ x: f.x * J, y: 0, z: f.z * J }, true);
    },
    impulse(v) {                                                          // a velocity change in m/s when small, a raw Rapier impulse (N s) when large
      if (!v) return; const l = Math.hypot(v.x, v.y, v.z), k = l > 80 ? 1 : SPEC.mass; body.applyImpulse({ x: v.x * k, y: v.y * k, z: v.z * k }, true);
    },
    dispose() {
      if (disposed) return; disposed = true;
      for (const f of offs.splice(0)) { try { f(); } catch (e) { /* ignore */ } }
      try { fx.dispose(); } catch (e) { console.error(e); }
      try { model.dispose(); } catch (e) { console.error(e); }
      try { dyn.dispose(); } catch (e) { /* world may be gone */ }
      ctx.scene.remove(group);
    },
  };
}

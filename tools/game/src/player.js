// The player (owner: player agent): a walking character with a Rapier kinematic character controller who can hop into the
// auto-rickshaw. See CONTRACT.md rounds 6 and 7.
//   ctx.player = { state, vehicleInput(input), toggle(), setMode(m), teleport(x,z,yaw), lock(reason), unlock(reason), wave(),
//                  update(dt,t,input), sync(dt,t), dispose() }
// state.position is the capsule centre (about 0.8 m above the feet, like the rickshaw's body centre); state.feetY is the ground.
// Movement runs in fixed physics steps (a pre-step hook) and is interpolated for drawing, like the vehicle.
import * as THREE from "three";
import { GROUP, groups } from "./config.js";
import { createPlayerModel, strideLength } from "./player-model.js";
import { createSpots } from "./player-spots.js";

const PLAYER_GROUP = 0x0010;                  // own membership bit: the rickshaw does not collide with it, ray casts skip it
const RAD = 0.3, HALF = 0.5, CY = RAD + HALF, SKIN = 0.025;
const WALK = 2.4, RUN = 8, GRAV = 22, JUMP_H = 1.15, WADE = 0.75;
const BOARD_RANGE = 15;
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const damp = (cur, to, rate, dt) => to + (cur - to) * Math.exp(-rate * dt);
const dampAngle = (cur, to, rate, dt) => cur + wrap(to - cur) * (1 - Math.exp(-rate * dt));
const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
const smooth = (u) => u * u * (3 - 2 * u);

export async function createPlayer(ctx) {
  const { RAPIER } = ctx, phys = ctx.physics, world = ctx.world, vehicle = ctx.vehicle, bus = ctx.events, pw = phys.world;
  const offs = [];
  let disposed = false;

  // ------------------------------------------------------------------------------------------------ body + controller
  const body = pw.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 50, 0));
  const collider = pw.createCollider(RAPIER.ColliderDesc.capsule(HALF, RAD).setCollisionGroups(groups(PLAYER_GROUP, GROUP.WORLD | GROUP.PROP)).setFriction(0), body);
  phys.tag(collider, "player");
  const cc = pw.createCharacterController(SKIN);
  cc.setUp({ x: 0, y: 1, z: 0 });
  cc.setSlideEnabled(true);
  cc.enableAutostep(0.42, 0.15, false);
  cc.enableSnapToGround(0.35);
  cc.setMaxSlopeClimbAngle(50 * Math.PI / 180);
  cc.setMinSlopeSlideAngle(55 * Math.PI / 180);
  cc.setApplyImpulsesToDynamicBodies(true);
  cc.setCharacterMass(35);
  const QUERY = groups(GROUP.PROP, GROUP.WORLD | GROUP.PROP | GROUP.VEHICLE), QFLAGS = RAPIER.QueryFilterFlags.EXCLUDE_SENSORS;

  const spots = createSpots(ctx, collider, { r: RAD, hh: HALF });
  const model = createPlayerModel(ctx);
  const lantern = ctx.atmosphere && ctx.atmosphere.lamps ? ctx.atmosphere.lamps.add({ position: new THREE.Vector3(0, -50, 0), color: 0xffc468, intensity: 0.22, distance: 7.5, flicker: 0.05, glow: false }) : null;

  // ------------------------------------------------------------------------------------------------ state
  const state = {
    mode: "foot", position: new THREE.Vector3(), forward: new THREE.Vector3(0, 0, -1), velocity: new THREE.Vector3(),
    speed: 0, speedMs: 0, yaw: 0, grounded: true, running: false, jumping: false, inWater: false, upsideDown: false, feetY: 0,
  };
  const prevP = new THREE.Vector3(), curP = new THREE.Vector3();
  const intent = { x: 0, z: 0, mag: 0, run: false };
  const locks = new Set();
  let vx = 0, vz = 0, vy = 0, coyote = 0, jumpBuf = 0, airTime = 0, stuckT = 0, safeT = 0;
  let transit = null;                          // { type: "run"|"wait"|"in"|"out", t, dur, from, to, arc }
  let exitWant = false, exitT = 0, waveT = 0, landT = 0, landK = 0;
  let phase = 0, stepN = 0, visY = 0, faceRate = 0, headYaw = 0, headPitch = 0, idleLookT = 2, idleYaw = 0, idlePitch = 0;
  let hintT = 0, hinted = false, droveHint = false, hasTalk = false;
  const talkAt = new THREE.Vector3(), safe = [], anim = { t: 0, phase: 0, speed: 0, air: 0, vy: 0, land: 0, wave: 0, hop: null, hopIn: false, lean: 0, headYaw: 0, headPitch: 0, slope: 0, tilt: 0 };
  const P = { x: 0, y: 0, z: 0 }, desired = { x: 0, y: 0, z: 0 }, next = { x: 0, y: 0, z: 0 };
  const parked = { throttle: 0, steer: 0, brake: false, handbrake: true, boost: false };
  const stages = (world && world.arena && world.arena.stages) || [];

  const emit = (name, data) => bus.emit(name, data);
  const here = () => ({ x: state.position.x, y: state.feetY, z: state.position.z });
  const toast = (text, ms) => { try { ctx.ui && ctx.ui.toast && ctx.ui.toast(text, ms, "ride"); } catch (e) { /* ui optional */ } };
  const keyName = (k) => (ctx.ui && ctx.ui.device === "gamepad" ? (k === "E" ? "Y" : "R3") : k);
  const busy = () => locks.size > 0 || !!(ctx.dialogue && ctx.dialogue.active) || !!(ctx.questUI && ctx.questUI.open);

  // put the capsule somewhere at once (feet coordinates)
  function place(x, feet, z) {
    const y = feet + CY + SKIN;
    P.x = x; P.y = y; P.z = z;
    body.setTranslation(P, false); body.setNextKinematicTranslation(P);
    curP.set(x, y, z); prevP.copy(curP); state.position.copy(curP); state.feetY = feet; visY = feet;
    vx = vz = vy = 0; airTime = 0; stuckT = 0; state.velocity.set(0, 0, 0); state.speed = state.speedMs = 0; state.grounded = true; state.jumping = false;
  }
  const face = (yaw) => { state.yaw = yaw; state.forward.set(-Math.sin(yaw), 0, -Math.cos(yaw)); };
  const solid = (on) => { try { collider.setEnabled(on); } catch (e) { /* older build */ } };

  // ------------------------------------------------------------------------------------------------ walking (fixed step)
  // the fight decks are for the fighters: the walker stops at their edge
  function keepOffStages(n, feet) {
    for (let i = 0; i < stages.length; i++) {
      const s = stages[i], dx = n.x - s.x, dz = n.z - s.z;
      if (feet < s.top - 1.5 || dx * dx + dz * dz > 225) continue;
      const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw), lf = dx * fx + dz * fz, lx = dx * -fz + dz * fx, W = s.w / 2 + RAD, D = s.d / 2 + RAD;
      if (Math.abs(lx) >= W || Math.abs(lf) >= D) continue;
      const side = W - Math.abs(lx) < D - Math.abs(lf), nl = side ? (lx < 0 ? -W : W) : lx, nf = side ? lf : (lf < 0 ? -D : D);
      n.x = s.x + nl * -fz + nf * fx; n.z = s.z + nl * fx + nf * fz;
    }
  }
  function walk(h) {
    const t = body.translation(), feet = t.y - CY - SKIN, WL = spots.WL;
    const wet = clamp((WL - feet) / 0.6, 0, 1), frozen = busy();
    let tx = 0, tz = 0;
    if (transit && transit.type === "run") {
      const c = vehicle.state.position, dx = c.x - t.x, dz = c.z - t.z, l = Math.hypot(dx, dz) || 1;
      tx = dx / l * 10; tz = dz / l * 10;
    } else if (!frozen && !transit && intent.mag > 0.02) {
      const sp = (intent.run ? RUN : WALK * Math.min(1, intent.mag / 0.85)) * (1 - 0.45 * wet);
      const k = sp / intent.mag; tx = intent.x * k; tz = intent.z * k;
    }
    // accelerate towards the wanted velocity: snappy on the ground, a little steering in the air
    const dx = tx - vx, dz = tz - vz, dl = Math.hypot(dx, dz);
    if (dl > 1e-5) {
      const faster = tx * tx + tz * tz > vx * vx + vz * vz;
      const a = state.grounded ? (faster ? (vx * vx + vz * vz > WALK * WALK * 0.7 ? 15 : 24) : 52) : (tx || tz ? 13 : 2);    // break into a run, do not snap into it
      const k = Math.min(1, a * h / dl); vx += dx * k; vz += dz * k;
    }
    coyote = state.grounded ? 0.1 : coyote - h;
    if (jumpBuf > 0) {
      jumpBuf -= h;
      if (coyote > 0 && !frozen && !transit) {
        vy = Math.sqrt(2 * GRAV * JUMP_H) * (1 - 0.25 * wet); coyote = 0; jumpBuf = 0; state.jumping = true; state.grounded = false;
        emit("player:jump", here());
      }
    }
    vy = Math.max(-24, vy - GRAV * h);
    if (state.grounded && vy < 0) vy = -2;
    if (vy > 0) cc.disableSnapToGround(); else cc.enableSnapToGround(0.35);
    desired.x = vx * h; desired.y = vy * h; desired.z = vz * h;
    cc.computeColliderMovement(collider, desired, QFLAGS, QUERY);
    const m = cc.computedMovement(), wasGround = state.grounded;
    let grounded = cc.computedGrounded() && vy <= 0;
    next.x = t.x + m.x; next.y = t.y + m.y; next.z = t.z + m.z;
    if (vy > 0 && m.y < desired.y * 0.4) vy = 0;                                     // bumped our head

    // the world's limits
    const R = ((world && world.bounds && world.bounds.radius) || 150) - 1.2, rr = Math.hypot(next.x, next.z);
    if (rr > R) { next.x *= R / rr; next.z *= R / rr; }
    keepOffStages(next, feet);
    // deep water: never walk (or jump) further in; a bridge or ledge above the bed counts as ground
    if (spots.H(next.x, next.z) < WL - WADE) {
      const from = Math.max(feet, WL - WADE) + 0.6, g = spots.groundY(next.x, next.z, from);
      if (g < WL - WADE) {
        const gh = spots.groundY(t.x, t.z, from);
        if (g < gh - 0.02 || gh >= WL - WADE) {
          if (spots.groundY(next.x, t.z, from) >= WL - WADE) { next.z = t.z; vz = 0; }
          else if (spots.groundY(t.x, next.z, from) >= WL - WADE) { next.x = t.x; vx = 0; }
          else { next.x = t.x; next.z = t.z; vx = vz = 0; }
        }
        const floatY = WL - WADE + CY + SKIN;                                        // already out of our depth: tread water
        if (next.y < floatY && spots.groundY(next.x, next.z, from) < WL - WADE) { next.y = floatY; vy = 0; grounded = true; }
      }
    }
    // never under the terrain
    const floor = spots.H(next.x, next.z);
    if (next.y - CY < floor - 0.45) { next.y = floor + CY + SKIN; vy = 0; grounded = true; }
    if (next.y < -30) { respawn(); return; }

    if (!grounded) airTime += h;
    else {
      if (!wasGround && airTime > 0.2 && vy < 0) {
        const strength = clamp(-vy / 11, 0.1, 1);
        landT = 0.26; landK = 0.35 + 0.65 * strength;
        emit("player:land", { strength, x: next.x, y: next.y - CY, z: next.z });
        if (strength > 0.55 && vehicle.fx) vehicle.fx.landing(next.x, next.y - CY, next.z, (strength - 0.5) * 0.5);
        if (WL - (next.y - CY) > 0.08) splash(next.x, next.z, 4);
      }
      airTime = 0; state.jumping = false; if (vy < 0) vy = 0;
    }
    state.grounded = grounded;
    // walls eat the velocity that could not be used
    const mh = Math.hypot(next.x - t.x, next.z - t.z), dh = Math.hypot(desired.x, desired.z);
    if (dh > 1e-4 && mh < dh * 0.5) { vx = (next.x - t.x) / h; vz = (next.z - t.z) / h; }
    // wedged inside something (a prop fell on us, a ledge seam): ease upwards
    if (intent.mag > 0.5 && !frozen && !transit && mh < 0.004) stuckT += h; else stuckT = 0;
    if (stuckT > 0.7) { stuckT = 0; if (!spots.fits(next.x, next.y - CY - SKIN - 0.07, next.z)) next.y += 0.25; }
    state.velocity.set((next.x - t.x) / h, (next.y - t.y) / h, (next.z - t.z) / h);
    body.setNextKinematicTranslation(next);
  }

  const walking = () => state.mode === "foot" && (!transit || transit.type === "run");
  offs.push(phys.addPreStep((h) => { if (walking()) walk(h); }));
  offs.push(phys.addPostStep(() => { if (!walking()) return; prevP.copy(curP); const t = body.translation(); curP.set(t.x, t.y, t.z); }));

  function splash(x, z, speed) {
    emit("player:splash", { x, y: spots.WL, z });
    if (vehicle.fx) vehicle.fx.splash(x, spots.WL + 0.04, z, speed, 0.3);
  }

  // ------------------------------------------------------------------------------------------------ hopping in and out
  const seat = (out) => {                                        // where the feet end up in the driver's seat
    const p = vehicle.state.position, yaw = vehicle.state.yaw;
    return out.set(p.x + Math.sin(yaw) * 0.19, p.y - 0.2, p.z + Math.cos(yaw) * 0.19);
  };
  const tmp = new THREE.Vector3(), vis = new THREE.Vector3();

  function setModeState(mode) {
    state.mode = mode;
    emit("player:mode", { mode });
  }
  function startHop() {
    solid(false);
    const from = new THREE.Vector3(state.position.x, state.feetY, state.position.z), to = seat(new THREE.Vector3());
    const d = Math.hypot(to.x - from.x, to.z - from.z);
    let arc = 0.5 + d * 0.11;
    if (!spots.clearLine(from.x, from.y + 1, from.z, to.x, to.y + 1.2, to.z)) arc = Math.max(arc, 3);
    transit = { type: "in", t: 0, dur: clamp(0.4 + d * 0.035, 0.4, 0.95), from, arc };
    vis.copy(from); intent.mag = 0;
  }
  function enterDrive() {
    transit = null; exitWant = false; solid(false);
    vehicle.setParked(false);
    model.setVisible(false); if (lantern) lantern.set(false);
    vx = vz = vy = 0; state.speed = state.speedMs = 0; state.velocity.set(0, 0, 0); state.inWater = false; state.running = false; state.jumping = false;
    setModeState("drive");
    if (!droveHint) { droveHint = true; toast(ctx.ui && ctx.ui.device === "touch" ? "tap hop out to walk again" : `press ${keyName("E")} to hop out`, 3600); }
  }
  function hopOut(instant) {
    exitWant = false;
    const car = vehicle.state, spot = spots.exitSpot(car), from = seat(new THREE.Vector3());
    vehicle.setParked(true);
    place(spot.x, spot.y, spot.z); face(car.yaw); solid(false);
    state.position.set(from.x, from.y + CY, from.z); state.feetY = from.y; visY = from.y;
    model.setVisible(true); if (lantern) lantern.set(true);
    transit = { type: "out", t: 0, dur: 0.42, from, to: new THREE.Vector3(spot.x, spot.y, spot.z), arc: 0.6 };
    setModeState("foot");
    if (instant) finishOut();
  }
  function finishOut() {
    const to = transit.to; transit = null;
    place(to.x, to.y, to.z); solid(true);
    landT = 0.22; landK = 0.6;
    if (spots.WL - to.y > 0.08) splash(to.x, to.z, 3);
  }
  function abortTransit() {
    if (!transit) return;
    if (transit.type === "out") finishOut();
    else { transit = null; solid(true); model.setVisible(true); }
  }
  // bring the rickshaw next to the walker (or the nearest road)
  function fetchCar() {
    const camYaw = ctx.cam && ctx.cam.yaw !== undefined ? ctx.cam.yaw : state.yaw;
    const spot = spots.summonSpot(state.position.x, state.feetY, state.position.z, camYaw) || spots.roadSpot(state.position.x, state.position.z);
    if (!spot) { toast("no room for the rickshaw here", 2600); return null; }
    vehicle.summon(spot, spot.yaw);
    emit("player:summon", { x: spot.x, y: spot.y, z: spot.z });
    return spot;
  }
  function toggle() {
    if (disposed || busy()) return false;
    if (state.mode === "drive") { exitWant = !exitWant; exitT = 0; return true; }
    if (transit) return false;
    const car = vehicle.state, d = Math.hypot(car.position.x - state.position.x, car.position.z - state.position.z);
    waveT = 0; jumpBuf = 0;
    if (car.upsideDown || d > BOARD_RANGE || Math.abs(car.position.y - state.position.y) > 5) {
      const spot = fetchCar(); if (!spot) return false;
      face(yawTo(spot.x - state.position.x, spot.z - state.position.z));
      transit = { type: "wait", t: 0, dur: 0.45 };
    } else if (d > 4 && state.grounded) transit = { type: "run", t: 0, dur: 0.75, last: d };
    else startHop();
    return true;
  }

  function updateTransit(dt) {
    const T = transit; T.t += dt;
    if (T.type === "run") {
      const c = vehicle.state.position, d = Math.hypot(c.x - state.position.x, c.z - state.position.z);
      const stalled = T.t > 0.25 && d > T.last - 0.005;
      T.last = d;
      if (d < 3.2 || T.t > T.dur || stalled) startHop();
      return;
    }
    if (T.type === "wait") { if (T.t >= T.dur) startHop(); return; }
    const u = clamp(T.t / T.dur, 0, 1), e = smooth(u), to = T.type === "in" ? seat(tmp) : T.to;
    vis.lerpVectors(T.from, to, e); vis.y += Math.sin(Math.PI * u) * T.arc;
    state.velocity.set((vis.x - state.position.x) / Math.max(dt, 1e-3), 0, (vis.z - state.position.z) / Math.max(dt, 1e-3));
    state.position.set(vis.x, vis.y + CY, vis.z); state.feetY = vis.y; visY = vis.y; state.grounded = false;
    const travel = yawTo(to.x - T.from.x, to.z - T.from.z);
    face(dampAngle(state.yaw, T.type === "in" && u < 0.55 ? travel : vehicle.state.yaw, 14, dt));
    if (u >= 1) { if (T.type === "in") enterDrive(); else finishOut(); }
  }

  // ------------------------------------------------------------------------------------------------ teleport / respawn
  // a standing place at or next to (x, z): never inside a wall or a rock
  function standSpot(x, z) {
    for (const r of [0, 0.8, 1.6, 2.6, 4]) for (let i = 0; i < (r ? 8 : 1); i++) {
      const px = x + Math.cos(i * TAU / 8) * r, pz = z + Math.sin(i * TAU / 8) * r, g = spots.groundY(px, pz, Math.max(spots.H(px, pz), spots.WL) + 4);
      if (spots.fits(px, g, pz)) return { x: px, y: g, z: pz };
    }
    return { x, y: spots.groundY(x, z, spots.H(x, z) + 60, 120), z };          // on top of whatever fills the area
  }
  function teleport(x, z, yaw) {
    if (state.mode === "drive") { const p = { x, z, y: spots.groundY(x, z, Math.max(spots.H(x, z), spots.WL) + 4) + 0.95 }; if (yaw !== undefined) p.yaw = yaw; vehicle.reset(p); return; }
    const s = standSpot(x, z);
    transit = null; solid(true); model.setVisible(true);
    place(s.x, s.y, s.z);
    if (yaw !== undefined) face(yaw);
  }
  function respawn() {
    if (state.mode !== "foot" || busy()) return;
    let s = null;
    for (let i = safe.length - 1; i >= 0; i--) if (ctx.time - safe[i].t >= 1.5) { s = safe[i]; safe.length = i + 1; break; }
    if (!s) s = safe[0] || spots.exitSpot(vehicle.state);
    transit = null; solid(true); place(s.x, s.y, s.z);
  }

  // ------------------------------------------------------------------------------------------------ events
  const wave = () => {
    if (state.mode !== "foot" || transit || busy() || waveT > 0.3) return;
    waveT = 1.5; emit("player:wave", here());
  };
  offs.push(bus.on("input:toggle", toggle), bus.on("input:wave", wave), bus.on("input:reset", respawn));

  // ------------------------------------------------------------------------------------------------ frame
  function update(dt, t, input) {
    if (disposed) return;
    const mv = input && input.move, camYaw = ctx.cam && ctx.cam.yaw !== undefined ? ctx.cam.yaw : state.yaw;
    intent.mag = 0;
    if (state.mode === "foot" && mv && !busy()) {
      const l = Math.hypot(mv.x, mv.y);
      if (l > 0.02) {
        const k = Math.min(1, l) / l, mx = mv.x * k, my = mv.y * k, s = Math.sin(camYaw), c = Math.cos(camYaw);
        intent.x = -s * my + c * mx; intent.z = -c * my - s * mx; intent.mag = Math.min(1, l); intent.run = !!input.run;
      }
      if (input.jump) jumpBuf = 0.14;
    }
    state.running = state.mode === "foot" && intent.mag > 0.5 && intent.run;
    if (exitWant) {                                                        // brake first, step out once it is slow enough
      exitT += dt;
      const car = vehicle.state;
      if (((car.speed || 0) < 14 && (car.grounded || car.upsideDown || car.inWater)) || exitT > 2.5) hopOut(false);
    }
    if (transit) updateTransit(dt);
    if (!hinted && state.mode === "foot" && ctx.ui && ctx.ui.phase === "play") {
      hintT += dt;
      if (hintT > 3.4) { hinted = true; toast(ctx.ui.device === "touch" ? "tap hop in to take the rickshaw" : `press ${keyName("E")} to hop in the rickshaw`, 4800); }
    }
  }

  // how the terrain rises under our feet (ahead and to the right), so they meet it on a slope; flat on decks and bridges
  function groundSlope() {
    const x = state.position.x, z = state.position.z, fx = state.forward.x * 0.3, fz = state.forward.z * 0.3;
    const on = state.grounded && Math.abs(spots.H(x, z) - visY) < 0.12;
    const ahead = on ? (spots.H(x + fx, z + fz) - spots.H(x - fx, z - fz)) / 0.6 : 0, side = on ? (spots.H(x - fz, z + fx) - spots.H(x + fz, z - fx)) / 0.6 : 0;
    anim.slope = Math.abs(ahead) < 0.8 ? ahead : 0; anim.tilt = Math.abs(side) < 0.8 ? side : 0;
  }

  function sync(dt, t) {
    if (disposed || state.mode !== "foot") return;
    const onFeet = !transit || transit.type === "run" || transit.type === "wait";
    if (walking()) {
      state.position.lerpVectors(prevP, curP, clamp(phys.alpha, 0, 1));
      state.feetY = state.position.y - CY - SKIN * 0.6;
      // autosteps move the capsule up in one go: ease the drawn feet
      visY = state.grounded && Math.abs(state.feetY - visY) < 0.6 ? damp(visY, state.feetY, 24, dt) : state.feetY;
    } else if (transit && transit.type === "wait") state.velocity.set(0, 0, 0);
    const sp = onFeet ? Math.hypot(state.velocity.x, state.velocity.z) : 0;
    state.speedMs = sp; state.speed = sp * 3.6;
    const depth = spots.WL - state.feetY, wasWet = state.inWater;
    state.inWater = onFeet && depth > 0.08;
    if (state.inWater && !wasWet && sp > 1) splash(state.position.x, state.position.z, sp);

    // where to face: the way we are pushing; while talking, whoever we are talking to
    const prompt = ctx.prompts && ctx.prompts.current, talking = !!(ctx.dialogue && ctx.dialogue.active);
    if (!talking) {
      const p = prompt && (typeof prompt.position === "function" ? prompt.position() : prompt.position);
      hasTalk = !!p; if (p) talkAt.set(p.x, p.y || 0, p.z);
    }
    const before = state.yaw;
    if (onFeet) {
      if (talking && hasTalk) face(dampAngle(state.yaw, yawTo(talkAt.x - state.position.x, talkAt.z - state.position.z), 7, dt));
      else if (transit && transit.type === "run" && sp > 1) face(dampAngle(state.yaw, yawTo(state.velocity.x, state.velocity.z), 16, dt));
      else if (intent.mag > 0.02 && !transit) face(dampAngle(state.yaw, yawTo(intent.x, intent.z), 16, dt));
    }
    faceRate = damp(faceRate, clamp(wrap(state.yaw - before) / Math.max(dt, 1e-3) / 9, -1, 1) * clamp(sp / 5, 0, 1), 10, dt);

    // glance at things worth talking to, otherwise look around now and then
    let wantY = 0, wantP = 0;
    if (hasTalk) { const a = wrap(yawTo(talkAt.x - state.position.x, talkAt.z - state.position.z) - state.yaw); if (Math.abs(a) < 1.7) wantY = clamp(a, -1.1, 1.1); }
    else if (sp < 0.3 && !talking) {
      if ((idleLookT -= dt) <= 0) { idleLookT = 2 + Math.random() * 3.5; const r = Math.random(); idleYaw = r < 0.4 ? 0 : (Math.random() - 0.5) * 1.6; idlePitch = r > 0.85 ? 0.4 : (Math.random() - 0.5) * 0.2; }
      wantY = idleYaw; wantP = idlePitch;
    } else wantY = faceRate * 0.5;
    headYaw = damp(headYaw, wantY, 6, dt); headPitch = damp(headPitch, wantP, 5, dt);

    // gait phase and footsteps
    const run = clamp((sp - WALK) / (RUN - WALK), 0, 1);
    if (state.grounded && sp > 0.15) phase += sp * dt / strideLength(sp) * TAU;      // the same stride the legs are solved for
    const n = Math.floor(phase / Math.PI);
    if (n !== stepN) {
      stepN = n;
      if (state.grounded && sp > 0.7) {
        const surface = spots.surfaceAt(state.position.x, state.position.z, state.feetY);
        emit("player:step", { surface, running: run > 0.5, x: state.position.x, y: state.feetY, z: state.position.z });
        if (surface === "water" && vehicle.fx) vehicle.fx.splash(state.position.x, spots.WL + 0.04, state.position.z, sp, 0.18);
      }
    }
    if (waveT > 0) { waveT -= dt; if (sp > 2) waveT = Math.min(waveT, 0.12); }
    if (landT > 0) landT -= dt;

    // safe spots for respawning
    safeT += dt;
    if (safeT > 0.6 && onFeet && !transit && state.grounded && !state.inWater) {
      safeT = 0; safe.push({ x: state.position.x, y: state.feetY, z: state.position.z, t: ctx.time }); if (safe.length > 8) safe.shift();
    }

    // pose + draw
    anim.t = t; anim.phase = phase; anim.speed = sp; anim.vy = state.velocity.y; anim.wave = waveT;
    anim.air = damp(anim.air, !state.grounded && !transit && airTime > 0.07 ? 1 : 0, 18, dt);
    anim.land = landT > 0 ? Math.sin(Math.PI * clamp(1 - landT / 0.26, 0, 1)) * landK : 0;
    anim.hop = transit && (transit.type === "in" || transit.type === "out") ? clamp(transit.t / transit.dur, 0, 1) : null;
    anim.lean = faceRate; anim.headYaw = headYaw; anim.headPitch = headPitch;
    anim.hopIn = !!transit && transit.type === "in";
    groundSlope();
    model.pose(anim, dt);
    const u = anim.hop === null ? 0 : anim.hop;
    const scale = anim.hop === null ? 1 : transit.type === "in" ? 1 - 0.1 * clamp((u - 0.5) / 0.5, 0, 1) : 0.9 + 0.1 * clamp(u / 0.5, 0, 1);     // the driver sits a touch smaller
    model.place(state.position.x, visY, state.position.z, state.yaw, anim.land * 0.12, scale);
    if (lantern) lantern.setPosition(model.lightPos.x, model.lightPos.y, model.lightPos.z);
  }

  // ------------------------------------------------------------------------------------------------ start on foot beside the parked rickshaw
  vehicle.setParked(true);
  {
    const car = vehicle.state, spot = spots.exitSpot(car);
    place(spot.x, spot.y, spot.z); face(car.yaw);
    sync(0.016, 0);
  }

  return {
    state,
    vehicleInput(input) {
      if (state.mode === "drive" && !exitWant) return input;
      const v = vehicle.state, vf = v.velocity.x * v.forward.x + v.velocity.z * v.forward.z;
      parked.throttle = vf > 1.2 ? -1 : vf < -1.2 ? 1 : 0; parked.brake = parked.throttle < 0;
      return parked;
    },
    toggle,
    setMode(mode) {
      if (mode === "foot") { if (state.mode === "drive") hopOut(true); else abortTransit(); return; }
      if (mode !== "drive" || state.mode === "drive") return;
      abortTransit();
      const c = vehicle.state.position;
      if (Math.hypot(c.x - state.position.x, c.z - state.position.z) > BOARD_RANGE) fetchCar();
      enterDrive();
    },
    teleport, wave,
    get talkTarget() { return state.mode === "foot" && hasTalk && ctx.dialogue && ctx.dialogue.active ? talkAt : null; },
    lock(reason = "script") { locks.add(reason); vx = vz = 0; },
    unlock(reason = "script") { locks.delete(reason); },
    get locked() { return locks.size > 0; },
    update, sync,
    dispose() {
      if (disposed) return; disposed = true;
      for (const f of offs.splice(0)) { try { f(); } catch (e) { /* ignore */ } }
      if (lantern) lantern.dispose();
      model.dispose();
      try { pw.removeCharacterController(cc); } catch (e) { /* world freed */ }
      try { pw.removeRigidBody(body); } catch (e) { /* ditto */ }
    },
  };
}

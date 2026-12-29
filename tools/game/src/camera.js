// Camera rig (owner: ui/input/camera agent). Spring-damped chase cam + cinematic intro + discovery nudge + shake.
// Everything is exp-damped (framerate independent). The rig never writes anything but ctx.camera (position, quaternion, fov).
//
// Modes: "intro" (title card: slow fly-over of the zone slots) -> "descend" (blend down into the chase cam) -> "chase".
// Two live poses: the rickshaw chase cam and, while ctx.player is on foot, a closer and lower walking camera (free orbit, constant
// fov, lazy follow, over-the-shoulder framing in conversations); switching between them is blended. `yaw` = azimuth from the focus
// to the camera (camera forward = (-sin yaw, -cos yaw)), which the walker uses for camera-relative movement.
// ctx.ui.phase drives the transitions ("title" = intro, "play" = descend then chase); works the same when ctx.paused (menu: slow orbit).

import { GROUP } from "./config.js";

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const damp = (cur, target, rate, dt) => target + (cur - target) * Math.exp(-rate * dt);   // frame-rate independent smoothing
const wrap = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const dampAngle = (cur, target, rate, dt) => cur + wrap(target - cur) * (1 - Math.exp(-rate * dt));
const ease = (t) => (t < 0 ? 0 : t > 1 ? 1 : t * t * t * (t * (t * 6 - 15) + 10));      // smootherstep

const IGNORE_KINDS = new Set(["pot", "crate", "coconut", "cup", "brick", "lota", "shard", "ball", "balloon", "lantern", "garland", "vehicle", "petal", "coin", "collectible"]);

export function createCameraRig(ctx) {
  const { THREE } = ctx, cam = ctx.camera, V = THREE.Vector3;
  const calm = !!ctx.calm, k = calm ? 0.25 : 1;
  const offs = [];

  // ---- reusable temporaries (no per-frame allocation)
  const focus = new V(), focusT = new V(), lookP = new V(), lookT = new V(), want = new V(), pos = new V(), dirV = new V(), rightV = new V(), tmp = new V(), tmp2 = new V();
  const origin = { x: 0, y: 0, z: 0 }, rdir = { x: 0, y: 0, z: 0 }, rayFree = [0, 0, 0];
  const qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), qC = new THREE.Quaternion(), mat = new THREE.Matrix4(), UP = new V(0, 1, 0);
  const finalPos = new V(), finalQuat = new THREE.Quaternion(), introQuat = new THREE.Quaternion();

  // ---- chase state
  let heading = 0, yawOff = 0, pitchOff = 0, zoom = 1, lastLook = -10, menuOrbit = 0, clearance = 1, clearanceTarget = 1;
  let speedS = 0, boostS = 0, driftS = 0, roll = 0, fovCur = 62, fovBase = 62, lateral = 0, groundS = 0;
  let inited = false, lastPos = new V(), clock = 0;
  // ---- shake
  let trauma = 0, shT = 0;
  // ---- intro
  let mode = "intro", descendT = 0, descendLen = calm ? 1.4 : 2.6, introU = 0, curve = null, curveLen = 0, introClock = 0;
  // ---- discovery nudge + victory pull-back
  let nudgeT = 99, nudgeZone = null, celebT = 99, kick = 0, dip = 0;     // kick: boost punch (fov + arm), dip: landing weight

  // =================================================================== intro curve over the zone slots
  function buildCurve() {
    const w = ctx.world, zs = (ctx.zones && ctx.zones.length) ? ctx.zones : (w && w.zoneSlots) || [];
    const sp = w && w.spawn ? w.spawn : { x: 0, z: 0 };
    const pts = [];
    if (zs.length >= 3) {
      // start at the slot nearest the spawn and go around in tour order, a closed loop
      let best = 0, bd = 1e9; zs.forEach((z, i) => { const d = Math.hypot(z.x - sp.x, z.z - sp.z); if (d < bd) { bd = d; best = i; } });
      const n = Math.min(zs.length, 8), step = Math.max(1, Math.floor(zs.length / n));
      for (let i = 0; i < n; i++) { const z = zs[(best + i * step) % zs.length]; pts.push(new V(z.x, 0, z.z)); }
    } else for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; pts.push(new V(sp.x + Math.sin(a) * 40, 0, sp.z - 20 + Math.cos(a) * 40)); }
    curve = new THREE.CatmullRomCurve3(pts, true, "centripetal", 0.5);
    curveLen = curve.getLength();
    // begin a little before the spawn so the first sight is the spawn area from above
    let bu = 0, bdist = 1e9; for (let i = 0; i < 64; i++) { const u = i / 64, p = curve.getPointAt(u), d = Math.hypot(p.x - sp.x, p.z - sp.z); if (d < bdist) { bdist = d; bu = u; } }
    introU = ((bu - 6 / Math.max(curveLen, 1)) % 1 + 1) % 1;
  }
  const ground = (x, z) => (ctx.world && ctx.world.heightAt ? ctx.world.heightAt(x, z) : 0);
  const iPos = new V(), iLook = new V(), iTarget = new V(), iLookT = new V();
  let iInit = false;
  function stepIntro(dt) {
    if (!curve) buildCurve();
    introClock += dt;
    const speed = calm ? 3 : 7;                                    // m/s along the loop
    introU = (introU + dt * speed / Math.max(curveLen, 1)) % 1;
    const p = curve.getPointAt(introU), q = curve.getPointAt((introU + 14 / Math.max(curveLen, 1)) % 1);
    const sway = Math.sin(introClock * 0.31), g = ground(p.x, p.z);
    iTarget.set(p.x, g + 30 + 5 * Math.sin(introClock * 0.2), p.z);
    // a little sideways offset so we look across the landmarks, not straight along the path
    tmp.set(q.x - p.x, 0, q.z - p.z).normalize(); iTarget.x += -tmp.z * 6 * sway; iTarget.z += tmp.x * 6 * sway;
    iLookT.set(q.x, ground(q.x, q.z) + 5, q.z);
    if (!iInit) { iInit = true; iPos.copy(iTarget); iLook.copy(iLookT); }
    iPos.x = damp(iPos.x, iTarget.x, 5, dt); iPos.y = damp(iPos.y, iTarget.y, 5, dt); iPos.z = damp(iPos.z, iTarget.z, 5, dt);
    iLook.x = damp(iLook.x, iLookT.x, 4, dt); iLook.y = damp(iLook.y, iLookT.y, 4, dt); iLook.z = damp(iLook.z, iLookT.z, 4, dt);
    mat.lookAt(iPos, iLook, UP); introQuat.setFromRotationMatrix(mat);
  }

  // =================================================================== chase pose
  const camDir = new V();
  function chasePose(dt, s) {
    const paused = ctx.paused, aspect = cam.aspect || 1.6;
    // jump detection (respawn / teleport): snap instead of swooping
    if (!inited || lastPos.distanceToSquared(s.position) > 22 * 22) {
      heading = s.yaw; focus.copy(s.position); lookP.copy(s.position); groundS = s.position.y; speedS = 0; clearance = 1; inited = true;
      yawOff = 0; pitchOff = 0; lateral = 0;
    }
    lastPos.copy(s.position);
    const spd = s.speed || 0, boosting = !!s.boosting, drifting = !!s.drifting;
    kick = damp(kick, 0, 3.2, dt); dip = damp(dip, 0, 4.5, dt);
    speedS = damp(speedS, spd, 4, dt); boostS = damp(boostS, boosting ? 1 : 0, 3.2, dt); driftS = damp(driftS, drifting ? 1 : 0, 3, dt);
    const sn = clamp(speedS / 90, 0, 1);

    // --- heading: follows the car's yaw with lag; in slides it leans toward the velocity direction
    const vx = s.velocity.x, vz = s.velocity.z, vh = Math.hypot(vx, vz);
    let target = s.yaw;
    if (vh > 3 && (vx * s.forward.x + vz * s.forward.z) > 0.2 * vh) {                    // moving forward-ish: blend toward travel direction
      const vy = Math.atan2(-vx, -vz); target = s.yaw + wrap(vy - s.yaw) * clamp((vh - 3) / 12, 0, 0.7);
    }
    const hRate = 3.1 + 2.2 * (1 - driftS) + (s.upsideDown ? -1 : 0);
    heading = dampAngle(heading, target, hRate, dt);
    // slide swing: camera swings outward (opposite the slide lateral velocity)
    const sideV = vx * Math.cos(s.yaw) + vz * -Math.sin(s.yaw);                          // velocity along car-right (+ = sliding right)
    lateral = damp(lateral, clamp(sideV / 14, -1, 1) * driftS, 3.5, dt);
    const swing = lateral * 0.32 * k;

    // --- orbit offsets (drag / right stick) and menu orbit
    const inp = ctx.input && ctx.input.state;
    if (inp && !paused) {
      if (inp.look.x || inp.look.y) { yawOff += inp.look.x * (calm ? 0.6 : 1); pitchOff = clamp(pitchOff + inp.look.y, -0.3, 0.95); lastLook = clock; }
      if (inp.zoom) { zoom = clamp(zoom + inp.zoom, 0.55, 1.9); }
      if (inp.lookActive) lastLook = clock;
    }
    if (clock - lastLook > 1.0 && !paused) { const r = 1 - Math.exp(-2.6 * dt); yawOff = wrap(yawOff); yawOff -= yawOff * r; pitchOff -= pitchOff * r; }
    if (paused) { menuOrbit = (menuOrbit + dt * 0.16 * (calm ? 0.4 : 1)) % TAU; yawOff = dampAngle(yawOff, 0, 1.5, dt); }
    else menuOrbit = dampAngle(menuOrbit, 0, 2.4, dt);
    yawOff = wrap(yawOff);

    // --- focus point (smoothed car position, vertical smoothed harder so bumps don't bob the view)
    focusT.copy(s.position).addScaledVector(s.velocity, 0.05);
    focus.x = damp(focus.x, focusT.x, 13, dt); focus.z = damp(focus.z, focusT.z, 13, dt); focus.y = damp(focus.y, focusT.y, 6.5, dt);
    if (focus.distanceToSquared(s.position) > 36) focus.copy(s.position);

    // --- spherical offset
    const aspectPull = aspect < 1.25 ? 1 + (1.25 - Math.max(aspect, 0.5)) * 0.55 : 1;
    let dist = (9.3 + sn * 1.7 + boostS * 1.5 + driftS * 0.6) * zoom * aspectPull;
    let elev = 0.4 - sn * 0.08 + pitchOff + (s.upsideDown ? 0.1 : 0);
    // zone discovery nudge: pull in a little, then ease back
    let nudge = 0;
    if (nudgeT < 3.2) { nudgeT += dt; const a = nudgeT; nudge = a < 0.28 ? ease(a / 0.28) : a < 0.75 ? 1 : 1 - ease((a - 0.75) / 2.4); }
    dist -= nudge * 1.6 * k;
    // all writeups found: ease back and up for a few seconds so the dawn gets the stage, then settle
    let cele = 0;
    if (celebT < 9) { celebT += dt; const a = celebT; cele = a < 1.6 ? ease(a / 1.6) : a < 5.2 ? 1 : 1 - ease((a - 5.2) / 3.8); }
    dist += cele * 4.2 * k + kick * 0.9 * k; elev += cele * 0.17 * k;
    const az = heading + yawOff + menuOrbit + swing;
    const ce = Math.cos(elev), se = Math.sin(elev);
    dirV.set(Math.sin(az) * ce, se, Math.cos(az) * ce);                                   // from focus toward the camera
    origin.x = focus.x; origin.y = focus.y + 1.3; origin.z = focus.z;
    // --- collision: shorten the arm if static scenery is in the way (props and the car are ignored: mask = WORLD group only)
    let free = dist;
    const ph = ctx.physics;
    if (ph && ph.raycast) {
      rightV.set(Math.cos(az), 0, -Math.sin(az));
      for (let i = -1; i <= 1; i++) {
        rdir.x = dirV.x + rightV.x * i * 0.07; rdir.y = dirV.y; rdir.z = dirV.z + rightV.z * i * 0.07;
        const l = Math.hypot(rdir.x, rdir.y, rdir.z); rdir.x /= l; rdir.y /= l; rdir.z /= l;
        const hit = ph.raycast(origin, rdir, dist + 0.6, GROUP.WORLD);
        let f = dist;
        if (hit && !IGNORE_KINDS.has(hit.kind)) f = hit.toi > 1.2 ? Math.max(2.2, hit.toi - 0.55) : 2.2;
        rayFree[i + 1] = Math.min(f, dist);
      }
      // median of the three rays: a thin pole or a wall corner seen by a single ray does not yank the camera in
      const ra = rayFree[0], rb = rayFree[1], rc = rayFree[2];
      free = Math.max(Math.min(ra, rb), Math.min(Math.max(ra, rb), rc));
    }
    clearanceTarget = free / dist;
    clearance = clearanceTarget < clearance ? damp(clearance, clearanceTarget, 22, dt) : damp(clearance, clearanceTarget, 2.2, dt);
    const d = dist * Math.min(clearance, 1);
    want.set(origin.x + dirV.x * d, origin.y + dirV.y * d, origin.z + dirV.z * d);
    // raise over the ground at the camera and a point halfway (bumps / slopes)
    const g1 = ground(want.x, want.z), g2 = ground((want.x + origin.x) * 0.5, (want.z + origin.z) * 0.5);
    const minY = Math.max(g1 + 1.0, g2 + 0.9);
    if (want.y < minY) want.y = minY;
    // final position smoothing (removes the last bit of jitter, adds a touch of weight at speed)
    if (pos.lengthSq() === 0) pos.copy(want);
    const pr = 16 - sn * 4;
    pos.x = damp(pos.x, want.x, pr, dt); pos.z = damp(pos.z, want.z, pr, dt); pos.y = damp(pos.y, want.y, pr * 0.8, dt);
    if (pos.y < minY) pos.y = minY;
    if (pos.distanceToSquared(want) > 40 * 40) pos.copy(want);

    // --- look target: ahead of the car by velocity, a bit above
    lookT.copy(s.position); lookT.y += 1.05 + nudge * 0.2 + cele * 2.6 * k;
    if (vh > 0.05) { const lead = Math.min(vh * 0.3, 9) / vh; lookT.x += vx * lead; lookT.z += vz * lead; }
    tmp2.set(-Math.sin(heading), 0, -Math.cos(heading)); lookT.addScaledVector(tmp2, 2.6 + sn * 1.5);   // plus a fixed lead along the heading
    if (nudgeZone && nudge > 0) { lookT.x += (nudgeZone.x - lookT.x) * 0.1 * nudge * k; lookT.z += (nudgeZone.z - lookT.z) * 0.1 * nudge * k; }
    lookP.x = damp(lookP.x, lookT.x, 9, dt); lookP.y = damp(lookP.y, lookT.y, 6, dt); lookP.z = damp(lookP.z, lookT.z, 9, dt);

    // --- roll with steering / slides
    const rollT = (-(s.steer || 0) * 0.018 + lateral * 0.035) * (calm ? 0 : 1) * (0.4 + sn);
    roll = damp(roll, rollT, 4, dt);

    // --- fov
    const portrait = aspect < 1.2;
    fovBase = portrait ? 62 + (1.2 - Math.max(aspect, 0.5)) * 24 : 62;
    const fovT = fovBase + (sn * 9 + boostS * 7) * (calm ? 0.3 : 1) - nudge * (calm ? 2.5 : 7) - cele * (calm ? 1 : 4) + kick * (calm ? 1.5 : 5);
    fovCur = damp(fovCur, clamp(fovT, 40, 92), 4.5, dt);

    cam.position.copy(pos); if (dip > 0.002) cam.position.y = Math.max(minY, cam.position.y - dip * 0.55 * k);   // landing weight
    mat.lookAt(cam.position, lookP, UP); qA.setFromRotationMatrix(mat);
    qB.setFromAxisAngle(camDir.set(0, 0, 1), roll); qA.multiply(qB);
    return qA;
  }

  // =================================================================== walking pose
  const footFocus = new V(), footLook = new V(), footLookT = new V(), footPos = new V(), footLast = new V(), blendPos = new V(), blendedPos = new V();
  const blendQuat = new THREE.Quaternion(), blendOut = new THREE.Quaternion();
  let footAz = 0, footPitch = 0, footClear = 1, footLift = 0, footTalk = 0, footInited = false, wasFoot = null, blendT = 9;
  const blendLen = calm ? 0.45 : 0.85;

  function footPose(dt, s) {
    const paused = ctx.paused, aspect = cam.aspect || 1.6;
    if (!footInited || footLast.distanceToSquared(s.position) > 12 * 12) {
      if (footInited) footAz = s.yaw;
      footFocus.copy(s.position); footLook.copy(s.position); footLook.y += 0.45; footPos.set(0, 0, 0); footClear = 1; footLift = 0; footInited = true;
    }
    footLast.copy(s.position);
    kick = damp(kick, 0, 3.2, dt); dip = damp(dip, 0, 4.5, dt); roll = damp(roll, 0, 6, dt);
    const inp = ctx.input && ctx.input.state;
    if (inp && !paused) {
      if (inp.look.x || inp.look.y) { footAz += inp.look.x * (calm ? 0.6 : 1); footPitch = clamp(footPitch + inp.look.y, -0.3, 0.95); lastLook = clock; }
      if (inp.zoom) zoom = clamp(zoom + inp.zoom, 0.55, 1.9);
      if (inp.lookActive) lastLook = clock;
    }
    // conversations: swing round behind the walker, over one shoulder, looking at whoever is speaking
    const talk = ctx.player && ctx.player.talkTarget;
    footTalk = damp(footTalk, talk ? 1 : 0, 3, dt);
    if (paused) menuOrbit = (menuOrbit + dt * 0.16 * (calm ? 0.4 : 1)) % TAU;
    else {
      menuOrbit = dampAngle(menuOrbit, 0, 2.4, dt);
      if (talk) {
        const dx = talk.x - s.position.x, dz = talk.z - s.position.z;
        if (dx * dx + dz * dz > 0.3 && clock - lastLook > 1.2) {
          const base = Math.atan2(-dx, -dz), side = wrap(footAz - base) >= 0 ? 1 : -1;
          footAz = dampAngle(footAz, base + side * 0.62, 2.2, dt); footPitch = damp(footPitch, -0.06, 2, dt);
        }
      } else if (s.speedMs > 1.2 && clock - lastLook > 1.5) {
        // lazily fall in behind the walker, only as much as they are heading away from the camera
        const rel = wrap(s.yaw - footAz), w = Math.max(0, Math.cos(rel));
        footAz += rel * w * w * clamp(s.speedMs / 5, 0, 1) * (1 - Math.exp(-1.3 * dt));
        footPitch = damp(footPitch, 0, 0.5, dt);
      }
    }
    footAz = wrap(footAz);

    footFocus.x = damp(footFocus.x, s.position.x, 16, dt); footFocus.z = damp(footFocus.z, s.position.z, 16, dt);
    footFocus.y = damp(footFocus.y, s.position.y, s.grounded ? 9 : 4, dt);
    if (Math.abs(footFocus.y - s.position.y) > 2) footFocus.y = s.position.y + Math.sign(footFocus.y - s.position.y) * 2;

    let nudge = 0;
    if (nudgeT < 3.2) { nudgeT += dt; const a = nudgeT; nudge = a < 0.28 ? ease(a / 0.28) : a < 0.75 ? 1 : 1 - ease((a - 0.75) / 2.4); }
    let cele = 0;
    if (celebT < 9) { celebT += dt; const a = celebT; cele = a < 1.6 ? ease(a / 1.6) : a < 5.2 ? 1 : 1 - ease((a - 5.2) / 3.8); }
    const aspectPull = aspect < 1.25 ? 1 + (1.25 - Math.max(aspect, 0.5)) * 0.4 : 1;
    const dist = (5.3 - footTalk * 1.2 + (s.running ? 0.35 : 0) - nudge * 0.5 * k + cele * 4 * k) * zoom * aspectPull;
    const elev = clamp(0.27 + footPitch + cele * 0.17 * k, -0.12, 1.3), az = footAz + menuOrbit;
    const ce = Math.cos(elev), se = Math.sin(elev);
    dirV.set(Math.sin(az) * ce, se, Math.cos(az) * ce);
    origin.x = footFocus.x; origin.y = footFocus.y + 0.75; origin.z = footFocus.z;
    let free = dist;
    const ph = ctx.physics;
    if (ph && ph.raycast) {
      rightV.set(Math.cos(az), 0, -Math.sin(az));
      for (let i = -1; i <= 1; i++) {
        rdir.x = dirV.x + rightV.x * i * 0.09; rdir.y = dirV.y; rdir.z = dirV.z + rightV.z * i * 0.09;
        const l = Math.hypot(rdir.x, rdir.y, rdir.z); rdir.x /= l; rdir.y /= l; rdir.z /= l;
        const hit = ph.raycast(origin, rdir, dist + 0.4, GROUP.WORLD);
        rayFree[i + 1] = hit && !IGNORE_KINDS.has(hit.kind) ? clamp(hit.toi - 0.35, 0.9, dist) : dist;
      }
      const ra = rayFree[0], rb = rayFree[1], rc = rayFree[2];
      free = Math.max(Math.min(ra, rb), Math.min(Math.max(ra, rb), rc));
    }
    const target = free / dist;
    footClear = target < footClear ? damp(footClear, target, 22, dt) : damp(footClear, target, 2.5, dt);
    const d = dist * Math.min(footClear, 1);
    want.set(origin.x + dirV.x * d, origin.y + dirV.y * d, origin.z + dirV.z * d);
    // the parked rickshaw is not static scenery: look over it instead of through it
    let lift = 0;
    const car = ctx.vehicle && ctx.vehicle.state;
    if (car) {
      const cs = Math.sin(car.yaw), cc = Math.cos(car.yaw), top = car.position.y + 1.45;
      for (let f = 0.25; f <= 1.001; f += 0.125) {
        const x = origin.x + (want.x - origin.x) * f - car.position.x, z = origin.z + (want.z - origin.z) * f - car.position.z, y = origin.y + (want.y - origin.y) * f;
        if (y < top && y > car.position.y - 1 && Math.abs(x * cc - z * cs) < 0.95 && Math.abs(x * cs + z * cc) < 1.6) lift = Math.max(lift, Math.min(2.2, (top - y) / f));
      }
    }
    footLift = damp(footLift, lift, lift > footLift ? 9 : 3, dt); want.y += footLift;
    const g1 = ground(want.x, want.z), g2 = ground((want.x + origin.x) * 0.5, (want.z + origin.z) * 0.5);
    const minY = Math.max(g1 + 0.45, g2 + 0.35);
    if (want.y < minY) want.y = minY;
    if (footPos.lengthSq() === 0 || footPos.distanceToSquared(want) > 20 * 20) footPos.copy(want);
    footPos.x = damp(footPos.x, want.x, 22, dt); footPos.y = damp(footPos.y, want.y, 16, dt); footPos.z = damp(footPos.z, want.z, 22, dt);
    if (footPos.y < minY) footPos.y = minY;

    footLookT.copy(footFocus); footLookT.y += 0.55 - footTalk * 0.3 + cele * 2.4 * k;
    if (talk) { footLookT.x += (talk.x - footFocus.x) * 0.5 * footTalk; footLookT.z += (talk.z - footFocus.z) * 0.5 * footTalk; }
    else { footLookT.x += s.velocity.x * 0.07; footLookT.z += s.velocity.z * 0.07; }
    if (nudgeZone && nudge > 0) { footLookT.x += (nudgeZone.x - footLookT.x) * 0.06 * nudge * k; footLookT.z += (nudgeZone.z - footLookT.z) * 0.06 * nudge * k; }
    footLook.x = damp(footLook.x, footLookT.x, 14, dt); footLook.y = damp(footLook.y, footLookT.y, 12, dt); footLook.z = damp(footLook.z, footLookT.z, 14, dt);

    fovBase = aspect < 1.2 ? 60 + (1.2 - Math.max(aspect, 0.5)) * 24 : 58;
    fovCur = damp(fovCur, fovBase - footTalk * (calm ? 2 : 7), 4.5, dt);
    cam.position.copy(footPos); if (dip > 0.002) cam.position.y = Math.max(minY, cam.position.y - dip * 0.3 * k);
    mat.lookAt(cam.position, footLook, UP); qA.setFromRotationMatrix(mat);
    qB.setFromAxisAngle(camDir.set(0, 0, 1), roll); qA.multiply(qB);
    return qA;
  }

  // the pose for whoever is being played, blended across hop in / hop out
  function livePose(dt, s) {
    const P = ctx.player && ctx.player.state, foot = !!(P && P.mode === "foot");
    if (foot !== wasFoot) {
      if (wasFoot === null) { if (foot) footAz = P.yaw + 0.35; }
      else {
        blendPos.copy(cam.position); blendQuat.copy(cam.quaternion); blendT = 0;
        if (foot) { footAz = inited ? wrap(heading + yawOff) : s.yaw; footPitch = 0; footInited = false; }
        else {                                                   // start the chase cam where the walking camera was looking from
          heading = s.yaw; yawOff = wrap(footAz - s.yaw); pitchOff = 0; lastLook = clock - 0.55; lateral = 0; speedS = 0; clearance = 1;
          focus.copy(s.position); lookP.copy(s.position); lookP.y += 1.05; lastPos.copy(s.position); pos.copy(cam.position); inited = true;
        }
      }
      wasFoot = foot;
    }
    const q = foot ? footPose(dt, P) : chasePose(dt, s);
    if (blendT >= blendLen) return q;
    blendT += dt;
    const e = ease(blendT / blendLen);
    blendedPos.copy(cam.position); cam.position.lerpVectors(blendPos, blendedPos, e);
    return blendOut.slerpQuaternions(blendQuat, q, e);
  }

  // =================================================================== shake
  function applyShake(dt) {
    trauma = Math.max(0, trauma - dt * (calm ? 3 : 1.7));
    if (trauma <= 0.001) return;
    shT += dt * 38;
    const a = trauma * trauma * (calm ? 0.25 : 1);
    const nx = Math.sin(shT * 1.3) + 0.6 * Math.sin(shT * 2.9 + 1.7), ny = Math.sin(shT * 1.1 + 4) + 0.6 * Math.sin(shT * 3.3), nr = Math.sin(shT * 0.9 + 2);
    cam.position.x += nx * 0.16 * a; cam.position.y += ny * 0.16 * a; cam.position.z += Math.sin(shT * 1.7) * 0.1 * a;
    qC.setFromAxisAngle(camDir.set(0, 0, 1), nr * 0.025 * a); cam.quaternion.multiply(qC);
    qC.setFromAxisAngle(camDir.set(1, 0, 0), ny * 0.012 * a); cam.quaternion.multiply(qC);
  }
  const shake = (strength = 0.3) => { trauma = Math.min(1, Math.max(trauma, trauma + clamp(strength, 0, 1) * (calm ? 0.35 : 1) * (1 - trauma * 0.5))); };
  const near = (d) => { const f = ctx.focus, p = f && f.position; if (!p || d.x === undefined) return 1; const r = Math.hypot(d.x - p.x, d.z - p.z); return clamp(1.15 - r / 28, 0, 1); };
  offs.push(ctx.events.on("impact", (d) => { if (d) shake(clamp((d.strength || 0) * 0.55, 0, 0.7) * near(d)); }));
  offs.push(ctx.events.on("vehicle:land", (d) => { if (d) { shake(clamp((d.strength || 0) * 0.5, 0, 0.6)); dip = Math.max(dip, clamp((d.strength || 0) * 0.9, 0, 1)); } }));
  offs.push(ctx.events.on("lightning", (d) => { if (d) shake(0.05 + 0.1 * clamp((d.intensity || 0.5), 0, 1) * clamp(1.2 - (d.distance || 0) / 900, 0, 1)); }));
  offs.push(ctx.events.on("zone:enter", (d) => { if (d && d.zone) { focus_(d.zone); if (d.first) shake(0.22); } }));
  offs.push(ctx.events.on("cleared", () => { shake(0.3); celebT = -1.2; }));          // the finale starts about a second later
  offs.push(ctx.events.on("progress:reset", () => { celebT = 99; }));
  offs.push(ctx.events.on("vehicle:boost", (d) => { if (d && d.on) { shake(0.12); kick = 1; } }));
  offs.push(ctx.events.on("player:land", (d) => { if (d) { dip = Math.max(dip, clamp((d.strength || 0) * 0.55, 0, 0.6)); if (d.strength > 0.6) shake(0.15 * d.strength); } }));
  function focus_(zone) { if (!zone) { nudgeT = 99; nudgeZone = null; return; } nudgeZone = zone; nudgeT = 0; }

  // =================================================================== intro/descend transitions
  const startDescend = () => { if (mode === "intro") { mode = "descend"; descendT = 0; pos.set(0, 0, 0); inited = false; footInited = false; blendT = 9; } };
  const skip = () => { if (mode === "descend" && descendT > 0.35) descendT = Math.max(descendT, descendLen * 0.6); };
  offs.push(ctx.events.on("input:any", () => { if (mode === "descend") skip(); }));
  offs.push(ctx.events.on("game:start", startDescend));

  return {
    shake, focus: focus_, get mode() { return mode; }, skip,
    get yaw() { return wasFoot ? footAz : wrap(heading + yawOff); },
    update(dt) {
      dt = Math.min(dt, 0.1); clock += dt;
      const s = ctx.vehicle && ctx.vehicle.state;
      if (!s) return;
      if (mode === "intro" && ctx.ui && ctx.ui.phase === "play") startDescend();
      if (mode === "intro") {
        // loading / title: pure fly-over of the zone slots
        stepIntro(dt);
        cam.position.copy(iPos); cam.quaternion.copy(introQuat);
        fovCur = damp(fovCur, cam.aspect < 1.2 ? 68 + (1.2 - Math.max(cam.aspect, 0.5)) * 24 : 54, 3, dt);
      } else if (mode === "descend") {
        // the fly-over keeps going while the live chase pose is blended in with an arc: no velocity pop
        stepIntro(dt); descendT += dt;
        const e = ease(descendT / descendLen);
        finalQuat.copy(livePose(dt, s)); finalPos.copy(cam.position);
        cam.position.lerpVectors(iPos, finalPos, e); cam.position.y += Math.sin(Math.PI * e) * (calm ? 0 : 6);
        cam.quaternion.slerpQuaternions(introQuat, finalQuat, ease(Math.min(1, e * 1.2)));
        const gy = ground(cam.position.x, cam.position.z) + 1.0; if (cam.position.y < gy) cam.position.y = gy;   // never dive below the ground
        if (descendT >= descendLen) mode = "chase";
      } else cam.quaternion.copy(livePose(dt, s));
      applyShake(dt);
      if (Math.abs(cam.fov - fovCur) > 0.01) { cam.fov = fovCur; cam.updateProjectionMatrix(); }
    },
    dispose() { for (const f of offs.splice(0)) f(); },
  };
}

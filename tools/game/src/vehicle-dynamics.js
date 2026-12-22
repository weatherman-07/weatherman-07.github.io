// Arcade rickshaw dynamics. A Rapier DynamicRayCastVehicleController supplies suspension + ground contact; everything else is ours:
// engine/brake/boost along the ground, and a two-axle tyre model (friction-limited lateral impulses, grip that falls off in a slide,
// friction circle under throttle) with a handbrake drift assist that steers the slip angle instead of letting the car spin out.
// Pure physics, no three.js, so it can be exercised headless. Called once per fixed physics step (dt = 1/60).
import { GROUP, groups } from "./config.js";
import { SPEC } from "./vehicle-spec.js";

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const WHEELS = SPEC.wheels, NW = WHEELS.length;
const qrot = (q, x, y, z, o) => {            // rotate (x,y,z) by quaternion q into o
  const tx = 2 * (q.y * z - q.z * y), ty = 2 * (q.z * x - q.x * z), tz = 2 * (q.x * y - q.y * x);
  o[0] = x + q.w * tx + (q.y * tz - q.z * ty); o[1] = y + q.w * ty + (q.z * tx - q.x * tz); o[2] = z + q.w * tz + (q.x * ty - q.y * tx);
};

export function createDynamics({ RAPIER, world, tag, spawn }) {
  const S = SPEC, H = S.handling, g = 9.81 * S.gravityScale, m = S.mass, Iy = S.inertia.y;
  const yaw0 = spawn.yaw || 0;
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
    .setTranslation(spawn.x, spawn.y, spawn.z).setRotation({ x: 0, y: Math.sin(yaw0 / 2), z: 0, w: Math.cos(yaw0 / 2) })
    .setLinearDamping(0.02).setAngularDamping(0.35).setGravityScale(S.gravityScale).setCcdEnabled(true).setCanSleep(false));
  const ev = RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS, vg = groups(GROUP.VEHICLE, GROUP.WORLD | GROUP.PROP);
  const colliders = S.boxes.map((b, i) => {
    let desc = null;
    if (b.hull) desc = RAPIER.ColliderDesc.convexHull(new Float32Array(b.hull.flat()));
    if (!desc) desc = RAPIER.ColliderDesc.cuboid(b.hx || 0.5, b.hy || 0.3, b.hz || 1).setTranslation(b.x || 0, b.y || 0, b.z || 0);
    desc.setCollisionGroups(vg).setActiveEvents(ev).setContactForceEventThreshold(9000).setFriction(0.08).setRestitution(0.18);
    if (i === 0) desc.setMassProperties(m, S.com, S.inertia, { x: 0, y: 0, z: 0, w: 1 }); else desc.setDensity(0);
    const c = world.createCollider(desc, body); if (tag) tag(c, "vehicle"); return c;
  });
  const vc = world.createVehicleController(body);
  for (let i = 0; i < NW; i++) {
    const w = WHEELS[i];
    vc.addWheel({ x: w.x, y: S.hardY, z: w.z }, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, S.rest, S.wheelR);
    vc.setWheelSuspensionStiffness(i, S.stiffness); vc.setWheelSuspensionCompression(i, S.damping * 0.75); vc.setWheelSuspensionRelaxation(i, S.damping);
    vc.setWheelMaxSuspensionTravel(i, S.travel); vc.setWheelMaxSuspensionForce(i, 1e6);
    vc.setWheelSideFrictionStiffness(i, 0); vc.setWheelFrictionSlip(i, 0);          // tyres are ours; the controller only does suspension
  }
  const filterGroups = groups(0xffff, GROUP.WORLD | GROUP.PROP), QF = RAPIER.QueryFilterFlags.EXCLUDE_SENSORS;
  // wheels ignore light dynamic props (they get shoved by the chassis instead of lifting the car)
  const pred = (c) => { const b = c.parent(); return !b || !b.isDynamic() || b.mass() > 60; };

  const D = {
    body, vc, colliders, spec: S,
    // outputs (read by vehicle.js after each step)
    contact: [false, false, false], susp: [S.rest, S.rest, S.rest], cp: [[0, 0, 0], [0, 0, 0], [0, 0, 0]], cn: [[0, 1, 0], [0, 1, 0], [0, 1, 0]],
    grounded: false, rearGround: false, nContacts: 0, normal: [0, 1, 0],
    vf: 0, vl: 0, speed: 0, slipFront: 0, slipRear: 0, skid: 0, skidFront: 0, skidRear: 0, steerAngle: 0, steerNorm: 0, driveAccel: 0,
    wheelV: [0, 0, 0],                       // ground speed under each wheel (m/s, along its rolling direction)
    upDot: 1, fwd: [0, 0, -1], right: [1, 0, 0], up: [0, 1, 0], airtime: 0, lastVy: 0, rolledTimer: 0, upsideDown: false,
    waterFactor: 0, boostActive: false, gripRear: 1, handbrakeOn: false, braking: false, reversing: false, throttle: 0, flipping: 0,
    driftAngle: 0, driftAmt: 0, drifting: false, landed: 0, bottomed: 0,
    setWater(f) { D.waterFactor = f; },
  };
  const f3 = [0, 0, 0], r3 = [0, 0, 0], u3 = [0, 0, 0], tmp = [0, 0, 0];
  const imp = { x: 0, y: 0, z: 0 }, pt = { x: 0, y: 0, z: 0 }, tq = { x: 0, y: 0, z: 0 };
  let airFor = 0, steerSm = 0, hbPrev = false, assistW = 0, rhoV = 0, prevAng = 0, driftT = 0;
  // local copies of the velocities, kept in sync with the impulses we apply so later impulses see the earlier ones
  let vx = 0, vy = 0, vz = 0, wx = 0, wy = 0, wz = 0, nx = 0, ny = 1, nz = 0, cx = 0, cy = 0, cz = 0;
  const applyAt = (jx, jy, jz, px, py, pz) => {
    imp.x = jx; imp.y = jy; imp.z = jz; pt.x = px; pt.y = py; pt.z = pz; body.applyImpulseAtPoint(imp, pt, true);
    vx += jx / m; vy += jy / m; vz += jz / m;
    const rx = px - cx, ry = py - cy, rz = pz - cz;                                          // yaw part only (about the ground normal)
    const dn = ((ry * jz - rz * jy) * nx + (rz * jx - rx * jz) * ny + (rx * jy - ry * jx) * nz) / Iy;
    wx += nx * dn; wy += ny * dn; wz += nz * dn;
  };

  // One fixed physics step. inp: {throttle, steer, handbrake, boost(bool, already gated by the tank)}; brake is derived from throttle < 0.
  D.step = function (dt, inp) {
    vc.updateVehicle(dt, QF, filterGroups, pred);
    const q = body.rotation(), v = body.linvel(), w = body.angvel(), p = body.translation();
    vx = v.x; vy = v.y; vz = v.z; wx = w.x; wy = w.y; wz = w.z;
    qrot(q, 0, 0, -1, f3); qrot(q, 1, 0, 0, r3); qrot(q, 0, 1, 0, u3);
    D.fwd[0] = f3[0]; D.fwd[1] = f3[1]; D.fwd[2] = f3[2]; D.right[0] = r3[0]; D.right[1] = r3[1]; D.right[2] = r3[2]; D.up[0] = u3[0]; D.up[1] = u3[1]; D.up[2] = u3[2];
    D.upDot = u3[1];
    // wheels
    let nc = 0, sx = 0, sy = 0, sz = 0, rear = 0, minSusp = 9;
    for (let i = 0; i < NW; i++) {
      const c = vc.wheelIsInContact(i), sl = vc.wheelSuspensionLength(i); D.contact[i] = c; D.susp[i] = sl; if (sl < minSusp) minSusp = sl;
      if (c) {
        nc++; if (i > 0) rear++;
        const n = vc.wheelContactNormal(i), cp = vc.wheelContactPoint(i);
        sx += n.x; sy += n.y; sz += n.z; D.cn[i][0] = n.x; D.cn[i][1] = n.y; D.cn[i][2] = n.z; D.cp[i][0] = cp.x; D.cp[i][1] = cp.y; D.cp[i][2] = cp.z;
      }
    }
    D.nContacts = nc; D.grounded = nc > 0; D.rearGround = rear > 0;
    D.bottomed = D.grounded && minSusp < S.rest - S.travel + 0.045 ? 1 : 0;                  // suspension slammed to the stops
    if (nc > 0) {
      if (airFor > 0.22) D.landed = clamp(-D.lastVy / 14, 0.05, 1.5);
      airFor = 0;
    } else airFor += dt;
    D.airtime = airFor; D.lastVy = vy;
    const spd = Math.hypot(vx, vz); D.speed = spd;

    // flip recovery: tween back upright, ignore everything else meanwhile
    if (D.flipping > 0) {
      D.flipping -= dt;
      const yawv = Math.atan2(-f3[0], -f3[2]), tq2 = { x: 0, y: Math.sin(yawv / 2), z: 0, w: Math.cos(yawv / 2) };
      const k = 0.2, c = q; const dot = c.x * tq2.x + c.y * tq2.y + c.z * tq2.z + c.w * tq2.w, sg = dot < 0 ? -1 : 1;
      const a = c.x + (tq2.x * sg - c.x) * k, b = c.y + (tq2.y * sg - c.y) * k, cc = c.z + (tq2.z * sg - c.z) * k, d = c.w + (tq2.w * sg - c.w) * k;
      const l = Math.hypot(a, b, cc, d) || 1; body.setRotation({ x: a / l, y: b / l, z: cc / l, w: d / l }, true);
      body.setAngvel({ x: 0, y: 0, z: 0 }, true); body.setLinvel({ x: vx * 0.9, y: Math.max(vy, 0.8), z: vz * 0.9 }, true);
      return;
    }
    if (nc > 0) { const l = Math.hypot(sx, sy, sz) || 1; nx = sx / l; ny = sy / l; nz = sz / l; } else { nx = 0; ny = 1; nz = 0; }
    if (ny < 0.2) { nx = 0; ny = 1; nz = 0; }                  // never roll the whole car up a vertical wall
    D.normal[0] = nx; D.normal[1] = ny; D.normal[2] = nz;
    // ground-plane basis: gf = forward, gr = right (= gf x n)
    const fd = f3[0] * nx + f3[1] * ny + f3[2] * nz;
    let gfx = f3[0] - nx * fd, gfy = f3[1] - ny * fd, gfz = f3[2] - nz * fd; const gl = Math.hypot(gfx, gfy, gfz) || 1; gfx /= gl; gfy /= gl; gfz /= gl;
    const grx = gfy * nz - gfz * ny, gry = gfz * nx - gfx * nz, grz = gfx * ny - gfy * nx;
    const vf = vx * gfx + vy * gfy + vz * gfz, vl = vx * grx + vy * gry + vz * grz;
    D.vf = vf; D.vl = vl;
    qrot(q, S.com.x, S.com.y, S.com.z, tmp); cx = p.x + tmp[0]; cy = p.y + tmp[1]; cz = p.z + tmp[2];

    const th = inp.throttle, hb = !!inp.handbrake, boost = !!inp.boost;
    D.boostActive = boost; D.throttle = th;
    const water = 1 - D.waterFactor * 0.55;
    // --- steering (speed-sensitive, smoothed)
    const sf = clamp(Math.abs(vf) / 24, 0, 1);
    const maxD = (S.maxSteer + (S.minSteer - S.maxSteer) * Math.pow(sf, 0.65)) * (hb ? 1.15 : 1);
    const want = clamp(inp.steer, -1, 1);
    const rate = Math.abs(want) > Math.abs(steerSm) || want * steerSm < 0 ? 6.5 : 9;
    steerSm += clamp(want - steerSm, -rate * dt, rate * dt);
    D.steerAngle = steerSm * maxD; D.steerNorm = steerSm;
    const sd = Math.sin(D.steerAngle), cd = Math.cos(D.steerAngle);

    // --- longitudinal (engine / brake / handbrake), applied at the COM along the ground-forward direction
    let a = 0; D.braking = false; D.reversing = false;
    const eth = boost && th > -0.3 ? 1 : th;                                              // boost overdrives the engine
    const vTop = (boost ? S.boostTop : S.vTop) * water, A0 = (boost ? S.boostAccel : S.accel) * water;
    if (D.rearGround) {
      if (eth > 0.02) {
        if (vf < -0.8) { a = S.brake * eth; D.braking = true; }                          // moving backwards: brake first
        else { const r = clamp(vf / vTop, 0, 1.2); a = A0 * eth * Math.max(0, 1 - Math.pow(r, 2.3)) * (1 + 0.5 * Math.max(0, 1 - vf / 4)); }
      } else if (eth < -0.02) {
        if (vf > 0.8) { a = -S.brake * -eth; D.braking = true; }
        else { const r = clamp(-vf / S.vRev, 0, 1.2); a = -(A0 * 0.62) * -eth * Math.max(0, 1 - Math.pow(r, 2)); D.reversing = true; }
      } else if (Math.abs(vf) > 0.05) {
        a = -Math.sign(vf) * Math.min(Math.abs(vf) / dt * 0.5, 2.4 + 0.012 * vf * vf);   // engine braking + rolling resistance
        if (Math.abs(vf) < 0.45) a = -vf / dt;                                           // parking brake: stand still on slopes
      }
      if (hb && Math.abs(vf) > 0.05) a -= Math.sign(vf) * Math.min(lerpHb(inp.steer), Math.abs(vf) / dt * 0.5);
      if (a < 0 && vf > 0.05 || a > 0 && vf < -0.05) { if (D.braking || hb || Math.abs(eth) < 0.02) a = Math.sign(a) * Math.min(Math.abs(a), Math.abs(vf) / dt); }   // brakes never reverse the car
      const J = a * m * dt; imp.x = gfx * J; imp.y = gfy * J; imp.z = gfz * J; body.applyImpulse(imp, true);
      vx += gfx * a * dt; vy += gfy * a * dt; vz += gfz * a * dt;
    }
    D.driveAccel = a;
    // aero / water drag
    { const dr = (0.0035 + D.waterFactor * 0.05) * spd; const k = Math.min(1, dr * dt) * m; imp.x = -vx * k; imp.y = 0; imp.z = -vz * k; body.applyImpulse(imp, true); vx += imp.x / m; vz += imp.z / m; }

    // --- handbrake state: rear grip drops, drift assist engages
    const com = S.com, ar = WHEELS[1].z - com.z, af = com.z - WHEELS[0].z, L = ar + af;
    const Nf = m * g * ar / L, Nr = m * g * af / L, down = 1 + H.downforce * clamp(spd * spd / 400, 0, 1.5);
    const gTarget = hb ? H.hbRearGrip : 1; D.gripRear += (gTarget - D.gripRear) * Math.min(1, (gTarget < D.gripRear ? H.hbAttack : H.hbRelease) * dt);
    D.handbrakeOn = hb;
    // friction circle: drive/brake force eats into the rear's lateral grip
    const circ = Math.sqrt(Math.max(0.2, 1 - Math.pow(a / (H.muRear * g * 1.15), 2)));

    // --- lateral grip: bicycle model. Rear axle first, then the steered front wheel using the already updated velocities.
    let slipR = 0, slipF = 0, skidR = 0, skidF = 0;
    if (D.rearGround) {
      const rx = -gfx * ar, ry = -gfy * ar, rz = -gfz * ar;
      const vpx = vx + (wy * rz - wz * ry), vpy = vy + (wz * rx - wx * rz), vpz = vz + (wx * ry - wy * rx);
      const vs = vpx * grx + vpy * gry + vpz * grz, vlong = vpx * gfx + vpy * gfy + vpz * gfz; slipR = vs;
      const sl = Math.abs(vs) / (Math.abs(vlong) + H.slipV0), shape = 1 - (1 - H.slideFriction) * smooth(H.slipPeak, H.slipSlide, sl);
      const meff = 1 / (1 / m + ar * ar / Iy), lim = H.muRear * Nr * down * D.gripRear * shape * circ * (rear / 2) * dt;
      const Jn = clamp(-vs * meff * 0.95, -lim, lim);
      applyAt(grx * Jn, gry * Jn, grz * Jn, cx + rx, cy + ry, cz + rz);
      skidR = smooth(0.18, 0.65, sl) * smooth(1.5, 5, Math.abs(vs) + (hb ? 1.5 : 0));
      D.wheelV[1] = D.wheelV[2] = vlong;
    }
    if (D.contact[0]) {
      const rx = gfx * af, ry = gfy * af, rz = gfz * af;
      const vpx = vx + (wy * rz - wz * ry), vpy = vy + (wz * rx - wx * rz), vpz = vz + (wx * ry - wy * rx);
      const lx = grx * cd - gfx * sd, ly = gry * cd - gfy * sd, lz = grz * cd - gfz * sd;      // wheel lateral axis
      const vs = vpx * lx + vpy * ly + vpz * lz, vlong = vpx * (gfx * cd + grx * sd) + vpy * (gfy * cd + gry * sd) + vpz * (gfz * cd + grz * sd); slipF = vs;
      const sl = Math.abs(vs) / (Math.abs(vlong) + H.slipV0), shape = 1 - (1 - H.slideFriction) * smooth(H.slipPeak, H.slipSlide, sl);
      const meff = 1 / (1 / m + af * af * cd * cd / Iy), lim = H.muFront * Nf * down * shape * dt * (D.braking ? 0.85 : 1);
      const Jn = clamp(-vs * meff * 0.95, -lim, lim);
      applyAt(lx * Jn, ly * Jn, lz * Jn, cx + rx, cy + ry, cz + rz);
      skidF = smooth(0.2, 0.7, sl) * smooth(2, 6, Math.abs(vs));
      D.wheelV[0] = vlong;
    }
    D.slipFront = slipF; D.slipRear = slipR; D.skidFront = skidF; D.skidRear = skidR;
    D.skid = Math.max(skidR, skidF * 0.9, D.braking && D.rearGround && spd > 7 && eth < -0.8 ? 0.45 : 0);

    // --- drift: measure the nose-in slip angle and run the assist
    const ang = vf > 1.5 && spd > 2.5 ? Math.atan2(-vl, vf) : 0;      // + = nose points right of the velocity (a right-hand drift)
    D.driftAngle = ang;
    driftT = Math.abs(ang) > 0.2 && spd > 5 && D.rearGround ? Math.min(0.3, driftT + dt) : Math.max(0, driftT - dt * 3);
    if (!D.drifting && driftT > 0.12) D.drifting = true; else if (D.drifting && driftT < 0.05) D.drifting = false;
    D.driftAmt += ((D.drifting ? clamp(Math.abs(ang) / 0.5, 0.35, 1) : 0) - D.driftAmt) * Math.min(1, 7 * dt);
    assistW += ((hb ? 1 : 0) - assistW) * Math.min(1, (hb ? 22 : 3.6) * dt);
    if (assistW > 0.02 && vf > 2.5 && D.rearGround) {
      const wn = wx * nx + wy * ny + wz * nz, rho = -wn;              // heading turn rate, + = turning right
      const rhoRaw = rho - (ang - prevAng) / dt; rhoV += (clamp(rhoRaw, -6, 6) - rhoV) * Math.min(1, 12 * dt);
      const target = (hb ? clamp(inp.steer, -1, 1) * H.driftAngle : 0) * smooth(2.5, 7, spd);
      const des = rhoV + H.driftGain * (target - ang);
      const dRho = clamp((des - rho) * H.driftTorque * dt, -0.35, 0.35) * assistW;
      const L2 = -Iy * dRho; tq.x = nx * L2; tq.y = ny * L2; tq.z = nz * L2; body.applyTorqueImpulse(tq, true);
      // steering a drift also bends the path (rotates the velocity), so a held drift carves tighter than a grip turn
      const curl = H.driftCurl * clamp(inp.steer, -1, 1) * assistW * smooth(3, 7, spd) * (D.drifting ? 1 : 0.5);
      if (curl !== 0 && spd > 1) {
        const J = m * curl * dt, k = 1 / spd, vnx = vx * k, vny = vy * k, vnz = vz * k;       // right of the velocity = v x n
        imp.x = (vny * nz - vnz * ny) * J * spd; imp.y = (vnz * nx - vnx * nz) * J * spd; imp.z = (vnx * ny - vny * nx) * J * spd; body.applyImpulse(imp, true);
      }
      // keep the momentum: a little push along the velocity while sliding under throttle
      if (D.drifting && eth > 0.1 && spd > 4) { const J = H.driftThrust * eth * assistW * m * dt / spd; imp.x = vx * J; imp.y = 0; imp.z = vz * J; body.applyImpulse(imp, true); }
    } else rhoV *= 0.9;
    prevAng = ang;

    // --- stabilisation: anti-roll / anti-pitch towards the ground normal (world up in the air), fading out when properly tipped over
    {
      const gnd = D.grounded;
      let tx = gnd ? nx : 0, ty = gnd ? ny : 1, tz = gnd ? nz : 0;
      const cxr = u3[1] * tz - u3[2] * ty, cyr = u3[2] * tx - u3[0] * tz, czr = u3[0] * ty - u3[1] * tx;   // u x t: axis (scaled by sin) that rotates up onto t
      const fade = smooth(0.12, 0.55, u3[1]);
      const kp = (gnd ? 120 : 14) * fade, kd = (gnd ? 15 : 3.5) * (gnd ? 1 : fade);
      const cr = cxr * f3[0] + cyr * f3[1] + czr * f3[2], cpch = cxr * r3[0] + cyr * r3[1] + czr * r3[2];       // roll / pitch components of the error
      const wr = wx * f3[0] + wy * f3[1] + wz * f3[2], wp = wx * r3[0] + wy * r3[1] + wz * r3[2];
      const Tr = (cr * kp - wr * kd) * S.inertia.z * 0.7, Tp = (cpch * kp * 0.6 - wp * kd * 0.8) * S.inertia.x * 0.5;
      tq.x = (f3[0] * Tr + r3[0] * Tp) * dt; tq.y = (f3[1] * Tr + r3[1] * Tp) * dt; tq.z = (f3[2] * Tr + r3[2] * Tp) * dt;
      body.applyTorqueImpulse(tq, true);
    }
    if (!D.grounded) {   // air: let the nose follow the trajectory a little, gentle yaw control, angular damping
      const fy = clamp(vy / Math.max(spd, 4), -0.6, 0.6);
      const pitchErr = (f3[1] - fy);                                    // + when the nose is too high
      tq.x = r3[0] * (pitchErr * 7 - (wx * r3[0] + wy * r3[1] + wz * r3[2]) * 1.2) * S.inertia.x * 0.5 * dt;
      tq.y = r3[1] * (pitchErr * 7 - (wx * r3[0] + wy * r3[1] + wz * r3[2]) * 1.2) * S.inertia.x * 0.5 * dt;
      tq.z = r3[2] * (pitchErr * 7 - (wx * r3[0] + wy * r3[1] + wz * r3[2]) * 1.2) * S.inertia.x * 0.5 * dt;
      body.applyTorqueImpulse(tq, true);
      tq.x = 0; tq.y = (-wy * 1.5 * dt - inp.steer * 0.8 * dt) * Iy; tq.z = 0; body.applyTorqueImpulse(tq, true);
    } else if (spd > 3 && D.nContacts >= 2) {                        // downforce keeps it planted at speed
      const F = 0.55 * m * g * Math.min(1, spd / 30) * dt * 0.5; imp.x = -nx * F; imp.y = -ny * F; imp.z = -nz * F; body.applyImpulse(imp, true);
    }
    // boost shove
    if (boost && D.rearGround && th > -0.3) { const J = m * 3.2 * dt; imp.x = gfx * J; imp.y = gfy * J; imp.z = gfz * J; body.applyImpulse(imp, true); }

    // upside-down bookkeeping: counts up while tipped over and (nearly) at rest
    D.upsideDown = u3[1] < 0.35;
    if (u3[1] < 0.35 && spd < 4 && Math.abs(vy) < 2.5) D.rolledTimer += dt; else if (u3[1] > 0.6) D.rolledTimer = 0;
    hbPrev = hb;
  };
  const lerpHb = (s) => 5.5 + (1.4 - 5.5) * Math.min(1, Math.abs(s) * 2.2);            // handbrake: strong brake straight, light when steering into a drift
  D.upsideDown = false;
  D.startFlip = () => { D.flipping = 0.55; const t = body.translation(); body.setTranslation({ x: t.x, y: t.y + 0.7, z: t.z }, true); D.rolledTimer = 0; };
  D.teleport = (x, y, z, yaw) => {
    body.setTranslation({ x, y, z }, true); body.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true);
    body.setLinvel({ x: 0, y: 0, z: 0 }, true); body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    steerSm = 0; D.flipping = 0; D.rolledTimer = 0; airFor = 0; D.upsideDown = false; D.drifting = false; D.driftAmt = 0; driftT = 0; assistW = 0; rhoV = 0; prevAng = 0; D.gripRear = 1;
  };
  D.dispose = () => { try { world.removeVehicleController(vc); } catch (e) { /* already gone */ } try { world.removeRigidBody(body); } catch (e) { /* ditto */ } };
  return D;
}

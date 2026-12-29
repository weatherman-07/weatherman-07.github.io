// The walking character (owner: player agent): an ordinary young person in a blue check shirt, jeans and sneakers with a small
// shoulder bag (the body is built in player-mesh.js). Posed procedurally: idle, walk, run, jump, fall, land, hop in / out, wave.
// The feet are placed first and the legs solved to reach them (two bone IK), so a planted foot stays where it was put down.
import { createPerson, JOINT, BODY } from "./player-mesh.js";

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const frac = (v) => v - Math.floor(v);

// metres covered by one gait cycle (two steps) at a given speed; player.js advances the phase with it
export function strideLength(sp) {
  return sp <= 2.8 ? 1.0 + 0.25 * sp : sp <= 4.5 ? lerp(1.7, 2.3, (sp - 2.8) / 1.7) : lerp(2.3, 3.4, clamp((sp - 4.5) / 3.5, 0, 1));
}
// share of the cycle each foot spends on the ground: over a half when walking (one foot is always planted), less when running
const duty = (sp) => (sp <= 2.8 ? lerp(0.59, 0.53, clamp((sp - 1) / 1.6, 0, 1)) : sp <= 4.5 ? lerp(0.53, 0.29, (sp - 2.8) / 1.7) : lerp(0.29, 0.2, clamp((sp - 4.5) / 3.5, 0, 1)));

const REACH = BODY.thigh + BODY.shin - 0.002, REST_HIP = 0.856;

export function createPlayerModel(ctx) {
  const person = createPerson(ctx), group = person.group, bones = person.bones, J = JOINT;
  group.name = "player"; ctx.scene.add(group);
  const n = bones.length, rot = new Float32Array(n * 3), sm = new Float32Array(n * 3), hipsP = { x: 0, y: BODY.hipDrop + REST_HIP, s: null };
  const lightPos = { x: 0, y: 0, z: 0 };
  const feet = [-1, 1].map((side) => ({ side, fwd: 0, x: 0, y: BODY.ankle, pitch: 0, stance: true }));
  let first = true, breath = 0, hipY = REST_HIP, hipX = 0;

  const set = (j, x, y, z) => { rot[j * 3] = x; rot[j * 3 + 1] = y; rot[j * 3 + 2] = z; };
  const add = (j, x, y, z) => { rot[j * 3] += x; rot[j * 3 + 1] += y; rot[j * 3 + 2] += z; };
  const mix = (j, x, y, z, k) => { rot[j * 3] = lerp(rot[j * 3], x, k); rot[j * 3 + 1] = lerp(rot[j * 3 + 1], y, k); rot[j * 3 + 2] = lerp(rot[j * 3 + 2], z, k); };
  const LEGS = [[J.hipL, J.knL, J.ftL], [J.hipR, J.knR, J.ftR]];

  // where one foot is at cycle position v (0 = heel strike): distance ahead of the hips, ankle height and foot pitch
  function step(f, v, sp, run, slope) {
    const beta = duty(sp), S = beta * strideLength(sp), off = lerp(-0.05, -0.07, run), strike = lerp(0.36, 0.08, run);
    let fwd, pitch, lift = 0;
    f.stance = v < beta; f.w = f.stance ? 0 : (v - beta) / (1 - beta);
    if (f.stance) {
      const s = v / beta;
      fwd = S / 2 - s * S + off;                                                    // moves back exactly as fast as we move forward
      pitch = s < 0.22 ? lerp(strike, 0, smooth(s / 0.22)) : s > 0.6 ? lerp(0, -0.65, smooth((s - 0.6) / 0.4)) : 0;
    } else {
      const w = f.w, w2 = w * w, w3 = w2 * w, m = -S * (1 - beta) / beta * 0.55;
      fwd = (2 * w3 - 3 * w2 + 1) * (-S / 2) + (w3 - 2 * w2 + w) * m + (-2 * w3 + 3 * w2) * (S / 2) + (w3 - w2) * m + off;
      pitch = lerp(-0.65, strike, smooth(w * 1.15));
      lift = Math.sin(Math.PI * Math.pow(w, lerp(0.85, 0.62, run))) * lerp(0.055, 0.27, run);
    }
    // roll over the heel or the toe so the sole never goes through the ground
    const h = BODY.ankle, c = Math.cos(pitch), sn = Math.sin(pitch);
    const y = h * c - Math.min(BODY.heel * sn, BODY.toe * sn);
    if (pitch < 0) fwd += BODY.toe * (1 - c) - h * sn; else fwd += -BODY.heel * c - h * sn + BODY.heel;
    f.fwd = fwd; f.pitch = pitch; f.y = y + lift + slope * fwd;
  }

  // two bone leg: put the ankle at (x across, y up, fwd ahead) from a hip joint at (hx, hy, hfwd)
  function solveLeg(leg, f, hx, hy, hfwd, hipsYaw, hipsRoll, toeOut) {
    const a = BODY.thigh, b = BODY.shin, dz = f.fwd - hfwd, dy = Math.max(0.05, hy - f.y), dx = f.x - hx;
    const rz = Math.atan2(dx, dy), h = Math.hypot(dx, dy), d = clamp(Math.hypot(dz, h), 0.22, a + b - 0.0005);
    const hip = Math.atan2(dz, h) + Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1));
    const knee = -(Math.PI - Math.acos(clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1)));
    set(leg[0], hip, -hipsYaw, rz - hipsRoll); set(leg[1], knee, 0, 0); set(leg[2], f.pitch - hip - knee, toeOut, -rz);
  }

  // a: { t, phase, speed (m/s), air (0..1), vy, land (0..1 crouch), wave (seconds left), hop (null | u 0..1), hopIn,
  //      lean (turn rate), headYaw, headPitch, slope (ground rise per metre ahead), tilt (to the right) }
  function pose(a, dt) {
    const ck = ctx.clock; person.setLook(ck ? clamp((ck.daylight || 0) * (1 - 0.45 * (ck.overcast || 0)), 0, 1) : 0);   // same dawn dimming as the crowd
    rot.fill(0);
    const t = a.t, sp = a.speed, air = a.air, gnd = 1 - air;
    const walk = clamp(sp / 2.4, 0, 1), run = clamp((sp - 2.8) / 1.8, 0, 1), sprint = clamp((sp - 4.8) / 2.8, 0, 1);
    const m = smooth(sp / 1.1) * gnd, idle = 1 - smooth(sp / 1.1);
    const u = frac(a.phase / TAU), beta = duty(sp), cy = Math.cos(TAU * u), sy = Math.sin(TAU * u);
    const slope = clamp(a.slope || 0, -0.6, 0.6), tilt = clamp(a.tilt || 0, -0.5, 0.5);
    const K = a.land > 0.001 ? a.land : 0;

    // ---------------------------------------------------------------- hips: pelvis twist, sway and the rise and fall of each step
    const sway = Math.sin(t * 0.55) * gnd * idle;
    const hipsYaw = -lerp(0.11, 0.075, run) * cy * m, hipsRoll = 0.035 * sy * m * (1 - run) - 0.022 * sway;
    hipX = 0.016 * sway + 0.012 * sy * m * (1 - run);
    const mid = Math.cos(2 * TAU * (u - beta / 2));                       // +1 in the middle of each stance
    let nominal = lerp(REST_HIP - 0.002, lerp(0.828 + 0.024 * mid, 0.822 - 0.032 * mid - 0.012 * sprint, run), m);
    nominal -= 0.17 * K;

    // ---------------------------------------------------------------- feet
    let hy = nominal;
    feet.forEach((f, i) => {
      step(f, frac(u + (i ? 0.5 : 0)), sp, run, slope);
      const idleFwd = (i ? -0.018 : 0.022) - 0.02 * K;
      f.fwd = lerp(idleFwd, f.fwd, m); f.y = lerp(BODY.ankle + slope * idleFwd, f.y, m); f.pitch *= m;
      f.x = f.side * lerp(0.094 + 0.035 * K, 0.082, m); f.y += tilt * f.x;
      const hfwd = f.side * BODY.hipX * Math.sin(hipsYaw);
      if ((f.stance || f.w > 0.75 || m < 0.5) && gnd > 0.5) hy = Math.min(hy, f.y + Math.sqrt(Math.max(0.04, REACH * REACH - (f.fwd - hfwd) ** 2)));
    });
    hipY = first ? hy : hipY + (hy - hipY) * (1 - Math.exp(-40 * dt));
    breath = Math.sin(t * 1.8);
    set(J.hips, 0, hipsYaw, hipsRoll);
    feet.forEach((f, i) => solveLeg(LEGS[i], f, hipX + f.side * BODY.hipX * Math.cos(hipsYaw), hipY, f.side * BODY.hipX * Math.sin(hipsYaw), hipsYaw, hipsRoll, -f.side * 0.11 * (1 - m)));

    // ---------------------------------------------------------------- spine, head
    const lean = (0.035 * walk + 0.06 * run + 0.13 * sprint) * gnd;
    set(J.torso, -lean + slope * 0.06, -hipsYaw * 2.1, -a.lean * 0.11 * walk - hipsRoll * 0.6);
    set(J.neck, lean * 0.45, hipsYaw * 0.5, 0); set(J.head, lean * 0.35 - 0.02, hipsYaw * 0.5, sway * 0.012);

    // ---------------------------------------------------------------- arms swing against the legs
    const swing = Math.cos(TAU * (u - (beta - 0.5) / 2)), amp = lerp(0.34, 0.72, run) * lerp(1, walk, 1 - run) + 0.14 * sprint;
    for (const [sh, el, hand, side] of [[J.shL, J.elL, J.handL, -1], [J.shR, J.elR, J.handR, 1]]) {
      const s = swing * side * m;                        // right arm forward with the left foot
      set(sh, s * amp + 0.03 - 0.12 * run * m, -side * 0.12 * run * m, side * (0.092 + 0.05 * run * m));
      set(el, 0.14 + 0.06 * walk + run * m * 1.25 + Math.max(0, s) * lerp(0.28, 0.3, run), 0, -side * 0.02);
      set(hand, 0.04, 0, side * 0.03);
    }
    add(J.shL, 0, 0, -breath * 0.012 * idle); add(J.shR, 0, 0, breath * 0.012 * idle);

    // ---------------------------------------------------------------- in the air: tuck on the way up, spread on the way down
    if (air > 0.01) {
      const up = clamp(a.vy / 4 + 0.5, 0, 1);
      mix(J.hipL, lerp(0.35, 0.95, up), 0, -0.05, air); mix(J.knL, lerp(-0.45, -1.45, up), 0, 0, air); mix(J.ftL, -0.1, 0, 0, air);
      mix(J.hipR, lerp(-0.12, 0.15, up), 0, 0.05, air); mix(J.knR, lerp(-0.3, -0.75, up), 0, 0, air); mix(J.ftR, -0.25, 0, 0, air);
      mix(J.shR, lerp(0.2, 0.95, up), 0, lerp(0.85, 0.32, up), air); mix(J.elR, lerp(0.35, 0.9, up), 0, 0, air);
      mix(J.shL, lerp(0.2, -0.35, up), 0, lerp(-0.85, -0.35, up), air); mix(J.elL, lerp(0.35, 0.7, up), 0, 0, air);
      mix(J.torso, lerp(0.02, -0.14, up), 0, 0, air); mix(J.neck, lerp(-0.1, 0.06, up), 0, 0, air);
    }
    // ---------------------------------------------------------------- landing: the knees take it (the hips drop above), arms out
    if (K) { add(J.torso, -0.42 * K, 0, 0); add(J.neck, 0.24 * K, 0, 0); add(J.shR, 0.3 * K, 0, 0.35 * K); add(J.shL, 0.3 * K, 0, -0.35 * K); add(J.elL, 0.3 * K, 0, 0); add(J.elR, 0.3 * K, 0, 0); }

    // ---------------------------------------------------------------- hopping into or out of the rickshaw: a tuck in the arc, sitting at the seat end
    let bodyY = hipY;
    if (a.hop !== null) {
      const h = clamp(a.hop, 0, 1), k = Math.sin(h * Math.PI), sit = smooth(a.hopIn ? (h - 0.55) / 0.45 : (0.45 - h) / 0.45);
      const tuck = k * (1 - sit);
      for (const [leg, s, c] of [[LEGS[0], -1, 1], [LEGS[1], 1, 0.82]]) {
        mix(leg[0], 1.25 * c, 0, s * 0.04, tuck); mix(leg[1], -1.65 * c, 0, 0, tuck); mix(leg[2], -0.1, 0, 0, tuck);
        mix(leg[0], 1.42, 0, s * 0.07, sit); mix(leg[1], -1.25, 0, 0, sit); mix(leg[2], -0.15, 0, 0, sit);
      }
      mix(J.torso, -0.32, 0, 0, tuck); mix(J.torso, -0.22, 0, 0, sit); mix(J.neck, 0.14, 0, 0, Math.max(tuck, sit));
      mix(J.shR, 1.45, 0, 0.35, tuck); mix(J.shL, 1.15, 0, -0.35, tuck); mix(J.elR, 0.6, 0, 0, tuck); mix(J.elL, 0.7, 0, 0, tuck);
      mix(J.shR, 0.75, 0, 0.18, sit); mix(J.shL, 0.75, 0, -0.18, sit); mix(J.elR, 0.6, 0, 0, sit); mix(J.elL, 0.6, 0, 0, sit);
      bodyY = lerp(hipY, 0.52, sit);
    }
    // ---------------------------------------------------------------- wave: right hand up by the head, palm out, forearm swinging
    let wk = 0;
    if (a.wave > 0) {
      wk = clamp(Math.min(a.wave * 5, (1.5 - a.wave) * 5), 0, 1); wk = smooth(wk);
      const w = Math.sin(t * 10.5);
      mix(J.shR, 0.4, 0, 1.3, wk); mix(J.elR, 0.25, 0, 1.6 + w * 0.34, wk); mix(J.handR, 0, -1.45, w * 0.12, wk);
      add(J.head, 0, 0, -0.08 * wk); add(J.torso, 0, 0, 0.04 * wk); add(J.shL, 0, 0, -0.03 * wk);
    }
    // ---------------------------------------------------------------- gaze
    add(J.neck, a.headPitch * 0.4, a.headYaw * 0.32, 0); add(J.head, a.headPitch * 0.55, a.headYaw * 0.45, 0); add(J.torso, 0, a.headYaw * 0.14, 0);

    // ---------------------------------------------------------------- ease towards the pose; planted feet must not lag behind
    const soft = first ? 1 : 1 - Math.exp(-20 * Math.min(dt, 0.1)), legs = first ? 1 : lerp(soft, 1, Math.max(smooth(sp / 0.6), air, a.hop === null ? 0 : 1, K ? 1 : 0));
    for (let i = 0; i < n; i++) {
      if (i === J.lids) continue;                                       // blinking is the body's own business
      const k = i === J.hips || (i >= J.hipL && i <= J.ftR) ? legs : soft;
      for (let c = i * 3; c < i * 3 + 3; c++) sm[c] += (rot[c] - sm[c]) * k;
      bones[i].rotation.set(sm[i * 3], sm[i * 3 + 1], sm[i * 3 + 2]);
    }
    bones[J.hips].position.set(hipX, bodyY + BODY.hipDrop, 0);
    const br = breath * idle * gnd;
    bones[J.torso].scale.set(1 + br * 0.008, 1 + br * 0.006, 1 + br * 0.016);
    bones[J.neck].scale.set(1 / (1 + br * 0.008), 1 / (1 + br * 0.006), 1 / (1 + br * 0.016));
    person.animate(t, sp);
    first = false;
  }

  return {
    person, group, joints: J, lightPos,
    pose,
    // feet position, facing, squash (+ = flatter), uniform scale
    place(x, y, z, yaw, squash = 0, scale = 1) {
      group.position.set(x, y, z); group.rotation.y = yaw;
      group.scale.set(scale * (1 + squash * 0.25), scale * (1 - squash * 0.35), scale * (1 + squash * 0.25));
      // the soft light carried with us: a little above the head and in front
      lightPos.x = x - Math.sin(yaw) * 1.15; lightPos.y = y + 2.2 * scale; lightPos.z = z - Math.cos(yaw) * 1.15;
    },
    setVisible(on) { group.visible = !!on; },
    get visible() { return group.visible; },
    dispose() { ctx.scene.remove(group); person.dispose(); },
  };
}

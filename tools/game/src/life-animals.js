// Animals (owner: life agent): cows (physical, shoved gently), stray dogs, goats, langur / macaque monkeys that leap between wall
// tops, peacocks that fan their tails. Rigs are made of the shared primitive shapes (life-kit.js); each species has a builder, a pose
// function (procedural: gait, tail swish, ear flick, chewing, fan) and a think function (behaviour + reacting to the car).
import { rig, compile } from "./life-kit.js";
import { makeAgent, groundUpdate, senseCar, lookAtCar, startBump, updateBump, applyRoot, pickTarget, wanderStep } from "./life-agent.js";
import { clamp, damp, dampAng, angDiff, yawOf, TAU, lerp, sstep } from "./life-util.js";

const BRASS = 0xd9a02a;
export const ANIMAL_LINES = {
  cow: { honk: ["Mooo!", "Moo?", "MOOO!"], shove: ["MOOO!", "Mooo!!", "...moo."], wave: ["Moo.", "Mooo~"], joke: ["404: grass not found", "Moo-ve over, beta."], hit: ["MOO!"] },
  dog: { honk: ["Bhow bhow!", "Woof!", "Grrr!"], hit: ["Kyaaun!", "Yelp!"], wave: ["Woof!", "Bhow!"], zzz: ["Zzz...", "Zzz... chai..."], joke: ["I bark, therefore I ping.", "sudo woof"] },
  goat: { honk: ["Meeeh!", "Maa!", "Meh!"], hit: ["Meeeh!"], wave: ["Meh.", "Meeeh~"], joke: ["Meh. Rate-limited."] },
  monkey: { honk: ["Ooh ooh!", "Eek!", "Ook!"], wave: ["Ook?", "Ooh ooh!"], hit: ["Eek!"], joke: ["I stole your cookies.", "rm -rf bananas"] },
  peacock: { honk: ["PEE-AAH!", "Pee-haa!"], wave: ["Pee-ho!", "Look at me!"], hit: ["Pee-aah!!"], joke: ["200 eyes. Zero blind spots."] },
  elephant: { honk: ["Pawoooo!", "TOOOT!"], wave: ["Toot!", "Hello, tiny car."], hit: ["Hrrmph!"], joke: ["I never forget a password."] },
};

const hopStep = (a, dt) => { if (a.hop > 0 || a.hopV !== 0) { a.hopV -= 15 * dt; a.hop += a.hopV * dt; if (a.hop <= 0) { a.hop = 0; a.hopV = 0; } } };
const smoothPose = (a, dt, rate) => { const k = 1 - Math.exp(-rate * Math.min(dt, 0.1)), sm = a.sm, rot = a.pup.rot, n = a.pup.spec.nJ * 3; for (let i = 3; i < n; i++) { sm[i] += (rot[i] - sm[i]) * k; rot[i] = sm[i]; } };
const set3 = (arr, j, x, y, z) => { arr[j * 3] = x; arr[j * 3 + 1] = y; arr[j * 3 + 2] = z; };

// =====================================================================================================================  COW
export function buildCow(o = {}) {
  const b = rig(), ox = !!o.ox;
  const body = b.J("body", 0, [0, 0.94, 0]), neck = b.J("neck", body, [0, 0.3, -0.76]), head = b.J("head", neck, [0, 0, -0.6]);
  const jaw = b.J("jaw", head, [0, -0.12, -0.14]), earL = b.J("earL", head, [-0.2, 0.13, 0.02]), earR = b.J("earR", head, [0.2, 0.13, 0.02]);
  const tail = b.J("tail", body, [0, 0.3, 0.84]), bell = b.J("bell", neck, [0, -0.22, -0.26]), stars = b.J("stars", head, [0, 0.55, 0]);
  const flL = b.J("flL", body, [-0.29, -0.22, -0.5]), flR = b.J("flR", body, [0.29, -0.22, -0.5]), hlL = b.J("hlL", body, [-0.29, -0.22, 0.55]), hlR = b.J("hlR", body, [0.29, -0.22, 0.55]);
  const M = (j, s, p, z, r, c, t) => b.P(j, s, "m", p, z, r, c, t), G = (j, s, p, z, r, c) => b.P(j, s, "g", p, z, r, c), E = (j, s, p, z, r, c, t) => b.P(j, s, "e", p, z, r, c, t);
  const R90 = [Math.PI / 2, 0, 0];
  M(body, "pill", [0, 0, 0], [0.9, 1.78, 0.88], R90, "coat");                      // barrel (long axis along z)
  M(body, "sph", [0, 0.44, -0.4], ox ? [0.46, 0.44, 0.54] : [0.4, 0.36, 0.5], null, "coat");        // hump
  M(body, "sph", [0.42, 0.12, -0.12], [0.1, 0.46, 0.5], null, "patch"); M(body, "sph", [-0.42, 0.05, 0.3], [0.1, 0.36, 0.46], null, "patch"); M(body, "sph", [0.1, 0.4, 0.5], [0.4, 0.1, 0.38], [0.2, 0, 0], "patch");
  M(body, "sph", [0, -0.3, 0.5], [0.22, 0.16, 0.26], null, "muzzle");
  for (const [sx, j] of [[-1, flL], [1, flR], [-1, hlL], [1, hlR]]) { M(j, "pill", [0, -0.37, 0], [0.23, 0.78, 0.23], null, "coat", "leg"); M(j, "cyl", [0, -0.72, -0.005], [0.2, 0.1, 0.24], null, "hoof", "leg"); }
  for (const sx of [-1, 1]) { M(body, "sph", [sx * 0.33, -0.36, -0.38], [0.3, 0.3, 0.56], null, "coat*0.92", "fold"); M(body, "sph", [sx * 0.33, -0.37, 0.4], [0.3, 0.3, 0.6], null, "coat*0.92", "fold"); }
  M(neck, "pill", [0, 0.0, -0.3], [0.48, 0.74, 0.5], R90, "coat"); M(neck, "pill", [0, -0.24, -0.2], [0.2, 0.5, 0.26], null, "coat*0.92");
  M(head, "sph", [0, -0.02, -0.1], [0.44, 0.47, 0.54], null, "coat"); M(head, "box", [0, -0.15, -0.4], [0.32, 0.25, 0.28], null, "muzzle");
  M(head, "sph", [-0.08, -0.11, -0.54], [0.05, 0.04, 0.03], null, "dark"); M(head, "sph", [0.08, -0.11, -0.54], [0.05, 0.04, 0.03], null, "dark");
  for (const sx of [-1, 1]) {
    M(head, "sph", [sx * 0.2, 0.07, -0.2], [0.085, 0.1, 0.06], null, "dark");
    M(head, "cone", [sx * 0.17, 0.25, -0.03], ox ? [0.1, 0.46, 0.1] : [0.09, 0.36, 0.09], [0, 0, -sx * 0.8], "horn"); M(head, "cone", [sx * (ox ? 0.37 : 0.33), ox ? 0.5 : 0.43, -0.03], [0.06, 0.22, 0.06], [0, 0, -sx * 0.05], "horn*0.82");
  }
  M(earL, "sph", [-0.15, 0, 0], [0.3, 0.08, 0.18], [0, 0, 0.18], "coat*0.95"); M(earR, "sph", [0.15, 0, 0], [0.3, 0.08, 0.18], [0, 0, -0.18], "coat*0.95");
  M(jaw, "box", [0, 0, -0.2], [0.25, 0.08, 0.24], null, "muzzle*0.92");
  M(tail, "pillL", [0, -0.38, 0], [0.07, 0.8, 0.07], null, "coat*0.9"); M(tail, "sph", [0, -0.82, 0], [0.13, 0.24, 0.13], null, "dark");
  if (o.garland) { M(neck, "tor", [0, 0, -0.22], [0.5, 0.11, 0.5], R90, "garland"); M(neck, "tor", [0, -0.1, -0.1], [0.46, 0.09, 0.46], R90, "garland*0.9"); }
  G(bell, "sph", [0, -0.04, 0], [0.11, 0.11, 0.11], null, BRASS); G(bell, "cone", [0, -0.1, 0], [0.12, 0.1, 0.12], [Math.PI, 0, 0], BRASS);
  if (o.decor) { M(body, "box", [0, 0.395, 0.12], [0.72, 0.05, 0.95], null, "decor"); M(body, "box", [0, 0.4, 0.12], [0.5, 0.055, 0.7], null, "decor2"); for (const sx of [-1, 1]) { M(body, "box", [sx * 0.4, 0.2, 0.12], [0.05, 0.4, 0.92], null, "decor"); M(body, "box", [sx * 0.41, 0.0, 0.12], [0.05, 0.05, 0.92], null, "decor2"); } M(head, "box", [0, 0.2, -0.13], [0.22, 0.03, 0.2], null, "decor2"); }
  for (let k = 0; k < 3; k++) E(stars, "sph", [Math.cos(k * 2.09) * 0.25, 0, Math.sin(k * 2.09) * 0.25], [0.08, 0.08, 0.08], null, "star*3", "stars");
  return compile(b);
}
const COWS = [{ coat: 0xe9e1cf, patch: 0xa8754a }, { coat: 0xd8cdb4, patch: 0x7a5232 }, { coat: 0xf1ece0, patch: 0x3a2f28 }, { coat: 0xc9a074, patch: 0x8a5a36 }, { coat: 0xe3d8bf, patch: 0xc58a52 }, { coat: 0xeee8da, patch: 0x9a6b44 }];

function poseCow(a, env, dt) {
  const P = a.pup, rot = P.rot, pos = P.pos, scl = P.scl, n = a.j, t = a.t, wk = a.wk, sw = Math.sin(a.ph), lie = a.lieAmt, gz = a.graze;
  P.resetPose();
  const A = 0.5 * wk * (1 - lie);
  rot[n.flL * 3] = sw * A; rot[n.hlR * 3] = sw * A; rot[n.flR * 3] = -sw * A; rot[n.hlL * 3] = -sw * A;
  pos[n.body * 3 + 1] += Math.abs(sw) * 0.03 * wk - 0.5 * lie - Math.abs(a.wob) * 0.02;
  rot[n.body * 3 + 2] = sw * 0.03 * wk + a.wob * 0.12 * Math.sin(t * 22); rot[n.body * 3] = a.wob * 0.06 * Math.sin(t * 17 + 1);
  rot[n.neck * 3] = 0.2 - 1.2 * gz + 0.1 * lie + 0.14 * Math.sin(a.ph * 2) * wk; rot[n.neck * 3 + 1] = a.look * 0.8 + lie * 0.5; rot[n.head * 3 + 1] = a.look * 0.3; rot[n.head * 3 + 2] = a.lookTilt;
  rot[n.tail * 3] = 0.25 + wk * 0.2; rot[n.tail * 3 + 2] = Math.sin(t * 1.5 + a.t0) * 0.22 + a.flick * Math.sin(t * 16) * 0.5; rot[n.tail * 3 + 1] = Math.sin(t * 1.1 + a.t0) * 0.12;
  const ef = a.flick > 0.01 ? Math.sin(t * 25) * 0.55 * a.flick : 0;
  rot[n.earL * 3 + 2] = 0.1 + ef + 0.35 * a.alert; rot[n.earR * 3 + 2] = -0.1 - ef * 0.7 - 0.35 * a.alert; rot[n.earL * 3] = -0.2 * a.alert; rot[n.earR * 3] = -0.2 * a.alert;
  rot[n.jaw * 3] = a.chew ? Math.abs(Math.sin(t * 5.5 + a.t0)) * 0.24 : 0.03 + a.mouth * 0.4;
  rot[n.bell * 3] = Math.sin(a.ph + 1) * 0.5 * wk + Math.sin(t * 2.1) * 0.05; rot[n.bell * 3 + 2] = Math.sin(a.ph * 0.5) * 0.3 * wk + a.wob * 0.5 * Math.sin(t * 20);
  if (a.stars) rot[n.stars * 3 + 1] = t * 5;
  const lf = lie > 0.5; if (lf !== a.lieFlag) { a.lieFlag = lf; P.setTag("leg", !lf); P.setTag("fold", lf); }
  smoothPose(a, dt, 14);
}

function makeCowBody(env, a, hx = 0.42, hy = 0.55, hz = 0.88, density = 190, damp_ = 1.8) {
  const R = env.RAPIER;
  const bd = R.RigidBodyDesc.dynamic().setTranslation(a.x, a.y + hy + 0.05, a.z).lockRotations().setLinearDamping(damp_).setCanSleep(true);
  const cd = R.ColliderDesc.cuboid(hx, hy, hz).setDensity(density).setFriction(0.35).setRestitution(0.05);
  const r = env.addBody(bd, cd, a.def.phys);
  a.body = r.body; a.collider = r.collider; a.hy = hy; a.bodyOn = true; a.mass = r.body.mass(); a.lastYaw = 1e9; a.safeX = a.x; a.safeZ = a.z; a.safeT = 0; a.stuck = 0;
}
// physical animals: the Rapier body owns x/z/y while near; far away it is disabled and the agent frozen
function bodySync(a, env, dt) {
  const bd = a.body; if (!bd) return;
  if (!a.bodyOn) { bd.setEnabled(true); bd.setTranslation({ x: a.x, y: env.nav.H(a.x, a.z) + a.hy + 0.05, z: a.z }, true); bd.setLinvel({ x: 0, y: 0, z: 0 }, true); a.bodyOn = true; }
  if (!bd.isSleeping()) {
    const t = bd.translation(); a.x = t.x; a.z = t.z; a.gy = t.y - a.hy; a.y += (a.gy - a.y) * Math.min(1, dt * 16);
    const v = bd.linvel(), sp = Math.hypot(v.x, v.z); a.vx = v.x; a.vz = v.z; a.sp = sp;
    if (sp > a.def.maxSp) { const k = a.def.maxSp / sp; bd.setLinvel({ x: v.x * k, y: v.y, z: v.z * k }, true); }
  } else { a.vx = a.vz = 0; a.sp = 0; }
  if (a.yaw !== a.lastYaw && Math.abs(angDiff(a.yaw, a.lastYaw)) > 0.03) { a.lastYaw = a.yaw; bd.setRotation({ x: 0, y: Math.sin(a.yaw / 2), z: 0, w: Math.cos(a.yaw / 2) }, false); }
  a.safeT -= dt;
  if (a.safeT <= 0) {
    a.safeT = 1;
    if (env.nav.isWater(a.x, a.z) || env.nav.H(a.x, a.z) < env.nav.WL + 0.3) { bd.setTranslation({ x: a.safeX, y: env.nav.H(a.safeX, a.safeZ) + a.hy + 0.2, z: a.safeZ }, true); bd.setLinvel({ x: 0, y: 0, z: 0 }, true); }
    else if (env.nav.walkable(a.x, a.z, 0.2)) { a.safeX = a.x; a.safeZ = a.z; }
  }
}
function bodyDrive(a, env, dt, vx, vz, k = 4.5) {
  const bd = a.body; if (!bd) return;
  const v = bd.linvel(), m = a.mass * k * dt;
  bd.applyImpulse({ x: (vx - v.x) * m, y: 0, z: (vz - v.z) * m }, true);
}
function bodyOff(a) { if (a.body && a.bodyOn) { a.body.setEnabled(false); a.bodyOn = false; } }

function thinkCow(a, env, dt) {
  const def = a.def, car = env.car;
  a.t += dt; a.talk -= dt; a.flick = Math.max(0, a.flick - dt * 1.4); a.wob = Math.max(0, a.wob - dt * 0.9); a.shove = Math.max(0, a.shove - dt); a.mouth = Math.max(0, a.mouth - dt * 2);
  senseCar(a, env); bodySync(a, env, dt);
  const near = a.dCar < 15;
  // gaze + ears: cows "ignore" the car, but their ears and eyes follow it
  lookAtCar(a, env, dt, 14, 0.9); a.alert = damp(a.alert, near && car.sp > 3 ? 1 : 0, 4, dt);
  a.lookTilt = damp(a.lookTilt, near ? Math.sin(a.t * 0.8) * 0.06 : 0, 3, dt);
  if (a.honkR > 0) { a.honkR -= dt; }
  // shoved by the car (impact event sets a.shove): annoyed moo, wobble
  if (a.shoveNew) { a.shoveNew = false; a.wob = 1; a.flick = 1; a.mouth = 1; env.sound("cow", a, true); env.sayKey(a, "shove", "shout", true); a.state = a.state === "rest" ? "stand" : a.state; a.st = Math.max(a.st, 2); }
  switch (a.state) {
    case "rest": {
      a.lieAmt = damp(a.lieAmt, 1, 2.5, dt); a.graze = damp(a.graze, 0, 3, dt); a.chew = a.lieAmt > 0.9 && Math.sin(a.t * 0.3 + a.t0) > -0.3;
      a.st -= dt; a.sp = 0;
      if (a.st <= 0) { a.state = "stand"; a.st = 3 + env.rng.f() * 4; }
      if (a.talk <= 0) { a.talk = 18 + env.rng.f() * 25; if (a.dCar < 24 && env.rng.chance(0.4)) { env.sound("cow", a); env.sayKey(a, "joke", "joke"); } }
      break;
    }
    case "stand": case "graze": {
      a.lieAmt = damp(a.lieAmt, 0, 2.2, dt); a.st -= dt; a.chew = true;
      a.graze = damp(a.graze, a.state === "graze" ? 1 : 0, 3, dt);
      bodyDrive(a, env, dt, 0, 0, 3);
      if (a.lieAmt > 0.2) break;
      if (a.st <= 0) {
        const r = env.rng.f(), nk = env.night, pg = 0.42 - 0.26 * nk, pw = pg + 0.2 - 0.13 * nk, pr = pw + 0.18 + 0.5 * nk;   // cows lie down more at night
        if (r < pg) { a.state = "graze"; a.st = 5 + env.rng.f() * 10; } else if (r < pw) { if (pickTarget(a, env, 3, 12, { x: a.x0, z: a.z0 })) { a.state = "walk"; a.st = 14; } else a.st = 3; } else if (r < pr && def.canRest) { a.state = "rest"; a.st = 25 + env.rng.f() * 50; } else { a.state = "stand"; a.st = 4 + env.rng.f() * 6; }
      }
      if (a.talk <= 0) { a.talk = 16 + env.rng.f() * 25; if (a.dCar < 28) { env.sound("cow", a); if (env.rng.chance(0.3)) env.sayKey(a, "wave", "say"); } }
      break;
    }
    case "walk": {
      a.lieAmt = damp(a.lieAmt, 0, 3, dt); a.graze = damp(a.graze, 0, 3, dt); a.chew = false; a.st -= dt;
      const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz);
      if (d < 0.9 || a.st <= 0 || a.stuck > 2.2) { a.state = "stand"; a.st = 2 + env.rng.f() * 4; a.stuck = 0; bodyDrive(a, env, dt, 0, 0); break; }
      const want = yawOf(dx, dz); a.yaw = dampAng(a.yaw, want, 2.2, dt);
      const fx = -Math.sin(a.yaw), fz = -Math.cos(a.yaw), sp = def.speed * (0.8 + 0.4 * a.spd);
      if (!env.nav.walkable(a.x + fx * 1.6, a.z + fz * 1.6, 0.2) || !env.nav.clearLine(a.x, a.z, a.x + fx * 1.8, a.z + fz * 1.8, a.y)) { a.stuck += dt * 2; bodyDrive(a, env, dt, 0, 0); a.yaw += dt * 0.8; }
      else { bodyDrive(a, env, dt, fx * sp, fz * sp); a.stuck = a.sp < 0.15 ? a.stuck + dt : 0; }
      break;
    }
    default: a.state = "stand";
  }
  a.wk = damp(a.wk, clamp(a.sp / 0.9, 0, 1.4), 6, dt); a.ph += a.sp * dt * 3.8;
  // slope: pitch along the facing direction
  const fxn = -Math.sin(a.yaw), fzn = -Math.cos(a.yaw);
  const tp = Math.atan2(env.nav.H(a.x + fxn * 0.9, a.z + fzn * 0.9) - env.nav.H(a.x - fxn * 0.9, a.z - fzn * 0.9), 1.8);
  a.pitch = damp(a.pitch, clamp(tp, -0.35, 0.35), 5, dt);
  a.hx = a.x; a.hz = a.z;
}
function renderCow(a, env, dt) { poseCow(a, env, dt); applyRoot(a); a.pup.write(); }

// =====================================================================================================================  DOG
export function buildDog() {
  const b = rig();
  const body = b.J("body", 0, [0, 0.38, 0]), neck = b.J("neck", body, [0, 0.1, -0.31]), head = b.J("head", neck, [0, 0.08, -0.1]);
  const earL = b.J("earL", head, [-0.1, 0.1, 0.02]), earR = b.J("earR", head, [0.1, 0.1, 0.02]), jaw = b.J("jaw", head, [0, -0.06, -0.11]);
  const tail = b.J("tail", body, [0, 0.1, 0.36]), stars = b.J("stars", head, [0, 0.32, 0]);
  const flL = b.J("flL", body, [-0.11, -0.1, -0.24]), flR = b.J("flR", body, [0.11, -0.1, -0.24]), hlL = b.J("hlL", body, [-0.11, -0.1, 0.25]), hlR = b.J("hlR", body, [0.11, -0.1, 0.25]);
  const M = (j, s, p, z, r, c, t) => b.P(j, s, "m", p, z, r, c, t), E = (j, s, p, z, r, c, t) => b.P(j, s, "e", p, z, r, c, t);
  M(body, "pill", [0, 0, 0], [0.37, 0.74, 0.36], [Math.PI / 2, 0, 0], "coat"); M(body, "sph", [0, -0.02, -0.3], [0.32, 0.34, 0.22], null, "chest"); M(body, "sph", [0.16, 0.05, 0.16], [0.08, 0.22, 0.26], null, "patch");
  for (const j of [flL, flR, hlL, hlR]) { M(j, "pill", [0, -0.14, 0], [0.12, 0.31, 0.12], null, "coat", "leg"); M(j, "sph", [0, -0.28, -0.02], [0.13, 0.07, 0.18], null, "paw", "leg"); }
  for (const sx of [-1, 1]) { M(body, "sph", [sx * 0.12, -0.14, -0.2], [0.11, 0.13, 0.3], null, "coat*0.92", "fold"); M(body, "sph", [sx * 0.12, -0.13, 0.2], [0.12, 0.13, 0.3], null, "coat*0.92", "fold"); }
  M(neck, "pill", [0, 0.02, -0.06], [0.2, 0.26, 0.2], [Math.PI / 2, 0, 0], "coat"); M(neck, "tor", [0, 0.0, -0.05], [0.24, 0.05, 0.24], [Math.PI / 2, 0, 0], "collar");
  M(head, "sph", [0, 0.03, -0.05], [0.27, 0.26, 0.29], null, "coat"); M(head, "box", [0, -0.03, -0.22], [0.15, 0.12, 0.18], null, "snout"); M(head, "sph", [0, 0.01, -0.32], [0.06, 0.05, 0.05], null, "dark");
  for (const sx of [-1, 1]) { M(head, "sph", [sx * 0.085, 0.09, -0.15], [0.055, 0.06, 0.045], null, "eyeW"); M(head, "sph", [sx * 0.085, 0.09, -0.172], [0.035, 0.04, 0.03], null, "dark"); }
  M(jaw, "box", [0, 0, -0.11], [0.12, 0.035, 0.16], null, "snout*0.9");
  M(earL, "cone", [-0.04, 0.0, 0.0], [0.12, 0.2, 0.07], [0, 0, 0.7], "coat*0.75"); M(earR, "cone", [0.04, 0.0, 0.0], [0.12, 0.2, 0.07], [0, 0, -0.7], "coat*0.75");
  M(tail, "pillL", [0, 0.12, 0.0], [0.055, 0.34, 0.055], [-0.6, 0, 0], "coat"); M(tail, "sph", [0, 0.3, 0.14], [0.07, 0.09, 0.08], null, "tailTip");
  for (let k = 0; k < 3; k++) E(stars, "sph", [Math.cos(k * 2.09) * 0.2, 0, Math.sin(k * 2.09) * 0.2], [0.07, 0.07, 0.07], null, "star*3", "stars");
  return compile(b);
}
const DOGS = [{ coat: 0xc99a5b, patch: 0x9a6a38, chest: 0xefe4cf, snout: 0xd9b27c, paw: 0xefe4cf, tailTip: 0xefe4cf }, { coat: 0x3b312b, patch: 0x241d19, chest: 0x8a8a8a, snout: 0x4a3f38, paw: 0x2a2320, tailTip: 0x3b312b }, { coat: 0xb88a55, patch: 0x7a5530, chest: 0xf2ead8, snout: 0xcfa874, paw: 0xf2ead8, tailTip: 0xf2ead8 }, { coat: 0xe8dcc2, patch: 0xc99a5b, chest: 0xf6f0e0, snout: 0xdac2a0, paw: 0xf6f0e0, tailTip: 0xe8dcc2 }];

function poseDog(a, env, dt) {
  const P = a.pup, rot = P.rot, pos = P.pos, n = a.j, t = a.t, wk = a.wk, sw = Math.sin(a.ph), lie = a.lieAmt;
  P.resetPose();
  const A = 0.8 * wk * (1 - lie);
  rot[n.flL * 3] = sw * A; rot[n.hlR * 3] = sw * A * 0.9; rot[n.flR * 3] = -sw * A; rot[n.hlL * 3] = -sw * A * 0.9;
  pos[n.body * 3 + 1] += Math.abs(Math.sin(a.ph * 1)) * 0.035 * wk - 0.27 * lie;
  rot[n.body * 3 + 2] = sw * 0.04 * wk; rot[n.body * 3] = -Math.sin(a.ph * 2) * 0.05 * wk + a.bark * Math.sin(t * 22) * 0.05;
  rot[n.neck * 3] = -0.15 * a.alert + 0.12 * lie + a.sniff * 0.55 + a.bark * (0.25 + Math.sin(t * 18) * 0.12); rot[n.neck * 3 + 1] = a.look * 0.7 + lie * 0.9;
  rot[n.head * 3] = lie * 0.35 - 0.15 * a.alert; rot[n.head * 3 + 1] = a.look * 0.3;
  rot[n.jaw * 3] = a.bark * (0.3 + 0.3 * Math.sin(t * 18)) + 0.03;
  rot[n.tail * 3 + 1] = Math.sin(t * (6 + 12 * a.wag) + a.t0) * (0.15 + 0.7 * a.wag) * (1 - lie * 0.6); rot[n.tail * 3] = 0.1 + lie * 0.6 - 0.35 * a.alert;
  rot[n.earL * 3 + 2] = 0.1 + 0.5 * a.alert; rot[n.earR * 3 + 2] = -0.1 - 0.5 * a.alert; rot[n.earL * 3] = -0.3 * a.alert; rot[n.earR * 3] = -0.3 * a.alert;
  if (a.dogFlight) { const f = Math.sin(t * 20); rot[n.flL * 3] = 1.2 + f * 0.5; rot[n.flR * 3] = 1.2 - f * 0.5; rot[n.hlL * 3] = -0.9 + f * 0.5; rot[n.hlR * 3] = -0.9 - f * 0.5; }
  if (a.stars) rot[n.stars * 3 + 1] = t * 5;
  const lf = lie > 0.5; if (lf !== a.lieFlag) { a.lieFlag = lf; P.setTag("leg", !lf); P.setTag("fold", lf); }
  smoothPose(a, dt, a.state === "bumped" ? 30 : 14);
}

function reactAnimal(a, env, name) {          // common reaction to world events for simple animals (honk / lightning / zone)
  if (name === "honk" && a.dCar < 26) a.honkR = 1.2;
}

function thinkDog(a, env, dt) {
  const def = a.def, car = env.car;
  a.t += dt; a.cool = Math.max(0, a.cool - dt); a.talk -= dt; hopStep(a, dt);
  a.bark = damp(a.bark, 0, 4, dt); a.sniff = damp(a.sniff, 0, 3, dt); a.wag = damp(a.wag, 0, 1.2, dt); a.followCool = Math.max(0, (a.followCool || 0) - dt);
  if (a.bump) { updateBump(a, env, dt); a.dogFlight = !!(a.bump && a.bump.ph === 0); if (a.bump) { a.sp = 0; a.wk = 0; a.stars = a.bump.ph === 1; poseDog(a, env, dt); applyRoot(a); a.pup.write(); return; } a.dogFlight = false; a.state = "alert"; a.st = 1.5; }
  senseCar(a, env);
  if (a.cool <= 0 && env.hit(a)) { startBump(a, env, env.hx, env.hz, env.hs, { power: 1.0 }); a.stars = false; poseDog(a, env, dt); applyRoot(a); a.pup.write(); return; }
  const flee = (a.threat || (a.dCar < 9 && car.sp > 5) || (a.honkR > 0 && a.dCar < 14));
  // a friendly stray may tag along behind someone on foot for a while
  if (car.foot && a.followCool <= 0 && a.dCar < 10 && !flee && (a.state === "wander" || a.state === "greet" || a.state === "alert")) {
    a.followCool = 25 + env.rng.f() * 20;
    if (env.rng.chance(0.6)) { a.state = "follow"; a.st = 10 + env.rng.f() * 10; env.sound("dog", a); env.sayKey(a, "wave", "say"); }
  }
  switch (a.state) {
    case "follow": {
      a.lieAmt = damp(a.lieAmt, 0, 5, dt); a.alert = damp(a.alert, 0.5, 4, dt); a.wag = damp(a.wag, 1, 4, dt); a.st -= dt;
      const far = a.dCar > 4, pace = 1.2 + Math.min(3.4, a.dCar * 0.22);
      if (far) { a.tx = car.x; a.tz = car.z; if (wanderStep(a, env, dt, pace, 8) === 2) a.st -= dt * 3; } else a.yaw = dampAng(a.yaw, yawOf(-a.rx, -a.rz), 4, dt);
      a.sp = damp(a.sp, far ? pace : 0, 6, dt);
      if (a.st <= 0 || !car.foot || a.dCar > 40) { a.state = "wander"; a.st = 6; a.hasTarget = false; a.followCool = 40; a.x0 = a.x; a.z0 = a.z; }
      break;
    }
    case "rest": {
      a.lieAmt = damp(a.lieAmt, 1, 2.5, dt); a.sp = 0; a.alert = damp(a.alert, 0, 4, dt); a.st -= dt;
      if (flee || (a.dCar < 6 && car.sp > 1.5)) { a.state = "alert"; a.st = 0.9; env.sound("dog", a); if (a.dCar < 20) env.sayKey(a, "honk", "shout"); }
      else if (a.talk <= 0) { a.talk = 14 + env.rng.f() * 14; if (a.dCar < 16) env.sayKey(a, "zzz", "say"); }
      else if (a.st <= 0) { a.state = "wander"; a.st = 6 + env.rng.f() * 8; a.hasTarget = false; }
      break;
    }
    case "alert": {
      a.lieAmt = damp(a.lieAmt, 0, 5, dt); a.alert = damp(a.alert, 1, 6, dt); a.sp = 0; a.st -= dt;
      a.yaw = dampAng(a.yaw, yawOf(-a.rx, -a.rz), 5, dt);
      if (a.st <= 0) { if (flee && a.dCar < 14) { a.state = "flee"; a.st = 3; pickFleeTarget(a, env, 9); } else if (a.dCar < 10 && car.sp < 5) { a.state = "greet"; a.st = 3.5; } else { a.state = "wander"; a.st = 5; a.hasTarget = false; } }
      break;
    }
    case "greet": {                                           // slow car nearby: tail wag, a little bark
      a.alert = damp(a.alert, 0.4, 4, dt); a.wag = damp(a.wag, 1, 4, dt); a.sp = 0; a.st -= dt; a.yaw = dampAng(a.yaw, yawOf(-a.rx, -a.rz), 4, dt);
      if (a.st > 1.5 && a.st < 1.6) { env.sound("dog", a); a.bark = 1; }
      if (a.threat || car.sp > 6) { a.state = "flee"; a.st = 2.5; pickFleeTarget(a, env, 8); } else if (a.st <= 0 || a.dCar > 16) { a.state = "wander"; a.st = 6; a.hasTarget = false; }
      break;
    }
    case "flee": {
      a.alert = damp(a.alert, 0.7, 4, dt); a.st -= dt;
      const r = a.hasTarget ? wanderStep(a, env, dt, 4.2, 8) : 1; a.sp = damp(a.sp, 4.0, 6, dt);
      if (r || a.st <= 0) { a.state = "bark"; a.st = 2.4 + env.rng.f() * 1.6; a.sp = 0; }
      break;
    }
    case "bark": {
      a.sp = damp(a.sp, 0, 8, dt); a.alert = damp(a.alert, 1, 5, dt); a.st -= dt; a.yaw = dampAng(a.yaw, yawOf(-a.rx, -a.rz), 6, dt);
      a.barkT = (a.barkT || 0) - dt; if (a.barkT <= 0 && a.dCar < 36) { a.barkT = 0.7; a.bark = 1; env.sound("dog", a); a.hopV = 1.2; if (env.rng.chance(0.3)) env.sayKey(a, "honk", "shout"); }
      if (a.st <= 0 || a.dCar > 40) { a.state = "wander"; a.st = 7; a.hasTarget = false; }
      break;
    }
    default: {                                                 // wander + sniff
      a.lieAmt = damp(a.lieAmt, 0, 4, dt); a.alert = damp(a.alert, 0, 3, dt); a.st -= dt;
      if (flee) { a.state = "alert"; a.st = 0.6; break; }
      if (!a.hasTarget) a.hasTarget = pickTarget(a, env, 2, 9, { x: a.x0, z: a.z0 });
      const r = a.hasTarget ? wanderStep(a, env, dt, def.speed, 6) : 1;
      a.sp = damp(a.sp, r ? 0 : def.speed, 4, dt);
      if (r) { a.hasTarget = false; a.sniff = 1; if (env.rng.chance(0.35 + 0.45 * env.night)) { a.state = "rest"; a.st = 14 + env.rng.f() * 30; } else { a.sp = 0; } }
      if (a.st <= 0) { a.state = "rest"; a.st = 14 + env.rng.f() * 30; }
    }
  }
  groundUpdate(a, env, dt, a.sp > 0.1);
  a.wk = damp(a.wk, clamp(a.sp / 2.2, 0, 1.4), 8, dt); a.ph += a.sp * dt * 4.6;
  lookAtCar(a, env, dt, 18, 0.8);
  const fxn = -Math.sin(a.yaw), fzn = -Math.cos(a.yaw);
  a.pitch = damp(a.pitch, clamp(Math.atan2(env.nav.H(a.x + fxn * 0.35, a.z + fzn * 0.35) - env.nav.H(a.x - fxn * 0.35, a.z - fzn * 0.35), 0.7), -0.4, 0.4), 6, dt);
}
function pickFleeTarget(a, env, dist) {
  const L = Math.hypot(a.rx, a.rz) || 1;
  for (let k = 0; k < 8; k++) {
    const ang = (Math.random() - 0.5) * 1.8, c = Math.cos(ang), s = Math.sin(ang), dx = (a.rx / L) * c - (a.rz / L) * s, dz = (a.rx / L) * s + (a.rz / L) * c, d = dist * (0.7 + Math.random() * 0.5);
    const x = a.x + dx * d, z = a.z + dz * d;
    if (env.nav.walkable(x, z, 0.5) && env.nav.clearLine(a.x, a.z, x, z, a.y)) { a.tx = x; a.tz = z; a.hasTarget = true; return; }
  }
  a.hasTarget = false;
}
function renderDog(a, env, dt) { if (a.bump) return; poseDog(a, env, dt); applyRoot(a); a.pup.write(); }

// =====================================================================================================================  GOAT
export function buildGoat() {
  const b = rig();
  const body = b.J("body", 0, [0, 0.52, 0]), neck = b.J("neck", body, [0, 0.12, -0.34]), head = b.J("head", neck, [0, 0.2, -0.17]);
  const earL = b.J("earL", head, [-0.11, 0.08, 0.03]), earR = b.J("earR", head, [0.11, 0.08, 0.03]), tail = b.J("tail", body, [0, 0.16, 0.4]), stars = b.J("stars", head, [0, 0.32, 0]);
  const flL = b.J("flL", body, [-0.12, -0.15, -0.26]), flR = b.J("flR", body, [0.12, -0.15, -0.26]), hlL = b.J("hlL", body, [-0.12, -0.15, 0.27]), hlR = b.J("hlR", body, [0.12, -0.15, 0.27]);
  const M = (j, s, p, z, r, c, t) => b.P(j, s, "m", p, z, r, c, t), E = (j, s, p, z, r, c, t) => b.P(j, s, "e", p, z, r, c, t);
  M(body, "pill", [0, 0, 0], [0.42, 0.86, 0.42], [Math.PI / 2, 0, 0], "coat"); M(body, "sph", [0.19, 0.02, 0.1], [0.08, 0.24, 0.34], null, "patch");
  for (const j of [flL, flR, hlL, hlR]) { M(j, "pill", [0, -0.18, 0], [0.11, 0.4, 0.11], null, "coat*0.95", "leg"); M(j, "cyl", [0, -0.37, 0], [0.11, 0.07, 0.13], null, "hoof", "leg"); }
  for (const sx of [-1, 1]) { M(body, "sph", [sx * 0.15, -0.19, -0.24], [0.15, 0.16, 0.4], null, "coat*0.92", "fold"); M(body, "sph", [sx * 0.15, -0.19, 0.24], [0.15, 0.16, 0.4], null, "coat*0.92", "fold"); }
  M(neck, "pill", [0, 0.12, -0.1], [0.24, 0.42, 0.24], [-0.6, 0, 0], "coat");
  M(head, "sph", [0, 0.03, -0.06], [0.26, 0.27, 0.33], null, "coat"); M(head, "box", [0, -0.06, -0.24], [0.15, 0.14, 0.18], null, "snout");
  M(head, "cone", [0, -0.17, -0.17], [0.09, 0.24, 0.07], [Math.PI, 0, 0], "beard");
  for (const sx of [-1, 1]) { M(head, "sph", [sx * 0.1, 0.08, -0.15], [0.06, 0.065, 0.045], null, "eye"); M(head, "cone", [sx * 0.07, 0.19, 0.0], [0.065, 0.3, 0.06], [-0.9, 0, -sx * 0.18], "horn"); }
  M(earL, "sph", [-0.1, 0, 0], [0.2, 0.06, 0.11], [0, 0, 0.3], "coat*0.85"); M(earR, "sph", [0.1, 0, 0], [0.2, 0.06, 0.11], [0, 0, -0.3], "coat*0.85");
  M(tail, "cone", [0, 0.09, 0.0], [0.08, 0.2, 0.06], [-0.3, 0, 0], "coat");
  for (let k = 0; k < 3; k++) E(stars, "sph", [Math.cos(k * 2.09) * 0.2, 0, Math.sin(k * 2.09) * 0.2], [0.07, 0.07, 0.07], null, "star*3", "stars");
  return compile(b);
}
const GOATS = [{ coat: 0xf0e9d8, patch: 0xc9b48a, snout: 0xd9c9a8, beard: 0xf0e9d8, horn: 0xcdbd97, hoof: 0x2a2420, eye: 0x1a1410 }, { coat: 0x8a6240, patch: 0x5a3d26, snout: 0xa0775a, beard: 0xd8c9a8, horn: 0xcdbd97, hoof: 0x2a2420, eye: 0x1a1410 }, { coat: 0x2f2926, patch: 0x1e1a18, snout: 0x4a403a, beard: 0x8a847c, horn: 0xbfb08c, hoof: 0x141110, eye: 0xe8d070 }, { coat: 0xd8c7a3, patch: 0x8a6a46, snout: 0xc7b08a, beard: 0xefe6d0, horn: 0xcdbd97, hoof: 0x2a2420, eye: 0x1a1410 }];

function poseGoat(a, env, dt) {
  const P = a.pup, rot = P.rot, pos = P.pos, n = a.j, t = a.t, wk = a.wk, sw = Math.sin(a.ph), lie = a.lieAmt;
  P.resetPose();
  const A = 0.75 * wk * (1 - lie);
  rot[n.flL * 3] = sw * A; rot[n.hlR * 3] = sw * A; rot[n.flR * 3] = -sw * A; rot[n.hlL * 3] = -sw * A;
  pos[n.body * 3 + 1] += Math.abs(sw) * 0.03 * wk + a.hop * 0 - 0.3 * lie;
  rot[n.body * 3 + 2] = sw * 0.04 * wk; rot[n.body * 3] = -a.hopP * 0.35;
  rot[n.neck * 3] = -0.1 + 0.2 * Math.sin(a.ph * 2) * wk + a.graze * 1.0 + 0.2 * lie; rot[n.neck * 3 + 1] = a.look * 0.7; rot[n.head * 3] = a.graze * 0.5 - 0.1 * a.alert; rot[n.head * 3 + 1] = a.look * 0.3 + Math.sin(t * 3 + a.t0) * 0.06 * a.graze;
  rot[n.tail * 3] = -0.5 + Math.sin(t * 7 + a.t0) * 0.12 * (a.flick); rot[n.earL * 3 + 2] = 0.1 + 0.3 * a.alert + Math.sin(t * 20) * 0.3 * a.flick; rot[n.earR * 3 + 2] = -0.1 - 0.3 * a.alert - Math.sin(t * 21) * 0.3 * a.flick;
  if (a.stars) rot[n.stars * 3 + 1] = t * 5;
  const lf = lie > 0.5; if (lf !== a.lieFlag) { a.lieFlag = lf; P.setTag("leg", !lf); P.setTag("fold", lf); }
  smoothPose(a, dt, 14);
}
function thinkGoat(a, env, dt) {
  const def = a.def, car = env.car, herd = a.herd;
  a.t += dt; a.cool = Math.max(0, a.cool - dt); a.talk -= dt; a.flick = Math.max(0, a.flick - dt * 0.8); hopStep(a, dt);
  a.hopP = a.hop > 0 ? clamp(a.hopV / 4, -1, 1) : 0;
  if (a.bump) { updateBump(a, env, dt); if (a.bump) { a.sp = 0; a.wk = 0; a.stars = a.bump.ph === 1; poseGoat(a, env, dt); applyRoot(a); a.pup.write(); return; } a.state = "stand"; a.st = 1.5; }
  senseCar(a, env);
  if (a.cool <= 0 && env.hit(a)) { startBump(a, env, env.hx, env.hz, env.hs); a.stars = false; poseGoat(a, env, dt); applyRoot(a); a.pup.write(); return; }
  const scare = a.threat || (a.dCar < 10 && car.sp > 3.5) || (a.honkR > 0 && a.dCar < 14);
  a.alert = damp(a.alert, a.dCar < 14 ? 0.7 : 0, 4, dt); a.lieAmt = damp(a.lieAmt, a.state === "rest" ? 1 : 0, 2.5, dt);
  switch (a.state) {
    case "graze": a.sp = damp(a.sp, 0, 6, dt); a.graze = damp(a.graze, 1, 4, dt); a.st -= dt; if (scare) { a.state = "flee"; a.st = 2.2; scatter(a, env, 8); a.hopV = 4; env.sound("goat", a); if (env.rng.chance(0.6)) env.sayKey(a, "honk", "shout"); } else if (a.st <= 0) { a.state = "wander"; a.st = 6 + env.rng.f() * 6; a.hasTarget = false; } break;
    case "rest": a.sp = damp(a.sp, 0, 6, dt); a.graze = damp(a.graze, 0, 4, dt); a.st -= dt; if (scare) { a.state = "flee"; a.st = 2; scatter(a, env, 8); a.hopV = 4; env.sound("goat", a); } else if (a.st <= 0) { a.state = "graze"; a.st = 5; } break;
    case "flee": { a.graze = damp(a.graze, 0, 5, dt); a.st -= dt; const r = a.hasTarget ? wanderStep(a, env, dt, 4.4, 9) : 1; a.sp = damp(a.sp, 4.2, 6, dt); if (a.hop === 0 && a.sp > 2) a.hopV = 2.6; if (r || a.st <= 0) { a.state = "graze"; a.st = 4; a.sp = 0; a.flick = 1; } break; }
    default: {                                                  // wander near the herd centre
      a.graze = damp(a.graze, 0, 4, dt); a.st -= dt;
      if (scare) { a.state = "flee"; a.st = 2.2; scatter(a, env, 8); a.hopV = 4; env.sound("goat", a); if (env.rng.chance(0.6)) env.sayKey(a, "honk", "shout"); break; }
      if (!a.hasTarget) { a.hasTarget = pickTarget(a, env, 1.5, 6, herd ? { x: herd.x, z: herd.z } : null); }
      const r = a.hasTarget ? wanderStep(a, env, dt, def.speed, 4) : 1; a.sp = damp(a.sp, r ? 0 : def.speed, 4, dt);
      if (r) { a.hasTarget = false; a.state = env.rng.chance(0.75) ? "graze" : (env.rng.chance(0.2) ? "rest" : "wander"); a.st = 4 + env.rng.f() * 8; if (a.state === "graze" && env.rng.chance(0.2)) a.hopV = 2.6; }
      if (a.talk <= 0) { a.talk = 14 + env.rng.f() * 18; if (a.dCar < 26) { env.sound("goat", a); if (env.rng.chance(0.2)) env.sayKey(a, "wave", "say"); } }
    }
  }
  if (a.hop === 0 && a.hopV === 0 && a.state === "graze" && env.rng.f() < dt * 0.04) { a.hopV = 3.0; a.flick = 1; }   // the odd playful jump
  groundUpdate(a, env, dt, a.sp > 0.1);
  a.wk = damp(a.wk, clamp(a.sp / 1.6, 0, 1.5), 8, dt); a.ph += a.sp * dt * 5.2;
  lookAtCar(a, env, dt, 16, 0.8);
  const fxn = -Math.sin(a.yaw), fzn = -Math.cos(a.yaw);
  a.pitch = damp(a.pitch, clamp(Math.atan2(env.nav.H(a.x + fxn * 0.4, a.z + fzn * 0.4) - env.nav.H(a.x - fxn * 0.4, a.z - fzn * 0.4), 0.8), -0.4, 0.4), 6, dt);
}
function scatter(a, env, d) { pickFleeTarget(a, env, d); }
function renderGoat(a, env, dt) { if (a.bump) return; poseGoat(a, env, dt); applyRoot(a); a.pup.write(); }

// =====================================================================================================================  MONKEY (langur / macaque)
export function buildMonkey() {
  const b = rig();
  const body = b.J("body", 0, [0, 0.2, 0]), chest = b.J("chest", body, [0, 0.1, 0]), head = b.J("head", chest, [0, 0.36, -0.03]);
  const shL = b.J("shL", chest, [-0.15, 0.3, 0]), shR = b.J("shR", chest, [0.15, 0.3, 0]), hipL = b.J("hipL", body, [-0.1, 0, 0]), hipR = b.J("hipR", body, [0.1, 0, 0]);
  const t1 = b.J("t1", body, [0, 0.04, 0.12]), t2 = b.J("t2", t1, [0, 0.2, 0]), t3 = b.J("t3", t2, [0, 0.2, 0]), t4 = b.J("t4", t3, [0, 0.2, 0]), stars = b.J("stars", head, [0, 0.34, 0]);
  const M = (j, s, p, z, r, c, t) => b.P(j, s, "m", p, z, r, c, t), E = (j, s, p, z, r, c, t) => b.P(j, s, "e", p, z, r, c, t);
  M(body, "sph", [0, 0.0, 0], [0.3, 0.26, 0.28], null, "coat"); M(chest, "pill", [0, 0.17, 0], [0.27, 0.42, 0.23], null, "coat"); M(chest, "sph", [0, 0.12, -0.07], [0.19, 0.24, 0.12], null, "belly");
  M(head, "sph", [0, 0.1, 0.03], [0.3, 0.27, 0.26], null, "ruff"); M(head, "sph", [0, 0.09, -0.07], [0.2, 0.2, 0.15], null, "face"); M(head, "sph", [0, 0.04, -0.14], [0.12, 0.09, 0.07], null, "face*1.1");
  for (const sx of [-1, 1]) { M(head, "sph", [sx * 0.05, 0.13, -0.135], [0.04, 0.045, 0.03], null, "eye"); M(head, "sph", [sx * 0.15, 0.09, 0.02], [0.05, 0.08, 0.05], null, "face"); M(head, "sph", [sx * 0.04, 0.2, -0.1], [0.07, 0.04, 0.05], null, "ruff*1.05"); }
  for (const [sh, sx] of [[shL, -1], [shR, 1]]) { M(sh, "pill", [0, -0.14, 0], [0.085, 0.33, 0.085], null, "coat"); M(sh, "sph", [0, -0.31, -0.01], [0.1, 0.09, 0.1], null, "hand"); }
  for (const [hp, sx] of [[hipL, -1], [hipR, 1]]) { M(hp, "pill", [0, -0.13, 0], [0.11, 0.3, 0.12], null, "coat"); M(hp, "sph", [0, -0.28, -0.04], [0.1, 0.07, 0.17], null, "hand"); }
  M(t1, "pill", [0, 0.09, 0], [0.065, 0.24, 0.065], null, "coat*0.95"); M(t2, "pill", [0, 0.09, 0], [0.06, 0.24, 0.06], null, "coat*0.9"); M(t3, "pill", [0, 0.09, 0], [0.055, 0.24, 0.055], null, "tailEnd*1.2"); M(t4, "pill", [0, 0.08, 0], [0.05, 0.22, 0.05], null, "tailEnd");
  for (let k = 0; k < 3; k++) E(stars, "sph", [Math.cos(k * 2.09) * 0.2, 0, Math.sin(k * 2.09) * 0.2], [0.07, 0.07, 0.07], null, "star*3", "stars");
  return compile(b);
}
const LANGUR = { coat: 0xb9b3a2, belly: 0xd8d2c0, ruff: 0xd9d3c2, face: 0x1c1714, hand: 0x1c1714, eye: 0xf0d880, tailEnd: 0x6a645a };
const MACAQUE = { coat: 0x8a6a45, belly: 0xb99a72, ruff: 0x9c7a50, face: 0xd2967c, hand: 0xc98a72, eye: 0x1a1410, tailEnd: 0x6a4e30 };

function poseMonkey(a, env, dt) {
  const P = a.pup, rot = P.rot, pos = P.pos, n = a.j, t = a.t, run = a.runW, sw = Math.sin(a.ph), leap = a.leapW;
  P.resetPose();
  const sit = (1 - run) * (1 - leap);
  // sitting: thighs forward, arms resting; running: bounding gait; leaping: stretched
  const hipRx = sit * 1.2 + run * sw * 0.9 + leap * -0.7;
  rot[n.hipL * 3] = hipRx * 1; rot[n.hipR * 3] = sit * 1.2 + run * -sw * 0.9 + leap * -0.7;
  rot[n.shL * 3] = sit * 0.15 + run * -sw * 0.9 + leap * -2.5; rot[n.shR * 3] = sit * 0.15 + run * sw * 0.9 + leap * -2.5;
  rot[n.shL * 3 + 2] = -0.1 - leap * 0.5; rot[n.shR * 3 + 2] = 0.1 + leap * 0.5;
  rot[n.body * 3] = run * -0.8 + leap * -0.9 + Math.sin(a.ph * 2) * 0.08 * run; pos[n.body * 3 + 1] += run * Math.abs(sw) * 0.06 - sit * 0.0 + run * 0.1;
  rot[n.chest * 3] = run * 0.25 - leap * 0.15;
  // idle actions (sit): scratch / groom / look
  if (sit > 0.5) {
    const act = a.act;
    if (act === 1) { const s = Math.sin(t * 14); rot[n.shR * 3] = -1.9 + s * 0.15; rot[n.shR * 3 + 2] = 0.5; rot[n.head * 3 + 2] = 0.2; }
    else if (act === 2) { const s = Math.sin(t * 6); rot[n.shL * 3] = -1.3 + s * 0.2; rot[n.shR * 3] = -1.3 - s * 0.2; rot[n.head * 3] = 0.35; }
    else if (act === 3) { rot[n.head * 3 + 1] = Math.sin(t * 1.6 + a.t0) * 0.8; rot[n.chest * 3 + 1] = Math.sin(t * 1.6 + a.t0) * 0.3; }
    else if (act === 4) { rot[n.head * 3] = -0.3; rot[n.head * 3 + 1] = Math.sin(t * 18) * 0.25; }      // chatter
  }
  rot[n.head * 3] += run * 0.6 - leap * 0.5; rot[n.head * 3 + 1] += a.look * 0.7;
  // tail: a lazy S curve, lifted while running
  const w = Math.sin(t * 1.3 + a.t0) * 0.12, up = run * 0.5 + leap * 0.3;
  rot[n.t1 * 3] = 1.75 - up * 1.0 + w; rot[n.t2 * 3] = -0.55 - up * 0.2 + w; rot[n.t3 * 3] = -0.6 + w * 1.4; rot[n.t4 * 3] = -0.6 + w * 1.8;
  if (a.stars) rot[n.stars * 3 + 1] = t * 5;
  smoothPose(a, dt, 16);
}
function thinkMonkey(a, env, dt) {
  const car = env.car, nav = env.nav;
  a.t += dt; a.cool = Math.max(0, a.cool - dt); a.talk -= dt; a.act = a.act || 0;
  hopStep(a, dt);
  senseCar(a, env);
  const scare = (a.dCar < 15 && car.sp > 3.5) || (a.honkR > 0 && a.dCar < 24) || a.threat;
  if (a.honkR > 0) a.honkR -= dt;
  switch (a.state) {
    case "sit": {
      a.runW = damp(a.runW, 0, 8, dt); a.leapW = damp(a.leapW, 0, 10, dt); a.sp = 0; a.st -= dt; a.actT -= dt;
      a.x = a.px; a.z = a.pz; a.y += (a.py - a.y) * Math.min(1, dt * 14); a.sq = damp(a.sq, 0, 12, dt);
      if (a.actT <= 0) { a.act = env.rng.pick([0, 0, 1, 2, 3, 3, 4]); a.actT = 2 + env.rng.f() * 4; if (a.act === 4 && a.dCar < 26) { env.sound("monkey", a); if (env.rng.chance(0.3)) env.sayKey(a, "wave", "say"); } }
      if (scare) { if (hopTo(a, env, true)) { env.sound("monkey", a, true); env.sayKey(a, "honk", "shout"); } }
      else if (a.st <= 0) { a.st = 5 + env.rng.f() * 9; hopTo(a, env, false); }
      if (a.talk <= 0) { a.talk = 20 + env.rng.f() * 25; if (a.dCar < 24 && env.rng.chance(0.4)) env.sayKey(a, "joke", "joke"); }
      break;
    }
    case "leap": {
      a.u += dt / a.dur; const u = clamp(a.u, 0, 1);
      a.x = lerp(a.ax, a.px, u); a.z = lerp(a.az, a.pz, u); a.y = lerp(a.ay, a.py, u) + Math.sin(u * Math.PI) * a.apex;
      a.yaw = dampAng(a.yaw, yawOf(a.px - a.ax, a.pz - a.az), 14, dt); a.leapW = damp(a.leapW, 1, 14, dt); a.runW = damp(a.runW, 0, 6, dt);
      a.pitch = -0.25 * Math.cos(u * Math.PI);
      if (a.u >= 1) { a.state = "sit"; a.sq = 0.22; a.pitch = 0; a.st = 1 + env.rng.f() * 2; a.actT = 0; if (a.chain > 0 && scare) { a.chain--; a.st = 0; } env.fx.dust(a.px, a.py, a.pz, 2, { speed: 0.6, alpha: 0.2 }); }
      break;
    }
    default: a.state = "sit";
  }
  if (a.state === "sit" && a.threat) a.runW = 0;
  lookAtCar(a, env, dt, 22, 1.0);
  a.ph += (a.state === "leap" ? 12 : 3) * dt;
  a.gy = a.py;
}
// The two fight stages and the two colossus plinths of the Ramlila maidan belong to the show: no monkey perches on them (or on their stairs).
function onStage(env, x, z) {
  if (env.nav.offLimits(x, z, 0.5)) return true;                          // the nav's forbidden rectangles (stages + apron + colossus plinths, life-nogo.js)
  const A = env.arena; if (!A) return false;
  let list = env.offLimits; if (!list) {
    list = env.offLimits = [];
    for (const st of A.stages || []) list.push({ x: st.x, z: st.z, r2: 13 * 13 });
    for (const k of [A.ravana, A.ram]) if (k && !(A.stages && A.stages.some((st) => st.x === k.x && st.z === k.z))) list.push({ x: k.x, z: k.z, r2: 18 * 18 });
  }
  for (const o of list) if ((x - o.x) ** 2 + (z - o.z) ** 2 < o.r2) return true;
  return false;
}
// choose a perch to hop to: random neighbour, or (fleeing) the one farthest from the car
function hopTo(a, env, flee) {
  const nav = env.nav, list = a.tmpList || (a.tmpList = []);
  nav.perchNear(a.px, a.pz, flee ? 11 : 8, list, 0.6, 12);
  let best = -1, bs = -1e9;
  const car = env.car;
  for (const i of list) {
    const p = nav.perches[i]; if (i === a.perch || onStage(env, p.x, p.z)) continue;
    const dx = p.x - a.px, dz = p.z - a.pz, d = Math.hypot(dx, dz), dy = p.y - a.py; if (d < 1.6 || dy > 3.0 || dy < -5) continue;
    if (env.perchBusy.has(i)) continue;
    let sc = Math.random() * 2;
    if (flee) sc += Math.hypot(p.x - car.x, p.z - car.z) * 0.6 + dy * 0.4; else sc += -Math.abs(d - 4) * 0.2;
    if (sc > bs) { bs = sc; best = i; }
  }
  if (best < 0) return false;
  const p = nav.perches[best];
  env.perchBusy.delete(a.perch); env.perchBusy.set(best, a); a.perch = best;
  a.ax = a.x; a.ay = a.y; a.az = a.z; a.px = p.x; a.py = p.y; a.pz = p.z;
  const d = Math.hypot(p.x - a.ax, p.z - a.az);
  a.state = "leap"; a.u = 0; a.dur = 0.35 + d * 0.06 + (flee ? -0.05 : 0.1); a.apex = 0.5 + d * 0.12 + Math.max(0, p.y - a.ay) * 0.2; a.chain = flee ? 2 : 0; a.act = 0;
  return true;
}
function renderMonkey(a, env, dt) { poseMonkey(a, env, dt); applyRoot(a); a.pup.write(); }

// =====================================================================================================================  PEACOCK
export function buildPeacock() {
  const b = rig();
  const body = b.J("body", 0, [0, 0.42, 0]), neck1 = b.J("neck1", body, [0, 0.12, -0.2]), neck2 = b.J("neck2", neck1, [0, 0.24, 0]), head = b.J("head", neck2, [0, 0.22, -0.03]);
  const tail = b.J("tail", body, [0, 0.06, 0.2]), legL = b.J("legL", body, [-0.07, -0.1, 0.0]), legR = b.J("legR", body, [0.07, -0.1, 0.0]), stars = b.J("stars", head, [0, 0.2, 0]);
  const M = (j, s, p, z, r, c, t) => b.P(j, s, "m", p, z, r, c, t), E = (j, s, p, z, r, c, t) => b.P(j, s, "e", p, z, r, c, t);
  M(body, "sph", [0, 0, 0], [0.3, 0.3, 0.5], [0.15, 0, 0], "plum"); M(body, "sph", [0, -0.03, 0.17], [0.24, 0.22, 0.3], [0.2, 0, 0], "plum*0.85");
  M(neck1, "pill", [0, 0.1, 0.0], [0.11, 0.3, 0.11], [0.0, 0, 0], "neck"); M(neck2, "pill", [0, 0.1, -0.01], [0.085, 0.3, 0.085], null, "neck");
  M(head, "sph", [0, 0.04, -0.02], [0.115, 0.11, 0.14], null, "neck*1.05"); M(head, "cone", [0, 0.02, -0.12], [0.05, 0.11, 0.04], [-Math.PI / 2, 0, 0], "beak"); M(head, "sph", [0, 0.07, 0.0], [0.07, 0.04, 0.05], null, "white");
  for (const sx of [-1, 1]) { M(head, "sph", [sx * 0.04, 0.055, -0.06], [0.02, 0.025, 0.02], null, "dark"); M(head, "cyl", [sx * 0.025, 0.13, 0.01], [0.006, 0.12, 0.006], [0.0, 0, sx * 0.3], "dark"); M(head, "sph", [sx * 0.04, 0.19, 0.01], [0.03, 0.04, 0.03], null, "crest"); }
  M(head, "cyl", [0, 0.13, 0.0], [0.006, 0.12, 0.006], null, "dark"); M(head, "sph", [0, 0.19, 0.0], [0.03, 0.04, 0.03], null, "crest");
  for (const [lg, sx] of [[legL, -1], [legR, 1]]) { M(lg, "cyl", [0, -0.16, 0.0], [0.03, 0.34, 0.03], null, "leg"); M(lg, "sph", [0, -0.33, -0.04], [0.05, 0.03, 0.12], null, "leg"); }
  // the train: 9 feathers on a fan, each = green blade + blue eye + gold centre
  for (let k = 0; k < 11; k++) {
    const f = b.J("f" + k, tail, [0, 0, 0]);
    M(f, "sph", [0, 0.55, 0], [0.19, 1.1, 0.035], null, "feather" + (k % 2)); M(f, "sph", [0, 0.96, 0.012], [0.15, 0.2, 0.035], null, "eye"); M(f, "sph", [0, 0.96, 0.02], [0.075, 0.11, 0.03], null, "eyeC");
  }
  for (let k = 0; k < 3; k++) E(stars, "sph", [Math.cos(k * 2.09) * 0.18, 0, Math.sin(k * 2.09) * 0.18], [0.06, 0.06, 0.06], null, "star*3", "stars");
  return compile(b);
}
const PEA = { plum: 0x1f5fb0, neck: 0x1a6fd0, beak: 0xd9b38a, white: 0xefeadb, dark: 0x16110d, crest: 0x2fa6c9, leg: 0x8a7658, feather0: 0x1f8f55, feather1: 0x2aa86a, eye: 0x1a5fd0, eyeC: 0xe0a21a };

function posePeacock(a, env, dt) {
  const P = a.pup, rot = P.rot, pos = P.pos, n = a.j, t = a.t, wk = a.wk, sw = Math.sin(a.ph), fan = a.fan;
  P.resetPose();
  rot[n.legL * 3] = sw * 0.7 * wk; rot[n.legR * 3] = -sw * 0.7 * wk; pos[n.body * 3 + 1] += Math.abs(sw) * 0.02 * wk;
  rot[n.body * 3] = -0.15 * fan * 0 - 0.05 * wk;
  // neck: S curve; head bobs forward with every step, dips to peck
  rot[n.neck1 * 3] = -0.25 + a.peck * 0.9 + Math.sin(a.ph * 2) * 0.12 * wk; rot[n.neck2 * 3] = 0.6 - a.peck * 0.5 - fan * 0.15 + Math.sin(a.ph * 2 + 1) * 0.15 * wk; rot[n.head * 3] = -0.3 + a.peck * 0.3;
  rot[n.neck1 * 3 + 1] = a.look * 0.6; rot[n.head * 3 + 1] = a.look * 0.5 + Math.sin(t * 2 + a.t0) * 0.1;
  // the train: closed = trailing behind, open = a vertical fan quivering
  const open = fan, shiver = Math.sin(t * 38) * 0.015 * open * (a.shake ? 1 : 0.3);
  rot[n.tail * 3] = lerp(1.72 + Math.sin(a.ph) * 0.05 * wk, 0.12 + shiver, open); pos[n.tail * 3 + 2] += 0.0;
  for (let k = 0; k < 11; k++) {
    const m = k - 5, spread = lerp(m * 0.03, m * 0.21, open), len = lerp(1.0 - Math.abs(m) * 0.025, 1.0 - Math.abs(m) * 0.02, open);
    const j = n["f" + k]; rot[j * 3 + 2] = spread + Math.sin(t * 30 + k) * 0.012 * open; rot[j * 3] = lerp(Math.abs(m) * 0.02, 0, open); P.scl[j * 3 + 1] = len;
  }
  if (a.stars) rot[n.stars * 3 + 1] = t * 5;
  smoothPose(a, dt, 12);
}
function thinkPeacock(a, env, dt) {
  const def = a.def, car = env.car;
  a.t += dt; a.cool = Math.max(0, a.cool - dt); a.talk -= dt; hopStep(a, dt);
  a.peck = damp(a.peck, a.pecking ? 1 : 0, 8, dt);
  if (a.bump) { updateBump(a, env, dt); if (a.bump) { a.sp = 0; a.wk = 0; a.stars = a.bump.ph === 1; a.fan = damp(a.fan, 0, 8, dt); posePeacock(a, env, dt); applyRoot(a); a.pup.write(); return; } a.state = "strut"; a.st = 2; }
  senseCar(a, env);
  if (a.cool <= 0 && env.hit(a)) { startBump(a, env, env.hx, env.hz, env.hs, { power: 0.9 }); a.stars = false; posePeacock(a, env, dt); applyRoot(a); a.pup.write(); return; }
  const scare = a.threat || (a.dCar < 9 && car.sp > 5), honked = a.honkR > 0; if (honked) a.honkR -= dt;
  switch (a.state) {
    case "strut": {
      a.fan = damp(a.fan, 0, 3, dt); a.st -= dt; a.pecking = false;
      if (scare) { a.state = "flee"; a.st = 2; a.hasTarget = false; env.sound("peacock", a, true); env.sayKey(a, "honk", "shout"); break; }
      if (!a.hasTarget) a.hasTarget = pickTarget(a, env, 2, 9);
      const r = a.hasTarget ? wanderStep(a, env, dt, def.speed, 3) : 1; a.sp = damp(a.sp, r ? 0 : def.speed, 3, dt);
      if (r) { a.hasTarget = false; a.pecking = env.rng.chance(0.5); a.st = 1.5 + env.rng.f() * 3; a.state = "idle"; }
      // show off to a slow car
      if ((a.dCar < 15 && car.sp < 6 && a.displayCool <= 0 && !scare) || honked) { a.state = "display"; a.st = 5 + env.rng.f() * 3; a.displayCool = 20 + env.rng.f() * 15; a.sp = 0; if (honked) { env.sound("peacock", a); env.sayKey(a, "honk", "shout"); } else env.sayKey(a, "wave", "say"); }
      break;
    }
    case "idle": {
      a.sp = damp(a.sp, 0, 6, dt); a.st -= dt; a.fan = damp(a.fan, 0, 3, dt);
      if (scare) { a.state = "flee"; a.st = 2; env.sound("peacock", a, true); break; }
      if ((a.dCar < 15 && car.sp < 6 && a.displayCool <= 0) || honked) { a.state = "display"; a.st = 5 + env.rng.f() * 3; a.displayCool = 20 + env.rng.f() * 15; if (honked) env.sound("peacock", a); }
      else if (a.st <= 0) { a.state = "strut"; a.pecking = false; }
      break;
    }
    case "display": {
      a.fan = damp(a.fan, 1, 3.5, dt); a.sp = 0; a.st -= dt; a.pecking = false; a.shake = Math.sin(a.t * 0.9) > 0.3;
      if (a.dCar < 20) a.yaw = dampAng(a.yaw, yawOf(a.rx, a.rz), 1.6, dt);               // turn the back (the fan) towards the car
      if (a.talk <= 0 && a.dCar < 28) { a.talk = 6; env.sound("peacock", a); }
      if (scare) { a.state = "flee"; a.st = 2; env.sound("peacock", a, true); break; }
      if (a.st <= 0 || a.dCar > 30) { a.state = "strut"; a.hasTarget = false; }
      break;
    }
    case "flee": {
      a.fan = damp(a.fan, 0, 6, dt); a.st -= dt;
      if (!a.hasTarget) { const L = Math.hypot(a.rx, a.rz) || 1; for (let k = 0; k < 8 && !a.hasTarget; k++) { const ang = (Math.random() - 0.5) * 1.6, c = Math.cos(ang), s = Math.sin(ang), dx = (a.rx / L) * c - (a.rz / L) * s, dz = (a.rx / L) * s + (a.rz / L) * c; const x = a.x + dx * 9, z = a.z + dz * 9; if (env.nav.walkable(x, z, 0.5) && env.nav.clearLine(a.x, a.z, x, z, a.y)) { a.tx = x; a.tz = z; a.hasTarget = true; } } }
      const r = a.hasTarget ? wanderStep(a, env, dt, 4.6, 8) : 1; a.sp = damp(a.sp, 4.4, 6, dt); if (a.hop === 0 && a.sp > 2) a.hopV = 2.0;
      if (r || a.st <= 0) { a.state = "idle"; a.st = 2; a.hasTarget = false; a.sp = 0; }
      break;
    }
    default: a.state = "strut";
  }
  a.displayCool -= dt; a.pecking = a.pecking && a.state === "idle";
  groundUpdate(a, env, dt, a.sp > 0.1);
  a.wk = damp(a.wk, clamp(a.sp / 1.1, 0, 1.8), 8, dt); a.ph += a.sp * dt * 5;
  lookAtCar(a, env, dt, 18, 0.9);
}
function renderPeacock(a, env, dt) { if (a.bump) return; posePeacock(a, env, dt); applyRoot(a); a.pup.write(); }

// =====================================================================================================================  spawning
const specs = {};
const spec = (k, f) => specs[k] || (specs[k] = f());

function makeAnimal(env, defKey, x, z, yaw, scale, spec_, pal) {
  const DEF = ANIM_DEFS[defKey], rng = env.rng;
  const pup = env.kit.spawn(spec_, pal);
  const a = makeAgent(env, DEF, pup, x, z, yaw, scale);
  Object.assign(a, { j: spec_.names, sm: new Float32Array(spec_.restRot), t0: rng.f() * 20, lieAmt: 0, lieFlag: false, graze: 0, chew: false, flick: 0, wob: 0, shove: 0, mouth: 0, alert: 0, lookTilt: 0, honkR: 0, bark: 0, sniff: 0, wag: 0, stars: false, runW: 0, leapW: 0, act: 0, actT: 0, fan: 0, peck: 0, displayCool: rng.f() * 8, hopP: 0, hasTarget: false, spd: 0.85 + rng.f() * 0.3 });
  a.think = DEF.think; a.render = DEF.render; if (DEF.phys) a.onHide = bodyOff;
  a.onEvent = animalEvent;
  env.add(a); return a;
}
// world events: honk (scare / bark), lightning (dogs bark), zone discovered + dawn (everybody celebrates in their own way)
function animalEvent(a, env, name) {
  const k = a.kind;
  if (name === "honk") { if (a.dCar < 30) a.honkR = 1.2; return; }
  if (a.bump) return;
  if (name === "wave") { if (a.dCar < 20) { if (k === "dog") { a.wag = 1; a.bark = 1; a.followCool = 0; if (a.state === "rest") { a.state = "alert"; a.st = 0.8; } env.sound("dog", a); env.sayKey(a, "wave", "say"); } else if (k === "cow") { a.flick = 1; a.mouth = 1; env.sound("cow", a); } else if (k === "goat") { a.flick = 1; env.sound("goat", a); } } return; }
  if (name === "lightning") { if (k === "dog" && a.dCar < 50 && env.rng.chance(0.5)) { a.state = "bark"; a.st = 2.5; a.barkT = 0; } else if (k === "goat" && a.dCar < 40) a.flick = 1; return; }
  const ar = env.arena;
  if (name === "showStart") { if (ar && Math.hypot(a.x - ar.x, a.z - ar.z) < 200) { if (k === "peacock") { if (a.state !== "flee") { a.state = "display"; a.st = 8; a.displayCool = 16; } env.sound("peacock", a); } else if (k === "dog") { a.bark = 1; env.sound("dog", a); if (a.state === "rest") { a.state = "alert"; a.st = 1; } } else if (k === "monkey") { a.act = 4; a.actT = 4; env.sound("monkey", a); } } return; }
  if (name === "burst") { if (ar && a.dCar < 90 && env.rng.chance(0.07)) { if (k === "dog") { a.bark = 1; a.hopV = 1.6; env.sound("dog", a); } else if (k === "goat") { a.hopV = 3; env.sound("goat", a); } else if (k === "monkey") { a.act = 4; a.actT = 2; env.sound("monkey", a); } else if (k === "cow") { a.flick = 1; env.sound("cow", a); } else if (k === "peacock") env.sound("peacock", a); } return; }
  if (name !== "zone" && name !== "cleared") return;
  const far = name === "cleared" ? 90 : 36; if (a.dCar > far) return;
  if (k === "dog") { a.bark = 1; a.wag = 1; a.hopV = 2.4; env.sound("dog", a); if (a.state === "rest") { a.state = "alert"; a.st = 1; } }
  else if (k === "monkey") { a.act = 4; a.actT = 3; env.sound("monkey", a); }
  else if (k === "peacock") { if (a.state !== "flee") { a.state = "display"; a.st = 7; a.displayCool = 14; } env.sound("peacock", a); }
  else if (k === "goat") { a.hopV = 3.2; a.flick = 1; env.sound("goat", a); }
  else if (k === "cow") { a.flick = 1; a.mouth = 1; env.sound("cow", a); }
}
const ANIM_DEFS = {
  cow: { kind: "cow", generic: false, lines: ANIMAL_LINES.cow, speed: 0.55, headY: 1.6, radius: 0.8, pivot: 0.6, think: thinkCow, render: renderCow, phys: "cow", maxSp: 5.5, canRest: true, start: "stand" },
  dog: { kind: "dog", generic: false, lines: ANIMAL_LINES.dog, speed: 1.1, headY: 0.7, radius: 0.35, pivot: 0.35, lie: 0.16, quad: true, hurt: "yelp", think: thinkDog, render: renderDog, start: "rest" },
  goat: { kind: "goat", generic: false, lines: ANIMAL_LINES.goat, speed: 0.8, headY: 1.0, radius: 0.36, pivot: 0.4, lie: 0.2, quad: true, hurt: "goat", think: thinkGoat, render: renderGoat, start: "graze" },
  monkey: { kind: "monkey", generic: false, lines: ANIMAL_LINES.monkey, speed: 0, headY: 0.85, radius: 0.3, think: thinkMonkey, render: renderMonkey, start: "sit" },
  peacock: { kind: "peacock", generic: false, lines: ANIMAL_LINES.peacock, speed: 0.55, headY: 1.1, radius: 0.4, pivot: 0.45, lie: 0.2, quad: true, hurt: "peacock", think: thinkPeacock, render: renderPeacock, start: "strut" },
};

export function spawnAnimals(env) {
  const { nav, rng, kit } = env, q = env.pop, out = [];
  const N = (n) => Math.max(1, Math.round(n * q));
  const used = env.used || (env.used = []);
  const free = (x, z, r) => { for (const u of used) if ((u.x - x) ** 2 + (u.z - z) ** 2 < r * r) return false; return true; };
  const claim = (x, z) => used.push({ x, z });
  env.perchBusy = new Map();
  const yawRand = () => rng.f() * TAU;

  // ---- cows: around the roads, plaza and meadows; some resting, one right at the roadside
  const cowSpec = spec("cow0", () => buildCow({ garland: true })), cowSpec2 = spec("cow1", () => buildCow({ garland: true, decor: true })), cowSpec3 = spec("cow2", () => buildCow({}));
  let nCows = N(6);
  const cowAnchors = [nav.zone(/elephant|avenue/i), nav.zone(/ghat/i), nav.zone(/torana/i), nav.zone(/banyan/i), nav.zone(/lotus|pavilion/i), nav.zone(/bamboo/i), nav.zone(/stepwell/i)].filter(Boolean);
  for (let i = 0; i < nCows; i++) {
    const anc = cowAnchors.length ? cowAnchors[i % cowAnchors.length] : null;
    const sp = nav.spot({ cx: anc ? anc.x : undefined, cz: anc ? anc.z : undefined, minR: anc ? (anc.radius || 6) + 3 : 0, maxR: 26, roadMin: i === 0 ? 0.8 : 2.0, roadMax: i === 0 ? 3.0 : 14, pad: 1.8, tries: 200, avoid: used, avoidR: 14, ok: (x, z) => nav.freeOf(x, z, 1.4) });
    if (!sp) continue;
    const palc = COWS[i % COWS.length], spc = i % 3 === 0 ? cowSpec2 : i % 3 === 1 ? cowSpec : cowSpec3;
    const a = makeAnimal(env, "cow", sp.x, sp.z, yawRand(), 1.0 + rng.range(-0.04, 0.08), spc, Object.assign({ muzzle: 0xc9a28a, hoof: 0x2a2420, dark: 0x1a1410, horn: 0xe9dfc2, garland: 0xff9a1a, decor: 0xc2271a, decor2: 0xffd54a }, palc));
    a.state = i % 2 === 0 ? "rest" : "stand"; a.st = 5 + rng.f() * 20; a.lieAmt = a.state === "rest" ? 1 : 0; a.canRest = true; a.x0 = sp.x; a.z0 = sp.z; claim(sp.x, sp.z);
    makeCowBody(env, a); out.push(a);
  }
  // ---- dogs
  const dogSpec = spec("dog", buildDog);
  const dogAnch = [nav.zone(/bridge|plaza/i), nav.zone(/ghat/i), nav.zone(/gopuram|gate/i), nav.zone(/cave/i), nav.zone(/mandapa/i), nav.zone(/colonnade/i)].filter(Boolean);
  const stall = env.props.find((p) => p.steam);
  for (let i = 0; i < N(5); i++) {
    let cx, cz, minR = 3, maxR = 14;
    if (i === 0 && stall) { cx = stall.x; cz = stall.z; minR = 2.5; maxR = 5; } else { const anc = dogAnch.length ? dogAnch[i % dogAnch.length] : null; if (anc) { cx = anc.x; cz = anc.z; minR = (anc.radius || 6) + 2; maxR = 22; } }
    const sp = nav.spot({ cx, cz, minR, maxR, pad: 0.8, tries: 100, avoid: used, avoidR: 7 }); if (!sp) continue;
    const a = makeAnimal(env, "dog", sp.x, sp.z, yawRand(), 1.2 + rng.range(-0.1, 0.15), dogSpec, Object.assign({ dark: 0x14100d, eyeW: 0xe8e2d0, collar: i % 2 ? 0xc2271a : 0x2c5be0 }, DOGS[i % DOGS.length]));
    a.state = i === 0 ? "rest" : rng.chance(0.55) ? "rest" : "wander"; a.st = 6 + rng.f() * 20; a.lieAmt = a.state === "rest" ? 1 : 0; claim(sp.x, sp.z); out.push(a);
  }
  // ---- goats: a small herd with a shared centre
  const goatSpec = spec("goat", buildGoat);
  const gz = nav.zone(/bamboo|torana/i) || nav.zone(/banyan/i);
  const gc = nav.spot({ cx: gz ? gz.x : 0, cz: gz ? gz.z : 20, minR: (gz ? gz.radius : 6) + 3, maxR: 20, pad: 3, tries: 160, avoid: used, avoidR: 14, roadMin: 2 });
  if (gc) {
    const herd = { x: gc.x, z: gc.z }, ng = N(5);
    for (let i = 0; i < ng; i++) {
      const sp = nav.spot({ cx: gc.x, cz: gc.z, minR: 0.8, maxR: 4.5, pad: 0.6, tries: 40 }); if (!sp) continue;
      const a = makeAnimal(env, "goat", sp.x, sp.z, yawRand(), 1.15 + rng.range(-0.12, 0.12), goatSpec, Object.assign({ dark: 0x14100d }, GOATS[i % GOATS.length]));
      a.herd = herd; a.state = rng.chance(0.6) ? "graze" : "wander"; a.st = 3 + rng.f() * 8; a.x0 = gc.x; a.z0 = gc.z; out.push(a);
    }
    claim(gc.x, gc.z);
  }
  // ---- monkeys on wall tops: troops near the densest clusters of perches
  const monSpec = spec("monkey", buildMonkey);
  if (nav.perches.length >= 4) {
    const cand = nav.perches.map((p, i) => ({ p, i })).filter((c) => c.p.h > 1.2 && c.p.h < 9 && Math.hypot(c.p.x - env.spawn.x, c.p.z - env.spawn.z) > 25 && !onStage(env, c.p.x, c.p.z));
    const tmp = [];
    const dens = cand.map((c) => { nav.perchNear(c.p.x, c.p.z, 9, tmp, 0.8, 12); return tmp.length; });
    const order = cand.map((c, k) => k).sort((a, b) => dens[b] - dens[a]);
    const nm = N(10), troops = []; let placed = 0;
    for (const k of order) {
      if (placed >= nm) break;
      const c = cand[k]; if (troops.some((t) => Math.hypot(t.x - c.p.x, t.z - c.p.z) < 26) && troops.length < 4) continue;
      if (!troops.some((t) => t === c.p)) troops.push(c.p);
      nav.perchNear(c.p.x, c.p.z, 7, tmp, 0.8, 12);
      const pick = tmp.slice(); rng.shuffle(pick);
      for (const pi of pick) {
        if (placed >= nm || env.perchBusy.has(pi)) continue;
        const p = nav.perches[pi]; if (onStage(env, p.x, p.z)) continue;
        const lang = (troops.length + placed) % 3 !== 0;
        const a = makeAnimal(env, "monkey", p.x, p.z, yawRand(), lang ? 1.25 : 1.1, monSpec, lang ? LANGUR : MACAQUE);
        a.y = p.y; a.gy = p.y; a.px = p.x; a.py = p.y; a.pz = p.z; a.perch = pi; env.perchBusy.set(pi, a); a.state = "sit"; a.st = 1 + rng.f() * 6; a.actT = rng.f() * 3; a.x0 = p.x; a.z0 = p.z; out.push(a); placed++;
        if (placed % 3 === 0) break;
      }
    }
  }
  // ---- peacocks
  const peaSpec = spec("peacock", buildPeacock);
  const pAnch = [nav.zone(/torana/i), nav.zone(/hill/i), nav.zone(/lotus|pavilion/i), nav.zone(/mandapa/i), nav.zone(/banyan/i)].filter(Boolean);
  for (let i = 0; i < N(4); i++) {
    const anc = pAnch.length ? pAnch[i % pAnch.length] : null;
    const sp = nav.spot({ cx: anc ? anc.x : undefined, cz: anc ? anc.z : undefined, minR: anc ? (anc.radius || 6) + 2 : 0, maxR: 22, pad: 1.2, tries: 120, avoid: used, avoidR: 9, roadMin: 1.5 }); if (!sp) continue;
    const a = makeAnimal(env, "peacock", sp.x, sp.z, yawRand(), 1.1 + rng.range(-0.05, 0.1), peaSpec, PEA);
    a.state = "strut"; a.st = 2 + rng.f() * 5; a.x0 = sp.x; a.z0 = sp.z; claim(sp.x, sp.z); out.push(a);
  }
  return out;
}

// physical animals get shoved: the physics `impact` event names the animal's kind; wake the nearest one
export function wireAnimalEvents(env) {
  return env.ctx.events.on("impact", (d) => {
    if (!d || d.other !== "vehicle" || (d.kind !== "cow" && d.kind !== "elephant" && d.kind !== "ox")) return;
    let best = null, bd = 16;
    for (const a of env.agents) { if (!a.body || !a.awake || a.def.phys !== d.kind) continue; const dd = (a.x - d.x) ** 2 + (a.z - d.z) ** 2; if (dd < bd) { bd = dd; best = a; } }
    if (best) { best.shove = 1.5; best.shoveNew = true; }
  });
}
export { bodyOff, bodySync, bodyDrive, makeCowBody, smoothPose, hopStep, poseCow as poseCowExport };

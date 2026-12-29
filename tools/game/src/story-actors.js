// Story mode (owner: story agent): the story's own people, as puppets of a private life-kit (seven rigs, about a dozen draw calls).
// They have no colliders, turn to whoever comes close, gesture while their lines are on screen and can walk a short way.
import { createKit } from "./life-kit.js";
import { buildHuman, humanPalette, poseHuman, HJ } from "./life-human.js";
import { makeRng, clamp, angDiff, dampAng, yawOf, TAU } from "./life-util.js";

const hide = 95;                                                        // metres from the camera: not drawn

// Baba Sahaj's holy-man look is made of parts that can come off: tied-on beard, piled wig, smeared ash
function sahajExtra({ M, head }) {
  M(head, "cone", [0, 0.0, -0.075], [0.23, 0.36, 0.17], [Math.PI, 0, 0], "beard", "disguise");
  M(head, "sph", [0, 0.105, -0.12], [0.19, 0.085, 0.1], null, "beard", "disguise");
  M(head, "sph", [0, 0.24, 0.03], [0.36, 0.27, 0.36], null, "wig", "disguise");
  M(head, "pill", [0, 0.46, 0.03], [0.2, 0.34, 0.2], null, "wig", "disguise");
  M(head, "tor", [0, 0.36, 0.03], [0.22, 0.05, 0.22], null, "flower", "disguise");
  for (let k = 0; k < 3; k++) M(head, "box", [0, 0.235 + k * 0.022, -0.148], [0.11, 0.012, 0.012], [0.45, 0, 0], "white", "disguise");
}
// the Tenant of the banyan: pale, long haired, lit from inside, a torn shroud trailing off him
function spiritExtra({ M, E, head, torso, hips }) {
  for (const sx of [-1, 1]) E(head, "sph", [sx * 0.07, 0.2, -0.165], [0.05, 0.035, 0.02], null, "glow*3");
  E(head, "tor", [0, 0.36, 0], [0.42, 0.04, 0.42], null, "glow*2.2");
  E(torso, "sph", [0, 0.28, -0.16], [0.09, 0.09, 0.05], null, "glow*2");
  for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU; M(hips, "cone", [Math.cos(a) * 0.2, -0.62, Math.sin(a) * 0.17], [0.17, 0.5, 0.12], [Math.PI, a, 0], "bottom*0.8"); E(hips, "sph", [Math.cos(a) * 0.23, -0.86, Math.sin(a) * 0.2], [0.04, 0.04, 0.04], null, "glow*2.5"); }
}

const CAST = {
  meenu: { rig: { outfit: "kurta", hair: "bun", bindi: true }, pal: { cloth: 0x00b4c0, bottom: 0xffc400 }, scale: 0.76, kid: true, yaw: 0 },
  keeper: { rig: { outfit: "sari", hair: "bun", bindi: true, bangles: true }, pal: { cloth: 0xf1ecdc, grey: true }, over: { top: 0x7a2a3a, sleeve: 0x7a2a3a, trim: 0xd8a63a }, scale: 0.96, yaw: -1.6 },
  velu: { rig: { outfit: "lungi", hold: "kettle", stache: true, towel: true, belly: true }, pal: { cloth: 0xe9e2cc, bottom: 0x2c5be0 }, scale: 1.02, yaw: 1.6 },
  ponni: { rig: { outfit: "sari", hair: "bun", flowerHair: true, hold: "plate", bindi: true }, pal: { cloth: 0x00875a, grey: true }, over: { top: 0xc2271a, sleeve: 0xc2271a }, scale: 0.92, yaw: 2.4 },
  gopal: { rig: { outfit: "dhoti", hat: "turban", stache: true, hold: "staff" }, pal: { cloth: 0x6b7a4a }, over: { turban: 0xc2271a }, scale: 1.08, yaw: Math.PI },
  vetala: { rig: { outfit: "robe", hair: "long", extra: spiritExtra }, pal: { skin: 0x9fd8d0, cloth: 0x6fb8c8, bottom: 0x4f8fa8 }, over: { hair: 0xdff6f2, glow: 0x8ffff0, eyeW: 0x8ffff0, dark: 0x0b3a3a }, scale: 0.95, yaw: -2.3, hang: true },
  sahaj: { rig: { outfit: "robe", hold: "staff", hair: "short", extra: sahajExtra }, pal: { cloth: 0xd9681f, bottom: 0xd9681f }, over: { beard: 0xd8d2c4, wig: 0x3a2a1c, hair: 0x16110d }, scale: 1.04, yaw: 0 },
};

export function createActors(ctx) {
  const kit = createKit(ctx), rng = makeRng(4242), H = ctx.world.heightAt, actors = {};
  for (const [id, d] of Object.entries(CAST)) {
    const spec = buildHuman(d.rig), pup = kit.spawn(spec, Object.assign(humanPalette(rng, Object.assign({ outfit: d.rig.outfit }, d.pal)), d.over));
    pup.root.s = d.scale;
    const a = {
      id, def: { stride: 1 }, pup, x: 0, y: 0, z: 0, yaw: d.yaw, homeYaw: d.yaw, on: false, talking: 0, hang: !!d.hang, scale: d.scale,
      t: 0, t0: rng.range(0, 6), hold: d.rig.hold || "none", wk: 0, ph: 0, kid: !!d.kid, seated: false, bike: false, crouch: 0, coverAmt: 0,
      waving: 0, state: "idle", st: 0, bump: null, look: 0, lookP: 0, stars: false, work: 1, umbAmt: 0, sm: new Float32Array(spec.restRot), moving: 0, vx: 0, vz: 0,
    };
    actors[id] = a;
  }
  kit.finalize();
  for (const a of Object.values(actors)) a.pup.hide();

  const api = {
    kit, actors,
    get: (id) => actors[id],
    /** p = {x,z,y?} or null to take the actor off stage */
    place(id, p) {
      const a = actors[id]; if (!a) return;
      if (!p) { a.on = false; a.pup.hide(); return; }
      if (a.on && a.x === p.x && a.z === p.z) return;                 // already there: keep facing whoever it was facing
      a.on = true; a.x = p.x; a.z = p.z; a.y = p.y !== undefined ? p.y : H(p.x, p.z); a.yaw = a.homeYaw;
    },
    // moving under the story's control: `speed` drives the gait
    drive(id, x, z, yaw, speed) { const a = actors[id]; a.on = true; a.x = x; a.z = z; a.y = H(x, z); a.yaw = yaw; a.moving = speed; },
    disguise(on) { actors.sahaj.pup.setTag("disguise", on); },
    update(dt, t) {
      const f = ctx.focus && ctx.focus.position, cam = ctx.camera.position;
      kit.setLook(ctx.clock ? ctx.clock.daylight : 0);
      for (const id in actors) {
        const a = actors[id];
        if (!a.on) continue;
        if (Math.hypot(a.x - cam.x, a.z - cam.z) > hide) { a.pup.hide(); a.moving = 0; continue; }
        const speed = a.moving; a.moving = 0;
        a.t = t; a.wk = speed > 0.05 ? Math.min(1, speed / 1.6) : 0; a.ph += dt * speed * 4.2;
        let look = 0;
        if (f && speed < 0.05) {
          const dx = f.x - a.x, dz = f.z - a.z, d = Math.hypot(dx, dz);
          if (d < 7 && d > 0.2) {
            const to = yawOf(dx, dz);
            if (!a.hang) a.yaw = dampAng(a.yaw, to, a.talking > 0 ? 6 : 2.2, dt);
            look = clamp(angDiff(to, a.yaw), -1, 1);
          } else if (!a.hang) a.yaw = dampAng(a.yaw, a.homeYaw, 1.2, dt);
        }
        a.look += (look - a.look) * Math.min(1, dt * 4);
        poseHuman(a, null, dt);
        const P = a.pup, rot = P.rot, R = P.root;
        if (a.talking > 0) {                                  // a nod and a hand that explains
          a.talking -= dt;
          rot[HJ.head * 3] += Math.sin(t * 8.5) * 0.07; rot[HJ.head * 3 + 2] += Math.sin(t * 3.1) * 0.05;
          if (a.hold === "none") { rot[HJ.shR * 3] += 0.55 + Math.sin(t * 3.7) * 0.18; rot[HJ.elR * 3] += 0.75 + Math.sin(t * 5.3) * 0.28; rot[HJ.shL * 3] += 0.15 + Math.sin(t * 2.9) * 0.1; }
        }
        R.x = a.x; R.z = a.z; R.yaw = a.yaw; R.roll = 0;
        if (a.hang) {                                          // upside down under a branch, swaying
          R.roll = Math.PI + Math.sin(t * 0.9) * 0.09; R.y = a.y + 3.15 + Math.sin(t * 1.3) * 0.05;
          rot[HJ.shL * 3 + 2] = -2.9 + Math.sin(t * 1.1) * 0.1; rot[HJ.shR * 3 + 2] = 2.9 - Math.sin(t * 1.4) * 0.1;
        } else R.y = a.y;
        P.write();
      }
      kit.flush();
    },
    dispose() { kit.dispose(); },
  };
  return api;
}

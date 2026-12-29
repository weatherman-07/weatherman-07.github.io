// Cameo: Chanakya, strategist of the Arthashastra. Shaved head with a long tied shikha, ochre dhoti, maroon upper cloth, sacred
// thread, palm-leaf manuscript and bamboo staff. Near the player three slow gated rings show "defence in depth".
import * as THREE from "three";
import { damp, TAU } from "./life-util.js";

const ARM = 0.35, FOREARM = 1.35, TUCK = 0.12;          // left arm cradling the manuscript (shoulder, elbow, inward tilt)
const RINGS = [[0.72, 0.5], [1.02, -0.36], [1.32, 0.24]];  // radius, turn speed (rad/s)

const opts = {
  outfit: "dhoti", hold: "staff", hair: "none", bare: true,
  extra({ b, M, torso, head, handL }) {
    // shaved scalp, sharp brows, a knowing half smile, upright forehead mark
    M(head, "sph", [0, 0.232, 0.026], [0.325, 0.225, 0.325], null, "stubble");
    for (const sx of [-1, 1]) M(head, "box", [sx * 0.07, 0.248, -0.142], [0.072, 0.017, 0.022], [0, 0, sx * 0.24], "hair");
    M(head, "box", [0.012, 0.086, -0.14], [0.07, 0.013, 0.018], [0, 0, 0.16], "skin*0.55");
    M(head, "box", [0, 0.272, -0.134], [0.018, 0.085, 0.016], [0.6, 0, 0], "red");
    for (const sx of [-1, 1]) M(head, "box", [sx * 0.026, 0.268, -0.131], [0.013, 0.076, 0.014], [0.6, 0, 0], "thread");
    // shikha: knot on the crown, long tail down the back
    const sk = b.J("shikha", head, [0, 0.33, 0.085]);
    M(sk, "sph", [0, 0.022, 0], [0.125, 0.12, 0.125], null, "hair");
    M(sk, "tor", [0, 0.0, 0.048], [0.098, 0.075, 0.098], [-1.05, 0, 0], "red");
    M(sk, "pill", [0, -0.035, 0.08], [0.078, 0.17, 0.072], [-1.05, 0, 0], "hair");
    M(sk, "pill", [0, -0.2, 0.108], [0.068, 0.27, 0.058], [-0.12, 0, 0], "hair");
    // upper cloth over the left shoulder, right side of the chest left bare for the sacred thread
    M(torso, "box", [-0.115, 0.27, -0.128], [0.125, 0.5, 0.036], null, "trim");
    M(torso, "pill", [-0.125, 0.515, 0], [0.13, 0.31, 0.12], [Math.PI / 2, 0, 0], "trim");
    M(torso, "box", [-0.115, 0.14, 0.148], [0.14, 0.76, 0.036], [-0.05, 0, 0], "trim");
    M(torso, "box", [-0.115, -0.2, 0.166], [0.146, 0.042, 0.042], [-0.05, 0, 0], "gold");
    M(torso, "tor", [0, 0.07, 0], [0.42, 0.075, 0.31], null, "trim");
    M(torso, "tor", [0, 0.27, 0], [0.464, 0.029, 0.282], [0, 0, -0.6], "thread");
    M(torso, "box", [0.012, -0.22, -0.17], [0.085, 0.4, 0.028], [0.16, 0, 0], "bottom*0.86");   // front pleat
    // palm-leaf manuscript on the left hand (the joint counters the arm angles so it rides level)
    const po = b.J("pothi", handL, [0, 0, 0], [-(ARM + FOREARM), 0, -TUCK]);
    for (const y of [0.012, 0.106]) M(po, "box", [0.03, y, -0.02], [0.4, 0.03, 0.16], null, "board");
    M(po, "box", [0.03, 0.059, -0.02], [0.375, 0.066, 0.138], null, "leaf");
    M(po, "box", [0.03, 0.059, -0.02], [0.38, 0.011, 0.143], null, "leaf*0.62");
    for (const x of [-0.07, 0.13]) M(po, "box", [x, 0.059, -0.02], [0.024, 0.132, 0.17], null, "red");
    // cloth tie on the staff
    M("staff", "tor", [0, 0.74, 0], [0.085, 0.085, 0.085], null, "trim");
  },
};

// left arm keeps the manuscript close while calm (reactions keep their own arms); the shikha swings with the gait
function pose(a, rot, dt) {
  const n = a.pup.spec.names, st = a.state;
  a.cradle = damp(a.cradle === undefined ? 1 : a.cradle, st === "walk" || st === "idle" || st === "watch" || st === "dodge" || st === "chat" ? 1 : 0, 9, dt);
  const w = a.cradle, s = n.shL * 3, e = n.elL * 3;
  rot[s] += (ARM - rot[s]) * w; rot[s + 2] += (TUCK - rot[s + 2]) * w; rot[e] += (FOREARM - rot[e]) * w;
  rot[n.shikha * 3 + 2] = Math.sin(a.ph) * 0.11 * a.wk + Math.sin(a.t * 1.6) * 0.035;
}

// three broken rings on the ground, one gate each, turning against one another: rotate the guards
function create(env, a) {
  const group = new THREE.Group(), geos = [];
  const mat = new THREE.MeshBasicMaterial({ color: 0xffb648, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  const rings = RINGS.map(([r], i) => {
    const g = new THREE.RingGeometry(r - 0.028, r, 32, 1, 0, TAU - 0.85).rotateX(-Math.PI / 2);
    geos.push(g);
    const m = new THREE.Mesh(g, mat); m.rotation.y = i * 2.1; group.add(m); return m;
  });
  group.name = "cameo-chanakya-rings"; group.visible = false; env.group.add(group);
  let k = 0;
  return {
    update(dt) {
      if (!a.awake || a.lod !== 0) { group.visible = false; k = 0; return; }
      k = damp(k, a.dCar < 14 && !a.bump ? 1 : 0, 4, dt);
      group.visible = k > 0.02;
      if (!group.visible) return;
      mat.opacity = 0.42 * k;
      group.position.set(a.x, a.y + 0.05, a.z);
      if (!env.ctx.calm) for (let i = 0; i < rings.length; i++) rings[i].rotation.y += RINGS[i][1] * dt;
    },
    dispose() { env.group.remove(group); for (const g of geos) g.dispose(); mat.dispose(); },
  };
}

export default [
  {
    id: "cameo_chanakya",
    def: {
      kind: "cameo_chanakya",
      opts,
      palette: {
        skin: 0x9b6a45, top: 0x9b6a45, sleeve: 0x9b6a45, arm: 0x9b6a45, legs: 0x9b6a45, foot: 0x5a3218, hair: 0x1a120d, stubble: 0x74503a,
        bottom: 0xdc9f34, trim: 0x86202f, thread: 0xf6efd8, gold: 0xe8b840, leaf: 0xe6cc8a, board: 0x5e2d14, wood: 0x97782f,
      },
      speed: 0.85, headY: 1.78, radius: 0.4, pauses: true, scale: 1, stride: 0.9,
      pose,
      lines: {
        wave: ["Rotate your keys before dawn.", "Never one wall. Build seven.", "Ah, a visitor. Trust, but verify."],
        joke: [
          "Never one wall. Build seven.", "Rotate your keys before dawn.", "Trust nobody. Not even the chai.", "Change the guards. And the keys.",
          "An old key is a gift to a thief.", "One servant, one key. No more.", "Who watches your watchman?", "Test your backup before the siege.",
          "Keep logs. Then actually read them.", "The weakest gate gets the guests.",
        ],
        hit: ["My manuscript! No backup!", "Noted: rickshaws are a threat.", "An ambush! Well played."],
        dodge: ["I foresaw that.", "Flanked!", "Always keep an exit."],
        honk: ["A loud attacker is a careless one.", "Noise is not strategy.", "That alarm needs tuning."],
        cheer: ["As I planned.", "Excellent. Now secure it.", "Victory! Change the passwords."],
        dust: ["A setback, not a defeat.", "I was testing the ground.", "New chapter: beware of carts."],
        smash: ["Always keep a spare pot.", "A breach! Record it."],
        duck: ["Even kings take cover.", "Prudence, not fear!"],
        cleared: ["Storm over. Now review the logs.", "Dawn. Change of guard!", "Calm days are for patching."],
      },
    },
    create,
  },
];

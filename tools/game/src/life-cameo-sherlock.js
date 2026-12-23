// Cameo: Sherlock Holmes, from Conan Doyle's stories and Sidney Paget's illustrations (public domain), in toy form:
// ear-flapped travelling cap, grey caped coat, hawk nose, straight pipe, magnifying glass. When the rickshaw idles nearby he
// stops, stoops over the ground with the glass and a few glowing footprints turn up; a bump, a scare or sleep cancels it.
import { rig, compile } from "./life-kit.js";
import { HJ } from "./life-human.js";
import { damp, TAU } from "./life-util.js";

const BRASS = 0xd9a02a, LOOK_TIME = 3.8, PRINTS = 4;

function extra({ b, M, G, E, hips, torso, head, handR }) {
  // travelling cap: dome, band, a peak front and back, ear flaps tied up on top
  M(head, "hemi", [0, 0.32, 0.012], [0.362, 0.14, 0.362], null, "cap");
  M(head, "tor", [0, 0.26, 0.012], [0.368, 0.03, 0.368], null, "capDark");
  M(head, "sph", [0, 0.255, -0.18], [0.2, 0.032, 0.13], [-0.22, 0, 0], "capDark");
  M(head, "sph", [0, 0.245, 0.2], [0.2, 0.032, 0.13], [0.3, 0, 0], "capDark");
  for (const sx of [-1, 1]) M(head, "box", [sx * 0.138, 0.336, 0.012], [0.022, 0.1, 0.12], [0, 0, sx * 0.8], "capDark");
  M(head, "sph", [0, 0.4, 0.012], [0.08, 0.036, 0.05], null, "capDark");
  // lean face: hawk nose, keen brows, square chin
  M(head, "cone", [0, 0.152, -0.186], [0.048, 0.095, 0.056], [-2.0, 0, 0], "skin*0.92");
  for (const sx of [-1, 1]) M(head, "box", [sx * 0.07, 0.236, -0.152], [0.072, 0.017, 0.022], [0, 0, sx * 0.2], "hair");
  M(head, "box", [0, 0.05, -0.112], [0.095, 0.065, 0.075], null, "skin*0.97");
  // straight pipe from the corner of the mouth
  M(head, "cyl", [0.047, 0.098, -0.215], [0.018, 0.13, 0.018], [-1.75, -0.35, 0], "wood*0.6");
  M(head, "cyl", [0.072, 0.104, -0.285], [0.048, 0.064, 0.048], null, "wood");
  E(head, "sph", [0.072, 0.137, -0.285], [0.032, 0.016, 0.032], null, "ember*2");
  b.J("pipeTip", head, [0.072, 0.15, -0.285]);
  // caped coat: long skirt, shoulder cape with a darker hem, collar, two buttons
  M(hips, "frus", [0, -0.17, 0], [0.47, 0.44, 0.35], null, "top");
  M(torso, "frus", [0, 0.42, 0.004], [0.66, 0.3, 0.42], null, "cape");
  M(torso, "tor", [0, 0.275, 0.004], [0.665, 0.04, 0.425], null, "capeDark");
  M(torso, "tor", [0, 0.575, -0.008], [0.23, 0.06, 0.21], null, "capeDark");
  for (const y of [0.45, 0.34]) G(torso, "sph", [0, y, y > 0.4 ? -0.17 : -0.2], [0.042, 0.042, 0.03], null, BRASS);
  // magnifying glass: handle points down from the hanging hand (pose() levels it when he holds it up)
  const lens = b.J("lens", handR, [0, -0.025, 0], [Math.PI, 0, 0]);
  M(lens, "cyl", [0, 0.06, 0], [0.034, 0.12, 0.034], null, "wood*0.6");
  G(lens, "tor", [0, 0.2, 0], [0.19, 0.05, 0.19], [Math.PI / 2, 0, 0], BRASS);
  M(lens, "cyl", [0, 0.2, 0], [0.145, 0.012, 0.145], [Math.PI / 2, 0, 0], "glass");
}

// arm that carries the glass + the stooped inspecting pose, both blended so nothing pops
function pose(a, rot, dt) {
  const calm = !a.bump && (a.state === "walk" || a.state === "idle") && !(a.waving > 0.05);
  const looking = calm && a.state === "idle" && a.insT > 0;
  if (a.bump) a.carryW = a.insW = 0;
  const c = a.carryW = damp(a.carryW || 0, calm ? 1 : 0, 10, dt), w = a.insW = damp(a.insW || 0, looking ? 1 : 0, 7, dt);
  if (c < 0.001) return;
  const sweep = Math.sin(a.t * 2.2);
  const mix = (j, k, v, f) => { rot[j * 3 + k] += (v - rot[j * 3 + k]) * f; };
  mix(HJ.shR, 0, 0.25, c); mix(HJ.shR, 2, 0.12, c); mix(HJ.elR, 0, 1.0, c);
  if (w > 0.001) {
    mix(HJ.torso, 0, -0.58, w); mix(HJ.torso, 1, sweep * 0.12, w); mix(HJ.head, 0, -0.34, w); mix(HJ.head, 1, sweep * 0.16, w);
    mix(HJ.shR, 0, 1.12, w); mix(HJ.shR, 2, 0.04 + sweep * 0.14, w); mix(HJ.elR, 0, 0.32, w);
    mix(HJ.shL, 0, -0.5, w); mix(HJ.elL, 0, 1.3, w);                    // free hand tucked behind the back
    mix(HJ.hipL, 0, 0.38, w); mix(HJ.hipR, 0, -0.22, w);
    a.pup.pos[HJ.hips * 3 + 1] -= 0.075 * w;
  }
  // keep the glass upright when carried, tipped flat over the ground when inspecting
  const l = a.pup.spec.names.lens * 3, rest = rot[l];
  let to = -1.2 * w - (rot[HJ.torso * 3] + rot[HJ.shR * 3] + rot[HJ.elR * 3]);
  while (to < rest - Math.PI) to += TAU;
  rot[l] = rest + (to - rest) * c;
}

// a short trail of footprints ahead of him; each print is its own joint so it can sit on the ground
function printSpec() {
  const b = rig();
  for (let i = 0; i < PRINTS; i++) {
    const j = b.J("p" + i, 0, [i % 2 ? 0.1 : -0.1, 0.02, -(0.95 + i * 0.3)]);
    b.P(j, "sph", "e", [0, 0, -0.04], [0.095, 0.012, 0.14], null, "print", "p" + i);
    b.P(j, "sph", "e", [0, 0, 0.07], [0.075, 0.012, 0.065], null, "print", "p" + i);
  }
  return compile(b);
}

function create(env, a) {
  const marks = env.kit.spawn(printSpec(), { print: 0xffc25a });
  const tip = { x: 0, y: 0, z: 0 };
  let shown = 0, cool = 3, puff = 1.5;
  const clear = () => {
    for (let i = 0; i < PRINTS; i++) marks.setTag("p" + i, false);
    if (shown) marks.hide();
    shown = 0;
  };
  const stop = () => { a.insT = 0; cool = 11 + Math.random() * 8; clear(); };
  const place = () => {
    const r = marks.root, c = Math.cos(a.yaw), s = Math.sin(a.yaw), names = marks.spec.names;
    r.x = a.x; r.y = a.y; r.z = a.z; r.yaw = a.yaw;
    for (let i = 0; i < PRINTS; i++) {
      const k = names["p" + i] * 3, lx = marks.pos[k], lz = marks.pos[k + 2];
      marks.pos[k + 1] = env.nav.ground(a.x + lx * c + lz * s, a.z - lx * s + lz * c, a.y) - a.y + 0.025;
    }
  };
  clear();
  return {
    update(dt) {
      if (!a.awake || a.lod !== 0) { if (a.insT > 0 || shown) stop(); return; }
      cool -= dt; puff -= dt;
      if (a.insT > 0) {
        if (a.bump || a.state !== "idle") { stop(); return; }           // bumped, startled, waving... drop the clue hunt
        a.insT -= dt;
        if (a.insT <= 0) { stop(); a.state = "walk"; a.st = 5 + Math.random() * 6; return; }
        const n = Math.min(PRINTS, Math.max(0, Math.floor((LOOK_TIME - a.insT - 0.3) / 0.35)));
        if (n > shown) { if (!shown) place(); for (; shown < n; shown++) marks.setTag("p" + shown, true); marks.write(); }
      } else if (cool <= 0 && (a.state === "walk" || (a.state === "watch" && a.st < 1.5)) && !a.bump && !a.threat && a.dCar < 16 && env.car.sp < 5) {
        a.insT = LOOK_TIME; a.state = "idle"; a.st = LOOK_TIME + 0.3; a.waveT = Math.max(a.waveT, LOOK_TIME + 1);
      }
      if (puff <= 0) {                                                  // the occasional wisp from the pipe
        puff = 1.4 + Math.random() * 1.6;
        if (!a.bump && a.dCar < 24) { a.pup.jointWorld("pipeTip", tip); env.fx.steam(tip.x, tip.y, tip.z); }
      }
    },
    dispose() { a.insT = 0; clear(); },
  };
}

export default [
  {
    id: "cameo_sherlock",
    def: {
      kind: "cameo_sherlock",
      opts: { outfit: "coat", hold: "none", hair: "short", extra },
      palette: {
        skin: 0xd8a583, top: 0x6c675c, sleeve: 0x6c675c, arm: 0x6c675c, legs: 0x3a3a42, hair: 0x2a1d14, foot: 0x1a1410,
        cap: 0x9a9078, capDark: 0x625a48, cape: 0x938b77, capeDark: 0x57503f, glass: 0xbfe8f5, ember: 0xff7a22,
      },
      speed: 1.0, headY: 1.78, radius: 0.38, pauses: true, scale: 1.05, pose,
      lines: {
        wave: ["Ah, a rickshaw driver. Obviously.", "Your tyres tell me everything.", "You took the long way. Mud says so.", "Good evening. You skipped chai.", "Your tyres leave logs. I read them."],
        joke: [
          "Your tyres leave logs. I read them.", "Your tyres tell me everything.", "Left no trace? That is a trace.", "Timestamps never lie. Alibis do.",
          "Your horn is your password. Weak.", "Rain: the enemy of forensics.", "Never wipe the evidence, Watson.", "Three dents. You ignore warnings.",
          "Check the logs before you guess.",
        ],
        hit: ["I deduced that. Too late.", "Assault! Note the timestamp!", "Your number plate is memorised!"],
        dodge: ["I saw that coming!", "Predictable!", "Mind the evidence!"],
        honk: ["A horn. Subtle as brute force.", "Noted: one impatient driver.", "I heard you the first time."],
        cheer: ["Case closed!", "Precisely as I deduced!", "A most satisfying clue!"],
        dust: ["Mud on my cape. Exhibit A.", "My pipe survived. Good.", "Filing an incident report."],
        smash: ["Nobody move! Evidence!", "Sweep nothing. I need the shards."],
        duck: ["Only thunder. I deduce.", "Lightning! Stay low!"],
        cleared: ["The storm is solved!", "Case closed at sunrise."],
      },
    },
    create,
  },
];

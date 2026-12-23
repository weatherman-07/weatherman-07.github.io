// The cast of the arena: the two fighters (the same toy caricatures that walk the streets, plus gloves), their corner
// advisors, a referee, the crowd and a four-armed Vishnu. Built with the life module's puppet kit; posed here.
// Held items (towels, stools, the mega slap palm...) are not part of the puppets: they come from the props module.
import { createKit } from "./life-kit.js";
import { buildHuman, humanPalette, HJ } from "./life-human.js";
import netas from "./life-cameo-netas.js";
import { makeRng } from "./life-util.js";
import { spawnMathura } from "./arena-mathura-cast.js";

const I = HJ;
const [MODI, RAHUL] = netas;
const PI = Math.PI;

// The street rig has one straight piece per leg. The named cast get a knee (knL / knR) so they can sit, kneel and dance:
// the leg is split in two and whatever hung low on it (shoe, sole) moves down to the shin.
function knees({ b, hipL, hipR }) {
  for (const [hip, name] of [[hipL, "knL"], [hipR, "knR"]]) {
    const kn = b.J(name, hip, [0, -0.3, 0]);
    for (const p of b.parts.filter((q) => q.j === hip)) {
      if (p.shape === "pill" && p.size[1] === 0.6) {
        p.pos = [0, -0.15, 0]; p.size = [p.size[0], 0.38, p.size[2]];
        b.P(kn, "pill", "m", [0, -0.14, 0], [p.size[0] * 0.92, 0.36, p.size[2] * 0.92], null, p.color);
      } else if (p.pos[1] < -0.4) { p.j = kn; p.pos = [p.pos[0], p.pos[1] + 0.3, p.pos[2]]; }
    }
  }
}
const legged = (extra) => (p) => { if (extra) extra(p); knees(p); };

function gloves({ M, handL, handR }) {
  for (const [hand, tag] of [[handL, "gloveL"], [handR, "gloveR"]]) {
    M(hand, "sph", [0, -0.06, -0.01], [0.21, 0.23, 0.23], null, "glove", tag);
    M(hand, "cyl", [0, 0.05, 0], [0.14, 0.08, 0.14], null, "glove*0.6", tag);
  }
}

function modiExtra(p) {
  MODI.def.opts.extra(p);
  gloves(p);
  for (const sx of [-1, 1]) p.E(p.head, "sph", [sx * 0.07, 0.2, -0.17], [0.078, 0.064, 0.05], null, "glow*4", "glow");   // white eyes
}

function rahulExtra(p) {
  RAHUL.def.opts.extra(p);
  gloves(p);
}

function smile(M, head) {
  for (const sx of [-1, 1]) M(head, "boxF", [sx * 0.07, 0.247, -0.14], [0.072, 0.017, 0.022], [0, 0, -sx * 0.08], "brow");
  M(head, "boxF", [0, 0.09, -0.156], [0.05, 0.013, 0.012], null, "lip");
  for (const sx of [-1, 1]) M(head, "boxF", [sx * 0.031, 0.095, -0.153], [0.018, 0.012, 0.012], [0, 0, sx * 0.55], "lip");
}

// advisor to Modi: broad build, bald crown with a grey fringe, short grey-white beard, rimless glasses,
// white kurta, maroon waistcoat and a saffron stole
function amitExtra({ b, M, G, hips, torso, head, shL, shR, elL, elR }) {
  b.joints[shL].pos = [-0.235, 0.49, 0]; b.joints[shR].pos = [0.235, 0.49, 0];
  for (const p of b.parts) {
    if (p.shape === "pill" && (p.j === shL || p.j === shR || p.j === elL || p.j === elR)) p.size = [p.size[0] * 1.2, p.size[1], p.size[2] * 1.2];
    else if (p.shape === "pill" && p.j === torso) p.size = [0.43, 0.65, 0.3];
    else if (p.shape === "frus" && p.j === hips) { p.pos = [0, -0.13, 0]; p.size = [0.52, 0.42, 0.39]; }
    else if (p.j === head && p.color === "skin" && p.shape === "sphHi") p.size = [0.345, 0.34, 0.325];
  }
  M(torso, "pill", [0, 0.28, 0], [0.455, 0.54, 0.325], null, "vest");
  M(torso, "sph", [0, 0.15, -0.03], [0.42, 0.33, 0.29], null, "vest");
  M(torso, "tor", [0, 0.556, 0], [0.25, 0.075, 0.21], null, "vest*0.85");
  for (const sx of [-1, 1]) M(torso, "boxF", [sx * 0.026, 0.5, -0.154], [0.028, 0.11, 0.02], [0, 0, -sx * 0.42], "top");
  for (const y of [0.4, 0.31, 0.22, 0.13]) G(torso, "sph", [0, y, -0.174], [0.028, 0.028, 0.022], null, 0xd9a02a);
  for (const sx of [-1, 1]) {                                                     // the stole: over both shoulders, ends in front
    M(torso, "box", [sx * 0.135, 0.525, -0.015], [0.085, 0.045, 0.27], [0, 0, -sx * 0.3], "stole");
    M(torso, "box", [sx * 0.128, 0.3, -0.163], [0.08, 0.52, 0.022], [0, 0, sx * 0.04], "stole");
    M(torso, "boxF", [sx * 0.138, 0.04, -0.165], [0.086, 0.026, 0.026], null, 0x1f9d55);
  }
  for (const sx of [-1, 1]) {
    M(head, "sph", [sx * 0.152, 0.175, 0.045], [0.075, 0.115, 0.19], null, "hair");           // fringe over the ears
    M(head, "boxF", [sx * 0.158, 0.135, -0.04], [0.026, 0.11, 0.045], null, "beard");         // sideburn
    M(head, "sph", [sx * 0.094, 0.082, -0.08], [0.095, 0.105, 0.13], null, "beard");           // jaw
    M(head, "sph", [sx * 0.034, 0.114, -0.168], [0.076, 0.028, 0.038], [0, 0, -sx * 0.22], "beard");
    M(head, "boxF", [sx * 0.083, 0.226, -0.179], [0.108, 0.005, 0.005], null, "frame");       // rimless glasses
    M(head, "boxF", [sx * 0.083, 0.163, -0.177], [0.086, 0.0035, 0.004], null, "frame");
    M(head, "boxF", [sx * 0.14, 0.22, -0.177], [0.024, 0.012, 0.006], null, "frame");
    M(head, "boxF", [sx * 0.162, 0.218, -0.085], [0.005, 0.005, 0.185], null, "frame");
  }
  M(head, "sph", [0, 0.12, 0.094], [0.29, 0.125, 0.135], null, "hair");                         // fringe at the back
  M(head, "sph", [0, 0.045, -0.095], [0.21, 0.115, 0.14], null, "beard");                     // short chin beard
  M(head, "boxF", [0, 0.222, -0.181], [0.058, 0.005, 0.005], null, "frame");
  M(head, "sph", [0, 0.272, -0.146], [0.018, 0.05, 0.012], [0.4, 0, 0], "tika");              // small tilak
  smile(M, head);
}

// advisor to Rahul: short grey-brown bob and a cream sari with a maroon border
function soniaExtra({ b, M, G, hips, torso, head }) {
  const skirt = b.J("skirt", hips, [0, 0, 0]);                                   // gathered up when she sits
  b.parts = b.parts.filter((p) => !(p.j === torso && p.rot[2] === 0.5));         // the stock narrow pallu; a wider one below
  for (const p of b.parts) if (p.j === hips) {
    p.j = skirt;
    if (p.shape === "frus") { p.pos = [0, -0.245, 0]; p.size = [0.5, 0.58, 0.43]; }
    else { p.shape = "cyl"; p.pos = [0, -0.505, 0]; p.size = [0.51, 0.06, 0.44]; }
  }
  M(skirt, "cyl", [0, -0.455, 0], [0.483, 0.016, 0.418], null, "zari");
  for (const x of [-0.05, 0, 0.05]) M(skirt, "boxF", [x, -0.23, -0.168], [0.012, 0.44, 0.012], [0.16, 0, x], "bottom*0.86");   // pleats
  M(torso, "pill", [0, 0.11, 0], [0.385, 0.33, 0.278], null, "bottom");           // waist drape over the blouse
  M(torso, "box", [0, 0.27, -0.138], [0.21, 0.6, 0.03], [0, 0, 0.55], "bottom");
  for (const k of [-1, 1]) {
    M(torso, "boxF", [k * 0.089, 0.27 + k * 0.055, -0.154], [0.028, 0.59, 0.012], [0, 0, 0.55], "trim");
    M(torso, "boxF", [k * 0.064, 0.27 + k * 0.039, -0.155], [0.008, 0.58, 0.012], [0, 0, 0.55], "zari");
  }
  M(torso, "box", [-0.145, 0.555, 0.01], [0.105, 0.055, 0.31], [0, 0, 0.22], "bottom");          // over the left shoulder
  M(torso, "boxF", [-0.205, 0.55, 0.01], [0.022, 0.05, 0.312], [0, 0, 0.22], "trim");
  M(torso, "tor", [0, 0.553, 0], [0.2, 0.045, 0.17], null, "trim");
  G(torso, "tor", [0, 0.52, -0.04], [0.23, 0.022, 0.21], [0.5, 0, 0], 0xd9a02a);
  // the bob: chin length, side parted
  M(head, "sph", [0, 0.25, 0.03], [0.365, 0.25, 0.36], null, "hair");
  M(head, "sph", [0, 0.135, 0.105], [0.33, 0.25, 0.17], null, "hair");
  for (const sx of [-1, 1]) {
    M(head, "sph", [sx * 0.162, 0.14, 0.025], [0.085, 0.24, 0.2], [0, 0, sx * 0.08], "hair");
    M(head, "sph", [sx * 0.158, 0.055, 0.025], [0.08, 0.085, 0.17], null, "hair*0.92");
    G(head, "sph", [sx * 0.175, 0.105, -0.045], [0.034, 0.038, 0.034], null, 0xd9a02a);
    M(head, "boxF", [sx * 0.07, 0.232, -0.155], [0.052, 0.008, 0.01], [0, 0, -sx * 0.05], "hair*0.6");
  }
  M(head, "sph", [0.055, 0.31, -0.075], [0.23, 0.08, 0.14], [0, 0, -0.32], "hair*1.15");
  M(head, "sph", [-0.095, 0.3, -0.07], [0.13, 0.085, 0.13], [0, 0, 0.45], "hair");
  M(head, "sph", [0.03, 0.352, -0.02], [0.2, 0.05, 0.2], [0, 0, -0.15], "streak");
  smile(M, head);
}

function refExtra({ M, torso }) {
  for (const x of [-0.105, -0.035, 0.035, 0.105]) for (const z of [-0.133, 0.133]) M(torso, "boxF", [x, 0.27, z], [0.032, 0.46, 0.014], null, 0x141414);
  for (const sx of [-1, 1]) M(torso, "cone", [sx * 0.045, 0.545, -0.13], [0.06, 0.09, 0.03], [0, 0, sx * Math.PI / 2], 0x111111);
}

// ------------------------------------------------------------------------------------------------ Vishnu
// A lotus: three rings of pointed petals, opening upward (+Y of the joint) around a golden seed pod.
function lotus({ M, G }, j, k = 1, tag) {
  const rings = [[10, 1.22, 0.15, 0.078, 0.028, 0.0, "lotus"], [9, 0.74, 0.15, 0.076, 0.024, 0.008, "lotus*1.18"], [6, 0.3, 0.13, 0.064, 0.018, 0.016, "lotusIn"]];
  rings.forEach(([n, tilt, len, wid, rad, y, col], r) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * PI * 2 + r * 0.31, st = Math.sin(tilt), ct = Math.cos(tilt), rot = [tilt, PI / 2 - a, 0];
      const at = (d) => [Math.cos(a) * (rad + st * d) * k, (y + ct * d) * k, Math.sin(a) * (rad + st * d) * k];
      M(j, "sph", at(len * 0.48), [wid * k, len * k, 0.022 * k], rot, col, tag);
      M(j, "cone", at(len * 0.93), [wid * 0.42 * k, len * 0.34 * k, 0.014 * k], rot, "lotus*0.82", tag);     // the pointed tip
    }
  });
  M(j, "frus", [0, 0.045 * k, 0], [0.072 * k, 0.05 * k, 0.072 * k], [PI, 0, 0], "pod", tag);
  G(j, "tor", [0, 0.055 * k, 0], [0.095 * k, 0.014 * k, 0.095 * k], null, "gold*1.2", tag);
  for (const [x, z] of [[0, 0], [0.018, 0.008], [-0.016, 0.012], [0.004, -0.02]]) M(j, "sph", [x * k, 0.073 * k, z * k], [0.012 * k, 0.012 * k, 0.012 * k], null, "leaf", tag);
}

// Kaumodaki, the mace. dir = 1: held, head hanging below the grip; dir = -1: standing head up
function mace({ M, G }, j, dir) {
  const flip = dir > 0 ? [PI, 0, 0] : null;
  G(j, "sph", [0, 0.05 * dir, 0], [0.085, 0.07, 0.085], null, "gold*1.1");
  G(j, "cyl", [0, -0.16 * dir, 0], [0.048, 0.4, 0.048], null, "gold*0.8");
  for (const y of [-0.03, -0.3]) G(j, "tor", [0, y * dir, 0], [0.085, 0.026, 0.085], null, "gold*1.2");
  G(j, "frus", [0, -0.35 * dir, 0], [0.13, 0.07, 0.13], dir > 0 ? null : [PI, 0, 0], "gold");
  G(j, "sph", [0, -0.475 * dir, 0], [0.25, 0.23, 0.25], null, "gold");
  G(j, "tor", [0, -0.475 * dir, 0], [0.265, 0.032, 0.265], null, "gold*1.3");
  for (const q of [0, PI / 4, PI / 2, -PI / 4]) G(j, "tor", [0, -0.475 * dir, 0], [0.245, 0.02, 0.235], [PI / 2, q, 0], "gold*0.75");
  M(j, "sph", [0, -0.475 * dir, -0.125], [0.05, 0.05, 0.025], null, "ruby");
  G(j, "cyl", [0, -0.6 * dir, 0], [0.07, 0.045, 0.07], null, "gold*0.85");
  G(j, "cone", [0, -0.665 * dir, 0], [0.07, 0.11, 0.07], flip, "gold*1.2");
}

function crown({ M, G, E, head }) {
  G(head, "cyl", [0, 0.336, 0], [0.35, 0.072, 0.35], null, "gold");
  M(head, "tor", [0, 0.3, 0], [0.365, 0.026, 0.365], null, "pearl");
  G(head, "tor", [0, 0.374, 0], [0.355, 0.028, 0.355], null, "gold*1.3");
  const gems = ["ruby*1.8", "emerald*1.5", "sapphire*1.8"];
  for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2 + PI / 12; E(head, "sph", [Math.sin(a) * 0.176, 0.337, -Math.cos(a) * 0.176], [0.034, 0.038, 0.022], [0, -a, 0], gems[i % 3]); }
  const tiers = [[0.455, 0.335, 0.17], [0.618, 0.25, 0.14], [0.748, 0.18, 0.11]];
  tiers.forEach(([y, w, h], t) => {
    G(head, "frus", [0, y, 0], [w, h, w], null, t === 1 ? "gold" : "gold*1.12");
    G(head, "tor", [0, y + h / 2, 0], [w * 0.7, 0.04, w * 0.7], null, "gold*0.8");
    for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2; G(head, "cone", [Math.sin(a) * w * 0.33, y + h / 2 + 0.028, -Math.cos(a) * w * 0.33], [0.035, 0.066, 0.02], [0, -a, 0], "gold*1.25"); }
    if (t) E(head, "sph", [0, y, -w * 0.41], [0.04, 0.052, 0.024], null, gems[t - 1]);
  });
  G(head, "sph", [0, 0.826, 0], [0.125, 0.062, 0.125], null, "gold*0.9");
  G(head, "sph", [0, 0.885, 0], [0.085, 0.085, 0.085], null, "gold*1.25");
  G(head, "cone", [0, 0.965, 0], [0.042, 0.11, 0.042], null, "gold*1.4");
  // front crest: a pointed plate with a great ruby
  G(head, "sph", [0, 0.45, -0.15], [0.17, 0.19, 0.035], null, "gold*1.1");
  G(head, "cone", [0, 0.585, -0.142], [0.1, 0.13, 0.026], null, "gold*1.2");
  G(head, "tor", [0, 0.445, -0.17], [0.105, 0.022, 0.125], [PI / 2, 0, 0], "gold*1.4");
  E(head, "sph", [0, 0.445, -0.175], [0.064, 0.09, 0.03], null, "ruby*2.2");
  for (const sx of [-1, 1]) {
    G(head, "sph", [sx * 0.168, 0.4, 0], [0.035, 0.17, 0.13], [0, 0, -sx * 0.14], "gold*1.1");
    G(head, "cone", [sx * 0.19, 0.52, 0], [0.028, 0.12, 0.08], [0, 0, -sx * 0.3], "gold*1.2");
    E(head, "sph", [sx * 0.19, 0.405, -0.02], [0.022, 0.04, 0.036], null, "emerald*1.5");
  }
}

// a traditional Vishnu: blue skin, yellow pitambara, tall jewelled crown, four arms with chakra, conch, mace and lotus
function vishnuExtra(p) {
  const { b, M, G, E, hips, torso, head, shL, shR, elL, elR, hipL, hipR, handL, handR } = p;
  const back = [];
  for (const [s, sx] of [["L", -1], ["R", 1]]) {
    const sh = b.J("sh2" + s, torso, [sx * 0.21, 0.47, 0.08]), el = b.J("el2" + s, sh, [0, -0.27, 0]), hd = b.J("hand2" + s, el, [0, -0.29, 0]);
    M(sh, "pill", [0, -0.15, 0], [0.105, 0.36, 0.105], null, "sleeve"); M(el, "pill", [0, -0.14, 0], [0.09, 0.33, 0.09], null, "arm"); M(hd, "sph", [0, -0.02, 0], [0.11, 0.11, 0.11], null, "skin");
    back.push([sh, el]);
  }
  for (const [sh, el] of [[shL, elL], [shR, elR], ...back]) {                    // armlets and bangles on all four arms
    G(sh, "tor", [0, -0.1, 0], [0.14, 0.045, 0.14], null, "gold*1.2"); G(sh, "tor", [0, -0.145, 0], [0.128, 0.022, 0.128], null, "gold*0.8");
    E(sh, "sph", [0, -0.098, -0.066], [0.032, 0.042, 0.022], null, "ruby*1.6");
    G(el, "tor", [0, -0.19, 0], [0.114, 0.026, 0.114], null, "gold*1.2"); G(el, "tor", [0, -0.228, 0], [0.11, 0.034, 0.11], null, "gold");
  }

  // ---- face: calm eyes, arched brows, a soft smile and the urdhva pundra tilak
  for (const sx of [-1, 1]) {
    M(head, "boxF", [sx * 0.072, 0.236, -0.156], [0.062, 0.009, 0.012], [0, 0, -sx * 0.12], "dark");
    M(head, "boxF", [sx * 0.07, 0.259, -0.146], [0.072, 0.012, 0.014], [0, 0, -sx * 0.14], "hair");
    M(head, "boxF", [sx * 0.022, 0.278, -0.147], [0.011, 0.078, 0.012], [0.42, 0, -sx * 0.1], "pearl");
    M(head, "boxF", [sx * 0.031, 0.097, -0.153], [0.022, 0.012, 0.012], [0, 0, sx * 0.55], "lip");
  }
  M(head, "boxF", [0, 0.238, -0.158], [0.036, 0.012, 0.012], null, "pearl");
  M(head, "sph", [0, 0.274, -0.149], [0.014, 0.07, 0.014], [0.42, 0, 0], "ruby");
  M(head, "boxF", [0, 0.09, -0.157], [0.052, 0.015, 0.012], null, "lip");
  for (const sx of [-1, 1]) {                                                    // locks on the shoulders, makara earrings
    M(head, "pill", [sx * 0.14, 0.02, 0.055], [0.085, 0.27, 0.085], [0, 0, sx * 0.26], "hair");
    M(head, "sph", [sx * 0.182, -0.1, 0.055], [0.1, 0.09, 0.09], null, "hair");
    G(head, "tor", [sx * 0.177, 0.1, -0.02], [0.095, 0.03, 0.095], [PI / 2, sx * 0.4, 0], "gold*1.3");
    G(head, "sph", [sx * 0.18, 0.045, -0.025], [0.05, 0.052, 0.04], null, "gold");
    E(head, "sph", [sx * 0.182, 0.008, -0.028], [0.026, 0.034, 0.026], null, "emerald*1.6");
  }
  crown(p);

  // ---- chest: collar, pearls, the Kaustubha gem, the sacred thread and the long vanamala
  G(torso, "tor", [0, 0.548, -0.005], [0.23, 0.05, 0.2], null, "gold*1.1");
  for (let i = 0; i <= 10; i++) { const u = i / 10 * 2 - 1; M(torso, "sph", [u * 0.105, 0.452 + u * u * 0.085, -0.143 + u * u * 0.03], [0.03, 0.03, 0.026], null, "pearl"); }
  G(torso, "sph", [0, 0.36, -0.14], [0.11, 0.11, 0.05], null, "gold*1.2"); G(torso, "tor", [0, 0.36, -0.163], [0.095, 0.018, 0.095], [PI / 2, 0, 0], "gold*1.4");
  E(torso, "sph", [0, 0.36, -0.17], [0.052, 0.064, 0.034], null, "ruby*2.4"); E(torso, "sph", [0.012, 0.374, -0.186], [0.014, 0.014, 0.008], null, "pearl*3");
  M(torso, "boxF", [-0.005, 0.27, -0.134], [0.009, 0.56, 0.008], [0, 0, 0.46], "pearl");
  const bloom = ["garland", "flowerW", "garland*1.25", "flowerR"];
  for (const sx of [-1, 1]) for (let i = 0; i <= 15; i++) {
    const u = i / 15, x = sx * (0.165 + Math.sin(u * PI) * 0.05) * (1 - u * u * u), y = 0.53 - 0.9 * u, z = -(0.095 + 0.075 * Math.min(1, u * 2.4) + 0.045 * u) + 0.01 * (i & 1);
    M(torso, "sph", [x, y, z], [0.06, 0.056, 0.05], null, bloom[i % 4]);
    if (i % 3 === 1) M(torso, "sph", [x + sx * 0.034, y - 0.012, z + 0.012], [0.052, 0.024, 0.02], [0, 0, sx * 0.6], "leaf");
  }
  M(torso, "sph", [0, -0.42, -0.215], [0.085, 0.095, 0.065], null, "flowerR"); M(torso, "sph", [0, -0.485, -0.215], [0.04, 0.07, 0.035], null, "garland*1.2");

  // ---- pitambara: gold and red borders, pleats, a jewelled girdle and anklets
  G(hips, "tor", [0, -0.41, 0], [0.458, 0.036, 0.39], null, "gold"); M(hips, "tor", [0, -0.378, 0], [0.445, 0.03, 0.376], null, "border");
  for (let k = -3; k <= 3; k++) M(hips, "boxF", [k * 0.027, -0.2, -0.166 - (k & 1) * 0.006], [0.026, 0.41, 0.012], [0.165, 0, k * 0.055], k & 1 ? "bottom*1.25" : "bottom*0.8");
  M(hips, "boxF", [0, -0.21, -0.186], [0.052, 0.37, 0.012], [0.165, 0, 0], "border");
  for (const sx of [-1, 1]) {
    G(hips, "boxF", [sx * 0.031, -0.21, -0.188], [0.01, 0.37, 0.012], [0.165, 0, 0], "gold");
    G(hips, "sph", [sx * 0.105, -0.03, -0.162], [0.028, 0.085, 0.026], [0.1, 0, sx * 0.1], "gold*1.1");
  }
  G(hips, "cyl", [0, 0.055, 0], [0.425, 0.075, 0.315], null, "gold"); G(hips, "tor", [0, 0.015, 0], [0.43, 0.026, 0.33], null, "gold*1.3");
  G(hips, "sph", [0, 0.05, -0.162], [0.1, 0.095, 0.045], null, "gold*1.3"); E(hips, "sph", [0, 0.05, -0.188], [0.046, 0.046, 0.022], null, "emerald*1.6");
  for (let k = -3; k <= 3; k++) if (k) G(hips, "sph", [k * 0.05, -0.004 - 0.012 * (3 - Math.abs(k)), -0.165 + Math.abs(k) * 0.008], [0.026, 0.034, 0.022], null, "gold*1.2");
  for (const hip of [hipL, hipR]) { G(hip, "tor", [0, -0.535, 0], [0.175, 0.038, 0.175], null, "gold*1.2"); G(hip, "tor", [0, -0.565, 0], [0.165, 0.022, 0.165], null, "gold"); }

  // ---- uttariya: a shawl across the back whose two ends stream out to the sides (chains of joints, waved in animate)
  M(torso, "box", [0, 0.47, 0.125], [0.42, 0.11, 0.045], null, "scarf"); G(torso, "boxF", [0, 0.41, 0.128], [0.42, 0.018, 0.048], null, "gold");
  for (const [s, sx] of [["L", -1], ["R", 1]]) {
    M(torso, "box", [sx * 0.175, 0.54, 0.045], [0.085, 0.05, 0.2], [0, 0, -sx * 0.3], "scarf");
    let j = b.J("sw" + s + "0", torso, [sx * 0.17, 0.45, 0.14]);
    for (let k = 0; k < 5; k++) {
      if (k) j = b.J("sw" + s + k, j, [0, -0.215, 0]);
      const w = 0.115 + k * 0.012;
      M(j, "box", [0, -0.11, 0], [w, 0.245, 0.02], null, k & 1 ? "scarf*1.15" : "scarf");
      G(j, "boxF", [sx * w * 0.5, -0.11, 0], [0.016, 0.235, 0.028], null, "gold");
    }
    G(j, "boxF", [0, -0.235, 0], [0.175, 0.026, 0.028], null, "gold*1.2");
    for (let k = -2; k <= 2; k++) G(j, "sph", [k * 0.036, -0.27, 0], [0.024, 0.045, 0.02], null, "gold");
  }

  // ---- the four attributes. Chakra, conch and lotus have their own joints so they stay upright in every pose
  const chakra = b.J("chakra", b.names.hand2R, [0, -0.23, 0]), t = "chakra";
  G(chakra, "tor", [0, 0, 0], [0.37, 0.05, 0.37], [PI / 2, 0, 0], "gold*1.3", t);
  G(chakra, "tor", [0, 0, 0], [0.22, 0.03, 0.22], [PI / 2, 0, 0], "gold", t);
  E(chakra, "tor", [0, 0, 0], [0.3, 0.016, 0.3], [PI / 2, 0, 0], "flame*2.4", t);
  for (let k = 0; k < 6; k++) E(chakra, "boxF", [0, 0, 0], [0.013, 0.34, 0.013], [0, 0, (k * PI) / 6], "flame*1.8", t);
  for (let k = 0; k < 18; k++) { const a = (k / 18) * PI * 2; G(chakra, "cone", [Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0], [0.042, 0.082, 0.018], [0, 0, a - PI / 2 + 0.55], "gold*1.2", t); }
  G(chakra, "sph", [0, 0, 0], [0.085, 0.085, 0.055], null, "gold*1.2", t); E(chakra, "sph", [0, 0, -0.03], [0.036, 0.036, 0.02], null, "ruby*2", t);

  const conch = b.J("shankha", b.names.hand2L, [0, -0.145, 0]);
  M(conch, "sph", [0, 0.025, 0], [0.155, 0.19, 0.135], null, "conch");
  M(conch, "frus", [0, 0.13, 0], [0.112, 0.065, 0.1], null, "conch*0.96"); M(conch, "cone", [0, 0.2, 0], [0.072, 0.09, 0.066], null, "conch*0.9");
  M(conch, "tor", [0, 0.103, 0], [0.128, 0.022, 0.112], [0, 0, 0.16], "shell"); M(conch, "tor", [0, 0.158, 0], [0.09, 0.018, 0.08], [0, 0, 0.16], "shell");
  M(conch, "cone", [-0.008, -0.11, 0], [0.085, 0.12, 0.07], [PI, 0, 0.12], "conch*0.92");
  M(conch, "sph", [0.038, 0.012, -0.055], [0.055, 0.14, 0.04], [0, 0, 0.24], "shell");
  G(conch, "sph", [0, 0.248, 0], [0.036, 0.05, 0.036], null, "gold*1.2"); G(conch, "tor", [0, -0.055, 0], [0.128, 0.022, 0.115], null, "gold");

  mace(p, b.J("gada", handL, [0, -0.02, 0]), 1);                                 // held in the front left hand...
  mace(p, b.J("gadaRest", 0, [-0.46, 0.04, -0.06]), -1);                         // ...or standing beside him while he blesses
  lotus(p, b.J("padma", handR, [0, -0.085, 0]));
  lotus(p, b.J("padmaL", handL, [0, -0.085, 0]));

  // ---- the front right hand is a real one (palm and fingers), for the abhaya mudra
  b.parts = b.parts.filter((q) => !(q.j === handR && q.color === "skin"));
  b.P(handR, "sph", "m", [0, -0.05, 0], [0.125, 0.135, 0.058], null, "skin");
  for (let k = 0; k < 4; k++) b.P(handR, "pill", "m", [-0.037 + k * 0.026, -0.125 + (k === 0 || k === 3 ? 0.008 : 0), 0], [0.025, 0.085, 0.028], null, "skin*1.05");
  b.P(handR, "pill", "m", [-0.064, -0.06, 0], [0.03, 0.08, 0.032], [0, 0, -0.55], "skin");
  G(handR, "tor", [0, -0.045, 0.028], [0.05, 0.012, 0.05], [PI / 2, 0, 0], "gold*1.3"); E(handR, "sph", [0, -0.045, 0.027], [0.022, 0.022, 0.012], null, "ruby*1.8");
}

// ------------------------------------------------------------------------------------------------ crowd
// an arena crowd: some in togas, some wearing laurel wreaths
function laurel({ M, head }) {
  M(head, "tor", [0, 0.292, 0.005], [0.375, 0.035, 0.375], [0.14, 0, 0], "laurel*0.8");
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * PI * 2 + 0.31;
    M(head, "sph", [Math.sin(a) * 0.176, 0.298 + Math.cos(a) * 0.025, -Math.cos(a) * 0.176], [0.09, 0.05, 0.034], [0, -a, 0.45], k & 1 ? "laurel" : "laurel*1.25");
  }
}
function toga({ b, M, torso }) {
  b.parts = b.parts.filter((p) => !(p.j === torso && p.color === "trim*0.85"));     // the robe's straight band: a toga drapes diagonally
  M(torso, "box", [0.015, 0.3, -0.138], [0.11, 0.68, 0.04], [0, 0, -0.55], "trim");
  M(torso, "box", [0.015, 0.3, 0.138], [0.11, 0.68, 0.04], [0, 0, -0.55], "trim");
}

const fighterPalette = (def, more) => Object.assign(humanPalette(makeRng(5), {}), def.palette, more);

export function createCast(ctx) {
  const kit = createKit(ctx), rng = makeRng(20261223);
  const actor = (spec, pal, scale) => ({ pup: kit.spawn(spec, pal), scale, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, sq: 0, pose: "idle", t: rng.f() * 10, sm: null, hy: 0, seed: rng.f() * 6 });

  const modi = actor(buildHuman({ outfit: "kurta", hair: "short", extra: legged(modiExtra) }), fighterPalette(MODI.def, { glove: 0xff7a00, glow: 0xffffff }), 2.1);
  const rahul = actor(buildHuman({ outfit: "tee", hair: "short", extra: legged(rahulExtra) }), fighterPalette(RAHUL.def, { glove: 0x1f6fe0 }), 2.1);
  const amit = actor(buildHuman({ outfit: "kurta", hair: "none", extra: legged(amitExtra) }), Object.assign(humanPalette(makeRng(7), {}), {
    skin: 0xdba27c, arm: 0xf6f3ea, sleeve: 0xf6f3ea, top: 0xf6f3ea, legs: 0xf1ede2, foot: 0x3a2416, hair: 0xbdbab3, beard: 0xdedcd5, brow: 0x7d7973,
    vest: 0x6e1c2c, stole: 0xff8a18, frame: 0x9aa3ae, lip: 0x8a4a3e, tika: 0xc2271a,
  }), 1.9);
  const sonia = actor(buildHuman({ outfit: "sari", hair: "short", extra: legged(soniaExtra) }), Object.assign(humanPalette(makeRng(11), { outfit: "sari" }), {
    skin: 0xefc3a2, arm: 0xefc3a2, top: 0x7d1f30, sleeve: 0x7d1f30, bottom: 0xf1e4c4, legs: 0xe6d7b4, trim: 0x8a1c30, zari: 0xd9a63a, foot: 0x6a4028,
    hair: 0x6d5c50, streak: 0xa39488, brow: 0x56463c, lip: 0xa8495a,
  }), 1.9);
  const vishnu = actor(buildHuman({ outfit: "dhoti", hair: "long", extra: vishnuExtra }), Object.assign(humanPalette(makeRng(9), { outfit: "dhoti", bare: true, skin: 0x4a86e0 }), {
    hair: 0x14100c, bottom: 0xffc400, border: 0xd0142c, gold: 0xecb33a, ruby: 0xd0102c, emerald: 0x0fae5c, sapphire: 0x2456e8, pearl: 0xfff4dc, lip: 0xc0506a,
    garland: 0xff8a1a, flowerW: 0xfff6e6, flowerR: 0xe0243c, leaf: 0x239247, scarf: 0xd81e5b, lotus: 0xf25c9c, lotusIn: 0xffb6d2, pod: 0xffd23a, conch: 0xfff5e4, shell: 0xf0b49c, flame: 0xffd060,
  }), 2.1);
  const ref = actor(buildHuman({ outfit: "tee", hair: "short", stache: true, extra: legged(refExtra) }), humanPalette(makeRng(3), { legs: 0x17171c, shoes: 0x111111, cloth: 0xf2f2ee, skin: 0xa06c46 }), 1.75);

  const crowd = [];
  const outfits = ["kurta", "sari", "tee", "kurta", "sari", "shorts"];
  const sashes = [0xa3152c, 0x6a2a9a, 0xd9a02a, 0x1f55b0];
  for (let i = 0; i < 76; i++) {
    const roman = i % 3 === 0, wreath = roman || i % 7 === 2;
    const outfit = roman ? "robe" : outfits[(i + rng.int(0, 5)) % outfits.length], kid = rng.chance(0.16);
    const o = { outfit, hair: outfit === "sari" ? "bun" : "short", hat: !wreath && outfit !== "sari" && rng.chance(0.2) ? (rng.chance(0.5) ? "turban" : "cap") : "none", bindi: outfit === "sari", stache: outfit !== "sari" && !kid && rng.chance(0.3) };
    if (wreath) o.extra = roman ? (p) => { toga(p); laurel(p); } : laurel;
    const pal = humanPalette(rng, o);
    pal.laurel = i % 5 === 0 ? 0xe3b23a : 0x3f9440;
    if (roman) { pal.top = pal.sleeve = 0xf3ecda; pal.bottom = 0xefe6d0; pal.trim = sashes[(i / 3) % 4]; }
    const a = actor(buildHuman(o), pal, kid ? 1.0 : 1.4 + rng.range(-0.07, 0.09));
    a.pose = "watch"; crowd.push(a);
  }
  const mathura = spawnMathura(actor, legged);
  kit.finalize();
  modi.pup.setTag("glow", false);
  for (const a of [vishnu, amit, sonia, modi, rahul, ref, ...mathura.list]) a.pup.hide();   // shown by their first animate()
  return { kit, modi, rahul, vishnu, ref, crowd, amit, sonia, mathura };
}

// ------------------------------------------------------------------------------------------------ posing
// Right-arm angles [shoulder x, y, z, elbow] that bring the hand to a spot on the body (solved offline; mirrored for the left)
const AT = {
  whisper: [1.04, 0.27, 0.49, 2.13], ear: [1.4, -0.68, 0.51, 2.07], face: [0.88, 1.48, 1.6, 1.62], mouth: [0.75, 1.16, 1.32, 1.86],
  head: [1.78, -0.26, 0.41, 2.01], eyes: [1.02, 1.18, 1.38, 1.75], belly: [-0.15, 0.77, 0.2, 1.59],
};
const ease = (x) => { const u = x < 0 ? 0 : x > 1 ? 1 : x; return u * u * (3 - 2 * u); };
const mix = (a, b, u) => a + (b - a) * u;

export function animate(a, dt) {
  const P = a.pup, rot = P.rot, pos = P.pos, scl = P.scl, names = P.spec.names;
  if (a.was !== a.pose) { a.was = a.pose; a.pt = 0; }                            // a.pt: seconds since this pose began
  a.t += dt; a.pt += dt; const t = a.t, s = a.seed, pt = a.pt;
  P.resetPose();
  const S = (j, x, y = 0, z = 0) => { rot[j * 3] = x; rot[j * 3 + 1] = y; rot[j * 3 + 2] = z; };
  let hy = 0;
  S(I.shL, 0, 0, -0.1); S(I.shR, 0, 0, 0.1); S(I.elL, 0.15); S(I.elR, 0.15);
  const guard = () => { S(I.shL, 1.0, 0, 0.18); S(I.elL, 1.75); S(I.shR, 1.0, 0, -0.18); S(I.elR, 1.75); S(I.torso, -0.12); S(I.hipL, 0.26); S(I.hipR, -0.26); };
  const namaste = () => { S(I.shL, 0.55, 0, 0.52); S(I.elL, 2.05); S(I.shR, 0.55, 0, -0.52); S(I.elR, 2.05); };
  const knee = (l, r) => { if (names.knL !== undefined) { S(names.knL, l); S(names.knR, r); } };                  // negative bends
  const handR = (p) => { S(I.shR, p[0], p[1], p[2]); S(I.elR, p[3]); };
  const handL = (p) => { S(I.shL, p[0], -p[1], -p[2]); S(I.elL, p[3]); };
  const hipHandL = () => { S(I.shL, -0.15, 0, -0.7); S(I.elL, 0.3, 0, 1.35); };
  const hipHandR = () => { S(I.shR, -0.15, 0, 0.7); S(I.elR, 0.3, 0, -1.35); };
  const lift = (l, r) => { pos[I.shL * 3 + 1] += l; pos[I.shR * 3 + 1] += r; };     // shoulders up (shrugs, sobs, bhangra)
  switch (a.pose) {
    case "guard": guard(); hy = Math.abs(Math.sin(t * 7 + s)) * 0.055; rot[I.torso * 3 + 1] = Math.sin(t * 3.5 + s) * 0.14; break;
    case "walk": { const w = Math.sin(t * 9), c = Math.cos(t * 9); guard(); S(I.hipL, w * 0.6); S(I.hipR, -w * 0.6); knee(-Math.max(0, c) * 0.9, -Math.max(0, -c) * 0.9); break; }
    // ---- free fighting: light on the feet, the stride following how fast they are actually moving (a.gait)
    case "bounce": { guard(); const m = Math.min(1, (a.gait || 0) / 4), w = Math.sin(t * 11 + s), c = Math.cos(t * 11 + s); S(I.hipL, 0.26 + w * 0.55 * m); S(I.hipR, -0.26 - w * 0.55 * m); knee(-0.18 - Math.max(0, c) * 0.8 * m, -0.18 - Math.max(0, -c) * 0.8 * m); hy = Math.abs(Math.sin(t * 8 + s)) * 0.085; rot[I.torso * 3 + 1] = Math.sin(t * 3.5 + s) * 0.18; break; }
    case "cross": guard(); S(I.shL, 1.62, 0, 0.04); S(I.elL, 0.02); rot[I.torso * 3 + 1] = -0.55; rot[I.torso * 3] = -0.32; break;
    case "hook": guard(); S(I.shR, 1.55, 0, 0.55); S(I.elR, 1.15); rot[I.torso * 3 + 1] = 0.85; break;
    case "upper": guard(); S(I.shR, 2.35, 0, -0.1); S(I.elR, 1.25); rot[I.torso * 3] = 0.18; rot[I.torso * 3 + 1] = 0.35; hy = 0.12; break;
    case "kick": guard(); S(I.hipR, 1.75, 0, 0.1); S(I.hipL, -0.12); knee(-0.1, -0.06); S(I.torso, 0.34); S(I.shL, 0.9, 0, -0.55); S(I.elL, 0.8); break;
    case "knee": S(I.hipR, 1.55); S(I.hipL, -0.5); knee(-0.5, -1.8); S(I.shR, 3.1, 0, 0.2); S(I.elR, 0.9); S(I.shL, 1.3, 0, -0.3); S(I.elL, 1.2); S(I.torso, -0.1); break;
    case "block": S(I.shL, 1.45, 0, 0.42); S(I.elL, 2.25); S(I.shR, 1.45, 0, -0.42); S(I.elR, 2.25); S(I.torso, -0.25); S(I.head, -0.2); S(I.hipL, 0.3); S(I.hipR, -0.3); break;
    case "duck": guard(); hy = -0.3; S(I.torso, -0.7); S(I.head, 0.25); S(I.hipL, 1.2); S(I.hipR, 0.15); knee(-1.9, -1.4); break;
    case "strut": { const w = Math.sin(t * 7.5), c = Math.cos(t * 7.5); S(I.shL, w * 1.25, 0, -0.55); S(I.shR, -w * 1.25, 0, 0.55); S(I.elL, 0.5); S(I.elR, 0.5); S(I.torso, 0.2, w * 0.22); S(I.head, -0.16); S(I.hipL, -w * 0.5); S(I.hipR, w * 0.5); knee(-Math.max(0, -c) * 0.8, -Math.max(0, c) * 0.8); break; }
    case "dazed": { const w = Math.sin(t * 4); S(I.shL, 0.2 + w * 0.2, 0, -0.25); S(I.shR, 0.2 - w * 0.2, 0, 0.25); S(I.elL, 0.4); S(I.elR, 0.4); S(I.torso, w * 0.22, 0, Math.cos(t * 4) * 0.22); S(I.head, 0.2, 0, w * 0.35); knee(-0.2 - Math.max(0, w) * 0.4, -0.2 - Math.max(0, -w) * 0.4); hy = -0.04; break; }
    case "jab": guard(); S(I.shR, 1.62, 0, -0.04); S(I.elR, 0.02); rot[I.torso * 3 + 1] = 0.4; rot[I.torso * 3] = -0.3; break;
    case "aim": S(I.shR, 1.57); S(I.elR, 0); S(I.shL, 1.3, 0, 0.55); S(I.elL, 0.6); S(I.torso, -0.04); S(I.hipL, 0.3); S(I.hipR, -0.3); break;
    case "windup": S(I.shR, 3.7, 0, 0.25); S(I.elR, 0.7); S(I.shL, 1.3, 0, -0.2); S(I.torso, 0.25, -0.35); S(I.hipL, 0.4); S(I.hipR, -0.3); break;
    case "throw": S(I.shR, 1.05); S(I.elR, 0.08); S(I.shL, -0.3, 0, -0.4); S(I.torso, -0.4, 0.3); S(I.hipL, 0.45); S(I.hipR, -0.35); break;
    case "mega": S(I.shR, 1.75, 0, -0.22); S(I.elR, -0.18); S(I.shL, 0.1, 0, -0.7); S(I.elL, 1.3); S(I.torso, -0.2); break;
    case "laser": S(I.shL, -0.25, 0, -0.55); S(I.elL, 1.0); S(I.shR, -0.25, 0, 0.55); S(I.elR, 1.0); S(I.torso, -0.16); S(I.head, -0.08); break;
    case "hit": S(I.torso, 0.55); S(I.head, 0.4, 0, Math.sin(t * 25) * 0.2); S(I.shL, 1.6 + Math.sin(t * 20) * 0.5, 0, -0.9); S(I.shR, 1.6 - Math.sin(t * 20) * 0.5, 0, 0.9); S(I.elL, 0.5); S(I.elR, 0.5); S(I.hipL, 0.5); S(I.hipR, -0.15); knee(-0.4, -0.3); break;
    case "celebrate": { const k = Math.abs(Math.sin(t * 8 + s)); S(I.shL, 2.85, 0, -0.5 - k * 0.3); S(I.shR, 2.85, 0, 0.5 + k * 0.3); S(I.elL, 0.25); S(I.elR, 0.25); S(I.head, -0.2); hy = k * 0.22; break; }
    case "kneel": namaste(); hy = -0.3; S(I.hipL, 0.12, 0, -0.06); S(I.hipR, 0.12, 0, 0.06); knee(-1.68, -1.68); if (names.knL === undefined) { hy = -0.44; S(I.hipL, -1.45, 0, -0.08); S(I.hipR, -1.45, 0, 0.08); } S(I.torso, -0.22 - Math.max(0, Math.sin(t * 6)) * 0.28); S(I.head, -0.2); break;
    case "lie": S(I.shL, 0.1, 0, -1.3); S(I.shR, 0.1, 0, 1.3); S(I.hipL, 0.05, 0, -0.2); S(I.hipR, 0.05, 0, 0.2); S(I.head, 0, 0, 0.25); break;
    case "float": S(I.shL, 0.25, 0, -1.15); S(I.shR, 0.25, 0, 1.15); S(I.elL, 0.35); S(I.elR, 0.35); S(I.head, 0.22); S(I.torso, 0.12); S(I.hipL, -0.12, 0, -0.06); S(I.hipR, 0.18, 0, 0.06); break;
    case "count": S(I.torso, -0.42); S(I.head, -0.15); S(I.shR, 1.5 + Math.max(0, Math.sin(t * 14)) * 0.9, 0, 0.1); S(I.elR, 0.2); S(I.shL, 0.3, 0, -0.4); break;
    case "raise": S(I.shR, 3.0, 0, -0.15); S(I.elR, 0.05); S(I.shL, 0.2, 0, -0.5); S(I.head, -0.12); break;
    case "stop": S(I.shL, 0.2, 0, -1.5); S(I.shR, 0.2, 0, 1.5); S(I.elL, 0.1); S(I.elR, 0.1); break;
    // ---- the MEGA SLAP: coil right back and tremble, then one huge sweep across the body
    case "slapWind": {
      const c = ease(pt / 0.55), q = Math.sin(t * 38) * 0.03 * c;
      S(I.shR, 0, mix(0.6, -0.65, c) + q, 1.55); S(I.elR, 0.25); S(I.shL, 1.45, 0.85 * c, -0.05); S(I.elL, 0.2);
      S(I.torso, 0.16 * c, -0.9 * c, 0.1 * c + q); S(I.head, -0.05, 0.7 * c);
      S(I.hipL, 0.5, 0, -0.14); S(I.hipR, -0.3, 0, 0.14); knee(-0.45, -0.25); hy = -0.08 * c + q; break;
    }
    case "slap": {
      const u = ease(pt / 0.2), w = Math.max(0, pt - 0.2), wob = Math.sin(w * 18) * Math.exp(-w * 4) * 0.2;
      S(I.shR, 0, mix(-0.65, 2.2, u) + wob, mix(1.55, 1.35, u)); S(I.elR, mix(0.25, 0.15, u));
      S(I.shL, mix(1.45, -0.55, u), mix(0.85, 0, u), mix(-0.05, -0.75, u)); S(I.elL, mix(0.2, 0.7, u));
      S(I.torso, mix(0.16, -0.3, u), mix(-0.9, 0.9, u) + wob * 0.5, mix(0.1, -0.14, u)); S(I.head, 0, mix(0.7, -0.6, u));
      S(I.hipL, mix(0.5, 0.2, u), 0, -0.14); S(I.hipR, mix(-0.3, 0.35, u), 0, 0.14); knee(-0.45, -0.35); hy = -0.1; break;
    }
    // ---- a weightless rise: arms opening with palms up, legs together and trailing, a slow sway
    case "levitate": {
      const r = ease(pt / 1.6), w = Math.sin(t * 1.1 + s);
      S(I.shL, 0.25 * r, 0, -(0.2 + 0.95 * r) - w * 0.06); S(I.elL, 0.15 + 0.75 * r); S(I.shR, 0.25 * r, 0, 0.2 + 0.95 * r - w * 0.06); S(I.elR, 0.15 + 0.75 * r);
      S(I.torso, 0.12 * r, 0, w * 0.04); S(I.head, 0.3 * r); S(I.hips, 0, 0, w * 0.07);
      S(I.hipL, -0.1 * r, 0, 0.055 * r); S(I.hipR, -0.24 * r + w * 0.05, 0, -0.055 * r); knee(-0.5 * r, -0.28 * r);
      hy = (0.1 + Math.sin(t * 1.5 + s) * 0.07) * r; break;
    }
    // ---- corner business
    case "sit": {
      const br = Math.sin(t * 3 + s);
      hy = -0.165; S(I.hipL, 1.15, 0, -0.13); S(I.hipR, 1.15, 0, 0.13); knee(-1.15, -1.15);     // seat 0.375 * scale high: the corner stool
      S(I.shL, 0.35, 0, -0.14); S(I.elL, 0.75); S(I.shR, 0.35, 0, 0.14); S(I.elR, 0.75);
      S(I.torso, -0.12 + br * 0.035); S(I.head, br * 0.04, Math.sin(t * 0.8 + s) * 0.2); lift(br * 0.012, br * 0.012); break;
    }
    case "advise": {
      const g = Math.sin(t * 6 + s), h = Math.sin(t * 3.1 + s);
      S(I.torso, -0.4 + h * 0.05); S(I.head, 0.28 + Math.sin(t * 8) * 0.09, h * 0.12);
      S(I.shR, 1.25 + g * 0.3, 0, 0.15); S(I.elR, 0.95 + g * 0.55); S(I.shL, 0.6 + h * 0.2, 0, -0.55); S(I.elL, 1.2 - g * 0.2);
      S(I.hipL, 0.34); S(I.hipR, -0.24); knee(-0.35, -0.1); hy = -0.04; break;
    }
    case "whisper": {
      const w = Math.sin(t * 7 + s);
      handR(AT.whisper); S(I.shL, -0.35, 0, -0.18); S(I.elL, 0.35);
      S(I.torso, -0.36 + w * 0.02, 0.22, 0); S(I.head, 0.05, 0.12 + Math.sin(t * 1.3) * 0.12, 0.2 + w * 0.03);
      S(I.hipL, 0.3); S(I.hipR, -0.24); knee(-0.3, -0.1); hy = -0.03; break;
    }
    case "listen": {
      handR(AT.ear); S(I.shL, 0.15, 0, -0.14); S(I.elL, 0.4);
      S(I.torso, -0.2, 0, -0.24); S(I.head, -0.06 + Math.max(0, Math.sin(t * 2.6 + s)) * -0.14, -0.22, -0.26); break;
    }
    case "nod": {
      const n = Math.sin(t * 7 + s);
      S(I.shL, 0.3, 0, 0.14); S(I.elL, 1.15, 0, 0.4); S(I.shR, 0.3, 0, -0.14); S(I.elR, 1.15, 0, -0.4);
      S(I.torso, -0.06 + n * 0.07); S(I.head, -0.08 + n * 0.42); hy = -Math.max(0, -n) * 0.025; break;
    }
    case "facepalm": {
      handR(AT.face); hipHandL(); S(I.torso, -0.14); S(I.head, -0.3, Math.sin(t * 3.2) * 0.14); knee(-0.15, -0.15); hy = -0.04; break;
    }
    case "point": {
      const j = Math.max(0, Math.sin(t * 9));
      S(I.shR, 1.55 + j * 0.08, 0, -0.04); S(I.elR, 0.02); hipHandL(); S(I.torso, -0.12 - j * 0.07, 0.24); S(I.head, 0.04, -0.2);
      S(I.hipL, -0.2); S(I.hipR, 0.34); knee(-0.05, -0.25); break;
    }
    case "laugh": {
      const g = Math.abs(Math.sin(t * 11 + s));
      handL(AT.belly); S(I.shR, 0.6 + g * 0.5, 0, 0.35); S(I.elR, 0.7);
      S(I.torso, 0.24 - g * 0.16); S(I.head, 0.42 - g * 0.18, 0, Math.sin(t * 3) * 0.14); knee(-0.2 - g * 0.3, -0.2 - g * 0.3); hy = g * 0.07 - 0.05; lift(g * 0.035, g * 0.035); break;
    }
    case "shrug": {
      const u = ease(pt / 0.2) * (0.75 + 0.25 * Math.sin(t * 4 + s));
      S(I.shL, 0.12, 0.75, -0.55); S(I.elL, 1.5); S(I.shR, 0.12, -0.75, 0.55); S(I.elR, 1.5);
      lift(0.085 * u, 0.085 * u); S(I.torso, 0.06); S(I.head, 0.1, 0, Math.sin(t * 2) * 0.28); break;
    }
    case "shock": {
      const q = Math.sin(t * 32) * 0.03;
      handL(AT.head); handR(AT.head); S(I.torso, 0.24 + q); S(I.head, 0.14, q * 3); S(I.hipL, 0.14, 0, -0.2); S(I.hipR, -0.1, 0, 0.2); knee(-0.3, -0.3);
      hy = Math.sin(Math.min(1, pt / 0.38) * PI) * 0.3 - 0.04 + q * 0.4; break;
    }
    case "flex": {
      const k = Math.sin(t * 5 + s);
      S(I.shL, PI / 2, 0, -1.6 - k * 0.06); S(I.elL, 1.9 + k * 0.35); S(I.shR, PI / 2, 0, 1.6 + k * 0.06); S(I.elR, 1.9 + k * 0.35);
      S(I.torso, 0.14, k * 0.3); S(I.head, 0.14, k * 0.25); S(I.hipL, 0.1, 0, -0.2); S(I.hipR, 0.1, 0, 0.2); knee(-0.15, -0.15); hy = -0.03 + Math.abs(k) * 0.03; break;
    }
    case "fan": {                                                                // flapping a towel with both hands
      const w = Math.sin(t * 9 + s);
      S(I.shL, 1.55 + w * 0.65, 0, 0.14); S(I.elL, 0.45 - w * 0.35); S(I.shR, 1.55 + w * 0.65, 0, -0.14); S(I.elR, 0.45 - w * 0.35);
      S(I.torso, -0.2 - w * 0.09); S(I.head, 0.05 + w * 0.07); S(I.hipL, 0.28); S(I.hipR, -0.24); knee(-0.3 - w * 0.1, -0.15); hy = -0.04 + w * 0.025; break;
    }
    case "drink": {
      const g = Math.sin(t * 8);
      handR(AT.mouth); hipHandL(); S(I.torso, 0.2); S(I.head, 0.3 + g * 0.05); hy = g * 0.006; break;
    }
    case "angry": {
      const q = Math.sin(t * 24), st = Math.max(0, Math.sin(t * 8));
      S(I.shR, 2.25 + q * 0.14, 0, 0.3); S(I.elR, 1.25 + q * 0.4); S(I.shL, -0.2, 0, -0.5 - q * 0.05); S(I.elL, 0.5);
      S(I.torso, -0.26, q * 0.07); S(I.head, 0.14, Math.sin(t * 17) * 0.18); S(I.hipL, 0.05, 0, -0.1); S(I.hipR, st * 0.75, 0, 0.1); knee(-0.1, -st * 1.2); hy = -st * 0.03; break;
    }
    case "cry": {
      const sob = Math.max(0, Math.sin(t * 9 + s));
      handL(AT.eyes); handR(AT.eyes); S(I.torso, -0.24 - sob * 0.09); S(I.head, -0.18 + sob * 0.08, Math.sin(t * 2.6) * 0.2);
      lift(sob * 0.05, sob * 0.05); knee(-0.25, -0.25); hy = -0.05 - sob * 0.02; break;
    }
    case "dance": {                                                              // bhangra: arms up, shoulders and knees pumping
      const w = Math.sin(t * 8 + s), l = Math.max(0, w), r = Math.max(0, -w);
      S(I.shL, 0.15, 0, -2.45 + w * 0.32); S(I.elL, 0.25, 0, -0.45 - l * 0.5); S(I.shR, 0.15, 0, 2.45 + w * 0.32); S(I.elR, 0.25, 0, 0.45 + r * 0.5);
      S(I.torso, -0.06, w * 0.25, w * 0.16); S(I.head, 0.05, -w * 0.2, -w * 0.24);
      S(I.hipL, l * 1.15, 0, -0.12); S(I.hipR, r * 1.15, 0, 0.12); knee(-l * 1.7 - 0.1, -r * 1.7 - 0.1); lift(l * 0.07, r * 0.07); hy = Math.abs(Math.cos(t * 8 + s)) * 0.13 - 0.04; break;
    }
    case "wave": {
      const w = Math.sin(t * 9 + s);
      S(I.shR, 0.2, 0, 2.15 + w * 0.12); S(I.elR, 0.15, 0, 0.6 + w * 0.6); S(I.shL, 0.05, 0, -0.14);
      S(I.torso, 0, 0, -0.06 + w * 0.02); S(I.head, 0.08, 0, -0.14); hy = Math.abs(w) * 0.015; break;
    }
    case "namaste": { const b = ease(pt / 0.6); namaste(); S(I.torso, -0.2 * b - Math.sin(t * 1.8 + s) * 0.03); S(I.head, -0.2 * b); break; }
    // ---- Mathura
    case "flute": {                                                             // the three-bend stance, flute at the lips
      const w = Math.sin(t * 2.2 + s);
      handR(AT.mouth); S(I.shL, 0.95, -0.55, 0.75); S(I.elL, 1.9);
      S(I.torso, 0.02, -0.1, 0.1 + w * 0.02); S(I.head, 0.04, -0.12, -0.14 + w * 0.03);
      S(I.hipL, 0, 0, -0.03); S(I.hipR, 0.3, 0, -0.3); knee(0, -0.85); hy = w * 0.012; break;
    }
    case "lift": {                                                              // one finger up, holding a hill
      const u = ease(pt / 0.6);
      S(I.shR, 0.15, 0, 0.1 + 2.95 * u); S(I.elR, 0.05); hipHandL(); S(I.torso, 0, 0, -0.08 * u); S(I.head, 0.12 * u, 0, -0.12);
      S(I.hipL, 0, 0, -0.04); S(I.hipR, 0.25, 0, -0.2); knee(0, -0.6); break;
    }
    case "sword": {
      const b = Math.sin(t * 6 + s), m = Math.min(1, (a.gait || 0) / 4), w = Math.sin(t * 10 + s), c = Math.cos(t * 10 + s);
      S(I.shR, 0.9 + b * 0.08, 0, 0.35); S(I.elR, 0.9); S(I.shL, 1.15, 0, 0.2); S(I.elL, 1.05); S(I.torso, -0.1, b * 0.08); S(I.hipL, 0.32 + w * 0.5 * m, 0, -0.1); S(I.hipR, -0.28 - w * 0.5 * m, 0, 0.1); knee(-0.3 - Math.max(0, c) * 0.7 * m, -0.2 - Math.max(0, -c) * 0.7 * m); hy = -0.03 + Math.abs(b) * 0.02; break;
    }
    case "slashUp": S(I.shR, mix(0.9, 3.35, ease(pt / 0.3)), 0, 0.2); S(I.elR, 0.6); S(I.shL, 1.3, 0, -0.2); S(I.elL, 0.7); S(I.torso, 0.3, -0.45); S(I.hipL, 0.4); S(I.hipR, -0.3); break;
    case "slash": { const u = ease(pt / 0.16); S(I.shR, mix(3.35, 0.65, u), 0, mix(0.2, -0.45, u)); S(I.elR, mix(0.6, 0.1, u)); S(I.shL, -0.2, 0, -0.6); S(I.elL, 0.6); S(I.torso, mix(0.3, -0.5, u), mix(-0.45, 0.5, u)); S(I.hipL, 0.5); S(I.hipR, -0.35); knee(-0.45, -0.2); hy = -0.07 * u; break; }
    case "grip": S(I.shR, 1.6, 0, -0.04); S(I.elR, 0.28); S(I.shL, -0.35, 0, -0.5); S(I.elL, 0.7); S(I.torso, -0.16, 0.2); S(I.hipL, 0.45); S(I.hipR, -0.35); knee(-0.35, -0.15); break;
    case "drag": { const w = Math.sin(t * 8), c = Math.cos(t * 8); S(I.shR, -0.75, 0, 0.12); S(I.elR, 0.15); S(I.shL, 0.5, 0, -0.3); S(I.elL, 0.9); S(I.torso, -0.3); S(I.hipL, w * 0.55); S(I.hipR, -w * 0.55); knee(-Math.max(0, c) * 0.9, -Math.max(0, -c) * 0.9); break; }
    case "sleep": S(I.head, -0.5, 0, 0.2); S(I.torso, -0.12); hy = -0.165; S(I.hipL, 1.15, 0, -0.13); S(I.hipR, 1.15, 0, 0.13); knee(-1.15, -1.15); S(I.shL, 0.4, 0, -0.1); S(I.shR, 0.4, 0, 0.1); S(I.elL, 0.8); S(I.elR, 0.8); break;
    // ---- Vishnu
    case "vishnu": case "discus": case "bless": {
      const br = Math.sin(t * 1.4), bless = a.pose === "bless";
      if (bless) {
        S(I.shL, 0.45 + br * 0.02, 0, -0.34); S(I.elL, 1.5);
        S(I.shR, 0.55 + br * 0.03, 0, 0.55); S(I.elR, 2.45);
      } else {
        S(I.shL, 0.12, 0, -0.34 - br * 0.02); S(I.elL, 0.25);
        S(I.shR, 0.34 + br * 0.03, 0, 0.5); S(I.elR, 1.6);
      }
      S(names.sh2L, 0.1, 0, -1.3 - br * 0.035); S(names.el2L, 0, 0, -1.6);
      if (a.pose === "discus") { S(names.sh2R, 1.65, 0, 0.35); S(names.el2R, 0.05); }
      else { S(names.sh2R, 0.1, 0, 1.3 + br * 0.035); S(names.el2R, 0, 0, 1.6); }
      S(I.head, -0.03 + br * 0.015, Math.sin(t * 0.45) * 0.09, Math.sin(t * 0.6) * 0.025);
      scl[I.torso * 3] = scl[I.torso * 3 + 2] = 1 + br * 0.012; scl[I.torso * 3 + 1] = 1 + br * 0.018;
      hy = br * 0.025; break;
    }
    case "cheer": { const k = Math.abs(Math.sin(t * 9 + s)); S(I.shL, 2.8, 0, 0.3 + k * 0.3); S(I.shR, 2.8, 0, -0.3 - k * 0.3); hy = k * 0.14; break; }
    case "bow": namaste(); S(I.torso, -0.3 - Math.max(0, Math.sin(t * 2.4 + s)) * 0.35); S(I.head, -0.15); break;
    case "watch": {
      const mood = Math.floor(t * 0.35 + s * 3) % 4;
      if (mood === 0) { const c = Math.sin(t * 15 + s); S(I.shL, 1.15, 0, 0.3 + c * 0.14); S(I.elL, 1.15); S(I.shR, 1.15, 0, -0.3 - c * 0.14); S(I.elR, 1.15); }
      else if (mood === 1) { S(I.shR, 2.7, 0, -0.2 + Math.sin(t * 8 + s) * 0.3); S(I.elR, 0.3); }
      hy = Math.max(0, Math.sin(t * 2.3 + s)) * 0.02; break;
    }
    default: S(I.torso, Math.sin(t * 1.5 + s) * 0.03);
  }
  const k = 1 - Math.exp(-20 * Math.min(dt, 0.1)), n = P.spec.nJ * 3;
  if (!a.sm) a.sm = new Float32Array(rot);
  for (let i = 3; i < n; i++) { a.sm[i] += (rot[i] - a.sm[i]) * k; rot[i] = a.sm[i]; }
  a.hy += (hy - a.hy) * k; pos[I.hips * 3 + 1] += a.hy;
  scl[I.head * 3] = scl[I.head * 3 + 1] = scl[I.head * 3 + 2] = 1.13;
  if (names.stars !== undefined) rot[I.stars * 3 + 1] = t * 7;
  if (names.skirt !== undefined) {                                               // the sari gathers over the lap when sitting
    const d = Math.min(1, Math.max(0, -a.hy / 0.29)), j = names.skirt;
    scl[j * 3 + 1] = 1 - 0.45 * d; scl[j * 3 + 2] = 1 + 0.42 * d; pos[j * 3 + 2] -= 0.1 * d;
  }
  if (names.chakra !== undefined) dressVishnu(a, t, rot, scl, names);
  const r = P.root; r.x = a.x; r.y = a.y; r.z = a.z; r.yaw = a.yaw; r.pitch = a.pitch; r.roll = a.roll; r.s = a.scale; r.sq = a.sq;
  P.write();
}

// after the arms are posed: keep what he holds upright, spin the chakra, let the shawl stream
function dressVishnu(a, t, rot, scl, names) {
  const level = (name, sh, el, spin = 0) => { const j = names[name] * 3; rot[j] = -(rot[sh * 3] + rot[el * 3]); rot[j + 1] = 0; rot[j + 2] = spin || -(rot[sh * 3 + 2] + rot[el * 3 + 2]); };
  level("chakra", names.sh2R, names.el2R, (t * 7) % (PI * 2) || 1e-4);
  level("shankha", names.sh2L, names.el2L);
  level("padma", I.shR, I.elR);
  level("padmaL", I.shL, I.elL);
  const bless = a.pose === "bless", show = (name, on) => { const j = names[name] * 3; scl[j] = scl[j + 1] = scl[j + 2] = on ? 1 : 0; };
  show("padma", !bless); show("padmaL", bless); show("gada", !bless); show("gadaRest", bless);
  const bend = [1.0, -0.15, 0.3, 0.35, 0.4];
  for (const [s, sx] of [["L", -1], ["R", 1]]) for (let k = 0; k < 5; k++) {
    const j = names["sw" + s + k] * 3, w = t * 1.7 - k * 0.85 + (sx > 0 ? 1.3 : 0);
    rot[j] = Math.sin(w * 0.8) * 0.07 * (k + 1) * 0.5 - (k ? 0 : 0.05); rot[j + 1] = 0;
    rot[j + 2] = sx * (bend[k] + Math.sin(w) * 0.11);
  }
}

// The people of the second match, Krishna against Kamsa at Mathura (Bhagavata Purana, book 10, chapters 42 to 44).
// Built with the same puppet kit as the first match; spawned by arena-actors.js before the kit is finalized.
// Parts that come and go (flute, tusk, sword, crown, chains...) are tagged and switched with pup.setTag().
import { buildHuman, humanPalette, HJ } from "./life-human.js";
import { makeRng } from "./life-util.js";

const PI = Math.PI, TAU = PI * 2, I = HJ;

const GOLD = 0xecb33a, RUBY = 0xd0102c;

// thicker limbs and a deeper chest, for wrestlers and kings
function broaden({ b, torso, shL, shR, elL, elR, hipL, hipR }, k, belly) {
  b.joints[shL].pos = [-0.2 - 0.05 * k, 0.49, 0]; b.joints[shR].pos = [0.2 + 0.05 * k, 0.49, 0];
  for (const p of b.parts) {
    if (p.shape !== "pill") continue;
    if (p.j === shL || p.j === shR || p.j === elL || p.j === elR) p.size = [p.size[0] * (1 + 0.45 * k), p.size[1], p.size[2] * (1 + 0.45 * k)];
    else if (p.j === hipL || p.j === hipR) p.size = [p.size[0] * (1 + 0.3 * k), p.size[1], p.size[2] * (1 + 0.3 * k)];
    else if (p.j === torso) p.size = [p.size[0] * (1 + 0.28 * k), p.size[1], p.size[2] * (1 + 0.25 * k)];
  }
  if (belly) b.P(torso, "sph", "m", [0, 0.14, -0.04], [0.42, 0.34, 0.34], null, "skin");
}

function softSmile(M, head) {
  for (const sx of [-1, 1]) M(head, "boxF", [sx * 0.071, 0.245, -0.14], [0.07, 0.014, 0.02], [0, 0, -sx * 0.12], "brow");
  M(head, "boxF", [0, 0.09, -0.156], [0.05, 0.013, 0.012], null, "lip");
  for (const sx of [-1, 1]) M(head, "boxF", [sx * 0.031, 0.096, -0.153], [0.02, 0.012, 0.012], [0, 0, sx * 0.6], "lip");
}

function scowl(M, head) {
  for (const sx of [-1, 1]) M(head, "boxF", [sx * 0.072, 0.245, -0.146], [0.09, 0.026, 0.028], [0, 0, sx * 0.38], "brow");
  M(head, "boxF", [0, 0.075, -0.155], [0.07, 0.02, 0.014], null, 0x4a1818);
}

function handlebar(M, head, color = "beard") {
  for (const sx of [-1, 1]) {
    M(head, "sph", [sx * 0.048, 0.11, -0.17], [0.11, 0.04, 0.045], [0, 0, -sx * 0.2], color);
    M(head, "cone", [sx * 0.125, 0.135, -0.155], [0.028, 0.09, 0.028], [0, 0, -sx * 0.7], color);
  }
}

// armlets, bangles, necklace and earrings
function jewels({ G, E, torso, head, shL, shR, elL, elR }, metal = GOLD, gem = RUBY) {
  for (const sh of [shL, shR]) G(sh, "tor", [0, -0.11, 0], [0.135, 0.04, 0.135], null, metal);
  for (const el of [elL, elR]) G(el, "tor", [0, -0.215, 0], [0.112, 0.045, 0.112], null, metal);
  G(torso, "tor", [0, 0.545, -0.005], [0.22, 0.042, 0.19], null, metal);
  E(torso, "sph", [0, 0.43, -0.145], [0.045, 0.055, 0.03], null, gem);
  for (const sx of [-1, 1]) { G(head, "tor", [sx * 0.172, 0.105, -0.01], [0.075, 0.026, 0.075], [PI / 2, sx * 0.4, 0], metal); }
}

// a long flower garland hanging to the knees
function vanamala(M, torso, colors = [0xff8a1a, 0xfff6e6, 0xe0243c, 0x239247]) {
  for (const sx of [-1, 1]) for (let i = 0; i <= 13; i++) {
    const u = i / 13, x = sx * (0.15 + Math.sin(u * PI) * 0.05) * (1 - u * u * u), y = 0.52 - 0.82 * u, z = -(0.1 + 0.075 * Math.min(1, u * 2.4) + 0.045 * u) + 0.01 * (i & 1);
    M(torso, "sph", [x, y, z], [0.055, 0.052, 0.048], null, colors[i % colors.length]);
  }
  M(torso, "sph", [0, -0.34, -0.215], [0.08, 0.09, 0.062], null, colors[2]);
}

// the peacock feather: a quill, a green fan of barbs, a bronze ring and a deep blue eye
function morPankh({ M, G, E, b, head }) {
  const f = b.J("feather", head, [0.035, 0.33, -0.06], [-0.25, 0, -0.32]);
  M(f, "cyl", [0, 0.11, 0], [0.014, 0.24, 0.014], null, 0xd8cfa0);
  for (let k = -3; k <= 3; k++) M(f, "sph", [k * 0.022, 0.2 - Math.abs(k) * 0.008, 0.004], [0.03, 0.17, 0.012], [0, 0, -k * 0.2], k & 1 ? 0x2aa05a : 0x52c46a);
  M(f, "sph", [0, 0.255, -0.004], [0.125, 0.165, 0.016], null, 0x3aaa56);
  G(f, "sph", [0, 0.262, -0.012], [0.092, 0.118, 0.014], null, 0xc08a2a);
  E(f, "sph", [0, 0.266, -0.019], [0.062, 0.082, 0.012], null, 0x12b0b8);
  E(f, "sph", [0, 0.258, -0.025], [0.036, 0.046, 0.012], null, 0x14208a);
}

// ---------------------------------------------------------------------------------------------- the two brothers
function krishnaExtra(p) {
  const { b, M, G, E, hips, torso, head } = p;
  softSmile(M, head);
  jewels(p);
  vanamala(M, torso);
  // curls, a top knot and a gold band
  for (const sx of [-1, 1]) {
    M(head, "pill", [sx * 0.15, 0.1, 0.05], [0.08, 0.22, 0.09], [0, 0, sx * 0.2], "hair");
    for (const [x, y, z] of [[0.165, 0.02, 0.04], [0.14, -0.02, 0.1], [0.155, 0.21, -0.07]]) M(head, "sph", [sx * x, y, z], [0.085, 0.085, 0.085], null, "hair");
  }
  M(head, "sph", [0, 0.02, 0.14], [0.2, 0.17, 0.12], null, "hair");
  M(head, "sph", [0, 0.37, 0.03], [0.17, 0.14, 0.17], null, "hair");
  G(head, "tor", [0, 0.292, 0.005], [0.355, 0.045, 0.355], null, GOLD);
  G(head, "tor", [0, 0.358, 0.025], [0.175, 0.032, 0.175], null, GOLD);
  E(head, "sph", [0, 0.296, -0.176], [0.045, 0.05, 0.024], null, RUBY);
  morPankh(p);
  for (const sx of [-1, 1]) M(head, "boxF", [sx * 0.012, 0.27, -0.15], [0.01, 0.062, 0.012], [0.42, 0, -sx * 0.12], 0xfff4dc);   // tilak
  // yellow silk: the gold-edged dhoti, a sash and a scarf across one shoulder
  G(hips, "tor", [0, -0.39, 0], [0.43, 0.032, 0.36], null, GOLD);
  for (let k = -2; k <= 2; k++) M(hips, "boxF", [k * 0.03, -0.19, -0.175], [0.028, 0.38, 0.012], [0.15, 0, k * 0.06], k & 1 ? "bottom*1.2" : "bottom*0.82");
  G(hips, "cyl", [0, 0.045, 0], [0.4, 0.06, 0.3], null, GOLD);
  M(torso, "box", [0.0, 0.29, -0.14], [0.075, 0.66, 0.024], [0, 0, 0.55], "scarf");
  M(torso, "box", [0.0, 0.29, 0.138], [0.075, 0.66, 0.024], [0, 0, 0.55], "scarf");
  M(torso, "box", [-0.2, 0.34, 0.13], [0.09, 0.62, 0.02], [0.12, 0, -0.06], "scarf*1.1");
  // the flute: tucked into the sash, or held to the lips
  M(hips, "cyl", [0.13, 0.09, -0.165], [0.034, 0.44, 0.034], [0, 0, -1.0], "flute", "fluteBelt");
  for (const x of [0.02, 0.24]) G(hips, "tor", [x, 0.09 + (x - 0.13) * 0.64, -0.165], [0.05, 0.02, 0.05], [0, 0, -1.0], GOLD, "fluteBelt");
  M(head, "cyl", [0.15, 0.085, -0.2], [0.036, 0.52, 0.036], [0, 0, PI / 2], "flute", "flute");
  for (const x of [-0.06, 0.12, 0.34]) G(head, "tor", [x, 0.085, -0.2], [0.052, 0.022, 0.052], [0, 0, PI / 2], GOLD, "flute");
  E(head, "sph", [0.4, 0.045, -0.2], [0.035, 0.06, 0.035], null, RUBY, "flute");
  tusk(p, 0.2);
}

// the elephant's tusk, carried into the arena over one shoulder
function tusk({ b, M, torso }, x) {
  const t = b.J("tusk", torso, [x, 0.55, 0.02], [0.45, 0, -0.55 * Math.sign(x)]);
  M(t, "pill", [0, 0.06, 0], [0.085, 0.34, 0.085], null, 0xf6eeda, "tusk");
  M(t, "pill", [0.035 * Math.sign(x), 0.28, 0], [0.065, 0.24, 0.065], [0, 0, -0.45 * Math.sign(x)], 0xf6eeda, "tusk");
  M(t, "cone", [0.1 * Math.sign(x), 0.42, 0], [0.042, 0.13, 0.042], [0, 0, -0.75 * Math.sign(x)], 0xfffaf0, "tusk");
  M(t, "tor", [0, -0.08, 0], [0.095, 0.05, 0.095], null, 0xd9a02a, "tusk");
}

function balaramaExtra(p) {
  const { b, M, G, E, hips, torso, head, shL } = p;
  broaden(p, 0.5);
  softSmile(M, head);
  jewels(p, 0xd8dde6, 0x2456e8);
  vanamala(M, torso, [0xfff6e6, 0x239247, 0xfff6e6, 0xff8a1a]);
  for (const sx of [-1, 1]) M(head, "pill", [sx * 0.152, 0.09, 0.055], [0.085, 0.22, 0.1], [0, 0, sx * 0.18], "hair");
  M(head, "sph", [0, 0.05, 0.13], [0.24, 0.2, 0.13], null, "hair");
  M(head, "sph", [0, 0.36, 0.02], [0.16, 0.13, 0.16], null, "hair");
  G(head, "tor", [0, 0.29, 0.005], [0.355, 0.055, 0.355], null, 0xd8dde6);
  E(head, "sph", [0, 0.3, -0.178], [0.05, 0.055, 0.025], null, 0x2456e8);
  G(hips, "cyl", [0, 0.045, 0], [0.42, 0.065, 0.31], null, 0xd8dde6);
  G(hips, "tor", [0, -0.39, 0], [0.44, 0.032, 0.37], null, 0xd8dde6);
  M(torso, "box", [0.0, 0.29, -0.145], [0.085, 0.66, 0.024], [0, 0, -0.55], "scarf");
  M(torso, "box", [0.0, 0.29, 0.142], [0.085, 0.66, 0.024], [0, 0, -0.55], "scarf");
  // the plough, Balarama's own weapon, resting on the left shoulder
  const pl = b.J("plough", torso, [-0.22, 0.56, 0.05], [0.5, 0, 0.3]);
  M(pl, "cyl", [0, 0.02, 0], [0.05, 0.9, 0.05], null, 0x7a4a24, "plough");
  M(pl, "box", [0.0, 0.47, -0.08], [0.065, 0.075, 0.24], [0.35, 0, 0], 0x6b4020, "plough");
  G(pl, "cone", [0.0, 0.43, -0.235], [0.08, 0.17, 0.05], [-PI / 2 - 0.35, 0, 0], 0xb8c0cc, "plough");
  G(pl, "tor", [0, 0.38, 0], [0.075, 0.035, 0.075], null, GOLD, "plough");
  tusk(p, -0.2);
}

// ---------------------------------------------------------------------------------------------- the king
function kansExtra(p) {
  const { b, M, G, E, hips, torso, head, shL, shR, handL, handR } = p;
  broaden(p, 0.7);
  scowl(M, head);
  handlebar(M, head);
  jewels(p, GOLD, 0x0fae5c);
  M(head, "sph", [0, 0.05, -0.1], [0.19, 0.09, 0.12], null, "beard");
  for (const sx of [-1, 1]) M(head, "pill", [sx * 0.15, 0.07, 0.07], [0.09, 0.24, 0.1], [0, 0, sx * 0.2], "hair");
  M(head, "sph", [0, 0.255, -0.15], [0.03, 0.075, 0.02], [0.4, 0, 0], 0xc2271a);
  // the crown (knocked off at the end)
  G(head, "cyl", [0, 0.345, 0], [0.37, 0.09, 0.37], null, GOLD, "crown");
  G(head, "tor", [0, 0.39, 0], [0.375, 0.035, 0.375], null, "gold*1.25", "crown");
  G(head, "frus", [0, 0.475, 0], [0.31, 0.15, 0.31], null, GOLD, "crown");
  G(head, "frus", [0, 0.6, 0], [0.2, 0.12, 0.2], null, "gold*1.15", "crown");
  G(head, "sph", [0, 0.695, 0], [0.09, 0.09, 0.09], null, "gold*1.3", "crown");
  for (let k = 0; k < 10; k++) { const a = (k / 10) * TAU; G(head, "cone", [Math.sin(a) * 0.17, 0.44, -Math.cos(a) * 0.17], [0.05, 0.11, 0.03], [0, -a, 0], "gold*1.2", "crown"); }
  E(head, "sph", [0, 0.47, -0.165], [0.07, 0.085, 0.03], null, "ruby*2", "crown");
  for (const sx of [-1, 1]) E(head, "sph", [sx * 0.11, 0.35, -0.155], [0.04, 0.045, 0.025], null, "emerald*1.6", "crown");
  M(head, "sph", [0, 0.29, 0.02], [0.33, 0.1, 0.33], null, "hair");
  // armour, shoulder guards, belt and a royal cape
  G(torso, "pill", [0, 0.3, -0.035], [0.4, 0.42, 0.25], null, "armour");
  G(torso, "tor", [0, 0.33, -0.162], [0.17, 0.035, 0.17], [PI / 2, 0, 0], "gold*1.3");
  E(torso, "sph", [0, 0.33, -0.17], [0.07, 0.07, 0.03], null, "ruby*1.6");
  for (const sh of [shL, shR]) { G(sh, "sph", [0, 0.015, 0], [0.19, 0.12, 0.2], null, GOLD); G(sh, "cone", [0, 0.1, 0], [0.05, 0.1, 0.05], null, "gold*1.2"); }
  G(hips, "cyl", [0, 0.045, 0], [0.48, 0.085, 0.36], null, GOLD);
  M(hips, "box", [0, -0.21, -0.19], [0.13, 0.4, 0.022], [0.15, 0, 0], "cape");
  G(hips, "boxF", [0, -0.405, -0.222], [0.14, 0.03, 0.026], [0.15, 0, 0], GOLD);
  const cape = b.J("cape", torso, [0, 0.52, 0.17], [-0.14, 0, 0]);
  M(cape, "box", [0, -0.45, 0.02], [0.52, 0.92, 0.035], null, "cape");
  G(cape, "boxF", [0, -0.91, 0.022], [0.54, 0.045, 0.045], null, GOLD);
  // the curved sword and the round shield
  const sw = b.J("sword", handR, [0, -0.04, 0]);
  M(sw, "cyl", [0, 0, 0.02], [0.05, 0.14, 0.05], [PI / 2, 0, 0], 0x3a2416, "sword");
  G(sw, "boxF", [0, 0, -0.07], [0.04, 0.17, 0.035], null, GOLD, "sword");
  G(sw, "box", [0, 0.004, -0.34], [0.022, 0.085, 0.5], null, 0xdfe6f0, "sword");
  G(sw, "box", [0, 0.04, -0.63], [0.022, 0.1, 0.2], [0.42, 0, 0], 0xdfe6f0, "sword");
  G(sw, "cone", [0, 0.11, -0.75], [0.025, 0.12, 0.09], [-PI / 2 + 0.55, 0, 0], 0xeef3ff, "sword");
  const sh = b.J("shield", handL, [-0.06, 0, 0]);
  M(sh, "sph", [0, 0, 0], [0.09, 0.46, 0.46], null, "cape*0.85", "shield");
  G(sh, "tor", [-0.02, 0, 0], [0.46, 0.04, 0.46], [0, 0, PI / 2], GOLD, "shield");
  G(sh, "sph", [-0.055, 0, 0], [0.06, 0.13, 0.13], null, "gold*1.3", "shield");
  for (const [y, z] of [[0.13, 0.11], [-0.13, 0.11], [0.13, -0.11], [-0.13, -0.11]]) G(sh, "sph", [-0.045, y, z], [0.035, 0.05, 0.05], null, GOLD, "shield");
}

// ---------------------------------------------------------------------------------------------- his wrestlers and guards
const wrestler = (bald) => (p) => {
  const { M, G, hips, torso, head } = p;
  broaden(p, 1, true);
  scowl(M, head);
  handlebar(M, head);
  M(head, "sph", [0, 0.375, 0.04], [0.11, 0.12, 0.11], null, "hair");
  if (!bald) G(head, "tor", [0, 0.28, 0.005], [0.35, 0.06, 0.35], null, "trim");
  for (const sh of [p.shL, p.shR]) G(sh, "tor", [0, -0.14, 0], [0.19, 0.07, 0.19], null, "trim");
  M(hips, "cyl", [0, 0.02, 0], [0.44, 0.12, 0.34], null, "trim");
  M(hips, "box", [0, -0.14, -0.17], [0.13, 0.28, 0.03], [0.14, 0, 0], "trim*0.85");
  M(torso, "tor", [0, 0.55, 0], [0.2, 0.05, 0.17], null, 0x3a2416);
};

function guardExtra(p) {
  const { M, G, torso, head, hips } = p;
  broaden(p, 0.4);
  scowl(M, head);
  handlebar(M, head);
  G(head, "hemi", [0, 0.28, 0], [0.37, 0.19, 0.37], null, 0xb8862e);
  G(head, "cone", [0, 0.43, 0], [0.07, 0.14, 0.07], null, GOLD);
  G(torso, "pill", [0, 0.29, -0.02], [0.4, 0.45, 0.27], null, 0x8a6a2a);
  M(hips, "cyl", [0, 0.04, 0], [0.42, 0.07, 0.32], null, 0x3a2416);
}

// ---------------------------------------------------------------------------------------------- the elders
function nandaExtra(p) {
  const { b, M, G, torso, head, handR } = p;
  softSmile(M, head);
  handlebar(M, head);
  M(head, "sph", [0, 0.04, -0.09], [0.2, 0.13, 0.14], null, "beard");
  M(torso, "box", [0.15, 0.29, -0.14], [0.11, 0.56, 0.024], [0, 0, 0.05], "scarf");
  M(torso, "box", [0.15, 0.55, 0], [0.13, 0.04, 0.29], [0, 0, -0.2], "scarf");
  const st = b.J("staff", handR, [0, -0.02, 0]);
  M(st, "cyl", [0, -0.15, -0.03], [0.04, 1.1, 0.04], null, 0x7a4a24, "staff");
  M(st, "tor", [0.055, 0.4, -0.03], [0.14, 0.05, 0.14], [PI / 2, 0, 0], 0x7a4a24, "staff");
}

function mantriExtra(p) {
  const { b, M, G, E, torso, head, handL } = p;
  for (const sx of [-1, 1]) {
    M(head, "boxF", [sx * 0.072, 0.252, -0.145], [0.06, 0.012, 0.014], [0, 0, -sx * 0.35], "brow");
    M(head, "boxF", [sx * 0.05, 0.108, -0.165], [0.08, 0.012, 0.014], [0, 0, -sx * 0.35], "beard");
  }
  M(head, "cone", [0, 0.0, -0.11], [0.09, 0.16, 0.07], [PI, 0, 0], "beard");
  M(head, "sph", [0, 0.34, 0.01], [0.36, 0.24, 0.36], null, "turban");
  M(head, "sph", [0, 0.47, 0.01], [0.24, 0.2, 0.24], null, "turban*1.12");
  E(head, "sph", [0, 0.37, -0.176], [0.05, 0.065, 0.03], null, "emerald*1.5");
  G(head, "cone", [0, 0.47, -0.15], [0.03, 0.16, 0.02], null, GOLD);
  M(torso, "boxF", [0, 0.27, -0.14], [0.05, 0.56, 0.016], null, 0xd9a02a);
  const sc = b.J("scroll", handL, [0, -0.05, -0.04]);
  M(sc, "cyl", [0, 0, 0], [0.085, 0.3, 0.085], [0, 0, PI / 2], 0xf4e6c0);
  for (const x of [-0.17, 0.17]) G(sc, "sph", [x, 0, 0], [0.055, 0.07, 0.07], null, GOLD);
}

function naradaExtra(p) {
  const { b, M, G, E, hips, torso, head } = p;
  softSmile(M, head);
  jewels(p);
  vanamala(M, torso, [0xfff6e6, 0xff8a1a]);
  M(head, "pill", [0, 0.45, 0.04], [0.14, 0.3, 0.14], null, "hair");
  M(head, "tor", [0, 0.37, 0.035], [0.18, 0.05, 0.18], null, 0xff8a1a);
  M(head, "sph", [0, 0.605, 0.04], [0.1, 0.09, 0.1], null, "hair");
  for (const sx of [-1, 1]) M(head, "boxF", [sx * 0.018, 0.275, -0.15], [0.01, 0.07, 0.012], [0.42, 0, -sx * 0.1], 0xfff4dc);
  // the veena: a gourd, a long neck and strings, held across the body
  const v = b.J("veena", torso, [0.02, 0.2, -0.24], [0, 0, 0.75]);
  M(v, "sph", [0, -0.26, 0], [0.27, 0.27, 0.19], null, 0x9a5a24);
  G(v, "tor", [0, -0.26, -0.095], [0.1, 0.022, 0.1], [PI / 2, 0, 0], GOLD);
  M(v, "cyl", [0, 0.14, -0.01], [0.055, 0.68, 0.055], null, 0x6b3a18);
  M(v, "sph", [0, 0.5, -0.01], [0.11, 0.11, 0.1], null, 0x9a5a24);
  for (const x of [-0.016, 0.016]) G(v, "boxF", [x, 0.1, -0.052], [0.004, 0.72, 0.004], null, 0xf0e0b0);
}

function devakiExtra(p) {
  const { M, G, torso, head, elL, elR } = p;
  softSmile(M, head);
  jewels(p);
  M(head, "sph", [0, 0.2, 0.14], [0.3, 0.3, 0.15], null, "hair");
  M(head, "sph", [0, 0.31, 0.05], [0.37, 0.13, 0.33], null, "bottom");           // the end of the sari over her head
  M(head, "box", [0, 0.12, 0.19], [0.34, 0.4, 0.035], [-0.12, 0, 0], "bottom");
  G(head, "tor", [0, 0.29, -0.02], [0.35, 0.022, 0.35], [0.45, 0, 0], GOLD);
  chains(p);
}

function chains({ b, M, elL, elR }) {
  for (const el of [elL, elR]) {
    b.P(el, "tor", "g", [0, -0.24, 0], [0.135, 0.07, 0.135], null, 0x6a707c, "chains");
    for (let k = 0; k < 4; k++) b.P(el, "tor", "g", [0, -0.33 - k * 0.075, -0.02], [0.075, 0.022, 0.095], [PI / 2, k & 1 ? PI / 2 : 0, 0], 0x6a707c, "chains");
  }
}

function vasudevaExtra(p) {
  const { M, G, torso, head } = p;
  softSmile(M, head);
  jewels(p);
  handlebar(M, head);
  M(head, "cone", [0, 0.0, -0.1], [0.2, 0.3, 0.14], [PI, 0, 0], "beard");
  G(head, "tor", [0, 0.29, 0.005], [0.355, 0.05, 0.355], null, GOLD);
  M(torso, "box", [0.0, 0.29, -0.14], [0.085, 0.64, 0.024], [0, 0, 0.55], "scarf");
  chains(p);
}

function ugrasenaExtra(p) {
  const { M, G, E, hips, torso, head } = p;
  softSmile(M, head);
  M(head, "cone", [0, -0.06, -0.085], [0.25, 0.46, 0.17], [PI, 0, 0], "beard");
  handlebar(M, head);
  for (const sx of [-1, 1]) M(head, "pill", [sx * 0.15, 0.06, 0.06], [0.09, 0.24, 0.1], [0, 0, sx * 0.2], "hair");
  M(torso, "boxF", [0, 0.27, -0.14], [0.06, 0.58, 0.016], null, 0xd9a02a);
  G(head, "cyl", [0, 0.35, 0], [0.34, 0.09, 0.34], null, GOLD, "crown");
  G(head, "frus", [0, 0.45, 0], [0.26, 0.11, 0.26], null, GOLD, "crown");
  G(head, "sph", [0, 0.54, 0], [0.085, 0.085, 0.085], null, "gold*1.3", "crown");
  E(head, "sph", [0, 0.4, -0.17], [0.055, 0.065, 0.028], null, "ruby*2", "crown");
}

// ---------------------------------------------------------------------------------------------- casting
const palette = (seed, more) => Object.assign(humanPalette(makeRng(seed), {}), { gold: GOLD, ruby: RUBY, emerald: 0x0fae5c }, more);
const bare = (skin) => ({ skin, arm: skin, top: skin, sleeve: skin });

/** actor(spec, palette, scale) and legged(extra) come from arena-actors.js */
export function spawnMathura(actor, legged) {
  const make = (extra, o) => buildHuman(Object.assign({ hair: "short", extra: legged(extra) }, o));

  const KRISHNA = 0x5a9cf0, krishnaSpec = make(krishnaExtra, { outfit: "dhoti" });
  const krishnaPal = palette(21, Object.assign(bare(KRISHNA), { legs: KRISHNA, foot: 0x3f7ac8, hair: 0x14100c, brow: 0x14100c, lip: 0xd0506a, bottom: 0xffc400, scarf: 0xffd21a, flute: 0xc98a3a }));
  const krishna = actor(krishnaSpec, krishnaPal, 1.8);
  const echoes = Array.from({ length: 7 }, () => actor(krishnaSpec, krishnaPal, 1.8));   // Kamsa sees him everywhere

  const FAIR = 0xf8e4d4;
  const balarama = actor(make(balaramaExtra, { outfit: "dhoti" }), palette(22, Object.assign(bare(FAIR), { legs: FAIR, foot: 0xcaa890, hair: 0x14100c, brow: 0x14100c, lip: 0xc0606a, bottom: 0x1f4fd0, scarf: 0x3d7bf0 })), 2.0);

  const kans = actor(make(kansExtra, { outfit: "dhoti" }), palette(23, {
    skin: 0xa8694a, arm: 0xa8694a, sleeve: 0x7a1220, top: 0x7a1220, legs: 0x3a1420, foot: 0x2a1408, hair: 0x14100c, beard: 0x14100c, brow: 0x100a08, bottom: 0x4a1430,
    armour: 0xb8862e, cape: 0xa3101c,
  }), 2.45);

  const CHANURA = 0x8a5238, MUSHTIKA = 0xb8785a;
  const chanura = actor(make(wrestler(true), { outfit: "shorts", hair: "none" }), palette(24, Object.assign(bare(CHANURA), { legs: CHANURA, foot: CHANURA, bottom: 0xb3201a, trim: 0xe0a020, beard: 0x1a120c, hair: 0x1a120c, brow: 0x100a08 })), 2.55);
  const mushtika = actor(make(wrestler(false), { outfit: "shorts", hair: "none" }), palette(25, Object.assign(bare(MUSHTIKA), { legs: MUSHTIKA, foot: MUSHTIKA, bottom: 0x1f6a3a, trim: 0xe06a20, beard: 0x2a1a0c, hair: 0x2a1a0c, brow: 0x1a100a })), 2.4);

  const guardSpec = make(guardExtra, { outfit: "dhoti", hair: "none" });
  const brothers = [0, 1, 2].map((i) => actor(guardSpec, palette(30 + i, Object.assign(bare(0xb07850), { legs: 0x5a3a20, bottom: [0x7a1220, 0x4a1430, 0x8a4a10][i], beard: 0x1a120c, brow: 0x100a08 })), 1.9));

  const nanda = actor(make(nandaExtra, { outfit: "kurta", hat: "turban" }), palette(41, { skin: 0xc8905e, arm: 0xf4efe0, sleeve: 0xf4efe0, top: 0xf4efe0, legs: 0xefe6d0, turban: 0xff8a18, scarf: 0x1f8a55, beard: 0xe8e4da, brow: 0xb8b4aa, hair: 0xb8b4aa }), 1.95);
  const mantri = actor(make(mantriExtra, { outfit: "robe", hair: "none" }), palette(42, { skin: 0xd09a70, arm: 0x4a1f6a, sleeve: 0x4a1f6a, top: 0x4a1f6a, bottom: 0x3a1654, trim: 0xd9a02a, turban: 0x1f7a6a, beard: 0x2a2018, brow: 0x1a120c, legs: 0x2a1040 }), 1.85);
  const narada = actor(make(naradaExtra, { outfit: "dhoti" }), palette(43, Object.assign(bare(0xf0c098), { legs: 0xf0c098, bottom: 0xff8a10, hair: 0x2a1a10, brow: 0x2a1a10, lip: 0xb0606a })), 1.75);

  const devaki = actor(make(devakiExtra, { outfit: "sari", bindi: true }), palette(44, { skin: 0xd8a070, arm: 0xd8a070, top: 0x8a1c4a, sleeve: 0x8a1c4a, bottom: 0x1f8a6a, legs: 0x17705a, trim: 0xd9a02a, hair: 0x14100c, lip: 0xb04a5a }), 1.85);
  const vasudeva = actor(make(vasudevaExtra, { outfit: "dhoti" }), palette(45, Object.assign(bare(0xc08858), { legs: 0xc08858, bottom: 0xf2ead2, scarf: 0xc8781a, beard: 0x55504a, hair: 0x3a342e, brow: 0x3a342e })), 1.95);
  const ugrasena = actor(make(ugrasenaExtra, { outfit: "robe", hair: "none" }), palette(46, { skin: 0xc8905e, arm: 0xf0e2c0, sleeve: 0xf0e2c0, top: 0xf0e2c0, bottom: 0xe6d4a8, trim: 0x8a1c30, beard: 0xf2f0ea, hair: 0xd8d4ca, brow: 0xc8c4ba, legs: 0xd8c8a0 }), 1.85);

  const list = [krishna, ...echoes, balarama, kans, chanura, mushtika, ...brothers, nanda, mantri, narada, devaki, vasudeva, ugrasena];
  return { krishna, echoes, balarama, kans, chanura, mushtika, brothers, nanda, mantri, narada, devaki, vasudeva, ugrasena, list };
}

// Humanoid rigs and poses for the life agent (owner: life agent). One configurable builder makes devotees, sari women, priests,
// kids, sadhus, chaiwalas, cyclists...; colours are palette tokens so one rig serves many individuals. Faces: two dots and a nose.
import { rig, compile } from "./life-kit.js";
import { clamp, damp, lerp, TAU } from "./life-util.js";

// fixed joint indices (the builder always creates these first, in this order)
export const HJ = { hips: 1, torso: 2, head: 3, shL: 4, elL: 5, shR: 6, elR: 7, hipL: 8, hipR: 9, handL: 10, handR: 11, stars: 12 };
const BRASS = 0xd9a02a, SILVER = 0xc9ccd2;

// o: seated, kid, outfit (sari|dhoti|kurta|shorts|robe|lungi|bare), hat (turban|cap|jata|tuft|none), hair (short|bun|none), beard, stache, belly,
//    garland, tilak, bindi, bangles, hold (plate|potHead|potHip|bell|umbrella|staff|glass|kettle|none), bike
export function buildHuman(o = {}) {
  const b = rig(), seated = !!o.seated;
  const hips = b.J("hips", 0, [0, seated ? 0.17 : o.bike ? 0.93 : 0.62, 0]);
  const torso = b.J("torso", hips, [0, 0.02, 0]);
  const head = b.J("head", torso, [0, 0.58, 0]);
  const shL = b.J("shL", torso, [-0.2, 0.5, 0]), elL = b.J("elL", shL, [0, -0.27, 0]);
  const shR = b.J("shR", torso, [0.2, 0.5, 0]), elR = b.J("elR", shR, [0, -0.27, 0]);
  const hipL = b.J("hipL", hips, [-0.095, 0, 0]), hipR = b.J("hipR", hips, [0.095, 0, 0]);
  const handL = b.J("handL", elL, [0, -0.29, 0]), handR = b.J("handR", elR, [0, -0.29, 0]);
  const stars = b.J("stars", head, [0, 0.5, 0]);
  const M = (j, s, p, z, r, c, tag) => b.P(j, s, "m", p, z, r, c, tag), G = (j, s, p, z, r, c, tag) => b.P(j, s, "g", p, z, r, c, tag), E = (j, s, p, z, r, c, tag) => b.P(j, s, "e", p, z, r, c, tag);

  // ---- legs
  if (!seated) for (const hj of [hipL, hipR]) { M(hj, "pill", [0, -0.3, 0], [0.15, 0.6, 0.15], null, "legs"); M(hj, "sph", [0, -0.585, -0.05], [0.15, 0.085, 0.26], null, "foot"); }
  else {                                                                      // cross-legged
    M(hips, "pill", [0.02, -0.04, -0.2], [0.15, 0.58, 0.15], [0, 0, Math.PI / 2 + 0.12], "legs"); M(hips, "pill", [-0.02, -0.04, -0.27], [0.15, 0.58, 0.15], [0, 0, Math.PI / 2 - 0.12], "legs");
    M(hips, "sph", [-0.3, -0.07, -0.24], [0.17, 0.15, 0.17], null, "legs"); M(hips, "sph", [0.3, -0.07, -0.3], [0.17, 0.15, 0.17], null, "legs");
    M(hips, "sph", [0.12, -0.08, -0.3], [0.13, 0.08, 0.2], null, "foot"); M(hips, "sph", [-0.12, -0.08, -0.36], [0.13, 0.08, 0.2], null, "foot");
  }
  // ---- torso
  M(torso, "pill", [0, 0.27, 0], [0.37, 0.64, 0.26], null, "top");
  if (o.belly) M(torso, "sph", [0, 0.12, -0.05], [0.4, 0.36, 0.34], null, o.outfit === "bare" ? "skin" : "top");
  // ---- arms
  for (const [sh, el, hd] of [[shL, elL, handL], [shR, elR, handR]]) {
    M(sh, "pill", [0, -0.15, 0], [0.105, 0.36, 0.105], null, "sleeve"); M(el, "pill", [0, -0.14, 0], [0.09, 0.33, 0.09], null, "arm"); M(hd, "sph", [0, -0.02, 0], [0.105, 0.105, 0.105], null, "skin");
    if (o.bangles) G(el, "tor", [0, -0.22, 0], [0.105, 0.035, 0.105], null, BRASS);
  }
  // ---- head
  M(head, "sph", [0, 0.17, 0], [0.32, 0.34, 0.32], null, "skin");
  for (const sx of [-1, 1]) { M(head, "sph", [sx * 0.07, 0.2, -0.136], [0.056, 0.06, 0.04], null, "eyeW"); M(head, "sph", [sx * 0.07, 0.198, -0.152], [0.032, 0.038, 0.024], null, "dark"); }
  M(head, "sph", [0, 0.15, -0.165], [0.058, 0.055, 0.06], null, "skin*0.93");
  M(head, "sph", [-0.158, 0.17, 0.0], [0.045, 0.085, 0.06], null, "skin*0.95"); M(head, "sph", [0.158, 0.17, 0.0], [0.045, 0.085, 0.06], null, "skin*0.95");
  if (o.hair !== "none" && o.hat !== "turban" && o.hat !== "cap") M(head, "sph", [0, 0.235, 0.035], [0.345, 0.25, 0.345], null, "hair");
  if (o.hair === "bun") M(head, "sph", [0, 0.24, 0.17], [0.13, 0.13, 0.13], null, "hair");
  if (o.hair === "long") M(head, "pill", [0, 0.07, 0.15], [0.26, 0.4, 0.1], null, "hair");
  if (o.tilak) M(head, "sph", [0, 0.255, -0.15], [0.036, 0.036, 0.03], null, "red");
  if (o.bindi) M(head, "sph", [0, 0.25, -0.152], [0.032, 0.032, 0.03], null, "red");
  if (o.stache) M(head, "box", [0, 0.118, -0.16], [0.1, 0.022, 0.03], null, "hair");
  if (o.beard) { const sh = o.beard === "short"; M(head, "cone", [0, sh ? 0.04 : 0.0, -0.075], sh ? [0.18, 0.2, 0.14] : [0.22, 0.34, 0.17], [Math.PI, 0, 0], "beard"); M(head, "sph", [0, 0.105, -0.12], [0.17, 0.08, 0.1], null, "beard"); }
  if (o.hat === "turban") { M(head, "sph", [0, 0.27, 0.0], [0.385, 0.25, 0.385], null, "turban"); G(head, "tor", [0, 0.2, -0.02], [0.37, 0.05, 0.37], null, BRASS); M(head, "sph", [0.05, 0.35, -0.06], [0.1, 0.1, 0.1], null, "turban*1.15"); }
  if (o.hat === "cap") { M(head, "cyl", [0, 0.335, 0.0], [0.27, 0.11, 0.27], null, "turban"); M(head, "tor", [0, 0.3, 0], [0.3, 0.04, 0.3], null, "turban*0.85"); }
  if (o.hat === "jata") { M(head, "sph", [0, 0.235, 0.03], [0.355, 0.27, 0.355], null, "hair"); M(head, "pill", [0.0, 0.46, 0.03], [0.2, 0.34, 0.2], null, "hair"); M(head, "tor", [0, 0.36, 0.03], [0.22, 0.05, 0.22], null, "flower"); }
  if (o.hat === "tuft") { M(head, "sph", [0, 0.345, 0.05], o.pandit ? [0.085, 0.1, 0.085] : [0.06, 0.07, 0.06], null, "hair"); if (o.pandit) M(head, "sph", [0, 0.31, 0.1], [0.07, 0.07, 0.07], null, "hair"); }
  if (o.flowerHair) M(head, "sph", [0.11, 0.3, -0.03], [0.07, 0.06, 0.07], null, "flower");
  // ---- outfit
  const out = o.outfit || "kurta";
  if (out === "sari") {
    M(hips, "frus", [0, -0.22, 0], [0.52, 0.54, 0.45], null, "bottom"); M(hips, "tor", [0, -0.46, 0], [0.5, 0.05, 0.435], null, "trim");
    M(torso, "box", [-0.01, 0.3, -0.14], [0.17, 0.7, 0.045], [0, 0, 0.5], "bottom"); M(torso, "box", [-0.01, 0.3, -0.163], [0.035, 0.7, 0.012], [0, 0, 0.5], "trim");          // pallu across the chest
    M(torso, "box", [-0.12, 0.05, 0.145], [0.25, 0.8, 0.04], [0, 0, 0.04], "bottom*0.92"); M(torso, "box", [-0.12, -0.33, 0.147], [0.25, 0.05, 0.045], null, "trim");
  } else if (out === "dhoti" || out === "lungi") {
    M(hips, "frus", [0, -0.19, 0], [0.45, 0.46, 0.38], null, "bottom"); M(hips, "sph", [0, -0.04, -0.2], [0.14, 0.14, 0.12], null, "bottom"); M(hips, "tor", [0, 0.03, 0], [0.4, 0.05, 0.31], null, out === "lungi" ? "trim" : "bottom*0.85");
  } else if (out === "shorts") M(hips, "frus", [0, -0.08, 0], [0.34, 0.22, 0.26], null, "bottom");
  else if (out === "robe") { M(hips, "frus", [0, -0.2, 0], [0.62, 0.74, 0.52], null, "bottom"); M(torso, "box", [0, 0.28, -0.13], [0.18, 0.62, 0.05], [0, 0, 0.0], "trim*0.85"); }
  else if (out === "kurta") { M(hips, "frus", [0, -0.1, 0], [0.42, 0.34, 0.31], null, "top"); }
  // ---- pandit: angavastram (shawl) with a gold border, yajnopavita (sacred thread), tilak, round glasses, palm-leaf manuscript (joint "ms")
  if (o.pandit) {
    const pd = o.pandit;
    M(torso, "box", [-0.19, 0.55, 0.0], [0.21, 0.09, 0.31], [0, 0, 0.25], "accent");
    M(torso, "box", [-0.17, 0.25, -0.145], [0.13, 0.66, 0.04], [0, 0, 0.05], "accent"); M(torso, "box", [-0.17, -0.07, -0.152], [0.136, 0.04, 0.045], null, "accent2");
    M(torso, "box", [-0.17, 0.2, 0.145], [0.14, 0.72, 0.04], [0, 0, 0.04], "accent*0.92"); M(torso, "box", [-0.17, -0.18, 0.152], [0.146, 0.04, 0.045], null, "accent2");
    M(torso, "cyl", [0.0, 0.3, -0.137], [0.014, 0.8, 0.014], [0, 0, 0.5], "white");
    M(hips, "tor", [0, -0.41, 0], [0.47, 0.045, 0.4], null, "accent");
    if (pd.tilak === "vaishnava") { for (const sx of [-1, 1]) M(head, "box", [sx * 0.03, 0.255, -0.143], [0.016, 0.085, 0.012], [0.42, 0, 0], "white"); M(head, "box", [0, 0.255, -0.146], [0.012, 0.075, 0.012], [0.42, 0, 0], "red"); }
    else { for (let k = 0; k < 3; k++) { const y = 0.222 + k * 0.021, z = -(Math.sqrt(Math.max(0.0004, 0.0256 - 0.0009 - (y - 0.17) * (y - 0.17))) + 0.003); M(head, "box", [0, y, z], [0.095, 0.011, 0.012], [0.45, 0, 0], "white"); } M(head, "sph", [0, 0.262, -0.1245], [0.022, 0.022, 0.016], null, "red"); }
    if (pd.glasses) {
      for (const sx of [-1, 1]) { M(head, "tor", [sx * 0.072, 0.2, -0.153], [0.088, 0.02, 0.088], [Math.PI / 2, 0, 0], "rim"); M(head, "box", [sx * 0.124, 0.205, -0.085], [0.011, 0.011, 0.15], [0, sx * 0.55, 0], "rim"); }
      M(head, "box", [0, 0.205, -0.157], [0.04, 0.011, 0.011], null, "rim");
    }
    const ms = b.J("ms", torso, [0, 0.37, -0.3], [0.7, 0, 0]);
    M(ms, "box", [0, -0.024, 0], [0.4, 0.016, 0.105], null, "wood"); M(ms, "box", [0, 0.026, 0], [0.4, 0.016, 0.105], null, "wood");
    for (let k = 0; k < 4; k++) M(ms, "box", [0, -0.011 + k * 0.0075, 0], [0.37, 0.006, 0.095], null, k % 2 ? "leaf2" : "leaf");
    M(ms, "box", [0.115, 0.0, 0], [0.014, 0.07, 0.118], null, "cord"); M(ms, "sph", [0.115, 0.045, 0.062], [0.026, 0.026, 0.026], null, "cord");
  }
  // ---- jewellery
  if (o.garland) { M(torso, "tor", [0, 0.44, -0.04], [0.36, 0.085, 0.3], [0.4, 0, 0], "flower"); M(torso, "sph", [0, 0.18, -0.22], [0.085, 0.085, 0.085], null, "flower*0.9"); }
  if (o.beads) G(torso, "tor", [0, 0.45, -0.04], [0.31, 0.04, 0.27], [0.3, 0, 0], 0x5a3a22);

  // ---- things in hands
  const hold = o.hold || "none";
  if (hold === "plate") {
    const f = b.J("flame", torso, [0, 0.49, -0.5]);
    G(torso, "cyl", [0, 0.41, -0.5], [0.36, 0.028, 0.36], null, BRASS); G(torso, "tor", [0, 0.425, -0.5], [0.37, 0.04, 0.37], null, BRASS);
    M(torso, "hemi", [0, 0.445, -0.5], [0.11, 0.055, 0.11], null, "clay"); E(f, "cone", [0, 0.045, 0], [0.05, 0.12, 0.05], null, "flame*3.2", "flame");
    const pet = [0xff9a1a, 0xffc21a, 0xff7a1a, 0xffd23a, 0xff9a1a, 0xffc21a];
    for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU + 0.3; M(torso, "sph", [Math.cos(a) * 0.125, 0.445, -0.5 + Math.sin(a) * 0.125], [0.07, 0.04, 0.07], null, pet[k]); }
  } else if (hold === "potHead") {
    M(head, "tor", [0, 0.345, 0], [0.22, 0.06, 0.22], null, "trim");
    G(head, "sph", [0, 0.5, 0], [0.3, 0.27, 0.3], null, BRASS); G(head, "cyl", [0, 0.655, 0], [0.15, 0.08, 0.15], null, BRASS); G(head, "tor", [0, 0.7, 0], [0.19, 0.045, 0.19], null, BRASS);
  } else if (hold === "potHip") {
    G(hips, "sph", [-0.33, 0.12, -0.26], [0.27, 0.25, 0.27], null, BRASS); G(hips, "cyl", [-0.33, 0.265, -0.26], [0.14, 0.07, 0.14], null, BRASS); G(hips, "tor", [-0.33, 0.3, -0.26], [0.17, 0.04, 0.17], null, BRASS);
  } else if (hold === "bell") {
    const bl = b.J("bell", handR, [0, -0.04, 0]);
    G(bl, "cyl", [0, -0.01, 0], [0.032, 0.11, 0.032], null, BRASS); G(bl, "frus", [0, -0.12, 0], [0.15, 0.13, 0.15], null, BRASS); G(bl, "sph", [0, -0.2, 0], [0.04, 0.04, 0.04], null, 0x6a4a1a);
    const lp = b.J("lamp", handL, [0, -0.04, 0]);                         // aarti lamp in the other hand
    G(lp, "cyl", [0, 0.0, 0], [0.2, 0.025, 0.2], null, BRASS); M(lp, "hemi", [0, 0.03, 0], [0.07, 0.04, 0.07], null, "clay"); E(lp, "cone", [0, 0.09, 0], [0.04, 0.1, 0.04], null, "flame*3.2", "flame");
  } else if (hold === "umbrella") {
    const u = b.J("umb", torso, [0.27, 0.36, -0.44], [0.42, 0, 0.25]);
    M(u, "cyl", [0, 0.45, 0], [0.024, 1.15, 0.024], null, "wood", "umbO"); M(u, "hemi", [0, 1.07, 0], [1.2, 0.5, 1.2], null, "umbrella", "umbO"); M(u, "tor", [0, 1.0, 0], [1.2, 0.045, 1.2], null, "umbrella*0.7", "umbO"); M(u, "cone", [0, 1.36, 0], [0.04, 0.12, 0.04], null, "wood", "umbO");
    M(u, "tor", [0, -0.1, 0], [0.09, 0.03, 0.09], [Math.PI / 2, 0, 0], "wood", "umbO");
    const uc = b.J("umbC", handR, [0, -0.02, 0]);                        // furled: carried like a cane when it is not raining
    M(uc, "cyl", [0, -0.3, 0], [0.026, 0.62, 0.026], null, "wood", "umbC"); M(uc, "cone", [0, -0.34, 0], [0.085, 0.58, 0.085], [Math.PI, 0, 0], "umbrella", "umbC"); M(uc, "tor", [0, 0.0, 0], [0.08, 0.03, 0.08], [Math.PI / 2, 0, 0], "wood", "umbC");
  } else if (hold === "staff") {
    const s = b.J("staff", torso, [0.24, 0.09, -0.35]);
    M(s, "cyl", [0, 0.13, 0], [0.04, 1.7, 0.04], null, "wood");
    if (o.trident) { M(s, "cyl", [0, 1.0, 0], [0.03, 0.2, 0.03], null, "wood"); M(s, "cone", [0, 1.17, 0], [0.06, 0.2, 0.04], null, "wood"); G(s, "tor", [0, 0.92, 0], [0.12, 0.04, 0.12], null, BRASS); }
  } else if (hold === "glass") {
    const gl = b.J("glass", handL, [0, -0.02, 0]);
    M(gl, "cyl", [0, 0.03, 0], [0.058, 0.09, 0.058], null, 0xd8e4ea); E(gl, "cyl", [0, 0.045, 0], [0.046, 0.05, 0.046], null, 0xe08a2a);
  } else if (hold === "kettle") {
    const k = b.J("kettle", handR, [0, -0.04, 0]);
    G(k, "cyl", [0, -0.12, 0], [0.24, 0.2, 0.24], null, SILVER); G(k, "sph", [0, -0.02, 0], [0.1, 0.07, 0.1], null, SILVER); G(k, "cone", [0.18, -0.1, 0], [0.07, 0.2, 0.07], [0, 0, -1.0], SILVER); G(k, "tor", [0, -0.06, 0], [0.2, 0.03, 0.2], [Math.PI / 2, 0, 0], SILVER);
    const gl = b.J("glass", handL, [0, -0.02, 0]); M(gl, "cyl", [0, 0.03, 0], [0.058, 0.09, 0.058], null, 0xd8e4ea); E(gl, "cyl", [0, 0.045, 0], [0.046, 0.05, 0.046], null, 0xe08a2a);
    b.J("pour", elR, [0, 0, 0]);
  }
  // ---- chai towel
  if (o.towel) M(torso, "box", [0.17, 0.46, 0.0], [0.12, 0.34, 0.2], [0, 0, 0.15], "trim");
  // ---- bicycle
  if (o.bike) {
    const bk = b.J("bike", 0, [0, 0, 0]), wF = b.J("wheelF", bk, [0, 0.34, -0.62]), wR = b.J("wheelR", bk, [0, 0.34, 0.55]), hb = b.J("bars", bk, [0, 0.95, -0.5]), cr = b.J("crank", bk, [0, 0.3, 0.02]);
    for (const w of [wF, wR]) { M(w, "tor", [0, 0, 0], [0.68, 0.06, 0.68], [0, 0, Math.PI / 2], "tyre"); M(w, "cyl", [0, 0, 0], [0.04, 0.06, 0.04], [0, 0, Math.PI / 2], "frame"); for (let k = 0; k < 3; k++) M(w, "box", [0, 0, 0], [0.015, 0.6, 0.015], [k * 1.047, 0, 0], "frame"); }
    M(bk, "pillL", [0, 0.55, 0.28], [0.045, 0.85, 0.045], [-1.0, 0, 0], "frame"); M(bk, "pillL", [0, 0.62, -0.18], [0.045, 0.7, 0.045], [0.5, 0, 0], "frame"); M(bk, "pillL", [0, 0.36, 0.28], [0.04, 0.7, 0.04], [1.45, 0, 0], "frame");
    M(hb, "cyl", [0, 0, 0], [0.5, 0.03, 0.03], [0, 0, Math.PI / 2], "frame"); M(bk, "pillL", [0, 0.65, -0.52], [0.04, 0.6, 0.04], [0.28, 0, 0], "frame");
    M(bk, "box", [0, 0.88, 0.2], [0.13, 0.05, 0.26], null, "dark"); M(cr, "cyl", [0, 0, 0], [0.04, 0.05, 0.04], [0, 0, Math.PI / 2], "frame");
    G(hb, "sph", [0.28, 0.01, 0], [0.06, 0.06, 0.06], null, BRASS); E(hb, "sph", [0, -0.05, -0.08], [0.09, 0.09, 0.09], null, "lamp*3");
    M(bk, "box", [0, 0.98, 0.5], [0.3, 0.22, 0.26], null, "basket");
  }
  // ---- dizzy stars (shown while lying dazed)
  if (!o.pandit) for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU; E(stars, "sph", [Math.cos(a) * 0.22, Math.sin(k * 2.0) * 0.03, Math.sin(a) * 0.22], [0.075, 0.075, 0.075], null, "star*3", "stars"); }
  // ---- character-specific parts and joints (see life-cameos.js)
  if (o.extra) o.extra({ b, M, G, E, hips, torso, head, shL, elL, shR, elR, hipL, hipR, handL, handR });
  return compile(b);
}

// ------------------------------------------------------------------------------------------------ palettes
export const SKINS = [0x8a5a3c, 0x7a4b32, 0x9b6a45, 0xb07a4f, 0x6d4430, 0xa06c46, 0x92603f];
export const SARIS = [0xd81b60, 0xff8f00, 0x00a86b, 0x2c5be0, 0x00b4c0, 0x8e44d6, 0xe53935, 0xffc400, 0xff5c8a, 0x16a34a];
export const SHIRTS = [0xff8a1f, 0xe9e2cc, 0x6fa3e8, 0x44b56a, 0xe9c000, 0xc2271a, 0xa88be0, 0xf06292];
export function humanPalette(rng, o = {}) {
  const skin = o.skin || rng.pick(SKINS), sari = o.cloth || rng.pick(SARIS), shirt = o.cloth || rng.pick(SHIRTS);
  const woman = o.outfit === "sari";
  const p = {
    skin, hair: o.grey ? 0xcfc9bc : 0x16110d, beard: 0xe9e4d8, top: woman ? rng.pick(SARIS) : shirt, bottom: woman ? sari : (o.bottom !== undefined ? o.bottom : 0xf1ecdc), trim: woman ? 0xffd54a : rng.pick([0xc2271a, 0x2c5be0, 0xffd54a]),
    legs: woman || o.outfit === "dhoti" || o.outfit === "lungi" || o.outfit === "shorts" || o.outfit === "robe" ? skin : (o.legs || 0xe6dfc8), foot: o.shoes || skin, dark: 0x120d0a, red: 0xc2271a, flower: 0xff9a1a, clay: 0xb5532a, flame: 0xffa43a,
    turban: rng.pick([0xc2271a, 0xff8a1f, 0xffc21a, 0xe0407a, 0xefe9d6]), wood: 0x6b4a2a, umbrella: rng.pick([0xc2271a, 0xffd60a, 0x2c5be0, 0xff8a1f]), tyre: 0x1a1a1a, frame: rng.pick([0x1b1b1b, 0xc2271a, 0x2c5be0]),
    lamp: 0xffe2a0, star: 0xffe45a, basket: 0xb88a4a, eyeW: 0xf0ece0, white: 0xf2eee2, accent: 0xc2271a, accent2: 0xffd54a, leaf: 0xe8d9a0, leaf2: 0xd2bf80, cord: 0xb3202a, rim: 0x2a2018,
  };
  p.sleeve = o.longSleeves ? p.top : (woman ? p.top : o.bare ? skin : p.top); p.arm = o.longSleeves ? p.top : skin;
  if (o.bare) p.top = skin;
  return Object.assign(p, o.pal || {});
}

// ------------------------------------------------------------------------------------------------ posing
// Writes joint angles into the puppet from the agent's animation variables:
//   a.wk walk amount (0..1.3), a.ph gait phase, a.look head yaw, a.state, a.st, a.t time, a.def.hold ("plate", "potHead", ...)
const I = HJ, X = 0, Y = 1, Z = 2;
const set = (rot, j, x, y, z) => { rot[j * 3] = x; rot[j * 3 + 1] = y; rot[j * 3 + 2] = z; };

// Talking body language (life-talk.js sets a.convo.g / gt). Only hands that are not carrying something move; the head always does.
// Gesture ids: 0 rest, 1 open palm, 2 both hands, 3 pointing the way, 4 hand on heart, 5 namaste, 6 raised finger, 7 laugh, 8 head wobble, 9 listening
const FREE_R = { none: 1, potHip: 1, glass: 1 }, FREE_L = { none: 1, potHead: 1, umbrella: 1, staff: 1 };
function chatPose(a, rot, t) {
  const c = a.convo, g = c.g, R = !!FREE_R[a.hold], L = !!FREE_L[a.hold], both = R && L, bob = Math.sin(c.gt * 7) * 0.12;
  const armR = (x, z, e) => { if (R) { set(rot, I.shR, x, 0, z); set(rot, I.elR, e, 0, 0); } else if (L) { set(rot, I.shL, x, 0, -z); set(rot, I.elL, e, 0, 0); } };
  const hx = I.head * 3, hz = I.head * 3 + 2;
  rot[hz] += Math.sin(t * 1.1 + a.t0) * 0.03;
  if (g === 1) armR(0.75, 0.28, 1.35 + bob);
  else if (g === 2) { if (both) { set(rot, I.shR, 0.55, 0, 0.26 + bob); set(rot, I.elR, 1.35 + bob, 0, 0); set(rot, I.shL, 0.55, 0, -0.26 + bob); set(rot, I.elL, 1.35 - bob, 0, 0); } else armR(0.7, 0.4, 1.2 + bob); }
  else if (g === 3) { armR(1.45, 0.55, 0.15 + bob * 0.4); rot[I.torso * 3 + 1] -= 0.18; }
  else if (g === 4) { armR(0.5, -0.42, 1.95 + bob * 0.3); rot[hx] -= 0.1; }
  else if (g === 5) {
    if (both) { set(rot, I.shL, 0.55, 0, 0.52); set(rot, I.shR, 0.55, 0, -0.52); set(rot, I.elL, 2.05, 0, 0); set(rot, I.elR, 2.05, 0, 0); }
    rot[hx] -= 0.2 * Math.sin(clamp(c.gt / c.dur, 0, 1) * Math.PI); rot[I.torso * 3] -= 0.1;
  } else if (g === 6) { armR(1.2, 0.22, 1.75 + bob * 0.6); rot[hz] += bob * 0.5; }
  else if (g === 7) {
    const h = Math.abs(Math.sin(c.gt * 10)) * Math.max(0, 1 - c.gt / 1.6);
    rot[I.torso * 3] += 0.14 * h; rot[hx] += 0.22 * h; a.pup.pos[I.hips * 3 + 1] += 0.025 * h;
    if (both) { set(rot, I.shR, 0.5, 0, 0.3); set(rot, I.elR, 1.5 + h * 0.3, 0, 0); }
  } else if (g === 8) rot[hz] += Math.sin(c.gt * 8.5) * 0.19;
  else if (g === 9) { rot[hx] += Math.sin(c.gt * 6) * 0.11 * Math.max(0, 1 - c.gt / 1.8); rot[hz] += 0.09; }
  // a chaiwala not busy pouring holds his glass out to you now and then
  if (a.hold === "kettle") { set(rot, I.shR, 0.5, 0, 0.2); set(rot, I.elR, 0.6, 0, 0); set(rot, I.shL, g === 1 || g === 2 ? 1.15 : 0.7, 0, -0.2); set(rot, I.elL, g === 1 || g === 2 ? 0.75 : 1.3, 0, 0); }
}

export function poseHuman(a, env, dt) {
  const P = a.pup, rot = P.rot, pos = P.pos, scl = P.scl, t = a.t, hold = a.hold, wk = a.wk, ph = a.ph, kid = a.kid;
  P.resetPose();
  const sw = Math.sin(ph), fl = wk * (a.def.stride || 1);
  const seated = a.seated;
  // stance + gait
  if (!seated) {
    rot[I.hipL * 3] = sw * 0.66 * fl; rot[I.hipR * 3] = -sw * 0.66 * fl;
    pos[I.hips * 3 + 1] += (1 - Math.abs(sw)) * 0.034 * wk - a.crouch * 0.32;
    rot[I.hips * 3 + 2] = sw * 0.045 * wk; rot[I.torso * 3 + 1] = -sw * 0.13 * wk; rot[I.torso * 3] = -0.05 * wk + a.crouch * 0.5;
    if (a.bike) { rot[I.hipL * 3] = -1.0 + Math.sin(ph * 1.6) * 0.5; rot[I.hipR * 3] = -1.0 - Math.sin(ph * 1.6) * 0.5; rot[I.torso * 3] = -0.35; }
  } else rot[I.torso * 3] = Math.sin(t * 0.9 + a.t0) * 0.02;
  // breathing + idle sway
  const br = Math.sin(t * 1.7 + a.t0);
  scl[I.torso * 3] = scl[I.torso * 3 + 2] = 1 + br * 0.012; scl[I.torso * 3 + 1] = 1 + br * 0.02;
  { const hs = kid ? 1.3 : 1.13; scl[I.head * 3] = scl[I.head * 3 + 1] = scl[I.head * 3 + 2] = hs; }
  // arms: swing, then holds override
  const aw = 0.5 * wk;
  set(rot, I.shL, -sw * aw, 0, -0.07 - 0.05 * wk); set(rot, I.shR, sw * aw, 0, 0.07 + 0.05 * wk);
  set(rot, I.elL, 0.12 + 0.28 * wk * (0.5 + 0.5 * Math.max(0, sw)), 0, 0); set(rot, I.elR, 0.12 + 0.28 * wk * (0.5 + 0.5 * Math.max(0, -sw)), 0, 0);
  if (hold === "plate") { set(rot, I.shL, 1.0, 0, 0.14); set(rot, I.shR, 1.0, 0, -0.14); set(rot, I.elL, 0.85, 0, 0); set(rot, I.elR, 0.85, 0, 0); rot[I.hips * 3 + 1] = 0; }
  else if (hold === "potHead") { set(rot, I.shR, 3.0, 0, -0.2); set(rot, I.elR, 0.15, 0, 0); pos[I.hips * 3 + 1] += 0; }
  else if (hold === "potHip") { set(rot, I.shL, 0.35, 0, -0.5); set(rot, I.elL, 1.15, 0, 0); }
  else if (hold === "bell") { set(rot, I.shR, 1.0, 0, -0.12); set(rot, I.elR, 1.1 + Math.sin(t * 13) * 0.42 * a.work, 0, 0); set(rot, I.shL, 1.0, 0, 0.1); set(rot, I.elL, 1.2, 0, 0); const bj = P.spec.names.bell; if (bj) rot[bj * 3 + 2] = Math.sin(t * 13 + 1) * 0.5 * a.work; }
  else if (hold === "umbrella") {
    const k = a.umbAmt, u = P.spec.names.umb;                       // 0 = furled and carried like a cane, 1 = open over the head (rain)
    rot[I.shR * 3] = lerp(rot[I.shR * 3], 0.75, k); rot[I.shR * 3 + 2] = lerp(rot[I.shR * 3 + 2], 0.22, k); rot[I.elR * 3] = lerp(rot[I.elR * 3], 1.05, k);
    if (u) { rot[u * 3] = 0.42 + Math.sin(t * 1.3 + a.t0) * 0.02; rot[u * 3 + 2] = 0.25; const sc = 0.25 + 0.75 * k; scl[u * 3] = scl[u * 3 + 2] = sc; scl[u * 3 + 1] = 0.55 + 0.45 * k; }
    if (a.umbShown !== (k > 0.05)) { a.umbShown = k > 0.05; P.setTag("umbO", a.umbShown); P.setTag("umbC", !a.umbShown); }
  }
  else if (hold === "staff") { set(rot, I.shR, 0.45, 0, 0.08); set(rot, I.elR, 0.5, 0, 0); }
  else if (hold === "glass") { set(rot, I.shL, 0.85, 0, -0.12); set(rot, I.elL, 1.55 + Math.sin(t * 0.7 + a.t0) * 0.08, 0, 0); }
  else if (hold === "kettle") {
    const pour = a.work, k = Math.max(0, Math.sin(t * 0.9 + a.t0) * 1.6 + 0.35); a.pourAmt = clamp(k, 0, 1) * pour;
    set(rot, I.shR, 1.0 + a.pourAmt * 1.2, 0, 0.3); set(rot, I.elR, 0.9 + a.pourAmt * 0.4, 0, 0); const kj = P.spec.names.kettle; if (kj) rot[kj * 3 + 2] = -a.pourAmt * 0.9;
    set(rot, I.shL, 0.9 - a.pourAmt * 0.1, 0, -0.35); set(rot, I.elL, 1.5, 0, 0);
  }
  if (a.coverAmt > 0.01 && hold === "none") {                       // no umbrella in the rain: a hand over the head and a quicker step
    const k = a.coverAmt; rot[I.shR * 3] = lerp(rot[I.shR * 3], 2.64, k); rot[I.shR * 3 + 2] = lerp(rot[I.shR * 3 + 2], -0.18, k); rot[I.elR * 3] = lerp(rot[I.elR * 3], 0.52, k);
    rot[I.torso * 3] -= 0.1 * k;
  }
  // reactions (smoothed afterwards)
  const st = a.state;
  if (st === "watch" || (a.waving > 0.01)) {
    const w = a.waving, wv = Math.sin(t * 11);
    set(rot, I.shR, 0.0 * (1 - w) + 0.2 * w, 0, (0.07) * (1 - w) + 2.45 * w); set(rot, I.elR, 0.12 * (1 - w) + 0.15 * w, 0, 0.6 * w * (0.4 + 0.6 * wv));
    rot[I.head * 3 + 2] = 0.1 * w;
  }
  if (st === "startle") {
    const u = clamp(a.st, 0, 1), up = Math.sin(clamp(u * 3, 0, 1) * Math.PI * 0.5);
    set(rot, I.shL, 2.2 * up, 0, 0.5 * up); set(rot, I.shR, 2.2 * up, 0, -0.5 * up); set(rot, I.elL, 0.3, 0, 0); set(rot, I.elR, 0.3, 0, 0); rot[I.torso * 3] = 0.18 * up; rot[I.head * 3] = -0.25 * up;
  } else if (st === "cheer") {
    const b2 = Math.abs(Math.sin(t * 8 + a.t0));
    set(rot, I.shL, 2.8, 0, 0.35 + b2 * 0.3); set(rot, I.shR, 2.8, 0, -0.35 - b2 * 0.3); set(rot, I.elL, 0.3, 0, 0); set(rot, I.elR, 0.3, 0, 0);
    rot[I.hipL * 3] = Math.sin(t * 8 + a.t0) * 0.3; rot[I.hipR * 3] = -Math.sin(t * 8 + a.t0) * 0.3;
  } else if (st === "chat" && a.convo) {
    chatPose(a, rot, t);
  } else if (st === "duck") {
    set(rot, I.shL, 2.7, 0, -0.4); set(rot, I.shR, 2.7, 0, 0.4); set(rot, I.elL, 1.9, 0, 0); set(rot, I.elR, 1.9, 0, 0); rot[I.torso * 3] = -0.5; rot[I.head * 3] = -0.3;
    rot[I.hipL * 3] = -0.6; rot[I.hipR * 3] = -0.4; pos[I.hips * 3 + 1] -= 0.14;
  } else if (st === "pray") {
    const bow = (Math.sin(t * 0.55 + a.t0) * 0.5 + 0.5) * a.work;
    set(rot, I.shL, 0.55, 0, 0.52); set(rot, I.shR, 0.55, 0, -0.52); set(rot, I.elL, 2.05, 0, 0); set(rot, I.elR, 2.05, 0, 0); rot[I.torso * 3] = -0.08 - bow * 0.5; rot[I.head * 3] = -0.1 - bow * 0.2;
  } else if (st === "dust") {
    const sw2 = Math.sin(t * 16);
    set(rot, I.shL, 0.7, 0, 0.3); set(rot, I.shR, 0.7, 0, -0.3); set(rot, I.elL, 1.2 + sw2 * 0.4, 0, 0); set(rot, I.elR, 1.2 - sw2 * 0.4, 0, 0); rot[I.torso * 3] = -0.25; rot[I.head * 3] = -0.2;
  } else if (st === "bumped" && a.bump) {
    const ph2 = a.bump.ph;
    if (ph2 === 0) { const f = Math.sin(t * 17), g = Math.cos(t * 14); set(rot, I.shL, 1.8 + f, 0, 1.0 + g * 0.4); set(rot, I.shR, 1.8 - f, 0, -1.0 - g * 0.4); set(rot, I.elL, 0.5, 0, 0); set(rot, I.elR, 0.5, 0, 0); rot[I.hipL * 3] = f * 0.8; rot[I.hipR * 3] = -f * 0.8; rot[I.head * 3 + 2] = g * 0.3; }
    else if (ph2 === 1) { set(rot, I.shL, 0.2, 0, 1.2); set(rot, I.shR, 0.2, 0, -1.2); set(rot, I.elL, 0.2, 0, 0); set(rot, I.elR, 0.2, 0, 0); rot[I.hipL * 3 + 2] = -0.35; rot[I.hipR * 3 + 2] = 0.35; rot[I.head * 3 + 2] = Math.sin(t * 6) * 0.25; }
    else { const u = clamp(a.bump.t / 0.7, 0, 1); set(rot, I.shL, 0.7 * u, 0, 1.0 * (1 - u)); set(rot, I.shR, 0.7 * u, 0, -1.0 * (1 - u)); rot[I.torso * 3] = 0.5 * u; }
  }
  // gaze
  rot[I.head * 3 + 1] += a.look * 0.72; rot[I.torso * 3 + 1] += a.look * 0.22; rot[I.head * 3] += a.lookP;
  if (a.stars) { rot[I.stars * 3 + 1] = t * 5; }
  // smooth everything towards the new targets: transitions between holds / reactions never pop
  const sm = a.sm, k = 1 - Math.exp(-(a.state === "bumped" ? 30 : 16) * Math.min(dt, 0.1)), n = P.spec.nJ * 3;
  for (let i = 3; i < n; i++) { sm[i] += (rot[i] - sm[i]) * k; rot[i] = sm[i]; }
}

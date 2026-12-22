// Cameo pedestrians: friendly toy caricatures of two politicians. Told apart by clothes, hair and accessories only; both get the
// same treatment (similar part count, same number of lines, no special effects).

const FRAME = 0x6f767f, LIP = 0x8a4a3e;

// shared face details: brows and a small smile, so both are equally cheerful
function face(M, head) {
  for (const sx of [-1, 1]) M(head, "boxF", [sx * 0.07, 0.247, -0.14], [0.072, 0.018, 0.022], [0, 0, -sx * 0.08], "brow");
  M(head, "boxF", [0, 0.09, -0.148], [0.052, 0.013, 0.012], null, "lip");
}

// saffron sleeveless jacket, neatly combed white hair, trimmed white beard, rimless glasses
function modiParts({ M, torso, head }) {
  M(torso, "pill", [0, 0.3, 0], [0.395, 0.57, 0.285], null, "jacket");
  M(torso, "tor", [0, 0.558, 0], [0.24, 0.07, 0.2], null, "jacket*0.9");
  M(torso, "boxF", [0, 0.3, -0.142], [0.012, 0.36, 0.012], null, "jacket*0.7");
  for (const y of [0.42, 0.34, 0.26]) M(torso, "sph", [0, y, -0.15], [0.026, 0.026, 0.02], null, "jacket*0.5");
  M(torso, "boxF", [-0.09, 0.4, -0.12], [0.064, 0.03, 0.016], null, "top");                 // pocket square
  M(head, "sph", [0.02, 0.31, -0.055], [0.25, 0.085, 0.15], [0, 0, -0.1], "hair");         // combed sweep
  M(head, "sph", [-0.02, 0.305, 0.02], [0.28, 0.1, 0.24], null, "hair");                    // volume swept back
  for (const sx of [-1, 1]) {
    M(head, "boxF", [sx * 0.152, 0.15, -0.046], [0.03, 0.13, 0.05], null, "beard");         // sideburn into beard
    M(head, "sph", [sx * 0.1, 0.092, -0.07], [0.108, 0.145, 0.145], null, "beard");        // jaw
    M(head, "sph", [sx * 0.034, 0.115, -0.165], [0.078, 0.03, 0.04], [0, 0, -sx * 0.22], "beard"); // moustache
  }
  M(head, "sph", [0, 0.043, -0.09], [0.228, 0.135, 0.158], null, "beard");                     // rounded chin
  // thin-framed glasses: two closed lens frames, a bridge and the arms
  for (const sx of [-1, 1]) {
    for (const y of [0.222, 0.162]) M(head, "boxF", [sx * 0.083, y, -0.176], [0.11, 0.005, 0.005], null, FRAME);
    for (const x of [0.028, 0.138]) M(head, "boxF", [sx * x, 0.192, -0.176], [0.005, 0.065, 0.005], null, FRAME);
    M(head, "boxF", [sx * 0.155, 0.215, -0.085], [0.005, 0.005, 0.185], null, FRAME);
    M(head, "boxF", [sx * 0.146, 0.215, -0.176], [0.022, 0.005, 0.005], null, FRAME);
  }
  M(head, "boxF", [0, 0.208, -0.178], [0.056, 0.005, 0.005], null, FRAME);
}

// white polo, dark cargo trousers, sneakers, side-parted greying hair, full salt-and-pepper beard
function rahulParts({ M, hips, torso, head, shL, shR, elL, hipL, hipR }) {
  M(hips, "box", [0, 0.0, 0], [0.34, 0.15, 0.25], null, "legs");
  M(hips, "tor", [0, 0.07, 0], [0.37, 0.036, 0.27], null, "belt");
  for (const [hip, sx] of [[hipL, -1], [hipR, 1]]) {
    M(hip, "box", [sx * 0.07, -0.25, 0], [0.038, 0.12, 0.11], null, "legs*0.8");            // cargo pocket
    M(hip, "boxF", [0, -0.613, -0.05], [0.158, 0.026, 0.268], null, "sole");                // sneaker sole
  }
  M(torso, "tor", [0, 0.558, 0], [0.22, 0.05, 0.185], null, "top*0.82");                  // polo collar
  for (const sx of [-1, 1]) M(torso, "boxF", [sx * 0.056, 0.525, -0.122], [0.09, 0.042, 0.022], [0, 0, sx * 0.5], "top*0.9");
  M(torso, "boxF", [0, 0.452, -0.134], [0.026, 0.11, 0.012], null, "top*0.82");            // button placket
  for (const y of [0.48, 0.43]) M(torso, "sph", [0, y, -0.142], [0.018, 0.018, 0.014], null, "sole*0.6");
  for (const sh of [shL, shR]) M(sh, "tor", [0, -0.27, 0], [0.118, 0.026, 0.118], null, "top*0.8");
  M(elL, "tor", [0, -0.24, 0], [0.104, 0.032, 0.104], null, "belt");                        // watch band
  M(head, "sph", [0.045, 0.315, -0.055], [0.23, 0.09, 0.17], [0, 0, -0.14], "hair");       // side parting
  M(head, "sph", [-0.095, 0.3, -0.06], [0.1, 0.062, 0.13], [0, 0, 0.3], "hair");
  M(head, "sph", [0, 0.048, -0.09], [0.215, 0.12, 0.152], null, "stubble");               // full beard
  for (const sx of [-1, 1]) {
    M(head, "boxF", [sx * 0.151, 0.17, -0.046], [0.022, 0.085, 0.04], null, "grey*0.62");        // grey temples
    M(head, "sph", [sx * 0.1, 0.09, -0.068], [0.098, 0.135, 0.136], null, "stubble");
    M(head, "sph", [sx * 0.033, 0.114, -0.165], [0.074, 0.028, 0.038], [0, 0, -sx * 0.24], "stubble*1.15"); // moustache
  }
}

export default [
  {
    id: "cameo_modi",
    def: {
      kind: "cameo_modi",
      opts: {
        outfit: "kurta", hold: "none", hair: "short",
        extra(p) { modiParts(p); face(p.M, p.head); },
      },
      palette: {
        skin: 0xe8b794, arm: 0xe8b794, top: 0xf6f1e4, sleeve: 0xf6f1e4, legs: 0xf4f0e6, foot: 0x5a3a22, hair: 0xf1efe8,
        beard: 0xeceae2, brow: 0xcfccc2, jacket: 0xff8418, lip: LIP,
      },
      speed: 0.9, headY: 1.75, radius: 0.38, pauses: true, scale: 1,
      lines: {
        wave: ["Mitron, whatsup!", "Namaste ji!", "Selfie, anyone?"],
        joke: ["Mitron, whatsup!", "This jacket? Freshly pressed.", "Hold still... perfect selfie!", "Mitron, it is drizzling again!"],
        hit: ["Mitron! My jacket!", "Oof! Gently, mitron!"],
        dodge: ["Mitron, careful!", "Whoa, side side!"],
        honk: ["Mitron, I heard you!", "Such a loud horn, ji!"],
        cheer: ["Mitron, superb!", "This calls for a selfie!"],
        dust: ["Not one crease. Almost.", "Just dusting off, mitron."],
        smash: ["Mitron, the pots!", "Oh no, that matka!"],
        duck: ["Mitron, thunder!", "Save the jacket!"],
        cleared: ["Mitron, what a sunrise!", "Sunrise selfie!"],
      },
    },
  },
  {
    id: "cameo_rahul",
    def: {
      kind: "cameo_rahul",
      opts: {
        outfit: "tee", hold: "none", hair: "short",
        extra(p) { rahulParts(p); face(p.M, p.head); },
      },
      palette: {
        skin: 0xecbc9a, arm: 0xecbc9a, top: 0xf7f6f2, sleeve: 0xf7f6f2, legs: 0x353b45, foot: 0x46597a, hair: 0x4c4642,
        brow: 0x2f2925, grey: 0xc9c6c0, stubble: 0x8d8781, belt: 0x2a1f18, sole: 0xf2f1ec, lip: LIP,
      },
      speed: 0.9, headY: 1.75, radius: 0.38, pauses: true, scale: 1,
      lines: {
        wave: ["Want to turn some potato into gold?", "Hello ji! Nice rickshaw!", "Room for one more?"],
        joke: ["Want to turn some potato into gold?", "Same white tee. Very efficient.", "Anyone up for momos?", "Rain is just a free shower!"],
        hit: ["Arrey! My white tee!", "Oof! Easy, driver ji!"],
        dodge: ["Whoa, close one!", "Nimble! Did you see that?"],
        honk: ["Yes yes, I heard you!", "Nice horn! Very punchy."],
        cheer: ["Superb work!", "High five!"],
        dust: ["White tee. Brave choice.", "Just a little dust."],
        smash: ["Oh no, the pots!", "That matka had plans."],
        duck: ["Whoa, thunder!", "Should have got a jacket."],
        cleared: ["What a sunrise!", "White tee weather at last!"],
      },
    },
  },
];

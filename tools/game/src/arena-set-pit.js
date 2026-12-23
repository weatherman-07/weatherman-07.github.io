// The stage set for Krishna vs Kamsa: Kamsa's wrestling ground (the rangabhumi of Bhagavata Purana 10.42) as an akhada. An earthen pit inside a low
// painted brick rim, its soil swept in rings and dusted with a lotus rangoli; Kamsa's dais against a pink palace wall hung with fan banners;
// toran gates with marigold bead curtains where the cast comes in; flags, garlanded rim, bunting on poles, a row of diyas, two nagara drums,
// training clubs and a little Hanuman shrine, the way a village akhada keeps one. A marigold toran arch carries the floating title sign.
// Story space (see arena-stage.js). The dais itself is built by arena-mathura.js and stands at z = DAIS_Z.
//   createPitSet(ctx, root, { S, lift, deck }) -> { corners, advisorSpots, gates, radius, openGates(u), strikeGong(), setTitle(t), update(dt, t, st), dispose() }
import * as THREE from "three";
import { createSetKit, canvasTexture, sloganAtlas, fanBanners, floatingSign, addGong, box, rbox, cyl, sph, cone, tor, lathe, dome, PI, TAU, clamp01, lerp } from "./arena-set.js";

const SAFF = 0xff8a1a, VERM = 0xc2271a, GOLD = 0xe0a93a, CREAM = 0xf2e8cf, WOOD = 0x6b4426, BRICK = 0xd9742a, PINK = 0xe8c49a, GREEN = 0x1f8a55, BRASS = 0xb98a34;
const MARI = [0xff8a1a, 0xffc21a, 0xff6a10, 0xffd84a, 0xfff2c0];
const R_IN = 10.5, R_OUT = 11.35;                                // the pit: inner radius of the rim, outer radius

export function createPitSet(ctx, root, { S, lift, deck }) {
  const kit = createSetKit(ctx, root, { seed: 5 }), { add, between, tube, garland, bulbs, bunting, banner, pole, flame, lamp, Q } = kit;
  const DY = -lift / S;
  const XW = deck.w / 2, ZB = -deck.shift - deck.d / 2, ZF = -deck.shift + deck.d / 2;
  const rnd = kit.rnd;

  // ---------------------------------------------------------------- the earth
  const earthTex = kit.own(canvasTexture(1024, 1024, (g, W) => {
    const u = W / (R_IN * 2 + 1), cx = W / 2;
    g.fillStyle = "#a95a33"; g.fillRect(0, 0, W, W);
    for (let i = 0; i < 380; i++) { g.fillStyle = Math.random() < 0.5 ? "rgba(120,60,30,0.1)" : "rgba(222,150,96,0.11)"; g.beginPath(); g.arc(Math.random() * W, Math.random() * W, 10 + Math.random() * 60, 0, TAU); g.fill(); }
    for (let r = 1.2; r < R_IN; r += 0.3) {                                                    // the pit is swept in rings
      g.lineWidth = 2.5; g.strokeStyle = "rgba(96,46,24,0.26)"; g.beginPath(); g.arc(cx, cx, r * u, 0, TAU); g.stroke();
      g.strokeStyle = "rgba(240,176,120,0.22)"; g.beginPath(); g.arc(cx, cx, r * u + 3.5, 0, TAU); g.stroke();
    }
    for (let i = 0; i < 5200; i++) { g.fillStyle = ["rgba(90,44,22,0.5)", "rgba(240,190,140,0.5)", "rgba(140,78,44,0.45)"][i % 3]; const s = 1.5 + Math.random() * 2.5; g.fillRect(Math.random() * W, Math.random() * W, s, s); }
    g.lineCap = "round";
    for (let i = 0; i < 90; i++) {                                                             // scuffs and footprints
      const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * 9.6 * u, x = cx + Math.cos(a) * r, y = cx + Math.sin(a) * r, t = Math.random() * TAU;
      g.strokeStyle = "rgba(100,52,28,0.3)"; g.lineWidth = 3 + Math.random() * 10; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(t) * 22, y + Math.sin(t) * 22, x + Math.cos(t + 0.7) * 44, y + Math.sin(t + 0.7) * 44); g.stroke();
    }
    // a rangoli in coloured powder: a lotus of sixteen petals, rings of dots, and a pale chalk circle at the edge
    g.save(); g.translate(cx, cx);
    g.lineWidth = 0.16 * u; g.strokeStyle = "rgba(255,244,214,0.78)"; g.beginPath(); g.arc(0, 0, 9.5 * u, 0, TAU); g.stroke(); g.lineWidth = 0.06 * u; g.beginPath(); g.arc(0, 0, 9.0 * u, 0, TAU); g.stroke();
    for (let ring = 0; ring < 2; ring++) for (let i = 0; i < 16; i++) {
      g.save(); g.rotate((i / 16) * TAU + ring * (PI / 16)); const L = (ring ? 3.3 : 4.5) * u;
      g.fillStyle = ring ? ["#fff2c8", "#ffd84a"][i % 2] : ["#ff5a9a", "#ffffff"][i % 2]; g.globalAlpha = 0.9;
      g.beginPath(); g.moveTo(0, -0.9 * u); g.quadraticCurveTo(0.95 * u, -L * 0.55, 0, -L - 0.9 * u); g.quadraticCurveTo(-0.95 * u, -L * 0.55, 0, -0.9 * u); g.fill(); g.restore();
    }
    g.globalAlpha = 0.9; g.fillStyle = "#c2271a"; g.beginPath(); g.arc(0, 0, 1.0 * u, 0, TAU); g.fill(); g.fillStyle = "#ffd84a"; g.beginPath(); g.arc(0, 0, 0.5 * u, 0, TAU); g.fill();
    for (let i = 0; i < 32; i++) { const a = (i / 32) * TAU; g.fillStyle = i % 2 ? "#fff2c8" : "#ff8a1a"; g.beginPath(); g.arc(Math.cos(a) * 6.0 * u, Math.sin(a) * 6.0 * u, 0.2 * u, 0, TAU); g.fill(); }
    for (let i = 0; i < 48; i++) { const a = (i / 48) * TAU + 0.05; g.fillStyle = i % 3 ? "rgba(255,244,214,0.8)" : "rgba(194,39,26,0.8)"; g.beginPath(); g.arc(Math.cos(a) * 7.3 * u, Math.sin(a) * 7.3 * u, 0.17 * u, 0, TAU); g.fill(); }
    g.restore();
    const edge = g.createRadialGradient(cx, cx, 7.5 * u, cx, cx, R_IN * u); edge.addColorStop(0, "rgba(60,28,12,0)"); edge.addColorStop(1, "rgba(60,28,12,0.4)"); g.fillStyle = edge; g.fillRect(0, 0, W, W);
  }));
  const earth = new THREE.Mesh(kit.own(new THREE.CircleGeometry(R_IN + 0.25, 72).rotateX(-PI / 2)), kit.litMaterial(earthTex, { emissive: 0.2, roughness: 1 }));
  earth.position.y = 0.012; earth.receiveShadow = true; earth.name = "pit-earth"; kit.group.add(earth);
  // the soil bank under it, and the rim: painted bricks with a cream cap, left open at the north where Kamsa's dais stands
  add("solid", cyl(R_OUT, R_OUT + 0.1, -DY, 48), 0x8a4a2a, { p: [0, DY / 2, 0], lo: 0.8 });
  const RN = 52, brick = [BRICK, PINK, 0xb5532e, PINK];
  for (let i = 0; i < RN; i++) {
    const a = (i / RN) * TAU, ax = Math.sin(a), az = Math.cos(a), north = az < -0.9 && Math.abs(ax) < 0.34;
    if (north || (Math.abs(az) < 0.24 && Math.abs(ax) > 0.9)) continue;                      // open at the north (the dais) and at the two gates
    const mid = (R_IN + R_OUT) / 2, len = ((TAU * mid) / RN) * 1.02, x = ax * mid, z = az * mid;
    add("solid", box(len, 0.62 - DY * 0, R_OUT - R_IN), brick[i % 4], { p: [x, 0.28, z], r: [0, a, 0], shade: 0.18 });
    add("solid", box(len * 1.03, 0.1, R_OUT - R_IN + 0.14), CREAM, { p: [x, 0.62, z], r: [0, a, 0], lo: 1 });
  }
  // marigold swags along the rim between small posts
  const swags = 14;
  for (let i = 0; i < swags; i++) {
    const a0 = ((i + 0.08) / swags) * TAU, a1 = ((i + 0.92) / swags) * TAU, am = (a0 + a1) / 2, azm = Math.cos(am), axm = Math.sin(am);
    if ((azm < -0.86 && Math.abs(axm) < 0.42) || (Math.abs(azm) < 0.3 && Math.abs(axm) > 0.9)) continue;
    const r = R_OUT + 0.05, p0 = [Math.sin(a0) * r, 0.78, Math.cos(a0) * r], p1 = [Math.sin(a1) * r, 0.78, Math.cos(a1) * r];
    garland(p0, p1, 0.55, Math.round(13 * (Q ? 1 : 0.5)), 0.15, MARI, { leaves: true, off: i });
    add("solid", cyl(0.1, 0.12, 0.9, 6), WOOD, { p: [p0[0], 0.4, p0[2]] }); add("metal", sph(0.14, 6, 5), GOLD, { p: [p0[0], 0.92, p0[2]], lo: 1 });
  }
  // a row of clay lamps along the front of the rim
  for (let i = -8; i <= 8; i++) {
    const a = i * 0.075 + 0.0, r = R_OUT + 0.55, x = Math.sin(a) * r, z = Math.cos(a) * r;
    if (z > ZF - 0.15) continue;
    add("solid", cyl(0.2, 0.13, 0.12, 8), 0xb5532e, { p: [x, 0.06, z] }); add("glow", sph(0.07, 5, 4), [2.4, 1.2, 0.3], { p: [x, 0.17, z] }); flame(x, 0.3, z, 0.55);
  }

  // ---------------------------------------------------------------- the palace wall, the fan banners
  const WALL = XW - 0.4, WZ = ZB + 0.5, WH = 8.6;
  add("solid", box(WALL * 2, WH - DY, 0.55), PINK, { p: [0, (WH + DY) / 2, WZ], lo: 0.85 });
  add("solid", box(WALL * 2 + 0.3, 0.3, 0.8), CREAM, { p: [0, DY + 0.15, WZ] }); add("solid", box(WALL * 2 + 0.3, 0.34, 0.8), CREAM, { p: [0, WH + 0.17, WZ] });
  for (let i = 0; i < WALL * 2 / 0.95; i++) { const x = -WALL + 0.5 + i * 0.95; add("solid", box(0.55, 0.62, 0.5), PINK, { p: [x, WH + 0.65, WZ], lo: 0.9 }); add("solid", cone(0.3, 0.38, 4), CREAM, { p: [x, WH + 1.15, WZ], r: [0, PI / 4, 0], lo: 1 }); }
  const arch = (w, h, color, z, y0) => { const sh = new THREE.Shape(); sh.moveTo(-w / 2, 0); sh.lineTo(w / 2, 0); sh.lineTo(w / 2, h); sh.absarc(0, h, w / 2, 0, PI, false); sh.lineTo(-w / 2, 0); return { geo: new THREE.ShapeGeometry(sh, 8), color, z, y0 }; };
  const archAt = (x, w, h, y0, glow) => {
    const fr = arch(w + 0.4, h + 0.2, GOLD, WZ + 0.29, y0 - 0.1), dk = arch(w, h, 0x24160e, WZ + 0.3, y0);
    add("metal", fr.geo, GOLD, { p: [x, y0 - 0.1, WZ + 0.29], lo: 1 }); add("solid", dk.geo, 0x24160e, { p: [x, y0, WZ + 0.3], lo: 1 });
    if (glow) { const gl = arch(w * 0.8, h * 0.85, 0, 0, 0); add("glow", gl.geo, [1.9, 1.05, 0.35], { p: [x, y0 + 0.1, WZ + 0.31], lo: 1 }); }
  };
  for (const x of [-12.6, -8.4, 8.4, 12.6]) archAt(x, 2.0, 3.0, DY + 3.1, true);                  // windows
  archAt(-4.6, 1.5, 2.2, DY + 3.6, true); archAt(4.6, 1.5, 2.2, DY + 3.6, true);
  archAt(0, 5.6, 4.6, DY, false);                                                                       // the great arch behind the throne, hung with a red and gold drape
  add("cloth", box(5.0, 4.3, 0.06), 0x8a1c30, { p: [0, DY + 2.15 + 0.0, WZ + 0.36], lo: 0.9, swayFrom: "top", sway: 0.5 });
  for (let i = 0; i < 9; i++) add("cloth", cone(0.28, 0.5, 4), i % 2 ? GOLD : VERM, { p: [-2.4 + i * 0.6, DY + 4.2, WZ + 0.4], r: [PI, 0, 0], lo: 1, sway: 0 });
  // chhatris on the two ends of the wall: four slim pillars and a golden dome
  for (const sx of [-1, 1]) {
    const cx = sx * (WALL - 1.6), cy = WH + 0.7;
    for (const [dx, dz] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) add("solid", cyl(0.14, 0.17, 1.6, 8), CREAM, { p: [cx + dx, cy + 0.8, WZ + dz * 0.5], lo: 0.9 });
    add("solid", box(2.1, 0.22, 1.5), CREAM, { p: [cx, cy + 1.7, WZ], lo: 1 }); add("metal", dome(0.95, 14), GOLD, { p: [cx, cy + 1.8, WZ], s: [1.15, 1, 0.8], lo: 0.8 }); add("metal", cone(0.12, 0.6, 8), 0xffd86a, { p: [cx, cy + 3.05, WZ], lo: 1 });
  }
  fanBanners(kit, kit.own(sloganAtlas(["KANHA!", "JAI DAU JI", "MAKHAN CHOR FC", "UNCLE NO. 1?", "THIS IS NOT FAIR", "NANDLAL ZINDABAD", "I CAME FOR THE LADDOOS", "8 IS LUCKY"], { paper: "#fff2d2", trim: "#c2271a" })), [-WALL + 2.4, DY + 8.4, WZ + 0.8], [WALL - 2.4, DY + 8.4, WZ + 0.8], 0.6, 8, 3.1, 2.0);
  bulbs([-WALL + 0.4, WH + 0.3, WZ + 0.5], [WALL - 0.4, WH + 0.3, WZ + 0.5], 0, Math.round(WALL * 2 * (Q ? 1.2 : 0.7)), [[2.3, 1.4, 0.4], [2.3, 1.9, 0.8]], 0.1);

  // ---------------------------------------------------------------- the entrances: toran gates with marigold bead curtains
  const curtains = {};
  for (const sx of [-1, 1]) {
    const gx = sx * 12.7;
    add("solid", rbox(2.8, 0.4, 3.6, 0.06), 0xc8a272, { p: [sx * 12.35, -0.2, 0] });                  // a plank landing so the fighters stand on something at the gate
    for (const sz of [-1, 1]) { add("solid", cyl(0.2, 0.26, 5.6, 8), WOOD, { p: [gx, 2.8, sz * 2.0] }); add("metal", sph(0.3, 8, 6), GOLD, { p: [gx, 5.8, sz * 2.0], lo: 1 }); for (const y of [1.2, 3.2, 5.0]) add("metal", cyl(0.27, 0.27, 0.12, 8), GOLD, { p: [gx, y, sz * 2.0], lo: 1 }); flame(gx, 6.15, sz * 2.0, 0.9); }
    tube("solid", [[gx, 5.2, -2.0], [gx, 6.2, -1.0], [gx, 6.5, 0], [gx, 6.2, 1.0], [gx, 5.2, 2.0]], 0.2, WOOD, { seg: 16, n: 6 });
    garland([gx, 5.2, -2.0], [gx, 5.2, 2.0], 0.7, Math.round(12 * (Q ? 1 : 0.6)), 0.17, MARI, { leaves: true });
    const cs = kit.sub("solid");                                                                                   // the bead curtain: strands of marigolds, lifted when the gate opens
    for (let k = 0; k < 9; k++) { const z = -1.7 + k * 0.425, n = 7; for (let j = 0; j < n; j++) add(cs, sph(0.15, 6, 4), MARI[(j + k) % 5], { p: [gx + 0.02 * (k & 1), 5.0 - j * 0.6, z], lo: 0.85, shade: 0.2 }); between(cs, [gx, 5.1, z], [gx, 5.0 - 6 * 0.6, z], 0.012, 0x3a2a14, { n: 3, lo: 1 }); }
    const cm = kit.mesh(cs); cm.position.set(0, 5.1, 0); cm.geometry.translate(0, -5.1, 0); curtains[sx] = cm;
    lamp(gx + sx * 0.4, 5, 0, { color: 0xffa040, intensity: 0.8, distance: 10, glow: 0.6, flicker: 0.3 });
  }

  // ---------------------------------------------------------------- flags and bunting on poles round the pit
  const poles = [];
  for (const deg of [-148, -104, -52, 52, 104, 148]) {
    const a = (deg * PI) / 180, r = R_OUT + 0.9, x = Math.sin(a) * r, z = Math.cos(a) * r;
    if (z > ZF - 0.6 || Math.abs(x) > XW - 0.6) continue;
    kit.pole(x, z, DY, 7.4, 0.17, WOOD, GOLD); poles.push([x, 7.0, z]);
    const c = [SAFF, VERM, GREEN][poles.length % 3]; banner(x + (x > 0 ? -0.9 : 0.9), 6.8, z, 1.5, 3.4, c, GOLD, a + PI / 2);
    add("glow", sph(0.34, 8, 6), [2.6, 1.5, 0.45], { p: [x, 7.75, z] });                                         // a paper lantern on the top
  }
  for (let i = 0; i < poles.length; i++) { const a = poles[i], b = poles[(i + 1) % poles.length]; if (Math.hypot(a[0] - b[0], a[2] - b[2]) > 15) continue; bunting(a, b, 0.9, 12, 0.8, [SAFF, 0xffd60a, GREEN, VERM]); }

  // ---------------------------------------------------------------- the front toran: a wooden arch hung with marigold strands, carrying the title
  const MX = XW - 1.0, MZ = ZF - 0.8, TY = 11.2;
  for (const sx of [-1, 1]) {
    add("solid", box(1.5, 1.1, 1.5), 0xc8a272, { p: [sx * MX, DY + 0.55, MZ] }); add("solid", cyl(0.34, 0.42, TY + 0.6 - DY, 10), WOOD, { p: [sx * MX, (TY + 0.6 + DY) / 2, MZ] });
    for (const y of [1.0, 4.0, 7.0, 10.0]) add("metal", cyl(0.44, 0.44, 0.16, 10), GOLD, { p: [sx * MX, y, MZ], lo: 1 });
    add("metal", sph(0.5, 10, 8), GOLD, { p: [sx * MX, TY + 1.0, MZ], lo: 1 }); add("metal", cone(0.2, 0.8, 8), 0xffd86a, { p: [sx * MX, TY + 1.7, MZ], lo: 1 });
  }
  const arc = []; for (let i = 0; i <= 20; i++) { const t = i / 20, a = lerp(PI, 0, t); arc.push([Math.cos(a) * MX, TY + 0.3 + Math.sin(a) * 2.6, MZ]); }
  tube("solid", arc, 0.34, WOOD, { seg: 36, n: 8 });
  for (let i = 1; i < 20; i += 2) add("metal", sph(0.38, 8, 6), GOLD, { p: arc[i], lo: 1 });
  add("metal", cyl(1.0, 1.0, 0.16, 20), 0xffd060, { p: [0, TY + 3.4, MZ], r: [PI / 2, 0, 0], lo: 1 }); add("glow", cyl(0.6, 0.6, 0.18, 16), [2.4, 1.3, 0.3], { p: [0, TY + 3.4, MZ], r: [PI / 2, 0, 0] });
  const strands = Q ? 30 : 16;
  for (let i = 0; i < strands; i++) {
    const t = (i + 0.5) / strands, a = lerp(PI, 0, t), x = Math.cos(a) * MX, y = TY + 0.3 + Math.sin(a) * 2.6 - 0.35, len = 1.0 + 1.5 * Math.abs(Math.sin(i * 1.7));
    for (let j = 0; j < 6; j++) { const yy = y - j * 0.4; if (y - yy > len) break; add("solid", sph(0.14, 6, 4), MARI[(i + j) % 5], { p: [x, yy, MZ + 0.03], lo: 0.85, shade: 0.2 }); }
    if (i % 3 === 1) add("cloth", cone(0.16, 0.7, 3), 0x2f7d32, { p: [x + 0.2, y - len - 0.2, MZ], r: [PI, 0, 0], lo: 0.9, sway: 0.5 });
  }
  banner(-MX + 1.3, TY - 0.2, MZ + 0.45, 1.7, 4.4, VERM, GOLD); banner(MX - 1.3, TY - 0.2, MZ + 0.45, 1.7, 4.4, SAFF, GOLD);
  const sign = floatingSign(kit, "Krishna vs Kamsa", { left: "#5a9cf0", right: "#e04a30", bg: "#1c0a0a", frame: "#ffc21a", back: 0x2a1410, sub: "THE WRESTLING OF MATHURA", x: 0, y: DY + 13.6, z: WZ + 0.9, tint: [1, 0.6, 0.25] });

  // ---------------------------------------------------------------- a little Hanuman shrine, the drums, the akhada's tools
  const hx = XW - 2.4, hz = ZB + 3.6;                                                                            // back right corner, facing the pit
  const shrine = kit.sub("solid"), shrineM = kit.sub("metal");
  add(shrine, box(3.0, 0.5, 3.0), CREAM, { p: [0, DY + 0.25, 0] }); add(shrine, box(2.6, 0.3, 2.6), 0xe6d6b0, { p: [0, DY + 0.65, 0] });
  add(shrine, box(1.9, 2.2, 1.9), 0xe8782a, { p: [0, DY + 1.9, 0], lo: 0.85 });
  const nich = new THREE.Shape(); nich.moveTo(-0.55, 0); nich.lineTo(0.55, 0); nich.lineTo(0.55, 1.1); nich.absarc(0, 1.1, 0.55, 0, PI, false); nich.lineTo(-0.55, 0);
  add(shrine, new THREE.ShapeGeometry(nich, 6), 0x2a140a, { p: [0, DY + 1.35, 0.96], lo: 1 });
  add(shrine, sph(0.4, 8, 6), 0xe85a10, { p: [0, DY + 1.75, 0.55], s: [1, 1.15, 0.85] }); add(shrine, sph(0.27, 8, 6), 0xe85a10, { p: [0, DY + 2.35, 0.6] });     // the seated figure
  add(shrine, sph(0.07, 5, 4), 0x14100c, { p: [-0.1, DY + 2.4, 0.86], lo: 1 }); add(shrine, sph(0.07, 5, 4), 0x14100c, { p: [0.1, DY + 2.4, 0.86], lo: 1 });
  add(shrineM, cone(0.2, 0.34, 6), GOLD, { p: [0, DY + 2.72, 0.6], lo: 1 }); add(shrine, cyl(0.04, 0.04, 1.5, 6), 0x6b4426, { p: [0.55, DY + 1.45, 0.75] }); add(shrineM, sph(0.2, 8, 6), GOLD, { p: [0.55, DY + 2.25, 0.75], lo: 1 });
  for (let k = 0; k < 4; k++) add(shrine, box(2.2 - k * 0.45, 0.42, 2.2 - k * 0.45), k % 2 ? 0xe8782a : 0xd9622a, { p: [0, DY + 3.2 + k * 0.4, 0], lo: 0.85 });
  add(shrineM, cyl(0.08, 0.08, 0.5, 6), GOLD, { p: [0, DY + 4.95, 0], lo: 1 }); add(shrineM, sph(0.2, 8, 6), GOLD, { p: [0, DY + 5.3, 0], lo: 1 });
  add(shrine, cyl(0.05, 0.06, 5.2, 6), WOOD, { p: [1.3, DY + 2.9, 1.2] });
  const shG = kit.mesh(shrine), shM = kit.mesh(shrineM); const shrineG = new THREE.Group(); shrineG.position.set(hx, 0, hz); shrineG.rotation.y = Math.atan2(-hx, -hz); shrineG.add(shG, shM); kit.group.add(shrineG);
  { // the saffron flag on the shrine pole (it is cloth: built in the set's own frame)
    const fx = hx + Math.cos(shrineG.rotation.y) * 1.3 + Math.sin(shrineG.rotation.y) * 1.2, fz = hz - Math.sin(shrineG.rotation.y) * 1.3 + Math.cos(shrineG.rotation.y) * 1.2;
    banner(fx, DY + 5.4, fz, 1.2, 2.2, SAFF, GOLD, shrineG.rotation.y);
    flame(hx + Math.sin(shrineG.rotation.y) * 1.5 - Math.cos(shrineG.rotation.y) * 0.5, DY + 1.0, hz + Math.cos(shrineG.rotation.y) * 1.5 + Math.sin(shrineG.rotation.y) * 0.5, 0.7);
    flame(hx + Math.sin(shrineG.rotation.y) * 1.5 + Math.cos(shrineG.rotation.y) * 0.5, DY + 1.0, hz + Math.cos(shrineG.rotation.y) * 1.5 - Math.sin(shrineG.rotation.y) * 0.5, 0.7);
    lamp(hx + Math.sin(shrineG.rotation.y) * 1.7, DY + 2.2, hz + Math.cos(shrineG.rotation.y) * 1.7, { color: 0xffa040, intensity: 0.9, distance: 9, glow: 0.7, flicker: 0.35 });
  }
  // two nagara drums with red skirts, sticks on top, at the back left
  const heads = [];
  for (const [dx, dz, k] of [[-XW + 2.2, ZB + 3.4, 1], [-XW + 3.9, ZB + 2.2, 0.82]]) {
    add("metal", lathe([[0.001, 0], [0.5, 0.05], [0.9, 0.45], [1.0, 0.9], [0.96, 1.05]], 14), 0xb5651d, { p: [dx, DY + 0.5 * k, dz], s: k });
    add("solid", cyl(1.0 * k, 0.78 * k, 0.5 * k, 14, true), 0xa3101c, { p: [dx, DY + 1.1 * k, dz], lo: 0.8 });
    for (let j = 0; j < 3; j++) { const a = (j / 3) * TAU + 0.5; add("solid", cyl(0.08, 0.1, 0.9 * k, 6), WOOD, { p: [dx + Math.cos(a) * 0.7 * k, DY + 0.45 * k, dz + Math.sin(a) * 0.7 * k], r: [Math.sin(a) * 0.18, 0, -Math.cos(a) * 0.18] }); }
    const hs = kit.sub("solid"); add(hs, sph(0.94 * k, 14, 6), 0xf0e0b0, { s: [1, 0.22, 1], lo: 0.9 }); const hm = kit.mesh(hs); hm.position.set(dx, DY + 1.62 * k, dz); heads.push(hm);
    add("solid", cyl(0.04, 0.04, 1.0, 5), 0x6b4426, { p: [dx - 0.2, DY + 1.88 * k, dz + 0.1], r: [0, 0.3, PI / 2], lo: 1 }); add("solid", cyl(0.04, 0.04, 1.0, 5), 0x6b4426, { p: [dx + 0.3, DY + 1.88 * k, dz - 0.2], r: [0, -0.5, PI / 2], lo: 1 });
  }
  // clubs (mugdar), a stone ring, a water pot and a shovel by the front of the rim
  for (const [x, z, tilt] of [[-XW + 1.6, ZF - 2.0, 0.28], [-XW + 2.5, ZF - 1.6, -0.22]]) {
    add("solid", cyl(0.13, 0.2, 2.1, 8), 0xa87a46, { p: [x, DY + 1.05, z], r: [tilt, 0, tilt * 0.6] }); add("solid", sph(0.46, 8, 6), 0xb8864c, { p: [x + tilt * 1.0, DY + 2.3, z + tilt * 0.4], s: [1, 1.15, 1] });
  }
  add("solid", tor(0.62, 0.18, TAU, 8, 16), 0x7a7468, { p: [XW - 1.5, DY + 0.2, ZF - 2.2], r: [PI / 2, 0, 0], lo: 1 });
  add("solid", lathe([[0.001, 0], [0.4, 0.05], [0.7, 0.5], [0.6, 0.95], [0.34, 1.1], [0.42, 1.25]], 12), 0xb5651d, { p: [XW - 3.0, DY, ZF - 1.5], s: 0.85 });
  add("metal", cyl(0.2, 0.26, 0.28, 8), BRASS, { p: [XW - 4.0, DY + 0.14, ZF - 1.3] });
  add("solid", cyl(0.05, 0.05, 2.4, 6), WOOD, { p: [-XW + 4.6, DY + 1.1, ZF - 1.4], r: [0.35, 0.3, 0.1] }); add("metal", box(0.5, 0.7, 0.05), 0x8c939c, { p: [-XW + 4.9, DY + 0.35, ZF - 0.9], r: [0.35, 0.3, 0.1] });
  // the gong: a temple gong by the dais, struck when the match is announced and when the hour comes
  const gong = addGong(kit, { x: -7.2, z: ZB + 2.0, deck: DY, pivot: 4.4, radius: 1.3, span: 1.8 });

  // ---------------------------------------------------------------- lights
  lamp(-3.2, 5.5, -9.2, { color: 0xffb060, intensity: 1.3, distance: 18, glow: false, flicker: 0.25 }); lamp(3.2, 5.5, -9.2, { color: 0xffb060, intensity: 1.3, distance: 18, glow: false, flicker: 0.25 });
  lamp(0, 9, 8.5, { color: 0xffe2b0, intensity: 1.3, distance: 24, glow: false, flicker: 0.05 });
  lamp(-11.5, 4, 3, { color: 0xff5a2a, intensity: 0.9, distance: 14, glow: false, flicker: 0.25 }); lamp(11.5, 4, 3, { color: 0xffc030, intensity: 0.9, distance: 14, glow: false, flicker: 0.25 });

  kit.build();
  let drumT = 0;
  const baseUpdate = kit.update;
  return {
    corners: { modi: [-9.4, -2.3], rahul: [9.4, -2.3] }, advisorSpots: { amit: [-9.5, -4.1], sonia: [9.5, -4.1] }, gates: { modi: [-12.1, 0], rahul: [12.1, 0] }, radius: 9.1,
    openGates(u) { const k = clamp01(+u || 0); for (const m of Object.values(curtains)) { m.scale.y = 1 - 0.85 * k; } },
    strikeGong() { gong.strike(); }, setTitle: sign.paint,
    update(dt, t, st) {
      baseUpdate(dt, t, st);
      if (st && st.cheer) { drumT += dt; heads.forEach((h, i) => { h.scale.y = 1 + 1.6 * Math.abs(Math.sin(drumT * 13 + i * 1.7)); }); } else for (const h of heads) if (h.scale.y !== 1) h.scale.y += (1 - h.scale.y) * Math.min(1, dt * 10);
    },
    setQuality: kit.setQuality, dispose: kit.dispose,
  };
}

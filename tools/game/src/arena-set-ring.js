// The stage set for Modi vs Rahul: a toy boxing ring on the plinth deck. Saffron corner on the left, blue on the right, three ropes, padded posts,
// a canvas mat with a big badge, a sponsor skirt, corner stools with parasols, a brass gong at the back in front of a poster wall hung with fan
// banners, and a lighting truss across the front with six spot lamps, a floating title sign and marigold swags. Story space (see arena-stage.js).
//   createRingSet(ctx, root, { S, lift, deck }) -> { corners, advisorSpots, gates, radius, openGates(u), strikeGong(), ringBell(), setTitle(t), update(dt, t, st), dispose() }
import * as THREE from "three";
import { createSetKit, canvasTexture, sloganAtlas, fanBanners, floatingSign, addGong, box, rbox, cyl, sph, tor, lathe, PI, TAU, clamp01, lerp } from "./arena-set.js";

const SAFF = 0xff8418, SAFF2 = 0xf27a10, BLUE = 0x2f7df0, CREAM = 0xf2e8cf, CHAR = 0x2a2420, GOLD = 0xe0a93a, BRASS = 0xb98a34, WOOD = 0x6b4426, IRON = 0x565d68;
const MARI = [0xff8a1a, 0xffc21a, 0xff6a10, 0xffd84a];
const HX = 12.5, HZ = 11.2, RING = 9.9;                        // platform half sizes (x: with the wide side aprons the fighters enter by) and the ropes' half side
const ROPES = [[1.15, 0xff9a2a], [2.05, 0xf4efe0], [2.95, 0x3d86f5]];

export function createRingSet(ctx, root, { S, lift, deck }) {
  const kit = createSetKit(ctx, root, { seed: 3 }), { add, between, garland, bulbs, bunting, banner, lamp, shaft, Q } = kit;
  const DY = -lift / S;                                          // the plinth deck, below the canvas
  const ZB = -deck.shift - deck.d / 2, ZF = -deck.shift + deck.d / 2;
  const aim = (from, to) => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(from[0] - to[0], from[1] - to[1], from[2] - to[2]).normalize());
  const euler = (q) => { const e = new THREE.Euler().setFromQuaternion(q, "YXZ"); return [e.x, e.y, e.z]; };

  // ---------------------------------------------------------------- textures
  const matTex = kit.own(canvasTexture(1024, 920, (g, W, H) => {
    const u = W / (HX * 2), cx = W / 2, cy = H / 2;
    g.fillStyle = "#2b2622"; g.fillRect(0, 0, W, H);                                          // the apron
    for (let i = 0; i < 2600; i++) { g.fillStyle = i % 2 ? "rgba(255,255,255,0.035)" : "rgba(0,0,0,0.12)"; g.fillRect(Math.random() * W, Math.random() * H, 2 + Math.random() * 7, 1); }
    const x0 = cx - RING * u, y0 = cy - RING * u, side = RING * 2 * u;
    g.fillStyle = "#e9dec2"; g.fillRect(x0, y0, side, side);                                   // the canvas inside the ropes
    const grd = g.createLinearGradient(x0, 0, x0 + side, 0);                                   // each half tinted in its fighter's colour
    grd.addColorStop(0, "rgba(255,132,24,0.5)"); grd.addColorStop(0.42, "rgba(255,132,24,0)"); grd.addColorStop(0.58, "rgba(61,134,245,0)"); grd.addColorStop(1, "rgba(61,134,245,0.5)");
    g.fillStyle = grd; g.fillRect(x0, y0, side, side);
    for (let i = 0; i < 1400; i++) { g.fillStyle = i % 3 ? "rgba(120,96,60,0.07)" : "rgba(255,255,255,0.12)"; g.fillRect(x0 + Math.random() * side, y0 + Math.random() * side, 1 + Math.random() * 5, 1 + Math.random() * 2); }
    g.lineWidth = 0.28 * u; g.strokeStyle = "rgba(30,24,20,0.85)"; g.strokeRect(x0 + 0.2 * u, y0 + 0.2 * u, side - 0.4 * u, side - 0.4 * u);   // the inner line
    g.lineWidth = 0.1 * u; g.strokeStyle = "rgba(255,255,255,0.7)"; g.strokeRect(x0 + 0.62 * u, y0 + 0.62 * u, side - 1.24 * u, side - 1.24 * u);
    // the badge: a split ring round an eight pointed star
    g.save(); g.translate(cx, cy);
    for (const [sx, col] of [[-1, "#ff8418"], [1, "#3d86f5"]]) { g.save(); g.beginPath(); g.rect(sx < 0 ? -5.2 * u : 0, -5.2 * u, 5.2 * u, 10.4 * u); g.clip(); g.lineWidth = 0.7 * u; g.strokeStyle = col; g.beginPath(); g.arc(0, 0, 4.4 * u, 0, TAU); g.stroke(); g.restore(); }
    g.lineWidth = 0.14 * u; g.strokeStyle = "#1c1816"; g.beginPath(); g.arc(0, 0, 4.78 * u, 0, TAU); g.stroke(); g.beginPath(); g.arc(0, 0, 4.02 * u, 0, TAU); g.stroke();
    g.beginPath(); for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU - PI / 2, r = (i % 2 ? 1.5 : 3.7) * u; g[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r); } g.closePath();
    g.fillStyle = "#e0a93a"; g.fill(); g.lineWidth = 0.16 * u; g.strokeStyle = "#1c1816"; g.lineJoin = "round"; g.stroke();
    g.fillStyle = "#1c1816"; g.beginPath(); g.arc(0, 0, 1.05 * u, 0, TAU); g.fill(); g.fillStyle = "#ffd60a"; g.font = `${1.15 * u}px Anton, Impact, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("DL", 0, 0.08 * u);
    g.restore();
    // names, painted big at each end (they read from the front)
    g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round";
    for (const [t, x, col] of [["MODI JI", cx - 6.4 * u, "#ff8418"], ["RAHUL JI", cx + 6.4 * u, "#3d86f5"]]) {
      g.font = `${2.2 * u}px Anton, Impact, sans-serif`; g.lineWidth = 0.34 * u; g.strokeStyle = "#1c1816"; g.strokeText(t, x, cy + 7.2 * u); g.fillStyle = col; g.fillText(t, x, cy + 7.2 * u);
    }
    g.font = `${0.62 * u}px "JetBrains Mono", monospace`; g.fillStyle = "rgba(255,240,210,0.78)";                  // the sponsor strip on the front apron
    g.fillText("ALOO = SONA   *   CHAI PE CHARCHA   *   MOMO CO.   *   SAMOSA CITY   *   ACCHE DIN TV   *   ALOO = SONA", cx, H - 0.62 * u);
  }));
  const skirtTex = kit.own(canvasTexture(1024, 64, (g, W, H) => {
    g.fillStyle = "#1c1816"; g.fillRect(0, 0, W, H);
    const cells = [["ALOO = SONA", "#ff8418", "#1c1816"], ["CHAI PE CHARCHA", "#ffd60a", "#1c1816"], ["MOMO CO.", "#f2e8cf", "#1c1816"], ["SAMOSA CITY", "#3d86f5", "#fff"]];
    cells.forEach(([t, bg, fg], i) => { const x = i * 256 + 6; g.fillStyle = bg; g.fillRect(x, 8, 244, 48); g.fillStyle = fg; g.font = "400 36px Anton, Impact, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(t, x + 122, 34); });
  }));
  const posterTex = kit.own(canvasTexture(2048, 560, (g, W, H) => {
    g.fillStyle = "#0e0c14"; g.fillRect(0, 0, W, H);
    const r = g.createRadialGradient(W / 2, H * 0.62, 20, W / 2, H * 0.62, W * 0.5); r.addColorStop(0, "rgba(255,150,60,0.55)"); r.addColorStop(0.5, "rgba(120,40,90,0.22)"); r.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = r; g.fillRect(0, 0, W, H);
    g.fillStyle = "rgba(255,255,255,0.05)"; for (let y = 0; y < H; y += 22) for (let x = (y / 22) % 2 ? 11 : 0; x < W; x += 22) { g.beginPath(); g.arc(x, y, 3.2, 0, TAU); g.fill(); }
    for (const [y, c1, c2] of [[0, "#ff8418", "#3d86f5"], [H - 26, "#3d86f5", "#ff8418"]]) { for (let x = 0; x < W; x += 80) { g.fillStyle = (x / 80) % 2 ? c1 : c2; g.fillRect(x, y, 80, 26); } }
    g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round";
    g.font = "400 250px Anton, Impact, sans-serif"; g.lineWidth = 34; g.strokeStyle = "#0e0c14"; g.strokeText("DHISHOOM", W / 2 + 10, H * 0.55 + 10); g.fillStyle = "#3d86f5"; g.fillText("DHISHOOM", W / 2 + 10, H * 0.55 + 10);
    g.strokeText("DHISHOOM", W / 2 - 8, H * 0.55 - 6); g.fillStyle = "#f2e8cf"; g.fillText("DHISHOOM", W / 2 - 8, H * 0.55 - 6); g.lineWidth = 6; g.strokeStyle = "#ff8418"; g.strokeText("DHISHOOM", W / 2 - 8, H * 0.55 - 6);
    g.font = "700 38px 'JetBrains Mono', monospace"; g.fillStyle = "#ffd60a"; g.fillText("THE  MITRON  CUP   *   BEST OF THREE ROUNDS   *   NO BITING", W / 2, H * 0.84);
    // little mascots: a potato, a lotus, a momo and a chai cup
    const icon = (x, y, fn) => { g.save(); g.translate(x, y); fn(); g.restore(); };
    icon(210, H * 0.58, () => { g.fillStyle = "#c4934f"; g.beginPath(); g.ellipse(0, 0, 100, 70, -0.3, 0, TAU); g.fill(); g.lineWidth = 8; g.strokeStyle = "#1c1816"; g.stroke(); g.fillStyle = "#5c3a1c"; for (const [a, b] of [[-30, -12], [28, 18], [4, -34]]) { g.beginPath(); g.arc(a, b, 7, 0, TAU); g.fill(); } });
    icon(W - 210, H * 0.58, () => { for (let i = -3; i <= 3; i++) { g.save(); g.rotate(i * 0.36); g.fillStyle = i % 2 ? "#ff74ad" : "#ffc4da"; g.beginPath(); g.ellipse(0, -62, 30, 70, 0, 0, TAU); g.fill(); g.lineWidth = 6; g.strokeStyle = "#1c1816"; g.stroke(); g.restore(); } g.fillStyle = "#ffd21e"; g.beginPath(); g.arc(0, 0, 24, 0, TAU); g.fill(); });
    icon(430, H * 0.3, () => { g.fillStyle = "#fff3d8"; g.beginPath(); g.ellipse(0, 6, 58, 40, 0, 0, TAU); g.fill(); g.lineWidth = 6; g.strokeStyle = "#1c1816"; g.stroke(); g.beginPath(); g.moveTo(-16, -28); g.lineTo(0, -52); g.lineTo(16, -28); g.stroke(); });
    icon(W - 430, H * 0.3, () => { g.fillStyle = "#c8772c"; g.beginPath(); g.moveTo(-40, -36); g.lineTo(40, -36); g.lineTo(30, 40); g.lineTo(-30, 40); g.closePath(); g.fill(); g.lineWidth = 6; g.strokeStyle = "#1c1816"; g.stroke(); g.beginPath(); g.arc(52, -4, 20, -1.2, 1.2); g.stroke(); g.fillStyle = "rgba(255,255,255,0.7)"; for (const x of [-14, 10]) { g.beginPath(); g.ellipse(x, -62, 6, 18, 0.3, 0, TAU); g.fill(); } });
    // sponsors along the bottom
    const sp = ["ALOO = SONA", "CHAI PE CHARCHA", "MOMO CO.", "SAMOSA CITY", "ACCHE DIN TV"]; g.font = "400 44px Anton, Impact, sans-serif";
    sp.forEach((t, i) => { const x = 140 + i * ((W - 280) / 4); g.fillStyle = "rgba(242,232,207,0.12)"; g.fillRect(x - 150, H - 100, 300, 58); g.fillStyle = "rgba(242,232,207,0.85)"; g.fillText(t, x, H - 70); });
  }));
  // ---------------------------------------------------------------- the platform
  add("solid", rbox(HX * 2, 0.9, HZ * 2, 0.12), CHAR, { p: [0, -0.45, 0], lo: 0.9 });
  for (const sz of [-1, 1]) add("metal", box(HX * 2 + 0.12, 0.1, 0.2), GOLD, { p: [0, 0.03, sz * HZ], lo: 1 });
  for (const sx of [-1, 1]) add("metal", box(0.2, 0.1, HZ * 2 + 0.12), GOLD, { p: [sx * HX, 0.03, 0], lo: 1 });
  const mat = kit.litMaterial(matTex, { emissive: 0.16, roughness: 0.92 });
  const top = new THREE.Mesh(kit.own(new THREE.PlaneGeometry(HX * 2, HZ * 2).rotateX(-PI / 2)), mat); top.position.y = 0.012; top.receiveShadow = true; top.name = "ring-mat"; kit.group.add(top);
  const skirtMat = kit.litMaterial(skirtTex, { emissive: 0.45, roughness: 0.85 });
  for (const [x, z, ry, w] of [[0, HZ + 0.011, 0, HX * 2], [0, -HZ - 0.011, PI, HX * 2], [HX + 0.011, 0, PI / 2, HZ * 2], [-HX - 0.011, 0, -PI / 2, HZ * 2]]) {
    const g = kit.own(new THREE.PlaneGeometry(w, 0.8)); const m = new THREE.Mesh(g, skirtMat); m.position.set(x, -0.45, z); m.rotation.y = ry; kit.group.add(m);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * (w / 25));
  }
  // steps down to the deck at both ends, where the fighters come in
  for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) add("solid", rbox(0.95, 0.3 * (3 - k), 5.2, 0.06), k % 2 ? 0x4a4038 : 0x5a4f44, { p: [sx * (HX + 0.475 + k * 0.95), DY + 0.15 * (3 - k), 0] });

  // ---------------------------------------------------------------- posts, ropes, gates
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * RING, z = sz * RING, team = sx < 0 ? SAFF : BLUE;
    add("metal", box(1.15, 0.16, 1.15), IRON, { p: [x, 0.08, z], lo: 0.9 });
    add("metal", cyl(0.36, 0.4, 3.9, 12), 0xb4bcc8, { p: [x, 1.95, z] });
    for (const [y] of ROPES) add("solid", rbox(0.5 * 2, 0.62, 0.5 * 2, 0.22), team, { p: [x, y, z], lo: 0.8 });
    add("metal", sph(0.44, 10, 7), GOLD, { p: [x, 4.1, z], lo: 1 });
  }
  const rope = (list, a, b, y, c) => between(list, [a[0], y, a[1]], [b[0], y, b[1]], 0.11, c, { n: 8, lo: 0.85 });
  for (const [y, c] of ROPES) {
    rope("solid", [-RING, -RING], [RING, -RING], y, c); rope("solid", [-RING, RING], [RING, RING], y, c);
    for (const sx of [-1, 1]) { rope("solid", [sx * RING, -RING], [sx * RING, -1.9], y, c); rope("solid", [sx * RING, 1.9], [sx * RING, RING], y, c); }
  }
  for (const [x, z, ax] of [[0, -RING, 0], [0, RING, 0], [-RING, -5.9, 1], [-RING, 5.9, 1], [RING, -5.9, 1], [RING, 5.9, 1]]) {                 // the straps that hold the three ropes together
    add("solid", box(0.1, 1.95, 0.05), CREAM, { p: [x, 2.05, z], r: [0, ax ? PI / 2 : 0, 0], lo: 1 });
  }
  const gates = {};
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) { add("metal", cyl(0.2, 0.25, 3.5, 10), GOLD, { p: [sx * RING, 1.75, sz * 1.9] }); add("metal", sph(0.3, 8, 6), 0xffe9a0, { p: [sx * RING, 3.65, sz * 1.9], lo: 1 }); }
    const s2 = kit.sub("solid");
    for (const [y, c] of ROPES) between(s2, [sx * RING, y, -1.9], [sx * RING, y, 1.9], 0.11, c, { n: 8, lo: 0.85 });
    gates[sx] = kit.mesh(s2);
  }

  // ---------------------------------------------------------------- the corners: stool, bucket, table, parasol
  const urn = [[0, 0], [0.14, 0.02], [0.1, 0.07], [0.25, 0.22], [0.24, 0.34], [0.1, 0.44], [0.16, 0.5], [0, 0.49]];
  for (const [s, team, stripe] of [[-1, SAFF, SAFF2], [1, BLUE, 0x2160c8]]) {
    const sx = s * 9.4, sz = -2.3;
    add("solid", cyl(0.42, 0.42, 0.14, 12), team, { p: [sx, 0.72, sz] });
    for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU; add("solid", cyl(0.05, 0.06, 0.68, 6), WOOD, { p: [sx + Math.cos(a) * 0.24, 0.34, sz + Math.sin(a) * 0.24], r: [Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12] }); }
    add("solid", cyl(0.3, 0.24, 0.5, 10), 0x9aa3ae, { p: [s * 9.0, 0.25, 0.9] }); add("solid", tor(0.28, 0.035, TAU, 5, 12), 0x6a727c, { p: [s * 9.0, 0.5, 0.9], r: [PI / 2, 0, 0], lo: 1 });
    add("solid", cyl(0.1, 0.1, 0.75, 6), 0xdff4fa, { p: [s * 8.5, 0.38, 0.8], lo: 1 });
    const tx = s * 8.55, tz = -6.0;
    add("solid", cyl(0.55, 0.55, 0.1, 12), WOOD, { p: [tx, 1.0, tz] }); add("solid", cyl(0.09, 0.2, 1.0, 8), WOOD, { p: [tx, 0.5, tz] });
    add("solid", lathe(urn, 10), CREAM, { p: [tx - 0.18, 1.05, tz], s: [0.8, 0.95, 0.8] });
    for (const d of [0.14, 0.34]) add("metal", cyl(0.08, 0.06, 0.16, 8), GOLD, { p: [tx + d, 1.13, tz + d * 0.6 - 0.2] });
    add("solid", cyl(0.06, 0.06, 3.9, 6), WOOD, { p: [tx, 1.95, tz - 0.1] });
    for (let k = 0; k < 10; k++) add("cloth", new THREE.ConeGeometry(1.55, 0.62, 2, 1, true, (k / 10) * TAU, TAU / 10), k % 2 ? CREAM : stripe, { p: [tx, 4.1, tz - 0.1], lo: 0.85, sway: 0 });
    add("metal", sph(0.12, 8, 6), GOLD, { p: [tx, 4.48, tz - 0.1], lo: 1 });
  }

  // ---------------------------------------------------------------- the poster wall, the gong, the fan banners
  const WALL = HX + 3.0, WZ = ZB + 0.45;
  add("solid", box(WALL * 2, 9.4, 0.4), 0x1c1816, { p: [0, DY + 4.7, WZ], lo: 0.9 });
  const poster = new THREE.Mesh(kit.own(new THREE.PlaneGeometry(WALL * 2 - 1, 7.9)), kit.litMaterial(posterTex, { emissive: 0.5, roughness: 0.85 })); poster.position.set(0, DY + 4.6, WZ + 0.215); kit.group.add(poster);
  for (const sx of [-1, 1]) { add("solid", box(0.7, 9.8, 0.7), CHAR, { p: [sx * (WALL - 0.2), DY + 4.9, WZ + 0.1] }); add("metal", sph(0.5, 8, 6), GOLD, { p: [sx * (WALL - 0.2), DY + 10.05, WZ + 0.1], lo: 1 }); }
  add("metal", box(WALL * 2, 0.22, 0.6), GOLD, { p: [0, DY + 9.45, WZ + 0.05], lo: 1 });
  for (let i = 0; i < WALL * 2 - 1; i++) add("cloth", new THREE.CircleGeometry(0.5, 8, PI, PI), i % 3 === 0 ? SAFF : i % 3 === 1 ? CREAM : BLUE, { p: [-WALL + 0.5 + i + 0.5, DY + 9.3, WZ + 0.36], lo: 1, swayFrom: "top", sway: 0.6 });
  bulbs([-WALL + 0.5, DY + 9.62, WZ + 0.45], [WALL - 0.5, DY + 9.62, WZ + 0.45], 0, Math.round(WALL * 2 * (Q ? 1.4 : 0.8)), [[2.2, 1.5, 0.6], [2.2, 2.0, 1.2]], 0.1);
  fanBanners(kit, kit.own(sloganAtlas(["GO MODI JI", "GO RAHUL JI", "ALOO = SONA", "MITRON!", "SAMOSA BREAK?", "REF IS BLIND", "I CAME FOR FOOD", "ONE MORE SLAP!"])), [-WALL + 3.2, DY + 9.0, WZ + 0.75], [WALL - 3.2, DY + 9.0, WZ + 0.75], 0.5, 8, 3.2, 2.1);
  // the gong, on its frame at the back of the platform
  const gong = addGong(kit, { x: 0, z: ZB + 1.1, deck: DY, pivot: 4.75, radius: 1.45 });

  // ---------------------------------------------------------------- the lighting truss across the front, masts, bell, banners
  const MX = HX + 1.9, MZ = ZF - 0.8, TY = 12.0;
  for (const sx of [-1, 1]) {
    add("solid", box(1.7, 1.2, 1.7), 0x3a332d, { p: [sx * MX, DY + 0.6, MZ] });
    add("metal", box(0.62, TY + 0.9 - DY, 0.62), 0x2b2f36, { p: [sx * MX, (TY + 0.9 + DY) / 2, MZ] });
    for (let k = 0; k < 9; k++) add("metal", box(0.7, 0.1, 0.7), 0xe0a93a, { p: [sx * MX, DY + 1.5 + k * 1.35, MZ], lo: 1 });
    add("metal", sph(0.5, 10, 8), GOLD, { p: [sx * MX, TY + 1.4, MZ], lo: 1 });
  }
  const tx0 = -MX, tx1 = MX;
  between("metal", [tx0, TY + 0.45, MZ], [tx1, TY + 0.45, MZ], 0.09, 0x2b2f36); between("metal", [tx0, TY - 0.45, MZ], [tx1, TY - 0.45, MZ], 0.09, 0x2b2f36);
  const nd = Math.round((tx1 - tx0) / 1.1);
  for (let i = 0; i < nd; i++) { const xa = lerp(tx0, tx1, i / nd), xb = lerp(tx0, tx1, (i + 1) / nd), up = i % 2; between("metal", [xa, up ? TY + 0.45 : TY - 0.45, MZ], [xb, up ? TY - 0.45 : TY + 0.45, MZ], 0.045, 0x3a3f48, { lo: 1 }); }
  const heads = [-10.5, -6.3, -2.1, 2.1, 6.3, 10.5], tints = [[1, 0.62, 0.3], [1, 0.9, 0.7], [1, 0.9, 0.7], [1, 0.9, 0.7], [1, 0.9, 0.7], [0.45, 0.65, 1]];
  heads.forEach((x, i) => {
    const from = [x, TY - 1.1, MZ - 0.2], to = [x * 0.3, 0, -1.5 + (i % 2) * 1.6], q = aim(from, to), e = euler(q), dir = new THREE.Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]).normalize();
    between("metal", [x, TY - 0.45, MZ], [x, TY - 1.0, MZ - 0.1], 0.05, 0x3a3f48);
    add("metal", cyl(0.4, 0.62, 1.15, 12), 0x23262c, { p: [from[0] + dir.x * 0.5, from[1] + dir.y * 0.5, from[2] + dir.z * 0.5], r: e });
    add("glow", cyl(0.5, 0.5, 0.07, 14), [2.6 * tints[i][0], 2.6 * tints[i][1], 2.6 * tints[i][2]], { p: [from[0] + dir.x * 1.08, from[1] + dir.y * 1.08, from[2] + dir.z * 1.08], r: e });
    if (Q > 0) shaft([from[0] + dir.x * 1.1, from[1] + dir.y * 1.1, from[2] + dir.z * 1.1], to, 2.3, [0.9 * tints[i][0], 0.75 * tints[i][1], 0.55 * tints[i][2]], { rTop: 0.45, k: 0.9 });
  });
  for (let i = 0; i < 5; i++) garland([lerp(-10.5, 10.5, i / 5) + 0.2, TY - 0.55, MZ + 0.05], [lerp(-10.5, 10.5, (i + 1) / 5) - 0.2, TY - 0.55, MZ + 0.05], 0.9, Math.round(14 * (Q ? 1 : 0.5)), 0.17, MARI, { leaves: true, off: i });
  banner(-MX + 1.2, TY - 0.6, MZ + 0.42, 1.8, 4.6, SAFF, GOLD); banner(MX - 1.2, TY - 0.6, MZ + 0.42, 1.8, 4.6, BLUE, GOLD);
  bunting([-MX, TY + 1.2, MZ], [-WALL + 0.5, DY + 9.7, WZ + 0.6], 1.6, 16, 0.85, [SAFF, CREAM, BLUE, 0xffd60a]); bunting([MX, TY + 1.2, MZ], [WALL - 0.5, DY + 9.7, WZ + 0.6], 1.6, 16, 0.85, [BLUE, CREAM, SAFF, 0xffd60a]);
  // a ship's bell on the left mast, struck on every "bell"
  const bellPivot = new THREE.Group(); bellPivot.position.set(-MX + 1.1, 6.3, MZ + 0.2); kit.group.add(bellPivot);
  const bellGeo = kit.own(new THREE.LatheGeometry([[0.08, 0.5], [0.3, 0.42], [0.44, 0.1], [0.56, -0.28], [0.6, -0.4], [0.5, -0.42]].map(([r, y]) => new THREE.Vector2(r, y)), 12));
  const bellM = new THREE.Mesh(bellGeo, kit.own(new THREE.MeshStandardMaterial({ color: 0xd9a63a, roughness: 0.3, metalness: 0.8, emissive: 0x3a2a08, emissiveIntensity: 0.5, side: THREE.DoubleSide }))); bellM.position.y = -0.4; bellM.castShadow = true; bellPivot.add(bellM);
  between("metal", [-MX + 1.1, 6.3, MZ + 0.2], [-MX + 0.31, 6.3, MZ + 0.2], 0.05, IRON); between("metal", [-MX + 0.31, 6.3, MZ + 0.2], [-MX + 0.31, 6.3, MZ], 0.05, IRON);
  let bellT = 99;
  kit.live.push((dt) => { if (bellT > 4) return; bellT += dt; bellPivot.rotation.z = 0.5 * Math.exp(-1.6 * bellT) * Math.sin(bellT * 11); if (bellT > 4) bellPivot.rotation.z = 0; });

  // ---------------------------------------------------------------- the floating title sign, high over the poster wall (out of every camera's way)
  const sign = floatingSign(kit, "Modi vs Rahul", { sub: "DHISHOOM LEAGUE", x: 0, y: DY + 12.6, z: WZ + 0.9, tint: [1, 0.7, 0.35] });

  // ---------------------------------------------------------------- lights (through the atmosphere's lamp pool)
  lamp(-6, 11, 8.5, { color: 0xffe2b0, intensity: 1.5, distance: 24, glow: false, flicker: 0.04 }); lamp(6, 11, 8.5, { color: 0xffe2b0, intensity: 1.5, distance: 24, glow: false, flicker: 0.04 });
  lamp(-HX - 0.5, 4.2, -3, { color: 0xff8a1f, intensity: 1.1, distance: 15, glow: false, flicker: 0.2 }); lamp(HX + 0.5, 4.2, -3, { color: 0x4a8dff, intensity: 1.1, distance: 15, glow: false, flicker: 0.2 });

  kit.build();
  return {
    corners: { modi: [-9.4, -2.3], rahul: [9.4, -2.3] }, advisorSpots: { amit: [-9.5, -4.1], sonia: [9.5, -4.1] }, gates: { modi: [-12.1, 0], rahul: [12.1, 0] }, radius: 9.1,
    openGates(u) { const k = clamp01(+u || 0); for (const m of Object.values(gates)) m.scale.y = 1 - 0.93 * k; },
    strikeGong() { gong.strike(); }, ringBell() { bellT = 0; }, setTitle: sign.paint,
    update: kit.update, setQuality: kit.setQuality, dispose: kit.dispose,
  };
}

// Easter eggs (owner: interactions agent): a hidden stone chamber near the edge of the map, bricked up with a wall of clay pots and marked by a
// "403 FORBIDDEN" sign. Smash through and you find a lamp-lit shrine, a heap of marigolds and coins and a stele with a flag{...} for the
// cybersecurity blog. A glowing coin trail leads there from the nearest road for the curious.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { TAU, clamp, yawQ } from "./interact-kit.js";

const FLAG = "flag{r41n_w0rld_dr1v3r_f0und_th3_s3cr3t_r00m}";

export function createSecrets(kit, stats, collect, props) {
  const { ctx, H, rng, mats } = kit, RAP = kit.RAPIER, CD = RAP.ColliderDesc, m4 = kit.mat4;
  const fx = () => kit.fx;
  const stoneC = kit.stoneCol(21.3, 0x8c8676, 0x3f5c30, 1.4);
  const W_ = 5.6, D_ = 5.2, WALL = 0.6, HH = 2.9, DOOR = 3.3;

  // ---- find a hidden flat spot far from every road, near the rim of the map
  let spot = null, bestScore = -1;
  const hidden = (x, z) => { let m = 1e9; for (const zn of ctx.zones) m = Math.min(m, Math.hypot(x - zn.x, z - zn.z) - zn.radius); if (kit.roads.length) m = Math.min(m, kit.roadDist(x, z) + 4); const sp = ctx.world.spawn; if (sp) m = Math.min(m, Math.hypot(x - sp.x, z - sp.z) - 12); return m; };
  for (let t = 0; t < 1800; t++) {
    const lvl = t < 700 ? 0 : t < 1300 ? 1 : 2, a = rng() * TAU, d = kit.BR - 74 + rng() * (lvl ? 56 : 40), x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (kit.roads.length && kit.roadDist(x, z) < (lvl ? 7 : 10)) continue;
    if (!kit.free(x, z, lvl === 0 ? 7.6 : 6.6, { slope: 0.5, keepK: lvl === 0 ? 1 : lvl === 1 ? 0.6 : 0.3 })) continue;
    const sc = hidden(x, z) - lvl * 30; if (sc > bestScore) { bestScore = sc; spot = { x, z, a }; }
    if (t > 700 && spot) break;
  }
  if (!spot) { console.warn("[secrets] no spot for the hidden room"); return null; }
  const sx = spot.x, sz = spot.z, th = Math.atan2(-spot.x, -spot.z) + Math.PI;   // door (+Z local) faces the centre of the map
  const fp = kit.footprint(sx, sz, 5.4), y0 = fp.max + 0.18;
  const Mg = new THREE.Matrix4().makeTranslation(sx, y0, sz).multiply(new THREE.Matrix4().makeRotationY(th));
  const Wd = (lx, lz) => [sx + lx * Math.cos(th) + lz * Math.sin(th), sz - lx * Math.sin(th) + lz * Math.cos(th)];
  const sc = (x, y, z) => stoneC(x - sx, y - y0, z - sz), q = yawQ(th);
  const stone = [], paint = [];
  const wall = (w, h, d, lx, ly, lz) => { stone.push({ g: new RoundedBoxGeometry(w, h, d, 2, 0.06), c: sc, m: Mg.clone().multiply(m4(lx, ly + h / 2, lz)) }); const [wx, wz] = Wd(lx, lz); kit.addStatic(CD.cuboid(w / 2, h / 2, d / 2).setTranslation(wx, y0 + ly + h / 2, wz).setRotation(q).setFriction(0.6), "stone"); };
  const pw = (W_ + 2 * WALL - DOOR) / 2;
  // platform (down to the lowest ground), back + side walls, the front wall with a door gap, a lintel and the roof
  const PH_ = y0 - fp.min + 0.6;
  stone.push({ g: new RoundedBoxGeometry(W_ + 3.2, PH_, D_ + 3.2, 2, 0.08), c: sc, m: Mg.clone().multiply(m4(0, -PH_ / 2, 0)) });
  { const [px, pz] = Wd(0, 0); kit.addStatic(CD.cuboid((W_ + 3.2) / 2, (y0 - fp.min + 0.6) / 2, (D_ + 3.2) / 2).setTranslation(px, (y0 + fp.min - 0.6) / 2, pz).setRotation(q).setFriction(0.9), "stone"); }
  wall(W_ + 2 * WALL, HH, WALL, 0, 0, -D_ / 2 - WALL / 2);
  wall(WALL, HH, D_ + WALL, -W_ / 2 - WALL / 2, 0, 0); wall(WALL, HH, D_ + WALL, W_ / 2 + WALL / 2, 0, 0);
  wall(pw, HH, WALL, -(DOOR / 2 + pw / 2), 0, D_ / 2 + WALL / 2); wall(pw, HH, WALL, DOOR / 2 + pw / 2, 0, D_ / 2 + WALL / 2);
  wall(DOOR + 0.2, 0.7, WALL, 0, HH - 0.7, D_ / 2 + WALL / 2);
  stone.push({ g: new RoundedBoxGeometry(W_ + 2 * WALL + 1.6, 0.45, D_ + 2 * WALL + 1.6, 2, 0.08), c: sc, m: Mg.clone().multiply(m4(0, HH + 0.225, 0)) });
  for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) paint.push({ g: new THREE.ConeGeometry(0.28, 0.7, 6), c: 0xff8a1f, m: Mg.clone().multiply(m4(lx * (W_ / 2 + 0.6), HH + 0.8, lz * (D_ / 2 + 0.6))) });
  paint.push({ g: new THREE.ConeGeometry(0.5, 1.2, 8), c: 0xc2271a, m: Mg.clone().multiply(m4(0, HH + 1.05, 0)) });
  // floor mat: concentric rings of marigold colours
  paint.push({ g: new THREE.CircleGeometry(2.1, 36).rotateX(-Math.PI / 2), c: (x, y, z) => { const r = Math.hypot(x - sx, z - sz); const k = Math.floor(r * 3.2); return [0xc2271a, 0xffc61a, 0xff8a1f, 0xefe9d6][k & 3]; }, m: Mg.clone().multiply(m4(0, 0.03, -0.2)) });
  kit.deco.add("stone", stone, sx, sz); kit.deco.add("paint", paint, sx, sz);

  // ---- inside: diyas, lamps, loot, the flag stele
  const flames = [];
  for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const [px, pz] = Wd(lx * (W_ / 2 - 0.45), lz * (D_ / 2 - 0.45)); flames.push(fx().flames.add(px, y0 + 0.5, pz, 1.4)); kit.deco.add("stone", [{ g: new THREE.CylinderGeometry(0.2, 0.26, 0.5, 8), c: 0x8a8270, m: m4(px, y0 + 0.25, pz) }], px, pz); }
  { const [px, pz] = Wd(0, -0.4); kit.lamp({ position: new THREE.Vector3(px, y0 + 2.0, pz), color: 0xffb347, intensity: 1.8, distance: 11, flicker: 0.3, glow: 1.3 }); const [ox, oz] = Wd(0, D_ / 2 + 1.5); kit.lamp({ position: new THREE.Vector3(ox, y0 + 1.5, oz), color: 0xffa030, intensity: 0.8, distance: 8, flicker: 0.4, glow: 0.8 }); }
  for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU, [px, pz] = Wd(Math.cos(a) * 1.6, -0.2 + Math.sin(a) * 1.4); collect.add("marigold", px, y0 + 0.95, pz); }
  for (let k = 0; k < 6; k++) { const [px, pz] = Wd((k - 2.5) * 0.8, 1.2); collect.add("coin", px, y0 + 1.0, pz); }
  { const [px, pz] = Wd(-1.9, -1.6); collect.add("diya", px, y0 + 0.02, pz); }
  // the flag stele
  const PW = 640, PH = 480;
  const drawFlag = (g, revealed) => {
    g.fillStyle = "#0a0a08"; g.fillRect(0, 0, PW, PH); g.lineWidth = 6; g.strokeStyle = "#ffd60a"; g.strokeRect(14, 14, PW - 28, PH - 28);
    g.textBaseline = "alphabetic"; g.fillStyle = "#ff8a1f"; g.font = 'bold 30px "JetBrains Mono", monospace'; g.fillText("$ cat flag.txt", 40, 80);
    g.fillStyle = revealed ? "#ffe14a" : "#6b5a1a"; g.shadowColor = revealed ? "rgba(255,210,40,0.9)" : "transparent"; g.shadowBlur = revealed ? 18 : 0; g.font = 'bold 40px "JetBrains Mono", monospace';
    const txt = revealed ? FLAG : "flag{" + "?".repeat(FLAG.length - 6) + "}"; const per = 24; let y = 180;
    for (let i = 0; i < txt.length; i += per) { g.fillText(txt.slice(i, i + per), 40, y); y += 62; }
    g.shadowBlur = 0; g.fillStyle = "#efe9d6"; g.font = '26px "JetBrains Mono", monospace'; g.fillText(revealed ? "// nobody checks the pots. you did." : "// you are not supposed to be here", 40, PH - 70);
    g.fillStyle = "#ff8a1f"; g.font = '34px "Permanent Marker", cursive'; g.fillText(revealed ? "403 bypassed" : "403 FORBIDDEN", 40, PH - 28);
  };
  const ftex = kit.canvasTex(PW, PH, (g) => drawFlag(g, false), { aniso: 8 });
  const fmat = kit.own(new THREE.MeshStandardMaterial({ map: ftex, emissiveMap: ftex, emissive: 0xffffff, emissiveIntensity: 1.1, roughness: 0.5 }));
  const [fx0, fz0] = Wd(0, -D_ / 2 + 0.6), [px0, pz0] = Wd(0, -D_ / 2 + 0.83);
  kit.deco.add("stone", [{ g: new RoundedBoxGeometry(3.4, 2.8, 0.4, 2, 0.07), c: sc, m: Mg.clone().multiply(m4(0, 1.4, -D_ / 2 + 0.6)) }], fx0, fz0);
  const plate = new THREE.Mesh(kit.own(new THREE.PlaneGeometry(3.0, 2.25)), fmat); plate.position.set(px0, y0 + 1.4, pz0); plate.rotation.y = th; kit.group.add(plate);
  kit.addStatic(CD.cuboid(1.7, 1.4, 0.2).setTranslation(fx0, y0 + 1.4, fz0).setRotation(q), "stone");
  collect.reserve(1);

  // ---- the pot wall in the doorway (breakable), a sign, and a coin trail from the road
  const [dx0, dz0] = Wd(0, D_ / 2 + 0.55);
  if (props && props.potWall) props.potWall(dx0, dz0, th, 5, 5, y0);
  const [gx, gz] = Wd(DOOR / 2 + 1.5, D_ / 2 + 2.4);
  const signGeo = kit.own(new THREE.PlaneGeometry(1.7, 1.0)), sTex = kit.canvasTex(512, 300, (g) => {
    g.fillStyle = "#16130c"; g.fillRect(0, 0, 512, 300); g.lineWidth = 8; g.strokeStyle = "#c2271a"; g.strokeRect(10, 10, 492, 280);
    g.fillStyle = "#ffd60a"; g.font = '120px Anton, Impact, sans-serif'; g.textAlign = "center"; g.fillText("403", 256, 140); g.fillStyle = "#efe9d6"; g.font = 'bold 40px "JetBrains Mono", monospace'; g.fillText("FORBIDDEN", 256, 200);
    g.fillStyle = "#ff8a1f"; g.font = '30px "Permanent Marker", cursive'; g.fillText("authorised pots only", 256, 255);
  });
  const sMat = kit.own(new THREE.MeshStandardMaterial({ map: sTex, emissiveMap: sTex, emissive: 0xffffff, emissiveIntensity: 0.9, roughness: 0.6 }));
  const sign = new THREE.Mesh(signGeo, sMat); const gy = H(gx, gz); sign.position.set(gx, gy + 1.9, gz); sign.rotation.y = th; sign.translateZ(0.07); kit.group.add(sign);
  kit.deco.add("wood", [{ g: new THREE.CylinderGeometry(0.07, 0.09, 2.5, 8), c: 0x5a3a1c, m: m4(gx, gy + 1.2, gz) }, { g: new THREE.BoxGeometry(1.9, 1.2, 0.08), c: 0x3a2412, m: m4(gx, gy + 1.9, gz, 0, th, 0) }], gx, gz);
  kit.lamp({ position: new THREE.Vector3(gx, gy + 2.4, gz), color: 0xffa030, intensity: 0.7, distance: 6, flicker: 0.4, glow: 0.6 });
  kit.claim(sx, sz, 8.5);
  if (kit.roads.length) {   // coin trail from the closest road point to the door
    let best = 1e9, bx = 0, bz = 0; for (const s of kit.roads) { const px = sx - s.ax, pz = sz - s.az, t = clamp(px * s.tx + pz * s.tz, 0, s.len), qx = s.ax + s.tx * t, qz = s.az + s.tz * t, d = Math.hypot(sx - qx, sz - qz); if (d < best) { best = d; bx = qx; bz = qz; } }
    const [ex, ez] = Wd(0, D_ / 2 + 5), n = Math.min(18, Math.floor(Math.hypot(ex - bx, ez - bz) / 3.2));
    for (let k = 1; k < n; k++) { const u = k / n, x = bx + (ex - bx) * u + Math.sin(k * 0.9) * 0.9, z = bz + (ez - bz) * u + Math.cos(k * 0.8) * 0.9; if (collect.okAt(x, z, 0.7, { ignoreOcc: true })) collect.ground("coin", x, z); }
  }
  // ---- reveal
  let revealed = false, rev = 0;
  const [cx, cz] = Wd(0, -0.5);
  return {
    spot: { x: sx, z: sz },
    update(dt, t) {
      if (revealed) { if (rev < 1) { rev = Math.min(1, rev + dt); } return; }
      const st = ctx.focus || ctx.vehicle.state, dx = st.position.x - cx, dz = st.position.z - cz;
      if (dx * dx + dz * dz < 20) {
        revealed = true; drawFlag(ftex.userData.canvas.getContext("2d"), true); ftex.needsUpdate = true; fmat.emissiveIntensity = 1.5;
        const f = fx(); f.petals(cx, y0 + 2.4, cz, 90, { spread: 3.4, up: 5 }); f.sparks(cx, y0 + 1.6, cz, 50, { color: 0xffe14a, speed: 5, up: 4, size: 0.3, life: 1.8, gravity: 2.5 }); f.ring(cx, y0, cz, { color: 0xffe14a, r0: 0.5, r1: 7, w: 0.6, life: 1.6, intensity: 2.0 });
        f.light(cx, y0 + 2.5, cz, { intensity: 4, distance: 14, life: 2.2 });
        stats.collected++; ctx.events.emit("collect", { kind: "flag", x: cx, y: y0 + 1.5, z: cz, count: 1 });
        try { ctx.ui && ctx.ui.banner && ctx.ui.banner(FLAG, 7000); } catch (e) { /* ui optional */ }
      }
    },
    dispose() {},
  };
}

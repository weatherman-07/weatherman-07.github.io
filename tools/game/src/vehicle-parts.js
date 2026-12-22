// Materials, canvas textures, wheels and the driver for the rickshaw model (owner: vehicle agent).
import * as THREE from "three";
import { Bucket, canvasTex, smooth } from "./vehicle-geo.js";

export const COL = {
  yellow: 0xffc40d, yellowDeep: 0xe59f00, ink: 0x0d0d0d, black: 0x151515, saffron: 0xff8a1f, vermilion: 0xc2271a, cream: 0xefe9d6,
  chrome: 0xd9dcdf, brass: 0xc99a3b, rubber: 0x161616, khaki: 0xb59a58, skin: 0x93603f, trouser: 0x5d5340, marigold: 0xff9a0a, marigold2: 0xffc000,
};

export function makeMaterials() {
  const m = {};
  m.paint = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.0, clearcoat: 1, clearcoatRoughness: 0.1, emissive: 0xffa800, emissiveIntensity: 0.03 });
  m.trim = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.15 });
  m.rubber = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
  m.metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.85 });
  m.rim = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.2 });
  m.fabric = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97, metalness: 0, side: THREE.DoubleSide });
  m.glass = new THREE.MeshPhysicalMaterial({ color: 0x8fb0c4, transparent: true, opacity: 0.2, roughness: 0.05, metalness: 0, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false });
  m.skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0 });
  m.beads = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, metalness: 0, emissive: 0x331a00, emissiveIntensity: 0.6 });
  // lights (emissive; the model animates their intensity)
  m.head = new THREE.MeshStandardMaterial({ color: 0xfff3d4, emissive: 0xffe3a6, emissiveIntensity: 2.6, roughness: 0.2 });
  m.tail = new THREE.MeshStandardMaterial({ color: 0x4a0a05, emissive: 0xff2410, emissiveIntensity: 1.1, roughness: 0.25 });
  m.indL = new THREE.MeshStandardMaterial({ color: 0x4a2c00, emissive: 0xff9a00, emissiveIntensity: 0.1, roughness: 0.3 });
  m.indR = m.indL.clone();
  m.rev = new THREE.MeshStandardMaterial({ color: 0x555555, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.3 });
  m.dial = new THREE.MeshStandardMaterial({ color: 0x221a08, emissive: 0xffb347, emissiveIntensity: 1.4, roughness: 0.4 });
  return m;
}

// ----------------------------------------------------------------------------------------------------------- textures
const FONT = (px) => `${Math.round(px)}px Anton, Impact, "Arial Narrow", sans-serif`;
const fitText = (g, text, maxW, px) => { g.font = FONT(px); const w = g.measureText(text).width; if (w > maxW) g.font = FONT(px * maxW / w); };
export function makeTextures() {
  const t = {};
  t.plate = canvasTex(512, 128, (g, w, h) => {
    g.fillStyle = "#ffc40d"; g.fillRect(0, 0, w, h);
    g.strokeStyle = "#0d0d0d"; g.lineWidth = 8; g.strokeRect(8, 8, w - 16, h - 16);
    g.fillStyle = "#0d0d0d"; g.textAlign = "center"; g.textBaseline = "middle"; fitText(g, "WEATHERMAN07", w - 64, 90); g.fillText("WEATHERMAN07", w / 2, h / 2 + 5);
    for (const [x, y] of [[26, 26], [w - 26, 26], [26, h - 26], [w - 26, h - 26]]) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); }
  });
  t.rear = canvasTex(1024, 400, (g, w, h) => {                       // canvas rear curtain: big yellow lettering
    g.fillStyle = "rgba(0,0,0,0)"; g.clearRect(0, 0, w, h);
    g.fillStyle = "#ffc40d"; g.textAlign = "center"; g.textBaseline = "middle";
    fitText(g, "WEATHERMAN07", w * 0.9, 200); g.fillText("WEATHERMAN07", w / 2, h * 0.38);
    g.fillStyle = "#ff8a1f"; g.fillRect(w * 0.08, h * 0.62, w * 0.84, 7);
    g.fillStyle = "#efe9d6"; g.font = '58px "Permanent Marker", Anton, cursive'; g.fillText("HORN OK PLEASE", w / 2, h * 0.8);
  });
  t.side = canvasTex(1024, 256, (g, w, h) => {                       // painted lettering on the yellow tub
    g.clearRect(0, 0, w, h);
    g.fillStyle = "#0d0d0d"; g.textAlign = "left"; g.textBaseline = "middle"; fitText(g, "WEATHERMAN 07", w - 250, 170); const tw = g.measureText("WEATHERMAN ").width; g.fillText("WEATHERMAN", 28, h * 0.5);
    g.fillStyle = "#c2271a"; g.fillText("07", 28 + tw, h * 0.5);
    g.fillStyle = "#0d0d0d"; g.beginPath(); g.moveTo(w - 150, 40); g.lineTo(w - 80, 40); g.lineTo(w - 112, 112); g.lineTo(w - 62, 112); g.lineTo(w - 150, 220); g.lineTo(w - 124, 140); g.lineTo(w - 168, 140); g.closePath(); g.fill();
  });
  t.hazard = canvasTex(512, 64, (g, w, h) => {
    g.fillStyle = "#0d0d0d"; g.fillRect(0, 0, w, h); g.fillStyle = "#ffc40d";
    for (let x = -h; x < w + h; x += 44) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 22, h); g.lineTo(x + 22 + h, 0); g.lineTo(x + h, 0); g.closePath(); g.fill(); }
  });
  t.eye = canvasTex(256, 256, (g, w, h) => {                         // nazar (evil eye) sticker
    g.clearRect(0, 0, w, h);
    const ring = (r, c) => { g.fillStyle = c; g.beginPath(); g.arc(w / 2, h / 2, r, 0, 7); g.fill(); };
    ring(124, "#0d0d0d"); ring(112, "#2b6fd6"); ring(80, "#efe9d6"); ring(50, "#1b4fa8"); ring(24, "#0d0d0d");
  });
  return t;
}

// ----------------------------------------------------------------------------------------------------------- wheels
// Wheel built around the Y axis (hub facing +Y); the caller rotates it to the X axis. R = radius, W = width.
export function buildWheel(R, W, mats) {
  const half = W / 2, root = new THREE.Group();
  const tb = new Bucket();
  const prof = [[0.232, -half * 0.8], [0.29, -half * 1.0], [0.345, -half * 0.97], [R - 0.016, -half * 0.7], [R, -half * 0.34], [R, half * 0.34], [R - 0.016, half * 0.7], [0.345, half * 0.97], [0.29, half * 1.0], [0.232, half * 0.8]];
  const pts = new THREE.SplineCurve(prof.map((p) => new THREE.Vector2(p[0], p[1]))).getPoints(40);
  tb.put(new THREE.LatheGeometry(pts, 44), { color: COL.rubber, flat: true, shade: (x, y, z, nx, ny, nz, c) => { const k = 0.78 + 0.22 * smooth(-half, half, y) * 0 + 0.2 * (1 - Math.abs(ny)); c.r *= k; c.g *= k; c.b *= k; } });
  // two staggered rows of chunky tread blocks
  const blk = new THREE.BoxGeometry(0.07, half * 0.62, 0.05), N = 22;
  for (let row = 0; row < 2; row++) for (let i = 0; i < N; i++) {
    const a = ((i + row * 0.5) / N) * Math.PI * 2;
    tb.put(blk, { x: Math.sin(a) * (R - 0.004), y: (row ? 1 : -1) * half * 0.36, z: Math.cos(a) * (R - 0.004), ry: a, color: 0x0c0c0c, flat: true });
  }
  const tyre = tb.mesh(mats.rubber, "tyre");
  const rb = new Bucket();
  const rimP = [[0, -0.06], [0.24, -0.06], [0.248, 0.04], [0.24, 0.07], [0.2, 0.052], [0.14, 0.062], [0.108, 0.074], [0.1, 0.09], [0.06, 0.104], [0, 0.108]];
  const rimPts = new THREE.SplineCurve(rimP.map((p) => new THREE.Vector2(p[0], p[1]))).getPoints(48).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y));
  rb.put(new THREE.LatheGeometry(rimPts, 40), { color: COL.yellow, flat: true, shade: (x, y, z, nx, ny, nz, c) => {
    const r = Math.hypot(x, z);
    if (y > 0.07 && r < 0.112) { c.r = 0.9; c.g = 0.62; c.b = 0.22; } else if (y > 0.04 && r > 0.2) { const k = 0.8; c.r *= k; c.g *= k; c.b *= k; }
  } });
  const nut = new THREE.CylinderGeometry(0.02, 0.02, 0.04, 8);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; rb.put(nut, { x: Math.sin(a) * 0.165, y: 0.072, z: Math.cos(a) * 0.165, color: 0xd9a441, flat: true }); }
  const rim = rb.mesh(mats.rim, "rim");
  root.add(tyre, rim);
  return { root, tyre, rim };
}

// ----------------------------------------------------------------------------------------------------------- driver
// Seated, hunched driver (khaki shirt, saffron turban, moustache). Returns the groups the model animates.
export function buildDriver(mats) {
  const g = new THREE.Group();
  const body = new Bucket();
  body.put(new THREE.CapsuleGeometry(0.165, 0.13, 6, 14), { x: 0, y: 0.47, z: 0.07, rx: -0.3, color: COL.khaki, sx: 1.05, sz: 0.9 });
  body.put(new THREE.SphereGeometry(0.15, 14, 10), { x: 0, y: 0.3, z: 0.14, color: COL.trouser, sx: 1.2, sy: 0.7, sz: 1.2 });          // hips
  for (const sx of [-1, 1]) body.put(new THREE.CapsuleGeometry(0.075, 0.28, 5, 10), { x: sx * 0.12, y: 0.3, z: -0.1, rx: Math.PI / 2 + 0.2, color: COL.trouser });   // thighs
  for (const sx of [-1, 1]) body.put(new THREE.SphereGeometry(0.085, 10, 8), { x: sx * 0.185, y: 0.62, z: 0.01, color: COL.khaki });  // shoulders
  const torso = body.mesh(mats.skin, "driver-body"); g.add(torso);
  const hb = new Bucket();
  hb.put(new THREE.SphereGeometry(0.125, 18, 14), { color: COL.skin, sy: 1.04 });
  hb.put(new THREE.SphereGeometry(0.14, 18, 12), { y: 0.05, color: COL.saffron, sy: 0.72, sx: 1.04, sz: 1.04 });                         // turban dome
  hb.put(new THREE.TorusGeometry(0.128, 0.032, 8, 22), { y: 0.03, rx: Math.PI / 2 + 0.12, color: 0xffb04d, sz: 1 });                       // wrap
  hb.put(new THREE.TorusGeometry(0.12, 0.026, 8, 22), { y: 0.075, rx: Math.PI / 2 - 0.1, color: COL.saffron });
  hb.put(new THREE.SphereGeometry(0.03, 8, 6), { y: 0.0, z: -0.125, color: 0x7d4d30 });                                                        // nose
  hb.put(new THREE.CapsuleGeometry(0.014, 0.07, 4, 8), { y: -0.04, z: -0.118, rz: Math.PI / 2, color: 0x141414 });                             // moustache
  for (const sx of [-1, 1]) hb.put(new THREE.SphereGeometry(0.012, 6, 5), { x: sx * 0.045, y: 0.02, z: -0.115, color: 0x101010 });
  const head = hb.mesh(mats.skin, "driver-head"); head.position.set(0, 0.78, -0.03); g.add(head);
  // arms: two capsule bones each + elbow + hand
  const boneG = new THREE.CapsuleGeometry(0.044, 0.912, 4, 8), jointG = new THREE.SphereGeometry(0.052, 8, 6), handG = new THREE.SphereGeometry(0.052, 8, 6);
  const sleeve = new THREE.MeshStandardMaterial({ color: COL.khaki, roughness: 0.9 }), skinM = new THREE.MeshStandardMaterial({ color: COL.skin, roughness: 0.8 });
  const arms = [-1, 1].map(() => {
    const a = { upper: new THREE.Mesh(boneG, sleeve), fore: new THREE.Mesh(boneG, sleeve), elbow: new THREE.Mesh(jointG, sleeve), hand: new THREE.Mesh(handG, skinM) };
    for (const k in a) { a[k].castShadow = true; g.add(a[k]); }
    return a;
  });
  return { group: g, torso, head, arms, ownMaterials: [sleeve, skinM] };
}

// ----------------------------------------------------------------------------------------------------------- misc small builders
export function arcShape(rIn, rOut, a0, a1) {   // ring sector in the XY plane (angle from +X, counter-clockwise)
  const s = new THREE.Shape();
  s.absarc(0, 0, rOut, a0, a1, false);
  s.absarc(0, 0, rIn, a1, a0, true);
  s.closePath();
  return s;
}

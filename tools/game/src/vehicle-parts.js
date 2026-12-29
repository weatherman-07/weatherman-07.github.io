// Materials, canvas textures, wheels and the driver for the rickshaw model (owner: vehicle agent).
import * as THREE from "three";
import { createPerson, JOINT, BODY } from "./player-mesh.js";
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
// Seated, leaning a little over the handlebar: the same person as on foot (player-mesh.js).
// reach(side, grip) puts a hand on the bar (grip in the body frame); look(x, y, z, bob) turns the head.
export function buildDriver() {
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const person = createPerson(null), g = person.group, B = person.bones, J = JOINT;
  const SCALE = 0.9, LEAN = -0.25, HIPS = [0, 0.375, 0.2];
  g.scale.setScalar(SCALE); g.position.set(HIPS[0], HIPS[1] - 0.93 * SCALE, HIPS[2]);
  B[J.torso].rotation.x = LEAN;
  for (const [hip, kn, ft, s] of [[J.hipL, J.knL, J.ftL, -1], [J.hipR, J.knR, J.ftR, 1]]) { B[hip].rotation.set(1.4, -s * 0.09, 0); B[kn].rotation.x = -1.15; B[ft].rotation.x = -0.25; }

  const qTorso = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), LEAN), invTorso = qTorso.clone().invert();
  const chest = new THREE.Vector3(0, BODY.torsoY, 0), S = new THREE.Vector3(), T = new THREE.Vector3(), W = new THREE.Vector3();
  const d = new THREE.Vector3(), pole = new THREE.Vector3(), E = new THREE.Vector3(), u = new THREE.Vector3(), f = new THREE.Vector3();
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4(), qS = new THREE.Quaternion(), qE = new THREE.Quaternion(), qH = new THREE.Quaternion();
  const A = BODY.upperArm, F = BODY.foreArm;
  function reach(side, grip) {
    const sh = B[side < 0 ? J.shL : J.shR], el = B[side < 0 ? J.elL : J.elR], hand = B[side < 0 ? J.handL : J.handR];
    S.set(side * BODY.shoulder[0], BODY.shoulder[1], BODY.shoulder[2]).applyQuaternion(qTorso).add(chest);
    T.copy(grip).sub(g.position).divideScalar(SCALE);
    W.set(0, 0.25, 1).normalize(); T.addScaledVector(W, BODY.grip);          // the wrist sits just behind the grip
    d.subVectors(T, S); const L = clamp(d.length(), 0.1, (A + F) * 0.995); d.normalize(); T.copy(S).addScaledVector(d, L);
    const a = (A * A - F * F + L * L) / (2 * L), h = Math.sqrt(Math.max(0, A * A - a * a));
    pole.set(side * 0.7, -0.7, 0.3); pole.addScaledVector(d, -pole.dot(d)).normalize();
    E.copy(S).addScaledVector(d, a).addScaledVector(pole, h);
    u.subVectors(E, S).normalize(); f.subVectors(T, E).normalize();
    // the elbow is a hinge: build the upper arm's frame so the forearm bends about its x axis
    Y.copy(u).negate(); Z.copy(f).addScaledVector(u, -f.dot(u)).negate().normalize(); X.crossVectors(Y, Z);
    qS.setFromRotationMatrix(M.makeBasis(X, Y, Z));
    qE.setFromAxisAngle(W.set(1, 0, 0), Math.acos(clamp(u.dot(f), -1, 1)));
    sh.quaternion.copy(invTorso).multiply(qS); el.quaternion.copy(qE);
    // hand: fingers forward over the bar, palm down
    Y.set(0, 0.28, 1).normalize(); X.set(0, side, 0); X.addScaledVector(Y, -X.dot(Y)).normalize(); Z.crossVectors(X, Y);
    qH.setFromRotationMatrix(M.makeBasis(X, Y, Z));
    hand.quaternion.copy(qS).multiply(qE).invert().multiply(qH);
  }
  function look(x, y, z, bob = 0) {
    B[J.neck].rotation.set(-LEAN * 0.45 + x * 0.4, y * 0.4, z * 0.4); B[J.head].rotation.set(-LEAN * 0.4 + x * 0.6, y * 0.6, z * 0.6);
    g.position.y = HIPS[1] - 0.93 * SCALE + bob;
    person.animate(performance.now() / 1000, 3);                           // hair stirring, blinking
  }
  look(0, 0, 0);
  return { group: g, person, reach, look, dispose: () => person.dispose() };
}

// ----------------------------------------------------------------------------------------------------------- misc small builders
export function arcShape(rIn, rOut, a0, a1) {   // ring sector in the XY plane (angle from +X, counter-clockwise)
  const s = new THREE.Shape();
  s.absarc(0, 0, rOut, a0, a1, false);
  s.absarc(0, 0, rIn, a1, a0, true);
  s.closePath();
  return s;
}

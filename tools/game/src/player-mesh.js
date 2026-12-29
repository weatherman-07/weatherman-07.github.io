// The person (owner: player agent): an ordinary young adult, about seven heads tall, built from lofted custom geometry and
// skinned to a small skeleton so knees, elbows and waist bend smoothly. Blue check shirt with rolled half sleeves, collar and
// placket, indigo jeans and a belt, white sneakers, a small canvas shoulder bag and a wristwatch. The walker (player-model.js)
// and the rickshaw driver (vehicle-parts.js) are both made here, so they are the same person.
//   createPerson(ctx) -> { group, bones, meshes, setLook(clearing), dispose() }
// Bind pose: feet on y = 0, facing -Z, arms hanging. Bone rotations are Euler "YXZ"; +x swings a hanging limb forward.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

// joint name, parent, offset from the parent
const JOINTS = [
  ["hips", null, [0, 0.93, 0]], ["torso", "hips", [0, 0.09, 0]], ["neck", "torso", [0, 0.41, 0.006]], ["head", "neck", [0, 0.06, -0.006]],
  ["shL", "torso", [-0.182, 0.338, 0]], ["elL", "shL", [0, -0.283, 0]], ["handL", "elL", [0, -0.252, 0]],
  ["shR", "torso", [0.182, 0.338, 0]], ["elR", "shR", [0, -0.283, 0]], ["handR", "elR", [0, -0.252, 0]],
  ["hipL", "hips", [-0.088, -0.07, 0]], ["knL", "hipL", [0, -0.39, 0]], ["ftL", "knL", [0, -0.395, 0]],
  ["hipR", "hips", [0.088, -0.07, 0]], ["knR", "hipR", [0, -0.39, 0]], ["ftR", "knR", [0, -0.395, 0]],
  ["lids", "head", [0, 0.0802, 0]],                     // both upper eyelids: squashed flat when open
];
export const BODY = { hipX: 0.088, hipDrop: 0.07, thigh: 0.39, shin: 0.395, ankle: 0.075, heel: -0.062, toe: 0.175, upperArm: 0.283, foreArm: 0.252, grip: 0.06, shoulder: [0.182, 0.338, 0], torsoY: 1.02 };
export const JOINT = Object.fromEntries(JOINTS.map((j, i) => [j[0], i]));

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const ramp = (v, a, b) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const gauss = (x, y) => Math.exp(-(x * x + y * y));
const spow = (v, p) => Math.sign(v) * Math.pow(Math.abs(v), p);
const V = (x, y, z) => new THREE.Vector3(x, y, z);

const SKIN = "#ae7652";
const C = { hair: 0x1b120c, brow: 0x2a1a10, white: 0xe6e0d6, iris: 0x3d2314, pupil: 0x0a0605, glint: 0xffffff, lid: 0x3a2116, button: 0xe8e2d2,
  belt: 0x3a2416, buckle: 0xb9bdc2, stitch: 0x8f6a3e, shoe: 0xe4e2dc, shoeAccent: 0x3d4a5c, sole: 0xcfc8b8, tread: 0x6b665e, lace: 0xf6f4ee,
  bag: 0x6b5a36, bagDark: 0x4a3d24, strap: 0x3f3420, watch: 0x17171a, dial: 0xd9dcdf };

// ------------------------------------------------------------------------------------------------ geometry helpers
// a lofted tube: stations { y, x, z, rx, rz, n } (n: superellipse exponent), angle 0 = front (-Z) going towards +X
function loft(stations, seg, o = {}) {
  const st = stations.slice().sort((a, b) => a.y - b.y), pos = [], uv = [], idx = [], W = seg + 1;
  let per = 0; for (const s of st) per = Math.max(per, Math.PI * (s.rx + s.rz));
  for (const s of st) {
    const e = 2 / (s.n || 2);
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * TAU;
      pos.push((s.x || 0) + s.rx * spow(Math.sin(a), e), s.y, (s.z || 0) - s.rz * spow(Math.cos(a), e)); uv.push((j / seg) * per, s.y);
    }
  }
  for (let i = 0; i < st.length - 1; i++) for (let j = 0; j < seg; j++) { const a = i * W + j; idx.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); }
  const caps = o.caps === undefined ? 3 : o.caps;
  for (const [bit, i, flip] of [[1, 0, false], [2, st.length - 1, true]]) {
    if (!(caps & bit)) continue;
    const s = st[i], c = pos.length / 3; pos.push(s.x || 0, s.y, s.z || 0); uv.push(0, s.y);
    const base = pos.length / 3;
    for (let j = 0; j <= seg; j++) { pos.push(pos[(i * W + j) * 3], s.y, pos[(i * W + j) * 3 + 2]); uv.push(uv[(i * W + j) * 2], s.y); }
    for (let j = 0; j < seg; j++) flip ? idx.push(c, base + j + 1, base + j) : idx.push(c, base + j, base + j + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const n = g.attributes.normal;                          // weld the normals along the seam
  for (let i = 0; i < st.length; i++) {
    const a = i * W, b = a + seg, x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1;
    n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l);
  }
  return g;
}
// a grid surface from a point function (u, v in 0..1)
function grid(nu, nv, fn, uvFn) {
  const pos = [], uv = [], idx = [], p = V(0, 0, 0);
  for (let i = 0; i <= nv; i++) for (let j = 0; j <= nu; j++) { fn(j / nu, i / nv, p); pos.push(p.x, p.y, p.z); const q = uvFn ? uvFn(j / nu, i / nv, p) : [p.x, p.y]; uv.push(q[0], q[1]); }
  for (let i = 0; i < nv; i++) for (let j = 0; j < nu; j++) { const a = i * (nu + 1) + j, b = a + nu + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
const curveOf = (pts) => new THREE.CatmullRomCurve3(pts.map((p) => V(p[0], p[1], p[2])));
const tube = (pts, r, seg = 12, rad = 6) => new THREE.TubeGeometry(curveOf(pts), seg, r, rad, false);
// a tapering rounded tube (fingers, locks of hair)
function taper(pts, r0, r1, seg = 6, rad = 6) {
  const g = tube(pts, 1, seg, rad), p = g.attributes.position, c = curveOf(pts), o = V(0, 0, 0);
  for (let i = 0; i <= seg; i++) { c.getPointAt(i / seg, o); const r = lerp(r0, r1, i / seg); for (let j = 0; j <= rad; j++) { const k = i * (rad + 1) + j; p.setXYZ(k, o.x + (p.getX(k) - o.x) * r, o.y + (p.getY(k) - o.y) * r, o.z + (p.getZ(k) - o.z) * r); } }
  return g;
}
const ball = (x, y, z, rx, ry, rz, w = 10, h = 8) => new THREE.SphereGeometry(1, w, h).scale(rx, ry, rz).translate(x, y, z);
const box = (x, y, z, sx, sy, sz, r = 0.008) => new RoundedBoxGeometry(sx, sy, sz, 3, Math.min(r, sx / 2.01, sy / 2.01, sz / 2.01)).translate(x, y, z);
// a flat ribbon of constant width lying on a surface: pts = [{ p, n }] (position, outward normal)
function ribbon(pts, width, side) {
  const c = new THREE.CatmullRomCurve3(pts.map((q) => q.p)), nc = new THREE.CatmullRomCurve3(pts.map((q) => q.n)), t = V(0, 0, 0), w = V(0, 0, 0), n = V(0, 0, 0), o = V(0, 0, 0);
  return grid(1, pts.length * 5, (u, v, out) => {
    c.getPoint(v, o); c.getTangent(v, t); nc.getPoint(v, n).normalize(); w.crossVectors(t, n).normalize();
    out.copy(o).addScaledVector(w, (u - 0.5) * width * (side || 1));
  });
}

// ------------------------------------------------------------------------------------------------ head shape
const HEAD_Y = 1.563, HA = 0.08, HB = 0.116, HC = 0.096;
// a point on the skull for a unit direction (relative to the head centre); face = sculpt the features
function skull(dx, dy, dz, face, out) {
  let x = HA * spow(dx, 0.94), y = HB * dy, z = HC * spow(dz, dz < 0 ? 0.82 : 0.95);
  const low = ramp(y, 0.0, -0.11);
  x *= 1 - 0.29 * Math.pow(low, 1.6);                                  // jaw
  if (z > 0) z *= 1 - 0.6 * low; else z *= 1 - 0.06 * low;
  if (z > 0 && y > 0) z *= 1.05;                                       // the back of the head
  if (face && dz < 0) {
    const f = ramp(-dz, 0.15, 0.6), ax = Math.abs(x);
    let d = 0;                                                         // + = pushed in
    d += 0.0085 * gauss((ax - 0.0315) / 0.0165, (y - 0.002) / 0.0105);   // eye sockets
    d -= 0.0035 * gauss((ax - 0.03) / 0.026, (y - 0.024) / 0.01);        // brow ridge
    const na = y > 0.022 ? 0 : y > -0.028 ? lerp(0.003, 0.021, ramp(y, 0.022, -0.028)) : lerp(0.021, 0, ramp(y, -0.028, -0.043));
    d -= na * Math.exp(-Math.pow(x / lerp(0.0072, 0.0115, ramp(y, 0.0, -0.032)), 2));   // nose
    d -= 0.004 * gauss((ax - 0.01) / 0.006, (y + 0.033) / 0.006);      // nostril wings
    d -= 0.0042 * gauss(x / 0.02, (y + 0.0555) / 0.0048);              // upper lip
    d += 0.0035 * gauss(x / 0.022, (y + 0.062) / 0.0022);              // mouth
    d -= 0.0038 * gauss(x / 0.018, (y + 0.0695) / 0.0055);             // lower lip
    d -= 0.0055 * gauss(x / 0.025, (y + 0.098) / 0.014);               // chin
    d -= 0.002 * gauss((ax - 0.048) / 0.018, (y + 0.02) / 0.02);       // cheekbones
    z += d * f;
  }
  return out.set(x, y, z);
}
// the front surface of the face at (x, y) relative to the head centre
function faceZ(x, y) {
  const p = V(0, 0, 0); let dx = x / HA, dy = y / HB, dz = 0;
  for (let k = 0; k < 14; k++) {
    const r = dx * dx + dy * dy; if (r > 0.98) { dx *= Math.sqrt(0.98 / r); dy *= Math.sqrt(0.98 / r); }
    dz = -Math.sqrt(Math.max(0.02, 1 - dx * dx - dy * dy));
    skull(dx, dy, dz, true, p); dx += ((x - p.x) / HA) * 0.8; dy += ((y - p.y) / HB) * 0.8;
  }
  return p.z;
}

// ------------------------------------------------------------------------------------------------ textures
function canvasTex(w, h, paint, repeat) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d");
  if (g) paint(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}
const rnd = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
function speckle(g, w, h, n, R, a) { for (let i = 0; i < n; i++) { g.fillStyle = R() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a * 1.3})`; g.fillRect(R() * w, R() * h, 1.6, 1.6); } }
// planar face map: u = 0.5 + x / 0.2, v = 0.5 + y / 0.24 (metres from the head centre)
function paintFace(g, w, h) {
  const X = (x) => (0.5 + x / 0.2) * w, Y = (y) => (0.5 - y / 0.24) * h, K = w / 0.2, KY = h / 0.24;
  g.fillStyle = SKIN; g.fillRect(0, 0, w, h);
  const soft = (x, y, rx, ry, col, a) => {
    g.save(); g.translate(X(x), Y(y)); g.scale(rx * K, ry * KY);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1); gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.fill(); g.restore();
  };
  speckle(g, w, h, 2600, rnd(7), 0.035);
  {                                                                    // fine short hairs thinning out down the forehead
    const R = rnd(23), sh = g.createLinearGradient(0, Y(0.085), 0, Y(0.058));
    sh.addColorStop(0, "rgba(30,18,10,.8)"); sh.addColorStop(1, "rgba(30,18,10,0)"); g.fillStyle = sh; g.fillRect(X(-0.062), 0, X(0.062) - X(-0.062), Y(0.058));
    for (let i = 0; i < 700; i++) {
      const x = (R() - 0.5) * 0.13, y = 0.058 + R() * R() * 0.028 + Math.abs(x) * 0.03;
      g.strokeStyle = `rgba(32,18,10,${clamp((y - 0.058) * 40, 0.08, 0.7)})`; g.lineWidth = 0.9; g.beginPath(); g.moveTo(X(x), Y(y)); g.lineTo(X(x - 0.002), Y(y + 0.004)); g.stroke();
    }
  }
  for (const s of [-1, 1]) {
    soft(s * 0.043, -0.026, 0.028, 0.026, "160,66,48", 0.16);           // cheek warmth
    soft(s * 0.0315, 0.002, 0.022, 0.015, "80,38,24", 0.42);           // eye socket
    soft(s * 0.011, -0.022, 0.006, 0.026, "92,46,28", 0.3);            // side of the nose
    soft(s * 0.0095, -0.0385, 0.0052, 0.0028, "48,16,10", 0.85);       // nostril
    soft(s * 0.0235, -0.063, 0.006, 0.005, "96,40,28", 0.5);           // mouth corner
  }
  soft(0, -0.03, 0.012, 0.011, "190,82,58", 0.25); soft(0, -0.008, 0.004, 0.028, "225,170,130", 0.3);
  soft(0, -0.082, 0.026, 0.008, "80,38,24", 0.3); soft(0, -0.085, 0.052, 0.036, "60,45,40", 0.14);   // shadow of a shave
  const lip = (col, fn) => { g.fillStyle = col; g.beginPath(); fn(); g.closePath(); g.fill(); };
  lip("#8d4a3c", () => { g.moveTo(X(-0.0235), Y(-0.0605)); g.quadraticCurveTo(X(-0.008), Y(-0.0525), X(0), Y(-0.056)); g.quadraticCurveTo(X(0.008), Y(-0.0525), X(0.0235), Y(-0.0605)); g.quadraticCurveTo(X(0), Y(-0.0655), X(-0.0235), Y(-0.0605)); });
  lip("#a15c4c", () => { g.moveTo(X(-0.022), Y(-0.0612)); g.quadraticCurveTo(X(0), Y(-0.065), X(0.022), Y(-0.0612)); g.quadraticCurveTo(X(0), Y(-0.081), X(-0.022), Y(-0.0612)); });
  g.strokeStyle = "#5c2a1f"; g.lineWidth = 0.0014 * KY; g.lineCap = "round"; g.beginPath(); g.moveTo(X(-0.0245), Y(-0.0598)); g.quadraticCurveTo(X(0), Y(-0.0672), X(0.0245), Y(-0.0598)); g.stroke();
}
function paintShirt(g, w, h) {
  const R = rnd(31); g.fillStyle = "#5d84a6"; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 64) { g.fillStyle = "rgba(20,38,66,.28)"; g.fillRect(x, 0, 14, h); g.fillRect(0, x, w, 14); g.fillStyle = "rgba(230,238,245,.34)"; g.fillRect(x + 36, 0, 3, h); g.fillRect(0, x + 36, w, 3); }
  for (let i = 0; i < w; i += 3) { g.fillStyle = "rgba(255,255,255,.05)"; g.fillRect(i, 0, 1, h); g.fillStyle = "rgba(0,0,0,.05)"; g.fillRect(0, i + 1, w, 1); }
  speckle(g, w, h, 3000, R, 0.05);
}
function paintDenim(g, w, h) {
  const R = rnd(53); g.fillStyle = "#293a58"; g.fillRect(0, 0, w, h);
  g.lineWidth = 1.2;
  for (let i = -h; i < w; i += 4) { g.strokeStyle = "rgba(190,210,240,.13)"; g.beginPath(); g.moveTo(i, h); g.lineTo(i + h, 0); g.stroke(); }
  for (let i = 0; i < 260; i++) { g.strokeStyle = R() > 0.5 ? "rgba(200,218,245,.12)" : "rgba(8,14,30,.18)"; const x = R() * w, y = R() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 4 + R() * 18); g.stroke(); }
  speckle(g, w, h, 5000, R, 0.08);
}
function paintHair(g, w, h) {
  const R = rnd(91); g.fillStyle = "#1a110b"; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) { const x = R() * w, y = R() * h, l = 20 + R() * 70; g.strokeStyle = R() > 0.75 ? "rgba(132,94,62,.55)" : R() > 0.5 ? "rgba(70,46,30,.7)" : "rgba(4,2,1,.7)"; g.lineWidth = 0.8 + R() * 1.4; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 8, y + l / 2, x + 4 + R() * 12, y + l); g.stroke(); }
}

function paintStrands(g, w, h) {                  // four clumps of fine hairs, rooted at the top, parting at the tips
  const R = rnd(131), cw = w / 4;
  for (let c = 0; c < 4; c++) for (let i = 0; i < 46; i++) {
    const x0 = c * cw + cw * (0.1 + R() * 0.8), x1 = c * cw + cw * (0.06 + R() * 0.88), end = h * (0.55 + R() * 0.45), tone = R();
    g.strokeStyle = tone > 0.86 ? "#4e3626" : tone > 0.45 ? "#291b13" : "#170f0a"; g.lineWidth = 0.8 + R() * 1.1;
    g.beginPath(); g.moveTo(x0, 0); g.quadraticCurveTo((x0 + x1) / 2 + (R() - 0.5) * cw * 0.3, end * 0.55, x1, end); g.stroke();
  }
}

// ------------------------------------------------------------------------------------------------ the body
const J = JOINT;
const only = (j) => () => [[j, 1]];
const blend = (a, b, t) => [[a, 1 - t], [b, t]];
// torso cross-sections (shirt)
const CHEST = [[0.995, 0.127, 0.093], [1.04, 0.126, 0.092], [1.12, 0.132, 0.096], [1.2, 0.147, 0.105], [1.27, 0.161, 0.11], [1.33, 0.167, 0.104], [1.375, 0.17, 0.09], [1.41, 0.143, 0.076], [1.44, 0.088, 0.058], [1.462, 0.052, 0.045]]
  .map(([y, rx, rz]) => ({ y, rx, rz, z: 0.002, n: 2.35 }));
function chestAt(y) {
  let i = 0; while (i < CHEST.length - 2 && y > CHEST[i + 1].y) i++;
  const a = CHEST[i], b = CHEST[i + 1], t = clamp((y - a.y) / (b.y - a.y), 0, 1);
  return { y, rx: lerp(a.rx, b.rx, t), rz: lerp(a.rz, b.rz, t), z: a.z, n: a.n };
}
// a point on the shirt: angle (0 = front) and height, pushed out by off
function chestPoint(a, y, off, out) { const s = chestAt(y), e = 2 / s.n; return out.set((s.rx + off) * spow(Math.sin(a), e), y, s.z - (s.rz + off) * spow(Math.cos(a), e)); }
function chestXY(x, y, front, off) {                      // the shirt surface at (x, y), with its normal
  const s = chestAt(y), k = clamp(Math.abs(x) / (s.rx + off), 0, 0.995), z = (s.rz + off) * Math.pow(1 - Math.pow(k, s.n), 1 / s.n);
  return { p: V(x, y, s.z + (front ? -z : z)), n: V(x / s.rx * 0.8, 0.05, front ? -1 : 1).normalize() };
}
const wChest = (p) => blend(J.hips, J.torso, ramp(p.y, 1.0, 1.15));

function buildParts() {
  const parts = { skin: [], shirt: [], denim: [], hair: [], strands: [], plain: [], metal: [] };
  const col = new THREE.Color();
  // every part gets the same attributes, in bind space, weighted by a function of the vertex position
  const add = (mat, g, weight, color = 0xffffff, uv) => {
    if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
    const n = g.attributes.position.count, P = g.attributes.position, p = V(0, 0, 0);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (uv || !g.attributes.uv) { const a = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const q = uv ? uv(i) : [0, 0]; a[i * 2] = q[0]; a[i * 2 + 1] = q[1]; } g.setAttribute("uv", new THREE.BufferAttribute(a, 2)); }
    const c = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); col.set(color);
    for (let i = 0; i < n; i++) {
      c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b;
      p.fromBufferAttribute(P, i); const w = weight(p);
      let sum = 0; for (const q of w) sum += q[1];
      for (let k = 0; k < w.length && k < 4; k++) { si[i * 4 + k] = w[k][0]; sw[i * 4 + k] = w[k][1] / sum; }
    }
    g.setAttribute("color", new THREE.BufferAttribute(c, 3)); g.setAttribute("skinIndex", new THREE.BufferAttribute(si, 4)); g.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4));
    parts[mat].push(g);
  };
  const bare = () => [0.02, 0.02];                        // plain skin corner of the face map
  const skin = (g, w) => add("skin", g, w, 0xffffff, bare);

  // ---------------------------------------------------------------- head
  {
    const p = V(0, 0, 0);
    const head = grid(64, 52, (u, v, out) => {
      let a = (u - 0.5) * TAU; a -= 0.45 * Math.sin(a);                 // denser mesh on the face
      const lat = (v - 0.5) * Math.PI, cl = Math.cos(lat);
      skull(Math.sin(a) * cl, Math.sin(lat), -Math.cos(a) * cl, true, p);
      out.set(p.x, p.y + HEAD_Y, p.z);
    });
    const P = head.attributes.position, N = head.attributes.normal, W = 65;
    for (let i = 0; i <= 52; i++) { const a = i * W, b = a + 64, x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); }
    add("skin", head, only(J.head), 0xffffff, (i) => (P.getZ(i) < -0.015 ? [0.5 + P.getX(i) / 0.2, 0.5 + (P.getY(i) - HEAD_Y) / 0.24] : [P.getX(i) > 0 ? 0.995 : 0.005, 0.005]));
  }
  // eyes: white, iris, pupil, glint, upper lid and lashes; brows
  for (const s of [-1, 1]) {
    const ex = s * 0.0308, ey = HEAD_Y + 0.0015, ez = faceZ(ex, 0.0015);
    add("plain", ball(ex, ey, ez + 0.0035, 0.0128, 0.0068, 0.0056, 16, 12), only(J.head), C.white);
    add("plain", ball(ex, ey, ez - 0.0012, 0.0056, 0.0058, 0.0022, 14, 10), only(J.head), C.iris);
    add("plain", ball(ex, ey, ez - 0.003, 0.0026, 0.0027, 0.001, 10, 8), only(J.head), C.pupil);
    add("plain", ball(ex + 0.0019, ey + 0.002, ez - 0.0039, 0.0009, 0.0009, 0.0006, 6, 5), only(J.head), C.glint);
    const arc = (dy, r, lift) => [-1, -0.55, 0, 0.55, 1].map((t) => [ex + t * s * 0.0138, ey + dy + lift * (1 - t * t) + (t > 0 ? t * 0.0006 : 0), ez + 0.0006 + t * t * 0.004 - (1 - t * t) * r]);
    skin(tube(arc(0.0032, 0.0025, 0.0042), 0.0026, 14, 6), only(J.head));
    add("plain", tube(arc(0.0016, 0.0035, 0.0042), 0.00095, 14, 5), only(J.head), C.lid);
    add("plain", tube(arc(-0.0046, 0.0012, -0.0016), 0.0006, 12, 4), only(J.head), 0x6a3c28);
    // the blinking lid (on its own bone) with its lashes along the lower edge
    const top = ey + 0.0066, shut = (u, v, out) => {
      const x = (u - 0.5) * 2, round = Math.sqrt(Math.max(0, 1 - x * x));
      out.set(ex + x * 0.0136, top - v * (0.0058 + 0.007 * round), ez - 0.0048 * round + 0.0012 + x * x * 0.002 - Math.sin(Math.PI * v) * 0.0008);
    };
    const lid = grid(10, 6, shut);
    lid.index.array.reverse(); lid.computeVertexNormals(); skin(lid, only(J.lids));
    add("plain", tube([0, 0.25, 0.5, 0.75, 1].map((u) => { const o = V(0, 0, 0); shut(u, 1, o); return [o.x, o.y, o.z - 0.0005]; }), 0.00075, 10, 4), only(J.lids), C.lid);
    const brow = [[0.012, 0.0178], [0.022, 0.0212], [0.035, 0.0222], [0.0495, 0.0185]].map(([x, y]) => [s * x, HEAD_Y + y, faceZ(s * x, y) - 0.0008]);
    add("plain", taper(brow, 0.0034, 0.0016, 14, 6), only(J.head), C.brow);
    // ear
    const ear = new THREE.TorusGeometry(0.0165, 0.0056, 8, 20).scale(0.95, 1.4, 0.9).rotateY(Math.PI / 2 + s * 0.28).rotateX(-0.16).translate(s * 0.0805, HEAD_Y - 0.008, 0.012);
    skin(ear, only(J.head));
    skin(ball(s * 0.0785, HEAD_Y - 0.009, 0.012, 0.005, 0.02, 0.0135), only(J.head));
    skin(ball(s * 0.08, HEAD_Y - 0.029, 0.009, 0.0055, 0.0075, 0.0065), only(J.head));
  }
  // short styled hair: a shell over the skull, then layers of fine strand cards combed up and to the side
  {
    const HL = [[0, 0.64], [28, 0.62], [52, 0.46], [66, 0.06], [76, 0.2], [96, 0.24], [112, 0.02], [135, -0.3], [160, -0.5], [180, -0.54]];
    const hairline = (deg) => { let i = 0; while (i < HL.length - 2 && deg > HL[i + 1][0]) i++; const a = HL[i], b = HL[i + 1]; return lerp(a[1], b[1], clamp((deg - a[0]) / (b[0] - a[0]), 0, 1)); };
    const latAt = (a) => Math.asin(clamp(hairline(Math.abs(a) * 180 / Math.PI) + (0.006 * Math.sin(a * 23) + 0.004 * Math.sin(a * 57 + 1)) * clamp(1.6 - Math.abs(a), 0, 1), -0.95, 0.95));
    const p = V(0, 0, 0);
    // the surface of the hair over a direction from the head centre: v = 0 at the crown, 1 at the hairline
    const scalp = (dx, dy, dz, v, lift, out) => {
      skull(dx, dy, dz, false, p);
      const top = Math.pow(Math.max(0, dy), 2.2), quiff = gauss((dx - 0.22) / 0.55, (dy - 0.8) / 0.28) * clamp(-dz * 2, 0, 1);
      const t = 0.0008 + (1 - Math.pow(clamp(v, 0, 1), 4)) * (0.0055 + 0.015 * top + 0.014 * quiff) + lift;
      const n = V(dx / HA, dy / HB, dz / HC).normalize();
      return out.set(p.x + n.x * t, p.y + n.y * t + HEAD_Y + quiff * 0.003, p.z + n.z * t);
    };
    const vAt = (dx, dy, dz) => (Math.PI / 2 - Math.asin(clamp(dy, -1, 1))) / Math.max(0.2, Math.PI / 2 - latAt(Math.atan2(dx, -dz)));
    const shell = grid(72, 20, (u, v, out) => {
      const a = (u - 0.5) * TAU, lat = lerp(Math.PI / 2, latAt(a), v), cl = Math.cos(lat);
      scalp(Math.sin(a) * cl, Math.sin(lat), -Math.cos(a) * cl, v, 0.0006 * Math.sin(a * 34 + v * 7) * (1 - v), out);
    }, (u, v) => [u * 3, 1 - v]);
    shell.index.array.reverse(); shell.computeVertexNormals();
    add("hair", shell, only(J.head));

    const R = rnd(177), d = V(0, 0, 0), t = V(0, 0, 0), q = V(0, 0, 0), nv = V(0, 0, 0), side = V(0, 0, 0), prev = V(0, 0, 0);
    // one card: from a root direction, running along the skull towards `comb`, lifting off it and narrowing to the tip
    const card = (root, comb, len, width, lift, base, segs = 6) => {
      const pts = [], nors = [];
      d.copy(root);
      for (let i = 0; i <= segs; i++) {
        const k = i / segs;
        t.copy(comb).addScaledVector(d, -comb.dot(d)).normalize();
        const vv = Math.min(vAt(d.x, d.y, d.z), 0.93);
        pts.push(scalp(d.x, d.y, d.z, vv, base + lift * Math.sin(Math.PI * Math.min(1, k * 0.9)), V(0, 0, 0)));
        nors.push(V(d.x / HA, d.y / HB, d.z / HC).normalize());
        d.addScaledVector(t, len / segs / 0.1).normalize();
      }
      const pos = [], nor = [], uv = [], flex = [], idx = [], col0 = Math.floor(R() * 4) / 4;
      for (let i = 0; i <= segs; i++) {
        const k = i / segs, w = width * (1 - 0.65 * k * k);
        t.subVectors(pts[Math.min(segs, i + 1)], pts[Math.max(0, i - 1)]).normalize(); side.crossVectors(t, nors[i]).normalize();
        for (const sgn of [-1, 1]) {
          q.copy(pts[i]).addScaledVector(side, sgn * w / 2);
          pos.push(q.x, q.y, q.z); nor.push(nors[i].x, nors[i].y, nors[i].z); uv.push(col0 + (sgn < 0 ? 0.01 : 0.24), 1 - k); flex.push(k * clamp(len / 0.06, 0.2, 1));
        }
      }
      for (let i = 0; i < segs; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      // make the front face look outwards
      const va = V(pos[0], pos[1], pos[2]), e1 = V(pos[3], pos[4], pos[5]).sub(va), e2 = V(pos[6], pos[7], pos[8]).sub(va);
      if (e1.cross(e2).dot(nors[0]) < 0) idx.reverse();
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("aFlex", new THREE.Float32BufferAttribute(flex, 1)); g.setIndex(idx);
      add("strands", g, only(J.head), new THREE.Color().setScalar(0.88 + R() * 0.24).getHex());
    };
    const dirAt = (a, lat) => V(Math.sin(a) * Math.cos(lat), Math.sin(lat), -Math.cos(a) * Math.cos(lat));
    const jit = (v, k) => v.set(v.x + (R() - 0.5) * k, v.y + (R() - 0.5) * k, v.z + (R() - 0.5) * k);
    // the front: roots along the hairline, swept up and over to one side
    for (let i = 0; i < 70; i++) {
      const a = lerp(-0.95, 0.95, (i + R() * 0.7) / 70), lat = latAt(a) + 0.02 + R() * 0.16;
      card(dirAt(a, lat), jit(V(0.78, 0.45, 0.45), 0.22), 0.048 + R() * 0.032, 0.009 + R() * 0.006, 0.003 + R() * 0.0085, 0.0004 + R() * 0.0012, 7);
    }
    // the top, in two layers
    for (let i = 0; i < 150; i++) {
      const a = R() * TAU - Math.PI, lat = lerp(latAt(a) + 0.3, 1.5, Math.pow(R(), 0.8));
      card(dirAt(a, lat), jit(V(0.7, -0.15, 0.7), 0.35), 0.04 + R() * 0.035, 0.01 + R() * 0.008, 0.0015 + R() * 0.0065, 0.0005 + R() * 0.0015);
    }
    // short back and sides, lying close
    for (let i = 0; i < 150; i++) {
      const a = (R() < 0.5 ? -1 : 1) * (0.9 + R() * (Math.PI - 0.9)), lo = latAt(a), lat = lo + 0.14 + R() * Math.max(0.1, 0.55 - lo);
      card(dirAt(a, lat), jit(V(0, -0.85, 0.5), 0.3), 0.018 + R() * 0.018, 0.008 + R() * 0.005, 0.0006 + R() * 0.0012, 0.0004, 4);
    }
    // wisps that break up the hairline and the sideburns
    for (let i = 0; i < 130; i++) {
      const a = lerp(-1.45, 1.45, (i + R()) / 130), lat = latAt(a) + 0.03 + R() * 0.02;
      card(dirAt(a, lat), Math.abs(a) > 1 ? jit(V(0, -1, 0), 0.3) : jit(V(Math.sin(a) * 0.3 + 0.4, -0.2 - R() * 0.8, -0.6), 0.4), 0.006 + R() * 0.008, 0.0038, 0.0005, 0.0002, 3);
    }
  }
  // neck
  skin(loft([{ y: 1.4, rx: 0.052, rz: 0.052, z: 0.008 }, { y: 1.44, rx: 0.046, rz: 0.048, z: 0.008 }, { y: 1.48, rx: 0.044, rz: 0.047, z: 0.006 }, { y: 1.53, rx: 0.046, rz: 0.048, z: 0.01 }], 24),
    (p) => (p.y < 1.465 ? blend(J.torso, J.neck, ramp(p.y, 1.42, 1.465)) : blend(J.neck, J.head, ramp(p.y, 1.47, 1.525))));

  // ---------------------------------------------------------------- shirt
  add("shirt", loft(CHEST, 48, { caps: 1 }), wChest, 0xe6ebf2);
  // collar: a band round the neck folding down into two points at the front
  const collar = (u, v, out) => {
    const a = lerp(0.42, TAU - 0.42, u), front = Math.abs(a > Math.PI ? a - TAU : a);
    const tip = Math.exp(-Math.pow((front - 0.6) / 0.3, 2)), yo = lerp(1.42, 1.368, tip);
    const inner = V(0.0505 * Math.sin(a), 1.458 + 0.018 * ramp(front, 0.4, 2.4), 0.008 - 0.0525 * Math.cos(a));
    chestPoint(a, yo, 0.009 + 0.008 * tip, out).lerpVectors(inner, out.clone(), v);
    out.y += Math.sin(Math.PI * v) * 0.011;
    return out;
  };
  add("shirt", grid(64, 4, collar), wChest, 0xffffff);
  const rimAt = (k, v) => { const p = collar(k, v, V(0, 0, 0)); return [p.x, p.y, p.z]; };
  add("plain", tube(Array.from({ length: 33 }, (_, k) => rimAt(k / 32, 1)), 0.0016, 96, 4), wChest, 0x35587d);
  add("plain", tube([rimAt(0, 1), rimAt(0, 0.5), rimAt(0, 0)], 0.0016, 8, 4), wChest, 0x35587d);
  add("plain", tube([rimAt(1, 1), rimAt(1, 0.5), rimAt(1, 0)], 0.0016, 8, 4), wChest, 0x35587d);
  skin(grid(10, 8, (u, v, out) => { const y = lerp(1.394, 1.464, v), w = 0.002 + 0.026 * ramp(v, 0, 1); const q = chestXY((u - 0.5) * 2 * w, y, true, 0.0022); out.copy(q.p); }), wChest);
  // placket with buttons, and a chest pocket
  add("shirt", ribbon([1.392, 1.34, 1.27, 1.2, 1.12, 1.05, 1.005].map((y) => chestXY(0, y, true, 0.004)), 0.03, 1), wChest, 0xc4d0de);
  for (const y of [1.362, 1.29, 1.215, 1.14, 1.065]) { const q = chestXY(0, y, true, 0.0062); add("plain", ball(q.p.x, q.p.y, q.p.z, 0.0058, 0.0058, 0.0028), wChest, C.button); }
  add("shirt", grid(10, 8, (u, v, out) => { const x = lerp(-0.112, -0.042, u), y = lerp(1.198, 1.282, v) - (v === 0 ? 0.012 * (1 - Math.abs(u - 0.5) * 2) : 0); out.copy(chestXY(x, y, true, 0.0045).p); }), wChest, 0xbfcbda);
  add("shirt", ribbon([-0.113, -0.077, -0.041].map((x) => chestXY(x, 1.282, true, 0.0062)), 0.011, 1), wChest, 0x8fa0b8);
  // rolled half sleeves, then bare forearms and hands
  for (const [s, sh, el, hand] of [[-1, J.shL, J.elL, J.handL], [1, J.shR, J.elR, J.handR]]) {
    const x = s * 0.182;
    const st = (y, r, dx = 0, rz = r) => ({ y, rx: r, rz, x: x + s * dx });
    const wSleeve = (p) => blend(J.torso, sh, lerp(0.25, 1, ramp(p.y, 1.405, 1.3)));
    add("shirt", loft([st(1.135, 0.041), st(1.19, 0.042), st(1.25, 0.047), st(1.31, 0.049, -0.003, 0.052), st(1.35, 0.047, -0.008, 0.051), st(1.382, 0.036, -0.018, 0.043), st(1.402, 0.018, -0.028, 0.028)], 28), wSleeve);
    add("shirt", loft([st(1.128, 0.0425), st(1.134, 0.0475), st(1.158, 0.0485), st(1.172, 0.045)], 28), only(sh), 0xb4c2d4);
    const wArm = (p) => (p.y > 0.95 ? blend(el, sh, ramp(p.y, 1.04, 1.115)) : blend(hand, el, ramp(p.y, 0.812, 0.85)));
    skin(loft([st(0.805, 0.019, 0, 0.026), st(0.835, 0.0185, 0, 0.0245), st(0.87, 0.0215, 0, 0.0255), st(0.93, 0.0305), st(1.0, 0.037), st(1.045, 0.0365), st(1.075, 0.034), st(1.11, 0.0365), st(1.16, 0.0395)], 24), wArm);
    // palm (faces the body), four slightly curled fingers and a thumb
    const pm = (y, rx, rz) => ({ y, rx, rz, x, z: -0.002, n: 3 });
    skin(loft([pm(0.742, 0.0105, 0.031), pm(0.765, 0.0135, 0.034), pm(0.795, 0.016, 0.03), pm(0.822, 0.0175, 0.0255)], 20), only(hand));
    [[-0.0235, 0.064, 0.0085], [-0.0076, 0.074, 0.0088], [0.0082, 0.069, 0.0085], [0.0232, 0.053, 0.0075]].forEach(([z, len, r]) => {
      const tip = [x - s * len * 0.27, 0.747 - len * 0.93, z * 1.06];
      skin(taper([[x, 0.752, z], [x - s * len * 0.06, 0.747 - len * 0.55, z * 1.04], tip], r, r * 0.8, 8, 8), only(hand));
      skin(ball(tip[0], tip[1], tip[2], r * 0.82, r * 0.82, r * 0.82, 8, 6), only(hand));
    });
    skin(taper([[x - s * 0.002, 0.8, -0.022], [x - s * 0.01, 0.768, -0.043], [x - s * 0.018, 0.737, -0.047]], 0.0125, 0.0082, 8, 8), only(hand));
    skin(ball(x - s * 0.018, 0.737, -0.047, 0.0085, 0.0085, 0.0085, 8, 6), only(hand));
    if (s < 0) {                                            // wristwatch
      add("plain", loft([st(0.832, 0.022, 0, 0.0282), st(0.852, 0.0232, 0, 0.0294)], 24, { caps: 0 }), only(el), C.watch);
      add("metal", new THREE.CylinderGeometry(0.0165, 0.0165, 0.007, 20).rotateZ(Math.PI / 2).translate(x - 0.0245, 0.842, 0), only(el), C.dial);
    }
  }

  // ---------------------------------------------------------------- jeans, belt
  const wPelvis = (p) => { const leg = p.x < 0 ? J.hipL : J.hipR, t = ramp(p.y, 0.91, 0.8) * ramp(Math.abs(p.x), 0.015, 0.09); return blend(J.hips, leg, t * 0.75); };
  const pel = (y, rx, rz, z = 0.003, n = 2.6) => ({ y, rx, rz, z, n });
  add("denim", loft([pel(0.792, 0.03, 0.036, 0.006), pel(0.812, 0.085, 0.066, 0.007, 3), pel(0.838, 0.128, 0.084, 0.008, 3.2), pel(0.875, 0.15, 0.099, 0.01, 3), pel(0.915, 0.148, 0.103, 0.009, 2.7), pel(0.955, 0.138, 0.099, 0.006, 2.4), pel(1.005, 0.129, 0.0945), pel(1.03, 0.126, 0.092)], 48, { caps: 1 }), wPelvis);
  add("plain", loft([pel(0.986, 0.1345, 0.0995), pel(1.022, 0.1325, 0.098)], 48), only(J.hips), C.belt);
  add("metal", box(0, 1.004, -0.099, 0.052, 0.036, 0.01, 0.004), only(J.hips), C.buckle);
  add("plain", box(0, 1.004, -0.1035, 0.03, 0.018, 0.004, 0.001), only(J.hips), C.belt);
  for (const a of [0.55, -0.55, 1.6, -1.6, Math.PI]) add("denim", box(0, 0, 0, 0.012, 0.046, 0.007, 0.002).rotateY(-a).translate(0.135 * spow(Math.sin(a), 0.87), 1.004, 0.003 - 0.1 * spow(Math.cos(a), 0.87)), only(J.hips), 0xbcc6da);
  const onPelvis = (x, y, front, off = 0.0022) => {       // a point on the jeans
    const R = [[0.812, 0.085, 0.066, 0.007, 3], [0.838, 0.128, 0.084, 0.008, 3.2], [0.875, 0.15, 0.099, 0.01, 3], [0.915, 0.148, 0.103, 0.009, 2.7], [0.955, 0.138, 0.099, 0.006, 2.4], [1.005, 0.129, 0.0945, 0.003, 2.6]];
    let i = 0; while (i < R.length - 2 && y > R[i + 1][0]) i++;
    const a = R[i], b = R[i + 1], t = clamp((y - a[0]) / (b[0] - a[0]), 0, 1), rx = lerp(a[1], b[1], t), rz = lerp(a[2], b[2], t), k = clamp(Math.abs(x) / rx, 0, 0.99), e = lerp(a[4], b[4], t);
    const z = (rz + off) * Math.pow(1 - Math.pow(k, e), 1 / e);
    return [x, y, lerp(a[3], b[3], t) + (front ? -z : z)];
  };
  const stitch = (pts) => add("plain", tube(pts, 0.0013, pts.length * 4, 4), wPelvis, C.stitch);
  stitch([onPelvis(0.006, 0.983, true), onPelvis(0.012, 0.94, true), onPelvis(0.01, 0.9, true), onPelvis(0.0, 0.875, true)]);
  for (const s of [-1, 1]) {
    stitch([onPelvis(s * 0.055, 0.983, true), onPelvis(s * 0.07, 0.945, true), onPelvis(s * 0.1, 0.925, true), onPelvis(s * 0.13, 0.928, true)]);
    add("denim", grid(8, 8, (u, v, out) => { const x = s * lerp(0.026, 0.104, u), y = lerp(0.862, 0.952, v) - (v === 0 ? 0.016 * (1 - Math.abs(u - 0.5) * 2) : 0); out.fromArray(onPelvis(x, y, false, 0.0035)); }, (u, v) => [u * 0.08, v * 0.09]), wPelvis, 0xc8d2e6);
    stitch([0.026, 0.065, 0.104].map((x) => onPelvis(s * x, 0.944, false, 0.005)));
  }
  for (const [s, hip, kn, ft] of [[-1, J.hipL, J.knL, J.ftL], [1, J.hipR, J.knR, J.ftR]]) {
    const x = s * 0.088, st = (y, r, rz = r, dx = 0, z = 0) => ({ y, rx: r, rz, x: x + s * dx, z });
    const wLeg = (p) => {
      if (p.y > 0.66) return blend(J.hips, hip, ramp(p.y, 0.925, 0.79));
      if (p.y > 0.28) return blend(kn, hip, ramp(p.y, 0.42, 0.52));
      return blend(ft, kn, ramp(p.y, 0.06, 0.11));
    };
    add("denim", loft([st(0.095, 0.0495, 0.0525), st(0.13, 0.0475, 0.05), st(0.2, 0.0485, 0.051), st(0.3, 0.0505, 0.056, 0, 0.004), st(0.39, 0.052, 0.057, 0, 0.003), st(0.44, 0.0535, 0.056), st(0.475, 0.0545, 0.0575, 0, -0.002), st(0.52, 0.056, 0.059),
      st(0.6, 0.0635, 0.0665), st(0.7, 0.072, 0.0745), st(0.77, 0.0765, 0.079, 0.001, 0.003), st(0.82, 0.076, 0.079, -0.001, 0.006), st(0.865, 0.066, 0.074, -0.006, 0.008), st(0.905, 0.05, 0.062, -0.014, 0.008)], 32, { caps: 2 }), wLeg);
    add("denim", loft([st(0.087, 0.049, 0.0525), st(0.092, 0.0535, 0.0565), st(0.118, 0.0525, 0.0555), st(0.126, 0.0495, 0.0525)], 32, { caps: 0 }), wLeg, 0xd2dcf0);
    add("plain", tube([[x + s * 0.0505, 0.13, 0], [x + s * 0.055, 0.45, 0], [x + s * 0.0695, 0.66, 0], [x + s * 0.0755, 0.8, 0.005], [x + s * 0.064, 0.86, 0.008]], 0.0009, 40, 4), wLeg, 0x1b2a46);
    skin(loft([st(0.055, 0.029, 0.033), st(0.14, 0.031, 0.034)], 14, { caps: 0 }), wLeg);

    // sneaker: sole, canvas upper, heel patch, toe cap, collar and laces
    const foot = only(ft);
    const plan = (w, lo, hi, y, color, mat = "plain") => {
      const sh = new THREE.Shape(); const k = w;
      sh.moveTo(-0.03 * k, -0.058);
      sh.bezierCurveTo(-0.05 * k, -0.05, -0.052 * k, -0.01, -0.047 * k, 0.03);
      sh.bezierCurveTo(-0.055 * k, 0.085, -0.052 * k, 0.175, 0, 0.178);
      sh.bezierCurveTo(0.052 * k, 0.175, 0.055 * k, 0.085, 0.047 * k, 0.03);
      sh.bezierCurveTo(0.052 * k, -0.01, 0.05 * k, -0.05, 0.03 * k, -0.058);
      sh.quadraticCurveTo(0, -0.068, -0.03 * k, -0.058);
      const g = new THREE.ExtrudeGeometry(sh, { depth: hi - lo, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.0035, bevelSegments: 2, curveSegments: 9 });
      g.rotateX(-Math.PI / 2).translate(x, lo + y, 0); add(mat, g, foot, color);
    };
    plan(1.0, 0.003, 0.009, 0, C.tread); plan(1.03, 0.012, 0.028, 0, C.sole);
    const UP = [[0.06, 0.012, 0.06], [0.052, 0.036, 0.09], [0.028, 0.045, 0.104], [-0.004, 0.047, 0.106], [-0.035, 0.047, 0.09], [-0.07, 0.048, 0.072], [-0.11, 0.049, 0.062], [-0.145, 0.045, 0.053], [-0.168, 0.031, 0.043], [-0.177, 0.008, 0.033]];
    const upper = (from, to, grow, color) => {
      const g = grid(20, (to - from) * 2, (u, v, out) => {
        const f = from + v * (to - from), i = Math.min(UP.length - 2, Math.floor(f)), t = f - i, a = UP[i], b = UP[i + 1];
        const z = lerp(a[0], b[0], t), w = lerp(a[1], b[1], t) + grow, h = lerp(a[2], b[2], t) + grow, q = u * Math.PI;
        out.set(x - w * spow(Math.cos(q), 0.8), 0.03 + (h - 0.03) * Math.pow(Math.max(0, Math.sin(q)), 0.75), z);
      });
      g.index.array.reverse(); g.computeVertexNormals(); add("plain", g, foot, color);
    };
    upper(0, 9, 0, C.shoe); upper(0, 2, 0.0022, C.shoeAccent); upper(7, 9, 0.0016, C.sole);
    for (const side of [-1, 1]) add("plain", tube([[x + side * 0.049, 0.048, 0.02], [x + side * 0.0495, 0.058, -0.04], [x + side * 0.05, 0.043, -0.11]], 0.0032, 12, 5), foot, C.shoeAccent);
    add("plain", new THREE.TorusGeometry(0.037, 0.0085, 8, 24).rotateX(Math.PI / 2 - 0.12).scale(1, 1, 1.12).translate(x, 0.098, 0.012), foot, C.shoeAccent);
    for (let k = 0; k < 4; k++) {
      const z = -0.028 - k * 0.022, y = 0.1035 - k * 0.0095;
      add("plain", tube([[x - 0.022, y - 0.006, z], [x, y + 0.0035, z - 0.006], [x + 0.022, y - 0.006, z - 0.012]], 0.0027, 8, 5), foot, C.lace);
    }
  }

  // ---------------------------------------------------------------- shoulder bag: strap over the right shoulder to a satchel behind the left hip
  const over = (x, y, z) => ({ p: V(x, y, z), n: V(0.2, 1, 0).normalize() });
  const strapFront = [over(0.098, 1.436, 0.002), chestXY(0.092, 1.41, true, 0.009), chestXY(0.07, 1.36, true, 0.011), chestXY(0.025, 1.28, true, 0.012), chestXY(-0.03, 1.19, true, 0.012), chestXY(-0.09, 1.09, true, 0.013), chestXY(-0.125, 1.02, true, 0.014), { p: V(-0.153, 0.975, -0.02), n: V(-1, 0, -0.2).normalize() }, { p: V(-0.158, 0.945, 0.06), n: V(-1, 0, 0.5).normalize() }, { p: V(-0.13, 0.925, 0.125), n: V(-0.3, 0, 1).normalize() }];
  const strapBack = [over(0.098, 1.436, 0.002), chestXY(0.092, 1.41, false, 0.009), chestXY(0.068, 1.35, false, 0.011), chestXY(0.02, 1.25, false, 0.012), chestXY(-0.025, 1.14, false, 0.012), chestXY(-0.055, 1.05, false, 0.013), { p: V(-0.07, 0.96, 0.138), n: V(0, 0, 1) }];
  const wStrap = (p) => (p.y > 0.985 ? wChest(p) : [[J.hips, 1]]);
  add("plain", ribbon(strapFront, 0.028, 1), wStrap, C.strap); add("plain", ribbon(strapBack, 0.028, 1), wStrap, C.strap);
  const hips = only(J.hips);
  add("plain", box(-0.098, 0.885, 0.141, 0.158, 0.145, 0.062, 0.022), hips, C.bag);
  add("plain", box(-0.098, 0.92, 0.147, 0.166, 0.08, 0.064, 0.018), hips, C.bagDark);
  add("plain", box(-0.098, 0.878, 0.179, 0.022, 0.044, 0.006, 0.002), hips, C.strap);
  add("metal", box(-0.098, 0.868, 0.1835, 0.016, 0.016, 0.005, 0.002), hips, 0xc99a3b);
  return parts;
}

// ------------------------------------------------------------------------------------------------ assembly
export function createPerson(ctx) {
  const lift = { value: 0.1 }, rim = { value: 0.26 }, textures = [];
  const tex = (t) => { textures.push(t); return t; };
  // the same soft self-light as the crowd (a little weaker), so the walker stays readable at night
  const patch = (m) => {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uLift = lift; sh.uniforms.uRim = rim;
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform float uLift;\nuniform float uRim;")
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
          { float pFr = pow( 1.0 - saturate( dot( normalize( normal ), normalize( vViewPosition ) ) ), 3.0 );
            totalEmissiveRadiance += diffuseColor.rgb * ( uLift + uRim * pFr ); }`);
    };
    m.customProgramCacheKey = () => "person";
    return m;
  };
  const std = (o) => patch(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, envMapIntensity: 0.7, ...o }));
  const mats = {
    skin: std({ map: tex(canvasTex(512, 512, paintFace)), roughness: 0.62 }),
    shirt: std({ map: tex(canvasTex(256, 256, paintShirt, [7.5, 7.5])), roughness: 0.88, side: THREE.DoubleSide }),
    denim: std({ map: tex(canvasTex(256, 256, paintDenim, [6, 6])), roughness: 0.92, side: THREE.DoubleSide }),
    hair: std({ map: tex(canvasTex(512, 256, paintHair, [1, 1])), roughness: 0.68, envMapIntensity: 0.5, side: THREE.DoubleSide }),
    strands: std({ map: tex(canvasTex(256, 256, paintStrands)), roughness: 0.72, envMapIntensity: 0.45, side: THREE.DoubleSide, alphaTest: 0.3 }),
    plain: std({ roughness: 0.6, side: THREE.DoubleSide }),
    metal: std({ roughness: 0.35, metalness: 0.75, envMapIntensity: 1.4 }),
  };
  // the loose tips stir in the breeze and stream back when we move
  const uTime = { value: 0 }, uSway = { value: new THREE.Vector2(0.001, 0) }, lit = mats.strands.onBeforeCompile;
  mats.strands.onBeforeCompile = (sh, r) => {
    lit(sh, r); sh.uniforms.uTime = uTime; sh.uniforms.uSway = uSway;
    sh.vertexShader = "attribute float aFlex;\nuniform float uTime;\nuniform vec2 uSway;\n" + sh.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
      { float f = aFlex * aFlex;
        float a = sin( uTime * 8.3 + position.x * 130.0 + position.z * 90.0 ), b = sin( uTime * 5.1 + position.y * 110.0 - position.x * 70.0 );
        transformed += f * vec3( uSway.x * b, uSway.x * a + uSway.y * 0.45, uSway.x * ( a + b ) * 0.5 + uSway.y ); }`);
  };
  mats.strands.customProgramCacheKey = () => "person-strands";

  const group = new THREE.Group(); group.name = "person";
  const bones = JOINTS.map(([name, , off]) => { const b = new THREE.Bone(); b.name = name; b.position.fromArray(off); b.rotation.order = "YXZ"; return b; });
  JOINTS.forEach(([, parent], i) => (parent === null ? group : bones[JOINT[parent]]).add(bones[i]));
  group.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  const shadows = !(ctx && ctx.quality && ctx.quality.level === "low");
  const meshes = [];
  const parts = buildParts();
  for (const name in parts) {
    const geo = mergeGeometries(parts[name], false);
    for (const g of parts[name]) g.dispose();
    const m = new THREE.SkinnedMesh(geo, mats[name]);
    m.name = "person-" + name; m.castShadow = shadows; m.receiveShadow = true; m.frustumCulled = false; m.raycast = () => {};
    group.add(m); m.bind(skeleton); meshes.push(m);
  }

  return {
    group, bones, meshes,
    // every frame: hair in the wind (speed in m/s) and a blink every few seconds
    animate(t, speed = 0) {
      uTime.value = t % 600;
      const k = clamp(speed / 8, 0, 1);
      uSway.value.set(0.0013 + 0.0022 * k, 0.0065 * k);
      const u = (t + 1.3 * Math.sin(t * 0.37)) % 3.9, shutting = u < 0.17 ? Math.sin((u / 0.17) * Math.PI) : 0;
      bones[JOINT.lids].scale.y = 0.04 + 0.96 * shutting;
    },
    setLook(clearing) { lift.value = 0.1 * (1 - 0.6 * clearing); rim.value = 0.26 * (1 - 0.4 * clearing); },
    dispose() { for (const m of meshes) { m.geometry.dispose(); m.material.dispose(); } for (const t of textures) t.dispose(); skeleton.dispose(); },
  };
}

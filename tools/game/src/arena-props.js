// Props for the boxing arena: thrown things, the mega-slap palm, the chakra, things characters hold, and Vishnu's
// serpent canopy and lotus throne. All procedural. Geometry and materials are built once, cached and shared, so every
// call is cheap; nothing is flagged userData.own (the effects layer must not dispose what is shared). dispose() frees all.
//   createProps() -> { lotus, palm, potato, goldBar, momo, chappal, chakra, sheshnag, lotusThrone, held: {...}, dispose() }
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

const PI = Math.PI, TAU = PI * 2, DEG = PI / 180;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const C = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);
const HDR = (r, g, b) => new THREE.Color(r, g, b);
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// piecewise-linear lookup in [[t, value], ...]
const curve = (stops, t) => {
  if (t <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) if (t <= stops[i][0]) { const [a, va] = stops[i - 1], [b, vb] = stops[i]; return va + (vb - va) * ((t - a) / (b - a)); }
  return stops[stops.length - 1][1];
};
const ramp = (stops) => {
  const cols = stops.map(([t, hex]) => [t, C(hex)]);
  return (t, out = new THREE.Color()) => {
    let i = 1; while (i < cols.length - 1 && t > cols[i][0]) i++;
    const [a, ca] = cols[i - 1], [b, cb] = cols[i];
    return out.copy(ca).lerp(cb, clamp01((t - a) / (b - a)));
  };
};

// ------------------------------------------------------------------------------------------------ geometry helpers
// Every part ends up non-indexed with position / normal / color only, so that any set of parts can be merged.
// `color` is a hex number, a THREE.Color, or a function (x, y, z) -> Color evaluated in the part's final place.
export function part(geo, color, { p, r, s, flat } = {}) {
  let g = geo.index ? geo.toNonIndexed() : geo;
  if (g !== geo) geo.dispose();
  if (flat) g.computeVertexNormals();
  if (s) g.scale(...(typeof s === "number" ? [s, s, s] : s));
  if (r) g.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)));
  if (p) g.translate(...p);
  for (const name of Object.keys(g.attributes)) if (name !== "position" && name !== "normal") g.deleteAttribute(name);
  g.morphAttributes = {};
  const pos = g.attributes.position, col = new Float32Array(pos.count * 3), fixed = typeof color === "function" ? null : color && color.isColor ? color : C(color);
  for (let i = 0; i < pos.count; i++) { const c = fixed || color(pos.getX(i), pos.getY(i), pos.getZ(i)); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}

// a (nu x nv) sheet: at(u, v, outPoint) with u in [0,1], v in [-1,1]; colour is (u, v) -> Color
function sheet(nu, nv, at, color, flip = false) {
  const pos = [], col = [], idx = [], q = V(0, 0, 0);
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const u = i / nu, v = (j / nv) * 2 - 1;
    at(u, v, q); pos.push(q.x, q.y, q.z);
    const c = color(u, v); col.push(c.r, c.g, c.b);
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const a = i * (nv + 1) + j, b = a + nv + 1;
    if (flip) idx.push(a, a + 1, b, b, a + 1, b + 1); else idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const out = g.toNonIndexed(); g.dispose();
  return out;
}

export function merge(parts) {
  const g = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}

const sphere = (r, w = 12, h = 8) => new THREE.SphereGeometry(r, w, h);
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
const rbox = (x, y, z, r = 0.02, n = 2) => new RoundedBoxGeometry(x, y, z, n, r);
const cyl = (rTop, rBot, h, n = 16, open = false) => new THREE.CylinderGeometry(rTop, rBot, h, n, 1, open);
const torus = (r, tube, radial = 8, seg = 32, arc = TAU) => new THREE.TorusGeometry(r, tube, radial, seg, arc);
const lathe = (profile, seg = 20) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg);
const tube = (points, radius, seg = 20, radial = 7) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => V(...p))), seg, radius, radial, false);
// a tube whose radius runs from r0 to r1
function taper(points, r0, r1, seg = 20, radial = 10) {
  const path = new THREE.CatmullRomCurve3(points.map((p) => V(...p))), g = new THREE.TubeGeometry(path, seg, 1, radial, false), pos = g.attributes.position, c = V(0, 0, 0), q = V(0, 0, 0);
  for (let j = 0; j <= seg; j++) {
    path.getPointAt(j / seg, c); const r = r0 + (r1 - r0) * (j / seg);
    for (let k = 0; k <= radial; k++) { const i = j * (radial + 1) + k; q.fromBufferAttribute(pos, i).sub(c).multiplyScalar(r).add(c); pos.setXYZ(i, q.x, q.y, q.z); }
  }
  return g;
}

// One cupped, pointed petal. It leaves the axis at `angle` around Y, starting `r0` out at height `y0`; its spine is
// tilted a0 (at the base) to a1 (at the tip) degrees from vertical, so a1 < a0 curves the tip up and inwards.
function petal({ angle, r0, y0, len, width, a0, a1, cup = 0.45, color, nu = 10, nv = 6 }) {
  const N = 40, spine = [[0, 0]];
  for (let i = 1; i <= N; i++) { const th = (a0 + (a1 - a0) * ((i - 0.5) / N)) * DEG, [r, y] = spine[i - 1]; spine.push([r + Math.sin(th) * (len / N), y + Math.cos(th) * (len / N)]); }
  const ca = Math.cos(angle), sa = Math.sin(angle);
  return sheet(nu, nv, (u, v, q) => {
    const x = u * N, i = Math.min(N - 1, Math.floor(x)), f = x - i, th = (a0 + (a1 - a0) * u) * DEG;
    const w = width * 0.5 * curve([[0, 0.34], [0.2, 0.74], [0.45, 1], [0.65, 0.9], [0.82, 0.55], [0.93, 0.24], [1, 0]], u);
    const lift = cup * w * v * v;                                              // the edges curl towards the inside
    const r = r0 + spine[i][0] + (spine[i + 1][0] - spine[i][0]) * f - Math.cos(th) * lift;
    const y = y0 + spine[i][1] + (spine[i + 1][1] - spine[i][1]) * f + Math.sin(th) * lift;
    q.set(ca * r - sa * v * w, y, sa * r + ca * v * w);
  }, color);
}

// petal colouring: pale at the base, deepening to the tip, a soft midrib and a brighter lip so petals separate
const petalPaint = (stops) => {
  const base = ramp(stops), white = C(0xfff4f6), deep = C(0xc80f5c), c = new THREE.Color();
  return (u, v) => {
    base(u, c);
    c.lerp(white, Math.max(0, 1 - Math.abs(v) * 3) * 0.22 * (1 - u * 0.6));
    if (Math.abs(v) > 0.8) c.lerp(u > 0.55 ? deep : white, 0.3);
    return c;
  };
};
const PINK = {
  outer: petalPaint([[0, 0xfff1e8], [0.3, 0xffc4da], [0.65, 0xff74ad], [1, 0xe4186e]]),
  mid: petalPaint([[0, 0xfff6ee], [0.35, 0xffd0e2], [0.7, 0xff86b9], [1, 0xef2a7e]]),
  inner: petalPaint([[0, 0xfffaf0], [0.4, 0xffdcea], [0.72, 0xffa0c8], [1, 0xf5448f]]),
};
const sepalPaint = (() => { const r = ramp([[0, 0x2f7d32], [0.6, 0x4fae45], [1, 0x9ed05a]]), c = new THREE.Color(); return (u) => r(u, c); })();

// ---- the lotus flower at one stage of opening: 0 bud, 0.5 half, 1 full
function lotusPose(u) {
  const out = [], mix = (bud, full) => bud + (full - bud) * u, DY = -0.045;
  const rows = [
    // count, offset, r0, y0, len, width, bud [a0, a1], full [a0, a1], paint
    [5, 0.3, 0.05, -0.07, 0.21, 0.1, [62, -28], [112, 84], sepalPaint],
    [9, 0, 0.07, -0.05, 0.3, 0.17, [58, -40], [102, 56], PINK.outer],
    [8, 0.5, 0.06, -0.035, 0.265, 0.155, [38, -37], [74, 22], PINK.mid],
    [6, 0.2, 0.052, -0.02, 0.215, 0.13, [24, -34], [48, -6], PINK.inner],
  ];
  for (const [n, off, r0, y0, len, width, bud, full, color] of rows)
    for (let k = 0; k < n; k++) out.push(petal({ angle: ((k + off) / n) * TAU, r0: r0 * mix(0.55, 1), y0: y0 + DY, len, width, a0: mix(bud[0], full[0]), a1: mix(bud[1], full[1]), cup: mix(0.22, 0.45), color }));
  // seed pod: a flat-topped yellow cup dotted with seeds, ringed with stamens
  const podR = mix(0.04, 0.088), top = 0.048 + DY;
  out.push(part(lathe([[0.001, -0.075], [0.038, -0.07], [podR * 0.72, -0.01], [podR, 0.04], [podR * 0.92, 0.052], [0.001, 0.048]], 18), (x, y) => C(y > top - 0.012 ? 0xffd21e : y < DY - 0.045 ? 0x4c9a3c : 0xe9a411), { p: [0, DY, 0] }));
  const seeds = [[0, 0]];
  for (let k = 0; k < 6; k++) seeds.push([0.038, (k / 6) * TAU]);
  for (let k = 0; k < 10; k++) seeds.push([0.067, (k / 10) * TAU + 0.3]);
  for (const [r, a] of seeds) { const rr = r * (podR / 0.088); out.push(part(sphere(0.0115, 6, 4), 0x9a6a06, { p: [Math.cos(a) * rr, top + 0.004, Math.sin(a) * rr], s: [1, 1, 1] })); }
  for (let k = 0; k < 22; k++) {
    const a = (k / 22) * TAU, ca = Math.cos(a), sa = Math.sin(a), tip = podR + mix(0.004, 0.045), h = mix(0.075, 0.052) + DY;
    out.push(part(tube([[ca * podR * 0.6, DY - 0.02, sa * podR * 0.6], [ca * (podR + 0.015), DY + 0.02, sa * (podR + 0.015)], [ca * tip, h, sa * tip]], 0.0035, 5, 4), 0xffdd55));
    out.push(part(sphere(0.0085, 6, 4), 0xffee8a, { p: [ca * tip, h, sa * tip] }));
  }
  return merge(out);
}
function lotusGeometry() {
  const bud = lotusPose(0), half = lotusPose(0.5), full = lotusPose(1);
  bud.morphAttributes.position = [half.attributes.position, full.attributes.position];
  bud.morphAttributes.normal = [half.attributes.normal, full.attributes.normal];
  bud.computeBoundingBox(); bud.computeBoundingSphere();
  half.dispose(); full.dispose();
  return bud;
}

// ---- the open right hand. `grow` fattens it for the glowing outline, which then skips the surface details.
function handParts(grow) {
  const skin = ramp([[0, 0xd98a58], [0.45, 0xeba06c], [1, 0xf7b886]]), c = new THREE.Color();
  const paint = grow ? HDR(1, 1, 1) : (x, y) => skin(y / 1.3, c);
  const capsule = (r, a, b, flatten = 1) => {                               // from point a to point b
    const d = V(...b).sub(V(...a)), g = new THREE.CapsuleGeometry(r + grow, d.length(), 5, 14);
    g.scale(1, 1, flatten);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize()));
    return part(g, paint, { p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2] });
  };
  const out = [
    part(rbox(0.68 + grow * 2, 0.56 + grow * 2, 0.2 + grow * 2, 0.095 + grow, 4), paint, { p: [0, 0.46, 0] }),
    part(sphere(1, 20, 14), paint, { s: [0.29 + grow, 0.24 + grow, 0.13 + grow], p: [0, 0.27, 0] }),       // heel of the hand
    part(sphere(1, 18, 12), paint, { s: [0.17 + grow, 0.25 + grow, 0.13 + grow], r: [0, 0, -0.55], p: [0.21, 0.36, 0.025] }),   // ball of the thumb
    part(cyl(0.21 + grow, 0.225 + grow, 0.24 + grow, 20), paint, { s: [1, 1, 0.55], p: [0, 0.14, 0] }),    // wrist
    capsule(0.104, [0.23, 0.33, 0.02], [0.45, 0.56, 0.035]),                                               // thumb
    capsule(0.093, [0.45, 0.56, 0.035], [0.54, 0.79, 0.04]),
  ];
  // index (next to the thumb) ... little finger: nearly together, a touch of spread
  for (const [x, tipX, tipY] of [[0.252, 0.285, 1.165], [0.085, 0.094, 1.215], [-0.083, -0.096, 1.175], [-0.248, -0.284, 1.04]])
    out.push(capsule(x < -0.2 ? 0.074 : 0.083, [x, 0.62, 0], [tipX, tipY, 0], 1.05));
  return out;
}
function palmSolid() {
  const out = handParts(0), crease = 0xb4603c, z = 0.108;
  for (const pts of [[[0.33, 0.55, z], [0.14, 0.52, z + 0.004], [-0.06, 0.58, z], [-0.29, 0.64, z - 0.004]], [[0.31, 0.53, z], [0.08, 0.43, z + 0.006], [-0.13, 0.42, z], [-0.28, 0.46, z - 0.006]], [[0.3, 0.54, z], [0.11, 0.43, z + 0.01], [0.04, 0.3, z + 0.02], [0.03, 0.18, z + 0.02]]])
    out.push(part(tube(pts, 0.009, 18, 5), crease));
  for (const [x, y] of [[0.262, 0.88], [0.089, 0.91], [-0.089, 0.89], [-0.262, 0.82]]) out.push(part(tube([[x - 0.05, y + 0.012, 0.078], [x, y, 0.091], [x + 0.05, y + 0.012, 0.078]], 0.0065, 8, 5), crease));
  // a white kurta cuff at the wrist
  out.push(part(cyl(0.245, 0.255, 0.13, 24), 0xf6f1e4, { s: [1, 1, 0.62], p: [0, 0.065, 0] }));
  out.push(part(torus(0.245, 0.018, 6, 36), 0xd9d0bc, { r: [PI / 2, 0, 0], s: [1, 0.62, 1], p: [0, 0.13, 0] }));
  return merge(out);
}

// ---- small thrown things
function potatoGeo() {
  const g = sphere(1, 36, 24), pos = g.attributes.position, p = V(0, 0, 0);
  const eyes = [[0.5, 0.55, 0.65], [-0.7, 0.2, 0.55], [0.15, -0.5, 0.85], [-0.25, 0.8, -0.45], [0.75, -0.15, -0.65], [-0.5, -0.65, -0.5], [0.95, 0.3, 0.1], [-0.2, 0.1, -1]].map((a) => V(...a).normalize());
  const near = (d) => { let m = 0; for (const e of eyes) m = Math.max(m, smooth(0.962, 0.997, d.dot(e))); return m; };
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    const k = 1 + 0.09 * Math.sin(p.x * 3.1 + p.y * 1.7) + 0.06 * Math.sin(p.z * 4.3 - p.x * 2.2) + 0.04 * Math.sin(p.y * 6.1 + p.z * 3.7) - 0.1 * near(p);
    p.multiplyScalar(k); pos.setXYZ(i, p.x * 0.22 + 0.018 * (p.x * p.x - 0.4), p.y * 0.155, p.z * 0.165);
  }
  g.computeVertexNormals();
  const skin = ramp([[0, 0x9c6b34], [0.5, 0xc4934f], [1, 0xdcb26c]]), c = new THREE.Color(), dark = C(0x5c3a1c), d = V(0, 0, 0);
  return merge([part(g, (x, y, z) => {
    skin(0.5 + 0.35 * Math.sin(x * 37 + z * 23) * Math.sin(y * 31 - x * 11) + y * 1.4, c);
    d.set(x / 0.22, y / 0.155, z / 0.165).normalize();
    return c.lerp(dark, near(d) * 0.85 + (Math.sin(x * 91 + y * 53) * Math.sin(z * 77 - y * 29) > 0.72 ? 0.35 : 0));
  })]);
}
function goldGeo() {
  const g = rbox(0.46, 0.17, 0.25, 0.018, 2), pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) { const f = clamp01(pos.getY(i) / 0.17 + 0.5); pos.setXYZ(i, pos.getX(i) * (1 - 0.2 * f), pos.getY(i), pos.getZ(i) * (1 - 0.28 * f)); }
  const out = [part(g, (x, y) => C(y > 0.07 ? 0xffd23c : 0xf2ae14), { flat: true })];
  for (const s of [-1, 1]) { out.push(part(box(0.27, 0.012, 0.014), 0xffe88a, { p: [0, 0.086, s * 0.062] }), part(box(0.014, 0.012, 0.138), 0xffe88a, { p: [s * 0.135, 0.086, 0] })); }
  out.push(part(torus(0.032, 0.007, 6, 24), 0xffe88a, { r: [PI / 2, 0, 0], p: [0, 0.087, 0] }), part(cyl(0.012, 0.012, 0.01, 10), 0xffe88a, { p: [0, 0.089, 0] }));
  return merge(out);
}
function momoGeo() {
  const R = 0.2, g = sphere(R, 120, 40), pos = g.attributes.position;
  const fold = (theta, h) => Math.pow(Math.abs(Math.sin((theta + h * 0.55) * 5)), 0.6);     // 10 twisted pleats
  const gather = (h) => smooth(-0.15, 0.6, h) * (1 - smooth(0.93, 1, h));
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), h = y / R, th = Math.atan2(z, x);
    const k = (1 + (fold(th, h) - 0.55) * 0.24 * gather(h)) * (1 - 0.5 * smooth(0.4, 1, h)) * (1 + 0.1 * smooth(0.2, -0.5, h));
    const yy = h < -0.5 ? -0.5 * R + (y + 0.5 * R) * 0.15 : y * 0.9 + R * 0.34 * Math.pow(smooth(0.45, 1, h), 1.6);
    pos.setXYZ(i, x * k, yy, z * k);
  }
  g.computeVertexNormals();
  const dough = C(0xfff3d8), shade = C(0xd9b47c), toast = C(0xe3b266), c = new THREE.Color();
  const out = [part(g, (x, y, z) => {
    const h = y / R;
    return c.copy(dough).lerp(shade, (1 - fold(Math.atan2(z, x), h)) * gather(h) * 0.6).lerp(toast, smooth(-0.3, -0.56, h) * 0.6);
  })];
  out.push(part(torus(0.026, 0.017, 8, 20), 0xf4ddb0, { r: [PI / 2, 0, 0], p: [0, 0.224, 0] }), part(sphere(0.022, 10, 8), 0xfff3d8, { p: [0, 0.232, 0] }));
  for (const e of out) e.translate(0, -0.07, 0);
  return merge(out);
}
// flip-flop lying flat, toe towards -Z, centred
function chappalGeo() {
  const outline = (k) => {
    const s = new THREE.Shape();
    const pts = [[0, 0.24], [0.072, 0.222], [0.106, 0.15], [0.096, 0.05], [0.074, -0.04], [0.084, -0.155], [0.062, -0.228], [0, -0.247], [-0.064, -0.228], [-0.088, -0.15], [-0.08, -0.04], [-0.097, 0.07], [-0.098, 0.165], [-0.064, 0.224], [0, 0.24]].map(([x, y]) => new THREE.Vector2(x * k, y * k));
    s.moveTo(pts[0].x, pts[0].y); s.splineThru(pts.slice(1));
    return s;
  };
  const slab = (k, depth, y, color) => part(new THREE.ExtrudeGeometry(outline(k), { depth, bevelEnabled: true, bevelThickness: 0.007, bevelSize: 0.007, bevelSegments: 2, curveSegments: 6 }), color, { r: [-PI / 2, 0, 0], p: [0, y, 0] });
  const blue = 0x1565d8, out = [slab(1, 0.022, -0.045, blue), slab(0.985, 0.022, -0.012, 0xf4efe2), slab(0.86, 0.003, 0.012, 0xfffaf0)];
  const post = [-0.016, 0.085, -0.135];
  out.push(part(cyl(0.012, 0.015, 0.066, 10), blue, { p: [post[0], 0.052, post[2]] }), part(sphere(0.02, 10, 8), blue, { s: [1, 0.6, 1], p: post }));
  for (const s of [-1, 1]) {
    out.push(part(tube([post, [s * 0.038 - 0.008, 0.097, -0.085], [s * 0.074, 0.072, -0.01], [s * 0.084, 0.012, 0.045]], 0.016, 20, 8), blue, {}));
    out.push(part(sphere(0.021, 10, 8), 0x0d47a1, { s: [1, 0.5, 1], p: [s * 0.082, 0.02, 0.042] }));
  }
  for (const e of out) e.translate(0, -0.026, 0);
  return merge(out);
}

// ---- Sudarshana chakra, in the XY plane
function chakraRim() {
  const n = 18, step = TAU / n, at = (r, a) => [Math.cos(a) * r, Math.sin(a) * r], s = new THREE.Shape();
  s.moveTo(...at(0.362, 0));
  for (let k = 0; k < n; k++) {
    const a = k * step;
    s.quadraticCurveTo(...at(0.445, a + step * 0.12), ...at(0.455, a + step * 1.02));
    s.quadraticCurveTo(...at(0.392, a + step * 0.66), ...at(0.362, a + step));
  }
  const hole = new THREE.Path(); hole.absarc(0, 0, 0.318, 0, TAU, true); s.holes.push(hole);
  const gold = HDR(1.35, 0.78, 0.1), orange = HDR(1.5, 0.36, 0.02), red = HDR(1.2, 0.08, 0.02), c = new THREE.Color();
  return merge([part(new THREE.ExtrudeGeometry(s, { depth: 0.026, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.006, bevelSegments: 1, curveSegments: 8 }), (x, y) => {
    const r = Math.hypot(x, y);
    return r < 0.4 ? c.copy(gold).lerp(orange, smooth(0.36, 0.4, r)) : c.copy(orange).lerp(red, smooth(0.4, 0.45, r));
  }, { p: [0, 0, -0.013] })]);
}
function chakraGold() {
  const out = [part(torus(0.325, 0.026, 10, 56), 0xffc62e), part(torus(0.215, 0.017, 8, 44), 0xffd85a), part(torus(0.095, 0.02, 8, 32), 0xffc62e)];
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * TAU;
    out.push(part(cyl(0.008, 0.02, 0.23, 6), 0xf5b720, { p: [0, 0.205, 0], s: [1, 1, 0.7] }).applyMatrix4(new THREE.Matrix4().makeRotationZ(a)));
    out.push(part(sphere(0.017, 8, 6), 0xfff0b0, { p: [Math.cos(a + PI / 12) * 0.325, Math.sin(a + PI / 12) * 0.325, 0.022] }), part(sphere(0.017, 8, 6), 0xfff0b0, { p: [Math.cos(a + PI / 12) * 0.325, Math.sin(a + PI / 12) * 0.325, -0.022] }));
  }
  out.push(part(cyl(0.09, 0.09, 0.05, 28), 0xffcf3f, { r: [PI / 2, 0, 0] }));
  for (const s of [-1, 1]) out.push(part(torus(0.05, 0.01, 6, 24), 0xfff0b0, { p: [0, 0, s * 0.028] }), part(sphere(0.032, 14, 10), 0xd6123a, { s: [1, 1, 0.6], p: [0, 0, s * 0.028] }));
  return merge(out);
}
function chakraGlow() {
  const c = new THREE.Color(), warm = HDR(0.75, 0.38, 0.05);
  const halo = () => part(new THREE.RingGeometry(0.24, 0.55, 56, 10), (x, y) => c.copy(warm).multiplyScalar(Math.max(0, Math.exp(-Math.pow((Math.hypot(x, y) - 0.43) / 0.065, 2)) - 0.04)));
  return merge([halo()]);
}

// ------------------------------------------------------------------------------------------------ Vishnu's set
function sheshnagGeometry() {
  const body = [], gold = [], eyes = [];
  const deep = 0x26406a, slate = 0x3f5f8c, belly = 0xaebfd4, GOLD = 0xf0b830;
  const cBack = C(deep), cRidge = C(slate), cPale = C(belly), cGold = C(GOLD), c = new THREE.Color();
  // coils at the foot
  for (const [r, t, y, z] of [[0.55, 0.19, 0.19, 0.22], [0.43, 0.17, 0.41, 0.25], [0.29, 0.15, 0.61, 0.28]]) {
    body.push(part(torus(r, t, 12, 48), (x, yy) => c.copy(cBack).lerp(cRidge, clamp01((yy - y) / t * 0.8 + 0.2)), { r: [PI / 2, 0, 0], s: [1, 0.62, 1], p: [0, y, z] }));
    gold.push(part(torus(r + t * 0.93, 0.014, 6, 64), GOLD, { r: [PI / 2, 0, 0], s: [1, 0.62, 1], p: [0, y, z] }));
  }
  const HH = 0.66;                                                             // hood height at scale 1
  for (let i = -3; i <= 3; i++) {
    const n = Math.abs(i), a = i * 19 * DEG, k = 1 - n * 0.07, L = 1.3 - n * 0.055;
    const centre = V(Math.sin(a) * L * 0.83, 0.63 + Math.cos(a) * L, 0.1 + n * 0.035);
    const m = new THREE.Matrix4().compose(centre, new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.14, 0, -a, "ZYX")), V(k, k, k));
    const width = (u) => 0.245 * curve([[0, 0.3], [0.18, 0.52], [0.42, 0.93], [0.62, 1], [0.8, 0.86], [0.92, 0.6], [1, 0.34]], u);
    for (const front of [1, -1]) {                                             // front = the pale belly side, towards -Z
      const g = sheet(22, 20, (u, v, q) => q.set(v * width(u), (u - 0.5) * HH, -0.1 * v * v - front * 0.035 * (1 - v * v) - 0.05 * smooth(0.6, 1, u)), (u, v) => {
        const av = Math.abs(v);
        if (av > 0.86) return cGold;
        if (front > 0) {
          if (av < 0.42) return (u * 11) % 1 < 0.3 ? c.copy(cGold).lerp(cPale, 0.15) : c.copy(cPale).lerp(cRidge, av * 0.9);
          return c.copy(cRidge).lerp(cBack, (av - 0.42) * 2);
        }
        const mark = Math.hypot((av - 0.34) * 2.1, (u - 0.62) * 3);
        return mark < 0.5 && mark > 0.24 ? cGold : c.copy(cRidge).lerp(cBack, clamp01(av * 2.2));
      }, front < 0);
      g.applyMatrix4(m); body.push(g);
    }
    // neck, rising from behind the coils
    const foot = V(i * 0.055, 0.3, 0.34), join = V(0, -HH / 2 + 0.02, 0.012).applyMatrix4(m), bend = V(0, -HH / 2 - 0.16, 0.05).applyMatrix4(m);
    body.push(part(taper([foot.toArray(), [(foot.x + bend.x) * 0.45, (foot.y + bend.y) * 0.5, 0.36], bend.toArray(), join.toArray()], 0.15 * k, 0.085 * k, 20, 10), (x, y, z) => c.copy(z < bend.z ? cRidge : cBack)));
    // head, looking forward and a little down
    const top = HH / 2;
    const put = (list, geo, color, opts) => { const g = part(geo, color, opts).translate(0, -top, 0.06).scale(1.22, 1.22, 1.22).translate(0, top, -0.06); g.applyMatrix4(m); list.push(g); };
    put(body, sphere(1, 18, 12), (x, y) => c.copy(cRidge), { s: [0.092, 0.07, 0.135], r: [-0.22, 0, 0], p: [0, top + 0.015, -0.105] });
    put(body, sphere(1, 14, 10), cPale, { s: [0.072, 0.036, 0.11], r: [-0.22, 0, 0], p: [0, top - 0.027, -0.115] });
    put(body, sphere(1, 14, 10), cBack, { s: [0.088, 0.085, 0.085], p: [0, top - 0.01, -0.045] });
    for (const s of [-1, 1]) {
      put(eyes, sphere(0.02, 10, 8), HDR(2.4, 1.5, 0.2), { p: [s * 0.068, top + 0.032, -0.165] });
      put(eyes, sphere(0.0085, 8, 6), HDR(0.02, 0.01, 0.01), { s: [0.6, 1.4, 1], p: [s * 0.078, top + 0.032, -0.182] });
      put(gold, tube([[s * 0.02, top + 0.075, -0.19], [s * 0.074, top + 0.064, -0.15], [s * 0.096, top + 0.035, -0.1]], 0.009, 10, 6), GOLD);
    }
    put(gold, torus(0.052, 0.013, 6, 24), GOLD, { r: [PI / 2 - 0.22, 0, 0], p: [0, top + 0.072, -0.07] });
    put(gold, new THREE.ConeGeometry(0.028, 0.095, 8), GOLD, { p: [0, top + 0.122, -0.078] });
    for (const s of [-1, 1]) put(gold, new THREE.ConeGeometry(0.018, 0.058, 8), GOLD, { r: [0, 0, -s * 0.45], p: [s * 0.048, top + 0.098, -0.07] });
    put(eyes, sphere(0.016, 8, 6), HDR(2, 0.08, 0.15), { p: [0, top + 0.085, -0.125] });
  }
  return { body: merge(body), gold: merge(gold), eyes: merge(eyes) };
}

function throneGeometry() {
  const soft = [], gold = [];
  const rows = [
    // count, offset, r0, y0, len, width, a0, a1, paint
    [20, 0, 0.62, 0.15, 0.4, 0.3, 84, 122, PINK.outer],                        // turned down, resting on the ground
    [18, 0.5, 0.56, 0.11, 0.46, 0.34, 98, 52, PINK.outer],                     // open
    [16, 0, 0.57, 0.17, 0.43, 0.3, 66, 6, PINK.mid],                         // cupping the seed pod
  ];
  for (const [n, off, r0, y0, len, width, a0, a1, color] of rows)
    for (let k = 0; k < n; k++) soft.push(petal({ angle: ((k + off) / n) * TAU, r0, y0, len, width, a0, a1, cup: 0.35, color, nu: 14, nv: 8 }));
  const pod = ramp([[0, 0xc9890c], [0.7, 0xf2b417], [1, 0xffd633]]), c = new THREE.Color();
  soft.push(part(lathe([[0.001, 0.02], [0.56, 0.03], [0.6, 0.18], [0.66, 0.31], [0.65, 0.345], [0.6, 0.35], [0.001, 0.35]], 48), (x, y) => pod(y / 0.35, c)));
  // flat seeds, flush with the top so feet stand cleanly on it
  for (const [n, r] of [[1, 0], [7, 0.17], [13, 0.34], [19, 0.5]])
    for (let k = 0; k < n; k++) { const a = (k / n) * TAU + r * 3; soft.push(part(cyl(0.038, 0.045, 0.006, 12), 0xa8720a, { p: [Math.cos(a) * r, 0.351, Math.sin(a) * r] })); }
  gold.push(part(torus(0.648, 0.022, 8, 72), 0xf0b830, { r: [PI / 2, 0, 0], p: [0, 0.325, 0] }));
  gold.push(part(torus(0.67, 0.045, 10, 72), 0xf0b830, { r: [PI / 2, 0, 0], p: [0, 0.125, 0] }));
  for (let k = 0; k < 40; k++) { const a = (k / 40) * TAU; gold.push(part(sphere(0.026, 8, 6), 0xffd76a, { p: [Math.cos(a) * 0.645, 0.26, Math.sin(a) * 0.645] })); }
  return { soft: merge(soft), gold: merge(gold) };
}

// ------------------------------------------------------------------------------------------------ held things
// Origin at the grip, -Z is the holder's forward, +Y up, sized for a character of scale 1.
function potatoGunGeometry() {
  const brass = 0xdca83a, bright = 0xffd463, wood = 0x7a4a26, iron = 0x3a3f46, metal = [], soft = [];
  const along = { r: [-PI / 2, 0, 0] };                                        // lathe axis +Y -> -Z
  metal.push(part(lathe([[0.001, -0.12], [0.078, -0.11], [0.085, 0.02], [0.062, 0.08], [0.056, 0.34], [0.064, 0.43], [0.09, 0.5], [0.135, 0.56], [0.15, 0.59], [0.128, 0.595], [0.108, 0.575]], 24), brass, { ...along, p: [0, 0.075, 0] }));
  for (const [z, r] of [[0.1, 0.082], [-0.04, 0.09], [-0.24, 0.063], [-0.38, 0.066]]) metal.push(part(torus(r, 0.013, 8, 28), bright, { p: [0, 0.075, z] }));
  metal.push(part(torus(0.146, 0.014, 8, 32), bright, { p: [0, 0.075, -0.59] }));
  soft.push(part(new THREE.CircleGeometry(0.11, 24), 0x120c06, { r: [0, PI, 0], p: [0, 0.075, -0.555] }));      // the bore
  // hopper: an open funnel on top, a potato sitting in its mouth
  metal.push(part(lathe([[0.034, 0], [0.042, 0.05], [0.115, 0.16], [0.125, 0.165], [0.108, 0.16], [0.036, 0.055]], 4), brass, { r: [0, PI / 4, 0], p: [0, 0.14, -0.08], flat: true }));
  metal.push(part(torus(0.12, 0.011, 6, 4), bright, { r: [PI / 2, 0, PI / 4], p: [0, 0.305, -0.08] }));
  soft.push(part(sphere(1, 16, 12), 0xc4934f, { s: [0.075, 0.055, 0.062], r: [0, 0.5, 0.2], p: [0, 0.29, -0.08] }));
  // wooden grip and stock
  soft.push(part(rbox(0.06, 0.17, 0.08, 0.026), wood, { r: [-0.32, 0, 0], p: [0, -0.03, 0.015] }));
  soft.push(part(taper([[0, 0.06, 0.09], [0, 0.04, 0.17], [0, -0.03, 0.25]], 0.048, 0.064, 10, 10), wood));
  soft.push(part(sphere(0.066, 14, 10), 0x5c361b, { s: [0.8, 1, 0.6], p: [0, -0.035, 0.256] }));
  metal.push(part(torus(0.038, 0.007, 6, 20), iron, { r: [0, PI / 2, 0], p: [0, -0.005, -0.055] }), part(box(0.01, 0.042, 0.014), iron, { r: [0.3, 0, 0], p: [0, 0.0, -0.05] }));
  return { metal: merge(metal), soft: merge(soft) };
}
function stemGeometry() {
  const out = [part(tube([[0, -0.12, 0.015], [0, -0.02, 0], [0, 0.07, -0.004], [0, 0.125, 0]], 0.016, 14, 8), 0x3f9a3a)];
  for (const [a0, angle] of [[55, 0.4], [70, 3.5]]) out.push(petal({ angle, r0: 0.012, y0: -0.01, len: 0.11, width: 0.055, a0, a1: 25, color: sepalPaint }));
  return merge(out);
}
function megaphoneGeometry() {
  const along = { r: [-PI / 2, 0, 0], p: [0, 0.12, 0] };
  const out = [
    part(lathe([[0.001, -0.07], [0.062, -0.065], [0.066, 0.05], [0.05, 0.06]], 24), 0xf4f0e6, along),
    part(lathe([[0.05, 0.05], [0.064, 0.1], [0.092, 0.2], [0.14, 0.29], [0.21, 0.36]], 28), 0xff7a14, along),
    part(torus(0.21, 0.018, 8, 40), 0xf8f4ea, { p: [0, 0.12, -0.36] }),
    part(torus(0.066, 0.01, 8, 28), 0x333a44, { p: [0, 0.12, -0.045] }),
    part(lathe([[0.001, 0.24], [0.045, 0.235], [0.03, 0.14], [0.02, 0.06]], 16), 0x444a55, along),
    part(lathe([[0.03, -0.11], [0.048, -0.105], [0.036, -0.08], [0.028, -0.07]], 16), 0x333a44, along),
    part(rbox(0.048, 0.17, 0.062, 0.02), 0x333a44, { r: [-0.18, 0, 0], p: [0, -0.005, 0] }),
    part(box(0.014, 0.05, 0.018), 0xd92b2b, { p: [0, 0.03, -0.045] }),
  ];
  return merge(out);
}
function whiteboardFrame() {
  const alu = 0xc4cbd4, out = [part(rbox(0.52, 0.39, 0.022, 0.008), 0x8d949e, { p: [0, 0.165, 0.004] })];
  for (const s of [-1, 1]) out.push(part(rbox(0.54, 0.026, 0.032, 0.008), alu, { p: [0, 0.165 + s * 0.195, 0] }), part(rbox(0.026, 0.41, 0.032, 0.008), alu, { p: [s * 0.262, 0.165, 0] }));
  out.push(part(box(0.2, 0.014, 0.035), alu, { p: [0, -0.04, -0.024] }), part(cyl(0.009, 0.009, 0.09, 8), 0xd92b2b, { r: [0, 0, PI / 2], p: [0.04, -0.028, -0.028] }));
  return merge(out);
}
function paintBoard(canvas, lines) {
  const g = canvas.getContext("2d"), W = 512, H = 368;
  g.fillStyle = "#fbfbf7"; g.fillRect(0, 0, W, H);
  g.textAlign = "left"; g.textBaseline = "middle";
  const list = (Array.isArray(lines) ? lines : [String(lines || "")]).slice(0, 4);
  list.forEach((line, i) => {
    let px = 48; const text = String(line);
    const font = () => `900 ${px}px "Permanent Marker", "Comic Sans MS", Impact, sans-serif`;
    g.font = font(); while (px > 18 && g.measureText(text).width > 468) { px -= 3; g.font = font(); }
    g.fillStyle = i === 0 ? "#c4122f" : "#14213d"; g.fillText(text, 22, 38 + i * 54);
  });
  // the battle plan: us (circle), them (cross), one very confident arrow
  g.lineWidth = 7; g.lineCap = "round"; g.lineJoin = "round";
  g.strokeStyle = "#1565d8"; g.beginPath(); g.arc(70, 300, 30, 0, TAU); g.stroke();
  g.strokeStyle = "#c4122f"; g.beginPath(); g.moveTo(412, 272); g.lineTo(466, 326); g.moveTo(466, 272); g.lineTo(412, 326); g.stroke();
  g.strokeStyle = "#14213d"; g.setLineDash([18, 16]); g.beginPath(); g.moveTo(116, 298); g.bezierCurveTo(180, 224, 236, 372, 300, 300); g.quadraticCurveTo(340, 258, 388, 292); g.stroke();
  g.setLineDash([]); g.beginPath(); g.moveTo(360, 292); g.lineTo(390, 293); g.lineTo(378, 265); g.stroke();
}
function chaiGeometry() {
  const tea = [
    part(cyl(0.064, 0.047, 0.135, 24), 0xc8772c, { p: [0, -0.02, 0] }),
    part(cyl(0.066, 0.064, 0.014, 24), 0xf0cf9a, { p: [0, 0.052, 0] }),
    part(torus(0.079, 0.005, 6, 40), 0xeaf4f8, { r: [PI / 2, 0, 0], p: [0, 0.105, 0] }),
    part(cyl(0.052, 0.05, 0.022, 14), 0xb9d4dc, { p: [0, -0.099, 0] }),
  ];
  for (const [x, z, r] of [[0.02, 0.01, 0.012], [-0.025, -0.015, 0.009], [0.0, -0.03, 0.007]]) tea.push(part(sphere(r, 8, 6), 0xfbe6c0, { s: [1, 0.4, 1], p: [x, 0.059, z] }));
  const glass = [part(lathe([[0.054, -0.11], [0.058, -0.08], [0.072, 0.045], [0.079, 0.105]], 14), 0xdff4fa, { flat: true })];
  const c = new THREE.Color(), white = HDR(0.35, 0.33, 0.3), steam = [];
  for (const [x, phase] of [[-0.022, 0], [0.026, 2.4]]) steam.push(sheet(18, 2, (u, v, q) => q.set(x + Math.sin(u * 7 + phase) * 0.018 * u + v * 0.008 * Math.sin(PI * u), 0.075 + u * 0.14, 0), (u, v) => c.copy(white).multiplyScalar(Math.sin(PI * u) * (1 - Math.abs(v) * 0.9))));
  return { tea: merge(tea), glass: merge(glass), steam: merge(steam) };
}
function tiffinGeometry() {
  const steel = 0xdfe4ea, shine = 0xffffff, dim = 0x9aa3ae, out = [];
  out.push(part(torus(0.085, 0.012, 8, 28, PI), steel, { p: [0, -0.085, 0] }), part(cyl(0.022, 0.022, 0.07, 12), 0x2a2f36, { r: [0, 0, PI / 2] }));
  out.push(part(lathe([[0.001, -0.092], [0.06, -0.098], [0.112, -0.112], [0.118, -0.125], [0.001, -0.125]], 28), steel));
  for (let k = 0; k < 3; k++) {
    const y = -0.175 - k * 0.096;
    out.push(part(cyl(0.11, 0.11, 0.09, 28), steel, { p: [0, y, 0] }), part(torus(0.111, 0.008, 6, 36), shine, { r: [PI / 2, 0, 0], p: [0, y + 0.046, 0] }), part(torus(0.111, 0.004, 6, 36), dim, { r: [PI / 2, 0, 0], p: [0, y - 0.036, 0] }));
  }
  out.push(part(cyl(0.095, 0.095, 0.016, 28), dim, { p: [0, -0.42, 0] }));
  for (const s of [-1, 1]) out.push(part(rbox(0.014, 0.335, 0.03, 0.005), dim, { p: [s * 0.123, -0.248, 0] }), part(sphere(0.017, 10, 8), shine, { p: [s * 0.123, -0.085, 0] }));
  return merge(out);
}
// the flip-flop held up by its heel: toe up, strap facing forward
const heldChappalGeometry = () => chappalGeo().rotateX(PI / 2).rotateY(PI).translate(0, 0.17, 0);
function towelGeometry() {
  const front = 0.3, back = 0.22, R = 0.07, arc = PI * R, total = front + arc + back;
  const white = C(0xf7f3e8), red = C(0xd42a2a), fringe = C(0xe9e0c8);
  const g = sheet(64, 20, (u, v, q) => {
    const d = u * total;
    let y, z, hang;
    if (d < front) { y = d - front + 0.035; z = -R; hang = (front - d) / front; }
    else if (d < front + arc) { const a = (d - front) / R; y = 0.035 + Math.sin(a) * R; z = -Math.cos(a) * R; hang = 0; }
    else { y = 0.035 - (d - front - arc); z = R; hang = (d - front - arc) / back; }
    q.set(v * 0.105 * (1 + hang * 0.22), y - 0.012 * v * v, z + Math.sin(v * 7.5) * 0.016 * (0.3 + hang) * (z < 0 ? -1 : 1));
  }, (u) => {
    const d = Math.min(u * total, (1 - u) * total);
    if (d < 0.02) return fringe;
    return (d > 0.035 && d < 0.06) || (d > 0.075 && d < 0.09) ? red : white;
  });
  return merge([g]);
}
function phoneGeometry() {
  const body = [part(rbox(0.11, 0.215, 0.022, 0.01, 3), 0x23272f, { p: [0, 0.05, 0] })];
  body.push(part(rbox(0.042, 0.052, 0.01, 0.004), 0x3a404b, { p: [-0.022, 0.118, -0.013] }));
  for (const y of [0.129, 0.107]) body.push(part(cyl(0.009, 0.009, 0.006, 12), 0x6fb6ff, { r: [PI / 2, 0, 0], p: [-0.022, y, -0.019] }));
  const screen = [part(box(0.096, 0.196, 0.002), HDR(0.16, 0.42, 0.8), { p: [0, 0.05, 0.0118] })];
  for (const [y, w, x] of [[0.115, 0.066, -0.008], [0.082, 0.052, 0.014], [0.049, 0.07, -0.006], [0.016, 0.046, 0.018]]) screen.push(part(box(w, 0.022, 0.002), HDR(0.95, 1, 1), { p: [x, y, 0.0132] }));
  screen.push(part(new THREE.CircleGeometry(0.011, 14), HDR(1.3, 0.12, 0.1), { p: [0.03, 0.133, 0.0135] }));
  return { body: merge(body), screen: merge(screen) };
}
function laddooGeometry() {
  const tones = [0xffa012, 0xffb72a, 0xf68d08, 0xffc43c].map((h) => C(h)), out = [part(sphere(0.092, 20, 14), 0xf29a10)];
  const N = 130;
  for (let i = 0; i < N; i++) {
    const y = 1 - (2 * (i + 0.5)) / N, r = Math.sqrt(1 - y * y), a = i * 2.39996, R = 0.09;
    out.push(part(sphere(0.0165 + (i % 3) * 0.0022, 6, 4), tones[(i * 7) % 4], { p: [Math.cos(a) * r * R, y * R, Math.sin(a) * r * R] }));
  }
  for (const [x, y, z, ry] of [[0.03, 0.103, -0.02, 0.4], [-0.04, 0.09, -0.05, 2], [-0.07, 0.04, 0.072, 1], [0.085, 0.03, 0.06, -0.6], [0.02, -0.03, -0.108, 0.9]])
    out.push(part(sphere(1, 8, 6), 0x5fa836, { s: [0.015, 0.006, 0.007], r: [0.3, ry, 0.4], p: [x, y, z] }));
  out.push(part(sphere(1, 10, 8), 0xfbe9c0, { s: [0.026, 0.01, 0.013], r: [0, 0.5, -0.2], p: [-0.012, 0.11, 0.012] }));
  return merge(out);
}
function notebookGeometry() {
  const out = [], tilt = 0.28;
  for (const s of [-1, 1]) {
    const m = new THREE.Matrix4().makeRotationY(-s * tilt);
    const put = (geo, color, p) => out.push(part(geo, color, { p }).applyMatrix4(m));
    put(rbox(0.162, 0.23, 0.014, 0.006), 0xc0262c, [s * 0.082, 0.085, -0.006]);
    put(box(0.148, 0.212, 0.014), 0xfdf9ec, [s * 0.077, 0.085, 0.007]);
    for (let k = 0; k < 6; k++) put(box(0.112 - ((k * 7 + s + 1) % 3) * 0.018, 0.006, 0.002), k === 0 ? 0xc4122f : 0x34508c, [s * 0.078 - ((k * 7 + s + 1) % 3) * 0.009, 0.165 - k * 0.029, 0.0152]);
  }
  out.push(part(cyl(0.012, 0.012, 0.235, 12), 0x8e1a1f, { p: [0, 0.085, -0.008] }));
  out.push(part(box(0.016, 0.05, 0.004), 0xffc21a, { p: [0.008, -0.045, 0.008] }));
  return merge(out);
}

// ------------------------------------------------------------------------------------------------ the factory
export function createProps() {
  const geos = new Map(), mats = new Map(), boards = new Set();
  const geo = (key, build) => { let g = geos.get(key); if (!g) geos.set(key, g = build()); return g; };
  const mat = (key, build) => { let m = mats.get(key); if (!m) mats.set(key, m = build()); return m; };

  // lit materials that also glow a little in their own vertex colour, so props read at night
  const lit = (key, params, glow) => () => {
    const m = new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, side: THREE.DoubleSide }, params));
    m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * ${glow.toFixed(2)};`); };
    m.customProgramCacheKey = () => "arena-prop-" + key;
    return m;
  };
  const soft = () => mat("soft", lit("soft", { roughness: 0.62, metalness: 0 }, 0.3));
  const metal = () => mat("metal", lit("metal", { roughness: 0.3, metalness: 0.7 }, 0.34));
  const hot = () => mat("hot", () => new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  const air = () => mat("air", () => new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  const rim = () => mat("rim", () => new THREE.MeshBasicMaterial({ color: HDR(2.3, 1.3, 0.2), side: THREE.BackSide, fog: false }));
  // "max" blending: the overlapping parts of the outline shell never add up into blotches
  const halo = () => mat("halo", () => new THREE.MeshBasicMaterial({ color: HDR(0.62, 0.3, 0.03), side: THREE.BackSide, transparent: true, depthWrite: false, fog: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation }));
  const glass = () => mat("glass", () => new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.34, roughness: 0.08, metalness: 0.1, emissive: 0x9fc4d0, emissiveIntensity: 0.25, side: THREE.DoubleSide, depthWrite: false }));

  const mesh = (g, m, shadow = true) => { const o = new THREE.Mesh(g, m); o.castShadow = shadow; return o; };
  const prop = (name, size, ...meshes) => { const o = new THREE.Group(); o.name = name; o.add(...meshes); o.scale.setScalar(size); return o; };

  const bloomer = (o, flower) => {
    o.userData.bloom = (u) => {
      const k = clamp01(u) * 2, w = flower.morphTargetInfluences;
      w[0] = k <= 1 ? k : 2 - k; w[1] = k <= 1 ? 0 : k - 1;
    };
    o.userData.bloom(1);
    return o;
  };
  const flowerMesh = () => mesh(geo("lotus", lotusGeometry), soft());

  const lotus = (size = 1) => { const f = flowerMesh(); return bloomer(prop("lotus", size, f), f); };
  const palm = (size = 1) => {
    const hand = mesh(geo("palm", palmSolid), soft());
    const edge = mesh(geo("palm-rim", () => merge(handParts(0.026))), rim(), false);
    const aura = mesh(geo("palm-halo", () => merge(handParts(0.085))), halo(), false);
    return prop("palm", size, hand, edge, aura);
  };
  const potato = (size = 1) => prop("potato", size, mesh(geo("potato", potatoGeo), soft()));
  const goldBar = (size = 1) => prop("goldBar", size, mesh(geo("gold", goldGeo), metal()));
  const momo = (size = 1) => prop("momo", size, mesh(geo("momo", momoGeo), soft()));
  const chappal = (size = 1) => prop("chappal", size, mesh(geo("chappal", chappalGeo), soft()));
  const chakra = (size = 1) => prop("chakra", size, mesh(geo("chakra-gold", chakraGold), metal()), mesh(geo("chakra-rim", chakraRim), hot()), mesh(geo("chakra-glow", chakraGlow), air(), false));
  const sheshnag = (size = 1) => {
    if (!geos.has("nag-body")) { const g = sheshnagGeometry(); geos.set("nag-body", g.body); geos.set("nag-gold", g.gold); geos.set("nag-eyes", g.eyes); }
    return prop("sheshnag", size, mesh(geos.get("nag-body"), soft()), mesh(geos.get("nag-gold"), metal()), mesh(geos.get("nag-eyes"), hot(), false));
  };
  const lotusThrone = (size = 1) => {
    if (!geos.has("throne-soft")) { const g = throneGeometry(); geos.set("throne-soft", g.soft); geos.set("throne-gold", g.gold); }
    return prop("lotusThrone", size, mesh(geos.get("throne-soft"), soft()), mesh(geos.get("throne-gold"), metal()));
  };

  const single = (name, build, material = soft) => () => prop(name, 1, mesh(geo(name, build), material()));
  const held = {
    potatoGun() {
      if (!geos.has("gun-metal")) { const g = potatoGunGeometry(); geos.set("gun-metal", g.metal); geos.set("gun-soft", g.soft); }
      const o = prop("potatoGun", 1, mesh(geos.get("gun-metal"), metal()), mesh(geos.get("gun-soft"), soft()));
      o.userData.hopper = V(0, 0.33, -0.08); o.userData.muzzle = V(0, 0.075, -0.61);
      return o;
    },
    lotus() {
      const f = flowerMesh(); f.scale.setScalar(0.5); f.position.y = 0.17;
      return bloomer(prop("held-lotus", 1, f, mesh(geo("stem", stemGeometry), soft())), f);
    },
    megaphone() {
      const o = single("megaphone", megaphoneGeometry)();
      o.userData.muzzle = V(0, 0.12, -0.38);
      return o;
    },
    chappal: single("held-chappal", heldChappalGeometry),
    chai() {
      if (!geos.has("chai-tea")) { const g = chaiGeometry(); geos.set("chai-tea", g.tea); geos.set("chai-glass", g.glass); geos.set("chai-steam", g.steam); }
      return prop("chai", 1, mesh(geos.get("chai-tea"), soft()), mesh(geos.get("chai-glass"), glass(), false), mesh(geos.get("chai-steam"), air(), false));
    },
    whiteboard() {
      const face = (lines) => {
        const canvas = document.createElement("canvas"); canvas.width = 512; canvas.height = 368;
        paintBoard(canvas, lines);
        const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
        return { canvas, map, material: new THREE.MeshStandardMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.34, roughness: 0.55 }) };
      };
      // boards share the default plan until one is redrawn; from then on that board has its own canvas
      let shared = mats.get("board");
      if (!shared) { const f = face(["PLAN A: PUNCH", "PLAN B: DUCK", "PLAN C: RUN", "PLAN D: CHAI"]); boards.add(f); mats.set("board", shared = f.material); }
      const sheetMesh = mesh(geo("board-face", () => new THREE.PlaneGeometry(0.5, 0.365).rotateY(PI).translate(0, 0.165, -0.0085)), shared, false);
      const o = prop("whiteboard", 1, mesh(geo("board-frame", whiteboardFrame), soft()), sheetMesh);
      let own = null;
      o.userData.draw = (lines) => {
        if (!own) { own = face(lines); boards.add(own); sheetMesh.material = own.material; }
        else { paintBoard(own.canvas, lines); own.map.needsUpdate = true; }
      };
      return o;
    },
    towel: single("towel", towelGeometry),
    phone() {
      if (!geos.has("phone-body")) { const g = phoneGeometry(); geos.set("phone-body", g.body); geos.set("phone-screen", g.screen); }
      return prop("phone", 1, mesh(geos.get("phone-body"), soft()), mesh(geos.get("phone-screen"), hot(), false));
    },
    laddoo: single("laddoo", laddooGeometry),
    notebook: single("notebook", notebookGeometry),
    tiffin: single("tiffin", tiffinGeometry, metal),
  };

  function dispose() {
    for (const g of geos.values()) g.dispose();
    for (const m of mats.values()) m.dispose();
    for (const b of boards) { b.map.dispose(); b.material.dispose(); }
    geos.clear(); mats.clear(); boards.clear();
  }

  return { lotus, palm, potato, goldBar, momo, chappal, chakra, sheshnag, lotusThrone, held, dispose };
}

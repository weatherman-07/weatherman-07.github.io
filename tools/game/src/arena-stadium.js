// The arena: a toy gladiator colosseum on the meadow at ARENA. Raked sand, stone tiers to the north, east and west, a low
// parapet to the south (where the cameras sit), two portcullis gates, a big gong, banners and torches. All procedural.
//   createStadium(ctx) -> { group, floorY, radius, seats, corners, advisorSpots, gates, openGates(u), strikeGong(),
//                           update(dt, t, { near, view }), dispose() }
// Static scenery is merged into two vertex-coloured meshes; only the sand, gates, gong and flames are separate.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { COLOSSEUM as C } from "./world-layout.js";

const PI = Math.PI, TAU = PI * 2, D = PI / 180;
// angles are measured from +z (south) towards +x (east), so an angle is also the yaw that faces the centre from there
const SAND = 11, ROAM = 9.5, OUTER = 15.8, BLOCK = 16.2;
const GATE_W = 3.2, GATE_H = 3.6, GATE_RISE = 3.35;

export function createStadium(ctx) {
  const ground = (x, z) => ctx.world.heightAt(C.x + x, C.z + z);
  const scan = (r0, r1, a0, a1, f) => { let v; for (let r = r0; r <= r1 + 1e-6; r += (r1 - r0) / 5) for (let a = a0; a <= a1; a += 5) { const h = ground(Math.sin(a * D) * r, Math.cos(a * D) * r); v = v === undefined ? h : f(v, h); } return v; };
  // the sand is a raised floor, high enough that the few spectators standing on the meadow to the south stay below floorY + 1.2
  const FY = Math.max(scan(0, SAND + 1, -180, 180, Math.max) + 1.15, scan(12.4, 14.4, -60, 60, Math.max) + 1.35);
  const BASE = scan(10, 17.5, -180, 180, Math.min) - 0.8;                     // walls are sunk into the meadow
  const KERB = FY - 1.3;                                                      // where the southern spectators stand

  const group = new THREE.Group(); group.name = "stadium"; group.position.set(C.x, 0, C.z); ctx.scene.add(group);
  const owned = [];
  const own = (x) => { owned.push(x); return x; };

  // ------------------------------------------------------------------ geometry buckets
  const stone = [], metal = [], iron = [];
  const tmpC = new THREE.Color(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  function paint(geo, color, shade = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (g !== geo) geo.dispose();
    g.deleteAttribute("uv");
    const n = g.attributes.position.count, col = new Float32Array(n * 3);
    tmpC.set(color).multiplyScalar(1 + (rnd() - 0.5) * shade);
    for (let i = 0; i < n; i++) tmpC.toArray(col, i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    return g;
  }
  function add(bucket, geo, color, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    const g = paint(geo, color, 0.1);
    g.applyMatrix4(M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, "YXZ")), S.set(sx, sy, sz)));
    bucket.push(g);
    return g;
  }
  // polar placement: local +z points away from the centre
  const at = (bucket, geo, color, a, r, y, turn = 0, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1) => add(bucket, geo, color, Math.sin(a * D) * r, y, Math.cos(a * D) * r, a * D + turn, rx, rz, sx, sy, sz);
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const cyl = (rt, rb, h, n = 8, open = false) => new THREE.CylinderGeometry(rt, rb, h, n, 1, open);

  // a solid slice of a ring, block by block so that each stone has its own shade (no bottom face, it is never seen)
  function sector(color, r0, r1, y0, y1, a0, a1, step = 6, bucket = stone) {
    const n = Math.max(1, Math.round((a1 - a0) / step)), full = a1 - a0 >= 359.9;
    for (let i = 0; i < n; i++) {
      const u = (a0 + ((a1 - a0) * i) / n) * D, v = (a0 + ((a1 - a0) * (i + 1)) / n) * D, pos = [];
      const p = (r, a, y) => [Math.sin(a) * r, y, Math.cos(a) * r];
      const quad = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
      quad(p(r0, u, y1), p(r1, u, y1), p(r1, v, y1), p(r0, v, y1));                       // top
      quad(p(r1, u, y0), p(r1, v, y0), p(r1, v, y1), p(r1, u, y1));                       // outer
      quad(p(r0, v, y0), p(r0, u, y0), p(r0, u, y1), p(r0, v, y1));                       // inner
      if (i === 0 && !full) quad(p(r0, u, y0), p(r1, u, y0), p(r1, u, y1), p(r0, u, y1));
      if (i === n - 1 && !full) quad(p(r1, v, y0), p(r0, v, y0), p(r0, v, y1), p(r1, v, y1));
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
      bucket.push(paint(g, color, 0.16));
    }
  }

  const STONE = 0xc9a77a, STONE2 = 0xb08a62, STONE3 = 0x957253, TRIM = 0xe6cfa2, DARK = 0x1a1210, WOOD = 0x6b4426, RED = 0xc42a2a, BLUE = 0x2456c4, GOLD = 0xe0a93a, BRONZE = 0x9a6a34, IRON = 0x565d68, CREAM = 0xf0e2c0;

  const flames = [];                                                          // [x, y, z, size]
  const flameAt = (a, r, y, size = 1) => flames.push([Math.sin(a * D) * r, y, Math.cos(a * D) * r, size]);

  function torch(a, r, y, size = 1) {
    at(stone, cyl(0.06, 0.045, 0.6, 6), WOOD, a, r, y - 0.34);
    at(metal, cyl(0.17, 0.08, 0.18, 8), BRONZE, a, r, y);
    flameAt(a, r, y + 0.28, size);
  }
  const urnShape = [[0, 0], [0.14, 0.02], [0.1, 0.07], [0.25, 0.22], [0.24, 0.34], [0.1, 0.44], [0.16, 0.5], [0, 0.49]].map(([x, y]) => new THREE.Vector2(x, y));
  const urn = (a, r, y, k, color = 0xb5562f) => at(stone, new THREE.LatheGeometry(urnShape, 8), color, a, r, y, 0, 0, 0, k, k, k);

  // an arched flat panel (faces local +z), used for blind arches and door ways
  function archShape(w, h) {
    const s = new THREE.Shape();
    s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.absarc(0, h, w / 2, 0, PI, false); s.lineTo(-w / 2, 0);
    return new THREE.ShapeGeometry(s, 5);
  }
  const archRing = (R, t) => new THREE.TorusGeometry(R, t, 4, 8, PI);
  // a hanging banner with a swallow tail; `inward` turns it to face the centre
  function banner(color, a, r, top, w, h, inward = true) {
    const s = new THREE.Shape();
    s.moveTo(-w / 2, 0); s.lineTo(-w / 2, -h); s.lineTo(0, -h * 0.78); s.lineTo(w / 2, -h); s.lineTo(w / 2, 0); s.lineTo(-w / 2, 0);
    const turn = inward ? PI : 0, out = inward ? -1 : 1;
    at(stone, new THREE.ShapeGeometry(s), color, a, r, top, turn);
    at(stone, new THREE.CircleGeometry(w * 0.22, 8), GOLD, a, r + out * 0.012, top - h * 0.36, turn);
    at(stone, box(w * 1.02, 0.1, 0.012), GOLD, a, r + out * 0.012, top - 0.14, turn);
    at(metal, cyl(0.05, 0.05, w + 0.3, 6), BRONZE, a, r, top, 0, 0, PI / 2);
  }

  // ------------------------------------------------------------------ the tall side: three tiers, back wall and arcade
  const TIERS = [{ r0: SAND, r1: 12.7, y: FY + 1.5, seat: 12.05 }, { r0: 12.7, r1: 13.9, y: FY + 2.3, seat: 13.3 }, { r0: 13.9, r1: 15.1, y: FY + 3.1, seat: 14.5 }];
  const ARCS = [[103, 162], [198, 257]];                                      // between the gates and the gong niche
  const WALL_TOP = FY + 4.2;
  function outerFace(a0, a1, top, arcade) {
    const n = Math.max(1, Math.round((a1 - a0) / 9)), step = (a1 - a0) / n, lower = BASE + 0.6;
    for (let i = 0; i <= n; i++) at(stone, box(0.45, top - BASE, 0.4), TRIM, a0 + i * step, OUTER + 0.1, (top + BASE) / 2);
    sector(TRIM, OUTER - 0.1, OUTER + 0.28, FY + 0.95, FY + 1.2, a0, a1, 9);
    sector(TRIM, OUTER - 0.75, OUTER + 0.3, top, top + 0.22, a0, a1, 9);
    for (let i = 0; i < n; i++) {
      const a = a0 + (i + 0.5) * step, w = Math.min(1.5, OUTER * step * D - 0.9);
      for (const [y, h] of [[lower, FY + 0.15 - lower - w / 2], [FY + 1.4, top - FY - 1.6 - w / 2]]) {
        if (h < 0.3) continue;
        at(stone, archShape(w, h), DARK, a, OUTER + 0.025, y);
        at(stone, archRing(w / 2 + 0.08, 0.1), TRIM, a, OUTER + 0.05, y + h);
      }
      if (i % 2 === 0 && arcade) banner(i % 4 ? BLUE : RED, a, OUTER + 0.34, FY + 3.9, 0.95, 2.3, false);
    }
  }

  for (const [a0, a1] of ARCS) {
    TIERS.forEach((t, k) => {
      sector([STONE, STONE2, STONE][k], t.r0, t.r1, BASE, t.y, a0, a1);
      sector(TRIM, t.r0 - 0.08, t.r0 + 0.16, t.y - 0.14, t.y + 0.02, a0, a1);       // the worn lip of each step
    });
    sector(RED, SAND - 0.04, SAND + 0.02, FY + 0.95, FY + 1.18, a0, a1);             // painted band on the podium
    sector(STONE3, 15.1, OUTER, BASE, WALL_TOP, a0, a1);
    // the arcade on top of the back wall
    const n = 8, step = (a1 - a0) / n;
    for (let i = 0; i <= n; i++) {
      const a = a0 + i * step;
      at(stone, cyl(0.16, 0.2, 0.85, 7), CREAM, a, 15.45, WALL_TOP + 0.62);
      at(stone, box(0.46, 0.14, 0.46), TRIM, a, 15.45, WALL_TOP + 1.1);
      if (i === n) continue;
      const half = 15.45 * step * D / 2;
      at(stone, archRing(half - 0.04, 0.12), TRIM, a + step / 2, 15.45, WALL_TOP + 1.15, 0, 0, 0, 1, 0.45, 1.6);
      if (i % 2) banner(i % 4 === 1 ? RED : BLUE, a + step / 2, 15.05, WALL_TOP + 1.5, 1.15, 2.0);
      else urn(a + step / 2, 15.45, WALL_TOP + 0.2, 1.2);
    }
    for (let i = 1; i < n; i += 2) torch(a0 + i * step, 15.0, WALL_TOP + 0.55, 1.35);
    for (const u of [0.2, 0.5, 0.8]) torch(a0 + (a1 - a0) * u, SAND - 0.18, FY + 1.75);
    outerFace(a0, a1, WALL_TOP, true);
  }
  // the wings step down towards the open south side
  for (const s of [-1, 1]) {
    const arc = (a, b) => (s > 0 ? [a, b] : [-b, -a]);
    sector(STONE, SAND, 12.7, BASE, FY + 1.5, ...arc(60, 77), 5.6);
    sector(TRIM, SAND - 0.08, SAND + 0.16, FY + 1.36, FY + 1.52, ...arc(60, 77), 5.6);
    sector(RED, SAND - 0.04, SAND + 0.02, FY + 0.95, FY + 1.18, ...arc(60, 77), 5.6);
    sector(STONE2, 12.7, 13.9, BASE, FY + 2.3, ...arc(64, 77), 6.5);
    sector(STONE3, 13.9, OUTER, BASE, FY + 2.9, ...arc(64, 77), 6.5);
    sector(STONE3, 12.7, OUTER, BASE, FY + 1.5, ...arc(60, 64), 4);
    outerFace(...arc(64, 77), FY + 2.9, false);
    at(stone, box(0.8, FY + 2.1 - BASE, 0.8), TRIM, s * 63, SAND + 0.4, (FY + 2.1 + BASE) / 2);     // end post with a fire bowl
    at(metal, cyl(0.42, 0.18, 0.34, 8), BRONZE, s * 63, SAND + 0.4, FY + 2.27);
    flameAt(s * 63, SAND + 0.4, FY + 2.75, 1.8);
    at(stone, box(0.6, FY + 0.9 - BASE, 0.6), TRIM, s * 61.2, OUTER - 0.2, (FY + 0.9 + BASE) / 2);
    urn(s * 61.2, OUTER - 0.2, FY + 0.9, 1.4);
  }

  // ------------------------------------------------------------------ the open south side
  sector(STONE, SAND, 11.55, BASE, FY + 0.55, -60, 60);
  sector(TRIM, SAND - 0.08, 11.65, FY + 0.55, FY + 0.7, -60, 60);
  sector(RED, SAND - 0.04, SAND + 0.02, FY + 0.12, FY + 0.34, -60, 60);
  sector(STONE2, 11.55, 14.5, BASE, KERB, -60, 60);                                   // the step the onlookers stand on
  sector(TRIM, 14.5, 14.8, BASE, KERB + 0.12, -60, 60);
  for (let i = -5; i <= 5; i++) {
    const a = i * 10.8;
    at(stone, box(0.5, FY + 0.72 - BASE, 0.3), TRIM, a, 11.6, (FY + 0.72 + BASE) / 2);
    if (i % 2) urn(a, 11.3, FY + 0.7, 0.85);
  }

  // ------------------------------------------------------------------ gates (east and west)
  for (const s of [-1, 1]) {
    // u runs outwards from the centre, v across the doorway
    const slab = (color, u0, u1, v0, v1, y0, y1) => add(stone, box(u1 - u0, y1 - y0, v1 - v0), color, s * (u0 + u1) / 2, (y0 + y1) / 2, (v0 + v1) / 2);
    const w = GATE_W / 2, team = s < 0 ? RED : BLUE;
    for (const v of [-1, 1]) {
      const v0 = Math.min(v * w, v * (w + 1.1)), v1 = Math.max(v * w, v * (w + 1.1));
      slab(STONE, 10.85, OUTER, v0, v1, BASE, FY + 5.0);
      slab(TRIM, 10.75, OUTER + 0.1, v0 - 0.07, v1 + 0.07, FY + 3.45, FY + 3.7);
      slab(TRIM, 10.7, OUTER + 0.15, v0 - 0.1, v1 + 0.1, FY + 5.0, FY + 5.25);
      add(stone, cyl(0.2, 0.24, 3.4, 8), CREAM, s * 10.85, FY + 1.7, v * (w + 0.55));
      torch(s * 90 - s * v * 11.4, 10.5, FY + 2.55, 1.25);
      for (const u of [10.95, 11.9, 14.7, 15.7]) slab(TRIM, u - 0.25, u + 0.25, v0 + 0.3, v1 - 0.3, FY + 5.25, FY + 5.65);
      add(stone, new THREE.ConeGeometry(0.3, 0.7, 6), GOLD, s * 11.2, FY + 7.35, v * (w - 0.1));
    }
    slab(STONE2, 10.9, OUTER, -w, w, FY + GATE_H, FY + 5.0);                        // lintel
    slab(STONE, 10.75, 11.9, -w - 0.1, w + 0.1, FY + 5.0, FY + 6.75);                // the winch house the portcullis slides into
    slab(TRIM, 10.65, 12.0, -w - 0.25, w + 0.25, FY + 6.75, FY + 7.0);
    add(stone, archRing(w * 0.7, 0.13), GOLD, s * 10.83, FY + 3.85, 0, s * PI / 2, 0, 0, 1, 0.75, 1);
    banner(team, s * 90, 10.66, FY + 6.25, 2.0, 1.9);
    slab(STONE3, 10.9, 13.6, -w, w, BASE, FY - 0.01);                               // tunnel floor
    slab(DARK, 13.6, OUTER, -w, w, BASE, FY + GATE_H);                              // the dark inside
    // outside: a great door at the top of a flight of steps
    const out = s * 90, edge = ground(s * 16.8, 0);
    at(stone, archShape(2.6, 1.9), DARK, out, OUTER + 0.03, FY);
    at(stone, archShape(2.2, 1.8), WOOD, out, OUTER + 0.06, FY);
    at(stone, box(0.08, 2.9, 0.04), DARK, out, OUTER + 0.08, FY + 1.45);
    for (const dy of [0.5, 1.5]) at(metal, box(2.2, 0.12, 0.04), IRON, out, OUTER + 0.09, FY + dy);
    at(stone, archRing(1.42, 0.17), TRIM, out, OUTER + 0.1, FY + 1.9);
    banner(team, s * 90, OUTER + 0.16, FY + 5.0, 1.5, 1.5, false);
    const rise = Math.max(0.2, FY - edge);
    for (let k = 0; k < 4; k++) slab(k % 2 ? STONE : TRIM, OUTER, OUTER + 0.35 * (4 - k), -1.9 + k * 0.08, 1.9 - k * 0.08, BASE, FY - rise + (rise * (k + 1)) / 4 - 0.01);
    for (const v of [-2.25, 2.25]) {
      slab(TRIM, 16.35, 16.95, v - 0.3, v + 0.3, BASE, edge + 1.0);
      add(metal, cyl(0.34, 0.14, 0.3, 8), BRONZE, s * 16.65, edge + 1.15, v);
      flames.push([s * 16.65, edge + 1.55, v, 1.5]);
    }
    // the portcullis (both gates share one mesh, so they rise together)
    const bar = (geo, color, y, v, u = 11.3) => add(iron, geo, color, s * u, y, v);
    for (let i = 0; i <= 6; i++) {
      const v = -w + 0.1 + (i * (GATE_W - 0.2)) / 6;
      bar(box(0.11, GATE_H - 0.2, 0.11), IRON, FY + 0.2 + (GATE_H - 0.2) / 2, v);
      bar(new THREE.ConeGeometry(0.1, 0.24, 5).rotateX(PI), GOLD, FY + 0.13, v);
    }
    for (let k = 0; k < 4; k++) bar(box(0.13, 0.11, GATE_W), IRON, FY + 0.5 + k * 0.98, 0);
  }

  // ------------------------------------------------------------------ the gong niche (north)
  sector(STONE2, SAND, 13.3, BASE, FY + 0.5, 162, 198);
  sector(TRIM, SAND - 0.08, SAND + 0.2, FY + 0.36, FY + 0.52, 162, 198);
  sector(STONE3, 13.3, OUTER, BASE, FY + 4.6, 162, 198);
  sector(TRIM, 13.1, OUTER + 0.3, FY + 4.6, FY + 4.9, 162, 198);
  sector(RED, 13.27, 13.31, FY + 0.5, FY + 4.4, 171, 189, 4.5);                        // drape behind the gong
  outerFace(162, 198, FY + 4.6, true);
  const GZ = -11.9, PIVOT = FY + 4.75;
  for (const sx of [-1, 1]) {
    add(stone, box(0.55, 0.3, 0.7), TRIM, sx * 1.95, FY + 0.65, GZ);
    add(stone, cyl(0.17, 0.2, 4.6, 8), WOOD, sx * 1.95, FY + 2.8, GZ);
    add(metal, new THREE.SphereGeometry(0.24, 8, 6), GOLD, sx * 1.95, FY + 5.2, GZ);
    add(metal, cyl(0.022, 0.022, 0.8, 4), GOLD, sx * 0.85, PIVOT - 0.35, GZ, 0, 0, sx * 0.3);
    // a gladiator statue standing guard on each side
    const x = sx * 3.0, z = -11.35;
    add(stone, box(0.9, 1.1, 0.9), TRIM, x, FY + 1.05, z);
    for (const l of [-0.16, 0.16]) add(metal, cyl(0.11, 0.09, 0.8, 6), BRONZE, x + l, FY + 2.0, z);
    add(metal, cyl(0.36, 0.22, 0.85, 8), BRONZE, x, FY + 2.8, z);
    add(metal, new THREE.SphereGeometry(0.25, 8, 6), BRONZE, x, FY + 3.5, z);
    add(metal, box(0.09, 0.22, 0.56), GOLD, x, FY + 3.77, z);
    add(metal, cyl(0.035, 0.035, 2.9, 5), BRONZE, x + sx * 0.46, FY + 3.0, z + 0.1);
    add(metal, new THREE.ConeGeometry(0.12, 0.38, 5), GOLD, x + sx * 0.46, FY + 4.62, z + 0.1);
    add(metal, cyl(0.45, 0.45, 0.09, 10), GOLD, x - sx * 0.42, FY + 2.6, z + 0.3, 0, PI / 2);
    torch(180 - sx * 13.5, SAND + 0.25, FY + 1.14, 1.2);
    banner(sx < 0 ? BLUE : RED, 180 - sx * 10.5, 13.2, FY + 4.3, 0.85, 2.7);
  }
  add(stone, box(4.7, 0.32, 0.34), WOOD, 0, PIVOT + 0.14, GZ);
  add(stone, box(5.1, 0.14, 0.5), RED, 0, PIVOT + 0.36, GZ);

  // ------------------------------------------------------------------ the corners: stool, table and parasol
  const corners = { modi: [-9.4, -2.3], rahul: [9.4, -2.3] };
  const advisorSpots = { amit: [-9.5, -4.1], sonia: [9.5, -4.1] };
  for (const [s, team] of [[-1, RED], [1, BLUE]]) {
    const sx = s * 9.4, sz = -2.3;                                                     // stool
    add(stone, cyl(0.42, 0.42, 0.14, 10), team, sx, FY + 0.72, sz);
    for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU; add(stone, cyl(0.05, 0.06, 0.68, 5), WOOD, sx + Math.cos(a) * 0.24, FY + 0.33, sz + Math.sin(a) * 0.24, 0, Math.sin(a) * 0.12, -Math.cos(a) * 0.12); }
    const tx = s * 8.55, tz = -6.0;                                                    // table with a jug and cups
    add(stone, cyl(0.55, 0.55, 0.1, 10), WOOD, tx, FY + 1.0, tz);
    add(stone, cyl(0.09, 0.2, 1.0, 6), WOOD, tx, FY + 0.5, tz);
    add(stone, new THREE.LatheGeometry(urnShape, 8), CREAM, tx - 0.18, FY + 1.05, tz, 0, 0, 0, 0.8, 0.95, 0.8);
    for (const d of [0.14, 0.34]) add(metal, cyl(0.08, 0.06, 0.16, 6), GOLD, tx + d, FY + 1.13, tz + d * 0.6 - 0.2);
    add(stone, cyl(0.06, 0.06, 3.9, 6), WOOD, tx, FY + 1.95, tz - 0.1);                // parasol
    for (let k = 0; k < 10; k++) add(stone, new THREE.ConeGeometry(1.55, 0.62, 2, 1, true, (k / 10) * TAU, TAU / 10), k % 2 ? CREAM : team, tx, FY + 4.1, tz - 0.1);
    add(metal, new THREE.SphereGeometry(0.12, 6, 5), GOLD, tx, FY + 4.48, tz - 0.1);
  }

  // ------------------------------------------------------------------ materials and meshes
  function toyMaterial(o) {                                                    // vertex colours that also glow a little at night
    const m = own(new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, side: THREE.DoubleSide }, o)));
    m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n\ttotalEmissiveRadiance += vColor.rgb * 0.13;"); };
    return m;
  }
  function merged(list, material, name) {
    const geo = own(mergeGeometries(list, false));
    for (const g of list) g.dispose();
    const m = new THREE.Mesh(geo, material); m.name = name; m.castShadow = m.receiveShadow = true; group.add(m);
    return m;
  }
  const matStone = toyMaterial({ roughness: 0.9, flatShading: true }), matMetal = toyMaterial({ roughness: 0.38, metalness: 0.55, flatShading: true });
  merged(stone, matStone, "stadium-stone");
  merged(metal, matMetal, "stadium-metal");
  const portcullis = merged(iron, matMetal, "stadium-portcullis");

  // the sand
  const canvas = document.createElement("canvas"); canvas.width = canvas.height = 1024;
  paintSand(canvas.getContext("2d"), rnd);
  const tex = own(new THREE.CanvasTexture(canvas)); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const sand = new THREE.Mesh(own(new THREE.CircleGeometry(SAND, 72).rotateX(-PI / 2)), own(new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.16, roughness: 1 })));
  sand.name = "stadium-sand"; sand.position.y = FY; sand.receiveShadow = true; group.add(sand);

  // the gong: a disc whose rings can ripple, hung from its pivot so it can swing
  const gongPivot = new THREE.Group(); gongPivot.position.set(0, PIVOT, GZ); group.add(gongPivot);
  const GR = 1.45, gongGeo = own(gongGeometry(GR));
  const gong = new THREE.Mesh(gongGeo, own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.65, emissive: 0x6a4208, emissiveIntensity: 0.55, side: THREE.DoubleSide })));
  gong.name = "stadium-gong"; gong.position.y = -1.95; gong.castShadow = true; gongPivot.add(gong);
  const gongRest = gongGeo.attributes.position.array.slice();
  const waveMat = own(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.5, 0.5), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  const wave = new THREE.Mesh(own(new THREE.RingGeometry(0.93, 1, 40)), waveMat);
  wave.name = "stadium-wave"; wave.position.set(0, PIVOT - 1.95, GZ + 0.45); wave.visible = false; group.add(wave);

  // flames: an outer and an inner tongue per fire
  const flameMat = own(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
  const fire = new THREE.InstancedMesh(own(new THREE.OctahedronGeometry(0.16, 0)), flameMat, flames.length * 2);
  fire.name = "stadium-flames"; fire.frustumCulled = false; group.add(fire);
  const outerCol = new THREE.Color(2.0, 0.62, 0.08), innerCol = new THREE.Color(2.2, 1.6, 0.45);
  for (let i = 0; i < flames.length * 2; i++) fire.setColorAt(i, i % 2 ? innerCol : outerCol);
  function flicker(t) {
    for (let i = 0; i < flames.length; i++) {
      const [x, y, z, k] = flames[i], a = Math.sin(t * 11.3 + i * 2.1), b = Math.sin(t * 23.7 + i * 5.3), h = 1.9 + 0.35 * a + 0.22 * b;
      Q.setFromEuler(E.set(b * 0.08, t * 2 + i, a * 0.1, "XYZ"));
      fire.setMatrixAt(i * 2, M.compose(P.set(x + a * 0.015 * k, y + (h - 2) * 0.09 * k, z), Q, S.set(k, h * k, k)));
      fire.setMatrixAt(i * 2 + 1, M.compose(P.set(x, y - 0.08 * k, z), Q, S.set(0.55 * k, h * 0.6 * k, 0.55 * k)));
    }
    fire.instanceMatrix.needsUpdate = true;
  }
  flicker(0);

  // three lights, made once; only their strength ever changes
  const lights = [[0xfff0d8, 0, 9, 4, 64], [0xff9a3c, -9, 5.5, -7, 30], [0xff9a3c, 9, 5.5, -7, 30]].map(([color, x, y, z, power]) => {
    const l = new THREE.PointLight(color, 0, 34, 1.4); l.position.set(x, FY + y, z); l.userData.power = power; group.add(l); return l;
  });

  // ------------------------------------------------------------------ seats
  const spots = [];
  const seat = (a, r, y) => { const x = C.x + Math.sin(a * D) * r, z = C.z + Math.cos(a * D) * r; spots.push({ x, y, z, yaw: Math.atan2(x - C.x, z - C.z) }); };
  for (const [a0, a1] of ARCS) for (const t of TIERS) {
    const n = Math.floor(((a1 - a0) * D * t.seat) / 1.2);
    for (let i = 0; i < n; i++) seat(a0 + ((i + 0.5) / n) * (a1 - a0), t.seat, t.y);
  }
  for (const s of [-1, 1]) { for (const a of [69, 73.5]) seat(s * a, 12.05, FY + 1.5); seat(s * 72, 13.3, FY + 2.3); }
  for (const a of [-52, -40, -27, -13, 14, 29, 43, 54]) seat(a, 13.1, KERB);
  const seats = spread(spots);

  // ------------------------------------------------------------------ physics, animation, disposal
  let collider = null;
  try {
    const half = (FY + 3 - BASE) / 2;
    collider = ctx.physics.addStatic(ctx.RAPIER.ColliderDesc.cylinder(half, BLOCK).setTranslation(C.x, BASE + half, C.z), "world");
  } catch (e) { console.warn("[stadium] no collider", e); }

  let gongT = 99, gates = 0, time = 0, disposed = false;
  function openGates(u) { gates = Math.min(1, Math.max(0, +u || 0)); portcullis.position.y = gates * GATE_RISE; }
  function strikeGong() { gongT = 0; }
  function ripple(dt) {
    if (gongT > 8) return;
    gongT += dt;
    const fade = gongT > 4 ? 0 : Math.exp(-1.35 * gongT), pos = gongGeo.attributes.position;
    gongPivot.rotation.x = 0.22 * fade * Math.sin(gongT * 6.2);
    for (let i = 0; i < pos.count; i++) {
      const d = Math.hypot(gongRest[i * 3], gongRest[i * 3 + 1]) / GR;
      pos.array[i * 3 + 2] = gongRest[i * 3 + 2] + 0.13 * fade * Math.sin(d * 14 - gongT * 24) * Math.sin(Math.min(1, d) * PI);
    }
    pos.needsUpdate = true; gongGeo.computeVertexNormals();
    wave.visible = gongT < 1.4;
    if (wave.visible) { const u = gongT / 1.4; wave.scale.setScalar(1.2 + u * 3.2); waveMat.opacity = 0.7 * (1 - u) * (1 - u); }
    if (fade === 0) gongT = 99;
  }
  function update(dt, t, { near = true, view = false } = {}) {
    time = Number.isFinite(t) ? t : time + dt;
    ripple(Math.min(dt || 0, 0.05));
    const level = !near ? 0 : view ? 1 : 0.45;
    for (let i = 0; i < lights.length; i++) lights[i].intensity = lights[i].userData.power * level * (i ? 1 + 0.13 * Math.sin(time * 13 + i * 3) + 0.08 * Math.sin(time * 29 + i) : 1);
    if (near) flicker(time);
  }
  function dispose() {
    if (disposed) return; disposed = true;
    ctx.scene.remove(group);
    for (const x of owned) x.dispose();
    fire.dispose();
    if (collider) { try { ctx.physics.untag?.(collider); ctx.physics.world.removeCollider(collider, false); } catch (e) { /* world already freed */ } }
  }

  return {
    group, floorY: FY, radius: ROAM, seats, corners, advisorSpots,
    gates: { modi: [-12.1, 0], rahul: [12.1, 0] },
    openGates, strikeGong, update, dispose,
  };
}

// Reorder so that any prefix is spread around the arena: always take the seat farthest from those already taken.
function spread(list) {
  const out = [], left = list.slice(), best = left.map(() => Infinity);
  let next = 0;
  while (left.length) {
    const s = left.splice(next, 1)[0]; best.splice(next, 1); out.push(s);
    let far = -1;
    for (let i = 0; i < left.length; i++) {
      const p = left[i], d = (p.x - s.x) ** 2 + (p.z - s.z) ** 2;
      if (d < best[i]) best[i] = d;
      if (best[i] > far) { far = best[i]; next = i; }
    }
  }
  return out;
}

// A gong face in the x/y plane: concentric rings (so it can ripple), a domed boss and a thick rim.
function gongGeometry(R) {
  // [radius fraction, bulge, colour]
  const profile = [[0, 0.3, 0xffe08a], [0.1, 0.28, 0xffe08a], [0.2, 0.19, 0xf2c14e], [0.25, 0.04, 0x8a5a14], [0.34, 0.02, 0xd99a28], [0.45, 0.02, 0xd99a28], [0.55, 0.02, 0xb57a1c], [0.66, 0.02, 0xd99a28], [0.77, 0.02, 0xd99a28], [0.88, 0.02, 0x9a6616], [0.93, 0.14, 0xf2c14e], [1, 0.12, 0xf2c14e], [1.02, -0.1, 0x8a5a14]];
  const N = 36, pos = [], col = [], idx = [], c = new THREE.Color();
  for (const [f, z, color] of profile) {
    c.set(color);
    for (let i = 0; i <= N; i++) { const a = (i / N) * TAU; pos.push(Math.cos(a) * f * R, Math.sin(a) * f * R, z); col.push(c.r, c.g, c.b); }
  }
  for (let k = 0; k < profile.length - 1; k++) for (let i = 0; i < N; i++) {
    const a = k * (N + 1) + i, b = a + N + 1;
    idx.push(a, b, b + 1, a, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// Raked sand with scuffs and a plain ring emblem. 1024 px spans the whole floor.
function paintSand(g, rnd) {
  const mid = 512, px = 1024 / (SAND * 2);
  const circle = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); };
  g.fillStyle = "#cfa567"; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 260; i++) {                                              // uneven patches
    g.fillStyle = rnd() < 0.5 ? "rgba(146,104,58,0.08)" : "rgba(240,208,146,0.1)";
    circle(rnd() * 1024, rnd() * 1024, 14 + rnd() * 70); g.fill();
  }
  for (let r = 2.6; r < SAND; r += 0.34) {                                     // rake lines
    g.lineWidth = 3; g.strokeStyle = "rgba(120,82,42,0.2)"; circle(mid, mid, r * px); g.stroke();
    g.strokeStyle = "rgba(255,229,172,0.22)"; circle(mid, mid, r * px + 4); g.stroke();
  }
  for (let i = 0; i < 5200; i++) {                                             // grit
    g.fillStyle = ["rgba(104,70,36,0.5)", "rgba(255,236,190,0.55)", "rgba(150,108,62,0.45)"][i % 3];
    const s = 1.5 + rnd() * 2.5; g.fillRect(rnd() * 1024, rnd() * 1024, s, s);
  }
  g.lineCap = "round";
  for (let i = 0; i < 110; i++) {                                              // scuffs, skids and footprints
    const a = rnd() * TAU, r = Math.sqrt(rnd()) * 9.6 * px, x = mid + Math.cos(a) * r, y = mid + Math.sin(a) * r, t = rnd() * TAU;
    g.strokeStyle = "rgba(112,74,38,0.26)"; g.lineWidth = 3 + rnd() * 11;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(t) * 24, y + Math.sin(t) * 24, x + Math.cos(t + 0.7) * 46, y + Math.sin(t + 0.7) * 46); g.stroke();
  }
  // emblem: two rings, an eight point star and a ring of dots
  g.strokeStyle = "rgba(128,38,26,0.72)"; g.lineWidth = 13; circle(mid, mid, 2.45 * px); g.stroke();
  g.lineWidth = 5; circle(mid, mid, 2.1 * px); g.stroke();
  g.fillStyle = "rgba(128,38,26,0.62)"; g.beginPath();
  for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU - PI / 2, r = (i % 2 ? 0.55 : i % 4 ? 1.15 : 1.8) * px; g.lineTo(mid + Math.cos(a) * r, mid + Math.sin(a) * r); }
  g.closePath(); g.fill();
  g.fillStyle = "rgba(216,164,58,0.9)"; circle(mid, mid, 0.34 * px); g.fill();
  for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; circle(mid + Math.cos(a) * 2.28 * px, mid + Math.sin(a) * 2.28 * px, 5); g.fill(); }
  g.strokeStyle = "rgba(246,230,190,0.6)"; g.lineWidth = 10; circle(mid, mid, ROAM * px); g.stroke();      // the fighting circle
  const edge = g.createRadialGradient(mid, mid, 7.5 * px, mid, mid, SAND * px);
  edge.addColorStop(0, "rgba(80,48,24,0)"); edge.addColorStop(1, "rgba(80,48,24,0.42)");
  g.fillStyle = edge; g.fillRect(0, 0, 1024, 1024);
}

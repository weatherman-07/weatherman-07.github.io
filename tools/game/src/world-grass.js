// The grass carpet: clumps of fine curved blades on a grid that wraps around the view (two rings of detail, 1-2 draw calls).
// Where it grows comes from one "grass map" texture: the terrain's own grass weight, thinned and shortened around paths,
// walls, props, doorways and story spots (read from the colliders once everything has been built). Blades bend in the wind
// and away from the walker / rickshaw.
import * as THREE from "three";
import { mulberry32, sstep, clamp, TAU } from "./world-util.js";
import { GRID, WL, BOUNDS, ZONES } from "./world-layout.js";
import { PLACES, TAIL } from "./story-places.js";
import { getWind, WIND_PARS } from "./world-wind.js";

const CELL = 0.625, HALF = GRID.half, M = Math.round(HALF * 2 / CELL) + 1;

// ---------------------------------------------------------------------------------------------------------------- grass map
function createMap(env) {
  const { data, noise, H } = env;
  const { n1, N, cell, half, pave, mud, dip, roadD, roadW } = data;
  // the terrain shader's grass weight per grid vertex (same formula as buildTerrainGeometry), so blades grow where the ground is green
  const gw = new Float32Array(n1 * n1), hv = (i, j) => { const k = clamp(i, 0, N) * n1 + clamp(j, 0, N); return data.H[k] - dip[k]; };
  for (let i = 0; i < n1; i++) for (let j = 0; j < n1; j++) {
    const k = i * n1 + j, x = -half + j * cell, z = -half + i * cell, h = data.H[k];
    const slope = Math.hypot(hv(i, j + 1) - hv(i, j - 1), hv(i + 1, j) - hv(i - 1, j)) / (2 * cell);
    const rock = sstep(0.55, 0.95, slope), nearWater = sstep(1.5, 0.15, h - WL), roadMask = roadD[k] > 1e8 ? 0 : 1 - sstep(roadW[k] / 2 - 0.4, roadW[k] / 2 + 1.5, roadD[k]);
    const lush = sstep(-0.35, 0.45, noise.fbm(x * 0.028 + 3, z * 0.028 - 9, 3));
    gw[k] = (1 - rock) * (0.5 + 0.5 * lush) * (1 - roadMask * 0.9) * (1 - pave[k]) * (1 - nearWater * 0.85) * (1 - mud[k] * 0.9);
  }
  const bil = (a, x, z) => {
    const fx = clamp((x + half) / cell, 0, N - 1e-4), fz = clamp((z + half) / cell, 0, N - 1e-4), j = Math.floor(fx), i = Math.floor(fz), tx = fx - j, tz = fz - i, k = i * n1 + j;
    return a[k] + (a[k + 1] - a[k]) * tx + (a[k + n1] - a[k]) * tz + (a[k] - a[k + 1] - a[k + n1] + a[k + n1 + 1]) * tx * tz;
  };
  const base = new Float32Array(M * M), clear = new Float32Array(M * M).fill(1), hgt = new Float32Array(M * M), lush = new Float32Array(M * M);
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    const x = -HALF + i * CELL, z = -HALF + j * CELL, o = j * M + i;
    const h = H(x, z); hgt[o] = h - bil(dip, x, z);
    base[o] = sstep(0.3, 0.55, bil(gw, x, z)) * sstep(0.6, 1.0, h - WL) * (1 - sstep(BOUNDS * 0.97, BOUNDS * 1.05, Math.hypot(x, z)));
    lush[o] = clamp(0.5 + 0.9 * noise.fbm(x * 0.06 - 11, z * 0.06 + 5, 3), 0, 1);
  }
  // every stamp lowers `clear` towards `floor` inside r0 and eases back to 1 by r1 (distance to the shape, metres)
  const region = (x0, z0, x1, z1, fn) => {
    const i0 = Math.max(0, Math.ceil((x0 + HALF) / CELL)), i1 = Math.min(M - 1, Math.floor((x1 + HALF) / CELL)), j0 = Math.max(0, Math.ceil((z0 + HALF) / CELL)), j1 = Math.min(M - 1, Math.floor((z1 + HALF) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn(-HALF + i * CELL, -HALF + j * CELL, j * M + i);
  };
  const lower = (o, d, r0, r1, floor) => { const f = floor + (1 - floor) * sstep(r0, r1, d); if (f < clear[o]) clear[o] = f; };
  const circle = (cx, cz, r0, r1, floor = 0) => region(cx - r1, cz - r1, cx + r1, cz + r1, (x, z, o) => lower(o, Math.hypot(x - cx, z - cz), r0, r1, floor));
  const segment = (ax, az, bx, bz, r0, r1, floor = 0) => {
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
    region(Math.min(ax, bx) - r1, Math.min(az, bz) - r1, Math.max(ax, bx) + r1, Math.max(az, bz) + r1, (x, z, o) => { const t = clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1); lower(o, Math.hypot(x - ax - dx * t, z - az - dz * t), r0, r1, floor); });
  };
  // roads: nothing on them, a thin short verge beside them
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    const x = -HALF + i * CELL, z = -HALF + j * CELL, k = Math.round((z + half) / cell) * n1 + Math.round((x + half) / cell);
    if (roadD[k] < 1e8) lower(j * M + i, roadD[k] - roadW[k] / 2, 0.3, 3.2, 0);
  }
  for (const q of ZONES) circle(q.x, q.z, Math.max(1, q.radius - 2.5), q.radius + 2, 0.12);
  for (const p of Object.values(PLACES)) circle(p.x, p.z, 1.4, 4, 0);
  for (let i = 0; i + 1 < TAIL.length; i++) segment(TAIL[i].x, TAIL[i].z, TAIL[i + 1].x, TAIL[i + 1].z, 0.6, 2.2, 0.15);

  const tex = new Uint16Array(M * M * 4), half16 = THREE.DataUtils.toHalfFloat;
  const texture = new THREE.DataTexture(tex, M, M, THREE.RGBAFormat, THREE.HalfFloatType);
  texture.magFilter = texture.minFilter = THREE.LinearFilter; texture.generateMipmaps = false;
  const encode = () => {
    for (let o = 0; o < M * M; o++) {
      const c = clear[o];
      tex[o * 4] = half16(hgt[o]); tex[o * 4 + 1] = half16(base[o] * c * (0.82 + 0.18 * lush[o])); tex[o * 4 + 2] = half16(lush[o]); tex[o * 4 + 3] = half16((0.4 + 0.6 * c) * (0.72 + 0.55 * lush[o]));
    }
    texture.needsUpdate = true;
  };

  // once everything is built: walk paths, every solid standing on the ground, interaction sites
  const finalize = () => {
    const { ctx } = env, RP = ctx.RAPIER;
    for (const q of env.keepOut) circle(q.x, q.z, q.r * 0.5, q.r + 0.8, 0.35);
    for (const p of (ctx.world && ctx.world.walkPaths) || []) { const r = Math.max(0.6, p.width / 2 - 0.5); for (let i = 0; i + 1 < p.points.length; i++) { const a = p.points[i], b = p.points[i + 1]; segment(a.x, a.z, b.x, b.z, r, r + 2.2, 0.08); } }
    const kit = ctx.interactions && ctx.interactions.kit;
    if (kit) for (const c of kit.occ) circle(c.x, c.z, c.r * 0.6, c.r + 1, 0.2);
    const solid = (col) => {
      if (col.isSensor()) return; const body = col.parent(); if (body && !body.isFixed()) return;
      const ty = col.shapeType(), S = RP.ShapeType; let hx, hy, hz, round = false, cx, cy, cz;
      const t = col.translation(); cx = t.x; cy = t.y; cz = t.z;
      if (ty === S.Cuboid) { const e = col.halfExtents(); hx = e.x; hy = e.y; hz = e.z; }
      else if (ty === S.Cylinder || ty === S.Cone) { hx = hz = col.radius(); hy = col.halfHeight(); round = true; }
      else if (ty === S.Ball) { hx = hy = hz = col.radius(); round = true; }
      else if (ty === S.Capsule) { hx = hz = col.radius(); hy = col.halfHeight() + col.radius(); round = true; }
      else return;                                                                  // heightfield, hulls (bridge deck, above the water)
      if (hx > 40 || hz > 40) return;
      const q = col.rotation(), x = q.x, y = q.y, z = q.z, w = q.w;
      const m00 = 1 - 2 * (y * y + z * z), m01 = 2 * (x * y - w * z), m02 = 2 * (x * z + w * y), m10 = 2 * (x * y + w * z), m11 = 1 - 2 * (x * x + z * z), m12 = 2 * (y * z - w * x), m20 = 2 * (x * z - w * y), m22 = 1 - 2 * (x * x + y * y);
      let ca = 1, sa = 0;
      const ey = Math.abs(m10) * hx + Math.abs(m11) * hy + Math.abs(m12) * hz;
      if (Math.abs(m11) > 0.9) { const l = Math.hypot(m00, m20) || 1; ca = m00 / l; sa = m20 / l; }                           // upright: oriented footprint
      else { const ex = Math.abs(m00) * hx + Math.abs(m01) * hy + Math.abs(m02) * hz, ez = Math.abs(m20) * hx + Math.abs(2 * (y * z + w * x)) * hy + Math.abs(m22) * hz; hx = ex; hz = ez; round = false; }
      const top = cy + ey, bot = cy - ey, reach = Math.hypot(hx, hz) + 2.2;
      region(cx - reach, cz - reach, cx + reach, cz + reach, (px, pz, o) => {
        if (top < hgt[o] + 0.06 || bot > hgt[o] + 0.9) return;
        const dx = px - cx, dz = pz - cz, lx = ca * dx + sa * dz, lz = -sa * dx + ca * dz;
        const d = round ? Math.hypot(lx, lz) - hx : Math.hypot(Math.max(0, Math.abs(lx) - hx), Math.max(0, Math.abs(lz) - hz)) + Math.min(0, Math.max(Math.abs(lx) - hx, Math.abs(lz) - hz));
        lower(o, d, 0.05, 1.9, 0);
      });
    };
    try { ctx.physics.world.forEachCollider(solid); } catch (e) { console.warn("[grass] colliders", e); }
    encode();
  };
  const clearAt = (x, z) => clear[clamp(Math.round((z + HALF) / CELL), 0, M - 1) * M + clamp(Math.round((x + HALF) / CELL), 0, M - 1)];
  encode();
  return { texture, finalize, clearAt };
}

// ---------------------------------------------------------------------------------------------------------------- geometry
// one clump: position = (root x, t along the blade, root z), aBlade = (side, lean yaw, height, curl)
function clumpGeo(blades, levels, radius, T, seed) {
  const rnd = mulberry32(seed), pos = [], bl = [], idx = [];
  for (let b = 0; b < blades; b++) {
    const a = rnd() * TAU, r = Math.sqrt(rnd()) * radius, x = Math.cos(a) * r, z = Math.sin(a) * r, yaw = a + (rnd() - 0.5) * 2.2, h = 0.65 + rnd() * 0.7, curl = 0.2 + rnd() * 0.75, v0 = pos.length / 3;
    for (let l = 0; l < levels.length; l++) for (const s of l === levels.length - 1 ? [0] : [-1, 1]) { pos.push(x, levels[l], z); bl.push(s, yaw, h, curl); }
    for (let l = 0; l < levels.length - 2; l++) { const i = v0 + l * 2; idx.push(i, i + 1, i + 3, i, i + 3, i + 2); }
    const i = v0 + (levels.length - 2) * 2; idx.push(i, i + 1, i + 2);
  }
  const g = new THREE.InstancedBufferGeometry(), side = Math.round(T.size / T.step), off = new Float32Array(side * side * 4), step = T.size / side;
  for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) { const o = (j * side + i) * 4; off[o] = (i + 0.1 + rnd() * 0.8) * step; off[o + 1] = (j + 0.1 + rnd() * 0.8) * step; off[o + 2] = rnd(); off[o + 3] = rnd(); }
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3));
  g.setAttribute("aBlade", new THREE.Float32BufferAttribute(bl, 4)); g.setAttribute("aOff", new THREE.InstancedBufferAttribute(off, 4)); g.setIndex(idx);
  g.instanceCount = side * side; return g;
}

const GRASS_V = /* glsl */`
attribute vec4 aBlade; attribute vec4 aOff;
uniform sampler2D uMap; uniform vec2 uCenterN, uCenterF; uniform vec3 uRing; uniform float uTileN, uTileF, uWidth, uHeight, uRingFar;
varying vec3 vGC; varying float vBack;
`;
// computes the whole blade in world space (the mesh sits at the origin); used in place of <beginnormal_vertex>
const GRASS_MAIN = (far) => /* glsl */`
vec2 centre_ = ${far ? "uCenterF" : "uCenterN"}; float tile_ = ${far ? "uTileF" : "uTileN"};
vec2 root_ = aOff.xy + floor((centre_ - aOff.xy) / tile_ + 0.5) * tile_;
vec4 map_ = texture2D(uMap, ((root_ + ${HALF.toFixed(1)}) / ${CELL} + 0.5) / ${M}.0);
float dc_ = distance(root_, cameraPosition.xz);
vec2 en_ = abs(root_ - uCenterN);
float near_ = (1.0 - smoothstep(uRing.x, uRing.y, dc_)) * (1.0 - smoothstep(uTileN * 0.5 - 4.0, uTileN * 0.5 - 0.5, max(en_.x, en_.y)));
${far ? `vec2 ef_ = abs(root_ - uCenterF);
float k_ = (1.0 - near_ * near_) * (1.0 - smoothstep(uRingFar - 16.0, uRingFar, dc_)) * (1.0 - smoothstep(uTileF * 0.5 - 8.0, uTileF * 0.5 - 1.0, max(ef_.x, ef_.y)));`
    : "float k_ = near_;"}
k_ *= step(aOff.z, map_.g);
float t_ = position.y, side_ = aBlade.x, yaw_ = aBlade.y + aOff.w * 6.2832, curl_ = aBlade.w;
float cs_ = cos(aOff.w * 6.2832), sn_ = sin(aOff.w * 6.2832);
vec2 local_ = vec2(position.x * cs_ - position.z * sn_, position.x * sn_ + position.z * cs_);
vec2 dir_ = vec2(cos(yaw_), sin(yaw_)), perp_ = vec2(-dir_.y, dir_.x);
float h_ = uHeight * aBlade.z * map_.a * (0.8 + 0.45 * fract(aOff.w * 7.31)) * (0.3 + 0.7 * k_);
float t2_ = t_ * t_;
vec2 xz_ = root_ + local_ + dir_ * curl_ * t2_ * h_ + perp_ * side_ * uWidth * (1.0 - t2_ * 0.75) * step(0.02, k_);
float y_ = map_.r - 0.02 + h_ * t_ * (1.0 - curl_ * curl_ * 0.32 * t_);
vec2 lean_ = windLean(root_ + local_, aOff.w * 40.0 + position.x * 9.0);
xz_ += lean_ * t2_ * h_ * 1.0; y_ -= dot(lean_, lean_) * t2_ * h_ * 0.34;
vec3 wp_ = plantBend(vec3(xz_.x, y_, xz_.y), root_, t_ * h_);
if (k_ < 0.02) wp_ = vec3(root_.x, -60.0, root_.y);
// colour: dark at the root, fresh at the tip, patches of lusher and drier ground
float lush_ = map_.b, hue_ = fract(aOff.w * 13.7 + aOff.z * 5.1);
vec3 tip_ = mix(vec3(0.18, 0.23, 0.065), vec3(0.09, 0.21, 0.045), smoothstep(0.2, 0.8, lush_));
tip_ = mix(tip_, vec3(0.3, 0.31, 0.09), smoothstep(0.86, 0.99, hue_));
vGC = mix(vec3(0.028, 0.07, 0.016), tip_ * (0.85 + 0.35 * fract(aBlade.y * 3.7 + hue_)), smoothstep(0.0, 1.0, t_));
vGC *= 1.0 + 0.22 * windGust(root_) * t_;
vec3 view_ = normalize(wp_ - cameraPosition);
vBack = pow(max(dot(view_, uSun), 0.0), 3.0) * t_;
// lit like the ground it grows from, with a little of the blade's own facing
vec3 objectNormal = normalize(vec3(dir_.x * 0.22 + perp_.x * side_ * 0.3, 1.0, dir_.y * 0.22 + perp_.y * side_ * 0.3));
`;

export function buildGrass(env) {
  const { ctx, sh, level, group } = env, wind = getWind(env), map = createMap(env);
  const cfg = level === "low" ? { near: { size: 30, step: 0.8 }, blades: 4, levels: [0, 0.55, 1], r: 0.36, ring: [10, 16], width: 0.022, far: null }
    : level === "medium" ? { near: { size: 34, step: 0.55 }, blades: 6, levels: [0, 0.42, 0.74, 1], r: 0.3, ring: [13, 19], width: 0.017, far: { size: 76, step: 1.3, blades: 4, r: 0.65, end: 40 } }
      : { near: { size: 44, step: 0.45 }, blades: 11, levels: [0, 0.55, 1], r: 0.29, ring: [18, 25], width: 0.017, far: { size: 100, step: 1.14, blades: 5, r: 0.6, end: 56 } };
  const centreN = new THREE.Vector2(), centreF = new THREE.Vector2(), disp = [];
  const aim = (renderer, scene, camera) => {
    const e = camera.matrixWorld.elements, ahead = cfg.near.size * 0.3, aheadF = cfg.far ? cfg.far.size * 0.32 : 0;
    centreN.set(e[12] - e[8] * ahead, e[14] - e[10] * ahead); centreF.set(e[12] - e[8] * aheadF, e[14] - e[10] * aheadF);
  };
  const add = (geo, far, width, height) => {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.86, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.85 });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, wind.U, { uMap: { value: map.texture }, uCenterN: { value: centreN }, uCenterF: { value: centreF }, uRing: { value: new THREE.Vector3(cfg.ring[0], cfg.ring[1], 0) },
        uTileN: { value: cfg.near.size }, uTileF: { value: cfg.far ? cfg.far.size : 1 }, uRingFar: { value: cfg.far ? cfg.far.end : 1 }, uWidth: { value: width }, uHeight: { value: height } });
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\n" + WIND_PARS + GRASS_V)
        .replace("#include <beginnormal_vertex>", GRASS_MAIN(far))
        .replace("#include <begin_vertex>", "vec3 transformed = wp_;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uDay; varying vec3 vGC; varying float vBack;")
        .replace("#include <color_fragment>", "diffuseColor.rgb = vGC;")
        .replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal = normalize(vNormal);")
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vGC * (vec3(1.5, 1.35, 0.6) * vBack * uDay + 0.05 * (1.0 - uDay));");
    };
    m.customProgramCacheKey = () => "wgrass" + (far ? "f" : "n");
    const mesh = new THREE.Mesh(geo, m); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.name = far ? "grass-far" : "grass-near"; mesh.onBeforeRender = aim; group.add(mesh);
    disp.push(() => { group.remove(mesh); geo.dispose(); m.dispose(); });
  };
  add(clumpGeo(cfg.blades, cfg.levels, cfg.r, cfg.near, 4101), false, cfg.width, 0.25);
  if (cfg.far) add(clumpGeo(cfg.far.blades, [0, 0.6, 1], cfg.far.r, cfg.far, 4102), true, cfg.width * 2.6, 0.27);

  let done = false; const hooks = [];
  env.updaters.push(() => { if (done || !ctx.interactions) return; done = true; map.finalize(); for (const f of hooks) f(map.clearAt); });
  env.disposers.push(() => { for (const f of disp) f(); map.texture.dispose(); });
  return { onMask: (f) => hooks.push(f) };
}

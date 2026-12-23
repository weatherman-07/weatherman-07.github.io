// Shared toolbox for the stage sets (arena-set-ring.js, arena-set-pit.js). A set is the scenery that dresses one plinth stage: it is built
// in "story space" (the unit the fight scripts use, about two metres of a fighter per unit... see arena-stage.js: the whole stage root is scaled)
// out of a handful of vertex-coloured merged meshes, so a whole set costs about ten draw calls.
//   buckets: solid (matte), metal (brass / iron), cloth (swaying banners and flags), glow (lit bulbs and lanterns), air (additive light shafts)
// Everything that glows follows ctx.clock.lampLevel (dim paper by day, bloom at dusk); fake contact shading is baked into the vertex colours.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

export const PI = Math.PI, TAU = PI * 2;
export const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const sstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;

// geometry shorthands (all unit-free: story units)
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const rbox = (w, h, d, r = 0.08) => new RoundedBoxGeometry(w, h, d, 2, r);
export const cyl = (rt, rb, h, n = 10, open = false) => new THREE.CylinderGeometry(rt, rb, h, n, 1, open);
export const sph = (r, w = 10, h = 7) => new THREE.SphereGeometry(r, w, h);
export const cone = (r, h, n = 8) => new THREE.ConeGeometry(r, h, n);
export const tor = (r, t, arc = TAU, rs = 6, ts = 20) => new THREE.TorusGeometry(r, t, rs, ts, arc);
export const dome = (r, n = 14) => new THREE.SphereGeometry(r, n, 8, 0, TAU, 0, PI / 2);
export const lathe = (pts, n = 14) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n);

const _c = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _w = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/** canvas texture helper: draw(g, w, h) paints it once */
export function canvasTexture(w, h, draw, { aniso = 4, repeat = false } = {}) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function createSetKit(ctx, root, { seed = 11 } = {}) {
  const level = (ctx.quality && ctx.quality.level) || "high", Q = level === "low" ? 0 : level === "medium" ? 1 : 2;
  const group = new THREE.Group(); group.name = "arena-set"; root.add(group);
  const owned = [], lamps = [], flames = [], live = [];            // owned: things to dispose; lamps: atmosphere lamp handles; flames: [x,y,z,size]; live: per-frame callbacks
  const own = (x) => { owned.push(x); return x; };
  let lowQ = level === "low";
  const buckets = { solid: [], metal: [], cloth: [], glow: [], air: [] };
  let sd = seed; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);

  // the uniforms every set material shares
  const U = { uTime: { value: 0 }, uLift: { value: 0.12 }, uWind: { value: 0.5 } };

  // ---------------------------------------------------------------- adding parts
  // add(bucket, geometry, colour, { p, r, s, shade, lo, sway }): p position, r euler (YXZ), s scale (number or [x,y,z]), shade random brightness jitter,
  // lo how dark the bottom of the part is baked (1 = flat), sway 0..1 amount of wind sway at the top of the part (cloth only: 0 at the bottom edge... see below)
  function add(bucket, geo, color, o = {}) {
    const list = typeof bucket === "string" ? buckets[bucket] : bucket.list; if (typeof bucket !== "string") bucket = bucket.name;
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const name of Object.keys(g.attributes)) if (name !== "position" && name !== "normal") g.deleteAttribute(name);
    g.morphAttributes = {};
    g.computeBoundingBox();
    const bb = g.boundingBox, h = Math.max(1e-4, bb.max.y - bb.min.y), pos = g.attributes.position, n = pos.count, col = new Float32Array(n * 3);
    const lo = o.lo !== undefined ? o.lo : bucket === "glow" || bucket === "air" ? 1 : 0.74, jit = 1 + (rnd() - 0.5) * (o.shade !== undefined ? o.shade : 0.08);
    if (Array.isArray(color)) _c.setRGB(color[0], color[1], color[2]); else _c.set(color);
    const sway = bucket === "cloth" ? new Float32Array(n) : null;
    for (let i = 0; i < n; i++) {
      const t = (pos.getY(i) - bb.min.y) / h, k = jit * (lo + (1 - lo) * Math.pow(t, 0.75));
      col[i * 3] = _c.r * k; col[i * 3 + 1] = _c.g * k; col[i * 3 + 2] = _c.b * k;
      if (sway) sway[i] = (o.swayFrom === "top" ? 1 - t : o.swayFrom === "side" ? clamp01((pos.getX(i) - bb.min.x) / Math.max(1e-4, bb.max.x - bb.min.x)) : t) * (o.sway === undefined ? 1 : o.sway);
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    if (sway) g.setAttribute("aSway", new THREE.BufferAttribute(sway, 1));
    const s = o.s === undefined ? 1 : o.s, p = o.p || [0, 0, 0], r = o.r || [0, 0, 0];
    _m.compose(_p.set(p[0], p[1], p[2]), _q.setFromEuler(_e.set(r[0], r[1], r[2], "YXZ")), typeof s === "number" ? _s.set(s, s, s) : _s.set(s[0], s[1], s[2]));
    g.applyMatrix4(_m);
    list.push(g);
    return g;
  }
  // a private bucket: parts that move on their own (a rope gate, a gong); mesh(sub, material) merges it into one object under the set group
  const sub = (name = "solid") => ({ name, list: [] });
  function mesh(s2, material = null) {
    const geo = own(mergeGeometries(s2.list, false)); for (const g of s2.list) g.dispose(); s2.list.length = 0;
    const m = new THREE.Mesh(geo, material || mats[s2.name]); m.castShadow = s2.name === "solid" || s2.name === "metal"; m.receiveShadow = true; group.add(m); return m;
  }
  // a cylinder (or box) laid between two points: the workhorse of ropes, poles, rails
  function between(bucket, a, b, r, color, o = {}) {
    _v.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const len = _v.length(); if (len < 1e-4) return;
    _q.setFromUnitVectors(UP, _v.normalize()); _e.setFromQuaternion(_q, "YXZ");
    return add(bucket, o.box ? box(r * 2, len, r * 2) : cyl(r, r, len, o.n || 8), color, Object.assign({ p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], r: [_e.x, _e.y, _e.z] }, o));
  }
  // a curved tube through points (a bent beam, a sagging rope)
  function tube(bucket, pts, r, color, o = {}) {
    const curve = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(q[0], q[1], q[2])));
    return add(bucket, new THREE.TubeGeometry(curve, o.seg || 24, r, o.n || 6, false), color, o);
  }
  const sagPoint = (a, b, t, sag) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - sag * 4 * t * (1 - t), lerp(a[2], b[2], t)];

  // a string of flowers (marigold garland): spheres on a sagging line
  function garland(a, b, sag, n, r, colors, o = {}) {
    for (let i = 0; i <= n; i++) {
      const t = i / n, q = sagPoint(a, b, t, sag), c = colors[(i + (o.off || 0)) % colors.length];
      add(o.bucket || "solid", sph(r * (0.85 + rnd() * 0.3), 6, 4), c, { p: [q[0], q[1] + (rnd() - 0.5) * r * 0.5, q[2] + (rnd() - 0.5) * r * 0.5], lo: 0.8, shade: 0.2 });
      if (o.leaves && i % 3 === 1) add("solid", sph(r * 0.7, 5, 3), 0x2f7d32, { p: [q[0], q[1] - r * 0.7, q[2] + r * 0.4], s: [1, 0.5, 0.6], lo: 0.8 });
    }
  }
  // a string of small bulbs
  function bulbs(a, b, sag, n, color, r = 0.12) {
    for (let i = 0; i <= n; i++) { const q = sagPoint(a, b, i / n, sag); add("glow", sph(r, 6, 4), Array.isArray(color[0]) ? color[i % color.length] : color, { p: q }); }
    if (Q > 0) for (let i = 0; i < 12; i++) { const t0 = i / 12, t1 = (i + 1) / 12; between("solid", sagPoint(a, b, t0, sag), sagPoint(a, b, t1, sag), 0.02, 0x15110d, { n: 4, lo: 1 }); }
  }
  // triangular pennants hung from a sagging string; swaying
  function bunting(a, b, sag, n, size, colors) {
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, q = sagPoint(a, b, t, sag), s = new THREE.Shape();
      s.moveTo(-size * 0.5, 0); s.lineTo(size * 0.5, 0); s.lineTo(0, -size * 1.15); s.lineTo(-size * 0.5, 0);
      const dx = b[0] - a[0], dz = b[2] - a[2];
      add("cloth", new THREE.ShapeGeometry(s), colors[i % colors.length], { p: q, r: [0, Math.atan2(dx, dz) - PI / 2 + PI, 0], lo: 0.9, swayFrom: "top" });
    }
    for (let i = 0; i < 10; i++) between("solid", sagPoint(a, b, i / 10, sag), sagPoint(a, b, (i + 1) / 10, sag), 0.018, 0x201710, { n: 4, lo: 1 });
  }
  // a hanging swallow-tail banner with a gold roundel
  function banner(x, y, z, w, h, color, trim = 0xe0a93a, ry = 0) {
    const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(-w / 2, -h); s.lineTo(0, -h * 0.8); s.lineTo(w / 2, -h); s.lineTo(w / 2, 0); s.lineTo(-w / 2, 0);
    add("cloth", new THREE.ShapeGeometry(s), color, { p: [x, y, z], r: [0, ry, 0], lo: 0.82, swayFrom: "top" });
    add("cloth", new THREE.CircleGeometry(w * 0.22, 10), trim, { p: [x + Math.sin(ry) * 0.02, y - h * 0.38, z + Math.cos(ry) * 0.02], r: [0, ry, 0], lo: 1, swayFrom: "top", sway: 0.8 });
    add("cloth", box(w * 1.02, 0.12, 0.03), trim, { p: [x, y - 0.14, z], r: [0, ry, 0], lo: 1, sway: 0 });
    between("metal", [x - Math.cos(ry) * (w / 2 + 0.2), y, z + Math.sin(ry) * (w / 2 + 0.2)], [x + Math.cos(ry) * (w / 2 + 0.2), y, z - Math.sin(ry) * (w / 2 + 0.2)], 0.045, 0xb98a34);
  }
  // a pole with a gold finial
  function pole(x, z, y0, y1, r, color = 0x6a4426, finial = 0xe0a93a) {
    add("solid", cyl(r * 0.8, r, y1 - y0, 8), color, { p: [x, (y0 + y1) / 2, z] });
    add("metal", sph(r * 1.5, 8, 6), finial, { p: [x, y1 + r, z], lo: 1 });
  }
  // a flame to flicker (instanced, see below)
  const flame = (x, y, z, size = 1) => flames.push([x, y, z, size]);
  // a real light through the atmosphere's lamp pool (world position: the stage root's transform is applied)
  function lamp(x, y, z, o = {}) {
    const A = ctx.atmosphere && ctx.atmosphere.lamps; if (!A) return null;
    root.updateMatrixWorld(true); _w.set(x, y, z).applyMatrix4(root.matrixWorld);
    const h = A.add(Object.assign({ position: { x: _w.x, y: _w.y, z: _w.z }, color: 0xffb347, intensity: 1, distance: 10, flicker: 0.1, glow: 0.8 }, o));
    lamps.push(h); return h;
  }
  // a cone of light from a lamp head to the floor; fades towards the floor (additive)
  function shaft(from, to, rBottom, color, o = {}) {
    _v.set(to[0] - from[0], to[1] - from[1], to[2] - from[2]); const len = _v.length();
    const g0 = cyl(o.rTop || 0.18, rBottom, len, 16, true), pos = g0.attributes.position, col = [], k = o.k || 1;
    // the cylinder's top (+y, narrow) is the lamp end and is bright; the wide end fades out
    for (let i = 0; i < pos.count; i++) { const f = pos.getY(i) > 0 ? 1 : 0, c = (0.1 + 0.9 * f) * k; col.push(color[0] * c, color[1] * c, color[2] * c); }
    g0.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g0.deleteAttribute("uv");
    _m.compose(_p.set((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2), _q.setFromUnitVectors(UP, _v.set(from[0] - to[0], from[1] - to[1], from[2] - to[2]).normalize()), _s.set(1, 1, 1));
    g0.applyMatrix4(_m);
    const g = g0.toNonIndexed(); g0.dispose();
    buckets.air.push(g);
  }

  // ---------------------------------------------------------------- materials
  const patchMat = (m, key, cloth) => {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = U.uTime; sh.uniforms.uLift = U.uLift; sh.uniforms.uWind = U.uWind;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uTime;\nuniform float uWind;" + (cloth ? "\nattribute float aSway;" : ""));
      if (cloth) sh.vertexShader = sh.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
        { float ph = position.x * 0.9 + position.y * 0.7 + position.z * 0.6; float w = (sin(uTime * 2.3 + ph * 1.7) * 0.55 + sin(uTime * 4.1 + ph * 2.9) * 0.3 + 0.35) * aSway * (0.25 + uWind);
          transformed += normalize(objectNormal) * w * 0.34; transformed.y -= abs(w) * 0.05; }`);
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uLift;").replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * uLift;");
    };
    m.customProgramCacheKey = () => "arena-set-" + key;
    return own(m);
  };
  const mats = {
    solid: patchMat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84, metalness: 0.0, side: THREE.DoubleSide }), "solid"),
    metal: patchMat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.36, metalness: 0.55, side: THREE.DoubleSide }), "metal"),
    cloth: patchMat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, side: THREE.DoubleSide }), "cloth", true),
    glow: own(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })),
    air: own(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.FrontSide })),   // front faces only: inside a beam you see no haze
  };
  /** a textured plane / box face with a lit canvas (banners, mats): emissive follows the lamps */
  function litMaterial(map, { emissive = 0.55, roughness = 0.8, side = THREE.FrontSide, transparent = false } = {}) {
    const m = new THREE.MeshStandardMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: emissive, roughness, side, transparent });
    m.userData.base = emissive; lit.push(m); return own(m);
  }
  const lit = [];                                                      // textured materials whose emissive follows the lamps

  // ---------------------------------------------------------------- finish: merge the buckets into meshes
  const meshes = {};
  function build() {
    for (const [name, list] of Object.entries(buckets)) {
      if (!list.length) continue;
      const geo = own(mergeGeometries(list, false)); for (const g of list) g.dispose(); list.length = 0;
      const m = new THREE.Mesh(geo, mats[name]); m.name = "set-" + name;
      m.castShadow = name === "solid" || name === "metal"; m.receiveShadow = name === "solid" || name === "metal" || name === "cloth";
      if (name === "air") { m.renderOrder = 4; m.frustumCulled = false; }
      group.add(m); meshes[name] = m;
    }
    // flames: an outer and an inner tongue per fire
    if (flames.length) {
      const fm = own(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      const fire = new THREE.InstancedMesh(own(new THREE.OctahedronGeometry(0.16, 0)), fm, flames.length * 2);
      fire.name = "set-flames"; fire.frustumCulled = false; group.add(fire); meshes.fire = fire;
      const outer = new THREE.Color(2.0, 0.62, 0.08), inner = new THREE.Color(2.2, 1.6, 0.45);
      for (let i = 0; i < flames.length * 2; i++) fire.setColorAt(i, i % 2 ? inner : outer);
      fire.instanceColor.needsUpdate = true; flicker(0);
    }
  }
  function flicker(t) {
    const fire = meshes.fire; if (!fire) return;
    for (let i = 0; i < flames.length; i++) {
      const [x, y, z, k] = flames[i], a = Math.sin(t * 11.3 + i * 2.1), b = Math.sin(t * 23.7 + i * 5.3), h = 1.9 + 0.35 * a + 0.22 * b;
      _q.setFromEuler(_e.set(b * 0.08, t * 2 + i, a * 0.1, "XYZ"));
      fire.setMatrixAt(i * 2, _m.compose(_p.set(x + a * 0.015 * k, y + (h - 2) * 0.09 * k, z), _q, _s.set(k, h * k, k)));
      fire.setMatrixAt(i * 2 + 1, _m.compose(_p.set(x, y - 0.08 * k, z), _q, _s.set(0.55 * k, h * 0.6 * k, 0.55 * k)));
    }
    fire.instanceMatrix.needsUpdate = true;
  }

  // ---------------------------------------------------------------- per frame
  // st: { near, view, t, calm }  (near: the stage is being simulated, view: the player is ringside)
  function update(dt, t, st) {
    const clk = ctx.clock, lampL = clk ? clk.lampLevel : 1, day = clk ? clk.daylight : 0, rain = clk ? clk.rain : 0, wind = clk ? clk.wind : 0.3;
    U.uTime.value = t % 1000; U.uWind.value = (ctx.calm ? 0.2 : 0.35 + wind * 0.8) * (st && st.cheer ? 1.9 : 1);
    U.uLift.value = 0.05 + 0.12 * (1 - day);                            // the toy lift: a little self-light so the colours read at night
    const glowK = 0.3 + 2.7 * lampL * lampL;                            // lit bulbs / lanterns: dull by day, bloom at dusk
    mats.glow.color.setScalar(glowK);
    mats.air.color.setScalar(0.2 * lampL * (1 - 0.55 * rain));
    if (meshes.air) meshes.air.visible = lampL > 0.04 && !lowQ;
    for (const m of lit) m.emissiveIntensity = m.userData.base * (0.35 + 0.65 * lampL);
    if (meshes.fire) { meshes.fire.visible = lampL > 0.03; if (meshes.fire.visible && st && st.near) flicker(t); }
    for (let i = 0; i < live.length; i++) live[i](dt, t, st, lampL);
  }

  function dispose() {
    root.remove(group);
    if (meshes.fire) meshes.fire.dispose();
    for (const h of lamps) { try { h.dispose(); } catch (e) { /* ok */ } }
    for (const o of owned) { if (o.map) o.map.dispose(); if (o.emissiveMap && o.emissiveMap !== o.map) o.emissiveMap.dispose(); o.dispose && o.dispose(); }
    for (const list of Object.values(buckets)) for (const g of list) g.dispose();
    owned.length = lamps.length = live.length = 0;
  }

  return { group, Q, calm: !!ctx.calm, setQuality(l) { lowQ = l === "low"; }, U, add, sub, mesh, between, tube, garland, bulbs, bunting, banner, pole, flame, lamp, shaft, mats, litMaterial, own, live, build, update, dispose, rnd, meshes, sagPoint, lamps };
}

// ------------------------------------------------------------------------------------------------ canvas art shared by both sets
/** the eight fan slogans, painted on small cloth banners: one atlas, 4 x 2 cells */
export function sloganAtlas(texts, { ink = "#141414", paper = "#fff7df", trim = "#c2271a" } = {}) {
  return canvasTexture(1024, 512, (g, W, H) => {
    g.fillStyle = "#222"; g.fillRect(0, 0, W, H);
    texts.forEach((text, i) => {
      const cx = (i % 4) * 256, cy = ((i / 4) | 0) * 256, pad = 8;
      g.fillStyle = paper; g.fillRect(cx + pad, cy + pad, 256 - pad * 2, 256 - pad * 2);
      g.fillStyle = trim; g.fillRect(cx + pad, cy + pad, 256 - pad * 2, 22); g.fillRect(cx + pad, cy + 256 - pad - 22, 256 - pad * 2, 22);
      g.lineWidth = 6; g.strokeStyle = ink; g.strokeRect(cx + pad, cy + pad, 256 - pad * 2, 256 - pad * 2);
      // two lines at most, the font shrinks until the longest word fits
      const words = String(text).split(" "), lines = words.length > 2 ? [words.slice(0, Math.ceil(words.length / 2)).join(" "), words.slice(Math.ceil(words.length / 2)).join(" ")] : words.length === 2 ? words : [text];
      let px = 70; const font = () => `${px}px "Permanent Marker", Impact, sans-serif`;
      g.font = font(); while (px > 22 && Math.max(...lines.map((l) => g.measureText(l).width)) > 214) { px -= 4; g.font = font(); }
      g.fillStyle = ink; g.textAlign = "center"; g.textBaseline = "middle";
      lines.forEach((l, k) => g.fillText(l, cx + 128, cy + 128 + (k - (lines.length - 1) / 2) * px * 1.05));
    });
  });
}

/** a row of fan banners on a sagging string: each one is a small plane with its own cell of the atlas */
export function fanBanners(kit, atlas, a, b, sag, n, w, h, y0 = 0) {
  const mat = kit.litMaterial(atlas, { emissive: 0.45, roughness: 0.9, side: THREE.DoubleSide });
  const geos = [];
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, q = kit.sagPoint(a, b, t, sag), g = new THREE.PlaneGeometry(w, h, 4, 3), uv = g.attributes.uv, cx = (i % 4) / 4, cy = 1 - (((i / 4) | 0) + 1) / 2;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, cx + uv.getX(k) * 0.25 * 0.97 + 0.004, cy + uv.getY(k) * 0.5 * 0.97 + 0.007);
    const sway = new Float32Array(g.attributes.position.count);
    for (let k = 0; k < sway.length; k++) sway[k] = clamp01(0.5 - g.attributes.position.getY(k) / h) * 0.9;
    g.setAttribute("aSway", new THREE.BufferAttribute(sway, 1));
    g.translate(0, -h / 2, 0); g.rotateZ((i % 2 ? 1 : -1) * 0.035); g.translate(q[0], q[1] + y0, q[2]);
    geos.push(g);
  }
  const merged = kit.own(mergeGeometries(geos, false)); for (const g of geos) g.dispose();
  const mesh = new THREE.Mesh(merged, mat); mesh.name = "set-fans"; mesh.castShadow = false; kit.group.add(mesh);
  // the sway needs the cloth shader chunk: patch this material too
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = kit.U.uTime; sh.uniforms.uWind = kit.U.uWind;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uTime;\nuniform float uWind;\nattribute float aSway;").replace("#include <begin_vertex>", `#include <begin_vertex>
      { float ph = position.x * 0.9 + position.y * 0.7; float w = (sin(uTime * 2.1 + ph * 1.7) * 0.5 + sin(uTime * 3.7 + ph * 2.3) * 0.3 + 0.3) * aSway * (0.25 + uWind); transformed.z += w * 0.3; transformed.y -= abs(w) * 0.04; }`);
  };
  mat.customProgramCacheKey = () => "arena-set-fans";
  return mesh;
}

// ------------------------------------------------------------------------------------------------ shared set pieces
/** a title board texture: "A vs B" in two colours on black with a yellow frame; repaint with the returned paint(title) */
export function titleSign(kit, title, { left = "#ff8418", right = "#3d86f5", frame = "#ffd60a", bg = "#0a0a0a", badge = "LIVE", sub = "" } = {}) {
  const tex = kit.own(canvasTexture(1024, 256, () => {}));
  const paint = (t) => {
    const c = tex.image, g = c.getContext("2d"), W = c.width, H = c.height, parts = String(t).split(/\s+vs\s+/i), a = parts[0], b = parts[1];
    g.clearRect(0, 0, W, H); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.lineWidth = 14; g.strokeStyle = frame; g.strokeRect(10, 10, W - 20, H - 20); g.lineWidth = 3; g.strokeStyle = "rgba(255,214,10,0.45)"; g.strokeRect(30, 30, W - 60, H - 60);
    g.textBaseline = "middle"; g.lineJoin = "round";
    g.font = "400 124px Anton, Impact, sans-serif";
    const wa = g.measureText(a).width, wb = b ? g.measureText(b).width : 0, gap = b ? 130 : 0, x0 = (W - (wa + wb + gap)) / 2, y = H * (sub ? 0.46 : 0.52);
    g.textAlign = "left"; g.lineWidth = 14; g.strokeStyle = bg;
    g.strokeText(a, x0, y); g.fillStyle = left; g.fillText(a, x0, y);
    if (b) { g.strokeText(b, x0 + wa + gap, y); g.fillStyle = right; g.fillText(b, x0 + wa + gap, y); g.font = "400 62px 'Permanent Marker', cursive"; g.fillStyle = "#efe9d6"; g.textAlign = "center"; g.fillText("vs", x0 + wa + gap / 2, y + 6); }
    if (sub) { g.font = "700 26px 'JetBrains Mono', monospace"; g.fillStyle = "rgba(239,233,214,0.8)"; g.textAlign = "center"; g.fillText(sub, W / 2, H * 0.84); }
    if (badge) { g.fillStyle = "#c2271a"; g.fillRect(48, 44, 126, 34); g.fillStyle = "#fff"; g.font = "700 24px 'JetBrains Mono', monospace"; g.textAlign = "left"; g.fillText("\u25cf " + badge, 62, 62); }
    tex.needsUpdate = true;
  };
  paint(title);
  return { tex, paint };
}

/** a hanging brass gong on a wooden frame with a rippling face; returns { strike() }. Parts that move are children of kit.group, the frame is merged. */
export function addGong(kit, { x = 0, z = 0, deck = 0, pivot = 4.75, radius = 1.45, span = 1.95 } = {}) {
  const GOLD = 0xe0a93a, WOOD = 0x6b4426;
  for (const sx of [-1, 1]) {
    kit.add("solid", box(0.55, 0.3, 0.7), 0xf2e8cf, { p: [x + sx * span, deck + 0.15, z] });
    kit.add("solid", cyl(0.17, 0.2, pivot + 0.85 - deck, 8), WOOD, { p: [x + sx * span, (deck + pivot + 0.85) / 2 + 0.15, z] });
    kit.add("metal", sph(0.24, 8, 6), GOLD, { p: [x + sx * span, pivot + 0.45, z], lo: 1 });
    kit.add("metal", cyl(0.022, 0.022, 0.8, 4), GOLD, { p: [x + sx * 0.85, pivot - 0.35, z], r: [0, 0, sx * 0.3], lo: 1 });
  }
  kit.add("solid", box(span * 2 + 0.8, 0.32, 0.34), WOOD, { p: [x, pivot + 0.14, z] }); kit.add("solid", box(span * 2 + 1.2, 0.14, 0.5), 0xc2271a, { p: [x, pivot + 0.36, z] });
  const piv = new THREE.Group(); piv.position.set(x, pivot, z); kit.group.add(piv);
  const geo = kit.own(gongGeometry(radius));
  const face = new THREE.Mesh(geo, kit.own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.65, emissive: 0x6a4208, emissiveIntensity: 0.5, side: THREE.DoubleSide })));
  face.position.y = -1.95; face.castShadow = true; piv.add(face);
  const rest = geo.attributes.position.array.slice();
  const waveMat = kit.own(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.5, 0.5), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  const wave = new THREE.Mesh(kit.own(new THREE.RingGeometry(0.93, 1, 40)), waveMat); wave.position.set(x, pivot - 1.95, z + 0.45); wave.visible = false; kit.group.add(wave);
  let t = 99;
  kit.live.push((dt) => {
    if (t > 8) return;
    t += dt;
    const fade = t > 4 ? 0 : Math.exp(-1.35 * t), pos = geo.attributes.position;
    piv.rotation.x = 0.22 * fade * Math.sin(t * 6.2);
    for (let i = 0; i < pos.count; i++) { const d = Math.hypot(rest[i * 3], rest[i * 3 + 1]) / radius; pos.array[i * 3 + 2] = rest[i * 3 + 2] + 0.13 * fade * Math.sin(d * 14 - t * 24) * Math.sin(Math.min(1, d) * PI); }
    pos.needsUpdate = true; geo.computeVertexNormals();
    wave.visible = t < 1.4; if (wave.visible) { const u = t / 1.4; wave.scale.setScalar(1.2 + u * 3.2); waveMat.opacity = 0.7 * (1 - u) * (1 - u); }
    if (fade === 0) t = 99;
  });
  return { strike() { t = 0; } };
}

// A gong face in the x/y plane: concentric rings (so it can ripple), a domed boss and a thick rim.
export function gongGeometry(R) {
  const profile = [[0, 0.3, 0xffe08a], [0.1, 0.28, 0xffe08a], [0.2, 0.19, 0xf2c14e], [0.25, 0.04, 0x8a5a14], [0.34, 0.02, 0xd99a28], [0.45, 0.02, 0xd99a28], [0.55, 0.02, 0xb57a1c], [0.66, 0.02, 0xd99a28], [0.77, 0.02, 0xd99a28], [0.88, 0.02, 0x9a6616], [0.93, 0.14, 0xf2c14e], [1, 0.12, 0xf2c14e], [1.02, -0.1, 0x8a5a14]];
  const N = 36, pos = [], col = [], idx = [], c = new THREE.Color();
  for (const [f, z, color] of profile) { c.set(color); for (let i = 0; i <= N; i++) { const a = (i / N) * TAU; pos.push(Math.cos(a) * f * R, Math.sin(a) * f * R, z); col.push(c.r, c.g, c.b); } }
  for (let k = 0; k < profile.length - 1; k++) for (let i = 0; i < N; i++) { const a = k * (N + 1) + i, b = a + N + 1; idx.push(a, b, b + 1, a, b + 1, a + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** the floating title board over a stage: a lit plate with a dark back, a soft halo behind it, bobbing a little in the air. paint(title) repaints it. */
export function floatingSign(kit, title, o = {}) {
  const { x = 0, y = 12, z = 0, w = 11.5, tint = [1, 0.8, 0.45] } = o, h = w / 4;
  const sign = titleSign(kit, title, o);
  const g = new THREE.Group(); g.position.set(x, y, z); kit.group.add(g);
  g.add(new THREE.Mesh(kit.own(new THREE.PlaneGeometry(w, h)), kit.litMaterial(sign.tex, { emissive: 0.8, roughness: 0.7 })));
  const back = new THREE.Mesh(kit.own(new THREE.PlaneGeometry(w, h)), kit.own(new THREE.MeshStandardMaterial({ color: o.back || 0x1c1816, roughness: 0.9, side: THREE.BackSide }))); back.position.z = -0.02; g.add(back);
  // the halo: a big soft radial glow behind the plate (additive; it follows the lamps)
  const halo = canvasTexture(128, 64, (c, W, H) => { const r = c.createRadialGradient(W / 2, H / 2, 2, W / 2, H / 2, W / 2); r.addColorStop(0, "rgba(255,255,255,0.9)"); r.addColorStop(0.45, "rgba(255,255,255,0.25)"); r.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = r; c.fillRect(0, 0, W, H); });
  const hm = kit.own(new THREE.MeshBasicMaterial({ map: kit.own(halo), color: new THREE.Color(tint[0], tint[1], tint[2]), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
  const hp = new THREE.Mesh(kit.own(new THREE.PlaneGeometry(w * 1.7, h * 2.4)), hm); hp.position.z = -0.1; hp.renderOrder = 3; g.add(hp);
  const bob = kit.calm ? 0 : 1;
  kit.live.push((dt, t, st, lampL) => { g.position.y = y + Math.sin(t * 1.1) * 0.1 * bob; g.rotation.z = Math.sin(t * 0.7) * 0.012 * bob; hm.opacity = 0.05 + 0.4 * lampL; });
  return { group: g, paint: sign.paint };
}

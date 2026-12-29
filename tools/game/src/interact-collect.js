// Collectibles (owner: interactions agent): spinning, bobbing, glowing gold coins / marigolds / diyas in trails along the roads,
// breadcrumb lines into every zone, arcs over jumps and a few hidden spots. Pooled and instanced (one draw call per kind); the
// spin/bob runs on the GPU. They fly into the car when it gets close, pop with sparks and emit `collect {kind,x,y,z,count}`
// where `count` is the current streak (pickups less than 1.6 s apart), so audio can pitch up along it.
import * as THREE from "three";
import { TAU, clamp } from "./interact-kit.js";

const LIFT = { coin: 0.95, marigold: 0.9, diya: 0.02 };

export function createCollect(kit, stats) {
  const { ctx, H, uni, rng, rand } = kit;
  const world = ctx.world;
  const group = new THREE.Group(); group.name = "collectibles"; kit.group.add(group);

  // ---- geometry + materials -------------------------------------------------------------------------------------------
  const m4 = kit.mat4;
  const coinGeo = kit.merged([
    { g: new THREE.CylinderGeometry(0.34, 0.34, 0.07, 22).rotateX(Math.PI / 2), c: (x, y, z) => (Math.hypot(x, y) > 0.29 ? 0xe8a91c : 0xd8921a) },
    { g: new THREE.TorusGeometry(0.3, 0.04, 5, 24), c: 0xffe066, m: m4(0, 0, 0.038) },
    { g: new THREE.TorusGeometry(0.3, 0.04, 5, 24), c: 0xffe066, m: m4(0, 0, -0.038) },
    { g: new THREE.CylinderGeometry(0.16, 0.16, 0.09, 14).rotateX(Math.PI / 2), c: 0xfff0a0 },
    { g: new THREE.BoxGeometry(0.07, 0.3, 0.1), c: 0xe09a12 }, { g: new THREE.BoxGeometry(0.3, 0.07, 0.1), c: 0xe09a12 },
  ]);
  const marigoldGeo = (() => {
    const parts = [], petal = new THREE.SphereGeometry(1, 7, 5);
    const ring = (n, rad, len, wid, tilt, hex, yoff, phase) => { for (let k = 0; k < n; k++) { const a = (k / n) * TAU + phase; parts.push({ g: petal, c: hex, m: new THREE.Matrix4().makeRotationY(a).multiply(m4(rad, yoff, 0, 0, 0, tilt, len, wid * 0.4, wid)) }); } };
    ring(10, 0.17, 0.16, 0.085, 0.35, 0xff7a14, 0.0, 0);
    ring(9, 0.12, 0.13, 0.08, 0.6, 0xff9a1f, 0.05, 0.3);
    ring(7, 0.07, 0.1, 0.07, 0.95, 0xffc61a, 0.1, 0.1);
    parts.push({ g: new THREE.SphereGeometry(0.08, 8, 6), c: 0xffe27a, m: m4(0, 0.13, 0) });
    const g = kit.merged(parts); g.rotateX(-0.55); g.computeBoundingSphere(); return g;
  })();
  const diyaGeo = kit.merged([
    { g: kit.lathe([[0, 0], [0.08, 0], [0.17, 0.04], [0.24, 0.11], [0.22, 0.16], [0.16, 0.13], [0, 0.1]], 14), c: (x, y) => (y > 0.12 ? 0x7a3418 : 0xc2582e) },
  ]);
  const matCoin = kit.std({ vertexColors: true, metalness: 0.92, roughness: 0.26, emissive: 0xff9a10, emissiveIntensity: 1.35 });
  const matMari = kit.std({ vertexColors: true, roughness: 0.6, emissive: 0xff6a00, emissiveIntensity: 0.75, side: THREE.DoubleSide });
  const matDiya = kit.std({ vertexColors: true, roughness: 0.6, emissive: 0x401800, emissiveIntensity: 0.5 });
  const patch = (mat, key, spin, bob) => {   // GPU spin about the item's own Y axis + bob, per-instance phase (attribute aPhase)
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = uni.uTime;
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nattribute float aPhase; uniform float uTime;\nmat2 rot2(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }")
        .replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>\nfloat ang_ = uTime * ${spin.toFixed(2)} + aPhase * 6.2832;\nobjectNormal.xz = rot2(ang_) * objectNormal.xz;`)
        .replace("#include <begin_vertex>", `vec3 transformed = vec3(position);\ntransformed.xz = rot2(ang_) * transformed.xz;\ntransformed.y += ${bob.toFixed(3)} * sin(uTime * 2.1 + aPhase * 17.0);`);
    };
    mat.customProgramCacheKey = () => "collect-" + key;
  };
  patch(matCoin, "coin", 2.6, 0.09); patch(matMari, "marigold", 0.9, 0.11); patch(matDiya, "diya", 0.0, 0.0);

  const makeSet = (kind, geo, mat, cap) => {
    const ph = new Float32Array(cap); for (let i = 0; i < cap; i++) ph[i] = rng();
    geo.setAttribute("aPhase", new THREE.InstancedBufferAttribute(ph, 1));
    const mesh = new THREE.InstancedMesh(geo, mat, cap); mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = kind === "diya"; mesh.name = "collect-" + kind;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(mesh);
    return { kind, mesh, cap, n: 0, dirty: false };
  };
  const sets = { coin: makeSet("coin", coinGeo, matCoin, 360), marigold: makeSet("marigold", marigoldGeo, matMari, 80), diya: makeSet("diya", diyaGeo, matDiya, 40) };

  // ---- items ----------------------------------------------------------------------------------------------------------
  const items = [], _m = new THREE.Matrix4(), _s = new THREE.Vector3(1, 1, 1), _q = new THREE.Quaternion(), _p = new THREE.Vector3();
  let loose = 0;
  const setM = (it, x, y, z, sc) => { _p.set(x, y, z); _s.setScalar(sc); _m.compose(_p, _q, _s); sets[it.kind].mesh.setMatrixAt(it.i, _m); sets[it.kind].dirty = true; };
  const add = (kind, x, y, z, o = {}) => {
    const S = sets[kind]; if (!S || S.n >= S.cap) return null;
    const it = { kind, x, y, z, i: S.n++, alive: true, fly: -1, fx0: 0, fy0: 0, fz0: 0, dur: 0.2, vx: 0, vy: 0, vz: 0, loose: !!o.loose, flame: null, lamp: null, still: 0 };
    S.mesh.count = S.n; setM(it, x, y, z, 1); items.push(it);
    if (kind === "diya") {
      it.flame = kit.fx.flames.add(x, y + 0.2, z, 1.0);
      if (!o.noLamp) it.lamp = kit.lamp({ position: new THREE.Vector3(x, y + 0.5, z), color: 0xffa940, intensity: 0.7, distance: 6, flicker: 0.5, glow: 0.8 });
    }
    if (!o.loose && !o.reserved) stats.total++;
    return it;
  };
  const ground = (kind, x, z, lift) => add(kind, x, H(x, z) + (lift == null ? LIFT[kind] : lift), z);

  const okAt = (x, z, rad = 0.7, o = {}) => {
    if (Math.hypot(x, z) > kit.BR - 6) return false;
    for (const k of world.keepOut || []) if (Math.hypot(x - k.x, z - k.z) < k.r + rad) return false;
    if (kit.inWater(x, z, H(x, z))) return false;
    if (kit.blocked(x, z, rad * 0.8)) return false;
    if (!o.ignoreOcc) for (const c of kit.occ) if (Math.hypot(x - c.x, z - c.z) < c.r + rad * 0.3) return false;
    for (const it of items) if (Math.abs(it.x - x) < 1.3 && Math.abs(it.z - z) < 1.3 && Math.hypot(it.x - x, it.z - z) < 1.3 && Math.abs(it.y - H(x, z)) < 4) return false;
    return true;
  };

  // ---- placement helpers (also used by the other interaction modules) ----------------------------------------------------
  const line = (kind, x0, z0, x1, z1, n, o = {}) => {
    let c = 0; for (let k = 0; k < n; k++) { const u = n === 1 ? 0.5 : k / (n - 1), x = x0 + (x1 - x0) * u, z = z0 + (z1 - z0) * u; if (o.force || okAt(x, z, 0.6, o)) { if (ground(kind, x, z, o.lift)) c++; } } return c;
  };
  // coins along a ballistic arc: from (x,y,z) with horizontal direction (dx,dz) unit, speed v, vertical speed vy, gravity g
  const arc = (kind, x, y, z, dx, dz, v, vy, g, n, tEnd) => {
    for (let k = 1; k <= n; k++) { const t = (k / n) * tEnd, px = x + dx * v * t, pz = z + dz * v * t, py = y + vy * t - 0.5 * g * t * t; add(kind, px, Math.max(py, H(px, pz) + 0.9), pz); }
  };

  const trailsOnRoads = (count, len) => {
    for (let k = 0; k < count; k++) {
      for (let tr = 0; tr < 14; tr++) {
        const p = kit.roadPoint(); if (!p || p.pa.len < len * 2.2 + 6) continue;
        const sg = rng() < 0.5 ? -1 : 1, s0 = clamp(p.s, 3 + (sg < 0 ? len * 2.2 : 0), p.pa.len - 3 - (sg > 0 ? len * 2.2 : 0));
        let ok = 0; const pts = [];
        for (let i = 0; i < len; i++) {
          const q = kit.pathAt(p.pa, s0 + sg * i * 2.2), w = Math.sin(i * 0.75) * Math.min(1.3, q.w * 0.22), x = q.x - q.tz * w, z = q.z + q.tx * w;
          if (okAt(x, z, 0.7, { ignoreOcc: true })) { ok++; pts.push([x, z]); } else pts.push(null);
        }
        if (ok < len * 0.7) continue;
        for (const q of pts) if (q) ground("coin", q[0], q[1]);
        break;
      }
    }
  };
  const zoneBreadcrumbs = () => {
    const spawn = world.spawn || { x: 0, z: 0 };
    ctx.zones.forEach((zone) => {
      const pv = zone.index > 0 ? ctx.zones[zone.index - 1] : spawn; let bx = pv.x - zone.x, bz = pv.z - zone.z; const bl = Math.hypot(bx, bz) || 1; bx /= bl; bz /= bl;
      const R = zone.radius;
      // a coin line leading into the zone from where players usually arrive
      for (let k = 0; k < 6; k++) { const d = R + 3.2 + k * 2.4, w = Math.sin(k * 0.9) * 0.9, x = zone.x + bx * d - bz * w, z = zone.z + bz * d + bx * w; if (okAt(x, z, 0.7, { ignoreOcc: true })) ground("coin", x, z); }
      // a garland of marigolds on the near rim: first reward once you are in
      const a0 = Math.atan2(bz, bx);
      for (let k = -2; k <= 2; k++) { const a = a0 + k * 0.42, d = R * 0.78, x = zone.x + Math.cos(a) * d, z = zone.z + Math.sin(a) * d; if (okAt(x, z, 0.6, { ignoreOcc: true })) ground("marigold", x, z); }
    });
  };
  const hiddenSpots = () => {
    // behind every stele: a diya and a few coins for the curious
    kit.steles.forEach((s) => {
      if (!s) return; const bx = -Math.sin(s.th), bz = -Math.cos(s.th);   // away from the board's front
      const x = s.x + bx * 3.6, z = s.z + bz * 3.6;
      if (okAt(x, z, 0.8, { ignoreOcc: true })) { ground("diya", x, z); ground("coin", x + bz * 1.2, z - bx * 1.2); ground("coin", x - bz * 1.2, z + bx * 1.2); }
    });
    // far side of buildings / rocks (keepOut circles), away from the nearest road
    const ko = (world.keepOut || []).filter((k) => k.r > 2.5 && k.r < 30).sort(() => rng() - 0.5).slice(0, 8);
    for (const k of ko) {
      for (let tr = 0; tr < 8; tr++) {
        const a = rng() * TAU, d = k.r + 1.6 + rng() * 1.2, x = k.x + Math.cos(a) * d, z = k.z + Math.sin(a) * d;
        if (!okAt(x, z, 0.8, { ignoreOcc: true }) || (kit.roads.length && kit.roadDist(x, z) < 5)) continue;
        ground(rng() < 0.5 ? "marigold" : "diya", x, z); if (rng() < 0.8) ground("coin", x + 1.3, z + 0.4); break;
      }
    }
    // near the edge of the world
    for (let k = 0; k < 5; k++) for (let tr = 0; tr < 12; tr++) {
      const a = rng() * TAU, d = kit.BR - 11 - rng() * 6, x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (!okAt(x, z, 1, { ignoreOcc: true }) || (kit.roads.length && kit.roadDist(x, z) < 8)) continue;
      ground("marigold", x, z); ground("coin", x + 1.6, z); ground("coin", x - 1.6, z + 0.5); ground("coin", x, z - 1.7); break;
    }
  };

  // ---- pickup -------------------------------------------------------------------------------------------------------------
  let streak = 0, lastAt = -10;
  const doCollect = (it, t) => {
    it.alive = false; setM(it, 0, -50, 0, 0);
    const car = (ctx.focus || ctx.vehicle.state).position, f = kit.fx, x = car.x, y = car.y + 0.6, z = car.z;
    streak = t - lastAt < 1.6 ? streak + 1 : 1; lastAt = t; stats.collected++;
    if (it.kind === "coin") { f.sparks(x, y, z, 9, { color: 0xffd23a, speed: 3.4, up: 1.5, size: 0.2, life: 0.7, gravity: 4 }); f.flash(x, y, z, { color: 0xffd060, size: 1.4, life: 0.22 }); }
    else if (it.kind === "marigold") { f.petals(x, y + 0.3, z, 14, { spread: 1.6, up: 2.8, scale: 0.8 }); f.sparks(x, y, z, 10, { color: 0xff9a2a, speed: 3.2, up: 1.5, size: 0.2, life: 0.8, gravity: 3 }); }
    else { f.sparks(x, y, z, 12, { color: 0xffb040, speed: 3, up: 2, size: 0.22, life: 1.0, gravity: 2 }); f.flash(x, y, z, { color: 0xffb347, size: 1.8, life: 0.3 }); if (it.flame) kit.fx.flames.set(it.flame, false); if (it.lamp) { try { it.lamp.set(false); } catch (e) { /* gone */ } } }
    ctx.events.emit("collect", { kind: it.kind, x: it.x, y: it.y, z: it.z, count: streak });
  };

  let t0 = 0;
  const api = {
    add, ground, line, arc, okAt, items, sets,
    reserve(n) { stats.total += n; },
    // loose coins thrown out of a smashed treasure pot (their count was reserved when the pot was built)
    drop(x, y, z, n) {
      for (let k = 0; k < n; k++) {
        const it = add("coin", x, y, z, { loose: true }); if (!it) return; const a = rng() * TAU, s = 2 + rng() * 2.2;
        it.vx = Math.cos(a) * s; it.vy = 4 + rng() * 2.5; it.vz = Math.sin(a) * s; loose++;
      }
    },
    scatter() { trailsOnRoads(Math.round(5 * (kit.lvl === "low" ? 0.7 : 1)), 9); zoneBreadcrumbs(); hiddenSpots(); },
    resetAll() {
      for (const it of items) {
        if (it.loose) { it.alive = false; setM(it, 0, -50, 0, 0); continue; }
        it.alive = true; it.fly = -1; setM(it, it.x, it.y, it.z, 1);
        if (it.flame) kit.fx.flames.set(it.flame, true); if (it.lamp) { try { it.lamp.set(true); } catch (e) { /* gone */ } }
      }
      stats.collected = 0; streak = 0;
    },
    update(dt, t) {
      t0 = t; const car = (ctx.focus || ctx.vehicle.state).position, cx = car.x, cy = car.y, cz = car.z;
      const foot = !!(ctx.player && ctx.player.state && ctx.player.state.mode === "foot"), reach2 = foot ? 3.2 : 11.5;     // a walker has to come close
      for (let k = 0; k < items.length; k++) {
        const it = items[k]; if (!it.alive) continue;
        if (it.loose && it.fly < 0 && (it.vx || it.vy || it.vz)) {   // thrown coin: simple ballistics with a bounce, then it settles into the normal bobbing pose
          it.vy -= 14 * dt; it.x += it.vx * dt; it.y += it.vy * dt; it.z += it.vz * dt;
          const gy = H(it.x, it.z) + 0.55; if (it.y < gy) { it.y = gy; if (it.vy < -2) { it.vy *= -0.45; it.vx *= 0.6; it.vz *= 0.6; } else { it.vx = it.vy = it.vz = 0; it.y = H(it.x, it.z) + 0.95; } }
          setM(it, it.x, it.y, it.z, 1); continue;
        }
        if (it.fly >= 0) {   // flying into the player
          it.fly += dt; const u = Math.min(1, it.fly / it.dur), e = u * u * (3 - 2 * u);
          setM(it, it.fx0 + (cx - it.fx0) * e, it.fy0 + (cy + 0.4 - it.fy0) * e, it.fz0 + (cz - it.fz0) * e, 1 - 0.55 * e);
          if (u >= 1) doCollect(it, t);
          continue;
        }
        const dx = it.x - cx, dz = it.z - cz; if (dx > 3.4 || dx < -3.4 || dz > 3.4 || dz < -3.4) continue;
        const dy = it.y - cy; if (dx * dx + dz * dz < reach2 && dy > (foot ? -1.6 : -2.6) && dy < (foot ? 1.9 : 3.2)) { it.fly = 0; it.fx0 = it.x; it.fy0 = it.y; it.fz0 = it.z; it.dur = 0.1 + Math.sqrt(dx * dx + dz * dz) * 0.035; }
      }
      for (const kd in sets) { const S = sets[kd]; if (S.dirty) { S.mesh.instanceMatrix.needsUpdate = true; S.dirty = false; } }
    },
    dispose() {},
  };
  kit.on("progress:reset", () => api.resetAll());
  return api;
}

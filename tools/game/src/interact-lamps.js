// Lamp posts you light by driving past (`lamp:lit`, then a real lamp through ctx.atmosphere.lamps) and little roadside shrines whose
// bell chimes when you pass (`bell {kind:"shrine"}`). (owner: interactions agent)
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { TAU, clamp } from "./interact-kit.js";

const cA = new THREE.Color();

export function createLamps(kit, stats, collect) {
  const { ctx, H, rng, mats } = kit, RAP = kit.RAPIER, CD = RAP.ColliderDesc, m4 = kit.mat4;
  const fx = () => kit.fx;
  const posts = [], shrines = [];
  let nowT = 0;

  // ------------------------------------------------------------------ lamp posts
  const postGeo = kit.merged([
    { g: new RoundedBoxGeometry(0.62, 0.34, 0.62, 2, 0.05), c: 0x7a7466, m: m4(0, 0.17, 0) },
    { g: new THREE.CylinderGeometry(0.1, 0.15, 2.5, 8), c: (x, y) => cA.setHex(0x23262b).lerp(cA.clone().setHex(0x3a3f47), clamp(y / 2.6, 0, 1)), m: m4(0, 1.5, 0) },
    { g: new THREE.TorusGeometry(0.15, 0.04, 5, 10).rotateX(Math.PI / 2), c: 0xc79a3b, m: m4(0, 0.7, 0) },
    { g: new THREE.TorusGeometry(0.15, 0.04, 5, 10).rotateX(Math.PI / 2), c: 0xc79a3b, m: m4(0, 2.2, 0) },
    { g: kit.lathe([[0, 0], [0.12, 0], [0.26, 0.06], [0.32, 0.16], [0.28, 0.2], [0.2, 0.14], [0, 0.12]], 12), c: 0xc79a3b, m: m4(0, 2.78, 0) },
    { g: new THREE.ConeGeometry(0.34, 0.34, 6), c: 0x2b2b2b, m: m4(0, 3.52, 0) },
    ...[0, 1, 2, 3].map((k) => ({ g: new THREE.CylinderGeometry(0.025, 0.025, 0.6, 5), c: 0xc79a3b, m: m4(Math.cos(k * Math.PI / 2) * 0.27, 3.2, Math.sin(k * Math.PI / 2) * 0.27) })),
  ]);
  const postSet = new THREE.InstancedMesh(postGeo, mats.brass, 64); postSet.count = 0; postSet.castShadow = true; postSet.frustumCulled = false; kit.group.add(postSet);
  const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1);
  const buildPosts = () => {
    const spacing = 21;
    for (const pa of kit.paths) {
      if (pa.w < 5) continue; let side = rng() < 0.5 ? 1 : -1;
      for (let s = 10 + rng() * 8; s < pa.len - 8; s += spacing + rng() * 5) {
        const c = kit.pathAt(pa, s), d = pa.w / 2 + 1.0, x = c.x - c.tz * side * d, z = c.z + c.tx * side * d; side = -side;
        if (posts.length >= 64 || !kit.free(x, z, 0.8, { slope: 0.7, onRoad: true, inZone: true }) || posts.some((q) => Math.hypot(q.x - x, q.z - z) < 13)) continue;
        // keep it off the road surface itself (the world's road edge may be wider than the nominal width)
        const y = H(x, z), i = posts.length; _p.set(x, y, z); _q.setFromAxisAngle(_s.set(0, 1, 0), rng() * TAU); _s.set(1, 1, 1); _m.compose(_p, _q, _s); postSet.setMatrixAt(i, _m);
        kit.addStatic(CD.cylinder(1.5, 0.22).setTranslation(x, y + 1.5, z).setFriction(0.4), "lantern");
        posts.push({ x, y, z, lit: false, flame: fx().flames.add(x, y + 2.85, z, 1.15, false), lamp: null, t: 0 });
      }
    }
    postSet.count = posts.length; postSet.instanceMatrix.needsUpdate = true; stats.lampsTotal = posts.length;
  };
  buildPosts();
  const light = (P) => {
    P.lit = true; stats.lampsLit++;
    fx().flames.set(P.flame, true);
    P.lamp = kit.lamp({ position: new THREE.Vector3(P.x, P.y + 3.05, P.z), color: 0xffb347, intensity: 1.15, distance: 13, flicker: 0.42, glow: 1.1 });
    const f = fx(); f.sparks(P.x, P.y + 2.9, P.z, 16, { color: 0xffc060, speed: 2.6, up: 2.2, size: 0.2, life: 0.9, gravity: 1.5 });
    f.ring(P.x, P.y, P.z, { color: 0xffb040, r0: 0.3, r1: 4.2, w: 0.3, life: 0.9, intensity: 1.2 });
    f.flash(P.x, P.y + 3.0, P.z, { color: 0xffc27a, size: 2.4, life: 0.35 });
    ctx.events.emit("lamp:lit", { x: P.x, y: P.y + 3, z: P.z });
  };

  // ------------------------------------------------------------------ shrines
  const nearestRoadDir = (x, z) => {   // unit vector from (x,z) toward the closest road point
    let best = 1e9, vx = 0, vz = 1;
    for (const s of kit.roads) { const px = x - s.ax, pz = z - s.az, t = clamp(px * s.tx + pz * s.tz, 0, s.len), qx = s.ax + s.tx * t - x, qz = s.az + s.tz * t - z, d = Math.hypot(qx, qz); if (d < best) { best = d; vx = qx / (d || 1); vz = qz / (d || 1); } }
    return [vx, vz];
  };
  const stoneC = kit.stoneCol(11.7, 0x9a9484, 0x4a6a38, 0.5);
  const bellG = kit.merged([{ g: kit.lathe([[0, 0.5], [0.1, 0.5], [0.22, 0.4], [0.3, 0.1], [0.38, -0.2], [0.4, -0.25], [0.34, -0.25], [0.2, -0.1], [0, 0.3]], 12), c: 0xd9a441 }, { g: new THREE.SphereGeometry(0.07, 6, 4), c: 0xf2cf6a, m: m4(0, -0.22, 0) }]);
  const buildShrine = (sp) => {
    const [fx_, fz_] = nearestRoadDir(sp.x, sp.z), th = Math.atan2(fx_, fz_), y0 = kit.footprint(sp.x, sp.z, 1.6).max + 0.03;
    const Mg = new THREE.Matrix4().makeTranslation(sp.x, y0, sp.z).multiply(new THREE.Matrix4().makeRotationY(th));
    const sc = (x, y, z) => stoneC(x - sp.x, y - y0, z - sp.z), parts = [], paint = [];
    parts.push({ g: new RoundedBoxGeometry(2.0, 0.3, 1.8, 2, 0.05), c: sc, m: Mg.clone().multiply(m4(0, 0.15, 0)) }, { g: new RoundedBoxGeometry(1.6, 0.4, 1.4, 2, 0.05), c: sc, m: Mg.clone().multiply(m4(0, 0.5, 0)) });
    // body with a niche, then a tapering tower of slabs (shikhara) with an amalaka disc and a finial
    parts.push({ g: new RoundedBoxGeometry(1.3, 1.1, 1.1, 2, 0.05), c: sc, m: Mg.clone().multiply(m4(0, 1.25, -0.08)) });
    for (let k = 0; k < 5; k++) { const w = 1.15 - k * 0.19; parts.push({ g: new RoundedBoxGeometry(w, 0.3, w * 0.92, 1, 0.03), c: sc, m: Mg.clone().multiply(m4(0, 2.0 + k * 0.28, -0.08)) }); }
    parts.push({ g: new THREE.CylinderGeometry(0.3, 0.3, 0.12, 10), c: 0xc9b98a, m: Mg.clone().multiply(m4(0, 3.5, -0.08)) });
    paint.push({ g: new THREE.ConeGeometry(0.14, 0.6, 8), c: 0xc2271a, m: Mg.clone().multiply(m4(0, 3.9, -0.08)) }, { g: new THREE.BoxGeometry(0.72, 0.9, 0.12), c: 0x14100a, m: Mg.clone().multiply(m4(0, 1.22, 0.5)) });   // dark niche
    // bracket for the little bell
    parts.push({ g: new THREE.BoxGeometry(0.08, 0.08, 0.7), c: 0x2b2b2b, m: Mg.clone().multiply(m4(0.55, 2.15, 0.7)) }, { g: new THREE.BoxGeometry(0.08, 1.1, 0.08), c: 0x2b2b2b, m: Mg.clone().multiply(m4(0.55, 1.65, 1.0)) });
    kit.deco.add("stone", parts, sp.x, sp.z); kit.deco.add("paint", paint, sp.x, sp.z);
    const q = { x: 0, y: Math.sin(th / 2), z: 0, w: Math.cos(th / 2) };
    kit.addStatic(CD.cuboid(1.0, 0.4, 0.9).setTranslation(sp.x, y0 + 0.4, sp.z).setRotation(q), "stone"); kit.addStatic(CD.cuboid(0.65, 1.2, 0.55).setTranslation(sp.x, y0 + 1.45, sp.z).setRotation(q), "stone");
    const W = (lx, lz) => [sp.x + lx * Math.cos(th) + lz * Math.sin(th), sp.z - lx * Math.sin(th) + lz * Math.cos(th)];
    const [nx, nz] = W(0, 0.5), [bx, bz] = W(0.55, 1.0);
    const bell = new THREE.Mesh(bellG, mats.brass); bell.position.set(bx, y0 + 2.05, bz); bell.castShadow = true; bell.scale.setScalar(0.9); kit.group.add(bell);
    const flame = fx().flames.add(nx, y0 + 1.0, nz, 1.5);
    kit.lamp({ position: new THREE.Vector3(nx + Math.sin(th) * 0.4, y0 + 1.3, nz + Math.cos(th) * 0.4), color: 0xffa030, intensity: 0.9, distance: 8, flicker: 0.5, glow: 0.8 });
    shrines.push({ id: "shrine-" + shrines.length, x: sp.x, z: sp.z, y: y0, bell, bx, bz, cool: 0, swing: 0, t: 0, flame, th, note: shrines.length });
    kit.claim(sp.x, sp.z, 2.6);
  };
  for (let k = 0, tries = 0; k < 4 && tries < 40; tries++) {
    const sp = kit.findSpot({ r: 2.2, road: "beside", gap: 0.6, slope: 0.3, tries: 50 }); if (!sp) continue;
    if (shrines.some((s) => Math.hypot(s.x - sp.x, s.z - sp.z) < 55)) continue; buildShrine(sp); k++;
    collect.ground("coin", sp.x + 1.5, sp.z + 1.5);
  }

  kit.on("progress:reset", () => { for (const P of posts) if (P.lit) { P.lit = false; fx().flames.set(P.flame, false); if (P.lamp) { kit.unlamp(P.lamp); P.lamp = null; } } stats.lampsLit = 0; });

  return {
    posts, shrines,
    update(dt, t) {
      nowT = t; const st = ctx.focus || ctx.vehicle.state, cx = st.position.x, cz = st.position.z, sp = st.speedMs;
      for (const P of posts) {
        if (P.lit) continue; const dx = P.x - cx; if (dx > 8 || dx < -8) continue; const dz = P.z - cz;
        if (dx * dx + dz * dz < 56 && sp > 1.5) light(P);
      }
      for (const S of shrines) {
        S.cool = Math.max(0, S.cool - dt); S.t += dt;
        const dx = S.x - cx, dz = S.z - cz;
        if (S.cool <= 0 && dx * dx + dz * dz < 30 && sp > 1.9) {
          S.cool = 7; S.swing = 1; S.t = 0; const f = fx();
          ctx.events.emit("bell", { id: S.id, kind: "shrine", x: S.bx, y: S.y + 2.0, z: S.bz, strength: 0.42, pitch: 1.5 + (S.note % 4) * 0.25 });
          f.sparks(S.bx, S.y + 2.0, S.bz, 10, { color: 0xffd060, speed: 1.8, up: 1, size: 0.16, life: 0.8, gravity: 1 }); f.ring(S.x, S.y, S.z, { color: 0xffc060, r0: 0.6, r1: 3.4, w: 0.25, life: 1.0, intensity: 1.1 });
          f.petals(S.x, S.y + 1.4, S.z, 8, { spread: 1.2, up: 2.2, scale: 0.7 });
        }
        if (S.swing > 0.002) { S.swing *= Math.exp(-dt * 1.3); const a = S.swing * 0.7 * Math.sin(S.t * 9); S.bell.rotation.set(a * Math.cos(S.th), 0, a * Math.sin(S.th)); }
      }
    },
    dispose() {},
  };
}

// Temple bells, gongs and swinging lanterns (owner: interactions agent). Real Rapier pendulums on joints: the car shoves them, they swing and ring
// (`bell {id,x,y,z,strength}`) with a clapper tap at each swing extreme while the amplitude lasts. Bells hang in stone gates ON the road.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { TAU, clamp, yawQ } from "./interact-kit.js";

const cA = new THREE.Color(), cB = new THREE.Color();

export function createBells(kit, stats, collect) {
  const { ctx, H, rng, mats } = kit, RAP = kit.RAPIER, CD = RAP.ColliderDesc, m4 = kit.mat4;
  const fx = () => kit.fx;
  const bells = [], lanterns = [];
  let nowT = 0, idn = 0;
  const _q = new THREE.Quaternion(), _qi = new THREE.Quaternion(), _qy = new THREE.Quaternion(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _m = new THREE.Matrix4();
  const stoneW = (x, z, y0, seed) => { const f = kit.stoneCol(seed); return (px, py, pz) => f(px - x, py - y0, pz - z); };

  // ---- shared geometry
  const bellGeo = (() => {
    const outer = kit.spline([[0.14, 1.0], [0.34, 0.9], [0.52, 0.66], [0.6, 0.2], [0.72, -0.4], [0.92, -0.86], [1.0, -0.96]], 34);
    const prof = [[0, 1.05], [0.07, 1.06], ...outer, [1.03, -1.0], [0.9, -1.0], [0.8, -0.9], [0.5, -0.3], [0.38, 0.55], [0, 0.7]];
    const g = kit.lathe(prof, 28);
    const parts = [{ g, c: (x, y) => { cA.setHex(0xc79a3b); const band = (yy, w) => Math.abs(y - yy) < w; if (band(0.52, 0.035) || band(-0.05, 0.035) || band(-0.62, 0.05) || y < -0.93) cA.setHex(0xf2cf6a); else if (y > 0.9) cA.setHex(0x8a6a22); return cA; } },
      { g: new THREE.TorusGeometry(0.16, 0.05, 6, 14), c: 0xe0b04a, m: m4(0, 1.13, 0, Math.PI / 2, 0, 0) }];
    return kit.merged(parts);
  })();
  const gongGeo = kit.merged([
    { g: new THREE.CylinderGeometry(0.92, 0.92, 0.1, 40).rotateX(Math.PI / 2), c: (x, y, z) => { const r = Math.hypot(x, y); cA.setHex(0xb9892f).multiplyScalar(0.82 + 0.22 * Math.cos(r * 26)); if (r > 0.82) cA.setHex(0xe9c15a); return cA; } },
    { g: new THREE.TorusGeometry(0.9, 0.07, 8, 40), c: 0xf0cd68 },
    { g: new THREE.SphereGeometry(0.3, 14, 8).scale(1, 1, 0.45), c: 0xf4d880, m: m4(0, 0, 0.06) }, { g: new THREE.SphereGeometry(0.3, 14, 8).scale(1, 1, 0.45), c: 0xf4d880, m: m4(0, 0, -0.06) },
    { g: new THREE.TorusGeometry(0.1, 0.03, 5, 10), c: 0x6a4a18, m: m4(0, 0.97, 0, Math.PI / 2, 0, 0) },
  ]);
  const lanternGeo = kit.merged([
    { g: new THREE.IcosahedronGeometry(0.34, 1).scale(1, 1.15, 1), c: (x, y, z) => { const k = 0.7 + 0.5 * Math.abs(Math.sin(Math.atan2(z, x) * 5)); cA.setRGB(2.5 * k, 1.15 * k, 0.28); return cA; } },
    { g: new THREE.ConeGeometry(0.13, 0.2, 8), c: 0x6a4a18, m: m4(0, 0.46, 0) }, { g: new THREE.ConeGeometry(0.1, 0.35, 8).rotateX(Math.PI), c: 0xc2271a, m: m4(0, -0.5, 0) },
  ]);
  const chainGeo = kit.own(new THREE.CylinderGeometry(0.025, 0.025, 1, 5)), chainMat = kit.own(new THREE.MeshStandardMaterial({ color: 0x3a3226, roughness: 0.5, metalness: 0.6 }));
  const chains = new THREE.InstancedMesh(chainGeo, chainMat, 24); chains.count = 0; chains.frustumCulled = false; chains.instanceMatrix.setUsage(THREE.DynamicDrawUsage); kit.group.add(chains);
  const chainList = [];   // {fx,fy,fz, body, ay} pivot world pos + lantern/bell body + anchor offset up the body

  // ---- a stone gate straddling the road. variant: "bell" | "gong" | "lanterns". Local frame: forward = -Z, origin = ground centre.
  const buildGate = (sp, variant) => {
    const th = sp.yaw, fp = kit.footprint(sp.x, sp.z, 3.2), y0 = fp.max + 0.04, half = variant === "lanterns" ? 3.0 : 2.45, ph = variant === "bell" ? 3.95 : variant === "gong" ? 3.5 : 3.55;
    const W = (lx, lz) => [sp.x + lx * Math.cos(th) + lz * Math.sin(th), sp.z - lx * Math.sin(th) + lz * Math.cos(th)];
    const Mg = new THREE.Matrix4().makeTranslation(sp.x, y0, sp.z).multiply(new THREE.Matrix4().makeRotationY(th));
    const sc = stoneW(sp.x, sp.z, y0, sp.x * 0.13);
    const stone = [], wood = [], paint = [];
    for (const sg of [-1, 1]) {
      const x = sg * half;
      stone.push({ g: new RoundedBoxGeometry(1.1, 0.4, 1.1, 2, 0.05), c: sc, m: Mg.clone().multiply(m4(x, 0.2 - 0.3, 0)) }, { g: new RoundedBoxGeometry(0.76, ph, 0.76, 2, 0.06), c: sc, m: Mg.clone().multiply(m4(x, ph / 2, 0)) },
        { g: new RoundedBoxGeometry(1.0, 0.3, 1.0, 2, 0.05), c: sc, m: Mg.clone().multiply(m4(x, ph + 0.1, 0)) }, { g: new THREE.ConeGeometry(0.34, 0.6, 4).rotateY(Math.PI / 4), c: 0xff8a1f, m: Mg.clone().multiply(m4(x, ph + 0.55, 0)) });
      const [wx, wz] = W(x, 0); kit.addStatic(CD.cuboid(0.55, ph / 2 + 0.2, 0.55).setTranslation(wx, y0 + ph / 2 - 0.1, wz).setRotation(yawQ(th)).setFriction(0.5), "stone");
    }
    wood.push({ g: new RoundedBoxGeometry(half * 2 + 1.4, 0.5, 0.85, 2, 0.05), c: (x, y, z) => { cA.setHex(0x6a4424).multiplyScalar(0.85 + 0.2 * Math.sin(x * 9)); return cA; }, m: Mg.clone().multiply(m4(0, ph + 0.05 + 0.0, 0)) });
    paint.push({ g: new THREE.BoxGeometry(half * 2 + 1.6, 0.1, 1.2), c: (x) => (Math.floor(x * 1.4) & 1 ? 0xc2271a : 0xefe9d6), m: Mg.clone().multiply(m4(0, ph + 0.37, 0)) });
    kit.deco.add("stone", stone, sp.x, sp.z); kit.deco.add("wood", wood, sp.x, sp.z); kit.deco.add("paint", paint, sp.x, sp.z);
    kit.claim(sp.x, sp.z, half + 2.5);
    return { th, y0, half, ph, W, q: yawQ(th) };
  };

  const buildBell = (sp) => {
    const g = buildGate(sp, "bell"), pivotY = g.y0 + g.ph - 0.3, Lp = 1.5, comY = pivotY - Lp, id = "bell-" + (idn++);
    const [px, pz] = g.W(0, 0), q = g.q;
    // hook + chain stub (decor)
    kit.deco.add("brass", [{ g: new THREE.CylinderGeometry(0.05, 0.05, 0.5, 6), c: 0x8a6a22, m: m4(px, pivotY + 0.05, pz) }], px, pz);
    const fixed = kit.fixedBody(px, pivotY, pz, q);
    const pts = []; for (let k = 0; k < 14; k++) { const a = (k / 14) * TAU; pts.push(Math.cos(a) * 0.95, -0.95, Math.sin(a) * 0.95, Math.cos(a) * 0.42, 0.55, Math.sin(a) * 0.42); }
    const hull = CD.convexHull(new Float32Array(pts)); if (!hull) return;
    const r = kit.dynBody(hull, { x: px, y: comY, z: pz, q, mass: 520, ld: 0.05, ad: 0.32, kind: "bell", friction: 0.4, rest: 0.25, sleep: true });
    const jd = RAP.JointData.revolute({ x: 0, y: 0, z: 0 }, { x: 0, y: Lp, z: 0 }, { x: 1, y: 0, z: 0 }); jd.limitsEnabled = true; jd.limits = [-0.95, 0.95]; kit.joint(jd, fixed, r.body);
    const mesh = new THREE.Mesh(bellGeo, mats.brass); mesh.castShadow = true; mesh.receiveShadow = true; kit.group.add(mesh);
    const lp = kit.lamp({ position: new THREE.Vector3(px, g.y0 + 1.2, pz), color: 0xffb040, intensity: 1.0, distance: 9, flicker: 0.35, glow: 0.8 }); void lp;
    for (const sgn of [-1, 1]) { const [lx, lz] = g.W(sgn * (g.half + 0.9), 0); fx().flames.add(lx, g.y0 + 0.35, lz, 1.3); kit.lamp({ position: new THREE.Vector3(lx, g.y0 + 0.6, lz), color: 0xffa030, intensity: 0.7, distance: 6, flicker: 0.5, glow: 0.7 }); kit.deco.add("clay", [{ g: kit.lathe([[0, 0], [0.12, 0], [0.2, 0.08], [0.2, 0.25], [0, 0.22]], 10), c: 0xb8582e, m: m4(lx, g.y0 + 0.12, lz) }], lx, lz); }
    bells.push({ id, kind: "bell", body: r.body, mesh, x: px, y: comY, z: pz, q, th: g.th, ax: Math.cos(g.th), az: -Math.sin(g.th), w0: 0, ang0: 0, last: -9, tap: -9, y0: g.y0, hang: Lp });
    collect.ground("coin", sp.x + sp.tx * 5, sp.z + sp.tz * 5); collect.ground("coin", sp.x + sp.tx * 7.4, sp.z + sp.tz * 7.4); collect.ground("coin", sp.x - sp.tx * 5, sp.z - sp.tz * 5); collect.ground("coin", sp.x - sp.tx * 7.4, sp.z - sp.tz * 7.4);
  };

  const buildGong = (sp) => {
    const g = buildGate(sp, "gong"), pivotY = g.y0 + g.ph - 0.25, R = 0.92, rope = 0.42, comY = pivotY - rope - R, id = "gong-" + (idn++);
    const [px, pz] = g.W(0, 0), q = g.q, qx = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
    const fixed = kit.fixedBody(px, pivotY, pz, q);
    const disc = CD.cylinder(0.06, R).setRotation({ x: qx.x, y: qx.y, z: qx.z, w: qx.w });
    const r = kit.dynBody(disc, { x: px, y: comY, z: pz, q, mass: 110, ld: 0.08, ad: 0.9, kind: "bell", friction: 0.3, rest: 0.35, sleep: true });
    const jd = RAP.JointData.spherical({ x: 0, y: 0, z: 0 }, { x: 0, y: R + rope, z: 0 }); kit.joint(jd, fixed, r.body);
    const mesh = new THREE.Mesh(gongGeo, mats.brass); mesh.castShadow = true; kit.group.add(mesh);
    const lp = kit.lamp({ position: new THREE.Vector3(px, g.y0 + 2.2, pz + 0.0), color: 0xffb040, intensity: 0.9, distance: 8, flicker: 0.3, glow: 0.7 }); void lp;
    chainList.push({ fx: px, fy: pivotY, fz: pz, body: r.body, up: R + rope, off: 0 });
    bells.push({ id, kind: "gong", body: r.body, mesh, x: px, y: comY, z: pz, q, th: g.th, last: -9, pv: null, y0: g.y0 });
    collect.ground("marigold", sp.x + sp.tx * 5.5, sp.z + sp.tz * 5.5); collect.ground("marigold", sp.x - sp.tx * 5.5, sp.z - sp.tz * 5.5);
  };

  const buildLanterns = (sp) => {
    const g = buildGate(sp, "lanterns"), pivotY = g.y0 + g.ph - 0.3, chain = 1.55, comY = pivotY - chain, q = g.q;
    const set = kit.propSet(lanternGeo, mats.glow, 12);
    for (let k = -1; k <= 1; k++) {
      const [px, pz] = g.W(k * 1.7, 0), fixed = kit.fixedBody(px, pivotY, pz, q);
      const r = kit.dynBody(CD.ball(0.34), { x: px, y: comY, z: pz, q, mass: 7, ld: 0.05, ad: 0.25, kind: "lantern", friction: 0.3, rest: 0.4, sleep: true });
      kit.joint(RAP.JointData.spherical({ x: 0, y: 0, z: 0 }, { x: 0, y: chain + 0.0, z: 0 }), fixed, r.body);
      const it = set.add(r.body, { sx: 1, sy: 1, sz: 1 }); lanterns.push({ set, it, body: r.body, x: px, y: comY, z: pz, last: -9 });
      chainList.push({ fx: px, fy: pivotY, fz: pz, body: r.body, up: chain, off: 0 });
      kit.lamp({ position: new THREE.Vector3(px, comY + 0.1, pz), color: 0xffa030, intensity: 0.9, distance: 8, flicker: 0.5, glow: 1.0 });
    }
    lanternSets.push(set);
    collect.ground("coin", sp.x + sp.tx * 5, sp.z + sp.tz * 5); collect.ground("coin", sp.x - sp.tx * 5, sp.z - sp.tz * 5);
  };
  const lanternSets = [];

  // ---- placement: bells + gong + lantern arch along the roads, well apart
  const placed = [];
  const place = (fn, o, minD) => { for (let t = 0; t < 40; t++) { const sp = kit.roadSpot(o); if (!sp) continue; if (placed.some((p) => Math.hypot(p.x - sp.x, p.z - sp.z) < minD)) continue; placed.push(sp); fn(sp); return true; } return false; };
  place(buildBell, { r: 3.6, runway: 4, minW: 6 }, 50); place(buildBell, { r: 3.6, runway: 4, minW: 6 }, 50);
  place(buildGong, { r: 3.4, runway: 4, minW: 6 }, 50);
  place(buildLanterns, { r: 4, runway: 4, minW: 6.5 }, 40); place(buildLanterns, { r: 4, runway: 4, minW: 6.5 }, 40);

  // ---- per frame
  const strike = (b, strength, x, y, z) => {
    b.last = nowT; const s = clamp(strength, 0.15, 1.5), f = fx();
    ctx.events.emit("bell", { id: b.id, kind: b.kind, x, y, z, strength: s });
    f.sparks(x, y, z, Math.round(8 + s * 10), { color: 0xffd060, speed: 2.4 + s * 1.5, up: 1, size: 0.2, life: 0.9, gravity: 1.5 });
    f.ring(x, b.y0 + 0.05, z, { color: 0xffc060, r0: 0.8, r1: 4 + s * 3, w: 0.35, life: 1.2, intensity: 1.0 + s });
    if (s > 0.6) f.flash(x, y, z, { color: 0xffd27a, size: 2.4, life: 0.3, alpha: 0.5 });
  };
  const upd = {
    bell(b, dt) {
      const t = b.body.translation(), r = b.body.rotation(), av = b.body.angvel();
      _q.set(r.x, r.y, r.z, r.w); b.mesh.position.set(t.x, t.y, t.z); b.mesh.quaternion.copy(_q);
      _qy.set(b.q.x, b.q.y, b.q.z, b.q.w); _qi.copy(_qy).invert(); _qi.multiply(_q);
      const ang = 2 * Math.atan2(_qi.x, _qi.w), w = av.x * b.ax + av.z * b.az;   // swing angle and angular speed about the gate's X axis
      if (b.w0 !== undefined) {
        const dw = Math.abs(w - b.w0);
        if (dw > 1.0 && nowT - b.last > 0.3) strike(b, dw / 3.2, t.x, t.y - 0.6, t.z);
        else if (b.w0 * w < 0 && Math.abs(ang) > 0.13 && nowT - b.last > 0.55) strike(b, Math.abs(ang) * 0.85, t.x, t.y - 0.6, t.z);
      }
      b.w0 = w; b.ang0 = ang;
    },
    gong(b) {
      const t = b.body.translation(), r = b.body.rotation(), v = b.body.linvel();
      _q.set(r.x, r.y, r.z, r.w); b.mesh.position.set(t.x, t.y, t.z); b.mesh.quaternion.copy(_q);
      if (b.pv) { const dv = Math.hypot(v.x - b.pv.x, v.y - b.pv.y, v.z - b.pv.z); if (dv > 0.9 && nowT - b.last > 0.3) strike(b, dv / 3.6, t.x, t.y, t.z); } else b.pv = { x: 0, y: 0, z: 0 };
      b.pv.x = v.x; b.pv.y = v.y; b.pv.z = v.z;
    },
  };
  const _up = new THREE.Vector3(0, 1, 0), _dir = new THREE.Vector3();
  return {
    bells, lanterns,
    update(dt, t) {
      nowT = t; for (const b of bells) upd[b.kind](b, dt);
      for (const s of lanternSets) s.update(dt);
      // chains between the pivots and the bodies (only for bodies that are awake or just stopped)
      let n = 0;
      for (const c of chainList) {
        const bt = c.body.translation(), br = c.body.rotation(); _q.set(br.x, br.y, br.z, br.w); _v.set(0, c.up, 0).applyQuaternion(_q).add(_p.set(bt.x, bt.y, bt.z));   // anchor on the body (top)
        _dir.set(c.fx - _v.x, c.fy - _v.y, c.fz - _v.z); const len = _dir.length(); if (len < 1e-3) continue; _dir.multiplyScalar(1 / len);
        _qy.setFromUnitVectors(_up, _dir); _p.set((c.fx + _v.x) / 2, (c.fy + _v.y) / 2, (c.fz + _v.z) / 2); _s.set(1, len, 1); _m.compose(_p, _qy, _s); chains.setMatrixAt(n++, _m);
      }
      chains.count = n; chains.instanceMatrix.needsUpdate = true;
    },
    dispose() {},
  };
}

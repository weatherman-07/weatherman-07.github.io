// Puppet kit (owner: life agent). Every pedestrian / animal is a small articulated rig of primitive "toy" shapes. All rigs share a
// handful of unit-sized geometries; each shape+material pair is ONE InstancedMesh, so the whole crowd costs ~15 draw calls.
// Joints are posed procedurally on the CPU (Euler rotations, affine 4x4 maths straight into typed arrays, no allocations per frame)
// and every part writes its world matrix into its instance slot.
//
//   const b = rig();  const hips = b.J("hips", 0, [0, .6, 0]);  b.P(hips, "pill", "m", [0, .3, 0], [.3, .6, .2], null, "top");
//   const spec = compile(b);  const pup = kit.spawn(spec, { top: 0xff8a1f });  kit.finalize();   // then per frame: pup.resetPose(); ...; pup.write();
//
// Shapes are baked to a unit bounding box (size = real extents). Pools: "m" matte, "g" brass/metal, "e" emissive (HDR colours bloom).
// Colours are palette tokens ("skin", "top*0.8") or hex numbers; the instance colour tints a baked vertical gradient (fake AO).
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// ------------------------------------------------------------------------------------------------ affine 4x4 maths (column-major)
// o[p..p+15] = T(px,py,pz) * Ry(ry) * Rx(rx) * Rz(rz) * S(sx,sy,sz)
export function compose(o, p, px, py, pz, rx, ry, rz, sx, sy, sz) {
  const cx = Math.cos(rx), sxn = Math.sin(rx), cy = Math.cos(ry), syn = Math.sin(ry), cz = Math.cos(rz), szn = Math.sin(rz);
  o[p] = (cy * cz + syn * sxn * szn) * sx; o[p + 1] = cx * szn * sx; o[p + 2] = (-syn * cz + cy * sxn * szn) * sx; o[p + 3] = 0;
  o[p + 4] = (-cy * szn + syn * sxn * cz) * sy; o[p + 5] = cx * cz * sy; o[p + 6] = (syn * szn + cy * sxn * cz) * sy; o[p + 7] = 0;
  o[p + 8] = syn * cx * sz; o[p + 9] = -sxn * sz; o[p + 10] = cy * cx * sz; o[p + 11] = 0;
  o[p + 12] = px; o[p + 13] = py; o[p + 14] = pz; o[p + 15] = 1;
}
// o = a * b (both affine)
export function mul(o, po, a, pa, b, pb) {
  const a00 = a[pa], a10 = a[pa + 1], a20 = a[pa + 2], a01 = a[pa + 4], a11 = a[pa + 5], a21 = a[pa + 6], a02 = a[pa + 8], a12 = a[pa + 9], a22 = a[pa + 10], ax = a[pa + 12], ay = a[pa + 13], az = a[pa + 14];
  const b00 = b[pb], b10 = b[pb + 1], b20 = b[pb + 2], b01 = b[pb + 4], b11 = b[pb + 5], b21 = b[pb + 6], b02 = b[pb + 8], b12 = b[pb + 9], b22 = b[pb + 10], bx = b[pb + 12], by = b[pb + 13], bz = b[pb + 14];
  o[po] = a00 * b00 + a01 * b10 + a02 * b20; o[po + 1] = a10 * b00 + a11 * b10 + a12 * b20; o[po + 2] = a20 * b00 + a21 * b10 + a22 * b20; o[po + 3] = 0;
  o[po + 4] = a00 * b01 + a01 * b11 + a02 * b21; o[po + 5] = a10 * b01 + a11 * b11 + a12 * b21; o[po + 6] = a20 * b01 + a21 * b11 + a22 * b21; o[po + 7] = 0;
  o[po + 8] = a00 * b02 + a01 * b12 + a02 * b22; o[po + 9] = a10 * b02 + a11 * b12 + a12 * b22; o[po + 10] = a20 * b02 + a21 * b12 + a22 * b22; o[po + 11] = 0;
  o[po + 12] = a00 * bx + a01 * by + a02 * bz + ax; o[po + 13] = a10 * bx + a11 * by + a12 * bz + ay; o[po + 14] = a20 * bx + a21 * by + a22 * bz + az; o[po + 15] = 1;
}
const zero16 = (a, o) => { for (let k = 0; k < 16; k++) a[o + k] = 0; };

// ------------------------------------------------------------------------------------------------ shapes
function unit(g) {            // centre + scale to a unit cube so `size` means real extents
  g.computeBoundingBox(); const b = g.boundingBox;
  g.translate(-(b.max.x + b.min.x) / 2, -(b.max.y + b.min.y) / 2, -(b.max.z + b.min.z) / 2);
  g.scale(1 / Math.max(1e-5, b.max.x - b.min.x), 1 / Math.max(1e-5, b.max.y - b.min.y), 1 / Math.max(1e-5, b.max.z - b.min.z));
  return g;
}
function bake(g, lo) {        // vertical gradient into vertex colours: dark at the bottom, 1.0 at the top (cheap contact shadow)
  if (g.attributes.uv) g.deleteAttribute("uv");
  const pos = g.attributes.position, n = pos.count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const t = Math.min(1, Math.max(0, pos.getY(i) + 0.5)), v = lo + (1 - lo) * Math.pow(t, 0.75); col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = v; }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}
function capsule(r, len, radial) {           // lathe capsule: 5 profile segments, outward normals; far cheaper than CapsuleGeometry
  const h = len / 2, pts = [new THREE.Vector2(0, -h - r), new THREE.Vector2(r * 0.72, -h - r * 0.7), new THREE.Vector2(r, -h), new THREE.Vector2(r, h), new THREE.Vector2(r * 0.72, h + r * 0.7), new THREE.Vector2(0, h + r)];
  return new THREE.LatheGeometry(pts, radial);
}
const BUILD = {
  sphLo: () => new THREE.SphereGeometry(0.5, 6, 4),                          // 36 tris: eyes, petals, stars (auto-picked for tiny parts)
  sph: () => new THREE.SphereGeometry(0.5, 8, 5),                            // 64 tris
  sphHi: () => new THREE.SphereGeometry(0.5, 10, 7),                         // 120 tris: heads and big bodies (auto-picked)
  pill: () => capsule(0.5, 0.8, 8),                                           // aspect 1 : 1.8 (80 tris)
  pillL: () => capsule(0.5, 2.2, 6),                                          // aspect 1 : 3.2 (60 tris)
  cyl: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 8, 1),
  frus: () => new THREE.CylinderGeometry(0.3, 0.5, 1, 8, 1),                 // wide at the bottom
  cone: () => new THREE.ConeGeometry(0.5, 1, 8, 1),
  box: () => new RoundedBoxGeometry(1, 1, 1, 1, 0.14),
  boxF: () => new THREE.BoxGeometry(1, 1, 1),                                // plain box for thin plates
  tor: () => new THREE.TorusGeometry(0.38, 0.12, 4, 12).rotateX(Math.PI / 2),    // lies flat (axis +Y); size.y ~ 0.24 * size.x gives a round tube
  hemi: () => {                                                                // dome with a base disc, height == diameter when scaled by 1,1,1
    const d = new THREE.SphereGeometry(0.5, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2), c = new THREE.CircleGeometry(0.5, 8).rotateX(Math.PI / 2);
    return mergeGeometries([d, c]);
  },
};
export const SHAPES = Object.keys(BUILD);

// ------------------------------------------------------------------------------------------------ rig description
// Joints are ordered so a parent always comes before its children. Part rotations are Euler (rx, ry, rz) in the joint frame.
export function rig() {
  const b = { joints: [{ n: "root", p: -1, pos: [0, 0, 0], rot: [0, 0, 0] }], parts: [], names: { root: 0 } };
  b.J = (name, parent, pos, rot) => {
    const p = typeof parent === "string" ? b.names[parent] : parent;
    if (p === undefined || p >= b.joints.length) throw new Error("rig: bad parent for " + name);
    b.joints.push({ n: name, p, pos: pos || [0, 0, 0], rot: rot || [0, 0, 0] }); b.names[name] = b.joints.length - 1; return b.joints.length - 1;
  };
  b.P = (joint, shape, pool, pos, size, rot, color, tag) => {
    const j = typeof joint === "string" ? b.names[joint] : joint;
    if (j === undefined || !BUILD[shape]) throw new Error("rig: bad part " + shape + " on " + joint);
    const sz = size || [1, 1, 1], mx = Math.max(sz[0], sz[1], sz[2]), mn = Math.min(sz[0], sz[1], sz[2]);
    if (shape === "sph") shape = mx < 0.115 ? "sphLo" : mx >= 0.3 ? "sphHi" : "sph";
    else if (shape === "box" && mn < 0.07 && pool !== "g") shape = "boxF";
    b.parts.push({ j, shape, pool, pos: pos || [0, 0, 0], size: size || [1, 1, 1], rot: rot || [0, 0, 0], color, tag }); return b.parts.length - 1;
  };
  // a limb-like part hanging down from the joint: top at the joint, `len` long
  b.L = (joint, shape, pool, len, w, color, x = 0, z = 0, d) => b.P(joint, shape, pool, [x, -len / 2, z], [w, len, d || w], null, color);
  return b;
}
export function compile(b) {
  const nJ = b.joints.length, nP = b.parts.length;
  const spec = { nJ, nP, parent: new Int16Array(nJ), rest: new Float32Array(nJ * 3), restRot: new Float32Array(nJ * 3), pj: new Int16Array(nP), pl: new Float32Array(nP * 16), parts: b.parts, names: b.names };
  b.joints.forEach((j, i) => { spec.parent[i] = j.p; spec.rest.set(j.pos, i * 3); spec.restRot.set(j.rot, i * 3); });
  spec.tags = {};
  b.parts.forEach((p, i) => { spec.pj[i] = p.j; compose(spec.pl, i * 16, p.pos[0], p.pos[1], p.pos[2], p.rot[0], p.rot[1], p.rot[2], p.size[0], p.size[1], p.size[2]); if (p.tag) (spec.tags[p.tag] || (spec.tags[p.tag] = [])).push(i); });
  return spec;
}

// ------------------------------------------------------------------------------------------------ the kit
const _L = new Float32Array(16);
const _c = new THREE.Color();

export function createKit(ctx) {
  const level = (ctx.quality && ctx.quality.level) || "high";
  const group = new THREE.Group(); group.name = "life"; ctx.scene.add(group);
  const geos = new Map(), pools = new Map(), meshes = [], puppets = [], poolList = [];
  const lift = { value: 0.2 }, rim = { value: 0.55 };
  let finalized = false, castShadows = level !== "low";

  const patch = (mat, liftK) => {
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uLift = lift; sh.uniforms.uRim = rim;
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform float uLift;\nuniform float uRim;")
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
          { float pFr = pow( 1.0 - saturate( dot( normalize( normal ), normalize( vViewPosition ) ) ), 2.2 );
            totalEmissiveRadiance += diffuseColor.rgb * ( uLift * ${liftK.toFixed(2)} + uRim * pFr ); }`);
    };
    mat.customProgramCacheKey = () => "life-puppet-" + liftK;
    return mat;
  };
  const mats = {
    m: patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0, envMapIntensity: 0.8 }), 1),
    g: patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.9, envMapIntensity: 1.6 }), 0.5),
    e: new THREE.MeshBasicMaterial({ vertexColors: true }),
  };
  const geo = (shape, pool) => {
    const key = shape + (pool === "e" ? "!" : "");
    let g = geos.get(key); if (!g) { g = bake(unit(BUILD[shape]()), pool === "e" ? 1 : 0.62); geos.set(key, g); }
    return g;
  };

  // resolve a colour token to linear rgb (palette tokens: "skin", "skin*0.8", or a hex number)
  const colour = (tok, pal, out) => {
    let k = 1, v = tok;
    if (typeof tok === "string") { const i = tok.indexOf("*"); if (i > 0) { k = parseFloat(tok.slice(i + 1)); v = tok.slice(0, i); } v = pal && pal[v] !== undefined ? pal[v] : 0xff00ff; }
    if (v && v.isColor) out.copy(v); else out.set(v);
    return out.multiplyScalar(k);
  };

  class Puppet {
    constructor(spec, pal) {
      this.spec = spec; const nJ = spec.nJ, nP = spec.nP;
      this.pos = new Float32Array(spec.rest); this.rot = new Float32Array(spec.restRot); this.scl = new Float32Array(nJ * 3).fill(1);
      this.J = new Float32Array(nJ * 16); this.vis = new Uint8Array(nP).fill(1);
      this.slot = new Int32Array(nP); this.pool = new Array(nP);
      this.root = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, s: 1, sq: 0 };     // sq: squash (+ = flatter / wider)
      this.hidden = false;
      for (let i = 0; i < nP; i++) {
        const p = spec.parts[i], key = p.pool + p.shape;
        let P = pools.get(key); if (!P) pools.set(key, P = { pool: p.pool, shape: p.shape, n: 0, col: [], mesh: null, dirty: false });
        colour(p.color, pal, _c); P.col.push(_c.r, _c.g, _c.b);
        this.slot[i] = P.n++; this.pool[i] = P;
      }
    }
    resetPose() { this.pos.set(this.spec.rest); this.rot.set(this.spec.restRot); this.scl.fill(1); }
    j(name) { const i = this.spec.names[name]; if (i === undefined) throw new Error("no joint " + name); return i; }
    write() {
      const sp = this.spec, J = this.J, r = this.root, pos = this.pos, rot = this.rot, scl = this.scl, par = sp.parent;
      const s = r.s, sy = s * (1 - r.sq), sxz = s * (1 + r.sq * 0.5);
      compose(J, 0, r.x, r.y, r.z, r.pitch, r.yaw, r.roll, sxz, sy, sxz);
      for (let j = 1; j < sp.nJ; j++) {
        const k = j * 3;
        compose(_L, 0, pos[k], pos[k + 1], pos[k + 2], rot[k], rot[k + 1], rot[k + 2], scl[k], scl[k + 1], scl[k + 2]);
        mul(J, j * 16, J, par[j] * 16, _L, 0);
      }
      const pj = sp.pj, pl = sp.pl, vis = this.vis, slot = this.slot, pool = this.pool;
      for (let i = 0; i < sp.nP; i++) {
        const P = pool[i]; if (!P.mesh) continue;
        const arr = P.mesh.instanceMatrix.array, o = slot[i] * 16;
        if (vis[i]) mul(arr, o, J, pj[i] * 16, pl, i * 16); else zero16(arr, o);
        P.dirty = true;
      }
      this.hidden = false;
    }
    hide() {
      if (this.hidden) return; this.hidden = true;
      for (let i = 0; i < this.spec.nP; i++) { const P = this.pool[i]; if (P.mesh) { zero16(P.mesh.instanceMatrix.array, this.slot[i] * 16); P.dirty = true; } }
    }
    // world position of a joint origin (after write): used to hang bubbles / lamps / flames on hands and heads
    // show / hide every part carrying a tag (see rig().P(..., tag))
    setTag(tag, on) { const l = this.spec.tags[tag]; if (l) for (const i of l) this.vis[i] = on ? 1 : 0; }
    jointWorld(name, out) { const j = typeof name === "number" ? name : this.j(name), J = this.J; out.x = J[j * 16 + 12]; out.y = J[j * 16 + 13]; out.z = J[j * 16 + 14]; return out; }
  }

  const api = {
    group, mats, lift, rim, puppets,
    spawn(spec, pal) { if (finalized) throw new Error("kit already finalized"); const p = new Puppet(spec, pal || {}); p.setTag("stars", false); p.setTag("fold", false); puppets.push(p); return p; },
    finalize() {
      if (finalized) return; finalized = true;
      for (const P of pools.values()) {
        const mesh = new THREE.InstancedMesh(geo(P.shape, P.pool), mats[P.pool], P.n);
        mesh.instanceMatrix.array.fill(0); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(P.col), 3);
        mesh.frustumCulled = false; mesh.castShadow = P.pool !== "e" && P.shape !== "sphLo" && castShadows; mesh.receiveShadow = P.pool !== "e";
        mesh.name = "life-" + P.pool + "-" + P.shape; group.add(mesh); P.mesh = mesh; meshes.push(mesh); poolList.push(P);
      }
      for (const p of puppets) p.write();
      api.flush();
    },
    setShadows(on) { castShadows = !!on; for (const P of poolList) P.mesh.castShadow = P.pool !== "e" && P.shape !== "sphLo" && castShadows; },
    flush() { for (let i = 0; i < poolList.length; i++) { const P = poolList[i]; if (P.dirty) { P.mesh.instanceMatrix.needsUpdate = true; P.dirty = false; } } },
    // dawn dims the self-lit "toy" lift so the natural light takes over
    setLook(clearing) { lift.value = 0.2 * (1 - 0.6 * clearing); rim.value = 0.55 * (1 - 0.4 * clearing); },
    stats() { let inst = 0; for (const P of pools.values()) inst += P.n; return { meshes: meshes.length, instances: inst, puppets: puppets.length }; },
    dispose() {
      ctx.scene.remove(group);
      for (const m of meshes) m.dispose && m.dispose();
      for (const g of geos.values()) g.dispose();
      for (const m of Object.values(mats)) m.dispose();
      meshes.length = 0; poolList.length = 0; pools.clear(); geos.clear(); puppets.length = 0;
    },
  };
  return api;
}

// The auto-rickshaw model (owner: vehicle agent): chunky, toy-like, fully procedural. Yellow clear-coated body, black canvas roof, driver,
// garland, charm, bobble-head, lights. createRickshawModel() returns { root, update(frame, dt, t), honk(), setHeadlights(), anchors, dispose() }.
// Chassis frame: +Y up, the car faces -Z; ground is at y = -0.51 at rest (see vehicle-spec.js).
import * as THREE from "three";
import { Bucket, rbox, bakeAO, clamp, smooth, damp, Spring2, spanMesh, dispose } from "./vehicle-geo.js";
import { COL, makeMaterials, makeTextures, buildWheel, buildDriver, arcShape } from "./vehicle-parts.js";
import { SPEC } from "./vehicle-spec.js";

const PIV = -0.34;                                   // pivot height of the cosmetic body roll/pitch
const Y = new THREE.Color(COL.yellow), INK = new THREE.Color(COL.ink);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Euler(), _q = new THREE.Quaternion(), _m4 = new THREE.Matrix4(), _o = new THREE.Object3D(), _c = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);

// put a unit-height geometry between two points (for tubes / pillars)
function span(bucket, geo, a, b, o = {}) {
  _d.subVectors(b, a); const len = _d.length(); _q.setFromUnitVectors(UP, _d.multiplyScalar(1 / len)); _e.setFromQuaternion(_q);
  bucket.put(geo, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2, rx: _e.x, ry: _e.y, rz: _e.z, sy: len, ...o });
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const unitCyl = (r, seg = 10) => new THREE.CylinderGeometry(r, r, 1, seg);
const grp = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.set(rx, ry, rz); return g; };
const flat = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = false; m.receiveShadow = false; return m; };

function canvasTexGlow() {
  const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d"), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, "rgb(255,255,255)"); gr.addColorStop(0.35, "rgb(120,120,120)"); gr.addColorStop(1, "rgb(0,0,0)"); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; return t;
}

export function createRickshawModel(opts = {}) {
  const mats = makeMaterials(), tex = makeTextures(), own = [];            // own: extra disposables
  const root = new THREE.Group(); root.name = "rickshaw";
  const lean = grp(0, PIV, 0), body = grp(0, -PIV, 0); lean.add(body); root.add(lean);
  const anim = { uT: { value: 0 }, uA: { value: 0.01 } };                  // shared flutter uniforms (flaps, flag)
  const flutter = (mat, key, name) => { mat.customProgramCacheKey = () => "veh-" + name; mat.onBeforeCompile = (sh) => { sh.uniforms.uT = anim.uT; sh.uniforms.uA = anim.uA; sh.vertexShader = "uniform float uT; uniform float uA;\n" + sh.vertexShader.replace("#include <begin_vertex>", key); }; mat.needsUpdate = true; return mat; };
  const add = (parent, mesh) => { parent.add(mesh); return mesh; };

  // ------------------------------------------------------------------------------------------------ yellow paint
  const paint = new Bucket();
  paint.put(rbox(1.22, 0.44, 1.72, 0.13, 4), { x: 0, y: -0.06, z: 0.70, color: COL.yellow });                           // passenger tub
  paint.put(rbox(1.28, 0.74, 0.52, 0.16, 4), { x: 0, y: 0.09, z: 1.29, color: COL.yellow });                            // rear boot / engine cover
  paint.put(rbox(0.9, 0.36, 1.0, 0.15, 4), { x: 0, y: 0.47, z: -0.66, color: COL.yellow, warp: (v) => { const f = smooth(0, 0.5, -v.z); v.x *= 1 - 0.3 * f; v.y -= 0.05 * f; } });   // cowl
  paint.put(rbox(0.88, 0.62, 0.62, 0.15, 4), { x: 0, y: 0.02, z: -0.44, color: COL.yellow });                           // leg shield
  // rear fenders (ring sectors over the wheels)
  const fender = (w, a0, a1, rOut = 0.515) => new THREE.ExtrudeGeometry(arcShape(rOut - 0.065, rOut, a0, a1), { depth: w, bevelEnabled: true, bevelThickness: 0.026, bevelSize: 0.026, bevelSegments: 3, curveSegments: 20 });
  for (const sx of [-1, 1]) paint.put(fender(0.34, -0.45, Math.PI + 0.42), { x: sx * 0.76 + 0.17, y: -0.12, z: 0.82, ry: -Math.PI / 2, color: COL.yellow });
  const paintMesh = paint.mesh(mats.paint, "paint"); bakeAO(paintMesh.geometry, { low: -0.5, high: 0.45, dark: 0.55 }); add(body, paintMesh);

  // ------------------------------------------------------------------------------------------------ black trim, seats, frames
  const trim = new Bucket();
  trim.put(rbox(1.2, 0.12, 2.9, 0.05, 3), { x: 0, y: -0.28, z: 0.1, color: COL.ink });                                 // floor pan
  trim.put(rbox(1.25, 0.045, 1.74, 0.02, 2), { x: 0, y: 0.115, z: 0.70, color: COL.ink });                             // belt line round the tub
  trim.put(rbox(1.12, 0.14, 0.52, 0.06, 3), { x: 0, y: 0.22, z: 0.9, color: 0x1c1c1c });                               // passenger bench
  trim.put(rbox(1.12, 0.5, 0.15, 0.07, 3), { x: 0, y: 0.5, z: 1.14, rx: 0.1, color: 0x1c1c1c });                       // backrest
  trim.put(rbox(0.5, 0.12, 0.42, 0.05, 3), { x: 0, y: 0.22, z: 0.14, color: 0x1c1c1c });                               // driver seat
  trim.put(rbox(0.5, 0.26, 0.1, 0.045, 3), { x: 0, y: 0.34, z: 0.38, rx: 0.08, color: 0x1c1c1c });                     // driver backrest
  trim.put(rbox(0.46, 0.1, 0.15, 0.04, 3), { x: 0, y: 0.69, z: -0.4, color: COL.ink });                                // dash binnacle
  trim.put(rbox(1.34, 0.12, 0.09, 0.04, 3), { x: 0, y: -0.2, z: 1.585, color: COL.ink });                              // rear bumper
  trim.put(rbox(0.5, 0.075, 0.3, 0.03, 3), { x: 0, y: -0.27, z: -1.28, color: COL.ink });                              // front skid
  for (const sx of [-1, 1]) {
    trim.put(rbox(0.24, 0.17, 0.08, 0.035, 3), { x: sx * 0.5, y: 0.2, z: 1.553, color: COL.ink });                     // tail lamp housings
    span(trim, unitCyl(0.027), V(sx * 0.57, 0.62, -0.4), V(sx * 0.59, 1.01, -0.6), { color: COL.ink });               // A pillars (windscreen frame)
    span(trim, unitCyl(0.03), V(sx * 0.67, 0.4, 1.3), V(sx * 0.67, 1.02, 1.3), { color: COL.ink });                    // rear pillars
    span(trim, unitCyl(0.018), V(sx * 0.6, 0.42, 0.52), V(sx * 0.6, 0.42, 1.22), { color: COL.ink });                  // side rails
    span(trim, unitCyl(0.012), V(sx * 0.46, 0.64, -0.55), V(sx * 0.63, 0.86, -0.42), { color: COL.ink });              // mirror stalks
    trim.put(new THREE.CylinderGeometry(0.075, 0.075, 0.03, 18), { x: sx * 0.63, y: 0.88, z: -0.4, rx: Math.PI / 2, color: COL.ink });   // mirror backs
  }
  span(trim, unitCyl(0.025), V(-0.6, 0.42, 0.5), V(0.6, 0.42, 0.5), { color: COL.ink });                               // grab bar behind the driver
  // roof rack rails + posts
  for (const sx of [-1, 1]) {
    span(trim, unitCyl(0.014), V(sx * 0.56, 1.27, -0.1), V(sx * 0.56, 1.27, 1.36), { color: 0x2a2a2a });
    for (const z of [-0.1, 0.62, 1.36]) span(trim, unitCyl(0.012), V(sx * 0.56, 1.15, z), V(sx * 0.56, 1.27, z), { color: 0x2a2a2a });
  }
  for (const z of [0.0, 0.7, 1.3]) span(trim, unitCyl(0.012), V(-0.56, 1.27, z), V(0.56, 1.27, z), { color: 0x2a2a2a });
  // luggage: bedroll, sack, tiffin carrier
  trim.put(new THREE.CylinderGeometry(0.115, 0.115, 0.84, 18), { x: 0, y: 1.4, z: 0.16, rz: Math.PI / 2, color: 0xe3d3a6, flat: true });
  for (const sx of [-0.24, 0.24]) trim.put(new THREE.TorusGeometry(0.118, 0.012, 6, 18), { x: sx, y: 1.4, z: 0.16, ry: Math.PI / 2, color: 0x4b2f1a });
  trim.put(rbox(0.5, 0.3, 0.44, 0.15, 3), { x: -0.24, y: 1.42, z: 0.98, color: 0xa68f5f, warp: (v) => { v.x *= 1 - 0.18 * smooth(0, 0.15, v.y); v.z *= 1 - 0.18 * smooth(0, 0.15, v.y); } });
  trim.put(new THREE.SphereGeometry(0.05, 8, 6), { x: -0.24, y: 1.6, z: 0.98, color: 0x8a7448 });
  const trimMesh = trim.mesh(mats.trim, "trim"); bakeAO(trimMesh.geometry, { low: -0.5, high: 0.8, dark: 0.7, under: 0.1 }); add(body, trimMesh);

  // ------------------------------------------------------------------------------------------------ chrome / brass
  const metal = new Bucket();
  metal.put(new THREE.CylinderGeometry(0.155, 0.15, 0.11, 24), { x: 0, y: 0.5, z: -1.2, rx: Math.PI / 2, color: COL.chrome, flat: true });          // headlamp bucket
  metal.put(new THREE.TorusGeometry(0.152, 0.018, 8, 28), { x: 0, y: 0.5, z: -1.258, color: COL.chrome });
  metal.put(new THREE.CylinderGeometry(0.075, 0.075, 0.3, 16), { x: -0.38, y: -0.2, z: 1.58, rx: Math.PI / 2, color: 0xb9bcc0, flat: true });       // muffler can
  metal.put(new THREE.CylinderGeometry(0.034, 0.036, 0.22, 12), { x: -0.38, y: -0.2, z: 1.8, rx: Math.PI / 2, color: COL.chrome, flat: true });    // tailpipe
  metal.put(new THREE.TorusGeometry(0.037, 0.011, 6, 14), { x: -0.38, y: -0.2, z: 1.91, color: 0x9a9da0 });
  for (const sx of [-1, 1]) {
    metal.put(new THREE.TorusGeometry(0.078, 0.012, 8, 20), { x: sx * 0.63, y: 0.88, z: -0.382, color: COL.chrome });                                    // mirror rims
    metal.put(new THREE.CircleGeometry(0.068, 18), { x: sx * 0.63, y: 0.88, z: -0.383, color: 0x6c7f93, flat: true });                                  // mirror glass
  }
  for (const sx of [-1, 1]) for (const z of [0.0, 0.7, 1.3]) metal.put(new THREE.SphereGeometry(0.02, 6, 5), { x: sx * 0.56, y: 1.27, z, color: COL.chrome });
  metal.put(new THREE.SphereGeometry(0.014, 6, 5), { x: 0, y: 0.5, z: -1.1, color: COL.chrome });
  // tiffin carrier (3 stacked steel tins + handle)
  for (let i = 0; i < 3; i++) metal.put(new THREE.CylinderGeometry(0.085, 0.085, 0.075, 16), { x: 0.34, y: 1.34 + i * 0.08, z: 0.98, color: 0xc7cacd, flat: true });
  metal.put(new THREE.TorusGeometry(0.065, 0.008, 6, 14, Math.PI), { x: 0.34, y: 1.5, z: 0.98, color: COL.chrome });
  const metalMesh = metal.mesh(mats.metal, "metal"); add(body, metalMesh);
  // tail / indicator / head lenses (own materials so the model can drive their glow)
  const tails = new Bucket();
  for (const sx of [-1, 1]) tails.put(rbox(0.2, 0.14, 0.05, 0.03, 3), { x: sx * 0.5, y: 0.2, z: 1.585, color: 0xffffff });
  add(body, tails.mesh(mats.tail, "tails"));
  const lens = new THREE.Mesh(new THREE.SphereGeometry(0.128, 22, 14, 0, Math.PI * 2, 0, Math.PI / 2), mats.head); lens.position.set(0, 0.5, -1.245); lens.rotation.x = -Math.PI / 2; lens.castShadow = false; add(body, lens);
  const indG = new THREE.SphereGeometry(0.042, 10, 8), indL = new THREE.Mesh(indG, mats.indL), indR = new THREE.Mesh(indG, mats.indR);
  indL.position.set(-0.4, 0.4, -1.02); indR.position.set(0.4, 0.4, -1.02); add(body, indL); add(body, indR);
  const indL2 = new THREE.Mesh(indG, mats.indL), indR2 = new THREE.Mesh(indG, mats.indR); indL2.position.set(-0.62, 0.0, 1.55); indR2.position.set(0.62, 0.0, 1.55); add(body, indL2); add(body, indR2);
  const rev = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), mats.rev); rev.position.set(0.0, 0.2, 1.565); add(body, rev);
  const dial = new THREE.Mesh(new THREE.CircleGeometry(0.06, 20), mats.dial); dial.position.set(0, 0.7, -0.322); dial.rotation.x = -0.3; add(body, dial);

  // ------------------------------------------------------------------------------------------------ fabric: roof, rear curtain
  const fab = new Bucket(), RX = 0.83, RZ = 1.235, RR = 0.22;
  const roofY = (x, z) => 0.1 * (1 - Math.min(1, (x / RX) ** 2)) - 0.075 * smooth(0.45, 1, Math.abs(z / RZ)) * (z < 0 ? 1.25 : 1);   // arch across, droop at both ends
  const roundCorner = (v) => { const cx = RX - RR, cz = RZ - RR, ax = Math.abs(v.x), az = Math.abs(v.z); if (ax > cx && az > cz) { const dx = ax - cx, dz = az - cz, d = Math.hypot(dx, dz), k = Math.max(dx, dz) / d; v.x = Math.sign(v.x) * (cx + dx * k); v.z = Math.sign(v.z) * (cz + dz * k); } };
  const SHADE_ROOF = (x, y, z, nx, ny, nz, c) => {
    const ax = Math.abs(x); if (ny > 0.4 && (ax < 0.07 || (ax > 0.115 && ax < 0.145))) { c.r = Y.r; c.g = Y.g; c.b = Y.b; }
  };
  fab.put(new THREE.BoxGeometry(2 * RX, 0.07, 2 * RZ, 36, 1, 54), { x: 0, y: 1.05, z: 0.275, color: COL.black, shade: SHADE_ROOF, warp: (v) => { roundCorner(v); v.y += roofY(v.x, v.z); } });
  const roofLoop = [];
  { const pts = roofLoop, N = 96; for (let i = 0; i < N; i++) { const t = (i / N) * Math.PI * 2, c = Math.cos(t), sn = Math.sin(t); const ex = Math.sign(c) * Math.pow(Math.abs(c), 0.22), ez = Math.sign(sn) * Math.pow(Math.abs(sn), 0.22); const x = ex * RX, z = ez * RZ; pts.push(new THREE.Vector3(x, 1.05 + 0.03 + roofY(x, z), z + 0.275)); }
    const pipe = new Bucket(); pipe.put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 180, 0.034, 8, true), { color: COL.yellow }); const pm = pipe.mesh(mats.paint, "roof-piping"); bakeAO(pm.geometry, { low: 0.4, high: 1.3, dark: 0.85, under: 0.05 }); add(body, pm); }
  fab.put(rbox(1.4, 0.54, 0.035, 0.015, 2), { x: 0, y: 0.71, z: 1.505, color: COL.black });                          // rear curtain
  const fabMesh = fab.mesh(mats.fabric, "canvas"); bakeAO(fabMesh.geometry, { low: 0.2, high: 1.2, dark: 0.75, under: 0.08 }); add(body, fabMesh);
  const rearText = new THREE.Mesh(new THREE.PlaneGeometry(1.34, 0.52), new THREE.MeshStandardMaterial({ map: tex.rear, transparent: true, alphaTest: 0.08, roughness: 0.8, emissive: 0xffffff, emissiveMap: tex.rear, emissiveIntensity: 0.22 }));
  rearText.position.set(0, 0.71, 1.526); rearText.material.side = THREE.DoubleSide; own.push(rearText.material); add(body, rearText);
  // side flaps (flutter in the wind)
  const flapMat = flutter(mats.fabric.clone(), `#include <begin_vertex>
    float hh = clamp((0.25 - position.y) / 0.5, 0.0, 1.0); float ph = position.x * 5.0 + position.y * 3.0;
    transformed.z += (sin(uT * 9.0 + ph) * 0.6 + sin(uT * 14.0 + ph * 1.7) * 0.4) * uA * hh * hh;
    transformed.x += sin(uT * 7.0 + position.y * 4.0) * uA * 0.4 * hh;`, "flap");
  own.push(flapMat);
  const flapGeo = new THREE.PlaneGeometry(0.78, 0.5, 9, 4), fc = new Float32Array(flapGeo.attributes.position.count * 3);
  for (let i = 0; i < flapGeo.attributes.position.count; i++) { const yy = flapGeo.attributes.position.getY(i), hem = yy < -0.19; const c = hem ? Y : INK; fc[i * 3] = c.r; fc[i * 3 + 1] = c.g; fc[i * 3 + 2] = c.b; }
  flapGeo.setAttribute("color", new THREE.BufferAttribute(fc, 3));
  for (const sx of [-1, 1]) { const f = new THREE.Mesh(flapGeo, flapMat); f.position.set(sx * 0.815, 0.76, 0.88); f.scale.set(1, 0.62, 1); f.rotation.y = sx * Math.PI / 2; f.castShadow = true; add(body, f); }

  // ------------------------------------------------------------------------------------------------ roll bars, nudge bar
  { const rb = new Bucket();
    span(rb, unitCyl(0.034), V(-0.67, 0.2, 1.3), V(-0.67, 1.03, 1.3), { color: COL.ink }); span(rb, unitCyl(0.034), V(0.67, 0.2, 1.3), V(0.67, 1.03, 1.3), { color: COL.ink });
    span(rb, unitCyl(0.03), V(-0.67, 0.86, 1.3), V(0.67, 0.86, 1.3), { color: COL.ink });                                  // rear roll hoop cross bar
    for (const sx of [-1, 1]) { span(rb, unitCyl(0.022), V(sx * 0.67, 0.86, 1.3), V(sx * 0.67, 0.5, 0.75), { color: COL.ink }); rb.put(new THREE.TorusGeometry(0.036, 0.011, 6, 14), { x: sx * 0.67, y: 0.98, z: 1.3, rx: Math.PI / 2, color: COL.chrome }); }
    add(body, rb.mesh(mats.trim, "rollbars"));
    const nb = new Bucket(), P = [[-0.47, 0.02, -0.28], [-0.5, 0.02, -0.8], [-0.4, 0.02, -1.35], [-0.2, 0.0, -1.6], [0, 0.0, -1.66]];
    const half = P.map((p) => V(p[0], p[1], p[2])), full = half.concat(half.slice(0, -1).reverse().map((v) => V(-v.x, v.y, v.z)));
    nb.put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(full), 80, 0.024, 8), { color: COL.chrome });
    for (const sx of [-1, 1]) span(nb, unitCyl(0.018), V(sx * 0.47, 0.02, -0.28), V(sx * 0.4, 0.0, -0.1), { color: COL.chrome });
    add(body, nb.mesh(mats.metal, "nudge-bar")); }
  // festival fairy lights along the roof edge (instanced emissive beads that twinkle) + a warm light pool under the car
  const NL = 46, lights = new THREE.InstancedMesh(new THREE.SphereGeometry(0.02, 7, 5), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), NL); lights.frustumCulled = false;
  const lcol = [0xffd27a, 0xffa23a, 0xfff2cf, 0xff7a2a];
  for (let i = 0; i < NL; i++) { const p = roofLoop[Math.floor((i / NL) * roofLoop.length)]; _o.position.set(p.x, p.y - 0.045, p.z); _o.scale.setScalar(1); _o.updateMatrix(); lights.setMatrixAt(i, _o.matrix); _c.set(lcol[i % lcol.length]); lights.setColorAt(i, _c); }
  lights.instanceColor.needsUpdate = true; body.add(lights); own.push(lights.material);
  const glowTex = canvasTexGlow(); own.push(glowTex);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 3.8), new THREE.MeshBasicMaterial({ map: glowTex, color: 0xffb347, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, fog: true }));
  glow.rotation.x = -Math.PI / 2; glow.position.set(0, -0.47, 0.1); glow.raycast = () => {}; glow.renderOrder = 3; root.add(glow); own.push(glow.material);

  // ------------------------------------------------------------------------------------------------ glass: windscreen + wiper
  const ws = grp(0, 0.82, -0.5, 0.22, 0, 0); body.add(ws);
  add(ws, flat(new THREE.PlaneGeometry(1.1, 0.4), mats.glass, 0, 0, 0));
  const wsFrame = new Bucket();
  wsFrame.put(rbox(1.16, 0.035, 0.04, 0.012, 2), { y: 0.2, color: COL.ink }); wsFrame.put(rbox(1.16, 0.035, 0.04, 0.012, 2), { y: -0.2, color: COL.ink });
  for (const sx of [-1, 1]) wsFrame.put(rbox(0.035, 0.4, 0.04, 0.012, 2), { x: sx * 0.575, color: COL.ink });
  add(ws, wsFrame.mesh(mats.trim, "ws-frame"));
  const wiper = grp(0.12, -0.17, 0.02), wb = new Bucket(); wb.put(rbox(0.46, 0.014, 0.012, 0.005, 2), { x: 0.23, color: COL.ink }); wb.put(rbox(0.5, 0.01, 0.01, 0.004, 2), { x: 0.25, y: 0.012, color: 0x333333 });
  wiper.add(wb.mesh(mats.trim, "wiper")); ws.add(wiper);

  // ------------------------------------------------------------------------------------------------ decals
  const decalMat = (map, extra = {}) => { const m = new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, ...extra }); own.push(m); return m; };
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.14), decalMat(tex.plate, { transparent: false })); plate.position.set(0, -0.04, 1.553); plate.rotation.y = 0; add(body, plate);
  const plateBack = flat(new THREE.PlaneGeometry(0.6, 0.18), new THREE.MeshStandardMaterial({ color: 0x0d0d0d, roughness: 0.6 }), 0, -0.04, 1.55); add(body, plateBack);
  const haz = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.075), decalMat(tex.hazard, { transparent: false })); haz.position.set(0, -0.2, 1.636); own.push(haz.material); add(body, haz);
  for (const sx of [-1, 1]) {
    const sd = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.21), decalMat(tex.side)); sd.position.set(sx * 0.617, -0.05, 0.72); sd.rotation.y = sx * Math.PI / 2; add(body, sd);
  }

  // ------------------------------------------------------------------------------------------------ front: fork, mudguard, wheel
  const steerG = grp(0, 0, SPEC.wheels[0].z); root.add(steerG);
  const fork = new Bucket();
  for (const sx of [-1, 1]) { span(fork, unitCyl(0.026), V(sx * 0.14, -0.12, 0.0), V(sx * 0.14, 0.52, 0.16), { color: COL.chrome }); fork.put(new THREE.CylinderGeometry(0.036, 0.036, 0.2, 12), { x: sx * 0.14, y: 0.05, z: 0.03, rx: 0.24, color: 0x9ea2a6, flat: true }); }
  fork.put(new THREE.CylinderGeometry(0.03, 0.03, 0.34, 10), { x: 0, y: -0.12, z: 0, rz: Math.PI / 2, color: COL.chrome, flat: true });
  add(steerG, fork.mesh(mats.metal, "fork"));
  const guard = new Bucket(); guard.put(new THREE.ExtrudeGeometry(arcShape(0.43, 0.495, -0.2, Math.PI + 0.55), { depth: 0.3, bevelEnabled: true, bevelThickness: 0.024, bevelSize: 0.024, bevelSegments: 3, curveSegments: 20 }), { x: 0.15, y: -0.12, z: 0, ry: -Math.PI / 2, color: COL.yellow });
  const guardMesh = guard.mesh(mats.paint, "mudguard"); bakeAO(guardMesh.geometry, { low: -0.4, high: 0.5, dark: 0.6 }); add(steerG, guardMesh);

  const wheels = [];
  const mkWheel = (i, front) => {
    const w = SPEC.wheels[i], g = buildWheel(SPEC.wheelR, w.w, mats), pos = grp(front ? 0 : w.x, SPEC.hardY - SPEC.rest, front ? 0 : w.z), spin = new THREE.Group(), inner = new THREE.Group();
    inner.rotation.z = w.x < 0 ? Math.PI / 2 : -Math.PI / 2; inner.add(g.root); spin.add(inner); pos.add(spin);
    (front ? steerG : root).add(pos); wheels.push({ pos, spin, sign: w.x < 0 ? -1 : 1 });
  };
  mkWheel(0, true); mkWheel(1, false); mkWheel(2, false);

  // ------------------------------------------------------------------------------------------------ handlebar + horn
  const bar = grp(0, 0.58, -0.3); body.add(bar);
  const bb = new Bucket();
  const curve = new THREE.CatmullRomCurve3([V(-0.42, 0.1, 0.07), V(-0.37, 0.03, 0.01), V(-0.12, 0, 0), V(0.12, 0, 0), V(0.37, 0.03, 0.01), V(0.42, 0.1, 0.07)]);
  bb.put(new THREE.TubeGeometry(curve, 24, 0.019, 8), { color: 0x202020 });
  for (const sx of [-1, 1]) { bb.put(new THREE.CylinderGeometry(0.027, 0.027, 0.15, 12), { x: sx * 0.425, y: 0.1, z: 0.075, rz: Math.PI / 2 - sx * 0.12, rx: 0.0, color: COL.ink, flat: true }); span(bb, unitCyl(0.008), V(sx * 0.3, 0.02, 0.02), V(sx * 0.27, 0.04, 0.1), { color: COL.chrome }); }
  bb.put(rbox(0.08, 0.05, 0.07, 0.02, 2), { x: 0, y: 0.03, z: 0, color: COL.yellowDeep });
  const barMesh = bb.mesh(mats.trim, "bar"); add(bar, barMesh);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.052, 14, 10), new THREE.MeshStandardMaterial({ color: 0x101010, roughness: 0.5 })); bulb.position.set(0.26, 0.07, -0.05); bulb.castShadow = true; bar.add(bulb); own.push(bulb.material);
  const trumpet = new THREE.Mesh(new THREE.LatheGeometry([new THREE.Vector2(0.012, 0), new THREE.Vector2(0.02, 0.07), new THREE.Vector2(0.034, 0.15), new THREE.Vector2(0.075, 0.24), new THREE.Vector2(0.078, 0.245)], 16), new THREE.MeshStandardMaterial({ color: COL.brass, metalness: 0.9, roughness: 0.3, side: THREE.DoubleSide }));
  trumpet.position.set(0.26, 0.07, -0.08); trumpet.rotation.set(-Math.PI / 2 + 0.1, 0, 0.0); trumpet.castShadow = true; bar.add(trumpet); own.push(trumpet.material);

  // ------------------------------------------------------------------------------------------------ driver
  const drv = buildDriver(mats); body.add(drv.group); own.push(...drv.ownMaterials);
  const shoulderL = V(-0.2, 0.62, 0.0), shoulderR = V(0.2, 0.62, 0.0), hand = V(0, 0, 0);
  const IK_A = 0.27, IK_B = 0.25;
  const solve = (S, T, arm, side) => {
    _d.subVectors(T, S); let L = _d.length(); const mx = (IK_A + IK_B) * 0.985; if (L > mx) { _d.multiplyScalar(mx / L); L = mx; T = _a.copy(S).add(_d); }
    const a = (IK_A * IK_A - IK_B * IK_B + L * L) / (2 * L), h = Math.sqrt(Math.max(0, IK_A * IK_A - a * a)); _d.multiplyScalar(1 / L);
    _b.set(side * 0.8, -0.6, 0.35); _b.addScaledVector(_d, -_b.dot(_d)).normalize();
    const elbow = _o.position.copy(S).addScaledVector(_d, a).addScaledVector(_b, h);
    spanMesh(arm.upper, S, elbow); spanMesh(arm.fore, elbow, T); arm.elbow.position.copy(elbow); arm.hand.position.copy(T);
  };

  // ------------------------------------------------------------------------------------------------ roof flag + garland + charm + bobble
  const flagMat = flutter(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide, emissive: 0x401800, emissiveIntensity: 0.5 }), `#include <begin_vertex>
    float fz = max(position.z, 0.0);
    transformed.x += sin(uT * 13.0 - fz * 20.0) * uA * 3.2 * fz;
    transformed.y += sin(uT * 9.0 - fz * 14.0) * uA * 1.2 * fz - (1.0 - clamp(uA * 14.0, 0.0, 1.0)) * fz * fz * 0.4;`, "flag");
  own.push(flagMat);
  { const N = 10, L = 0.46, Hh = 0.2, pos = [], col = [], idx = [];
    for (let i = 0; i <= N; i++) { const t = i / N, z = t * L, top = Hh * (1 - t * 0.9); pos.push(0, 0, z, 0, top, z); const c = t > 0.8 ? [0.05, 0.05, 0.05] : [1, 0.38, 0.05]; col.push(c[0], c[1], c[2], c[0], c[1], c[2]); if (i < N) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    const flag = new THREE.Mesh(g, flagMat); flag.position.set(-0.7, 1.52, 1.36); flag.castShadow = true; body.add(flag);
    const pole = new Bucket(); span(pole, unitCyl(0.01), V(-0.7, 1.14, 1.36), V(-0.7, 1.74, 1.36), { color: 0x2a2a2a }); pole.put(new THREE.SphereGeometry(0.022, 8, 6), { x: -0.7, y: 1.745, z: 1.36, color: COL.brass });
    add(body, pole.mesh(mats.trim, "pole")); }
  // marigold garland: instanced beads on a swag across the roof front + hanging tassels
  const beadPos = [];   // rest positions
  const NB = 17; for (let i = 0; i < NB; i++) { const s = i / (NB - 1); beadPos.push({ x: -0.72 + 1.44 * s, y: 1.0 - 0.15 * Math.sin(Math.PI * s), z: -0.93 - 0.02 * Math.sin(Math.PI * s), w: Math.sin(Math.PI * s) }); }
  for (const sx of [-0.2, 0, 0.2]) for (let j = 1; j <= 4; j++) beadPos.push({ x: sx, y: 0.86 - j * 0.085, z: -0.95, w: 0.45 + j * 0.2, tassel: true });
  const nBeads = beadPos.length, beads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.052, 9, 7), mats.beads, nBeads); beads.castShadow = true; beads.frustumCulled = false;
  const bcol = [COL.marigold, COL.marigold2, COL.saffron, COL.marigold, 0xe8470a];
  for (let i = 0; i < nBeads; i++) { _c.set(bcol[(i * 7 + (i >> 2)) % bcol.length]); beads.setColorAt(i, _c); }
  beads.instanceColor.needsUpdate = true; body.add(beads);
  const beadSp = beadPos.map((b) => new Spring2(70 + 30 * (1 - b.w), 6.5, 0.16 * Math.max(0.25, b.w)));
  // lemon + chilli charm (nimbu-mirchi), hangs from the roof front
  const charm = grp(0.34, 1.0, -0.92); body.add(charm);
  { const cb = new Bucket(); span(cb, unitCyl(0.004), V(0, 0, 0), V(0, -0.16, 0), { color: 0x30281a }); cb.put(new THREE.SphereGeometry(0.052, 12, 9), { y: -0.2, color: 0xe6e04a, sy: 0.9, sx: 1.05 });
    for (let i = 0; i < 5; i++) cb.put(new THREE.CapsuleGeometry(0.014, 0.075, 4, 6), { x: (i - 2) * 0.026, y: -0.3 - (i % 2) * 0.02, rz: (i - 2) * 0.12, color: 0x2f9a2a });
    charm.add(cb.mesh(mats.trim, "charm")); }
  const charmSp = new Spring2(34, 2.6, 0.12);
  // bobble-head on the cowl
  const bob = grp(-0.28, 0.66, -0.52); body.add(bob);
  const bobHead = new THREE.Mesh(new THREE.SphereGeometry(0.052, 14, 10), new THREE.MeshStandardMaterial({ color: COL.saffron, roughness: 0.5 })); bobHead.position.y = 0.11; bobHead.castShadow = true; own.push(bobHead.material);
  { const bg = new Bucket(); bg.put(new THREE.CylinderGeometry(0.014, 0.014, 0.08, 8), { y: 0.04, color: 0xbbbbbb, flat: true }); bg.put(new THREE.CylinderGeometry(0.035, 0.04, 0.02, 12), { y: 0.0, color: COL.ink, flat: true }); bob.add(bg.mesh(mats.trim, "bobble-base")); }
  bob.add(bobHead); const bobSp = new Spring2(150, 3.2, 0.1);

  // ------------------------------------------------------------------------------------------------ headlight (real spot) + faint beam cone
  const spot = new THREE.SpotLight(0xffe2b0, 0, 48, 0.5, 0.6, 1.5); spot.position.set(0, 0.5, -1.26); spot.castShadow = false; body.add(spot);
  spot.target.position.set(0, 0.1, -14); body.add(spot.target);
  const coneGeo = new THREE.ConeGeometry(2.0, 11, 32, 10, true), cp_ = coneGeo.attributes.position, ck_ = new Float32Array(cp_.count);
  for (let i = 0; i < cp_.count; i++) { const sd = 1 - (cp_.getY(i) + 5.5) / 11; ck_[i] = Math.pow(1 - sd, 2.6); }      // brightness along the beam: bright at the lamp, gone at the far end
  coneGeo.setAttribute("aK", new THREE.BufferAttribute(ck_, 1));
  const coneMat = new THREE.ShaderMaterial({
    uniforms: { uOp: { value: 0 }, uCol: { value: new THREE.Color(1.0, 0.84, 0.58) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: "attribute float aK; varying vec3 vN; varying vec3 vV; varying float vK;\nvoid main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vK = aK; gl_Position = projectionMatrix * mv; }",
    fragmentShader: "uniform float uOp; uniform vec3 uCol; varying vec3 vN; varying vec3 vV; varying float vK;\nvoid main() {\n float f = smoothstep(0.0, 0.85, abs(dot(normalize(vN), normalize(vV))));\n float a = uOp * vK * f; if (a < 0.002) discard;\n gl_FragColor = vec4(uCol * a, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}",
  });
  const cone = new THREE.Mesh(coneGeo, coneMat); cone.rotation.x = -Math.PI / 2; cone.position.set(0, 0.46, -1.3 - 5.5); cone.raycast = () => {}; cone.frustumCulled = false; cone.renderOrder = 6; body.add(cone); own.push(coneMat);
  // ConeGeometry has its apex at +Y; after rotating by -90deg about X the apex points to +z... flip so it points at the lamp
  cone.rotation.x = Math.PI / 2; cone.position.z = -1.3 - 5.5;

  // ------------------------------------------------------------------------------------------------ state + animation
  const S = { roll: 0, rollV: 0, pitch: 0, pitchV: 0, bob: 0, bobV: 0, susp: [SPEC.rest, SPEC.rest, SPEC.rest], honk: 0, headNod: 0, headYaw: 0, steerSm: 0, blink: 0, headOn: 0, tailOn: 0, flapA: 0.01, hbTime: 0, tw: 0 };
  const anchors = { exhaust: new THREE.Vector3(-0.38, -0.2, 1.97), headlight: new THREE.Vector3(0, 0.5, -1.3), tailL: new THREE.Vector3(-0.5, 0.2, 1.62), tailR: new THREE.Vector3(0.5, 0.2, 1.62), roof: new THREE.Vector3(0, 1.3, 0.3), wheels: [new THREE.Vector3(0, 0, SPEC.wheels[0].z), new THREE.Vector3(SPEC.wheels[1].x, 0, SPEC.wheels[1].z), new THREE.Vector3(SPEC.wheels[2].x, 0, SPEC.wheels[2].z)] };
  const hand0L = V(-0.43, 0.1, 0.075), hand0R = V(0.43, 0.1, 0.075);

  function update(f, dt, t) {
    dt = Math.min(dt, 0.05);
    // cosmetic body roll / pitch / bounce driven by the chassis acceleration and suspension
    const cm = f.calm ? 0.35 : 1, rollT = clamp(f.ax * 0.0105, -0.13, 0.13) * cm, pitchT = clamp(-f.az * 0.0062, -0.09, 0.09) * cm;
    S.rollV += ((rollT - S.roll) * 190 - S.rollV * 11) * dt; S.roll += S.rollV * dt;
    S.pitchV += ((pitchT - S.pitch) * 150 - S.pitchV * 10) * dt; S.pitch += S.pitchV * dt;
    if (f.landed > 0) S.bobV -= f.landed * 1.6;
    S.bobV += ((0 - S.bob) * 160 - S.bobV * 9) * dt; S.bob += S.bobV * dt;
    const idle = (0.0016 + 0.0022 * f.rpm) * Math.sin(t * (46 + 70 * f.rpm)) * (f.grounded ? 1 : 0.2), shake = f.boosting && !f.calm ? 0.0045 * Math.sin(t * 90) : 0;
    S.honk = Math.max(0, S.honk - dt * 4.5);
    lean.rotation.set(S.pitch + (f.grounded ? 0 : 0), 0, S.roll, "XYZ");
    lean.position.y = PIV + S.bob + idle + shake + S.honk * 0.004 * Math.sin(t * 60);
    // suspension: wheels hang in the fork / axle; compression is immediate, rebound eased
    for (let i = 0; i < 3; i++) {
      const target = f.susp[i]; S.susp[i] = target < S.susp[i] ? target : damp(S.susp[i], target, 16, dt);
      wheels[i].pos.position.y = SPEC.hardY - S.susp[i]; wheels[i].spin.rotation.x = f.spin[i];
    }
    // steering: fork + bar (+ a smoothed value for the driver)
    steerG.rotation.y = -f.steerAngle; S.steerSm = damp(S.steerSm, f.steerAngle, 18, dt);
    bar.rotation.y = -S.steerSm * 1.25;
    const cb = Math.cos(bar.rotation.y), sb = Math.sin(bar.rotation.y);
    _a.set(bar.position.x + hand0L.x * cb + hand0L.z * sb, bar.position.y + hand0L.y, bar.position.z - hand0L.x * sb + hand0L.z * cb); solve(shoulderL, _a, drv.arms[0], -1);
    _a.set(bar.position.x + hand0R.x * cb + hand0R.z * sb, bar.position.y + hand0R.y, bar.position.z - hand0R.x * sb + hand0R.z * cb); solve(shoulderR, _a, drv.arms[1], 1);
    // driver head: looks into the turn, nods with braking/acceleration, a little life
    S.headYaw = damp(S.headYaw, -f.steerAngle * 0.9, 6, dt); S.headNod = damp(S.headNod, clamp(f.az * 0.012, -0.25, 0.25), 7, dt);
    drv.head.rotation.set(S.headNod + 0.02 * Math.sin(t * 1.3), S.headYaw + 0.08 * Math.sin(t * 0.37), -S.roll * 0.8 + 0.02 * Math.sin(t * 0.9));
    drv.head.position.y = 0.78 + 0.004 * Math.sin(t * 2.1) + S.bob * 0.5;
    // hanging things: garland, charm, bobble-head swing with the acceleration
    for (let i = 0; i < nBeads; i++) {
      const b = beadPos[i], sp = beadSp[i], k = 0.55 + 0.45 * b.w;
      sp.step(dt, f.ax * k, f.az * k);
      _o.position.set(b.x + sp.x, b.y - Math.abs(f.ay) * 0.0 + (b.tassel ? -Math.abs(sp.x) * 0.25 - Math.abs(sp.z) * 0.25 : 0), b.z + sp.z); _o.scale.setScalar(1); _o.quaternion.identity(); _o.updateMatrix();
      beads.setMatrixAt(i, _o.matrix);
    }
    beads.instanceMatrix.needsUpdate = true;
    charmSp.step(dt, f.ax, f.az); charm.rotation.set(-Math.asin(clamp(charmSp.z / 0.2, -1, 1)), 0, Math.asin(clamp(charmSp.x / 0.2, -1, 1)));
    bobSp.step(dt, f.ax * 1.2, f.az * 1.2); bobHead.position.set(bobSp.x * 0.7, 0.1 + Math.max(0, 0.02 - Math.abs(S.bobV) * 0.01), bobSp.z * 0.7); bobHead.rotation.z = -bobSp.x * 6; bobHead.rotation.x = bobSp.z * 6;
    // wiper (it is always raining)
    wiper.rotation.z = 0.15 + 0.7 * (0.5 + 0.5 * Math.sin(t * 3.4)) * (1 + 0 * f.speed);
    // horn bulb squeeze
    const hs = Math.sin(clamp(S.honk, 0, 1) * Math.PI); bulb.scale.set(1 + 0.2 * hs, 1 - 0.35 * hs, 1 + 0.2 * hs); trumpet.scale.setScalar(1 + 0.06 * hs);
    // fabric in the wind
    S.flapA = damp(S.flapA, 0.012 + f.speed * 0.0034 + (f.boosting ? 0.03 : 0), 5, dt); anim.uA.value = S.flapA; anim.uT.value = t;
    // fairy lights twinkle (flash on the horn); the light pool follows the lamps
    S.tw += dt; const hf = S.honk;
    for (let i = 0; i < NL; i++) { const k = (0.9 + 0.7 * Math.sin(S.tw * 3.1 + i * 1.7) * Math.sin(S.tw * 1.3 + i * 0.6) + (f.calm ? 0.5 : 1.6) * hf) * (f.night === undefined ? 1 : 0.55 + 0.45 * f.night); _c.set(lcol[i % lcol.length]).multiplyScalar(k * 1.7); lights.setColorAt(i, _c); }
    lights.instanceColor.needsUpdate = true;
    glow.material.opacity = damp(glow.material.opacity, (f.grounded ? 0.3 : 0.0) * (f.night === undefined ? 1 : f.night) * (1 + 0.5 * S.honk), 6, dt);
    // lights
    S.headOn = damp(S.headOn, f.headlights ? 1 : 0, 14, dt);
    mats.head.emissiveIntensity = 0.12 + 2.9 * S.headOn; spot.intensity = 130 * S.headOn * (f.night === undefined ? 1 : 0.25 + 0.75 * f.night); coneMat.uniforms.uOp.value = 0.34 * S.headOn * (f.night === undefined ? 1 : f.night);
    S.tailOn = damp(S.tailOn, f.braking ? 1 : 0, 22, dt);
    mats.tail.emissiveIntensity = 0.55 + (f.headlights ? 0.55 : 0.2) + 3.0 * S.tailOn;
    mats.rev.emissiveIntensity = f.reversing ? 2.4 : 0.0;
    const turning = Math.abs(f.steerAngle) > 0.22 && f.speed > 1.5 && !f.drifting;
    if (turning || f.hazard) S.blink += dt; else S.blink = 0;
    const on = S.blink > 0 && (S.blink % 0.7) < 0.35;
    mats.indL.emissiveIntensity = on && (f.hazard || f.steerAngle < 0) ? 2.4 : 0.08;
    mats.indR.emissiveIntensity = on && (f.hazard || f.steerAngle > 0) ? 2.4 : 0.08;
  }

  return {
    root, body, lean, anchors, wheels, steerG, drv, spot, cone,
    update,
    honk() { S.honk = 1; S.bobV -= 0.5; bobSp.kick(0.0, 0.5); },
    kick(x, z) { for (const s of beadSp) s.kick(x * 0.4, z * 0.4); charmSp.kick(x, z); bobSp.kick(x * 1.5, z * 1.5); S.rollV += x * 0.5; },
    dispose() { dispose(root); beads.dispose(); lights.dispose(); for (const o of own) { try { o.dispose && o.dispose(); } catch (e) { /* ignore */ } } for (const k in tex) tex[k].dispose(); for (const k in mats) mats[k].dispose(); },
  };
}

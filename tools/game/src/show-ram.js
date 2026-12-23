// Ramlila show: Ram, the blue archer (owner: show agent). Built for a right-handed archer: bow arm = his left (+X), the shooting line is +X, chest toward +Z.
// The caller mirrors the root (scale.x < 0) when the target is on his other side. The bow is a morph target pair (relaxed -> fully drawn), the string
// is two thin tubes between the tips and the nock, both arms are solved with two-bone IK each frame; everything else is rigid, plus shader cloth flutter.
import * as THREE from "three";
import { G, M4, aim, sweep, pathPoints, Mesher, COL, TAU, radial, clamp, lerp, ease, easeOut, ik2, qDir, createToyMaterial, perFigureUniforms } from "./show-kit.js";
import { addHead } from "./show-head.js";

const SKIN = COL.ramSkin, SKIN_DK = COL.ramSkinDk, metalO = (o) => Object.assign({ metal: 0.9, rough: 0.3, glow: 0.1 }, o);
const SH_Y = 20.7, CHEST_Y = 11.8, NECK_Y = 22.2, HEAD_Y = 26.2, HEAD_S = 1.32;
const L1 = 5.7, L2 = 5.3;
const HAND_REST_L = [5.4, 12.6, 1.3], HAND_REST_R = [-5.0, 12.2, 1.1];
// shooting pose (root frame): bow grip, quiver reach point, string hand at brace, anchor at full draw
export const RAM = { grip: [14.8, 24.2, 1.3], quiver: [-3.6, 26.2, -3.2], brace: [12.1, 23.0, 1.9], anchor: [-0.9, 23.3, 2.7], bowH: 10, braceK: 2.7, drawK: 7.2 };

// one bow limb (+Y), centreline x(y) = -k * (y/H)^p, as a tapered sweep; same topology for any k so two of them make a morph pair
function bowLimb(M, k, H, sgn) {
  const P = []; for (let i = 0; i <= 8; i++) { const t = i / 8, y = sgn * t * H; P.push([-k * Math.pow(t, 2.1), y, 0]); }
  M.add(sweep(P, (t) => 0.6 * (1 - 0.7 * t) + 0.1, 8, 24), null, (x, y, z) => (Math.abs(y) < 2.2 ? COL.goldDk : (Math.abs(y) % 3.4 < 0.5 ? COL.gold : COL.red)), { rough: 0.4, metal: 0.25, glow: 0.04 });
  M.add(G.sph(0.34, 8, 6), [P[8][0] - 0.1, P[8][1] + sgn * 0.15, 0], COL.goldHi, metalO());
}
function buildBow(k) {
  const M = new Mesher(); bowLimb(M, k, RAM.bowH, 1); bowLimb(M, k, RAM.bowH, -1);
  M.add(G.cap(0.55, 0.55, 2.4, 10, 2), [0, -1.2, 0], COL.red, { rough: 0.55 });                  // wrapped grip
  for (const y of [-1.1, 0, 1.1]) M.add(G.tor(0.58, 0.1, 12, 4), [0, y, 0], COL.gold, metalO());
  const g = M.build(); return g;
}

export function createRam(ctx, shared, bin, opts = {}) {
  const q = opts.q || 1, sg = (n) => Math.max(6, Math.round(n * q));
  const per = perFigureUniforms(), { mat, depth } = createToyMaterial(shared, per); bin.add(mat); bin.add(depth);
  const root = new THREE.Group(); root.name = "ram";
  const nodes = {}, restW = {}; let tris = 0;
  const mk = (name, parent, wx, wy, wz) => { const n = new THREE.Object3D(); n.name = name; const pr = restW[parent] || new THREE.Vector3(); n.position.set(wx - pr.x, wy - pr.y, wz - pr.z); restW[name] = new THREE.Vector3(wx, wy, wz); (nodes[parent] || root).add(n); nodes[name] = n; return n; };
  const place = (node, M, shadow = true, rebase = true) => {
    const g = M.build(); if (!g) return null; tris += M.tris; bin.add(g);
    if (rebase) { const r = restW[node.name]; g.translate(-r.x, -r.y, -r.z); g.computeBoundingSphere(); }
    const m = new THREE.Mesh(g, mat); m.castShadow = shadow; m.receiveShadow = true; m.customDepthMaterial = depth; m.name = node.name + "-mesh"; node.add(m); return m;
  };
  const spine = mk("spine", "", 0, 11.0, 0), chest = mk("chest", "spine", 0, CHEST_Y, 0), neck = mk("neck", "chest", 0, NECK_Y, 0), head = mk("head", "neck", 0, HEAD_Y, 0.3);

  // ---------------------------------------------------------------- legs, dhoti, sash (static on the root): a wide archer's stance
  {
    const M = new Mesher(), hem = 4.2, waist = 11.7;
    const pts = [[2.7, waist], [3.0, 11.0], [3.5, 9.6], [3.95, 8.0], [4.3, 6.4], [4.55, 5.0], [4.6, 4.7], [4.61, 4.69], [4.64, 4.5], [4.65, 4.49], [4.7, hem]];
    const sk = G.lathe(pts, sg(40)), p = sk.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), r = 1 + 0.045 * Math.cos(a * 11) * clamp((waist - p.getY(i)) / 3, 0, 1); p.setX(i, x * r * 1.12); p.setZ(i, z * r * 0.82); }
    sk.computeVertexNormals();
    M.add(sk, null, (x, y, z) => (y < 4.695 ? (y > 4.495 ? COL.red : COL.gold) : (Math.sin(Math.atan2(z, x) * 11) > 0.6 ? 0xe0ac10 : COL.yellow)), { rough: 0.62, flex: (x, y) => clamp((9.6 - y) / 4.6, 0, 1) * 0.8, seed: 0.15 });
    // red kamarband (waist sash) with a knot and two long tails
    M.add(G.tor(2.95, 0.42, sg(32), 6), [0, 11.55, 0, 0, 0, 0, 1.12, 1, 0.82], COL.red, { rough: 0.55 });
    M.add(G.sph(0.65, 10, 8), [-2.6, 11.4, 1.8], COL.red, { rough: 0.55 });
    for (const [s, ry] of [[1, 0.5], [-1, -0.3]]) M.add(G.extrude([[0, 0], [1.1, -0.2], [1.6, -5.2], [0.25, -4.6], [-0.1, -2]], 0.3, 0.08, 3), [-2.6, 11.5, 2.0, 0, ry * s - 0.3, 0.1 * s], COL.red, { flex: (x, y) => clamp((11.5 - y) / 4.5, 0, 1) * 1.1, rough: 0.6, seed: 0.7 + s * 0.1, smooth: true });
    // legs: front leg (+X) and back leg (-X), knees soft
    for (const s of [-1, 1]) {
      const k0 = [s * 3.0, 6.6, 0.5], a0 = [s * 3.5, 1.5, 0.4], dir = [a0[0] - k0[0], a0[1] - k0[1], a0[2] - k0[2]], len = Math.hypot(...dir);
      M.add(G.cap(1.3, 0.9, len, sg(12), 3), aim(...k0, ...dir), SKIN, { ao: 0.7, rough: 0.5 });
      M.add(G.sph(1.2, sg(12), sg(8)), k0, SKIN, { rough: 0.5 });
      M.add(G.tor(0.88, 0.15, sg(16), 6), [s * 3.5, 1.9, 0.4], COL.gold, metalO());
      M.add(G.ell(0.95, 0.62, 1.9, sg(14), sg(10)), [s * 3.55, 0.55, 1.0], SKIN, { ao: 0.7, rough: 0.5 });
      for (let t = 0; t < 5; t++) M.add(G.sph(t === 0 ? 0.3 : 0.26 - t * 0.012, 8, 6), [s * 3.55 + (2 - t) * 0.38, 0.38, 2.82 - Math.abs(t - 2) * 0.1], SKIN_DK, { rough: 0.5 });
    }
    place(root, M, true, false);
  }

  // ---------------------------------------------------------------- torso: slim, deep blue; necklaces, the long vanamala garland, the sacred thread
  {
    const M = new Mesher();
    const core = [[2.4, 11.8], [2.55, 12.8], [2.9, 14.4], [3.3, 16.4], [3.55, 18.4], [3.5, 20.0], [3.0, 21.0], [2.0, 21.7], [1.3, 22.0]];
    M.add(G.lathe(core, sg(32)), [0, 0, 0, 0, 0, 0, 1.05, 1, 0.72], SKIN, { ao: 0.74, rough: 0.5 });
    M.add(G.ell(2.0, 1.25, 1.1, sg(14), sg(10)), [-1.65, 17.7, 1.85], COL.ramSkin, { rough: 0.5 });          // pectorals
    M.add(G.ell(2.0, 1.25, 1.1, sg(14), sg(10)), [1.65, 17.7, 1.85], COL.ramSkin, { rough: 0.5 });
    M.add(G.cyl(1.15, 1.0, 2.2, sg(16)), [0, 21.2, 0], SKIN, { ao: 0.7, rough: 0.5 });                       // neck
    for (const s of [-1, 1]) M.add(G.sph(1.5, sg(14), sg(10)), [s * 3.9, 20.5, 0], SKIN, { rough: 0.5 });     // shoulders
    // necklaces: a gold collar and a pearl-and-gold rope with the Kaustubha jewel
    M.add(G.tor(1.65, 0.24, sg(26), 6), [0, 21.2, 0.25, 0, 0, 0, 1, 1, 0.9], COL.gold, metalO());
    for (let i = 0; i < 17; i++) { const a = -Math.PI * 0.42 + (i / 16) * Math.PI * 0.84, r = 2.7; M.add(G.sph(0.24, 8, 6), [Math.sin(a) * r * 1.0, 19.4 - Math.cos(a) * 1.3 + 1.3, 1.95 + Math.cos(a) * 0.55], i % 4 === 2 ? COL.goldHi : COL.cream, metalO({ rough: 0.3, glow: 0.05 })); }
    M.add(G.sph(0.55, 12, 8), [0, 18.4, 2.55], 0x2fd0c0, { glow: 2.2, seed: 0.35, rough: 0.2 });
    M.add(G.tor(0.62, 0.12, 14, 5), [0, 18.4, 2.6, Math.PI / 2, 0, 0], COL.gold, metalO());
    // vanamala: a heavy red and green garland from the shoulders to the knees
    const gar = [[-3.4, 20.6, 1.0], [-3.6, 17.0, 2.3], [-2.6, 13.0, 2.9], [-1.0, 9.0, 3.0], [-0.3, 6.6, 2.7], [0.4, 8.6, 3.0], [1.8, 12.6, 2.9], [3.0, 17.0, 2.3], [3.5, 20.6, 1.0]];
    M.add(sweep(gar, 0.42, 6, 40), null, 0x2f8a3c, { rough: 0.7, flex: (x, y) => clamp((13 - y) / 7, 0, 1) * 0.3, seed: 0.5 });
    const curve = new THREE.CatmullRomCurve3(gar.map((p) => new THREE.Vector3(...p)), false, "catmullrom", 0.5);
    for (let i = 0; i < 30; i++) { const v = curve.getPointAt((i + 0.5) / 30); M.add(G.sph(i % 3 === 1 ? 0.5 : 0.44, 8, 6), [v.x, v.y, v.z + 0.28], i % 3 === 1 ? COL.marigold : 0xd2262a, { rough: 0.55, glow: 0.12, seed: 0.5 + i * 0.01, flex: (x, y) => clamp((13 - y) / 7, 0, 1) * 0.3 }); }
    // sacred thread
    M.add(sweep([[-3.4, 20.2, 1.4], [-1.0, 17.0, 2.9], [1.6, 13.8, 2.6], [3.0, 11.8, 1.6]], 0.13, 5, 16), null, COL.white, { rough: 0.6 });
    place(chest, M);
  }

  // ---------------------------------------------------------------- head with the mukut, flowing hair, and a long scarf from the shoulders
  {
    const M = new Mesher(); addHead(M, { kind: "ram", skin: SKIN, crown: "tall", gem: COL.vermilion, seed: 0.2, q: q * 0.95 }); M.scaleAll(HEAD_S);
    const hm = place(head, M, true, false);
    const H = new Mesher();
    for (const s of [-1, 1]) H.add(sweep([[s * 0.6, 1.5, -1.5], [s * 1.1, -0.5, -2.2], [s * 1.5, -3.2, -2.6], [s * 1.3, -6.5, -2.4], [s * 1.0, -9.5, -2.0]], (t) => 0.7 * (1 - 0.6 * t) + 0.1, 6, 26), null, 0x16110f, { rough: 0.55, flex: (x, y) => clamp(-y / 7, 0, 1) * 0.9, seed: 0.3 + s * 0.1 });
    H.scaleAll(HEAD_S);
    place(head, H, false, false);
    const S = new Mesher();                 // the uttariya (scarf): from the shoulder, flowing back
    S.add(G.extrude([[0, 0], [1.4, -0.4], [2.2, -5.0], [3.2, -9.5], [0.6, -9.0], [-0.4, -4.0]], 0.22, 0.06, 4), [-3.6, 21.2, -1.2, 0, 0.35, 0.05], COL.red, { flex: (x, y) => clamp((21.2 - y) / 5, 0, 1) * 1.2, rough: 0.6, seed: 0.9, smooth: true });
    S.add(G.box(0.3, 9.0, 0.16, 0.05, 1), [-1.9, 16.8, -1.0, 0, 0.35, 0.1], COL.gold, { flex: (x, y) => clamp((21.2 - y) / 5, 0, 1) * 1.2, metal: 0.5, rough: 0.4, seed: 0.9 });
    place(chest, S, false);
    // quiver on the back, arrows poking out
    const Q = new Mesher();
    Q.add(G.cyl(1.0, 1.0, 9.0, sg(14)), aim(-2.0, 15.5, -3.4, -0.18, 1, -0.06), COL.wood, { rough: 0.55 });
    for (const t of [0.1, 0.45, 0.9]) Q.add(G.tor(1.05, 0.18, sg(16), 5), aim(-2.0 - 0.18 * 9 * t, 15.5 + 9 * t, -3.4 - 0.06 * 9 * t, -0.18, 1, -0.06), COL.gold, metalO());
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU, bx = -3.7 + Math.cos(a) * 0.45, bz = -3.8 + Math.sin(a) * 0.45; Q.add(G.cyl(0.08, 0.08, 4.4, 5), aim(bx, 24.2, bz, -0.05 + Math.cos(a) * 0.08, 1, Math.sin(a) * 0.08), COL.cream, { rough: 0.6 }); Q.add(G.cone(0.34, 1.4, 5), aim(bx, 27.4, bz, 0, 1, 0), i % 2 ? COL.red : COL.white, { rough: 0.6 }); }
    place(chest, Q, true);
  }

  // ---------------------------------------------------------------- arms: IK chains in the chest frame, rigid meshes on the joints
  const arm = (s) => {
    const sh = mk("sh" + s, "chest", s * 4.2, SH_Y, 0), el = new THREE.Object3D(), wr = new THREE.Object3D();
    el.position.set(0, L1, 0); sh.add(el); wr.position.set(0, L2, 0); el.add(wr);
    const U = new Mesher(), F = new Mesher(), Hh = new Mesher();
    U.add(G.cap(1.08, 0.88, L1, sg(12), 3), null, SKIN, { ao: 0.72, rough: 0.5 });
    U.add(G.cyl(1.0, 1.0, 1.1, sg(14)), [0, 3.4, 0], COL.gold, metalO({ glow: 0.2 }));
    U.add(G.tor(1.05, 0.14, sg(16), 5), [0, 4.0, 0], COL.goldHi, metalO());
    U.add(G.tor(1.0, 0.14, sg(16), 5), [0, 2.8, 0], COL.goldHi, metalO());
    U.add(G.sph(0.26, 8, 6), [0, 3.4, 1.0], COL.vermilion, { glow: 2.2, seed: 0.3 + s * 0.1, rough: 0.2 });
    F.add(G.cap(0.88, 0.66, L2, sg(12), 3), null, SKIN, { ao: 0.75, rough: 0.5 });
    for (const y of [3.6, 4.2, 4.8]) F.add(G.tor(0.68 - (y - 3.6) * 0.04, 0.1, sg(14), 5), [0, y, 0], COL.gold, metalO());
    Hh.add(G.ell(0.85, 0.95, 0.8, sg(10), sg(8)), [0, 0.85, 0], SKIN, { ao: 0.8, rough: 0.5 });
    Hh.add(G.cap(0.28, 0.24, 0.7, 7, 1), [0.7, 0.8, 0.4, 0.3, 0, -0.9], SKIN, { rough: 0.5 });
    Hh.add(G.ell(0.8, 0.3, 0.3, 8, 5), [0, 0.55, 0.74], SKIN_DK, { rough: 0.5 });
    const gu = U.build(), gf = F.build(), gh = Hh.build(); tris += U.tris + F.tris + Hh.tris; bin.add(gu); bin.add(gf); bin.add(gh);
    for (const [n, g] of [[sh, gu], [el, gf], [wr, gh]]) { const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; m.customDepthMaterial = depth; n.add(m); }
    return { sh, el, wr, S: new THREE.Vector3(s * 4.2, SH_Y - CHEST_Y, 0) };       // S: shoulder in chest-local coordinates
  };
  const armL = arm(1), armR = arm(-1);

  // ---------------------------------------------------------------- the bow: relaxed + fully drawn morph target, two string tubes
  const bowA = buildBow(RAM.braceK), bowB = buildBow(RAM.drawK); bin.add(bowA);
  { const pa = bowA.attributes.position, pb = bowB.attributes.position, na = bowA.attributes.normal, nb = bowB.attributes.normal, dp = new Float32Array(pa.count * 3), dn = new Float32Array(pa.count * 3);
    for (let i = 0; i < dp.length; i++) { dp[i] = pb.array[i] - pa.array[i]; dn[i] = nb.array[i] - na.array[i]; }
    bowA.morphAttributes.position = [new THREE.BufferAttribute(dp, 3)]; bowA.morphAttributes.normal = [new THREE.BufferAttribute(dn, 3)]; bowA.morphTargetsRelative = true; bowB.dispose(); tris += bowA.index.count / 3; }
  const bow = new THREE.Mesh(bowA, mat); bow.castShadow = true; bow.receiveShadow = true; bow.morphTargetInfluences = [0]; bow.frustumCulled = false; chest.add(bow);
  const strGeo = new THREE.CylinderGeometry(0.07, 0.07, 1, 5).translate(0, 0.5, 0); bin.add(strGeo);
  const strMat = new THREE.MeshBasicMaterial({ color: 0xf3ead2 }); bin.add(strMat);
  const str1 = new THREE.Mesh(strGeo, strMat), str2 = new THREE.Mesh(strGeo, strMat); str1.frustumCulled = str2.frustumCulled = false; chest.add(str1, str2);

  root.add(spine);
  const crownTop = HEAD_Y + HEAD_S * 4.83, scale = 32 / crownTop;
  root.scale.setScalar(scale); per.uHeight.value = 32; per.uBase.value = 0;

  // ---------------------------------------------------------------- per-frame pose
  // inputs (set by the sequence): raise 0..1 (bow lifted to the chest), extend 0..1 (bow arm thrown out to the target), hand 0..3 (string hand: hip -> quiver ->
  // string -> full-draw anchor), loose: seconds since the release (-1 = not released), look 0..1 (head turns down the arrow)
  const fig = { kind: "ram", root, per, mat, nodes, height: 32, scale, tris, chest, head, awake: true, mirror: false,
    pose: { raise: 0, extend: 0, hand: 0, look: 0, loose: -1, drop: 0 },
    nock: new THREE.Vector3(), hand: new THREE.Vector3(), aimDir: new THREE.Vector3(1, 0, 0), grip: new THREE.Vector3(), tipU: new THREE.Vector3(), tipL: new THREE.Vector3(), drawAmt: 0, holding: false };
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), E = new THREE.Vector3(), Tt = new THREE.Vector3(), pole = new THREE.Vector3(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
  const gripV = new THREE.Vector3(), nockV = new THREE.Vector3(), handV = new THREE.Vector3(), restStr = new THREE.Vector3(), tipU = new THREE.Vector3(), tipL = new THREE.Vector3(), anc = new THREE.Vector3();
  const READY = [6.8, 20.4, 2.5];                                                     // bow held up in front of the chest, string within reach of the right hand
  const lerp3 = (a, b, t, out) => out.set(lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t));
  const setArm = (A, target, poleV) => {
    ik2(A.S, target, L1, L2, poleV, E, Tt);
    v1.subVectors(E, A.S).normalize(); qDir(v1, qa); A.sh.quaternion.copy(qa);
    v2.subVectors(Tt, E).normalize(); qDir(v2, qb); A.el.quaternion.copy(qa).invert().multiply(qb);
  };
  const link = (m, a, b) => { v1.subVectors(b, a); const len = Math.max(v1.length(), 1e-3); m.position.copy(a); m.scale.set(1, len, 1); qDir(v1.multiplyScalar(1 / len), m.quaternion); };
  fig.update = (dt, t) => {
    const P = fig.pose, br = Math.sin(t * 0.95), lz = P.loose >= 0;
    chest.scale.set(1 + 0.006 * br, 1 + 0.012 * br, 1 + 0.006 * br);
    spine.rotation.set(0.01 * Math.sin(t * 0.4), 0, 0);
    head.rotation.set(0.03 * Math.sin(t * 0.6), P.look * 1.45 + 0.04 * Math.sin(t * 0.33), 0.02 * Math.sin(t * 0.5));
    // bow hand: rest -> ready (chest) -> thrown out
    lerp3(HAND_REST_L, READY, ease(P.raise), v1); lerp3([v1.x, v1.y, v1.z], RAM.grip, ease(P.extend), v1); v1.y += 0.12 * Math.sin(t * 0.8) * (1 - P.raise);
    gripV.set(v1.x, v1.y - CHEST_Y, v1.z);
    restStr.set(gripV.x - RAM.braceK, gripV.y, gripV.z);                                // the slack string's middle (brace height)
    // string hand
    const h = clamp(P.hand, 0, 3);
    if (h < 1) lerp3(HAND_REST_R, RAM.quiver, ease(h), handV);
    else if (h < 2) { const u = ease(h - 1); lerp3(RAM.quiver, [READY[0] - RAM.braceK, READY[1], READY[2]], u, handV); }
    else lerp3([READY[0] - RAM.braceK, READY[1], READY[2]], RAM.anchor, easeOut(h - 2), handV);
    if (P.drop > 0) lerp3([handV.x, handV.y, handV.z], HAND_REST_R, ease(P.drop), handV);
    handV.y -= CHEST_Y;
    const holding = h >= 1.8 && !lz;                                                    // the string rides in the hand from nocking until the release
    if (holding) nockV.copy(handV);
    else if (lz) { const tau = P.loose, f = Math.max(0, 1 - tau * 11); nockV.copy(restStr); nockV.x += (RAM.anchor[0] - restStr.x - 0 + 0) * 0; nockV.x += 0.9 * Math.exp(-tau * 6) * Math.cos(tau * 44); nockV.z += 0.7 * Math.exp(-tau * 6) * Math.sin(tau * 38); void f; }
    else nockV.copy(restStr);
    // follow-through: the released hand flies back, then settles with the path
    if (lz) { const k = (1 - Math.exp(-P.loose * 12)) * Math.exp(-P.loose * 1.6); handV.x -= 2.6 * k; handV.y += 1.0 * k; handV.z -= 1.5 * k; }
    // draw amount: how far the nock is from the brace position, relative to the full draw
    const full = Math.hypot(RAM.grip[0] - RAM.anchor[0], 0) - RAM.braceK;
    const dist = holding ? Math.hypot(gripV.x - nockV.x, gripV.y - nockV.y, gripV.z - nockV.z) : RAM.braceK;
    let draw = clamp((dist - RAM.braceK) / Math.max(1, full), 0, 1);
    fig.holding = holding; fig.drawAmt = draw;
    const infl = holding ? draw : (lz ? 0.12 * Math.exp(-P.loose * 6) * Math.cos(P.loose * 40) : 0);
    bow.position.copy(gripV); bow.morphTargetInfluences[0] = infl;
    const kx = lerp(RAM.braceK, RAM.drawK, clamp(infl, 0, 1.1));
    tipU.set(gripV.x - kx, gripV.y + RAM.bowH, gripV.z); tipL.set(gripV.x - kx, gripV.y - RAM.bowH, gripV.z);
    link(str1, tipU, nockV); link(str2, nockV, tipL);
    setArm(armL, gripV, pole.set(0.1, -0.5, -0.8));
    setArm(armR, handV, pole.set(-1, 0.25, -0.35));
    root.updateMatrixWorld(true);
    chest.localToWorld(fig.grip.copy(gripV)); chest.localToWorld(fig.nock.copy(nockV)); chest.localToWorld(fig.hand.copy(handV)); chest.localToWorld(fig.tipU.copy(tipU)); chest.localToWorld(fig.tipL.copy(tipL));
    fig.aimDir.subVectors(fig.grip, fig.nock).normalize();
    void anc;
  };
  fig.setVisible = (v) => { root.visible = v; };
  fig.headWorld = (out) => { head.updateWorldMatrix(true, false); return out.setFromMatrixPosition(head.matrixWorld); };
  fig.update(0, 0);
  return fig;
}

// Ramlila show: the giant arrow (owner: show agent). A gold-and-crimson shaft with a glowing head; nocked on Ram's string, then flown along a cubic Bezier that
// leaves along the nocked direction and drops onto Ravana's chest (it stays planted there). Flames and embers stream from the head; the moving light is a chain of
// static lamps along the path whose intensity follows the arrow (the lamp API has no setPosition).
import * as THREE from "three";
import { G, aim, sweep, Mesher, COL, TAU, radial, clamp, lerp, ease, createToyShared, createToyMaterial, perFigureUniforms, qDir } from "./show-kit.js";

export const ARROW_LEN = 17;
const metalO = (o) => Object.assign({ metal: 0.9, rough: 0.3, glow: 0.1 }, o);

export function createArrow(ctx, bin, parts, lamps) {
  const sh = createToyShared(); sh.uGlow.value = 1.7; sh.uLift.value = 0.22; sh.uRim.value = 0.4; sh.uFlood.value.set(0, 0, 0);
  const per = perFigureUniforms(), { mat, depth } = createToyMaterial(sh, per); bin.add(mat); bin.add(depth);
  const M = new Mesher(), L = ARROW_LEN;
  M.add(G.cap(0.28, 0.24, L - 4.0, 8, 2), [0, 0.5, 0], (x, y) => (Math.floor(y / 1.7) % 2 ? 0xc9962e : 0xa8741f), { metal: 0.45, rough: 0.4 });
  for (const y of [2.6, 8.0, L - 3.6]) M.add(G.tor(0.34, 0.1, 10, 5), [0, y, 0], COL.goldHi, metalO());
  M.add(G.sph(0.34, 8, 6), [0, 0.3, 0], COL.goldHi, metalO());                                         // nock
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; M.add(G.extrude([[0, 0], [1.9, 0.9], [1.8, 4.9], [0, 5.8]], 0.12, 0.03, 3), [Math.cos(a) * 0.2, 0.9, -Math.sin(a) * 0.2, 0, a, 0], i === 0 ? COL.white : COL.vermilion, { rough: 0.6 }); }
  const hy = L - 3.0;
  M.add(G.extrude([[-0.8, 0], [-1.0, 1.1], [0, 3.4], [1.0, 1.1], [0.8, 0]], 0.5, 0.1, 3), [0, hy, 0], 0xffa23a, { glow: 3.2, metal: 0.4, rough: 0.3, smooth: true });
  M.add(G.extrude([[-0.8, 0], [-1.0, 1.1], [0, 3.4], [1.0, 1.1], [0.8, 0]], 0.5, 0.1, 3), [0, hy, 0, 0, Math.PI / 2, 0], 0xffa23a, { glow: 3.2, metal: 0.4, rough: 0.3, smooth: true });
  M.add(G.cone(0.55, 1.2, 8), [0, hy - 0.5, 0, Math.PI, 0, 0], 0xff5a1a, { glow: 2.4 });
  const geo = M.build(); bin.add(geo);
  const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = false; mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 5;
  const group = new THREE.Group(); group.add(mesh); group.name = "show-arrow"; ctx.scene.add(group);

  // light chain: static lamps along the (deterministic) flight path, created by makeLights() after the first plan()
  const N = 9, chain = [];
  const P0 = new THREE.Vector3(), P1 = new THREE.Vector3(), P2 = new THREE.Vector3(), P3 = new THREE.Vector3(), tmp = new THREE.Vector3(), tan = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const bez = (u, out) => { const a = 1 - u; return out.set(0, 0, 0).addScaledVector(P0, a * a * a).addScaledVector(P1, 3 * a * a * u).addScaledVector(P2, 3 * a * u * u).addScaledVector(P3, u * u * u); };
  const bezT = (u, out) => { const a = 1 - u; return out.set(0, 0, 0).addScaledVector(tmp.copy(P1).sub(P0), 3 * a * a).addScaledVector(tmp.copy(P2).sub(P1), 6 * a * u).addScaledVector(tmp.copy(P3).sub(P2), 3 * u * u).normalize(); };
  const api = {
    group, mesh, flying: false, stuck: false, emit: 0, len: ARROW_LEN, dur: 2.6, head: new THREE.Vector3(), tailPos: new THREE.Vector3(), dir: new THREE.Vector3(1, 0, 0),
    hide() { mesh.visible = false; api.flying = false; api.stuck = false; for (const c of chain) c.h.setIntensity(0); },
    // pose with the tail at `tail`, pointing along `dir`
    pose(tail, dir) { mesh.visible = true; group.position.copy(tail); qDir(tmp.copy(dir).normalize(), group.quaternion); api.tailPos.copy(tail); api.dir.copy(dir).normalize(); api.head.copy(tail).addScaledVector(api.dir, ARROW_LEN - 1.2); },
    // set the flight: from `tail0` along `dir0`, to the planted pose whose tip pierces `target` (sunk `sink` of its length)
    plan(tail0, dir0, target, dur, sink = 0.4) {
      api.dur = dur; P0.copy(tail0);
      const hit = tmp.copy(target).sub(tail0); const hz = Math.hypot(hit.x, hit.z) || 1, dirHit = new THREE.Vector3(hit.x / hz * Math.cos(0.5), -Math.sin(0.5), hit.z / hz * Math.cos(0.5)).normalize();
      P3.copy(target).addScaledVector(dirHit, -ARROW_LEN * (1 - sink));
      P1.copy(P0).addScaledVector(dir0, Math.min(34, tail0.distanceTo(P3) * 0.5)); P1.y += 3;
      P2.copy(P3).addScaledVector(dirHit, -Math.min(30, tail0.distanceTo(P3) * 0.45)); P2.y += 10;
      api.dirHit = dirHit;
      api.spots = []; for (let i = 0; i < N; i++) { const u = (i + 0.7) / (N + 0.4); bez(u, tmp); bezT(u, tan); api.spots.push({ u, x: tmp.x + tan.x * (ARROW_LEN - 1.5), y: tmp.y + tan.y * (ARROW_LEN - 1.5), z: tmp.z + tan.z * (ARROW_LEN - 1.5) }); }
    },
    makeLights(lamps) {
      if (chain.length || !lamps || !api.spots) return;
      for (const s of api.spots) { const h = lamps.add({ position: new THREE.Vector3(s.x, s.y, s.z), color: 0xff8a36, intensity: 1, distance: 30, glow: 5.5, flicker: 0.35 }); if (h) { h.setIntensity(0); chain.push({ h, u: s.u }); } }
      bin.add({ dispose() { for (const c of chain) c.h.dispose(); } });
    },
    // fraction of the flight 0..1 (eased: a quick release, a floating middle)
    at(k) {
      const u = clamp(k, 0, 1), e = lerp(u, u * u * (3 - 2 * u), 0.35);
      bez(e, tmp); bezT(e, tan); api.pose(tmp, tan);
      for (const c of chain) { const d = (e - c.u) / 0.075; c.h.setIntensity(5.5 * Math.exp(-d * d) * (api.stuck ? 0 : 1)); }
      return e;
    },
    lightsOff() { for (const c of chain) c.h.setIntensity(0); },
    // plant lights at the arrow head after the hit (a steady fire glow is handled by the fire controller)
    dispose() { ctx.scene.remove(group); },
  };
  api.chain = chain;
  return api;
}

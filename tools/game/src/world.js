// World (owner: world agent). Night-monsoon temple-ruin valley: terrain + roads + river + waterfalls, temples, jungle, flowers, lamps, distant hills.
// Builders live in world-*.js; this file wires them together and exposes the contract API (see CONTRACT.md "world (B)").
import * as THREE from "three";
import { createShared, makeStructMaterial, goldMaterial, samplePath, TAU } from "./world-util.js";
import { WL, BOUNDS, L, ROADS, ZONES, ARENA, COLOSSEUM, ARENA_API, arenaAt } from "./world-layout.js";
import { buildTerrainData, makeSampler, buildTerrainGeometry, makeTerrainMaterial, makeDepthTexture, makeFlowTexture, chunkTerrain } from "./world-terrain.js";
import { createWater } from "./world-water.js";
import { buildGopuram, buildCompoundWalls } from "./world-gopuram.js";
import { buildStatues } from "./world-statues.js";
import { buildMandapa, buildShikhara } from "./world-halls.js";
import { buildStepwell, buildCave, buildWatchtower, buildColonnade } from "./world-ruins.js";
import { buildStoneBridge, buildRopeBridge, buildGhat, buildBanyanRuins, buildRoadside, buildStrings } from "./world-props.js";
import { buildHoysala, buildRoadShrine, roadShrineTree, buildLotusPavilion, buildHillShrine } from "./world-shrines.js";
import { buildFalls } from "./world-falls.js";
import { buildArena, arenaWalkPaths } from "./world-arena.js";
import { buildFoliage, buildBanyan } from "./world-foliage.js";
import { buildFlowers } from "./world-flowers.js";
import { buildFar } from "./world-far.js";

// yield to the event loop without the 1 s timer clamping that background tabs apply to setTimeout
const _mc = typeof MessageChannel !== "undefined" ? new MessageChannel() : null; let _res = null; if (_mc) _mc.port1.onmessage = () => { const r = _res; _res = null; r && r(); };
const tick = () => new Promise((r) => { if (_mc) { _res = r; _mc.port2.postMessage(0); } else setTimeout(r, 0); });
const DEV = typeof location !== "undefined" && location.hostname === "localhost";

export async function createWorld(ctx) {
  const T0 = performance.now(), lap = (n) => { if (DEV) console.info("[world] " + n + " " + Math.round(performance.now() - T0) + " ms"); };
  const { RAPIER } = ctx, ui = ctx.ui, level = (ctx.quality && ctx.quality.level) || "high";
  const prog = (p, t) => { try { ui && ui.setLoading && ui.setLoading(p, t); } catch (e) { /* ui is optional */ } };
  const group = new THREE.Group(); group.name = "world"; ctx.scene.add(group);
  const sh = createShared(), colliders = [], lampHandles = [], disposers = [], updaters = [], keepOut = [];
  const lampsApi = ctx.atmosphere && ctx.atmosphere.lamps;
  const lamp = (x, y, z, o = {}) => { if (!lampsApi) return null; try { const h = lampsApi.add(Object.assign({ position: new THREE.Vector3(x, y, z) }, o)); if (h) lampHandles.push(h); return h; } catch (e) { return null; } };

  // ---------- terrain ----------
  prog(0.22, "shaping the valley");
  const data = buildTerrainData(), S = makeSampler(data), H = S.heightAt;
  const terrainMat = makeTerrainMaterial(sh), terrainGeo = buildTerrainGeometry(data, data.noise);
  const terrainChunks = chunkTerrain(terrainGeo, data, 4), terrainMeshes = terrainChunks.map((cg) => { const m = new THREE.Mesh(cg, terrainMat); m.receiveShadow = true; m.name = "terrain"; group.add(m); return m; });
  { // heightfield collider (Rapier wants column-major: index = col(x) * (rows+1) + row(z))
    const n1 = data.n1, hf = new Float32Array(n1 * n1);
    for (let j = 0; j < n1; j++) for (let i = 0; i < n1; i++) hf[j * n1 + i] = data.H[i * n1 + j];
    const d = RAPIER.ColliderDesc.heightfield(data.N, data.N, hf, { x: data.N * data.cell, y: 1, z: data.N * data.cell }).setFriction(0.9);
    colliders.push(ctx.physics.addStatic(d, "world"));
    // invisible ring wall at the playable radius (backup for jumps over the cliffs)
    const seg = 64, rr = BOUNDS + 1;
    for (let k = 0; k < seg; k++) {
      const a = (k + 0.5) / seg * TAU, len = TAU * rr / seg / 2 + 0.6, yaw = -a + Math.PI / 2;
      colliders.push(ctx.physics.addStatic(RAPIER.ColliderDesc.cuboid(len, 40, 1.5).setTranslation(Math.cos(a) * rr, 20, Math.sin(a) * rr).setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }), "world"));
    }
  }
  const depthTex = makeDepthTexture(data), flowTex = makeFlowTexture(data); lap("terrain");
  await tick();

  const env = { ctx, THREE, RAPIER, sh, group, H, S, data, depthTex, flowTex, level, lamp, noise: data.noise, keepOut, colliders, disposers, updaters, mats: {}, prog, tick };
  env.mats.struct = makeStructMaterial(sh); env.mats.gold = goldMaterial(); disposers.push(() => { env.mats.struct.dispose(); env.mats.gold.dispose(); });
  const water = createWater(env); disposers.push(() => water.dispose());
  // the maidan is exported as soon as the terrain exists (the show module reads ctx.world.arena); keep-out circles cover the field so props stay off it
  const arena = ARENA_API();
  for (let u = -ARENA.halfL + 12; u <= ARENA.halfL - 11; u += 24) for (let v = -ARENA.halfW + 8; v <= ARENA.halfW - 7; v += 17) { const p = arenaAt(u, v); keepOut.push({ x: p.x, z: p.z, r: 16 }); }

  // ---------- builders ----------
  prog(0.3, "carving the gopuram");
  lap("pre-gopuram"); buildGopuram(env); lap("gopuram"); await tick();
  buildCompoundWalls(env); await tick();
  buildStatues(env); await tick();
  prog(0.36, "raising the sanctum");
  lap("statues"); buildMandapa(env); lap("mandapa"); await tick();
  buildShikhara(env, { x: L.shikhara.x, z: L.shikhara.z, y: L.shikhara.y, platform: true, s: 1, name: "shikhara" }); lap("shikhara"); await tick();
  prog(0.4, "building the ruins");
  buildStepwell(env); buildCave(env); buildWatchtower(env); buildColonnade(env); lap("ruins"); await tick();
  buildStoneBridge(env); buildRopeBridge(env); buildGhat(env); buildBanyanRuins(env); buildRoadside(env); lap("props"); await tick();
  buildHoysala(env); buildRoadShrine(env); buildLotusPavilion(env); buildHillShrine(env); lap("shrines"); await tick();
  prog(0.43, "letting the waterfalls loose");
  const falls = buildFalls(env); lap("falls"); await tick();
  prog(0.45, "raising the Ramlila maidan");
  buildArena(env); lap("arena"); await tick();
  prog(0.46, "growing the jungle");
  const fol = buildFoliage(env); lap("foliage"); buildBanyan(env, fol); roadShrineTree(env, fol); lap("banyan"); await tick();
  prog(0.5, "scattering flowers");
  buildFlowers(env, fol); lap("flowers"); await tick();
  buildStrings(env); buildFar(env); lap("strings+far");

  keepOut.push({ x: COLOSSEUM.x, z: COLOSSEUM.z, r: COLOSSEUM.r });         // people stay out of the boxing arena

  // ---------- paths ----------
  const pts = (arr) => arr.map(([x, z]) => ({ x, z })), ringPath = (cx, cz, r, n = 20) => Array.from({ length: n + 1 }, (_, i) => ({ x: cx + Math.cos(i / n * TAU) * r, z: cz + Math.sin(i / n * TAU) * r }));
  const drivePaths = ROADS.map((r) => ({ points: samplePath(r.pts, 8).pts.map((p) => ({ x: p.x, z: p.z })), width: r.w }));
  const walkPaths = ROADS.map((r) => ({ points: samplePath(r.pts, 6).pts.map((p) => ({ x: p.x, z: p.z })), width: r.w + 2 }));
  const sw = L.stepwell, sq = 16.8;
  walkPaths.push(
    { points: ringPath(0, 10, 11), width: 4 }, { points: ringPath(L.banyan.x, L.banyan.z, 7.6), width: 2.6 }, { points: ringPath(L.pond.x, L.pond.z, L.pond.r + 3.4, 28), width: 2.6 }, { points: ringPath(L.hill.x, L.hill.z, 8.2, 16), width: 2.4 },
    { points: ringPath(L.hoysala.x, L.hoysala.z, 12.5, 18), width: 3 }, { points: pts([[-16, -52], [-16, -76], [-16, -100], [-14, -118]]), width: 4 }, { points: pts([[16, -52], [16, -76], [16, -100], [14, -118]]), width: 4 },
    { points: pts([[-17, -102], [-17, -132], [17, -132], [17, -102]]), width: 3.5 }, { points: pts([[10, 52], [22, 53.4], [34, 52]]), width: 3 }, { points: pts([[-17, -29], [-17, -12], [-8, -4]]), width: 3 }, { points: pts([[17, -29], [17, -12], [8, -4]]), width: 3 },
    { points: [{ x: sw.x - sq, z: sw.z - sq }, { x: sw.x + sq, z: sw.z - sq }, { x: sw.x + sq, z: sw.z + sq }, { x: sw.x - sq, z: sw.z + sq }, { x: sw.x - sq, z: sw.z - sq }], width: 2.6 },
    { points: pts([[44, 62], [44, 84], [58, 79]]), width: 3 }, { points: pts([[-84, 52], [-84, 40], [-84, 22]]), width: 3.4 },
  );
  walkPaths.push(...arenaWalkPaths());
  const zoneSlots = ZONES.map((z) => ({ x: z.x, z: z.z, yaw: z.yaw, radius: z.radius, name: z.name }));
  prog(0.52, "lighting the lamps");
  if (DEV) { let tris = 0, meshes = 0; group.traverse((o) => { if (o.isMesh) { meshes++; const g = o.geometry, n = g.index ? g.index.count / 3 : g.attributes.position.count / 3; tris += n * (o.isInstancedMesh ? o.count : 1); } }); console.info("[world] meshes " + meshes + ", triangles " + Math.round(tris) + ", lamps " + lampHandles.length + ", colliders " + colliders.length); }
  lap("done");
  const api = {
    heightAt: H, waterLevel: WL, arena, spawn: { x: L.spawn.x, z: L.spawn.z, yaw: L.spawn.yaw }, zoneSlots, keepOut, drivePaths, walkPaths,
    waterfalls: falls.waterfalls, bounds: { radius: BOUNDS },
    slopeAt: S.slopeAt, roadEdge: S.roadEdge, group,
    update(dt, t) {
      const ck = ctx.clock; sh.U.uTime.value = t;
      if (ck) { sh.U.uDay.value = ck.daylight; sh.U.uLamp.value = ck.lampLevel; sh.U.uWet.value = 0.3 + 0.7 * ck.rain; }
      else sh.U.uWet.value = 1 - 0.4 * (ctx.atmosphere && ctx.atmosphere.state ? ctx.atmosphere.state.clearing || 0 : 0);
      for (let i = 0; i < updaters.length; i++) updaters[i](dt, t);
    },
    dispose() {
      for (const h of lampHandles) { try { h.dispose(); } catch (e) { /* gone */ } }
      for (const c of colliders) { try { ctx.physics.world.removeCollider(c, false); } catch (e) { /* world already freed */ } }
      for (const f of disposers) { try { f(); } catch (e) { console.error(e); } }
      terrainChunks.forEach((c) => c.dispose()); ctx.scene.remove(group); terrainGeo.dispose(); terrainMat.dispose(); depthTex.dispose(); flowTex.dispose(); sh.dispose();
    },
  };
  return api;
}

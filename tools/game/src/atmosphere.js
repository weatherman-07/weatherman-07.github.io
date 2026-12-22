// Atmosphere (agent D): owns the whole look. Renderer setup (ACES, sRGB, soft shadows from ONE moon/sun light that follows the
// vehicle with texel snapping), procedural sky dome + PMREM environment, height fog tinted by the sky, hemisphere fill, lamps with a
// pooled set of real point lights, rain, lightning, post chain, the stormy-night -> golden-dawn morph and adaptive quality.
// Parts live in atmo-*.js: sky, lamps, rain, lightning, post, chunks (global fog/shadow shader patches).
import * as THREE from "three";
import { createSky } from "./atmo-sky.js";
import { createLamps } from "./atmo-lamps.js";
import { createRain } from "./atmo-rain.js";
import { createLightning } from "./atmo-lightning.js";
import { createPost } from "./atmo-post.js";
import { createBirds } from "./atmo-birds.js";
import { installChunks, uninstallChunks } from "./atmo-chunks.js";

const MAX_LIGHTS = 8;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---- palettes: stormy night -> clearing twilight -> golden-pink dawn (sRGB hex, converted to linear by THREE.Color)
const COLS = ["zenith", "mid", "horizon", "ground", "glow", "cloudDark", "cloudLit", "key", "hemiSky", "hemiGround", "sun", "rainAmb", "shadowTint", "highTint"];
const NUMS = ["keyI", "hemiI", "fogD", "cover", "exposure", "bloom", "vig", "grain", "sat", "con", "wind", "lift"];
const mkKey = (o) => { const k = {}; for (const n of COLS) k[n] = Array.isArray(o[n]) ? new THREE.Color().setRGB(o[n][0], o[n][1], o[n][2]) : new THREE.Color(o[n]); for (const n of NUMS) k[n] = o[n]; return k; };
const NIGHT = mkKey({
  zenith: 0x060a22, mid: 0x0f2248, horizon: 0x1b4352, ground: 0x070c10, glow: 0x3c1e0a, cloudDark: 0x090f1e, cloudLit: 0x2a3b5c,
  key: 0x8fa6d6, hemiSky: 0x5a78b8, hemiGround: 0x1c2420, sun: 0xffb070, rainAmb: [0.17, 0.22, 0.32], shadowTint: [0.84, 1.0, 1.1], highTint: [1.12, 1.0, 0.84],
  keyI: 3.0, hemiI: 1.05, fogD: 0.0092, cover: 0.62, exposure: 1.0, bloom: 0.55, vig: 0.5, grain: 0.03, sat: 1.12, con: 0.32, wind: 0.016, lift: 0.006,
});
const TWILIGHT = mkKey({
  zenith: 0x131c44, mid: 0x3a4670, horizon: 0x8f7488, ground: 0x15161c, glow: 0x7a3d22, cloudDark: 0x2a2d48, cloudLit: 0x8a7390,
  key: 0xb2a2cc, hemiSky: 0x6a6a96, hemiGround: 0x241f24, sun: 0xffb070, rainAmb: [0.3, 0.3, 0.38], shadowTint: [0.92, 0.98, 1.08], highTint: [1.1, 1.0, 0.86],
  keyI: 2.9, hemiI: 1.1, fogD: 0.0078, cover: 0.52, exposure: 1.05, bloom: 0.55, vig: 0.48, grain: 0.028, sat: 1.12, con: 0.3, wind: 0.012, lift: 0.006,
});
const DAWN = mkKey({
  zenith: 0x34478f, mid: 0xd98aa6, horizon: 0xffbf86, ground: 0x3a2c22, glow: 0xff9d52, cloudDark: 0x7b5578, cloudLit: 0xffc7a0,
  key: 0xffc58f, hemiSky: 0x8c9cd0, hemiGround: 0x5a4632, sun: 0xffc890, rainAmb: [0.55, 0.45, 0.4], shadowTint: [0.95, 0.93, 1.08], highTint: [1.1, 1.0, 0.88],
  keyI: 4.0, hemiI: 1.0, fogD: 0.0062, cover: 0.42, exposure: 1.08, bloom: 0.5, vig: 0.4, grain: 0.02, sat: 1.2, con: 0.26, wind: 0.008, lift: 0.004,
});
const mixKey = (out, A, B, t) => { for (const n of COLS) out[n].copy(A[n]).lerp(B[n], t); for (const n of NUMS) out[n] = lerp(A[n], B[n], t); return out; };

// ---- quality ladder: index 0 is best. pr multiplies the base pixel ratio
const TIERS = [
  { level: "high", pr: 1.0, bloom: true, bloomScale: 0.5, fxaa: true, msaa: true, shadow: 2048, every: 1, rain: 1.0, rip: 1.0, lights: 8, clouds: 5, lens: true, mist: 1.0 },
  { level: "high", pr: 0.8, bloom: true, bloomScale: 0.5, fxaa: true, msaa: false, shadow: 2048, every: 1, rain: 0.9, rip: 0.9, lights: 8, clouds: 5, lens: true, mist: 1.0 },
  { level: "medium", pr: 0.85, bloom: true, bloomScale: 0.4, fxaa: true, msaa: false, shadow: 1536, every: 1, rain: 0.7, rip: 0.6, lights: 6, clouds: 4, lens: false, mist: 0.8 },
  { level: "medium", pr: 0.7, bloom: true, bloomScale: 0.33, fxaa: true, msaa: false, shadow: 1024, every: 1, rain: 0.55, rip: 0.5, lights: 5, clouds: 4, lens: false, mist: 0.7 },
  { level: "low", pr: 0.65, bloom: false, bloomScale: 0.25, fxaa: false, msaa: false, shadow: 1024, every: 2, rain: 0.4, rip: 0.3, lights: 4, clouds: 3, lens: false, mist: 0.5 },
  { level: "low", pr: 0.5, bloom: false, bloomScale: 0.25, fxaa: false, msaa: false, shadow: 512, every: 2, rain: 0.3, rip: 0.2, lights: 3, clouds: 3, lens: false, mist: 0.3 },
];
const LEVEL_TIER = { high: 0, medium: 2, low: 4 };

export function createAtmosphere(ctx) {
  const { renderer, scene, camera } = ctx;
  const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const C = (h) => new THREE.Color(h);

  // ---------------------------------------------------------------- renderer
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const chunks = installChunks();

  // ---------------------------------------------------------------- state
  // storm: rain/thunder intensity, clearing: 0 storm -> 1 dawn, flash: lightning level, wind 0..1 (gusts), shelter 0..1 (a roof is overhead: rain thins out)
  const state = { storm: 1, clearing: 0, flash: 0, wind: 0, shelter: 0 };
  let T = 0, clearTarget = 0, clearFirst = true;
  const P = mkKey({ ...Object.fromEntries(COLS.map((n) => [n, 0])), ...Object.fromEntries(NUMS.map((n) => [n, 0])) });   // current (blended) palette
  const Ptmp = mkKey({ ...Object.fromEntries(COLS.map((n) => [n, 0])), ...Object.fromEntries(NUMS.map((n) => [n, 0])) });

  // directions (unit vectors pointing from the scene toward the body)
  const dirFrom = (ax, az, el, out) => { const e = (el * Math.PI) / 180, l = Math.hypot(ax, az); return out.set((ax / l) * Math.cos(e), Math.sin(e), (az / l) * Math.cos(e)); };
  const MOON_AZ = [-0.55, -0.83], KEY_AZ = [-0.88, -0.47], SUN_AZ = [0.45, -0.89];
  // the visible moon sits front-left; its light comes a little more from the side and higher, so faces toward the camera still read
  const moonVis = dirFrom(MOON_AZ[0], MOON_AZ[1], 21, V3()), moonLight = dirFrom(KEY_AZ[0], KEY_AZ[1], 50, V3());
  const sunVis = V3(), sunLight = V3(), lightDir = V3(), scatterDir = V3(), moonCol = C(0xa9c0f0);
  const flashCol = C(0xaec4ff);

  // ---------------------------------------------------------------- sky, fog, env
  const sky = createSky(ctx); scene.add(sky.mesh);
  const fog = new THREE.FogExp2(0x1b4352, P.fogD || 0.0105); scene.fog = fog;
  renderer.setClearColor(0x1b4352, 1);
  const pmrem = new THREE.PMREMGenerator(renderer); let envRT = null, envC = -1, envFlashed = false, envClock = 0;
  const regenEnv = () => {
    const old = envRT; envRT = pmrem.fromScene(sky.envScene, 0, 0.1, 100); scene.environment = envRT.texture; if (old) old.dispose(); envClock = 0;
  };

  // ---------------------------------------------------------------- lights
  const hemi = new THREE.HemisphereLight(0x38517f, 0x141a18, 0.9); hemi.name = "hemi"; scene.add(hemi);
  const key = new THREE.DirectionalLight(0x8fa6d6, 2.8); key.name = "key-light"; key.castShadow = true;
  const SH = 35;
  key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.05; key.shadow.radius = 2.2;
  Object.assign(key.shadow.camera, { left: -SH, right: SH, top: SH, bottom: -SH, near: 4, far: 280 }); key.shadow.camera.updateProjectionMatrix();
  scene.add(key, key.target);
  const lampSys = createLamps(ctx, null, MAX_LIGHTS);
  const rain = createRain(ctx, lampSys.lightUniforms, MAX_LIGHTS);
  const lightning = createLightning(ctx, sky);
  const birds = createBirds(ctx);
  let post = null, postBroken = false;
  try { post = createPost(ctx); } catch (e) { console.error("atmosphere: post-processing unavailable, falling back to direct rendering", e); post = null; }

  // ---------------------------------------------------------------- quality
  let tier = 0, basePR = ctx.quality.pixelRatio || 1, appliedPR = ctx.quality.pixelRatio || 1, shadowEvery = 1, shadowFrame = 0, mistQ = 1, lensOn = true;
  const size0 = renderer.getSize(new THREE.Vector2()); let W = size0.x || innerWidth, H = size0.y || innerHeight;
  const applyPixelRatio = () => {
    const pr = clamp(basePR * TIERS[tier].pr, 0.5, 3);
    ctx.quality.pixelRatio = appliedPR = pr;
    renderer.setPixelRatio(pr); renderer.setSize(W, H, false);
    if (post) post.resize(W, H);
    return pr;
  };
  const setShadowSize = (n) => {
    if (key.shadow.mapSize.x === n) return;
    key.shadow.mapSize.set(n, n); if (key.shadow.map) { key.shadow.map.dispose(); key.shadow.map = null; }
  };
  function applyTier(i) {
    tier = clamp(Math.round(i), 0, TIERS.length - 1); const Q = TIERS[tier];
    ctx.quality.level = Q.level;
    const pr = applyPixelRatio();
    if (post) post.setOptions({ bloom: Q.bloom, bloomScale: Q.bloomScale, fxaa: Q.fxaa, msaa: Q.msaa && pr <= 1.3 && !ctx.touch, lens: Q.lens });
    setShadowSize(Q.shadow); shadowEvery = Q.every;
    rain.setQuality(Q.rain, Q.rip); lampSys.setActiveLights(Q.lights); sky.setCloudQuality(Q.clouds); mistQ = Q.mist; lensOn = Q.lens;
  }
  // adaptive quality: rolling frame time; step down after sustained slowness, cautiously back up when there is lots of headroom.
  // If two steps in a row do not make frames any faster, the bottleneck is not rendering (CPU, vsync throttle): restore and stop.
  let lastFrame = performance.now(), avgMs = 16.7, slowMs = 0, fastMs = 0, coolMs = 0, warm = 90, floorTier = 0, lastUp = -1e9;
  let dropAvg = 0, noGain = 0, giveUp = false, tierBeforeDrops = 0;
  const resetAdapt = (floor) => { floorTier = floor; dropAvg = 0; noGain = 0; giveUp = false; warm = 40; coolMs = 4000; slowMs = fastMs = 0; };
  const sample = () => {
    const now = performance.now(), ft = now - lastFrame; lastFrame = now;
    if (document.hidden || ft > 500 || ft <= 0) return;
    if (warm > 0) { warm--; return; }
    avgMs += (ft - avgMs) * 0.05;
    if (ctx.quality.adaptive === false || giveUp) return;
    if ((coolMs -= ft) > 0) return;
    if (avgMs > 23.5 && avgMs < 400) {
      fastMs = 0; slowMs += ft;
      if (slowMs > 2200 && tier < TIERS.length - 1) {
        if (dropAvg > 0) noGain = avgMs > dropAvg * 0.93 ? noGain + 1 : 0;           // did the previous step help?
        if (noGain >= 2) { giveUp = true; applyTier(tierBeforeDrops); return; }
        if (dropAvg === 0) tierBeforeDrops = tier;
        if (now - lastUp < 20000) floorTier = tier + 1;                              // we stepped up and it did not hold: remember the ceiling
        dropAvg = avgMs; applyTier(tier + 1); slowMs = 0; warm = 40; coolMs = 3500;
      }
    } else {
      slowMs = Math.max(0, slowMs - ft * 2);
      if (avgMs < 12.8 && tier > floorTier) { fastMs += ft; if (fastMs > 25000) { applyTier(tier - 1); lastUp = now; fastMs = 0; dropAvg = 0; noGain = 0; warm = 40; coolMs = 5000; } } else fastMs = 0;
    }
  };

  // ---------------------------------------------------------------- per-frame
  const rayO = { x: 0, y: 0, z: 0 }, UPDIR = { x: 0, y: 1, z: 0 };
  let shelterClock = 0, shelterTarget = 0;
  const envOpts = {}, rainOpts = {}, tune = { rainAlpha: 1, rainAmb: 1, horizon: 1.35, mist: 1 };
  const focus = V3(), tmp = V3(), tmp2 = V3(), fwd = V3(), up = V3(0, 1, 0), basisR = V3(), basisU = V3(), snapT = V3();
  const sunNdc = V3();
  const amb = new THREE.Color();
  let boostSm = 0;
  const focusPos = () => (ctx.vehicle && ctx.vehicle.state ? ctx.vehicle.state.position : camera.position);
  const heightAt = (x, z) => (ctx.world && ctx.world.heightAt ? ctx.world.heightAt(x, z) : 0);

  // key light follows the focus; its position is snapped to whole shadow texels in light space (no shimmer while driving)
  function followKey() {
    const f = focusPos(), L = lightDir;
    basisR.crossVectors(up, L); if (basisR.lengthSq() < 1e-6) basisR.set(1, 0, 0); basisR.normalize();
    basisU.crossVectors(L, basisR);
    const texel = (2 * SH) / key.shadow.mapSize.x;
    const a = Math.round(f.dot(basisR) / texel) * texel, b = Math.round(f.dot(basisU) / texel) * texel, c = f.dot(L);
    snapT.set(0, 0, 0).addScaledVector(basisR, a).addScaledVector(basisU, b).addScaledVector(L, c);
    key.target.position.copy(snapT);
    key.position.copy(snapT).addScaledVector(L, 130);
    key.target.updateMatrixWorld(); key.updateMatrixWorld();
  }

  function apply(dt, first) {
    const c = state.clearing, lvl = state.flash;
    // palette
    mixKey(Ptmp, NIGHT, TWILIGHT, sstep(0, 0.55, c)); mixKey(P, Ptmp, DAWN, sstep(0.45, 1, c));
    const dawn = sstep(0.3, 0.95, c), sunUp = sstep(0.25, 1, c), w = sstep(0.38, 0.85, c);
    // sun / moon / key light directions
    const sunEl = lerp(-9, 9, sunUp);
    dirFrom(SUN_AZ[0], SUN_AZ[1], sunEl, sunVis); dirFrom(SUN_AZ[0], SUN_AZ[1], Math.max(14, sunEl + 12), sunLight);
    lightDir.copy(moonLight).lerp(sunLight, w).normalize();
    scatterDir.copy(moonVis).lerp(sunVis, w).normalize();
    if (lvl > 0.01) lightDir.lerp(lightning.out.dir, clamp(lvl * 0.85, 0, 0.85)).normalize();
    // low light needs more bias or the terrain shows acne bands (slope-scaled by the light's elevation)
    key.shadow.normalBias = clamp(0.05 / Math.max(0.3, lightDir.y), 0.05, 0.17); key.shadow.bias = -0.0004 - 0.0006 * (1 - clamp(lightDir.y * 1.6, 0, 1));
    // sky
    const U = sky.U;
    U.uTime.value = T; U.uClear.value = c; U.uCover.value = P.cover; U.uStar.value = 1 - sstep(0.1, 0.55, c);
    U.uMoonVis.value = 1 - sstep(0.15, 0.65, c); U.uSunVis.value = sstep(0.35, 0.8, c); U.uDawnGlow.value = dawn;
    U.uZenith.value.copy(P.zenith); U.uMid.value.copy(P.mid); U.uHorizon.value.copy(P.horizon).multiplyScalar(lerp(tune.horizon, 1.12, dawn)); U.uGround.value.copy(P.ground); U.uGlowCol.value.copy(P.glow);
    U.uCloudDark.value.copy(P.cloudDark); U.uCloudLit.value.copy(P.cloudLit); U.uSunCol.value.copy(P.sun); U.uMoonCol.value.copy(moonCol);
    U.uMoonDir.value.copy(moonVis); U.uSunDir.value.copy(sunVis);
    U.uWind.value.set(P.wind * (0.6 + 0.7 * state.storm), P.wind * 0.4);
    U.uFlash.value = lvl * 0.62;
    // fog: colour == the sky's horizon colour, so terrain dissolves into the sky seamlessly
    fog.color.copy(P.horizon);
    if (lvl > 0.01) fog.color.lerp(flashCol, Math.min(0.5, lvl * 0.6)).multiplyScalar(1 + lvl * 0.7);
    fog.density = P.fogD * (1 + 0.42 * state.storm);
    renderer.setClearColor(fog.color, 1);
    if (chunks && chunks.fogPatched) {
      const wl = ctx.world && ctx.world.waterLevel;
      chunks.H.set(0.03, typeof wl === "number" ? wl : 0, 0.75 * mistQ * tune.mist * (1 - 0.5 * c), T);
      chunks.GLOW.set(P.glow.r, P.glow.g, P.glow.b, dawn);
      const l = Math.hypot(sunVis.x, sunVis.z) || 1; chunks.AZ.set(sunVis.x / l, sunVis.z / l, 0, 0);
    }
    // lights
    key.color.copy(P.key); if (lvl > 0.01) key.color.lerp(flashCol, Math.min(1, lvl * 1.1));
    key.intensity = P.keyI * (1 + 2.4 * lvl);
    hemi.color.copy(P.hemiSky); hemi.groundColor.copy(P.hemiGround); if (lvl > 0.01) hemi.color.lerp(flashCol, Math.min(0.8, lvl));
    hemi.intensity = P.hemiI * (1 + 1.8 * lvl);
    renderer.toneMappingExposure = P.exposure;
    // environment map: regenerate when the palette moved enough (cheap: 256px cube), and at the peak/end of a flash
    envClock += dt;
    if (first || (Math.abs(c - envC) > 0.045 && envClock > 0.25)) { envC = c; regenEnv(); envFlashed = false; }
    else if (!envFlashed && lvl > 0.5 && envClock > 0.1 && tier < 4) { regenEnv(); envFlashed = true; }
    else if (envFlashed && lvl < 0.06 && envClock > 0.1) { regenEnv(); envFlashed = false; }
  }

  function updatePost() {
    if (!post) return;
    const U = post.U, c = state.clearing, lvl = state.flash, veh = ctx.vehicle && ctx.vehicle.state;
    const speed = veh ? clamp((veh.speed || 0) / 110, 0, 1) : 0, boosting = veh && veh.boosting ? 1 : 0;
    boostSm += (boosting - boostSm) * Math.min(1, 0.12 + 0.0 * speed);
    U.uTime.value = (performance.now() % 100000) / 1000;
    U.uExposure.value = P.exposure; U.uVig.value = P.vig + 0.1 * boostSm; U.uGrain.value = P.grain; U.uSat.value = P.sat; U.uCon.value = P.con; U.uLift.value = P.lift;
    U.uFlash.value = lvl; U.uCA.value = 0.0011 + 0.0028 * speed * speed + 0.0035 * boostSm; U.uBoost.value = ctx.calm ? 0 : boostSm * 0.6;
    U.uShadowTint.value.set(P.shadowTint.r, P.shadowTint.g, P.shadowTint.b); U.uHighTint.value.set(P.highTint.r, P.highTint.g, P.highTint.b);
    U.uLens.value = lensOn && post.lensEnabled && !ctx.calm ? 0.42 * state.storm : 0;
    post.bloom.strength = P.bloom * (1 + 0.6 * lvl); post.bloom.threshold = 1.0; post.bloom.radius = 0.62;
    // dawn shafts toward the sun when it is in front of the camera
    camera.getWorldDirection(fwd);
    const facing = fwd.dot(sunVis);
    let god = 0;
    if (c > 0.35 && facing > 0.05) {
      sunNdc.copy(sunVis).multiplyScalar(800).add(camera.position).project(camera);
      U.uSunUV.value.set(sunNdc.x * 0.5 + 0.5, sunNdc.y * 0.5 + 0.5);
      god = sstep(0.4, 1, c) * sstep(0.05, 0.4, facing) * (1 - state.storm);
    }
    U.uGod.value = god * 0.4; U.uGodCol.value.set(P.sun.r, P.sun.g, P.sun.b).multiplyScalar(1.1);
  }

  // the storm breaks: one last close strike when the final zone is found, and a softer echo a moment later
  let finale = 0;
  const offCleared = ctx.events.on("cleared", () => { api.flash(1, { distance: 85 + Math.random() * 40 }); finale = T + 2.4; });

  // ---------------------------------------------------------------- public API
  const api = {
    lamps: lampSys.api, state, rain, lightning, sky, post,
    get tier() { return tier; },
    setClearing(v) { clearTarget = clamp(+v || 0, 0, 1); if (clearFirst) { state.clearing = clearTarget; clearFirst = false; } },
    // manual lightning (intensity 0..1, opts {distance, azimuth}); emits the `lightning` event like any strike
    flash(intensity = 1, opts) { lightning.strike({ calm: ctx.calm, focus: focusPos(), heightAt }, clamp(intensity, 0.05, 1), opts); },
    setQuality(level) { if (level in LEVEL_TIER) { applyTier(LEVEL_TIER[level]); resetAdapt(tier); } },     // the chosen level is also the best tier adaptation may return to
    setTier(i) { applyTier(i); resetAdapt(tier); },
    resize(w, h) { W = w; H = h; if (post) post.resize(w, h); },
    update(dt, t) {
      T += dt;
      // clearing follows the target (slew-limited so a sudden jump, e.g. progress reset, is still a smooth morph)
      const dc = clearTarget - state.clearing; state.clearing += clamp(dc, -dt * 0.25, dt * 0.25);
      const c = state.clearing;
      const base = 0.86 + 0.14 * Math.sin(T * 0.05 + 0.7) * Math.cos(T * 0.021);
      state.storm = clamp(base, 0, 1) * (1 - sstep(0.04, 0.5, c));
      const f = focusPos(); focus.copy(f);
      if (finale && T >= finale) { finale = 0; api.flash(0.7, { distance: 190 }); }
      envOpts.storm = state.storm; envOpts.clearing = c; envOpts.calm = ctx.calm; envOpts.focus = focus; envOpts.heightAt = heightAt;
      const L = lightning.update(dt, envOpts);
      state.flash = L.level;
      apply(dt, false);
      amb.copy(P.rainAmb);
      // shelter: five cheap upward rays around the vehicle a few times per second; under a real roof (not a lantern string) rain thins out
      if ((shelterClock -= dt) <= 0) {
        shelterClock = 0.12; shelterTarget = 0;
        if (ctx.physics && ctx.physics.raycast && ctx.vehicle) {
          let hits = 0;
          try {
            for (let i = 0; i < 5; i++) {
              rayO.x = f.x + (i === 1 ? 2.4 : i === 2 ? -2.4 : 0); rayO.z = f.z + (i === 3 ? 2.4 : i === 4 ? -2.4 : 0); rayO.y = f.y + 1.4;
              const h = ctx.physics.raycast(rayO, UPDIR, 14); if (h && h.toi > 0.8) hits++;
            }
          } catch (e) { hits = 0; }
          shelterTarget = sstep(0.35, 0.8, hits / 5);
        }
      }
      state.shelter += (shelterTarget - state.shelter) * (1 - Math.exp(-dt * 2.5));
      const ro = rainOpts;
      ro.intensity = state.storm * (ctx.calm ? 0.55 : 1) * (1 - 0.78 * state.shelter); ro.camera = camera; ro.focus = focus; ro.flash = state.flash; ro.moonDir = scatterDir;
      ro.moonCol = tmp.set(P.key.r, P.key.g, P.key.b).multiplyScalar(0.55); ro.amb = tmp2.set(amb.r, amb.g, amb.b).multiplyScalar(tune.rainAmb);
      ro.fogD = fog.density; ro.vehicle = ctx.vehicle; ro.heightAt = heightAt; ro.waterLevel = ctx.world ? ctx.world.waterLevel : null; ro.alpha = tune.rainAlpha * 0.5 * (1 - 0.45 * sstep(0.3, 1, c)); ro.windScale = ctx.calm ? 0.5 : 1;
      rain.update(dt, ro);
      state.wind = clamp(Math.hypot(rain.wind.x, rain.wind.y) / 9, 0, 1) * state.storm;
      birds.update(T, (1 - state.storm) * sstep(0.55, 0.92, c), focus, fog.density, fog.color);
      lightning.setPx(rain.uniforms.uPx.value, fog.density);
      lampSys.uniforms.uFogDensity.value = fog.density;
      lampSys.update(dt, T, focus, 1 - 0.55 * sstep(0.5, 1, c));
      if (!ctx.quality.pixelRatio || Math.abs(ctx.quality.pixelRatio - appliedPR) > 1e-3) { basePR = ctx.quality.pixelRatio / TIERS[tier].pr; applyPixelRatio(); }   // someone else changed it
    },
    render(dt) {
      sample();
      sky.follow(camera);
      if (shadowEvery <= 1 || shadowFrame++ % shadowEvery === 0) { renderer.shadowMap.autoUpdate = true; followKey(); } else renderer.shadowMap.autoUpdate = false;
      updatePost();
      if (post && !postBroken) {
        try { post.render(dt); } catch (e) { postBroken = true; console.error("atmosphere: post chain failed, using direct rendering", e); renderer.setRenderTarget(null); }
      }
      if (!post || postBroken) renderer.render(scene, camera);
    },
    dispose() {
      scene.remove(sky.mesh, hemi, key, key.target);
      sky.dispose(); lampSys.dispose(); rain.dispose(); lightning.dispose(); birds.dispose();
      if (post) post.dispose();
      key.dispose(); hemi.dispose && hemi.dispose();
      if (envRT) envRT.dispose(); pmrem.dispose(); scene.environment = null; scene.fog = null;
      offCleared(); uninstallChunks();
    },
  };
  api.debug = { tune, P, NIGHT, TWILIGHT, DAWN, key, hemi, fog, chunks, sky, lampSys, pmrem, apply: (d = 0) => apply(d, false), regenEnv, applyTier, TIERS };

  // initial look + tier (before the first frame: shaders compile with the final light counts)
  applyTier(ctx.quality.level in LEVEL_TIER ? LEVEL_TIER[ctx.quality.level] : 0); floorTier = tier;
  apply(0, true); followKey();
  return api;
}

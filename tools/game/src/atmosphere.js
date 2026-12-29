// Atmosphere (agent D): owns the whole look, derived every frame from the world clock (ctx.clock: hour, smoothed weather, sun/moon).
//   atmo-look      per-time-of-day palettes (midnight ... night) blended by hour, then bent by the weather
//   atmo-sky       procedural dome: gradient, stars, moon, sun, clouds, lightning flash (also rendered into the PMREM environment)
//   atmo-lamps     hundreds of lamps (glow sprites) + a pool of real point lights; everything scaled by clock.lampLevel
//   atmo-rain      streaks / ripples / roof sparks      atmo-lightning  bolts + flash      atmo-birds  day birds
//   atmo-post      bloom + grade + FXAA/MSAA           atmo-chunks     global fog / shadow / IBL shader patches
// One shadow-casting light follows the vehicle: the sun by day, the moon by night, crossfaded through twilight without pops.
// Every derived value is eased towards its target, so jumping the clock or changing the weather morphs instead of popping.
import * as THREE from "three";
import { createSky } from "./atmo-sky.js";
import { createLamps } from "./atmo-lamps.js";
import { createRain } from "./atmo-rain.js";
import { createLightning } from "./atmo-lightning.js";
import { createPost } from "./atmo-post.js";
import { createBirds } from "./atmo-birds.js";
import { installChunks, uninstallChunks } from "./atmo-chunks.js";
import { createLook, blank, COLS, NUMS, clamp, lerp, sstep } from "./atmo-look.js";

const MAX_LIGHTS = 8;

// ---- quality ladder: index 0 is best. pr multiplies the base pixel ratio; env = minimum seconds between environment-map rebuilds
const TIERS = [
  { level: "high", pr: 1.0, bloom: true, bloomScale: 0.5, fxaa: true, msaa: true, shadow: 2048, every: 1, rain: 1.0, rip: 1.0, lights: 8, clouds: 5, lens: true, mist: 1.0, env: 0.9 },
  { level: "high", pr: 0.8, bloom: true, bloomScale: 0.5, fxaa: true, msaa: false, shadow: 2048, every: 1, rain: 0.9, rip: 0.9, lights: 8, clouds: 5, lens: true, mist: 1.0, env: 1.1 },
  { level: "medium", pr: 0.85, bloom: true, bloomScale: 0.4, fxaa: true, msaa: false, shadow: 1536, every: 1, rain: 0.7, rip: 0.6, lights: 6, clouds: 4, lens: false, mist: 0.8, env: 1.6 },
  { level: "medium", pr: 0.7, bloom: true, bloomScale: 0.33, fxaa: true, msaa: false, shadow: 1024, every: 1, rain: 0.55, rip: 0.5, lights: 5, clouds: 4, lens: false, mist: 0.7, env: 2.2 },
  { level: "low", pr: 0.65, bloom: false, bloomScale: 0.25, fxaa: false, msaa: false, shadow: 1024, every: 2, rain: 0.4, rip: 0.3, lights: 4, clouds: 3, lens: false, mist: 0.5, env: 3.5 },
  { level: "low", pr: 0.5, bloom: false, bloomScale: 0.25, fxaa: false, msaa: false, shadow: 512, every: 2, rain: 0.3, rip: 0.2, lights: 3, clouds: 3, lens: false, mist: 0.3, env: 5 },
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

  // ---------------------------------------------------------------- the clock (a frozen 22:30 storm if the integrator did not provide one)
  const fbClock = (() => {
    const th = (2 * Math.PI * (22.5 - 6)) / 24, e = Math.sin(th);
    return { hour: 22.5, sunDir: V3(Math.cos(th) * 0.92, e, -0.38).normalize(), moonDir: V3(-Math.cos(th) * 0.92 + 0.15, -e, 0.38).normalize(),
      daylight: 0, twilight: 0, night: 1, overcast: 1, lampLevel: 1, rain: 1, cloud: 1, fog: 0.3, lightning: 1, wind: 0.9 };
  })();
  const getClock = () => ctx.clock || fbClock;

  // storm: rain/thunder amount (= clock.rain), clearing: bright and calm (= daylight * (1 - rain)), flash: lightning level,
  // wind: clock.wind, shelter 0..1 (a roof is overhead: rain thins out)
  const state = { storm: 0, clearing: 0, flash: 0, wind: 0, shelter: 0 };
  let T = 0, flashVis = 0;

  // ---------------------------------------------------------------- look: target palette + eased current palette
  const look = createLook(), P = blank(), Pt = blank();
  let coverS = 0.6;
  const sunD = V3(0, 1, 0), moonD = V3(0, -1, 0), visSun = V3(), visMoon = V3(), Ls = V3(), Lm = V3(), lightDir = V3(0, 1, 0), scatterDir = V3();
  const keyCol = new THREE.Color(), moonCol = C(0xa9c0f0), flashCol = C(0xaec4ff), tmpC = new THREE.Color();
  // light direction with a minimum elevation (a sun/moon at the horizon would give endless, acne-prone shadows)
  const liftDir = (d, minY, out) => { out.copy(d); if (d.y < minY) { const s = Math.sqrt(1 - minY * minY) / (Math.hypot(d.x, d.z) || 1); out.set(d.x * s, minY, d.z * s); } return out; };
  // visible bodies hug the sky a little lower than the light (so they show up in the third-person view); azimuth is untouched
  const compress = (d, out) => { const el = Math.asin(clamp(d.y, -1, 1)), el2 = el > 0.52 ? 0.52 + (el - 0.52) * 0.45 : el, ch = Math.cos(el2) / (Math.hypot(d.x, d.z) || 1); return out.set(d.x * ch, Math.sin(el2), d.z * ch); };

  // ---------------------------------------------------------------- sky, fog, env
  const sky = createSky(ctx); scene.add(sky.mesh);
  const fog = new THREE.FogExp2(0x1b4352, 0.0105); scene.fog = fog;
  renderer.setClearColor(0x1b4352, 1);
  // environment: the sky dome is rendered into a small half-float cube (128 px faces) and convolved into ONE reused PMREM target (no allocations,
  // the material bindings never change). The two steps run on consecutive frames; between rebuilds a shared per-channel gain tracks the sky's
  // average colour and brightness, so the ambient light follows the clock smoothly and a rebuild only has to fix the structure (sun/moon/glow).
  const pmrem = new THREE.PMREMGenerator(renderer);
  const cubeRT = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType, generateMipmaps: false }), cubeCam = new THREE.CubeCamera(0.1, 100, cubeRT);
  let envRT = null, envJob = 0, envClock = 0;
  const SIG = 21, sigNow = new Float32Array(SIG), sigBuilt = new Float32Array(SIG), sigPend = new Float32Array(SIG);
  const avgNow = new THREE.Color(), avgBuilt = new THREE.Color(1, 1, 1), avgPend = new THREE.Color(1, 1, 1);
  let uSunVisV = 0, uMoonVisV = 0, hzB = 1;
  // average sky colour (per channel): gradient + clouds
  const skyAvg = (out) => {
    const cv = coverS, k = 1 - 0.55 * cv;
    out.setRGB(
      (0.28 * P.zenith.r + 0.34 * P.mid.r + 0.38 * P.horizon.r * hzB) * k + (0.65 * P.cloudLit.r + 0.35 * P.cloudDark.r) * 0.55 * cv + 0.02,
      (0.28 * P.zenith.g + 0.34 * P.mid.g + 0.38 * P.horizon.g * hzB) * k + (0.65 * P.cloudLit.g + 0.35 * P.cloudDark.g) * 0.55 * cv + 0.02,
      (0.28 * P.zenith.b + 0.34 * P.mid.b + 0.38 * P.horizon.b * hzB) * k + (0.65 * P.cloudLit.b + 0.35 * P.cloudDark.b) * 0.55 * cv + 0.02);
    return out;
  };
  const signature = (o) => {
    let i = 0; const put = (c, m) => { o[i++] = c.r * m; o[i++] = c.g * m; o[i++] = c.b * m; };
    put(P.zenith, 0.5); put(P.mid, 0.5); put(P.horizon, 0.5 * hzB); put(P.glow, 0.5 * P.glowAmt);
    o[i++] = visSun.x * uSunVisV; o[i++] = visSun.y * uSunVisV; o[i++] = visSun.z * uSunVisV; o[i++] = visMoon.x * uMoonVisV; o[i++] = visMoon.y * uMoonVisV; o[i++] = visMoon.z * uMoonVisV;
    o[i++] = coverS; o[i++] = uSunVisV; o[i++] = uMoonVisV;
  };
  const envStart = () => { cubeCam.update(renderer, sky.envScene); signature(sigPend); skyAvg(avgPend); envJob = 1; envClock = 0; };       // frame N: draw the sky into the cube
  const envFinish = () => { envRT = pmrem.fromCubemap(cubeRT.texture, envRT); scene.environment = envRT.texture; sigBuilt.set(sigPend); avgBuilt.copy(avgPend); envJob = 0; };   // frame N+1: convolve

  // ---------------------------------------------------------------- lights
  const hemi = new THREE.HemisphereLight(0x5a78b8, 0x1c2420, 1.0); hemi.name = "hemi"; scene.add(hemi);
  const key = new THREE.DirectionalLight(0x8fa6d6, 3.0); key.name = "key-light"; key.castShadow = true;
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
  let tier = 0, basePR = ctx.quality.pixelRatio || 1, appliedPR = ctx.quality.pixelRatio || 1, shadowEvery = 1, shadowFrame = 0, mistQ = 1, lensOn = true, envGap = 0.9;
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
    rain.setQuality(Q.rain, Q.rip); lampSys.setActiveLights(Q.lights); sky.setCloudQuality(Q.clouds); mistQ = Q.mist; lensOn = Q.lens; envGap = Q.env;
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
  const envOpts = {}, rainOpts = {}, tune = { rainAlpha: 1, rainAmb: 1, mist: 1, ibl: 1, fog: 1, light: 1 };
  const focus = V3(), tmp = V3(), tmp2 = V3(), fwd = V3(), up = V3(0, 1, 0), basisR = V3(), basisU = V3(), snapT = V3(), keyV = V3();
  const sunNdc = V3();
  let boostSm = 0, first = true, wSun = 0, wMoon = 0, keyI = 0;
  const focusPos = () => { const f = ctx.focus || (ctx.vehicle && ctx.vehicle.state); return f && f.position ? f.position : camera.position; };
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

  // 1. target palette from the clock, eased into the current palette (a jump of the clock becomes a ~1 s morph)
  function computeLook(dt) {
    const clk = getClock();
    look.sample(clk.hour, Pt); look.shade(Pt, clk);
    const cover = look.cover(clk);
    if (first) {
      for (const n of COLS) P[n].copy(Pt[n]); for (const n of NUMS) P[n] = Pt[n];
      sunD.copy(clk.sunDir); moonD.copy(clk.moonDir); coverS = cover;
    } else {
      const k = 1 - Math.exp(-dt / 0.4), kd = 1 - Math.exp(-dt / 0.3);
      for (const n of COLS) P[n].lerp(Pt[n], k); for (const n of NUMS) P[n] += (Pt[n] - P[n]) * k;
      sunD.lerp(clk.sunDir, kd); if (sunD.lengthSq() < 1e-6) sunD.copy(clk.sunDir); sunD.normalize();
      moonD.lerp(clk.moonDir, kd); if (moonD.lengthSq() < 1e-6) moonD.copy(clk.moonDir); moonD.normalize();
      coverS += (cover - coverS) * k;
    }
  }

  // 2. everything that reads the palette: bodies, key light, sky, fog, hemisphere, environment, exposure
  function applyLook(dt) {
    const clk = getClock(), dayF = clk.daylight, ov = clk.overcast, fogAmt = sstep(0.25, 1, clk.fog);
    const fv = flashVis = state.flash * (1 - 0.55 * dayF);
    compress(sunD, visSun); compress(moonD, visMoon);
    // --- the key light: sun by day, moon by night, intensity-weighted so the direction and brightness cross over smoothly (a short
    //     twilight gap with no direct light in between). The morning ramp starts earlier: dawn already gets its golden light.
    const morning = clk.hour < 12;
    wSun = morning ? sstep(-0.11, 0.02, sunD.y) : sstep(-0.04, 0.08, sunD.y);
    wMoon = morning ? sstep(0.14, 0.26, moonD.y) : sstep(0.09, 0.21, moonD.y);      // the moon leaves before the sun arrives: the direction swings while there is no direct light
    const IS = P.sunI * wSun, IM = P.moonI * wMoon;
    liftDir(sunD, morning ? 0.17 : 0.14, Ls); liftDir(moonD, 0.2, Lm);
    keyV.set(0, 0.001, 0).addScaledVector(Ls, IS).addScaledVector(Lm, IM);
    lightDir.copy(keyV).normalize();
    keyI = IS + IM;
    keyCol.setRGB(P.sunKey.r * IS + P.moonKey.r * IM, P.sunKey.g * IS + P.moonKey.g * IM, P.sunKey.b * IS + P.moonKey.b * IM).multiplyScalar(1 / Math.max(keyI, 1e-4));
    if (keyI < 1e-3) keyCol.copy(P.moonKey);
    if (fv > 0.01) lightDir.lerp(lightning.out.dir, clamp(fv * 0.85, 0, 0.85)).normalize();
    scatterDir.copy(visSun).multiplyScalar(IS + 0.001).addScaledVector(visMoon, IM).normalize();
    // low light needs more bias or the terrain shows acne bands (slope-scaled by the light's elevation)
    key.shadow.normalBias = clamp(0.05 / Math.max(0.3, lightDir.y), 0.05, 0.17); key.shadow.bias = -0.0004 - 0.0006 * (1 - clamp(lightDir.y * 1.6, 0, 1));
    key.shadow.radius = lerp(2.4, 1.6, wSun) * (1 + 1.4 * ov);
    key.color.copy(keyCol); if (fv > 0.01) key.color.lerp(flashCol, Math.min(1, fv * 1.1));
    key.intensity = (keyI * (1 + 2.4 * fv) + 2.2 * fv) * tune.light;
    hemi.color.copy(P.hemiSky); hemi.groundColor.copy(P.hemiGround); if (fv > 0.01) hemi.color.lerp(flashCol, Math.min(0.8, fv));
    hemi.intensity = P.hemiI * (1 + 1.8 * fv);
    renderer.toneMappingExposure = P.exposure;

    // --- sky dome
    hzB = P.hzBoost;
    uSunVisV = sstep(-0.05, 0.03, visSun.y) * (1 - 0.8 * fogAmt); uMoonVisV = sstep(-0.05, 0.06, visMoon.y) * (1 - 0.85 * dayF) * (1 - 0.8 * fogAmt);
    const U = sky.U;
    U.uTime.value = T; U.uClear.value = 0; U.uCover.value = coverS; U.uStar.value = P.stars; U.uStarDens.value = P.starDens; U.uCloudEdge.value = lerp(0.6, 1, clk.cloud);
    U.uMoonVis.value = uMoonVisV; U.uSunVis.value = uSunVisV; U.uDawnGlow.value = P.twi; U.uHazeH.value = lerp(0.2, 0.3, dayF); U.uMoonR.value = 0.072 * P.moonSize; U.uRayAmt.value = lerp(1, 0.3, dayF * (1 - P.twi));
    U.uZenith.value.copy(P.zenith); U.uMid.value.copy(P.mid); U.uHorizon.value.copy(P.horizon).multiplyScalar(hzB); U.uGround.value.copy(P.ground);
    U.uGlowCol.value.copy(P.glow).multiplyScalar(P.glowAmt);
    U.uCloudDark.value.copy(P.cloudDark); U.uCloudLit.value.copy(P.cloudLit); U.uSunCol.value.copy(P.sun); U.uMoonCol.value.copy(moonCol);
    U.uMoonDir.value.copy(visMoon); U.uSunDir.value.copy(visSun);
    U.uWind.value.set(0.004 + 0.014 * clk.wind, (0.004 + 0.014 * clk.wind) * 0.4);
    U.uFlash.value = fv * 0.62;

    // --- fog: colour == the sky's horizon colour, so terrain dissolves into the sky seamlessly
    fog.color.copy(P.horizon);
    if (fv > 0.01) fog.color.lerp(flashCol, Math.min(0.5, fv * 0.6)).multiplyScalar(1 + fv * 0.7);
    fog.density = P.fogD * tune.fog;
    renderer.setClearColor(fog.color, 1);
    if (chunks && chunks.fogPatched) {
      const wl = ctx.world && ctx.world.waterLevel;
      chunks.H.set(P.fogK, typeof wl === "number" ? wl : 0, P.mist * mistQ * tune.mist, T);
      chunks.GLOW.set(P.glow.r * P.glowAmt, P.glow.g * P.glowAmt, P.glow.b * P.glowAmt, P.twi);
      const l = Math.hypot(visSun.x, visSun.z) || 1; chunks.AZ.set(visSun.x / l, visSun.z / l, 0, 0);
    }

    // --- environment: rebuilt only when the sky's structure changed enough (and not too often); the shared gain tracks colour + brightness in between
    envClock += dt;
    if (envJob === 1) envFinish();
    else {
      signature(sigNow);
      let d = 0; for (let i = 0; i < SIG; i++) d += Math.abs(sigNow[i] - sigBuilt[i]) * (i >= 12 && i < 18 ? 3.2 : 1);
      skyAvg(avgNow);
      const rr = Math.max(avgNow.r / avgBuilt.r, avgBuilt.r / avgNow.r, avgNow.b / avgBuilt.b, avgBuilt.b / avgNow.b), urgent = rr > 1.9;        // the gain cannot cover a huge swing (clock jump)
      if (first) { envStart(); envFinish(); }
      else if ((urgent && envClock > 0.3) || (envClock > envGap && d > 0.2) || (envClock > 14 && d > 0.02)) envStart();
    }
    if (chunks && chunks.iblPatched) {
      skyAvg(avgNow);
      const f = (1 + 2.0 * fv) * tune.ibl, g = (n, b) => clamp((n + 0.02) / (b + 0.02), 0.2, 5) * f;
      chunks.IBL.set(g(avgNow.r, avgBuilt.r), g(avgNow.g, avgBuilt.g), g(avgNow.b, avgBuilt.b), 1);
    }
  }

  function updatePost() {
    if (!post) return;
    const clk = getClock(), U = post.U, dayF = clk.daylight, fv = flashVis, veh = ctx.player && ctx.player.state && ctx.player.state.mode === "foot" ? null : ctx.vehicle && ctx.vehicle.state;      // speed effects only while driving
    const speed = veh ? clamp((veh.speed || 0) / 110, 0, 1) : 0, boosting = veh && veh.boosting ? 1 : 0;
    boostSm += (boosting - boostSm) * 0.12;
    U.uTime.value = (performance.now() % 100000) / 1000;
    U.uExposure.value = P.exposure; U.uVig.value = P.vig + 0.1 * boostSm; U.uGrain.value = P.grain; U.uSat.value = P.sat; U.uCon.value = P.con; U.uLift.value = P.lift;
    U.uFlash.value = fv; U.uCA.value = 0.0011 + 0.0028 * speed * speed + 0.0035 * boostSm; U.uBoost.value = ctx.calm ? 0 : boostSm * 0.6;
    U.uShadowTint.value.set(P.shadowTint.r, P.shadowTint.g, P.shadowTint.b); U.uHighTint.value.set(P.highTint.r, P.highTint.g, P.highTint.b);
    U.uLens.value = lensOn && post.lensEnabled && !ctx.calm ? 0.42 * clamp(clk.rain * 1.15, 0, 1) : 0;
    post.bloom.strength = P.bloom * (1 + 0.6 * fv); post.bloom.threshold = P.bloomThr; post.bloom.radius = 0.62;
    // light shafts toward the sun when it is low and in front of the camera (strongest at dawn / sunset)
    camera.getWorldDirection(fwd);
    const facing = fwd.dot(visSun);
    let god = 0;
    if (facing > 0.05 && visSun.y > -0.1) {
      sunNdc.copy(visSun).multiplyScalar(800).add(camera.position).project(camera);
      U.uSunUV.value.set(sunNdc.x * 0.5 + 0.5, sunNdc.y * 0.5 + 0.5);
      god = (0.55 * P.twi + 0.07 * dayF * (1 - clk.overcast)) * sstep(0.05, 0.4, facing) * sstep(-0.1, 0.03, visSun.y) * (1 - clk.rain);
    }
    U.uGod.value = god * 0.8; U.uGodCol.value.set(P.sun.r, P.sun.g, P.sun.b).multiplyScalar(1.1);
  }

  // the storm breaks: one last close strike when the final zone is found (if it is actually stormy), and a softer echo a moment later
  let finale = 0;
  const offCleared = ctx.events.on("cleared", () => { if (getClock().rain > 0.25) { api.flash(1, { distance: 85 + Math.random() * 40 }); finale = T + 2.4; } });

  // ---------------------------------------------------------------- public API
  const api = {
    lamps: lampSys.api, state, rain, lightning, sky, post,
    get tier() { return tier; },
    setClearing() { /* legacy: the world clock owns time of day and weather now (state.clearing = daylight * (1 - rain)) */ },
    // manual lightning (intensity 0..1, opts {distance, azimuth}); emits the `lightning` event like any strike
    flash(intensity = 1, opts) { lightning.strike({ calm: ctx.calm, focus: focusPos(), heightAt }, clamp(intensity, 0.05, 1), opts); },
    setQuality(level) { if (level in LEVEL_TIER) { applyTier(LEVEL_TIER[level]); resetAdapt(tier); } },     // the chosen level is also the best tier adaptation may return to
    setTier(i) { applyTier(i); resetAdapt(tier); },
    resize(w, h) { W = w; H = h; if (post) post.resize(w, h); },
    update(dt, t) {
      T += dt;
      const clk = getClock();
      state.storm = clk.rain; state.clearing = clk.daylight * (1 - clk.rain); state.wind = clk.wind;
      const f = focusPos(); focus.copy(f);
      computeLook(dt);
      if (finale && T >= finale) { finale = 0; api.flash(0.7, { distance: 190 }); }
      envOpts.storm = clamp((clk.lightning - 0.35) / 0.65, 0, 1); envOpts.clearing = 0; envOpts.calm = ctx.calm; envOpts.focus = focus; envOpts.heightAt = heightAt;
      const L = lightning.update(dt, envOpts);
      state.flash = L.level;
      applyLook(dt);
      // shelter: five cheap upward rays around the player a few times per second; under a real roof (not a lantern string) rain thins out
      if ((shelterClock -= dt) <= 0) {
        shelterClock = 0.12; shelterTarget = 0;
        if (ctx.physics && ctx.physics.raycast) {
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
      // rain: exactly the clock's amount (0 = no rain at all, drizzle = thin), lit by the dominant light and the sky's ambient
      const ro = rainOpts;
      ro.intensity = Math.max(0, clk.rain - 0.02) * 1.02 * (ctx.calm ? 0.55 : 1) * (1 - 0.78 * state.shelter); ro.camera = camera; ro.focus = focus; ro.flash = flashVis; ro.moonDir = scatterDir;
      ro.moonCol = tmp.set(keyCol.r, keyCol.g, keyCol.b).multiplyScalar(0.55 * Math.min(1, keyI / 3)); ro.amb = tmp2.set(P.rainAmb.r, P.rainAmb.g, P.rainAmb.b).multiplyScalar(tune.rainAmb);
      ro.fogD = fog.density; ro.vehicle = ctx.vehicle; ro.heightAt = heightAt; ro.waterLevel = ctx.world ? ctx.world.waterLevel : null;
      ro.alpha = tune.rainAlpha * lerp(0.5, 0.36, clk.daylight); ro.windScale = ctx.calm ? 0.5 : 1; ro.wind = clk.wind;
      rain.update(dt, ro);
      // birds: dawn, day and the golden hour (not in rain, fewer under heavy cloud)
      const birdLight = clamp(clk.daylight + clk.twilight * 0.9, 0, 1);
      birds.update(T, sstep(0.25, 0.7, birdLight) * (1 - clamp(clk.rain * 1.6, 0, 1)) * (1 - 0.6 * clk.overcast) * (1 - 0.7 * sstep(0.4, 1, clk.fog)), focus, fog.density, fog.color);
      lightning.setPx(rain.uniforms.uPx.value, fog.density);
      lampSys.uniforms.uFogDensity.value = fog.density;
      lampSys.update(dt, T, focus, clk.lampLevel);
      if (!ctx.quality.pixelRatio || Math.abs(ctx.quality.pixelRatio - appliedPR) > 1e-3) { basePR = ctx.quality.pixelRatio / TIERS[tier].pr; applyPixelRatio(); }   // someone else changed it
      first = false;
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
      if (envRT) envRT.dispose(); cubeRT.dispose(); pmrem.dispose(); scene.environment = null; scene.fog = null;
      offCleared(); uninstallChunks();
    },
  };
  api.debug = { tune, P, Pt, look, key, hemi, fog, chunks, sky, lampSys, pmrem, applyTier, TIERS, regenEnv: () => { envStart(); envFinish(); }, get light() { return { lightDir, keyI, wSun, wMoon, visSun, visMoon, sunD, moonD }; } };

  // initial look + tier (before the first frame: shaders compile with the final light counts)
  applyTier(ctx.quality.level in LEVEL_TIER ? LEVEL_TIER[ctx.quality.level] : 0); floorTier = tier;
  { const clk = getClock(); state.storm = clk.rain; state.clearing = clk.daylight * (1 - clk.rain); state.wind = clk.wind; focus.copy(focusPos()); }
  computeLook(0); applyLook(0); followKey();
  first = false;
  return api;
}

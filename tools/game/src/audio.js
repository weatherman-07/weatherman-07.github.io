// Audio orchestrator (owner: audio agent). 100% WebAudio synthesis, no files. See CONTRACT.md "audio (E)".
//   createAudio(ctx) -> { start, setMuted, toggleMute, muted, running, update, dispose, rainPresets, rain, setRain, graph }
// The AudioContext is created lazily on the first user gesture (capture-phase listeners on window, removed once it is running),
// muting persists in localStorage "weather-muted" and suspends the context to save CPU. Graph:
//   layers -> buses (veh | amb | sfx | music -> duck) -> master -> compressor -> tone low-pass -> soft ceiling -> destination
//   + a shared convolution reverb (dark stone / foliage IR) fed by sends.
// Layers: audio-engine (putt-putt), audio-drive (tyres, wind, squeal, landing, splash, boost), audio-ambience (rain, wind, jungle,
// birds, chimes; selectable rain presets), audio-sfx (bells, thunder, impacts, horn, UI), audio-music (tanpura + raga phrases + dawn
// theme), audio-life (positional waterfalls + animal / pedestrian / pandit voices on life:sound), audio-clock (time-of-day events),
// audio-show (the Ramlila: conch, dhol, bow + arrow, fire, fireworks, crowd, on show:* events).
// Story mode: audio-story.js (createStoryAudio, mounted by main) builds its own layer on this graph through graph() + core.addons.
// While the player walks (ctx.focus.mode "foot") the rickshaw is parked: engine and tyre layers are silent and the listener leans
// from the camera towards the walker.
import { clamp, sstep, glide, G, F, curveLimit, curveBuzz, makeNoise, makeIR, fin } from "./audio-util.js";
import { createEngine } from "./audio-engine.js";
import { createDrive } from "./audio-drive.js";
import { createAmbience, RAIN_PRESETS, DEFAULT_RAIN } from "./audio-ambience.js";
import { createSfx } from "./audio-sfx.js";
import { createMusic } from "./audio-music.js";
import { createAudioLife } from "./audio-life.js";
import { createClockLayer } from "./audio-clock.js";
import { createShowAudio } from "./audio-show.js";

const KEY = "weather-muted", RAIN_KEY = "weather-rain", MASTER = 0.5;
const AC = typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext);
const readMuted = () => { try { const v = localStorage.getItem(KEY); return v === "1" || v === "true"; } catch (e) { return false; } };
const saveMuted = (m) => { try { localStorage.setItem(KEY, m ? "1" : "0"); } catch (e) { /* private mode */ } };
const readRain = () => { try { const v = localStorage.getItem(RAIN_KEY); return RAIN_PRESETS.some((p) => p.id === v) ? v : DEFAULT_RAIN; } catch (e) { return DEFAULT_RAIN; } };
const saveRain = (id) => { try { localStorage.setItem(RAIN_KEY, id); } catch (e) { /* private mode */ } };
const NUL = new Proxy({}, { get: () => () => {} });   // stand-in for a layer that failed to build: every method is a no-op

// ---------------------------------------------------------------------------------------------------------------- graph
// Split in two so the (slightly heavy) buffer generation and node creation happen in separate tasks. Also used by offline tests.
export function makeCore(ac, ctx, rainId) {
  const lvl = (ctx.quality && ctx.quality.level) || "high", Q = lvl === "low" ? 0 : lvl === "medium" ? 1 : 2;
  const master = G(ac, 0), comp = ac.createDynamicsCompressor(), tone = F(ac, "lowpass", 15000, 0.5), lim = ac.createWaveShaper();
  comp.threshold.value = -16; comp.knee.value = 18; comp.ratio.value = 3.2; comp.attack.value = 0.006; comp.release.value = 0.22; lim.curve = curveLimit();
  master.connect(comp); comp.connect(tone); tone.connect(lim); lim.connect(ac.destination);
  const buses = { veh: G(ac, 1), amb: G(ac, 1), sfx: G(ac, 1), music: G(ac, 1), musicWet: G(ac, 1), master }, duckN = G(ac, 1), duckW = G(ac, 1);
  const ambLP = F(ac, "lowpass", 16000, -3);   // fog muffles the ambience: its cut-off follows clock.fog (see step()). Q -3 dB = Butterworth: a low-pass that can never add a resonant lift to the rain band
  buses.veh.connect(master); buses.amb.connect(ambLP); ambLP.connect(master); buses.sfx.connect(master); buses.music.connect(duckN); duckN.connect(master);
  // shared reverb: sends feed revIn
  const revIn = G(ac, 1), revHP = F(ac, "highpass", 180, 0.7), conv = ac.createConvolver(), revLP = F(ac, "lowpass", 6500, 0.6), revOut = G(ac, 0.55);
  conv.buffer = makeIR(ac, Q === 0 ? 1.5 : Q === 1 ? 2.1 : 2.7); revIn.connect(revHP); revHP.connect(conv); conv.connect(revLP); revLP.connect(revOut); revOut.connect(master);
  buses.musicWet.connect(duckW); duckW.connect(revIn);   // the music's reverb send is ducked together with its dry signal
  const env = { ac, ctx, Q, calm: !!ctx.calm, L: { x: 0, y: 0, z: 0, rx: 1, rz: 0 }, buses, rev: revIn, noise: makeNoise(ac, Q === 0 ? 2.5 : 3), curves: { buzz: curveBuzz() }, waves: null, duck: null, rainId: rainId || DEFAULT_RAIN, S: null, mute: null };
  // ducking: music (and only music) dips under big events, then recovers
  let duckV = 1, duckHold = 0;
  env.duck = (depth, hold = 0.4) => { const now = ac.currentTime, tg = 1 - clamp(depth, 0, 0.9); if (tg < duckV) { duckV = tg; glide(duckN.gain, tg, now, 0.04); glide(duckW.gain, tg, now, 0.04); } duckHold = Math.max(duckHold, now + hold); };
  const S = { speed: 0, speedMs: 0, rpm: 0.12, grounded: true, drifting: false, boosting: false, steer: 0, inWater: false, upsideDown: false, vy: 0, throttle: 0, braking: false, reversing: false, skid: 0, driftAngle: 0, driftAmt: 0, airtime: 0, bottomed: false, flash: 0, phase: "play", paused: false, engineOn: false,
    // the clock (ctx.clock): hour 0..24, dayPhase id, daylight / night / twilight / rain / cloud / fog / lightning / wind 0..1, lapsing (time-lapse in progress)
    hasClock: false, hour: 22.5, dayPhase: "night", daylight: 0, night: 1, twilight: 0, rain: 0.8, cloud: 0.8, fog: 0.2, lightning: 0.8, wind: 0.5, lampLevel: 1, lapsing: false,
    storm: 0.8, clearing: 0, wet: 0, lapseK: 0 };   // storm = rain and clearing = daylight x (1 - rain) (the old names); wet = how wet the ground is (slow); lapseK = smoothed lapsing
  env.S = S;
  const core = { ac, ctx, env, S, master, tone, ambLP, buses, addons: new Set(), ready: false, frameAvg: 1 / 60, look: 0.1, accum: 0, lastUpdate: 0, idled: false, idleAmb: 0, lastPaused: false };

  const onFoot = () => !!(ctx.focus && ctx.focus.mode === "foot");
  let footK = 0;
  core.readListener = () => {   // camera position + its horizontal right vector (for panning); on foot, leaning towards the walker's head
    const c = ctx.camera; if (!c || !c.position) return; const L = env.L, p = c.position, q = c.quaternion;
    const w = onFoot() && ctx.focus.position, near = w && (!ctx.ui || !ctx.ui.phase || ctx.ui.phase === "play") && Math.hypot(w.x - p.x, w.y - p.y, w.z - p.z) < 20;   // not during fly-overs
    footK += ((near ? 0.6 : 0) - footK) * 0.08;
    L.x = p.x; L.y = p.y; L.z = p.z;
    if (w && footK > 0.001) { L.x += (w.x - p.x) * footK; L.y += (w.y + 1.4 - p.y) * footK; L.z += (w.z - p.z) * footK; }
    if (q) { const rx = 1 - 2 * (q.y * q.y + q.z * q.z), rz = 2 * (q.x * q.z - q.w * q.y), h = Math.hypot(rx, rz); if (h > 1e-4) { L.rx = rx / h; L.rz = rz / h; } }
  };
  core.readState = () => {
    const V = ctx.vehicle && ctx.vehicle.state, I = ctx.input && ctx.input.state, A = ctx.atmosphere && ctx.atmosphere.state;
    if (V) {
      S.speedMs = fin(V.speedMs) ? Math.abs(V.speedMs) : Math.abs(V.speed || 0) / 3.6; S.speed = S.speedMs * 3.6;
      S.rpm = fin(V.rpm) ? V.rpm : clamp(0.14 + S.speedMs / 26, 0, 1);
      S.grounded = V.grounded !== false; S.drifting = !!V.drifting; S.boosting = !!V.boosting; S.steer = fin(V.steer) ? V.steer : 0;
      S.inWater = !!V.inWater; S.upsideDown = !!V.upsideDown; S.vy = V.velocity && fin(V.velocity.y) ? V.velocity.y : 0;
      S.braking = !!V.braking; S.reversing = !!V.reversing; S.bottomed = !!V.bottomed;                                   // booleans from the vehicle
      S.skid = fin(V.skid) ? clamp(V.skid, 0, 1) : (S.drifting ? 0.5 : 0);                                                // tyre slip 0..1 (older vehicles: a guess from drifting)
      S.driftAngle = fin(V.driftAngle) ? V.driftAngle : 0; S.driftAmt = fin(V.driftAmt) ? clamp(V.driftAmt, 0, 1) : (S.drifting ? 0.6 : 0);
      S.airtime = fin(V.airtime) ? Math.max(0, V.airtime) : (S.grounded ? 0 : 0.3);
    }
    S.throttle = V && fin(V.throttle) ? V.throttle : I && fin(I.throttle) ? I.throttle : 0;
    const K = ctx.clock, f01 = (v, d) => (fin(v) ? clamp(v, 0, 1) : d);
    if (K) {
      S.hasClock = true; S.hour = fin(K.hour) ? ((K.hour % 24) + 24) % 24 : 22.5; S.dayPhase = K.phase || "night";
      S.daylight = f01(K.daylight, 0); S.night = f01(K.night, 1); S.twilight = f01(K.twilight, 0); S.rain = f01(K.rain, 0); S.cloud = f01(K.cloud, 0); S.fog = f01(K.fog, 0);
      S.lightning = f01(K.lightning, 0); S.wind = f01(K.wind, 0.15); S.lampLevel = f01(K.lampLevel, 1); S.lapsing = !!K.lapsing;
    } else {   // no clock (an older integration): make do with the atmosphere's storm / clearing
      const st = A && fin(A.storm) ? clamp(A.storm, 0, 1) : 0.8, cl = A && fin(A.clearing) ? clamp(A.clearing, 0, 1) : 0;
      S.hasClock = false; S.hour = cl > 0.5 ? 6.3 : 22.5; S.dayPhase = cl > 0.5 ? "dawn" : "night"; S.daylight = cl; S.night = 1 - cl; S.twilight = 0; S.rain = st * (1 - cl); S.cloud = st; S.fog = 0.2 * st;
      S.lightning = st * (1 - cl); S.wind = A && fin(A.wind) ? clamp(A.wind, 0, 1) : 0.6 * st; S.lampLevel = 1 - cl; S.lapsing = false;
    }
    S.storm = S.rain; S.clearing = clamp(S.daylight * (1 - S.rain), 0, 1); S.flash = A && fin(A.flash) ? A.flash : 0;
    S.phase = (ctx.ui && ctx.ui.phase) || "play"; S.paused = !!ctx.paused;
    S.engineOn = !!V && S.phase === "play" && !S.paused && !onFoot();   // parked while the player walks: engine, tyres, brakes, wind in the cab all silent
  };
  // timer-driven work (also runs while the game is paused and update() is not called): scheduling look-ahead, ducking release, pause muffle
  core.tick = (dt = 0.025) => {
    if (!core.ready) return;
    const now = ac.currentTime, paused = !!ctx.paused, stale = performance.now() - core.lastUpdate > 250;
    if (paused !== core.lastPaused) { core.lastPaused = paused; glide(tone.frequency, paused ? 2000 : 15000, now, 0.15); glide(buses.music.gain, paused ? 1.15 : 1, now, 0.4); }
    if (paused || stale) { if (!core.idled) { core.idled = true; core.engine.idle(now); core.drive.idle(now); } if (now - core.idleAmb > 0.1) { core.amb.idleUpdate(now, now - core.idleAmb); core.idleAmb = now; } } else core.idled = false;
    if (!core.idled) core.engine.pump(now, core.look);
    core.amb.pump(now); core.clk.pump(now); core.music.pump(now); core.show.pump(now); core.sfx.update(now);
    for (const a of core.addons) a.pump(now);
    if (now > duckHold && duckV < 1) { duckV = 1 - (1 - duckV) * Math.exp(-dt / 0.9); if (duckV > 0.995) duckV = 1; glide(duckN.gain, duckV, now, 0.08); glide(duckW.gain, duckV, now, 0.08); }
  };
  // per-frame work (about 30 Hz of parameter updates is plenty): follow the vehicle / weather state
  core.step = (dt) => {
    if (!core.ready) return;
    dt = clamp(dt, 0.001, 0.1); core.frameAvg += (dt - core.frameAvg) * 0.05; core.lastUpdate = performance.now();
    core.look = clamp(core.frameAvg * 1.8 + 0.05, 0.09, 0.45);
    const now = ac.currentTime; core.accum += dt;
    if (core.accum < 0.028) { if (!core.idled) core.engine.pump(now, core.look); return; }
    const d = core.accum; core.accum = 0;
    core.readListener(); core.readState();
    S.wet += (S.rain - S.wet) * (1 - Math.exp(-d / (S.rain > S.wet ? 8 : 90)));                      // the ground wets quickly and dries slowly (tyres, frogs)
    S.lapseK += ((S.lapsing ? 1 : 0) - S.lapseK) * (1 - Math.exp(-d / (S.lapsing ? 1.2 : 3)));       // smoothed 'a time-lapse is running'
    core.engine.update(now, d, S); core.drive.update(now, d, S); core.amb.update(now, d, S); core.clk.update(now, d, S); core.music.update(now, d, S); core.life.update(now, d, S); core.show.update(now, d, S);
    glide(ambLP.frequency, 16000 * Math.pow(0.12, S.fog), now, 1.2);                                   // fog: a gentle low-pass on the ambience (about 1.9 kHz in full fog)
    if (!core.lastPaused) glide(tone.frequency, 17000 - 6500 * S.rain - 3500 * S.fog, now, 0.3);       // the rain and the fog take the top off the mix
    if (!core.idled) core.engine.pump(now, core.look);
  };
  return core;
}

export function makeLayers(core) {
  const { env } = core, mk = (name, f) => { try { return f(env); } catch (e) { console.warn("audio: " + name + " failed to build", e); return NUL; } };
  core.engine = mk("engine", createEngine); core.drive = mk("drive", createDrive); core.amb = mk("ambience", createAmbience); core.sfx = mk("sfx", createSfx); core.music = mk("music", createMusic); core.life = mk("life", createAudioLife); core.clk = mk("clock", createClockLayer); core.show = mk("show", createShowAudio);
  const { engine, drive, amb, sfx, music, life, clk, show, S } = core;
  const onFootNow = () => !!(core.ctx.focus && core.ctx.focus.mode === "foot");
  core.handlers = {
    "vehicle:honk": (d) => sfx.horn(d), "vehicle:flip": (d) => drive.flip(d), "vehicle:reset": (d) => { if (!onFootNow()) { drive.reset(d); engine.restart(); } }, "vehicle:land": (d) => drive.land(d), "vehicle:boost": (d) => drive.boost(d), "vehicle:drift": (d) => drive.drift(d), "vehicle:splash": (d) => drive.splash(d),
    lightning: (d) => { const g = S.hasClock ? sstep(0.08, 0.45, S.lightning) : 1; if (g > 0.02) sfx.thunder(d, g); },   // thunder only while the clock's lightning is meaningfully above 0
    "clock:phase": (d) => { clk.phase(d); music.phase(d); }, "clock:set": (d) => clk.set(d),
    bell: (d) => sfx.bell(d), impact: (d) => sfx.impact(d), "prop:smash": (d) => sfx.smash(d), collect: (d) => sfx.collect(d),
    "zone:enter": (d) => sfx.zone(d), "lamp:lit": (d) => sfx.lamp(d), "boost:pad": (d) => sfx.pad(d), cleared: () => music.cleared(), "life:sound": (d) => life.life(d), "life:bump": (d) => life.bump(d),
    // the Ramlila show (src/show.js); show:draw and show:launch are optional extras a richer show may emit
    "show:start": (d) => show.start(d), "show:arrow": (d) => show.arrow(d), "show:ignite": (d) => show.ignite(d), "show:burst": (d) => show.burst(d), "show:collapse": (d) => show.collapse(d), "show:end": (d) => show.end(d), "show:draw": (d) => show.draw(d), "show:launch": (d) => show.launch(d),
  };
  core.dispose = () => { for (const l of [engine, drive, amb, sfx, music, life, clk, show]) { try { l.dispose(); } catch (e) { /* ok */ } } };
  core.setRain = (id, preview) => amb.setRain(id, preview);
  core.ready = true;
  return core;
}
export const makeGraph = (ac, ctx, rainId) => makeLayers(makeCore(ac, ctx, rainId));   // synchronous build (offline tests)

// ---------------------------------------------------------------------------------------------------------------- public factory
export function createAudio(ctx) {
  if (!AC) { let m = readMuted(), r = readRain(); return { get muted() { return m; }, get running() { return false; }, start() {}, update() {}, dispose() {}, graph: () => null, setMuted(b) { m = !!b; saveMuted(m); }, toggleMute() { m = !m; saveMuted(m); return m; }, rainPresets: RAIN_PRESETS, get rain() { return r; }, setRain(id) { if (RAIN_PRESETS.some((p) => p.id === id)) { r = id; saveRain(id); } } }; }   // no WebAudio: same shape, silent
  let muted = readMuted(), rainId = readRain(), ac = null, core = null, gestured = false, armed = false, disposed = false, selfSuspended = false, suspendT = 0, timer = 0, stageT = 0;
  const offs = [];
  const api = {
    get muted() { return muted; },
    get running() { return !!(ac && ac.state === "running" && core && core.ready); },
    start, setMuted, toggleMute() { setMuted(!muted); return muted; }, update, dispose,
    graph() { return !muted && core && core.ready && ac && ac.state === "running" ? core : null; },   // the live graph for add-on layers (story audio)
    rainPresets: RAIN_PRESETS, get rain() { return rainId; },
    setRain(id) {   // pick a rain sound (persisted); previews it for a few seconds, also while the game is paused
      if (!RAIN_PRESETS.some((p) => p.id === id)) return; rainId = id; saveRain(id);
      if (core && core.ready) core.setRain(id, !muted);   // always keep the live preset in step (a muted change just skips the preview)
    },
  };

  const EVT = ["pointerdown", "pointerup", "keydown", "touchstart", "touchend", "click"];
  const arm = () => { if (armed || disposed) return; armed = true; for (const e of EVT) window.addEventListener(e, onGesture, { capture: true, passive: true }); };
  const disarm = () => { if (!armed) return; armed = false; for (const e of EVT) window.removeEventListener(e, onGesture, { capture: true }); };
  function onGesture() {
    gestured = true; if (muted || disposed) return;
    if (!ac) start(); else if (ac.state !== "running") resumeCtx(); else disarm();
  }
  function resumeCtx() {
    if (!ac || disposed) return; selfSuspended = false;
    try { const p = ac.resume(); if (p && p.then) p.then(() => { if (ac && ac.state === "running") disarm(); }, () => {}); } catch (e) { /* ignore */ }
  }
  function start() {
    if (disposed) return;
    if (ac) { if (!muted && ac.state !== "running") resumeCtx(); return; }
    if (muted) return;                                                   // stay completely idle until unmuted
    const act = typeof navigator !== "undefined" && navigator.userActivation;
    if (!gestured && !(act && act.hasBeenActive)) { arm(); return; }     // autoplay policy: wait for a gesture instead of creating a blocked context
    try { ac = new AC({ latencyHint: "interactive" }); } catch (e) { try { ac = new AC(); } catch (e2) { console.warn("audio: no AudioContext", e2); ac = null; return; } }
    ac.onstatechange = () => { if (!ac) return; if (ac.state === "running") disarm(); else if (!selfSuspended && !muted && !disposed) arm(); };
    try { core = makeCore(ac, ctx, rainId); } catch (e) { console.warn("audio: could not build the audio graph", e); try { ac.close(); } catch (e2) { /* ok */ } ac = null; core = null; return; }
    arm(); resumeCtx();
    stageT = setTimeout(() => {   // second stage: the layers (their buffers / nodes) in a separate task
      stageT = 0; if (disposed || !core) return;
      makeLayers(core); wire();
      glide(core.master.gain, muted ? 0 : MASTER, ac.currentTime, 0.5);
      timer = setInterval(() => { try { if (ac && ac.state === "running") core.tick(0.025); } catch (e) { warn("tick", e); } }, 25);
      if (typeof window !== "undefined" && window.location && window.location.hostname === "localhost") api.debug = { get ac() { return ac; }, get core() { return core; } };
    }, 0);
  }
  const warned = {}; const warn = (k, e) => { if (!warned[k]) { warned[k] = 1; console.warn("audio: " + k + " failed", e); } };
  function wire() {
    const live = () => core && core.ready && ac && ac.state === "running" && !muted;
    for (const [name, fn] of Object.entries(core.handlers)) offs.push(ctx.events.on(name, (d) => { if (!live()) return; try { fn(d || {}); } catch (e) { warn(name, e); } }));
    offs.push(ctx.events.on("input:any", onGesture));                    // any key / click / tap in the game unlocks audio even if another handler stops propagation
  }
  function setMuted(m) {
    m = !!m; if (m === muted) return; muted = m; saveMuted(m);
    clearTimeout(suspendT);
    if (!ac) { if (!m) start(); return; }
    const now = ac.currentTime;
    if (m) {
      glide(core.master.gain, 0, now, 0.05);
      suspendT = setTimeout(() => { if (muted && ac && ac.state === "running") { selfSuspended = true; try { ac.suspend(); } catch (e) { /* ok */ } } }, 450);
    } else {
      const go = () => { if (ac && core) glide(core.master.gain, MASTER, ac.currentTime, 0.12); };
      if (ac.state !== "running") { selfSuspended = false; try { const p = ac.resume(); if (p && p.then) p.then(go, go); else go(); } catch (e) { go(); } } else go();
    }
  }
  function update(dt) { if (core && core.ready && ac.state === "running" && !muted) { try { core.step(dt); } catch (e) { warn("update", e); } } }
  const onVis = () => {
    if (!ac) return;
    if (document.hidden) { if (ac.state === "running") { selfSuspended = true; try { ac.suspend(); } catch (e) { /* ok */ } } }
    else if (selfSuspended && !muted) resumeCtx();
  };
  document.addEventListener("visibilitychange", onVis);
  function dispose() {
    if (disposed) return; disposed = true; clearInterval(timer); clearTimeout(suspendT); clearTimeout(stageT); disarm();
    document.removeEventListener("visibilitychange", onVis); offs.forEach((f) => { try { f(); } catch (e) { /* ok */ } }); offs.length = 0;
    const a = ac, c = core; ac = null; core = null;
    if (a) { try { if (c) { glide(c.master.gain, 0, a.currentTime, 0.03); } } catch (e) { /* ok */ } setTimeout(() => { try { if (c) c.dispose(); a.close(); } catch (e) { /* ok */ } }, 160); }
  }
  // unlock hooks: if the page already had a gesture (the launch click) this builds now, otherwise waits for the first one
  if (!muted) { arm(); start(); }
  return api;
}

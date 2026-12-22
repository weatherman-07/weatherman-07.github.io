// Auto-rickshaw engine (owner: audio agent). A lumpy single-cylinder "putt-putt": every firing is a short pre-rendered exhaust
// pulse (damped muffler/pipe resonances + a pitch-dropping body + chuff + crack + valve tick) played at a sample-accurate time
// by a look-ahead scheduler, so the rhythm itself carries the character (alternating long/short idle, stumbles, burbles) and
// the resonances stay put while the rate follows rpm. Pulses run through body/formant filters, a load-driven drive stage and
// tone filter. Extras: boost whine, deceleration crackle, start-up sputter.
import { TAU, clamp, sstep, rr, gauss, rng32, glide, G, F, O, curveSat } from "./audio-util.js";

const OUT_GAIN = 0.35, WHINE_GAIN = 0.03;
const MODES = [   // [Hz, decay tau s, amp, downward chirp]  (a tin muffler: boom, body, honk, nasal, ring)
  [86, 0.032, 0.5, 0.24], [172, 0.024, 0.7, 0.15], [315, 0.016, 0.78, 0.08], [540, 0.011, 0.85, 0.05],
  [900, 0.0078, 0.62, 0.03], [1480, 0.0056, 0.44, 0.02], [2350, 0.0042, 0.3, 0], [3600, 0.003, 0.2, 0],
];
const VAR = [   // firing flavours: low/high mode weights, crack, chuff, tick, pitch factor, strength
  { low: 1, high: 1, crack: 0.7, chuff: 0.8, tick: 0.35, pitch: 1, str: 1 },             // 0 normal
  { low: 0.85, high: 1.35, crack: 1.1, chuff: 0.7, tick: 0.5, pitch: 1.04, str: 1.1 },   // 1 hard bark
  { low: 1.25, high: 0.55, crack: 0.35, chuff: 1, tick: 0.2, pitch: 0.95, str: 0.85 },   // 2 soft lump
  { low: 1, high: 0.9, crack: 0.6, chuff: 0.9, tick: 0.8, pitch: 0.92, str: 0.9 },       // 3 clattery
  { low: 0.5, high: 0.2, crack: 0.15, chuff: 1.2, tick: 0, pitch: 0.9, str: 0.45 },      // 4 misfire "pfft"
];

export function renderPulse(sr, V, v) {
  const R = rng32(4242 + v * 131), n = Math.floor(sr * 0.125), d = new Float32Array(n), dt = 1 / sr;
  for (let k = 0; k < MODES.length; k++) {
    const m = MODES[k], f0 = m[0] * V.pitch * (1 + (R() - 0.5) * 0.06), kd = Math.exp(-dt / m[1]), kc = Math.exp(-80 * dt);
    let ph = 0, e = m[2] * (k < 4 ? V.low : V.high), c = m[3];
    for (let i = 0; i < n; i++) { ph += TAU * f0 * (1 + c) * dt; d[i] += e * Math.cos(ph); e *= kd; c *= kc; }   // hot gas cools: pitch sags in the first ~12 ms
  }
  const ka = 1 - Math.exp((-TAU * 1100) / sr), kcr = Math.exp(-dt / 0.0012), kch = Math.exp(-dt / 0.01), kt = Math.exp(-dt / 0.0007), tk = Math.floor(sr * 0.0075);
  let lp = 0, ec = 1, ech = 1, et = 1;
  for (let i = 0; i < n; i++) {
    const w = R() * 2 - 1; lp += (w - lp) * ka;
    d[i] += V.chuff * 1.6 * lp * ech + V.crack * 0.9 * w * ec;            // exhaust chuff (dull) + combustion crack (bright, ~1 ms)
    if (i >= tk) { d[i] += V.tick * 0.6 * (R() * 2 - 1) * et; et *= kt; }  // piston / valve tick a few ms later
    ec *= kcr; ech *= kch;
  }
  const at = Math.floor(sr * 0.0004); for (let i = 0; i < at; i++) d[i] *= i / at;
  let x1 = 0, y1 = 0; for (let i = 0; i < n; i++) { const x = d[i], y = x - x1 + 0.995 * y1; x1 = x; y1 = y; d[i] = y; }   // DC / sub block
  const fo = Math.floor(sr * 0.02); for (let i = n - fo; i < n; i++) d[i] *= 0.5 + 0.5 * Math.cos((Math.PI * (i - (n - fo))) / fo);
  let e = 0, pk = 0; const m40 = Math.floor(sr * 0.04);
  for (let i = 0; i < n; i++) { const a = Math.abs(d[i]); if (a > pk) pk = a; if (i < m40) e += d[i] * d[i]; }
  const k = Math.min((0.2 * V.str) / (Math.sqrt(e / m40) || 1), (1.5 * V.str) / (pk || 1));
  for (let i = 0; i < n; i++) d[i] *= k;
  return d;
}
export const renderPulses = (sr) => VAR.map((V, v) => renderPulse(sr, V, v));
export const fireHz = (rpm) => 6.5 + 31 * Math.pow(clamp(rpm, 0, 1), 0.9);       // ~11 Hz idle (lumpy putt-putt) .. 37 Hz flat out (buzzy bark)

export function createEngine(env) {
  const { ac, buses } = env, sr = ac.sampleRate;
  const bufs = renderPulses(sr).map((d) => { const b = ac.createBuffer(1, d.length, sr); b.getChannelData(0).set(d); return b; });
  const out = G(ac, 0), lanes = [0.55, 0.8, 1].map((g) => G(ac, g)), pre = G(ac, 1);
  const hp = F(ac, "highpass", 95, 0.7), body = F(ac, "peaking", 210, 1.3, 3), form = F(ac, "peaking", 760, 2.2, 5), drv = G(ac, 1), sh = ac.createWaveShaper(), tone = F(ac, "lowpass", 2600, 0.6);
  sh.curve = curveSat(2.2);
  lanes.forEach((l) => l.connect(pre)); pre.connect(hp); hp.connect(body); body.connect(form); form.connect(drv); drv.connect(sh); sh.connect(tone); tone.connect(out); out.connect(buses.veh);
  // boost whine: two detuned oscillators through a band + low-pass, tremolo from a slow LFO
  const wA = O(ac, "sawtooth", 900), wB = O(ac, "square", 1350), wf = F(ac, "bandpass", 1800, 2.5), wl = F(ac, "lowpass", 3800, 0.7), wg = G(ac, 0), tr = O(ac, "sine", 9), trg = G(ac, 0.35), wt = G(ac, 1);
  wA.connect(wf); wB.connect(wf); wf.connect(wl); wl.connect(wt); wt.connect(wg); wg.connect(buses.veh); tr.connect(trg); trg.connect(wt.gain);
  [wA, wB, tr].forEach((o) => o.start());

  let rpmS = 0.12, loadS = 0, boostS = 0, nextT = 0, k = 0, isOn = false, wasOn = false, crackleUntil = 0, nextPop = 0, lastThr = 0, idleLift = 0, lastStart = -99;
  const fire = (when, lane, variant, rate) => {
    const s = ac.createBufferSource(); s.buffer = bufs[variant]; s.playbackRate.value = rate; s.connect(lanes[lane]); s.start(when);
    s.onended = () => { try { s.disconnect(); } catch (e) { /* ok */ } };
  };
  const pop = (when) => { fire(when, 1, 1, rr(1.15, 1.7)); if (Math.random() < 0.45) fire(when + rr(0.012, 0.035), 1, 3, rr(1.3, 1.9)); };

  function startUp(now) {   // the engine catches: irregular, accelerating sputter, then idle takes over
    const seq = [[0, 4, 0.5], [0.19, 2, 0.6], [0.33, 4, 0.55], [0.45, 0, 0.8], [0.54, 2, 0.7], [0.62, 3, 0.8], [0.69, 0, 0.9], [0.75, 1, 1], [0.81, 0, 0.9]];
    for (const [dt, v, a] of seq) fire(now + 0.03 + dt, a > 0.85 ? 2 : a > 0.6 ? 1 : 0, v, 1 + rr(-0.03, 0.03));
    nextT = now + 0.03 + 0.88; idleLift = 0.45; k = 0; lastStart = now;
  }

  return {
    get rpm() { return rpmS; }, get load() { return loadS; }, get boost() { return boostS; }, bufs, fire, startUp,
    restart() { const now = ac.currentTime; if (isOn && now - lastStart > 3.5) startUp(now); },   // the car was put back on the road: the engine catches again (not twice in a row)
    update(now, dt, S) {
      isOn = !!S.engineOn && !(env.mute && env.mute.engine);
      if (isOn && !wasOn) startUp(now);
      wasOn = isOn;
      const tgt = clamp(S.rpm, 0, 1) + idleLift; idleLift *= Math.exp(-dt / 0.35);
      rpmS += (tgt - rpmS) * (1 - Math.exp(-dt / (tgt > rpmS ? 0.06 : 0.16)));
      const thr = clamp(S.reversing ? -S.throttle : S.throttle, 0, 1), loadT = clamp(thr * (0.5 + 0.5 * rpmS) + (S.boosting ? 0.4 : 0), 0, 1) * (S.grounded ? 1 : 0.6);
      loadS += (loadT - loadS) * (1 - Math.exp(-dt / 0.12));
      boostS += ((S.boosting && isOn ? 1 : 0) - boostS) * (1 - Math.exp(-dt / (S.boosting ? 0.2 : 0.4)));
      if (lastThr > 0.45 && thr < 0.12 && rpmS > 0.4) crackleUntil = now + 0.3 + 0.8 * rpmS;      // lifting off at high rpm: the exhaust pops
      lastThr = thr;
      // loudness: a target curve (idle -> flat out spans about 11 dB) divided by how much louder the pulse density, drive stage and opening
      // tone filter make the raw signal at that rpm / load, so the measured level follows the curve rather than exploding with revs
      const u = (rpmS + loadS) * 0.5, tgDb = 10 * Math.pow(u, 0.85), exDb = 12 * (1 - Math.exp(-3 * u));
      const lvl = isOn ? Math.pow(10, (tgDb - exDb) / 20) * (S.inWater ? 0.8 : 1) * (S.upsideDown ? 0.5 : 1) : 0;
      glide(out.gain, lvl * OUT_GAIN, now, isOn ? 0.06 : 0.15);
      glide(tone.frequency, (1900 + 4800 * loadS) * (0.85 + 0.4 * rpmS) * (S.inWater ? 0.45 : 1), now, 0.08);
      glide(drv.gain, 0.8 + 2.4 * loadS, now, 0.08);
      glide(form.frequency, 520 + 760 * rpmS, now, 0.1);
      glide(body.gain, 3 + 4 * loadS, now, 0.1);
      const wf0 = 650 + 1900 * rpmS;
      glide(wA.frequency, wf0, now, 0.06); glide(wB.frequency, wf0 * 1.503, now, 0.06); glide(wf.frequency, 1500 + 2200 * rpmS, now, 0.1);
      glide(wg.gain, boostS * WHINE_GAIN, now, 0.05);
    },
    pump(now, look) {   // schedule firings up to `look` seconds ahead; safe to call from a timer as often as you like
      if (!isOn) { nextT = 0; return; }
      if (nextT < now + 0.004) nextT = now + 0.012;      // fell behind (stall / first call): resync instead of bursting
      const horizon = now + look; let guard = 0;
      while (nextT < horizon && guard++ < 12) {
        const idle = 1 - sstep(0.1, 0.5, rpmS), r = Math.random(), T = 1 / fireHz(rpmS);
        let variant = r < 0.5 ? 0 : r < 0.7 ? 1 : r < 0.85 ? 2 : 3, amp = 0.5 + 0.4 * loadS + 0.15 * Math.random();
        if (loadS > 0.5 && r < 0.35) variant = 1;
        if (Math.random() < 0.035 * idle) { variant = 4; amp *= 0.8; }                                // a stumble: the "pfft" misfire
        fire(nextT, amp < 0.55 ? 0 : amp < 0.8 ? 1 : 2, variant, 1 + 0.025 * gauss());
        if (idle > 0.4 && Math.random() < 0.05) fire(nextT + T * 0.32, 0, 2, 1.1);                    // burble: a quick double-fire
        const lope = (k & 1 ? 1 : -1) * 0.1 * idle, jit = (0.025 + 0.12 * idle) * gauss();            // four-stroking lope + loose timing at idle
        nextT += T * clamp(1 + lope + jit, 0.45, 1.8); k++;
      }
      if (now < crackleUntil && now >= nextPop) { pop(now + 0.02); nextPop = now + rr(0.04, 0.17); }
    },
    idle(now) { isOn = false; glide(out.gain, 0, now, 0.15); glide(wg.gain, 0, now, 0.1); },   // paused / stalled: stop firing and fade out
    dispose() { [wA, wB, tr].forEach((o) => { try { o.stop(); } catch (e) { /* ok */ } }); try { out.disconnect(); wg.disconnect(); } catch (e) { /* ok */ } },
  };
}

// World ambience (owner: audio agent): a selectable, deliberately quiet rain bed (see RAIN_PRESETS: off, drizzle = soft airy
// patter [default], tin roof, jungle downpour, distant rain), gentle gusting wind, a very quiet distant jungle (cricket trills,
// croaking frogs, rain drips) and, as dawn comes, birds (koel, coppersmith barbet, warblers). Wind-chimes tinkle near the
// temples. Every rain layer is band-limited and rolled off, and slow LFOs push the layer gains around at unrelated rates so the
// bed breathes instead of becoming a wall of noise. Level follows atmosphere.state.storm and fades with clearing. Beds are
// looping noise through gentle filters; everything else is a scheduled one-shot (see pump()).
import { clamp, sstep, rr, pick, glide, G, F, O, pan, loopSrc, perc } from "./audio-util.js";
import { chime, sa } from "./audio-inst.js";

export const RAIN_PRESETS = [
  { id: "off", label: "off" }, { id: "drizzle", label: "drizzle" }, { id: "tin", label: "tin roof" },
  { id: "jungle", label: "jungle downpour" }, { id: "distant", label: "distant rain + thunder" },
];
export const DEFAULT_RAIN = "drizzle";
const RAIN_GAIN = 1, WIND_GAIN = 0.5, JUNGLE_GAIN = 0.7;
// per preset, at full intensity: layer levels (mist wash, high patter, soft plops, tin-roof resonators, low roar), filter shapes
// (mist high-pass / low-pass, patter centre, plop centre, roar low-pass) and the share of the rain drips
const RP = {
  off:     { mist: 0,     pat: 0,    plop: 0,     tin: 0,    roar: 0,     drip: 0,   mhp: 1000, mlp: 3500, pf: 2300, qf: 1800, rlp: 120 },
  drizzle: { mist: 0.072, pat: 0.1,  plop: 0.0095, tin: 0,   roar: 0.008, drip: 1,   mhp: 1000, mlp: 3500, pf: 2300, qf: 1800, rlp: 120 },
  tin:     { mist: 0.02,  pat: 0.05, plop: 0,     tin: 0.75, roar: 0.003, drip: 0.4, mhp: 1500, mlp: 4800, pf: 3800, qf: 1800, rlp: 120 },
  jungle:  { mist: 0.155, pat: 0.113, plop: 0.07, tin: 0,    roar: 0.056, drip: 0.7, mhp: 350,  mlp: 5400, pf: 1900, qf: 800,  rlp: 220 },
  distant: { mist: 0.07,  pat: 0,    plop: 0,     tin: 0,    roar: 0.03,  drip: 0,   mhp: 140,  mlp: 950,  pf: 600,  qf: 500,  rlp: 160 },
};
const PENTA = [0, 2, 4, 7, 9];   // major pentatonic (Mohanam) from Sa, for the chimes

export function createAmbience(env) {
  const { ac, noise, buses, Q } = env, ctx = env.ctx;
  const out = G(ac, 1); out.connect(buses.amb);
  const srcs = [], L = (buf) => { const s = loopSrc(ac, buf); srcs.push(s); return s; };
  const lfoTo = (hz, param) => { const o = O(ac, "sine", hz), g = G(ac, 0); o.connect(g); g.connect(param); o.start(); srcs.push(o); return g; };
  let preset = RP[env.rainId] ? env.rainId : DEFAULT_RAIN, previewT = 0, pvBoost = 1;

  // ---- rain layers (all stereo, band-limited, gently rolled off)
  const hp1 = F(ac, "highpass", 1000, 0.6), hp2 = F(ac, "highpass", 1000, 0.6), mistLP = F(ac, "lowpass", 3500, 0.5), mistG = G(ac, 0);
  { const s = L(noise.pink); s.connect(hp1); hp1.connect(hp2); hp2.connect(mistLP); mistLP.connect(mistG); mistG.connect(out); }
  const patBP = F(ac, "bandpass", 2300, 0.5), patLP = F(ac, "lowpass", 5200, 0.5), patG = G(ac, 0);
  { const s = L(noise.dropA); s.connect(patBP); patBP.connect(patLP); patLP.connect(patG); patG.connect(out); }
  const plopBP = F(ac, "bandpass", 1800, 0.8), plopLP = F(ac, "lowpass", 3600, 0.5), plopG = Q > 0 ? G(ac, 0) : null;
  if (plopG) { const s = L(noise.dropB); s.connect(plopBP); plopBP.connect(plopLP); plopLP.connect(plopG); plopG.connect(out); }
  const tinG = Q > 0 ? G(ac, 0) : null;   // tin roof: sparse taps ringing through narrow resonators + a hollow body
  if (tinG) { const s = L(noise.dropC); for (const [f, q, g] of [[1350, 14, 1], [2250, 16, 0.8], [3400, 12, 0.5], [260, 4, 0.7]]) { const b = F(ac, "bandpass", f, q), gg = G(ac, g); s.connect(b); b.connect(gg); gg.connect(tinG); } tinG.connect(out); }
  const roarLP = F(ac, "lowpass", 120, 0.6), roarG = G(ac, 0); { const s = L(noise.brown); s.connect(roarLP); roarLP.connect(roarG); roarG.connect(out); }
  // slow drifts: depths are fractions of each layer's base level (kept below 1 in total so a gain can never go negative)
  const mistM1 = lfoTo(0.043, mistG.gain), mistM2 = lfoTo(0.113, mistG.gain), patM1 = lfoTo(0.071, patG.gain), patM2 = lfoTo(0.19, patG.gain), cutM = lfoTo(0.037, mistLP.frequency);
  const plopM = plopG ? lfoTo(0.057, plopG.gain) : null, tinM = tinG ? lfoTo(0.083, tinG.gain) : null; cutM.gain.value = 500;

  // ---- wind: a soft breathy bed with slow gusts, plus a thin howl that wanders in pitch
  const windBP = F(ac, "bandpass", 420, 0.6), windLP = F(ac, "lowpass", 1100, 0.5), windG = G(ac, 0);
  { const s = L(noise.pink); s.connect(windBP); windBP.connect(windLP); windLP.connect(windG); windG.connect(out); }
  const howlBP = F(ac, "bandpass", 640, 4), howlG = G(ac, 0); { const s = L(noise.pink); s.connect(howlBP); howlBP.connect(howlG); howlG.connect(out); }
  const gA = O(ac, "sine", 0.073), gAg = G(ac, 0), gB = O(ac, "sine", 0.171), gBg = G(ac, 0), gBh = G(ac, 0), gF = O(ac, "sine", 0.05), gFg = G(ac, 130);
  gA.connect(gAg); gAg.connect(windG.gain); gB.connect(gBg); gBg.connect(windG.gain); gB.connect(gBh); gBh.connect(howlG.gain); gF.connect(gFg); gFg.connect(howlBP.frequency);
  [gA, gB, gF].forEach((o) => o.start());

  // ---- jungle bus: distant, a little reverb
  const jOut = G(ac, 1), jLP = F(ac, "lowpass", 7000, 0.5); jOut.connect(jLP); jLP.connect(out);
  const jSend = G(ac, 0.35); jLP.connect(jSend); if (env.rev) jSend.connect(env.rev);
  const jG = G(ac, 0); jG.connect(jOut);   // crickets feed this one so their level is a single param

  // crickets: a sine carrier whose amplitude is a rounded 30-40 Hz pulse train (waveshaped LFO), gated in bursts from pump()
  const pulseCurve = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = (i / 255) * 2 - 1; pulseCurve[i] = x > 0 ? Math.pow(x, 1.5) : 0; }
  const crick = [], nC = Q === 0 ? 0 : Q === 1 ? 2 : 3;
  for (let i = 0; i < nC; i++) {
    const car = O(ac, "sine", [4350, 5150, 3850][i]), amp = G(ac, 0), lfo = O(ac, "sine", [31, 42, 27][i]), sh = ac.createWaveShaper(), gate = G(ac, 0), pn = pan(ac, [-0.7, 0.55, 0.1][i]);
    sh.curve = pulseCurve; lfo.connect(sh); sh.connect(amp.gain); car.connect(amp); amp.connect(gate); gate.connect(pn); pn.connect(jG);
    car.start(); lfo.start(); srcs.push(car, lfo); crick.push({ gate, next: rr(0, 2), on: false });
  }

  // ---- one-shot voices ----
  const jv = (o, g, pnv, t, dur) => { const pn = pan(ac, pnv); g.connect(pn); pn.connect(jOut); o.start(t); o.stop(t + dur + 0.08); };
  function frogA(t, lvl, pnv) {   // bullfrog "wonk": a pulsed sawtooth through a nasal formant, pitch sagging
    const f = rr(105, 215), n = 4 + ((Math.random() * 5) | 0), per = rr(0.055, 0.078), o = O(ac, "sawtooth", f), bp = F(ac, "bandpass", rr(520, 880), 2.2), lp = F(ac, "lowpass", 1500, 0.7), g = G(ac, 0);
    o.frequency.setValueAtTime(f * 1.12, t); o.frequency.exponentialRampToValueAtTime(f * 0.86, t + n * per);
    for (let i = 0; i < n; i++) { const ti = t + i * per; g.gain.setValueAtTime(0, ti); g.gain.linearRampToValueAtTime(lvl * (0.55 + 0.45 * Math.sin((Math.PI * (i + 0.5)) / n)), ti + 0.006); g.gain.linearRampToValueAtTime(0, ti + per * 0.8); }
    o.connect(bp); bp.connect(lp); lp.connect(g); jv(o, g, pnv, t, n * per);
  }
  function frogB(t, lvl, pnv) {   // tree frog: quick high clicks "ik-ik-ik-ik"
    const f = rr(1700, 2450), n = 3 + ((Math.random() * 5) | 0), per = rr(0.07, 0.1), o = O(ac, "triangle", f), bp = F(ac, "bandpass", f, 3), g = G(ac, 0);
    for (let i = 0; i < n; i++) { const ti = t + i * per; o.frequency.setValueAtTime(f * 1.15, ti); o.frequency.exponentialRampToValueAtTime(f, ti + 0.03); g.gain.setValueAtTime(0, ti); g.gain.linearRampToValueAtTime(lvl * 0.5, ti + 0.004); g.gain.linearRampToValueAtTime(0, ti + 0.035); }
    o.connect(bp); bp.connect(g); jv(o, g, pnv, t, n * per);
  }
  const whistle = (t, f0, f1, dur, lvl, pnv, vib) => {
    const o = O(ac, "sine", f0), g = G(ac, 0);
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(60, f1), t + dur);
    if (vib) { const l = O(ac, "sine", vib), lg = G(ac, f1 * 0.012); l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur + 0.1); }
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(lvl, t + Math.min(0.04, dur * 0.3)); g.gain.setValueAtTime(lvl, t + dur * 0.7); g.gain.linearRampToValueAtTime(0, t + dur + 0.06);
    o.connect(g); jv(o, g, pnv, t, dur);
  };
  function koel(t, lvl, pnv) {    // "ku-OOO, ku-OOO ...": a short note then a rising whistle, each call a little higher
    let f = rr(760, 860), tt = t; const n = 4 + ((Math.random() * 5) | 0);
    for (let i = 0; i < n; i++) { whistle(tt, f * 0.9, f * 0.92, 0.18, lvl * 0.6, pnv); whistle(tt + 0.24, f, f * 1.55, 0.5, lvl, pnv, 6); tt += 0.95 - Math.min(0.22, i * 0.035); f *= 1.04; }
    return tt - t;
  }
  function barbet(t, lvl, pnv) {  // coppersmith barbet: a steady "tuk, tuk, tuk" like a tiny hammer
    const n = 6 + ((Math.random() * 7) | 0), per = rr(0.4, 0.5), f = rr(1050, 1250);
    for (let i = 0; i < n; i++) whistle(t + i * per, f * 1.25, f, 0.05, lvl * 0.8, pnv);
    return n * per;
  }
  function warble(t, lvl, pnv) {  // little songbird: a few quick chirps with wobbling pitch
    const n = 3 + ((Math.random() * 4) | 0); let tt = t;
    for (let i = 0; i < n; i++) { const f = rr(2300, 4200), d = rr(0.05, 0.11); whistle(tt, f, f * rr(0.7, 1.5), d, lvl * 0.5, pnv, rr(30, 50)); tt += d + rr(0.05, 0.14); }
    return tt - t;
  }
  function drip(t, lvl) {         // a drop falling into a puddle: a tiny rising "plink"
    const f = rr(900, 2600), o = O(ac, "sine", f), g = G(ac, 0), pn = pan(ac, rr(-0.8, 0.8));
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.35, t + 0.03); o.connect(g); g.connect(pn); pn.connect(out);
    if (env.rev) { const s = G(ac, 0.5); pn.connect(s); s.connect(env.rev); }
    perc(g.gain, t, lvl, 0.002, 0.035 + rr(0, 0.04)); o.start(t); o.stop(t + 0.12);
  }

  // ---- state ----
  const lv = { frog: 0, bird: 0, drip: 0, chime: 0 }; let rainS = 0, nextFrog = 0, nextBird = 0, nextDrip = 0, nextChime = 0, zoneT = 0, nearZone = 99, gust = 0.3;
  const dflt = { storm: 0.8, clearing: 0 };
  // the rain bed follows the storm (or a short preview after the owner picks a preset) and shapes every layer for the active preset.
  // Runs from update() while playing and from idleUpdate() while paused, so the pause-menu selector is audible immediately.
  function applyRain(now, dt) {
    const S = env.S || dflt, M = env.mute || {}, P = RP[preset], storm = clamp(S.storm, 0, 1), clr = clamp(S.clearing, 0, 1), pv = now < previewT ? 0.85 : 0;
    rainS += ((M.rain ? 0 : Math.max(storm * (1 - clr), pv)) - rainS) * (1 - Math.exp(-dt / (pv ? 0.5 : 1.2)));
    pvBoost += ((pv ? 1.6 : 1) - pvBoost) * (1 - Math.exp(-dt / 0.4));   // a preview is a touch louder so the choice is easy to judge
    const r = rainS * RAIN_GAIN, mistB = P.mist * Math.pow(r, 0.9) * pvBoost, patB = P.pat * Math.pow(r, 1.1) * pvBoost, plopB = P.plop * Math.pow(r, 1.6) * pvBoost, tinB = P.tin * r * pvBoost;
    glide(mistG.gain, mistB, now, 0.5); glide(mistM1.gain, mistB * 0.28, now, 0.5); glide(mistM2.gain, mistB * 0.18, now, 0.5);
    glide(patG.gain, patB, now, 0.5); glide(patM1.gain, patB * 0.35, now, 0.5); glide(patM2.gain, patB * 0.2, now, 0.5);
    if (plopG) { glide(plopG.gain, plopB, now, 0.5); glide(plopM.gain, plopB * 0.5, now, 0.5); }
    if (tinG) { glide(tinG.gain, tinB, now, 0.5); glide(tinM.gain, tinB * 0.4, now, 0.5); }
    glide(roarG.gain, P.roar * Math.pow(r, 2) * pvBoost, now, 0.6); glide(roarLP.frequency, P.rlp, now, 0.6);
    glide(hp1.frequency, P.mhp, now, 0.6); glide(hp2.frequency, P.mhp, now, 0.6); glide(mistLP.frequency, P.mlp + 800 * rainS, now, 0.8);   // light rain is darker and softer
    glide(patBP.frequency, P.pf + 900 * rainS, now, 0.8); glide(plopBP.frequency, P.qf, now, 0.8);
    lv.drip = M.rain ? 0 : 0.03 * P.drip * clamp(rainS * 1.4, 0, 1);
  }
  return {
    get rainLevel() { return rainS; }, get rainId() { return preset; },
    setRain(id, preview = true) {   // switch preset; a short preview plays it at full intensity for a few seconds even if the weather is calm
      if (!RP[id]) return; preset = id; if (preview) { previewT = ac.currentTime + 3.4; env.duck(0.4, 3.4); } applyRain(ac.currentTime, 0.05);
    },
    idleUpdate(now, dt) { applyRain(now, dt); },
    update(now, dt, S) {
      const M = env.mute || {}, storm = clamp(S.storm, 0, 1), clr = clamp(S.clearing, 0, 1);
      applyRain(now, dt);
      // wind: gentle, a little louder in the storm, nearly gone at dawn; the gust LFO depth tracks the base so the gain never goes negative
      const w = M.wind ? 0 : (0.045 + 0.09 * storm) * (1 - 0.65 * clr) * WIND_GAIN;
      glide(windG.gain, w, now, 0.5); glide(gAg.gain, w * 0.45, now, 0.5); glide(gBg.gain, w * 0.2, now, 0.5);
      glide(howlG.gain, w * 0.1, now, 0.6); glide(gBh.gain, w * 0.05, now, 0.6);
      // jungle: crickets + frogs belong to the night, very quiet; the downpour masks them a little
      const night = M.jungle ? 0 : 1 - sstep(0.1, 0.8, clr);
      glide(jG.gain, 0.02 * JUNGLE_GAIN * night * (1 - 0.5 * rainS), now, 0.8);
      lv.frog = 0.028 * JUNGLE_GAIN * night * (0.35 + 0.65 * storm);
      lv.bird = M.jungle ? 0 : 0.05 * JUNGLE_GAIN * sstep(0.12, 0.75, clr);
      // wind-chimes: audible only close to a temple zone, livelier with the wind
      zoneT -= dt;
      if (zoneT <= 0 && ctx.zones) { zoneT = 0.3; let b = 99; for (const z of ctx.zones) { const d = Math.hypot(z.x - env.L.x, z.z - env.L.z) - (z.radius || 6); if (d < b) b = d; } nearZone = b; }
      gust = 0.3 + 0.7 * clamp(w / 0.14, 0, 1);
      lv.chime = M.jungle ? 0 : 0.035 * sstep(40, 4, nearZone);
    },
    pump(now) {
      for (const c of crick) if (now >= c.next) { c.on = !c.on; c.next = now + (c.on ? rr(0.7, 2.8) : rr(0.3, 1.6)); glide(c.gate.gain, c.on ? 1 : 0, now, 0.03); }
      if (lv.frog > 0.004 && now >= nextFrog) { (Math.random() < 0.6 ? frogA : frogB)(now + 0.05, lv.frog, rr(-0.9, 0.9)); nextFrog = now + rr(0.35, 1.7); }
      if (lv.bird > 0.004 && now >= nextBird) {
        const p = Math.random(), pn = rr(-0.8, 0.8), t = now + 0.05;
        const d = p < 0.22 ? koel(t, lv.bird, pn) : p < 0.45 ? barbet(t, lv.bird, pn) : warble(t, lv.bird, pn);
        nextBird = now + d + rr(1.2, 5) / (0.3 + lv.bird * 12);
      }
      if (lv.drip > 0.003 && Q > 0 && now >= nextDrip) { drip(now + 0.02, lv.drip * rr(0.4, 1)); nextDrip = now + rr(0.1, 0.75) / (0.5 + 8 * lv.drip); }
      if (lv.chime > 0.003 && now >= nextChime) {
        const pn = pan(ac, rr(-0.8, 0.8)), s = G(ac, 0.4); pn.connect(out); pn.connect(s); if (env.rev) s.connect(env.rev);
        chime(env, pn, now + 0.02, sa(pick(PENTA), 2 + (Math.random() < 0.4 ? 1 : 0)), lv.chime * rr(0.5, 1), rr(0.7, 1.1)); nextChime = now + rr(0.18, 1.3) / (0.4 + gust);
      }
    },
    dispose() { srcs.forEach((s) => { try { s.stop(); } catch (e) { /* ok */ } }); [gA, gB, gF].forEach((o) => { try { o.stop(); } catch (e) { /* ok */ } }); try { out.disconnect(); } catch (e) { /* ok */ } },
  };
}

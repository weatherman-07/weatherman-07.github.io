// Synthesised instruments shared by the sfx and music modules (owner: audio agent). Every function schedules one voice
// starting at audio time `t`, connects it to `dest`, and returns the time it is finished. No files: additive / modal
// synthesis, a couple of PeriodicWaves, and one OfflineAudioContext pre-render for the tanpura strings.
import { clamp, rr, G, F, O, pan, perc, swell, shot, loopAt, tick, ring, curveBuzz } from "./audio-util.js";

export const BAR = [1, 2.756, 5.404, 8.933];     // free-free bar / tube partials: wind chimes, glockenspiel, "ting"
export const SA = 146.83;                         // the tanpura is tuned to D3
export const sa = (semi, oct = 0) => SA * Math.pow(2, semi / 12 + oct);

const WAVES = {
  saw: (h) => 1 / Math.pow(h, 1.1),                                                          // sitar string base
  reed: (h) => ((h % 2 ? 1 : 0.55) / Math.pow(h, 0.9)) * (h === 3 ? 1.5 : h === 5 ? 1.25 : 1),   // harmonium / shruti box
};
function wave(env, name) {
  const c = env.waves || (env.waves = {});
  if (!c[name]) { const N = 48, re = new Float32Array(N), im = new Float32Array(N); for (let h = 1; h < N; h++) im[h] = WAVES[name](h); c[name] = env.ac.createPeriodicWave(re, im); }
  return c[name];
}

// ------------------------------------------------------------------------------------------------ temple bell
const BELL = [   // ratio, amp, decay s, beat Hz (a second, slightly sharp oscillator makes the slow shimmer)
  [0.5, 0.34, 7.0, 0.6], [1, 1, 6.2, 1.3], [1.19, 0.42, 4.4, 0.9], [1.5, 0.2, 3.6, 0], [2, 0.58, 3.2, 1.8],
  [2.51, 0.22, 2.4, 0], [2.98, 0.3, 2.0, 2.3], [4.07, 0.18, 1.4, 0], [5.43, 0.11, 0.95, 0], [6.8, 0.07, 0.65, 0],
];
export function bell(env, dest, t, f0, amp, len = 1) {
  const { ac } = env, out = G(ac, amp); out.connect(dest); let end = t;
  for (const [r, a, dec, beat] of BELL) {
    const f = f0 * r; if (f > 10500) continue;
    for (let i = 0; i <= (beat ? 1 : 0); i++) {
      const o = O(ac, "sine", f + (i ? beat * rr(0.7, 1.2) : 0)), g = G(ac, 0), d = dec * len * (i ? 0.85 : 1);
      o.connect(g); g.connect(out); perc(g.gain, t, a * (i ? 0.62 : 1) * 0.2, 0.0012, d); o.start(t); o.stop(t + d + 0.06); end = Math.max(end, t + d);
    }
  }
  tick(env, out, t, Math.min(7000, f0 * 5.5), 1.4, 0.04, 0.55);     // the clapper's bright clank
  return end;
}

// ------------------------------------------------------------------------------------------------ gong (blooms after the strike)
const GONG = [[1, 1, 9], [1.47, 0.6, 7.5], [2.09, 0.5, 6.5], [2.56, 0.42, 5.5], [3.21, 0.34, 4.8], [4.1, 0.3, 4], [5.3, 0.22, 3.2], [7.1, 0.16, 2.5], [9.4, 0.1, 1.8]];
export function gong(env, dest, t, f0, amp) {
  const { ac } = env, out = G(ac, amp); out.connect(dest); let end = t;
  GONG.forEach(([r, a, dec], i) => {
    const o = O(ac, "sine", f0 * r * (1 + rr(-0.002, 0.002))), g = G(ac, 0), rise = 0.012 + 0.085 * i;
    o.connect(g); g.connect(out);
    g.gain.setValueAtTime(1e-4, t); g.gain.exponentialRampToValueAtTime(a * 0.2, t + rise); g.gain.exponentialRampToValueAtTime(1e-4, t + rise + dec);
    o.start(t); o.stop(t + rise + dec + 0.06); end = Math.max(end, t + rise + dec);
  });
  const n = shot(ac, env.noise.white, t, 7), bp = F(ac, "bandpass", 1500, 0.7), g = G(ac, 0);   // shimmering wash
  n.connect(bp); bp.connect(g); g.connect(out);
  g.gain.setValueAtTime(1e-4, t); g.gain.exponentialRampToValueAtTime(0.06, t + 0.7); g.gain.exponentialRampToValueAtTime(1e-4, t + 6.5);
  return Math.max(end, t + 6.6);
}

// ------------------------------------------------------------------------------------------------ small metal chime / tube
export function chime(env, dest, t, f, amp, len = 1) {
  const { ac } = env, out = G(ac, amp); out.connect(dest); let end = t;
  BAR.forEach((r, i) => {
    const fr = f * r; if (fr > 12000) return;
    const o = O(ac, "sine", fr), g = G(ac, 0), d = [1.7, 0.8, 0.4, 0.22][i] * len;
    o.connect(g); g.connect(out); perc(g.gain, t, [1, 0.5, 0.26, 0.12][i] * 0.3, 0.001, d); o.start(t); o.stop(t + d + 0.05); end = Math.max(end, t + d);
  });
  return end;
}

// ------------------------------------------------------------------------------------------------ marimba pluck (collectibles)
export function marimba(env, dest, t, f, amp, o = {}) {
  const { ac } = env, dec = clamp(1.5 - f / 1400, 0.28, 1.2) * (o.len || 1), out = G(ac, amp); out.connect(dest); let end = t;
  for (const [r, a, dm] of [[1, 1, 1], [3.97, 0.34, 0.3], [9.4, 0.07, 0.1]]) {
    const fr = f * r; if (fr > 11000) continue;
    const os = O(ac, "sine", fr), g = G(ac, 0), d = dec * dm;
    os.connect(g); g.connect(out); perc(g.gain, t, a * 0.3, 0.0012, d); os.start(t); os.stop(t + d + 0.05); end = Math.max(end, t + d);
  }
  tick(env, out, t, Math.min(6000, f * 3), 1.6, 0.022, 0.12);                                         // the mallet knock
  if (o.metal) end = Math.max(end, ring(env, out, t, f * 2, [[1, 0.1, 0.5], [2.76, 0.06, 0.28], [5.4, 0.03, 0.14]], 1));   // gold: a little bell on top
  return end;
}

// ------------------------------------------------------------------------------------------------ shruti box / harmonium chord pad
export function shruti(env, dest, t, freqs, amp, up, hold, down) {
  const { ac } = env, out = G(ac, 0), lp = F(ac, "lowpass", 1900, 0.8); out.connect(lp); lp.connect(dest);
  const end = swell(out.gain, t, amp, up, hold, down);
  const w = wave(env, "reed"), share = 1 / Math.sqrt(freqs.length);
  for (const f of freqs) for (const s of [-1, 1]) {
    const o = ac.createOscillator(), g = G(ac, share * 0.5);
    o.setPeriodicWave(w); o.frequency.value = f * Math.pow(2, (s * rr(3, 7)) / 1200); o.connect(g); g.connect(out); o.start(t); o.stop(end + 0.1);
  }
  return end;
}

// ------------------------------------------------------------------------------------------------ bansuri (bamboo flute)
export function bansuri(env, dest, t, f, dur, amp, o = {}) {
  const { ac } = env, pn = pan(ac, o.pan || 0), out = G(ac, 0), atk = o.atk || 0.1, rel = o.rel || 0.3;
  dur = Math.max(dur, atk + 0.08); out.connect(pn); pn.connect(dest);
  out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(amp, t + atk); out.gain.linearRampToValueAtTime(amp * 0.8, t + dur); out.gain.linearRampToValueAtTime(0, t + dur + rel);
  const end = t + dur + rel + 0.05, lfo = O(ac, "sine", o.vib || rr(4.8, 5.6)); lfo.start(t); lfo.stop(end);
  [[1, 1], [2, 0.2], [3, 0.07]].forEach(([h, a]) => {
    const os = O(ac, "sine", f * h), g = G(ac, a), lv = G(ac, 0);
    os.frequency.setValueAtTime(f * h * 0.965, t); os.frequency.exponentialRampToValueAtTime(f * h, t + 0.09);          // blown-in scoop
    lv.gain.setValueAtTime(0, t); lv.gain.linearRampToValueAtTime(f * h * 0.0042, t + Math.min(dur, 0.55));              // vibrato grows in
    lfo.connect(lv); lv.connect(os.frequency); os.connect(g); g.connect(out); os.start(t); os.stop(end);
  });
  const nz = shot(ac, env.noise.mono, t, dur + rel + 0.1), bp = F(ac, "bandpass", f * 2.6, 3.2), ng = G(ac, 0.07);       // breath
  nz.connect(bp); bp.connect(ng); ng.connect(out);
  tick(env, pn, t, f * 3, 2, 0.06, amp * 0.5);                                                                                // chiff
  return end;
}

// ------------------------------------------------------------------------------------------------ sitar pluck (jawari buzz, meend glide)
export function sitar(env, dest, t, f, dur, amp, o = {}) {   // o: { pan, meend (semitones of glide in), bright (filter scale, 1 = default), len (decay scale, 1 = default) }
  const { ac } = env, meend = o.meend || 0, br = o.bright == null ? 1 : o.bright, dec = clamp(dur * 1.1 + 0.9, 1.4, 3.4) * (o.len || 1);
  const os = ac.createOscillator(); os.setPeriodicWave(wave(env, "saw"));
  os.frequency.setValueAtTime(f * Math.pow(2, -meend / 12), t); if (meend) os.frequency.exponentialRampToValueAtTime(f, t + 0.13);
  const drv = G(ac, 1.5), sh = ac.createWaveShaper(); sh.curve = env.curves.buzz;
  const lp = F(ac, "lowpass", 6200 * br, 3.2); lp.frequency.setValueAtTime(6200 * br, t); lp.frequency.exponentialRampToValueAtTime(1500 * br, t + 0.35); lp.frequency.exponentialRampToValueAtTime(650 * br, t + dec);
  const g = G(ac, 0), pn = pan(ac, o.pan || 0);
  os.connect(drv); drv.connect(sh); sh.connect(lp); lp.connect(g); g.connect(pn); pn.connect(dest);
  perc(g.gain, t, amp, 0.004, dec); os.start(t); os.stop(t + dec + 0.1);
  tick(env, pn, t, 3300, 1.3, 0.035, amp * 0.4);                                                                              // mizrab strike
  return t + dec;
}

// ------------------------------------------------------------------------------------------------ conch (shankh)
// two detuned saws and a sub-octave square through an opening low-pass and a nasal shell resonance, lip-buzz noise, a slow swell and vibrato
export function conch(env, D, t, f0, dur, amp, o = {}) {
  const { ac, noise } = env;
  const rel = o.rel || Math.min(1.6, dur * 0.35), atk = o.atk || Math.min(0.8, dur * 0.2), tot = dur + rel;
  const flt = F(ac, "lowpass", 520, 1.2), res = F(ac, "peaking", 3 * f0, 2.4, 8), g = G(ac, 0), vg = G(ac, 0), vib = O(ac, "sine", 5.1);
  vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(10, t + 1.3); vib.connect(vg); vib.start(t); vib.stop(t + tot + 0.1);   // vibrato (cents) grows in
  for (const [type, mul, lv] of [["sawtooth", 1, 1], ["sawtooth", 1.0045, 0.8], ["square", 0.5, 0.3]]) {
    const os = O(ac, type, f0 * mul), og = G(ac, lv * 0.5);
    os.frequency.setValueAtTime(f0 * mul * 0.92, t); os.frequency.exponentialRampToValueAtTime(f0 * mul, t + 0.4);   // the lips find the note
    if (o.sag) os.frequency.exponentialRampToValueAtTime(f0 * mul * o.sag, t + tot);
    vg.connect(os.detune); os.connect(og); og.connect(flt); os.start(t); os.stop(t + tot + 0.1);
  }
  flt.frequency.setValueAtTime(520, t); flt.frequency.linearRampToValueAtTime(2300, t + dur * 0.55); flt.frequency.linearRampToValueAtTime(900, t + tot);
  const nz = loopAt(ac, noise.white, t, tot + 0.1), nb = F(ac, "bandpass", f0 * 3.3, 1.8), ng = G(ac, 0.05); nz.connect(nb); nb.connect(ng); ng.connect(res);
  flt.connect(res); res.connect(g); g.connect(D);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + atk); g.gain.linearRampToValueAtTime(amp * 1.12, t + dur * 0.6); g.gain.linearRampToValueAtTime(amp * 0.9, t + dur); g.gain.linearRampToValueAtTime(0, t + tot);
  return t + tot;
}

// ------------------------------------------------------------------------------------------------ tanpura strings
// Pre-rendered once with an OfflineAudioContext (native speed, off the main thread): additive partials whose upper
// harmonics bloom late (the jawari "swirl"), slight inharmonicity, beating pairs, and a buzz waveshaper. Resolves to
// {pa, sa, low} AudioBuffers (mono, 24 kHz), or null if OfflineAudioContext is unavailable.
const TAN_SR = 24000, TAN_SECS = 6.2;
function renderString(f0, seed) {
  const Off = typeof window !== "undefined" && (window.OfflineAudioContext || window.webkitOfflineAudioContext);
  if (!Off) return Promise.resolve(null);
  let oc; try { oc = new Off(1, Math.floor(TAN_SECS * TAN_SR), TAN_SR); } catch (e) { return Promise.resolve(null); }
  const mix = oc.createGain(), pre = oc.createGain(), sh = oc.createWaveShaper(), dc = oc.createBiquadFilter();
  pre.gain.value = 1.9; sh.curve = curveBuzz(); dc.type = "highpass"; dc.frequency.value = 26;
  mix.connect(pre); pre.connect(sh); sh.connect(dc); dc.connect(oc.destination);
  const H = Math.min(40, Math.floor((0.42 * TAN_SR) / f0));
  for (let h = 1; h <= H; h++) {
    const fh = f0 * h * Math.sqrt(1 + 0.00004 * h * h), a0 = Math.pow(h, -0.8) * (1 + 1.25 * Math.exp(-Math.pow((h - 7) / 4.5, 2)));
    const tb = Math.min(2, 0.015 + 0.055 * h * rr(0.7, 1.3)), td = (3.4 / (1 + 0.016 * h)) * rr(0.9, 1.1);
    for (let c = 0; c < (h <= 12 ? 2 : 1); c++) {
      const o = oc.createOscillator(), g = oc.createGain();
      o.frequency.value = fh * (c ? 1 + rr(0.0003, 0.0007) : 1);
      g.gain.setValueAtTime(0, 0); g.gain.linearRampToValueAtTime(a0 * (c ? 0.7 : 1) * 0.045, tb); g.gain.setTargetAtTime(0, tb, td);
      o.connect(g); g.connect(mix); o.start(rr(0, 1 / fh));
    }
  }
  // finger "thum": a tiny low-passed noise burst at the pluck
  const nb = oc.createBuffer(1, Math.floor(0.06 * TAN_SR), TAN_SR), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = (Math.random() * 2 - 1) * Math.exp(-i / (0.012 * TAN_SR));
  const ns = oc.createBufferSource(), nl = oc.createBiquadFilter(), ng = oc.createGain(); ns.buffer = nb; nl.type = "lowpass"; nl.frequency.value = 700; ng.gain.value = 0.35; ns.connect(nl); nl.connect(ng); ng.connect(mix); ns.start(0);
  return new Promise((res) => {
    const done = (buf) => {
      try {
        const d = buf.getChannelData(0), n = d.length, fade = Math.floor(0.55 * TAN_SR); let pk = 0;
        for (let i = 0; i < n; i++) { const v = Math.abs(d[i]); if (v > pk) pk = v; }
        const k = 0.85 / (pk || 1);
        for (let i = 0; i < n; i++) { d[i] *= k; if (i > n - fade) d[i] *= 0.5 + 0.5 * Math.cos((Math.PI * (i - (n - fade))) / fade); }
        res(buf);
      } catch (e) { res(null); }
    };
    try { const p = oc.startRendering(); if (p && p.then) p.then(done, () => res(null)); else oc.oncomplete = (e) => done(e.renderedBuffer); } catch (e) { res(null); }
  });
}
export function renderTanpura() { return Promise.all([renderString(110, 1), renderString(SA, 2), renderString(SA / 2, 3)]).then(([pa, s, low]) => (pa && s && low ? { pa, sa: s, low } : null)); }

// one pluck of a pre-rendered string (rate nudges the pitch a few cents so repeats never sound identical)
export function tanpuraPluck(env, dest, t, buf, amp, rate, pn = 0) {
  const { ac } = env, s = ac.createBufferSource(), g = G(ac, amp), p = pan(ac, pn);
  s.buffer = buf; s.playbackRate.value = rate; s.connect(g); g.connect(p); p.connect(dest); s.start(t);
  return t + buf.duration / rate;
}
// fallback when no OfflineAudioContext: one rich oscillator with a blooming low-pass (cheaper, less shimmer)
export function tanpuraSynth(env, dest, t, f, amp, pn = 0) {
  const { ac } = env, os = ac.createOscillator(), lp = F(ac, "lowpass", 500, 2.4), g = G(ac, 0), p = pan(ac, pn);
  os.setPeriodicWave(wave(env, "saw")); os.frequency.value = f; lp.frequency.setValueAtTime(500, t); lp.frequency.exponentialRampToValueAtTime(3200, t + 1.4); lp.frequency.exponentialRampToValueAtTime(900, t + 6);
  os.connect(lp); lp.connect(g); g.connect(p); p.connect(dest); perc(g.gain, t, amp * 0.5, 0.02, 6); os.start(t); os.stop(t + 6.1);
  return t + 6;
}

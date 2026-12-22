// Shared helpers for the audio modules (owner: audio agent): maths, node shorthands, envelopes, generated noise / impulse
// responses, waveshaper curves, listener-relative spatial maths, one-shot voice primitives and a tiny voice limiter.
// WebAudio only, no files. Every param write is guarded so a NaN can never throw inside the game loop.
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v >= a ? (v <= b ? v : b) : a);   // NaN-safe: NaN falls to the lower bound
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
export const rr = (a, b) => a + (b - a) * Math.random();
export const pick = (a) => a[(Math.random() * a.length) | 0];
export const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 2;   // cheap ~N(0,1)
export const fin = (v) => typeof v === "number" && isFinite(v);
export const hash = (s) => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
export function rng32(seed) {   // mulberry32
  let a = seed | 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------------------------------------------------------------------------------------------------- node shorthands
export const G = (ac, v = 1) => { const g = ac.createGain(); g.gain.value = v; return g; };
export const F = (ac, type, f, q = 0.707, gain = 0) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = gain; return b; };
export const O = (ac, type, f = 440) => { const o = ac.createOscillator(); o.type = type; o.frequency.value = f; return o; };
export const pan = (ac, v = 0) => { if (!ac.createStereoPanner) return G(ac, 1); const p = ac.createStereoPanner(); p.pan.value = clamp(v, -1, 1); return p; };
export const setPan = (node, v, now, tc = 0.08) => { if (node && node.pan) glide(node.pan, clamp(v, -1, 1), now, tc); };
// looping noise bed starting at a random point (the buffers are loop-safe)
export function loopSrc(ac, buf, off) { const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.start(0, (off == null ? Math.random() : off) * buf.duration * 0.9); return s; }
// looping noise that starts at audio time t and stops after dur seconds (for layers longer than the buffer, e.g. thunder)
export function loopAt(ac, buf, t, dur) { const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.start(t, Math.random() * buf.duration * 0.9); s.stop(t + dur); return s; }
// one-shot slice of a noise buffer, ends by itself after dur seconds
export function shot(ac, buf, t, dur) { const s = ac.createBufferSource(); s.buffer = buf; s.start(t, Math.random() * Math.max(0.01, buf.duration - dur - 0.1), dur); return s; }

// ---------------------------------------------------------------------------------------------------- envelopes
// glide a param towards v with an exponential approach (no clicks). Safe against NaN.
export function glide(p, v, now, tc = 0.05) { if (fin(v) && fin(now)) { try { p.setTargetAtTime(v, now, tc); } catch (e) { /* ignore */ } } }
// percussive gain envelope: near-instant attack, exponential decay to silence. Returns the end time.
export function perc(p, t, peak, atk, dec) {
  const pk = fin(peak) && peak > 2e-4 ? peak : 2e-4, a = Math.max(atk, 0.0005), d = Math.max(dec, 0.01);
  p.setValueAtTime(1e-4, t); p.exponentialRampToValueAtTime(pk, t + a); p.exponentialRampToValueAtTime(1e-4, t + a + d);
  return t + a + d;
}
const UP = new Float32Array(48), DOWN = new Float32Array(48);
for (let i = 0; i < 48; i++) { UP[i] = 0.5 - 0.5 * Math.cos((i / 47) * Math.PI); DOWN[i] = 1 - UP[i]; }
// slow swell: smooth rise, hold, smooth fall. Returns the end time.
export function swell(p, t, peak, up, hold, down) {
  const pk = fin(peak) ? peak : 0, u = new Float32Array(UP.length), d = new Float32Array(DOWN.length);
  for (let i = 0; i < u.length; i++) { u[i] = UP[i] * pk; d[i] = DOWN[i] * pk; }
  p.setValueAtTime(0, t); p.setValueCurveAtTime(u, t, Math.max(0.05, up));
  p.setValueAtTime(pk, t + up + 0.001); p.setValueCurveAtTime(d, t + up + hold + 0.002, Math.max(0.05, down));
  return t + up + hold + down;
}

// ---------------------------------------------------------------------------------------------------- waveshaper curves
export function curveSat(k, n = 1024) { const c = new Float32Array(n), nk = Math.tanh(k); for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(k * x) / nk; } return c; }
// asymmetric soft clip: the sitar / tanpura bridge "buzz" (adds even + odd harmonics)
export function curveBuzz(n = 1024) { const c = new Float32Array(n), o = Math.tanh(0.45); let pk = 0; for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(3 * x + 0.45) - o; pk = Math.max(pk, Math.abs(c[i])); } for (let i = 0; i < n; i++) c[i] /= pk; return c; }
// output ceiling: linear to 0.72, then a smooth knee that never exceeds about 0.93
export function curveLimit(n = 4096) { const c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1, a = Math.abs(x); c[i] = a <= 0.72 ? x : Math.sign(x) * (0.72 + 0.21 * Math.tanh((a - 0.72) / 0.21)); } return c; }

// ---------------------------------------------------------------------------------------------------- generated noise
// Stereo (independent channels) loop-safe beds + a mono white buffer for point sources.
export function makeNoise(ac, secs = 3.5) {
  const sr = ac.sampleRate, n = Math.floor(sr * secs), xf = Math.floor(sr * 0.05), R = rng32(90210);
  const mk = (gen, norm, ch = 2, nn = n) => {
    const b = ac.createBuffer(ch, nn, sr);
    for (let c = 0; c < ch; c++) {
      const raw = new Float32Array(nn + xf), next = gen(), d = b.getChannelData(c);
      for (let i = 0; i < raw.length; i++) raw[i] = next();
      let e = 0;
      for (let i = 0; i < nn; i++) { const w = i < xf ? (i / xf) * Math.PI * 0.5 : 0; const v = i < xf ? raw[i] * Math.sin(w) + raw[nn + i] * Math.cos(w) : raw[i]; d[i] = v; e += v * v; }
      const k = norm / (Math.sqrt(e / nn) || 1); for (let i = 0; i < nn; i++) d[i] *= k;
    }
    return b;
  };
  const drops = (dens, ms) => () => { let e = 0; const p = dens / sr, k = Math.exp(-1 / (sr * ms / 1000)); return () => { if (R() < p) e = Math.max(e, 0.4 + 0.7 * R() * R()); e *= k; return (R() * 2 - 1) * e; }; };
  return {
    white: mk(() => () => R() * 2 - 1, 0.3),
    pink: mk(() => { let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0; return () => { const w = R() * 2 - 1; b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898; const o = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362; b6 = w * 0.115926; return o; }; }, 0.3),
    brown: mk(() => { let b = 0; return () => { b = (b + 0.02 * (R() * 2 - 1)) / 1.02; return b * 3.5; }; }, 0.3),
    dropA: mk(drops(1250, 1.7), 0.3),          // dense tiny ticks: rain on leaves
    dropB: mk(drops(60, 12), 0.3),             // sparse heavier plops
    dropC: mk(drops(260, 4), 0.3),             // medium-density taps: rain on a tin roof / big leaves
    mono: mk(() => () => R() * 2 - 1, 0.3, 1, Math.floor(sr * 2)),
  };
}

// Reverb impulse response: a damp, dark stone-and-foliage space (stereo, exponential tail whose highs die first).
export function makeIR(ac, secs = 2.6) {
  const sr = ac.sampleRate, n = Math.floor(sr * secs), b = ac.createBuffer(2, n, sr), R = rng32(31337);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c), pre = Math.floor(sr * (0.012 + c * 0.0037)); let lp = 0;
    for (let i = pre; i < n; i++) {
      const t = (i - pre) / sr, e = Math.exp((-t * 6.91) / secs), a = 0.62 * Math.exp(-t * 1.25) + 0.06;
      lp += ((R() * 2 - 1) - lp) * a; d[i] = lp * e * (1 + 1.4 * Math.exp(-t * 28));
    }
    for (let k = 0; k < 9; k++) { const at = pre + Math.floor(sr * (0.004 + R() * 0.07)); if (at < n) d[at] += (R() < 0.5 ? -1 : 1) * (0.5 - k * 0.04); }   // sparse early reflections
  }
  return b;
}

// ---------------------------------------------------------------------------------------------------- spatial
// L = listener {x,y,z,rx,rz} (rx,rz = camera right vector, horizontal). Returns pan -1..1, gain 0..1 and a low-pass cutoff.
export function spatial(L, x, y, z, ref = 8, roll = 0.55) {
  if (!fin(x) || !fin(z)) return { gain: 1, pan: 0, cut: 20000, dist: 0 };
  const dx = x - L.x, dz = z - L.z, dy = fin(y) ? y - L.y : 0, hd = Math.sqrt(dx * dx + dz * dz), dist = Math.sqrt(hd * hd + dy * dy);
  const pn = hd < 0.8 ? 0 : clamp((dx * L.rx + dz * L.rz) / hd, -1, 1) * clamp(dist / 5, 0, 1) * 0.9;
  return { gain: dist <= ref ? 1 : ref / (ref + roll * (dist - ref)), pan: pn, cut: clamp(19000 / (1 + dist / 28), 600, 19000), dist };
}
// distance gain -> low-pass -> pan -> bus (+ reverb send, wetter when far). Connect voices into the returned `dest`.
export function chain(env, bus, x, y, z, o = {}) {
  const { ac } = env, sp = spatial(env.L, x, y, z, o.ref || 8, o.roll == null ? 0.55 : o.roll), gain = sp.gain * (o.gain == null ? 1 : o.gain);
  const g = G(ac, gain); let tail = g;
  if (sp.cut < 17500) { const lp = F(ac, "lowpass", sp.cut, 0.5); tail.connect(lp); tail = lp; }
  if (Math.abs(sp.pan) > 0.01) { const pn = pan(ac, sp.pan); tail.connect(pn); tail = pn; }
  tail.connect(bus);
  if (o.send > 0 && env.rev) { const s = G(ac, o.send * (0.55 + 0.45 * (1 - sp.gain))); tail.connect(s); s.connect(env.rev); }
  return { dest: g, gain, dist: sp.dist, pan: sp.pan };
}

// ---------------------------------------------------------------------------------------------------- one-shot primitives
// pitched thump: sine/triangle sweeping f1 -> f2 with a percussive envelope
export function thump(env, dest, t, f1, f2, dec, amp, type = "sine") {
  const { ac } = env, o = O(ac, type, f1), g = G(ac, 0);
  o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dec * 0.7);
  o.connect(g); g.connect(dest); perc(g.gain, t, amp, 0.002, dec); o.start(t); o.stop(t + dec + 0.05);
  return t + dec;
}
// filtered noise burst (type: bandpass/lowpass/highpass)
export function tick(env, dest, t, f, q, dec, amp, type = "bandpass", buf) {
  const { ac } = env, n = shot(ac, buf || env.noise.mono, t, dec + 0.04), b = F(ac, type, f, q), g = G(ac, 0);
  n.connect(b); b.connect(g); g.connect(dest); perc(g.gain, t, amp, 0.0008, dec);
  return t + dec;
}
// inharmonic partial stack: parts = [[ratio, amp, decay s], ...]
export function ring(env, dest, t, f, parts, amp, len = 1) {
  const { ac } = env, out = G(ac, amp); out.connect(dest); let end = t;
  for (const [r, a, dec] of parts) {
    const fr = f * r; if (fr > 12000) continue;
    const o = O(ac, "sine", fr), g = G(ac, 0), d = dec * len;
    o.connect(g); g.connect(out); perc(g.gain, t, a, 0.001, d); o.start(t); o.stop(t + d + 0.05); end = Math.max(end, t + d);
  }
  return end;
}

// ---------------------------------------------------------------------------------------------------- voice limiter
// claim(now, end, weight, kill): returns a handle, or null when full and every playing voice is stronger. A weaker playing
// voice is stolen (its kill() callback fades it out) so strong hits always get through.
export function voicePool(max) {
  const v = [];
  return {
    claim(now, end, w, kill) {
      for (let i = v.length - 1; i >= 0; i--) if (v[i].end <= now) v.splice(i, 1);
      if (v.length >= max) {
        let k = 0; for (let i = 1; i < v.length; i++) if (v[i].w < v[k].w) k = i;
        if (v[k].w >= w) return null;
        try { v[k].kill(now); } catch (e) { /* already gone */ }
        v.splice(k, 1);
      }
      const h = { end, w, kill }; v.push(h); return h;
    },
    get size() { return v.length; },
  };
}

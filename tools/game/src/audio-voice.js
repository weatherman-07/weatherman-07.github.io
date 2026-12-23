// A small formant "voice" synth shared by the animal / pedestrian voices (audio-life) and the far-off night animals (audio-clock).
// A vocal-ish tone: oscillator -> parallel formant band-passes -> (tremolo) -> (soft clip) -> amplitude envelope -> dest.
// o: { f: [[t, hz], ...] pitch breakpoints, dur, forms: [[hz, q, gain, endHz?], ...], amp, atk, rel, type, vib: [hz, fraction],
//      trem: [hz, depth], breath, buzz }. Returns the end time. Everything is scheduled at audio time t.
import { G, F, O, shot, curveSat } from "./audio-util.js";

export function voice(env, dest, t, o) {
  const { ac, noise } = env, os = ac.createOscillator(); os.type = o.type || "sawtooth";
  os.frequency.setValueAtTime(o.f[0][1], t); for (let i = 1; i < o.f.length; i++) os.frequency.linearRampToValueAtTime(o.f[i][1], t + o.f[i][0]);
  const g = G(ac, 0), mx = G(ac, 1), atk = o.atk || 0.02, rel = o.rel || 0.1, dur = o.dur;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(o.amp, t + atk); g.gain.setValueAtTime(o.amp, t + Math.max(atk, dur - rel)); g.gain.linearRampToValueAtTime(0, t + dur);
  for (const [ff, q, fg, fe] of o.forms) {
    const b = F(ac, "bandpass", ff, q), gg = G(ac, fg); if (fe) { b.frequency.setValueAtTime(ff, t); b.frequency.linearRampToValueAtTime(fe, t + dur); }
    os.connect(b); b.connect(gg); gg.connect(mx);
  }
  if (o.breath) { const nz = shot(ac, noise.mono, t, dur + 0.05), nb = F(ac, "bandpass", o.forms[0][0] * 1.8, 1.2), ng = G(ac, o.breath); nz.connect(nb); nb.connect(ng); ng.connect(mx); }
  let tail = mx;
  if (o.trem) { const tg = G(ac, 1 - o.trem[1] / 2), l = O(ac, "sine", o.trem[0]), lg = G(ac, o.trem[1] / 2); l.connect(lg); lg.connect(tg.gain); l.start(t); l.stop(t + dur + 0.1); tail.connect(tg); tail = tg; }
  if (o.buzz) { const sh = ac.createWaveShaper(); sh.curve = curveSat(o.buzz); tail.connect(sh); tail = sh; }
  tail.connect(g); g.connect(dest);
  if (o.vib) { const l = O(ac, "sine", o.vib[0]), lg = G(ac, o.f[0][1] * o.vib[1]); l.connect(lg); lg.connect(os.frequency); l.start(t); l.stop(t + dur + 0.1); }
  os.start(t); os.stop(t + dur + 0.08);
  return t + dur;
}

// The living world (owner: audio agent): positional waterfalls from ctx.world.waterfalls and the soft animal / pedestrian
// voices on `life:sound {kind,x,y,z}` (cow, dog, monkey, peacock, goat, elephant, bird, frog, yelp, laugh, bell).
// Waterfalls: one shared roar (body + spray + faint plunge thud, with slow turbulence) tapped by up to three chains that follow
// the three most audible falls (gain, low-pass and pan from the camera). Voices: a small formant "voice" synth (a sawtooth through
// parallel band-passes with pitch / formant glides, vibrato, tremolo, breath) plus a few bespoke patches. Everything is
// positional (chain()), rate-limited per kind and capped at four concurrent voices; quiet by design.
import { clamp, rr, fin, glide, setPan, G, F, O, pan, loopSrc, shot, thump, tick, ring, chain, spatial, voicePool, curveSat } from "./audio-util.js";

const WF_GAIN = 0.1, LIFE_GAIN = 0.55;
const KIND_GAIN = { cow: 1.5, dog: 1.5, monkey: 1.1, peacock: 0.7, goat: 1, elephant: 0.7, bird: 1, frog: 1.2, yelp: 1.4, laugh: 1.5, bell: 1 };
const MIN_GAP = { cow: 4, dog: 1.2, monkey: 1.8, peacock: 5, goat: 2.5, elephant: 6, bird: 0.7, frog: 0.4, yelp: 0.25, laugh: 1.2, bell: 0.8 };   // seconds between voices of one kind

export function createAudioLife(env) {
  const { ac, noise, buses, Q } = env, ctx = env.ctx, sfx = buses.sfx;
  // ------------------------------------------------------------------------------------------------ waterfalls
  const wfOut = G(ac, 1); wfOut.connect(buses.amb);
  const srcs = [], L = (buf) => { const s = loopSrc(ac, buf); srcs.push(s); return s; };
  const mix = G(ac, 1);   // the shared roar; slow LFOs below add turbulence
  { // body: a lowish rushing roar; spray: a gentler high hiss; thud: the plunge pool, barely there
    const p = L(noise.pink), bh = F(ac, "highpass", 140, 0.6), bl = F(ac, "lowpass", 1600, 0.6), bg = G(ac, 1); p.connect(bh); bh.connect(bl); bl.connect(bg); bg.connect(mix);
    const p2 = L(noise.pink), sh = F(ac, "highpass", 1500, 0.6), sl = F(ac, "lowpass", 7500, 0.5), sg = G(ac, 0.45); p2.connect(sh); sh.connect(sl); sl.connect(sg); sg.connect(mix);
    const b = L(noise.brown), tl = F(ac, "lowpass", 110, 0.7), tg = G(ac, 0.08); b.connect(tl); tl.connect(tg); tg.connect(mix);
    for (const [hz, d] of [[0.31, 0.12], [0.77, 0.06], [0.13, 0.1]]) { const o = O(ac, "sine", hz), g = G(ac, d); o.connect(g); g.connect(mix.gain); o.start(); srcs.push(o); }
  }
  const chains = [];
  for (let i = 0; i < (Q === 0 ? 1 : 3); i++) { const lp = F(ac, "lowpass", 4000, 0.5), pn = pan(ac, 0), g = G(ac, 0); mix.connect(lp); lp.connect(pn); pn.connect(g); g.connect(wfOut); chains.push({ lp, pn, g }); }
  const cand = [];
  function waterfalls(now) {
    const W = ctx.world && ctx.world.waterfalls, M = env.mute || {};
    cand.length = 0;
    if (W && W.length && !M.waterfalls) for (const w of W) {
      const h = fin(w.height) ? Math.max(0, w.height) : 0, wy = fin(w.y) ? clamp(env.L.y, w.y, w.y + h) : w.y;   // the fall is a vertical line: standing anywhere along it counts as level
      const sp = spatial(env.L, w.x, wy, w.z, 8 + 0.5 * (w.width || 6) + 0.25 * h, 0.55), a = (w.strength == null ? 1 : w.strength) * sp.gain;
      if (a > 0.004) cand.push({ a, sp });
    }
    cand.sort((p, q) => q.a - p.a);
    for (let i = 0; i < chains.length; i++) {
      const c = chains[i], w = cand[i];
      glide(c.g.gain, w ? w.a * WF_GAIN : 0, now, 0.25);
      if (w) { glide(c.lp.frequency, clamp(9000 / (1 + w.sp.dist / 35), 600, 9000), now, 0.3); setPan(c.pn, w.sp.pan, now, 0.2); }
    }
  }

  // ------------------------------------------------------------------------------------------------ voices
  // a vocal-ish tone: sawtooth -> parallel formant band-passes -> amplitude envelope. o: {f:[[t,hz]...], dur, forms:[[hz,q,gain,endHz?]...],
  // amp, atk, rel, type, vib:[hz,fraction], trem:[hz,depth], breath, buzz}
  function voice(dest, t, o) {
    const os = ac.createOscillator(); os.type = o.type || "sawtooth";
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
  const chirp = (dest, t, f0, f1, dur, amp, vib) => {   // a clean bird whistle
    const o = O(ac, "sine", f0), g = G(ac, 0); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(80, f1), t + dur);
    if (vib) { const l = O(ac, "sine", vib), lg = G(ac, f1 * 0.012); l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur + 0.1); }
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + Math.min(0.02, dur * 0.3)); g.gain.linearRampToValueAtTime(0, t + dur + 0.03); o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.1);
    return t + dur;
  };
  const SOUNDS = {
    cow(D, t) {         // a long low "mooo" that bends up then sags, a nasal "oo" opening to "aw"
      return voice(D, t, { f: [[0, 105], [0.25, 128], [0.9, 120], [1.45, 90]], dur: 1.5, forms: [[450, 5, 1, 380], [900, 6, 0.7, 1050], [2200, 8, 0.1]], amp: 0.5, atk: 0.15, rel: 0.4, vib: [5, 0.012], breath: 0.04 });
    },
    dog(D, t) {         // two or three woofs
      const k = rr(0.8, 1.25), n = 2 + ((Math.random() * 2) | 0); let tt = t;
      for (let i = 0; i < n; i++) { const p = k * rr(0.93, 1.08); voice(D, tt, { f: [[0, 520 * p], [0.04, 420 * p], [0.13, 300 * p]], dur: 0.15, forms: [[650, 5, 1, 500], [1500, 6, 0.7], [2800, 8, 0.2]], amp: 0.6, atk: 0.005, rel: 0.07, breath: 0.25 }); tt += rr(0.22, 0.32); }
      return tt;
    },
    monkey(D, t) {      // excited chatter: a run of short squeaks with wobbling pitch
      const n = 6 + ((Math.random() * 6) | 0); let tt = t; const f0 = rr(900, 1500);
      for (let i = 0; i < n; i++) { const f = f0 * rr(0.85, 1.2), d = rr(0.06, 0.1); voice(D, tt, { f: [[0, f * 1.2], [d * 0.4, f * 0.9], [d, f * 1.1]], dur: d, forms: [[1300, 6, 1], [2600, 6, 0.6]], amp: 0.35, atk: 0.01, rel: 0.03 }); tt += d + rr(0.04, 0.09); }
      return tt;
    },
    peacock(D, t) {     // "may-AWW": a short call then a long nasal cry that rises and falls, sometimes repeated
      let e = t; const reps = Math.random() < 0.5 ? 2 : 1;
      for (let i = 0; i < reps; i++) {
        const tt = t + i * 1.7;
        voice(D, tt, { f: [[0, 560], [0.12, 640], [0.28, 600]], dur: 0.3, forms: [[1100, 4, 1], [2400, 6, 0.5], [3600, 8, 0.2]], amp: 0.4, atk: 0.03, rel: 0.1, type: "square", buzz: 1.5 });
        e = voice(D, tt + 0.34, { f: [[0, 520], [0.1, 760], [0.5, 860], [1, 640]], dur: 1, forms: [[1100, 4, 1], [2400, 6, 0.5], [3600, 8, 0.2]], amp: 0.45, atk: 0.04, rel: 0.3, type: "square", vib: [6.5, 0.02], buzz: 1.5, breath: 0.05 });
      }
      return e;
    },
    goat(D, t) {        // a wobbling "meeeh"
      return voice(D, t, { f: [[0, 430], [0.15, 400], [0.7, 330]], dur: 0.75, forms: [[800, 5, 1, 1100], [1700, 6, 0.8], [2800, 8, 0.2]], amp: 0.5, atk: 0.04, rel: 0.2, vib: [28, 0.03], trem: [32, 0.45], breath: 0.06 });
    },
    elephant(D, t) {    // a brassy trumpet: a quick rise to a held, vibrating note, then a drop
      return voice(D, t, { f: [[0, 380], [0.12, 640], [0.25, 820], [0.9, 780], [1.4, 520]], dur: 1.45, forms: [[900, 3, 1, 1300], [2200, 4, 0.7], [3600, 6, 0.3]], amp: 0.5, atk: 0.06, rel: 0.35, vib: [10, 0.015], buzz: 3, breath: 0.1 });
    },
    bird(D, t) {        // a few small chirps
      const n = 3 + ((Math.random() * 3) | 0); let tt = t;
      for (let i = 0; i < n; i++) { const f = rr(2300, 4300), d = rr(0.05, 0.11); chirp(D, tt, f, f * rr(0.7, 1.5), d, 0.28, rr(30, 50)); tt += d + rr(0.05, 0.14); }
      return tt;
    },
    frog(D, t) {        // a short croak: pulsed saw with a nasal formant
      const f = rr(120, 220), n = 4 + ((Math.random() * 4) | 0), per = rr(0.055, 0.075); let tt = t;
      for (let i = 0; i < n; i++) { voice(D, tt, { f: [[0, f * 1.1], [per, f * 0.9]], dur: per * 0.85, forms: [[rr(550, 850), 2.2, 1]], amp: 0.45, atk: 0.006, rel: 0.02 }); tt += per; }
      return tt;
    },
    yelp(D, t) {        // a surprised "yip!"
      const k = rr(0.8, 1.3);
      return voice(D, t, { f: [[0, 420 * k], [0.06, 760 * k], [0.15, 560 * k]], dur: 0.2, forms: [[900, 4, 1, 1400], [2300, 6, 0.6]], amp: 0.5, atk: 0.01, rel: 0.07, breath: 0.08 });
    },
    laugh(D, t) {       // a child's "ha-ha-ha-ha", drifting down
      const n = 4 + ((Math.random() * 3) | 0), f0 = rr(340, 430); let tt = t;
      for (let i = 0; i < n; i++) { const f = f0 * (1 - 0.04 * i); voice(D, tt, { f: [[0, f * 1.05], [0.09, f * 0.9]], dur: 0.095, forms: [[850, 4, 1], [1600, 5, 0.6], [3000, 8, 0.2]], amp: 0.4 * Math.pow(0.9, i), atk: 0.012, rel: 0.04, breath: 0.35 }); tt += 0.115; }
      return tt;
    },
    bell(D, t) {        // a hand bell rung a few times
      const n = 3 + ((Math.random() * 3) | 0), f = rr(1050, 1250); let tt = t;
      for (let i = 0; i < n; i++) { ring(env, D, tt, f * rr(0.98, 1.02), [[1, 0.5, 0.7], [2.32, 0.35, 0.5], [3.9, 0.22, 0.35]], 0.35); tick(env, D, tt, 4200, 1.4, 0.02, 0.12); tt += rr(0.28, 0.4); }
      return tt;
    },
  };
  let lastBump = -9;
  function lifeBump(d) {   // the car bumps someone (never hurt, always comic): a soft cloth thump and a small rubbery "boing"; the yelp itself arrives on life:sound
    const now = ac.currentTime; if (now - lastBump < 0.3) return; lastBump = now;
    const str = clamp(d.strength == null ? 0.5 : d.strength, 0.1, 1.5), c = chain(env, sfx, d.x, d.y, d.z, { ref: 6, roll: 0.9, send: 0.12, gain: LIFE_GAIN * 1.4 }); if (c.gain < 0.03) return;
    const t = now + 0.004, D = c.dest, a = 0.3 + 0.4 * Math.min(1, str);
    thump(env, D, t, 170, 85, 0.1 + 0.05 * str, a * 0.5);
    tick(env, D, t, 420, 0.7, 0.09, a * 0.6, "lowpass");
    const o = O(ac, "sine", 230), g = G(ac, 0), l = O(ac, "sine", 24), lg = G(ac, 26);                       // "boing": a springy up-and-down pitch bend with a quick wobble
    o.frequency.setValueAtTime(230, t + 0.03); o.frequency.exponentialRampToValueAtTime(720, t + 0.15); o.frequency.exponentialRampToValueAtTime(300, t + 0.4);
    l.connect(lg); lg.connect(o.frequency); g.gain.setValueAtTime(0, t + 0.03); g.gain.linearRampToValueAtTime(0.12 * a, t + 0.05); g.gain.exponentialRampToValueAtTime(1e-3, t + 0.42);
    o.connect(g); g.connect(D); o.start(t + 0.03); o.stop(t + 0.45); l.start(t + 0.03); l.stop(t + 0.45);
  }
  const pool = voicePool(4), last = {};
  function lifeSound(d) {
    const kind = String(d.kind || ""), S = SOUNDS[kind]; if (!S) return;
    const now = ac.currentTime; if (now - (last[kind] || -9) < (MIN_GAP[kind] || 1)) return;
    const c = chain(env, sfx, d.x, d.y, d.z, { ref: 5, roll: 0.9, send: 0.2, gain: LIFE_GAIN * (KIND_GAIN[kind] || 1) }); if (c.gain < 0.03) return;
    if (!pool.claim(now, now + 2, c.gain, () => glide(c.dest.gain, 0, ac.currentTime, 0.03))) return;
    last[kind] = now; S(c.dest, now + 0.01);
  }
  return {
    update(now) { waterfalls(now); },
    life: lifeSound, bump: lifeBump,
    dispose() { srcs.forEach((s) => { try { s.stop(); } catch (e) { /* ok */ } }); try { wfOut.disconnect(); } catch (e) { /* ok */ } },
  };
}

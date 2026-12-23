// The living world (owner: audio agent): positional waterfalls from ctx.world.waterfalls and the soft animal / pedestrian
// voices on `life:sound {kind,x,y,z}` (cow, dog, monkey, peacock, goat, elephant, bird, frog, yelp, laugh, bell, pandit: a priest's soft murmured chant).
// Waterfalls: one shared roar (body + spray + faint plunge thud, with slow turbulence) tapped by up to three chains that follow
// the three most audible falls (gain, low-pass and pan from the camera). Voices: a small formant "voice" synth (a sawtooth through
// parallel band-passes with pitch / formant glides, vibrato, tremolo, breath) plus a few bespoke patches. Everything is
// positional (chain()), rate-limited per kind and capped at four concurrent voices; quiet by design.
import { clamp, rr, fin, glide, setPan, G, F, O, pan, loopSrc, thump, tick, ring, chain, spatial, voicePool } from "./audio-util.js";
import { voice as voiceSynth } from "./audio-voice.js";

const WF_GAIN = 0.1, LIFE_GAIN = 0.55;
const KIND_GAIN = { cow: 1.5, dog: 1.5, monkey: 1.1, peacock: 0.7, goat: 1, elephant: 0.7, bird: 1, frog: 1.2, yelp: 1.4, laugh: 1.5, bell: 1, pandit: 1.9 };   // pandit: measured about 6 dB under the other voices at 5 m (soft, but still heard over rain and the engine)
const REACH = { pandit: { ref: 7, roll: 0.7 } };   // a chant carries a little further than a bark does: still faint beyond about 25 m
const MIN_GAP = { cow: 4, dog: 1.2, monkey: 1.8, peacock: 5, goat: 2.5, elephant: 6, bird: 0.7, frog: 0.4, yelp: 0.25, laugh: 1.2, bell: 0.8, pandit: 2.4 };   // seconds between voices of one kind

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
  const voice = (dest, t, o) => voiceSynth(env, dest, t, o);   // the shared formant synth (audio-voice.js): sawtooth -> formant band-passes -> envelope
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
    pandit(D, t) {      // a priest's murmured chant: a soft low monotone of syllables (sa ri ga ma ...), sometimes a long "om", a "na-ma-ste" or "shri ra-ma"; 1 to 2 s, never loud
      const f0 = rr(104, 132), r = Math.random(), V = {   // vowel formants (Hz, Q, gain)
        a: [[690, 6, 1], [1120, 8, 0.5], [2600, 10, 0.1]], i: [[310, 6, 1], [2200, 9, 0.45], [3000, 10, 0.1]], u: [[330, 6, 1], [820, 7, 0.35], [2400, 10, 0.05]],
        e: [[510, 6, 1], [1850, 9, 0.45], [2700, 10, 0.1]], o: [[470, 6, 1], [880, 7, 0.45], [2500, 10, 0.06]] };
      const syl = (tt, c, v, dur, semi, amp) => {   // a consonant onset (hiss, hum or a soft tap), then the vowel through its formants; returns the end time
        const f = f0 * Math.pow(2, semi / 12);
        if (c === "s") tick(env, D, tt - 0.04, 5200, 1, 0.05, 0.09, "highpass");
        else if (c === "m" || c === "n") voice(D, tt - 0.07, { f: [[0, f]], dur: 0.08, forms: [[260, 6, 1], [1100, 8, 0.08]], amp: amp * 0.8, atk: 0.03, rel: 0.03 });
        else if (c) tick(env, D, tt - 0.008, 380, 1, 0.025, 0.14, "lowpass");
        return voice(D, tt, { f: [[0, f], [dur, f * 0.985]], dur, forms: V[v], amp, atk: 0.035, rel: 0.07, breath: 0.12, vib: [4.8, 0.004] });
      };
      let tt = t + 0.1;
      if (r < 0.5) {   // sargam: sa ri ga ma pa dha ni, a few in a row, the last one longer and lower
        const names = [["s", "a"], ["r", "i"], ["g", "a"], ["m", "a"], ["p", "a"], ["d", "a"], ["n", "i"]], n = 4 + ((Math.random() * 3) | 0), i0 = (Math.random() * 3) | 0, acc = [0, 0, 2, 0, 0, 0, 1];
        for (let k = 0; k < n; k++) { const [c, v] = names[(i0 + k) % 7], last = k === n - 1; tt = syl(tt, c, v, last ? 0.34 : 0.2, acc[k % 7] - (last ? 2 : 0), 0.3) + 0.07; }
      } else if (r < 0.7) {   // "oooom": a long rounded vowel closing into a nasal hum
        const e = syl(tt, "", "o", 0.8, 0, 0.32);
        tt = voice(D, e - 0.05, { f: [[0, f0 * 0.99], [0.45, f0 * 0.96]], dur: 0.5, forms: [[250, 6, 1], [1000, 8, 0.1]], amp: 0.26, atk: 0.08, rel: 0.25 });
      } else if (r < 0.88) {   // "na-ma-ste": a greeting with a little lilt
        tt = syl(tt, "n", "a", 0.18, 0, 0.3) + 0.06; tt = syl(tt, "m", "a", 0.17, 2, 0.3) + 0.06; tt = syl(tt, "s", "e", 0.38, -1, 0.28);
      } else {   // "shri ra-ma", twice
        for (let k = 0; k < 2; k++) { tt = syl(tt, "s", "i", 0.2, 0, 0.3) + 0.07; tt = syl(tt, "r", "a", 0.2, 2, 0.3) + 0.06; tt = syl(tt, "m", "a", 0.3, -1, 0.28) + 0.18; }
      }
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
    const rc = REACH[kind] || {}, c = chain(env, sfx, d.x, d.y, d.z, { ref: rc.ref || 5, roll: rc.roll || 0.9, send: 0.2, gain: LIFE_GAIN * (KIND_GAIN[kind] || 1) }); if (c.gain < 0.03) return;
    if (!pool.claim(now, now + 2, c.gain, () => glide(c.dest.gain, 0, ac.currentTime, 0.03))) return;
    last[kind] = now; S(c.dest, now + 0.01);
  }
  return {
    update(now) { waterfalls(now); },
    life: lifeSound, bump: lifeBump,
    dispose() { srcs.forEach((s) => { try { s.stop(); } catch (e) { /* ok */ } }); try { wfOut.disconnect(); } catch (e) { /* ok */ } },
  };
}

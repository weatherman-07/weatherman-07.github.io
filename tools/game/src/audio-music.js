// Ambient music (owner: audio agent): a tanpura drone (the plucked Pa-Sa-Sa-Sa cycle, strings pre-rendered offline with the
// jawari swirl) with sparse generative sitar / bansuri phrases in raga Bhairav at night that drift to Yaman as the storm clears,
// separated by long rests. `cleared()` plays the swelling dawn theme. Level is low (the engine and rain sit above it) and the
// bus is ducked by sfx from audio.js. All timing is on the audio clock via pump().
import { clamp, rr, pick, glide, G, F } from "./audio-util.js";
import { sa, renderTanpura, tanpuraPluck, tanpuraSynth, sitar, bansuri, shruti, chime, bell } from "./audio-inst.js";

const MUSIC_GAIN = 0.22;
const RAGA = { bhairav: [0, 1, 4, 5, 7, 8, 11], yaman: [0, 2, 4, 6, 7, 9, 11] };   // S r G m P d N  /  S R G M# P D N
// tanpura cycle: [string, pan, seconds until the next pluck]  (Pa, Sa, Sa, low Sa)
const CYCLE = [["pa", -0.25, 1.5], ["sa", 0.15, 1.35], ["sa2", -0.1, 1.5], ["low", 0.25, 2.1]];

export function createMusic(env) {
  const { ac, buses } = env;
  const out = G(ac, MUSIC_GAIN); out.connect(buses.music);
  const tanHP = F(ac, "highpass", 130, 0.7), tanLP = F(ac, "lowpass", 2400, 0.6), tanBus = G(ac, 0.9), phrBus = G(ac, 1), thmBus = G(ac, 8);   // the dawn theme is the reward moment: it rises well above the (very quiet) drone bed
  tanBus.connect(tanHP); tanHP.connect(tanLP); tanLP.connect(out);   // the drone lives in the mid / upper harmonics: nothing below the low strings' 2nd harmonic phrBus.connect(out); thmBus.connect(out);
  const wetIn = G(ac, MUSIC_GAIN); wetIn.connect(buses.musicWet || env.rev);   // reverb send: follows the same level + duck as the dry music
  for (const [b, a] of [[tanLP, 0.22], [phrBus, 0.5], [thmBus, 0.55]]) { const s = G(ac, a); b.connect(s); s.connect(wetIn); }

  let tan = null, idx = 0, nextTan = 0, nextPhrase = 0, themeUntil = 0, bright = 0, started = 0, dead = false;
  renderTanpura().then((b) => { if (!dead) tan = b || "synth"; }, () => { if (!dead) tan = "synth"; });

  function pluck(t) {
    const [key, pn, wait] = CYCLE[idx], amp = key === "low" ? 0.22 : 0.5;
    if (tan === "synth") tanpuraSynth(env, tanBus, t, [110, 146.83, 146.83, 73.42][idx], amp, pn);
    else tanpuraPluck(env, tanBus, t, tan[key === "pa" ? "pa" : key === "low" ? "low" : "sa"], amp, key === "sa2" ? 0.9985 : 1 + rr(-0.0008, 0.0008), pn);
    idx = (idx + 1) % CYCLE.length; return wait;
  }
  // a phrase: a random walk on the raga with slow notes, ornaments and a resolution on Sa / Pa
  function phrase(t0) {
    const yaman = Math.random() < bright, scale = yaman ? RAGA.yaman : RAGA.bhairav, flute = Math.random() < 0.25 + 0.6 * bright, oct = flute ? 2 : 1;
    const n = 4 + ((Math.random() * 5) | 0); let i = pick([2, 4, 4, 7]), t = t0;
    for (let k = 0; k < n; k++) {
      const last = k === n - 1, dur = last ? rr(2.4, 3.8) : pick([0.7, 1, 1.4, 1.9]), f = sa(scale[i % 7] + 12 * Math.floor(i / 7), oct), pn = rr(-0.3, 0.3);
      if (flute) bansuri(env, phrBus, t, f, dur, 0.11, { pan: pn }); else sitar(env, phrBus, t, f, dur, 0.2, { pan: pn, meend: Math.random() < 0.4 ? pick([1, 2]) : 0 });
      t += dur * (flute ? 1 : 0.9) + rr(0, 0.25);
      const r = Math.random(); let step = r < 0.35 ? -1 : r < 0.6 ? 1 : r < 0.75 ? -2 : r < 0.88 ? 2 : r < 0.94 ? 0 : -3;
      if (k >= n - 3) step = i > 7 ? -1 : i > 0 ? -1 : 0;                      // fall towards Sa
      i = clamp(i + step, 0, 11);
      if (k === n - 2) i = i >= 5 ? (i >= 9 ? 7 : 4) : i >= 2 ? 4 : 0;           // approach a consonant landing: Sa, Pa or Sa'
    }
    return t;
  }
  return {
    update(now, dt, S) {
      bright += (clamp(S.clearing, 0, 1) - bright) * (1 - Math.exp(-dt / 1.5));
      const theme = now < themeUntil ? 1 : 0;
      glide(tanLP.frequency, 1500 + 4300 * bright + 1500 * theme, now, 0.6);
      const lvl = MUSIC_GAIN * (S.phase === "title" ? 1.35 : 1) * (1 + 0.5 * theme); glide(out.gain, lvl, now, 0.6); glide(wetIn.gain, lvl, now, 0.6);
    },
    pump(now) {
      if (!tan) return;
      if (!started) { started = now; nextTan = now + 0.4; nextPhrase = now + 5; }
      let guard = 0;
      while (nextTan < now + 0.7 && guard++ < 6) { const w = pluck(Math.max(nextTan, now + 0.02)); nextTan += w * rr(0.96, 1.05); }
      if (now + 1 >= nextPhrase && now > themeUntil) { const end = phrase(Math.max(now + 0.1, nextPhrase)); nextPhrase = end + rr(9, 20) * (1 - 0.45 * bright); }
    },
    cleared() {   // the dawn theme: a bell, a long chord swell, a rising bansuri line, shimmering chimes
      const now = ac.currentTime, t0 = now + 1.6; themeUntil = t0 + 34; nextPhrase = Math.max(nextPhrase, t0 + 36);
      bell(env, thmBus, t0, sa(0, 1), 0.45, 1.3); bell(env, thmBus, t0 + 0.03, sa(7, 1), 0.25, 1.3);
      shruti(env, thmBus, t0, [sa(0, 1), sa(7, 1), sa(0, 2), sa(4, 2), sa(7, 2)], 0.12, 5.5, 8, 9);   // a bright open voicing: dawn sits high
      let t = t0 + 2.5;
      for (const [semi, oct, dur] of [[0, 2, 2.6], [2, 2, 1.4], [4, 2, 1.6], [7, 2, 3], [9, 2, 1.5], [7, 2, 1.3], [4, 2, 1.5], [7, 2, 1.6], [11, 2, 2], [12, 2, 4.5]]) { bansuri(env, thmBus, t, sa(semi, oct), dur, 0.12, { pan: rr(-0.15, 0.15), atk: 0.18, rel: 0.5 }); t += dur + 0.12; }
      for (let c = t0 + 3; c < t0 + 20; c += rr(0.35, 0.9)) chime(env, thmBus, c, sa(pick([0, 2, 4, 7, 9]), 3 + (Math.random() < 0.35 ? 1 : 0)), 0.05 * Math.min(1, (c - t0) / 6), 1.1);
      bell(env, thmBus, t0 + 14, sa(7, 1), 0.3, 1.2);
    },
    dispose() { dead = true; try { out.disconnect(); } catch (e) { /* ok */ } },
  };
}

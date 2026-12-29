// Ambient music (owner: audio agent): a tanpura drone (the plucked Pa-Sa-Sa-Sa cycle, strings pre-rendered offline with the jawari
// swirl) with sparse generative sitar / bansuri phrases, separated by long rests. The mood follows ctx.clock through env.S:
//   by day the plucks are brighter, lighter and quicker (a major "Bilawal" colour), Bhairav greets the dawn, Yaman and a warm,
//   fuller drone (plus a soft chord swell when the sunset begins) belong to the evening, and at midnight it turns soft and sparse
//   (Malkauns: five notes, slow, long rests). Everything moves over seconds, so a new hour never lurches.
// `cleared()` plays the swelling dawn theme. Level is low (the engine and rain sit above it) and the bus is ducked by sfx from audio.js.
// All timing is on the audio clock via pump().
import { clamp, rr, pick, glide, G, F } from "./audio-util.js";
import { sa, renderTanpura, tanpuraPluck, tanpuraSynth, sitar, bansuri, shruti, chime, bell } from "./audio-inst.js";
import { DAY, pickRaga } from "./audio-day.js";

const MUSIC_GAIN = 0.21, PHR_DRY = 0.22, THM_DRY = 0.3;
// notes in semitones above Sa; `land` = the scale degrees a phrase may come to rest on (the last one is the upper Sa), `start` = where it may begin
const RAGA = {
  bhairav: { n: [0, 1, 4, 5, 7, 8, 11], land: [0, 4, 7], start: [2, 4, 4, 7] },   // S r G m P d N   (dawn)
  bilawal: { n: [0, 2, 4, 5, 7, 9, 11], land: [0, 4, 7], start: [2, 4, 4, 7] },   // the major scale: bright and light (the daylight hours)
  yaman: { n: [0, 2, 4, 6, 7, 9, 11], land: [0, 4, 7], start: [2, 4, 4, 7] },     // S R G M# P D N  (evening)
  malkauns: { n: [0, 3, 5, 8, 10], land: [0, 2, 5], start: [2, 3, 3, 5] },        // S g m d n       (the deep night)
};
// tanpura cycle: [string, pan, seconds until the next pluck]  (Pa, Sa, Sa, low Sa)
const CYCLE = [["pa", -0.25, 1.5], ["sa", 0.15, 1.35], ["sa2", -0.1, 1.5], ["low", 0.25, 2.1]];

export function createMusic(env) {
  const { ac, buses } = env;
  const out = G(ac, MUSIC_GAIN); out.connect(buses.music);
  const tanHP = F(ac, "highpass", 130, 0.7), tanLP = F(ac, "lowpass", 2400, 0.6), tanBus = G(ac, 0.9), phrBus = G(ac, 1), thmBus = G(ac, 5.3);   // the dawn theme is the reward moment: it rises well above the (very quiet) drone bed
  tanBus.connect(tanHP); tanHP.connect(tanLP); tanLP.connect(out);   // the drone lives in the mid / upper harmonics: nothing below the low strings' 2nd harmonic
  // the phrases and the dawn theme get a dry path too (until now only their reverb send reached the output, which smeared every pluck into a wash);
  // the dry gains are trimmed so the overall loudness stays where it was
  const phrDry = G(ac, PHR_DRY), thmDry = G(ac, THM_DRY); phrBus.connect(phrDry); phrDry.connect(out); thmBus.connect(thmDry); thmDry.connect(out);
  const wetIn = G(ac, MUSIC_GAIN); wetIn.connect(buses.musicWet || env.rev);   // reverb send: follows the same level + duck as the dry music
  for (const [b, a] of [[tanLP, 0.22], [phrBus, 0.5], [thmBus, 0.55]]) { const s = G(ac, a); b.connect(s); s.connect(wetIn); }

  const log = [];   // the phrases played (for tests): { t, raga, n, flute }
  let tan = null, idx = 0, nextTan = 0, nextPhrase = 0, themeUntil = 0, bright = 0, sparse = 0, warm = 0, started = 0, dead = false, lastRaga = "";
  renderTanpura().then((b) => { if (!dead) tan = b || "synth"; }, () => { if (!dead) tan = "synth"; });

  function pluck(t) {
    const [key, pn, wait] = CYCLE[idx], amp = key === "low" ? 0.22 : 0.5;
    if (tan === "synth") tanpuraSynth(env, tanBus, t, [110, 146.83, 146.83, 73.42][idx], amp, pn);
    else tanpuraPluck(env, tanBus, t, tan[key === "pa" ? "pa" : key === "low" ? "low" : "sa"], amp, key === "sa2" ? 0.9985 : 1 + rr(-0.0008, 0.0008), pn);
    idx = (idx + 1) % CYCLE.length; return wait;
  }
  // a phrase: a random walk on the hour's raga with ornaments and a resolution on Sa / Pa; the mood sets its pace, its timbre and how many notes it has
  function phrase(t0) {
    const S = env.S, name = pickRaga(S.hour), R = RAGA[name], L = R.n.length, top = L + 4; lastRaga = name;
    const flute = Math.random() < clamp(0.2 + 0.35 * bright + 0.3 * warm + 0.15 * sparse, 0.1, 0.9), oct = flute ? (sparse > 0.55 ? 1 : 2) : 1;
    const n = Math.max(3, 4 + ((Math.random() * 5) | 0) - Math.round(1.6 * sparse));
    const durs = sparse > 0.5 ? [1.3, 1.8, 2.4] : bright > 0.55 ? [0.45, 0.65, 0.9, 1.2] : warm > 0.5 ? [1, 1.4, 1.9, 2.4] : [0.7, 1, 1.4, 1.9];
    let i = pick(R.start), t = t0; log.push({ t: t0, raga: name, n, flute }); if (log.length > 60) log.shift();
    for (let k = 0; k < n; k++) {
      const last = k === n - 1, dur = last ? (sparse > 0.5 ? rr(3.2, 5) : rr(2.4, 3.8)) : pick(durs), f = sa(R.n[i % L] + 12 * Math.floor(i / L), oct), pn = rr(-0.3, 0.3);
      if (flute) bansuri(env, phrBus, t, f, dur, 0.11 * (1 - 0.35 * sparse), { pan: pn, atk: 0.1 + 0.2 * sparse, rel: 0.3 + 0.3 * sparse });
      else sitar(env, phrBus, t, f, dur, 0.2 * (0.8 + 0.3 * bright) * (1 - 0.35 * sparse), { pan: pn, meend: Math.random() < 0.4 ? pick([1, 2]) : 0, bright: 0.75 + 0.55 * bright, len: 1 - 0.3 * bright + 0.2 * sparse });
      t += dur * (flute ? 1 : 0.9) + rr(0, 0.25);
      const r = Math.random(); let step = r < 0.35 ? -1 : r < 0.6 ? 1 : r < 0.75 ? -2 : r < 0.88 ? 2 : r < 0.94 ? 0 : -3;
      if (k >= n - 3) step = i > 0 ? -1 : 0;                                      // fall towards Sa
      i = clamp(i + step, 0, top);
      if (k === n - 2) i = R.land.reduce((b, c) => (Math.abs(c - i) < Math.abs(b - i) ? c : b), R.land[0]);   // approach a consonant landing: Sa, Pa or Sa'
    }
    return t;
  }
  return {
    get mood() { return { bright, sparse, warm, raga: lastRaga }; }, get log() { return log; },
    update(now, dt, S) {
      const a = 1 - Math.exp(-dt / 6), day = clamp(S.daylight, 0, 1);   // the mood moves over ~10 s: a new hour of the day never lurches
      bright += (day * (1 - 0.5 * clamp(S.rain, 0, 1)) - bright) * a;
      sparse += (DAY.sparse(S.hour) * (1 - day) - sparse) * a;
      warm += (DAY.warm(S.hour) - warm) * a;
      const theme = now < themeUntil ? 1 : 0;
      glide(tanLP.frequency, 1400 + 4400 * bright + 900 * warm + 1500 * theme, now, 0.8);
      const lvl = MUSIC_GAIN * (S.phase === "title" ? 1.35 : 1) * (1 + 0.5 * theme) * (1 - 0.3 * sparse) * (1 - 0.08 * warm) * (env.musicTrim == null ? 1 : env.musicTrim); glide(out.gain, lvl, now, 0.8); glide(wetIn.gain, lvl, now, 0.8);
    },
    pump(now) {
      if (!tan) return;
      const sp = sparse, br = bright;
      if (!started) { started = now; nextTan = now + 0.4; nextPhrase = now + 5; }
      let guard = 0;
      while (nextTan < now + 0.7 && guard++ < 6) { const w = pluck(Math.max(nextTan, now + 0.02)); nextTan += w * rr(0.96, 1.05); }
      if (now + 1 >= nextPhrase && now > themeUntil) { const end = phrase(Math.max(now + 0.1, nextPhrase)); nextPhrase = end + rr(9, 20) * (1 - 0.4 * br) * (1 + 1.7 * sp); }
    },
    phase(d) {   // clock:phase: the sunset begins with a slow, warm chord swell under the drone (not during the finale)
      const K = env.ctx.clock; if (!d || d.phase !== "sunset" || (K && K.lapsing) || ac.currentTime < themeUntil) return;
      shruti(env, phrBus, ac.currentTime + 1, [sa(0, 0), sa(7, 0), sa(0, 1)], 0.3, 6, 10, 9);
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

// Story audio (owner: agent "sound"): the walker's footsteps by surface, jump / land / splash, hop in / step out / summon of the
// rickshaw, dialogue mumble, prompt and menu clicks, every story:sfx name, mission jingles and the clue chime (tabla, santoor,
// sitar, bansuri, bells) and the story:cue mood beds. 100% WebAudio synthesis. See CONTRACT.md round 7.
// It has no context of its own: ctx.audio.graph() hands out the live graph (null while locked or muted), a "layer" is built on it
// and pumped by the audio module's timer, so mute, pause muffle, master bus, reverb and ducking are all shared. The mood and the
// walker's mode are tracked here even while silent, so unmuting comes back in the right state.
import { clamp, rr, pick, hash, fin, glide, G, F, O, pan, perc, shot, loopSrc, loopAt, thump, tick, ring, chain, voicePool, curveSat } from "./audio-util.js";
import { bell, chime, marimba, bansuri, sitar, conch, sa } from "./audio-inst.js";

const STEP_GAIN = 1.2, FOLEY_GAIN = 1, UI_GAIN = 0.8, VOICE_GAIN = 1, SFX_GAIN = 1, JINGLE_GAIN = 1, MOOD_GAIN = 0.17, DRONE = 0.35;   // the beds sit under the music: drones well below its tanpura plucks

// dialogue voices: base pitch Hz, formant scale, seconds per syllable, level, reverb send, waveform, pitch wobble [Hz, fraction]
const VOICES = {
  man:     { f0: 116, size: 1,    rate: 0.094, amp: 0.34, wet: 0.08, type: "sawtooth" },
  woman:   { f0: 218, size: 1.17, rate: 0.09,  amp: 0.26, wet: 0.08, type: "sawtooth" },
  child:   { f0: 318, size: 1.38, rate: 0.078, amp: 0.2,  wet: 0.08, type: "triangle", gain: 2.1 },
  elder:   { f0: 101, size: 0.95, rate: 0.135, amp: 0.34, wet: 0.12, type: "sawtooth", vib: [6.2, 0.028], breath: 0.09 },
  mystic:  { f0: 147, size: 0.92, rate: 0.165, amp: 0.3,  wet: 0.6,  type: "triangle", gain: 1.7, vib: [4.3, 0.012], drone: 1.5 },
  villain: { f0: 76,  size: 0.82, rate: 0.13,  amp: 0.3,  wet: 0.25, type: "sawtooth", sub: 0.5, drive: 2.5 },
};
const VOWELS = { a: [700, 1150], e: [500, 1800], i: [330, 2200], o: [470, 880], u: [350, 820] };
// text -> the syllables to mumble: one per vowel group, a pause after punctuation; long lines are cut off (the box types on silently)
function syllables(text) {
  const out = []; let total = 0;
  for (const word of String(text || "").split(/\s+/)) {
    if (!word) continue;
    const groups = word.toLowerCase().match(/[aeiouy]+/g) || [word[0]];
    const n = Math.min(3, groups.length);
    for (let i = 0; i < n; i++) out.push({ v: VOWELS[groups[i][0]] ? groups[i][0] : "a", onset: i === 0 ? word[0].toLowerCase() : "", gap: 0 });
    const last = out[out.length - 1]; last.gap = /[.!?]["')]*$/.test(word) ? 2.2 : /[,;:\u2014-]$/.test(word) ? 1.2 : 0.3;
    total += n; if (total >= 26) break;
  }
  return out;
}

// mood beds (all on D, the tanpura's Sa): drones [semitone, octave, wave, level], sparse notes, a pulse, lifetime in seconds (0 = until changed)
const MOODS = {
  calm:    { life: 30, level: 0.8,  music: 1,    lp: 900,  drones: [[0, 0, "triangle", 0.3], [7, 0, "sine", 0.22], [0, 1, "sine", 0.1]], notes: [0, 2, 4, 7, 9], every: [4, 8], inst: "flute" },
  mystery: { life: 0,  level: 0.9,  music: 0.75, lp: 700,  drones: [[0, 0, "sawtooth", 0.2], [1, 1, "sine", 0.06], [6, 0, "sine", 0.08]], notes: [0, 1, 3, 6, 8], every: [2.6, 6], inst: "santoor", air: 0.12 },
  danger:  { life: 0,  level: 1,    music: 0.55, lp: 420,  drones: [[0, -1, "sawtooth", 0.42], [0, 0, "sawtooth", 0.16], [1, -1, "sawtooth", 0.18]], notes: [1, 6], every: [5, 9], inst: "sitar", pulse: 0.62 },
  triumph: { life: 26, level: 0.95, music: 0.8,  lp: 1800, drones: [[0, 0, "sawtooth", 0.16], [4, 0, "triangle", 0.14], [7, 0, "triangle", 0.14]], notes: [0, 4, 7, 9, 12], every: [1.4, 2.8], inst: "santoor", pulse: 0.3 },
};

export function makeStoryLayer(core, want) {
  const { env } = core, { ac, noise, buses } = env, sfx = buses.sfx;
  const later = [];                                      // [{ t, fn }] run by pump() at audio time t
  const pool = voicePool(6);
  const flat = (send = 0, gain = 1, pn = 0) => {         // non-positional destination: gain (-> pan) -> sfx, optional reverb send
    const g = G(ac, gain); let tail = g;
    if (pn) { const p = pan(ac, pn); g.connect(p); tail = p; }
    tail.connect(sfx);
    if (send > 0 && env.rev) { const s = G(ac, send); tail.connect(s); s.connect(env.rev); }
    return g;
  };
  const now3 = () => ac.currentTime + 0.004;

  // ------------------------------------------------------------------------------------------------ small building blocks
  // band-passed (or low / high-passed) noise whose frequency sweeps f0 -> f1, with a soft attack
  function swoop(D, t, f0, f1, q, atk, dec, amp, buf = noise.pink, type = "bandpass") {
    const n = shot(ac, buf, t, atk + dec + 0.05), b = F(ac, type, f0, q), g = G(ac, 0);
    b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + atk + dec);
    n.connect(b); b.connect(g); g.connect(D); perc(g.gain, t, amp, atk, dec);
  }
  function chirp(D, t, f0, f1, dur, amp, type = "sine") {
    const o = O(ac, type, f0), g = G(ac, 0);
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    o.connect(g); g.connect(D); perc(g.gain, t, amp, 0.004, dur); o.start(t); o.stop(t + dur + 0.06);
  }
  const creak = (D, t, amp) => {                         // wood / old seat springs: a slow saw through a narrow band
    const o = O(ac, "sawtooth", 62), b = F(ac, "bandpass", 850, 7), g = G(ac, 0);
    o.frequency.setValueAtTime(48, t); o.frequency.linearRampToValueAtTime(96, t + 0.2);
    b.frequency.setValueAtTime(700, t); b.frequency.linearRampToValueAtTime(1150, t + 0.2);
    o.connect(b); b.connect(g); g.connect(D); perc(g.gain, t, amp, 0.06, 0.16); o.start(t); o.stop(t + 0.3);
  };
  const na = (D, t, v) => { ring(env, D, t, sa(0, 2), [[1, 0.3, 0.17], [2, 0.18, 0.11], [3.01, 0.08, 0.07]], v); tick(env, D, t, 2600, 1.5, 0.02, 0.28 * v); };   // tabla rim stroke, tuned to Sa
  const ge = (D, t, v) => {                              // bayan: the bass drum whose pitch is pushed up by the palm
    const o = O(ac, "sine", 82), g = G(ac, 0);
    o.frequency.setValueAtTime(82, t); o.frequency.exponentialRampToValueAtTime(132, t + 0.16);
    o.connect(g); g.connect(D); perc(g.gain, t, 0.34 * v, 0.004, 0.34); o.start(t); o.stop(t + 0.42);
    tick(env, D, t, 320, 1, 0.035, 0.3 * v, "lowpass");
  };
  const dha = (D, t, v) => { na(D, t, v); ge(D, t, v); };
  const santoor = (D, t, f, amp) => {                    // hammered strings: a bright pair, slightly detuned
    ring(env, D, t, f, [[1, 0.45, 1.1], [2.003, 0.2, 0.7], [3.01, 0.1, 0.45], [4.17, 0.05, 0.25]], amp);
    ring(env, D, t + 0.004, f * 1.004, [[1, 0.22, 0.9]], amp);
    tick(env, D, t, Math.min(7000, f * 4), 2, 0.015, 0.18 * amp);
  };

  // ------------------------------------------------------------------------------------------------ the walker
  let lastStep = -9, side = 1, lastSurface = "stone", lastSplash = -9;
  const STEPS = {
    stone(D, t, p, wet) {
      thump(env, D, t, 150 * p, 80, 0.07, 0.07); tick(env, D, t, 430 * p, 0.8, 0.045, 0.2, "lowpass"); tick(env, D, t + 0.004, 1900 * p, 1.6, 0.022, 0.14);
      tick(env, D, t + 0.055, 1300 * p, 1.2, 0.02, 0.05);                                                  // the toe, just after the heel
      if (wet > 0.2) swoop(D, t + 0.012, 3200 * p, 6000 * p, 0.8, 0.006, 0.07, 0.1 * wet, noise.white);    // wet slap
    },
    mud(D, t, p) {
      swoop(D, t, 1000 * p, 230 * p, 2.6, 0.02, 0.13, 0.42); thump(env, D, t, 110 * p, 58, 0.1, 0.08);
      chirp(D, t + 0.09, 210 * p, 520 * p, 0.045, 0.025);                                                   // the boot pulling out
    },
    grass(D, t, p) {
      swoop(D, t, 2800 * p, 4600 * p, 0.7, 0.025, 0.12, 0.2, noise.white); swoop(D, t + 0.04, 4200 * p, 2400 * p, 0.9, 0.02, 0.09, 0.1, noise.white);
      tick(env, D, t, 300 * p, 0.8, 0.05, 0.15, "lowpass");
    },
    wood(D, t, p) {
      thump(env, D, t, 205 * p, 115, 0.11, 0.1, "triangle"); ring(env, D, t, 236 * p, [[1, 0.14, 0.11], [1.73, 0.07, 0.07], [2.9, 0.04, 0.045]], 1);
      tick(env, D, t, 1150 * p, 2, 0.02, 0.18);
      if (Math.random() < 0.08) creak(D, t + 0.03, 0.05);
    },
    water(D, t, p) {
      swoop(D, t, 1900 * p, 600 * p, 0.9, 0.015, 0.17, 0.32, noise.white); thump(env, D, t, 160 * p, 80, 0.09, 0.05);
      for (let i = 0; i < 2; i++) { const f = rr(450, 900); chirp(D, t + 0.05 + i * rr(0.04, 0.08), f, f * rr(1.5, 2.1), 0.06, 0.028); }
    },
  };
  function step(d, gain = 1) {
    const now = ac.currentTime; if (now - lastStep < 0.12) return; lastStep = now;
    lastSurface = STEPS[d.surface] ? d.surface : "stone"; side = -side;
    const D = flat(0.05, STEP_GAIN * gain * (d.running ? 1.3 : 1) * rr(0.78, 1.12), side * 0.12);
    STEPS[lastSurface](D, now3(), rr(0.88, 1.13) * (side > 0 ? 1.03 : 0.97), clamp(env.S.wet || 0, 0, 1));
  }
  function jump() {
    const t = now3(), D = flat(0.06, FOLEY_GAIN);
    swoop(D, t, 450, 1700, 0.8, 0.05, 0.18, 0.22); tick(env, D, t, 380, 0.8, 0.05, 0.22, "lowpass"); thump(env, D, t, 135, 75, 0.08, 0.07);
  }
  function land(d) {
    const t = now3(), s = clamp(d.strength == null ? 0.5 : d.strength, 0.1, 1.5), D = flat(0.08, FOLEY_GAIN);
    thump(env, D, t, 125, 55, 0.12 + 0.06 * s, 0.07 + 0.14 * s); tick(env, D, t, 650, 0.8, 0.09, 0.18 + 0.32 * s, "lowpass");
    swoop(D, t + 0.01, 900, 350, 0.8, 0.02, 0.14, 0.1 * s);
    lastStep = -9; step({ surface: lastSurface }, 0.8 + 0.5 * s);
  }
  function splash(d, D) {
    const now = ac.currentTime; if (!D && now - lastSplash < 0.3) return; lastSplash = now;
    const t = now3(); D = D || flat(0.15, FOLEY_GAIN);
    swoop(D, t, 2300, 360, 0.8, 0.012, 0.48, 0.55, noise.white); thump(env, D, t, 175, 70, 0.18, 0.09);
    for (let i = 0; i < 5; i++) { const f = rr(380, 900), tb = t + 0.05 + i * rr(0.04, 0.1); chirp(D, tb, f, f * rr(1.5, 2.2), 0.08, 0.035); }
  }
  function hopIn() {
    const t = now3(), D = flat(0.1, FOLEY_GAIN);
    swoop(D, t, 500, 1500, 0.8, 0.07, 0.16, 0.2);                                             // clothes
    ring(env, D, t + 0.07, 1480, [[1, 0.16, 0.2], [2.32, 0.08, 0.12]], 0.5);                  // a hand on the rail
    thump(env, D, t + 0.17, 145, 62, 0.16, 0.16); tick(env, D, t + 0.17, 500, 0.8, 0.08, 0.3, "lowpass");   // into the seat
    creak(D, t + 0.19, 0.1); ring(env, D, t + 0.2, 640 * rr(0.95, 1.05), [[1, 0.09, 0.22], [1.58, 0.06, 0.15], [2.31, 0.03, 0.1]], 1);
  }
  function stepOut() {
    const t = now3(), D = flat(0.1, FOLEY_GAIN);
    for (let i = 0; i < 3; i++) tick(env, D, t + i * 0.045, 2500 + i * 150, 3, 0.012, 0.2);   // the hand brake ratchets
    [[0, 0.09], [0.13, 0.065], [0.29, 0.045], [0.5, 0.025]].forEach(([dt, a]) => { thump(env, D, t + dt, 92, 48, 0.08, a); tick(env, D, t + dt, 420, 0.8, 0.04, a * 1.6, "lowpass"); });   // the engine runs down
    creak(D, t + 0.14, 0.09); swoop(D, t + 0.16, 1400, 500, 0.8, 0.05, 0.14, 0.16);
    later.push({ t: ac.currentTime + 0.4, fn: () => { lastStep = -9; step({ surface: "stone" }, 1.2); } });
  }
  let lastHonk = -9;
  function summon() {   // dust poof, an airy rush and rising chimes; the horn peep is added only if the player module did not honk itself
    const now = ac.currentTime, t = now3(), D = flat(0.35, FOLEY_GAIN);
    swoop(D, t, 2400, 180, 0.6, 0.02, 0.6, 0.6, noise.pink, "lowpass"); swoop(D, t, 400, 3600, 1.3, 0.2, 0.25, 0.25, noise.white);
    thump(env, D, t + 0.02, 120, 45, 0.25, 0.14);
    [0, 4, 7, 12].forEach((s, i) => chime(env, D, t + 0.08 + i * 0.065, sa(s, 3), 0.13, 0.7));
    later.push({ t: now + 0.4, fn: () => { if (Math.abs(ac.currentTime - lastHonk) > 0.8 && core.sfx && core.sfx.horn) core.sfx.horn({}); } });
  }
  function wave() { const t = now3(), D = flat(0.05, FOLEY_GAIN); swoop(D, t, 700, 2100, 1, 0.08, 0.13, 0.12); swoop(D, t + 0.22, 1900, 800, 1, 0.08, 0.13, 0.09); }

  // ------------------------------------------------------------------------------------------------ interface clicks
  let lastUi = -9, lastPaper = -9;
  function paper(D, t, amp = 1) { for (let i = 0; i < 6; i++) { const f = rr(2400, 6000); swoop(D, t + i * rr(0.04, 0.07), f, f * rr(0.6, 1.5), 1.1, rr(0.008, 0.03), rr(0.03, 0.07), amp * rr(0.08, 0.2), noise.white); } }
  function ui(kind) {
    const now = ac.currentTime; if (kind !== "choice" && now - lastUi < 0.05) return; lastUi = now;
    const t = now3(), D = flat(0.08, UI_GAIN);
    if (kind === "prompt") ring(env, D, t, sa(7, 2), [[1, 0.2, 0.11], [2.76, 0.06, 0.05]], 0.4);
    else if (kind === "use") { tick(env, D, t, 1500, 3, 0.03, 0.34); ring(env, D, t + 0.01, sa(0, 3), [[1, 0.16, 0.12]], 0.6); }
    else if (kind === "choice") { na(D, t, 0.4); ring(env, D, t + 0.05, sa(7, 2), [[1, 0.14, 0.14]], 0.6); }
    else if (kind === "nav") tick(env, D, t, 2700, 4, 0.018, 0.2);
    else if (kind === "advance") tick(env, D, t, 1800, 2.5, 0.016, 0.14);
    else if (kind === "journal") { if (now - lastPaper > 0.3) { lastPaper = now; paper(D, t, 0.9); thump(env, D, t, 190, 110, 0.06, 0.04, "triangle"); } }
    else if (kind === "open") { marimba(env, D, t, sa(0, 2), 0.12); marimba(env, D, t + 0.07, sa(7, 2), 0.1); }
    else if (kind === "close") marimba(env, D, t, sa(7, 1), 0.08);
  }

  // ------------------------------------------------------------------------------------------------ dialogue mumble
  let speech = null;
  function stopVoice() {
    const s = speech; speech = null; if (!s) return; const now = ac.currentTime;
    glide(s.kill.gain, 0, now, 0.015); for (const o of s.oscs) { try { o.stop(now + 0.12); } catch (e) { /* ended */ } }
  }
  function line(d) {
    stopVoice();
    const syl = syllables(d.text); if (!syl.length) return;
    const V = VOICES[d.voice] || VOICES.man, text = String(d.text).trim();
    const own = 1 + ((hash(d.who || "") % 13) - 6) / 100;                  // each speaker a little higher or lower than the next of his kind
    const ask = /\?["')]*$/.test(text), shout = /!["')]*$/.test(text), trail = /(\.\.\.|\u2026)["')]*$/.test(text);
    const t0 = ac.currentTime + 0.02, amp = V.amp * (shout ? 1.15 : 1);
    const os = O(ac, V.type, V.f0), envG = G(ac, 0), kill = G(ac, VOICE_GAIN * (V.gain || 1)), mix = G(ac, 1);
    const f1 = F(ac, "bandpass", 600, 4.5), f2 = F(ac, "bandpass", 1300, 7), body = F(ac, "lowpass", 520 * V.size, 0.6), f2g = G(ac, 0.65), bg = G(ac, 0.3), oscs = [os];
    const src = G(ac, 1); os.connect(src);
    src.connect(f1); src.connect(f2); src.connect(body); f1.connect(mix); f2.connect(f2g); f2g.connect(mix); body.connect(bg); bg.connect(mix);
    let tail = mix;
    if (V.drive) { const sh = ac.createWaveShaper(); sh.curve = curveSat(V.drive); const trim = G(ac, 0.6); tail.connect(sh); sh.connect(trim); tail = trim; }
    tail.connect(envG); envG.connect(kill); kill.connect(flat(V.wet, 1));
    const extra = (ratio, type, level) => { const o = O(ac, type, V.f0 * ratio), g = G(ac, level); o.connect(g); g.connect(src); oscs.push(o); return o; };
    const sub = V.sub ? extra(V.sub, "square", 0.35) : null, fifth = V.drone ? extra(V.drone, "sine", 0.18) : null;
    let t = t0; const n = syl.length, slow = trail ? 1.25 : 1;
    for (let i = 0; i < n && t - t0 < 3.6; i++) {
      const s = syl[i], dur = V.rate * slow * rr(0.82, 1.18) * (i === n - 1 ? 1.5 : 1), k = n > 1 ? i / (n - 1) : 1;
      // intonation in semitones: a slow fall over the line; a question turns up at the end, a shout starts high, "..." sinks
      let semi = 1.8 - 3.2 * k + rr(-1.1, 1.1) + (shout ? 2.5 * (1 - 0.5 * k) : 0) - (trail ? 1.5 * k : 0);
      const fromEnd = n - 1 - i; if (ask && fromEnd < 3) semi += [5.5, 3, 1][fromEnd]; else if (!ask && fromEnd === 0) semi -= 1.5;
      const f = V.f0 * own * Math.pow(2, semi / 12), f2f = f * (ask && fromEnd === 0 ? 1.1 : 0.96), F12 = VOWELS[s.v];
      for (const [o, r] of [[os, 1], [sub, V.sub], [fifth, V.drone]]) if (o) { o.frequency.setValueAtTime(f * r, t); o.frequency.linearRampToValueAtTime(f2f * r, t + dur * 0.9); }
      f1.frequency.setTargetAtTime(F12[0] * V.size, t, 0.012); f2.frequency.setTargetAtTime(F12[1] * V.size, t, 0.016);
      envG.gain.setValueAtTime(0, t); envG.gain.linearRampToValueAtTime(amp * rr(0.8, 1), t + 0.016); envG.gain.linearRampToValueAtTime(amp * 0.65, t + dur * 0.62); envG.gain.linearRampToValueAtTime(0, t + dur * 0.95);
      if (s.onset && "sfhc".includes(s.onset)) tick(env, kill, t, 4200 * V.size, 1, 0.035, 0.05, "highpass");
      else if (s.onset && "tkpbdg".includes(s.onset)) tick(env, kill, t, 900 * V.size, 1.2, 0.018, 0.09);
      if (V.breath && i % 2 === 0) tick(env, kill, t, F12[1] * V.size, 1.5, dur, V.breath);
      t += dur + s.gap * V.rate * slow;
    }
    if (V.vib) { const l = O(ac, "sine", V.vib[0]), lg = G(ac, V.f0 * V.vib[1]); l.connect(lg); lg.connect(os.frequency); oscs.push(l); }
    for (const o of oscs) { o.start(t0); o.stop(t + 0.1); }
    speech = { kill, oscs, end: t };
    env.duck(0.3, t - t0 + 0.3);
  }

  // ------------------------------------------------------------------------------------------------ story:sfx
  const lastSfx = {};
  const clunk = (D, t, a) => { thump(env, D, t, 230, 105, 0.09, 0.2 * a, "triangle"); ring(env, D, t, 710, [[1, 0.18, 0.16], [1.66, 0.1, 0.11], [2.71, 0.06, 0.07]], a); tick(env, D, t, 2500, 1.2, 0.018, 0.3 * a); };
  const SFX = {
    bell(D, t, d) { bell(env, D, t, sa([0, 4, 7, 12][d.pitch] || 0, 1), 0.42, 0.8); return 5; },   // pitch 0..3: the four puzzle bells
    conch(D, t) { conch(env, D, t, sa(0, 1), 2.1, 0.08); return 3.3; },
    lamp(D, t) { tick(env, D, t, 1900, 2, 0.015, 0.4); swoop(D, t + 0.03, 420, 1200, 0.9, 0.09, 0.45, 0.28, noise.white); chime(env, D, t + 0.08, sa(0, 3), 0.11, 0.7); return 1.2; },
    lock(D, t) { clunk(D, t, 0.8); clunk(D, t + 0.15, 1); return 0.6; },
    unlock(D, t) {
      for (const dt of [0, 0.1]) ring(env, D, t + dt, 1900 + dt * 2000, [[1, 0.2, 0.05], [2.4, 0.1, 0.03]], 1);
      clunk(D, t + 0.26, 0.9); creak(D, t + 0.34, 0.07); chime(env, D, t + 0.4, sa(0, 3), 0.11, 0.8); chime(env, D, t + 0.5, sa(7, 3), 0.1, 0.8); return 1.6;
    },
    paper(D, t) { paper(D, t, 1.2); return 0.5; },
    coin(D, t) { [[0, 1], [0.11, 0.6], [0.18, 0.4], [0.22, 0.25]].forEach(([dt, a]) => ring(env, D, t + dt, 2450 * rr(0.96, 1.05), [[1, 0.24, 0.3], [2.4, 0.13, 0.17], [5.1, 0.06, 0.08]], a)); return 0.7; },
    splash(D) { splash({}, D); return 0.8; },
    whisper(D) {   // breath shaped into syllables, drifting from ear to ear
      let t = now3();
      for (let i = 0; i < 9; i++) {
        const v = VOWELS[pick(["a", "e", "i", "o", "u"])], dur = rr(0.11, 0.24), p = pan(ac, Math.sin(i * 0.9) * 0.6); p.connect(D);
        swoop(p, t, v[1], v[1] * rr(0.85, 1.15), 6, dur * 0.4, dur * 0.6, 0.55, noise.white); swoop(p, t, v[0], v[0], 5, dur * 0.4, dur * 0.6, 0.25, noise.white);
        if (Math.random() < 0.35) swoop(p, t + dur * 0.8, 5600, 5000, 3, 0.02, 0.08, 0.16, noise.white);   // a sibilant
        t += dur + rr(0.02, 0.12);
      }
      return 2;
    },
    reveal(D, t) {   // a sitar run up Yaman, blooming into santoor and a soft bell
      [0, 4, 6, 7, 11].forEach((s, i) => sitar(env, D, t + i * 0.085, sa(s, 1), 0.3, 0.12, { len: 0.7 }));
      sitar(env, D, t + 0.46, sa(0, 2), 1.4, 0.15, { meend: 2 }); bell(env, D, t + 0.46, sa(0, 1), 0.22, 0.6);
      [0, 4, 7, 12].forEach((s, i) => santoor(D, t + 0.56 + i * 0.07, sa(s, 2), 0.14));
      return 2.8;
    },
    fail(D, t) {     // two falling flute notes through komal Re, over a dull drum
      bansuri(env, D, t, sa(1, 1), 0.4, 0.11, { atk: 0.05, rel: 0.12 }); bansuri(env, D, t + 0.52, sa(0, 0), 0.9, 0.13, { atk: 0.08, rel: 0.5 });
      ge(D, t, 0.7); ge(D, t + 0.52, 0.9); return 2;
    },
    dig(D, t) {
      for (let i = 0; i < 3; i++) {
        const ti = t + i * 0.4;
        swoop(D, ti, 2000, 600, 0.8, 0.035, 0.16, 0.55, noise.white); tick(env, D, ti, 520, 0.8, 0.08, 0.4, "lowpass"); thump(env, D, ti, 105, 52, 0.11, 0.12);
        for (let k = 0; k < 4; k++) tick(env, D, ti + rr(0.14, 0.32), rr(1200, 3600), 4, 0.014, rr(0.07, 0.18));   // the soil falling off the spade
      }
      return 1.5;
    },
    stone(D, t) {    // a slab grinding aside, then settling with a thud
      const flutter = G(ac, 0.75), g = G(ac, 0), lp = F(ac, "lowpass", 420, 1.2), grit = F(ac, "bandpass", 1100, 2), gg = G(ac, 0.18), l = O(ac, "sine", 13), lg = G(ac, 0.25);
      loopAt(ac, noise.brown, t, 1.45).connect(lp); loopAt(ac, noise.pink, t, 1.45).connect(grit); lp.connect(flutter); grit.connect(gg); gg.connect(flutter); l.connect(lg); lg.connect(flutter.gain);
      flutter.connect(g); g.connect(D); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.75, t + 0.2); g.gain.linearRampToValueAtTime(0.55, t + 1.15); g.gain.linearRampToValueAtTime(0, t + 1.4);
      l.start(t); l.stop(t + 1.5);
      thump(env, D, t + 1.32, 100, 45, 0.3, 0.18); tick(env, D, t + 1.32, 620, 0.8, 0.14, 0.45, "lowpass"); return 1.8;
    },
  };
  function storySfx(d) {
    const name = String(d.name || ""), now = ac.currentTime;
    if (!(name === "thunder" || SFX[name]) || now - (lastSfx[name] || -9) < 0.12) return;
    lastSfx[name] = now;
    if (name === "thunder") { if (core.sfx && core.sfx.thunder) core.sfx.thunder({ distance: 150, intensity: 0.8, x: d.x, z: d.z }, 1); return; }
    let D, loud = 1;
    if (fin(d.x) && fin(d.z)) { const c = chain(env, sfx, d.x, d.y, d.z, { ref: 14, roll: 0.45, send: 0.3, gain: SFX_GAIN }); if (c.gain < 0.02) return; D = c.dest; loud = c.gain; }
    else D = flat(0.3, SFX_GAIN);
    if (!pool.claim(now, now + 2.5, loud, () => glide(D.gain, 0, ac.currentTime, 0.04))) return;
    SFX[name](D, now3(), d);
    env.duck(0.2, 0.8);
  }

  // ------------------------------------------------------------------------------------------------ mission jingles
  const JINGLES = {
    start: [2.6, (D, t) => {       // a tabla pickup, then the flute climbs Sa Re Ga Pa
      dha(D, t, 0.7); na(D, t + 0.13, 0.45); na(D, t + 0.26, 0.55); dha(D, t + 0.42, 0.9);
      bell(env, D, t + 0.42, sa(0, 1), 0.2, 0.55); sitar(env, D, t + 0.42, sa(0, 0), 1.2, 0.09);
      let u = t + 0.46; for (const [s, dur] of [[0, 0.17], [2, 0.17], [4, 0.2], [7, 0.95]]) { bansuri(env, D, u, sa(s, 1), dur, 0.11, { atk: 0.04, rel: dur > 0.5 ? 0.45 : 0.08 }); u += dur + 0.04; }
    }],
    step: [1, (D, t) => { na(D, t, 0.55); santoor(D, t + 0.1, sa(4, 2), 0.18); santoor(D, t + 0.26, sa(7, 2), 0.2); }],
    complete: [4.4, (D, t) => {    // a tihai (the same figure three times) under a sitar run, landing on the bell and the upper Sa
      const g = 0.105; for (let r = 0; r < 3; r++) { const u = t + r * g * 4; na(D, u, 0.45); na(D, u + g, 0.4); dha(D, u + 2 * g, r === 2 ? 1 : 0.7); }
      const sam = t + 10 * g;
      [0, 2, 4, 6, 7, 9, 11].forEach((s, i) => sitar(env, D, t + i * 0.14, sa(s, 1), 0.2, 0.09, { len: 0.6 }));
      bell(env, D, sam, sa(0, 1), 0.34, 0.8); sitar(env, D, sam, sa(0, 1), 2, 0.14, { meend: 1 });
      bansuri(env, D, sam + 0.05, sa(7, 1), 0.3, 0.1, { atk: 0.04, rel: 0.08 }); bansuri(env, D, sam + 0.4, sa(0, 2), 1.7, 0.12, { atk: 0.08, rel: 0.7 });
      [4, 7, 12, 16, 19].forEach((s, i) => chime(env, D, sam + 0.12 + i * 0.11, sa(s, 2), 0.1, 1));
    }],
    fail: [2, (D, t) => SFX.fail(D, t)],
    clue: [1.3, (D, t) => {        // a thoughtful santoor turn: Ma (sharp) Pa Ni, and a tiny bell
      [[6, 0], [7, 0.13], [11, 0.3]].forEach(([s, dt]) => santoor(D, t + dt, sa(s, 2), 0.19));
      chime(env, D, t + 0.48, sa(6, 3), 0.11, 1.2); ring(env, D, t + 0.48, sa(0, 4), [[1, 0.06, 0.8], [2.32, 0.03, 0.4]], 1);
    }],
    item: [0.6, (D, t) => { marimba(env, D, t, sa(4, 2), 0.2, { metal: true }); marimba(env, D, t + 0.11, sa(7, 2), 0.2, { metal: true }); chime(env, D, t + 0.22, sa(0, 3), 0.09, 0.7); }],
  };
  let jingleEnd = 0;
  function jingle(id) {   // one after the other, never on top of each other (a mission finishing as the next starts)
    const J = JINGLES[id]; if (!J) return;
    const now = ac.currentTime, at = Math.max(now + 0.02, jingleEnd); if (at - now > 6) return;
    jingleEnd = at + J[0];
    const go = () => { J[1](flat(0.35, JINGLE_GAIN), Math.max(at, ac.currentTime + 0.01)); env.duck(id === "item" ? 0.25 : 0.55, J[0] * 0.8); };
    if (at - now < 0.1) go(); else later.push({ t: at - 0.05, fn: go });
  }

  // ------------------------------------------------------------------------------------------------ mood beds
  const moodOut = G(ac, MOOD_GAIN); moodOut.connect(buses.music);        // on the music bus: ducks and pause-muffles with the music
  const moodSend = G(ac, MOOD_GAIN * 0.5); moodSend.connect(buses.musicWet || env.rev);
  const beds = [];   // the live one plus any still fading out
  let bed = null;
  function bedStart(id, now) {
    const M = MOODS[id], g = G(ac, 0), lp = F(ac, "lowpass", M.lp, 0.8), nodes = [];
    g.connect(moodOut); g.connect(moodSend); lp.connect(g);
    for (const [semi, oct, type, lvl] of M.drones) {
      const a = G(ac, lvl * DRONE), swellO = O(ac, "sine", rr(0.06, 0.16)), sg = G(ac, lvl * DRONE * 0.4);
      swellO.connect(sg); sg.connect(a.gain); a.connect(lp); nodes.push(swellO);
      for (const det of [-4, 4]) { const o = O(ac, type, sa(semi, oct)); o.detune.value = det + rr(-1, 1); o.connect(a); nodes.push(o); }
    }
    if (M.air) {   // a thin wind that wanders
      const src = loopSrc(ac, noise.pink), bp = F(ac, "bandpass", 900, 5), a = G(ac, M.air), l = O(ac, "sine", 0.09), lg = G(ac, 420);
      src.connect(bp); bp.connect(a); a.connect(g); l.connect(lg); lg.connect(bp.frequency); nodes.push(l, src);
    }
    for (const n of nodes) if (n.frequency) n.start(now);
    glide(g.gain, M.level, now + 0.01, 1.3);
    bed = { id, M, g, nodes, nextNote: now + 1.5, nextBeat: now + 1, beat: 0, gone: 0 };
    beds.push(bed);
  }
  function bedFade(now) { if (!bed) return; glide(bed.g.gain, 0, now, 0.9); bed.gone = now + 6; bed = null; }
  function bedDrop(b) { for (const n of b.nodes) { try { n.stop(); } catch (e) { /* ok */ } } try { b.g.disconnect(); } catch (e) { /* ok */ } }
  function moodPump(now) {
    const id = want();
    if ((bed ? bed.id : null) !== (MOODS[id] ? id : null)) { bedFade(now); if (MOODS[id]) bedStart(id, now); env.musicTrim = bed ? bed.M.music : 1; }
    for (let i = beds.length - 1; i >= 0; i--) if (beds[i].gone && now > beds[i].gone) { bedDrop(beds[i]); beds.splice(i, 1); }
    if (!bed) return;
    const M = bed.M;
    if (now >= bed.nextNote) {
      const t = now + 0.05, semi = pick(M.notes);
      if (M.inst === "flute") bansuri(env, bed.g, t, sa(semi, 1), rr(1.4, 2.6), 0.22, { pan: rr(-0.4, 0.4), atk: 0.3, rel: 0.8 });
      else if (M.inst === "sitar") sitar(env, bed.g, t, sa(semi, 0), 1.2, 0.3, { pan: rr(-0.3, 0.3), meend: 1, bright: 0.6 });
      else { santoor(bed.g, t, sa(semi, 2), 0.35); if (Math.random() < 0.5) santoor(bed.g, t + rr(0.18, 0.4), sa(pick(M.notes), 2), 0.22); }
      bed.nextNote = now + rr(M.every[0], M.every[1]);
    }
    if (M.pulse && now + 0.2 >= bed.nextBeat) {
      const t = Math.max(now + 0.02, bed.nextBeat), k = bed.beat++ % 8;
      if (bed.id === "danger") { ge(bed.g, t, k % 2 ? 0.6 : 1.1); if (k === 7) { na(bed.g, t + M.pulse * 0.5, 0.5); na(bed.g, t + M.pulse * 0.75, 0.7); } }
      else { if (k === 0 || k === 5) dha(bed.g, t, 0.55); else if (k !== 3) na(bed.g, t, k === 4 ? 0.5 : 0.3); }   // a light eight-beat groove
      bed.nextBeat = t + M.pulse;
    }
  }

  const layer = {
    step, jump, land, splash, hopIn, stepOut, summon, wave, ui, line, stopVoice, sfx: storySfx, jingle,
    honked() { lastHonk = ac.currentTime; },
    get speaking() { return !!speech && ac.currentTime < speech.end; },
    pump(now) {
      for (let i = later.length - 1; i >= 0; i--) if (now >= later[i].t) { const f = later[i].fn; later.splice(i, 1); f(); }
      if (speech && now > speech.end + 0.2) speech = null;
      moodPump(now);
    },
    dispose() { later.length = 0; stopVoice(); beds.forEach(bedDrop); beds.length = 0; bed = null; env.musicTrim = 1; try { moodOut.disconnect(); moodSend.disconnect(); } catch (e) { /* ok */ } },
  };
  return layer;
}

// ---------------------------------------------------------------------------------------------------------------- public factory
export function createStoryAudio(ctx) {
  let core = null, layer = null, mood = null, moodUntil = 0, mode = (ctx.player && ctx.player.state && ctx.player.state.mode) || "foot";
  let lineAt = 0, promptId = null, promptSeen = -1e9, warned = false;
  const clockMs = () => performance.now();
  const fail = (e) => { if (!warned) { warned = true; console.warn("audio: story layer", e); } };
  const want = () => (mood && (!moodUntil || clockMs() < moodUntil) ? mood : null);
  const drop = () => { if (!layer) return; if (core && core.addons) core.addons.delete(layer); try { layer.dispose(); } catch (e) { fail(e); } layer = null; core = null; };
  // the layer on the live audio graph, or null while audio is locked, muted or suspended
  function live() {
    const c = ctx.audio && ctx.audio.graph ? ctx.audio.graph() : null;
    if (!c) return null;
    if (c !== core) { drop(); try { layer = makeStoryLayer(c, want); } catch (e) { fail(e); return null; } core = c; c.addons.add(layer); }
    return layer;
  }
  const offs = [];
  const on = (name, fn) => offs.push(ctx.events.on(name, (d) => { try { fn(d || {}); } catch (e) { fail(e); } }));
  const play = (name, fn) => on(name, (d) => { const L = live(); if (L) fn(L, d); });

  play("player:step", (L, d) => L.step(d));
  play("player:jump", (L) => L.jump());
  play("player:land", (L, d) => L.land(d));
  play("player:splash", (L, d) => L.splash(d));
  play("player:summon", (L) => L.summon());
  play("player:wave", (L) => L.wave());
  on("player:mode", (d) => {   // the mode is tracked even while silent; only a real change makes a sound
    if (!d.mode || d.mode === mode) return; mode = d.mode;
    const L = live(); if (L) (mode === "drive" ? L.hopIn() : L.stepOut());
  });
  play("vehicle:honk", (L) => L.honked());

  play("dialogue:open", (L) => L.ui("open"));
  play("dialogue:line", (L, d) => { lineAt = clockMs(); L.line(d); });
  play("dialogue:picked", (L) => { L.stopVoice(); L.ui("choice"); });
  play("dialogue:close", (L) => { L.stopVoice(); L.ui("close"); });
  play("dialogue:skip", (L) => L.stopVoice());
  // the dialogue box hears these first (it subscribed earlier) and may already have started the next line: leave that one alone
  play("input:advance", (L) => { if (clockMs() - lineAt > 40) { L.stopVoice(); L.ui("advance"); } });
  play("input:nav", (L) => { if ((ctx.dialogue && ctx.dialogue.active) || (ctx.questUI && ctx.questUI.open)) L.ui("nav"); });
  play("input:journal", (L) => L.ui("journal"));
  play("input:interact", (L) => { if (clockMs() - promptSeen < 250) L.ui("use"); });   // the prompt may already be gone: it was up a moment ago

  play("story:sfx", (L, d) => L.sfx(d));
  play("story:mission", (L, d) => L.jingle(d.state));
  play("story:clue", (L) => L.jingle("clue"));
  play("story:item", (L) => L.jingle("item"));
  on("story:cue", (d) => {
    mood = MOODS[d.mood] ? d.mood : null; moodUntil = mood && MOODS[mood].life ? clockMs() + MOODS[mood].life * 1000 : 0;
    live();
  });
  on("progress:reset", () => { mood = null; });

  return {
    update() {
      const L = live();
      const p = ctx.prompts && ctx.prompts.current, id = p ? p.id : null;
      if (id != null) promptSeen = clockMs();
      if (id !== promptId) { promptId = id; if (id != null && L) L.ui("prompt"); }
      if (L && L.speaking && ctx.dialogue && !ctx.dialogue.active && clockMs() - lineAt > 100) L.stopVoice();
    },
    dispose() { offs.forEach((f) => { try { f(); } catch (e) { /* ok */ } }); offs.length = 0; drop(); },
  };
}

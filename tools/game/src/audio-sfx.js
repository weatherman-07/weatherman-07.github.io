// One-shot sound effects (owner: audio agent): temple bells + gongs, thunder, impacts by material, pot smashes, the horn,
// the collect-streak marimba, zone chimes, lamp, boost pad. Positional sounds go through chain() (distance gain, air
// low-pass, pan from the camera, reverb send). Voices are rate-limited / stolen via voicePool so a pile of crates can't
// swamp the mix. Handlers take the raw event payload and never throw (audio.js wraps them as well).
import { clamp, sstep, rr, hash, fin, glide, G, F, O, pan, perc, loopAt, thump, tick, ring, chain, spatial, voicePool } from "./audio-util.js";
import { bell, gong, chime, marimba, shruti, sa } from "./audio-inst.js";

const BELL_GAIN = 0.5, THUNDER_GAIN = 0.5, IMPACT_GAIN = 0.72, HORN_GAIN = 1.8, UI_GAIN = 1;
const MAT_GAIN = { wood: 1, clay: 0.85, brass: 0.55, cup: 0.8, stone: 1, coconut: 1, coin: 1, soft: 1, tin: 0.95 };   // trims so every material peaks about alike
const BELL_PITCH = [sa(0, 1), sa(7, 1), sa(0, 2), sa(5, 1), sa(7, 2)];    // Sa, Pa, Sa', Ma, Pa'  of the tanpura's D
const SCALE = [0, 2, 4, 7, 9];                                             // collect streak: Mohanam pentatonic
const LADDER = [0, 1, 4, 5, 7, 8, 11, 12, 13, 16, 17, 19, 20, 23];        // zone discoveries climb raga Bhairav, one note each
const MAT = {   // impact.kind is what was hit (the physics tag); impact.other is what hit it (the vehicle, "world" or another prop)
  world: "stone", dirt: "stone", stone: "stone", brick: "stone", hump: "stone", shrine: "stone", pillar: "stone", rock: "stone", statue: "stone", wall: "stone", step: "stone",
  prop: "wood", crate: "wood", wood: "wood", ramp: "wood", plank: "wood", log: "wood", bench: "wood", cart: "wood", bamboo: "wood", barrel: "wood", tree: "wood",
  pot: "clay", matka: "clay", shard: "clay", clay: "clay",
  brass: "brass", lota: "brass", lantern: "brass", pan: "brass",
  cup: "cup", glass: "cup", coconut: "coconut", ball: "coconut", coin: "coin", collectible: "coin",
  flag: "soft", balloon: "soft", garland: "soft", petal: "soft", bush: "soft", water: "soft",
  player: "soft", walker: "soft", cow: "soft", dog: "soft", goat: "soft", devotee: "soft", woman: "soft", aunty: "soft", uncle: "soft", sadhu: "soft", priest: "soft", kid: "soft", cyclist: "soft", chaiwala: "soft", customer: "soft",   // living things: their own life:bump / life:sound cover them
  vehicle: "tin", bell: null, gong: null,   // bells and gongs ring through their own `bell` event
};

export function createSfx(env) {
  const { ac, noise, buses } = env, sfx = buses.sfx, ctx = env.ctx;
  const bells = voicePool(4), hits = voicePool(12);
  const later = [];   // [{t, fn}] things that must happen at a future audio time (delayed thunder ducking)
  let lastHorn = -9, lastCollect = -9, streak = 0, lastAny = -9; const lastMat = {};
  const kill = (dest) => (now) => glide(dest.gain, 0, now, 0.03);
  // non-positional destination with a reverb send (UI chimes)
  const flat = (send = 0.3, gain = 1) => { const g = G(ac, gain); g.connect(sfx); if (send > 0 && env.rev) { const s = G(ac, send); g.connect(s); s.connect(env.rev); } return g; };

  // ---------------------------------------------------------------------------------------------- bells
  function ringBell(d) {
    const now = ac.currentTime, t = now + 0.004, id = String(d.id == null ? "bell" : d.id), str = clamp(d.strength == null ? 0.7 : d.strength, 0.1, 1.5);
    const c = chain(env, sfx, d.x, d.y, d.z, { ref: 7, roll: 0.5, send: 0.45 }); if (c.gain < 0.015) return;
    if (!bells.claim(now, now + 8, str * c.gain, kill(c.dest))) return;                      // at most 4 bells ring at once; the weakest is stolen
    const shrine = d.kind === "shrine" || fin(d.pitch), f0 = (shrine ? sa(0, 1) * (fin(d.pitch) ? d.pitch : 1.5) : BELL_PITCH[hash(id) % BELL_PITCH.length]) * (1 + rr(-0.003, 0.003));   // shrine bells carry their own note (a multiple of Sa')
    const a = BELL_GAIN * (0.45 + 0.55 * Math.min(1, str)) * (0.6 + 0.4 * Math.min(1.2, str));
    if (d.kind === "gong" || /gong/i.test(id)) gong(env, c.dest, t, f0 * 0.5, a * 0.9); else bell(env, c.dest, t, f0, a, shrine ? 0.55 : 0.75 + 0.35 * str);
    env.duck(0.25 * Math.min(1, str) * c.gain, 0.5);
  }

  // ---------------------------------------------------------------------------------------------- thunder
  function thunder(d, gate = 1) {   // gate (0..1): how meaningfully the clock's lightning is above 0 (the event still sets the timing)
    const now = ac.currentTime, dist = clamp(fin(d.distance) ? d.distance : 600, 40, 4000), inten = clamp(d.intensity == null ? 0.7 : d.intensity, 0.1, 1.2);
    const real = dist / 343, t = now + Math.min(5.5, real < 1.2 ? real : 1.2 + (real - 1.2) * 0.62) + 0.05;    // sound lags light, compressed so it never takes more than ~6 s
    const near = 1 - sstep(80, 1600, dist), loud = THUNDER_GAIN * (0.3 + 0.7 * near) * (0.55 + 0.45 * Math.min(1, inten)) * (env.calm ? 0.7 : 1) * clamp(gate, 0, 1), far = 1 - near, D = 3 + 5.5 * far;
    // rolling envelope: a sharp first peak then a few overlapping swells that die away
    const N = 256, curve = new Float32Array(N), bumps = [{ c: 0.35 * far, a: 1, att: 0.05 + 0.5 * far, dec: 0.9 + 1.4 * far }];
    for (let k = 1, nb = 3 + ((Math.random() * 4) | 0); k < nb; k++) bumps.push({ c: rr(0.4, D * 0.7), a: rr(0.25, 0.8) * Math.exp(-k * 0.3), att: rr(0.12, 0.5), dec: rr(0.7, 1.9) });
    let pk = 0;
    for (let i = 0; i < N; i++) {
      const x = (i / (N - 1)) * D; let v = 0;
      for (const b of bumps) { const u = x - b.c; v += b.a * (u < 0 ? Math.exp(-(u * u) / (b.att * b.att)) : Math.exp(-u / b.dec)); }
      v *= Math.exp(-x / (0.55 * D)) * Math.min(1, x / 0.03) * Math.min(1, (D - x) / (0.15 * D)); curve[i] = v; if (v > pk) pk = v;
    }
    for (let i = 0; i < N; i++) curve[i] /= pk || 1;
    const sp = spatial(env.L, d.x, 0, d.z), p0 = fin(d.x) ? sp.pan : rr(-0.6, 0.6), p1 = clamp(p0 + rr(-0.6, 0.6), -0.9, 0.9);
    const bus = G(ac, 1), pn = pan(ac, p0); pn.connect(bus); bus.connect(sfx); if (env.rev) { const s = G(ac, 0.3); bus.connect(s); s.connect(env.rev); }
    if (pn.pan) { pn.pan.setValueAtTime(p0, t); pn.pan.linearRampToValueAtTime(p1, t + D); }
    // low rumble (brown noise, cut-off falling) + mid growl (pink) share the rolling envelope
    const rum = loopAt(ac, noise.brown, t, D + 0.2), lp = F(ac, "lowpass", 130 + 1100 * near, 0.8), pkf = F(ac, "peaking", 62, 1, 5), rg = G(ac, 0);
    lp.frequency.setValueAtTime(130 + 1100 * near, t); lp.frequency.exponentialRampToValueAtTime(75, t + D);
    rum.connect(lp); lp.connect(pkf); pkf.connect(rg); rg.connect(pn); rg.gain.setValueCurveAtTime(curve.map((v) => v * loud * 1.1), t, D);
    const gr = loopAt(ac, noise.pink, t + 0.1, D), gbp = F(ac, "bandpass", 520, 0.8), gg = G(ac, 0);
    gbp.frequency.setValueAtTime(520, t); gbp.frequency.exponentialRampToValueAtTime(160, t + D);
    gr.connect(gbp); gbp.connect(gg); gg.connect(pn); gg.gain.setValueCurveAtTime(curve.map((v) => v * loud * (0.35 + 0.55 * near)), t + 0.1, D - 0.1);
    thump(env, pn, t, 62, 36, 1.3, 0.3 * near * near * loud);                      // sub boom
    if (dist < 1700) {                                                               // the crack and its crackle
      const ca = 1.5 * Math.pow(near, 1.3) * loud * (env.calm ? 0.6 : 1);
      tick(env, pn, t, 4500, 0.7, 0.22, ca, "bandpass", noise.white);
      for (let k = 0, n = 2 + ((Math.random() * 3) | 0); k < n; k++) tick(env, pn, t + rr(0.05, 0.55), rr(900, 3200), 0.8, rr(0.03, 0.08), ca * rr(0.15, 0.45), "bandpass", noise.white);
    }
    later.push({ t, fn: () => env.duck(0.5 * (0.4 + 0.6 * near), D * 0.4) });
  }

  // ---------------------------------------------------------------------------------------------- impacts
  const matOf = (d) => {
    const k = String(d.kind || ""), o = String(d.other || ""), a = MAT[k], b = MAT[o];
    if (a === null || b === null) return null;                                              // bells ring via their own event
    const prim = a && a !== "tin" && k !== "world" ? a : b && b !== "tin" ? b : a || b || "stone";
    return { mat: prim, tin: a === "tin" || b === "tin" };
  };
  function hit(mat, c, t, str, pf) {
    const a = 0.12 + 0.88 * Math.pow(Math.min(1, str), 0.85), D = c.dest;
    switch (mat) {
      case "wood": thump(env, D, t, 240 * pf, 120 * pf, 0.1 + 0.08 * str, a * 0.6, "triangle"); tick(env, D, t, 800 * pf, 1.8, 0.05, a * 0.7); if (str > 0.5) tick(env, D, t + 0.012, 380, 2.2, 0.12, a * 0.3); break;
      case "clay": ring(env, D, t, 520 * pf, [[1, 0.5, 0.09], [1.8, 0.3, 0.06], [2.9, 0.18, 0.04]], a); tick(env, D, t, 2200, 0.9, 0.02, a * 0.4); break;
      case "brass": ring(env, D, t, 410 * pf * rr(0.9, 1.2), [[1, 0.5, 0.7], [2.32, 0.35, 0.5], [3.9, 0.22, 0.35], [5.7, 0.12, 0.2]], a); tick(env, D, t, 3000, 1, 0.03, a * 0.4); break;
      case "cup": ring(env, D, t, 2100 * pf * rr(0.85, 1.25), [[1, 0.45, 0.16], [2.76, 0.28, 0.09], [5.4, 0.14, 0.05]], a); break;
      case "coconut": thump(env, D, t, 420 * pf, 300 * pf, 0.07, a * 0.7, "triangle"); tick(env, D, t, 1200, 1.6, 0.025, a * 0.6); break;
      case "coin": ring(env, D, t, 2600 * pf * rr(0.9, 1.1), [[1, 0.4, 0.35], [2.4, 0.22, 0.2], [5.1, 0.1, 0.1]], a * 0.7); break;
      case "soft": tick(env, D, t, 300, 0.7, 0.1, a * 0.5, "lowpass"); break;
      default: thump(env, D, t, 190 * pf, 85, 0.12 + 0.08 * str, a * 0.6); tick(env, D, t, 650, 0.8, 0.08, a * 0.7); tick(env, D, t, 2500, 0.7, 0.018, a * 0.5, "highpass");   // stone / earth: a dull knock with a crack (small speakers need the mids)
    }
  }
  function impact(d) {
    const now = ac.currentTime, m = matOf(d); if (!m) return;
    const str = clamp(d.strength == null ? 0.4 : d.strength, 0, 3); if (str < 0.04) return;                  // strength = contact dv / 8, up to 3 for a proper crash
    if (now - lastAny < 0.012 || now - (lastMat[m.mat] || -9) < 0.03) return;
    lastAny = lastMat[m.mat] = now;
    const t = now + 0.003, c = chain(env, sfx, d.x, d.y, d.z, { ref: 7, send: 0.1, gain: IMPACT_GAIN * (MAT_GAIN[m.mat] || 1) }); if (c.gain < 0.01) return;
    if (!hits.claim(now, now + 0.9, str * c.gain, kill(c.dest))) { c.dest.gain.value = 0; return; }
    const pf = 1 + rr(-0.06, 0.06);
    if (str < 0.4 && m.tin && m.mat === "stone") {   // the car brushing along a wall or kerb (dv under ~3 m/s): a short resonant skritch with a flutter
      const dur = rr(0.2, 0.4), nz = tick(env, c.dest, t, rr(700, 1100), 3, dur, 1.6 + 2 * str, "bandpass");
      const fl = O(ac, "sine", 55), fg = G(ac, 0.05); fl.connect(fg); fg.connect(c.dest.gain); fl.start(t); fl.stop(nz + 0.05);
      return;
    }
    hit(m.mat, c, t, str, pf);
    if (str > 1) { const x = Math.min(1.5, str - 1); thump(env, c.dest, t, 170, 80, 0.16, 0.18 * x); tick(env, c.dest, t, 800, 0.8, 0.12, 0.3 * x, "lowpass"); }   // a proper crash: extra body
    if (m.tin && m.mat !== "tin") { tick(env, c.dest, t, 1350, 3, 0.08, 0.1 * Math.min(1, str), "bandpass"); thump(env, c.dest, t, 110, 70, 0.1, 0.15 * Math.min(1, str)); }
    else if (m.mat === "tin") { thump(env, c.dest, t, 150, 80, 0.12, 0.2 * Math.min(1, str)); tick(env, c.dest, t, 1350, 3, 0.1, 0.28 * Math.min(1, str)); ring(env, c.dest, t, 780, [[1, 0.1, 0.25], [1.58, 0.07, 0.18], [2.3, 0.05, 0.12]], 1); }
    if (str > 0.7) env.duck(0.15 * Math.min(1.4, str), 0.15 + 0.1 * Math.min(2, str));
  }
  function smash(d) {
    const now = ac.currentTime, t = now + 0.004, k = String(d.kind || ""), fam = MAT[k] || "stone";
    const c = chain(env, sfx, d.x, d.y, d.z, { ref: 8, send: 0.18, gain: 0.75 }); if (c.gain < 0.02) return;
    if (!hits.claim(now, now + 0.9, 0.9 * c.gain, kill(c.dest))) { c.dest.gain.value = 0; return; }
    const D = c.dest;
    if (fam === "clay" || fam === "cup" || fam === "brass") {   // ceramic: crack, crunch, then shards tinkling away
      tick(env, D, t, 3200, 0.8, 0.07, 0.5, "bandpass", noise.white); tick(env, D, t, 900, 0.9, 0.14, 0.45, "bandpass"); thump(env, D, t, 180, 80, 0.12, 0.3);
      for (let i = 0, n = 7 + ((Math.random() * 5) | 0); i < n; i++) ring(env, D, t + 0.02 + Math.pow(Math.random(), 1.6) * 0.34, rr(1800, 5500), [[1, 0.2, rr(0.03, 0.09)]], 1);
    } else if (fam === "wood") {                                 // crate: splintering crash and a few tumbling knocks
      tick(env, D, t, 1100, 0.7, 0.18, 0.45, "bandpass", noise.white);
      for (let i = 0; i < 4; i++) { const ti = t + i * rr(0.04, 0.12); thump(env, D, ti, 260 * rr(0.8, 1.2), 130, 0.09, 0.3 - i * 0.05, "triangle"); tick(env, D, ti, 800, 1.5, 0.04, 0.3 - i * 0.05); }
    } else {                                                     // stone / anything else: a crumbling crash
      tick(env, D, t, 700, 0.6, 0.35, 0.45, "lowpass", noise.white); thump(env, D, t, 120, 50, 0.25, 0.4);
      for (let i = 0; i < 5; i++) tick(env, D, t + rr(0.03, 0.4), rr(500, 2200), 1, 0.04, 0.2, "bandpass");
    }
    env.duck(0.2, 0.25);
  }

  // ---------------------------------------------------------------------------------------------- horn: a rubber bulb "pee-peep"
  function horn(d) {
    const now = ac.currentTime, t = now + 0.004; if (now - lastHorn < 0.09) return; lastHorn = now;
    // the payload carries the car's position: the player's own horn sits right under the camera (kept centred and unattenuated), a far one is positional
    let out = null; const far = d && fin(d.x) && fin(d.z) ? spatial(env.L, d.x, d.y, d.z, 14, 0.7).dist > 16 : false;
    if (far) { const c = chain(env, sfx, d.x, d.y, d.z, { ref: 14, roll: 0.7, send: 0.08, gain: HORN_GAIN }); if (c.gain < 0.01) return; out = c.dest; } else out = flat(0.08, HORN_GAIN);
    const bp = F(ac, "bandpass", 1250, 1), lp = F(ac, "lowpass", 3400, 0.7), pf = 1 + rr(-0.012, 0.012);
    bp.connect(lp); lp.connect(out);
    const peep = (t0, f, dur, a) => {
      for (const [type, mul] of [["sawtooth", 1], ["square", 1.26]]) {   // two reeds a major third apart
        const o = O(ac, type, f * mul), g = G(ac, 0);
        o.frequency.setValueAtTime(f * mul * 0.9, t0); o.frequency.exponentialRampToValueAtTime(f * mul, t0 + 0.04);        // the bulb's pitch scoop
        g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(a, t0 + 0.01); g.gain.setValueAtTime(a, t0 + dur - 0.02); g.gain.linearRampToValueAtTime(0, t0 + dur + 0.03);
        o.connect(g); g.connect(bp); o.start(t0); o.stop(t0 + dur + 0.08);
      }
    };
    peep(t, 466 * pf, 0.15, 0.1); peep(t + 0.2, 554 * pf, 0.19, 0.11);
    env.duck(0.2, 0.5);
  }

  // ---------------------------------------------------------------------------------------------- pickups and UI
  function collect(d) {
    const now = ac.currentTime, t = now + 0.003; streak = now - lastCollect < 1.5 ? streak + 1 : 0; lastCollect = now;
    const k = streak % 10, f = sa(SCALE[k % 5], 2 + (k >= 5 ? 1 : 0)), kind = String(d.kind || "");
    const c = chain(env, sfx, d.x, d.y, d.z, { ref: 9, send: 0.3 }); if (c.gain < 0.02) return;
    marimba(env, c.dest, t, f, (kind === "marigold" ? 0.24 : 0.3) * UI_GAIN, { metal: /coin|gold|flag/.test(kind) });    // coins ring a little, marigolds are plain wood
    if (k % 5 === 4 || kind === "flag") chime(env, c.dest, t + 0.06, f * 2, 0.1 * UI_GAIN, 0.8);       // a little sparkle at the top of each run
    if (kind === "flag") [4, 7, 12].forEach((s, i) => chime(env, c.dest, t + 0.14 + i * 0.1, sa(s, 3), 0.12 * UI_GAIN, 0.9));   // a hidden flag found: a rising flourish
  }
  function zone(d) {
    const now = ac.currentTime, t = now + 0.01, out = flat(0.4, UI_GAIN);
    if (d.first) {   // a temple bell, a swelling shruti chord (Sa Pa Sa' Ga) and the k-th note of the raga climbing above it
      const n = Math.max(0, ((ctx.progress && ctx.progress.count) || 1) - 1);
      bell(env, out, t, sa(0, 1), 0.5, 1.1);
      shruti(env, out, t + 0.05, [sa(0, 0), sa(7, 0), sa(0, 1), sa(4, 1)], 0.1, 1.3, 1.4, 3.6);
      chime(env, out, t + 0.28, sa(LADDER[n % LADDER.length], 2), 0.16, 1.2);
      env.duck(0.5, 3);
    } else { chime(env, out, t, sa(7, 2), 0.2, 0.8); chime(env, out, t + 0.14, sa(0, 3), 0.16, 0.8); env.duck(0.15, 0.6); }   // a soft ping: "welcome back"
  }
  function lamp(d) {
    const now = ac.currentTime, t = now + 0.003, c = chain(env, sfx, d.x, d.y, d.z, { ref: 8, send: 0.2 }); if (c.gain < 0.02) return;
    tick(env, c.dest, t, 1900, 2, 0.015, 0.42);                                                 // the match "tick"
    tick(env, c.dest, t + 0.03, 700, 0.9, 0.5, 0.24, "bandpass", noise.white);                  // the flame's soft whoosh
    chime(env, c.dest, t + 0.06, sa(0, 3), 0.12, 0.6);
  }
  function pad(d) {
    const now = ac.currentTime, t = now + 0.003, c = chain(env, sfx, d.x, d.y, d.z, { ref: 9, send: 0.25 }); if (c.gain < 0.02) return;
    const L = d.launch ? 1.7 : 1, o = O(ac, "sawtooth", 280), bp = F(ac, "bandpass", 900, 3), g = G(ac, 0);               // the zip: a rising saw sweep (launchers: longer, with a kick)
    o.frequency.setValueAtTime(280, t); o.frequency.exponentialRampToValueAtTime(2600, t + 0.3 * L); bp.frequency.setValueAtTime(600, t); bp.frequency.exponentialRampToValueAtTime(3600, t + 0.3 * L);
    o.connect(bp); bp.connect(g); g.connect(c.dest); perc(g.gain, t, 0.3, 0.02, 0.32 * L); o.start(t); o.stop(t + 0.4 * L + 0.05);
    if (d.launch) thump(env, c.dest, t, 170, 70, 0.25, 0.12);
    tick(env, c.dest, t, 2500, 0.7, 0.3, 0.2, "highpass", noise.white);
    [0, 4, 7].forEach((s, i) => chime(env, c.dest, t + 0.1 + i * 0.08, sa(s, 3), 0.14, 0.6));
    env.duck(0.15, 0.3);
  }

  return {
    bell: ringBell, thunder, impact, smash, horn, collect, zone, lamp, pad,
    update(now) { for (let i = later.length - 1; i >= 0; i--) if (now >= later[i].t) { const f = later[i].fn; later.splice(i, 1); f(); } },
    dispose() { later.length = 0; },
  };
}

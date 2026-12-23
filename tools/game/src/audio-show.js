// Ramlila show audio (owner: audio agent). Reacts to the show agent's events: show:start, show:arrow {x,y,z}, show:ignite {x,y,z},
// show:burst {x,y,z,color,size}, show:collapse {x,y,z}, show:end, plus the optional show:draw / show:launch (any payload field may be
// missing: positions fall back to ctx.world.arena, then to the first position seen). Everything is quiet, positional (distance gain, air
// low-pass and pan from the camera) and rate-limited, and nothing here is louder than the existing thunder / bell peaks:
//   conch (shankh): two blasts at the start, one long falling note at the end.
//   dhol + nagada: a rhythm that builds with the sequence (sparse heartbeat -> syncopated -> full, tempo rising), accents on bursts, a roll
//     into silence at the collapse.
//   bow + arrow: the string's twang and a whistling arrow that follows the flight with a doppler-ish pitch fall.
//   fire: a roaring loop (low rumble + body + crackle) at the effigy while it burns, a gas "whumph" at the ignition, a huge collapse thump
//     with debris, then embers that die away over ~20 s.
//   fireworks: a rising whistle, the boom delayed by distance (at most ~4 s), a stereo-spread crackle tail and pops, under a voice budget.
//   crowd: a far, soft formant murmur that swells into cheers (shouts, whistles, claps) at the key moments and at the end.
// Beds (fire, crowd) are created on demand and torn down when they have faded, so a show that is not running costs nothing.
import { clamp, rr, hash, fin, glide, setPan, G, F, O, pan, loopSrc, loopAt, thump, tick, ring, spatial, voicePool } from "./audio-util.js";
import { voice } from "./audio-voice.js";
import { sa } from "./audio-inst.js";

const CONCH_GAIN = 0.13, DRUM_GAIN = 0.3, BOW_GAIN = 0.3, ARROW_GAIN = 0.14, FIRE_GAIN = 0.22, IGNITE_GAIN = 0.33, COLLAPSE_GAIN = 0.24, BOOM_GAIN = 0.36, CROWD_GAIN = 0.3;   // trimmed with the offline harness: standing at the arena centre or right beside the effigy the collapse peaks about -6 dBFS and everything else stays below about -8 (the loudest existing one-shot, near thunder, is -5)
const WHISTLE_K = 0.5, WHISTLE_AMP = 0.4;   // rocket whistle: measured -45 dBFS at 30-60 m with amp 0.07 (inaudible, 30 dB under the boom); at 0.4 it is about -29 dBFS: faint but there
const boomDelay = (d) => { const s = d / 343; return Math.min(4, s < 2 ? s : 2 + (s - 2) * 0.5); };   // sound lags light, compressed so the sky show never lags more than ~4 s
const pos = (d) => (d && fin(d.x) && fin(d.z) ? { x: d.x, y: fin(d.y) ? d.y : 0, z: d.z } : null);
const sizeOf = (d) => { const s = fin(d.size) ? d.size : 1; return clamp(s > 4 ? s / 22 : s, 0.3, 1.5); };   // a unit-less size, or a burst radius in metres
// dhol (bass + treble) and nagada (kettle) steps on a 16-step bar, four intensity levels
const PAT = [
  ["x.......x.......", "............x...", "................"],
  ["x.....x.x.....x.", "....x.......x...", "................"],
  ["x..x..x.x..x..x.", "..x.x..x..x.x..x", "x.......x......."],
  ["x..x.xx.x..x.xx.", "x.x.x.xxx.x.x.xx", "x...x...x...x..."],
];

export function createShowAudio(env) {
  const { ac, noise, buses, Q } = env, ctx = env.ctx, sfx = buses.sfx, Lp = env.L;
  const counts = { starts: 0, conch: 0, drums: 0, twang: 0, arrow: 0, ignite: 0, collapse: 0, bursts: 0, dropped: 0, whistles: 0, shouts: 0, ends: 0 };
  const T = { active: false, t0: 0, lastEvt: -999, anchor: null, eff: null, launchSeen: false, endAt: 0, duckAt: 0 };
  const M = () => env.mute || {};   // debug switches (tests solo one part at a time): conch, drums, bow, fire, fireworks, crowd
  const mod = (nodes, hz, depth, param) => { const o = O(ac, "sine", hz), g = G(ac, depth); o.connect(g); g.connect(param); o.start(); nodes.push(o); };
  const stopAll = (nodes) => { for (const n of nodes) { try { n.stop(); } catch (e) { /* ok */ } } };

  // a persistent positional bus: gain / low-pass / pan follow a world position (set() is called every update)
  function posBus(dest, send) {
    const g = G(ac, 0), lp = F(ac, "lowpass", 9000, 0.5), pn = pan(ac, 0); g.connect(lp); lp.connect(pn); pn.connect(dest);
    let s = null; if (send > 0 && env.rev) { s = G(ac, send); lp.connect(s); s.connect(env.rev); }
    return {
      in: g,
      set(now, p, ref, roll, scale, tc = 0.15) {
        if (!p) { glide(g.gain, 0, now, tc); return null; }
        const sp = spatial(Lp, p.x, p.y, p.z, ref, roll);
        glide(g.gain, sp.gain * scale, now, tc); glide(lp.frequency, clamp(sp.cut, 500, 12000), now, 0.3); setPan(pn, sp.pan, now, 0.2);
        return sp;
      },
      dispose() { try { g.disconnect(); lp.disconnect(); pn.disconnect(); if (s) s.disconnect(); } catch (e) { /* ok */ } },
    };
  }
  const drumBus = posBus(sfx, 0.2), crowdBus = posBus(buses.amb, 0.25), fireBus = posBus(buses.amb, 0.1), arrowBus = posBus(sfx, 0.12);

  // where things are: the arena (world.arena), else the first position any show event gave, else a point in front of the camera
  function arena() {
    const A = ctx.world && ctx.world.arena;
    if (A && fin(A.x) && fin(A.z)) return { x: A.x, y: (fin(A.plinthTop) ? A.plinthTop : 0) + 2, z: A.z, r: fin(A.radius) ? A.radius : 60 };
    if (T.anchor) return { x: T.anchor.x, y: T.anchor.y, z: T.anchor.z, r: 60 };
    return { x: Lp.x + 55 * Lp.rx, y: Lp.y, z: Lp.z + 55 * Lp.rz, r: 60 };
  }
  // a one-shot positional chain whose gain does not move afterwards (distance gain -> air low-pass -> pan -> sfx, reverb send wetter when far)
  function spot(p, ref, roll, gain, send) {
    const sp = spatial(Lp, p.x, p.y, p.z, ref, roll), g = G(ac, sp.gain * gain); let tail = g;
    if (sp.cut < 17500) { const lp = F(ac, "lowpass", sp.cut, 0.5); tail.connect(lp); tail = lp; }
    const pn = pan(ac, sp.pan); tail.connect(pn); pn.connect(sfx);
    if (send > 0 && env.rev) { const s = G(ac, send * (0.55 + 0.45 * (1 - sp.gain))); pn.connect(s); s.connect(env.rev); }
    return { dest: g, gain: sp.gain * gain, dist: sp.dist, pan: sp.pan };
  }

  // ------------------------------------------------------------------------------------------------ conch (shankh)
  // two detuned saws and a sub-octave square through an opening low-pass and a nasal shell resonance, lip-buzz noise, a slow swell and vibrato
  function conch(D, t, f0, dur, amp, o = {}) {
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
  function conchAt(now, blasts) {
    if (M().conch) return; const A = arena(), c = spot(A, 45, 0.3, CONCH_GAIN, 0.35); if (c.gain < 0.01) return;
    for (const b of blasts) conch(c.dest, now + b[0], b[1], b[2], b[3], b[4]);
    counts.conch++;
  }

  // ------------------------------------------------------------------------------------------------ dhol + nagada
  const drumIn = G(ac, DRUM_GAIN); drumIn.connect(drumBus.in);
  const hitBass = (t, v) => { thump(env, drumIn, t, 138, 64, 0.34, 0.5 * v); thump(env, drumIn, t, 215, 125, 0.1, 0.3 * v, "triangle"); tick(env, drumIn, t, 900, 1, 0.045, 0.34 * v); ring(env, drumIn, t, 330, [[1, 0.2, 0.12], [1.5, 0.1, 0.08]], v); };   // dagga: the heavy stick on the bass head
  const hitTak = (t, v) => { tick(env, drumIn, t, 3300, 1.3, 0.024, 0.5 * v); ring(env, drumIn, t, 540, [[1, 0.3, 0.075], [2.3, 0.12, 0.04]], v); };                                              // tabli: the thin cane on the treble head
  const hitNag = (t, v) => { thump(env, drumIn, t, 176, 100, 0.46, 0.55 * v); ring(env, drumIn, t, 262, [[1, 0.2, 0.22]], v); tick(env, drumIn, t, 1900, 1, 0.016, 0.26 * v); };                     // nagada: a kettle drum
  const HIT = { bass: hitBass, tak: hitTak, nag: hitNag };
  const drum = { on: false, t: 0, step: 0, bar: 0, I: 0, tg: 0, q: [], last: 0 };
  function drumRoll(t0, dur, kind, v0, v1) {   // a roll that quickens: strokes every 85 ms down to ~45 ms
    for (let t = 0; t < dur; t += 0.085 - 0.04 * (t / dur)) drum.q.push({ t: t0 + t, kind, v: v0 + (v1 - v0) * (t / dur) });
    drum.q.sort((a, b) => a.t - b.t);
  }
  function drumPump(now) {
    const dt = Math.min(0.2, now - drum.last); drum.last = now;
    if (!drum.on && !drum.q.length) return;
    if (M().drums) { drum.q.length = 0; if (drum.t < now) drum.t = now + 0.05; return; }
    if (ctx.paused) { if (drum.t < now) drum.t = now + 0.05; return; }          // the show is frozen while the game is paused: so are its drums
    drum.I += (drum.tg - drum.I) * (1 - Math.exp(-dt / 1.6));
    while (drum.q.length && drum.q[0].t < now + 0.3) { const s = drum.q.shift(); HIT[s.kind](Math.max(s.t, now + 0.01), s.v); counts.drums++; }
    if (!drum.on) return;
    if (drum.t < now - 0.08) drum.t = now + 0.03;                                // a stall: resync instead of firing a burst of late hits
    while (drum.t < now + 0.3) {
      const lvl = Math.min(3, Math.floor(drum.I * 3.999)), P = PAT[lvl], st = drum.step, acc = st === 0 ? 1 : st % 4 === 0 ? 0.85 : 0.68, t = drum.t + rr(-0.004, 0.004), v = (0.4 + 0.6 * drum.I) * acc * rr(0.88, 1.1);
      if (P[0][st] === "x") { hitBass(t, v); counts.drums++; }
      if (P[1][st] === "x") { hitTak(t, v * 0.8); counts.drums++; }
      if (P[2][st] === "x") { hitNag(t, v * 0.9); counts.drums++; }
      if (lvl >= 2 && drum.bar % 4 === 3 && st >= 12 && P[1][st] !== "x") { hitTak(t, v * 0.6); counts.drums++; }   // the fill at the end of every fourth bar
      const bpm = 88 + 42 * drum.I; drum.t += (60 / bpm / 4) * (st % 2 ? 1.06 : 0.94);
      if (++drum.step === 16) { drum.step = 0; drum.bar++; }
    }
  }

  // ------------------------------------------------------------------------------------------------ bow and arrow
  function twang(p, now) {   // the big bow's string let go: a falling fundamental with stretched overtones, the slap on the limb, a fast wobble
    if (M().bow) return; const c = spot(p, 14, 0.6, BOW_GAIN, 0.18); if (c.gain < 0.012) return;
    const D = c.dest, t = now + 0.01, f = 118 * rr(0.97, 1.03);
    thump(env, D, t, f * 1.5, f, 0.8, 0.5);
    ring(env, D, t, f * 1.9, [[1, 0.35, 0.55], [2.01, 0.22, 0.4], [3.02, 0.14, 0.3], [4.06, 0.08, 0.2]], 1);
    tick(env, D, t, 1500, 1.2, 0.018, 0.5); tick(env, D, t, 450, 1, 0.09, 0.35, "lowpass");
    const o = O(ac, "sine", f * 3), g = G(ac, 0), l = O(ac, "sine", 26), lg = G(ac, 40);
    lg.gain.setValueAtTime(40, t); lg.gain.exponentialRampToValueAtTime(0.5, t + 0.5); l.connect(lg); lg.connect(o.detune);
    o.connect(g); g.connect(D); g.gain.setValueAtTime(1e-4, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.004); g.gain.exponentialRampToValueAtTime(1e-4, t + 0.6); o.start(t); o.stop(t + 0.65); l.start(t); l.stop(t + 0.65);
    counts.twang++;
  }
  function creak(p, now) {   // optional (show:draw): wood and leather under tension, a slow groan that rises
    if (M().bow) return; const c = spot(p, 12, 0.6, BOW_GAIN * 0.5, 0.1); if (c.gain < 0.012) return;
    const D = c.dest, t = now + 0.01, dur = 1.8, o = O(ac, "triangle", 85), bp = F(ac, "bandpass", 520, 3), g = G(ac, 0), l = O(ac, "sine", 11), lg = G(ac, 0.5), am = G(ac, 0.5);
    o.frequency.setValueAtTime(85, t); o.frequency.exponentialRampToValueAtTime(190, t + dur); l.connect(lg); lg.connect(am.gain); o.connect(bp); bp.connect(am); am.connect(g); g.connect(D);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(2.2, t + dur * 0.8); g.gain.linearRampToValueAtTime(0, t + dur);   // (the band-pass keeps only a few weak harmonics of the triangle: measured -48 dBFS at 0.5, so it needs the lift)
    o.start(t); o.stop(t + dur + 0.05); l.start(t); l.stop(t + dur + 0.05);
  }
  let flight = null;   // the arrow in the air: { t0, T, p0, p1, cur, nodes, env, os, bp, k, lastDist, lastT, lastEvt }
  function arrowStart(p0, now) {
    if (flight) arrowStop(now, 0.05); if (M().bow) return;
    const A = ctx.world && ctx.world.arena, rv = A && A.ravana, p1 = rv && fin(rv.x) && fin(rv.z) ? { x: rv.x, y: (fin(A.plinthTop) ? A.plinthTop : 0) + 20, z: rv.z } : null;
    const len = p1 ? Math.hypot(p1.x - p0.x, p1.y - p0.y, p1.z - p0.z) : 0, nodes = [], eg = G(ac, 0);
    const os = O(ac, "sine", 2300), os2 = O(ac, "sine", 4600), g2 = G(ac, 0.22), vib = O(ac, "sine", 13), vg = G(ac, 28);   // the whistle (a nock that sings) and its octave
    vib.connect(vg); vg.connect(os.detune); vg.connect(os2.detune); os.connect(eg); os2.connect(g2); g2.connect(eg);
    const air = loopSrc(ac, noise.pink), bp = F(ac, "bandpass", 950, 0.8), ag = G(ac, 0.7); air.connect(bp); bp.connect(ag); ag.connect(eg);                // the rush of air
    const fl = loopSrc(ac, noise.brown), fl2 = F(ac, "lowpass", 500, 0.7), fg = G(ac, 0.5); fl.connect(fl2); fl2.connect(fg); fg.connect(eg);              // a flaming arrow: a low roar
    eg.connect(arrowBus.in); for (const n of [os, os2, vib]) n.start(); nodes.push(os, os2, vib, air, fl);   // (the noise beds were started by loopSrc)
    eg.gain.setValueAtTime(0, now); eg.gain.linearRampToValueAtTime(1, now + 0.12);
    flight = { t0: now, T: p1 ? clamp(len / 46, 1.2, 3.4) : 1.6, p0, p1, cur: { ...p0 }, nodes, eg, os, os2, bp, k: 1, lastDist: null, lastT: now, lastEvt: now };
    counts.arrow++;
  }
  function arrowStop(now, fade = 0.25) {
    const f = flight; if (!f) return; flight = null; glide(f.eg.gain, 0, now, fade * 0.35);
    setTimeout(() => { stopAll(f.nodes); try { f.eg.disconnect(); } catch (e) { /* ok */ } }, (fade + 0.5) * 1000);
  }
  function arrowUpdate(now, dt) {
    const f = flight; if (!f) return;
    const u = clamp((now - f.t0) / f.T, 0, 1.2);
    if (now - f.lastEvt > 0.4 && f.p1) { const e = Math.min(1, u); f.cur.x = f.p0.x + (f.p1.x - f.p0.x) * e; f.cur.z = f.p0.z + (f.p1.z - f.p0.z) * e; f.cur.y = f.p0.y + (f.p1.y - f.p0.y) * e + 7 * Math.sin(Math.PI * e); }   // events stopped coming: follow the straight-line + arc estimate
    const sp = arrowBus.set(now, f.cur, 10, 0.55, ARROW_GAIN, 0.06), d = sp ? sp.dist : 0, vr = f.lastDist == null ? 0 : (d - f.lastDist) / Math.max(0.016, now - f.lastT);
    f.lastDist = d; f.lastT = now;
    const k = clamp(343 / (343 + 1.8 * vr), 0.6, 1.5); f.k += (k - f.k) * 0.5;   // doppler (exaggerated a little): rising as it comes, falling as it goes away
    const fw = 2300 * f.k * (1 - 0.15 * Math.min(1, u));   // the whistle and its octave fall together (the octave used to stay pinned at 4.6 kHz)
    glide(f.os.frequency, fw, now, 0.05); glide(f.os2.frequency, fw * 2, now, 0.05); glide(f.bp.frequency, 950 * f.k, now, 0.06);
    if (u >= 1 && now - f.lastEvt > 0.4) arrowStop(now, 0.25);
  }

  // ------------------------------------------------------------------------------------------------ fire
  let fire = null, fireLvl = 0, fireTg = 0, fireBoost = 0, fireEmber = false;
  function fireOn() {
    if (fire || M().fire) return;
    const out = G(ac, 0), nodes = [], L = (buf) => { const s = loopSrc(ac, buf); nodes.push(s); return s; };
    { const s = L(noise.brown), lp = F(ac, "lowpass", 240, 0.7), g = G(ac, 1); s.connect(lp); lp.connect(g); g.connect(out); mod(nodes, 0.37, 0.22, g.gain); mod(nodes, 0.93, 0.12, g.gain); }                        // the low roar
    { const s = L(noise.pink), bp = F(ac, "bandpass", 650, 0.6), lp = F(ac, "lowpass", 2000, 0.5), g = G(ac, 0.5); s.connect(bp); bp.connect(lp); lp.connect(g); g.connect(out); mod(nodes, 0.61, 0.2, g.gain); mod(nodes, 0.23, 160, bp.frequency); }   // the whoosh of the draught
    { const s = L(noise.dropC), hp = F(ac, "highpass", 800, 0.7), bp = F(ac, "bandpass", 2300, 0.7), g = G(ac, 0.42); s.connect(hp); hp.connect(bp); bp.connect(g); g.connect(out); }                                  // crackle
    if (Q > 0) { const s = L(noise.dropB), bp = F(ac, "bandpass", 1000, 1), g = G(ac, 0.5); s.connect(bp); bp.connect(g); g.connect(out); }                                                                            // louder pops
    { const s = L(noise.white), hp = F(ac, "highpass", 4500, 0.7), g = G(ac, 0.05); s.connect(hp); hp.connect(g); g.connect(out); }                                                                                    // sparkle
    out.connect(fireBus.in); fire = { out, nodes, pop: 0 }; fireLvl = 0;
  }
  function fireOff() { const f = fire; if (!f) return; fire = null; fireLvl = 0; fireTg = 0; stopAll(f.nodes); try { f.out.disconnect(); } catch (e) { /* ok */ } }
  function firePop(now) {   // a loud crack from somewhere in the blaze (positional, rate-limited by the pump)
    if (M().fire) return; const e = T.eff || arena(), p = { x: e.x + rr(-9, 9), y: e.y + rr(-6, 8), z: e.z + rr(-9, 9) }, c = spot(p, 18, 0.5, 0.35 * Math.min(1, fireLvl), 0.1); if (c.gain < 0.012) return;
    const t = now + 0.01; tick(env, c.dest, t, rr(1400, 3600), 0.9, rr(0.02, 0.06), rr(0.3, 0.6)); if (Math.random() < 0.5) thump(env, c.dest, t, rr(220, 380), 120, 0.07, 0.2, "triangle");
  }

  // one-shots at the effigy
  function whoomph(p, now) {   // the gas catching: a deep thump, a swell of warm noise rushing upward
    if (M().fire) return; const c = spot(p, 26, 0.42, IGNITE_GAIN, 0.25); if (c.gain < 0.01) return;
    const D = c.dest, t = now + 0.01; thump(env, D, t, 82, 32, 0.9, 0.7);
    const s = loopAt(ac, noise.white, t, 2.2), lp = F(ac, "lowpass", 200, 0.8), g = G(ac, 0); lp.frequency.setValueAtTime(200, t); lp.frequency.exponentialRampToValueAtTime(1500, t + 0.45); lp.frequency.exponentialRampToValueAtTime(300, t + 2);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1.3, t + 0.14); g.gain.exponentialRampToValueAtTime(1e-3, t + 2); s.connect(lp); lp.connect(g); g.connect(D);
    for (let i = 0; i < 5; i++) tick(env, D, t + 0.1 + i * rr(0.04, 0.12), rr(800, 3000), 1, rr(0.03, 0.07), rr(0.15, 0.35));
  }
  function collapseBoom(p, now) {   // the effigy comes down: the ground takes the weight, a rumble, then a shower of timber and sparks
    if (M().fire) return; const c = spot(p, 30, 0.4, COLLAPSE_GAIN, 0.3); if (c.gain < 0.01) return;
    const D = c.dest, t = now + 0.01;
    thump(env, D, t, 66, 24, 1.8, 0.9); thump(env, D, t + 0.04, 125, 55, 0.6, 0.35, "triangle");
    const r = loopAt(ac, noise.brown, t, 3.6), lp = F(ac, "lowpass", 600, 0.8), g = G(ac, 0); lp.frequency.setValueAtTime(600, t); lp.frequency.exponentialRampToValueAtTime(50, t + 3.2);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1.6, t + 0.08); g.gain.exponentialRampToValueAtTime(1e-3, t + 3.4); r.connect(lp); lp.connect(g); g.connect(D);
    for (let i = 0; i < 16; i++) { const ti = t + 0.05 + Math.pow(Math.random(), 1.5) * 2.2; tick(env, D, ti, rr(300, 2400), rr(0.8, 2), rr(0.05, 0.16), rr(0.12, 0.38) * (1 - (ti - t) / 3.2)); }
    const w = loopAt(ac, noise.pink, t, 2.4), bp = F(ac, "bandpass", 300, 0.9), wg = G(ac, 0); bp.frequency.setValueAtTime(300, t); bp.frequency.exponentialRampToValueAtTime(900, t + 0.7);
    wg.gain.setValueAtTime(0, t); wg.gain.linearRampToValueAtTime(0.7, t + 0.3); wg.gain.exponentialRampToValueAtTime(1e-3, t + 2.4); w.connect(bp); bp.connect(wg); wg.connect(D);   // the flames gust
    if (Q > 0) { const e = loopAt(ac, noise.dropA, t + 0.2, 4), hp = F(ac, "highpass", 2500, 0.7), eg = G(ac, 0); e.connect(hp); hp.connect(eg); eg.connect(D); eg.gain.setValueAtTime(0, t + 0.2); eg.gain.linearRampToValueAtTime(0.5, t + 0.5); eg.gain.exponentialRampToValueAtTime(1e-3, t + 4.2); }   // the ember shower
  }

  // ------------------------------------------------------------------------------------------------ fireworks
  const pool = voicePool(6); let lastBurst = -9, launchBurst = -9;
  function whistle(D, t0, dur, f1, f2, amp) {   // a rocket climbing: a thin rising whistle over a fading hiss
    const o = O(ac, "sine", f1), g = G(ac, 0); o.frequency.setValueAtTime(f1, t0); o.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(amp, t0 + dur * 0.85); g.gain.linearRampToValueAtTime(0, t0 + dur + 0.02); o.connect(g); g.connect(D); o.start(t0); o.stop(t0 + dur + 0.05);
    tick(env, D, t0, 3200, 0.8, dur * 0.8, amp * 0.5, "bandpass"); counts.whistles++;
  }
  function burst(d) {
    const now = ac.currentTime, p = pos(d) || T.eff || arena(); if (M().fireworks) return; if (now - lastBurst < 0.04) { counts.dropped++; return; }
    const sz = sizeOf(d), sp0 = spatial(Lp, p.x, p.y, p.z, 40, 0.38), delay = boomDelay(sp0.dist), tb = now + 0.01 + delay;
    const gain = BOOM_GAIN * (0.55 + 0.45 * Math.min(1, sz)) * (env.calm ? 0.75 : 1), g = G(ac, sp0.gain * gain), lp = F(ac, "lowpass", clamp(sp0.cut, 500, 19000), 0.5);
    if (sp0.gain * gain < 0.012) { counts.dropped++; return; }
    if (!pool.claim(now, tb + 2.2, sz * sp0.gain, () => glide(g.gain, 0, ac.currentTime, 0.03))) { counts.dropped++; return; }
    lastBurst = now; counts.bursts++;
    g.connect(lp); lp.connect(sfx); if (env.rev) { const s = G(ac, 0.3 * (0.55 + 0.45 * (1 - sp0.gain))); lp.connect(s); s.connect(env.rev); }
    const at = (v) => { const pn = pan(ac, clamp(sp0.pan + v, -0.95, 0.95)); pn.connect(g); return pn; };   // a source placed a little left / right of the burst
    const pf = d.color != null ? 0.9 + 0.2 * ((hash(d.color) % 100) / 100) : rr(0.92, 1.08), main = at(0);
    // the rocket's whistle, timed to end at the boom (its sound arrives with the same delay): only when there is time for it and the show gave no launch events
    if (!T.launchSeen && delay > 0.35) { const wd = Math.min(1.1, delay - 0.05); whistle(at(rr(-0.15, 0.15)), tb - wd, wd, 650 * pf, 2500 * pf, WHISTLE_AMP * (0.6 + 0.4 * sz)); }
    // the boom: a low thud with a swell of noise and the sharp crack of the bursting charge
    thump(env, main, tb, 108 * pf * (1.15 - 0.3 * sz), 38, 0.3 + 0.4 * sz, 0.8); thump(env, main, tb, 230 * pf, 95, 0.16 + 0.1 * sz, 0.4, "triangle");
    tick(env, main, tb, 650, 0.7, 0.22 + 0.2 * sz, 0.6, "lowpass"); tick(env, main, tb, 2300, 0.7, 0.05, 0.55, "bandpass");
    // the crackle tail: stereo-wide ticks that thin out, and a few pops scattered left and right
    const tc = tb + 0.1, len = 0.55 + 0.9 * sz, amt = rr(0.45, 1) * (Q === 0 ? 0.6 : 1), s = ac.createBufferSource(), buf = Math.random() < 0.5 ? noise.dropA : noise.dropC;
    s.buffer = buf; s.start(tc, Math.random() * (buf.duration - len - 0.1), len + 0.05);
    const hp = F(ac, "highpass", 1400, 0.7), bp = F(ac, "bandpass", rr(2600, 4200), 0.6), cg = G(ac, 0); s.connect(hp); hp.connect(bp); bp.connect(cg); cg.connect(g);
    cg.gain.setValueAtTime(0, tc); cg.gain.linearRampToValueAtTime(0.5 * amt, tc + 0.03); cg.gain.exponentialRampToValueAtTime(1e-3, tc + len);
    for (let i = 0, n = Q === 0 ? 1 : Q === 1 ? 3 : 5; i < n; i++) tick(env, at(rr(-0.7, 0.7)), tb + 0.08 + Math.pow(Math.random(), 1.4) * (0.5 + 0.8 * sz), rr(1800, 5000), 1.2, rr(0.012, 0.04), rr(0.15, 0.4) * amt);
    drum.tg = Math.min(1, drum.tg + 0.03); cheerBump(0.18 + 0.12 * sz, 1.2 + delay);                         // each burst draws a little "ooh" from the crowd
  }
  function launch(d) {   // show:launch {x,y,z (launch point), bx,by,bz (burst point), delay (rise time, s)}: the rocket's whistle climbs for exactly the rise
    const now = ac.currentTime, p = pos(d) || arena(); T.launchSeen = true; if (M().fireworks || now - launchBurst < 0.1) return; launchBurst = now;
    const c = spot(p, 40, 0.38, BOOM_GAIN * WHISTLE_K, 0.2), lag = boomDelay(spatial(Lp, p.x, p.y, p.z, 40, 0.38).dist); if (c.gain < 0.01) return;
    whistle(c.dest, now + 0.01 + lag, clamp(fin(d.delay) ? d.delay : fin(d.dur) ? d.dur : 1.6, 0.5, 2.6), 650, 2500, WHISTLE_AMP);
  }

  // ------------------------------------------------------------------------------------------------ crowd
  let crowd = null, cMur = 0, cCheer = 0, cMurS = 0, cCheerS = 0, cheerUntil = 0, nextShout = 0, nextWhistle = 0, nextPop = 0;
  const crowdIn = G(ac, 1); crowdIn.connect(crowdBus.in);
  function crowdOn() {
    if (crowd || M().crowd) return;
    const out = G(ac, 1), nodes = [], L = (buf) => { const s = loopSrc(ac, buf); nodes.push(s); return s; }; out.connect(crowdIn);
    const mur = G(ac, 0), bab = G(ac, 0.7), cheer = G(ac, 0), clap = G(ac, 0); let b1 = null;
    { const s = L(noise.pink); [[640, 3.2, 1], [1150, 4.2, 0.65], [2500, 5, 0.22]].forEach(([f, q, gg], i) => { const b = F(ac, "bandpass", f, q), g = G(ac, gg * 4); if (!i) b1 = b; s.connect(b); b.connect(g); g.connect(bab); }); bab.connect(mur); mur.connect(out); mod(nodes, 3.7, 0.22, bab.gain); mod(nodes, 5.9, 0.12, bab.gain); mod(nodes, 0.17, 110, b1.frequency); }   // "aaah": noise through vowel formants with a syllabic wobble
    { const s = L(noise.pink); [[850, 1.6, 1.6], [1700, 2, 1]].forEach(([f, q, gg]) => { const b = F(ac, "bandpass", f, q), g = G(ac, gg * 0.7); s.connect(b); b.connect(g); g.connect(cheer); }); cheer.connect(out); }   // an open-voiced shout, a little brighter than the murmur
    if (Q > 0) { const s = L(noise.dropC), b = F(ac, "bandpass", 1500, 0.8), g = G(ac, 1), s2 = L(noise.dropA), h = F(ac, "highpass", 1800, 0.7), g2 = G(ac, 0.6); const am = G(ac, 0.65); s.connect(b); b.connect(g); g.connect(am); s2.connect(h); h.connect(g2); g2.connect(am); am.connect(clap); clap.connect(out); mod(nodes, 4.6, 0.35, am.gain); }   // applause: dense ticks
    crowd = { out, nodes, mur, cheer, clap, b1 }; cMurS = cCheerS = 0;
  }
  function crowdOff() { const c = crowd; if (!c) return; crowd = null; stopAll(c.nodes); try { c.out.disconnect(); } catch (e) { /* ok */ } }
  function cheerBump(level, hold) { const now = ac.currentTime; cCheer = Math.max(cCheer, level); cheerUntil = Math.max(cheerUntil, now + hold); }
  function crowdShout(now) {   // one far-off voice: an open "yaaay" or "woooo"
    if (!crowd) return; const A = arena(), p = { x: A.x + rr(-A.r, A.r) * 0.8, y: 2, z: A.z + rr(-A.r, A.r) * 0.8 }, c = spot(p, 30, 0.45, 0.5, 0.2); if (c.gain < 0.01) return;
    const f = rr(210, 340); voice(env, c.dest, now + 0.01, { f: [[0, f], [0.12, f * 1.35], [0.5, f * 1.2]], dur: rr(0.35, 0.8), forms: [[680, 5, 1], [1150, 6, 0.6], [2600, 8, 0.15]], amp: 0.08, atk: 0.05, rel: 0.2, breath: 0.1, vib: [6, 0.01] }); counts.shouts++;
  }
  function crowdWhistle(now) {   // a finger whistle: a short rising, wobbling tone
    if (!crowd || Q === 0) return; const A = arena(), p = { x: A.x + rr(-A.r, A.r) * 0.8, y: 2, z: A.z + rr(-A.r, A.r) * 0.8 }, c = spot(p, 30, 0.45, 0.5, 0.25); if (c.gain < 0.01) return;
    const t = now + 0.01, dur = rr(0.28, 0.6), f = rr(2200, 3000), o = O(ac, "sine", f), g = G(ac, 0), l = O(ac, "sine", rr(9, 14)), lg = G(ac, 30);
    o.frequency.setValueAtTime(f * 0.9, t); o.frequency.exponentialRampToValueAtTime(f * 1.25, t + dur * 0.5); o.frequency.exponentialRampToValueAtTime(f * 1.1, t + dur); l.connect(lg); lg.connect(o.detune);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.02, t + 0.04); g.gain.linearRampToValueAtTime(0, t + dur); o.connect(g); g.connect(c.dest); o.start(t); o.stop(t + dur + 0.05); l.start(t); l.stop(t + dur + 0.05); counts.whistles++;
  }

  // ------------------------------------------------------------------------------------------------ the show's events
  function reset(now) {
    arrowStop(now, 0.1); fireOff(); crowdOff(); drum.on = false; drum.q.length = 0; drum.I = drum.tg = 0; fireTg = fireBoost = 0; fireEmber = false; cMur = cCheer = cMurS = cCheerS = 0; cheerUntil = 0; T.launchSeen = false; T.eff = null;
  }
  function start(d) {
    const now = ac.currentTime; reset(now); T.active = true; T.t0 = T.lastEvt = now; const p = pos(d); if (p) T.anchor = p; counts.starts++;
    conchAt(now, [[0.15, sa(0, 1), 3.3, 0.5], [4.3, sa(7, 1), 2.6, 0.45]]);
    drum.on = true; drum.tg = 0.2; drum.I = 0.05; drum.t = now + 3.4; drum.step = 0; drum.bar = 0; drum.last = now;
    cMur = 0.22; crowdOn(); env.duck(0.4, 3);
  }
  function arrow(d) {
    const now = ac.currentTime, p = pos(d) || T.eff || arena(); T.lastEvt = now;
    if (flight && now - flight.lastEvt < 0.4) { flight.cur = { ...p }; flight.lastEvt = now; return; }   // the show reports the arrow every frame: just follow it
    twang(p, now); arrowStart(p, now); drum.tg = Math.max(drum.tg, 0.45); cMur = 0.1;   // the crowd holds its breath
  }
  function ignite(d) {
    const now = ac.currentTime, p = pos(d) || T.eff || arena(); T.lastEvt = now; T.eff = p; counts.ignite++;
    arrowStop(now, 0.15); whoomph(p, now); fireOn(); fireTg = 1; fireEmber = false;
    drum.on = true; drum.tg = Math.max(drum.tg, 0.75); cMur = 0.3; cheerBump(0.75, 3.5); crowdOn(); env.duck(0.4, 3);
  }
  function collapse(d) {
    const now = ac.currentTime, p = pos(d) || T.eff || arena(); T.lastEvt = now; if (!T.eff) T.eff = p; counts.collapse++;
    collapseBoom(p, now); if (!fire) { fireOn(); fireLvl = 0.2; } fireBoost = now + 2.5; fireEmber = true;
    drum.tg = 1; drumRoll(now + 0.1, 2.6, "tak", 0.5, 0.9); drumRoll(now + 0.1, 2.6, "nag", 0.35, 0.8); hitBass(now + 0.02, 1); drum.on = false;   // the last big stroke and a quickening roll, then silence
    cMur = 0.28; cheerBump(1, 5); crowdOn(); env.duck(0.5, 4);
  }
  function end() {
    const now = ac.currentTime; T.lastEvt = now; counts.ends++; fireEmber = true; drum.on = false; drum.tg = 0;
    conchAt(now, [[0.2, sa(0, 1), 5.2, 0.5, { sag: 0.96 }]]); crowdOn(); cMur = 0.2; cheerBump(0.9, 7); T.endAt = now + 16;
  }
  function draw(d) { const now = ac.currentTime, p = pos(d) || T.eff || arena(); T.lastEvt = now; creak(p, now); }

  return {
    start, arrow, ignite, burst, collapse, end, draw, launch,
    get counts() { return counts; },
    get state() { return { active: T.active, fire: fire ? +fireLvl.toFixed(3) : 0, crowd: crowd ? [+cMurS.toFixed(2), +cCheerS.toFixed(2)] : 0, drum: { on: drum.on, I: +drum.I.toFixed(2), tg: drum.tg }, flight: !!flight, pool: pool.size }; },
    update(now, dt) {
      const A = arena(), act = T.active;
      if (crowd) {
        cMurS += (cMur - cMurS) * (1 - Math.exp(-dt / (cMur > cMurS ? 1.2 : 2.5)));
        if (now > cheerUntil) cCheer *= Math.exp(-dt / 2.5);
        cCheerS += (cCheer - cCheerS) * (1 - Math.exp(-dt / (cCheer > cCheerS ? 0.5 : 2.2)));
        glide(crowd.mur.gain, cMurS, now, 0.2); glide(crowd.cheer.gain, cCheerS * 0.8, now, 0.15); glide(crowd.clap.gain, cCheerS * cCheerS * 0.28, now, 0.2);
        if (cMurS < 0.004 && cCheerS < 0.004 && !act) crowdOff();
      }
      if (act || crowd) { crowdBus.set(now, A, A.r * 0.7, 0.45, CROWD_GAIN); drumBus.set(now, A, A.r * 0.7, 0.45, 1); }
      if (fire) {
        if (now < fireBoost) fireTg = 1.45; else { if (fireBoost) { fireBoost = 0; fireTg = 0.5; } if (fireEmber) fireTg *= Math.exp(-dt / 5.5); }   // the collapse surge, then glowing embers that die away
        fireLvl += (fireTg - fireLvl) * (1 - Math.exp(-dt / (fireTg > fireLvl ? 2.4 : 1.2)));
        glide(fire.out.gain, fireLvl, now, 0.2); fireBus.set(now, T.eff || A, 24, 0.55, FIRE_GAIN);
        if (fireEmber && fireLvl < 0.006) fireOff();
      }
      if (flight) arrowUpdate(now, dt);
      if (act) {
        if (now >= (T.duckAt || 0)) { env.duck(0.4, 1.6); T.duckAt = now + 1; }
        if (now - T.lastEvt > 150 || (T.endAt && now > T.endAt)) { T.active = false; T.endAt = 0; drum.on = false; cMur = 0; fireEmber = true; }   // the show ended (or went quiet): let the beds fade
      }
    },
    pump(now) {
      drumPump(now);
      if (fire && fireLvl > 0.25 && Q > 0 && now >= nextPop && !ctx.paused) { firePop(now); nextPop = now + rr(0.18, 0.9) / (0.4 + fireLvl); }
      if (crowd && cCheerS > 0.3 && now >= nextShout) { crowdShout(now); nextShout = now + rr(0.3, 0.9) / (0.3 + cCheerS); }
      if (crowd && cCheerS > 0.45 && now >= nextWhistle) { crowdWhistle(now); nextWhistle = now + rr(0.7, 1.9) / (0.3 + cCheerS); }
    },
    dispose() { reset(ac.currentTime); for (const b of [drumBus, crowdBus, fireBus, arrowBus]) b.dispose(); try { drumIn.disconnect(); crowdIn.disconnect(); } catch (e) { /* ok */ } },
  };
}

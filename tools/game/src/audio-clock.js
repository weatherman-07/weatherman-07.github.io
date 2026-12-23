// Events of the day (owner: audio agent): sounds tied to particular times, all following ctx.clock through env.S.
//   owls in the small hours (a deep "hoo-hoooo", sometimes a rasping owlet chatter) and one or two far-off dogs,
//   the temple arati: a soft conch and hand bell from a distant temple, once at dawn and once at sunset (on clock:phase),
//   the finale's time-lapse (clock.lapsing): a soft rising shimmer + whoosh bed for as long as it lasts, then the dawn arati and birds.
// Everything is quiet and far away (low-passed, a reverb send) and sits on the ambience bus, so fog muffles it with the rest.
import { clamp, rr, glide, G, F, O, pan, loopSrc, ring } from "./audio-util.js";
import { bell, sa } from "./audio-inst.js";
import { DAY } from "./audio-day.js";
import { voice } from "./audio-voice.js";

const OWL_LVL = 0.03, DOG_LVL = 0.06, ARATI_LVL = 0.036, BED_LVL = 0.013;   // every event peaks below -26 dB (a bell struck 80 m away peaks at -29 dB), far under the old rain bed's -18 dB

export function createClockLayer(env) {
  const { ac, noise, buses, Q } = env, ctx = env.ctx;
  const out = G(ac, 1), lp = F(ac, "lowpass", 3400, 0.5); out.connect(lp); lp.connect(buses.amb);
  const send = G(ac, 0.45); lp.connect(send); if (env.rev) send.connect(env.rev);
  const dest = (pnv, cut) => { const g = G(ac, 1); let tail = g; if (cut) { const f = F(ac, "lowpass", cut, 0.6); tail.connect(f); tail = f; } const pn = pan(ac, pnv); tail.connect(pn); pn.connect(out); return g; };

  // ---- the small hours
  function hoot(t, lvl, pnv) {   // a deep two-note "hoo-hoooo" from a far tree: a hollow sine with its octave, a slow vibrato and soft edges
    const D = dest(pnv, 1800), f = rr(320, 420);
    for (const [dt, dur, f0, f1] of [[0, 0.3, f * 1.08, f * 1.04], [0.46, 0.95, f * 1.02, f * 0.9]]) {
      const T = t + dt, o = O(ac, "sine", f0), o2 = O(ac, "sine", f0 * 2), g = G(ac, 0), g2 = G(ac, 0.22), l = O(ac, "sine", 5.2), lg = G(ac, 10);
      o.frequency.setValueAtTime(f0, T); o.frequency.exponentialRampToValueAtTime(f1, T + dur); o2.frequency.setValueAtTime(f0 * 2, T); o2.frequency.exponentialRampToValueAtTime(f1 * 2, T + dur);
      l.connect(lg); lg.connect(o.detune); lg.connect(o2.detune);
      g.gain.setValueAtTime(0, T); g.gain.linearRampToValueAtTime(lvl, T + 0.1); g.gain.setValueAtTime(lvl, T + dur * 0.6); g.gain.linearRampToValueAtTime(0, T + dur + 0.14);
      o.connect(g); o2.connect(g2); g2.connect(g); g.connect(D);
      o.start(T); o.stop(T + dur + 0.2); o2.start(T); o2.stop(T + dur + 0.2); l.start(T); l.stop(T + dur + 0.2);
    }
    return 1.5;
  }
  function owlet(t, lvl, pnv) {  // a spotted owlet's rasping, bouncing "chirurr-chirurr": bursts of short pulses that slow down
    const D = dest(pnv, 2600), bursts = 1 + ((Math.random() * 2) | 0); let tt = t;
    for (let b = 0; b < bursts; b++) {
      const n = 9 + ((Math.random() * 6) | 0); let gap = 0.075;
      for (let i = 0; i < n; i++) { voice(env, D, tt, { f: [[0, 2300], [0.05, 1750]], dur: 0.055, forms: [[2100, 4, 1], [3300, 6, 0.4]], amp: lvl * 1.6 * (1 - (0.3 * i) / n), atk: 0.004, rel: 0.02, breath: 0.2 }); tt += gap; gap *= 1.05; }
      tt += rr(0.45, 0.8);
    }
    return tt - t;
  }
  function dogs(t, lvl, pnv) {   // one or two far-off dogs: slow runs of woofs, the second answering a little later, thinned by distance
    const dogsN = 1 + (Math.random() < 0.5 ? 1 : 0);
    for (let k = 0; k < dogsN; k++) {
      const D = dest(clamp(pnv + (k ? rr(-0.5, 0.5) : 0), -0.9, 0.9), 1100), p = rr(0.75, 1.3) * (k ? 1.18 : 1), n = 3 + ((Math.random() * 5) | 0); let tt = t + k * rr(1.4, 3);
      for (let i = 0; i < n; i++) { voice(env, D, tt, { f: [[0, 520 * p], [0.04, 420 * p], [0.13, 300 * p]], dur: 0.17, forms: [[650, 5, 1, 500], [1500, 6, 0.7], [2800, 8, 0.2]], amp: lvl * (k ? 0.7 : 1), atk: 0.005, rel: 0.07, breath: 0.25 }); tt += rr(0.45, 0.8); }
    }
  }

  // ---- the arati
  function conch(D, t, f0, dur, amp) {   // a conch shell: two slightly detuned saws through an opening low-pass, a long swell with a slow vibrato
    const o1 = O(ac, "sawtooth", f0), o2 = O(ac, "sawtooth", f0 * 1.004), flt = F(ac, "lowpass", 450, 1.1), pk = F(ac, "peaking", 640, 2.5, 7), g = G(ac, 0), vib = O(ac, "sine", 4.8), vg = G(ac, 6);
    const atk = Math.min(1.2, dur * 0.35), rel = Math.min(1.5, dur * 0.4);
    for (const o of [o1, o2]) { o.frequency.setValueAtTime(f0 * 0.95, t); o.frequency.exponentialRampToValueAtTime(f0, t + 0.5); o.connect(flt); vg.connect(o.detune); o.start(t); o.stop(t + dur + 0.1); }
    vib.connect(vg); vib.start(t); vib.stop(t + dur + 0.1);
    flt.frequency.setValueAtTime(450, t); flt.frequency.linearRampToValueAtTime(1500, t + dur * 0.55); flt.frequency.linearRampToValueAtTime(650, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + atk); g.gain.setValueAtTime(amp, t + dur - rel); g.gain.linearRampToValueAtTime(0, t + dur);
    flt.connect(pk); pk.connect(g); g.connect(D);
  }
  function handBells(D, t, n, amp) {     // a small brass hand bell rung faster and faster
    let gap = 0.78, tt = t; const f = rr(1120, 1240);
    for (let i = 0; i < n; i++) { ring(env, D, tt, f * rr(0.985, 1.015), [[1, 0.5, 0.55], [2.32, 0.35, 0.35], [3.9, 0.2, 0.2]], amp * (i % 2 ? 0.7 : 1)); tt += gap; gap = Math.max(0.17, gap * 0.87); }
    return tt;
  }
  function arati(kind, now) {   // dawn: conch, bells quickening, a deep temple bell. sunset: the bell first, the bells, the conch to close
    const D = dest(rr(-0.35, 0.35), 3000), t0 = now + 0.4, amp = ARATI_LVL * (1 - 0.3 * clamp((env.S || {}).rain, 0, 1));
    const sh = 0.12 * amp; if (kind === "dawn") {
      conch(D, t0, sa(0, 1), 4.2, amp * 0.7); const tb = handBells(D, t0 + 4.7, 14, amp * 1.6); bell(env, D, tb + 0.2, sa(0, 1), sh * 5, 0.9);
    } else {
      bell(env, D, t0, sa(0, 1), sh * 5, 0.9); const tb = handBells(D, t0 + 1.4, 12, amp * 1.6); conch(D, tb + 0.4, sa(7, 0) * 2, 4.4, amp * 0.7);
    }
    env.duck(0.18, 9);
  }

  // ---- the time-lapse bed
  const counts = { hoot: 0, owlet: 0, dogs: 0, arati: 0 };   // how many of each were started (for tests)
  let bed = null, bedK = 0, kOwl = 0, kDog = 0, nextOwl = 0, nextDog = 0, pending = null, lastArati = -999, wasLapse = false;
  function bedStart(now) {   // a shimmer of sines (D pentatonic) that drifts up an octave while it lasts, under a whoosh that sweeps upward
    const g = G(ac, 0); g.connect(out); const nodes = [], freqs = [sa(0, 2), sa(7, 2), sa(0, 3), sa(4, 3), sa(7, 3), sa(0, 4)].slice(0, Q === 0 ? 3 : 6);
    freqs.forEach((f) => {
      const o = O(ac, "sine", f), pg = G(ac, 0.5), tr = O(ac, "sine", rr(0.35, 1.6)), tg = G(ac, 0.45), pn = pan(ac, rr(-0.6, 0.6));
      o.detune.setValueAtTime(0, now); glide(o.detune, 1200, now, 5.5); tr.connect(tg); tg.connect(pg.gain); o.connect(pg); pg.connect(pn); pn.connect(g); o.start(now); tr.start(now); nodes.push(o, tr);
    });
    const nz = loopSrc(ac, noise.pink), bp = F(ac, "bandpass", 260, 1.3), ng = G(ac, 0.55); bp.frequency.setValueAtTime(260, now); glide(bp.frequency, 3800, now, 5); nz.connect(bp); bp.connect(ng); ng.connect(g); nodes.push(nz);
    bed = { g, nodes };
  }
  function bedStop() { if (!bed) return; const b = bed; bed = null; for (const n of b.nodes) { try { n.stop(); } catch (e) { /* ok */ } } try { b.g.disconnect(); } catch (e) { /* ok */ } }

  return {
    get activity() { return { owl: kOwl, dog: kDog, bed: bedK }; }, get counts() { return counts; },
    phase(d) {   // clock:phase: dawn and sunset ring the arati about 3 s later (a quick scrub through the day settles on its last phase; the time-lapse is ignored)
      const K = ctx.clock; if (K && K.lapsing) return;
      const ph = d && d.phase; pending = ph === "dawn" || ph === "sunset" ? { kind: ph, at: ac.currentTime + 3 } : null;
    },
    set(d) { if (pending && d && d.hour != null) pending.at = Math.max(pending.at, ac.currentTime + 2.5); },   // clock:set (a manual jump): wait until things settle
    update(now, dt, S) {
      const M = env.mute || {}, h = S.hour, rn = clamp(S.rain, 0, 1), lap = 1 - 0.85 * clamp(S.lapseK || 0, 0, 1), a = 1 - Math.exp(-dt / 3.5);
      kOwl += ((M.owls ? 0 : 1) * DAY.owl(h) * (1 - 0.7 * rn) * lap - kOwl) * a;
      kDog += ((M.dogs ? 0 : 1) * DAY.dog(h) * (1 - 0.5 * rn) * lap - kDog) * a;
      // the time-lapse bed: rises over ~2 s, falls over ~2 s after the lapse ends
      const tg = S.lapsing && !M.bed ? 1 : 0; bedK += (tg - bedK) * (1 - Math.exp(-dt / (tg > bedK ? 1.6 : 2.2)));
      if (tg && !bed) bedStart(now);
      if (bed) { glide(bed.g.gain, BED_LVL * bedK, now, 0.2); if (!tg && bedK < 0.01) bedStop(); }
      // the lapse just ended on a dawn or sunset: the arati rings after a moment
      if (wasLapse && !S.lapsing) pending = S.dayPhase === "dawn" || S.dayPhase === "sunset" ? { kind: S.dayPhase, at: now + 1.8 } : null;
      wasLapse = !!S.lapsing;
    },
    pump(now) {
      const S = env.S || {}, M = env.mute || {};
      if (kOwl > 0.05 && now >= nextOwl) {
        const pn = rr(-0.8, 0.8), t = now + 0.05;
        if (Math.random() < 0.7) { counts.hoot++; hoot(t, OWL_LVL, pn); if (Math.random() < 0.6) hoot(t + rr(3.5, 6), OWL_LVL * 0.8, clamp(pn + rr(-0.5, 0.5), -0.9, 0.9)); } else { counts.owlet++; owlet(t, OWL_LVL, pn); }
        nextOwl = now + rr(12, 38) / (0.3 + 0.7 * kOwl);
      }
      if (kDog > 0.05 && now >= nextDog) { counts.dogs++; dogs(now + 0.05, DOG_LVL, rr(-0.8, 0.8)); nextDog = now + rr(26, 75) / (0.3 + 0.7 * kDog); }
      if (pending && now >= pending.at) {
        const p = pending; pending = null;
        if (!M.arati && !S.lapsing && S.dayPhase === p.kind && now - lastArati > 25) { lastArati = now; counts.arati++; arati(p.kind, now); }
      }
    },
    dispose() { bedStop(); try { out.disconnect(); } catch (e) { /* ok */ } },
  };
}

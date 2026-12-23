// Vehicle-bound sound (owner: audio agent): tyres hissing on wet ground, water wake, wind rushing past (swelling while airborne),
// tyre slide (a soft scrub that becomes a squeal only under strong slip, from vehicle.state.skid), brake rub + the squeak of old
// shoes as the car stops, a thin reverse gear whine, the chassis dragging when the suspension bottoms out, suspension thumps from
// vertical jolts, plus the one-shots for landing, splash, boost whoosh / blow-off, skid onset, the self-righting flip and the reset.
// Continuous layers are looping noise beds + a few oscillators whose gains and filters glide with the state (no clicks).
import { clamp, sstep, rr, glide, G, F, O, loopSrc, perc, shot, thump, tick, ring, chain } from "./audio-util.js";
import { chime, sa } from "./audio-inst.js";

const TYRE_GAIN = 1, WIND_GAIN = 0.4, SQUEAL_GAIN = 0.02, SCRUB_GAIN = 0.1, BRAKE_GAIN = 0.03, SQUEAK_GAIN = 0.02, REV_GAIN = 0.05, SCRAPE_GAIN = 0.3;

export function createDrive(env) {
  const { ac, noise, buses } = env;
  const out = G(ac, 1); out.connect(buses.veh);
  const pinkS = loopSrc(ac, noise.pink), whiteS = loopSrc(ac, noise.white), brownS = loopSrc(ac, noise.brown);
  const chainTo = (src, node, gain, dest = out) => { src.connect(node); node.connect(gain); gain.connect(dest); };
  // tyres on wet stone / tarmac: broad hiss that brightens with speed, a low rumble and a fine spray sizzle
  const hissBP = F(ac, "bandpass", 2200, 0.7), hissG = G(ac, 0); chainTo(pinkS, hissBP, hissG);
  const sizHP = F(ac, "highpass", 5200, 0.7), sizG = G(ac, 0); chainTo(whiteS, sizHP, sizG);
  const rumLP = F(ac, "lowpass", 220, 0.8), rumG = G(ac, 0); chainTo(brownS, rumLP, rumG);
  // water: a sloshing wake when the wheels are in the river / stepwell
  const wakeBP = F(ac, "bandpass", 620, 0.9), wakeG = G(ac, 0); chainTo(pinkS, wakeBP, wakeG);
  // air rushing past the open cab
  const windBP = F(ac, "bandpass", 420, 0.9), windG = G(ac, 0); chainTo(pinkS, windBP, windG);
  // tyre slide: a soft scrub of band-passed noise, plus two wobbling reeds that only sing under strong slip (wet rubber: breathy, never a screech)
  const scrBP = F(ac, "bandpass", 1400, 0.8), scrLP = F(ac, "lowpass", 4200, 0.5), scrG = G(ac, 0); pinkS.connect(scrBP); scrBP.connect(scrLP); scrLP.connect(scrG); scrG.connect(out);
  const sqA = O(ac, "sawtooth", 900), sqB = O(ac, "square", 1350), sqBP = F(ac, "bandpass", 1100, 4), sqN = F(ac, "bandpass", 2600, 2.2), sqNg = G(ac, 0.55), sqG = G(ac, 0);
  sqA.connect(sqBP); sqB.connect(sqBP); sqBP.connect(sqG); whiteS.connect(sqN); sqN.connect(sqNg); sqNg.connect(sqG); sqG.connect(out);
  const l1 = O(ac, "sine", 9), l1g = G(ac, 38), l2 = O(ac, "triangle", 23), l2g = G(ac, 20);
  l1.connect(l1g); l2.connect(l2g); [sqA, sqB].forEach((o) => { l1g.connect(o.detune); l2g.connect(o.detune); });
  // brakes: a faint drum rub, plus the squeak of old shoes (two sine partials with a little wobble) as the car comes to a stop
  const brkBP = F(ac, "bandpass", 2400, 1.6), brkG = G(ac, 0); chainTo(whiteS, brkBP, brkG);
  const kA = O(ac, "sine", 1700), kB = O(ac, "sine", 2560), kBg = G(ac, 0.55), kG = G(ac, 0); kA.connect(kG); kB.connect(kBg); kBg.connect(kG); kG.connect(out); l1g.connect(kA.detune);
  // reverse: a thin gearbox whine that rises with the (slow) reversing speed
  const rvA = O(ac, "triangle", 240), rvB = O(ac, "sawtooth", 360), rvBP = F(ac, "bandpass", 900, 2.5), rvG = G(ac, 0); rvA.connect(rvBP); rvB.connect(rvBP); rvBP.connect(rvG); rvG.connect(out);
  // the chassis dragging when the suspension is slammed to its stops: resonant noise with a rough flutter
  const scpBP = F(ac, "bandpass", 1050, 2.5), scpG = G(ac, 0), flu = O(ac, "sine", 19), fluG = G(ac, 0); chainTo(whiteS, scpBP, scpG); flu.connect(fluG); fluG.connect(scpG.gain);
  [sqA, sqB, l1, l2, kA, kB, rvA, rvB, flu].forEach((o) => o.start());

  let gS = 1, sqS = 0, brk = 0, rev = 0, scr = 0, lastVy = 0, wasG = true, bumpCool = 0, wasBottom = false, bottomCool = 0, lastLand = -9, lastFlip = -9;
  const sfx = buses.sfx;
  const wet = (g = 1, send = 0.3) => { const x = G(ac, g); x.connect(sfx); if (send > 0 && env.rev) { const s = G(ac, send); x.connect(s); s.connect(env.rev); } return x; };   // a non-positional destination with a reverb send

  function bump(s, now) {   // suspension thump + a tin rattle: the rickshaw body is thin sheet metal
    const t = now + 0.003, a = 0.1 + 0.5 * s;
    thump(env, sfx, t, 115, 58, 0.12 + 0.1 * s, a);
    tick(env, sfx, t, 520, 0.7, 0.07, a * 0.7, "lowpass");
    if (s > 0.35) tick(env, sfx, t + 0.01, 1350, 3, 0.09, 0.14 * s, "bandpass");
  }
  function bottomOut(s, now) {   // the underside meets the ground: a dull knock and a short tin clank
    const t = now + 0.003, a = 0.12 + 0.5 * s;
    thump(env, sfx, t, 140, 70, 0.1, a * 0.45);
    tick(env, sfx, t, 700, 0.8, 0.09, a * 0.9, "lowpass");
    ring(env, sfx, t, 560 * rr(0.9, 1.15), [[1, 0.1, 0.22], [1.58, 0.07, 0.15], [2.31, 0.04, 0.1]], a * 1.2);
  }

  return {
    update(now, dt, S) {
      const M = env.mute || {}, sp = S.speedMs, sf = clamp(sp / 22, 0, 1.5), act = S.engineOn ? 1 : 0, tyres = M.tyres ? 0 : 1, wnd = M.wind ? 0 : 1, sq = M.squeal ? 0 : 1;
      gS += ((S.grounded ? 1 : 0) - gS) * (1 - Math.exp(-dt / (S.grounded ? 0.05 : 0.15)));
      const wetK = 0.55 + 0.45 * (S.wet == null ? S.storm : S.wet), water = S.inWater ? 1 : 0, gr = gS * act * tyres;
      glide(hissG.gain, 0.07 * TYRE_GAIN * Math.pow(sf, 1.15) * gr * (1 - 0.6 * water) * wetK, now, 0.06);
      glide(hissBP.frequency, 1500 + 2800 * sf, now, 0.1);
      glide(sizG.gain, 0.022 * TYRE_GAIN * Math.pow(sf, 1.6) * gr * wetK * (1 - water), now, 0.06);
      glide(rumG.gain, 0.036 * TYRE_GAIN * Math.pow(sf, 0.75) * gr, now, 0.08); glide(rumLP.frequency, 180 + 200 * sf, now, 0.1);
      glide(wakeG.gain, water * Math.min(1, 0.25 + sf) * 0.1 * act * tyres, now, 0.08);
      // wind: speed, plus a swell of rushing air while the wheels are off the ground (airtime is seconds in the air)
      const air = S.grounded ? 0 : sstep(0.1, 1, S.airtime);
      glide(windG.gain, (0.025 + 0.2 * sf * sf + 0.1 * air) * WIND_GAIN * act * wnd, now, 0.08); glide(windBP.frequency, 260 + 1200 * sf + 500 * air, now, 0.1);
      // slide: skid (0..1 tyre slip) drives a soft scrub from the first hint of slip; the reeds only join in under strong slip
      const slip = act && sq ? Math.max(clamp(S.skid, 0, 1), S.drifting ? 0.35 * S.driftAmt : 0) * sstep(2, 9, sp) * gS : 0;
      sqS += (slip - sqS) * (1 - Math.exp(-dt / (slip > sqS ? 0.05 : 0.18)));
      glide(scrG.gain, SCRUB_GAIN * Math.pow(sqS, 1.3) * (1 - 0.7 * water), now, 0.05); glide(scrBP.frequency, 1000 + 900 * sqS + 500 * sf, now, 0.08);
      glide(sqG.gain, sstep(0.4, 0.9, sqS) * SQUEAL_GAIN * (1 - 0.5 * water), now, 0.04);
      const sqf = 780 + 420 * sf + 140 * Math.min(1, Math.abs(S.driftAngle)); glide(sqA.frequency, sqf, now, 0.08); glide(sqB.frequency, sqf * 1.5, now, 0.08); glide(sqBP.frequency, sqf * 1.3, now, 0.1);
      // brakes: a faint rub while braking, and the squeak only as the car comes to a stop (its pitch falls with the speed)
      const brkT = S.braking && act && S.grounded && sq ? 1 : 0; brk += (brkT - brk) * (1 - Math.exp(-dt / (brkT > brk ? 0.05 : 0.15)));
      glide(brkG.gain, BRAKE_GAIN * brk * tyres * sstep(1, 4, sp) * (1 - 0.5 * sstep(14, 24, sp)), now, 0.05);
      const kf = 1450 + 120 * Math.min(sp, 7); glide(kG.gain, SQUEAK_GAIN * brk * sstep(0.8, 2.2, sp) * (1 - sstep(4.5, 8, sp)), now, 0.04); glide(kA.frequency, kf, now, 0.06); glide(kB.frequency, kf * 1.5, now, 0.06);
      // reverse: a thin whine that rises with the reversing speed
      const revT = S.reversing && act && !M.reverse ? 1 : 0; rev += (revT - rev) * (1 - Math.exp(-dt / 0.15));
      const rf = 150 + 75 * sp; glide(rvA.frequency, rf, now, 0.08); glide(rvB.frequency, rf * 1.5, now, 0.08); glide(rvBP.frequency, rf * 2.6, now, 0.1); glide(rvG.gain, REV_GAIN * rev * sstep(0.3, 1.6, sp), now, 0.08);
      // the chassis dragging while the suspension is bottomed out (and a knock on the way in)
      const scrT = S.bottomed && act && tyres ? sstep(2, 8, sp) : 0; scr += (scrT - scr) * (1 - Math.exp(-dt / (scrT > scr ? 0.04 : 0.12)));
      glide(scpG.gain, SCRAPE_GAIN * scr, now, 0.04); glide(fluG.gain, SCRAPE_GAIN * scr * 0.45, now, 0.04); glide(scpBP.frequency, 800 + 500 * Math.min(1, sf), now, 0.08);
      if (S.bottomed && !wasBottom && act && tyres && now > bottomCool && now - lastLand > 0.3) { bottomOut(clamp(sp / 14, 0.25, 1), now); bottomCool = now + 0.35; }
      wasBottom = S.bottomed;
      // jolts: a sudden vertical velocity change while rolling = the suspension taking a bump
      const dvy = S.vy - lastVy; lastVy = S.vy;
      if (act && S.grounded && wasG && sp > 2.5 && now > bumpCool) {
        const a = Math.abs(dvy) / Math.max(dt, 1e-3);
        if (a > 14) { bump(clamp((a - 14) / 45, 0.08, 1) * clamp(sp / 14, 0.3, 1), now); bumpCool = now + 0.14; }
      }
      wasG = S.grounded;
    },
    idle(now) { for (const g of [hissG, sizG, rumG, wakeG, windG, sqG, scrG, brkG, kG, rvG, scpG, fluG]) glide(g.gain, 0, now, 0.12); },   // paused: silence the continuous layers
    land(d) {
      const now = ac.currentTime, s = clamp(d.strength == null ? 0.5 : d.strength, 0.05, 1.6), t = now + 0.004, a = Math.min(1, 0.18 + 0.82 * Math.pow(s, 0.8)) * 0.9;
      lastLand = now;
      thump(env, sfx, t, 120, 55, 0.2 + 0.15 * s, a * 0.3);                 // chassis thud (kept shy of the sub: small speakers cannot play it anyway)
      tick(env, sfx, t, 900, 0.7, 0.16 + 0.16 * s, a * 1.9, "lowpass");     // earth / gravel crunch
      thump(env, sfx, t + 0.03, 90, 62, 0.3, a * 0.15, "triangle");         // springs settling
      if (s > 0.3) ring(env, sfx, t, 690, [[1, 0.12, 0.28], [1.58, 0.08, 0.2], [2.31, 0.05, 0.14]], a * 1.3);   // sheet-metal clank
      env.duck(0.3 * Math.min(1, s), 0.2);
    },
    splash(d) {
      const now = ac.currentTime, t = now + 0.003, sp = clamp((d.speed || 6) / 16, 0.15, 1.4), c = chain(env, sfx, d.x, d.y, d.z, { ref: 10, send: 0.15 });
      if (c.gain < 0.02) return;
      const n = shot(ac, noise.white, t, 1), bp = F(ac, "bandpass", 1800, 0.8), g = G(ac, 0);
      bp.frequency.setValueAtTime(900 + 1500 * sp, t); bp.frequency.exponentialRampToValueAtTime(380, t + 0.6);
      n.connect(bp); bp.connect(g); g.connect(c.dest); perc(g.gain, t, 0.85 * sp, 0.012, 0.5 + 0.3 * sp);
      thump(env, c.dest, t, 190, 80, 0.2, 0.12 * sp);
      for (let i = 0, nb = 3 + Math.floor(sp * 4); i < nb; i++) {   // bubbles
        const tb = t + 0.04 + i * rr(0.04, 0.11), f = rr(380, 900), o = O(ac, "sine", f), gb = G(ac, 0);
        o.frequency.setValueAtTime(f, tb); o.frequency.exponentialRampToValueAtTime(f * rr(1.5, 2.2), tb + 0.07);
        o.connect(gb); gb.connect(c.dest); perc(gb.gain, tb, 0.05 * sp, 0.004, 0.08); o.start(tb); o.stop(tb + 0.14);
      }
    },
    boost(d) {
      const now = ac.currentTime, t = now + 0.003;
      if (d.on) {   // rising whoosh + a kick in the back
        const n = shot(ac, noise.white, t, 1.2), bp = F(ac, "bandpass", 300, 1.1), g = G(ac, 0);
        bp.frequency.setValueAtTime(300, t); bp.frequency.exponentialRampToValueAtTime(3200, t + 0.5);
        n.connect(bp); bp.connect(g); g.connect(sfx);
        g.gain.setValueAtTime(1e-4, t); g.gain.exponentialRampToValueAtTime(1.1, t + 0.12); g.gain.exponentialRampToValueAtTime(1e-4, t + 0.9);
        thump(env, sfx, t, 150, 70, 0.25, 0.1);
        env.duck(0.2, 0.25);
      } else tick(env, sfx, t, 1700, 0.7, 0.3, 0.1, "highpass", noise.white);   // blow-off: a short "fsshh"
    },
    drift(d) { if (d.on) tick(env, sfx, ac.currentTime + 0.003, 1800, 1.2, 0.2, 0.06, "bandpass", noise.white); },   // tyres let go
    flip() {   // the self-righting flip (it lasts 0.55 s): a rubbery "hup!" bending up and over, a rush of air, then the landing and a tin clatter
      const now = ac.currentTime; if (now - lastFlip < 0.5) return; lastFlip = now;
      const t = now + 0.01, T = 0.55, dest = wet(1, 0.12);
      const o = O(ac, "triangle", 170), o2 = O(ac, "sine", 340), m2 = G(ac, 0.4), lp = F(ac, "lowpass", 2600, 0.7), g = G(ac, 0);
      o.frequency.setValueAtTime(170, t); o.frequency.exponentialRampToValueAtTime(560, t + 0.3); o.frequency.exponentialRampToValueAtTime(300, t + T);
      o2.frequency.setValueAtTime(340, t); o2.frequency.exponentialRampToValueAtTime(1120, t + 0.3); o2.frequency.exponentialRampToValueAtTime(600, t + T);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.2, t + 0.06); g.gain.setValueAtTime(0.2, t + 0.35); g.gain.linearRampToValueAtTime(0, t + T + 0.04);
      o.connect(lp); o2.connect(m2); m2.connect(lp); lp.connect(g); g.connect(dest); o.start(t); o.stop(t + T + 0.1); o2.start(t); o2.stop(t + T + 0.1);
      const n = shot(ac, noise.white, t, T + 0.1), bp = F(ac, "bandpass", 400, 1), ng = G(ac, 0);
      bp.frequency.setValueAtTime(400, t); bp.frequency.exponentialRampToValueAtTime(1800, t + T); n.connect(bp); bp.connect(ng); ng.connect(dest); perc(ng.gain, t, 0.35, 0.15, T - 0.1);
      const tl = t + T;   // landing on its wheels
      thump(env, dest, tl, 130, 60, 0.2, 0.18);
      tick(env, dest, tl, 900, 0.7, 0.18, 0.7, "lowpass");
      [0, 0.07, 0.15, 0.26, 0.42].forEach((dt, i) => ring(env, dest, tl + dt, rr(520, 880), [[1, 0.1, 0.25], [1.58, 0.07, 0.17], [2.31, 0.04, 0.11]], 1.1 * Math.pow(0.7, i)));
      tick(env, dest, tl, 1500, 0.8, 0.5, 0.12, "bandpass");   // the loose rattle
      env.duck(0.25, T + 0.8);
    },
    reset() {   // put back on the road: a soft airy "fwip" and a few rising chimes
      const now = ac.currentTime, t = now + 0.01, dest = wet(1, 0.35);
      const n = shot(ac, noise.white, t, 0.5), bp = F(ac, "bandpass", 500, 1.2), g = G(ac, 0);
      bp.frequency.setValueAtTime(500, t); bp.frequency.exponentialRampToValueAtTime(3600, t + 0.28); n.connect(bp); bp.connect(g); g.connect(dest); perc(g.gain, t, 1.0, 0.03, 0.3);
      [0, 4, 7, 12].forEach((s, i) => chime(env, dest, t + 0.06 + i * 0.07, sa(s, 3), 0.24, 0.7));
      thump(env, dest, t, 220, 110, 0.12, 0.06);
      env.duck(0.12, 0.5);
    },
    dispose() { [sqA, sqB, l1, l2, kA, kB, rvA, rvB, flu, pinkS, whiteS, brownS].forEach((o) => { try { o.stop(); } catch (e) { /* ok */ } }); try { out.disconnect(); } catch (e) { /* ok */ } },
  };
}

// Ramlila show: the timeline (owner: show agent). Everything the figures, arrow and fire do is a pure function of the show time T (so a debug seek or a long
// frame can never leave the effigy broken); one-shot things (events, particle bursts, the sky display) are triggered when T crosses their time.
//   0 Ram turns to the target, lifts the bow, takes an arrow from the quiver, nocks it      3.2-5.4 the draw, the arrowhead ignites
//   6.0 release, the arrow flies 2.5 s      8.5 it strikes Ravana's chest, fire spreads      10.5-19 the ten heads burst one by one (outer ones first)
//   19.8 collapse: the effigy burns away top-down into a tower of flame      19-79 fireworks over the whole city      33-53 the effigy re-forms from the embers
import * as THREE from "three";
import { clamp, lerp, ease, easeOut, rnd, TAU } from "./show-kit.js";
import { HEAD_ORDER } from "./show-ravana.js";

// all times in seconds from the start; the dependent ones are derived from the arrow's flight time (it depends on how far apart the colossi stand)
export function makeTL() {
  const tl = { look: [0.2, 1.4], raise: [0.3, 1.9], handQ: [1.0, 2.0], handS: [2.0, 3.0], draw: [3.2, 5.4], arrowSeen: 2.0, arrowFire: 4.2, release: 6.0, flight: 2.5, headGap: 0.95, displayDur: 60, collapseLen: 6.2, restoreLen: 20 };
  tl.recompute = () => { tl.hit = tl.release + tl.flight; tl.lower = [tl.hit - 1.3, tl.hit + 1.9]; tl.headsAt = tl.hit + 2.0; tl.collapse = tl.headsAt + 9 * tl.headGap + 0.75; tl.display = tl.collapse - 0.8; tl.restore = tl.collapse + 13.2; tl.end = tl.display + tl.displayDur + 5; return tl; };
  return tl.recompute();
}

export function createSequence(E) {
  const { ctx, rav, ram, arrow, parts, fw, fire, hooks, arena } = E, TL = E.tl || makeTL();
  let T = -1, playing = false, now = 0, events = [], opts = {}, lastHead = new THREE.Vector3(), haveLast = false, stuck = false, arrowFlames = 0, restored = true, shakeT = 0;
  const v = new THREE.Vector3(), w = new THREE.Vector3(), tail = new THREE.Vector3(), dirv = new THREE.Vector3(), strike = new THREE.Vector3(), base = new THREE.Vector3(), pa = new THREE.Vector3(), pb = new THREE.Vector3();
  const per = rav.per, H = rav.height;
  const calm = () => !!ctx.calm, shake = (s) => { if (!calm() && ctx.cam && ctx.cam.shake) ctx.cam.shake(s); };
  const hs = rav.scale;                                        // root scale (the figure is built in design metres)

  // a world point on Ravana's chest (the arrow's target) and the middle of his base
  const chestWorld = (out) => rav.root.localToWorld(out.copy(rav.anchors.chest));
  const baseWorld = (out) => rav.root.localToWorld(out.set(0, 0.3, 0));

  function reset() {
    T = -1; playing = false; events = []; stuck = false; arrowFlames = 0; haveLast = false;
    ram.pose.raise = ram.pose.extend = ram.pose.hand = ram.pose.look = 0; ram.pose.loose = -1; ram.pose.drop = 0;
    rav.react = 0; rav.recoil = 0; rav.showAll(); rav.root.scale.set(hs, hs, hs); rav.root.visible = true;
    per.uDissolve.value = 2; per.uBurn.value.w = 0; per.uFire.value = 0; per.uHeight.value = H;
    arrow.hide(); fire.stop(); restored = true;
  }

  const burstHead = (k, t) => {
    const i = HEAD_ORDER[k]; rav.headWorld(i, v); const h = rav.heads[i], R = 13 + h.s * 14 + (k === 9 ? 12 : 0);
    rav.hideHead(i, false);
    fw.burstAt(v.x, v.y, v.z, now, h.skin, R, k === 9 ? "chrysanthemum" : k % 3 === 0 ? "ring" : "peony");
    for (let f = 0; f < 5; f++) parts.flame(v.x + rnd(-1.5, 1.5), v.y + rnd(-1.5, 1), v.z + rnd(-1.5, 1.5), now, rnd(-2, 2), rnd(2, 6), rnd(-2, 2), rnd(0.9, 1.6), rnd(5, 9), Math.random(), 1.3, 1.5);
    parts.smoke(v.x, v.y, v.z, now, rnd(-1, 1), rnd(3, 6), rnd(-1, 1), 6, 8, Math.random(), 0.45, 0.8);
    shake(k === 9 ? 0.32 : 0.1);
  };

  function buildEvents() {
    events = [];
    const at = (t, fn) => events.push({ t, fn, done: false });
    at(0, () => {
      hooks.emit("show:start", { x: arena.x, z: arena.z });
      ctx.ui && ctx.ui.banner && ctx.ui.banner("Ramlila: Ram and Ravana", 5600);
    });
    at(TL.draw[0], () => hooks.emit("show:draw", { x: ram.grip.x, y: ram.grip.y, z: ram.grip.z, duration: TL.draw[1] - TL.draw[0] }));
    at(TL.release, () => {
      tail.copy(ram.hand); dirv.copy(ram.aimDir);
      chestWorld(strike);
      arrow.plan(tail, dirv, strike, TL.flight, 0.4); arrow.makeLights(E.lamps);
      hooks.emit("show:arrow", { x: tail.x, y: tail.y, z: tail.z, tx: strike.x, ty: strike.y, tz: strike.z, duration: TL.flight });
      parts.flash(tail.x + dirv.x * 6, tail.y, tail.z + dirv.z * 6, now, 0.5, 1.6, 0.9, 0.35, 14, 1.2, 1.8);
      for (let i = 0; i < 40; i++) { const s = 6 + Math.random() * 14; parts.spark(arrow.head.x, arrow.head.y, arrow.head.z, now, dirv.x * s + rnd(-4, 4), dirv.y * s + rnd(-3, 5), dirv.z * s + rnd(-4, 4), rnd(0.6, 1.2), 2.4, 1.0, 0.3, 0.2, 1.8, 6, 0.2, Math.random(), 0, 1.2); }
      shake(0.12);
    });
    at(TL.hit, () => {
      chestWorld(strike); baseWorld(base);
      per.uBurn.value.set(strike.x, strike.y, strike.z, 0);
      fire.ignite(T, strike, base); stuck = true; arrow.stuck = true; arrow.lightsOff();
      hooks.emit("show:ignite", { x: strike.x, y: strike.y, z: strike.z });
      // impact: flash, a spray of sparks and a ring of flames
      parts.flash(strike.x, strike.y, strike.z, now, 0.7, 1.6, 0.8, 0.3, 30, 1.6, 1.6);
      for (let i = 0; i < 90; i++) { const a = Math.random() * TAU, el = Math.random() * 2 - 1, r = Math.sqrt(1 - el * el), s = 9 + Math.random() * 22; parts.spark(strike.x, strike.y, strike.z, now, Math.cos(a) * r * s, el * s + 3, Math.sin(a) * r * s, rnd(0.9, 2.0), 2.6, 1.0, 0.35, 0.26, 1.4, 9, 0.3, Math.random(), 0, 1.1); }
      for (let i = 0; i < 12; i++) parts.flame(strike.x + rnd(-2.5, 2.5), strike.y + rnd(-2, 2), strike.z + rnd(-2.5, 2.5), now, rnd(-3, 3), rnd(2, 7), rnd(-3, 3), rnd(0.9, 1.6), rnd(5, 8), Math.random(), 1.3, 1.6);
      hooks.flash(0.5, 0xff9a40); shake(0.4);
    });
    for (let k = 0; k < 10; k++) at(TL.headsAt + k * TL.headGap, () => burstHead(k, T));
    at(TL.display, () => {
      const day = ctx.clock ? ctx.clock.daylight : 0, I = day > 0.55 ? 0.28 : 1 - day * 0.8;
      fw.display({ t0: now, dur: day > 0.55 ? 22 : TL.displayDur, arena, bounds: E.bounds, intensity: I });
    });
    at(TL.collapse, () => {
      baseWorld(base); hooks.emit("show:collapse", { x: base.x, y: base.y + 6, z: base.z });
      parts.flash(base.x, base.y + 8, base.z, now, 1.4, 1.6, 0.7, 0.25, 55, 1.2, 1.4);
      shake(0.55); arrow.hide();
    });
    at(TL.restore, () => { rav.showAll(); fire.stop(); per.uBurn.value.w = 0; per.uFire.value = 0; rav.root.scale.set(hs, hs, hs); per.uHeight.value = H; restored = false; });
    at(TL.restore + TL.restoreLen + 0.2, () => { per.uDissolve.value = 2; restored = true; });
    at(TL.end, () => { hooks.emit("show:end", {}); finish(); });
  }

  function start(o = {}) {
    reset(); opts = o; T = 0; playing = true; buildEvents(); restored = true;
    return true;
  }
  function finish() { playing = false; T = -1; reset(); }

  // ------------------------------------------------------------------------------------------------ per frame
  function update(dt, t) {
    if (!playing) return;
    now = t; T += dt;
    for (const e of events) if (!e.done && T >= e.t) { e.done = true; e.fn(); if (!playing) return; }
    const P = ram.pose, cycle = (a, b) => clamp((T - a) / (b - a), 0, 1);
    // ---- Ram
    P.look = ease(cycle(TL.look[0], TL.look[1])) * (1 - ease(cycle(TL.lower[0] + 0.5, TL.lower[1])));
    P.raise = cycle(TL.raise[0], TL.raise[1]) * (1 - cycle(TL.lower[0] + 0.6, TL.lower[1]));
    P.extend = cycle(TL.draw[0], TL.draw[1]) * (1 - cycle(TL.lower[0] + 0.3, TL.lower[1] - 0.4));
    P.hand = T < TL.handQ[0] ? 0 : T < TL.handS[0] ? cycle(TL.handQ[0], TL.handQ[1]) : T < TL.draw[0] ? 1 + cycle(TL.handS[0], TL.handS[1]) : 2 + cycle(TL.draw[0], TL.draw[1]);
    P.loose = T >= TL.release ? T - TL.release : -1;
    P.drop = T >= TL.lower[0] ? ease(cycle(TL.lower[0], TL.lower[1])) : 0;
    ram.update(dt, t);
    // ---- the arrow
    arrowFlames = 0;
    if (T >= TL.arrowSeen && T < TL.release) {
      dirv.copy(ram.aimDir); if (T < TL.draw[0]) dirv.subVectors(ram.grip, ram.hand).normalize(); dirv.y += 0.03; dirv.normalize();
      arrow.pose(ram.hand, dirv); arrowFlames = T >= TL.arrowFire ? clamp((T - TL.arrowFire) / 1.4, 0, 1) : 0;
    } else if (T >= TL.release && T < TL.hit) { arrow.at((T - TL.release) / TL.flight); arrowFlames = 1.3; }
    else if (T >= TL.hit && T < TL.collapse + 1.5) { arrow.at(1); }
    else if (T >= TL.collapse + 1.5) arrow.hide();
    if (arrowFlames > 0.01) {
      pb.copy(arrow.head);
      const n = Math.max(1, Math.round(dt * 90 * arrowFlames * parts.amount)), fast = T >= TL.release;
      for (let i = 0; i < n; i++) {
        const u = i / n; if (haveLast && fast) pa.lerpVectors(lastHead, pb, u); else pa.copy(pb);
        parts.flame(pa.x + rnd(-0.4, 0.4), pa.y + rnd(-0.3, 0.3), pa.z + rnd(-0.4, 0.4), now - (1 - u) * dt, rnd(-0.8, 0.8), rnd(0.5, 2.5), rnd(-0.8, 0.8), rnd(0.45, 0.8), (fast ? 3.4 : 2.0 + arrowFlames) * rnd(0.8, 1.2), Math.random(), 1.25, 1.3, 1.2, 3);
        if (Math.random() < 0.5 * dt * 60 * 0.4) parts.spark(pa.x, pa.y, pa.z, now, rnd(-2, 2), rnd(-1, 3), rnd(-2, 2), rnd(0.7, 1.5), 2.4, 1.0, 0.3, 0.16, 1.2, 4, 0.14, Math.random(), 0, 1.2);
      }
      if (fast && Math.random() < dt * 14) parts.smoke(pb.x, pb.y, pb.z, now, rnd(-1, 1), rnd(0.5, 2), rnd(-1, 1), 3.2, 2.5, Math.random(), 0.22, 0.6);
      parts.flash(pb.x, pb.y, pb.z, now, 0.11, 1.6, 0.85, 0.3, (fast ? 11 : 5) * (0.6 + 0.4 * arrowFlames), 1.0, 1.0);
      lastHead.copy(pb); haveLast = true;
    } else haveLast = false;
    // ---- Ravana: shaken after the hit, burning from the strike point, collapsing, restoring
    const hit = T - TL.hit, cOut = ease(cycle(TL.collapse, TL.collapse + 3));
    rav.react = T >= TL.hit ? ease(hit / 0.6) * (1 - cOut) : 0;
    rav.recoil = T >= TL.hit ? (0.35 + 0.65 * Math.exp(-hit * 1.5)) * (1 - cOut) : 0;
    let L = 0, col = 0, cut = 1e9;
    if (T >= TL.hit) {
      const sp = fire.spreadSpeed;
      per.uBurn.value.w = restored || T < TL.restore ? hit * sp : 0;
      if (T < TL.collapse) L = lerp(0, 1.25, ease(hit / 4)) + 0.35 * ease((T - TL.hit - 3) / 7);
      else if (T < TL.collapse + TL.collapseLen) { const k = (T - TL.collapse) / TL.collapseLen; L = 1.6 + 0.5 * ease(k * 2); col = ease((T - TL.collapse) / 2) * (1 - 0.35 * ease((T - TL.collapse - 4) / 2)); }
      else { const a = T - (TL.collapse + TL.collapseLen); L = 2.1 * Math.exp(-a / 3.2); col = 0.65 * Math.exp(-a / 2.4); if (a > 16) { L = 0; col = 0; } }
    }
    fire.level = L; fire.column = col; per.uFire.value = clamp(L, 0, 1);
    // collapse / restore of the figure itself (dissolve + squash)
    let d = 2, sy = 1;
    if (T >= TL.collapse && T < TL.restore) { const k = ease((T - TL.collapse) / TL.collapseLen); d = lerp(1.25, -0.25, k); sy = 1 - 0.38 * k; }
    else if (T >= TL.restore && T < TL.restore + TL.restoreLen + 0.2) { const k = ease((T - TL.restore) / TL.restoreLen); d = lerp(-0.25, 1.35, k); sy = 1; }
    if (T >= TL.collapse && T < TL.restore + TL.restoreLen) { per.uDissolve.value = d; rav.root.scale.y = hs * sy; per.uHeight.value = H * sy; rav.collapse = clamp((T - TL.collapse) / TL.collapseLen, 0, 1) * (T < TL.restore ? 1 : 0); }
    // embers along the dissolve edge (burning away and re-forming)
    if (T >= TL.collapse && T < TL.restore + TL.restoreLen) {
      baseWorld(base); const y = base.y + d * H * sy, burning = T < TL.restore, rate = (burning ? 70 : 38) * parts.amount;
      fire.cutY = burning ? y + 3 : 1e9;
      if (y > base.y - 1 && y < base.y + H * 1.1) {
        let n = rate * dt + Math.random(); for (; n >= 1; n--) { const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * (burning ? 9 : 7), yy = y + rnd(-1, 1.5); parts.spark(base.x + Math.cos(a) * r, yy, base.z + Math.sin(a) * r, now, rnd(-2, 2), burning ? rnd(2, 7) : rnd(0.5, 3), rnd(-2, 2), rnd(1.6, 3.4), 2.4, 0.85, 0.2, rnd(0.16, 0.3), 0.8, burning ? -1 : -2.5, 0.1, Math.random(), calm() ? 0 : 6, 1.0); }
        if (burning && Math.random() < dt * 9) parts.flame(base.x + rnd(-6, 6), y, base.z + rnd(-6, 6), now, rnd(-1, 1), rnd(4, 9), rnd(-1, 1), rnd(1, 1.7), rnd(5, 9), Math.random(), 1.2, 1.8);
      }
    } else fire.cutY = 1e9;
    fire.update(T, now, dt, E.wind ? E.wind() : 0.3);
    // finish
    if (T >= TL.end + 0.1) finish();
  }

  return {
    start, update, reset, finish, TL,
    get T() { return T; }, get playing() { return playing; },
  };
}

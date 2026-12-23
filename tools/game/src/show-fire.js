// Ramlila show: the fire (owner: show agent). Flames, smoke and embers are spawned into the particle pools from emitters riding on the effigy's joints
// (heads, hands, elbows, chest...), each igniting when the fire front reaches it (distance from the arrow's strike point / spread speed). A few static
// lamps (chest, head level, base) carry the glow; their intensity follows the fire level. A separate column emitter makes the tower of flame at the base.
import * as THREE from "three";
import { rnd, clamp, lerp } from "./show-kit.js";

export function createFire(ctx, parts, lamps, bin) {
  const em = [];                               // {node, off:Vector3, w, kind, acc:[flame,smoke,ember], tIgn}
  const wp = new THREE.Vector3(), tmp = new THREE.Vector3(), strike = new THREE.Vector3(), base = new THREE.Vector3();
  let t0 = -1, wind = 0.3;
  const calm = () => !!ctx.calm, qf = () => parts.amount;
  const handles = [];
  const api = {
    level: 0, column: 0, spreadSpeed: 9, active: false, cutY: 1e9,
    attach(node, off, w, kind) { em.push({ node, off: new THREE.Vector3(off[0], off[1], off[2]), w, kind: kind || "body", acc: [Math.random(), Math.random(), Math.random()], tIgn: 1e9 }); },
    clear() { em.length = 0; },
    lights(positions) {                           // positions [{x,y,z,k,dist,glow}]: static lamps, off until the fire starts
      for (const p of positions) { const h = lamps && lamps.add({ position: new THREE.Vector3(p.x, p.y, p.z), color: 0xff7a2a, intensity: 1, distance: p.dist || 36, glow: p.glow || 6, flicker: 0.5 }); if (h) { h.setIntensity(0); handles.push({ h, k: p.k }); } }
      bin.add({ dispose() { for (const x of handles) x.h.dispose(); handles.length = 0; } });
    },
    // the arrow hits at show time `t` at world point p: every emitter learns when the front reaches it
    ignite(t, p, basePos) {
      t0 = t; strike.copy(p); base.copy(basePos); api.active = true;
      for (const e of em) { e.node.updateWorldMatrix(true, false); wp.copy(e.off).applyMatrix4(e.node.matrixWorld); e.tIgn = t + Math.max(0, wp.distanceTo(strike) - 2) / api.spreadSpeed; }
    },
    stop() { api.active = false; api.level = 0; api.column = 0; for (const e of em) e.tIgn = 1e9; for (const x of handles) x.h.setIntensity(0); },
    // call every frame while the show runs. T: show time, now: particle clock (absolute), dt, level: 0..2 overall intensity, scale: figure scale (flame size), ground: base y
    update(T, now, dt, wnd) {
      if (!api.active) return;
      wind = wnd == null ? wind : wnd;
      const L = api.level, q = qf();
      if (L > 0.01) for (const e of em) {
        if (T < e.tIgn) continue;
        const ramp = clamp((T - e.tIgn) / 1.5, 0, 1), lv = L * ramp * e.w;
        e.node.updateWorldMatrix(true, false); wp.copy(e.off).applyMatrix4(e.node.matrixWorld);
        if (wp.y > api.cutY) continue;
        // flames
        e.acc[0] += dt * 1.6 * lv * q;
        while (e.acc[0] >= 1) {
          e.acc[0] -= 1; const sz = (1.9 + Math.random() * 2.2) * (0.7 + 0.4 * Math.min(L, 1.6)) * (e.kind === "head" ? 1.2 : 1);
          parts.flame(wp.x + rnd(-0.8, 0.8), wp.y + rnd(-0.4, 0.6), wp.z + rnd(-0.8, 0.8), now - Math.random() * dt, rnd(-0.6, 0.6) + wind, rnd(3, 6.5), rnd(-0.6, 0.6), rnd(0.8, 1.4), sz, Math.random(), rnd(0.85, 1.25), rnd(1.5, 2.1));
        }
        // smoke
        e.acc[1] += dt * 0.55 * lv * q;
        while (e.acc[1] >= 1) { e.acc[1] -= 1; parts.smoke(wp.x + rnd(-1, 1), wp.y + rnd(0.5, 2), wp.z + rnd(-1, 1), now, rnd(-0.5, 0.5) + wind * 2.5, rnd(2.5, 5), rnd(-0.5, 0.5), rnd(4.5, 7), rnd(3.5, 6), Math.random(), rnd(0.28, 0.42), clamp(1 - Math.max(0, wp.y - base.y) / 40, 0.2, 1)); }
        // embers
        e.acc[2] += dt * 4.2 * lv * q;
        while (e.acc[2] >= 1) { e.acc[2] -= 1; parts.spark(wp.x + rnd(-1, 1), wp.y + rnd(-0.5, 1), wp.z + rnd(-1, 1), now - Math.random() * dt, rnd(-3, 3) + wind * 3, rnd(5, 12), rnd(-3, 3), rnd(2.4, 4.2), 2.4, 0.9, 0.22, rnd(0.18, 0.32), 0.75, -2.2, 0.12, Math.random(), calm() ? 0 : 6, 1.0); }
      }
      // the tower of flame: big flames boiling up from the plinth, only while `column` > 0
      const C = api.column;
      if (C > 0.01) {
        acc += dt * 7 * C * q;
        while (acc >= 1) {
          acc -= 1; const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 5.5 * (0.6 + 0.4 * Math.min(C, 1.5));
          parts.flame(base.x + Math.cos(a) * r, base.y + rnd(0, 6), base.z + Math.sin(a) * r, now, rnd(-1, 1) + wind * 1.5, rnd(8, 14), rnd(-1, 1), rnd(1.5, 2.3), rnd(6, 10) * (0.7 + 0.4 * Math.min(C, 1.6)), Math.random(), rnd(0.9, 1.3), rnd(1.7, 2.4), 0.7, 7);
        }
        accS += dt * 4 * C * q;
        while (accS >= 1) { accS -= 1; const a = Math.random() * Math.PI * 2, r = Math.random() * 5; parts.smoke(base.x + Math.cos(a) * r, base.y + rnd(6, 20), base.z + Math.sin(a) * r, now, rnd(-1, 1) + wind * 3, rnd(4, 8), rnd(-1, 1), rnd(6, 9), rnd(6, 10), Math.random(), 0.4, 0.8); }
        accE += dt * 30 * C * q;
        while (accE >= 1) { accE -= 1; const a = Math.random() * Math.PI * 2, r = Math.random() * 6; parts.spark(base.x + Math.cos(a) * r, base.y + rnd(0, 10), base.z + Math.sin(a) * r, now, rnd(-4, 4) + wind * 4, rnd(10, 22), rnd(-4, 4), rnd(3, 5.5), 2.6, 0.95, 0.24, rnd(0.2, 0.38), 0.6, -2.6, 0.18, Math.random(), calm() ? 0 : 5, 1.0); }
      }
      // lamps follow the fire level with a flicker
      const fl = 0.85 + 0.15 * Math.sin(now * 13.1) * Math.sin(now * 7.3);
      for (const x of handles) x.h.setIntensity(x.k * clamp(L, 0, 2.2) * fl * (0.8 + 0.4 * Math.min(1, C)));
    },
  };
  let acc = 0, accS = 0, accE = 0;
  return api;
}

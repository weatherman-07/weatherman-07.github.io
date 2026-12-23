// Ramlila show: fireworks (owner: show agent). A shell is a rising streak (its launch velocity is solved so it reaches the burst point exactly on time under
// the same drag/gravity the GPU integrates) followed by a burst recipe. Everything is written into the particle pools in one go with future start times, so
// there are no per-frame timers; only the `show:burst` event and the ambient flash hint are scheduled (hooks.at).
//   recipes: peony, chrysanthemum, willow, kamuro, ring, crackle, palm, multi (colour sectors + ring)
import { TAU, rnd, pick, clamp, lerp, sstep, mulberry } from "./show-kit.js";

export const PAL = { gold: 0xffb43c, red: 0xff2a3a, green: 0x2dff7a, blue: 0x2f7bff, violet: 0xa24bff, magenta: 0xff3cc8, cyan: 0x28e6ff, white: 0xfff0d8, orange: 0xff7a1c, lime: 0xb6ff2a, pink: 0xff7aa8 };
const FEST = [PAL.red, PAL.gold, PAL.green, PAL.blue, PAL.magenta, PAL.orange, PAL.cyan, PAL.violet, PAL.white, PAL.lime];
const HDR = 2.5;

// closed-form position under linear drag k and gravity g (m/s2, down): the same maths as the shaders
function posAt(p0, v0, dt, k, g, out) {
  const e = Math.exp(-k * dt), a = (1 - e) / k, gk = g / k;
  out[0] = p0[0] + v0[0] * a; out[1] = p0[1] - gk * dt + (v0[1] + gk) * a; out[2] = p0[2] + v0[2] * a; return out;
}
const _dir = [0, 0, 0];

export function createFireworks(ctx, parts, hooks) {
  const rgb = [0, 0, 0], P0 = [0, 0, 0], V0 = [0, 0, 0], Q = [0, 0, 0], _v = new ctx.THREE.Vector3();
  const qf = () => parts.scale * (ctx.calm ? 0.55 : 1);
  const calm = () => !!ctx.calm;
  const col = (hex, k = HDR) => parts.hex(hex, k, rgb);

  // fibonacci sphere direction i of n, rotated by (rotY, tilt) so successive bursts do not look alike
  const fib = (i, n, rot, out) => { const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.399963 + rot; out[0] = Math.cos(a) * r; out[1] = y; out[2] = Math.sin(a) * r; return out; };

  // speed that reaches radius R after life L under drag k
  const speedFor = (R, k, L) => (R * k) / (1 - Math.exp(-k * L));

  function sparkSphere(c, x, y, z, t0, o) {
    const n = Math.max(8, Math.round(o.n * qf())), rot = Math.random() * TAU, S = speedFor(o.R, o.k, o.L);
    for (let i = 0; i < n; i++) {
      fib(i, n, rot, _dir); const s = S * (1 - o.jit + Math.random() * o.jit * 2), cc = o.colorAt ? o.colorAt(_dir, i) : c; col(cc, o.hdr || HDR);
      parts.spark(x, y, z, t0, _dir[0] * s, _dir[1] * s, _dir[2] * s, o.L * (0.85 + Math.random() * 0.3), rgb[0], rgb[1], rgb[2], o.size, o.k, o.g, o.trail, Math.random(), calm() ? 0 : o.tw || 0, o.fade || 1.25);
    }
  }
  function flashes(x, y, z, t0, c, R, big = 1) {
    col(c, 1.4); parts.flash(x, y, z, t0, calm() ? 0.9 : 0.55, rgb[0], rgb[1], rgb[2], R * 1.5 * big, calm() ? 0.55 : 1.15, 2.2);
    parts.flash(x, y, z, t0, 0.2, 1.4, 1.35, 1.1, R * 0.55 * big, calm() ? 0.5 : 1.6, 1.2);
  }

  const RECIPE = {
    peony(c, x, y, z, t0, R) { sparkSphere(c[0], x, y, z, t0, { n: 170, R, k: 1.7, L: 2.5, g: 7, size: 0.42, trail: 0.24, jit: 0.06 }); sparkSphere(c[1] || PAL.white, x, y, z, t0, { n: 46, R: R * 0.42, k: 1.7, L: 2.3, g: 7, size: 0.3, trail: 0.16, jit: 0.1 }); },
    chrysanthemum(c, x, y, z, t0, R) { sparkSphere(c[0], x, y, z, t0, { n: 150, R: R * 1.05, k: 1.5, L: 3.1, g: 8, size: 0.36, trail: 0.6, jit: 0.07, tw: 15, fade: 1.0 }); sparkSphere(c[1] || PAL.white, x, y, z, t0, { n: 36, R: R * 0.5, k: 1.7, L: 2.4, g: 7, size: 0.3, trail: 0.3, jit: 0.1 }); },
    willow(c, x, y, z, t0, R) { sparkSphere(PAL.gold, x, y, z, t0, { n: 105, R: R * 0.7, k: 1.12, L: 4.6, g: 9.5, size: 0.5, trail: 1.5, jit: 0.1, tw: 9, fade: 0.95, hdr: 2.6 }); },
    kamuro(c, x, y, z, t0, R) { sparkSphere(PAL.gold, x, y, z, t0, { n: 70, R: R * 0.62, k: 1.0, L: 5.4, g: 10, size: 0.9, trail: 2.2, jit: 0.12, tw: 8, fade: 0.9, hdr: 2.8 }); },
    ring(c, x, y, z, t0, R) {
      const n = Math.max(24, Math.round(84 * qf())), S = speedFor(R, 2.0, 2.1), a = Math.random() * TAU, b = Math.random() * 1.2, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
      col(c[0]);
      for (let i = 0; i < n; i++) {
        const th = (i / n) * TAU, u = Math.cos(th), v = Math.sin(th), dx = u * ca - v * sa * cb, dy = v * sb, dz = u * sa + v * ca * cb, s = S * (0.97 + Math.random() * 0.06);
        parts.spark(x, y, z, t0, dx * s, dy * s, dz * s, 2.0, rgb[0], rgb[1], rgb[2], 0.46, 2.0, 4, 0.2, Math.random(), 0, 1.3);
      }
      sparkSphere(c[1] || PAL.white, x, y, z, t0, { n: 26, R: R * 0.3, k: 1.8, L: 1.8, g: 5, size: 0.28, trail: 0.12, jit: 0.2 });
    },
    crackle(c, x, y, z, t0, R) {
      sparkSphere(c[0], x, y, z, t0, { n: 100, R, k: 1.7, L: 1.7, g: 5, size: 0.36, trail: 0.2, jit: 0.07, fade: 1.8, tw: 20 });
      if (calm()) return;
      const pops = Math.round(34 * qf()), S = speedFor(R, 1.7, 1.7);
      for (let i = 0; i < pops; i++) {
        const dl = 0.7 + Math.random() * 1.8, cs = Math.random() * TAU, ct = Math.random() * 2 - 1, sr = Math.sqrt(1 - ct * ct);
        P0[0] = x; P0[1] = y; P0[2] = z; V0[0] = Math.cos(cs) * sr * S * 0.9; V0[1] = ct * S * 0.9; V0[2] = Math.sin(cs) * sr * S * 0.9; posAt(P0, V0, dl, 1.7, 5, Q);
        const tt = t0 + dl; col(PAL.white, 2.8);
        for (let k = 0; k < 4; k++) { const a = Math.random() * TAU, el = Math.random() * 2 - 1, r = Math.sqrt(1 - el * el), s = 5 + Math.random() * 5; parts.spark(Q[0], Q[1], Q[2], tt, Math.cos(a) * r * s, el * s, Math.sin(a) * r * s, 0.3, rgb[0], rgb[1], rgb[2], 0.22, 3, 4, 0.1, Math.random(), 0, 1.0); }
        parts.flash(Q[0], Q[1], Q[2], tt, 0.16, 1.4, 1.3, 1.0, 3.2, 1.0, 1.2);
      }
    },
    palm(c, x, y, z, t0, R) {
      const n = Math.max(7, Math.round(11 * qf())), rot = Math.random() * TAU, S = R * 1.55;
      for (let i = 0; i < n; i++) {
        const a = rot + (i / n) * TAU + (Math.random() - 0.5) * 0.25, ph = 0.95 + Math.random() * 0.4, sp = Math.sin(ph), s = S * (0.9 + Math.random() * 0.2);
        const vx = Math.cos(a) * sp * s, vy = Math.cos(ph) * s * 0.9 + 4, vz = Math.sin(a) * sp * s; col(i % 2 ? PAL.gold : c[0], 2.6);
        parts.spark(x, y, z, t0, vx, vy, vz, 3.0, rgb[0], rgb[1], rgb[2], 0.75, 0.42, 9.5, 1.7, Math.random(), calm() ? 0 : 6, 1.0);
        P0[0] = x; P0[1] = y; P0[2] = z; V0[0] = vx; V0[1] = vy; V0[2] = vz; posAt(P0, V0, 2.25, 0.42, 9.5, Q);
        const m = Math.round(9 * qf()); col(PAL.white, 2.3);
        for (let k = 0; k < m; k++) { const aa = Math.random() * TAU, el = Math.random() * 2 - 1, r = Math.sqrt(1 - el * el), s2 = 6 + Math.random() * 6; parts.spark(Q[0], Q[1], Q[2], t0 + 2.25, Math.cos(aa) * r * s2, el * s2, Math.sin(aa) * r * s2, 1.0, rgb[0], rgb[1], rgb[2], 0.26, 2.2, 7, 0.25, Math.random(), calm() ? 0 : 12, 1.2); }
      }
    },
    multi(c, x, y, z, t0, R) {
      const A = c[0], B = c[1] || PAL.cyan, C = c[2] || PAL.gold;
      sparkSphere(A, x, y, z, t0, { n: 160, R, k: 1.7, L: 2.5, g: 7, size: 0.42, trail: 0.26, jit: 0.06, colorAt: (d) => (d[1] > 0.32 ? A : d[1] < -0.32 ? B : C) });
      sparkSphere(PAL.white, x, y, z, t0, { n: 34, R: R * 0.4, k: 1.7, L: 2.2, g: 7, size: 0.28, trail: 0.15, jit: 0.1 });
    },
  };

  // choose colours for a recipe
  const colors = (type) => {
    if (type === "willow" || type === "kamuro") return [PAL.gold];
    const a = pick(FEST); let b = pick(FEST); if (b === a) b = PAL.white; let c = pick(FEST); if (c === a || c === b) c = PAL.gold;
    return [a, b, c];
  };

  // launch one shell. o: from [x,y,z], to [x,y,z] burst point, t launch time, type, size R (m), rise seconds
  function shell(o) {
    const [fx, fy, fz] = o.from, [bx, by, bz] = o.to, Tb = o.rise || clamp(1.3 + (by - fy) * 0.0085, 1.35, 2.3), k = 0.22, g = 9.8, e1 = (1 - Math.exp(-k * Tb)) / k;
    const vx = (bx - fx) / e1, vz = (bz - fz) / e1, vy = (by - fy + (g / k) * Tb) / e1 - g / k;
    const t = o.t, tb = t + Tb, type = o.type || "peony", c = o.colors || colors(type), R = o.R || 22;
    // tracer: a warm streak that rises and dims at the top
    parts.hex(0xffc060, 2.2, rgb);
    parts.spark(fx, fy, fz, t, vx, vy, vz, Tb, rgb[0], rgb[1], rgb[2], 0.34, k, g, 0.55, Math.random(), 0, 0.5);
    // sputter along the climb
    const ns = Math.round(12 * qf()); parts.hex(0xff8a30, 1.7, rgb);
    for (let i = 0; i < ns; i++) { const dl = 0.12 + Math.random() * (Tb - 0.2); P0[0] = fx; P0[1] = fy; P0[2] = fz; V0[0] = vx; V0[1] = vy; V0[2] = vz; posAt(P0, V0, dl, k, g, Q); parts.spark(Q[0], Q[1], Q[2], t + dl, (Math.random() - 0.5) * 3, -2 - Math.random() * 3, (Math.random() - 0.5) * 3, 0.5 + Math.random() * 0.3, rgb[0], rgb[1], rgb[2], 0.13, 1.5, 6, 0.14, Math.random(), 0, 1.4); }
    parts.flash(fx, fy + 1, fz, t, 0.4, 1.4, 0.85, 0.3, 7, 1.0, 1.5);
    // burst
    RECIPE[type] ? RECIPE[type](c, bx, by, bz, tb, R) : RECIPE.peony(c, bx, by, bz, tb, R);
    flashes(bx, by, bz, tb, c[0], R);
    hooks.at(t, () => hooks.emit("show:launch", { x: fx, y: fy, z: fz, bx, by, bz, delay: Tb }));
    hooks.at(tb, () => { hooks.emit("show:burst", { x: bx, y: by, z: bz, color: c[0], size: R, kind: type }); hooks.flash(clamp(0.18 + R / 70, 0.15, 0.6), c[0]); });
    return tb;
  }

  // a headburst / fireball for the effigy: peony in the head's colour with a big flash (no rising shell)
  function burstAt(x, y, z, t0, hex, R, type = "peony") {
    const c = [hex, PAL.white, PAL.gold]; RECIPE[type](c, x, y, z, t0, R); flashes(x, y, z, t0, hex, R, 1.4);
    hooks.at(t0, () => { hooks.emit("show:burst", { x, y, z, color: hex, size: R, kind: type }); hooks.flash(clamp(0.25 + R / 60, 0.2, 0.7), hex); });
  }

  // ------------------------------------------------------------------------------------------------ the display
  // opts: t0 (show time the sky display starts), dur (s), arena {x,z,halfL,halfW}, bounds R, intensity 0..1 (daylight cuts it), seed
  // plan() returns the number of shells scheduled; every shell is spawned just before its launch (hooks.at) with targets chosen then, so the burst
  // positions follow where the player is looking.
  function display(o) {
    const rng = mulberry(o.seed || ((Math.random() * 1e9) | 0)), A = o.arena, WR = o.bounds || 150, I = clamp(o.intensity == null ? 1 : o.intensity, 0.1, 1) * (ctx.calm ? 0.5 : 1);
    const cam = ctx.camera, fwd = { x: 0, z: -1 }, camPos = cam.position;
    const heightAt = (x, z) => (ctx.world && ctx.world.heightAt ? ctx.world.heightAt(x, z) : 0);
    const types = [["peony", 5], ["chrysanthemum", 3], ["ring", 3], ["multi", 3], ["crackle", 2.5], ["palm", 2], ["willow", 2.2], ["kamuro", 1]];
    const sumW = types.reduce((a, b) => a + b[1], 0);
    const pickType = (early) => { let r = rng() * sumW; if (early) r = rng() * 11; for (const [n, w] of types) { r -= w; if (r <= 0) return n; } return "peony"; };
    const sizeOf = (type) => ({ peony: 24, chrysanthemum: 28, ring: 20, multi: 26, crackle: 22, palm: 26, willow: 30, kamuro: 36 }[type] || 22) * (0.8 + rng() * 0.45);
    let n = 0;
    const launch = (t, kind, bigger = 1) => {
      hooks.at(t - 0.02, () => {
        // where is the player looking right now?
        cam.getWorldDirection(_v); const fl = Math.hypot(_v.x, _v.z) || 1; fwd.x = _v.x / fl; fwd.z = _v.z / fl;
        const type = kind || pickType(t - o.t0 < 8), R = sizeOf(type) * bigger;
        let fx, fz, bx, bz, by;
        const r = rng();
        if (r < 0.3) {                                    // from the maidan itself, angled out over the city
          const a = rng() * TAU, rr = 0.25 + 0.55 * rng();
          fx = A.x + Math.cos(a) * A.halfL * rr * 0.8; fz = A.z + Math.sin(a) * A.halfW * rr; const out = Math.atan2(fz - A.z, fx - A.x) + (rng() - 0.5) * 0.9, dd = 25 + rng() * 70;
          bx = fx + Math.cos(out) * dd; bz = fz + Math.sin(out) * dd;
        } else if (r < 0.62) {                            // around the city
          const a = rng() * TAU, rr = (0.35 + 0.6 * rng()) * WR;
          fx = Math.cos(a) * rr; fz = Math.sin(a) * rr; bx = fx + (rng() - 0.5) * 30; bz = fz + (rng() - 0.5) * 30;
        } else {                                          // in front of the player, wherever they face
          const ang = (rng() - 0.5) * 2.0, c = Math.cos(ang), s = Math.sin(ang), dx = fwd.x * c - fwd.z * s, dz = fwd.x * s + fwd.z * c, dd = 85 + rng() * 110;
          bx = camPos.x + dx * dd; bz = camPos.z + dz * dd; fx = bx + (rng() - 0.5) * 40; fz = bz + (rng() - 0.5) * 40;
        }
        const lim = WR * 1.05, lr = Math.hypot(fx, fz); if (lr > lim) { fx *= lim / lr; fz *= lim / lr; }
        const gy = heightAt(fx, fz); by = Math.max(gy, heightAt(bx, bz)) + 58 + rng() * 52;
        shell({ from: [fx, gy + 0.5, fz], to: [bx, by, bz], t, type, R });
      });
      n++;
    };
    // phases: [duration s, shells per second]
    const phases = [[5, 0.8], [18, 1.5], [20, 2.2], [8, 3.4]];
    let t = o.t0 + 0.4;
    for (const [d, rate] of phases) { const end = t + d * Math.min(1, o.dur / 51); const step = 1 / (rate * I); while (t < end && t < o.t0 + o.dur - 7) { launch(t); t += step * (0.65 + rng() * 0.7); } t = end; }
    // finale: a barrage, then the golden curtain
    const f0 = Math.min(t, o.t0 + o.dur - 7.5), nf = Math.round((ctx.calm ? 10 : 22) * Math.max(0.35, I));
    for (let i = 0; i < nf; i++) launch(f0 + i * 0.22 + rng() * 0.1, i % 5 === 4 ? "crackle" : i % 3 === 0 ? "multi" : "peony", 1.15);
    const cu = f0 + nf * 0.22 + 0.6; for (let i = 0; i < Math.round(8 * Math.max(0.4, I)); i++) launch(cu + i * 0.1, "willow", 1.25);
    return n;
  }
  return { shell, burstAt, display, RECIPE, PAL, FEST, posAt };
}

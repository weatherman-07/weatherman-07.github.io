// The look model: maps the world clock (ctx.clock: hour + smoothed weather) to one flat set of colours and numbers that every part of the
// atmosphere reads (sky, fog, lights, grade, rain...). Pure data: no scene access.
//   1. `sample(hour, out)`  interpolates the per-time-of-day palettes (keyframes sit on the clock's preset hours plus a few helpers, so
//      "jump to dawn" lands exactly on the designed dawn and everything in between is a smooth blend, cyclic over 24 h)
//   2. `shade(P, clk)`      then bends that palette with the weather: overcast greys the day sky and dims the sun, rain darkens,
//      fog thickens and whitens, clear nights get more stars and a brighter moon. At night + storm it is the original moody look.
import * as THREE from "three";

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// sRGB hex (converted to linear by THREE.Color) or a raw linear [r,g,b] triple (used for grade tints and rain ambient)
export const COLS = ["zenith", "mid", "horizon", "ground", "glow", "cloudDark", "cloudLit", "sun", "sunKey", "moonKey", "hemiSky", "hemiGround", "rainAmb", "shadowTint", "highTint"];
export const NUMS = ["sunI", "moonI", "hemiI", "fogD", "exposure", "bloom", "bloomThr", "vig", "grain", "sat", "con", "lift", "stars", "starDens", "hzBoost", "mist", "fogK", "twi", "moonSize", "glowAmt"];

const mk = (h, o) => {
  const k = { h };
  for (const n of COLS) k[n] = Array.isArray(o[n]) ? new THREE.Color().setRGB(o[n][0], o[n][1], o[n][2]) : new THREE.Color(o[n]);
  for (const n of NUMS) k[n] = o[n];
  return k;
};
export const blank = () => mk(0, Object.fromEntries([...COLS.map((n) => [n, 0]), ...NUMS.map((n) => [n, 0])]));

const MOON = 0x8fa6d6;
const N = { sunI: 0, moonI: 0, hemiI: 1, fogD: 0.006, exposure: 1, bloom: 0.4, bloomThr: 1.0, vig: 0.4, grain: 0.02, sat: 1.1, con: 0.3, lift: 0.004, stars: 0, starDens: 0.028, hzBoost: 1, mist: 0.5, fogK: 0.03, twi: 0, moonSize: 1, glowAmt: 1 };
const NIGHT_TINT = { shadowTint: [0.84, 1.0, 1.1], highTint: [1.12, 1.0, 0.84] };

// hours: 0 midnight, 5.75 dawn, 8.5 morning, 12.5 noon, 15.5 afternoon, 17.85 sunset, 19.5 evening, 21.75 night (the clock's presets) + helpers
const KEYS = [
  mk(0, { ...N, ...NIGHT_TINT, zenith: 0x03061a, mid: 0x0b1838, horizon: 0x16384f, ground: 0x05090c, glow: 0x142638, cloudDark: 0x070c18, cloudLit: 0x28395e,
    sun: 0xffb070, sunKey: 0xffb070, moonKey: MOON, hemiSky: 0x587ab8, hemiGround: 0x1a2220, rainAmb: [0.17, 0.22, 0.32],
    moonI: 3.2, hemiI: 1.05, fogD: 0.0092, exposure: 1.0, bloom: 0.55, vig: 0.5, grain: 0.03, sat: 1.12, con: 0.32, lift: 0.006, stars: 1, starDens: 0.05, hzBoost: 1.35, mist: 0.75, moonSize: 1.25, glowAmt: 0.6 }),
  mk(4.6, { ...N, shadowTint: [0.9, 0.97, 1.08], highTint: [1.1, 1.0, 0.9], zenith: 0x070d2c, mid: 0x1c2c5c, horizon: 0x4a5a86, ground: 0x0b0e18, glow: 0x8a4a58, cloudDark: 0x141830, cloudLit: 0x5a5a88,
    sun: 0xffb88a, sunKey: 0xffb88a, moonKey: 0x9aa8d8, hemiSky: 0x6068a6, hemiGround: 0x1e1c26, rainAmb: [0.3, 0.3, 0.4],
    sunI: 3.2, moonI: 2.4, hemiI: 1.05, fogD: 0.0085, exposure: 1.02, bloom: 0.55, vig: 0.48, grain: 0.028, sat: 1.12, con: 0.3, lift: 0.005, stars: 0.6, starDens: 0.04, hzBoost: 1.25, mist: 1.0, fogK: 0.05, twi: 0.5, moonSize: 1.3, glowAmt: 0.9 }),
  mk(5.75, { ...N, shadowTint: [0.95, 0.93, 1.08], highTint: [1.1, 1.0, 0.88], zenith: 0x34478f, mid: 0xd98aa6, horizon: 0xffbf86, ground: 0x3a2c22, glow: 0xff9d52, cloudDark: 0x7b5578, cloudLit: 0xffc7a0,
    sun: 0xffc890, sunKey: 0xffb88a, moonKey: 0x9aa8d8, hemiSky: 0x9aa0d8, hemiGround: 0x5a4632, rainAmb: [0.55, 0.45, 0.4],
    sunI: 4.2, hemiI: 1.0, fogD: 0.0062, exposure: 1.08, bloom: 0.5, vig: 0.4, grain: 0.02, sat: 1.2, con: 0.26, lift: 0.004, stars: 0.1, hzBoost: 1.12, mist: 1.5, fogK: 0.07, twi: 1.0, glowAmt: 1 }),
  mk(6.4, { ...N, shadowTint: [0.95, 0.96, 1.07], highTint: [1.1, 1.0, 0.9], zenith: 0x3f66b8, mid: 0xeaa6a0, horizon: 0xffd29a, ground: 0x4a3a2a, glow: 0xffb468, cloudDark: 0x9a7080, cloudLit: 0xffdcb0,
    sun: 0xffd9a0, sunKey: 0xffd4a0, moonKey: 0x9aa8d8, hemiSky: 0xa8b8e0, hemiGround: 0x6a5a3e, rainAmb: [0.5, 0.45, 0.42],
    sunI: 4.6, hemiI: 0.9, fogD: 0.0055, exposure: 1.05, bloom: 0.5, vig: 0.38, grain: 0.018, sat: 1.18, con: 0.27, lift: 0.004, hzBoost: 1.1, mist: 1.2, fogK: 0.06, twi: 0.7, glowAmt: 1 }),
  mk(8.5, { ...N, shadowTint: [0.94, 0.99, 1.06], highTint: [1.06, 1.0, 0.93], zenith: 0x2d6fd6, mid: 0x74b0ec, horizon: 0xd6ecf6, ground: 0x58503a, glow: 0xffe6b0, cloudDark: 0x8fa6c4, cloudLit: 0xfff4e0,
    sun: 0xfff0cc, sunKey: 0xffefd0, moonKey: 0x9aa8d8, hemiSky: 0x8ec0f8, hemiGround: 0x6a5c3e, rainAmb: [0.42, 0.46, 0.52],
    sunI: 4.4, hemiI: 0.65, fogD: 0.0034, exposure: 0.95, bloom: 0.22, bloomThr: 1.3, vig: 0.3, grain: 0.015, sat: 1.15, con: 0.28, lift: 0.003, mist: 0.38, fogK: 0.04, glowAmt: 0.6 }),
  mk(12.5, { ...N, shadowTint: [0.94, 0.99, 1.06], highTint: [1.05, 1.0, 0.95], zenith: 0x1558c4, mid: 0x3f88e0, horizon: 0xbcdcf4, ground: 0x585244, glow: 0xfff4d8, cloudDark: 0x8aa0c0, cloudLit: 0xffffff,
    sun: 0xfffaf0, sunKey: 0xfffaf0, moonKey: 0x9aa8d8, hemiSky: 0x7db2f4, hemiGround: 0x5c5646, rainAmb: [0.42, 0.46, 0.52],
    sunI: 4.7, hemiI: 0.55, fogD: 0.0024, exposure: 0.9, bloom: 0.15, bloomThr: 1.4, vig: 0.25, grain: 0.012, sat: 1.15, con: 0.3, lift: 0.002, mist: 0.12, fogK: 0.03, glowAmt: 0.35 }),
  mk(15.5, { ...N, shadowTint: [0.93, 0.97, 1.06], highTint: [1.08, 1.0, 0.9], zenith: 0x2662c2, mid: 0x6a9ee0, horizon: 0xf0dcc0, ground: 0x5a4c38, glow: 0xffcc88, cloudDark: 0x9aa4bc, cloudLit: 0xfff0dc,
    sun: 0xffe8c0, sunKey: 0xffe0b0, moonKey: 0x9aa8d8, hemiSky: 0x88b0e8, hemiGround: 0x70583c, rainAmb: [0.45, 0.45, 0.5],
    sunI: 4.4, hemiI: 0.6, fogD: 0.003, exposure: 0.95, bloom: 0.2, bloomThr: 1.3, vig: 0.3, grain: 0.014, sat: 1.18, con: 0.3, lift: 0.003, mist: 0.2, twi: 0.1, glowAmt: 0.7 }),
  mk(17.85, { ...N, shadowTint: [0.9, 0.92, 1.1], highTint: [1.15, 1.0, 0.8], zenith: 0x252a78, mid: 0xc2506a, horizon: 0xff8a40, ground: 0x3a2418, glow: 0xff6a28, cloudDark: 0x5a2848, cloudLit: 0xff9a60,
    sun: 0xff8a40, sunKey: 0xff9a50, moonKey: 0x9aa8d8, hemiSky: 0x7a6aa8, hemiGround: 0x5a3a2a, rainAmb: [0.5, 0.35, 0.3],
    sunI: 5.5, hemiI: 0.9, fogD: 0.0055, exposure: 1.0, bloom: 0.6, vig: 0.45, grain: 0.02, sat: 1.22, con: 0.3, lift: 0.004, hzBoost: 1.1, mist: 0.5, fogK: 0.05, twi: 1.0, glowAmt: 1.2 }),
  mk(18.7, { ...N, shadowTint: [0.88, 0.92, 1.12], highTint: [1.15, 1.0, 0.82], zenith: 0x151a58, mid: 0x6a3a78, horizon: 0xc8585a, ground: 0x1a1218, glow: 0xff5a40, cloudDark: 0x3a2050, cloudLit: 0xc86a86,
    sun: 0xff7a50, sunKey: 0xff8a50, moonKey: 0x9aa8d8, hemiSky: 0x5a4a90, hemiGround: 0x2a1e26, rainAmb: [0.35, 0.28, 0.35],
    moonI: 2.4, hemiI: 1.0, fogD: 0.0066, exposure: 1.0, bloom: 0.55, vig: 0.47, grain: 0.025, sat: 1.18, con: 0.3, lift: 0.005, stars: 0.25, starDens: 0.035, hzBoost: 1.2, mist: 0.6, fogK: 0.04, twi: 0.8, moonSize: 1.25, glowAmt: 1.0 }),
  mk(19.5, { ...N, shadowTint: [0.86, 0.95, 1.12], highTint: [1.14, 1.0, 0.84], zenith: 0x0d1038, mid: 0x2a2c70, horizon: 0x5a4a8e, ground: 0x120e1c, glow: 0x9a4a86, cloudDark: 0x1c1a44, cloudLit: 0x5a4a8a,
    sun: 0xff7a50, sunKey: 0xff8a50, moonKey: 0x9aa8d8, hemiSky: 0x4a4a90, hemiGround: 0x201a2a, rainAmb: [0.25, 0.25, 0.35],
    moonI: 2.8, hemiI: 1.05, fogD: 0.0078, exposure: 1.02, bloom: 0.55, vig: 0.5, grain: 0.028, sat: 1.15, con: 0.31, lift: 0.006, stars: 0.6, starDens: 0.04, hzBoost: 1.3, mist: 0.65, fogK: 0.035, twi: 0.3, moonSize: 1.3, glowAmt: 0.8 }),
  mk(21.75, { ...N, ...NIGHT_TINT, zenith: 0x060a22, mid: 0x0f2248, horizon: 0x1b4352, ground: 0x070c10, glow: 0x3c1e0a, cloudDark: 0x090f1e, cloudLit: 0x2a3b5c,
    sun: 0xffb070, sunKey: 0xffb070, moonKey: MOON, hemiSky: 0x5a78b8, hemiGround: 0x1c2420, rainAmb: [0.17, 0.22, 0.32],
    moonI: 3.0, hemiI: 1.05, fogD: 0.0092, exposure: 1.0, bloom: 0.55, vig: 0.5, grain: 0.03, sat: 1.12, con: 0.32, lift: 0.006, stars: 1, starDens: 0.04, hzBoost: 1.35, mist: 0.75, moonSize: 1.2, glowAmt: 0.85 }),
];
KEYS.push({ ...KEYS[0], h: 24 });                       // wrap

const lerpInto = (out, A, B, t) => { for (const n of COLS) out[n].copy(A[n]).lerp(B[n], t); for (const n of NUMS) out[n] = lerp(A[n], B[n], t); };

export function createLook() {
  const tmp = new THREE.Color(), cool = new THREE.Color(0.8, 0.86, 1.0), milky = new THREE.Color();
  const lum = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  // c -> grey of the same luminance, blended by amt (grey tinted a touch cool)
  const toGrey = (c, amt, mul = 0.95) => { if (amt <= 0) return; const l = lum(c) * mul; tmp.setRGB(l * 0.95, l * 0.99, l * 1.05); c.lerp(tmp, amt); };

  return {
    // palette for a clock hour (0..24): cyclic blend of the two surrounding keyframes
    sample(hour, out) {
      const h = ((hour % 24) + 24) % 24;
      let i = 0; while (i < KEYS.length - 2 && h >= KEYS[i + 1].h) i++;
      const A = KEYS[i], B = KEYS[i + 1], t = clamp((h - A.h) / Math.max(1e-4, B.h - A.h), 0, 1), s = t * t * (3 - 2 * t);
      lerpInto(out, A, B, 0.5 * t + 0.5 * s);
      return out;
    },
    // bend the palette with the weather (clk.rain/cloud/fog/overcast are already smoothed by the clock)
    shade(P, clk) {
      const dayF = clk.daylight, ov = clk.overcast, rn = clk.rain, cl = clk.cloud, fg = clk.fog;
      const fogAmt = sstep(0.25, 1.0, fg), storminess = clamp(cl * 0.55 + rn * 0.45, 0, 1);
      // day: clouds + rain grey out the sky and dim the sun; fog turns everything milky
      const grey = dayF * clamp(ov * 1.05, 0, 1) * 0.82;
      for (const n of ["zenith", "mid", "horizon", "cloudLit", "ground"]) toGrey(P[n], grey, n === "zenith" ? 0.78 : 0.95);
      toGrey(P.cloudDark, grey * 0.9, 0.7);
      P.cloudDark.multiplyScalar(1 - 0.42 * storminess * dayF); P.zenith.multiplyScalar(1 - 0.3 * rn * dayF); P.mid.multiplyScalar(1 - 0.22 * rn * dayF);
      P.sunKey.lerp(cool, 0.55 * ov); P.sun.lerp(cool, 0.3 * ov);
      P.sunI *= 1 - 0.74 * ov; P.moonI *= 1 + 0.2 * (1 - ov);
      P.hemiI *= 1 + 0.55 * ov * dayF; P.exposure *= 1 + (0.12 * ov - 0.07 * rn) * dayF; P.sat *= 1 - 0.16 * ov * dayF; P.bloom *= 1 - 0.3 * ov * dayF;
      P.hemiSky.lerp(cool, 0.35 * ov * dayF); P.glowAmt *= 1 - 0.7 * ov;
      // fog weather: dense, uniform, milky
      if (fogAmt > 0) {
        const l = Math.max(lum(P.horizon), 0.02);
        milky.setRGB(l * 1.05, l * 1.08, l * 1.12).multiplyScalar(lerp(1.35, 1.0, dayF)); P.horizon.lerp(milky, 0.8 * fogAmt);
        for (const n of ["zenith", "mid"]) P[n].lerp(milky, 0.55 * fogAmt); P.cloudLit.lerp(milky, 0.4 * fogAmt);
        P.hzBoost = lerp(P.hzBoost, 1.0, fogAmt); P.fogK = lerp(P.fogK, 0.014, fogAmt); P.mist *= 1 + 0.9 * fogAmt;
        P.sunI *= 1 - 0.35 * fogAmt; P.stars *= 1 - 0.7 * fogAmt;
      }
      P.fogD *= (1 + 0.42 * rn) * (1 + 4.6 * Math.pow(fogAmt, 1.2));
      P.fogD = Math.min(P.fogD, 0.034);
      return P;
    },
    // visible-cover for the cloud shader from the cloud amount (night storm = the original 0.62)
    cover(clk) { return clamp(0.12 + 0.5 * clk.cloud + 0.12 * clk.cloud * clk.daylight + 0.1 * (1 - clk.cloud) * clk.daylight, 0.1, 0.78); },
  };
}

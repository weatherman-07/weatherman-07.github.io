// Time-of-day activity curves for the ambience, the clock events and the music (owner: audio agent). Every curve is a pure function of
// the clock hour (0..24, circular) built from smooth segments, so levels crossfade continuously through the day and nothing ever
// jumps at a phase boundary. Values are 0..1 "how active is this" multipliers; weather scales them in the layers that use them.
import { clamp } from "./audio-util.js";

const seg = (a, b, h) => { const u = clamp((h - a[0]) / (b[0] - a[0] || 1), 0, 1); return a[1] + (b[1] - a[1]) * u * u * (3 - 2 * u); };
// smooth curve through [hour, value] points sorted by hour; wraps around midnight (the ends are mirrored one day away)
export function curve(h, pts) {
  h = ((h % 24) + 24) % 24; const n = pts.length;
  if (h <= pts[0][0]) return seg([pts[n - 1][0] - 24, pts[n - 1][1]], pts[0], h);
  for (let i = 1; i < n; i++) if (h <= pts[i][0]) return seg(pts[i - 1], pts[i], h);
  return seg(pts[n - 1], [pts[0][0] + 24, pts[0][1]], h);
}

export const DAY = {
  // birds: a dawn chorus from about 4:30, strong through the morning, a thin hot noon, a little evening revival, silent by 19:15
  bird: (h) => curve(h, [[4.5, 0], [5.25, 0.35], [6, 0.9], [6.75, 1], [8.5, 0.85], [10, 0.55], [11.5, 0.2], [13, 0.1], [14.5, 0.2], [16.5, 0.5], [17.5, 0.55], [18.5, 0.3], [19.25, 0]]),
  // how many voices / species sing together (the "richness" of the chorus): full at dawn and early morning
  chorus: (h) => curve(h, [[4.6, 0], [5.3, 0.5], [6, 1], [7, 1], [8.5, 0.6], [10, 0.3], [12, 0.1], [15, 0.15], [17, 0.35], [18.4, 0.2], [19, 0]]),
  cicada: (h) => curve(h, [[10.5, 0], [11.7, 0.5], [12.8, 0.9], [13.7, 1], [15, 1], [16.2, 0.6], [17, 0.15], [17.6, 0]]),
  cricket: (h) => curve(h, [[0, 1], [4.6, 0.95], [5.5, 0.45], [6.2, 0.08], [6.8, 0], [17.4, 0], [18.1, 0.35], [18.8, 0.85], [19.5, 1], [24, 1]]),
  frog: (h) => curve(h, [[0, 1], [4.5, 0.8], [5.6, 0.2], [6.3, 0], [17.8, 0], [18.5, 0.4], [19.3, 1], [24, 1]]),
  owl: (h) => curve(h, [[0, 1], [3.5, 1], [4.6, 0.45], [5.4, 0], [20.8, 0], [21.8, 0.5], [22.7, 1], [24, 1]]),
  dog: (h) => curve(h, [[0, 1], [3, 0.8], [4.4, 0.3], [5, 0], [21.5, 0], [22.5, 0.4], [23.2, 1], [24, 1]]),
  // music moods: sparse and soft in the deep night, warm around dusk (a smaller, gentler glow at dawn)
  sparse: (h) => curve(h, [[0, 1], [3.8, 0.9], [5, 0.2], [6, 0], [21, 0], [22, 0.5], [23, 0.9], [24, 1]]),
  warm: (h) => curve(h, [[0, 0], [4.8, 0], [5.6, 0.35], [6.4, 0.35], [7.4, 0], [16.4, 0], [17.4, 0.8], [18.2, 1], [19.2, 0.8], [20.6, 0.25], [21.6, 0], [24, 0]]),
};

// Raga time theory, loosely: Bhairav greets the dawn, a bright major colour (Bilawal) belongs to the daylight hours, Yaman to the evening,
// Malkauns to the deep night. Returns weights; the music picks one per phrase.
export const RAGA_AT = {
  bhairav: (h) => curve(h, [[0, 0], [4.4, 0.2], [5.2, 0.9], [6.5, 1], [8, 0.6], [9.5, 0.15], [10.5, 0], [24, 0]]),
  bilawal: (h) => curve(h, [[0, 0], [7, 0.1], [8.5, 0.7], [10.5, 1], [15.5, 1], [17, 0.4], [18, 0], [24, 0]]),
  yaman: (h) => curve(h, [[0, 0], [16.5, 0], [17.5, 0.7], [18.5, 1], [20.5, 0.9], [22, 0.5], [23, 0.15], [24, 0]]),
  malkauns: (h) => curve(h, [[0, 1], [3.5, 0.9], [4.7, 0.3], [5.4, 0], [20.8, 0], [22, 0.5], [23, 0.9], [24, 1]]),
};
export function pickRaga(h, rand = Math.random) {
  let sum = 0; const w = []; for (const k in RAGA_AT) { const v = RAGA_AT[k](h) + 0.02; w.push([k, v]); sum += v; }
  let r = rand() * sum; for (const [k, v] of w) { r -= v; if (r <= 0) return k; }
  return "yaman";
}

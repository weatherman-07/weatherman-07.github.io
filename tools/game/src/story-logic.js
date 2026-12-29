// Story mode (owner: story agent): the rules of the three activities (tail, bells, rickshaw run). Pure, so node can test them.
// None of them can be lost for good: every failure restarts the activity and each repeat is kinder than the last.

// ---------------------------------------------------------------- following Baba Sahaj
export const TAIL_SPEED = 1.7;
const LOOKS = [14, 30];                 // metres along the path where he stops and looks back
const LOOK_TIME = 1.8;

export function pathLength(path) {
  let l = 0;
  for (let i = 1; i < path.length; i++) l += Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z);
  return l;
}
export function pathAt(path, s, out = {}) {
  let left = Math.max(0, s);
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], d = Math.hypot(b.x - a.x, b.z - a.z);
    if (left <= d || i === path.length - 1) {
      const k = d ? Math.min(1, left / d) : 0;
      out.x = a.x + (b.x - a.x) * k; out.z = a.z + (b.z - a.z) * k; out.dx = (b.x - a.x) / (d || 1); out.dz = (b.z - a.z) / (d || 1);
      return out;
    }
    left -= d;
  }
  out.x = path[0].x; out.z = path[0].z; out.dx = 0; out.dz = 1;
  return out;
}

export function createTail(path) {
  const len = pathLength(path);
  const t = { len, s: 0, safe: 8, suspicion: 0, lost: 0, wait: 0, grace: 3, looked: 0, started: false, looking: false, moving: false };
  t.restart = () => { t.s = t.s > len * 0.66 ? len * 0.66 : t.s > len * 0.33 ? len * 0.33 : 0; t.safe = t.s + 8; t.suspicion = 0; t.lost = 0; t.wait = 0; t.grace = 3; t.looked = LOOKS.filter((l) => l <= t.s).length; t.moving = false; };
  t.reset = () => { t.s = 0; t.safe = 8; t.suspicion = 0; t.lost = 0; t.wait = 0; t.grace = 3; t.looked = 0; t.started = false; t.looking = false; t.moving = false; };
  /** dist = metres from the player to him. Returns "idle" | "walk" | "spotted" | "lost" | "arrived". */
  t.update = (dt, dist, driving, fails) => {
    t.moving = false; t.looking = false;
    if (!t.started) { if (dist < 24) t.started = true; else return "idle"; }
    if (t.grace > 0) { t.grace -= dt; return "idle"; }
    const soft = fails >= 2, never = fails >= 3;
    if (t.s >= len) return dist < 30 ? "arrived" : "idle";
    if (t.looked < LOOKS.length && t.s >= LOOKS[t.looked]) {
      t.wait += dt; t.looking = true;
      if (t.wait >= LOOK_TIME) { t.wait = 0; t.looked++; }
    } else { t.s = Math.min(len, t.s + TAIL_SPEED * dt); t.moving = true; }
    if (never || t.s < t.safe) { t.suspicion = 0; return "walk"; }       // a few metres to fall back before he can notice
    const near = soft ? 3 : 4.5, seen = t.looking ? (soft ? 6 : 9) : near;
    let rise = 0;
    if (dist < seen) rise = 0.45 + 0.9 * (1 - dist / seen);
    if (driving && dist < (soft ? 14 : 20)) rise += 0.55;
    t.suspicion = Math.max(0, Math.min(1, t.suspicion + (rise > 0 ? rise : -0.45) * dt));
    if (t.suspicion >= 1) return "spotted";
    t.lost = dist > (soft ? 48 : 30) ? t.lost + dt : 0;
    if (t.lost > 5) return "lost";
    return "walk";
  };
  return t;
}

// ---------------------------------------------------------------- the four bells
export const BELL_ROUNDS = [3, 4, 5];
const SHOW_GAP = 0.85, SHOW_LEAD = 1.1;

export function createBellGame(rand = Math.random) {
  const g = { phase: "idle", round: 0, seq: [], pos: 0, t: 0, shown: -1, misses: 0 };
  const make = (n) => {
    const seq = [];
    while (seq.length < n) { const b = Math.floor(rand() * 4) % 4; if (b !== seq[seq.length - 1]) seq.push(b); else seq.push((b + 1) % 4); }
    return seq;
  };
  const show = () => { g.phase = "show"; g.t = -SHOW_LEAD; g.shown = -1; g.pos = 0; };
  g.start = () => { g.round = 0; g.misses = 0; g.seq = make(BELL_ROUNDS[0]); show(); };
  g.replay = () => { if (g.phase === "input") show(); };
  g.stop = () => { g.phase = "idle"; };
  /** returns the bell index to ring right now while the order is being shown, else -1 */
  g.update = (dt) => {
    if (g.phase !== "show") return -1;
    g.t += dt;
    const k = Math.floor(g.t / SHOW_GAP);
    if (k >= g.seq.length) { g.phase = "input"; return -1; }
    if (k >= 0 && k > g.shown) { g.shown = k; return g.seq[k]; }
    return -1;
  };
  /** "ignored" | "good" | "round" (next round starts) | "wrong" (same order shown again) | "done" */
  g.press = (i) => {
    if (g.phase !== "input") return "ignored";
    if (g.seq[g.pos] !== i) { g.misses++; show(); return "wrong"; }
    g.pos++;
    if (g.pos < g.seq.length) return "good";
    g.round++;
    if (g.round >= BELL_ROUNDS.length) { g.phase = "done"; return "done"; }
    g.misses = 0; g.seq = make(BELL_ROUNDS[g.round]); show();
    return "round";
  };
  // after two misses the next right bell glows softly
  g.hint = () => (g.phase === "input" && g.misses >= 2 ? g.seq[g.pos] : -1);
  return g;
}

// ---------------------------------------------------------------- the rickshaw run
export const runLimit = (fails) => (fails >= 3 ? 0 : 70 + 30 * fails);      // 0 = no timer any more

export function createRun() {
  const r = { active: false, t: 0, limit: 0 };
  r.reset = () => { r.active = false; r.t = 0; r.limit = 0; };
  /** driving: at the wheel; nearStart: close to the pond; atGoal: at the keeper with the rickshaw close by.
   *  Returns null | "start" | "arrive" | "fail". */
  r.update = (dt, driving, nearStart, atGoal, fails) => {
    const untimed = runLimit(fails) === 0;
    if (untimed) { r.active = false; return atGoal ? "arrive" : null; }
    if (!r.active) {
      if (driving && nearStart) { r.active = true; r.t = 0; r.limit = runLimit(fails); return "start"; }
      return null;
    }
    r.t += dt;
    if (atGoal) { r.active = false; return "arrive"; }
    if (r.t >= r.limit) { r.active = false; return "fail"; }
    return null;
  };
  return r;
}

// ---------------------------------------------------------------- the chalk cipher
export const CIPHER_TEXT = "XQGHU WKH EHOO DW WKH SRQG";
export const unshift = (text, n) => text.replace(/[A-Z]/g, (c) => String.fromCharCode(65 + ((c.charCodeAt(0) - 65 - n + 26) % 26)));

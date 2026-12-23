// One fight stage: the engine that runs a match on one plinth. arena.js creates two of them (Modi vs Rahul on the west plinth, Krishna vs Kamsa on
// the east one); each is fully independent: its own cast, set, effects, script and camera director.
// The match is simulated in "story space": the unit the owner's scripts and numbers were written in (a colosseum eleven units in radius, fighters
// 3.7 units tall). The stage root group scales that space down (STAGE_SCALE) and puts it on the plinth deck, so every position, speed, camera
// distance and effect size follows. Story space: origin at the centre of the ring, +z towards the audience (the plinth's front), +x to the
// right as the audience sees it, y up from the floor of the ring.
//   createStage(ctx, shared, def) -> stage { id, title, root, hud, update(dt), direct(dt), enter(), exit(), headScreen(a, up, out), start(opts), ff(sec), seek(name), state, dispose() }
//   shared: { props, sound, cfg: { timeScale, roundSeconds, modiOdds } }
//   def: { id: "neta" | "mathura", x, z, yaw, top, w, d }    (the plinth deck: yaw is the car-forward convention, facing the avenue)
import * as THREE from "three";
import { createCast, animate, ACTOR_K } from "./arena-actors.js";
import { createFx } from "./arena-fx.js";
import * as story from "./arena-story.js";
import { createMathura } from "./arena-mathura.js";
import { createRingSet } from "./arena-set-ring.js";
import { createPitSet } from "./arena-set-pit.js";

const PI = Math.PI;
const NEAR = 75;                                              // simulate within NEAR metres of the player
const BIG = 2.1 * ACTOR_K, VISHNU = 5 * ACTOR_K;               // fighter scale, and how tall the avatar grows (story units)
const LIFT = { neta: 0.45, mathura: 0.2 };                    // metres the ring platform / the earth pit stand above the plinth deck

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[(Math.random() * list.length) | 0];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

const MELEE = {
  jab: { pose: "jab", reach: 3.0, dmg: 3, at: 0.17, dur: 0.33 },
  cross: { pose: "cross", reach: 3.1, dmg: 5, at: 0.2, dur: 0.42 },
  hook: { pose: "hook", reach: 2.8, dmg: 8, at: 0.28, dur: 0.55 },
  upper: { pose: "upper", reach: 2.6, dmg: 10, at: 0.3, dur: 0.62, big: true },
  kick: { pose: "kick", reach: 3.5, dmg: 9, at: 0.3, dur: 0.66 },
  spin: { pose: "kick", reach: 3.6, dmg: 12, at: 0.44, dur: 0.78, big: true, spin: true, shout: "SPINNING KICK!" },
  knee: { pose: "knee", reach: 3.0, dmg: 12, at: 0.5, dur: 0.88, big: true, lunge: true, shout: "FLYING KNEE!" },
};
const COMBOS = [["jab"], ["jab"], ["jab", "cross"], ["jab", "jab", "cross"], ["jab", "cross", "hook"], ["cross", "upper"], ["kick"], ["hook"], ["jab", "kick"], ["spin"], ["upper"], ["jab", "cross", "jab", "hook"]];
const OUCH = ["OUCH!", "AIYO!", "BONK!", "ARREY!", "HAI RAM!", "OOF!", "DHISHOOM!", "MUMMY!"];

export function createStage(ctx, shared, def) {
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const id = def.id, kind = id === "mathura" ? "mathura" : "neta", cfg = shared.cfg;
  const q = (ctx.quality && ctx.quality.level) || "high";
  // ------------------------------------------------------------------ the root: story space placed on the plinth
  const S = def.scale || clamp(Math.min(def.w / 32, def.d / 24), 0.3, 0.6);
  const fx0 = -Math.sin(def.yaw), fz0 = -Math.cos(def.yaw);              // the direction the plinth faces (towards the audience)
  const shift = def.d * 0.033;                                         // the ring sits a little towards the front: the back of the deck is for the scenery
  const root = new THREE.Group(); root.name = "arena-stage-" + id; ctx.scene.add(root);
  root.position.set(def.x + fx0 * shift, def.top + LIFT[kind], def.z + fz0 * shift); root.rotation.y = def.yaw + PI; root.scale.setScalar(S); root.updateMatrixWorld(true);
  const dyn = new THREE.Group(); dyn.name = "arena-dynamic"; root.add(dyn);      // everything that moves: only drawn while the stage is simulated
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const toWorld = (v) => v.applyMatrix4(root.matrixWorld), toStory = (v) => v.applyMatrix4(inv);
  const centre = { x: root.position.x, y: root.position.y + 2, z: root.position.z };      // where the sounds come from

  const C = { x: 0, z: 0 }, FY = 0;
  const set = kind === "neta" ? createRingSet(ctx, root, { S, lift: LIFT[kind], deck: { w: def.w / S, d: def.d / S, shift: shift / S } }) : createPitSet(ctx, root, { S, lift: LIFT[kind], deck: { w: def.w / S, d: def.d / S, shift: shift / S } });
  const LIMIT = set.radius;
  const owned = [];
  const own = (x) => { owned.push(x); return x; };
  const mesh = (geo, mat, x, y, z, parent) => { const m = new THREE.Mesh(own(geo), mat); m.position.set(x, y, z); parent.add(m); return m; };
  // divine halo (hidden until it is needed)
  const halo = new THREE.Group(), gold = own(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.6, 0.35), fog: false, transparent: true, opacity: 0.9, depthWrite: false }));
  mesh(new THREE.TorusGeometry(0.78, 0.045, 6, 40), gold, 0, 0, 0, halo);
  for (let i = 0; i < 24; i++) { const a = (i / 24) * PI * 2, ray = mesh(new THREE.ConeGeometry(0.055, i % 2 ? 0.3 : 0.55, 5), gold, 0, 0, 0, halo), r = i % 2 ? 0.98 : 1.1; ray.position.set(Math.cos(a) * r, Math.sin(a) * r, 0); ray.rotation.z = a - PI / 2; }
  halo.visible = false; dyn.add(halo);

  // ------------------------------------------------------------------ cast
  const cast = createCast(ctx, kind);
  dyn.add(cast.kit.group);
  const { modi, rahul, vishnu, ref, amit, sonia } = cast;
  const named = cast.list;                                        // everyone who is posed every frame
  const put = (a, rx, rz, y = a.floor || 0) => { a.rx = rx; a.rz = rz; a.x = C.x + rx; a.z = C.z + rz; a.y = FY + y; };
  const inRing = (rx, rz, limit = LIMIT) => { const d = Math.hypot(rx, rz); return d > limit ? [(rx / d) * limit, (rz / d) * limit] : [rx, rz]; };

  const fx = createFx(dyn, { scale: q === "low" ? 0.5 : q === "medium" ? 0.75 : 1 }), props = shared.props;
  // a prop to throw or place, k times its normal size
  const prop = (name, k = 1) => { const o = props[name](1); o.scale.multiplyScalar(k); return o; };
  let throne = null, naga = null;
  if (kind === "neta") { throne = prop("lotusThrone"); naga = prop("sheshnag"); throne.visible = naga.visible = false; dyn.add(throne, naga); }

  // ------------------------------------------------------------------ the state the HUD draws (arena-hud.js)
  const hud = { nameL: "", nameR: "", hpL: 100, hpR: 100, roundLabel: "ROUND 1", cine: false, callText: "", callRank: 1, callSeq: 0, callT: 0, flashA: 0, bubbles: [], vishnuOn: false, noteText: "", noteSeq: 0, noteT: 0 };

  // ------------------------------------------------------------------ state
  let view = false, ending = "modi", forced = null, finishing = false, script = null, wait = 0, clock = 0, callRank = 0, shake = 0, near = false, onScreen = true, ready = false;
  let match = null, sceneName = "", sideT = 3, fighting = false, roundNo = 1, roundT = 0, pendingDown = null, swing = 0, moodT = 1e9, talkT = 3, refStun = 0, mood = "watch", cheerCool = 0, cheerFx = 0;
  const tweens = [], history = [], tally = { hits: 0, misses: 0, blocks: 0, downs: 0, bouts: 0 };
  const tween = (dur, step, done) => { tweens.push({ t: 0, dur, step, done }); };
  const log = (text) => { history.push(text); if (history.length > 240) history.splice(0, 120); };       // the last lines said or called (state.last); never grows without bound
  const camS = V(0, 0, 0);                                        // the camera in story space (for things that face the viewer)

  const forward = (a) => V(-Math.sin(a.yaw), 0, -Math.cos(a.yaw));
  const joint = (a, name) => { const o = a.pup.jointWorld(name, {}); return V(o.x, o.y, o.z); };
  const head = (a, up = 0.2) => joint(a, "head").add(V(0, up * a.scale, 0));
  const chest = (a) => joint(a, "torso").add(V(0, 0.3 * a.scale, 0));
  const hand = (a) => joint(a, "handR");
  const muzzle = (a) => { const h = held.get(a); return h && h.obj.userData.muzzle ? h.obj.localToWorld(h.obj.userData.muzzle.clone()) : hand(a).addScaledVector(forward(a), 0.55 * a.scale); };
  const facing = (a, rx, rz) => Math.atan2(-(rx - a.rx), -(rz - a.rz));
  const faceTo = (a, rx, rz) => { a.yaw = facing(a, rx, rz); };

  // sounds come from the stage, quieter the further the player is (arena-sound.js)
  const sfx = (name, ...args) => { shared.sound.play(centre, name, ...args); if (name === "bell" && set.ringBell) set.ringBell(); };
  function say(a, text, dur = 1.9) {
    log(text);
    for (let i = hud.bubbles.length - 1; i >= 0; i--) if (hud.bubbles[i].a === a) { hud.bubbles[i].dead = true; hud.bubbles.splice(i, 1); }
    if (!view) return;
    hud.bubbles.push({ a, text, t: dur });
  }
  // rank 0 = commentary (small, never covers an announcement), 1 = announcement, 2 = divine
  function call(text, dur = 1.3, rank = 1) {
    log(text);
    if (hud.callT > 0 && rank < callRank) return;
    callRank = rank; hud.callT = dur; hud.callRank = rank; hud.callText = text; hud.callSeq++;
  }
  // a small confirmation in the HUD that something happened (the ringside buttons): never leave the player wondering
  function note(text) { hud.noteText = text; hud.noteSeq++; hud.noteT = 2.8; log(text); if (ctx.ui && ctx.ui.announce) ctx.ui.announce(text); }
  const flash = (a) => { if (view) hud.flashA = Math.max(hud.flashA, ctx.calm ? a * 0.3 : a); };
  const jolt = (k) => { if (!ctx.calm) shake = Math.max(shake, k); };
  // the audience is the maidan itself: its mood drives the pennants and drums on the set, a roar, a few confetti pops and an event for the spectators
  function crowdPose(pose, secs) {
    mood = pose; moodT = secs || 1e9;
    if (pose === "cheer" && cheerCool <= 0) {
      cheerCool = 1.4; cheerFx++;
      for (const sx of [-1, 1]) fx.burst(V(sx * 14.5, FY + 4.5, 7), { n: 22, colors: [0xff8418, 0xffffff, 0xffd60a, 0x2f7df0, 0xff4f94], speed: 4, up: 4, size: 0.16, life: 2.2, gravity: 3.2 });
      sfx("roar", 0.7); ctx.events.emit("arena:cheer", { id, x: centre.x, z: centre.z });
    }
  }

  // ---- camera director: hard cuts between shots, a slow push-in while a shot is held (all in story space, converted at the end)
  const cam = { mode: "live", who: null, other: null, until: 0, age: 0, cut: false, pos: V(0, 0, 0), look: V(0, 0, 0) };
  const shot = (mode, who = null, secs = 0, other = null) => {
    if (mode !== cam.mode || who !== cam.who || other !== cam.other) { cam.cut = true; cam.age = 0; }
    cam.mode = mode; cam.who = who; cam.other = other; cam.until = secs ? clock + secs : 0;
  };
  const want = V(0, 0, 0), wantLook = V(0, 0, 0), wpos = V(0, 0, 0), wlook = V(0, 0, 0);
  let dbgCam = null;
  function direct(dt) {
    const c = ctx.camera, k = c.aspect < 1.1 ? 1 + (1.1 - c.aspect) * 0.7 : 1, w = cam.who;
    if (cam.until && clock > cam.until) shot("live");
    cam.age += dt;
    const push = 1 - Math.min(0.12, cam.age * 0.022);
    let m = cam.mode;
    if (m === "face" && w) {
      const f = forward(w), reach = 1.35 * w.scale + 1.2;
      if (named.some((o) => { if (o === w || o.hidden) return false; const dx = o.x - w.x, dz = o.z - w.z, along = dx * f.x + dz * f.z; return along > 0.4 && along < reach && Math.abs(dx * f.z - dz * f.x) < 1.3; })) m = "close";
    }
    const b = m === "two" ? cam.other : null, sx0 = w ? (b ? (w.x + b.x) / 2 : w.x) : C.x, sz0 = w ? (b ? (w.z + b.z) / 2 : w.z) : C.z, wr = Math.hypot(sx0 - C.x, sz0 - C.z);
    if (w && wr > 8.6 && !hovering.has(w) && (m === "close" || m === "low" || m === "face" || m === "flat" || b)) {
      const d = (b ? clamp(4.6 + Math.hypot(w.x - b.x, w.z - b.z) * 1.1, 6, 12) : m === "low" ? 7.5 : 6) * k * push, ux = (sx0 - C.x) / wr, uz = (sz0 - C.z) / wr;
      want.set(sx0 - ux * d, FY + (m === "low" ? 2 : m === "flat" ? 5 : 3.4), sz0 - uz * d + 2.2); wantLook.set(sx0, FY + (b ? 2.2 : w.y - FY + 1.2 * w.scale), sz0);
    }
    else if (m === "close" && w) {                                  // three quarters on, always from the open (+z) side
      const f = forward(w), s = f.x > 0 ? 1 : -1, sx = -f.z * s, sz = f.x * s;
      want.set(w.x + (f.x * 3.4 + sx * 5.4) * k * push, FY + 3.9, w.z + Math.max(3.6, f.z * 3.4 + sz * 5.4) * k * push); wantLook.set(w.x + f.x * 0.7, w.y + 1.3 * w.scale, w.z + f.z * 0.7);
    }
    else if (m === "face" && w) { const h = head(w, 0.06), f = forward(w), d = 1.35 * w.scale * k * push; want.set(h.x + f.x * d, h.y - 0.2, h.z + f.z * d); wantLook.copy(h); }
    else if (m === "low" && w) { want.set(w.x + 1.2, FY + 1.2 + 0.4 * w.scale, w.z + (4.5 + 2.2 * w.scale) * k * push); wantLook.set(w.x, w.y + 1.05 * w.scale, w.z); }
    else if (m === "two" && w && cam.other) {
      const b2 = cam.other, mx = (w.x + b2.x) / 2, mz = (w.z + b2.z) / 2, sep = Math.hypot(w.x - b2.x, w.z - b2.z), d = clamp(4.6 + sep * 0.85, 6, 16) * k * push;
      want.set(mx + 0.6, FY + 3.2 + d * 0.14, mz + d); wantLook.set(mx, FY + 2.3, mz);
    }
    else if (m === "rise" && w) { const a = -0.75 + cam.age * 0.2, r = 8.5 * k; want.set(w.x + Math.sin(a) * r, Math.max(FY + 1.3, w.y - 0.6), w.z + Math.cos(a) * r); wantLook.set(w.x, w.y + 1.1 * w.scale, w.z); }
    else if (m === "wide") { want.set(C.x + Math.sin(clock * 0.11) * 5, FY + 9, C.z + 16.5 * Math.min(1.2, k) * push); wantLook.set(C.x, FY + 1.6, C.z - 2); }
    else if (m === "slam" && w) { want.set(w.x, FY + 5.2, w.z + 13.5 * k * push); wantLook.set(w.x, FY + 3.6, w.z); }
    else if (m === "sky" && w) { want.set(w.x, FY + 2.6, w.z + 15 * k * push); wantLook.set(w.x, FY + 4.3, w.z); }
    else if (m === "launch") { want.set(C.x + 3, FY + 7, C.z + 16.5 * k); wantLook.set(C.x + 4.5, FY + 3.4, C.z); }
    else if (m === "flat" && w) { want.set(w.x - 2.5, FY + 4.8, w.z + 5.5 * k); wantLook.set(w.x, w.y, w.z); }
    else {                                                          // the broadcast camera: keep both fighters framed
      const p = fm.a, q2 = fr.a, mx = (p.x + q2.x) / 2, mz = (p.z + q2.z) / 2, sep = Math.hypot(p.x - q2.x, p.z - q2.z);
      const d = clamp(7.6 + sep * 0.85, 9.5, 16) * k, a = Math.sin(clock * 0.13) * 0.6;
      want.set(mx + Math.sin(a) * d, FY + 2.6 + d * 0.33, mz + Math.cos(a) * d); wantLook.set(mx, FY + 2.0, mz);
    }
    const ox = want.x - C.x, oz = want.z - C.z, out = Math.hypot(ox, oz), most = oz > Math.abs(ox) ? 17 : 10.6; if (out > most) { want.x = C.x + ox * most / out; want.z = C.z + oz * most / out; }
    if (dbgCam) { want.set(...dbgCam.pos); wantLook.set(...dbgCam.look); cam.cut = true; }       // testing: a fixed shot
    const e = cam.cut ? 1 : 1 - Math.exp(-4.2 * dt); cam.cut = false;
    cam.pos.lerp(want, e); cam.look.lerp(wantLook, e);
    wpos.copy(cam.pos); wlook.copy(cam.look);
    if (shake > 0.01) { wpos.x += (Math.random() - 0.5) * shake * 0.6; wpos.y += (Math.random() - 0.5) * shake * 0.6; }
    toWorld(wpos); toWorld(wlook);
    c.position.copy(wpos); c.lookAt(wlook);
    if (Math.abs(c.fov - 52) > 0.01) { c.fov = 52; c.updateProjectionMatrix(); }
    c.updateMatrixWorld();
  }

  // ------------------------------------------------------------------ fighters
  const fighter = (a, key) => ({ a, key, hp: 100, state: "move", t: 0, dur: 0, vx: 0, vz: 0, intent: "circle", it: 0, dir: 1, cool: 1, wcool: 4, atk: null, done: false, queue: [], react: null, gen: null, gwait: 0, painT: 0, streak: 0, downs: 0 });
  const [a0, a1] = kind === "neta" ? [modi, rahul] : [cast.mathura.krishna, cast.mathura.chanura];
  const fm = fighter(a0, kind === "neta" ? "modi" : "krishna"), fr = fighter(a1, kind === "neta" ? "rahul" : "chanura"); fm.foe = fr; fr.foe = fm;
  const bars = () => { hud.hpL = Math.round(Math.max(0, fm.hp)); hud.hpR = Math.round(Math.max(0, fr.hp)); };
  function setFighters(a, keyA, nameA, b, keyB, nameB) {
    for (const [f, x, key] of [[fm, a, keyA], [fr, b, keyB]]) { if (f.a !== x) f.hp = 100; f.a = x; f.key = key; f.calm = key === "krishna"; f.stance = key === "kans" ? "sword" : null; f.stunPose = null; f.streak = f.downs = 0; }
    hud.nameL = nameA; hud.nameR = nameB; bars();
  }

  // things in people's right hands, carried along every frame
  const held = new Map(), ITEM = { gun: "potatoGun", grenade: "lotus", mega: "megaphone", chappal: "chappal" };
  function hold(a, name) {
    const cur = held.get(a);
    if (cur && cur.name === name) return cur.obj;
    if (cur) { dyn.remove(cur.obj); held.delete(a); }
    if (a === modi || a === rahul) a.pup.setTag("gloveR", !name);
    if (!name || !props.held[name]) return null;
    const obj = props.held[name](), base = obj.scale.x; dyn.add(obj); held.set(a, { name, obj, base }); return obj;
  }
  function placeHeld() {
    for (const [a, h] of held) { h.obj.visible = !a.hidden; h.obj.position.copy(hand(a)); h.obj.rotation.set(0, h.name === "whiteboard" && view ? Math.atan2(h.obj.position.x - camS.x, h.obj.position.z - camS.z) : a.yaw, 0); h.obj.scale.setScalar(h.base * a.scale); h.obj.updateMatrixWorld(true); }
  }
  const weapon = (a, tag) => hold(a, tag ? ITEM[tag] : null);
  function disarm(f) {
    weapon(f.a, null); if (f.a === modi) modi.pup.setTag("glow", false);
    if (f.gen && !f.running) f.gen.return();                    // lets a move that was cut short clean up after itself
    f.gen = null; f.armoured = false; if (match && match.disarm) match.disarm(f);
  }
  function settle(f) { disarm(f); f.state = "move"; f.t = 0; f.queue.length = 0; f.react = null; f.vx = f.vz = 0; f.it = 0; f.a.gait = 0; f.a.pitch = f.a.roll = 0; f.a.pup.setTag("stars", false); put(f.a, f.a.rx, f.a.rz); }

  // The bout is rigged by steering the health bars: each has a path over the three rounds, and a hit moves the bar
  // towards it. Exchanges stay random; only where the bars end up (and who lands the finisher) is fixed.
  function target(f) {
    const t = clamp(roundT / api.roundSeconds, 0, 1);
    return match.target(f, roundNo, t);
  }

  function hit(att, def2, dmg, o = {}) {
    if (!fighting || def2.state === "down") return;
    const d = def2.a, real = clamp((def2.hp - (target(def2) - 6)) * 0.3, 0.4, dmg);
    def2.hp = Math.max(6, def2.hp - real); bars(); tally.hits++; att.streak++; def2.streak = 0;
    if (def2.gen) disarm(def2);                                 // a clean hit spoils whatever they were loading
    def2.state = "stun"; def2.t = 0; def2.dur = o.big ? 0.75 : 0.18 + dmg * 0.022; def2.queue.length = 0; def2.react = null;
    const dx = d.rx - att.a.rx, dz = d.rz - att.a.rz, L = Math.hypot(dx, dz) || 1, push = o.push || (o.big ? 9 : 2.5 + dmg * 0.25);
    def2.vx = (dx / L) * push; def2.vz = (dz / L) * push;
    def2.stunPose = null;
    if (def2.painT <= 0 || o.big) { match.pain(def2, o); def2.painT = 0.9; }
    fx.burst(chest(d), { n: o.big ? 34 : 14, colors: [0xffffff, 0xffd60a, 0xe8122c], speed: o.big ? 6 : 3.5 });
    sfx("punch"); if (o.big) { sfx("bonk"); sfx("roar", 0.9); jolt(0.6); crowdPose("cheer", 1.5); if (match.stars(def2)) d.pup.setTag("stars", true); } else jolt(0.16);
    if (o.big) match.react(def2);
    if (att.streak === 4) { call("COMBO!", 1, 0); sfx("roar", 1.1); crowdPose("cheer", 1.3); att.streak = 0; }
    if (o.big && def2.downs < 1 && match.canDrop(def2) && roundT > 12 && !pendingDown && Math.random() < 0.24) pendingDown = def2;
  }
  function missed(att, def2) {
    tally.misses++; att.streak = 0; att.cool += 0.4; sfx("whoosh");
    if (def2.state === "dodge") { def2.cool = 0; if (Math.random() < 0.25) call(pick(["WHAT A DODGE!", "SLIPPERY!", "MISSED!", "MATRIX MODE!"]), 1, 0); }
  }
  function refHit() {
    if (refStun > 0) return;
    refStun = 2.2; ref.pose = "hit"; ref.pup.setTag("stars", true); fx.pain(() => head(ref, 0.7), "ARREY!"); sfx("bonk"); sfx("roar", 1.2);
    say(ref, pick(["I am the REFEREE!!", "Ref is not a target!", "Who threw that?!"]), 2);
  }
  function sideline(who, pose, line) {
    who.pose = pose; if (line && Math.random() < 0.7) say(who, line, 1.8);
    tween(1.7, () => {}, () => { if (fighting && who.pose === pose) who.pose = "idle"; });
  }

  function reactTo(def2, kind2, delay) {
    if (def2.state !== "move") return;
    const r = Math.random();
    const type = kind2 === "shot" ? (r < 0.45 ? "dodge" : r < 0.55 ? "block" : null) : (r < 0.2 ? "dodge" : r < 0.38 ? "block" : r < 0.46 ? "duck" : null);
    if (type) def2.react = { type, t: delay };
  }
  function strike(f, name) {
    const m = MELEE[name]; f.state = "attack"; f.t = 0; f.atk = m; f.done = false; f.a.pose = m.pose;
    if (m.shout) { call(m.shout, 1.1, 0); sfx("whoosh"); }
    if (m.lunge) sfx("boing");
    reactTo(f.foe, "melee", m.at * 0.45);
  }

  // ---- ranged weapons. The wind-up can be interrupted; once something is in the air it flies on regardless.
  const landed = (def2, aim, r) => { const c = chest(def2.a); return def2.state !== "dodge" && Math.hypot(c.x - aim.x, c.z - aim.z) < r; };
  function projectile(att, make, from, dur, o) {
    const def2 = att.foe, aim = chest(def2.a); reactTo(def2, "shot", dur * 0.25);
    fx.throwIt(make(), from, aim.clone(), dur, { arc: o.arc, spin: o.spin, done: () => {
      if (!fighting) return;
      if (o.splash) { explode(aim, [0xff6fa8, 0xff8a1a, 0xffffff, 0x3cd070], 1); bloom(aim, 3.2); }
      if (landed(def2, aim, o.radius || 1.5)) { if (def2.state === "block" && !o.splash) blocked(att, def2, o.dmg); else hit(att, def2, o.dmg, o); }
      else { missed(att, def2); if (refStun <= 0 && Math.random() < (o.stray || 0)) fx.throwIt(make(), aim.clone(), head(ref, 0.1), 0.3, { spin: o.spin, done: () => fighting && refHit() }); }
      o.after && o.after(aim);
    } });
  }
  const WEAPONS = {
    *gold(f) {
      const a = f.a; weapon(a, "gun"); a.pose = "aim"; say(a, pick(["Want to turn potato into gold?", "Potato in, gold out!"]), 1.6); if (Math.random() < 0.5) shot("close", a, 1.3);
      yield 0.3; fx.throwIt(prop("potato", 1.3), hand(a).add(V(0, 2.6, 0)), hand(a).add(V(0, 0.55, 0)), 0.4, { spin: [7, 3, 5] });
      yield 0.4; sfx("plop"); yield 0.25; sfx("rattle"); yield 0.35;
      fx.flash(muzzle(a), 0xffc21a, 1.1); fx.smoke(muzzle(a), 3, 0xc9b98a); sfx("kaching"); sfx("whoosh"); jolt(0.2);
      projectile(f, () => prop("goldBar", 1.6), muzzle(a), 0.45, { dmg: 13, spin: [4, 11, 6], word: "SONA!", big: true, stray: 0.3, after: (p) => fx.burst(p, { n: 30, colors: [0xffc21a, 0xffe680, 0xb8860b], speed: 5 }) });
      yield 0.5;
    },
    *momo(f) {
      const a = f.a; a.pose = "windup"; say(a, pick(["Momo strike!", "Extra spicy momo!"]), 1.4); yield 0.45; a.pose = "throw"; sfx("whoosh");
      for (let k = 0; k < 5; k++) { projectile(f, () => prop("momo", 1.3), hand(a), 0.5, { dmg: 3, arc: 0.6 + k * 0.25, radius: 1.3, word: "MOMO'D!", push: 2, after: (p) => fx.smoke(p, 2, 0xf4efdf) }); yield 0.09; }
      yield 0.3;
    },
    *chappal(f) {
      const a = f.a; weapon(a, "chappal"); a.pose = "windup"; say(a, "Flying chappal!", 1.4); yield 0.45; a.pose = "throw"; sfx("whoosh"); weapon(a, null); a.pup.setTag("gloveR", false);
      projectile(f, () => prop("chappal", 1.7), hand(a), 0.55, { dmg: 9, arc: 1.2, spin: [3, 16, 0], word: "CHATAAK!", stray: 0.55, after: (p) => fx.throwIt(prop("chappal", 1.7), p.clone(), hand(a), 0.55, { arc: 1.6, spin: [2, -16, 0] }) });
      yield 0.75;
    },
    *laser(f) {
      const a = f.a; a.pose = "laser"; a.pup.setTag("glow", true); say(a, "Laser vision, mitron!", 1.4); if (Math.random() < 0.5) shot("close", a, 1.1);
      const eye = (s) => () => head(a, 0.02).addScaledVector(forward(a), 0.22 * a.scale).add(V(-forward(a).z * 0.08 * s * a.scale, 0, forward(a).x * 0.08 * s * a.scale));
      for (let k = 0; k < 3; k++) { fx.flash(eye(k % 2 ? 1 : -1)(), 0xff2a2a, 0.35, 0.2); sfx("tick"); yield 0.2; }
      const def2 = f.foe, aim = chest(def2.a); reactTo(def2, "shot", 0.08); sfx("zap");
      for (const s of [-1, 1]) fx.beam(eye(s), () => aim.clone().add(V(0, s * 0.14, 0)), 0xff1a1a, 0.7, 0.09);
      yield 0.25;
      if (landed(def2, aim, 1.5)) { if (def2.state === "block") blocked(f, def2, 12); else { hit(f, def2, 12, { big: true, word: "HOT HOT!" }); fx.smoke(head(def2.a), 6, 0x2a2a2a); } } else missed(f, def2);
      yield 0.5; a.pup.setTag("glow", false);
    },
    *lotus(f) {
      const a = f.a; weapon(a, "grenade"); a.pose = "windup"; say(a, "Lotus bomb, mitron!", 1.4); yield 0.55; a.pose = "throw"; weapon(a, null); a.pup.setTag("gloveR", false); sfx("whoosh");
      projectile(f, () => prop("lotus", 1.6), hand(a), 0.85, { dmg: 14, arc: 2.8, spin: [5, 7, 3], splash: true, radius: 2.3, word: "PHATAAK!", big: true });
      yield 0.55;
    },
    *mega(f) {
      const a = f.a; weapon(a, "mega"); a.pose = "mega"; say(a, "MITRONNN!!!", 1.4); yield 0.45; sfx("boing"); sfx("roar", 1.1); jolt(0.4);
      const def2 = f.foe, from = muzzle(a), aim = chest(def2.a); reactTo(def2, "shot", 0.15);
      for (let k = 0; k < 6; k++) { fx.ring(from, aim.clone(), k % 2 ? 0xff8418 : 0xffffff, 0.25, 1.5, 0.55); yield 0.07; }
      if (landed(def2, aim, 2.0)) hit(f, def2, 10, { big: true, push: 13, word: "MY EARS!" }); else missed(f, def2);
      yield 0.35;
    },
  };
  // the open hand appears beside the target, draws back, and swings clean through them
  function slapAt(def2, size, side, onHit) {
    const palm = prop("palm"), base = palm.scale.x, aim = head(def2.a, 0), wind = 0.5, swing2 = 0.14, after = 0.35, all = wind + swing2 + after;
    dyn.add(palm);
    tween(all, (u) => {
      const tm = u * all; let off, s = 1, lean;
      if (tm < wind) { const w = tm / wind; off = -(2.2 + 1.2 * w) * size; s = Math.min(1, w * 2.5); lean = -0.55 * w; }
      else if (tm < wind + swing2) { const w = (tm - wind) / swing2; off = (-3.4 + 4.2 * w * w) * size; lean = -0.55 + 1.1 * w; }
      else { const w = (tm - wind - swing2) / after; off = (0.8 + 1.1 * w) * size; s = 1 - w; lean = 0.55; }
      palm.position.set(aim.x + side.x * off, aim.y - 0.75 * size, aim.z + 0.5);
      palm.rotation.set(0, side.x * 0.5, -side.x * lean, "YXZ"); palm.scale.setScalar(base * size * Math.max(0.02, s));
    }, () => dyn.remove(palm));
    tween(wind + swing2 * 0.8, () => {}, onHit);
  }
  function bloom(p, size) {
    const flower = prop("lotus"), base = flower.scale.x; dyn.add(flower);
    tween(1.1, (u) => { flower.position.copy(p); flower.userData.bloom && flower.userData.bloom(Math.min(1, u * 2)); flower.rotation.y = u * 2.5; flower.scale.setScalar(base * size * (u > 0.7 ? Math.max(0.02, (1 - u) / 0.3) : 0.4 + 0.6 * Math.min(1, u * 3))); }, () => dyn.remove(flower));
  }
  WEAPONS.slap = function* (f) {
    const a = f.a, def2 = f.foe; a.pose = "slapWind"; say(a, pick(["MEGA SLAP!", "Feel the power of the palm!", "Haath ki safai!"]), 1.5); sfx("rumble"); yield 0.35;
    const s = def2.a.rx > a.rx ? 1 : -1, side = V(s, 0, 0), aim = chest(def2.a);
    reactTo(def2, "shot", 0.42);
    slapAt(def2, 2.6, side, () => {
      if (!fighting) return;
      if (!landed(def2, aim, 2.1)) { missed(f, def2); return; }
      call("THAPPAD!", 1.1, 0); sfx("slap"); fx.flash(chest(def2.a), 0xffd27a, 2.2, 0.3); flash(0.25);
      hit(f, def2, 15, { big: true, push: 15, word: "THAPPAD!" });
      def2.vx = side.x * 14; def2.vz = side.z * 14;
      const y0 = def2.a.yaw; tween(0.6, (u) => { def2.a.yaw = y0 + u * PI * 4; });
    });
    yield 0.35; a.pose = "slap"; sfx("whoosh"); yield 0.75;
  };
  const ARSENAL = { modi: ["laser", "lotus", "lotus", "mega"], rahul: ["slap", "slap", "gold", "momo", "chappal"] };

  function blocked(att, def2, dmg) {
    tally.blocks++; att.streak = 0;
    def2.hp = Math.max(6, def2.hp - clamp((def2.hp - (target(def2) - 6)) * 0.08, 0, dmg * 0.2)); bars();
    const dx = def2.a.rx - att.a.rx, dz = def2.a.rz - att.a.rz, L = Math.hypot(dx, dz) || 1; def2.vx += (dx / L) * 3; def2.vz += (dz / L) * 3;
    fx.flash(chest(def2.a).addScaledVector(forward(def2.a), 0.9), 0x9fd4ff, 0.6, 0.2); sfx("tick"); def2.cool = Math.min(def2.cool, 0.15);
  }

  // one fighter, one tick
  function think(f, dt) {
    const a = f.a, o = f.foe, b = o.a;
    const dx = b.rx - a.rx, dz = b.rz - a.rz, d = Math.hypot(dx, dz) || 0.01, ux = dx / d, uz = dz / d;
    let wx = 0, wz = 0, turn = true, height = 0;
    f.t += dt; f.cool -= dt; f.wcool -= dt; f.painT -= dt;
    if (f.react && (f.react.t -= dt) <= 0) {
      const type = f.react.type; f.react = null;
      if (f.state === "move") {
        f.t = 0; f.state = type === "block" ? "block" : "dodge"; a.pose = type === "block" ? "block" : type === "duck" ? "duck" : "bounce";
        if (type === "dodge") { const s = Math.random() < 0.5 ? 1 : -1, back = rand(0.1, 0.6); f.vx = (-uz * s - ux * back) * 10; f.vz = (ux * s - uz * back) * 10; }
      }
    }
    switch (f.state) {
      case "move": {
        if ((f.it -= dt) <= 0) {                                      // pick what to do next
          const r = Math.random(), hurt = f.hp < 35;
          f.intent = d > 6.5 ? (r < 0.5 ? "press" : r < 0.62 ? "strut" : "circle") : r < 0.4 ? "press" : r < 0.78 ? "circle" : r < (hurt ? 0.97 : 0.9) ? "retreat" : "strut";
          f.it = f.intent === "strut" ? rand(0.9, 1.6) : rand(0.35, 1.3);
          if (Math.random() < 0.45) f.dir = -f.dir;
          if (f.intent === "strut") say(a, pick(match.banter[f.key]), 1.6);
        }
        if (f.intent === "press") { const s = d > 2.7 ? 5.8 : 0; wx = ux * s; wz = uz * s; }
        else if (f.intent === "retreat") { wx = -ux * 4; wz = -uz * 4; if (Math.hypot(a.rx, a.rz) > LIMIT - 0.7) { f.intent = "circle"; f.it = 1; } }
        else if (f.intent === "strut") { wx = ux * 1.4; wz = uz * 1.4; }
        else { const radial = clamp((d - 4) * 1.4, -3, 3); wx = -uz * f.dir * 3.4 + ux * radial; wz = ux * f.dir * 3.4 + uz * radial; }
        a.pose = f.intent === "strut" ? "strut" : f.stance || "bounce";
        const busy = o.state === "down" || o.armoured;          // nobody interrupts a signature move
        if (!busy && f.cool <= 0 && d < 3.5) { f.queue = pick(COMBOS).slice(); strike(f, f.queue.shift()); }
        else if (!busy && f.cool <= 0 && d > (match.weaponFrom || 4.6) && f.wcool <= 0 && !o.gen && Math.random() < dt * (match.weaponRate || 1.6)) { f.state = "weapon"; f.gen = match.weapons[pick(match.arsenal[f.key])](f); f.gwait = 0; f.wcool = rand(5.5, 10); f.armoured = !!match.guarded; }
        else if (!busy && f.cool <= 0 && d > 3.6 && d < 8 && Math.random() < dt * 0.3) strike(f, "knee");
        break;
      }
      case "attack": {
        const m = f.atk;
        if (m.lunge) { if (f.t < m.at) { const s = clamp((d - 2.3) / Math.max(0.06, m.at - f.t), 0, 16); wx = ux * s; wz = uz * s; height = Math.sin((f.t / m.at) * PI * 0.85) * 1.5; } }
        else if (d > 2.6 && f.t < m.at) { wx = ux * 3.2; wz = uz * 3.2; }
        if (m.spin) { turn = false; a.yaw = facing(a, b.rx, b.rz) + clamp(f.t / m.at, 0, 1) * PI * 2; }
        if (!f.done && f.t >= m.at) {
          f.done = true;
          const ducked = o.a.pose === "duck" && m !== MELEE.upper && m !== MELEE.knee;
          if (d <= m.reach + 0.2 && o.state !== "down" && !ducked && !(o.state === "dodge" && o.a.pose !== "duck")) { if (o.state === "block") blocked(f, o, m.dmg); else hit(f, o, m.dmg, { big: m.big }); }
          else missed(f, o);
        }
        if (f.t >= m.dur) {
          if (f.queue.length && d < 3.8) strike(f, f.queue.shift()); else { f.state = "move"; f.queue.length = 0; f.cool = rand(0.2, 1.1); f.it = 0; if (Math.random() < 0.4) { f.intent = "retreat"; f.it = rand(0.3, 0.7); } }
        }
        break;
      }
      case "weapon": {
        if ((f.gwait -= dt) <= 0) { f.running = true; const r = f.gen.next(); f.running = false; if (r.done) { disarm(f); f.state = "move"; f.cool = rand(0.2, 0.7); f.it = 0; } else f.gwait += r.value; }
        break;
      }
      case "stun": a.pose = f.stunPose || (f.calm ? "bounce" : "hit"); turn = false; if (f.t >= f.dur) { f.state = "move"; f.stunPose = null; a.pup.setTag("stars", false); f.cool = rand(0, 0.5); f.it = 0; } break;
      case "dodge": if (f.t >= 0.3) { f.state = "move"; f.it = 0; if (Math.random() < 0.6) { f.cool = 0; f.intent = "press"; f.it = 0.6; } } break;
      case "block": a.pose = "block"; if (f.t >= 0.42) { f.state = "move"; f.it = 0; } break;
    }
    // glide towards the wanted velocity; thrown and dodging fighters keep their momentum for a moment
    const slip = f.state === "stun" || f.state === "dodge" ? 1 - Math.exp(-4.5 * dt) : 1 - Math.exp(-11 * dt);
    f.vx += (wx - f.vx) * slip; f.vz += (wz - f.vz) * slip;
    const [nx, nz] = inRing(a.rx + f.vx * dt, a.rz + f.vz * dt); put(a, nx, nz, height);
    a.gait = Math.hypot(f.vx, f.vz);
    if (turn) { const to = facing(a, b.rx, b.rz), diff = Math.atan2(Math.sin(to - a.yaw), Math.cos(to - a.yaw)); a.yaw += diff * (1 - Math.exp(-14 * dt)); }
  }

  function fightStep(dt) {
    roundT += dt;
    think(fm, dt); think(fr, dt);
    // bodies do not overlap
    const p = fm.a, q2 = fr.a, dx = q2.rx - p.rx, dz = q2.rz - p.rz, d = Math.hypot(dx, dz), MIN = 2.3;
    if (d < MIN && fm.state !== "held" && fr.state !== "held") {
      const ux = d > 0.01 ? dx / d : 1, uz = d > 0.01 ? dz / d : 0, k = (MIN - d) / 2;
      const [mx, mz] = inRing(p.rx - ux * k, p.rz - uz * k), [hx, hz] = inRing(q2.rx + ux * k, q2.rz + uz * k); put(p, mx, mz, p.y - FY); put(q2, hx, hz, q2.y - FY);
    }
    // the referee (or Narada) shadows the action from the far side
    const r = match.ref, [moving, resting] = match.refPoses || ["walk", "idle"];
    if (refStun > 0) { if ((refStun -= dt) <= 0) r.pup.setTag("stars", false); }
    else {
      const mx = (p.rx + q2.rx) / 2, mz = (p.rz + q2.rz) / 2; let px = -dz / (d || 1), pz = dx / (d || 1); if (pz > 0) { px = -px; pz = -pz; }
      const [tx, tz] = inRing(mx + px * 4.6, mz + pz * 4.6), ex = tx - r.rx, ez = tz - r.rz, e = Math.hypot(ex, ez), step = Math.min(e, 4.5 * dt);
      if (e > 0.5) put(r, r.rx + (ex / e) * step, r.rz + (ez / e) * step);
      r.pose = e > 0.5 ? moving : resting; faceTo(r, mx, mz);
    }
    if ((talkT -= dt) <= 0) { talkT = rand(4, 7); const f = pick([fm, fr]); if (f.state === "move") say(f.a, pick(match.banter[f.key]), 1.6); }
    if ((sideT -= dt) <= 0) { sideT = rand(3, 6); match.chatter(); }          // the sidelines cannot keep quiet
    if (match.fightStep) match.fightStep(dt, roundNo);
  }

  // ------------------------------------------------------------------ set pieces
  const hovering = new Map();                                 // floating beings and the height they bob around
  const upright = (a) => { a.pitch = a.roll = a.sq = 0; };
  function moveTo(a, rx, rz, dur, after = "guard", gait = "walk") {
    const x0 = a.rx, z0 = a.rz; upright(a); a.pose = gait;
    if (Math.hypot(rx - x0, rz - z0) > 0.3) faceTo(a, rx, rz);
    tween(Math.max(0.05, dur), (u) => put(a, x0 + (rx - x0) * u, z0 + (rz - z0) * u), () => { a.pose = after; });
  }
  function hopTo(a, rx, rz, dur, height, after = "idle", spin = 0) {
    const x0 = a.rx, z0 = a.rz; upright(a);
    tween(Math.max(0.05, dur), (u) => { put(a, x0 + (rx - x0) * u, z0 + (rz - z0) * u, Math.sin(u * PI) * height); a.pitch = u * PI * 2 * spin; }, () => { a.pitch = 0; a.pose = after; });
  }
  function explode(p, colors, size = 1) {
    fx.flash(p, colors[0], 2 * size, 0.45); fx.shock(p, colors[1], 3.6 * size, 0.55); fx.smoke(p, 8);
    fx.burst(p, { n: Math.round(90 * size), colors, speed: 8 * size, up: 3, size: 0.15, life: 1.3 });
    sfx("boom"); jolt(0.7 * size); flash(0.2 * size);
  }
  function confetti(p, colors) { fx.burst(p, { n: 130, colors, speed: 6, up: 4, size: 0.15, life: 2.6, gravity: 3.5 }); }

  // ---- what the story scenes are allowed to do
  const FX = {
    confetti: (p) => confetti(p, [0xff8418, 0xffffff, 0x2f7df0, 0xffd60a]), stars: (p) => fx.burst(p, { n: 24, colors: [0xffd60a, 0xffffff], speed: 3, size: 0.13 }),
    smoke: (p) => fx.smoke(p, 9), sparkle: (p) => fx.burst(p, { n: 30, colors: [0xfff0a0, 0xffffff, 0x9fd4ff], speed: 1.6, up: 2, size: 0.09, life: 1.4, gravity: -0.6 }),
    shock: (p) => fx.shock(p, 0xffffff, 3, 0.5), sweat: (p) => fx.burst(p, { n: 12, colors: [0x9fd4ff], speed: 2.4, up: 1, size: 0.1 }), anger: (p) => fx.burst(p, { n: 18, colors: [0xff3a1a, 0xff8418], speed: 2.6, up: 2, size: 0.12 }),
  };
  const d = {
    modi, rahul, amit, sonia, ref,
    say: (a, text, secs = 2.4) => say(a, text, secs),
    call: (text, secs = 1.5, rank = 1) => call(text, secs, rank),
    shot: (kind2, a = null, secs = 0, b = null) => shot(kind2, a, secs, b),
    move: (a, rx, rz, secs, after = "idle", gait = "walk") => moveTo(a, rx, rz, secs, after, gait),
    hop: (a, rx, rz, secs, height, after = "idle") => hopTo(a, rx, rz, secs, height, after),
    face: (a, to) => (Array.isArray(to) ? faceTo(a, to[0], to[1]) : faceTo(a, to.rx, to.rz)),
    pose: (a, pose) => { if (pose !== "lie") { upright(a); a.y = FY + (a.floor || 0); } if (pose !== "lie" && pose !== "hit" && pose !== "dazed") a.pup.setTag("stars", false); a.pose = pose; },
    hold: (a, item) => hold(a, item),
    board: (lines) => { for (const [, h] of held) if (h.name === "whiteboard" && h.obj.userData.draw) h.obj.userData.draw(lines); },
    toss: (item, from, to, secs = 0.7) => { if (!props.held[item]) return; const o = props.held[item](); o.scale.multiplyScalar(from.scale); fx.throwIt(o, hand(from), head(to, 0), secs, { arc: 2.2, spin: [5, 6, 2] }); sfx("whoosh"); },
    pain: (a, word) => fx.pain(() => head(a, 0.7), word),
    fx: (kind2, a) => FX[kind2] && FX[kind2](head(a, 0.35)),
    sfx: (name) => sfx(name), crowd: (pose, secs) => crowdPose(pose, secs), shake: (k) => jolt(k),
    gates: (u) => set.openGates(u), gong: () => { set.strikeGong(); sfx("gong"); },
    corner: set.corners, advisorSpot: set.advisorSpots, gate: set.gates, radius: LIMIT,
    get state() { return { round: roundNo, hpModi: fm.hp, hpRahul: fr.hp, downsModi: fm.downs, downsRahul: fr.downs, ending }; },
    pick, rand,
  };

  const cine = (on) => { hud.cine = on; };
  // whatever a scene did, everyone is back in order before fighting resumes
  function tidy() {
    for (const a of named) hold(a, null);
    match.tidy();
  }
  function* scene(name, gen) { sceneName = name; hud.callT = 0; cine(true); yield* gen; cine(false); tidy(); shot("live"); }

  function* knockdown() {
    const down = pendingDown, up = down.foe, a = down.a; pendingDown = null; fighting = false; down.downs++; tally.downs++;
    settle(fm); settle(fr); down.state = "down"; refStun = 0; match.ref.pup.setTag("stars", false);
    a.pose = "lie"; a.pup.setTag("stars", true); shot("live");
    tween(0.45, (u) => { a.pitch = (PI / 2) * u * u; put(a, a.rx, a.rz, 0.42 * u + Math.sin(u * PI) * 1.0); }, () => { sfx("punch"); jolt(0.7); fx.shock(V(a.x, FY + 0.05, a.z), 0xffffff, 3, 0.5); });
    call(match.down.call(down), 1.3); sfx("gasp"); crowdPose("cheer", 2);
    const corner = set.corners[up === fm ? "modi" : "rahul"]; moveTo(up.a, corner[0] * 0.75, corner[1] * 0.75, 1.1, "strut");
    const ref2 = match.ref, coach = match.down.coach(down); coach.pose = "shock";
    say(coach, match.down.line(down), 2.6);
    const [rx, rz] = inRing(a.rx, a.rz - 2.8); moveTo(ref2, rx, rz, 0.8, "count"); yield 1.2; faceTo(ref2, a.rx, a.rz);
    const count = 3 + ((Math.random() * 5) | 0);
    for (let k = 1; k <= count; k++) { ref2.pose = "count"; call(String(k), 0.6); sfx("tick"); yield 0.65; }
    tween(0.5, (u) => { a.pitch = (PI / 2) * (1 - u); put(a, a.rx, a.rz, 0.42 * (1 - u)); });
    a.pose = match.down.after(down); a.pup.setTag("stars", false); coach.pose = "idle"; yield 0.6;
    call(pick(["HE IS UP!", "NOT FINISHED YET!"]), 1.2); sfx("roar", 1.2); say(a, match.down.up(down), 2);
    yield 1.0; settle(fm); settle(fr); fighting = true;
  }

  function* finisher() {
    const win = ending === "modi" ? fm : fr, lose = win.foe, A = win.a, D = lose.a;
    sceneName = "finisher"; finishing = true; fighting = false; pendingDown = null; settle(fm); settle(fr); refStun = 0; ref.pup.setTag("stars", false);
    cine(true); D.pose = "dazed"; D.pup.setTag("stars", true); A.pose = "guard"; call("FINISHER TIME!", 1.6); sfx("gong"); set.strikeGong(); sfx("gasp"); crowdPose("cheer", 2);
    let ax = -D.rx, az = -D.rz, L = Math.hypot(ax, az); if (L < 1) { ax = A === modi ? -1 : 1; az = 0; L = 1; }
    const [tx, tz] = inRing(D.rx + (ax / L) * 7, D.rz + (az / L) * 7);
    moveTo(ref, 0, -LIMIT + 0.6, 0.9, "stop"); moveTo(A, tx, tz, 0.9, "guard"); shot("wide"); yield 1.1;
    faceTo(A, D.rx, D.rz); faceTo(D, A.rx, A.rz); faceTo(ref, 0, 0);
    if (A === modi) {
      hold(A, "lotus"); A.pose = "windup"; say(A, "Mitron... MEGA LOTUS BOMB!", 2.4); shot("close", A); sfx("rumble"); yield 1.9;
      shot("two", A, 0, D); A.pose = "throw"; hold(A, null); sfx("whoosh");
      const sky = V(D.x, FY + 7, D.z); fx.throwIt(prop("lotus", 1.8), hand(A), sky, 0.9, { spin: [3, 9, 2] }); yield 0.9;
      const giant = prop("lotus"), base = giant.scale.x; dyn.add(giant); shot("sky", D); sfx("divine"); call("THE LOTUS BLOOMS!", 1.8);
      tween(1.8, (u) => { const o = Math.min(1, u * 1.3); giant.userData.bloom && giant.userData.bloom(o); giant.position.set(D.x, FY + 7, D.z); giant.rotation.y = u * 3; giant.rotation.x = 0.35 * o; giant.scale.setScalar(base * (2 + 8.5 * o)); });
      for (let k = 0; k < 10; k++) { fx.burst(V(D.x + rand(-3, 3), FY + 7, D.z + rand(-3, 3)), { n: 10, colors: [0xff6fa8, 0xffc0d8, 0xfff0a0], speed: 1.2, up: 0, size: 0.18, life: 2.4, gravity: 1.2 }); yield 0.2; }
      shot("face", D); D.pose = "shock"; say(D, "...Mummy?", 1.3); yield 1.4;
      shot("slam", D); sfx("whoosh"); tween(0.55, (u) => { giant.position.y = FY + 7 - 5.4 * u * u; }, () => dyn.remove(giant)); yield 0.55;
      const to = chest(D); explode(to, [0xff6fa8, 0xff8a1a, 0xffffff, 0x3cd070], 2.4); bloom(to, 8); call("PHATAAAK!", 1.6);
      confetti(to, [0xff6fa8, 0xff9ac0, 0xffffff]); yield 0.5;
    } else {
      A.pose = "slapWind"; say(A, "Enough. MEGA... SLAP!", 2.4); shot("close", A); sfx("rumble"); crowdPose("watch"); yield 1.9;
      const s = D.rx > 0 ? -1 : 1, palm = prop("palm"), base = palm.scale.x; dyn.add(palm); shot("slam", { x: D.x - s * 2.6, z: D.z, y: FY }); sfx("divine"); call("THE PALM DESCENDS!", 1.8);
      tween(1.8, (u) => { const o = Math.min(1, u * 1.4); palm.position.set(D.x - s * (4.5 + 1.2 * o), FY + 0.4 + (1 - o) * 9, D.z); palm.rotation.set(0, s * 0.3, s * 0.45 * o, "YXZ"); palm.scale.setScalar(base * (1 + 4.5 * o)); });
      yield 2.0; shot("face", D); D.pose = "shock"; say(D, "Amit bhai... AMIT BHAI!", 1.4); say(amit, "This was not in the plan!", 2); amit.pose = "shock"; yield 1.5;
      shot("slam", { x: D.x - s * 1.5, z: D.z, y: FY }); A.pose = "slap"; sfx("whoosh");
      tween(0.3, (u) => { palm.position.x = D.x - s * 5.7 + s * 6.2 * u * u; palm.rotation.set(0, s * 0.3, s * (0.45 - u), "YXZ"); }); yield 0.26;
      const at = chest(D); sfx("slap"); flash(0.9); explode(at, [0xffd060, 0xffffff, 0xff8a1a], 2.4); call("THAPPAAAD!!", 1.8); fx.pain(() => head(D, 0.75), "CHATAAK!"); yield 0.22;
      const [fx1, fz1] = inRing(D.rx + s * 9, D.rz); shot("wide"); D.pose = "hit"; hopTo(D, fx1, fz1, 1.2, 6, "dazed", 3);
      tween(0.7, (u) => { palm.position.x += s * 0.25 * (1 - u); palm.scale.setScalar(base * 5.5 * Math.max(0.02, 1 - u)); }, () => dyn.remove(palm)); yield 1.25;
    }
    lose.hp = 0; bars(); fx.pain(() => head(D, 0.75), "K.O.!"); hold(A, null); A.pose = "guard"; sfx("bonk");
    yield* knockout(D);
    cine(false);
  }

  function* knockout(loser) {
    const winner = loser === modi ? rahul : modi;
    loser.pose = "lie"; loser.pup.setTag("stars", true); crowdPose("cheer", 3); sfx("roar", 1.4);
    const x0 = loser.rx, z0 = loser.rz, [x1, z1] = inRing(x0 * 0.7, z0, 6);
    shot("two", loser, 0, winner);
    tween(0.65, (u) => { loser.pitch = (PI / 2) * u * u; put(loser, x0 + (x1 - x0) * u, z0 + (z1 - z0) * u, 0.42 * u + Math.sin(u * PI) * 1.6); }, () => { sfx("punch"); jolt(0.8); fx.shock(V(loser.x, FY + 0.05, loser.z), 0xffffff, 3.4, 0.5); });
    winner.pose = "idle"; yield 1.1;
    const [rx, rz] = inRing(loser.rx, loser.rz - 2.8); moveTo(ref, rx, rz, 0.7, "count"); yield 0.75; faceTo(ref, loser.rx, loser.rz); shot("two", loser, 0, ref);
    for (let k = 1; k <= 10; k++) { ref.pose = "count"; call(String(k), 0.4); sfx("tick"); if (k === 6) shot("flat", loser); if (k === 9) shot("two", loser, 0, winner); yield 0.42; }
    call("K.O.!", 1.4); sfx("bell"); sfx("roar", 1.5); ref.pose = "idle"; yield 1.5;
  }
  function raiseHand(w) { const x = w.rx + (w.rx > 0 ? -2 : 2); moveTo(ref, x, w.rz - 0.3, 0.6, "raise"); tween(0.62, () => {}, () => { ref.yaw = PI; }); }

  function* modiWins() {
    sceneName = "ending-modi"; cine(true);
    moveTo(modi, clamp(modi.rx, -3, 3), 1.5, 0.8, "celebrate"); yield 0.85;
    shot("low", modi); modi.yaw = PI; raiseHand(modi); crowdPose("cheer", 9); amit.pose = "dance"; sonia.pose = "facepalm";
    call("WINNER: MODI JI!", 3); sfx("fanfare"); confetti(head(modi, 1.2), [0xff8418, 0xffffff, 0x1f9d55, 0xffd60a]); say(modi, "Mitron, what a fight!", 2.6); yield 2.8;
    yield* scene("epilogue-modi", story.afterModiWins(d));
  }

  function* comeback() {
    sceneName = "comeback"; cine(true);
    moveTo(rahul, clamp(rahul.rx, -3, 3) || 2.5, 1.5, 0.8, "celebrate"); yield 0.85;
    shot("low", rahul); rahul.yaw = PI; raiseHand(rahul); crowdPose("cheer", 3.4); sonia.pose = "dance"; amit.pose = "facepalm";
    call("RAHUL WINS?!", 2.2); sfx("fanfare"); say(rahul, "Aloo power! I am the champion!", 3);
    for (let k = 0; k < 5; k++) { confetti(head(rahul, 1.3), [0xffc21a, 0xffe680, 0x2f7df0]); fx.throwIt(prop("goldBar", 1.2), head(rahul, 2.5).add(V((k - 2) * 0.6, 1, 0.4)), V(rahul.x + (k - 2) * 0.8, FY + 0.1, rahul.z + 1.2), 0.9, {}); yield 0.6; }
    // ---- something stirs
    call("...wait.", 1.8); sfx("rumble"); sfx("gasp"); crowdPose("watch"); jolt(0.35); sonia.pose = "idle"; amit.pose = "idle";
    shot("two", modi, 0, rahul); moveTo(rahul, 5.6, 1.0, 0.9, "shock"); moveTo(ref, -6, -4.5, 0.9, "stop"); yield 1.5; faceTo(rahul, 0, -1);
    modi.pup.setTag("stars", false); say(amit, "Ah. Right on schedule.", 2.4); amit.pose = "nod"; yield 1.2; say(rahul, "Why is he floating?!", 2.4);
    // ---- he rises: slow to leave the sand, one full turn, then hanging there, breathing
    const x0 = modi.rx, z0 = modi.rz, yaw0 = modi.yaw, turn = Math.atan2(Math.sin(PI - yaw0), Math.cos(PI - yaw0)) + PI * 2, RISE = 6, TOP = 4.4;
    modi.pose = "levitate"; shot("rise", modi);
    tween(RISE, (u) => {
      const s = 0.5 - 0.5 * Math.cos(PI * u), up = Math.min(1, s * 2.4);
      modi.yaw = yaw0 + turn * s; modi.pitch = (PI / 2) * (1 - up) * (1 - up);
      put(modi, x0 * (1 - s), z0 * (1 - s) - 2 * s, 0.42 * (1 - up) + TOP * s);
    }, () => hovering.set(modi, FY + TOP));
    for (let k = 0; k < 60; k++) {
      const a = k * 0.55, h = (k % 12) * 0.28;
      for (const o of [0, PI]) fx.burst(V(modi.x + Math.cos(a + o) * 2.1, FY + 0.2 + h + (modi.y - FY) * 0.5, modi.z + Math.sin(a + o) * 2.1), { n: 3, colors: [0xffffff, 0x9fd4ff, 0xffd060], speed: 0.25, up: 1.6, size: 0.11, life: 1.5, gravity: -0.8 });
      if (k % 15 === 0) { fx.shock(V(modi.x, FY + 0.05, modi.z), 0x9fd4ff, 9, 1.2); if (view && ctx.atmosphere.flash) ctx.atmosphere.flash(ctx.calm ? 0.25 : 0.6, { distance: 50 }); }
      yield 0.1;
    }
    modi.pup.setTag("glow", true); fx.flash(head(modi, 0), 0xffffff, 1.4, 0.6); sfx("conch"); jolt(0.5);
    shot("face", modi); yield 1.8;
    shot("low", modi); say(modi, "Angena gatram...", 4); shared.sound.clip(centre); yield 4.2;
    // ---- the transformation
    flash(1); explode(chest(modi), [0xffd060, 0xffffff, 0x3c78ff], 2.6);
    hovering.delete(modi); modi.pup.hide(); modi.hidden = true;
    put(vishnu, 0, -2.5, 1.5); vishnu.yaw = PI; vishnu.pose = "vishnu"; vishnu.hidden = false; vishnu.scale = BIG; halo.visible = throne.visible = naga.visible = true;
    const tb = prop("lotusThrone").scale.x, nb = prop("sheshnag").scale.x;
    tween(2.6, (u) => {
      const s = 1 - (1 - u) * (1 - u) * (1 - u);
      vishnu.scale = BIG + (VISHNU - BIG) * s; halo.scale.setScalar(0.5 + 0.5 * vishnu.scale);
      throne.scale.setScalar(tb * (0.2 + 4.6 * s)); throne.position.set(vishnu.x, FY + 0.05, vishnu.z); throne.rotation.y = (1 - s) * 3;
      const y = FY + 0.35 * 4.8 * s + 0.5; vishnu.y = y;
      naga.scale.set(nb * 4.8 * s, nb * 4.8 * Math.max(0.05, s), nb * 4.8 * s); naga.position.set(vishnu.x, FY + 0.4, vishnu.z - 1.9); naga.rotation.y = PI;
    }, () => hovering.set(vishnu, FY + 2.2));
    shot("low", vishnu); call("VISHNU AVATAR!", 3.4, 2); sfx("divine"); crowdPose("bow"); amit.pose = "namaste"; sonia.pose = "namaste"; ref.pose = "namaste";
    for (let k = 0; k < 24; k++) { fx.burst(V(C.x + rand(-8, 8), FY + 11, C.z + rand(-6, 4)), { n: 9, colors: [0xff6fa8, 0xffa51a, 0xfff0a0], speed: 1, up: -0.5, size: 0.2, life: 4.4, gravity: 0.6 }); yield 0.16; }
    // ---- regret
    moveTo(rahul, 3.6, 2.6, 0.8, "kneel"); moveTo(sonia, 5.6, 3.2, 0.8, "namaste"); yield 0.85; faceTo(rahul, vishnu.rx, vishnu.rz); faceTo(sonia, vishnu.rx, vishnu.rz); shot("close", rahul);
    say(rahul, "PRABHU!! Maaf kar do!", 2.4); sfx("gasp"); yield 2.5;
    say(sonia, "Beta, say sorry nicely.", 2.4); yield 2.2;
    say(rahul, "Take my potato gun! Take all the gold!", 2.8);
    for (let k = 0; k < 6; k++) { fx.throwIt(prop("goldBar"), chest(rahul), V(rahul.x - 1.4 - (k % 3) * 0.4, FY + 0.1 + (k > 2 ? 0.25 : 0), rahul.z - 0.5 + (k % 3) * 0.5), 0.5, { arc: 1 }); sfx("kaching"); yield 0.18; }
    yield 1.6; shot("close", amit); say(amit, "Chanakya says: never argue with God.", 2.6); yield 2.8;
    shot("low", vishnu); vishnu.pose = "bless"; say(vishnu, "Tathastu... but not today.", 2.6); sfx("conch"); yield 2.8;
    // ---- one shot
    vishnu.pose = "discus"; yield 0.9;
    moveTo(sonia, 2, 6.5, 0.4, "shock"); shot("launch"); const from = joint(vishnu, "hand2R"), to = chest(rahul);
    vishnu.pup.setTag("chakra", false); sfx("whoosh"); sfx("zap");
    fx.throwIt(prop("chakra", 3), from, to, 0.8, { arc: 0.6, spin: [0, 0, 34] });
    for (let k = 0; k < 7; k++) { fx.flash(from.clone().lerp(to, k / 7), 0xffd060, 0.6, 0.3); yield 0.114; }
    flash(0.9); explode(to, [0xffd060, 0xffffff, 0xff8a1a], 2.3); sfx("bonk"); call("ONE SHOT!", 2); fr.hp = 0; bars(); fx.pain(() => head(rahul, 0.8), "TATHASTU!");
    fx.throwIt(prop("chakra", 3), to, from, 0.9, { arc: 3, spin: [0, 0, -30], done: () => { vishnu.pup.setTag("chakra", true); vishnu.pose = "vishnu"; } });
    rahul.pose = "hit"; rahul.pup.setTag("stars", true); sfx("boing");
    const rx0 = rahul.rx, rz0 = rahul.rz, [ox, oz] = [LIMIT + 0.6, 3];
    tween(1.7, (u) => { put(rahul, rx0 + (ox - rx0) * u, rz0 + (oz - rz0) * u, Math.sin(u * PI) * 7.5); rahul.pitch = u * PI * 6.5; }, () => {
      rahul.pose = "lie"; rahul.pitch = PI / 2; rahul.sq = 0.4; put(rahul, ox, oz, 0.4); sfx("punch"); jolt(0.8);
      fx.shock(V(rahul.x, FY + 0.2, rahul.z), 0xffffff, 3, 0.5); fx.smoke(V(rahul.x, rahul.y, rahul.z), 10); fx.pain(() => head(rahul, 0.9), "OOF!");
    });
    yield 2.2; shot("flat", rahul); say(sonia, "Beta!!", 1.4); yield 1.7;
    shot("low", vishnu); moveTo(ref, -4.5, 0.6, 0.8, "raise"); yield 0.85; ref.yaw = PI;
    call("WINNER: VISHNU JI!", 3, 2); sfx("divine"); sfx("roar", 1.6); confetti(head(vishnu, 1), [0xffd060, 0xffffff, 0xff6fa8]); yield 3.4;
    // ---- back to normal
    flash(1); fx.flash(chest(vishnu), 0xffffff, 5, 0.7); sfx("whoosh");
    put(sonia, ...set.advisorSpots.sonia); faceTo(sonia, 0, 0); sonia.pose = "facepalm";
    hovering.delete(vishnu); vishnu.pup.hide(); vishnu.hidden = true; halo.visible = throne.visible = naga.visible = false;
    modi.hidden = false; modi.sm = null; upright(modi); put(modi, 0, -1); modi.yaw = PI; modi.pose = "celebrate"; modi.pup.setTag("glow", false); modi.pup.setTag("gloveL", true); modi.pup.setTag("gloveR", true);
    shot("low", modi); crowdPose("cheer", 7); call("WINNER: MODI JI!", 3); sfx("fanfare"); say(modi, "Mitron, whatsup!", 2.8); moveTo(ref, -2, -1, 0.4, "raise"); confetti(head(modi, 1.2), [0xff8418, 0xffffff, 0x1f9d55]); amit.pose = "dance"; yield 3;
    // Rahul climbs back to concede
    const bx = rahul.rx, bz = rahul.rz; upright(rahul); rahul.pose = "walk";
    tween(0.9, (u) => { put(rahul, bx + (4.8 - bx) * u, bz + (1.6 - bz) * u, Math.sin(u * PI) * 3); }, () => { rahul.pose = "kneel"; rahul.yaw = PI; rahul.pup.setTag("stars", false); });
    shot("live"); yield 1.0; shot("close", rahul); say(rahul, "Ok... you win...", 2.6); yield 3.0;
    yield* scene("epilogue-comeback", story.afterComeback(d));
  }

  // one round of free fighting; `until` can end it early once nobody is half way through a move
  function* fightRound(n, until) {
    roundNo = n; sceneName = "round" + n; roundT = 0; fm.downs = fr.downs = 0; shot("live");
    const r = match.ref, busy = () => [fm, fr].some((f) => f.state === "weapon" || f.state === "held");
    for (const a of [fm.a, fr.a]) if (Math.hypot(a.rx, a.rz) > 6) moveTo(a, a === fm.a ? -4 : 4, 0, 0.8, "guard");
    call("ROUND " + n, 1.3); sfx("bell"); moveTo(r, 0, match.refBack || -4.5, 0.7, match.refReady || "raise"); yield 1.2; call("FIGHT!", 0.8); yield 0.5;
    r.pose = (match.refPoses || ["walk", "idle"])[1]; settle(fm); settle(fr); fm.cool = fr.cool = 0.3; fm.wcool = rand(2, 6); fr.wcool = rand(2, 6); fighting = true;
    while (roundT < api.roundSeconds) {
      yield 0.05;
      if (pendingDown) yield* knockdown();
      if (until && until() && !busy()) return;
    }
  }
  function stopFight() { fighting = false; pendingDown = null; settle(fm); settle(fr); refStun = 0; match.ref.pup.setTag("stars", false); }
  function ding() { sfx("bell"); call("DING DING!", 1.2); crowdPose("cheer", 1.6); sfx("roar", 1); }

  // ------------------------------------------------------------------ the first match
  const neta = kind !== "neta" ? null : {
    key: "neta", title: "Modi vs Rahul", ref, sides: { A: amit, B: sonia }, banter: story.BANTER, arsenal: ARSENAL, weapons: WEAPONS,
    target(f, round, t) {
      const loser = ending === "modi" ? fr : fm, p = clamp(((round - 1) + t) / 3, 0, 1);
      const path = f === loser ? [100, 72 - swing, 44 - swing * 0.5, 8] : [100, 72 + swing, 55 + swing * 0.5, 36];
      const i = Math.min(2, Math.floor(p * 3)), u = p * 3 - i;
      return path[i] + (path[i + 1] - path[i]) * u;
    },
    pain: (def2, o) => fx.pain(() => head(def2.a, 0.7), o.word || pick(OUCH)),
    stars: () => true, canDrop: () => true,
    react(def2) { sideline(def2 === fm ? amit : sonia, pick(["facepalm", "shock"])); sideline(def2 === fm ? sonia : amit, pick(["cheer", "dance"])); },
    down: {
      coach: (f) => (f === fm ? amit : sonia), line: (f) => (f === fm ? "Get up! Think of the strategy!" : "Beta! Utho beta!"),
      call: (f) => pick(["DOWN!", "DOWN GOES " + f.key.toUpperCase() + " JI!"]), up: (f) => (f === fm ? "Mitron, I only slipped!" : "I was just checking the floor!"), after: () => "guard",
    },
    chatter() {
      const r = Math.random();
      if (r < 0.42) sideline(amit, pick(["angry", "point", "advise", "facepalm"]), pick(story.BANTER.amit));
      else if (r < 0.84) sideline(sonia, pick(["wave", "shock", "advise", "cheer"]), pick(story.BANTER.sonia));
      else if (r < 0.92) say(ref, pick(story.BANTER.ref), 1.8);
      else call(pick(story.COMMENTARY), 1.6, 0);
    },
    set() {},
    reset() {
      setFighters(modi, "modi", "MODI JI", rahul, "rahul", "RAHUL JI");
      for (const a of [modi, rahul, ref, amit, sonia]) a.hidden = false;
      for (const [a, rx, rz] of [[modi, ...set.gates.modi], [rahul, ...set.gates.rahul], [ref, 0, -4.5]]) {
        upright(a); put(a, rx, rz); faceTo(a, 0, 0); a.pose = a === ref ? "idle" : "guard"; a.sm = null; a.pup.setTag("stars", false);
      }
      vishnu.pup.setTag("chakra", true); put(vishnu, 0, 0);
    },
    tidy() {
      for (const [a, key] of [[amit, "amit"], [sonia, "sonia"]]) { const s = set.advisorSpots[key]; upright(a); put(a, s[0], s[1]); faceTo(a, 0, 0); a.pose = "idle"; }
      for (const a of [modi, rahul]) { a.pup.setTag("gloveL", true); a.pup.setTag("gloveR", true); a.pup.setTag("stars", false); }
    },
    *bout() {
      ending = forced || (Math.random() < cfg.modiOdds ? "modi" : "vishnu"); forced = null; swing = rand(-16, 16); finishing = false;
      yield* scene("entrance", story.entrance(d));
      for (let n = 1; n <= 3; n++) {
        yield* fightRound(n, n === 3 ? () => roundT > api.roundSeconds * 0.75 : null);
        if (n === 3) break;
        stopFight(); ding(); moveTo(ref, 0, -5, 0.8, "stop"); yield 1.3;
        yield* scene("corner" + n, story.cornerBreak(d, n));
      }
      yield* finisher(); yield* ending === "modi" ? modiWins() : comeback();
    },
  };

  // ------------------------------------------------------------------ the engine as the second match sees it
  const hide = (a) => { a.hidden = true; a.pup.hide(); }, unhide = (a) => { a.hidden = false; a.sm = null; };
  const E = {
    cast, V, C, FY, LIMIT, root: dyn, staticRoot: root, stadium: set, fx, hovering, halo, fm, fr, rand, pick,
    put, inRing, faceTo, upright, moveTo, hopTo, tween, sideline, hide, unhide, setFighters, fightRound, stopFight, ding, scene, cine,
    sfx, say, call, shot, flash, jolt, crowdPose, confetti, explode, bars, hit, missed, landed, reactTo, prop, head, chest, hand, forward,
    gates: (u) => set.openGates(u), clock: () => clock, roundT: () => roundT, roundSeconds: () => api.roundSeconds, fighting: () => fighting, props,
  };
  match = kind === "neta" ? neta : createMathura(E);
  match.set(true);
  for (const a of named) { a.floor = 0; hide(a); }
  const title = match.title === "Krishna vs Kans" ? "Krishna vs Kamsa" : match.title;
  set.setTitle && set.setTitle(title);

  function reset() {
    tweens.length = 0; fx.clear(); hud.bubbles.length = 0;
    sceneName = ""; fighting = false; pendingDown = null; refStun = 0; roundNo = 1; roundT = 0; fm.hp = fr.hp = 100; fm.streak = fr.streak = 0;
    halo.visible = false; if (throne) throne.visible = naga.visible = false; hovering.clear(); hud.callT = 0; hud.callText = ""; shake = 0; shot("live"); cine(false); set.openGates(0);
    for (const a of named) { a.floor = 0; hide(a); }
    match.reset(); settle(fm); settle(fr); tidy(); bars();
    crowdPose("watch");
  }
  // jump straight to a fresh bout (used for testing)
  function start(opts = {}) {
    forced = opts.ending === "modi" || opts.ending === "vishnu" ? opts.ending : null; history.length = 0; wait = 0;
    reset(); script = show();
  }
  function* show() { for (;;) { reset(); tally.bouts++; yield* match.bout(); } }

  // ------------------------------------------------------------------ per frame
  const proj = V(0, 0, 0);
  function simStep(dt) {
    clock += dt;
    if (fighting) fightStep(dt);
    for (let i = tweens.length - 1; i >= 0; i--) { const w = tweens[i]; if (!w) continue; w.t += dt; const u = Math.min(1, w.t / w.dur); w.step(u); if (u >= 1) { tweens.splice(tweens.indexOf(w), 1); w.done && w.done(); } }
    wait -= dt; let guard = 0; while (wait <= 0 && guard++ < 8) wait += script.next().value;
    for (const [a, y] of hovering) a.y = y + Math.sin(clock * 1.7) * 0.18;
    for (const a of named) if (!a.hidden) animate(a, dt);
    placeHeld();
    fx.update(dt);
    cheerCool -= dt;
    if (moodT < 1e8 && (moodT -= dt) <= 0) { moodT = 1e9; mood = "watch"; }
    if (hud.callT > 0) hud.callT -= dt;
    for (let i = hud.bubbles.length - 1; i >= 0; i--) if ((hud.bubbles[i].t -= dt) <= 0) { hud.bubbles[i].dead = true; hud.bubbles.splice(i, 1); }
  }
  const frameState = { near: false, view: false, cheer: false };
  function update(dt, playerDist) {
    dt = Math.min(dt, 0.05);
    near = view || playerDist < NEAR;
    dyn.visible = near;
    frameState.near = near; frameState.view = view; frameState.cheer = mood === "cheer";
    set.update(dt, ctx.time, frameState);
    if (!near) return;
    hud.vishnuOn = ending === "vishnu" || forced === "vishnu"; if (hud.noteT > 0) hud.noteT -= dt;
    if (!ready) { ready = true; }
    for (let step = 0; step < cfg.timeScale; step++) simStep(dt);
    const whole = dt * cfg.timeScale;
    cast.kit.group.visible = view || onScreen;
    cast.kit.setLook((ctx.atmosphere.state && ctx.atmosphere.state.clearing) || 0);
    cast.kit.flush();
    if (halo.visible) {
      const h = head(vishnu, 0.35); halo.position.copy(h).addScaledVector(forward(vishnu), -0.55); halo.rotation.set(0, vishnu.yaw, 0); halo.children.forEach((o, i) => { if (i) o.scale.y = 1 + Math.sin(clock * 6 + i) * 0.18; });
    }
    shake *= Math.exp(-4 * whole); hud.flashA *= Math.exp(-3.2 * whole);
    const left = Math.max(0, Math.ceil(api.roundSeconds - roundT));
    hud.roundLabel = "ROUND " + Math.min(3, roundNo) + " · " + Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0");
    if (view) { camS.copy(ctx.camera.position); toStory(camS); }
  }
  function setQuality(level) { fx.setScale(level === "low" ? 0.5 : level === "medium" ? 0.75 : 1); cast.kit.setShadows(level !== "low"); set.setQuality && set.setQuality(level); }
  /** where a head is on screen (for the speech bubbles): NDC x, y and z (< 1: in front of the camera) */
  function headScreen(a, up, out) { out.copy(head(a, up)); toWorld(out); out.project(ctx.camera); return out; }

  /**
   * Make the next result Modi's win ("modi") or Modi's loss and the Vishnu comeback ("vishnu"). Before the finisher of the current bout has started the
   * bout simply flows into that ending (the health bars steer towards it from now on); once the finisher is under way that bout is finished cleanly and the
   * ending is queued for the next one; a stage nobody is watching starts a fresh bout with it. Returns "now", "queued", "already", "restarted" (or null here).
   * The default is untouched: without a call the endings stay random (MODI_ODDS).
   */
  function forceEnding(e) {
    if (kind !== "neta" || (e !== "modi" && e !== "vishnu")) return null;
    const who = e === "vishnu" ? "Vishnu" : "Modi";
    let mode;
    if (!near && !view) { start({ ending: e }); mode = "restarted"; note(who + " ending: a new bout starts with it"); }
    else if (!finishing) {
      if (ending === e) { forced = null; mode = "already"; note(who + " ending is already set for this bout"); }
      else { ending = e; forced = null; mode = "now"; note(who + " ending locked in for this bout"); }
    } else if (ending === e) { mode = "already"; note(who + " is already winning this bout"); }
    else { forced = e; mode = "queued"; note(who + " ending queued for the next bout"); }
    hud.vishnuOn = ending === "vishnu" || forced === "vishnu";
    ctx.events.emit("arena:ending", { id, ending: e, mode });
    return mode;
  }

  function enter() {                                              // the player parks by the stage: glide over from wherever the chase camera is
    view = true; cam.pos.copy(ctx.camera.position); toStory(cam.pos);
    cam.look.copy(ctx.camera.position).add(ctx.camera.getWorldDirection(proj).multiplyScalar(14)); toStory(cam.look);
    cam.cut = false;
  }
  function exit() { view = false; hud.bubbles.length = 0; hud.flashA = 0; }

  const api = {
    id, title, root, hud, set, S, def, centre,
    roundSeconds: cfg.roundSeconds,
    update, direct, enter, exit, headScreen, start, setQuality, forceEnding, canForce: kind === "neta",
    get view() { return view; }, get near() { return near; },
    setOnScreen(v) { onScreen = v; },
    /** testing: hold the ringside camera at a story-space position and look-at (null releases it) */
    debugCam(pos, look) { dbgCam = pos ? { pos, look } : null; },
    toWorld, toStory,
    /** testing: advance the simulation without rendering */
    ff(sec, stepDt = 0.05) { const n = Math.ceil(sec / stepDt); for (let i = 0; i < n; i++) simStep(stepDt); cast.kit.flush(); return this.state; },
    /** testing: run until the scene name starts with `name` (or `maxSec` passes); returns the seconds it took */
    seek(name, maxSec = 900, stepDt = 0.05) { let t = 0; while (t < maxSec && !sceneName.startsWith(name)) { simStep(stepDt); t += stepDt; } cast.kit.flush(); return +t.toFixed(1); },
    get state() { return { id, view, near, ending, forced, scene: sceneName, round: roundNo, roundT: +roundT.toFixed(1), fighting, hp: { left: Math.round(fm.hp), right: Math.round(fr.hp) }, mood, cheers: cheerFx, tally: { ...tally }, last: history.slice(-6) }; },
    dispose() {
      ctx.scene.remove(root);
      fx.dispose(); cast.kit.dispose(); set.dispose(); match.dispose && match.dispose();
      for (const x of owned) x.dispose && x.dispose();
      for (const [, h] of held) dyn.remove(h.obj);
    },
  };
  start();
  return api;
}

// The second match: Krishna against Kamsa. Round one is the wrestling bout with Chanura (Balarama takes Mushtika on the
// side), then Kamsa himself comes down with sword, shield and the demons he once sent after the child. Unlike the first
// match nothing is left to chance: every exchange is random but Krishna always wins. He is never knocked down and shows
// no pain; hits that reach him are play to him.
//   createMathura(E) -> a match object the engine in arena.js can run
import * as THREE from "three";
import { createMathuraProps } from "./arena-mathura-props.js";
import * as story from "./arena-mathura-story.js";
import { ACTOR_K } from "./arena-actors.js";

const PI = Math.PI, TAU = PI * 2;

const BANTER = {
  krishna: ["Hehe!", "Catch me, uncle!", "Is that all?", "This is more fun than stealing butter.", "You seem tense.", "Shall I play you a tune?", "Too slow!"],
  chanura: ["I will fold you like a chapati!", "Stand still, child!", "My knees! He is so slippery!", "I trained eleven years for THIS?", "Why is the boy so heavy?"],
  kans: ["I am the KING!", "Stop smiling!", "Eight... no... EIGHT!", "Guards? GUARDS?", "I am not scared. YOU are scared.", "Hold still, nephew!"],
  nanda: ["Careful, Lalla!", "Yashoda will blame me!", "Wah, my boy!", "Who will look after the cows?", "Do not pull his moustache!"],
  mantri: ["Brilliant, Maharaj! Almost!", "I have urgent work elsewhere.", "Perhaps apologise?", "The omens are... interesting.", "I never liked this plan."],
  narada: ["Narayan, Narayan!", "What drama!", "I told him. Nobody listens.", "Such leela!", "Someone bring me popcorn."],
};
const COMMENTARY = ["THE LEELA CONTINUES!", "CHANURA REGRETS HIS CAREER", "MATHURA CANNOT BELIEVE IT", "UNCLE OF THE YEAR? NO.", "BUTTER POWER!", "KAMSA CHECKS THE EXIT"];
const OUCH = ["AIYO!", "HAI RE!", "OOF!", "MUMMY!", "DHISHOOM!", "BAAP RE!", "NOT AGAIN!"];
const LEELA = ["HEHE!", "LEELA!", "WHEE!", "MISSED ME?"];
const SIGNS = ["KANHA!", "JAI DAU JI", "MAKHAN CHOR FC", "UNCLE NO. 1?", "THIS IS NOT FAIR", "NANDLAL ZINDABAD", "I CAME FOR THE LADDOOS", "8 IS LUCKY"];
const ARSENAL = { krishna: ["flute", "flute", "makhan", "makhan", "cows", "govardhan"], chanura: ["stomp", "charge"], kans: ["slash", "slash", "bull", "whirlwind", "crane"] };

export function createMathura(E) {
  const cast = E.cast.mathura, c = cast, props = createMathuraProps();
  const { V, put, rand, pick, sfx, say, call, shot } = E;
  for (const a of c.list) a.size = a.scale;

  // ---- scenery that only this match shows: Kamsa's dais is part of the stage (always drawn), the elephant comes and goes with the simulation
  const set = new THREE.Group(); set.name = "mathura"; E.root.add(set);
  const dais = props.dais(story.DAIS); dais.position.set(E.C.x, E.FY, E.C.z + story.DAIS_Z); E.staticRoot.add(dais);
  const elephant = props.elephant(); elephant.scale.setScalar(1.15); set.add(elephant);
  set.visible = false;
  // the camera treats the elephant as one more (very large) person
  const gaj = { x: 0, y: E.FY, z: 0, rx: 0, rz: 0, yaw: 0, scale: 2.6, hidden: false };
  function setElephant(rx, rz, lift) {
    gaj.rx = rx; gaj.rz = rz; gaj.x = E.C.x + rx; gaj.z = E.C.z + rz;
    elephant.position.set(gaj.x, E.FY + lift, gaj.z); elephant.rotation.set(0, gaj.yaw, 0);
  }
  const soul = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.4, 1.6), transparent: true, opacity: 0.92, fog: false }));
  soul.visible = false; E.root.add(soul);
  const discs = new Map(), litter = [];

  const M = {
    cast, props, elephant, gaj, setElephant,
    // the four-armed form, for a moment, behind the child
    glimpse(on) {
      const v = E.cast.vishnu, k = c.krishna;
      if (!on) { if (!v.hidden) E.fx.flash(E.chest(v), 0xffffff, 3, 0.5); E.hovering.delete(v); E.hide(v); E.halo.visible = false; return; }
      E.upright(v); put(v, k.rx, k.rz - 2.6, 2.4); v.yaw = PI; v.pose = "vishnu"; v.scale = 4.2 * ACTOR_K; v.sm = null; E.unhide(v); E.halo.visible = true; E.halo.scale.setScalar(2.6); E.hovering.set(v, E.FY + 2.4);
    },
    discus(who, u = 0) {
      if (!who) { for (const d of discs.values()) E.root.remove(d); discs.clear(); return; }
      let d = discs.get(who); if (!d) { d = E.prop("chakra", 1.8); E.root.add(d); discs.set(who, d); }
      d.position.copy(E.head(who, 1.0)); d.rotation.z = u * 40;
    },
    soul(p, k = 1) { soul.visible = !!p; if (p) { soul.position.copy(p); soul.scale.setScalar(k * (1 + Math.sin(performance.now() / 60) * 0.12)); } },
    litter(o) { litter.push(o); },
  };

  // ------------------------------------------------------------------ weapons
  // Kamsa's and Chanura's tricks that reach Krishna only tickle him
  const tickle = (att, def, dmg, o = {}) => E.hit(att, def, Math.min(dmg, 5), Object.assign({ push: 7 }, o));
  const moveStuff = (obj, dur, step, done) => { E.root.add(obj); E.tween(dur, (u) => step(u, obj), () => { E.root.remove(obj); done && done(); }); };
  const smokeAt = (p, n = 8, col) => E.fx.smoke(p, n, col);

  const WEAPONS = {
    *flute(f) {
      const a = f.a, def = f.foe; a.pose = "flute"; a.pup.setTag("flute", true); a.pup.setTag("fluteBelt", false); say(a, pick(["A little tune, uncle!", "Listen...", "Murli time!"]), 1.6); sfx("flute"); if (Math.random() < 0.5) shot("close", a, 1.4);
      for (let k = 0; k < 7; k++) { E.fx.throwIt(props.note(), E.head(a, 0.05), E.head(def.a, 0.2).add(V(rand(-0.7, 0.7), rand(-0.4, 0.7), rand(-0.5, 0.5))), 0.7, { arc: 1 + (k % 3) * 0.5 }); yield 0.16; }
      yield 0.25;
      if (E.landed(def, E.chest(def.a), 30)) {
        E.hit(f, def, 9, { big: true, push: 0.5, word: "CAN'T STOP!" });
        def.stunPose = "dance"; def.dur = 2.4; def.t = 0; say(def.a, pick(["Why are my feet moving?!", "I am NOT dancing!", "Stop this tune!"]), 2.2); call("KAMSA'S SOLO!", 1.4, 0);
      }
      yield 1.1; a.pup.setTag("flute", false); a.pup.setTag("fluteBelt", true);
    },
    *makhan(f) {
      const a = f.a, def = f.foe; a.pose = "windup"; say(a, pick(["Makhan matki!", "Free butter!", "Catch!"]), 1.3); yield 0.4; a.pose = "throw"; sfx("whoosh");
      const aim = V(def.a.x, E.FY + 0.15, def.a.z); E.reactTo(def, "shot", 0.3);
      E.fx.throwIt(props.matki(), E.hand(a), aim.clone(), 0.65, { arc: 2.6, spin: [6, 4, 3] }); yield 0.65;
      sfx("plop"); sfx("bonk"); E.fx.burst(aim, { n: 60, colors: [0xffffff, 0xfff6d0, 0xf0e6b0], speed: 4.5, up: 2.4, size: 0.14, life: 1 });
      const pool = props.splat(); pool.position.copy(aim).setY(E.FY + 0.04); moveStuff(pool, 3.2, (u) => pool.scale.setScalar(Math.min(1, u * 8) * (u > 0.8 ? (1 - u) * 5 : 1) + 0.01));
      if (E.landed(def, E.V(aim.x, aim.y, aim.z), 1.9)) { E.hit(f, def, 10, { big: true, push: 12, word: "PHISAL!" }); const y0 = def.a.yaw; E.tween(0.7, (u) => { def.a.yaw = y0 + u * TAU * 2; }); } else E.missed(f, def);
      yield 0.5;
    },
    *cows(f) {
      const a = f.a, def = f.foe; a.pose = "raise"; say(a, "Gauri! Shyama! Surabhi! Come!", 1.8); sfx("moo"); shot("wide", null, 2.2); yield 0.7;
      const side = def.a.rx >= a.rx ? -1 : 1, z = def.a.rz;
      let hitDone = false;
      for (let k = 0; k < 3; k++) {
        const cow = props.cow(); cow.scale.setScalar(1.5); cow.rotation.y = side > 0 ? PI / 2 : -PI / 2;
        moveStuff(cow, 1.5 + k * 0.12, (u, o) => {
          const x = side * (10.6 - 21 * u); o.position.set(E.C.x + x, E.FY + Math.abs(Math.sin(u * 40)) * 0.22, E.C.z + z + (k - 1) * 1.5); o.rotation.z = Math.sin(u * 40) * 0.07;
          if (Math.random() < 0.15) smokeAt(o.position, 1, 0xc9b98a);
          if (!hitDone && Math.abs(x - def.a.rx) < 1.2 && Math.abs(z - def.a.rz) < 2.2) { hitDone = true; sfx("moo"); E.hit(f, def, 11, { big: true, push: 13, word: "MOOOO!" }); }
        });
      }
      E.jolt(0.5); sfx("rumble"); yield 1.9;
      if (!hitDone) E.missed(f, def);
    },
    *govardhan(f) {
      const a = f.a, def = f.foe; a.pose = "lift"; say(a, "Seven days I held it. You hold it for one.", 2); sfx("rumble"); shot("sky", a, 1.6);
      const hill = props.govardhan(); E.root.add(hill);
      let thrown = false;
      try {
      E.tween(1.0, (u) => { const h = E.head(a, 1.6 + u * 0.4); hill.position.copy(h); hill.scale.setScalar(0.1 + 0.9 * u); hill.rotation.y = u * 2; });
      yield 1.5; a.pose = "throw"; sfx("whoosh"); shot("slam", def.a, 1.8); E.reactTo(def, "shot", 0.2);
      const from = hill.position.clone(), aim = V(def.a.x, E.FY + 0.7, def.a.z);
      thrown = true;
      E.tween(0.8, (u) => { hill.position.copy(from).lerp(aim, u); hill.position.y += Math.sin(u * PI) * 3.4; hill.rotation.y = 2 + u * 3; }, () => {
        E.explode(aim, [0x5a9a44, 0xd8b684, 0xffffff], 1.6); E.root.remove(hill);
        if (E.fighting() && E.landed(def, aim, 2.6)) E.hit(f, def, 14, { big: true, push: 6, word: "PARVAT!" }); else if (E.fighting()) E.missed(f, def);
      });
      yield 1.2;
      } finally { if (!thrown) E.root.remove(hill); }
    },

    // ---- Chanura
    *stomp(f) {
      const a = f.a, def = f.foe; say(a, pick(["DHARTI HILA DUNGA!", "Feel this!"]), 1.3); a.pose = "windup"; yield 0.35;
      const x0 = a.rx, z0 = a.rz;
      E.tween(0.6, (u) => { put(a, x0, z0, Math.sin(u * PI) * 3); }); yield 0.6;
      sfx("boom"); E.jolt(0.8); E.fx.shock(V(a.x, E.FY + 0.1, a.z), 0xd8b684, 8, 0.6); smokeAt(V(a.x, E.FY + 0.2, a.z), 10, 0xc9b98a); a.pose = "duck";
      if (Math.hypot(def.a.rx - a.rx, def.a.rz - a.rz) < 6 && def.state !== "dodge" && Math.random() < 0.55) tickle(f, def, 4, { word: "BOING!" });
      else { E.hopTo(def.a, def.a.rx, def.a.rz, 0.6, 2.4, "bounce"); say(def.a, "Jump!", 1); }
      yield 0.5;
    },
    *charge(f) {
      const a = f.a, def = f.foe; say(a, "BULL RUSH!", 1.2); a.pose = "windup"; yield 0.4; sfx("whoosh");
      const dx = def.a.rx - a.rx, dz = def.a.rz - a.rz, L = Math.hypot(dx, dz) || 1, [tx, tz] = E.inRing(def.a.rx + (dx / L) * 3, def.a.rz + (dz / L) * 3);
      const x0 = a.rx, z0 = a.rz; let seen = false; a.pose = "block"; E.reactTo(def, "shot", 0.15);
      E.tween(0.65, (u) => {
        put(a, x0 + (tx - x0) * u, z0 + (tz - z0) * u); if (Math.random() < 0.5) smokeAt(V(a.x, E.FY + 0.1, a.z), 1, 0xc9b98a);
        if (!seen && Math.hypot(a.rx - def.a.rx, a.rz - def.a.rz) < 2.2) { seen = true; if (def.state !== "dodge") tickle(f, def, 4); else E.missed(f, def); }
      });
      yield 0.8;
    },

    // ---- Kamsa
    *slash(f) {
      const a = f.a, def = f.foe; a.pose = "slashUp"; say(a, pick(["TALWAR!", "Taste royal steel!", "HYAAA!"]), 1.2); yield 0.3;
      const x0 = a.rx, z0 = a.rz, dx = def.a.rx - x0, dz = def.a.rz - z0, L = Math.hypot(dx, dz) || 1, go = Math.max(0, L - 2.6), [tx, tz] = E.inRing(x0 + (dx / L) * go, z0 + (dz / L) * go);
      E.tween(0.3, (u) => { put(a, x0 + (tx - x0) * u, z0 + (tz - z0) * u, Math.sin(u * PI) * 1.4); E.faceTo(a, def.a.rx, def.a.rz); }); E.reactTo(def, "melee", 0.14); yield 0.3;
      a.pose = "slash"; sfx("whoosh"); sfx("clang");
      const arc = V(a.x, E.FY + 2.4, a.z).addScaledVector(E.forward(a), 1.8); E.fx.ring(E.chest(a), arc, 0xdfe6f0, 0.3, 1.8, 0.4); E.fx.burst(arc, { n: 18, colors: [0xffffff, 0x9fd4ff], speed: 5, size: 0.08 });
      if (def.state !== "dodge" && def.state !== "block" && Math.random() < 0.6 && Math.hypot(def.a.rx - a.rx, def.a.rz - a.rz) < 3.8) tickle(f, def, 5);
      else { E.missed(f, def); if (Math.random() < 0.6) say(def.a, pick(["You missed!", "Careful, that is sharp!", "Hehe!"]), 1.3); }
      yield 0.6;
    },
    // Arishtasura, the bull demon
    *bull(f) {
      const a = f.a, def = f.foe; a.pose = "point"; say(a, "ARISHTA! GORE HIM!", 1.6); sfx("moo"); sfx("rumble"); yield 0.6;
      const bull = props.bull(); bull.scale.setScalar(1.9); E.root.add(bull);
      const sx = a.x, sz = a.z, caught = Math.random() < 0.6;
      E.tween(1.0, (u) => {
        const tx = def.a.x, tz = def.a.z, x = sx + (tx - sx) * u, z = sz + (tz - sz) * u;
        bull.position.set(x, E.FY + Math.abs(Math.sin(u * 26)) * 0.25, z); bull.rotation.y = Math.atan2(sx - tx, sz - tz); if (Math.random() < 0.4) smokeAt(bull.position, 1, 0xc9b98a);
      }, () => {
        if (!E.fighting()) return E.root.remove(bull);
        if (!caught) { tickle(f, def, 5, { word: "WHEE!" }); E.root.remove(bull); smokeAt(V(def.a.x, E.FY + 1, def.a.z), 12); return; }
        def.a.pose = "grip"; say(def.a, "Got your horns!", 1.4); sfx("bonk");
        const p = bull.position.clone(), back = E.chest(a);
        E.tween(0.8, (u) => { bull.position.copy(p).lerp(back, u); bull.position.y += Math.sin(u * PI) * 4; bull.rotation.x = u * PI * 3; }, () => { E.root.remove(bull); smokeAt(back, 14); if (E.fighting()) E.hit(def, f, 10, { big: true, word: "MY OWN BULL!" }); });
      });
      yield 2.0;
    },
    // Trinavarta, the whirlwind demon
    *whirlwind(f) {
      const a = f.a, def = f.foe; a.pose = "point"; say(a, "TRINAVARTA! Carry him off!", 1.6); sfx("whoosh"); sfx("rumble"); yield 0.6;
      const wind = props.whirlwind(); E.root.add(wind);
      const sx = a.x, sz = a.z;
      try {
      E.tween(0.9, (u) => { wind.position.set(sx + (def.a.x - sx) * u, E.FY, sz + (def.a.z - sz) * u); wind.scale.setScalar(0.3 + u); wind.userData.spin(E.clock()); });
      yield 0.9;
      const x = def.a.rx, z = def.a.rz; def.state = "held"; def.a.pose = "celebrate"; say(def.a, "Wheee! Higher!", 1.4); shot("sky", def.a, 2.0);
      E.tween(1.5, (u) => { put(def.a, x, z, Math.sin(u * PI * 0.5) * 4.4); def.a.yaw = u * TAU * 4; wind.userData.spin(E.clock()); wind.scale.setScalar(1.3); });
      yield 1.5; def.a.pose = "sit"; say(def.a, "Now I will be heavy.", 1.5); call("HEAVIER THAN A MOUNTAIN!", 1.4, 0); sfx("conch"); yield 0.7;
      E.tween(0.35, (u) => { put(def.a, x, z, 4.4 * (1 - u * u)); wind.scale.set(1.3 + u, 1.3 * (1 - u) + 0.05, 1.3 + u); wind.userData.spin(E.clock()); }, () => {
        E.root.remove(wind); E.explode(V(def.a.x, E.FY + 0.3, def.a.z), [0xb89a70, 0xd8b684, 0xffffff], 1.1);
        if (def.state === "held") { def.state = "move"; def.it = 0; }
        if (E.fighting()) E.hit(def, f, 9, { big: true, push: 10, word: "TOOFAN FAIL!" });
      });
      yield 0.8;
      } finally { E.root.remove(wind); if (def.state === "held") { def.state = "move"; def.it = 0; } }
    },
    // Bakasura, the crane demon
    *crane(f) {
      const a = f.a, def = f.foe; a.pose = "point"; say(a, "BAKASURA! Swallow him!", 1.6); sfx("trumpet"); yield 0.6;
      const bird = props.crane(); bird.scale.setScalar(1.25); E.root.add(bird); bird.userData.open(1);
      const x = def.a.x, z = def.a.z, face = Math.atan2(x - a.x, z - a.z) + PI; bird.rotation.y = face;
      def.state = "held"; def.a.pose = "shrug"; shot("slam", def.a, 2.2);
      try {
      E.tween(0.9, (u) => { bird.position.set(x + Math.sin(face) * 2.4, E.FY + 9 * (1 - u) * (1 - u) + 2.0, z + Math.cos(face) * 2.4); });
      yield 1.0; bird.userData.open(0); sfx("clang"); say(a, "HA! Gone!", 1.0); def.a.pose = "lift"; yield 0.6;
      call("HE FORCES THE BEAK OPEN!", 1.4, 0); E.tween(0.5, (u) => bird.userData.open(u * 1.8)); yield 0.55;
      const at = bird.position.clone(); E.explode(at, [0xffffff, 0xf2f4f6, 0xffc21a], 1.3); E.root.remove(bird); def.state = "move"; def.it = 0;
      if (E.fighting()) E.hit(def, f, 9, { big: true, word: "MY BIRD!" });
      yield 0.5;
      } finally { E.root.remove(bird); if (def.state === "held") { def.state = "move"; def.it = 0; } }
    },
  };

  // Balarama and Mushtika at it on the side during round one
  let sideT = 0, sideTurn = 0;
  function sideFight(dt) {
    if ((sideT -= dt) > 0 || c.mushtika.hidden) return;
    sideT = rand(0.45, 0.9); sideTurn ^= 1;
    const [a, b] = sideTurn ? [c.balarama, c.mushtika] : [c.mushtika, c.balarama];
    a.pose = pick(["jab", "cross", "hook", "upper", "knee"]); b.pose = pick(["block", "guard", "hit"]);
    E.faceTo(a, b.rx, b.rz); E.faceTo(b, a.rx, a.rz);
    E.fx.burst(E.chest(b), { n: 6, colors: [0xffffff, 0xffd60a], speed: 2, size: 0.09 }); if (Math.random() < 0.4) sfx("punch");
  }

  // ------------------------------------------------------------------ what the engine asks a match for
  return Object.assign(M, {
    key: "mathura", title: "Krishna vs Kans", guarded: true, weaponFrom: 3.4, weaponRate: 2.6, ref: c.narada, refPoses: ["float", "flute"], refBack: -6.5, refReady: "flute", sides: { A: c.nanda, B: c.mantri }, named: c.list, banter: BANTER, arsenal: ARSENAL, weapons: WEAPONS, signs: SIGNS,
    set(on) { set.visible = on; },
    reset() {
      M.discus(null); soul.visible = false; for (const o of litter.splice(0)) E.root.remove(o);
      elephant.visible = false; elephant.rotation.set(0, 0, 0); for (const t of elephant.userData.tusks) t.visible = true;
      E.halo.visible = false;
      E.setFighters(c.krishna, "krishna", "KRISHNA", c.chanura, "chanura", "CHANURA");
      story.setStage(E, M);
    },
    // after a scene: nobody is left floating or wearing stars
    tidy() { M.discus(null); soul.visible = false; for (const a of c.list) a.pup.setTag("stars", false); },
    // health follows a path: Chanura goes down over round one, Kamsa over rounds two and three; Krishna barely scratched
    target(f, round, t) {
      if (f.key === "krishna") return 100 - 16 * (round - 1 + t) / 3;
      if (f.key === "chanura") return 100 - 88 * Math.min(1, t / 0.72);
      return 100 - 90 * Math.min(1, (round - 2 + t) / 1.75);
    },
    pain(def, o) {
      if (def.key !== "krishna") { E.fx.pain(() => E.head(def.a, 0.7), o.word || pick(OUCH)); return; }
      E.fx.burst(E.chest(def.a), { n: 16, colors: [0xfff0a0, 0x9fd4ff, 0xffffff], speed: 2, up: 1, size: 0.09, life: 1, gravity: -0.4 });
      if (Math.random() < 0.6) say(def.a, pick(LEELA), 1);
    },
    stars: (def) => def.key !== "krishna",
    canDrop: (def) => def.key === "kans",
    react(def) {
      const [mine, other] = def.key === "krishna" ? [c.nanda, c.mantri] : [c.mantri, c.nanda];
      E.sideline(mine, pick(["shock", "facepalm"])); if (other === c.nanda) E.sideline(other, pick(["cheer", "dance", "laugh"]));
    },
    down: { coach: () => c.mantri, line: () => "Get up, Maharaj! They are looking!", call: () => "DOWN GOES THE KING!", up: () => "The floor attacked me!", after: () => "sword" },
    fightStep(dt, round) {
      if (round === 1) sideFight(dt); else if (!c.balarama.hidden && c.balarama.pose === "guard") c.balarama.pose = "idle";
    },
    chatter() {
      const r = Math.random();
      if (r < 0.34) E.sideline(c.nanda, pick(["wave", "shock", "advise", "cheer"]), pick(BANTER.nanda));
      else if (r < 0.62) E.sideline(c.mantri, pick(["facepalm", "advise", "shock", "shrug"]), pick(BANTER.mantri));
      else if (r < 0.8) say(c.narada, pick(BANTER.narada), 1.8);
      else call(pick(COMMENTARY), 1.6, 0);
      if (c.kans.pose === "sit" && Math.random() < 0.5) say(c.kans, pick(["Crush him, Chanura!", "Harder! HARDER!", "Why is he laughing?!"]), 1.8);
    },
    disarm(f) { if (f.a === c.krishna) { c.krishna.pup.setTag("flute", false); c.krishna.pup.setTag("fluteBelt", true); } },
    *bout() {
      yield* E.scene("entrance", story.entrance(E, M));
      // round one: the wrestlers
      yield* E.fightRound(1, () => E.roundT() > E.roundSeconds() * 0.74, ["krishna", "chanura"]);
      E.stopFight(); yield* E.scene("wrestlers", story.wrestlersFall(E, M));
      E.setFighters(c.krishna, "krishna", "KRISHNA", c.kans, "kans", "KANS");
      yield* E.scene("kans-rises", story.kansRises(E, M));
      // rounds two and three: Kamsa himself
      yield* E.fightRound(2);
      E.stopFight(); E.ding(); yield 1.2;
      yield* E.scene("corner2", story.cornerBreak(E, M));
      yield* E.fightRound(3, () => E.roundT() > E.roundSeconds() * 0.75);
      E.stopFight(); yield* E.scene("finisher", story.finisher(E, M));
      yield* E.scene("ending-mathura", story.epilogue(E, M));
    },
    dispose() { E.staticRoot.remove(dais); props.dispose(); soul.geometry.dispose(); soul.material.dispose(); },
  });
}

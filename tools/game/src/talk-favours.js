// Small self-contained favours (owner: people), nothing to do with the main story:
//   ball    a kid's ball went astray: find it in the city and bring it back to any kid
//   lamp    a devotee's diya blew out: borrow a match from the stall (or a sadhu) and relight it
//   tiffin  an aunty's husband left without lunch: find him and pass on the message
// State lives in the talk memory (mem.ball / mem.lamp / mem.tiffin = { s, by, ... }) so it survives a reload.
// createFavours(ctx, env) -> { talkFor(person) -> talk | null, extraFor(person) -> choice | null, restore(), reset(), dispose() }
import * as THREE from "three";

export function createFavours(ctx, env) {
  const { mem, save, people } = env;
  let ball = null, lamp = null;

  const toast = (title, text) => ctx.events.emit("story:toast", { title, text });
  const sfx = (name, x, y, z) => ctx.events.emit("story:sfx", { name, x, y, z });
  const set = (key, v) => { mem()[key] = v; save(); };
  const state = (key) => (mem()[key] ? mem()[key].s : "none");
  const glow = (x, y, z, o) => { const l = ctx.atmosphere && ctx.atmosphere.lamps; try { return l ? l.add(Object.assign({ position: new THREE.Vector3(x, y, z) }, o)) : null; } catch (e) { return null; } };

  // ---------------------------------------------------------------- props
  function drop(prop) {
    if (!prop) return null;
    ctx.scene.remove(prop.group); prop.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    if (prop.light) prop.light.dispose();
    if (prop.prompt) prop.prompt.remove();
    return null;
  }
  function showBall(x, z) {
    ball = drop(ball);
    const y = ctx.world.heightAt(x, z), group = new THREE.Group();
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.19, 16, 12), new THREE.MeshStandardMaterial({ color: 0xc2271a, roughness: 0.45, emissive: 0x5a0d06 }));
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.192, 0.028, 8, 24), new THREE.MeshStandardMaterial({ color: 0xf6e7b0, emissive: 0x6a5a20 }));
    band.rotation.x = 1.2; m.castShadow = true; group.add(m, band); group.position.set(x, y + 0.19, z); ctx.scene.add(group);
    const at = { x, y: y + 0.5, z };
    ball = {
      group, x, y, z, light: glow(x, y + 0.55, z, { color: 0xffd60a, intensity: 0.6, distance: 5, flicker: 0.2, glow: 0.45 }),
      prompt: ctx.prompts.add({
        id: "talk-ball", position: at, radius: 2.2, priority: 1, label: "pick up the lost ball",
        onUse: () => { const f = mem().ball; set("ball", { s: "found", by: f.by }); ball = drop(ball); sfx("coin", x, y, z); toast("You found the ball", "One of the kids will be very pleased."); },
      }),
    };
  }
  function showLamp(x, z) {
    lamp = drop(lamp);
    const y = ctx.world.heightAt(x, z), group = new THREE.Group();
    const dish = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 8, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.45), new THREE.MeshStandardMaterial({ color: 0xb5532a, roughness: 0.8, side: THREE.DoubleSide }));
    dish.position.y = 0.17;
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.14, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffa43a).multiplyScalar(2.6), toneMapped: false }));
    flame.position.y = 0.19; group.add(dish, flame); group.position.set(x, y, z); ctx.scene.add(group);
    lamp = { group, light: glow(x, y + 0.35, z, { color: 0xffa640, intensity: 0.7, distance: 6, flicker: 0.5, glow: 0.4 }) };
  }
  // somewhere walkable, a fair stroll from the kid
  function hideBall(by, a) {
    const nav = ctx.life.env.nav;
    const sp = nav.spot({ cx: a.x, cz: a.z, minR: 16, maxR: 34, pad: 0.8, tries: 300, ok: (x, z) => nav.freeOf(x, z, 0.5) }) || nav.spot({ cx: a.x, cz: a.z, minR: 6, maxR: 20, pad: 0.5, tries: 200 });
    const x = sp ? sp.x : a.x + 3, z = sp ? sp.z : a.z + 3;
    set("ball", { s: "lost", by, x, z }); showBall(x, z);
    toast("A small favour", `Find ${by}'s red ball. Look for the yellow glow.`);
  }

  // ---------------------------------------------------------------- the ball
  const askBall = (p, K) => ({
    t: [`Hello. I'm ${p.name}. I am not crying. It is the rain.`, "My red ball went flying. I kicked it too good. That is the problem with talent."],
    c: [
      ["I'll find your ball.", [() => `Really? It went ${ball ? K.dir(ball.x, ball.z) : "that way"}! It is red with a stripe. It does not answer if you call it.`], null, () => hideBall(p.name, p.a)],
      ["Not now, kanna.", "Okay. I will ask a monkey. The monkey will keep it, I already know."],
    ],
  });
  const ballRemind = (p, K) => ({
    t: "Did you find it? Did you? Your pocket is not round, so no.",
    c: [
      ["Where did it go again?", () => `It went ${ball ? K.dir(ball.x, ball.z) : "that way"}. Near where it is shining a bit.`],
      ["Still looking.", "Look properly. Not grown-up looking. Down looking."],
    ],
  });
  const ballBack = (p, K) => {
    const by = mem().ball.by, own = p.name === by;
    const done = () => { set("ball", { s: "done", by }); sfx("coin", p.a.x, p.a.y + 1, p.a.z); toast("Favour done", "The red ball is home."); };
    return {
      t: own ? "MY BALL! You found it! You are the best person in the whole rain." : `Arrey, that is ${by}'s ball! Give, give. I am very honest, I'll only kick it twice first.`,
      c: [
        ["Here you go. Aim lower.", ["I will aim lower. No promises.", () => `Secret for you: ${K.hint()}`], null, done],
        ["Say thank you first.", ["Thank youuu. There. That was a long one, keep the change.", () => `And Amma says: ${K.tip()}`], null, done],
      ],
    };
  };

  // ---------------------------------------------------------------- the lamp
  const askLamp = (p, K) => ({
    t: [`Oh! The wind took my diya. I am ${p.name}, and I have no match left, only the box.`, "A box without matches is just a rattle that does not rattle."],
    c: [
      ["I'll find you a match.", [() => `Bless you. The chaiwala has matches, ${K.chaiStall()}. A sadhu also always has fire. Come back and we will light it.`], null,
        () => { set("lamp", { s: "asked", by: p.name }); toast("A small favour", "Borrow a match from the chaiwala or a sadhu."); }],
      ["The rain will only put it out.", "Then we light it again. That is the whole idea of a lamp, kanna."],
    ],
  });
  const lampWait = (p, K) => ({
    t: "Any match? My lamp is being very patient.",
    c: [["Where do I get one again?", () => `The chai stall is ${K.chaiStall()}. Or ask any sadhu, fire is their department.`], ["On my way.", "I will guard the empty lamp. Somebody has to."]],
  });
  const lampLight = (p) => {
    const by = mem().lamp.by, a = p.a;
    const done = () => {
      const x = a.x - Math.sin(a.yaw) * 0.7, z = a.z - Math.cos(a.yaw) * 0.7;
      set("lamp", { s: "done", by, x, z }); showLamp(x, z); sfx("lamp", x, a.y, z); toast("Favour done", "A diya is burning again in the city.");
    };
    return {
      t: p.name === by ? "A match! Cup your hands, like this. Gently." : `That match is for ${by}'s lamp? I will light it here, the light does not check the address.`,
      c: [
        ["Light the lamp.", ["There. See how it stands up straight, even in this weather.", "You did a small good thing. Small ones are the kind that actually get done."], null, done],
        ["You do the honours.", ["Very well, you shield the wind. ...There. Teamwork."], null, done],
      ],
    };
  };
  const giveMatch = (p) => ["A devotee's lamp blew out. Got a match?", p.role === "sadhu" ? "Fire I have, beta. It is my only subscription. Take two, the first one always sulks." : "For a lamp, free! For a beedi I charge. Here, keep it dry, inside pocket.", null,
    () => { set("lamp", { s: "match", by: mem().lamp.by }); sfx("paper", p.a.x, p.a.y + 1, p.a.z); toast("Got a match", "Take it back to the devotee."); }];

  // ---------------------------------------------------------------- the tiffin
  const husband = () => {
    let best = null, bd = 1e9;
    for (const q of people) if (q.role === "uncle") { const d = Math.hypot(q.a.x - (ctx.focus ? ctx.focus.position.x : 0), q.a.z - (ctx.focus ? ctx.focus.position.z : 0)) + (q.a.away ? 1000 : 0); if (d < bd) { bd = d; best = q; } }
    return best;
  };
  const askTiffin = (p, K) => {
    const u = husband();
    return {
      t: [`Beta, one help. I am ${p.name}. My husband ${u.name} left without his lunch.`, "Phone he does not pick. He says it is on silent. He is on silent."],
      c: [
        ["I'll tell him.", [() => `Good child. He was last ${K.dir(u.a.x, u.a.z)}, holding an umbrella and an opinion. Then come and tell me.`], null,
          () => { set("tiffin", { s: "asked", by: p.name, to: u.name }); toast("A small favour", `Tell ${u.name} that lunch is getting cold.`); }],
        ["He'll come when he's hungry.", "Hah. You don't know this man. He will eat one biscuit and call it lunch."],
      ],
    };
  };
  const deliver = (p) => {
    const t = mem().tiffin;
    return [`${t.by} says your lunch is getting cold.`, [p.name === t.to ? "Aiyo! The lemon rice! Tell her I am five minutes away. I have been five minutes away since Tuesday, she will know." : `That is for ${t.to}. I will drag him home myself. There is lemon rice, I assume I am invited.`], null,
      () => { set("tiffin", { s: "told", by: t.by, to: t.to }); toast("Message delivered", `Go back and tell ${t.by}.`); }];
  };
  const tiffinDone = (p, K) => {
    const t = mem().tiffin;
    const done = () => { set("tiffin", { s: "done", by: t.by, to: t.to }); sfx("coin", p.a.x, p.a.y + 1, p.a.z); toast("Favour done", "Lunch has been rescued."); };
    return {
      t: p.name === t.by ? "Did you find that man?" : `You are looking for ${t.by}? She is my neighbour, tell me, she will know in two minutes.`,
      c: [
        ["He says five minutes.", ["Five minutes! So, tomorrow. Never mind, you did your part.", () => `Take this laddoo and this advice: ${K.tip()}`], null, done],
        ["He's very sorry.", ["Now you are making up stories, and I like them. Laddoo for you.", () => `And for your scrolls: ${K.hint()}`], null, done],
      ],
    };
  };

  // ---------------------------------------------------------------- what a given person has to say about it
  const isDevotee = (p) => p.role === "devotee";
  return {
    talkFor(p, K) {
      const b = state("ball"), l = state("lamp"), t = state("tiffin");
      // one person brings a favour up (on first meeting); if turned down, the same person tries again every other meeting
      const offer = (key) => {
        const o = (mem().offered || {})[key], owner = o && people.find((q) => q.name === o);
        if (owner && !owner.a.away ? o !== p.name || p.met % 2 !== 0 : p.met > 0) return false;
        (mem().offered || (mem().offered = {}))[key] = p.name; save();
        return true;
      };
      if (p.role === "kid") {
        if (b === "none" && offer("ball")) return askBall(p, K);
        if (b === "lost" && mem().ball.by === p.name) return ballRemind(p, K);
        if (b === "found") return ballBack(p, K);
      }
      if (isDevotee(p)) {
        if (l === "none" && offer("lamp")) return askLamp(p, K);
        if (l === "asked" && mem().lamp.by === p.name) return lampWait(p, K);
        if (l === "match") return lampLight(p);
      }
      if (p.role === "aunty") {
        if (t === "none" && husband() && offer("tiffin")) return askTiffin(p, K);
        if (t === "told") return tiffinDone(p, K);
      }
      return null;
    },
    // one extra reply slipped into somebody's ordinary conversation
    extraFor(p, K) {
      if (p.role === "kid" && state("ball") === "none") return ["You look like you lost something.", "I did! My red ball. It flew away to seek its fortune. Will you look?", { c: [["I'll look.", "Yes! It is red, with a stripe, and very brave.", null, () => hideBall(p.name, p.a)], ["Sorry, I can't.", "Hmm. The monkey it is."]] }];
      if (state("lamp") === "asked" && (p.role === "chaiwala" || p.role === "sadhu" || p.role === "customer")) return giveMatch(p);
      if (state("tiffin") === "asked" && p.role === "uncle") {
        const t = mem().tiffin, target = people.find((q) => q.name === t.to);
        if (p.name === t.to || !target || target.a.away) return deliver(p);
      }
      return null;
    },
    restore() {
      const b = mem().ball, l = mem().lamp;
      if (b && b.s === "lost" && isFinite(b.x)) showBall(b.x, b.z);
      if (l && l.s === "done" && isFinite(l.x)) showLamp(l.x, l.z);
    },
    reset() { ball = drop(ball); lamp = drop(lamp); },
    dispose() { ball = drop(ball); lamp = drop(lamp); },
  };
}

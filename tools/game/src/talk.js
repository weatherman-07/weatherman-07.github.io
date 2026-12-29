// Chatting with the townsfolk (owner: people). One "[Q] talk to ..." prompt follows the nearest person in reach; using it stops
// them (life-talk.js turns them to the player and makes them gesture) and runs a branching conversation in ctx.dialogue.
// Every person keeps a name and remembers having met you (localStorage "weather-talk"). Words: talk-lines.js, talk-special.js,
// talk-world.js; small favours: talk-favours.js.
// ctx.talk = { people: [{ name, role, a, body }], update, dispose }
import COMMON from "./talk-lines.js";
import SPECIAL from "./talk-special.js";
import { createLore, skyLine, pick } from "./talk-world.js";
import { createFavours } from "./talk-favours.js";
import { GESTURE } from "./life-talk.js";

const ROLES = Object.assign({}, COMMON, SPECIAL);
const LS = "weather-talk";
const MEN = ["Murugan", "Shankar", "Venkatesh", "Prakash", "Selvam", "Gopinath", "Manjunath", "Basavaraj", "Anand", "Ravi", "Suresh", "Dinesh", "Mohan", "Karthik", "Sridhar", "Balu", "Nagaraj", "Vasu", "Madhavan", "Saravanan", "Hari", "Kesavan", "Umesh", "Chandru", "Pandian", "Ramesh", "Shivu", "Janardhan", "Sekar", "Lokesh"];
const WOMEN = ["Lakshmi", "Meenakshi", "Kamala", "Saroja", "Padma", "Revathi", "Geetha", "Shanthi", "Radha", "Janaki", "Vasantha", "Parvathi", "Usha", "Nirmala", "Kavitha", "Savitri", "Yamuna", "Girija", "Rukmini", "Bhavani", "Latha", "Sumathi", "Jayanthi", "Malathi", "Sharada", "Pushpa", "Valli", "Ambika", "Gowri", "Devika", "Hema", "Prema"];
const KIDS = ["Chotu", "Pinky", "Bittu", "Mithu", "Golu", "Anu", "Raghu", "Tinku", "Kutty", "Munni", "Sonu", "Deepu", "Appu", "Guddi"];
const NAMES = {
  elder: ["Krishnappa Thatha", "Ramaiah Ajja", "Subbanna Thatha", "Thimmaiah Ajja"],
  priest: ["Archaka Subramanya", "Gurukkal Sambandham", "Archaka Raghavan", "Purohit Mahadeva"],
  sadhu: ["Maunagiri Baba", "Jatadhari Baba", "Kedar Baba", "Tapas Baba"],
  chaiwala: ["Mani", "Babu", "Kittu"],
  mahout: ["Unni"], driver: ["Thimma"], sherlock: ["Sherlock Holmes"], chanakya: ["Chanakya"],
};
const ALWAYS_NAMED = new Set(["pandit", "sherlock", "chanakya"]);
const ELDERLY = new Set(["pandit", "elder", "chanakya", "priest"]);
const REACH = { chaiwala: 3.7, cyclist: 3.8, mahout: 4.3, driver: 3.8, sadhu: 2.8, watcher: 3 };      // metres; a stall counter or an ox cart keeps you further off

function roleOf(a) {
  const d = a.def, o = d.opts || {};
  if (a.kind === "pandit") return "pandit";
  if (a.kind === "cameo_sherlock") return "sherlock";
  if (a.kind === "cameo_chanakya") return "chanakya";
  if (!d.opts) return null;                         // animals
  if (d.kid) return "kid";
  switch (a.kind) {
    case "devotee": return "devotee";
    case "woman": return "waterwoman";
    case "aunty": return "aunty";
    case "uncle": return o.hold === "staff" ? "elder" : "uncle";
    case "priest": case "sadhu": case "chaiwala": case "customer": case "cyclist": case "watcher": return a.kind;
    default: return null;                           // the political cameos stay out of the dialogue box
  }
}

export function createTalk(ctx) {
  const life = ctx.life;
  if (!life || !life.agents || !life.chat || !ctx.prompts || !ctx.dialogue) return { people: [], update() {}, dispose() {} };

  let mem = null;
  const load = () => { try { mem = JSON.parse(localStorage.getItem(LS) || "null"); } catch (e) { mem = null; } if (!mem || typeof mem !== "object" || !mem.met) mem = { met: {} }; };
  const save = () => { try { localStorage.setItem(LS, JSON.stringify(mem)); } catch (e) { /* private mode */ } };
  load();

  // ---------------------------------------------------------------- who is who (spawn order is seeded, so names stay put)
  const people = [], used = {};
  const nameFrom = (key, list) => { const i = used[key] || 0; used[key] = i + 1; return i < list.length ? list[i] : `${list[i % list.length]} ${Math.floor(i / list.length) + 1}`; };
  const addPerson = (a, body, role, female) => {
    const R = ROLES[role];
    const name = role === "pandit" ? a.name : NAMES[role] ? nameFrom(role, NAMES[role]) : role === "kid" ? nameFrom("kid", KIDS) : female ? nameFrom("women", WOMEN) : nameFrom("men", MEN);
    people.push({
      a, body, role, name, female, R, seed: people.length, reach: REACH[role] || 2.7,
      voice: role === "sadhu" ? "mystic" : ELDERLY.has(role) ? "elder" : role === "kid" ? "child" : female ? "woman" : "man",
      get met() { return mem.met[this.name] || 0; },
    });
  };
  for (const a of life.agents) {
    if (a.kind === "elephant" && a.mahout) { addPerson(a, a.mahout, "mahout", false); continue; }
    if (a.kind === "cart" && a.driver) { addPerson(a, a.driver, "driver", false); continue; }
    const role = roleOf(a);
    if (role) addPerson(a, a, role, !!(a.def.opts && a.def.opts.outfit === "sari"));
  }

  const lore = createLore(ctx);
  const favours = createFavours(ctx, { mem: () => mem, save, people });
  favours.restore();

  // ---------------------------------------------------------------- building a conversation
  function buildScript(p) {
    const R = p.R, K = Object.create(lore), met = p.met;
    K.post = p.role === "pandit" ? (ctx.zones[p.a.zoneIndex] || {}).post : null;
    const line = (l) => String(typeof l === "function" ? l(K) : l).replace(/\{n\}/g, p.name);
    const pages = (l) => [].concat(l).map(line);
    const special = favours.talkFor(p, K);
    // a different topic each time; people of the same trade start in different places
    const talk = special || R.talks[(met + p.seed) % R.talks.length];
    const extra = special ? null : favours.extraFor(p, K);

    const intro = [];
    if (!special) {
      intro.push(line(pick(met ? R.again : R.hello)));
      if (!met || Math.random() < 0.6) intro.push(skyLine(ctx.clock, R.sky));
    }
    const nodes = {};
    let n = 0;
    const node = (choices) => {
      const id = "n" + n++;
      const nd = nodes[id] = { who: p.name, voice: p.voice, text: "" };
      if (choices) nd.choices = choices.map(([say, reply, more, act]) => {
        const next = node(more && more.c);
        const bye = !more && Math.random() < 0.5 ? line(pick(R.bye)) : null;
        // the reply is resolved when shown, after whatever the choice did (only then does a favour know where the ball fell)
        nodes[next].text = () => (bye ? [...pages(reply), bye] : pages(reply));
        return { text: line(say), next, do: act || undefined };
      });
      return id;
    };
    const choices = extra ? talk.c.slice(0, 2).concat([extra]) : talk.c;
    const start = node(choices);
    nodes[start].text = [...intro, ...pages(talk.t)];
    return { start, nodes };
  }

  // ---------------------------------------------------------------- the prompt
  let near = null, label = "", labelFor = null, labelMet = false, live = null, orphanT = 0, lineNo = 0;
  const pos = { x: 0, y: 0, z: 0 };

  const busy = (p) => { try { return !!(ctx.story && ctx.story.busy && ctx.story.busy(p.a)); } catch (e) { return false; } };
  function findNear() {
    const f = ctx.focus;
    if (!f || f.mode !== "foot" || ctx.dialogue.active) return null;
    const me = f.position, fx = f.forward ? f.forward.x : 0, fz = f.forward ? f.forward.z : 0;
    let best = null, bs = 1e9;
    for (let i = 0; i < people.length; i++) {
      const p = people[i], a = p.a;
      if (a.away || !a.awake || a.bump) continue;
      const dx = a.x - me.x, dz = a.z - me.z, r = p.reach;
      if (dx > r || dx < -r || dz > r || dz < -r || Math.abs(a.y - me.y) > 2.6) continue;
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d > r) continue;
      // prefer whoever the walker is facing, and do not flicker between two neighbours
      const score = d - (d > 0.01 ? (dx * fx + dz * fz) / d : 0) * 0.7 - (p === near ? 0.3 : 0);
      if (score < bs && !busy(p)) { bs = score; best = p; }
    }
    return best;
  }

  const prompt = ctx.prompts.add({
    id: "talk", radius: 4.6, priority: -1,                      // anything the story offers wins over small talk
    position: () => (near ? pos : null),
    when: () => !!near,
    label: () => label,
    onUse: () => { if (near) start(near); },
  });

  // ---------------------------------------------------------------- running it
  function start(p) {
    if (live || ctx.dialogue.active) return;
    let script;
    try { script = buildScript(p); } catch (e) { console.error("[talk] " + p.role, e); return; }
    const session = live = { p };
    lineNo = 0;
    life.chat.hold(p.body);
    const done = (res) => {
      if (live !== session) return;
      live = null; life.chat.release(p.body);
      if (res && res.end !== null) { mem.met[p.name] = p.met + 1; save(); }
    };
    ctx.dialogue.start(script).then(done, (e) => { console.error("[talk]", e); done(null); });
  }

  // body language to match the words
  function gestureFor(text) {
    if (/\b(north|south|east|west|steps to|over there|that way|just there)\b/i.test(text)) return GESTURE.point;
    if (/\bha(ha|h)\b|hehe/i.test(text)) return GESTURE.laugh;
    if (/namaste|namaskaram|go well|go safely|bless|bhava|om shanti/i.test(text)) return GESTURE.namaste;
    if (/\b(never|always|remember|rule|secret|listen|mind)\b/i.test(text)) return GESTURE.finger;
    if (/^(yes|correct|good|exactly|okay|very|fine)/i.test(text)) return GESTURE.wobble;
    if (/\?\s*$/.test(text)) return GESTURE.open;
    if (/!/.test(text)) return GESTURE.both;
    return [GESTURE.open, GESTURE.chest, GESTURE.both, GESTURE.wobble][lineNo % 4];
  }

  const offs = [
    ctx.events.on("dialogue:line", (d) => {
      if (!live || !d) return;
      lineNo++;
      const text = String(d.text || "");
      life.chat.gesture(live.p.body, d.who === live.p.name ? gestureFor(text) : GESTURE.listen, Math.min(5, 1.3 + text.length / 46));
    }),
    ctx.events.on("dialogue:picked", () => { if (live) life.chat.gesture(live.p.body, GESTURE.listen, 1.6); }),
    ctx.events.on("progress:reset", () => { favours.reset(); mem = { met: {} }; save(); }),
  ];

  return {
    people,
    update(dt) {
      // never leave somebody frozen if the dialogue vanished without telling us
      if (live && !ctx.dialogue.active) { if ((orphanT += dt) > 0.6) { life.chat.release(live.p.body); live = null; } } else orphanT = 0;
      near = live ? null : findNear();
      if (!near) return;
      const a = near.a;
      pos.x = a.x; pos.y = a.y; pos.z = a.z;
      a.noticed = ctx.time + 0.35;                            // walkers stop for someone who is about to speak to them
      const met = near.met > 0;
      if (near !== labelFor || met !== labelMet) { labelFor = near; labelMet = met; label = met || ALWAYS_NAMED.has(near.role) ? `talk to ${near.name}` : `talk to the ${near.R.noun}`; }
    },
    dispose() {
      for (const f of offs.splice(0)) f();
      prompt.remove(); favours.dispose(); live = null; near = null; save();
    },
  };
}

// Story mode (owner: story agent): node test. Not part of the bundle. Run from tools/game:  node src/story-test.mjs
// 1. every conversation in every state: ids exist, every node reachable, every node can end, no empty choice list
// 2. the mission machine walked to the end by playing the real scripts, with every conversation also broken off after each line
//    and the game reloaded from storage, and the three activities simulated with their failures
// 3. story.js itself, played start to finish against a stand-in ctx (prompts, dialogue, focus, events)
import assert from "node:assert/strict";
import * as THREE from "three";
import { PLACES, TAIL } from "./story-places.js";
import { createMachine, STEPS, CHAPTERS, CLUES, ITEMS, KEY } from "./story-machine.js";
import { SCRIPTS, TARGETS, AUTO_SCRIPTS, interaction, staging } from "./story-script.js";
import { createTail, createBellGame, createRun, runLimit, unshift, CIPHER_TEXT, pathLength } from "./story-logic.js";

const ACTORS = ["meenu", "keeper", "velu", "ponni", "gopal", "vetala"];
const memory = (seed) => { const m = new Map(seed || []); return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

// ---------------------------------------------------------------- 1. every script, in a spread of states
const stateAt = (step, extra = {}) => {
  const storage = memory([[KEY, JSON.stringify(Object.assign({ v: 1, step, heard: {}, basket: "none", clues: [], items: [], lore: {} }, extra))]]);
  return createMachine(storage);
};
const STATES = [];
for (const s of STEPS) for (const extra of [{}, { heard: { velu: true, ponni: true }, basket: "given", honest: true, comfort: "blame", judgement: "magistrate" }, { basket: "taken", comfort: "kind", judgement: "tend" }, { judgement: "restore" }]) STATES.push(stateAt(s.id, extra));
const noop = new Proxy({}, { get: () => () => {} });
const nextsOf = (node) => [...(node.choices || []).map((c) => c.next || node.next), node.choices ? undefined : node.next].filter((x) => x !== undefined);
for (const [name, build] of Object.entries(SCRIPTS)) {
  for (const m of STATES) {
    const sc = build(m, noop);
    ok(sc.nodes[sc.start], name + ": no start node");
    const seen = new Set(), todo = [sc.start];
    while (todo.length) {
      const id = todo.pop();
      if (seen.has(id)) continue;
      seen.add(id);
      const node = sc.nodes[id];
      ok(node, `${name}: missing node "${id}"`);
      ok(node.who && node.voice, `${name}.${id}: who/voice`);
      const text = [].concat(typeof node.text === "function" ? node.text() : node.text);
      ok(text.length && text.every((t) => typeof t === "string" && t.length && !t.includes("undefined")), `${name}.${id}: text`);
      if (node.choices) {
        ok(node.choices.filter((c) => !c.when || c.when()).length > 0, `${name}.${id}: no choice available`);
        ok(node.choices.length <= 4, `${name}.${id}: too many choices for keys 1-4`);
        for (const c of node.choices) ok(c.text && (c.next || node.next), `${name}.${id}: choice without text or next`);
      }
      todo.push(...nextsOf(node));
    }
    for (const id in sc.nodes) ok(seen.has(id), `${name}.${id}: never reached`);
    const ends = new Set(Object.keys(sc.nodes).filter((id) => nextsOf(sc.nodes[id]).length === 0));
    for (let grew = true; grew;) { grew = false; for (const id in sc.nodes) if (!ends.has(id) && nextsOf(sc.nodes[id]).some((x) => ends.has(x))) { ends.add(id); grew = true; } }
    for (const id in sc.nodes) ok(ends.has(id), `${name}.${id}: cannot reach an end`);
  }
}

// every place the story names exists, in every state
for (const m of STATES) {
  for (const flags of [{}, { sahaj: true }, { sahaj: true, witnesses: true, gathered: true }]) {
    for (const [id, key] of Object.entries(staging(m, flags))) ok(key === null || key === "tail" || PLACES[key], `staging ${m.step} ${id}: ${key}`);
    for (const t of TARGETS) {
      const it = interaction(t, m, flags);
      if (!it) continue;
      ok(SCRIPTS[it.script] && it.label, `interaction ${t} at ${m.step}`);
      if (ACTORS.includes(t)) ok(staging(m, flags)[t], `${t} can be used at ${m.step} but is off stage`);
      else ok(PLACES[t], `no place for ${t}`);
    }
  }
  const o = m.objective();
  if (o) ok(o.at === "witness" || o.at === "tail" || PLACES[o.at], `objective ${m.step}: ${o.at}`);
}
for (const s of STEPS) ok(s.ch >= 0 && s.ch < CHAPTERS.length, "chapter of " + s.id);
for (const name of AUTO_SCRIPTS) ok(SCRIPTS[name], name);

// ---------------------------------------------------------------- 2. play the machine with the real scripts
// runs one conversation like dialogue.js does; `pick(choices)` chooses, `stop` = break off after that many nodes
function talk(script, pick = () => 0, stop = Infinity) {
  let id = script.start, count = 0;
  const trail = [];
  while (id) {
    const node = script.nodes[id];
    node.do && node.do();
    trail.push(id);
    if (++count >= stop) return { trail, cancelled: true };
    ok(count < 60, "conversation loops for ever: " + trail.slice(-6).join(" "));
    const choices = (node.choices || []).filter((c) => !c.when || c.when());
    if (!choices.length) { id = node.next; continue; }
    const c = choices[pick(choices, id, count)];
    c.do && c.do();
    id = c.next || node.next;
  }
  return { trail, cancelled: false };
}
function actFor(m, session) {
  return {
    advance: (s) => m.advance(s), heard: (w) => m.heard(w), clue: (id) => { ok(CLUES[id], "clue " + id); m.clue(id); }, item: (id) => { ok(ITEMS[id], "item " + id); m.item(id); }, drop: (id) => m.drop(id),
    set: (k, v) => m.set(k, v), lore: (k) => m.lore(k), cue: () => {}, sfx: (n, place) => ok(PLACES[place], `sfx ${n} at ${place}`),
    after: (name) => { session.after.push(name); },
  };
}
const CORRECT = ["I'll fetch it for you.", "Eight petals, the lower one cut short.", "He hurried them and asked each to tell no one.", "The second. It welcomes a witness and can be checked.",
  "Three steps back.", "Watch the bells, then ring them back.", "Then it can wait while we ask the others.", "Valli, widow: ninety ewes, for one lamp without end.", "The lotus with the lower petal cut short."];
// the sensible player: the right answer if there is one, else the last choice (which leads onward)
const sensible = (choices) => { const i = choices.findIndex((c) => CORRECT.includes(c.text)); return i >= 0 ? i : choices.length - 1; };

// one move of the game from where the machine stands; returns false when there is nothing left to do
function move(m, session, opts = {}) {
  const use = (target) => {
    const it = interaction(target, m, session.flags);
    ok(it, `nothing to do with ${target} at ${m.step}`);
    const res = talk(SCRIPTS[it.script](m, actFor(m, session)), opts.pick || sensible, opts.stop);
    opts.spy && opts.spy(it.script, res);
    return res;
  };
  switch (m.step) {
    case "opening": use("meenu"); return true;
    case "meet_keeper": use("keeper"); return true;
    case "stone": use("stone"); return true;
    case "witnesses": {
      const s = m.state;
      if (!s.heard.velu) use("velu");
      else if (!s.heard.gopal) use("gopal");
      else if (s.basket === "asked") use("basket");
      else use("ponni");
      return true;
    }
    case "deduce": use("keeper"); return true;
    case "vetala": use("vetala"); return true;
    case "follow": m.advance("follow"); return true;
    case "cipher": use("cipher"); return true;
    case "bells": {
      if (session.flags.boxOpen) use("bellbox");
      else { use("bellbox"); if (session.after.includes("bells")) session.flags.boxOpen = true; }
      return true;
    }
    case "deliver": m.advance("deliver"); return true;
    case "confront": session.flags = {}; use("keeper"); return true;
    case "restore": use("ledger"); return true;
    case "lamp": use("ghatLamp"); return true;
    default: return false;
  }
}
const newSession = () => ({ flags: {}, after: [] });
function finish(storage) {
  const m = createMachine(storage), session = newSession();
  for (let i = 0; i < 40 && !m.done; i++) move(m, session);
  return m;
}
{
  // straight through, reloading from storage after every move
  const storage = memory();
  let m = createMachine(storage), session = newSession();
  const visited = new Set([m.step]);
  for (let i = 0; i < 40 && !m.done; i++) {
    move(m, session);
    visited.add(m.step);
    const again = createMachine(storage);
    assert.deepEqual(again.state, m.state, "reload changed the state at " + m.step); checks++;
    m = again;
  }
  ok(m.done, "did not finish: stuck at " + m.step);
  for (const s of STEPS) ok(visited.has(s.id), "step never reached: " + s.id);
  const j = m.journal();
  ok(j.chapters.length === 8 && j.chapters.slice(0, 7).every((c) => c.done), "journal");
  ok(m.state.clues.length >= Object.keys(CLUES).length - 3, "clues collected");
  m.reset();
  ok(m.step === "opening" && !storage.getItem(KEY) && !m.state.clues.length, "reset");
}
{
  // break off every conversation on the road after each of its lines, reload, and make sure the story still finishes
  const storage = memory(), m = createMachine(storage), session = newSession();
  let broken = 0;
  for (let i = 0; i < 40 && !m.done; i++) {
    const before = new Map(storage.m);
    const snapshot = () => ({ flags: {}, after: [] });
    let length = 0;
    move(createMachine(memory(before)), Object.assign(snapshot(), { flags: Object.assign({}, session.flags) }), { spy: (n, r) => { length = r.trail.length; } });
    for (let stop = 1; stop < length; stop++) {
      const copy = memory(before);
      move(createMachine(copy), Object.assign(snapshot(), { flags: Object.assign({}, session.flags) }), { stop });
      const end = finish(copy);
      ok(end.done, `stuck at ${end.step} after breaking off at ${m.step}, line ${stop}`);
      broken++;
    }
    move(m, session);
  }
  ok(broken > 40, "cancel test ran");
}
{
  // every choice of every conversation on the road, one at a time: whatever is said, the story still finishes
  const storage = memory(), m = createMachine(storage), session = newSession();
  for (let i = 0; i < 40 && !m.done; i++) {
    const before = new Map(storage.m);
    for (let first = 0; first < 4; first++) {
      for (let at = 0; at < 6; at++) {
        const copy = memory(before);
        let asked = 0, used = false;
        move(createMachine(copy), { flags: Object.assign({}, session.flags), after: [] }, {
          pick: (choices) => { if (asked++ === at && first < choices.length) { used = true; return first; } return sensible(choices); },
        });
        if (!used) continue;
        const end = finish(copy);
        ok(end.done, `stuck at ${end.step} after choice ${first} of question ${at} at ${m.step}`);
      }
    }
    move(m, session);
  }
}
// optional stones and the offer to start again
{
  const m = stateAt("done"), session = newSession();
  for (const k of ["loreHill", "loreHoysala", "loreTorana"]) talk(SCRIPTS[k](m, actFor(m, session)));
  ok(Object.keys(m.state.lore).length === 3, "lore");
  talk(SCRIPTS.meenuTalk(m, actFor(m, session)), (c) => c.length - 1);
  ok(session.after.includes("restart"), "restart offered");
}

// ---------------------------------------------------------------- the activities
ok(unshift(CIPHER_TEXT, 3) === "UNDER THE BELL AT THE POND", "cipher: " + unshift(CIPHER_TEXT, 3));
{
  const run = (fails, dist, driving) => { const t = createTail(TAIL); let r = "idle"; for (let i = 0; i < 6000; i++) { r = t.update(1 / 30, dist(t), driving, fails); if (r === "spotted" || r === "lost" || r === "arrived") break; } return { r, t }; };
  ok(pathLength(TAIL) > 35, "tail length");
  ok(run(0, () => 12, false).r === "arrived", "keeping 12 m should work");
  ok(run(0, () => 1, false).r === "spotted", "crowding him should fail");
  const far = run(0, (t) => (t.started ? 40 : 10), false).r;
  ok(far === "lost", "falling back should lose him: " + far);
  ok(run(3, () => 1, true).r === "arrived", "after three failures he cannot be spooked");
  const { t } = run(0, () => 1, false);
  t.restart();
  ok(t.safe > t.s && t.suspicion === 0, "restart leaves room to fall back");
}
{
  const g = createBellGame(() => 0.3);
  const show = () => { for (let i = 0; i < 1000 && g.phase === "show"; i++) g.update(1 / 30); };
  g.start(); show();
  const wrong = (g.seq[0] + 1) % 4;
  ok(g.press(wrong) === "wrong", "wrong bell"); show();
  g.press(wrong); show();
  ok(g.hint() === g.seq[0], "hint after two misses");
  let r = "";
  for (let i = 0; i < 40 && r !== "done"; i++) { show(); r = g.press(g.seq[g.pos]); }
  ok(r === "done" && g.phase === "done", "bells can be finished");
}
{
  const r = createRun();
  ok(r.update(0.1, false, true, false, 0) === null, "no run on foot");
  ok(r.update(0.1, true, true, false, 0) === "start" && r.limit === runLimit(0), "start");
  let res = null;
  for (let i = 0; i < 3000 && !res; i++) res = r.update(0.1, true, false, false, 0);
  ok(res === "fail", "time runs out");
  r.update(0.1, true, true, false, 1);
  ok(r.update(1, true, false, true, 1) === "arrive", "arrive");
  ok(r.update(1, false, false, true, 3) === "arrive" && runLimit(3) === 0, "no timer after three failures");
}

// ---------------------------------------------------------------- 3. story.js against a stand-in game
const gradient = { addColorStop() {} };
const context2d = () => new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === "measureText" ? () => ({ width: 1 }) : /Gradient|Pattern/.test(String(k)) ? () => gradient : k === "getImageData" || k === "createImageData" ? (a, b, w = 4, h = 4) => ({ data: new Uint8ClampedArray(w * h * 4) }) : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
globalThis.document = { createElement: () => ({ width: 1, height: 1, getContext: context2d, style: {} }) };
const store = memory();
globalThis.window = { localStorage: store };
const { createStory } = await import("./story.js");

function game() {
  const handlers = {}, log = [];
  const events = { on: (n, f) => { (handlers[n] || (handlers[n] = [])).push(f); return () => { handlers[n] = handlers[n].filter((x) => x !== f); }; }, emit: (n, d) => { log.push([n, d]); for (const f of handlers[n] || []) f(d); } };
  const prompts = new Set();
  const focus = { position: { x: 0, y: 2, z: 88 }, mode: "foot", forward: { x: 0, z: -1 } };
  let pendingTalk = null;
  const dialogue = {
    get active() { return !!pendingTalk; },
    start(script) { if (pendingTalk) return Promise.resolve({ cancelled: true }); return new Promise((resolve) => { pendingTalk = { script, resolve }; events.emit("dialogue:open", {}); }); },
  };
  const ctx = {
    scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), events, focus, dialogue, calm: false, quality: { level: 2 }, touch: false, time: 0,
    ui: { phase: "play" }, world: { heightAt: () => 2 }, vehicle: { state: { position: { x: 0, y: 2, z: 90 } } },
    clock: { daylight: 0, celebrated: false, celebrate() { this.celebrated = true; } },
    atmosphere: { lamps: { add: () => ({ set() {}, setIntensity() {}, dispose() {} }) } },
    prompts: { add: (d) => { prompts.add(d); return { remove: () => prompts.delete(d) }; } },
  };
  // answer the open conversation the way a sensible player would
  async function answer(stop) {
    if (!pendingTalk) return false;
    const { script, resolve } = pendingTalk;
    talk(script, sensible, stop);
    pendingTalk = null; events.emit("dialogue:close"); resolve({ cancelled: false });
    await Promise.resolve(); await Promise.resolve();
    return true;
  }
  const best = () => {
    let top = null, pri = -1e9, dist = 1e9;
    for (const e of prompts) {
      const p = typeof e.position === "function" ? e.position() : e.position;
      const d = Math.hypot(p.x - focus.position.x, p.z - focus.position.z);
      if (d > (e.radius || 2.6) || !(e.modes || ["foot"]).includes(focus.mode) || e.priority < pri || (e.priority === pri && d >= dist)) continue;
      if (e.when && !e.when()) continue;
      top = e; pri = e.priority; dist = d;
    }
    return top;
  };
  return { ctx, focus, log, events, prompts, answer, best };
}

const G = game();
let story = await createStory(G.ctx);
ok(story.debug, "story.js failed to build (see the error above)");
let clock = 0;
const frame = (n = 1, dt = 1 / 30) => { for (let i = 0; i < n; i++) { clock += dt; story.update(dt, clock); } };
const go = (key, dx = 0.6) => { const p = typeof key === "string" ? PLACES[key] : key; G.focus.position.x = p.x + dx; G.focus.position.z = p.z; frame(2); };
const press = async (label) => {
  const e = G.best();
  ok(e, `no prompt at ${story.debug.machine.step} near ${G.focus.position.x.toFixed(1)},${G.focus.position.z.toFixed(1)}`);
  const text = typeof e.label === "function" ? e.label() : e.label;
  if (label) ok(text.includes(label), `expected "${label}", the prompt says "${text}" (${story.debug.machine.step})`);
  e.onUse();
  while (await G.answer()) frame(2);
  frame(2);
};
const step = (id) => ok(story.debug.machine.step === id, `expected step ${id}, at ${story.debug.machine.step}`);

G.focus.position.x = 2.8; G.focus.position.z = 88.2;
frame(300);                                             // the opening starts by itself
ok(G.ctx.dialogue.active, "the opening did not start");
while (await G.answer()) frame(2);
step("meet_keeper");
ok(story.objective && story.objective.x === PLACES.keeper.x, "objective points at the keeper");
go("keeper"); await press("Devayani"); step("stone");
go("stone"); await press("endowment stone"); step("witnesses");
go("velu"); await press("Velu");
go("ponni"); await press("Ponni"); go("basket"); await press("basket"); go("ponni"); await press("basket");
go("gopal"); await press("Gopal"); step("deduce");
go("keeper"); await press("what you learned"); step("vetala");
go("vetala"); await press("banyan"); step("follow");
{
  // once crowd him, then keep a polite distance
  const sahaj = () => G.ctx.scene && story.debug.tail;
  const t = sahaj();
  const spot = { x: 0, z: 0 };
  const at = (back) => { let left = Math.max(0, t.s - back), i = 1; for (; i < TAIL.length; i++) { const a = TAIL[i - 1], b = TAIL[i], d = Math.hypot(b.x - a.x, b.z - a.z); if (left <= d || i === TAIL.length - 1) { spot.x = a.x + (b.x - a.x) * Math.min(1, left / d); spot.z = a.z + (b.z - a.z) * Math.min(1, left / d); break; } left -= d; } return spot; };
  for (let i = 0; i < 900 && story.debug.machine.state.followFails === 0; i++) { go(at(0), 0.2); }
  ok(story.debug.machine.state.followFails === 1, "crowding him counts as a failure");
  for (let i = 0; i < 3000 && story.debug.machine.step === "follow"; i++) {
    const p = at(0);
    G.focus.position.x = p.x + 11; G.focus.position.z = p.z + 6; frame(2);
  }
}
step("cipher");
go("cipher"); await press("chalk"); step("bells");
go("bellbox", 0); await press("water-lock");
for (let i = 0; i < 4000 && story.debug.bells.phase !== "done"; i++) {
  if (story.debug.bells.phase === "input") {
    const b = story.debug.bells.seq[story.debug.bells.pos];
    go("bell" + b, 0.3);
    const e = G.best();
    ok(e && e.id === "story:bell" + b, `standing at bell ${b} offers ${e && e.id}`);
    e.onUse(); frame(1);
  } else frame(1);
}
ok(story.debug.bells.phase === "done", "bells not finished");
frame(60); while (await G.answer()) frame(2);
step("deliver");
{
  // let the lamp gutter once, then deliver
  G.focus.mode = "drive"; go("bellbox"); frame(30);
  ok(story.debug.run.active, "the run did not start at the pond");
  G.focus.position.x = 0; G.focus.position.z = 0; frame(80 * 30);
  ok(story.debug.machine.state.deliverFails === 1, "timer should have run out");
  go("bellbox"); frame(150);
  ok(story.debug.run.active, "the run did not restart");
  G.ctx.vehicle.state.position.x = PLACES.keeper.x + 6; G.ctx.vehicle.state.position.z = PLACES.keeper.z;
  go("keeper", 6); frame(30);
  G.focus.mode = "foot";
}
step("confront");
go("keeper"); await press("key"); step("restore");
go("ledger", 0); await press("Ledger"); step("lamp");
go("ghatLamp", 0); await press("lamp afloat"); step("done");
ok(G.ctx.clock.celebrated, "dawn");
frame(300); while (await G.answer()) frame(2);
ok(story.debug.machine.state.ended, "ending played");
ok(story.objective === null, "no objective at the end");
for (const k of ["loreHill", "loreHoysala", "loreTorana"]) { go(k, 0.6); await press("old stone"); }
{
  const names = new Set(G.log.map((l) => l[0]));
  for (const n of ["story:objective", "story:toast", "story:mission", "story:clue", "story:item", "story:cue", "story:sfx"]) ok(names.has(n), "never emitted " + n);
  for (const [n, d] of G.log) if (n === "story:sfx") ok(["bell", "conch", "lamp", "lock", "unlock", "paper", "coin", "splash", "thunder", "whisper", "reveal", "fail", "dig", "stone"].includes(d.name) && Number.isFinite(d.x + d.y + d.z), "sfx " + d.name);
}
// a reload after the end keeps it; progress:reset clears it
story.dispose();
story = await createStory(G.ctx);
step("done");
G.events.emit("progress:reset");
frame(2);
step("opening");
story.dispose();

console.log(`story tests passed (${checks} checks)`);

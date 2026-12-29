// Story mode (owner: story agent), "The Lamp Ledger": seven chapters about a forged temple seal and a rain that will not go home.
// This file wires the parts to the game: story-machine (state, journal, saving), story-script (conversations), story-logic (the tail,
// the bells, the rickshaw run), story-actors (puppets), story-props (things and the objective marker), story-places (coordinates).
// Uses only ctx.prompts, ctx.dialogue, ctx.focus, ctx.clock.celebrate and the story:* events. See CONTRACT.md round 7.
import { PLACES, TAIL } from "./story-places.js";
import { createMachine, CHAPTERS, ITEMS } from "./story-machine.js";
import { SCRIPTS, PEOPLE, TARGETS, interaction, staging } from "./story-script.js";
import { createTail, createBellGame, createRun, runLimit, pathAt, TAIL_SPEED } from "./story-logic.js";
import { createActors } from "./story-actors.js";
import { createProps, BELL_NAMES } from "./story-props.js";
import { yawOf, dampAng } from "./life-util.js";

const ACTORS = ["meenu", "keeper", "velu", "ponni", "gopal", "vetala"];
const ACTOR_OF = { [PEOPLE.meenu[0]]: "meenu", [PEOPLE.dev[0]]: "keeper", [PEOPLE.velu[0]]: "velu", [PEOPLE.ponni[0]]: "ponni", [PEOPLE.gopal[0]]: "gopal", [PEOPLE.ten[0]]: "vetala", [PEOPLE.sahaj[0]]: "sahaj", [PEOPLE.nandu[0]]: "sahaj" };
const RADIUS = { meenu: 2.8, keeper: 2.8, velu: 2.8, ponni: 2.8, gopal: 3, vetala: 3.6, stone: 3, basket: 2.4, cipher: 3, bellbox: 2.2, ledger: 2.2, ghatLamp: 3, loreHill: 2.6, loreHoysala: 2.6, loreTorana: 2.6 };

export async function createStory(ctx) {
  const off = { objective: null, journal: () => ({ chapters: [], clues: [] }), busy: () => false, update() {}, dispose() {} };
  try { return build(ctx); } catch (e) { console.error("[story] failed to start (the world carries on without it)", e); return off; }
}

function build(ctx) {
  const H = ctx.world.heightAt, offs = [], prompts = [];
  const actors = createActors(ctx), props = createProps(ctx);
  const tail = createTail(TAIL), bells = createBellGame(), run = createRun();
  let storage = null;
  try { storage = window.localStorage; } catch (e) { /* blocked: the story still plays, it just forgets */ }

  // this session's staging (never saved)
  let flags = {}, pending = {}, timers = [], openT = 0, opened = false, objKey = "", objT = 0, runCool = 0, endingDue = 0, gone = false, api = null, current = null;
  const later = (sec, fn) => timers.push({ t: sec, fn });
  const emit = (name, data) => ctx.events.emit(name, data);
  const at = (key) => { const p = PLACES[key]; return p ? { x: p.x, y: p.y !== undefined ? p.y : H(p.x, p.z), z: p.z } : null; };
  const sfx = (name, p) => { const q = typeof p === "string" ? at(p) || actors.get(p) : p; if (q) emit("story:sfx", { name, x: q.x, y: q.y + 1, z: q.z }); };
  const toast = (title, text) => emit("story:toast", { title, text });
  const talking = () => !!(ctx.dialogue && ctx.dialogue.active);
  const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

  const machine = createMachine(storage, (kind, d) => {
    if (kind === "step") {
      const from = CHAPTERS[d.from.ch], to = CHAPTERS[d.to.ch], end = d.to.id === "done";
      emit("story:mission", { id: from.id, state: d.chapterDone ? "complete" : "step" });
      if (end) toast("Story complete", "The Lamp Ledger: the rains have closed");
      else if (d.chapterDone) { emit("story:mission", { id: to.id, state: "start" }); toast("Chapter " + (d.to.ch + 1), to.title); }
      sfx("bell", ctx.focus && ctx.focus.position);
    } else if (kind === "heard") emit("story:mission", { id: "c3", state: "step" });
    else if (kind === "clue") emit("story:clue", { id: d.id });
    else if (kind === "item") emit("story:item", { id: d.id });
    restage(); objKey = "";
  });

  // ------------------------------------------------------------------ who stands where, what glows
  function restage() {
    const s = staging(machine, flags);
    for (const id in s) {
      if (s[id] === "tail") { placeOnTail(0); continue; }
      if (s[id] && talking() && !machine.is("confront") && actors.get(id).on) continue;   // moved when the box closes
      actors.place(id, s[id] ? PLACES[s[id]] : null);
    }
    actors.disguise(!(machine.past("confront") || !!flags.unmasked));
    const step = machine.step, m = machine.state;
    props.showBasket(step === "witnesses" && (m.basket === "none" || m.basket === "asked"));
    props.showChalk(machine.is("cipher") || machine.past("cipher"));
    props.openBox(!!flags.boxOpen || machine.past("bells"));
    props.setRings({
      stone: step === "stone", cipher: step === "cipher", bellbox: step === "bells" && bells.phase === "idle", ledger: step === "restore", ghatLamp: step === "lamp",
      vetala: step === "vetala", basket: step === "witnesses" && m.basket === "asked", loreHill: !m.lore.loreHill, loreHoysala: !m.lore.loreHoysala, loreTorana: !m.lore.loreTorana,
    });
  }
  const spot = {};
  function placeOnTail(speed, faceX, faceZ, dt = 0.016) {
    pathAt(TAIL, tail.s, spot);
    const a = actors.get("sahaj");
    let yaw = faceX === undefined ? yawOf(spot.dx, spot.dz) : yawOf(faceX - spot.x, faceZ - spot.z);
    if (a.on) yaw = dampAng(a.yaw, yaw, 7, dt);
    actors.drive("sahaj", spot.x, spot.z, yaw, speed);
  }

  // ------------------------------------------------------------------ conversations
  const act = {
    advance: (step) => machine.advance(step),
    heard: (w) => machine.heard(w),
    clue: (id) => machine.clue(id),
    item: (id) => machine.item(id),
    drop: (id) => machine.drop(id),
    set: (k, v) => { machine.set(k, v); restage(); objKey = ""; },
    lore: (k) => { if (machine.lore(k)) toast("Old stone read", ["loreHill", "loreHoysala", "loreTorana"].filter((x) => machine.state.lore[x]).length + " of 3"); },
    cue: (mood) => emit("story:cue", { mood }),
    sfx,
    after(name) {
      if (name === "sahaj") { flags.sahaj = true; restage(); sfx("whisper", "keeper"); }
      else if (name === "witnesses") { flags.sahaj = true; flags.witnesses = true; restage(); }
      else if (name === "unmask") { flags.unmasked = true; restage(); }
      else if (name === "float") {                                    // the last lamp: the clock races to sunrise
        flags.gathered = true; props.floatLamp(); restage();
        try { ctx.clock.celebrate(); } catch (e) { console.error(e); }
        emit("story:cue", { mood: "triumph" });
        later(6.5, () => start("ending"));
      } else pending[name] = true;                                    // "bells" / "restart": once the box is closed
    },
  };
  function afterTalk() {
    if (gone) return;
    const p = pending; pending = {};
    restage();
    if (p.restart) restart();
    else if (p.bells && machine.is("bells")) { bells.start(); restage(); toast("The water-lock", "Watch the bells, then ring them back in the same order"); }
    objKey = "";
  }
  function start(name) {
    if (gone || talking() || !ctx.dialogue) return false;
    if (name === "confront") { flags = {}; restage(); }
    let r;
    try { r = ctx.dialogue.start(SCRIPTS[name](machine, act)); } catch (e) { console.error("[story] dialogue " + name, e); return false; }
    Promise.resolve(r).then(afterTalk, (e) => console.error("[story] dialogue " + name, e));
    return true;
  }
  function use(target) {
    const it = interaction(target, machine, flags);
    if (it) start(it.script);
  }
  offs.push(ctx.events.on("dialogue:line", (d) => {
    if (!d) return;
    const a = actors.get(ACTOR_OF[d.who]);
    for (const k in actors.actors) actors.actors[k].talking = 0;
    if (a) a.talking = Math.min(9, 1.5 + String(d.text || "").length * 0.045);
  }));
  offs.push(ctx.events.on("dialogue:close", () => { for (const k in actors.actors) actors.actors[k].talking = 0; }));

  // ------------------------------------------------------------------ prompts
  for (const t of TARGETS) {
    const isActor = ACTORS.includes(t), p = { x: 0, y: 0, z: 0 };
    const pos = isActor ? () => { const a = actors.get(t); p.x = a.x; p.y = a.y + 1; p.z = a.z; return p; } : at(t);
    prompts.push(ctx.prompts.add({
      id: "story:" + t, position: pos, radius: RADIUS[t] || 2.6, priority: t === "stone" || t === "ledger" ? 11 : 10, modes: ["foot"],
      label: () => { const it = interaction(t, machine, flags); return it ? it.label : ""; },
      when: () => !talking() && (!isActor || actors.get(t).on) && !(t === "bellbox" && (bells.phase === "show" || bells.phase === "input")) && !!interaction(t, machine, flags),
      onUse: () => use(t),
    }));
  }
  for (let i = 0; i < 4; i++) prompts.push(ctx.prompts.add({
    id: "story:bell" + i, position: at("bell" + i), radius: 1.9, priority: 12, label: "ring the " + BELL_NAMES[i] + " bell",
    when: () => !talking() && machine.is("bells") && bells.phase === "input", onUse: () => ring(i),
  }));
  prompts.push(ctx.prompts.add({ id: "story:replay", position: at("bellbox"), radius: 2.2, priority: 12, label: "watch the order again", when: () => !talking() && machine.is("bells") && bells.phase === "input", onUse: () => bells.replay() }));

  // ------------------------------------------------------------------ the bells
  function chime(i) { const p = props.ringBell(i); emit("story:sfx", { name: "bell", x: p.x, y: p.y, z: p.z, pitch: i }); }
  function ring(i) {
    const r = bells.press(i);
    if (r === "ignored") return;
    chime(i);
    if (r === "wrong") { sfx("fail", "bellbox"); toast("Not that one", bells.misses >= 2 ? "Watch again. The next right bell will glow for you" : "The lock waits. Watch the order again"); }
    else if (r === "round") { sfx("unlock", "bellbox"); toast("A bolt slides", "Round " + (bells.round + 1) + " of 3"); }
    else if (r === "done") { flags.boxOpen = true; sfx("unlock", "bellbox"); props.hintBell(-1); restage(); later(1.1, () => { if (machine.is("bells")) start("bellsOpen"); }); }
    objKey = "";
  }

  // ------------------------------------------------------------------ the tail
  function updateTail(dt, f, driving) {
    const a = actors.get("sahaj"), was = tail.started;
    if (!a.on) placeOnTail(0);
    const r = tail.update(dt, flat(f, a), driving, machine.state.followFails);
    if (!was && tail.started) toast("Stay back", "Let him walk ahead. The marker turns red when he is about to notice you");
    if (r === "spotted" || r === "lost") {
      machine.set("followFails", machine.state.followFails + 1);
      sfx("fail", a); emit("story:mission", { id: "c4", state: "fail" });
      toast(r === "spotted" ? "He turned!" : "You lost him", machine.state.followFails >= 3 ? "He is too tired to look back now. Just go after him" : r === "spotted" ? "You duck out of sight. Drop further back and try again" : "He doubles back. Keep him in view");
      tail.restart(); a.on = false;
      placeOnTail(0);
      return;
    }
    if (r === "arrived") { sfx("dig", a); machine.advance("follow"); toast("Gone", "He chalked something by the stepwell and slipped into the dark"); return; }
    if (tail.looking) placeOnTail(0, f.x, f.z, dt);
    else placeOnTail(tail.moving ? TAIL_SPEED : 0, undefined, undefined, dt);
  }

  // ------------------------------------------------------------------ the rickshaw run
  function updateRun(dt, f, driving) {
    const fails = machine.state.deliverFails, v = ctx.vehicle && ctx.vehicle.state && ctx.vehicle.state.position;
    runCool -= dt;
    const goal = PLACES.keeper, near = flat(f, PLACES.bellbox) < 38 && runCool <= 0;
    const arrived = flat(f, goal) < 12 && (runLimit(fails) === 0 || (!!v && flat(v, goal) < 24));
    const r = run.update(dt, driving, near, arrived, fails);
    if (r === "start") { sfx("conch", f); emit("story:cue", { mood: "danger" }); toast("Drive!", "The closing lamp has " + run.limit + " seconds of oil. Devayani-amma is at the mandapa"); objKey = ""; }
    else if (r === "fail") {
      machine.set("deliverFails", fails + 1); runCool = 4;
      sfx("fail", "keeper"); emit("story:mission", { id: "c6", state: "fail" }); emit("story:cue", { mood: "calm" });
      toast("The lamp gutters", machine.state.deliverFails >= 3 ? "Amma relights it and will wait. Just bring her the key" : "She finds more oil. Drive back to the lotus pond and go again");
      objKey = "";
    } else if (r === "arrive") { machine.advance("deliver"); emit("story:cue", { mood: "triumph" }); toast("In time", "Hop out and give Devayani-amma the key"); }
  }

  // ------------------------------------------------------------------ objective, marker, journal
  const WIT = ["velu", "ponni", "gopal"];
  function currentObjective() {
    const o = machine.objective();
    if (!o) return null;
    const f = ctx.focus.position;
    let key = o.at, text = o.text, p = null;
    if (key === "witness") {
      key = WIT.filter((w) => !machine.state.heard[w]).sort((a, b) => flat(f, PLACES[a]) - flat(f, PLACES[b]))[0] || "keeper";
    } else if (key === "tail") {
      const a = actors.get("sahaj"), d = flat(f, a);
      p = { x: a.x, z: a.z };
      if (tail.started) text += tail.suspicion > 0.5 ? " (too close!)" : d > 22 ? " (he is getting away)" : "";
    }
    if (machine.is("deliver") && runLimit(machine.state.deliverFails) > 0) {
      if (run.active) text += " (" + Math.max(0, Math.ceil(run.limit - run.t)) + " s)";
      else if (ctx.focus.mode === "foot") { text = "Hop into the rickshaw by the lotus pond to start the run"; key = "bellbox"; }
      else if (flat(f, PLACES.bellbox) >= 38) { text = "Drive to the lotus pond to start the run"; key = "bellbox"; }
    }
    if (machine.is("bells") && bells.phase !== "idle" && !flags.boxOpen) text = "Ring the bells in the order they showed (round " + (bells.round + 1) + " of 3)";
    if (!p) p = PLACES[key] || null;
    return { title: o.title, text, x: p ? p.x : null, z: p ? p.z : null, key };
  }
  function refreshObjective() {
    current = currentObjective();
    const o = current && { title: current.title, text: current.text, x: current.x, z: current.z };
    const k = o ? o.title + "|" + o.text + "|" + Math.round((o.x || 0) / 2) + "|" + Math.round((o.z || 0) / 2) : "none";
    api.objective = o;
    if (k !== objKey) { objKey = k; emit("story:objective", o); }
  }
  const marked = { x: 0, z: 0 };
  function updateMarker() {
    const o = current, f = ctx.focus.position;
    if (!o || o.x === null || talking() || (machine.is("bells") && (bells.phase === "show" || bells.phase === "input"))) { props.marker(null); return; }
    let x = o.x, z = o.z, lift = 3.4;
    const follow = machine.is("follow");
    if (follow) { const a = actors.get("sahaj"); x = a.x; z = a.z; lift = 3; }
    else if (Math.hypot(f.x - x, f.z - z) < 3.5) { props.marker(null); return; }
    marked.x = x; marked.z = z;
    const deck = !follow && PLACES[o.key] && PLACES[o.key].y;
    props.marker(marked, (deck !== undefined && deck !== false ? deck : H(x, z)) + lift, follow ? tail.suspicion : 0);
  }

  function restart() {
    flags = {}; pending = {}; timers = []; tail.reset(); bells.stop(); run.reset(); props.reset(); opened = false; openT = 0; runCool = 0; endingDue = 0;
    machine.reset(); restage(); objKey = "";
  }
  offs.push(ctx.events.on("progress:reset", restart));

  // ------------------------------------------------------------------ the opening: Meenu runs up and starts talking
  function updateOpening(dt, f) {
    if (opened || !machine.is("opening") || talking()) return;
    if (ctx.ui && ctx.ui.phase !== undefined && ctx.ui.phase !== "play") return;
    openT += dt;
    if (openT < 3.2) return;                                              // let the camera come down to the rickshaw first
    const a = actors.get("meenu"), dx = f.x - a.x, dz = f.z - a.z, d = Math.hypot(dx, dz);
    if (d > 28) { opened = true; return; }                                // already wandered off: the marker leads back to her
    if (d > 2.4 && openT < 7.5) { const s = Math.min(d - 2.2, 4.2 * dt); actors.drive("meenu", a.x + (dx / d) * s, a.z + (dz / d) * s, yawOf(dx, dz), 4.2); return; }
    opened = start("opening");
    if (!opened) openT = 3.2;
  }

  api = {
    objective: null,
    journal() {
      const j = machine.journal();
      for (const id of machine.state.items) j.clues.push({ title: "In your satchel", text: ITEMS[id] });
      return j;
    },
    // for the pedestrian chat: keep quiet while the story is talking, and near its own people
    busy(entity) {
      if (talking()) return true;
      const p = entity && (entity.position || entity);
      if (!p || p.x === undefined) return false;
      for (const k in actors.actors) { const a = actors.actors[k]; if (a.on && Math.hypot(a.x - p.x, a.z - p.z) < 3) return true; }
      return false;
    },
    update(dt, t) {
      const focus = ctx.focus;
      if (!focus || !focus.position) return;
      const f = focus.position, driving = focus.mode !== "foot", free = !talking();
      for (let i = timers.length - 1; i >= 0; i--) {                      // session timers wait for the conversation box to be free
        const k = timers[i];
        if (free && (k.t -= dt) <= 0) { timers.splice(i, 1); k.fn(); }
      }
      updateOpening(dt, f);
      if (endingDue && free && (!ctx.ui || ctx.ui.phase === undefined || ctx.ui.phase === "play") && (endingDue -= dt) <= 0) { endingDue = 0; start("ending"); }
      if (free && machine.is("follow")) updateTail(dt, f, driving);
      if (!machine.is("deliver")) run.reset(); else if (free) updateRun(dt, f, driving);
      if (free && machine.is("bells") && bells.phase !== "idle") {
        const note = bells.update(dt);
        if (note >= 0) chime(note);
        props.hintBell(bells.hint());
        if (Math.hypot(f.x - PLACES.bellbox.x, f.z - PLACES.bellbox.z) > 22) { bells.stop(); props.hintBell(-1); restage(); objKey = ""; }
      }
      actors.update(dt, t); props.update(dt, t);
      objT -= dt;
      if (objT <= 0 || objKey === "") { objT = 0.2; refreshObjective(); }
      updateMarker();
    },
    dispose() {
      gone = true; timers = [];
      for (const f of offs) f();
      for (const p of prompts) { try { p && p.remove(); } catch (e) { /* registry already gone */ } }
      actors.dispose(); props.dispose();
    },
    // for tests and the integrator (window.__ctx.story.debug)
    debug: {
      machine, tail, bells, run, use, start,
      skipTo(step) { machine.set("step", step); flags = {}; tail.reset(); bells.stop(); run.reset(); props.reset(); restage(); objKey = ""; },
    },
  };
  if (machine.done && !machine.state.ended) { flags.gathered = true; endingDue = 3.5; }
  restage();
  return api;
}

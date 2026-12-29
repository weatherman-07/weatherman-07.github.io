// Story mode (owner: story agent): the mission state machine. Pure (no three, no DOM) so node can walk it: see story-test.mjs.
// State = the current step plus a few flags, clues and items, saved in localStorage "weather-story". Anything timed or animated
// (the tail, the bells, the delivery) keeps no progress here, so a reload always restarts that activity from its beginning.

export const KEY = "weather-story";

export const CHAPTERS = [
  { id: "c1", title: "The Rain That Would Not Close" },
  { id: "c2", title: "The Keeper's Notch" },
  { id: "c3", title: "Three Voices" },
  { id: "c4", title: "The Tenant of the Banyan" },
  { id: "c5", title: "Chalk and Bells" },
  { id: "c6", title: "Before the Lamp Gutters" },
  { id: "c7", title: "The Closing of the Rains" },
];

// in order; `text` is the objective line, `done` the journal line once it is behind you, `at` a key of PLACES (null = moving / computed)
export const STEPS = [
  { id: "opening", ch: 0, text: "Meenu is running up to you", done: "Meenu brought the news", at: "meenuStart" },
  { id: "meet_keeper", ch: 0, text: "Find Devayani-amma at the pillared mandapa, past the great gate", done: "Met Devayani-amma, keeper of the Lamp Ledger", at: "keeper" },
  { id: "stone", ch: 1, text: "Compare the seal with the old endowment stone at the watchtower ruins", done: "Found the forger's mistake on the endowment stone", at: "stone" },
  { id: "witnesses", ch: 2, text: "Hear three witnesses of the closing night", done: "Heard three witnesses", at: null },
  { id: "deduce", ch: 2, text: "Tell Devayani-amma what all three voices agree on", done: "Named the one thing the stranger could not disguise", at: "keeper" },
  { id: "vetala", ch: 3, text: "Speak with whatever lives in the old banyan", done: "Answered the Tenant's tale", at: "vetala" },
  { id: "follow", ch: 3, text: "Follow Baba Sahaj without being seen", done: "Followed Baba Sahaj to the stepwell", at: null },
  { id: "cipher", ch: 4, text: "Read what he chalked by the stepwell", done: "Read the chalked cipher", at: "cipher" },
  { id: "bells", ch: 4, text: "Open the water-lock at the lotus pond with the four bells", done: "Opened the water-lock and recovered the ledger key", at: "bellbox" },
  { id: "deliver", ch: 5, text: "Race the key to Devayani-amma in the rickshaw", done: "Carried the key home in time", at: "keeper" },
  { id: "confront", ch: 6, text: "Give Devayani-amma the key", done: "Unmasked Baba Sahaj", at: "keeper" },
  { id: "restore", ch: 6, text: "Restore the true line in the Ledger and press the true seal", done: "Restored the Ledger", at: "ledger" },
  { id: "lamp", ch: 6, text: "Set Valli's lamp afloat at the river ghat", done: "Set the lamp afloat", at: "ghatLamp" },
  { id: "done", ch: 6, text: "The rains have closed", done: "", at: null },
];

export const CLUES = {
  ledger: { title: "The Lamp Ledger", text: "Every lamp given to the city is written down, read aloud when the rains close, and sealed. The sky waits while a thanks goes to the wrong name." },
  notch: { title: "The keeper's notch", text: "The true seal has a flaw on purpose: the lower petal is cut short. A copier who does not know why will 'mend' it." },
  valli: { title: "Valli's endowment", text: "Cut in stone: Valli, widow, gave ninety ewes so that a lamp would burn without end. On the last leaf her line now names 'Sahaj, servant of the sky'." },
  velu: { title: "Velu's chalk tally", text: "Three cups after the third drum, unpaid. A holy man who asked where the keeper sleeps and said: tell no one, hurry." },
  ponni: { title: "Ponni's river", text: "He washed the ash off in the river, counting: 'before anyone thinks to ask'. To her he said: tell no one, hurry home." },
  gopal: { title: "Gopal's gate", text: "He would not sit, would not have anyone woken, and showed the keeper's own token. He left with his fist closed." },
  method: { title: "Three voices", text: "Colours and beards disagreed. All three agreed on one thing: he rushed them and asked each to keep it quiet." },
  confession: { title: "The borrowed key", text: "Nobody broke the box. The keeper handed him the key herself, hurried by an omen and sworn to silence." },
  tale: { title: "The weaver's two letters", text: "A true message can bear daylight and a second witness. A false one asks for haste and silence." },
  cipher: { title: "Three lamps, three steps", text: "XQGHU WKH EHOO DW WKH SRQG, each letter walked back three: UNDER THE BELL AT THE POND." },
  forged: { title: "The wooden lotus", text: "A carved seal with eight equal petals, hidden with the key. It was copied from an impression, not from the stone." },
  nandu: { title: "Nandu", text: "Once an apprentice to the Ledger, sent away over a sum. He thought a lamp burning in his name would mean somebody had to keep him." },
  kept: { title: "Strike, never scrape", text: "The false line is crossed through, not scraped away, and the true one written beneath. The next keeper can see what happened." },
  loreHill: { title: "The gate-stone", text: "An old rule: a pass is sealed at the gate and checked again on the road, by an officer who does not share his supper with the first." },
  loreHoysala: { title: "The accountant's stone", text: "An old rule: whoever adds a line late or scrapes a total pays twice. Mistakes are struck through, never rubbed out." },
  loreTorana: { title: "The fish stone", text: "An old saying: you cannot see when a fish drinks the water it swims in. So the keeper of a store is checked by someone outside it." },
};

export const ITEMS = {
  rubbing: "Wax rubbing of the last seal",
  basket: "Ponni's jasmine basket",
  key: "The ledger key",
  forged: "The wooden lotus seal",
  lamp: "Valli's lamp",
};

export const WITNESSES = ["velu", "ponni", "gopal"];
const WITNESS_NAME = { velu: "Velu at the plaza chai stall", ponni: "Ponni-paati at the river ghat", gopal: "Gopal-anna at the gopuram gate" };

export const fresh = () => ({ v: 1, step: "opening", heard: {}, basket: "none", comfort: null, honest: false, judgement: null, ended: false, clues: [], items: [], lore: {}, followFails: 0, deliverFails: 0 });

export const stepIndex = (id) => STEPS.findIndex((s) => s.id === id);

// repairs anything odd that came out of storage, so a damaged save can never strand the player
export function sanitize(raw) {
  const s = fresh();
  if (!raw || typeof raw !== "object" || raw.v !== 1) return s;
  if (stepIndex(raw.step) >= 0) s.step = raw.step;
  for (const w of WITNESSES) if (raw.heard && raw.heard[w]) s.heard[w] = true;
  if (["none", "asked", "taken", "given"].includes(raw.basket)) s.basket = raw.basket;
  if (["kind", "blame"].includes(raw.comfort)) s.comfort = raw.comfort;
  if (["restore", "magistrate", "tend"].includes(raw.judgement)) s.judgement = raw.judgement;
  s.honest = !!raw.honest;
  s.ended = !!raw.ended;
  if (Array.isArray(raw.clues)) s.clues = raw.clues.filter((c) => CLUES[c]);
  if (Array.isArray(raw.items)) s.items = raw.items.filter((c) => ITEMS[c]);
  for (const k of ["loreHill", "loreHoysala", "loreTorana"]) if (raw.lore && raw.lore[k]) s.lore[k] = true;
  s.followFails = Math.max(0, raw.followFails | 0); s.deliverFails = Math.max(0, raw.deliverFails | 0);
  if (s.step === "witnesses" && WITNESSES.every((w) => s.heard[w])) s.step = "deduce";
  return s;
}

/** storage: {getItem, setItem, removeItem} or null. on(kind, data) reports "step" | "clue" | "item" | "reset" | "heard". */
export function createMachine(storage, on = () => {}) {
  let state = fresh();
  const load = () => { try { state = sanitize(JSON.parse((storage && storage.getItem(KEY)) || "null")); } catch (e) { state = fresh(); } };
  const save = () => { try { storage && storage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* private mode */ } };
  load();

  const api = {
    get state() { return state; },
    get step() { return state.step; },
    get done() { return state.step === "done"; },
    is(...ids) { return ids.includes(state.step); },
    past(id) { return stepIndex(state.step) > stepIndex(id); },
    // moves on only if `from` is the current step, so a repeated dialogue or a double key press can never skip anything
    advance(from) {
      if (state.step !== from || from === "done") return false;
      const i = stepIndex(from), a = STEPS[i], b = STEPS[i + 1];
      state.step = b.id; save();
      on("step", { from: a, to: b, chapterDone: b.id === "done" || b.ch !== a.ch });
      return true;
    },
    heard(w) {
      if (!WITNESSES.includes(w) || state.heard[w]) return false;
      state.heard[w] = true; save(); on("heard", { who: w });
      if (state.step === "witnesses" && WITNESSES.every((k) => state.heard[k])) api.advance("witnesses");
      return true;
    },
    set(k, v) { state[k] = v; save(); },
    lore(k) { if (state.lore[k]) return false; state.lore[k] = true; save(); api.clue(k); return true; },
    clue(id) { if (!CLUES[id] || state.clues.includes(id)) return false; state.clues.push(id); save(); on("clue", { id }); return true; },
    item(id) { if (!ITEMS[id] || state.items.includes(id)) return false; state.items.push(id); save(); on("item", { id }); return true; },
    drop(id) { state.items = state.items.filter((i) => i !== id); save(); },
    reset() { state = fresh(); try { storage && storage.removeItem(KEY); } catch (e) { /* ignore */ } on("reset", {}); },
    reload() { load(); },
    journal() { return journalOf(state); },
    objective() { return objectiveOf(state); },
  };
  return api;
}

export function journalOf(s) {
  const cur = stepIndex(s.step), chapters = [];
  CHAPTERS.forEach((c, ci) => {
    const list = STEPS.map((st, i) => ({ st, i })).filter(({ st }) => st.ch === ci && st.id !== "done");
    if (!list.length || list[0].i > cur) return;
    const steps = [];
    for (const { st, i } of list) {
      if (i > cur) break;
      const done = i < cur;
      steps.push({ text: done ? st.done : st.text, done });
      if (st.id === "witnesses") for (const w of WITNESSES) if (done || i === cur) steps.push({ text: WITNESS_NAME[w], done: !!s.heard[w] });
    }
    const done = list[list.length - 1].i < cur;
    chapters.push({ title: ci + 1 + ". " + c.title, done, active: !done, steps });
  });
  const n = Object.keys(s.lore).length;
  if (cur > 0) chapters.push({ title: "Optional: the old stones", done: n >= 3, active: false, steps: [{ text: "Read the three old stones: hill shrine, Hoysala terrace, torana grove (" + n + "/3)", done: n >= 3 }] });
  return { chapters, clues: s.clues.map((id) => ({ title: CLUES[id].title, text: CLUES[id].text })) };
}

// { title, text, at } for the tracker; `at` is a PLACES key, "witness" (nearest unheard) or "tail" (the walking man)
export function objectiveOf(s) {
  if (s.step === "done") return null;
  const st = STEPS[stepIndex(s.step)], title = CHAPTERS[st.ch].title;
  let text = st.text, at = st.at;
  if (s.step === "witnesses") {
    const n = WITNESSES.filter((w) => s.heard[w]).length;
    text = st.text + " (" + n + "/3)";
    at = "witness";
    if (s.basket === "asked") { text = "Fetch Ponni's jasmine basket from the stone bridge (" + n + "/3 heard)"; at = "basket"; }
    else if (s.basket === "taken" && !s.heard.ponni) { text = "Take the basket back to Ponni-paati (" + n + "/3 heard)"; at = "ponni"; }
  }
  if (s.step === "follow") at = "tail";
  return { title, text, at };
}

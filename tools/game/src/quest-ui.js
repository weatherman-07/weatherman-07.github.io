// Quest UI (owner: agent "dialogue"): objective tracker (under the writeup tracker in the HUD's top-left column), mission toasts and the
// journal overlay (J). Reads ctx.story.objective / ctx.story.journal(); the minimap marker lives in ui-map.js. See CONTRACT.md round 7.
import { h } from "./ui-kit.js";

const DEG = 180 / Math.PI, TAU = Math.PI * 2;
const wrap = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];

const CSS = `
.gq-obj { display: grid; gap: .34em; justify-items: start; width: 16em; max-width: 46vw; padding: .65em .9em .7em .95em; border-left: .3em solid var(--g-saffron); }
.game .gq-obj { color: var(--g-fg); background: linear-gradient(90deg, rgba(10, 10, 10, .9), rgba(10, 10, 10, .74)); box-shadow: .36em .36em 0 rgba(255, 138, 31, .22); }
.game .gq-obj:hover, .game .gq-obj:focus-visible { box-shadow: .36em .36em 0 var(--g-saffron); }
.gq-obj.none { width: auto; display: flex; align-items: center; gap: .7em; padding-block: .5em; }
.gq-obj.none .gq-title, .gq-obj.none .gq-text, .gq-obj.none .gq-way { display: none; }
.gq-top { display: flex; align-items: center; gap: .6em; justify-self: stretch; }
.gq-top kbd { margin-left: auto; }
.game .gq-top kbd { font-size: .62em; }
.gq-new { width: .6em; height: .6em; border-radius: 50%; background: var(--g-saffron); box-shadow: 0 0 .7em var(--g-saffron); }
.gq-title { font: 400 1.25em/1.15 var(--g-display); letter-spacing: .04em; text-transform: uppercase; color: var(--g-accent); overflow-wrap: anywhere; }
.gq-text { font: 400 .78em/1.45 var(--g-mono); display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.gq-way { display: flex; align-items: center; gap: .55em; margin-top: .1em; }
.gq-way svg { width: 1.6em; height: 1.6em; fill: var(--g-saffron); filter: drop-shadow(0 0 .35em rgba(255, 138, 31, .7)); }
.gq-way b { font: 400 1.45em/1 var(--g-display); }
.gq-way b small { margin-left: .2em; font: 700 .48em/1 var(--g-mono); color: var(--g-ash); }
.gq-way.near b { color: var(--g-saffron); }
.gq-obj.gq-pulse { animation: gq-flash 1.4s; }
@keyframes gq-flash { 0%, 35% { background: var(--g-saffron); } }
@media (max-height: 560px) { .gq-obj { padding-block: .45em; gap: .22em; } .gq-title { font-size: 1.05em; } .gq-text { -webkit-line-clamp: 1; } }
@media (max-height: 420px) { .gq-text { display: none; } .game:has(.g-card:not([hidden])) .gq-obj { display: none; } }
.game[data-dev="touch"] .gq-obj { width: 14em; min-height: 40px; }
.game[data-dev="touch"] .gq-obj.none { width: auto; }
.game[data-dev="touch"] .gq-top kbd { display: none; }
.game[data-layout="portrait"] .gq-obj:not(.none) { width: 13em; }
.game[data-layout="portrait"] .gq-text { -webkit-line-clamp: 2; }
.game[data-layout="portrait"]:has(.g-card:not([hidden])) .gq-obj { display: none; }

.gq-toast { position: absolute; z-index: 46; left: 50%; top: max(27%, calc(var(--sa-t) + 9em)); transform: translateX(-50%); width: max-content; min-width: min(17em, calc(100% - 2em)); max-width: min(30em, calc(100% - 2em)); padding: .75em 1.8em .85em; font-size: var(--m);
  text-align: center; pointer-events: none; color: var(--g-fg); background: linear-gradient(90deg, rgba(10, 10, 10, 0), rgba(10, 10, 10, .94) 12%, rgba(10, 10, 10, .94) 88%, rgba(10, 10, 10, 0)); }
.gq-toast::before, .gq-toast::after { content: ""; position: absolute; left: 6%; right: 6%; height: 2px; background: linear-gradient(90deg, transparent, var(--g-accent) 25%, var(--g-accent) 75%, transparent); }
.gq-toast::before { top: 0; } .gq-toast::after { bottom: 0; }
.gq-toast i { display: block; width: .6em; height: .6em; margin: -1.08em auto .45em; background: var(--g-accent); transform: rotate(45deg); box-shadow: 0 0 .9em var(--g-accent); }
.gq-toast b { display: block; font: 400 1.75em/1.15 var(--g-display); letter-spacing: .07em; text-transform: uppercase; color: var(--g-accent); }
.gq-toast p { margin-top: .35em; font: 700 .82em/1.45 var(--g-mono); }
.gq-toast.in { animation: gq-in .5s var(--ease) both; }
.gq-toast.out { animation: gq-out .4s ease-in both; }
@keyframes gq-in { from { opacity: 0; transform: translateX(-50%) scale(1.12); } to { opacity: 1; transform: translateX(-50%); } }
@keyframes gq-out { to { opacity: 0; transform: translateX(-50%) translateY(-18px); } }
@media (max-height: 460px) { .gq-toast { top: max(1em, var(--sa-t)); font-size: calc(var(--m) * .86); } }
.game.talking .gq-toast, .game.paused .gq-toast, .game.journal .gq-toast { visibility: hidden; }

.gj { position: absolute; inset: 0; z-index: 48; display: grid; place-items: center; padding: max(1em, var(--sa-t)) max(1em, var(--sa-r)) max(1em, var(--sa-b)) max(1em, var(--sa-l)); font-size: var(--m);
  background: radial-gradient(120% 100% at 50% 40%, rgba(4, 6, 9, .55), rgba(4, 6, 9, .88)); -webkit-backdrop-filter: blur(5px); backdrop-filter: blur(5px); pointer-events: auto; }
.game[data-q="low"] .gj { -webkit-backdrop-filter: none; backdrop-filter: none; }
.gj-panel { display: flex; flex-direction: column; width: min(40em, 100%); height: min(38em, 100%); min-height: 0; background: #0a0a0a; border: 2px solid var(--g-fg); box-shadow: .5em .5em 0 var(--g-accent); }
.gj.in .gj-panel { animation: gj-in .35s var(--ease) both; }
@keyframes gj-in { from { opacity: 0; transform: translateY(18px) rotate(-.7deg); } to { opacity: 1; transform: none; } }
.gj-head { display: flex; align-items: center; gap: .9em; padding: .7em .9em .6em 1.1em; color: var(--g-ink); background: var(--g-accent); }
.gj-head h2 { font: 400 2.2em/1 var(--g-display); text-transform: uppercase; letter-spacing: .04em; }
.gj-head p { font: 400 1.1em/1 var(--g-brush); transform: rotate(-4deg); }
.gj-x { margin-left: auto; display: inline-flex; align-items: center; justify-content: center; gap: .5em; min-width: 40px; min-height: 36px; padding: .3em .7em; }
.game .gj-x { font: 700 .72em/1 var(--g-mono); letter-spacing: .12em; text-transform: uppercase; border: 2px solid var(--g-ink); }
.game .gj-x:hover, .game .gj-x:focus-visible { background: var(--g-ink); color: var(--g-accent); outline-color: var(--g-ink); }
.gj-tabs { display: flex; flex-wrap: wrap; align-items: center; gap: .45em; padding: .75em 1.1em .65em; border-bottom: 1px solid var(--g-line); }
.gj-tabs button { padding: .6em .85em; min-height: 36px; }
.game .gj-tabs button { font: 700 .72em/1 var(--g-mono); letter-spacing: .1em; text-transform: uppercase; border: 2px solid var(--g-line); color: var(--g-ash); }
.game .gj-tabs button[aria-selected="true"] { color: var(--g-ink); background: var(--g-fg); border-color: var(--g-fg); }
.gj-sum { margin-left: auto; font: 700 .66em/1 var(--g-mono); letter-spacing: .14em; text-transform: uppercase; color: var(--g-ash); }
.gj-body { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; touch-action: pan-y; padding: .9em 1.1em 1.1em; display: flex; flex-direction: column; gap: .7em; }
.gj-body > * { flex: none; }
.gj-ch { border: 1px solid var(--g-line); border-left: .3em solid var(--g-line); }
.gj-ch.active { border-left-color: var(--g-saffron); background: rgba(255, 138, 31, .06); }
.gj-ch.done { border-left-color: var(--g-accent); }
.gj-ch-h { display: flex; align-items: center; gap: .75em; width: 100%; min-height: 3em; padding: .6em .8em; }
.gj-ch-h .no { min-width: 1.6em; font: 400 1.5em/1 var(--g-display); color: var(--g-accent); text-align: center; }
.gj-ch-h .t { flex: 1; font: 400 1.25em/1.2 var(--g-display); letter-spacing: .05em; text-transform: uppercase; overflow-wrap: anywhere; }
.gj-ch-h .st { padding: .35em .55em; font: 700 .62em/1 var(--g-mono); letter-spacing: .14em; text-transform: uppercase; color: var(--g-ash); border: 1px solid var(--g-line); }
.gj-ch.done .st { color: var(--g-ink); background: var(--g-accent); border-color: var(--g-accent); transform: rotate(-4deg); }
.gj-ch.active .st { color: var(--g-ink); background: var(--g-saffron); border-color: var(--g-saffron); }
.gj-ch.later .t, .gj-ch.later .no { color: var(--g-ash); }
.gj-steps { padding: 0 .9em .8em 3.4em; display: grid; gap: .5em; }
.gj-steps li { position: relative; font: 400 .84em/1.5 var(--g-mono); }
.gj-steps li::before { content: ""; position: absolute; left: -1.55em; top: .32em; width: .7em; height: .7em; border: 2px solid var(--g-saffron); transform: rotate(45deg); }
.gj-steps li.done { color: var(--g-ash); text-decoration: line-through; text-decoration-color: rgba(255, 214, 10, .5); }
.gj-steps li.done::before { background: var(--g-accent); border-color: var(--g-accent); }
.gj-clue { padding: .7em .9em .8em; color: var(--g-ink); background: var(--g-fg); box-shadow: .25em .25em 0 rgba(255, 214, 10, .6); }
.gj-clue h3 { font: 400 1.25em/1.2 var(--g-display); letter-spacing: .04em; text-transform: uppercase; }
.gj-clue p { margin-top: .35em; font: 400 .84em/1.6 var(--g-mono); white-space: pre-line; }
.gj-empty { margin: auto; max-width: 24em; text-align: center; font: 400 1.15em/1.5 var(--g-brush); color: var(--g-ash); }
.gj-foot { padding: .65em 1.1em; font: 400 .68em/1.4 var(--g-mono); letter-spacing: .05em; color: var(--g-ash); border-top: 1px solid var(--g-line); }
@media (max-height: 460px) { .gj-head { padding-block: .35em; } .gj-head h2 { font-size: 1.6em; } .gj-tabs { padding-block: .45em .4em; } .gj-foot { display: none; } .gj-body { padding-block: .6em; } }
@media (max-width: 520px) { .gj-head p, .gj-sum, .gj-x span { display: none; } .gj-steps { padding-left: 2.4em; } }
.game.journal .g-touch, .game.journal .g-card { visibility: hidden !important; }
`;

export function createQuestUI(ctx) {
  const root = ctx.ui.root;
  const style = document.createElement("style"); style.dataset.game = "quest-ui"; style.textContent = CSS; document.head.appendChild(style);
  const offs = [];
  const sub = (name, fn) => offs.push(ctx.events.on(name, fn));
  let alive = true, errors = 0;
  const warn = (e) => { if (++errors <= 8) console.error("[quest-ui]", e); };
  const focusEl = (n) => { if (!n) return; try { n.focus({ preventScroll: true }); n.scrollIntoView({ block: "nearest" }); } catch (e) {} };
  const focusRoot = () => { try { root.focus({ preventScroll: true }); } catch (e) {} };

  // ------------------------------------------------------------ objective tracker
  const tracker = h("button", "gq-obj g-hit none");
  tracker.type = "button"; tracker.hidden = true; tracker.title = "open the journal";
  tracker.innerHTML =
    `<span class="gq-top"><span class="g-lbl">journal</span><i class="gq-new" hidden aria-hidden="true"></i><kbd data-for="keyboard">J</kbd></span>` +
    `<span class="gq-title"></span><span class="gq-text"></span>` +
    `<span class="gq-way" hidden><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 3 32 34 20 27 8 34z"/></svg><b><span data-d>0</span><small></small></b></span>`;
  (root.querySelector(".g-tl") || root).appendChild(tracker);
  const lbl = tracker.querySelector(".g-lbl"), titleEl = tracker.querySelector(".gq-title"), textEl = tracker.querySelector(".gq-text"), newDot = tracker.querySelector(".gq-new"),
    way = tracker.querySelector(".gq-way"), arrow = way.querySelector("svg"), distEl = way.querySelector("[data-d]"), unit = way.querySelector("small");
  let objKey = null, lastDist = -1, arrowA = 0, hasStory = false, storyPoll = 1;
  tracker.addEventListener("click", (e) => { e.stopPropagation(); openJournal(); });

  function renderObjective(o) {
    const key = o ? o.title + "|" + o.text : "";
    if (key === objKey) return;
    const first = objKey === null; objKey = key;
    tracker.classList.toggle("none", !o);
    lbl.textContent = o ? "objective" : "journal";
    titleEl.textContent = o ? o.title || "" : ""; textEl.textContent = o ? o.text || "" : "";
    tracker.setAttribute("aria-label", o ? `objective: ${o.title || ""}. ${o.text || ""}. open the journal` : "open the journal");
    lastDist = -1;
    if (o) { tracker.classList.remove("gq-pulse"); void tracker.offsetWidth; tracker.classList.add("gq-pulse"); if (!first && ctx.ui.announce) ctx.ui.announce(`Objective: ${o.title || ""}. ${o.text || ""}`); }
    else way.hidden = true;
  }
  const camYaw = () => {
    const q = ctx.camera && ctx.camera.quaternion; if (!q) return 0;
    return Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y));
  };
  function updateWay(o, dt) {
    const p = ctx.focus && ctx.focus.position;
    const ok = !!(p && o && Number.isFinite(o.x) && Number.isFinite(o.z));
    if (way.hidden === ok) way.hidden = !ok;
    if (!ok) return;
    const dx = o.x - p.x, dz = o.z - p.z, d = Math.hypot(dx, dz), near = d < 4;
    arrowA += wrap(camYaw() - Math.atan2(-dx, -dz) - arrowA) * (1 - Math.exp(-14 * dt));
    arrow.style.transform = `rotate(${(arrowA * DEG).toFixed(1)}deg)`;
    const dm = near ? 0 : Math.round(d);
    if (dm !== lastDist) { lastDist = dm; distEl.textContent = near ? "here" : dm; unit.textContent = near ? "" : "m"; way.classList.toggle("near", d < 12); arrow.style.display = near ? "none" : ""; }
  }

  // ------------------------------------------------------------ mission toasts (held back while talking, paused or reading)
  const queue = [];
  let toast = null, toastLeft = 0, leaving = 0;
  function addToast(d) {
    if (!d || !(d.title || d.text)) return;
    const last = queue[queue.length - 1];
    if (last && last.title === d.title && last.text === d.text) return;
    queue.push({ title: String(d.title || ""), text: String(d.text || "") });
    if (queue.length > 4) queue.shift();
  }
  function clearToasts() { queue.length = 0; if (toast) toast.remove(); toast = null; leaving = 0; }
  function tickToasts(dt) {
    if (ctx.paused || open || (ctx.dialogue && ctx.dialogue.active) || (ctx.ui.phase && ctx.ui.phase !== "play")) return;
    if (toast) {
      if (leaving > 0) { if ((leaving -= dt) <= 0) { toast.remove(); toast = null; leaving = 0; } return; }
      if ((toastLeft -= dt) <= 0) { toast.classList.remove("in"); toast.classList.add("out"); leaving = 0.4; }
      return;
    }
    const d = queue.shift(); if (!d) return;
    toast = h("div", "gq-toast");
    const b = h("b"); b.textContent = d.title; const p = h("p"); p.textContent = d.text; p.hidden = !d.text;
    toast.append(h("i"), b, p); root.appendChild(toast); toast.classList.add("in");
    toastLeft = Math.min(7, 3.2 + (d.title.length + d.text.length) * 0.03); leaving = 0;
    if (ctx.ui.announce) ctx.ui.announce(`${d.title}. ${d.text}`);
  }

  // ------------------------------------------------------------ journal
  const jr = h("div", "gj g-hit");
  jr.hidden = true;
  jr.innerHTML =
    `<div class="gj-panel" role="dialog" aria-modal="true" aria-labelledby="gj-h">` +
    `<header class="gj-head"><h2 id="gj-h">journal</h2><p>rain world</p><button type="button" class="gj-x" data-close aria-label="close the journal"><span>close</span><kbd data-for="keyboard">J</kbd><kbd data-for="gamepad" class="pad b">B</kbd><i data-for="touch" aria-hidden="true">&#10005;</i></button></header>` +
    `<div class="gj-tabs" role="tablist"><button type="button" role="tab" id="gj-t-story" data-tab="story" aria-controls="gj-body">story</button><button type="button" role="tab" id="gj-t-clues" data-tab="clues" aria-controls="gj-body">clues <span data-n></span></button><span class="gj-sum" data-sum></span></div>` +
    `<div class="gj-body" id="gj-body" role="tabpanel"></div>` +
    `<p class="gj-foot"><span data-for="keyboard">up / down to move, left / right to switch pages, J or Esc to close</span><span data-for="gamepad">d-pad to move and switch pages, A to open a chapter, B to close</span><span data-for="touch">tap a chapter to open or fold it</span></p></div>`;
  const sr = h("div", "g-sr"); sr.setAttribute("role", "status"); sr.setAttribute("aria-live", "polite");
  root.append(jr, sr);
  const body = jr.querySelector(".gj-body"), sum = jr.querySelector("[data-sum]"), clueN = jr.querySelector("[data-n]"), tabs = [...jr.querySelectorAll("[data-tab]")];
  let open = false, tab = "story", dirty = false, srT = 0, closedAt = -1e9;
  const folded = new Map();                        // chapter title -> the player's open/closed choice
  const inerted = [];
  const announceJ = (t) => { sr.textContent = ""; clearTimeout(srT); srT = setTimeout(() => { sr.textContent = t; }, 70); };

  function data() {
    let d = null;
    try { d = ctx.story && ctx.story.journal && ctx.story.journal(); } catch (e) { warn(e); }
    return { chapters: (d && d.chapters) || [], clues: (d && d.clues) || [] };
  }
  function render() {
    dirty = false;
    const d = data(), keep = document.activeElement && body.contains(document.activeElement) ? document.activeElement.dataset.k : null, top = body.scrollTop;
    const done = d.chapters.filter((c) => c.done).length;
    sum.textContent = d.chapters.length ? `${done} of ${d.chapters.length} chapter${d.chapters.length === 1 ? "" : "s"} done` : "";
    clueN.textContent = d.clues.length ? `(${d.clues.length})` : "";
    for (const t of tabs) { const on = t.dataset.tab === tab; t.setAttribute("aria-selected", String(on)); t.tabIndex = on ? 0 : -1; }
    body.setAttribute("aria-labelledby", "gj-t-" + tab);
    body.textContent = "";
    const empty = (t) => { const p = h("p", "gj-empty"); p.textContent = t; body.appendChild(p); };
    if (tab === "story") {
      if (!d.chapters.length) empty("nothing written yet. walk up to someone and say hello.");
      d.chapters.forEach((c, i) => {
        const steps = c.steps || [], begun = c.done || c.active || steps.some((s) => s.done);
        const exp = begun && steps.length > 0 && (folded.has(c.title) ? folded.get(c.title) : !!c.active);
        const sec = h("section", "gj-ch" + (c.done ? " done" : c.active ? " active" : begun ? "" : " later"));
        const head = h("button", "gj-ch-h"); head.type = "button"; head.dataset.k = "ch" + i; head.dataset.ch = c.title || "";
        head.setAttribute("aria-expanded", String(!!exp));
        const no = h("span", "no"); no.textContent = ROMAN[i] || i + 1;
        const t = h("span", "t"); t.textContent = c.title || "chapter " + (i + 1);
        const st = h("span", "st"); st.textContent = c.done ? "done" : c.active ? "now" : begun ? "open" : "not yet";
        head.append(no, t, st); sec.appendChild(head);
        if (exp) {
          const ul = h("ul", "gj-steps");
          for (const s of steps) {
            const li = h("li", s.done ? "done" : ""); li.textContent = s.text || "";
            const flag = h("span", "g-sr"); flag.textContent = s.done ? " (done)" : " (to do)"; li.appendChild(flag);
            ul.appendChild(li);
          }
          sec.appendChild(ul);
        }
        body.appendChild(sec);
      });
    } else {
      if (!d.clues.length) empty("no clues yet. ask around, and read what the stones say.");
      d.clues.forEach((c, i) => {
        const a = h("article", "gj-clue"); a.tabIndex = 0; a.dataset.k = "cl" + i;
        const t = h("h3"); t.textContent = c.title || "clue"; const p = h("p"); p.textContent = c.text || "";
        a.append(t, p); body.appendChild(a);
      });
    }
    body.scrollTop = top;
    if (keep) focusEl(body.querySelector(`[data-k="${keep}"]`) || tabs.find((x) => x.dataset.tab === tab));
  }
  function setTab(id, focus) {
    if (tab !== id) { tab = id; body.scrollTop = 0; }
    render();
    if (focus) focusEl(tabs.find((x) => x.dataset.tab === tab));
  }

  function openJournal() {
    if (open || !alive || ctx.paused || (ctx.ui.phase && ctx.ui.phase !== "play") || (ctx.dialogue && ctx.dialogue.active) || !ctx.story) return;
    open = true; newDot.hidden = true;
    jr.hidden = false; jr.classList.remove("in"); void jr.offsetWidth; jr.classList.add("in");
    root.classList.add("journal");
    render();
    for (const n of root.children) if (n !== jr && n !== sr && !n.inert && !n.classList.contains("g-sr") && !n.classList.contains("g-menu-wrap")) { n.inert = true; inerted.push(n); }
    if (ctx.player && ctx.player.lock) { try { ctx.player.lock("journal"); } catch (e) { warn(e); } }
    body.scrollTop = 0;
    focusEl(tabs.find((x) => x.dataset.tab === tab));
    const d = data(), now = d.chapters.find((c) => c.active);
    announceJ(`Journal open. ${now ? "Current chapter: " + now.title + ". " : ""}${d.clues.length} clue${d.clues.length === 1 ? "" : "s"}.`);
  }
  function closeJournal() {
    if (!open) return;
    open = false; closedAt = performance.now();
    for (const n of inerted.splice(0)) n.inert = false;
    jr.hidden = true; root.classList.remove("journal");
    if (ctx.player && ctx.player.unlock) { try { ctx.player.unlock("journal"); } catch (e) { warn(e); } }
    focusRoot();
    announceJ("Journal closed.");
  }

  jr.addEventListener("click", (e) => {
    e.stopPropagation();
    if (e.target === jr || e.target.closest("[data-close]")) return closeJournal();
    const t = e.target.closest("[data-tab]"); if (t) return setTab(t.dataset.tab, false);
    const c = e.target.closest("[data-ch]");
    if (c) { folded.set(c.dataset.ch, c.getAttribute("aria-expanded") !== "true"); render(); }
  });
  for (const type of ["wheel", "touchmove"]) body.addEventListener(type, (e) => e.stopPropagation(), { passive: true });   // input.js cancels both on the root

  sub("input:journal", () => { if (open) closeJournal(); else if (performance.now() - closedAt > 80) openJournal(); });
  sub("input:back", () => closeJournal());
  sub("input:nav", (dir) => {
    if (!open || ctx.paused) return;
    if (dir === "left" || dir === "right") return setTab(tab === "story" ? "clues" : "story", true);
    const items = [tabs.find((x) => x.dataset.tab === tab), ...body.querySelectorAll("[data-k]"), jr.querySelector("[data-close]")];
    const i = items.indexOf(document.activeElement), step = dir === "up" ? -1 : 1;
    // a long entry scrolls before the selection moves on
    if (i > 0 && i < items.length - 1) {
      const a = items[i].getBoundingClientRect(), b = body.getBoundingClientRect();
      if ((step > 0 && a.bottom > b.bottom + 4) || (step < 0 && a.top < b.top - 4)) { body.scrollBy(0, step * b.height * 0.6); return; }
    }
    focusEl(items[i < 0 ? 0 : (i + step + items.length) % items.length]);
  });
  sub("input:select", () => { if (open && jr.contains(document.activeElement)) document.activeElement.click(); });
  sub("dialogue:open", () => closeJournal());
  sub("game:pause", (d) => { if (d && d.paused) closeJournal(); });
  sub("story:toast", addToast);
  sub("story:objective", () => { dirty = true; });
  const news = () => { dirty = true; if (!open) newDot.hidden = false; };
  sub("story:mission", news);
  sub("story:clue", news);
  sub("story:item", () => { dirty = true; });
  sub("progress:reset", () => { clearToasts(); folded.clear(); newDot.hidden = true; dirty = true; });

  return {
    get open() { return open; },
    openJournal, closeJournal,
    update(dt) {
      if (!alive) return;
      const s = ctx.story;
      if ((storyPoll += dt) > 0.6) {                // nothing to show until the story has at least an objective, a chapter or a clue
        storyPoll = 0;
        const d = hasStory ? null : data();
        hasStory = hasStory || !!(s && (s.objective || d.chapters.length || d.clues.length));
        tracker.hidden = !hasStory;
      }
      const o = (s && s.objective) || null;
      if (o && !hasStory) { hasStory = true; tracker.hidden = false; }
      renderObjective(o);
      updateWay(o, dt);
      tickToasts(Math.min(dt, 0.1));
      if (open && dirty) render();
    },
    dispose() {
      if (!alive) return;
      closeJournal(); alive = false;
      clearTimeout(srT); clearToasts();
      for (const f of offs.splice(0)) f();
      for (const n of inerted.splice(0)) n.inert = false;
      tracker.remove(); jr.remove(); sr.remove(); style.remove();
    },
  };
}

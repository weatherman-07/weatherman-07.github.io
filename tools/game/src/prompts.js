// Interaction prompts (owner: agent "dialogue"). Registry of things the player can use; see CONTRACT.md round 7.
// Draws the "[Q] <label>" plate (which is also the touch / click button) for the best entry in range of ctx.focus.
import { h } from "./ui-kit.js";

const CSS = `
.gp { position: absolute; z-index: 31; left: 50%; bottom: max(14%, calc(var(--sa-b) + 6.4em)); transform: translateX(-50%); display: flex; align-items: center; gap: .75em;
  width: max-content; max-width: min(26em, calc(100% - 2em)); min-height: 44px; padding: .5em 1.1em .5em .55em; font-size: var(--u); background: rgba(10, 10, 10, .9);
  border: 2px solid var(--g-accent); box-shadow: .32em .32em 0 rgba(255, 214, 10, .35); transition: box-shadow .12s, background .12s; }
.game .gp { color: var(--g-fg); cursor: pointer; }
.gp.in { animation: gp-in .28s var(--ease) both; }
.gp:hover, .gp:focus-visible { background: #17150a; box-shadow: .18em .18em 0 var(--g-accent); }
.gp-key { display: grid; place-items: center; flex: none; }
.gp-key kbd { grid-area: 1 / 1; }
.game .gp-key kbd { font-size: 1.15em; }
.gp-key .gp-tap { display: grid; place-items: center; width: 2.4em; height: 2.4em; border-radius: 50%; color: var(--g-ink); background: var(--g-accent); }
.gp-tap svg { width: 62%; height: 62%; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
.gp-label { font: 700 .82em/1.3 var(--g-mono); letter-spacing: .08em; text-transform: uppercase; text-align: left; overflow-wrap: anywhere; }
@keyframes gp-in { from { opacity: 0; transform: translateX(-50%) translateY(10px); } to { opacity: 1; transform: translateX(-50%); } }
.game[data-dev="touch"] .gp { bottom: max(1em, calc(var(--sa-b) + .8em)); max-width: max(12em, calc(100vw - 27em)); min-height: 52px; }
.game[data-dev="touch"][data-layout="portrait"] .gp { bottom: calc(max(26px, calc(var(--sa-b) + 18px)) + 210px); max-width: calc(100% - 2em); }
.game.talking .gp, .game.journal .gp, .game.paused .gp { visibility: hidden; }
`;
const TALK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H11l-5 4v-4H4z"/><path d="M8 10.5h.1M12 10.5h.1M16 10.5h.1"/></svg>';

export function createPrompts(ctx) {
  const root = ctx.ui.root;
  const style = document.createElement("style"); style.dataset.game = "prompts"; style.textContent = CSS; document.head.appendChild(style);
  const el = h("button", "gp g-hit");
  el.type = "button"; el.hidden = true;
  el.innerHTML = `<span class="gp-key" aria-hidden="true"><kbd data-for="keyboard">Q</kbd><kbd data-for="gamepad" class="pad x">X</kbd><span class="gp-tap" data-for="touch">${TALK}</span></span><span class="gp-label"></span>`;
  root.appendChild(el);
  const labelEl = el.querySelector(".gp-label");

  const entries = new Set();
  let current = null, text = "", cooldown = 0, alive = true, announced = null, announcedAt = -1e9, errors = 0;
  const offs = [];
  const warn = (e) => { if (++errors <= 5) console.error("[prompts]", e); };

  const blocked = () => !ctx.focus || (ctx.ui.phase && ctx.ui.phase !== "play") || ctx.paused || !!(ctx.dialogue && ctx.dialogue.active) || !!(ctx.questUI && ctx.questUI.open);

  function best() {
    const f = ctx.focus, p = f && f.position; if (!p) return null;
    const mode = (ctx.player && ctx.player.state && ctx.player.state.mode) || f.mode || "drive";
    let top = null, topPri = -Infinity, topD = Infinity;
    for (const e of entries) {
      if (!e.modes.includes(mode)) continue;
      try {
        const q = typeof e.position === "function" ? e.position() : e.position; if (!q) continue;
        const d = Math.hypot(q.x - p.x, q.z - p.z);
        if (d > e.radius || (Number.isFinite(q.y) && Math.abs(q.y - p.y) > e.radius + 2.5)) continue;
        if (e.priority < topPri || (e.priority === topPri && d >= topD)) continue;
        if (e.when && !e.when()) continue;
        top = e; topPri = e.priority; topD = d;
      } catch (err) { warn(err); }
    }
    return top;
  }

  function render(next) {
    let label = "";
    if (next) { try { label = String((typeof next.label === "function" ? next.label() : next.label) || "use"); } catch (e) { warn(e); label = "use"; } }
    const changed = next !== current;
    current = next;
    if (!next) {
      if (!el.hidden) { const had = document.activeElement === el; el.hidden = true; el.classList.remove("in"); if (had) focusRoot(); }
      text = ""; return;
    }
    if (label !== text) { text = label; labelEl.textContent = label; el.setAttribute("aria-label", `${label}. press Q`); }
    if (el.hidden || changed) { el.hidden = false; el.classList.remove("in"); void el.offsetWidth; el.classList.add("in"); }
    const now = performance.now();
    if (changed && ctx.ui.announce && (announced !== next || now - announcedAt > 8000) && now - announcedAt > 1500) {
      announced = next; announcedAt = now;
      const dev = ctx.ui.device;
      ctx.ui.announce(`${dev === "touch" ? "Tap" : dev === "gamepad" ? "Press X" : "Press Q"} to ${label}`);
    }
  }
  const focusRoot = () => { try { root.focus({ preventScroll: true }); } catch (e) {} };

  function use() {
    if (!alive || blocked() || performance.now() < cooldown) return false;
    const e = best(); render(e);
    if (!e || !e.onUse) return false;
    cooldown = performance.now() + 250;
    try { e.onUse(); } catch (err) { warn(err); }
    return true;
  }

  el.addEventListener("click", (ev) => { ev.stopPropagation(); focusRoot(); use(); });      // focus back: Space must jump, not press the button again
  offs.push(ctx.events.on("input:interact", () => { use(); }));
  offs.push(ctx.events.on("dialogue:close", () => { cooldown = performance.now() + 300; }));   // the press that ends a talk must not restart it
  offs.push(ctx.events.on("dialogue:open", () => render(null)));

  return {
    get current() { return current; },
    add(def) {
      if (!def || !def.position) return { remove() {} };
      const e = { ...def, radius: def.radius > 0 ? def.radius : 2.6, priority: def.priority || 0, modes: def.modes || ["foot"] };
      entries.add(e);
      return { remove() { entries.delete(e); if (current === e) render(null); } };
    },
    use,
    update() { if (alive) render(blocked() ? null : best()); },
    dispose() {
      if (!alive) return; alive = false;
      for (const f of offs.splice(0)) f();
      entries.clear(); current = null; el.remove(); style.remove();
    },
  };
}

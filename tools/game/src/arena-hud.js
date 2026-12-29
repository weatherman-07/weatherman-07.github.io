// The ringside HUD: health bars, the round counter, big calls, speech bubbles pinned to heads, cinematic letterbox, a white flash, and the
// buttons (leave, sound, menu). One DOM overlay serves both stages: it just draws the state of whichever stage the player is watching
// (the "owner"). The stage keeps all the state in `stage.hud` and never touches the DOM.
//   createHud(ctx, host, { onLeave }) -> { el, setOwner(stage | null), render(dt, w, h), dispose() }
// While the HUD is up the game root gets the class "arena-on", which hides every other piece of the game's own HUD (speedometer, clock plate,
// map, banners...) so the new HUD elements can come and go in ui*.js without this file knowing about them.
import * as THREE from "three";

const CSS = `
.game.arena-on > :not(.g-canvas):not(.arena):not(.g-sr){visibility:hidden!important}
.arena{position:absolute;inset:0;pointer-events:none;z-index:6;overflow:hidden;color:var(--g-fg,#efe9d6);font-family:var(--g-mono,"JetBrains Mono",ui-monospace,monospace)}
.arena [hidden]{display:none!important}
.ar-bars{position:absolute;left:0;right:0;top:0;display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);gap:clamp(8px,2vw,22px);align-items:start;padding:max(12px,var(--sa-t,0px)) max(14px,var(--sa-r,0px)) 0 max(14px,var(--sa-l,0px))}
.ar-f b{display:block;font:400 clamp(15px,2.7vmin,26px)/1.1 var(--g-display,Anton,Impact,sans-serif);letter-spacing:.06em;text-shadow:.08em .08em 0 #000;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ar-f span{display:block;height:clamp(11px,2vmin,18px);background:rgba(10,10,10,.84);border:2px solid rgba(239,233,214,.78);box-shadow:3px 3px 0 #000;transform:skewX(-14deg);overflow:hidden}
.ar-f i{display:block;height:100%;width:100%;transition:width .35s;box-shadow:inset 0 -3px 0 rgba(0,0,0,.28)}
.ar-m i{background:#ff8418}.ar-r i{background:#3d86f5;margin-left:auto}.ar-r{text-align:right}.ar-r span{transform:skewX(14deg)}
.arena.mathura .ar-m i{background:#ffc400}.arena.mathura .ar-r i{background:#d2321f}
.ar-mid{display:grid;justify-items:center;gap:5px;min-width:0}
.ar-title{font:700 clamp(9px,1.5vmin,12px)/1 var(--g-mono,monospace);letter-spacing:.24em;text-transform:uppercase;color:var(--g-fg,#efe9d6);opacity:.85;text-shadow:0 1px 6px #000;white-space:nowrap}
.ar-round{background:var(--g-accent,#ffd60a);color:var(--g-ink,#0a0a0a);font:400 clamp(14px,2.4vmin,22px)/1 var(--g-display,Anton,Impact,sans-serif);letter-spacing:.04em;padding:.5em .75em .45em;box-shadow:.2em .2em 0 #000;white-space:nowrap;text-align:center}
.ar-call{position:absolute;left:0;right:0;top:19%;text-align:center;font:400 clamp(30px,7.4vw,74px)/1 var(--g-brush,"Permanent Marker",Impact,sans-serif);color:var(--g-accent,#ffd60a);-webkit-text-stroke:.07em #000;paint-order:stroke fill;text-shadow:.07em .07em 0 #000;padding:0 10px}
.ar-call.small{top:max(74px,11%);font-size:clamp(18px,3.6vw,34px);-webkit-text-stroke:.05em #000}
.ar-call.pop{animation:ar-pop .35s cubic-bezier(.2,1.8,.4,1)}
.ar-call.divine{color:#fff;-webkit-text-stroke:2px #b98000;text-shadow:0 0 18px #ffd060,0 0 42px #ff9a1a}
@keyframes ar-pop{from{transform:scale(2.2) rotate(-6deg);opacity:0}to{transform:scale(1) rotate(0);opacity:1}}
.ar-bub{position:absolute;transform:translate(-50%,-100%);background:#fff7df;color:#141414;border:3px solid #141414;border-radius:14px;padding:6px 10px;font:400 clamp(13px,2.1vmin,17px)/1.25 var(--g-brush,"Permanent Marker",cursive);max-width:min(230px,56vw);width:max-content;text-align:center;box-shadow:4px 4px 0 rgba(0,0,0,.45)}
.ar-bub::after{content:"";position:absolute;left:50%;bottom:-11px;margin-left:-8px;border:8px solid transparent;border-bottom:0;border-top-color:#141414}
.ar-flash{position:absolute;inset:0;background:#fff;opacity:0}
.ar-letter{position:absolute;left:0;right:0;height:0;background:#000;transition:height .5s}
.ar-letter.top{top:0}.ar-letter.bottom{bottom:0}
.arena.cine .ar-letter{height:7%}
.arena.cine .ar-bars{display:none}
.arena.cine .ar-call{top:8.5%;font-size:clamp(22px,4.2vw,44px)}
.arena.cine .ar-call.small{top:8.5%;font-size:clamp(16px,3vw,28px)}
.ar-acts{position:absolute;left:0;right:0;bottom:0;display:flex;justify-content:space-between;align-items:flex-end;gap:10px;padding:0 max(14px,var(--sa-r,0px)) max(14px,var(--sa-b,0px)) max(14px,var(--sa-l,0px))}
.ar-acts button{pointer-events:auto;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:.7em;font:700 clamp(11px,1.7vmin,13px)/1 var(--g-mono,monospace);letter-spacing:.1em;text-transform:uppercase;color:var(--g-fg,#efe9d6);background:#0a0a0a;border:2px solid var(--g-accent,#ffd60a);padding:.95em 1.1em;box-shadow:.32em .32em 0 var(--g-accent,#ffd60a);transition:transform .12s,box-shadow .12s,background .12s,color .12s}
.ar-acts button:hover,.ar-acts button:focus-visible{transform:translate(.16em,.16em);box-shadow:.16em .16em 0 var(--g-accent,#ffd60a);color:var(--g-accent,#ffd60a)}
.ar-acts button:active{transform:translate(.32em,.32em);box-shadow:0 0 0 var(--g-accent,#ffd60a)}
.ar-acts .ar-ico{padding:.7em;width:44px;height:44px;background:rgba(10,10,10,.78);border:1px solid rgba(239,233,214,.3);box-shadow:none}
.ar-acts .ar-ico:hover,.ar-acts .ar-ico:focus-visible{transform:none;box-shadow:none;border-color:var(--g-accent,#ffd60a)}
.ar-ico svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.ar-ico .off{display:none}.ar-ico.muted .on{display:none}.ar-ico.muted .off{display:inline}
.ar-left{display:flex;gap:8px;align-items:flex-end;min-width:0}
.ar-acts .ar-vishnu{padding:.8em .95em;border-color:#5a9cf0;box-shadow:.3em .3em 0 #5a9cf0;gap:.55em}
.ar-acts .ar-vishnu:hover,.ar-acts .ar-vishnu:focus-visible{box-shadow:.15em .15em 0 #5a9cf0;color:#9cc4ff}
.ar-acts .ar-vishnu:active{box-shadow:0 0 0 #5a9cf0}
.ar-acts .ar-vishnu.on{background:#5a9cf0;color:var(--g-ink,#0a0a0a)}
.ar-vishnu{white-space:nowrap}.ar-vishnu i{font-style:normal}
.ar-vishnu svg{width:1.5em;height:1.5em;flex:none;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.ar-vishnu kbd{background:#5a9cf0;color:#0a0a0a}.ar-vishnu.on kbd{background:#0a0a0a;color:#9cc4ff}
.ar-note{position:absolute;left:50%;bottom:calc(max(14px,var(--sa-b,0px)) + clamp(56px,9vmin,72px));transform:translateX(-50%);max-width:min(92vw,520px);padding:.7em 1.1em;font:700 clamp(11px,1.8vmin,14px)/1.3 var(--g-mono,monospace);letter-spacing:.08em;text-transform:uppercase;text-align:center;color:var(--g-ink,#0a0a0a);background:var(--g-accent,#ffd60a);box-shadow:.3em .3em 0 #000;animation:ar-note .3s cubic-bezier(.2,1.6,.4,1)}
@keyframes ar-note{from{transform:translateX(-50%) translateY(14px) scale(.9);opacity:0}to{transform:translateX(-50%);opacity:1}}
.game.calm .ar-note{animation:none}
.arena kbd{display:inline-block;font:700 .9em/1 var(--g-mono,monospace);min-width:1.9em;padding:.4em .55em .34em;text-align:center;text-transform:none;letter-spacing:0;color:var(--g-ink,#0a0a0a);background:var(--g-fg,#efe9d6);border-radius:2px;box-shadow:0 .17em 0 rgba(0,0,0,.55)}
@media (max-width:560px){.ar-vishnu i{display:none}.ar-title{display:none}.ar-f b{font-size:14px}.ar-acts button{padding:.85em .9em}}
@media (max-height:420px){.ar-title{display:none}.ar-acts .ar-ico{width:38px;height:38px}}
.game.calm .ar-call.pop{animation:none}
`;

const ICON = {
  sound: '<svg class="on" viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9zM16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"/></svg><svg class="off" viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9zM17 9.5l5 5M22 9.5l-5 5"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>',
  lotus: '<svg viewBox="0 0 24 24"><path d="M12 4c2.2 2.4 3 5 2.4 8-.6 2-1.4 3-2.4 4-1-1-1.8-2-2.4-4C9 9 9.8 6.4 12 4zM4 9c3 .2 5.6 1.8 7 4.4M20 9c-3 .2-5.6 1.8-7 4.4M3 14c3 0 6 1.4 9 4.4 3-3 6-4.4 9-4.4M12 20.2v1"/></svg>',
};

export function createHud(ctx, host, { onLeave, onForce } = {}) {
  const style = document.createElement("style"); style.textContent = CSS; document.head.appendChild(style);
  const el = document.createElement("div"); el.className = "arena";
  el.innerHTML =
    '<div class="ar-match" hidden>' +
    '<div class="ar-bars"><div class="ar-f ar-m"><b>LEFT</b><span><i></i></span></div><div class="ar-mid"><div class="ar-title"></div><div class="ar-round">ROUND 1</div></div><div class="ar-f ar-r"><b>RIGHT</b><span><i></i></span></div></div>' +
    '<div class="ar-letter top"></div><div class="ar-letter bottom"></div><div class="ar-bubbles"></div><div class="ar-call" role="status"></div><div class="ar-flash"></div><div class="ar-note" role="status" hidden></div>' +
    '<div class="ar-acts"><div class="ar-left"><button type="button" class="ar-ico ar-mute" aria-label="sound">' + ICON.sound + '</button><button type="button" class="ar-ico ar-menu" aria-label="pause menu">' + ICON.pause + '</button>' +
    '<button type="button" class="ar-vishnu" hidden aria-pressed="false" aria-label="Make Vishnu win this bout" title="Modi loses, Vishnu comes (V)">' + ICON.lotus + '<span>Vishnu<i> ending</i></span><kbd data-for="keyboard">V</kbd></button></div>' +
    '<button type="button" class="ar-leave" title="Leave ringside (or just walk or drive away)"><span>Leave</span><kbd data-for="keyboard">X</kbd></button></div>' +
    '</div>';
  host.appendChild(el);
  const $ = (s) => el.querySelector(s);
  const matchEl = $(".ar-match"), bubbleBox = $(".ar-bubbles"), callEl = $(".ar-call"), flashEl = $(".ar-flash"), roundEl = $(".ar-round"), titleEl = $(".ar-title");
  const barM = $(".ar-m i"), barR = $(".ar-r i"), nameM = $(".ar-m b"), nameR = $(".ar-r b"), muteBtn = $(".ar-mute"), vBtn = $(".ar-vishnu"), noteEl = $(".ar-note");
  const els = [];                                                  // [{ rec, el }]: speech bubbles on screen
  let lastNote = -1, lastV = null;
  let owner = null, lastSeq = -1, lastL = -1, lastR = -1, lastRound = "", lastNames = "", lastCine = null, lastFlash = -1, lastMuted = null, lastMath = null;

  $(".ar-leave").addEventListener("click", () => onLeave && onLeave());
  muteBtn.addEventListener("click", () => { if (ctx.audio && ctx.audio.setMuted) ctx.audio.setMuted(!ctx.audio.muted); });
  $(".ar-menu").addEventListener("click", () => ctx.events.emit("input:pause", { key: "esc" }));
  vBtn.addEventListener("click", () => onForce && onForce());

  const proj = new THREE.Vector3();
  function clearBubbles() { for (const b of els.splice(0)) b.el.remove(); }

  return {
    el,
    /** which stage the HUD shows (null: nothing); the caller also toggles host.classList "arena-on" */
    setOwner(stage) {
      if (owner === stage) return;
      owner = stage; clearBubbles(); lastSeq = lastL = lastR = -1; lastRound = lastNames = ""; lastCine = lastMath = null; lastFlash = -1;
      matchEl.hidden = !stage; callEl.textContent = ""; flashEl.style.opacity = 0; noteEl.hidden = true; lastNote = -1; lastV = null;
      vBtn.hidden = !(stage && stage.canForce);
      if (stage) { titleEl.textContent = stage.title; el.classList.toggle("mathura", stage.id === "mathura"); }
    },
    get owner() { return owner; },
    render(dt, W, H) {
      const s = owner; if (!s) return;
      const h = s.hud;
      const names = h.nameL + "|" + h.nameR; if (names !== lastNames) { lastNames = names; nameM.textContent = h.nameL; nameR.textContent = h.nameR; }
      if (h.hpL !== lastL) { lastL = h.hpL; barM.style.width = Math.max(0, h.hpL) + "%"; }
      if (h.hpR !== lastR) { lastR = h.hpR; barR.style.width = Math.max(0, h.hpR) + "%"; }
      if (h.roundLabel !== lastRound) { lastRound = h.roundLabel; roundEl.textContent = h.roundLabel; }
      if (h.cine !== lastCine) { lastCine = h.cine; el.classList.toggle("cine", h.cine); }
      if (h.callSeq !== lastSeq) {                                  // a new call: restart the pop animation
        lastSeq = h.callSeq; callEl.className = "ar-call" + (h.callRank === 0 ? " small" : h.callRank === 2 ? " divine" : "");
        callEl.textContent = h.callText; void callEl.offsetWidth; callEl.classList.add("pop");
      }
      if (h.callT <= 0 && callEl.textContent) callEl.textContent = "";
      const fa = h.flashA < 0.01 ? 0 : +h.flashA.toFixed(3); if (fa !== lastFlash) { lastFlash = fa; flashEl.style.opacity = fa; }
      if (h.noteSeq !== lastNote) { lastNote = h.noteSeq; noteEl.textContent = h.noteText; noteEl.style.animation = "none"; void noteEl.offsetWidth; noteEl.style.animation = ""; }
      noteEl.hidden = !(h.noteT > 0);
      if (h.vishnuOn !== lastV) { lastV = h.vishnuOn; vBtn.classList.toggle("on", !!h.vishnuOn); vBtn.setAttribute("aria-pressed", String(!!h.vishnuOn)); }
      const mu = !!(ctx.audio && ctx.audio.muted); if (mu !== lastMuted) { lastMuted = mu; muteBtn.classList.toggle("muted", mu); muteBtn.setAttribute("aria-pressed", String(mu)); }
      // bubbles: drop the finished ones, add the new, pin all to their heads
      for (let i = els.length - 1; i >= 0; i--) if (els[i].rec.t <= 0 || els[i].rec.dead) { els[i].el.remove(); els.splice(i, 1); }
      for (const rec of h.bubbles) {
        if (rec.t <= 0 || rec.dead || els.some((e) => e.rec === rec)) continue;
        const b = document.createElement("div"); b.className = "ar-bub"; b.textContent = rec.text; bubbleBox.appendChild(b); els.push({ rec, el: b });
      }
      for (const b of els) {
        s.headScreen(b.rec.a, b.rec.a.scale > 3.4 ? 0.85 : 0.6, proj);
        const half = b.el.offsetWidth / 2 + 8, vis = proj.z < 1;
        b.el.style.display = vis ? "" : "none";
        b.el.style.left = Math.max(half, Math.min(W - half, ((proj.x + 1) / 2) * W)) + "px";
        b.el.style.top = Math.max(b.el.offsetHeight + 62, Math.min(H - 80, ((1 - proj.y) / 2) * H)) + "px";
      }
    },
    dispose() { clearBubbles(); el.remove(); style.remove(); },
  };
}

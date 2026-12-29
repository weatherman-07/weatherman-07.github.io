// Discovery card (zone:enter) and the "the storm has passed" finale.
import { h, esc, pad, clock, ICON } from "./ui-kit.js";

const SHOW_FIRST = 10, SHOW_AGAIN = 6;        // seconds on screen

// "TOOLBARS: React hydration as an exploit primitive (Hack.lu CTF 2025)" -> ["TOOLBARS", "React hydration ..."]
// the link target comes from posts.json: only http(s) or same-site relative URLs are ever used
function safeUrl(u) {
  try { const x = new URL(String(u || ""), location.href); return x.protocol === "http:" || x.protocol === "https:" ? x.href : "#"; } catch (e) { return "#"; }
}
function splitTitle(t) {
  t = String(t || "").trim();
  const i = t.indexOf(":");
  return i > 0 && i <= 46 ? [t.slice(0, i), t.slice(i + 1).trim()] : [t, ""];
}

export function createCards(ctx, host) {
  const { root, later } = host;

  // ------------------------------------------------------------ discovery card
  const card = h("aside", "g-card g-hit");
  card.hidden = true; card.setAttribute("aria-label", "writeup found");
  card.innerHTML =
    `<div class="g-cd-bar"><span class="g-cd-tag" data-tag>new writeup found</span><span class="g-cd-no" data-no></span></div>` +
    `<h3 class="g-cd-title"><span class="g-cd-head" data-head></span><span class="g-cd-rest" data-rest></span></h3>` +
    `<p class="g-cd-sum" data-sum></p>` +
    `<div class="g-cd-act"><a class="g-cta primary g-hit" data-link target="_blank" rel="noopener">read this writeup${ICON.ext}</a>` +
    `<button type="button" class="g-x g-hit" data-act="dismiss" aria-label="dismiss"><span>dismiss</span>${ICON.close}</button></div>` +
    `<i class="g-cd-timer" aria-hidden="true"><b></b></i><span class="g-stamp" aria-hidden="true">found it</span>`;
  root.appendChild(card);
  const q = (s) => card.querySelector(s), tag = q("[data-tag]"), no = q("[data-no]"), head = q("[data-head]"), rest = q("[data-rest]"), sum = q("[data-sum]"), link = q("[data-link]"), timer = q(".g-cd-timer b");
  let shownFor = 0, limit = SHOW_FIRST, hold = 0, visible = false;
  const seen = new Map();                         // zone index -> performance.now() of the last card (no spam when circling a zone)
  card.addEventListener("pointerenter", () => { hold |= 1; }); card.addEventListener("pointerleave", () => { hold &= ~1; });
  card.addEventListener("focusin", () => { hold |= 2; }); card.addEventListener("focusout", () => { hold &= ~2; });
  card.addEventListener("click", (e) => { if (e.target.closest("[data-act=dismiss]")) { e.stopPropagation(); hideCard(true); } });

  function hideCard(focusBack) {
    if (!visible) return;
    visible = false; card.classList.add("out"); card.classList.remove("in");
    const had = card.contains(document.activeElement);
    later(() => { if (!visible) card.hidden = true; }, ctx.calm ? 120 : 380);
    if (had || focusBack) { try { root.focus({ preventScroll: true }); } catch (e) {} }
  }
  function showCard(zone, first) {
    const now = performance.now();
    if (!first && now - (seen.get(zone.index) || -1e9) < 40000) return;
    seen.set(zone.index, now);
    const p = zone.post || {}, [hd, rs] = splitTitle(p.title), n = ctx.zones ? ctx.zones.length : ctx.posts.length;
    tag.textContent = first ? "new writeup found" : "back at";
    no.textContent = `writeup ${p.no || pad(zone.index + 1)} / ${pad(n)}`;
    head.textContent = hd; rest.textContent = rs; rest.hidden = !rs;
    sum.textContent = p.summary || ""; sum.hidden = !p.summary;
    link.href = safeUrl(p.url); link.setAttribute("aria-label", `read this writeup: ${p.title || ""} (opens in a new tab)`);
    card.classList.toggle("again", !first);
    visible = true; shownFor = 0; limit = first ? SHOW_FIRST : SHOW_AGAIN; hold = 0;
    card.hidden = false; card.classList.remove("out", "in"); void card.offsetWidth; card.classList.add("in");
    timer.style.transform = "scaleX(1)";
    host.announce(`${first ? "Writeup found" : "Back at writeup"} ${p.no || zone.index + 1} of ${n}: ${p.title || ""}. Press Tab to reach the link.`);
  }

  // ------------------------------------------------------------ finale
  const fin = h("section", "g-finale");
  fin.hidden = true; fin.setAttribute("aria-labelledby", "g-fn-h");
  fin.innerHTML =
    `<div class="g-fn-bars" aria-hidden="true"><i></i><i></i></div>` +
    `<div class="g-fn-hero"><p class="g-fn-eyebrow" data-fn-eye></p>` +
    `<h2 class="g-fn-h" id="g-fn-h"><span class="a">the storm</span><span class="b">has passed</span></h2><p class="g-fn-clock" data-fn-clock aria-hidden="true"></p></div>` +
    `<div class="g-fn-panel g-hit"><dl class="g-fn-stats" data-stats></dl>` +
    `<div class="g-fn-act"><a class="g-cta primary g-hit" data-index href="/blogs/">back to the blog${ICON.arrow}</a><button type="button" class="g-cta g-hit" data-act="finale-close">keep wandering</button></div></div>`;
  root.appendChild(fin);
  const stats = fin.querySelector("[data-stats]"), idx = fin.querySelector("[data-index]"), eye = fin.querySelector("[data-fn-eye]"), fnClock = fin.querySelector("[data-fn-clock]");
  let finaleOpen = false, clockLine = "";
  // the finish also races the world clock to sunrise (ctx.clock.lapsing for ~14 s): show it live, then say the sun is up
  const updateClockLine = () => {
    const c = ctx.clock; let t = "";
    if (c) t = c.lapsing ? `the clock races to sunrise <b>${c.timeString}</b>` : c.daylight > 0.25 ? `the sun is up <b>${c.timeString}</b>` : `<b>${c.timeString}</b>`;
    if (t !== clockLine) { clockLine = t; fnClock.innerHTML = t; fnClock.classList.toggle("racing", !!(c && c.lapsing)); }
  };
  const blogIndex = () => {
    const base = (document.body && document.body.dataset && document.body.dataset.base) || "";
    try { const u = new URL((ctx.posts[0] && ctx.posts[0].url) || base + "/blogs/", location.href); return u.pathname.replace(/[^/]*\/?$/, "").replace(/blogs\/.+$/, "blogs/") || base + "/blogs/"; } catch (e) { return base + "/blogs/"; }
  };
  fin.addEventListener("click", (e) => { if (e.target.closest("[data-act=finale-close]")) { e.stopPropagation(); hideFinale(); } });

  function showFinale(st) {
    if (finaleOpen) return;
    finaleOpen = true; hideCard();                                  // the last writeup's card makes way for the finale
    const n = ctx.zones ? ctx.zones.length : ctx.posts.length, gold = ctx.interactions && ctx.interactions.stats;
    idx.href = blogIndex();
    eye.textContent = `// all ${n} writeup${n === 1 ? "" : "s"} found`;
    const cell = (k, v, u) => `<div><dt>${esc(k)}</dt><dd>${v}${u ? `<small>${esc(u)}</small>` : ""}</dd></div>`;
    stats.innerHTML = cell("writeups", `${n}`, `/ ${n}`) + (gold && gold.total ? cell("gold", `${gold.collected}`, `/ ${gold.total}`) : "") +
      cell("time", clock(st.time)) + cell("distance", (st.dist / 1000).toFixed(st.dist < 10000 ? 2 : 1), "km") + cell("top speed", `${Math.round(st.top)}`, "km/h");
    clockLine = ""; updateClockLine();
    fin.hidden = false; fin.classList.remove("out", "panel"); void fin.offsetWidth; fin.classList.add("in");
    host.announce(`The storm has passed. All ${n} writeups found. A summary panel is available: press Tab to reach it.`);
    later(() => { if (finaleOpen) fin.classList.add("panel"); }, ctx.calm ? 400 : 3600);
    later(() => { if (finaleOpen) { const b = fin.querySelector("[data-act=finale-close]"); if (b && host.phase === "play" && !ctx.paused) try { b.focus({ preventScroll: true }); } catch (e) {} } }, ctx.calm ? 700 : 4300);
  }
  function hideFinale() {
    if (!finaleOpen) return;
    finaleOpen = false; fin.classList.add("out"); fin.classList.remove("in", "panel");
    const had = fin.contains(document.activeElement);
    later(() => { if (!finaleOpen) fin.hidden = true; }, 700);
    if (had) { try { root.focus({ preventScroll: true }); } catch (e) {} }
  }

  return {
    card, fin,
    get finaleOpen() { return finaleOpen; },
    get cardOpen() { return visible; },
    show: showCard, hide: hideCard, finale: showFinale, closeFinale: hideFinale,
    reset() { seen.clear(); hideCard(); hideFinale(); },
    update(dt) {
      if (finaleOpen) updateClockLine();
      if (!visible || hold || ctx.paused) return;
      shownFor += dt;
      timer.style.transform = `scaleX(${Math.max(0, 1 - shownFor / limit).toFixed(4)})`;
      if (shownFor >= limit) hideCard();
    },
    dispose() { card.remove(); fin.remove(); },
  };
}

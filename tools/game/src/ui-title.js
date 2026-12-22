// Title card shown over the intro fly-by: RAIN WORLD, a one-line pitch, the start prompt and the controls for the active device.
import { h, esc, controlsList, START_TEXT } from "./ui-kit.js";

const letters = (word) => [...word].map((c, i) => `<i style="--i:${i}">${esc(c)}</i>`).join("");

export function createTitle(ctx, host) {
  const { root, later } = host;
  const el = h("div", "g-title");
  el.hidden = true;
  const total = () => (ctx.zones && ctx.zones.length) || ctx.progress.total || (ctx.posts && ctx.posts.length) || 0;
  const pitch = () => {
    const n = total();
    if (!n) return "a drowned temple city, one long monsoon night.<br>nothing to find yet, but the rain is lovely.";
    if (ctx.progress.done) return "the storm has already passed once.<br>wander as long as you like.";
    return `a drowned temple city, one long monsoon night.<br>${n} writeup${n === 1 ? " is" : "s are"} hiding in it. find them all and the rain stops.`;
  };
  el.innerHTML =
    `<div class="g-tt-shade" aria-hidden="true"></div>` +
    `<svg class="g-tt-slash" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><path d="M5 26C7 12 17 5 28 6 19 9 11 15 5 26Z"/></svg>` +
    `<div class="g-tt-main">` +
    `<p class="g-tt-eyebrow"><b>$</b> ./wander --storm<i class="g-caret" aria-hidden="true"></i></p>` +
    `<h1 class="g-tt-h" aria-label="Rain World"><span class="a" aria-hidden="true">${letters("RAIN")}</span><span class="b" aria-hidden="true">${letters("WORLD")}</span></h1>` +
    `<p class="g-tt-sub">${pitch()}</p>` +
    `<button type="button" class="g-start g-hit" data-act="start"><span class="g-start-t" data-start></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3.5v17l15-8.5z"/></svg></button>` +
    `</div>` +
    `<aside class="g-tt-keys" aria-label="controls"><h2>controls</h2><ul data-keys></ul></aside>` +
    `<button type="button" class="g-btn g-hit g-tt-exit" data-act="exit"><kbd>esc</kbd><span class="long">back to the blog</span><span class="short">exit</span></button>`;
  root.appendChild(el);
  const startT = el.querySelector("[data-start]"), keys = el.querySelector("[data-keys]");

  const setDevice = (d) => {
    startT.textContent = START_TEXT[d] || START_TEXT.keyboard;
    keys.innerHTML = controlsList(d, 8);
    keys.parentElement.dataset.dev = d;
  };
  setDevice(host.device);

  return {
    el, setDevice,
    show() {
      el.querySelector(".g-tt-sub").innerHTML = pitch();
      el.hidden = false; void el.offsetWidth; el.classList.add("in");
      later(() => { if (!el.hidden && !el.classList.contains("out")) try { el.querySelector(".g-start").focus({ preventScroll: true }); } catch (e) {} }, 900);
    },
    hide(done) {
      el.classList.add("out");
      later(() => { el.hidden = true; done && done(); }, ctx.calm ? 200 : 620);
    },
    dispose() { el.remove(); },
  };
}

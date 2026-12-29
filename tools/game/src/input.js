// Input (owner: ui/input/camera agent). Keyboard + Gamepad + touch (floating stick + thumb buttons) + mouse/touch orbit drag
// -> ctx.input.state, polled each frame. See CONTRACT.md.
//
// state: throttle -1..1, steer -1..1 (+ = right), brake, handbrake, boost, honk (held), reset (1-frame pulse), pause (1-frame pulse),
//        look {x, y}   orbit delta for THIS frame in radians (drag / right stick), consumed by the camera,
//        lookActive    true while the user is dragging / pushing the right stick,
//        zoom          wheel/pinch delta accumulated for this frame (camera consumes), device: "keyboard"|"gamepad"|"touch"
//        move {x, y}   walking (x = right, y = forward, length <= 1), run (held), jump (1-frame pulse)
// On foot: E input:toggle (hop in / out), Q input:interact, J input:journal, Space jump, Shift run, H input:wave.
// While ctx.dialogue.active or the journal is open (ctx.questUI.open) nothing moves and these are emitted instead:
//        input:advance (Q / Space / Enter / pad A), input:choice {index 0-3} (keys 1-4), input:nav, input:back (Esc / pad B).
// Events emitted: input:honk, input:reset, input:pause {key:"esc"|"p"|"pad"}, input:mute, input:compass, input:time (T), input:weather (G),
//        input:enter, input:device (d),
//        input:any {device} (any deliberate input: starts the game from the title card, skips the camera descent),
//        input:nav ("up"|"down"|"left"|"right"), input:select, input:back (gamepad menu navigation, only while not driving).

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const dead = (v, dz) => { const a = Math.abs(v); return a < dz ? 0 : Math.sign(v) * (a - dz) / (1 - dz); };

export function createInput(ctx) {
  const root = ctx.ui.root;
  const keys = Object.create(null);                 // normalised key names currently down
  const kb = { steer: 0 };
  const state = { throttle: 0, steer: 0, brake: false, handbrake: false, boost: false, honk: false, reset: false, pause: false, look: { x: 0, y: 0 }, lookActive: false, zoom: 0, move: { x: 0, y: 0 }, run: false, jump: false, device: ctx.touch ? "touch" : "keyboard" };
  const pend = { reset: false, pause: false, jump: false };      // edge pulses raised by events, copied into `state` for exactly one update
  const offs = [];
  const on = (t, type, fn, opt) => { t.addEventListener(type, fn, opt); offs.push(() => t.removeEventListener(type, fn, opt)); };
  const phase = () => (ctx.ui && ctx.ui.phase) || "play";
  const playing = () => phase() === "play" && !ctx.paused;
  const emit = (n, d) => ctx.events.emit(n, d);
  const onFoot = () => !!(ctx.player && ctx.player.state && ctx.player.state.mode === "foot");
  const talking = () => !!(ctx.dialogue && ctx.dialogue.active);
  const reading = () => !!(ctx.questUI && ctx.questUI.open);
  // keys while somebody is talking or the journal is open; always swallows the key
  function modalKey(e, k) {
    const talk = talking(), button = e.target && e.target.closest && e.target.closest("button, a, [role=button], [role=tab]");
    // Space / Enter keep working natively on journal buttons and on the "leave" button of a conversation
    if ((k === "space" || k === "enter") && button && (!talk || button.closest("[data-leave]"))) return;
    if (k === "space" || k === "enter" || k === "up" || k === "down" || k === "left" || k === "right") e.preventDefault();
    const dir = k === "w" ? "up" : k === "s" ? "down" : k === "a" ? "left" : k === "d" ? "right" : k === "up" || k === "down" || k === "left" || k === "right" ? k : "";
    if (dir) { emit("input:nav", dir); return; }
    if (e.repeat || pressedEdge.has(k)) return;
    pressedEdge.add(k);
    if (k === "esc") emit("input:back");
    else if (k === "m") emit("input:mute");
    else if (!talk) { if (k === "j") emit("input:journal"); }
    else if (k === "q" || k === "space" || k === "enter") emit("input:advance");
    else if (k >= "1" && k <= "4" && k.length === 1) emit("input:choice", { index: +k - 1 });
  }

  // ---------------------------------------------------------------- keyboard
  // movement keys follow the physical position (WASD works on AZERTY/Dvorak too), the others follow the printed letter
  const MOVE = { KeyW: "w", KeyA: "a", KeyS: "s", KeyD: "d" };
  const NAMED = { arrowup: "up", arrowdown: "down", arrowleft: "left", arrowright: "right", " ": "space", escape: "esc", spacebar: "space" };
  const keyName = (e) => {
    if (MOVE[e.code]) return MOVE[e.code];
    if (e.code === "ShiftLeft" || e.code === "ShiftRight") return "shift";
    if (e.code === "Space") return "space";
    if (e.code === "Escape") return "esc";
    if (e.code === "Enter" || e.code === "NumpadEnter") return "enter";
    const k = (e.key || "").toLowerCase();
    return NAMED[k] || k;
  };
  const pressedEdge = new Set();                    // edge detection that does not rely on e.repeat quirks
  const inUI = (e) => !!(e.target && e.target.closest && e.target.closest(".g-hit, .g-menu, .g-card, .g-finale"));
  let lastDev = state.device;
  const setDevice = (d) => { if (d !== lastDev) { lastDev = state.device = d; emit("input:device", d); } };
  const typing = (t) => !!(t && t.closest && t.closest("input:not([type=button]):not([type=submit]):not([type=checkbox]):not([type=radio]), textarea, select, [contenteditable=''], [contenteditable=true]"));
  const onKey = (e) => {
    if (typing(e.target)) return;                                   // never steal keys from a text field
    const k = keyName(e), down = e.type === "keydown";
    if (!down) {                                    // key-ups are always honoured, so a modifier pressed in between can never leave a key stuck
      pressedEdge.delete(k); delete keys[k];
      if (k === "space" && talking()) e.preventDefault();             // some browsers click a focused choice on key-up
      if (!e.ctrlKey && !e.metaKey && !e.altKey && k !== "tab") e.stopPropagation();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return; // browser shortcuts stay browser shortcuts
    if (k === "tab") return;                        // the focus trap in ui.js handles it
    e.stopPropagation();                            // the blog's j/k/? shortcuts must not fire
    if (!e.shiftKey) delete keys.shift;             // keep shift honest even if its keyup was swallowed
    setDevice("keyboard");
    if (playing() && (talking() || reading())) { delete keys[k]; modalKey(e, k); return; }
    // Space / Enter on a focused button must still activate it; everything else is the game's
    const native = inUI(e) && (k === "space" || k === "enter") && e.target.closest("button, a, input, select, [role=button]");
    if (!native && (k === "space" || k === "up" || k === "down" || k === "left" || k === "right" || k === "enter")) e.preventDefault();
    if (!e.repeat && !pressedEdge.has(k)) {
      pressedEdge.add(k);
      const play = playing();
      if (k === "esc" || k === "p") { pend.pause = true; emit("input:pause", { key: k }); }
      else if (k === "m") emit("input:mute");
      else if (k === "c") emit("input:compass");
      else if (k === "t") emit("input:time");                       // cycle the time of day presets
      else if (k === "g") emit("input:weather");                    // cycle the weather
      else if (k === "enter") { if (!native) emit("input:enter"); }
      else if (play) {
        if (k === "h") emit(onFoot() ? "input:wave" : "input:honk");
        else if (k === "r") { pend.reset = true; emit("input:reset"); }
        else if (k === "e") emit("input:toggle");
        else if (k === "q") emit("input:interact");
        else if (k === "j") emit("input:journal");
        else if (k === "space" && !native && onFoot()) pend.jump = true;
      }
      if (k !== "esc" && k !== "p" && k !== "m" && k !== "t" && k !== "g") emit("input:any", { device: "keyboard", key: k });   // t / g never start the game or skip the intro
    }
    if (!native) keys[k] = true; else delete keys[k];
  };
  on(window, "keydown", onKey, true); on(window, "keyup", onKey, true);
  on(root, "contextmenu", (e) => e.preventDefault());

  // ---------------------------------------------------------------- pointer: mouse/touch orbit drag, floating stick, wheel
  const touch = { stickId: -1, ox: 0, oy: 0, x: 0, y: 0, lookId: -1, lx: 0, ly: 0, btn: { boost: false, drift: false, horn: false }, run: false };
  let lookAccX = 0, lookAccY = 0, zoomAcc = 0, dragging = false, pinchD = 0;
  const pointers = new Map();                      // id -> {x,y} (for the pinch)
  let stickEl = null, knobEl = null, tRoot = null, ghost = null, ghostGone = false;
  const stickR = () => Math.round(clamp(Math.min(innerWidth, innerHeight) * 0.13, 46, 70));
  const btnDown = new Map();                       // pointerId -> {name, el}
  let holdTimer = 0;

  function buildTouch() {
    if (tRoot) return;
    tRoot = document.createElement("div"); tRoot.className = "g-touch"; tRoot.setAttribute("aria-hidden", "true");
    tRoot.innerHTML =
      '<div class="g-stick-ghost"><i></i></div><div class="g-stick"><i></i></div>' +
      '<div class="g-tcluster">' +
      '<button type="button" class="g-tb g-tb-jump g-hit" data-b="jump" tabindex="-1"><svg viewBox="0 0 24 24"><path d="M12 15V3m0 0L7 8m5-5 5 5M5 21h14"/></svg><span>jump</span></button>' +
      '<button type="button" class="g-tb g-tb-run g-hit" data-b="run" tabindex="-1"><svg viewBox="0 0 24 24"><path d="M5 5l7 7-7 7M13 5l7 7-7 7"/></svg><span>run</span></button>' +
      '<button type="button" class="g-tb g-tb-wave g-hit" data-b="wave" tabindex="-1"><svg viewBox="0 0 24 24"><path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11m0-6.500a1.500 1.500 0 0 1 3 0V11m0-5a1.500 1.500 0 0 1 3 0v8c0 4-2 7-5.500 7S8 18 4.500 13.500c1-1.500 2.500-1.500 3.500-.500"/></svg><span>wave</span></button>' +
      '<button type="button" class="g-tb g-tb-ride g-hit" data-b="ride" tabindex="-1"><svg viewBox="0 0 24 24"><path d="M3 16v-5l3-6h9c3 1 6 5 6 8v3h-2m-4 0H9m-4 0H3M6 11h12"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/></svg><span class="g-ride-in">hop in</span><span class="g-ride-out">hop out</span></button>' +
      '<button type="button" class="g-tb g-tb-boost g-hit" data-b="boost" tabindex="-1"><svg viewBox="0 0 24 24"><path d="M13.5 1 4 14h6l-1.5 9L20 9h-6.5z"/></svg><span>boost</span></button>' +
      '<button type="button" class="g-tb g-tb-drift g-hit" data-b="drift" tabindex="-1"><svg viewBox="0 0 24 24"><path d="M3 18c6-1 9-4 10-9m0 0-4 1m4-1 1 4M21 20c-4-4-5-8-4-13"/></svg><span>drift</span></button>' +
      '<button type="button" class="g-tb g-tb-horn g-hit" data-b="horn" tabindex="-1"><svg viewBox="0 0 24 24"><path d="M3 10v4h3l6 4V6L6 10zM16 8c2 2 2 6 0 8M19 5c4 4 4 10 0 14"/></svg><span>horn</span></button>' +
      '<button type="button" class="g-tb g-tb-reset g-hit" data-b="reset" tabindex="-1"><svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 0 3-6.2M4 4v5h5"/></svg><span>hold</span></button></div>';
    root.appendChild(tRoot);
    stickEl = tRoot.querySelector(".g-stick"); knobEl = stickEl.firstElementChild; ghost = tRoot.querySelector(".g-stick-ghost");
    const r = stickR() + "px"; stickEl.style.setProperty("--r", r); ghost.style.setProperty("--r", r);
    for (const b of tRoot.querySelectorAll(".g-tb")) {
      const name = b.dataset.b;
      b.addEventListener("pointerdown", (e) => {
        e.preventDefault(); e.stopPropagation(); setDevice("touch");
        if (!playing()) { emit("input:any", { device: "touch" }); return; }
        try { b.setPointerCapture(e.pointerId); } catch (_) {}
        btnDown.set(e.pointerId, { name, el: b }); b.classList.add("down"); hideGhost();
        if (name === "horn") { touch.btn.horn = true; emit("input:honk"); buzz(12); }
        else if (name === "jump") { pend.jump = true; buzz(10); }
        else if (name === "run") { touch.run = !touch.run; buzz(10); }
        else if (name === "wave") { emit("input:wave"); buzz(10); }
        else if (name === "ride") { emit("input:toggle"); buzz(18); }
        else if (name === "reset") { clearTimeout(holdTimer); holdTimer = setTimeout(() => { holdTimer = 0; b.classList.remove("down"); pend.reset = true; emit("input:reset"); buzz([20, 40, 20]); }, 420); }
        else touch.btn[name] = true;
      });
      const release = (e) => {
        const d = btnDown.get(e.pointerId); if (!d) return;
        btnDown.delete(e.pointerId); b.classList.toggle("down", name === "run" && touch.run);        // run is a toggle
        if (name === "reset") { clearTimeout(holdTimer); holdTimer = 0; } else if (name in touch.btn) touch.btn[name] = false;
      };
      b.addEventListener("pointerup", release); b.addEventListener("pointercancel", release); b.addEventListener("lostpointercapture", release);
    }
    offs.push(() => { clearTimeout(holdTimer); tRoot && tRoot.remove(); tRoot = null; });
  }
  const hideGhost = () => { if (ghost && !ghostGone) { ghostGone = true; ghost.classList.add("gone"); } };
  if (ctx.touch) buildTouch();

  // haptics: phones via navigator.vibrate, pads via the rumble actuator
  const buzz = (p) => {
    if (ctx.calm || state.device !== "touch" || !navigator.vibrate) return;
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;      // Chrome logs an error for vibrate() before the first tap
    try { navigator.vibrate(p); } catch (_) {}
  };
  let lastBuzz = 0, lastRumble = 0, padRef = null;
  const rumble = (strong, weak, ms) => {
    if (ctx.calm || state.device !== "gamepad" || !padRef) return;
    const n = performance.now(); if (n - lastRumble < 120) return; lastRumble = n;
    try { const a = padRef.vibrationActuator; a && a.playEffect && a.playEffect("dual-rumble", { duration: ms, strongMagnitude: strong, weakMagnitude: weak }); } catch (_) {}
  };
  offs.push(ctx.events.on("impact", (d) => {
    if (!d || !ctx.vehicle || !(d.strength > 0.3)) return;
    const n = performance.now(); if (n - lastBuzz < 120) return; lastBuzz = n;
    buzz(clamp(Math.round(10 + d.strength * 40), 10, 55)); rumble(clamp(d.strength * 0.7, 0.2, 1), clamp(d.strength * 0.5, 0.1, 0.8), 140);
  }));
  offs.push(ctx.events.on("vehicle:land", (d) => { if (d && d.strength > 0.35) { lastBuzz = performance.now(); buzz(clamp(Math.round(14 + d.strength * 40), 14, 60)); rumble(clamp(d.strength * 0.8, 0.3, 1), 0.3, 160); } }));
  offs.push(ctx.events.on("player:land", (d) => { if (d && d.strength > 0.45) buzz(clamp(Math.round(8 + d.strength * 26), 8, 34)); }));
  offs.push(ctx.events.on("player:mode", () => {                    // nothing stays held across hopping in or out
    touch.btn.boost = touch.btn.drift = touch.btn.horn = false; touch.run = false;
    if (tRoot) { const r = tRoot.querySelector(".g-tb-run"); r && r.classList.remove("down"); }
    buzz(24); rumble(0.25, 0.4, 120);
  }));
  offs.push(ctx.events.on("vehicle:boost", (d) => { if (d && d.on) { buzz(18); rumble(0.3, 0.6, 220); } }));
  offs.push(ctx.events.on("zone:enter", (d) => { if (d && d.first) { buzz([30, 60, 30, 60, 60]); rumble(0.4, 0.8, 380); } }));

  const stickPos = () => { stickEl.style.transform = `translate(${touch.ox}px, ${touch.oy}px)`; };
  const knobPos = (dx, dy) => { knobEl.style.transform = `translate(${dx}px, ${dy}px)`; };
  const interactive = (t) => t && t.closest && t.closest(".g-hit, .g-card, .g-menu, .g-finale, button, a, input, select");

  on(root, "pointerdown", (e) => {
    if (e.pointerType === "touch" || e.pointerType === "pen") { setDevice("touch"); if (!tRoot) buildTouch(); } else setDevice("keyboard");
    if (interactive(e.target)) return;
    const was = playing();
    emit("input:any", { device: e.pointerType || "mouse" });
    if (!was) return;
    if (e.pointerType === "mouse" && e.button !== 0 && e.button !== 2) return;
    const isTouch = e.pointerType !== "mouse";
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    // touch: the left 46% of the screen is the stick, the rest orbits the camera
    if (isTouch && touch.stickId < 0 && e.clientX < innerWidth * 0.46) {
      const r = stickR() + "px"; stickEl.style.setProperty("--r", r); ghost.style.setProperty("--r", r);
      touch.stickId = e.pointerId; touch.ox = e.clientX; touch.oy = e.clientY; touch.x = touch.y = 0; hideGhost();
      stickEl.classList.add("on"); stickPos(); knobPos(0, 0);
    } else if (touch.lookId < 0) {
      touch.lookId = e.pointerId; touch.lx = e.clientX; touch.ly = e.clientY; dragging = true;
    } else return;
    try { root.setPointerCapture(e.pointerId); } catch (_) {}
  });
  on(root, "pointermove", (e) => {
    const p = pointers.get(e.pointerId); if (!p) return;
    if (e.pointerId === touch.stickId) {
      const R = stickR();
      let dx = e.clientX - touch.ox, dy = e.clientY - touch.oy; const len = Math.hypot(dx, dy);
      if (len > R * 1.5) { const k = (len - R * 1.5) / len; touch.ox += dx * k; touch.oy += dy * k; dx = e.clientX - touch.ox; dy = e.clientY - touch.oy; stickPos(); }  // the base follows the thumb
      const l2 = Math.hypot(dx, dy), s = l2 > R ? R / l2 : 1;
      touch.x = dx * s / R; touch.y = dy * s / R; knobPos(dx * s, dy * s);
    } else if (e.pointerId === touch.lookId) {
      const k = e.pointerType === "mouse" ? 0.0058 : 0.0068;
      lookAccX += (e.clientX - touch.lx) * k; lookAccY += (e.clientY - touch.ly) * k; touch.lx = e.clientX; touch.ly = e.clientY;
    }
    p.x = e.clientX; p.y = e.clientY;
    // pinch = two touches that are not the stick
    if (e.pointerType === "touch" && pointers.size >= 2) {
      const ids = [...pointers.keys()].filter((i) => i !== touch.stickId);
      if (ids.length === 2) {
        const a = pointers.get(ids[0]), b = pointers.get(ids[1]), d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinchD) zoomAcc -= (d - pinchD) * 0.006; pinchD = d;
      } else pinchD = 0;
    }
  });
  const endPointer = (e) => {
    if (!pointers.delete(e.pointerId)) return;
    if (e.pointerId === touch.stickId) { touch.stickId = -1; touch.x = touch.y = 0; stickEl && stickEl.classList.remove("on"); }
    if (e.pointerId === touch.lookId) { touch.lookId = -1; dragging = false; }
    pinchD = 0;
  };
  on(root, "pointerup", endPointer); on(root, "pointercancel", endPointer); on(root, "lostpointercapture", endPointer);
  on(root, "wheel", (e) => { if (e.target.closest && e.target.closest(".g-menu, .g-card")) return; e.preventDefault(); zoomAcc += clamp(e.deltaY, -240, 240) * 0.0011; }, { passive: false });
  on(root, "touchmove", (e) => e.preventDefault(), { passive: false });
  on(root, "gesturestart", (e) => e.preventDefault());

  // ---------------------------------------------------------------- gamepad
  let gpPrev = [], gpHonk = false;
  const gp = { throttle: 0, steer: 0, handbrake: false, boost: false, lx: 0, ly: 0, mx: 0, my: 0 };
  const nav = { dir: "", t: 0 };
  function padNav(dt, ax, ay, pad) {
    const dn = (i) => !!(pad.buttons[i] && pad.buttons[i].pressed);
    let dir = dn(12) ? "up" : dn(13) ? "down" : dn(14) ? "left" : dn(15) ? "right" : "";
    if (!dir) { const m = Math.max(Math.abs(ax), Math.abs(ay)); if (m > 0.6) dir = Math.abs(ay) >= Math.abs(ax) ? (ay < 0 ? "up" : "down") : (ax < 0 ? "left" : "right"); }
    if (!dir) { nav.dir = ""; return; }
    if (dir !== nav.dir) { nav.dir = dir; nav.t = 0.38; emit("input:nav", dir); }
    else if ((nav.t -= dt) <= 0) { nav.t = 0.13; emit("input:nav", dir); }
  }
  function pollPad(dt) {
    gp.lx = gp.ly = 0;
    let pads; try { pads = navigator.getGamepads ? navigator.getGamepads() : []; } catch (_) { return; }
    let pad = null; for (const p of pads) if (p && p.connected) { pad = p; break; }
    if (!pad) { gpPrev.length = 0; gp.throttle = gp.steer = gp.mx = gp.my = 0; gp.handbrake = gp.boost = gp.full = false; gpHonk = false; padRef = null; return; }
    padRef = pad;
    const b = (i) => (pad.buttons[i] ? pad.buttons[i].value || (pad.buttons[i].pressed ? 1 : 0) : 0);
    const down = (i) => !!(pad.buttons[i] && pad.buttons[i].pressed);
    const edge = (i) => down(i) && !gpPrev[i];
    // radial dead zones
    let ax = pad.axes[0] || 0, ay = pad.axes[1] || 0; const m = Math.hypot(ax, ay), rawX = ax, rawY = ay;
    if (m < 0.16) ax = ay = 0; else { const k = (m - 0.16) / 0.84 / m; ax *= k; ay *= k; }
    let rx = pad.axes[2] || 0, ry = pad.axes[3] || 0; const rm = Math.hypot(rx, ry);
    if (rm < 0.18) rx = ry = 0; else { const k = (rm - 0.18) / 0.82 / rm; rx *= k; ry *= k; }
    const trig = b(7) - b(6);                                       // RT - LT
    gp.steer = clamp(ax + ((down(15) ? 1 : 0) - (down(14) ? 1 : 0)), -1, 1);
    gp.throttle = clamp(Math.abs(trig) > 0.04 ? trig : -ay + ((down(12) ? 1 : 0) - (down(13) ? 1 : 0)), -1, 1);
    gp.handbrake = down(0) || down(4); gp.boost = down(1) || down(5);
    gp.lx = rx; gp.ly = ry;
    gp.full = Math.hypot(ax, ay) > (gp.full ? 0.86 : 0.95);      // the left stick pushed all the way: run (the d-pad only walks)
    gp.mx = clamp(ax + ((down(15) ? 1 : 0) - (down(14) ? 1 : 0)), -1, 1);
    gp.my = clamp(-ay + ((down(12) ? 1 : 0) - (down(13) ? 1 : 0)), -1, 1);
    let any = m > 0.5 || rm > 0.5 || Math.abs(trig) > 0.2;
    for (let i = 0; i < pad.buttons.length; i++) if (edge(i)) any = true;
    if (any) { setDevice("gamepad"); emit("input:any", { device: "gamepad" }); }
    const foot = onFoot(), modal = playing() && (talking() || reading());
    if (modal) {                                                    // conversation / journal: pick with the d-pad or stick, A / B
      const talk = talking();
      padNav(dt, rawX, rawY, pad);
      if (edge(0)) emit(talk ? "input:advance" : "input:select");
      if (edge(1)) emit("input:back");
      if (!talk && edge(8)) emit("input:journal");
    } else {
      if (edge(9)) { pend.pause = true; emit("input:pause", { key: "pad" }); }
      if (edge(8)) emit(foot && playing() ? "input:journal" : "input:compass");
      if (playing()) {
        if (edge(3)) emit("input:toggle");                          // Y: hop in / out
        if (edge(11)) { pend.reset = true; emit("input:reset"); }   // right stick click: respawn
        if (foot) {
          if (edge(0)) pend.jump = true;
          if (edge(2)) emit("input:interact");
          if (edge(10)) emit("input:wave");
        } else if (edge(2)) emit("input:honk");
        nav.dir = "";
      } else {                                                      // menus: d-pad / stick to move, A picks, B backs out
        padNav(dt, rawX, rawY, pad);
        if (edge(0)) emit("input:select");
        if (edge(1)) emit("input:back");
      }
    }
    gpHonk = down(2) && !foot && !modal;
    for (let i = 0; i < pad.buttons.length; i++) gpPrev[i] = down(i);
  }
  on(window, "gamepadconnected", () => { setDevice("gamepad"); ctx.ui && ctx.ui.toast && ctx.ui.toast("gamepad connected"); });
  on(window, "gamepaddisconnected", () => { ctx.ui && ctx.ui.toast && ctx.ui.toast("gamepad disconnected"); });

  // ---------------------------------------------------------------- release everything (blur, tab switch, dispose)
  const releaseAll = () => {
    for (const k in keys) delete keys[k];
    pressedEdge.clear(); kb.steer = 0;
    touch.stickId = touch.lookId = -1; touch.x = touch.y = 0; touch.btn.boost = touch.btn.drift = touch.btn.horn = false; touch.run = false; pend.jump = false;
    pointers.clear(); btnDown.clear(); dragging = false; pinchD = 0; clearTimeout(holdTimer); holdTimer = 0;
    if (stickEl) stickEl.classList.remove("on");
    if (tRoot) for (const b of tRoot.querySelectorAll(".g-tb.down")) b.classList.remove("down");
  };
  on(window, "blur", releaseAll); on(document, "visibilitychange", releaseAll);

  // ---------------------------------------------------------------- frame update
  return {
    state,
    get lastDevice() { return state.device; },
    update(dt) {
      if (ctx.clock) ctx.clock.fast = !!keys.f && playing();     // hold F: fast-forward the world clock
      pollPad(dt);
      const ok = playing();
      if (tRoot) tRoot.classList.toggle("on", phase() === "play" && !ctx.paused && state.device === "touch");   // hybrids: the pad hides while the keyboard / a gamepad is in use
      // orbit + zoom are allowed any time the camera is running
      state.look.x = lookAccX + gp.lx * 2.6 * dt; state.look.y = lookAccY + gp.ly * 1.6 * dt;
      state.lookActive = dragging || Math.abs(gp.lx) + Math.abs(gp.ly) > 0.05;
      state.zoom = zoomAcc; lookAccX = lookAccY = zoomAcc = 0;
      state.reset = pend.reset && ok; state.pause = pend.pause; state.jump = pend.jump && ok; pend.reset = pend.pause = pend.jump = false;   // one-frame pulses
      const modal = ok && (talking() || reading());
      if (!ok || modal) {                                        // menus, conversations, journal: nothing moves (a rickshaw holds its brake while you talk)
        state.throttle = state.steer = state.move.x = state.move.y = 0; state.brake = state.boost = state.honk = state.run = state.jump = false;
        state.handbrake = modal; if (modal) state.reset = false; kb.steer = 0; return;
      }
      // keyboard: digital with a short ramp so a tap is a nudge and a hold is a full lock
      const kt = (keys.w || keys.up ? 1 : 0) - (keys.s || keys.down ? 1 : 0);
      const ks = (keys.d || keys.right ? 1 : 0) - (keys.a || keys.left ? 1 : 0);
      const rate = ks === 0 ? 16 : (Math.sign(ks) !== Math.sign(kb.steer) && kb.steer !== 0 ? 22 : 11);
      kb.steer += (ks - kb.steer) * (1 - Math.exp(-rate * dt)); if (Math.abs(kb.steer) < 0.005 && ks === 0) kb.steer = 0;
      // touch stick: dead zone + response curve; vertical axis = throttle (up) / brake and reverse (down)
      let ts = 0, tt = 0;
      if (touch.stickId >= 0) { ts = dead(touch.x, 0.1); ts = Math.sign(ts) * Math.pow(Math.abs(ts), 1.15); tt = dead(-touch.y, 0.22); }
      // merge: the strongest source wins per axis
      const pick = (a, b, c) => (Math.abs(a) >= Math.abs(b) && Math.abs(a) >= Math.abs(c) ? a : Math.abs(b) >= Math.abs(c) ? b : c);
      state.steer = clamp(pick(kb.steer, gp.steer, ts), -1, 1);
      state.throttle = clamp(pick(kt, gp.throttle, tt), -1, 1);
      state.brake = state.throttle < -0.1;
      state.handbrake = !!keys.space || gp.handbrake || touch.btn.drift;
      state.boost = !!keys.shift || gp.boost || touch.btn.boost;
      const foot = onFoot();
      state.honk = !foot && (!!keys.h || gpHonk || touch.btn.horn);
      // walking: raw axes, no ramp (the character controller does the easing)
      let mx = ks, my = kt, ml = Math.hypot(mx, my);
      const gl = Math.hypot(gp.mx, gp.my);
      if (gl > ml) { mx = gp.mx; my = gp.my; ml = gl; }
      if (touch.stickId >= 0) {
        const l = Math.hypot(touch.x, touch.y), k = l > 0.14 ? Math.min(1, (l - 0.14) / 0.76) / l : 0;
        if (l * k > ml) { mx = touch.x * k; my = -touch.y * k; ml = l * k; }
      }
      const n = ml > 1 ? 1 / ml : 1;
      state.move.x = mx * n; state.move.y = my * n;
      // the touch stick dragged out to its rim runs too
      touch.full = touch.stickId >= 0 && Math.hypot(touch.x, touch.y) > (touch.full ? 0.9 : 0.98);
      state.run = !!keys.shift || gp.boost || gp.full || touch.run || touch.full;
    },
    dispose() { for (const f of offs.splice(0).reverse()) { try { f(); } catch (_) {} } releaseAll(); },
  };
}

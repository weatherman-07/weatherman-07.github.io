// The Arena: two scripted slapstick fights that run all the time on the two stage plinths of the Ramlila maidan: Modi vs Rahul (a toy boxing ring,
// corner advisors, Vishnu's comeback) on the west plinth and Krishna vs Kamsa (an akhada, Bhagavata Purana 10.42-44) on the east one. Each stage runs
// its own match, one bout after another, as long as the player is within NEAR metres of it. Park within WATCH metres of a stage and the camera goes
// ringside (the nearest stage wins); drive away, or press X, to leave. At the Modi vs Rahul ring the V key (or the Vishnu button) forces the Vishnu ending.
// Every exchange is random, but the result of each bout is decided up front: Modi wins outright MODI_ODDS of the time, otherwise Rahul "wins"
// until the Vishnu comeback. Cartoon knockouts only: stars, bonks and confetti.
// This file picks the stages, owns the HUD and the ringside logic; arena-stage.js is the fight engine and the camera, arena-set-*.js the scenery,
// arena-story.js and arena-mathura-story.js the scripted comedy scenes.
//   createArena(ctx) -> { update(dt), frame(dt), stages, stage(id), neta, mathura, leave(), view, state, dispose() }   (null if there is no maidan to put the stages on)
//   stage: { id, title, state, near, view, forceEnding("vishnu" | "modi") (neta only), ff(sec) and seek(scene) for tests, ... }
//   events: arena:enter { id }, arena:leave { id }, arena:cheer { id, x, z } (the maidan roars: spectators may cheer too), arena:ending { id, ending, mode }
import * as THREE from "three";
import { createProps } from "./arena-props.js";
import { createSound } from "./arena-sound.js";
import { createHud } from "./arena-hud.js";
import { createStage } from "./arena-stage.js";

const MODI_ODDS = 0.75, ROUND_SECONDS = 50;                  // Modi wins outright 75% of the time (keep this exactly as is)
const WATCH = 22;                                            // ringside camera within WATCH metres of a stage (+14 to stay in it)
const WATCH_FOOT = 17;                                       // a walker has to come closer, and stand still longer

export function createArena(ctx) {
  try { return build(ctx); } catch (e) { console.error("[arena] failed to build (the game carries on without it)", e); return null; }
}

// the two plinth decks: world.arena.stages (the west plinth hosts Modi vs Rahul); a world from before the stages existed only knew two plinths, then
// ravana / ram (without a `top`) were those and are used instead
function stageDefs(ctx) {
  const A = ctx.world && ctx.world.arena; if (!A) return [];
  if (Array.isArray(A.stages) && A.stages.length) return A.stages.map((s) => ({ id: s.id, x: s.x, z: s.z, yaw: s.yaw, top: s.top, w: s.w || 16, d: s.d || 12 }));
  if (!A.ravana || !A.ram || A.ravana.top !== undefined) return [];
  const w = (A.plinth && A.plinth.width) || 16, d = (A.plinth && A.plinth.depth) || 12, top = A.plinthTop != null ? A.plinthTop : 5.4;
  return [{ id: "neta", x: A.ravana.x, z: A.ravana.z, yaw: A.ravana.yaw, top, w, d }, { id: "mathura", x: A.ram.x, z: A.ram.z, yaw: A.ram.yaw, top, w, d }];
}

function build(ctx) {
  const t0 = performance.now(), defs = stageDefs(ctx);
  if (!defs.length) { console.warn("[arena] no maidan: the stage fights are skipped"); return null; }
  const cfg = { timeScale: 1, roundSeconds: ROUND_SECONDS, modiOdds: MODI_ODDS };
  const host = ctx.ui.canvas.parentElement;
  const props = createProps(), sound = createSound(ctx);
  const shared = { props, sound, cfg };
  const stages = [];
  for (const def of defs) { try { stages.push(createStage(ctx, shared, def)); } catch (e) { console.error("[arena] stage " + def.id + " failed", e); } }
  if (!stages.length) { props.dispose(); sound.dispose(); return null; }
  const byId = {}; for (const s of stages) byId[s.id] = s;

  // ------------------------------------------------------------------ ringside state
  let wasFoot = null;
  let viewStage = null, dismissed = false, still = 0, hold = false, lastQ = "";
  const hud = createHud(ctx, host, { onLeave: () => leave(true), onForce: () => { if (viewStage && viewStage.canForce) viewStage.forceEnding("vishnu"); } });
  const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), ball = new THREE.Sphere(new THREE.Vector3(), 15);
  const dist = (s, p) => Math.hypot(p.x - s.centre.x, p.z - s.centre.z);

  function enter(s) { viewStage = s; still = 0; s.enter(); ctx.events.emit("arena:enter", { id: s.id }); }
  function leave(byUser) {
    if (!viewStage) return;
    const s = viewStage; viewStage = null; hold = false; if (byUser) dismissed = true;
    s.exit(); ctx.events.emit("arena:leave", { id: s.id });
  }
  const DRIVE = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "ShiftLeft", "ShiftRight"]);
  const onKey = (e) => {
    if (!viewStage || ctx.paused || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === "KeyX") leave(true);
    else if (e.code === "KeyV") { if (viewStage.canForce) { viewStage.forceEnding("vishnu"); e.preventDefault(); e.stopPropagation(); } }     // V: Modi loses, Vishnu comes
    else if (DRIVE.has(e.code)) { still = 0; leave(false); }
  };
  window.addEventListener("keydown", onKey, true);

  // ------------------------------------------------------------------ per frame
  // before the camera rig: simulate the stages the player is near, and draw the cast only for a stage that can be seen
  function update(dt) {
    const car = (ctx.focus || ctx.vehicle.state).position, cam = ctx.camera;
    if (ctx.quality.level !== lastQ) { lastQ = ctx.quality.level; for (const s of stages) s.setQuality(lastQ); }       // the game lowers its quality on a slow machine
    pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); frustum.setFromProjectionMatrix(pv);
    for (const s of stages) {
      ball.center.set(s.centre.x, s.centre.y + 3, s.centre.z);
      s.setOnScreen(s === viewStage || frustum.intersectsSphere(ball));
      s.update(dt, dist(s, car));
    }
    sound.update(dt);
  }
  // after the camera rig: go ringside if the player has parked by a stage, and pin the speech bubbles to heads
  function frame(dt) {
    const playing = ctx.ui.phase === "play", live = playing && !ctx.paused, who = ctx.focus || ctx.vehicle.state, car = who.position, pad = ctx.input.state;
    const foot = !!(ctx.player && ctx.player.state && ctx.player.state.mode === "foot"), watch = foot ? WATCH_FOOT : WATCH;
    if (foot !== wasFoot) { if (wasFoot !== null) { still = 0; if (viewStage && !hold) leave(false); } wasFoot = foot; }       // hopping in or out
    if (live) {
      let near = null, nd = 1e9;                                          // the nearest stage in range (nearest wins)
      for (const s of stages) { const d = dist(s, car); if (d < watch && d < nd) { near = s; nd = d; } }
      const driving = Math.abs(pad.throttle) > 0.1 || Math.abs(pad.steer) > 0.1 || pad.handbrake || pad.boost || (foot && !!pad.move && (Math.hypot(pad.move.x, pad.move.y) > 0.1 || pad.jump));
      const inZone = !!(ctx.zones && ctx.zones.some((z) => z.inside));    // a writeup card is up: do not cover it
      const busy = !!(ctx.dialogue && ctx.dialogue.active) || (foot && !!(ctx.prompts && ctx.prompts.current));      // never steal the view from a talk
      still = driving || busy || !near || inZone || Math.abs(who.speed || 0) > 2.5 ? 0 : still + Math.min(dt, 0.05);
      if (driving || !near) dismissed = false;
      if (viewStage && !hold && (driving || (ctx.dialogue && ctx.dialogue.active) || dist(viewStage, car) >= watch + 14)) leave(false);
      else if (!viewStage && near && !dismissed && still > (foot ? 2.6 : 1.2)) enter(near);
    }
    const showing = !!viewStage && live;
    host.classList.toggle("arena-on", showing);
    hud.setOwner(showing ? viewStage : null);
    const streetTalk = ctx.scene.getObjectByName("life-bubbles"); if (streetTalk) streetTalk.visible = !viewStage;
    if (!viewStage || !playing) return;
    viewStage.direct(Math.min(dt, 0.05));                                  // also while the pause menu is up: it opens over a still ringside view
    if (showing) hud.render(dt, host.clientWidth, host.clientHeight);
  }

  const api = {
    update, frame, leave: () => leave(true), stages, stage: (id) => byId[id] || null,
    /** testing: go ringside at a stage from anywhere and stay there until leave() */
    watch(id) { const s = byId[id]; if (!s) return false; if (viewStage && viewStage !== s) leave(false); if (!viewStage) enter(s); hold = true; return true; },
    get timeScale() { return cfg.timeScale; }, set timeScale(v) { cfg.timeScale = Math.max(1, Math.min(60, Math.round(+v) || 1)); },
    get roundSeconds() { return cfg.roundSeconds; }, set roundSeconds(v) { cfg.roundSeconds = +v || ROUND_SECONDS; for (const s of stages) s.roundSeconds = cfg.roundSeconds; },
    get view() { return viewStage ? viewStage.id : null; },
    get sound() { return sound.stats(); },
    get state() { return { view: viewStage ? viewStage.id : null, stages: stages.map((s) => s.state) }; },
    dispose() {
      window.removeEventListener("keydown", onKey, true);
      leave(false); host.classList.remove("arena-on"); hud.dispose();
      for (const s of stages) s.dispose();
      sound.dispose(); props.dispose();
    },
  };
  for (const s of stages) api[s.id] = s;                                  // ctx.arena.neta, ctx.arena.mathura
  if (location.hostname === "localhost") console.info("[arena] " + stages.length + " stages built in " + Math.round(performance.now() - t0) + " ms");
  return api;
}

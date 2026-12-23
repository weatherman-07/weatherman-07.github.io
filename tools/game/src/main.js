// Orchestrator for the 3D easter egg. Owned by the integrator (not a module agent): change the seams here only.
// Every other file exports one factory `createX(ctx)` and is described in ../CONTRACT.md.
import * as THREE from "three";
import RAPIER from "@dimforge/rapier3d-compat";
import { createEvents } from "./events.js";
import { createProgress } from "./progress.js";
import { createClock } from "./clock.js";
import { createUI } from "./ui.js";
import { createInput } from "./input.js";
import { createPhysics } from "./physics.js";
import { createAtmosphere } from "./atmosphere.js";
import { createWorld } from "./world.js";
import { createVehicle } from "./vehicle.js";
import { createInteractions } from "./interactions.js";
import { createLife } from "./life.js";
import { createShow } from "./show.js";
import { createCameraRig } from "./camera.js";
import { createAudio } from "./audio.js";
import { createArena } from "./arena.js";

export async function startGame({ posts = [], onClose = () => {} } = {}) {
  const touch = matchMedia("(pointer: coarse)").matches;
  const ctx = {
    THREE, RAPIER, posts, touch, calm: matchMedia("(prefers-reduced-motion: reduce)").matches,
    events: createEvents(), progress: createProgress(posts), paused: false, time: 0,
    quality: { level: touch ? "medium" : "high", pixelRatio: Math.min(devicePixelRatio || 1, touch ? 1.5 : 2) },
  };
  if (location.hostname === "localhost") window.__ctx = ctx;   // dev: poke at the game from the console / tests
  const modules = [];                                   // disposed in reverse order
  const mount = (m) => { if (m) modules.push(m); return m; };

  ctx.clock = mount(createClock(ctx));                  // time of day + weather; read by atmosphere, audio, ui, vehicle
  ctx.ui = mount(createUI(ctx));
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas: ctx.ui.canvas, antialias: false, powerPreference: "high-performance", stencil: false }); }
  catch (e) { ctx.ui.dispose(); return null; }
  ctx.renderer = renderer;
  ctx.scene = new THREE.Scene();
  ctx.camera = new THREE.PerspectiveCamera(60, 1, 0.2, 900);
  ctx.scene.add(ctx.camera);

  let running = true, raf = 0;
  const close = () => {
    if (!running) return; running = false; cancelAnimationFrame(raf);
    window.removeEventListener("resize", onResize);
    for (const m of modules.reverse()) { try { m.dispose && m.dispose(); } catch (e) { console.error(e); } }
    renderer.dispose(); renderer.forceContextLoss(); ctx.events.clear(); onClose();
  };
  const onResize = () => {
    const w = innerWidth, h = innerHeight;
    renderer.setPixelRatio(ctx.quality.pixelRatio); renderer.setSize(w, h, false);
    ctx.camera.aspect = w / h; ctx.camera.updateProjectionMatrix();
    ctx.atmosphere && ctx.atmosphere.resize(w, h);
  };
  ctx.events.on("exit", close);
  window.addEventListener("resize", onResize);

  try {
    ctx.ui.setLoading(0.05, "waking the storm");
    await RAPIER.init();
    ctx.physics = mount(createPhysics(ctx));
    ctx.atmosphere = mount(createAtmosphere(ctx)); onResize();
    ctx.ui.setLoading(0.2, "raising the temples");
    ctx.world = mount(await createWorld(ctx));
    // one zone per writeup, placed on the world's zone slots (oldest writeup first)
    const slots = ctx.world.zoneSlots;
    ctx.zones = posts.slice(0, slots.length).map((post, index) => ({ index, post, x: slots[index].x, z: slots[index].z, yaw: slots[index].yaw || 0, radius: slots[index].radius || 6, y: ctx.world.heightAt(slots[index].x, slots[index].z), inside: false }));
    ctx.progress.total = ctx.zones.length;
    ctx.ui.setLoading(0.55, "fuelling the rickshaw");
    ctx.vehicle = mount(await createVehicle(ctx));
    ctx.ui.setLoading(0.75, "lighting the lamps");
    ctx.interactions = mount(await createInteractions(ctx));
    ctx.life = mount(await createLife(ctx));
    ctx.show = mount(await createShow(ctx));
    ctx.input = mount(createInput(ctx));
    ctx.cam = mount(createCameraRig(ctx));
    ctx.audio = mount(createAudio(ctx));
    ctx.arena = mount(createArena(ctx));              // boxing ring; null if it fails to build
    ctx.ui.setLoading(0.95, "almost there");
    // let the first frames compile shaders before the loading screen goes away
    ctx.atmosphere.render(0.016); await new Promise((r) => requestAnimationFrame(r));
  } catch (e) { console.error(e); close(); return null; }

  let clearing = 0, last = performance.now(), cleared = ctx.progress.done;
  ctx.events.on("progress:reset", () => { cleared = false; clearing = 0; });
  const checkZones = () => {
    const p = ctx.vehicle.state.position;
    for (const z of ctx.zones) {
      const inside = Math.hypot(p.x - z.x, p.z - z.z) < z.radius;
      if (inside && !z.inside) {
        const first = ctx.progress.mark(z.index);
        ctx.events.emit("zone:enter", { zone: z, first });
        if (first && ctx.progress.done && !cleared) { cleared = true; ctx.clock.celebrate(); ctx.events.emit("cleared", {}); }
      } else if (!inside && z.inside) ctx.events.emit("zone:exit", { zone: z });
      z.inside = inside;
    }
  };
  const frame = (now) => {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    ctx.input.update(dt);
    if (!ctx.paused) {
      ctx.time += dt;
      ctx.vehicle.update(dt, ctx.time, ctx.input.state);   // before the physics step: applies engine/steering forces
      ctx.physics.step(dt);
      ctx.vehicle.sync(dt, ctx.time);                      // after: copies body transforms to meshes
      ctx.world.update(dt, ctx.time);
      ctx.interactions.update(dt, ctx.time);
      ctx.life.update(dt, ctx.time);
      ctx.show.update(dt, ctx.time);
      checkZones();
      ctx.clock.update(dt);
      ctx.atmosphere.setClearing(clearing);                // legacy: stays 0, the clock owns time of day now
      ctx.atmosphere.update(dt, ctx.time);
      ctx.audio.update(dt, ctx.time);
      ctx.arena && ctx.arena.update(dt);
    }
    ctx.cam.update(dt, ctx.time);
    ctx.arena && ctx.arena.frame(dt);                     // ringside camera while the player is parked by the ring
    ctx.ui.update(dt, ctx.time);
    ctx.atmosphere.render(dt);
  };
  ctx.ui.setLoading(1);
  ctx.ui.show();
  raf = requestAnimationFrame((t) => { last = t; frame(t); });
  return { close, ctx };
}

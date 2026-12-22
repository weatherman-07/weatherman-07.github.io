# Rain World: the contract

A 3D easter egg for a dark black/yellow cybersecurity blog. You drive a yellow-and-black **auto-rickshaw (tuk-tuk)** around
a **night-monsoon Indian temple-ruin world** (think overgrown jungle temples as in *Uncharted 2/3*, gopurams, stepwells,
rock-cut caves, diyas glowing in the rain). Each blog writeup is a glowing **zone** you drive into. Visiting all zones
ends the storm: dawn breaks.

**Quality bar: https://bruno-simon.com/**. Chunky, toy-like, impeccably polished, clean shapes, lovely soft lighting and
shadows, every object reacts to the car, lots of small delightful interactions, juicy audio. Our twist: dark theme (black +
warm yellow accent), cool moonlight against warm lamplight, wet surfaces, bloom, fog. It must look *designed*, never like
primitive boxes thrown in a scene.

Everything is **procedural** (no image/model/audio files, no network). Textures only via `CanvasTexture`/vertex colors/shaders.

## Layout and workflow

```
tools/game/src/        ES modules (bundled by esbuild -> ../../static/game.js, which the site loads lazily)
tools/game/CONTRACT.md this file
```

Build: `cd /home/bob/Downloads/loaf/weatherman-07.github.io/tools/game && npm run build -- --dev` (about 100 ms, unminified, readable errors).
Add npm packages only if essential (three@0.160.0 incl. `three/examples/jsm/*` and `@dimforge/rapier3d-compat@0.14.0` are installed; **do not** run `npm install` for new things without strong reason).

Play/test: the dev server is already running at `http://localhost:8000` (it copies `static/` to `dist/` on change, wait about 2 s after a build).
Open `http://localhost:8000/404.html#wander` in **your own browser tab** (`tabs_create`, then pass your `tabId` to every browser call;
the Browser pane is shared with other agents, never navigate or close someone else's tab).
The browser caches hard: before reloading run in the page `await fetch('/assets/game.js',{cache:'reload'})` then `location.reload()`.
The pane renders in software at about 3 fps; **never judge speed or smoothness there**, only look/behaviour (take screenshots).
In dev, `window.__ctx` is the live context (e.g. `__ctx.vehicle.body.setTranslation({x,y,z},true)` to teleport, `__ctx.atmosphere...`).
Wait for the overlay (`.game.on`) before sending key events, e.g. `window.dispatchEvent(new KeyboardEvent('keydown',{key:'w'}))`.

### Rules for every agent
1. **Edit only the files you own** (table below). Create new files only with your prefix. Never edit other agents' files or `main.js`/`config.js`/`events.js`/`progress.js`/this contract. If you need a contract change, say so in your final report (do not hack around it).
2. Other agents are editing their files at the same time, and the build bundles everything. **Keep your files syntactically valid at all times** (prefer one complete `Write` over many partial edits that leave the file broken in between). If the build fails in a file you don't own, wait 30-60 s and retry; don't "fix" it.
3. No git commands. No installing global tools. No network requests at runtime. No `eval`.
4. Respect `ctx.quality.level` (`"low"|"medium"|"high"`), `ctx.touch`, `ctx.calm` (prefers-reduced-motion: no strobing flashes, no violent shake).
5. Dispose everything in `dispose()` (geometries, materials, textures, Rapier bodies/colliders if you created them, listeners, timers, `ctx.events` subscriptions). The game can be opened and closed repeatedly.
6. Performance budget for a mid laptop at 60 fps: under about 600 draw calls (use `InstancedMesh`/merged geometry), under about 1M triangles, under 150 live Rapier bodies awake, no per-frame allocations in hot paths (reuse vectors), shadow-casting lights: 1 directional. Real `PointLight`s: only through `ctx.atmosphere.lamps`.
7. Style: match the existing code (compact, commented where non-obvious). English comments. No emojis in code/comments.
8. When done, reply with a **short report**: what you built, public API additions/deviations, known issues, ideas not done. Keep it under 300 words.

## Ownership

| Agent | Files |
|---|---|
| **A: vehicle + physics** | `physics.js`, `vehicle.js`, `vehicle-*.js` |
| **B: world** | `world.js`, `world-*.js` |
| **C: interactions** | `interactions.js`, `interact-*.js` |
| **D: atmosphere/lighting** | `atmosphere.js`, `atmo-*.js` |
| **E: audio** | `audio.js`, `audio-*.js` |
| **F: ui, input, camera** | `ui.js`, `ui-*.js`, `input.js`, `camera.js`, `game.css` |
| **G: life (pedestrians + animals)** | `life.js`, `life-*.js` |
| integrator (main session) | `main.js`, `config.js`, `events.js`, `progress.js`, this file |

## Conventions

* Meters, seconds, +Y up. Car faces **-Z at yaw 0**: `forward = (-sin yaw, 0, -cos yaw)`. World spans a circle of radius `WORLD_RADIUS`=150 around (0,0).
* `import { GROUP, groups, ALL, WORLD_RADIUS, PALETTE } from "./config.js"`. Rapier collision groups: `GROUP.WORLD|VEHICLE|PROP|SENSOR`, `groups(member, filter)`.
* `ctx.THREE`/`ctx.RAPIER` are provided; you may also `import * as THREE from "three"` / addons from `"three/examples/jsm/..."` (same bundle copy).
* Palette (dark theme): ink `#0a0a0a`, accent yellow `#ffd60a`, saffron `#ff8a1f`, vermilion `#c2271a`, cream `#efe9d6`, weathered stone `#6b6558`, moss `#2c3a24`. Warm lamp light (about `#ffb347`) vs cool moon (about `#8fa6d6`).
* Factories are called in this order and may use any `ctx` field created **before** them at construction time (later fields exist by the first `update`):
  `ui` -> renderer/scene/camera -> `physics` -> `atmosphere` -> `world` -> (`zones` built by main) -> `vehicle` -> `interactions` -> `life` -> `input` -> `cam` -> `audio`.
* Frame order (main.js): `input.update` -> `vehicle.update` -> `physics.step` -> `vehicle.sync` -> `world.update` -> `interactions.update` -> `life.update` -> zone checks -> `atmosphere.update` -> `audio.update` -> `cam.update` -> `ui.update` -> `atmosphere.render`.
  While `ctx.paused` is true only `input`, `cam`, `ui` and `render` run.

## `ctx`

```
THREE, RAPIER, posts[]      posts: [{no, slug, title, summary, url}] oldest first
touch, calm, quality{level,pixelRatio}, time (sim seconds), paused (bool)
events                      on(name, fn)->off(), emit(name, data)
progress                    visited:Set<index>, has(i), mark(i), count, total, done, reset()   (persisted)
renderer, scene, camera     main creates these (PerspectiveCamera fov 60, near 0.2, far 900); camera is already in the scene
ui, physics, atmosphere, world, zones, vehicle, interactions, input, cam, audio     module instances (below)
zones[]                     [{index, post, x, y, z, yaw, radius, inside}]  one per writeup, built from world.zoneSlots
```

## Module interfaces

### physics (A) `createPhysics(ctx)` (sync)
```
world                       RAPIER.World (gravity -9.81)
step(dt)                    fixed 1/60 sub-stepping with an accumulator; after stepping, drains contact-force events and
                            emits `impact` (below), throttled/deduplicated
addStatic(colliderDesc, kind="world") -> Collider      groups: WORLD, collides with everything; tagged
addBody(bodyDesc, colliderDesc, kind="prop") -> {body, collider}   groups: PROP; contact-force events enabled; tagged
tag(collider, kind), kinds  (Map collider.handle -> kind string, e.g. "world","crate","pot","bell","stone","vehicle")
raycast(origin{x,y,z}, dir{x,y,z}, maxToi) -> {toi, point, normal, kind} | null
dispose()
```
### vehicle (A) `createVehicle(ctx)` (async)
The player's auto-rickshaw: yellow/black tuk-tuk (3 wheels, canopy, headlight, handlebar, driver silhouette, brake/tail lights, mirrors, a little brass bell/horn, hanging marigold garland, "WEATHERMAN07" decal). Rapier `DynamicRayCastVehicleController`, tuned to be fun: grippy but drifty, snappy
steering, boost, can flip and self-right, jumps off ramps, floats/slows in water.
```
group (Object3D in scene), body (RigidBody)
state { speed (km/h, abs), speedMs, position(Vector3 body centre), forward(Vector3 horizontal unit), velocity(Vector3), yaw (rad, 0=-Z),
        grounded, drifting, boosting, boost (0..1 tank), steer (-1..1 actual), rpm (0..1), upsideDown, inWater, headlights(bool) }
update(dt, t, input.state)  before physics step      sync(dt, t) after (transforms, wheel spin, suspension, lights, smoke/dust/spray particles)
reset(pos?)                 upright respawn at pos or the last safe spot; also bound to events `input:reset`
addBoost(amount 0..1), impulse(vec3) (for boost pads / launchers), honk() (also on `input:honk`)
```
Emits: `vehicle:honk`, `vehicle:land {strength}`, `vehicle:boost {on}`, `vehicle:drift {on}`, `vehicle:splash {x,y,z,speed}`.
The vehicle may add a `SpotLight` headlight (no shadow). Meshes should `castShadow=true`.

### world (B) `createWorld(ctx)` (async)
Terrain + environment + everything static. Creates its own colliders via `ctx.physics.addStatic`.
```
heightAt(x,z) -> y               exact ground height incl. paths/steps if they are part of the heightfield (used by cam, props, zones)
waterLevel                       number | null
spawn {x,z,yaw}                  where the car starts (a cinematic spot with a view of the main gopuram)
zoneSlots[]                      >= 12 of {x,z,yaw,radius(6..9),name}; one per writeup, ordered as a nice tour; each at a distinct landmark
                                 (gopuram gate, mandapa, stepwell, cave temple, lotus pond, banyan ruins, bridge ...) with a flat-ish drivable floor
keepOut[]                        [{x,z,r}] circles where `interactions` must not place props (buildings, water, zone slots are added by them)
drivePaths[]                     [{points:[{x,z},...], width}] main roads/stone paths, for prop placement along them
bounds {radius}                  playable radius; make the boundary look natural (cliffs, dense jungle wall, river), with invisible collider ring as backup
update(dt,t), dispose()
```
Must feel like a **real place**: a dark-green overgrown monsoon jungle valley with a ruined temple city: a towering Dravidian gopuram
gateway (tiered, stucco figures suggested with geometry+vertex colour, saffron/ochre/vermilion), pillared mandapa halls with carved
pillars, Nagara shikhara temples, a symmetric stepwell (baoli) with water, a lotus pond with a stone pavilion, Nandi bull + elephant
statues, a rock-cut cave facade, torana arches, collapsed pillars, a rope/stone bridge over a river, banyan/peepal/palm/bamboo
clusters (instanced), vines, hanging lanterns & prayer-flag strings, diya lines along steps and paths (via `ctx.atmosphere.lamps.add`),
puddles, stone roads, distant misty hills + a far skyline silhouette. Terrain with gentle hills, roads you can drive fast on, a few
jumpable rises, and cliffs/walls to bounce off. Wet, mossy look (vertex colours/canvas noise textures, roughness variation).

### interactions (C) `createInteractions(ctx)` (async)
Everything you can touch/push/collect, plus the zone markers.
```
stats {collected, total}         HUD reads it
update(dt,t), dispose()
```
* **Zone markers** for every `ctx.zones[i]`: glowing rangoli/kolam floor disc (canvas-textured, animated), a lotus-lamp pillar of light (visible from afar through fog), a carved signboard/standing stele with the **post title** (canvas texture, readable); unvisited = bright pulsing, visited = calm and dim gold; react on `zone:enter` (petal burst, bell, light surge).
* **Pushables/physics toys** (Rapier dynamic bodies via `ctx.physics.addBody`): pyramids of clay pots (matka) that shatter into shards, towers of crates, a row of brass lotas, coconut piles, stone balls, tall stacks of tea cups, a wall of bricks, floating-lantern or balloon clusters, scattered marigold garlands...
* **Mechanisms**: a huge hanging temple bell and gongs that ring when hit (`bell` event, swing animation), ramps and jumps, boost pads (glowing lotus/arrow pads -> `ctx.vehicle.addBoost`), launchers, a seesaw or swinging bridge plank, lamp posts you can light by driving past (`lamp:lit`, add to `ctx.atmosphere.lamps`), collectible gold coins/marigolds/diyas arranged in trails and hidden spots (`collect`).
* Hidden delights (Bruno-style): a "do not enter" cow that moves slowly, a sleeping stray dog, a cricket bat and ball, a tiny shrine that plays a note when passed, an easter egg or two. Props near `ctx.world.keepOut` are forbidden. Use `ctx.world.heightAt`.
* Emit `prop:smash {kind,x,y,z}`, `bell {id,x,y,z,strength}`, `boost:pad {x,y,z}`, `lamp:lit {x,y,z}`, `collect {kind,x,y,z,count}`.
* Listen to `progress:reset` (reset visuals) and `cleared`.

### atmosphere (D) `createAtmosphere(ctx)` (sync, called with renderer/scene/camera ready)
Owns the **entire look**: this is what makes it Bruno-grade.
```
lamps.add({position:Vector3, color=0xffb347, intensity=1, distance=10, flicker=0..1, glow=true|size}) -> {set(on), setIntensity(v), dispose()}
      many (hundreds) lamps allowed: only the ~8 nearest the focus get real PointLights; all get an additive glow sprite / emissive bloom
state {storm 0..1, clearing 0..1, flash 0..1}                   read by audio/camera
flash(intensity=1)  setClearing(v 0..1; main calls every frame: 0 night storm -> 1 golden-pink dawn, rain fades, birds-eye light)
setQuality(level) resize(w,h) update(dt,t) render(dt) dispose()
```
Emits `lightning {intensity, distance, x, z}` at each strike (distance in meters; audio delays thunder). Responsibilities: tone mapping (ACES), sRGB output, procedural sky dome (gradient, stars, moon with halo, layered moving clouds that light up on lightning), exponential height-ish fog tinted by the sky, hemisphere + moon `DirectionalLight` with soft PCF shadows following the vehicle (ortho frustum ~70 m, texel snapping to avoid shimmer), procedural environment map (PMREM from a small procedural sky scene) for wet reflections, a rain system (camera-following streak particles with wind gusts, splash ripples near the focus, mist), lightning (cloud flash + a bolt mesh + light flicker, respecting `ctx.calm`), post-processing (EffectComposer: render -> bloom -> custom grade/vignette/film-grain/chromatic hint -> output; SMAA or FXAA; optional cheap SSAO-like faked via vertex AO is the others' job), adaptive quality that lowers pixel ratio / disables bloom on a sustained low frame rate (adjust `ctx.quality`), dawn transition with god-ray-ish glow. Use `scene.environment`, `scene.fog`, `scene.background` as needed. `renderer.shadowMap.enabled = true`.
Other modules set `castShadow/receiveShadow` on their meshes. Emissive materials (>1.0 intensity) should bloom.

### input / camera / ui (F)
```
input.state { throttle -1..1, steer -1..1 (positive = right), brake, handbrake, boost, honk, reset, look{x,y}, pause }   polled each frame
   keyboard (WASD/arrows, space = handbrake/drift, shift = boost, H = horn, R = respawn, Esc = pause menu, M = mute), gamepad (Gamepad API, analog), touch (see below)
   keyboard handlers must stopPropagation so the site's own shortcuts don't fire; emit `input:honk`, `input:reset`
cam { shake(strength 0..1), update(dt,t), focus(zoneOrNull) }   listens to `impact`, `vehicle:land`, `lightning`, `zone:enter`
ui { canvas, root, setLoading(p, text), show(), banner(text, ms), update(dt,t), dispose() }
```
* **Camera**: spring-damped chase cam behind/above the rickshaw, FOV widens with speed/boost, drifts sideways in slides, mouse/touch drag orbits temporarily then recentres, avoids terrain/props (raycast via `ctx.physics.raycast` + `world.heightAt`), cinematic intro (fly over the temple city down to the car), subtle shake, slow-mo/zoom nudge on zone discovery. `ctx.calm` -> much less motion.
* **UI** (DOM over canvas, black/yellow brutalist like the site: `--display` Anton, `--brush` Permanent Marker, `--mono`; CSS in `game.css`): loading screen (animated lamp/rain, progress, tips) -> title card "RAIN WORLD" with "press any key / tap to start" -> HUD: speedometer, boost bar, zone tracker ("3 / 8" with tiny pips, tap-to-hint), collectibles counter (`ctx.interactions.stats`), compass arrow to the nearest unvisited zone + distance, mini-map (canvas, shows zones/roads/car), discovery **card** on `zone:enter` (post title, summary, "read this writeup" link opening in a new tab, auto-hide) ; pause menu (resume, controls help, mute `ctx.audio.setMuted`, quality, respawn, reset progress -> `ctx.progress.reset()` + emit `progress:reset`, exit); final **"the storm has passed"** screen/banner on `cleared`; toasts/banners; accessible (focus trap, `aria-live`, buttons labelled, Esc closes).
* **Touch**: left virtual stick (steer + throttle/brake), right-side buttons (boost, drift, horn, respawn); no browser gestures (touch-action none); must be usable on a phone in landscape and portrait.

### audio (E) `createAudio(ctx)` (sync)
```
start() (idempotent; also auto-called on the first pointerdown/keydown), setMuted(bool) (persist in localStorage "weather-muted"), muted, update(dt,t), dispose()
```
100% WebAudio synthesis. Layers: **engine** (tuk-tuk 2-stroke putt-putt: pulse train + body resonance tied to `vehicle.state.rpm/speed`, load, boost whine), tyre-on-wet-ground hiss, drift squeal, rain bed (intensity from `atmosphere.state.storm`, fades with `clearing`), wind, **thunder** on `lightning` (delayed by distance/343 compressed, low rumble with crackle, panned), temple **bells** on `bell` (inharmonic partials, long decay, positional), **impacts** on `impact`/`prop:smash` by kind (wood thunk, clay-pot smash, brass clang, stone thud, metal scrape), **horn** (two-tone peep) on `vehicle:honk`, boost whoosh, splash, landing thump, UI chimes (`zone:enter` first time = a lovely temple-bell + shruti chord; `collect` = rising marimba/bell pluck pitched up along the streak), `cleared` = swelling dawn theme. **Ambient music**: soft tanpura drone (Sa-Pa-Sa-Sa) with sparse sitar/bansuri-like plucks in a raga (Bhairav or Yaman), slow and rainy, ducking under events; brighter when cleared. Use a master bus: compressor + gentle low-pass in the rain; stereo panning/gain by distance from the listener (the camera). No clicks/pops (always ramp params). Respect autoplay policy (resume the context on gesture). Low CPU.

## Events

| event | emitter | payload |
|---|---|---|
| `exit` | ui/input | - (main closes the game) |
| `input:honk`, `input:reset` | input | - |
| `impact` | physics | `{kind, other, strength 0..1+, speed, x,y,z}` (a contact involving the vehicle or a prop; throttled) |
| `vehicle:honk` `vehicle:land{strength}` `vehicle:boost{on}` `vehicle:drift{on}` `vehicle:splash{x,y,z,speed}` | vehicle | |
| `lightning` | atmosphere | `{intensity, distance, x, z}` |
| `zone:enter` | main | `{zone, first}` |
| `zone:exit` | main | `{zone}` |
| `cleared` | main | all zones visited |
| `progress:reset` | ui | after `ctx.progress.reset()` |
| `prop:smash` `bell` `boost:pad` `lamp:lit` `collect` | interactions | see above |

## Additions (round 2)

### world (B) must also provide
* **Waterfalls** (at least 2, one big one framing a temple): a cliff with layered animated water sheets (shader/scrolling canvas texture, foam, bloom-friendly highlights), a churning plunge pool with spray/mist particles, a stream/river that continues downstream under the bridge; export `world.waterfalls = [{x,y,z,strength 0..1,width}]` (audio plays positional falling-water from these). Water shallow enough to wade? Not needed; river banks are walls/cliffs except at a ford.
* **More temples**: several additional distinct temples (e.g. a Hoysala star-plan temple, a hilltop shikhara reached by a stepped road, a cave shrine behind the waterfall, a small roadside shrine with a red-painted lingam/trident and bells, a lotus-pond pavilion). Every zone slot sits at a distinct landmark.
* **Flowers everywhere (instanced, gently swaying in the wind)**: marigold beds and garlands (saffron/yellow), lotus on ponds and in the stepwell, jasmine and hibiscus bushes, bougainvillea (magenta) spilling over walls, frangipani trees, pink oleander along roads, wildflower meadows with fireflies; flowers should glow slightly in lamp light (emissive hint) so they pop against the dark.
* `world.walkPaths[]`: `[{points:[{x,z},...], width}]` pedestrian-friendly paths and plazas (can be the same as `drivePaths` plus footpaths, temple courtyards, ghats) for the life agent.

### life (G) `createLife(ctx)` (async)
```
update(dt,t), dispose()
```
Pedestrians and animals that make the world feel inhabited, chunky and charming in the same toy-like style: devotees with oil lamps and flower plates, women in colourful saris carrying brass pots, a sadhu with a staff, a priest ringing a hand bell, a tea vendor (chaiwala) at a stall with a steaming kettle, kids playing with a ball, a man under a big umbrella, cyclists/bullock cart on the road. Animals: cows (resting and wandering, shove gently), stray dogs (wake, trot, bark), langur and macaque monkeys on temple walls that jump around, peacocks that fan their tails, goats, a temple elephant (decorated, sways, trumpets), frogs near ponds, koi/fish and lotus in ponds, bats at dusk, egrets/birds that burst away when the car comes, butterflies and fireflies. Use the world's `walkPaths`, `heightAt`, `keepOut`; spread them out so the world is alive but not crowded; use instancing/pooling and a simple LOD/sleep (animate only near the camera). They react to the car: look up, step aside/hop out of the way, wave, flee, shout (speech bubbles with short comedic text), never injured; if hit by the car they are bumped away comedically (ragdoll-lite, then get up), never gore. Everything is low-poly stylised, no realistic faces. Emit `life:sound {kind, x, y, z}` with kind in `cow, dog, monkey, peacock, goat, elephant, bird, frog, yelp, laugh, bell` (audio synthesises them) and `life:bump {kind,x,y,z}` when the car hits something alive.

### audio (E) also
* **Rain sound is selectable** (the owner will choose later): `audio.rainPresets = [{id,label}]` e.g. off, drizzle (soft airy patter), tin roof, jungle downpour, distant rain + thunder only; `audio.setRain(id)`, `audio.rain` (current id), persisted in localStorage `weather-rain`; default `drizzle` and *quiet*. The pause menu (F) shows a selector with a short preview when changed.
* Positional **waterfall** roar/spray from `ctx.world.waterfalls` (volume/low-pass by distance to the camera), and animal/pedestrian voices on `life:sound` (cow moo, dog bark, monkey chatter, peacock cry, goat, elephant trumpet, bird chirps, frogs, child laugh, yelp), all positional, rate-limited, soft.

### ui (F) also
* Pause menu has a "rain sound" selector bound to `ctx.audio.rainPresets/setRain/rain` (hide it if `ctx.audio.rainPresets` is missing).

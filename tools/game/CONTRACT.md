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
| **G: life (pedestrians + animals + pandits)** | `life.js`, `life-*.js` |
| **H: show (Ramlila: colossal Ravana + Ram, arrow, fireworks)** | `show.js`, `show-*.js` |
| **J: player (on-foot character + hop-in/out of the rickshaw)** | `player.js`, `player-*.js` (+ the cross-module `ctx.focus` refactor, see round 6) |
| **I: arena (the two story fights on the plinths)** | `arena.js`, `arena-*.js`, `life-cameo*.js` (+ the arena lines in `main.js`, and monkey perch exclusion in `life-animals.js`) |
| integrator (main session) | `main.js`, `config.js`, `events.js`, `progress.js`, this file |

## Conventions

* Meters, seconds, +Y up. Car faces **-Z at yaw 0**: `forward = (-sin yaw, 0, -cos yaw)`. World spans a circle of radius `WORLD_RADIUS`=150 around (0,0).
* `import { GROUP, groups, ALL, WORLD_RADIUS, PALETTE } from "./config.js"`. Rapier collision groups: `GROUP.WORLD|VEHICLE|PROP|SENSOR`, `groups(member, filter)`.
* `ctx.THREE`/`ctx.RAPIER` are provided; you may also `import * as THREE from "three"` / addons from `"three/examples/jsm/..."` (same bundle copy).
* Palette (dark theme): ink `#0a0a0a`, accent yellow `#ffd60a`, saffron `#ff8a1f`, vermilion `#c2271a`, cream `#efe9d6`, weathered stone `#6b6558`, moss `#2c3a24`. Warm lamp light (about `#ffb347`) vs cool moon (about `#8fa6d6`).
* Factories are called in this order and may use any `ctx` field created **before** them at construction time (later fields exist by the first `update`):
  `ui` -> renderer/scene/camera -> `physics` -> `atmosphere` -> `world` -> (`zones` built by main) -> `vehicle` -> `interactions` -> `life` -> `show` -> `input` -> `cam` -> `audio`.
* Frame order (main.js): `input.update` -> `vehicle.update` -> `physics.step` -> `vehicle.sync` -> `world.update` -> `interactions.update` -> `life.update` -> `show.update` -> zone checks -> `atmosphere.update` -> `audio.update` -> `cam.update` -> `ui.update` -> `atmosphere.render`.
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

## Additions (round 3): time of day and weather clock

`ctx.clock` (integrator-owned, `src/clock.js`, created first, updated every unpaused frame) is the single source of truth for time of day and weather.
Nobody else mutates time or weather except through its methods. It persists in localStorage `weather-clock`.

```
hour (0..24 float)  day  mode ("cycle"|"fixed")  cycleMinutes (3|6|12|24|48 real minutes per 24 h, default 12)
phase (id: midnight|dawn|morning|noon|afternoon|sunset|evening|night)  phaseLabel  timeString "HH:MM"  lapsing (bool, fast-forward in progress)
weatherMode ("auto"|clear|cloudy|drizzle|storm|fog)  weather (discrete target id)
rain cloud fog lightning wind        smoothed 0..1 values (ease ~6 s towards the weather's target): USE THESE for visuals/audio, not the id
sunDir moonDir (THREE.Vector3 unit vectors towards the bodies; +X east, -Z north, Y up)  sunElev (-1..1)
daylight 0..1   twilight 0..1 (peaks at sunrise/sunset)   night 0..1 (deep dark)   overcast 0..1 (clouds+rain dimming)   lampLevel 0..1 (1 = every lamp fully on)
PRESETS [{id,label,hour,from}]   WEATHERS [{id,label}]
setHour(h, instant=true)  setPreset(id, lapseSeconds=0)  setMode(m)  setCycleMinutes(m)  setWeather(idOr"auto")  timeLapseTo(hour, seconds)  celebrate()
```
Events: `clock:phase {phase,label,hour}` (on every phase change), `clock:weather {type}`, `clock:set {hour|mode}` (a manual change).
First visit starts at 22:30 in a storm (the original look); later visits resume the saved hour.
Finishing every writeup calls `clock.celebrate()`: the weather clears and the clock time-lapses to sunrise in 14 s, then time keeps flowing (the old separate "clearing" dawn is replaced by this; `atmosphere.setClearing` is still called with 0 and may be ignored; `atmosphere.state.clearing` should now mean "bright and calm" = `daylight * (1 - rain)`).

Who does what for round 3:
* **atmosphere (D)**: drives the whole look from `ctx.clock`: sun/moon arcs and light colour/intensity, sky gradient per phase (midnight deep blue + stars + big moon, dawn pink-gold with mist, morning fresh bright blue-gold, noon high crisp sun, afternoon warm, sunset orange-crimson with long shadows, evening purple-indigo with first stars and lamps, night), cloud cover, fog colour/density, rain and lightning from `clock.rain/lightning/wind` (storm weather = the old look), env map regeneration (throttled), shadow direction from the sun by day and the moon by night, bloom/grade per phase, lamp pool scales all lamps by `clock.lampLevel` (glow sprites + real lights), smooth transitions with no pops.
* **audio (E)**: ambience follows the clock: birds in the day (more at dawn), crickets/frogs at night, owls at midnight, a temple bell at dawn and at sunset (arati), distant thunder only with `clock.lightning`, rain bed from `clock.rain` (the rain preset still applies), wind from `clock.wind`, music mood by phase (brighter by day, softer at night). Never louder than now.
* **ui (F)**: a clock widget in the HUD (digital time, phase name, sun/moon and weather icons), a "time and weather" section in the pause menu (play/pause time, speed, 8 time presets, a 24 h scrubber, weather buttons incl. Auto) bound to the `ctx.clock` setters, a banner on `clock:phase` ("sunset"), minimap/compass readable in daylight.

## Additions (round 4): pandits, the Ramlila show, hold-F fast forward

Owner's direction: this is the seed of a long-term **mythological city of real South Indian temples** (e.g. a huge meditating Shiva by the sea like Murudeshwar), so the map will grow much larger later. Keep new code data-driven and the world size a parameter (`WORLD_RADIUS` in config.js is not final); no hard-coded assumptions that the world is 150 m wide. Everything below is reverent, stylised, chunky and toy-like, never mocking.

### Writeups come from pandits (replaces the glowing flower rangoli)
The writeup zones must no longer look like glowing flower discs. At each zone a **pandit** (a priest-scholar) near the temple hands you the writeup:
* **interactions (C)**, in `interact-zones.js`: remove the rangoli/kolam disc and flower look. Each zone becomes a small scholar's station: a carved stone lectern (vyasa peetham) on a low platform with a lit lamp, the existing title stele/plate, a glowing palm-leaf manuscript bundle on the lectern (dim and calm once visited), a slim warm beacon so players can still spot stations from afar (much subtler and narrower than the old light pillar, no flower petals), and a diya ring. Expose `ctx.interactions.zoneAnchors[i] = { pandit: {x,y,z,yaw}, lectern: {x,y,z} }` (pandit stands behind the lectern, `yaw` = facing the approach, i.e. away from the landmark). Keep `zone:enter`/visited/`cleared` reactions (light surge yes, flower burst no: use sparks/lamp flares).
* **life (G)**: spawn one **pandit** per zone at `zoneAnchors[i].pandit` (white dhoti and angavastram, tilak, sacred thread, shaved head with a sikha or turban, beard, round glasses for a couple of them, holding a palm-leaf manuscript; each with a different robe accent colour and a name like "Pandit Shastri"). Animations: idle reading and nodding, looks up and steps forward with a namaste when the car approaches (within about 22 m), holds the manuscript out and says a short line in a speech bubble when the car enters the zone (`zone:enter`, e.g. "Namaste! A writeup for you, beta", "Take it, take it, it is a good one", "Mind the kernel, beta") and blesses you with raised palm on first discovery, then a calmer nod on revisits; after `cleared` he joins the cheering. Emit `life:sound {kind:"pandit"}` for murmured chanting/greetings. Never movable obstacles: the pandit is a sensor, the lectern is a static collider.
* **ui (F)**: the discovery card header should say a pandit hands you the writeup (use `zone.post` plus the pandit's name if `ctx.life.pandits?.[i]?.name` exists), instead of "NEW WRITEUP FOUND"; the HUD tracker/compass wording can stay "writeups".

### The Ramlila arena (world B) and the show (show agent H)
* **world (B)**: carve a flat, drivable **Ramlila maidan** in the city, visible from the main avenue: radius at least 60 m, two stepped stone plinths (about 16 m wide, 3 m tall, with steps, lamp rows and marigold garlands, static colliders only on the plinths) about 60 m apart facing each other, a low surrounding wall/bleachers/market stalls and fairy lights, with paths in and out for the car. Export `world.arena = { x, z, yaw, radius, ravana: {x, z, yaw}, ram: {x, z, yaw}, plinthTop: y }` (`yaw` = car-forward convention; ravana faces ram and vice versa) and add the arena to `keepOut` (but leave the open ground drivable). Relocate or trim any existing scenery that collides; you may move things, keeping every zoneSlot valid.
* **show (H)**: `createShow(ctx)` (async) builds two **colossi of the same height (about 34 m including the plinth is not counted: figures 30 to 34 m tall)**, standing on the plinths, **non-interactable** (no colliders on the figures):
  * **Ravana**: ten heads in a fan (central head largest, crowned, fierce painted faces: ochre, red, green, blue, each with big moustaches, bulging eyes with emissive pupils), twenty arms holding weapons (mace, sword, trident, bow, shield, axe, spear, discus), ornate armour, gold jewellery, dhoti, blazing bloom-friendly lamp accents. Idle animation: slow breathing, heads turning slightly, eyes flickering, arms swaying.
  * **Ram**: blue-skinned, crowned (mukut), calm face, jewellery, yellow dhoti, quiver, a huge bow (kodanda), archer's stance. Idle: calm breathing, flowing garments.
  * **The show loop**: auto-starts when the clock enters the `evening` phase (and may be replayed with `ctx.show.play()`; also play once shortly after the player first drives into the arena if it has not played in the last ~4 real minutes; never overlap itself): Ram draws the bow, a giant flaming arrow flies in a graceful arc (trail, light) and hits Ravana's chest, Ravana ignites (animated fire shaders, sparks, smoke), each head bursts in turn into fireworks, the figure collapses in a tower of flame and embers, then **fireworks fill the sky over the whole city** (peony, willow, ring, crackle, palm, multi-colour, launched from around the arena and the city, up to about a minute), and the effigy is restored (fading back from the embers over about 20 s). During the day show smaller bursts or skip the fireworks glow gracefully (they still must look fine at dusk, the intended time).
  * Events: `show:start`, `show:arrow {x,y,z}`, `show:ignite {x,y,z}`, `show:burst {x,y,z,color,size}` (audio plays a delayed boom by distance), `show:collapse {x,y,z}`, `show:end`. Show a ui banner when it starts ("Ramlila: Ram and Ravana"). Real lights: only via `ctx.atmosphere.lamps.add` (a fire needs a flickering lamp, moving: re-use handles by `setIntensity`; flashes for bursts may be faked with additive sprites). Performance budget: each figure at most about 120k triangles, use instancing for repeated parts (arms, crowns, jewellery), fireworks as a pooled `Points` system (at most about 8000 particles) with additive blending and fog off, sleep entirely when far from the camera (still update the schedule).
* **audio (E, after the clock work)**: bow twang, arrow whoosh, fire roar/crackle (positional), firework launch whistle + delayed boom + crackle, a cheering crowd, conch (shankh) at the start and end, dhol drum rhythm during the burning, all from `show:*` events (positional where it makes sense, quiet and rate-limited).

### Hold F
`clock.fast` is set by input while F is held (a day in about 20 s); `clock.lapsing` is true while fast-forwarding or time-lapsing, so UI/audio treat both alike.

## Additions (round 5): the story fights on the two plinths

The owner's backup game (now merged from origin/main) has a gladiator **colosseum** (`arena.js`, `arena-*.js`) with two scripted slapstick matches: *Modi vs Rahul* (`neta`, cartoon comedy brawl with corner advisors) and *Krishna vs Kamsa* (`mathura`, from Bhagavata Purana 10.42-44 with invented dialogue). Its ring constant is now `COLOSSEUM` in world-layout.js (it used to be called `ARENA`, which clashes with the Ramlila maidan's `ARENA`).
Decision: **both plinths of the Ramlila maidan become fight stages at the same time**: the **west plinth hosts Modi vs Rahul, the east plinth hosts Krishna vs Kamsa** (each plays its own match continuously, one bout after another, as in the backup). The monkeys that used to scuffle on the plinths are gone from there. The **Ravana and Ram colossi move to new, taller plinths at the two ends of the maidan** so the arrow flies over the whole field; world (B) provides them, show (H) stands the figures on them.
* `world.arena` gains `stages: [{id:"neta", x, z, yaw, top, w, d}, {id:"mathura", ...}]` (the plinth tops, `yaw` = car-forward convention, facing the avenue), and `ravana` / `ram` now point at the NEW colossus plinths (x, z, yaw, top).
* The old meadow colosseum (`COLOSSEUM`) is removed (its foliage clearing and keepOut too).
* The arena module exposes `ctx.arena = { update(dt), frame(dt), stages: [...], leave(), dispose() }` where each stage can also be addressed by id; ringside camera: when the player parks within ~22 m of a stage the camera goes ringside (as in the backup), leaving on drive-away or X; with two stages the nearest wins.
* All political comedy stays affectionate slapstick; keep the scripts and dialogue as the owner wrote them (only staging/visual/engineering changes are in scope). Note for the record: the backup resolves the neta bouts with a fixed 75% / 25% weighting (`MODI_ODDS`); keep it as a clearly named constant at the top of the file and do not change its value.

## Additions (round 6): the player walks; the rickshaw becomes a ride; writeups are people not blocks

Owner feedback: (1) pedestrians walk across the fight stages (keep every NPC off both stage plinths and their ringside area); (2) Ravana and Ram must be redesigned after real research into their traditional iconography (reverent, accurate, but still our chunky toy style); (3) the writeup stations are obstacles that block the car: remove all blocking stations (platforms, ramps, lecterns, lamp stands, steles with colliders): a writeup is now **just a pandit standing there**, a walking-through-able person, with at most tiny non-colliding dressing (a flat glowing manuscript/diya on the ground or floating, no collider); (4) **the player is a walkable character**, and a button switches to the rickshaw, which is faster.

### The player (agent J) and `ctx.focus`
* New module `player.js` (+ `player-*.js`), created after the vehicle: `ctx.player = { state:{mode:"foot"|"drive", position, forward, velocity, speed, yaw, grounded, running, jumping...}, toggle(), setMode(m), update(dt,t,input.state), sync(dt,t), dispose() }`. Order in the frame loop: `player.update` with the vehicle update (before the physics step) and `player.sync` after it.
* `ctx.focus` (defined in main.js by J; shape-compatible with `ctx.vehicle.state`: `position` (Vector3), `forward`, `velocity`, `speed` (km/h), `speedMs`, `yaw`, `grounded`, `mode`) always points at the active actor. Every module that means "where the player is" must use `ctx.focus` instead of `ctx.vehicle.state`: zone checks in main.js, atmosphere focus for shadows/rain/lamp pool, camera, arena ringside logic, life agents sensing "the car", pandits stepping out, show first-visit trigger, audio listener, etc. Modules that are about the car itself (engine sound, vehicle fx, speedometer) keep `ctx.vehicle`. J does this refactor across files (minimal edits, keep behaviour) since all other agents are idle.
* Walking: a Rapier `KinematicCharacterController` (capsule collider, collides with WORLD|PROP, autostep about 0.4 m, climbs slopes to about 50 degrees, snaps to ground, can shove light props), camera-relative movement with WASD/arrows/stick, Shift, gamepad B/RB or a fully pushed stick = run (about 2.4 m/s walk, 8 m/s run), Space = jump (about 1.1 m high), no wall-clip, can wade shallow water (slower, splash events) but not go into deep water, never leaves the world bounds. An ordinary young person (src/player-mesh.js: one skinned mesh per material; blue check shirt, jeans, white sneakers, shoulder bag, short dark hair; casts a soft light at night via `ctx.atmosphere.lamps`), animations: idle, walk, run, jump, fall/land, hop-in, step-out, wave (a key such as Z waves/greets; pandits reply).
* Switching: key **E** (touch: an on-screen button, gamepad: Y), on foot: if the rickshaw is within about 15 m the character runs/hops to it and gets in (about 0.6 s); farther away it is **summoned**: it appears beside the player with a dust poof and a horn peep (via `vehicle.reset(pos)` or a new `vehicle.summon(pos, yaw)`), then the player gets in; in the rickshaw, E hops out beside the driver's side and the rickshaw brakes and stays parked (engine off, headlights per clock, not driven, handbrake on, input ignored, engine sound silent). The game starts **on foot**, next to the parked rickshaw at the spawn, with a hint "Press E: hop in the rickshaw". Modes are saved only for the session.
* Camera (camera.js is F's file, J may edit it): on-foot chase camera closer and lower, FOV constant, slower recentre, mouse/touch orbit as now, smooth transition when switching; intro fly-in still starts the game.
* Input/UI (J may edit input.js, ui-hud.js, ui-kit.js minimally): E toggles, Space jumps on foot (it is drift in the rickshaw), Shift runs on foot (boost in the rickshaw), H waves/horn; touch: add jump/switch buttons when on foot; the speedometer and boost bar hide on foot (a small compass/prompt stays); show a contextual prompt near the rickshaw ("E: hop in"); controls list updated (title card and help).
* Audio (J may edit audio.js/audio-drive.js minimally; keep levels quiet): footsteps on wet cobble/mud/grass/wood by surface (`world.surfaceAt` if it exists, else height/zone heuristic), jump and land, rickshaw engine silent while parked, the hop-in/out thump, event `player:mode {mode}`.
* Life: people and animals react to the walker like they did to the car (look, greet, step aside) but with smaller radii; kids/dogs may follow a walking player; pandits greet; cameo characters keep working. The walker should be able to talk to a pandit simply by standing within the zone radius (that is what triggers the writeup card).
* Zones: `checkZones` in main.js uses `ctx.focus.position` (the walker can trigger writeups on foot; radius about 4 m for a pandit).

### Writeup = pandit only (agent C)
Remove from interact-zones.js every blocking object: platform, ramp, lectern, lamp stands, stele colliders. A zone shows only: the pandit (life agent), a non-colliding soft glow/diya or manuscript hovering just above the ground (optional), and a slim fading light beam. No static colliders anywhere in or around the zone floor. Keep the title as a floating speech bubble/sign above the pandit (non-colliding, billboard) or inside the card only. Expose `zoneAnchors[i].pandit` as before (drop `lectern`/`platform` or make them point at the pandit). `zone:enter` radius should be about 4.5 m for walking use but zones keep `radius` for the HUD; main.js sets the trigger radius from `zone.radius` (J keeps it consistent).

### NPCs off the stages (agent G)
`world.arena.stages` (plinth tops) plus a 6 m apron in front of each are forbidden to walking NPCs, cameos, animals, kids and spectators (the spectators stay on the bleachers/ground behind the barrier), including paths crossing the maidan: reroute/clip the walk paths around the stages, remove any NPC currently inside, and keep it enforced at runtime (an agent that ends up inside is pushed out or teleported to its nearest allowed spot while off-camera).

### Ravana and Ram redesign (agent H)
Research first (WebSearch via ToolSearch; look at Ramlila/Dussehra effigies, Ravana in classical and Kerala/Odissi/Chhau, temple sculpture, Raja Ravi Varma paintings, modern illustrations; Ram's canonical iconography: dark-blue/cloud-coloured skin, serene lotus eyes, jewelled kirita-mukuta, Vaishnava tilak, kundala earrings, vaijayanti garland, keyura armlets, yellow pitambara, bow Kodanda and quiver, alidha archery stance, halo; Ravana: ten heads in the traditional arrangement with the main head central and others in rows or fan, twenty arms with the traditional weapons, ornate crowns, heavy moustaches, gold armour, the Shiva-lingam devotion detail optional, the donkey head on top in some effigy traditions (decide and justify)). Then redesign both figures to be recognisable, dignified (Ram) and imposing (Ravana), better proportioned and better crafted than the first pass, keeping the show sequence, API and budgets.

## Additions (round 7): story mode

Owner's words: "instead of an auto I want a playable character with controls and I can hop on to the rickshaw at the press of a button",
"add more depth like talking to pedestrians and having a story to play and have interactables kind of like a mission",
"research properly and make it look and sound complete". Round 6 (the walking player) is part of this and is binding.

`main.js` is already wired and every new module exists as a working stub: replace your stubs, keep the factory names.
The repo is at `~/weatherman-07.github.io` inside WSL (distro kali-linux). Windows path for Read/Edit/Write:
`\\wsl.localhost\kali-linux\home\Wixter07\weatherman-07.github.io\...`. Shell from Git Bash:
`MSYS_NO_PATHCONV=1 wsl.exe -e bash -lc 'cd ~/weatherman-07.github.io/tools/game && npm run build -- --dev'`.
(This replaces the `/home/bob/...` path above.)

Rules: rules 1-8 above apply. In addition: do not use the Browser pane (the integrator play-tests), do not start servers,
do not run git commands that change anything, do not edit `main.js`, `config.js`, `events.js`, `progress.js` or this file.
If the build fails inside a file you do not own, wait and retry. No real politicians in any new material.
Religious and historical figures are treated with respect. All dialogue and story text is original writing.

### Ownership (round 7)
| Agent | Owns |
|---|---|
| player | `player.js`, `player-*.js`; the `ctx.focus` refactor and minimal edits in `input.js`, `camera.js`, `ui.js`, `ui-hud.js`, `ui-title.js`, `ui-menu.js`, `ui-kit.js`, `game.css`, `vehicle*.js`, `atmosphere.js`, `atmo-*.js`, `arena.js`, `show.js`, `interact-*.js` |
| dialogue | `prompts.js`, `dialogue.js`, `quest-ui.js`, `ui-map.js` (objective marker only) |
| story | `story.js`, `story-*.js` |
| people | `talk.js`, `talk-*.js`, `life.js`, `life-*.js` (including the `ctx.focus` changes and reactions to the walker inside life) |
| sound | `audio.js`, `audio-*.js` (including the `ctx.focus` changes inside audio) |

### ctx.focus and ctx.player (agent player)
`ctx.focus` (getter in main.js) is `ctx.player.state` on foot, else `ctx.vehicle.state`. Use it wherever "where the player is" is meant;
it may be undefined during construction. `ctx.player = { state:{mode:"foot"|"drive", position, forward, velocity, speed, speedMs,
yaw, grounded, running, jumping, inWater}, vehicleInput(input) -> the input the rickshaw should get (parked: handbrake, no throttle),
toggle(), setMode(m), teleport(x,z,yaw), lock(reason) / unlock(reason) (freeze walking for cutscenes), update(dt,t,input), sync(dt,t), dispose() }`.
Player also locks itself while `ctx.dialogue.active`.

### Keys and input events (agent player owns input.js)
E = hop in / out of the rickshaw (gamepad Y, touch button). Q = talk / use (`input:interact`; gamepad X on foot, touch button).
J = journal (`input:journal`). Space jumps on foot. Shift runs on foot. H waves on foot (`player:wave`).
While `ctx.dialogue.active`: movement, horn, respawn and pause are suppressed and input.js emits instead
`input:advance` (Q, Space, Enter, gamepad A), `input:choice {index}` (keys 1-4), `input:nav "up"|"down"` (arrows, W/S, d-pad),
`input:back` (Esc, gamepad B). While the journal is open (`ctx.questUI.open === true`): same nav/back events, `input:journal` closes.
Never use e.key "q"/"e" for anything else. F stays hold-to-fast-forward.

### ctx.prompts (agent dialogue)
`add({ id, position: Vector3|{x,y,z}|()=>pos, radius=2.6, label: string|()=>string, priority=0, when?:()=>bool, modes=["foot"],
onUse:()=>void }) -> { remove() }`. `current` = the best entry in range of `ctx.focus` (priority, then distance) or null.
It draws the on-screen "[Q] <label>" prompt (and a touch button), listens to `input:interact`, hides while a dialogue,
the pause menu or the title is up. Label examples: "talk to the chaiwala", "ring the bell", "read the stone".

### ctx.dialogue (agent dialogue)
`start(script) -> Promise<{end, cancelled}>`; `script = { start:"a", nodes:{ a:{ who:"Chaiwala", voice:"man", text:"..." | ["page 1","page 2"] | ()=>string,
choices:[{ text, next, do?:()=>void, when?:()=>bool }], next:"b", do?:()=>void }, ... } }`. A node with neither choices nor next ends it.
`do` runs when the node is shown (node) or when the choice is picked (choice). `say(who, lines, voice) -> Promise`. `active`, `cancel()`.
`voice`: "man" | "woman" | "child" | "elder" | "mystic" | "villain".
Emits `dialogue:open {who}`, `dialogue:line {who, voice, text}`, `dialogue:picked {index}`, `dialogue:close`.
Calling start() while active returns `{end:null, cancelled:true}` without disturbing the open conversation.

### ctx.story (agent story) and quest UI (agent dialogue)
`ctx.story = { objective: {title, text, x, z} | null (x,z may be null), journal() -> {chapters:[{title, done, active, steps:[{text, done}]}],
clues:[{title, text}]}, busy(entity?) , update, dispose }`. Progress persists in localStorage `weather-story`; `progress:reset` resets it.
Emits `story:objective {title,text,x,z}|null` on every change, `story:toast {title, text}` (mission started / complete),
`story:mission {id, state:"start"|"step"|"complete"|"fail"}`, `story:clue {id}`, `story:item {id}`,
`story:cue {mood:"calm"|"mystery"|"danger"|"triumph"}`, `story:sfx {name, x, y, z}` with name one of
bell, conch, lamp, lock, unlock, paper, coin, splash, thunder, whisper, reveal, fail, dig, stone.
quest-ui.js shows the objective tracker (with distance and direction), toasts, the journal and the minimap marker.
The story draws its own in-world marker over the objective.

### Events the player emits (the sound agent listens)
`player:step {surface:"stone"|"mud"|"grass"|"wood"|"water", running, x,y,z}`, `player:jump`, `player:land {strength}`,
`player:mode {mode}`, `player:summon`, `player:splash {x,y,z}`, `player:wave`.

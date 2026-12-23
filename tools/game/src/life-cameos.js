// Cameo characters (owner: life agent): named walkers who behave like any pedestrian but have their own look, lines and,
// optionally, a small effect. Each entry is:
//   { id, def, create?(env, agent) -> { update?(dt), dispose?() } }
// def takes the same fields as the DEFS in life-people.js, plus:
//   opts.extra({ b, M, G, E, hips, torso, head, shL, elL, shR, elR, hipL, hipR, handL, handR })  add parts / joints to the rig
//   palette    colour tokens that override the random pedestrian palette
//   scale      size multiplier
//   poseHold   arm pose ("staff", "plate", ...) when it differs from the built-in prop in opts.hold
//   pose(agent, rot, dt)   adjust joint angles after the shared posing
import netas from "./life-cameo-netas.js";
import sherlock from "./life-cameo-sherlock.js";
import chanakya from "./life-cameo-chanakya.js";

export const CAMEOS = [...netas, ...sherlock, ...chanakya];
for (const c of CAMEOS) c.def.chatty = true;

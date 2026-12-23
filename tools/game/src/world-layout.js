// World layout: one place for every position, road, terrace, channel and zone slot so the terrain, structures and foliage agree.
// +x east, -z north. Water level is 0 everywhere (river, pond, stepwell, plunge pools); dry land stays above ~0.9.
import { sstep, faceYaw } from "./world-util.js";
// yaw for structures built with their front on local +z: after place(x,y,z,yaw) local +z points at the target
const facePlus = (fx, fz, tx, tz) => Math.atan2(tx - fx, tz - fz);

export const WL = 0;
// ---- WORLD EXTENTS (the one place): terrain grid and playable radius. Rim, far hills, jungle and ring collider all derive from these. ----
const GN = 256, GCELL = 1.25;
export const GRID = { N: GN, cell: GCELL, half: GN * GCELL / 2 };      // terrain grid: N cells of `cell` metres, centred on the origin (collider, mesh, depth/flow textures follow)
export const BOUNDS = 148;                                            // playable radius (invisible ring collider, minimap, props)

// river centre line z(x) and half width. The river is born at the west waterfall (x < xEnd is a separate channel) and leaves east.
export const RIVER = { z0: 33, a1: 7, k1: 0.026, a2: 2.4, k2: 0.07, ph2: 1.0, xEnd: -110 };
export const riverZ = (x) => RIVER.z0 + RIVER.a1 * Math.cos(x * RIVER.k1) + RIVER.a2 * Math.sin(x * RIVER.k2 + RIVER.ph2) * sstep(14, 50, Math.abs(x));
export const riverHalfW = (x) => 6.4 - 2.0 * Math.exp(-(((x + 84) / 13) ** 2)) - 1.5 * Math.exp(-(((x - 47) / 11) ** 2)) + 1.0 * Math.exp(-(((x - 125) / 28) ** 2));
export const riverDist = (x, z) => { const s = (riverZ(x + 0.5) - riverZ(x - 0.5)); return Math.abs(z - riverZ(x)) / Math.sqrt(1 + s * s); };

// the boxing arena (arena.js): a flat meadow south of the river, kept clear of plants, people and props
export const COLOSSEUM = { x: -50, z: 66, r: 18 };

// ---- landmarks (centre x,z; y is the ground level of the plateau they stand on) ----
export const L = {
  spawn: { x: 0, z: 90, yaw: 0, y: 4.6 },
  plaza: { x: 0, z: 10, r: 15, y: 2.3 },
  bridge: { x: 0, z0: 27.5, z1: 52.5, y: 2.45, w: 8 },
  gopuram: { x: 0, z: -48, y: 3.4, w: 38, d: 16 },
  compound: { x0: -62, x1: 62, zf: -48, zb: -146, y: 3.4 },
  mandapa: { x: 0, z: -84, w: 26, d: 16, y: 3.4 },
  shikhara: { x: 0, z: -130, w: 30, d: 24, y: 5.0 },
  colonnade: { x: 38, z: -86 },
  tower: { x: -80, z: -50 },
  cave: { x: -90, z: -90, yaw: 0, y: 3.2 },
  stepwell: { x: -88, z: -22, half: 14, y: 5.0, floor: -2.3 },
  banyan: { x: -38, z: 22 },
  pond: { x: 80, z: 4, r: 13, island: 6.8 },
  hill: { x: 90, z: -74, y: 11 },
  ghat: { x: 22, z: 55 },
  ropeBridge: { x: -84, z0: 21, z1: 41.5, y: 2.9 },
  torana: { x: 44, z: 76 },
  hoysala: { x: -108, z: 9, yaw: 0 },
  roadShrine: { x: 78, z: 72, yaw: 0 },
};
L.cave.yaw = facePlus(L.cave.x, L.cave.z, -66, -72);
L.hoysala.yaw = facePlus(L.hoysala.x, L.hoysala.z, -90, 14);
L.roadShrine.yaw = facePlus(L.roadShrine.x, L.roadShrine.z, 66, 68);
const caveBack = [-Math.sin(L.cave.yaw), -Math.cos(L.cave.yaw)];
export const CAVE_CENTRE = { x: L.cave.x + caveBack[0] * 7, z: L.cave.z + caveBack[1] * 7 };

// ---- Ramlila maidan: a flat rounded-rectangle field straddling the main avenue (data-driven: everything below derives from ARENA) ----
// axis = unit vector from Ravana's plinth to Ram's (car-forward convention: forward = (-sin yaw, -cos yaw)); half length along the axis, half width across.
export const ARENA = { x: 0, z: -9, yaw: -Math.PI / 2, halfL: 60, halfW: 25, corner: 9, floor: 2.4, plinthOff: 30, plinthW: 16, plinthD: 12, plinthH: 3.0, steps: 5,
  colU: 50, colV: -17, colW: 16, colD: 12, colH: 6.0, colSteps: 10 };   // colossus plinths: u = +-colU along the axis, v = colV across (the north corners, clear of every gate)
const arenaAxis = [-Math.sin(ARENA.yaw), -Math.cos(ARENA.yaw)];
export const ARENA_AXIS = { ax: arenaAxis[0], az: arenaAxis[1], px: -arenaAxis[1], pz: arenaAxis[0] };     // axis and its perpendicular (the plinths' width direction)
export const ARENA_ROT = Math.atan2(Math.cos(ARENA.yaw), -Math.sin(ARENA.yaw));                              // rect rotation for the terrain sdf (local +x = axis)
export const arenaAt = (u, v) => ({ x: ARENA.x + ARENA_AXIS.ax * u + ARENA_AXIS.px * v, z: ARENA.z + ARENA_AXIS.az * u + ARENA_AXIS.pz * v });  // arena frame -> world
export const plinthTop = ARENA.floor + ARENA.plinthH;           // top of the two stage plinths (the fight stages)
export const colossusTop = ARENA.floor + ARENA.colH;             // top of the two colossus plinths (Ravana, Ram)
// openings in the perimeter wall (arena frame): the avenue crosses both long sides, the west and east roads leave through the ends
export const ARENA_GATES = [{ u: 0, v: -ARENA.halfW, w: 9.5 }, { u: 0, v: ARENA.halfW, w: 9.5 }, { u: -ARENA.halfL, v: 1.5, w: 7.5 }, { u: ARENA.halfL, v: 5.5, w: 7.5 }];
// colossus plinth dimensions, all derived from ARENA: three receding tiers under the deck (colW x colD at y = colH), one stair on the front (the side facing the other colossus)
export const COL = (() => { const DW = ARENA.colW, DD = ARENA.colD, N = ARENA.colSteps, tread = 0.9, DS = DD + 1.8;
  return { DW, DD, N, tread, rise: ARENA.colH / N, SW: Math.min(9.6, DW * 0.6), W1: DW + 4, D1: DD + 4, W2: DW + 2, D2: DD + 2, W3: DW + 0.6, D3: DD + 0.6, WS: DW + 1.8, DS, run: DS / 2 + (N - 1) * tread + 1.0 }; })();
// is the world point within `pad` metres of a colossus plinth (its tiers and corner pillars, plus the stair run when `stairs`)?
export const nearColossus = (x, z, pad = 0, stairs = true) => {
  const dx = x - ARENA.x, dz = z - ARENA.z, u = dx * ARENA_AXIS.ax + dz * ARENA_AXIS.az, v = dx * ARENA_AXIS.px + dz * ARENA_AXIS.pz;
  for (const sg of [-1, 1]) { const lz = -sg * (u - sg * ARENA.colU), lx = v - ARENA.colV; if (Math.abs(lx) < COL.W1 / 2 + 1.3 + pad && lz > -(COL.D1 / 2 + 1.3 + pad) && lz < (stairs ? COL.run + pad : COL.D1 / 2 + 1.3 + pad)) return true; }
  return false;
};
export const ARENA_API = () => {
  const sa = arenaAt(-ARENA.plinthOff, 0), sb = arenaAt(ARENA.plinthOff, 0), r = arenaAt(-ARENA.colU, ARENA.colV), m = arenaAt(ARENA.colU, ARENA.colV);
  return { x: ARENA.x, z: ARENA.z, yaw: ARENA.yaw, radius: ARENA.halfL, halfLength: ARENA.halfL, halfWidth: ARENA.halfW, shape: "rounded-rect", floor: ARENA.floor, plinthTop, colossusTop,
    // fight stages: the two low plinths either side of the avenue (yaw = car-forward, facing the avenue; w across the facing direction, d along it; top = flat deck height)
    stages: [{ id: "neta", x: sa.x, z: sa.z, yaw: ARENA.yaw, top: plinthTop, w: ARENA.plinthW, d: ARENA.plinthD }, { id: "mathura", x: sb.x, z: sb.z, yaw: ARENA.yaw + Math.PI, top: plinthTop, w: ARENA.plinthW, d: ARENA.plinthD }],
    // colossus plinths at the two ends (north corners): the figures stand at x,z on `top` and face each other across the field
    ravana: { x: r.x, z: r.z, yaw: ARENA.yaw, top: colossusTop }, ram: { x: m.x, z: m.z, yaw: ARENA.yaw + Math.PI, top: colossusTop },
    plinth: { width: ARENA.plinthW, depth: ARENA.plinthD, height: ARENA.plinthH }, colossusPlinth: { width: ARENA.colW, depth: ARENA.colD, height: ARENA.colH },
    gates: ARENA_GATES.map((g) => Object.assign(arenaAt(g.u, g.v), { width: g.w * 2 })) };
};

// ---- hill road: a stepped spiral (landings joined by short ramps) climbing the knoll anticlockwise from the east road ----
const HC = L.hill, spiral = [[63, 22, 3.9], [40, 21, 3.9], [5, 19.5, 5.7], [-15, 18.8, 5.7], [-50, 17.2, 7.5], [-70, 16.6, 7.5], [-105, 14.8, 9.3], [-125, 14.2, 9.3], [-160, 11.5, 11.0], [-180, 9.6, 11.0]];
const hillPts = spiral.map(([a, r, h]) => { const t = a * Math.PI / 180; return [HC.x + Math.cos(t) * r, HC.z + Math.sin(t) * r, h]; });

// ---- roads: [x, z, (pinned height)]; kind stone|dirt; w width; profile "pins" = piecewise-linear between pins (stepped roads) ----
export const ROADS = [
  { id: "avenue", kind: "stone", w: 9, pts: [[0, 122], [0, 100], [0, 80], [0, 62], [0, 56, 2.45], [0, 24, 2.45], [0, 12], [0, -8], [0, -30, ARENA.floor], [0, -44, 3.4], [0, -60, 3.4]] },
  { id: "avenueN", kind: "stone", w: 9, profile: "pins", pts: [[0, -102, 3.4], [0, -109, 3.4], [0, -118, 5.0]] },
  { id: "bypassW", kind: "stone", w: 7, pts: [[0, -58, 3.4], [-8, -60], [-10.5, -66], [-16, -73], [-20, -84], [-17, -98], [-8, -103], [0, -104, 3.4]] },
  { id: "bypassE", kind: "stone", w: 7, pts: [[0, -58, 3.4], [8, -60], [10.5, -66], [16, -73], [20, -84], [17, -98], [8, -103], [0, -104, 3.4]] },
  { id: "west", kind: "dirt", w: 7, pts: [[-6, 11], [-24, 5], [-44, -2], [-62, -8], [-66, -28], [-68, -46], [-72, -62], [-76, -78], [-78, -86]] },
  { id: "east", kind: "dirt", w: 7, pts: [[6, 11], [26, 9], [44, 6], [53, -1], [62, -4], [68, -12], [74, -22], [96, -24], [102, -36], [98, -52]] },
  { id: "hill", kind: "stone", w: 6, profile: "pins", pts: hillPts },
  { id: "courtW", kind: "dirt", w: 7, pts: [[-72, -84], [-56, -84], [-36, -84], [-20, -84]] },
  { id: "courtE", kind: "dirt", w: 7, pts: [[98, -52], [82, -58], [68, -64], [58, -68], [48, -76], [32, -76], [14, -72]] },
  { id: "south", kind: "dirt", w: 7, pts: [[8, 80], [24, 84], [44, 80], [64, 78], [78, 74]] },
  { id: "southW", kind: "dirt", w: 7, pts: [[-8, 80], [-26, 86], [-50, 84], [-68, 70], [-82, 58], [-84, 50], [-84, 44], [-84, 24], [-84, 18], [-80, 8], [-70, -2], [-64, -8]] },
  { id: "falls", kind: "dirt", w: 6, pts: [[-84, 16], [-92, 13], [-100, 10], [-104, 9]] },
  { id: "ghat", kind: "stone", w: 7, pts: [[4, 62], [14, 60], [22, 58]] },
  { id: "pond", kind: "stone", w: 4, pts: [[62, -4], [62.4, 0], [62.8, 3.5]] },     // branches off the east road just outside the maidan gate to the causeway (it used to cut through the end wall)
  { id: "jump", kind: "dirt", w: 6, pts: [[44, 80], [46, 66], [47, 52]] },
];

// ---- terraces: rect {x,z,rx,rz,h,blend,pave} or circle {x,z,r,h,blend,pave}. pave 0 none, 1 cobble, 2 flagstone ----
export const PLATEAUS = [
  { x: 0, z: 90, r: 14, h: 4.6, blend: 22 },                                                  // spawn hill
  { x: 0, z: 10, r: 15, h: 2.3, blend: 9, pave: 1 },                                          // plaza
  { x: 0, z: -95, rx: 63, rz: 51, h: 3.4, blend: 9, pave: 2 },                                // temple compound
  { x: 0, z: -130, rx: 15, rz: 12, h: 5.0, blend: 2.2, pave: 2 },                             // shikhara platform
  { x: -88, z: -22, r: 30, h: 5.0, blend: 12 },                                               // stepwell terrace
  { x: CAVE_CENTRE.x, z: CAVE_CENTRE.z, r: 18, h: 3.2, blend: 8, pave: 2 },                   // cave shelf
  { x: -80, z: -50, r: 11, h: 3.2, blend: 8, pave: 1 },                                       // watchtower
  { x: 90, z: -74, r: 9, h: 11, blend: 12, pave: 2 },                                         // hill shrine knoll
  { x: 22, z: 58, r: 11, h: 2.45, blend: 6, pave: 1 },                                        // ghat landing
  { x: 80, z: 4, r: 24, h: 1.7, blend: 5 },                                                   // pond surroundings
  { x: 44, z: 76, r: 12, h: 2.6, blend: 8 },                                                  // torana grove
  { x: 78, z: 72, r: 11, h: 2.7, blend: 7, pave: 1 },                                         // roadside shrine
  { x: -84, z: 52, r: 10, h: 2.6, blend: 6 },                                                 // rope bridge south landing
  { x: -84, z: 14, r: 9, h: 2.9, blend: 6 },                                                  // rope bridge north landing
  { x: -106, z: 9, r: 15, h: 5.0, blend: 7, pave: 2 },                                        // hoysala temple terrace
  // Ramlila maidan: packed-earth field (rounded rectangle, rotated to the arena axis) with a paved apron round each plinth
  { x: ARENA.x, z: ARENA.z, rx: ARENA.halfL, rz: ARENA.halfW, rot: ARENA_ROT, corner: ARENA.corner, h: ARENA.floor, blend: 9, mud: 0.85 },
  { x: arenaAt(-ARENA.plinthOff, 0).x, z: arenaAt(-ARENA.plinthOff, 0).z, rx: ARENA.plinthD / 2 + 9, rz: ARENA.plinthW / 2 + 6, rot: ARENA_ROT, corner: 3, h: ARENA.floor, blend: 1.5, pave: 2 },
  { x: arenaAt(ARENA.plinthOff, 0).x, z: arenaAt(ARENA.plinthOff, 0).z, rx: ARENA.plinthD / 2 + 9, rz: ARENA.plinthW / 2 + 6, rot: ARENA_ROT, corner: 3, h: ARENA.floor, blend: 1.5, pave: 2 },
  // apron round each colossus plinth, from just behind its foot to a few metres past the stair foot; `late` = applied after the zone pads (a neighbouring pad must not bury it)
  ...[-1, 1].map((sg) => { const a = ARENA.colU + COL.D1 / 2 + 0.45, b = ARENA.colU - COL.run - 3, c = arenaAt(sg * (a + b) / 2, ARENA.colV);
    return { x: c.x, z: c.z, rx: (a - b) / 2, rz: COL.W1 / 2 + 2.8, rot: ARENA_ROT, corner: 3, h: ARENA.floor, blend: 1.6, pave: 2, late: true }; }),
];
// cliff walls rising behind a facade: local frame (x,z,yaw); starts `from` metres behind, rises `h` over `len`, half width w/2
export const CLIFFS = [{ x: L.cave.x, z: L.cave.z, yaw: L.cave.yaw, y: 3.2, h: 38, w: 70, from: 21, len: 14 }];
// visual-only dips under stair flights (stops the terrain z-fighting with the stone treads): rect {x,z,rx,rz,d}
export const DIPS = [
  { x: 0, z: -113.5, rx: 5.4, rz: 4.9, d: 0.55 },     // shikhara stairs
  { x: 0, z: -72.5, rx: 4.6, rz: 3.7, d: 0.4 },       // mandapa front ramp
  { x: 22, z: 48.2, rx: 10.5, rz: 3.6, d: 0.5 },      // ghat steps
];

// ---- jump ramps {x,z (the lip),yaw (travel direction),len,wid,rise} ----
export const RAMPS = [
  { x: 47, z: 41, yaw: 0, len: 10, wid: 6.5, rise: 2.3 },        // river jump on the south bank (aims north across the narrow stretch)
  { x: 88, z: -23, yaw: -Math.PI / 2, len: 9, wid: 7, rise: 1.8 },   // east whoop
];

// ---- water channels carved below / above the water level: path pts, half width [[s,w]], bed height [[s,y]] (s = metres along the path) ----
const riverW = []; for (let x = -110; x >= -164; x -= 6) riverW.push([x, riverZ(x)]);
export const CHANNELS = [
  { id: "fallsA", pts: riverW, flowDir: -1, bank: 7, hw: [[0, 6.35], [6, 6.7], [12, 9.5], [20, 9.5], [24, 7.4], [26, 5.3], [70, 5.0]],
    bed: [[0, -1.55], [8, -1.9], [14, -2.6], [23.4, -2.6], [24.7, 5.2], [27.4, 5.2], [28.6, 11.6], [31.1, 11.6], [32.4, 19.6], [38, 20.4], [70, 24]] },
  { id: "fallsB", pts: [[85.5, -62.8], [84, -58], [83, -52], [83, -46], [84, -40], [82, -34], [80, -26], [80, -16], [80, -9.5]], flowDir: 1, bank: 3.5, hw: [[0, 1.8], [9, 2.2], [11, 5.0], [19, 5.2], [22, 2.4], [90, 2.1]],
    bed: [[0, 9.3], [1.2, 9.2], [2.2, 7.2], [3.6, 7.1], [4.6, 5.2], [6.0, 5.1], [7.0, 3.3], [8.4, 3.2], [9.4, 1.4], [10.4, -2.2], [19, -2.2], [22, -0.75], [90, -0.75]] },
];
// waterfalls for audio / effects: x,y,z = base of the fall, strength 0..1, width
export const FALLS = [
  { id: "A", x: -134.0, z: riverZ(-134), y: 0, strength: 1, width: 10, height: 20 },
  { id: "B", x: 83.6, z: -54.5, y: 0, strength: 0.5, width: 5, height: 9.5 },
];

// ---- zone slots in tour order. f = point the marker faces ----
const slot = (name, x, z, f, radius = 7) => ({ name, x, z, radius, yaw: faceYaw(x, z, f[0], f[1]) });
const cf = [Math.sin(L.cave.yaw), Math.cos(L.cave.yaw)];
export const ZONES = [
  slot("River Ghat", 22, 62, [22, 40]),
  slot("Stone Bridge", 0, 19, [0, 40]),
  slot("Elephant Avenue", 0, -10, [0, -40]),
  slot("Gopuram Gate", 0, -29, [0, -48]),
  slot("Pillared Mandapa", 0, -63, [0, -84], 6),
  slot("Shikhara Sanctum", 0, -100, [0, -130], 6),
  slot("Cave Temple", L.cave.x + cf[0] * 16, L.cave.z + cf[1] * 16, [L.cave.x, L.cave.z]),
  slot("Waterfall Temple", -97, 3, [-108, 9]),
  slot("Watchtower Ruins", -70, -44, [-80, -50]),
  slot("Stepwell", -67, -22, [-88, -22], 6),
  slot("Banyan Ruins", -30, 8, [-38, 22]),
  slot("Rope Bridge", -84, 56, [-84, 40]),
  slot("Torana Grove", 44, 70, [44, 76]),
  slot("Roadside Shrine", 68, 68, [78, 72], 6.5),
  slot("Lotus Pavilion", 80, 4, [80, -20], 6),
  slot("Bamboo Run", 100, -34, [96, -52]),
  slot("Hill Shrine", 90, -74, [90, -90], 7),
  slot("Fallen Colonnade", 40, -68, [38, -86]),
];

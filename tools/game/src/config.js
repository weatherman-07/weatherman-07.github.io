// Shared constants. Meters, seconds, +Y up. The car faces -Z at yaw 0 (so forward = (-sin yaw, 0, -cos yaw)).
export const WORLD_RADIUS = 150;                 // playable circle around (0,0)
export const GROUP = { WORLD: 0x0001, VEHICLE: 0x0002, PROP: 0x0004, SENSOR: 0x0008 };
// Rapier collision-group helper: member of `m`, collides with `f`. e.g. groups(GROUP.PROP, GROUP.WORLD | GROUP.VEHICLE | GROUP.PROP)
export const groups = (m, f) => ((m & 0xffff) << 16) | (f & 0xffff);
export const ALL = 0xffff;
export const PALETTE = { ink: 0x0a0a0a, yellow: 0xffd60a, saffron: 0xff8a1f, vermilion: 0xc2271a, cream: 0xefe9d6, stone: 0x6b6558, moss: 0x2c3a24 };

// Ground queries for the walker (owner: player agent): what is under the feet (height + surface for footsteps), where to land
// when hopping out of the rickshaw, and where the summoned rickshaw can appear.
import { GROUP, groups } from "./config.js";
import { ROADS, PLATEAUS } from "./world-layout.js";
import { samplePath } from "./world-util.js";

const DOWN = { x: 0, y: -1, z: 0 };

export function createSpots(ctx, own, dims) {
  const { RAPIER } = ctx, world = ctx.world, phys = ctx.physics;
  const H = (x, z) => (world && world.heightAt ? world.heightAt(x, z) : 0);
  const WL = world && typeof world.waterLevel === "number" ? world.waterLevel : -1e9;
  const R = () => ((world && world.bounds && world.bounds.radius) || 150);
  const capsule = new RAPIER.Capsule(dims.hh, dims.r), carBox = new RAPIER.Cuboid(0.95, 0.62, 1.65);
  const ident = { x: 0, y: 0, z: 0, w: 1 }, rot = { x: 0, y: 0, z: 0, w: 1 };
  const QG = groups(GROUP.PROP, GROUP.WORLD | GROUP.VEHICLE | GROUP.PROP), QGW = groups(GROUP.PROP, GROUP.WORLD | GROUP.PROP);
  const origin = { x: 0, y: 0, z: 0 }, dir = { x: 0, y: 0, z: 0 }, pos = { x: 0, y: 0, z: 0 };

  // top of the static world under (x, fromY, z); the heightfield when the ray finds nothing
  let lastKind = "world";
  const groundY = (x, z, fromY, maxToi = 60) => {
    origin.x = x; origin.y = fromY; origin.z = z;
    const hit = phys.raycast(origin, DOWN, maxToi, GROUP.WORLD);
    lastKind = hit ? hit.kind : "world";
    return hit ? hit.point.y : H(x, z);
  };

  // ---- footstep surface: structures are stone or wood; on the terrain roads are cobble or mud, paved terraces stone, the rest grass
  const segs = [];
  for (const r of ROADS) {
    const p = samplePath(r.pts, 4).pts;
    for (let i = 0; i + 1 < p.length; i++) segs.push({ ax: p[i].x, az: p[i].z, bx: p[i + 1].x, bz: p[i + 1].z, hw: r.w / 2 + 0.4, s: r.kind === "stone" ? "stone" : "mud" });
  }
  const inPlate = (p, x, z) => {
    let dx = x - p.x, dz = z - p.z;
    if (p.r) return dx * dx + dz * dz < p.r * p.r;
    if (p.rot) { const c = Math.cos(p.rot), s = Math.sin(p.rot), lx = c * dx - s * dz; dz = s * dx + c * dz; dx = lx; }
    return Math.abs(dx) < p.rx && Math.abs(dz) < p.rz;
  };
  const surfaceAt = (x, z, feetY) => {
    if (WL - feetY > 0.06) return "water";
    const g = groundY(x, z, feetY + 0.5, 2);
    if (lastKind === "wood") return "wood";
    if (g > H(x, z) + 0.18) return "stone";
    for (let i = 0; i < segs.length; i++) {
      const q = segs[i], dx = q.bx - q.ax, dz = q.bz - q.az, t = Math.max(0, Math.min(1, ((x - q.ax) * dx + (z - q.az) * dz) / (dx * dx + dz * dz || 1)));
      const ex = x - q.ax - dx * t, ez = z - q.az - dz * t;
      if (ex * ex + ez * ez < q.hw * q.hw) return q.s;
    }
    for (let i = PLATEAUS.length - 1; i >= 0; i--) { const p = PLATEAUS[i]; if (!inPlate(p, x, z)) continue; if (p.pave) return "stone"; if (p.mud) return "mud"; }
    return "grass";
  };

  const overlaps = (shape, x, y, z, q, filter) => {
    pos.x = x; pos.y = y; pos.z = z;
    return !!phys.world.intersectionWithShape(pos, q, shape, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, filter, own);
  };
  // a standing character fits with its feet at (x, g, z)
  const fits = (x, g, z) => !overlaps(capsule, x, g + dims.hh + dims.r + 0.1, z, ident, QG);
  const clearLine = (ax, ay, az, bx, by, bz) => {
    const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz);
    if (l < 0.05) return true;
    origin.x = ax; origin.y = ay; origin.z = az; dir.x = dx / l; dir.y = dy / l; dir.z = dz / l;
    return !phys.raycast(origin, dir, l, GROUP.WORLD);
  };

  // hop-out target beside the rickshaw: right (the driver's step), left, rear corners, front, back, further out; last resort its roof
  const EXITS = [[1.5, 0.1], [-1.5, 0.1], [1.5, 1.2], [-1.5, 1.2], [1.6, -1.1], [-1.6, -1.1], [0, -2.4], [0, 2.6], [2.5, 0.2], [-2.5, 0.2]];
  function exitSpot(car) {
    const p = car.position, s = Math.sin(car.yaw), c = Math.cos(car.yaw);
    for (const [lx, lz] of EXITS) {
      const x = p.x + c * lx + s * lz, z = p.z - s * lx + c * lz;
      if (Math.hypot(x, z) > R() - 1.5) continue;
      const g = groundY(x, z, p.y + 1.4);
      if (g > p.y + 0.9 || p.y - g > 3 || WL - g > 0.75) continue;
      if (!fits(x, g, z) || !clearLine(p.x, p.y + 0.6, p.z, x, Math.max(g + 0.9, p.y + 0.3), z)) continue;
      return { x, y: g, z };
    }
    return { x: p.x, y: p.y + 1.25, z: p.z };
  }

  const boxFree = (x, g, z, yaw, filter) => { rot.y = Math.sin(yaw / 2); rot.w = Math.cos(yaw / 2); return !overlaps(carBox, x, g + 1.25, z, rot, filter); };
  // level enough for three wheels
  const flatEnough = (x, g, z, yaw) => {
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    for (const [a, b] of [[1.2, 0], [-1.1, 0.8], [-1.1, -0.8]]) {
      const px = x + fx * a - fz * b, pz = z + fz * a + fx * b, h = groundY(px, pz, g + 1.6);
      if (Math.abs(h - g) > 0.6 || h < WL - 0.3) return false;
    }
    return true;
  };

  // a spot for the summoned rickshaw near the walker, pointing the way the camera looks; null when hemmed in
  const ANGLES = [-90, 90, -45, 45, 0, -135, 135, 180];
  function summonSpot(px, feetY, pz, yaw) {
    for (const d of [2.8, 4.2, 6.2, 9]) for (const a of ANGLES) {
      const t = yaw + a * Math.PI / 180, x = px - Math.sin(t) * d, z = pz - Math.cos(t) * d;
      if (Math.hypot(x, z) > R() - 3) continue;
      const g = groundY(x, z, feetY + 2);
      if (Math.abs(g - feetY) > 1.2 || WL - g > 0.15) continue;
      if (!boxFree(x, g, z, yaw, QGW) || !flatEnough(x, g, z, yaw) || !clearLine(px, feetY + 1.2, pz, x, g + 1.2, z)) continue;
      return { x, y: g + 0.95, z, yaw };
    }
    return null;
  }
  // otherwise it waits on the nearest road
  function roadSpot(px, pz) {
    const list = [];
    for (const path of (world && world.drivePaths) || []) {
      const P = path.points;
      for (let i = 0; i < P.length; i++) {
        const a = P[i], d = Math.hypot(a.x - px, a.z - pz), b = P[i + 1] || P[i - 1] || a;
        if (d < 90) list.push({ x: a.x, z: a.z, d, yaw: Math.atan2(-(b.x - a.x), -(b.z - a.z)) });
      }
    }
    list.sort((a, b) => a.d - b.d);
    for (let i = 0; i < Math.min(list.length, 24); i++) {
      const s = list[i], g = groundY(s.x, s.z, H(s.x, s.z) + 2);
      if (WL - g > 0.15 || !boxFree(s.x, g, s.z, s.yaw, QGW)) continue;
      return { x: s.x, y: g + 0.95, z: s.z, yaw: s.yaw };
    }
    return null;
  }

  return { H, WL, groundY, surfaceAt, exitSpot, summonSpot, roadSpot, fits, clearLine };
}

// Interactions (owner: interactions agent): everything you can touch, push, ring, light or collect, plus the zone markers.
// This file only wires the parts together; see interact-*.js. A part that throws while building or updating is switched off
// (and logged) so one bug can never take the whole game down.
import { createKit } from "./interact-kit.js";
import { createFx } from "./interact-fx.js";
import { createZones } from "./interact-zones.js";
import { createCollect } from "./interact-collect.js";
import { createProps } from "./interact-props.js";
import { createRides } from "./interact-rides.js";
import { createBells } from "./interact-bells.js";
import { createLamps } from "./interact-lamps.js";
import { createSecrets } from "./interact-secrets.js";

const NOOP_FX = new Proxy({}, { get: (t, k) => (k === "flames" ? { add: () => null, set() {}, move() {} } : () => {}) });

export async function createInteractions(ctx) {
  const kit = createKit(ctx);
  const stats = { collected: 0, total: 0, lampsLit: 0, lampsTotal: 0 };
  const parts = [];
  kit.zoneAnchors = [];   // [{pandit:{x,y,z,yaw}, lectern:{x,y,z,top,yaw}, platform}] one per zone, filled by createZones (read by life)
  try { kit.fx = createFx(kit); } catch (e) { console.error("[interactions] fx failed", e); kit.fx = NOOP_FX; }
  const add = async (name, make) => {
    const t0 = performance.now();
    try { const p = await make(); if (p) parts.push({ name, p, errors: 0, off: false, ms: Math.round(performance.now() - t0) }); }
    catch (e) { console.error("[interactions] " + name + " failed to build", e); }
  };

  const st0 = kit.statics.length;
  await add("zones", () => createZones(kit, stats));
  kit.zoneStaticCount = kit.statics.length - st0;   // must stay 0: a writeup zone is a pandit, never an obstacle
  if (kit.zoneStaticCount) console.warn("[interactions] zones added " + kit.zoneStaticCount + " static colliders");
  let collect = null;
  await add("collect", () => (collect = createCollect(kit, stats)));
  kit.collect = collect;
  await add("props", () => createProps(kit, stats, collect));
  await add("rides", () => createRides(kit, stats, collect));
  await add("bells", () => createBells(kit, stats, collect));
  await add("lamps", () => createLamps(kit, stats, collect));
  const propsApi = (parts.find((q) => q.name === "props") || {}).p;
  await add("secrets", () => createSecrets(kit, stats, collect, propsApi));
  if (collect) { try { collect.scatter(); } catch (e) { console.error("[interactions] collect.scatter failed", e); } }
  try { kit.flushBrush(); } catch (e) { console.error("[interactions] flushBrush", e); }
  try { kit.deco.build(); } catch (e) { console.error("[interactions] deco failed", e); }

  return {
    stats, fx: kit.fx, kit, parts, zoneAnchors: kit.zoneAnchors,
    update(dt, t) {
      kit.tick(dt, t);
      for (const q of parts) {
        if (q.off || !q.p.update) continue;
        try { q.p.update(dt, t); } catch (e) { if (++q.errors <= 3) console.error("[interactions] " + q.name + " update", e); if (q.errors >= 3) q.off = true; }
      }
      try { kit.fx.update(dt, t); } catch (e) { console.error("[interactions] fx update", e); }
    },
    dispose() {
      for (const q of parts) { try { q.p.dispose && q.p.dispose(); } catch (e) { console.error(e); } }
      try { kit.fx.dispose && kit.fx.dispose(); } catch (e) { console.error(e); }
      kit.dispose();
    },
  };
}

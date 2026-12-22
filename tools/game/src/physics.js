// Rapier world wrapper (owner: vehicle+physics agent): fixed 1/60 sub-stepping with an accumulator, collision tagging, scene
// queries and `impact` events derived from contact-force events. See CONTRACT.md.
//
// Extras on top of the contract (all optional for callers):
//   STEP, alpha                fixed step length and the render interpolation factor 0..1 (acc / STEP) after the last step()
//   addPreStep(fn), addPostStep(fn) -> off     fn(STEP) runs before / after every fixed world step (the vehicle applies its forces here)
//   onCollision(fn) -> off     fn(handle1, handle2, started) for colliders that enable COLLISION_EVENTS
//   kindOf(collider|handle), untag(collider)
//   raycast(origin, dir, maxToi, mask?)    mask = collision-group bits to hit (default WORLD|PROP; add GROUP.VEHICLE to include the car)
// `impact` payload: { kind, other, strength 0..1+, speed, x, y, z }: `kind` is the thing that was hit (the non-vehicle collider,
// or the lighter prop), `other` the partner kind ("vehicle", "world", ...), `speed` the velocity change of the contact in m/s
// (about the closing speed), strength = speed / 8 (so ~29 km/h into a wall = 1).
import { GROUP, groups, ALL } from "./config.js";

const STEP = 1 / 60, MAX_STEPS = 4;
const MIN_DV = 1.15, FULL_DV = 8, COOLDOWN = 0.14, MAX_PER_STEP = 5;

export function createPhysics(ctx) {
  const { RAPIER } = ctx;
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = STEP;
  try { world.numSolverIterations = 6; } catch (e) { /* older builds */ }
  const queue = new RAPIER.EventQueue(true);
  const kinds = new Map();                                  // collider.handle -> kind
  const pre = new Set(), post = new Set(), colls = new Set();
  const lastT = new Map(), lastS = new Map();               // impact throttle per collider
  const lastFT = new Map(), lastFF = new Map();             // last contact-force event time / magnitude per collider (sustained-load filter)
  const ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
  let acc = 0, alpha = 0, simTime = 0, queriesDirty = true, nEmit = 0, purgeAt = 8, disposed = false;

  const tag = (collider, kind) => { kinds.set(collider.handle, kind); queriesDirty = true; return collider; };
  const untag = (collider) => { kinds.delete(collider.handle); };
  const kindOf = (c) => kinds.get(c && c.handle !== undefined ? c.handle : c) || "world";

  // ---------------------------------------------------------------- impact events
  const contactPoint = (c1, c2, out) => {
    let got = false;
    try {
      world.contactPair(c1, c2, (m) => { if (!got && m.numSolverContacts() > 0) { const p = m.solverContactPoint(0); out.x = p.x; out.y = p.y; out.z = p.z; got = true; } });
    } catch (e) { /* pair vanished */ }
    if (!got) { const a = c1.translation(), b = c2.translation(); out.x = (a.x + b.x) / 2; out.y = (a.y + b.y) / 2; out.z = (a.z + b.z) / 2; }
  };
  const pt = { x: 0, y: 0, z: 0 };
  const onForce = (ev) => {
    if (nEmit >= MAX_PER_STEP) return;
    const f = ev.totalForceMagnitude();
    if (f < 40) return;
    const h1 = ev.collider1(), h2 = ev.collider2();
    const c1 = world.getCollider(h1), c2 = world.getCollider(h2);
    if (!c1 || !c2) return;
    const b1 = c1.parent(), b2 = c2.parent();
    const m1 = b1 && b1.isDynamic() ? b1.mass() : 0, m2 = b2 && b2.isDynamic() ? b2.mass() : 0;
    const meff = m1 && m2 ? (m1 * m2) / (m1 + m2) : m1 || m2;
    if (!meff) return;
    const k1 = kinds.get(h1) || "world", k2 = kinds.get(h2) || "world";
    // `hit` = the collider that was hit: the non-vehicle one, else the lighter dynamic prop
    let kind = k1, other = k2, hit = h1;
    if (k1 === "vehicle") { kind = k2; other = k1; hit = h2; }
    else if (k2 !== "vehicle" && m2 && (!m1 || m2 < m1)) { kind = k2; other = k1; hit = h2; }
    // a sustained load (stack weight, pushing a crate) shows up as the same force every step: only a jump counts as an impact
    const tf = lastFT.get(hit), base = tf !== undefined && simTime - tf <= STEP * 3.5 ? lastFF.get(hit) : 0;
    lastFT.set(hit, simTime); lastFF.set(hit, f);
    const fx = f - base * 0.9;
    if (fx < 40) return;
    const dv = (fx * STEP) / meff;                          // impulse / reduced mass = velocity change of the contact
    if (dv < MIN_DV) return;
    const strength = Math.min(dv / FULL_DV, 3);
    const t0 = lastT.get(hit);
    if (t0 !== undefined && simTime - t0 < (other === "vehicle" ? COOLDOWN * 2 : COOLDOWN) && strength < (lastS.get(hit) || 0) * 1.6) return;
    lastT.set(hit, simTime); lastS.set(hit, strength);
    contactPoint(c1, c2, pt); nEmit++;
    ctx.events.emit("impact", { kind, other, strength, speed: Math.min(dv, 40), x: pt.x, y: pt.y, z: pt.z });
  };
  const onColl = (h1, h2, started) => { for (const fn of colls) fn(h1, h2, started); };

  const stepOnce = () => {
    for (const fn of pre) fn(STEP);
    world.step(queue);
    for (const fn of post) fn(STEP);
    simTime += STEP; nEmit = 0; queriesDirty = false;
    queue.drainContactForceEvents(onForce);
    if (colls.size) queue.drainCollisionEvents(onColl);
  };
  const purge = () => {                                     // forget throttle entries / tags of removed colliders
    for (const [h, t] of lastT) if (simTime - t > 4) { lastT.delete(h); lastS.delete(h); }
    for (const [h, t] of lastFT) if (simTime - t > 1) { lastFT.delete(h); lastFF.delete(h); }
    if (kinds.size > 1200) for (const h of kinds.keys()) if (!world.getCollider(h)) kinds.delete(h);
  };

  const api = {
    world, STEP, kinds, tag, untag, kindOf,
    get alpha() { return alpha; },
    get time() { return simTime; },
    addPreStep(fn) { pre.add(fn); return () => pre.delete(fn); },
    addPostStep(fn) { post.add(fn); return () => post.delete(fn); },
    onCollision(fn) { colls.add(fn); return () => colls.delete(fn); },
    addStatic(desc, kind = "world") {
      return tag(world.createCollider(desc.setCollisionGroups(groups(GROUP.WORLD, ALL))), kind);
    },
    addBody(bodyDesc, colliderDesc, kind = "prop") {
      const userThr = colliderDesc.contactForceEventThreshold;
      const body = world.createRigidBody(bodyDesc);
      const collider = tag(world.createCollider(colliderDesc.setCollisionGroups(groups(GROUP.PROP, ALL)).setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS), body), kind);
      // no events for resting contact: the force must correspond to a velocity change of about MIN_DV (stacks of ~8 stay quiet)
      collider.setContactForceEventThreshold(userThr > 0 ? userThr : Math.max(60, collider.mass() * 60 * MIN_DV * 0.9));
      return { body, collider };
    },
    raycast(o, d, maxToi = 100, mask = GROUP.WORLD | GROUP.PROP) {
      if (queriesDirty) { world.updateSceneQueries(); queriesDirty = false; }
      const ro = ray.origin, rd = ray.dir;
      ro.x = o.x; ro.y = o.y; ro.z = o.z; rd.x = d.x; rd.y = d.y; rd.z = d.z;
      const hit = world.castRayAndGetNormal(ray, maxToi, true, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, groups(0xffff, mask));
      if (!hit) return null;
      const t = hit.timeOfImpact;
      return { toi: t, point: { x: o.x + d.x * t, y: o.y + d.y * t, z: o.z + d.z * t }, normal: hit.normal, kind: kinds.get(hit.collider.handle) || "world" };
    },
    step(dt) {
      acc = Math.min(acc + dt, STEP * (MAX_STEPS + 0.5));
      let n = 0;
      while (acc >= STEP && n < MAX_STEPS) { stepOnce(); acc -= STEP; n++; }
      if (acc >= STEP) acc = 0;                             // fell behind: drop the remainder instead of spiralling
      alpha = acc / STEP;
      if (simTime > purgeAt) { purgeAt = simTime + 8; purge(); }
    },
    dispose() {
      if (disposed) return; disposed = true;
      pre.clear(); post.clear(); colls.clear(); lastT.clear(); lastS.clear(); lastFT.clear(); lastFF.clear(); kinds.clear();
      try { queue.free(); } catch (e) { /* already freed */ }
      try { world.free(); } catch (e) { /* ditto */ }
    },
  };
  return api;
}

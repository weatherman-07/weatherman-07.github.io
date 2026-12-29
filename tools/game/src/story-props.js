// Story mode (owner: story agent): the things you can touch (carved stones, the chalk, the Ledger, the four bells and the water-lock,
// the basket, the last lamp) and the marker that floats over the current objective. Only the thin carved slabs are solid.
import * as THREE from "three";
import { PLACES } from "./story-places.js";
import { CIPHER_TEXT } from "./story-logic.js";

const TAU = Math.PI * 2;
export const BELL_NAMES = ["saffron", "silver", "green", "blue"];
const BELL_COL = [0xff8a1f, 0xe8e4d0, 0x35c27a, 0x4a8cff];
const faceTo = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);          // rotation.y that turns a +z front towards (tx,tz)

export function createProps(ctx) {
  const root = new THREE.Group(); root.name = "story-props"; ctx.scene.add(root);
  const geos = [], mats = [], texs = [], lamps = [], H = ctx.world.heightAt;
  const G = (g) => (geos.push(g), g), M = (m) => (mats.push(m), m);
  const stone = M(new THREE.MeshStandardMaterial({ color: 0x6f6a5c, roughness: 0.85 })), dark = M(new THREE.MeshStandardMaterial({ color: 0x35332e, roughness: 0.9 }));
  const wood = M(new THREE.MeshStandardMaterial({ color: 0x5a3b22, roughness: 0.8 })), brass = M(new THREE.MeshStandardMaterial({ color: 0xc79a3b, roughness: 0.32, metalness: 0.85 }));
  const leaf = M(new THREE.MeshStandardMaterial({ color: 0xd9c588, roughness: 0.8, emissive: 0x4a3a10 })), red = M(new THREE.MeshStandardMaterial({ color: 0x8e1f1a, roughness: 0.7 }));
  const white = M(new THREE.MeshStandardMaterial({ color: 0xf2eee2, roughness: 0.8, emissive: 0x333326 })), clay = M(new THREE.MeshStandardMaterial({ color: 0xb5532a, roughness: 0.85 }));
  const flameMat = M(new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffa43a).multiplyScalar(3) }));
  const box = G(new THREE.BoxGeometry(1, 1, 1)), cyl = G(new THREE.CylinderGeometry(0.5, 0.5, 1, 12)), ball = G(new THREE.SphereGeometry(0.5, 10, 7)), cone = G(new THREE.ConeGeometry(0.5, 1, 8));

  const mesh = (parent, geo, mat, x, y, z, sx = 1, sy = 1, sz = 1) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  };
  const group = (p, yaw = 0) => { const g = new THREE.Group(); g.position.set(p.x, p.y !== undefined ? p.y : H(p.x, p.z), p.z); g.rotation.y = yaw; root.add(g); return g; };
  const canvasTex = (w, h, draw) => {
    const cv = document.createElement("canvas"); cv.width = w; cv.height = h; draw(cv.getContext("2d"), w, h);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; texs.push(t); return t;
  };
  const lamp = (x, y, z, o) => {
    const api = ctx.atmosphere && ctx.atmosphere.lamps;
    if (!api) return null;
    try { const h = api.add(Object.assign({ position: new THREE.Vector3(x, y, z), color: 0xffc46a, intensity: 0.8, distance: 7, flicker: 0.25, glow: 0.7 }, o)); if (h) lamps.push(h); return h; } catch (e) { return null; }
  };

  // a soft pulsing ring on the ground marks what can be used right now
  const ringGeo = G(new THREE.RingGeometry(0.72, 0.9, 32).rotateX(-Math.PI / 2));
  const ringMat = M(new THREE.MeshBasicMaterial({ color: 0xffd60a, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
  const rings = {};
  const ring = (name, p, s = 1) => { const m = new THREE.Mesh(ringGeo, ringMat); m.position.set(p.x, (p.y !== undefined ? p.y : H(p.x, p.z)) + 0.07, p.z); m.scale.setScalar(s); m.userData.s = s; m.visible = false; root.add(m); rings[name] = m; };

  // ---- carved slabs
  const solids = [];
  const slab = (p, yaw, tex, w, h, emissive = 0.55) => {
    const g = group(p, yaw);
    mesh(g, box, stone, 0, h / 2 + 0.1, -0.1, w + 0.22, h + 0.2, 0.24);
    mesh(g, box, dark, 0, 0.09, -0.05, w + 0.5, 0.18, 0.55);
    const m = M(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: emissive }));
    mesh(g, G(new THREE.PlaneGeometry(w, h)), m, 0, h / 2 + 0.15, 0.03);
    // solid, so the walker cannot stroll through the carving
    if (ctx.physics && ctx.physics.addStatic) {
      const s = Math.sin(yaw), c = Math.cos(yaw);
      solids.push(ctx.physics.addStatic(ctx.RAPIER.ColliderDesc.cuboid(w / 2 + 0.11, h / 2 + 0.1, 0.13)
        .setTranslation(g.position.x - 0.1 * s, g.position.y + h / 2 + 0.1, g.position.z - 0.1 * c).setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }), "stone"));
    }
    return g;
  };
  const stoneBg = (c, w, h, base) => { c.fillStyle = base; c.fillRect(0, 0, w, h); for (let i = 0; i < 700; i++) { c.fillStyle = `rgba(${i % 2 ? "0,0,0" : "200,190,160"},0.09)`; c.fillRect((i * 73) % w, (i * 151) % h, 3, 3); } };
  // the endowment stone: lines of old script and the lotus whose lower petal is cut short
  const lotusTex = canvasTex(256, 384, (c, w, h) => {
    stoneBg(c, w, h, "#3f3c34");
    c.strokeStyle = "#c9a85a"; c.fillStyle = "#c9a85a"; c.lineWidth = 3;
    for (let r = 0; r < 7; r++) for (let x = 24; x < w - 30; x += 19) { c.beginPath(); c.arc(x + 6, 30 + r * 24, 5 + ((x + r) % 3), r % 3, r % 3 + 4.2); c.lineTo(x + 13, 34 + r * 24 + ((x * r) % 7)); c.stroke(); }
    c.translate(w / 2, 285);
    c.beginPath(); c.arc(0, 0, 78, 0, TAU); c.stroke();
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU + Math.PI / 2, len = k === 0 ? 40 : 68;           // k = 0 points down the stone
      c.save(); c.rotate(a); c.beginPath(); c.moveTo(10, 0); c.quadraticCurveTo(len * 0.6, -17, len, 0); c.quadraticCurveTo(len * 0.6, 17, 10, 0); c.fill(); c.restore();
    }
    c.fillStyle = "#3f3c34"; c.beginPath(); c.arc(0, 0, 11, 0, TAU); c.fill();
  });
  slab(PLACES.stone, faceTo(PLACES.stone.x, PLACES.stone.z, -68, -58), lotusTex, 1.1, 1.65, 0.45);
  lamp(PLACES.stone.x + 0.8, H(PLACES.stone.x, PLACES.stone.z) + 0.5, PLACES.stone.z - 0.4, {});
  ring("stone", PLACES.stone, 1.2);

  // the chalk by the stepwell
  const chalkTex = canvasTex(384, 320, (c, w, h) => {
    stoneBg(c, w, h, "#24231f");
    c.fillStyle = "#eef0e6"; c.font = "bold 46px monospace"; c.textAlign = "center";
    const words = CIPHER_TEXT.split(" ");
    c.fillText(words.slice(0, 2).join(" "), w / 2, 70); c.fillText(words.slice(2, 5).join(" "), w / 2, 130); c.fillText(words.slice(5).join(" "), w / 2, 190);
    for (const x of [-70, 0, 70]) {
      c.strokeStyle = "#eef0e6"; c.lineWidth = 4; c.beginPath(); c.arc(w / 2 + x, 245, 22, 0.15, Math.PI - 0.15); c.closePath(); c.stroke();
      c.fillStyle = "#ffd27a"; c.beginPath(); c.ellipse(w / 2 + x, 230, 6, 13, 0, 0, TAU); c.fill();
    }
  });
  const chalk = slab(PLACES.cipher, faceTo(PLACES.cipher.x, PLACES.cipher.z, -62, -9), chalkTex, 1.5, 1.25, 0.75);
  lamp(PLACES.cipher.x + 0.9, H(PLACES.cipher.x, PLACES.cipher.z) + 0.6, PLACES.cipher.z + 0.5, { color: 0xbfe0ff });
  ring("cipher", PLACES.cipher, 1.2);

  // three optional old stones
  const oldTex = canvasTex(160, 192, (c, w, h) => {
    stoneBg(c, w, h, "#47443a"); c.strokeStyle = "#b89c62"; c.lineWidth = 3;
    for (let r = 0; r < 6; r++) for (let x = 14; x < w - 22; x += 17) { c.beginPath(); c.arc(x + 5, 28 + r * 27, 5, (x * 3 + r) % 5, ((x * 3 + r) % 5) + 4.4); c.lineTo(x + 11, 36 + r * 27 - ((x + r * 5) % 9)); c.stroke(); }
  });
  for (const [name, tx, tz] of [["loreHill", 90, -74], ["loreHoysala", -90, 20], ["loreTorana", 44, 76]]) {
    const p = PLACES[name];
    slab(p, faceTo(p.x, p.z, tx, tz), oldTex, 0.7, 0.85, 0.35); ring(name, p, 0.9);
    lamp(p.x, H(p.x, p.z) + 1.25, p.z, { intensity: 0.45, distance: 5, glow: 0.4 });
  }

  // ---- the Ledger on its low desk, beside the keeper
  {
    const g = group(PLACES.ledger, 0.5);
    mesh(g, box, wood, 0, 0.42, 0, 0.8, 0.07, 0.5);
    for (const sx of [-0.32, 0.32]) mesh(g, box, wood, sx, 0.2, 0, 0.07, 0.4, 0.4);
    mesh(g, box, red, 0, 0.47, 0, 0.6, 0.03, 0.2); mesh(g, box, leaf, 0, 0.51, 0, 0.57, 0.06, 0.18); mesh(g, box, red, 0, 0.555, 0, 0.6, 0.025, 0.2);
    mesh(g, cyl, brass, 0.33, 0.5, 0.16, 0.11, 0.07, 0.11); mesh(g, cone, flameMat, 0.33, 0.6, 0.16, 0.06, 0.13, 0.06);
    lamp(PLACES.ledger.x, H(PLACES.ledger.x, PLACES.ledger.z) + 1.0, PLACES.ledger.z, { intensity: 0.7 });
    ring("ledger", PLACES.ledger, 0.9);
  }
  // ---- Velu's chalk tally, a board by the stall
  {
    const p = { x: PLACES.velu.x + 1.1, z: PLACES.velu.z + 0.5 }, g = group(p, faceTo(p.x, p.z, 0, 12));
    const tally = canvasTex(128, 96, (c, w, h) => { stoneBg(c, w, h, "#1f241f"); c.strokeStyle = "#e8ece0"; c.lineWidth = 3; for (let r = 0; r < 3; r++) for (let k = 0; k < 14; k++) { const x = 10 + k * 8 + Math.floor(k / 5) * 4; c.beginPath(); c.moveTo(x, 14 + r * 28); c.lineTo(x + 2, 32 + r * 28); c.stroke(); } });
    mesh(g, box, wood, 0, 0.45, 0, 0.06, 0.9, 0.06);
    mesh(g, box, M(new THREE.MeshStandardMaterial({ map: tally, emissive: 0xffffff, emissiveMap: tally, emissiveIntensity: 0.4 })), 0, 1.1, 0, 0.75, 0.55, 0.05);
    lamp(p.x, H(p.x, p.z) + 1.5, p.z, { color: 0xff9a3a, intensity: 0.7 });
  }
  // ---- Ponni's basket on the bridge
  const basket = group(PLACES.basket);
  mesh(basket, cyl, wood, 0, 0.14, 0, 0.55, 0.26, 0.55);
  mesh(basket, G(new THREE.TorusGeometry(0.27, 0.025, 5, 16, Math.PI)), wood, 0, 0.26, 0);
  for (let k = 0; k < 14; k++) { const a = k * 2.4, r = 0.2 * Math.sqrt(k / 14); mesh(basket, ball, white, Math.cos(a) * r, 0.3 + (k % 3) * 0.015, Math.sin(a) * r, 0.11, 0.08, 0.11); }
  const basketLamp = lamp(PLACES.basket.x, PLACES.basket.y + 0.8, PLACES.basket.z, { color: 0xfff0c0, intensity: 0.5, distance: 5 });
  ring("basket", PLACES.basket, 0.7);

  // ---- the water-lock: a frame with four bells and a stone box
  const bells = [];
  {
    const a = PLACES.bell0, b = PLACES.bell3, y = H((a.x + b.x) / 2, (a.z + b.z) / 2);
    const g = group({ x: a.x, z: (a.z + b.z) / 2, y });
    const half = (b.z - a.z) / 2 + 1.0;
    for (const s of [-1, 1]) mesh(g, box, dark, 0, 1.15, s * half, 0.18, 2.5, 0.18);
    mesh(g, box, wood, 0, 2.42, 0, 0.2, 0.18, half * 2 + 0.5);
    const bellGeo = G(new THREE.LatheGeometry([[0, 0.34], [0.07, 0.34], [0.15, 0.26], [0.19, 0.06], [0.25, -0.14], [0.27, -0.18], [0.22, -0.18], [0.13, -0.06], [0, 0.2]].map(([x, yy]) => new THREE.Vector2(x, yy)), 14));
    for (let i = 0; i < 4; i++) {
      const p = PLACES["bell" + i];
      const pivot = new THREE.Group(); pivot.position.set(0, 2.34, p.z - (a.z + b.z) / 2); g.add(pivot);
      const mat = M(new THREE.MeshStandardMaterial({ color: BELL_COL[i], roughness: 0.35, metalness: 0.7, emissive: BELL_COL[i], emissiveIntensity: 0.12 }));
      mesh(pivot, cyl, wood, 0, -0.22, 0, 0.025, 0.44, 0.025);
      mesh(pivot, bellGeo, mat, 0, -0.76, 0);
      mesh(pivot, ball, brass, 0, -0.95, 0, 0.09, 0.09, 0.09);
      const l = lamp(p.x, y + 1.55, p.z, { color: BELL_COL[i], intensity: 0.35, distance: 5, flicker: 0, glow: 0.6 });
      bells.push({ pivot, mat, l, swing: 0, flash: 0, hint: false });
    }
  }
  const lock = group(PLACES.bellbox, -0.4);
  mesh(lock, box, stone, 0, 0.22, 0, 0.9, 0.44, 0.65);
  const lid = new THREE.Group(); lid.position.set(0, 0.45, -0.32); lock.add(lid);
  mesh(lid, box, stone, 0, 0.07, 0.32, 1.0, 0.14, 0.73);
  mesh(lid, G(new THREE.TorusGeometry(0.16, 0.022, 6, 20).rotateX(Math.PI / 2)), brass, 0, 0.15, 0.32);
  const loot = new THREE.Group(); loot.position.y = 0.6; loot.visible = false; lock.add(loot);
  mesh(loot, G(new THREE.TorusGeometry(0.09, 0.025, 6, 14)), brass, -0.16, 0.12, 0); mesh(loot, box, brass, -0.16, -0.06, 0, 0.035, 0.22, 0.035); mesh(loot, box, brass, -0.11, -0.14, 0, 0.09, 0.035, 0.035);
  mesh(loot, box, wood, 0.18, 0, 0, 0.2, 0.2, 0.2); mesh(loot, G(new THREE.CircleGeometry(0.075, 8)), leaf, 0.18, 0, 0.101);
  ring("bellbox", PLACES.bellbox, 1.1);

  // ---- the last lamp
  const diya = (parent) => {
    mesh(parent, G(new THREE.SphereGeometry(0.5, 12, 6, 0, TAU, Math.PI / 2, Math.PI / 2)), clay, 0, 0.14, 0, 0.42, 0.24, 0.42);
    mesh(parent, cone, flameMat, 0, 0.24, 0, 0.09, 0.22, 0.09);
    for (let k = 0; k < 7; k++) { const a = (k / 7) * TAU; mesh(parent, ball, k % 2 ? red : leaf, Math.cos(a) * 0.3, 0.05, Math.sin(a) * 0.3, 0.14, 0.05, 0.14); }
  };
  const floater = group(PLACES.ghatLamp); diya(floater); floater.visible = false;
  const floatFrom = floater.position.clone(), floatTo = new THREE.Vector3(PLACES.lampDrift.x, PLACES.lampDrift.y, PLACES.lampDrift.z);
  let floatK = -1, floatLampH = null;
  ring("ghatLamp", PLACES.ghatLamp, 1.0);

  // ---- a thread of light holding the Tenant to his branch
  {
    const p = PLACES.vetala, y = H(p.x, p.z);
    const m = M(new THREE.MeshBasicMaterial({ color: 0x8ffff0, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }));
    const r = mesh(root, cyl, m, p.x, y + 4.6, p.z, 0.03, 3, 0.03); r.castShadow = r.receiveShadow = false;
    lamp(p.x, y + 1.8, p.z, { color: 0x7ff5e0, intensity: 0.8, distance: 8, flicker: 0.5 });
    ring("vetala", p, 1.1);
  }

  // ---- objective marker: a turning diamond over a thin shaft of light
  const marker = new THREE.Group(); marker.visible = false; root.add(marker);
  const markMat = M(new THREE.MeshBasicMaterial({ color: 0xffd60a, fog: false, transparent: true, opacity: 0.95 }));
  const beamMat = M(new THREE.MeshBasicMaterial({ color: 0xffd60a, fog: false, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending }));
  const gem = new THREE.Mesh(G(new THREE.OctahedronGeometry(0.34)), markMat); gem.scale.y = 1.5; marker.add(gem);
  const beam = new THREE.Mesh(G(new THREE.CylinderGeometry(0.09, 0.09, 9, 8, 1, true)), beamMat); beam.position.y = 5; marker.add(beam);
  const calmCol = new THREE.Color(0xffd60a), hotCol = new THREE.Color(0xff2a10);

  return {
    setRings(on) { for (const k in rings) rings[k].visible = !!on[k]; },
    showBasket(v) { basket.visible = v; if (basketLamp) basketLamp.set(v); },
    showChalk(v) { chalk.visible = v; },
    openBox(open) { lid.rotation.x = open ? -1.9 : 0; loot.visible = open; },
    ringBell(i) { const b = bells[i]; b.swing = 1; b.flash = 1; return { x: PLACES["bell" + i].x, y: b.pivot.parent.position.y + 1.6, z: PLACES["bell" + i].z }; },
    hintBell(i) { for (let k = 0; k < 4; k++) bells[k].hint = k === i; },
    marker(p, y, heat = 0) {
      if (!p) { marker.visible = false; return; }
      marker.visible = true; marker.position.set(p.x, y, p.z);
      markMat.color.copy(calmCol).lerp(hotCol, heat); beamMat.color.copy(markMat.color);
    },
    floatLamp() {
      floatK = 0; floater.visible = true; floater.position.copy(floatFrom);
      if (!floatLampH) floatLampH = lamp(floatFrom.x, floatFrom.y + 0.4, floatFrom.z, { intensity: 1, distance: 9, glow: 1.1 });
    },
    reset() { floatK = -1; floater.visible = false; if (floatLampH) floatLampH.set(false); floatLampH = null; this.openBox(false); this.hintBell(-1); },
    update(dt, t) {
      gem.rotation.y = t * 1.8; gem.position.y = ctx.calm ? 0 : Math.sin(t * 2.6) * 0.18;
      const s = ctx.calm ? 1 : 1 + Math.sin(t * 3.2) * 0.09;
      for (const k in rings) if (rings[k].visible) rings[k].scale.setScalar(rings[k].userData.s * s);
      ringMat.opacity = ctx.calm ? 0.45 : 0.45 + Math.sin(t * 3.2) * 0.18;
      for (let i = 0; i < 4; i++) {
        const b = bells[i];
        b.swing = Math.max(0, b.swing - dt * 0.9); b.flash = Math.max(0, b.flash - dt * 1.6);
        b.pivot.rotation.x = Math.sin(t * 9 + i) * 0.42 * b.swing;
        const glow = Math.max(b.flash * 2.6, b.hint ? 0.55 + Math.sin(t * 5) * 0.3 : 0);
        b.mat.emissiveIntensity = 0.12 + glow;
        if (b.l && b.l.setIntensity) b.l.setIntensity(0.35 + glow * 0.8);
      }
      if (floatK >= 0) {                                               // down the steps, onto the water, then it rides the current
        floatK = Math.min(1, floatK + dt / 7);
        const k = floatK * floatK * (3 - 2 * floatK);
        floater.position.lerpVectors(floatFrom, floatTo, k);
        floater.position.y = floatTo.y + (floatFrom.y - floatTo.y) * Math.pow(1 - k, 3) + Math.sin(t * 2) * 0.02;
        floater.position.x += floatK >= 1 ? Math.sin(t * 0.2) * 0.8 : 0;
      }
    },
    dispose() {
      for (const h of lamps) { try { h.dispose(); } catch (e) { /* gone */ } }
      ctx.scene.remove(root);
      for (const col of solids) { try { ctx.physics.untag(col); ctx.physics.world.removeCollider(col, false); } catch (e) { /* world already gone */ } }
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      for (const t of texs) t.dispose();
    },
  };
}

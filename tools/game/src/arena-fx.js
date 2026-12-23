// Cartoon effects for a stage: confetti / sparks, flashes, shock rings, smoke, laser beams, thrown things, pain
// bursts and signs. Everything lives in one group (in the stage's story space) and cleans itself up.
// createFx(parent, { scale }): scale (0..1) thins the particle counts on low quality.
import * as THREE from "three";

const MAX = 520;

export function textSprite(text, { fill = "#ffd60a", ink = "#0a0a0a", burst = null, size = 1 } = {}) {
  const c = document.createElement("canvas"); c.width = 512; c.height = 256;
  const g = c.getContext("2d");
  if (burst) {                                                    // jagged comic "pain" star
    g.beginPath();
    for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2, r = i % 2 ? 0.66 : 1; g[i ? "lineTo" : "moveTo"](256 + Math.cos(a) * 246 * r, 128 + Math.sin(a) * 122 * r); }
    g.closePath(); g.fillStyle = burst; g.fill(); g.lineWidth = 9; g.strokeStyle = ink; g.stroke();
    g.strokeStyle = "#e8122c"; g.lineWidth = 11; g.lineCap = "round";                   // throbbing anger veins
    for (const [ox, oy] of [[96, 54], [420, 60]]) for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; g.beginPath(); g.arc(ox + Math.cos(a) * 30, oy + Math.sin(a) * 30, 21, a + Math.PI - 0.8, a + Math.PI + 0.8); g.stroke(); }
  } else { g.fillStyle = fill; g.fillRect(8, 60, 496, 136); g.lineWidth = 10; g.strokeStyle = ink; g.strokeRect(8, 60, 496, 136); }
  let px = 96; const font = () => `900 ${px}px "Permanent Marker", Impact, sans-serif`;
  g.font = font(); while (g.measureText(text).width > (burst ? 330 : 460) && px > 30) { px -= 4; g.font = font(); }
  g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round";
  if (burst) { g.lineWidth = 16; g.strokeStyle = "#fff"; g.strokeText(text, 256, 134); }
  g.fillStyle = ink; g.fillText(text, 256, 134);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, toneMapped: false }));
  sp.scale.set(2 * size, size, 1);
  return sp;
}

export function createFx(parent, opts = {}) {
  let scale = opts.scale === undefined ? 1 : opts.scale;
  const group = new THREE.Group(); group.name = "arena-fx"; parent.add(group);
  const add = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const std = (color, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.6, emissive: color, emissiveIntensity: 0.28 }, o));
  const geo = {
    bit: new THREE.BoxGeometry(1, 1, 1), ball: new THREE.SphereGeometry(1, 14, 10), lump: new THREE.IcosahedronGeometry(1, 1), ring: new THREE.TorusGeometry(1, 0.07, 6, 32),
    beam: new THREE.CylinderGeometry(1, 1, 1, 8, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2), bar: new THREE.BoxGeometry(0.62, 0.2, 0.3), sole: new THREE.BoxGeometry(0.3, 0.09, 0.62),
    cone: new THREE.ConeGeometry(1, 1, 8), tor: new THREE.TorusGeometry(0.5, 0.07, 8, 40),
  };
  const mat = {
    gold: std(0xffc21a, { metalness: 0.85, roughness: 0.25, emissiveIntensity: 0.55 }), potato: std(0xb88a4a), pink: std(0xff4f94), white: std(0xfff4dc), sole: std(0x8a5a34), strap: std(0x2a1f18),
  };

  // ---- confetti / sparks: one instanced mesh
  const bits = new THREE.InstancedMesh(geo.bit, new THREE.MeshBasicMaterial({ fog: false }), MAX);
  bits.frustumCulled = false; group.add(bits);
  const P = Array.from({ length: MAX }, () => ({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 0, g: 0, spin: 0 }));
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
  for (let i = 0; i < MAX; i++) { bits.setMatrixAt(i, m4.makeScale(0, 0, 0)); bits.setColorAt(i, col.set(0xffffff)); }
  let next = 0;
  let alive = 0, dirty = false;
  function burst(p, { n = 30, colors = [0xffd60a], speed = 4, up = 2, size = 0.09, life = 1, gravity = 9 } = {}) {
    n = Math.max(1, Math.round(n * scale)); dirty = true;
    for (let k = 0; k < n; k++) {
      const i = next = (next + 1) % MAX, o = P[i], a = Math.random() * Math.PI * 2, el = Math.random() * 2 - 1, r = Math.sqrt(1 - el * el), s = speed * (0.35 + Math.random() * 0.65);
      o.life = life * (0.6 + Math.random() * 0.4); o.x = p.x; o.y = p.y; o.z = p.z; o.vx = Math.cos(a) * r * s; o.vz = Math.sin(a) * r * s; o.vy = el * s + up; o.s = size * (0.6 + Math.random() * 0.8); o.g = gravity; o.spin = Math.random() * 9;
      bits.setColorAt(i, col.set(colors[(Math.random() * colors.length) | 0]));
    }
    bits.instanceColor.needsUpdate = true;
  }

  // ---- short-lived meshes, each with its own update(t01)
  const live = [];
  const spawn = (mesh, dur, step, done) => { group.add(mesh); const item = { mesh, t: 0, dur, step, done }; live.push(item); step && step(0, mesh, 0); return item; };
  const flash = (p, color = 0xffd27a, radius = 1.4, dur = 0.35) => { const m = new THREE.Mesh(geo.ball, add(color, 0.9)); m.position.copy(p); m.userData.own = true; spawn(m, dur, (u) => { m.scale.setScalar(0.1 + radius * Math.sqrt(u)); m.material.opacity = 0.9 * (1 - u); }); };
  const ring = (from, to, color, r0, r1, dur) => { const m = new THREE.Mesh(geo.ring, add(color, 0.9)); m.userData.own = true; spawn(m, dur, (u) => { m.position.lerpVectors(from, to, u); m.lookAt(to.x + (to.x - from.x), to.y + (to.y - from.y), to.z + (to.z - from.z)); m.scale.setScalar(r0 + (r1 - r0) * u); m.material.opacity = 0.9 * (1 - u * u); }); };
  const shock = (p, color, radius, dur) => { const m = new THREE.Mesh(geo.ring, add(color, 0.9)); m.userData.own = true; m.rotation.x = Math.PI / 2; m.position.copy(p); spawn(m, dur, (u) => { m.scale.setScalar(0.2 + radius * u); m.material.opacity = 0.9 * (1 - u); }); };
  const smoke = (p, n = 7, color = 0x777777) => { n = Math.max(1, Math.round(n * (0.5 + 0.5 * scale))); for (let k = 0; k < n; k++) { const m = new THREE.Mesh(geo.lump, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.6, depthWrite: false })); m.userData.own = true; const dx = (Math.random() - 0.5) * 1.3, dz = (Math.random() - 0.5) * 1.3, rise = 0.6 + Math.random(); spawn(m, 0.9 + Math.random() * 0.5, (u) => { m.position.set(p.x + dx * u, p.y + rise * u, p.z + dz * u); m.scale.setScalar(0.12 + 0.34 * u); m.material.opacity = 0.6 * (1 - u); }); } };
  const beam = (from, to, color, dur, width = 0.05) => {
    const g = new THREE.Group(), core = new THREE.Mesh(geo.beam, add(0xffffff, 1)), glow = new THREE.Mesh(geo.beam, add(color, 0.55));
    g.add(core, glow); core.userData.own = glow.userData.own = true;
    spawn(g, dur, (u) => { const f = from(), t = to(), len = f.distanceTo(t), w = width * (0.8 + Math.random() * 0.6); g.position.copy(f); g.lookAt(t); core.scale.set(w * 0.45, w * 0.45, len); glow.scale.set(w * 1.8, w * 1.8, len); glow.material.opacity = 0.55 * (1 - u * u); });
  };

  const make = {
    potato: () => { const m = new THREE.Mesh(geo.lump, mat.potato); m.scale.set(0.2, 0.15, 0.16); return m; },
    gold: (s = 1) => { const g = new THREE.Group(), bar = new THREE.Mesh(geo.bar, mat.gold), lid = new THREE.Mesh(geo.bar, mat.gold); lid.scale.set(0.72, 0.45, 0.7); lid.position.y = 0.13; g.add(bar, lid); g.scale.setScalar(s); return g; },
    lotus: (s = 1) => { const g = new THREE.Group(), core = new THREE.Mesh(geo.ball, mat.pink); core.scale.setScalar(0.2); g.add(core); for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2, p = new THREE.Mesh(geo.cone, mat.pink); p.scale.set(0.09, 0.26, 0.05); p.position.set(Math.cos(a) * 0.17, 0.1, Math.sin(a) * 0.17); p.rotation.set(Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.7); g.add(p); } g.scale.setScalar(s); return g; },
    momo: () => { const g = new THREE.Group(), body = new THREE.Mesh(geo.ball, mat.white), tip = new THREE.Mesh(geo.cone, mat.white); body.scale.set(0.2, 0.15, 0.2); tip.scale.set(0.09, 0.13, 0.09); tip.position.y = 0.16; g.add(body, tip); return g; },
    chappal: () => { const g = new THREE.Group(), s = new THREE.Mesh(geo.sole, mat.sole), strap = new THREE.Mesh(geo.tor, mat.strap); strap.scale.set(0.24, 0.24, 0.24); strap.position.set(0, 0.06, -0.08); g.add(s, strap); g.scale.setScalar(1.25); return g; },
    chakra: () => { const g = new THREE.Group(), rim = new THREE.Mesh(geo.tor, mat.gold), glow = new THREE.Mesh(geo.tor, add(0xffd060, 0.8)); glow.scale.setScalar(1.25); glow.userData.own = true; g.add(rim, glow); for (let k = 0; k < 4; k++) { const s = new THREE.Mesh(geo.bit, mat.gold); s.scale.set(0.04, 1, 0.04); s.rotation.z = (k * Math.PI) / 4; g.add(s); } g.scale.setScalar(1.2); return g; },
  };
  // throw a mesh from a to b on an arc (functions so a moving target is followed)
  const throwIt = (mesh, from, to, dur, { arc = 0, spin = [6, 4, 0], done } = {}) => {
    const a = from.clone(), b = to.clone();
    spawn(mesh, dur, (u) => { mesh.position.lerpVectors(a, b, u); mesh.position.y += Math.sin(Math.PI * u) * arc; mesh.rotation.set(spin[0] * u * dur, spin[1] * u * dur, spin[2] * u * dur); }, done);
  };

  const pain = (where, word) => {
    const sp = textSprite(word, { burst: "#ffd60a", size: 0.95 }); sp.userData.own = true;
    spawn(sp, 1.15, (u) => { const p = where(); const pop = u < 0.15 ? 0.3 + u / 0.15 : 1.3 - Math.min(0.3, (u - 0.15)); sp.position.set(p.x, p.y + 0.15 * u, p.z); sp.scale.set(1.9 * pop * 0.85, 0.95 * pop * 0.85, 1); sp.material.rotation = Math.sin(u * 30) * 0.09; sp.material.opacity = u > 0.8 ? (1 - u) / 0.2 : 1; });
  };

  const release = (item) => {
    group.remove(item.mesh);
    item.mesh.traverse((o) => { if (o.userData.own) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } });
  };
  function update(dt) {
    for (let i = live.length - 1; i >= 0; i--) {
      const it = live[i]; it.t += dt; const u = Math.min(1, it.t / it.dur);
      it.step && it.step(u, it.mesh, dt);
      if (u >= 1) { live.splice(i, 1); release(it); it.done && it.done(); }
    }
    if (!dirty) return;
    alive = 0;
    for (let i = 0; i < MAX; i++) {
      const o = P[i]; if (o.life <= 0) continue;
      o.life -= dt; o.vy -= o.g * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
      const s = o.life <= 0 ? 0 : o.s * Math.min(1, o.life * 3);
      m4.compose(v.set(o.x, o.y, o.z), q.setFromEuler(e.set(o.life * o.spin, o.life * o.spin * 0.7, 0)), sc.set(s, s * 0.45, s));
      bits.setMatrixAt(i, m4); if (o.life > 0) alive++;
    }
    bits.instanceMatrix.needsUpdate = true;
    if (!alive) dirty = false;                                      // nothing left in the air: stop touching the buffer until the next burst
  }
  function clear() {
    for (const it of live.splice(0)) release(it);
    for (let i = 0; i < MAX; i++) { P[i].life = 0; bits.setMatrixAt(i, m4.makeScale(0, 0, 0)); }
    bits.instanceMatrix.needsUpdate = true; dirty = false;
  }
  return {
    group, burst, flash, ring, shock, smoke, beam, make, throwIt, pain, spawn, update, clear, setScale(v) { scale = v; },
    dispose() { clear(); parent.remove(group); bits.dispose(); bits.material.dispose(); for (const g of Object.values(geo)) g.dispose(); for (const m of Object.values(mat)) m.dispose(); },
  };
}

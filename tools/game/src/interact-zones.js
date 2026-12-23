// Writeup zones (owner: interactions agent): one per blog writeup. A zone is simply a pandit standing there (agent G, life, builds him and reads
// kit.zoneAnchors[i].pandit); everything here is light dressing and NOTHING solid: no platform, ramp, lectern, lamp stand or stele, no static collider at all.
//   * a floating palm-leaf manuscript beside the pandit (glows warmly until the zone is visited, then dims) and a few diyas on the ground
//   * a slim warm beam that fades out high up, so zones can be spotted from afar (a thin glowing column at night, a faint warm haze by day)
//   * a title bubble (billboard sprite) floating above his head with the post title; it grows with distance and is stamped VISITED once read
// Everything that glows follows ctx.clock (lampLevel / daylight). Reacts to zone:enter (lamp flare, sparks), progress:reset and cleared.
// kit.zoneAnchors[i] = { pandit:{x,y,z,yaw}, lectern:{...}, platform:{...} } (lectern and platform just point at the pandit).
import * as THREE from "three";
import { TAU, smooth } from "./interact-kit.js";

const BLEND_ADD = { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor };
const BLEND_PREMUL = { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
const cA = new THREE.Color();

// ------------------------------------------------------------------ shaders
const BEAM_VERT = /* glsl */`
uniform float uH;
varying vec3 vN; varying vec3 vV; varying float vH; varying float vD; varying float vAng; varying float vY;
void main() {
  vH = position.y; vAng = atan(position.z, position.x);
  vec3 pos = position; pos.y *= uH; vY = pos.y;
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vD = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const BEAM_FRAG = /* glsl */`
uniform float uTime, uVis, uSurge, uFog, uCalm, uBright, uCore, uDay, uLamp;
varying vec3 vN; varying vec3 vV; varying float vH; varying float vD; varying float vAng; varying float vY;
float h21(vec2 p) { p = fract(p * vec2(233.34, 851.73)); p += dot(p, p + 23.45); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
void main() {
  float fres = pow(abs(dot(normalize(vN), normalize(vV))), mix(1.8, 1.2, uCore));
  float h = vH;
  float fall = pow(max(1.0 - h, 0.0), 1.25);
  float base = exp(-h * 16.0) * 0.8 * (1.0 - 0.8 * uCore);
  float spd = mix(1.0, 0.5, uVis) * mix(1.0, 0.5, uCalm);
  float n1 = vn(vec2(vAng * 2.4 + 10.0, vY * 0.09 - uTime * 0.7 * spd));
  float n2 = vn(vec2(vAng * 5.2, vY * 0.2 - uTime * 1.4 * spd));
  float streak = 0.45 + 0.9 * n1 * n1 + 0.35 * n2;
  float I = (fall * streak * 0.7 + base) * fres;
  I *= smoothstep(1.6, 6.5, vY);                                         // starts above head height
  vec3 c = mix(vec3(1.0, 0.42, 0.07), vec3(1.0, 0.8, 0.3), fres * (0.4 + 0.6 * fall));
  c = mix(c, vec3(1.0, 0.72, 0.22), uVis * 0.6);
  float near = smoothstep(1.0, 6.0, vD);
  float f = 1.0 - exp(-uFog * uFog * vD * vD);
  float k = uBright * (1.0 + 1.6 * uSurge) * mix(1.0, 0.45, uVis) * near * (1.0 - 0.5 * f);
  float add = I * k * uLamp * (1.0 - 0.6 * uDay);                        // night: a thin glowing column
  float haze = I * k * uDay * 0.9;                                       // day: a faint warm haze that darkens the sky a touch
  gl_FragColor = vec4(c * (add * 0.75 + haze * 0.1), haze * 0.7);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const EMBER_VERT = /* glsl */`
attribute vec4 aSeed;
uniform float uTime, uR, uH, uVis, uSurge, uScale, uFog, uCalm, uLamp;
uniform vec3 uCenter;
varying float vA; varying vec3 vC;
void main() {
  float sp = (0.08 + aSeed.z * 0.1) * mix(1.0, 0.55, uVis) * mix(1.0, 0.6, uCalm);
  float f = fract(uTime * sp + aSeed.w);
  float ang = aSeed.x * 6.2832 + uTime * (0.3 + aSeed.y * 0.5) * mix(1.0, 0.5, uVis) + f * 2.5;
  float rad = mix(uR * 0.6, 0.15, pow(f, 0.7)) * (0.35 + 0.65 * aSeed.y);
  float h = f * uH * (0.15 + 0.25 * aSeed.z);
  vec3 wp = uCenter + vec3(cos(ang) * rad, 0.2 + h + 0.25 * sin(uTime * 2.0 + aSeed.x * 40.0), sin(ang) * rad);
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  float d = max(-mv.z, 0.1);
  float size = (0.11 + 0.16 * aSeed.z) * (1.0 + uSurge) * sin(f * 3.14159);
  gl_PointSize = clamp(size * uScale / d, 0.0, 48.0);
  float fogF = 1.0 - exp(-uFog * uFog * d * d);
  vA = (1.0 - fogF * 0.7) * smoothstep(0.0, 0.1, f) * (1.0 - f) * mix(1.0, 0.5, uVis) * (0.2 + 0.8 * uLamp);
  vC = mix(vec3(1.0, 0.5, 0.1), vec3(1.0, 0.85, 0.35), aSeed.y) * (1.0 + 1.2 * uSurge) * 1.5;
  gl_Position = projectionMatrix * mv;
}`;
const EMBER_FRAG = /* glsl */`
varying float vA; varying vec3 vC;
void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0; float r2 = dot(c, c);
  if (r2 > 1.0 || vA < 0.004) discard;
  float s = exp(-r2 * 3.2) * (1.0 - r2);
  gl_FragColor = vec4(vC * s * vA, 0.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;


// ------------------------------------------------------------------ canvas drawing
const wrapText = (g, text, maxW) => {
  const toks = []; for (const w of text.split(/\s+/)) { if (!w) continue; if (g.measureText(w).width <= maxW) toks.push(w); else { let cur = ""; for (const part of w.split(/(?<=[-_/.])/)) { if (g.measureText(cur + part).width > maxW && cur) { toks.push(cur); cur = part; } else cur += part; } if (cur) toks.push(cur); } }
  const lines = []; let line = "";
  for (const t of toks) { const test = line ? line + " " + t : t; if (g.measureText(test).width > maxW && line) { lines.push(line); line = t; } else line = test; }
  if (line) lines.push(line); return lines;
};
const fitLines = (g, text, family, weight, maxW, maxLines, maxH, sizes, lh) => {
  for (const s of sizes) {
    g.font = `${weight} ${s}px ${family}`; const lines = wrapText(g, text, maxW);
    if (lines.length <= maxLines && lines.length * s * lh <= maxH && lines.every((l) => g.measureText(l).width <= maxW)) return { size: s, lines };
  }
  const s = sizes[sizes.length - 1]; g.font = `${weight} ${s}px ${family}`; let lines = wrapText(g, text, maxW);
  if (lines.length > maxLines) { lines = lines.slice(0, maxLines); let l = lines[maxLines - 1]; while (l.length > 3 && g.measureText(l + "...").width > maxW) l = l.slice(0, -1); lines[maxLines - 1] = l + "..."; }
  return { size: s, lines };
};
const splitTitle = (title) => {
  const m = title.match(/^(.{2,38}?):\s+(.+)$/);
  return m ? { head: m[1], sub: m[2] } : { head: title, sub: "" };
};
function drawPlate(g, w, h, zone, vis, total) {
  const post = zone.post || {}, { head, sub } = splitTitle((post.title || "untitled").trim());
  const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, "#15120c"); bg.addColorStop(1, "#070604"); g.fillStyle = bg; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 1100; i++) { g.fillStyle = `rgba(255,214,10,${Math.random() * 0.04})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2); }
  const gold = vis ? "#ffcf55" : "#ffd60a", warm = vis ? "#d9a441" : "#ff8a1f";
  g.lineWidth = 7; g.strokeStyle = gold; g.strokeRect(20, 20, w - 40, h - 40);
  g.lineWidth = 2.5; g.strokeStyle = warm; g.strokeRect(38, 38, w - 76, h - 76);
  // corner diamonds + a little lotus top centre
  g.fillStyle = gold; for (const [cx, cy] of [[38, 38], [w - 38, 38], [38, h - 38], [w - 38, h - 38]]) { g.save(); g.translate(cx, cy); g.rotate(Math.PI / 4); g.fillRect(-9, -9, 18, 18); g.restore(); }
  g.save(); g.translate(w / 2, 40); g.fillStyle = "#070604"; g.fillRect(-84, -14, 168, 28); g.fillStyle = warm;
  for (let i = -2; i <= 2; i++) { g.save(); g.translate(i * 30, 0); g.rotate(Math.PI / 4); const s = i === 0 ? 11 : 7; g.fillRect(-s, -s, s * 2, s * 2); g.restore(); } g.restore();
  g.textBaseline = "alphabetic"; g.textAlign = "left";
  g.font = 'bold 34px "JetBrains Mono", monospace'; g.fillStyle = warm; g.fillText("NO. " + (post.no || String(zone.index + 1).padStart(2, "0")), 66, 104);
  g.textAlign = "right"; g.fillStyle = "rgba(239,233,214,0.55)"; g.font = '28px "JetBrains Mono", monospace'; g.fillText(String(zone.index + 1) + " / " + Math.max(total || 0, zone.index + 1), w - 66, 104); g.textAlign = "left";
  const hasSub = !!sub, areaTop = 128, areaH = hasSub ? 268 : 330;
  const t = fitLines(g, head.toUpperCase(), "Anton, Impact, sans-serif", "", w - 140, 3, areaH, [210, 180, 156, 136, 118, 102, 88, 76, 64], 1.02);
  g.font = `${t.size}px Anton, Impact, sans-serif`; g.textAlign = "center";
  const blockH = t.lines.length * t.size * 1.02; let y = areaTop + (areaH - blockH) / 2 + t.size * 0.9;
  g.shadowColor = vis ? "rgba(255,190,60,0.45)" : "rgba(255,200,30,0.8)"; g.shadowBlur = 22; g.fillStyle = vis ? "#ffe39a" : "#ffe14a";
  for (const l of t.lines) { g.fillText(l, w / 2, y); y += t.size * 1.02; }
  g.shadowBlur = 0;
  if (hasSub) {
    const s = fitLines(g, sub, '"JetBrains Mono", monospace', "bold", w - 150, 3, 120, [36, 32, 29, 26], 1.22);
    g.font = `bold ${s.size}px "JetBrains Mono", monospace`; g.fillStyle = "#efe9d6"; let sy = 414 + s.size;
    for (const l of s.lines) { g.fillText(l, w / 2, sy); sy += s.size * 1.22; }
  }
  g.strokeStyle = warm; g.lineWidth = 2; g.beginPath(); g.moveTo(w * 0.3, h - 112); g.lineTo(w * 0.7, h - 112); g.stroke();
  g.fillStyle = warm; g.font = '40px "Permanent Marker", cursive'; g.fillText(vis ? "read it again" : "meet the pandit", w / 2, h - 66);
  if (vis) {   // passport-style stamp, tucked into the lower right corner so the title stays readable
    g.save(); g.translate(w * 0.8, h * 0.78); g.rotate(-0.2); g.globalAlpha = 0.9; g.strokeStyle = "#ff8a1f"; g.fillStyle = "#ff8a1f"; g.lineWidth = 5;
    g.font = '58px "Permanent Marker", cursive'; const tw = g.measureText("VISITED").width; g.strokeRect(-tw / 2 - 14, -56, tw + 28, 78);
    g.shadowColor = "rgba(255,120,20,0.8)"; g.shadowBlur = 10; g.fillText("VISITED", 0, 0); g.restore();
  }
}

// ------------------------------------------------------------------ the title bubble: a billboard above the pandit (rounded panel + tail, transparent corners)
const BUB_W = 1024, BUB_H = 728, BUB_BODY = 640;
const roundRectPath = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r); g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h); g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath(); };
function drawBubble(g, zone, vis, total) {
  g.clearRect(0, 0, BUB_W, BUB_H);
  g.save(); roundRectPath(g, 0, 0, BUB_W, BUB_BODY, 26); g.clip(); drawPlate(g, BUB_W, BUB_BODY, zone, vis, total); g.restore();
  const gold = vis ? "#ffcf55" : "#ffd60a", cx = BUB_W / 2;
  g.beginPath(); g.moveTo(cx - 56, BUB_BODY - 4); g.lineTo(cx, BUB_H - 6); g.lineTo(cx + 56, BUB_BODY - 4); g.closePath(); g.fillStyle = "#0b0906"; g.fill();
  g.lineWidth = 7; g.lineJoin = "round"; g.strokeStyle = gold; g.beginPath(); g.moveTo(cx - 56, BUB_BODY - 8); g.lineTo(cx, BUB_H - 9); g.lineTo(cx + 56, BUB_BODY - 8); g.stroke();
}

// ------------------------------------------------------------------ a zone = a pandit standing there (agent G builds him) + light, non-colliding dressing only:
// a floating palm-leaf manuscript and a few diyas beside him, a slim fading beam and a title bubble above his head. No static colliders at all.
const PZ = 1.7;   // the pandit stands this far from the chosen site centre, towards the landmark (the same x,z as before)
const BUBBLE_UP = 3.7, BUBBLE_W = 3.6;

export async function createZones(kit) {
  const { ctx, H, uni } = kit;
  const zones = ctx.zones;
  kit.zoneAnchors = kit.zoneAnchors || [];
  if (!zones || !zones.length) return null;
  await kit.fontsReady;
  const fx = () => kit.fx, clock = ctx.clock, m4 = kit.mat4;
  const lowQ = kit.lvl === "low", total = zones.length;
  const lampLvl = () => (clock && typeof clock.lampLevel === "number" ? clock.lampLevel : 1);
  const dayLvl = () => (clock && typeof clock.daylight === "number" ? clock.daylight : 0);

  // shared geometry / materials
  const beamGeo = kit.own(new THREE.CylinderGeometry(1.25, 0.34, 1, 24, 1, true)); beamGeo.translate(0, 0.5, 0);
  const diyaBowl = kit.own(kit.lathe([[0, 0], [0.07, 0], [0.15, 0.03], [0.2, 0.09], [0.18, 0.125], [0.13, 0.1], [0.0, 0.085]], 12));
  const jit = (k) => Math.sin(k * 12.9898) * 0.5 + Math.sin(k * 78.233) * 0.5;
  const leafParts = [], frameParts = [];   // the manuscript bundle (the leaves glow, boards and cord do not): built once, shared by every zone
  for (let k = 0; k < 9; k++) leafParts.push({ g: new THREE.BoxGeometry(0.98, 0.014, 0.23), c: () => cA.setHex(k % 2 ? 0xf1dfa2 : 0xe6d08a), m: m4(jit(k) * 0.016, 0.006 + k * 0.0142 - 0.06, jit(k + 9) * 0.012, 0, jit(k + 3) * 0.03, 0) });
  frameParts.push({ g: new THREE.BoxGeometry(1.04, 0.026, 0.28), c: 0x3a2412, m: m4(0, -0.074, 0) }, { g: new THREE.BoxGeometry(1.04, 0.026, 0.28), c: 0x3a2412, m: m4(0, 0.085, 0) },
    { g: new THREE.BoxGeometry(0.03, 0.18, 0.3), c: 0xc2271a, m: m4(-0.22, 0.006, 0) }, { g: new THREE.BoxGeometry(0.03, 0.18, 0.3), c: 0xc2271a, m: m4(0.28, 0.006, 0) }, { g: new THREE.SphereGeometry(0.05, 8, 6), c: 0xc2271a, m: m4(-0.22, 0.11, 0.12) });
  const leafGeo = kit.merged(leafParts), frameGeo = kit.merged(frameParts), frameMat = kit.std({ vertexColors: true, roughness: 0.7, emissive: 0x1a0e04, emissiveIntensity: 0.5 });
  const Zs = [];
  const ownKeep = (zone) => (k) => Math.hypot(k.x - zone.x, k.z - zone.z) < k.r;   // a keepOut circle that holds the zone slot belongs to that landmark

  // ---- where the pandit stands: on the landmark side of the zone (forward = zone.yaw), clear of world structures (physics rays); same choice as round 4
  const sites = zones.map((zone) => {
    const R = zone.radius, th = zone.yaw, fx_ = -Math.sin(th), fz_ = -Math.cos(th), rx = Math.cos(th), rz = -Math.sin(th);
    const cands = [];
    for (const A of [0.5, 0.42, 0.58, 0.3, 0.66, 0.15, 0]) for (const L of [0, 0.3, -0.3, 0.5, -0.5]) cands.push({ A: A * R, L: L * R, s: Math.abs(A - 0.5) * 0.7 + Math.abs(L) * 1.1 });
    cands.sort((p, q) => p.s - q.s);
    for (const c of cands) {
      const x = zone.x + fx_ * c.A + rx * c.L, z = zone.z + fz_ * c.A + rz * c.L;
      if (kit.free(x, z, 2.7, { inZone: true, onRoad: true, slope: 1.0, keepK: 0.3, keepSkip: ownKeep(zone) })) { kit.claim(x, z, 3.4); return { x, z }; }
    }
    const x = zone.x + fx_ * 0.5 * R, z = zone.z + fz_ * 0.5 * R; kit.claim(x, z, 3.4); console.warn("[zones] pandit site " + zone.index + ": no clear spot, using the landmark side anyway"); return { x, z, fallback: true };
  });
  zones.forEach((zone) => kit.claim(zone.x, zone.z, zone.radius + 2.5));

  function build(zone, site) {
    const R = zone.radius, i = zone.index, th = zone.yaw, fwx = -Math.sin(th), fwz = -Math.cos(th);
    const grp = new THREE.Group(); grp.position.set(zone.x, zone.y, zone.z); grp.name = "zone-" + i; kit.group.add(grp);
    const Z = { zone, grp, vis: ctx.progress.has(i) ? 1 : 0, surge: 0, erupt: -1, lamps: [], flames: [], boost: [] };
    const shared = { uTime: uni.uTime, uFog: uni.uFog, uCalm: uni.uCalm };
    // frame at the pandit's feet: +Z = towards the approach (away from the landmark), +X to the side
    const px = site.x + fwx * PZ, pz = site.z + fwz * PZ, py = H(px, pz);
    const WP = (lx, ly, lz) => new THREE.Vector3(px + lx * Math.cos(th) + lz * Math.sin(th), py + ly, pz - lx * Math.sin(th) + lz * Math.cos(th));
    const add = (o, flick = 0.3, main = false, ms = false) => { const lp = kit.lamp(Object.assign({ color: 0xffb347, flicker: flick }, o)); if (lp) Z.lamps.push({ h: lp, base: o.intensity, cur: o.intensity, main, ms }); return lp; };

    // ================= the floating manuscript (no collider) =================
    {
      const mp = WP(0.95, 0.85, 0.55);
      Z.msMat = kit.own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, emissive: 0xffc060, emissiveIntensity: 1.0 }));
      const ms = new THREE.Group(); ms.position.copy(mp); ms.rotation.x = -0.28;
      const leaves = new THREE.Mesh(leafGeo, Z.msMat); leaves.name = "manuscript"; ms.add(leaves, new THREE.Mesh(frameGeo, frameMat)); kit.group.add(ms);
      Z.ms = ms; Z.msBase = mp.clone(); Z.glowPos = mp.clone();
      add({ position: mp.clone().add(new THREE.Vector3(0, 0.25, 0)), color: 0xffd27a, intensity: 0.45, distance: 4.2, glow: 0.5 }, 0.1, false, true);
    }
    // ================= a few diyas on the ground beside him (flat clay bowls + flames, no colliders) =================
    {
      const parts = [];
      for (const [lx, lz] of [[-0.95, 0.55], [-1.3, 1.05], [0.3, 1.25]]) {
        const p = WP(lx, 0, lz), gy = H(p.x, p.z);
        parts.push({ g: diyaBowl, c: (qx, qy) => (qy - gy > 0.1 ? 0x7a3418 : 0xb8582e), m: m4(p.x, gy + 0.02, p.z, 0, lx * 5, 0, 1.2) });
        const f = fx().flames.add(p.x, gy + 0.16, p.z, 1.3); if (f) Z.boost.push({ f, s: 1.3 });
        add({ position: new THREE.Vector3(p.x, gy + 0.45, p.z), color: 0xffa940, intensity: 0.35, distance: 3.6, glow: 0.6 }, 0.55);
      }
      kit.deco.add("clay", parts, px, pz);
    }
    add({ position: WP(0, 2.1, 0.5), color: 0xffc15a, intensity: 0.9, distance: R * 1.4, glow: 0.8 }, 0.18, true);   // soft light on the pandit

    // ================= the slim beam (rises from the pandit, starts above head height, fades out) =================
    {
      const mk = (core) => {
        const u = Object.assign({ uH: { value: 70 }, uVis: { value: Z.vis }, uSurge: { value: 0 }, uBright: { value: core ? 0.7 : 0.5 }, uCore: { value: core }, uDay: { value: 0 }, uLamp: { value: 1 } }, shared);
        const m = kit.own(new THREE.ShaderMaterial({ uniforms: u, vertexShader: BEAM_VERT, fragmentShader: BEAM_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, ...BLEND_PREMUL }));
        const mesh = new THREE.Mesh(beamGeo, m); mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.position.set(px - zone.x, py - zone.y, pz - zone.z); mesh.name = core ? "beam-core" : "beam";
        if (core) mesh.scale.set(0.2, 1, 0.2); grp.add(mesh); return u;
      };
      Z.beamU = mk(0); Z.coreU = mk(1);
    }
    // ================= a few embers drifting up from the manuscript =================
    {
      const n = Math.round((lowQ ? 14 : 24) * (kit.lvl === "medium" ? 0.8 : 1)), seed = new Float32Array(n * 4);
      for (let k = 0; k < n; k++) { seed[k * 4] = kit.rng(); seed[k * 4 + 1] = Math.sqrt(kit.rng()); seed[k * 4 + 2] = kit.rng(); seed[k * 4 + 3] = kit.rng(); }
      const g = kit.own(new THREE.BufferGeometry()); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 4)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
      Z.emberU = Object.assign({ uR: { value: 1.3 }, uH: { value: 9 }, uVis: { value: Z.vis }, uSurge: { value: 0 }, uScale: { value: 800 }, uLamp: { value: 1 }, uCenter: { value: Z.msBase.clone() } }, shared);
      const m = kit.own(new THREE.ShaderMaterial({ uniforms: Z.emberU, vertexShader: EMBER_VERT, fragmentShader: EMBER_FRAG, transparent: true, depthWrite: false, fog: false, ...BLEND_ADD }));
      const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 8; pts.name = "embers";
      pts.onBeforeRender = (renderer, scene, camera) => { const rt = renderer.getRenderTarget(), h = rt ? rt.height : renderer.getDrawingBufferSize(new THREE.Vector2()).y; m.uniforms.uScale.value = h / (2 * Math.tan((camera.fov || 60) * Math.PI / 360)); m.uniformsNeedUpdate = true; };
      grp.add(pts);
    }
    // ================= the title bubble: a billboard sprite above his head (no collider) =================
    {
      const tex = kit.canvasTex(BUB_W, BUB_H, (g) => drawBubble(g, zone, Z.vis > 0.5, total), { aniso: 4 });
      const mat = kit.own(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, color: new THREE.Color(1.2, 1.2, 1.2) }));
      const sp = new THREE.Sprite(mat); sp.center.set(0.5, 0); sp.position.set(px, py + BUBBLE_UP, pz); sp.scale.set(BUBBLE_W, BUBBLE_W * BUB_H / BUB_W, 1); sp.renderOrder = 12; sp.name = "zone-title";
      kit.group.add(sp); Z.bubble = { tex, mat, sp, drawn: Z.vis > 0.5 };
    }
    // anchors for the life agent: the pandit stands exactly here. `lectern` and `platform` stay (pointing at him) so nothing that reads them breaks.
    const yaw = th + Math.PI;
    kit.zoneAnchors[i] = { pandit: { x: px, y: py, z: pz, yaw }, lectern: { x: px, y: py, z: pz, top: py + 1.0, yaw }, platform: { x: px, y: py, z: pz, w: 0, d: 0, yaw: th, ramp: 0 } };
    kit.steles[i] = { x: px, z: pz, y: py, th };   // (kept for the collectible "hidden spots": they sit a few metres behind the pandit)
    Z.pos = { x: px, y: py, z: pz };
    return Z;
  }

  for (let i = 0; i < zones.length; i++) {
    try { Zs.push(build(zones[i], sites[i])); }
    catch (e) {
      console.error("[zones] marker " + i + " failed", e); Zs.push(null);
      const z = zones[i]; if (!kit.zoneAnchors[i]) { const a = { x: z.x, y: z.y, z: z.z }; kit.zoneAnchors[i] = { pandit: { ...a, yaw: z.yaw + Math.PI }, lectern: { ...a, top: z.y + 1, yaw: z.yaw + Math.PI }, platform: { ...a, w: 0, d: 0, yaw: z.yaw, ramp: 0 } }; }
    }
  }

  // ---- reactions: a warm lamp flare and sparks (no flowers, nothing solid)
  const flare = (Z, strong) => {
    const f = fx(), L = Z.glowPos;
    f.sparks(L.x, L.y + 0.1, L.z, strong ? 46 : 16, { color: 0xffc23a, speed: 3.2, up: 3, life: 1.4, size: 0.22, gravity: 2 });
    f.flash(L.x, L.y + 0.2, L.z, { color: 0xffd27a, size: strong ? 3.4 : 2.2, life: 0.4, alpha: 0.7 });
    f.light(L.x, L.y + 1.2, L.z, { intensity: strong ? 4.5 : 2.6, distance: Z.zone.radius * 3, life: 2.2 });
    for (const l of Z.lamps) { try { l.h.set(false); l.h.set(true); } catch (err) { /* lamp gone */ } }
  };
  kit.on("zone:enter", (e) => { const Z = Zs[e && e.zone && e.zone.index]; if (!Z) return; const first = !!e.first; Z.surge = first ? 1 : 0.55; flare(Z, first); });
  kit.on("progress:reset", () => { for (const Z of Zs) if (Z) Z.surge = 0.35; });
  kit.on("cleared", () => { Zs.forEach((Z, k) => { if (Z) Z.erupt = ctx.time + 0.8 + k * 0.28; }); });

  const redrawBubble = (Z) => {
    const B = Z.bubble; if (!B) return; const vis = Z.vis > 0.5; if (B.drawn === vis) return; B.drawn = vis;
    drawBubble(B.tex.userData.canvas.getContext("2d"), Z.zone, vis, total); B.tex.needsUpdate = true;
  };

  let frame = 0;
  return {
    update(dt, t) {
      frame++;
      const calm = ctx.calm, L = lampLvl(), D = dayLvl(), cam = ctx.camera.position;
      for (let i = 0; i < Zs.length; i++) {
        const Z = Zs[i]; if (!Z) continue; const zone = Z.zone;
        const target = ctx.progress.has(zone.index) ? 1 : 0;
        Z.vis += (target - Z.vis) * Math.min(1, dt * 1.7); if (Math.abs(Z.vis - target) < 0.004) Z.vis = target;
        if (Z.erupt >= 0 && ctx.time >= Z.erupt) {   // `cleared`: every pandit's spot flares up, staggered along the tour
          Z.erupt = -1; Z.surge = 1.5; const f = fx(), p = Z.glowPos;
          f.sparks(p.x, p.y + 0.4, p.z, 80, { color: 0xffd060, speed: 6, up: 9, life: 2.4, size: 0.3, gravity: 3 }); f.flash(p.x, p.y + 0.4, p.z, { color: 0xffd27a, size: 4.2, life: 0.6, alpha: 0.7 });
          f.light(p.x, p.y + 1.5, p.z, { intensity: 6, distance: zone.radius * 4, life: 3.2 });
        }
        Z.surge = Math.max(0, Z.surge - dt * (calm ? 0.4 : 0.5));
        const pulse = 1 + (calm ? 0.04 : 0.1) * Math.sin(t * 2.0 + i);
        for (const u of [Z.beamU, Z.coreU]) { u.uVis.value = Z.vis; u.uSurge.value = Z.surge; u.uDay.value = D; u.uLamp.value = 0.25 + 0.75 * L; u.uBright.value = (u.uCore.value ? 0.7 : 0.5) * (1 + 0.8 * D) * pulse; }
        Z.emberU.uVis.value = Z.vis; Z.emberU.uSurge.value = Z.surge; Z.emberU.uLamp.value = L;
        // the manuscript hovers and turns slowly; it glows warmly until it has been read, then settles; it follows the lamp level so it is not lit-from-inside by day
        Z.ms.position.y = Z.msBase.y + 0.07 * Math.sin(t * 1.7 + i * 1.3); Z.ms.rotation.y = t * 0.45 + i; Z.glowPos.y = Z.ms.position.y;
        Z.msMat.emissiveIntensity = (1.15 - 0.85 * Z.vis) * (0.3 + 0.7 * L) * (1 + 0.9 * Z.surge) * (1 + (calm ? 0.03 : 0.08) * Math.sin(t * 3.1 + i));
        for (const b of Z.boost) b.f.s = b.s * (1 + 0.8 * Z.surge);
        if (((frame + i) & 3) === 0) for (const l of Z.lamps) {
          const want = l.base * (l.ms ? 1 - 0.75 * Z.vis : 1 - 0.28 * Z.vis) * (1 + Z.surge * (l.main ? 0.8 : 0.5)); if (Math.abs(want - l.cur) > 0.02) { l.cur = want; try { l.h.setIntensity(want); } catch (e) { /* lamp gone */ } }
        }
        // the title bubble: redrawn when the zone becomes visited, grows with distance so it can be read from afar, fades out when you are right under it
        const B = Z.bubble; if (B) {
          if (((frame + i) & 7) === 0) redrawBubble(Z);
          const dx = B.sp.position.x - cam.x, dy = B.sp.position.y - cam.y, dz = B.sp.position.z - cam.z, dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
          const k = Math.min(2.3, Math.max(0.8, 0.7 + dist * 0.03));
          B.sp.scale.set(BUBBLE_W * k, BUBBLE_W * BUB_H / BUB_W * k, 1);
          B.mat.opacity = (Z.vis > 0.5 ? 0.8 : 1) * (0.1 + 0.9 * smooth(3.5, 10, dist));
        }
        // a few embers drifting off the manuscript while someone stands in the zone
        if (zone.inside && frame % 6 === 0 && !calm) { const p = Z.glowPos; fx().sparks(p.x + (Math.random() - 0.5) * 0.5, p.y + 0.15, p.z + (Math.random() - 0.5) * 0.5, 1, { color: 0xffc060, speed: 0.3, up: 1.2, size: 0.12, life: 1.6, gravity: -0.4 }); }
      }
    },
    dispose() { for (const Z of Zs) if (Z && Z.bubble) Z.bubble.tex.dispose(); },
  };
}

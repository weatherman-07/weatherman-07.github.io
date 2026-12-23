// Scholar's stations (owner: interactions agent): one per blog writeup. At each zone a pandit (agent G, life) hands you the writeup.
//   * a carved stone lectern (vyasa peetham) on a low platform with a ramp on the approach side, two brass standing lamps and a lit oil lamp
//   * a glowing palm-leaf manuscript bundle on the lectern (bright and warm until visited, then dim and calm)
//   * the carved title stele with the post title on a glowing plate (canvas texture), stamped when visited
//   * a slim warm beacon (a thin additive column at night, a faint warm haze by day), embers rising from the lamps, a ring of diyas
// Exposes kit.zoneAnchors[i] = { pandit:{x,y,z,yaw}, lectern:{x,y,z,top,yaw}, platform:{...} } for the life agent.
// Everything that glows follows ctx.clock (lampLevel / daylight) so the stations also look right in daylight.
// Reacts to zone:enter (lamp flare, sparks), progress:reset and cleared (every station flares up). No flowers: those belong to the world.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { TAU, yawQ } from "./interact-kit.js";

const BLEND_ADD = { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor };
const BLEND_PREMUL = { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
const cA = new THREE.Color(), cB = new THREE.Color();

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
  g.fillStyle = warm; g.font = '40px "Permanent Marker", cursive'; g.fillText(vis ? "read it again" : "drive in to open the writeup", w / 2, h - 66);
  if (vis) {   // passport-style stamp, tucked into the lower right corner so the title stays readable
    g.save(); g.translate(w * 0.8, h * 0.78); g.rotate(-0.2); g.globalAlpha = 0.9; g.strokeStyle = "#ff8a1f"; g.fillStyle = "#ff8a1f"; g.lineWidth = 5;
    g.font = '58px "Permanent Marker", cursive'; const tw = g.measureText("VISITED").width; g.strokeRect(-tw / 2 - 14, -56, tw + 28, 78);
    g.shadowColor = "rgba(255,120,20,0.8)"; g.shadowBlur = 10; g.fillText("VISITED", 0, 0); g.restore();
  }
}
function drawMedal(g, w, vis) {
  g.clearRect(0, 0, w, w); const c = w / 2;
  g.beginPath(); g.arc(c, c, c - 8, 0, TAU); g.fillStyle = vis ? "rgba(48,32,6,0.96)" : "rgba(10,8,4,0.96)"; g.fill();
  g.lineWidth = 13; g.strokeStyle = vis ? "#ffd04a" : "#ff8a1f"; g.stroke();
  g.lineCap = "round"; g.lineJoin = "round";
  if (vis) { g.lineWidth = 24; g.strokeStyle = "#fff1b0"; g.beginPath(); g.moveTo(c * 0.5, c * 1.02); g.lineTo(c * 0.86, c * 1.36); g.lineTo(c * 1.5, c * 0.66); g.stroke(); }
  else {
    g.fillStyle = "#ffd60a"; g.beginPath(); g.moveTo(c, c * 0.4); g.bezierCurveTo(c * 1.55, c * 0.95, c * 1.38, c * 1.55, c, c * 1.55); g.bezierCurveTo(c * 0.62, c * 1.55, c * 0.45, c * 0.95, c, c * 0.4); g.fill();
    g.fillStyle = "#fff6c8"; g.beginPath(); g.ellipse(c, c * 1.28, c * 0.16, c * 0.24, 0, 0, TAU); g.fill();
  }
}


// ------------------------------------------------------------------ station dimensions (station-local frame: origin = platform centre at ground reference height,
// +Z = towards the approach (away from the landmark), -Z = towards the landmark; the pandit stands at -Z behind the lectern and faces +Z)
const PW = 4.8, PD = 4.2, PH = 0.34, RL = 1.4, LZ = -0.35, PZ = -1.7, DESK = 0.36;

export async function createZones(kit) {
  const { ctx, H, uni } = kit;
  const zones = ctx.zones;
  kit.zoneAnchors = kit.zoneAnchors || [];
  if (!zones || !zones.length) return null;
  await kit.fontsReady;
  const fx = () => kit.fx, clock = ctx.clock, RAP = kit.RAPIER, CD = RAP.ColliderDesc, m4 = kit.mat4;
  const lowQ = kit.lvl === "low", total = zones.length;
  const lampLvl = () => (clock && typeof clock.lampLevel === "number" ? clock.lampLevel : 1);
  const dayLvl = () => (clock && typeof clock.daylight === "number" ? clock.daylight : 0);

  // shared geometry
  const beamGeo = kit.own(new THREE.CylinderGeometry(1.25, 0.34, 1, 24, 1, true)); beamGeo.translate(0, 0.5, 0);
  const diyaBowl = kit.own(kit.lathe([[0, 0], [0.07, 0], [0.15, 0.03], [0.2, 0.09], [0.18, 0.125], [0.13, 0.1], [0.0, 0.085]], 12));
  const deepamGeo = kit.own(kit.lathe([[0, 0], [0.3, 0], [0.33, 0.05], [0.22, 0.11], [0.07, 0.2], [0.05, 0.5], [0.1, 0.58], [0.05, 0.66], [0.05, 0.98], [0.11, 1.04], [0.25, 1.12], [0.28, 1.21], [0.2, 1.25], [0.1, 1.19], [0, 1.16]], 14));
  const topGeo = kit.own(new THREE.PlaneGeometry(PW - 0.04, PD - 0.04).rotateX(-Math.PI / 2));
  const topTex = kit.canvasTex(512, 448, (g, w, h) => {   // flagstones with a painted vermilion and cream border
    g.fillStyle = "#6a6557"; g.fillRect(0, 0, w, h);
    const cell = 64; for (let y = 0; y < h; y += cell) for (let x = 0; x < w; x += cell) { const v = 96 + ((x / cell * 7 + y / cell * 13) % 5) * 7; g.fillStyle = `rgb(${v},${v - 4},${v - 14})`; g.fillRect(x + 2, y + 2, cell - 4, cell - 4); }
    g.strokeStyle = "rgba(20,16,10,0.55)"; g.lineWidth = 3; for (let x = 0; x <= w; x += cell) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y <= h; y += cell) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.lineWidth = 26; g.strokeStyle = "#7e2716"; g.strokeRect(13, 13, w - 26, h - 26); g.lineWidth = 5; g.strokeStyle = "#d8cfae"; g.strokeRect(32, 32, w - 64, h - 64);
    g.strokeStyle = "rgba(216,207,174,0.9)"; g.lineWidth = 4; g.strokeRect(46, 46, w - 92, h - 92);
  }, { aniso: 8 });
  const topMat = kit.own(new THREE.MeshStandardMaterial({ map: topTex, roughness: 0.82, metalness: 0.0 }));
  const Zs = [];
  const toW = (lx, lz, th, sx, sz) => [sx + lx * Math.cos(th) + lz * Math.sin(th), sz - lx * Math.sin(th) + lz * Math.cos(th)];
  const prevOf = (i) => (i > 0 ? zones[i - 1] : (ctx.world.spawn || { x: 0, z: 0 }));

  const ownKeep = (zone) => (k) => Math.hypot(k.x - zone.x, k.z - zone.z) < k.r;   // a keepOut circle that holds the zone slot belongs to that landmark
  // ---- pass 1: where each station stands: on the landmark side of the zone (forward = zone.yaw), clear of structures, the rest of the floor stays open
  const stations = zones.map((zone) => {
    const R = zone.radius, th = zone.yaw, fx_ = -Math.sin(th), fz_ = -Math.cos(th), rx = Math.cos(th), rz = -Math.sin(th);
    const cands = [];
    for (const A of [0.5, 0.42, 0.58, 0.3, 0.66, 0.15, 0]) for (const L of [0, 0.3, -0.3, 0.5, -0.5]) cands.push({ A: A * R, L: L * R, s: Math.abs(A - 0.5) * 0.7 + Math.abs(L) * 1.1 });
    cands.sort((p, q) => p.s - q.s);
    for (const c of cands) {
      const x = zone.x + fx_ * c.A + rx * c.L, z = zone.z + fz_ * c.A + rz * c.L;
      if (kit.free(x, z, 2.7, { inZone: true, onRoad: true, slope: 1.0, keepK: 0.3, keepSkip: ownKeep(zone) })) { kit.claim(x, z, 3.4); return { x, z }; }
    }
    const x = zone.x + fx_ * 0.5 * R, z = zone.z + fz_ * 0.5 * R; kit.claim(x, z, 3.4); console.warn("[zones] station " + zone.index + ": no clear spot, using the landmark side anyway"); return { x, z, fallback: true };
  });
  // ---- pass 2: the title steles flank the arrival side (before the whole zone circle is claimed)
  const spots = zones.map((zone) => {
    const pv = prevOf(zone.index); let bx = pv.x - zone.x, bz = pv.z - zone.z; const bl = Math.hypot(bx, bz) || 1; bx /= bl; bz /= bl;
    const base = Math.atan2(bz, bx) + 0.85;
    const cands = []; for (let k = 0; k < 24; k++) for (const d of [zone.radius + 2.2, zone.radius + 3.6, zone.radius + 5.2]) { let da = ((k * TAU / 24 - base) % TAU + TAU) % TAU; if (da > Math.PI) da = TAU - da; cands.push({ a: k * TAU / 24, d, score: da + (d - zone.radius) * 0.12 }); }
    cands.sort((p, q) => p.score - q.score);
    for (const cd of cands) {
      const x = zone.x + Math.cos(cd.a) * cd.d, z = zone.z + Math.sin(cd.a) * cd.d;
      if (kit.free(x, z, 2.5, { inZone: true, slope: 0.9, keepK: 0.35, roadGap: 1.6, keepSkip: ownKeep(zone) })) { kit.claim(x, z, 3.0); return { x, z, bx, bz }; }
    }
    const x = zone.x + Math.cos(base) * (zone.radius + 1.2), z = zone.z + Math.sin(base) * (zone.radius + 1.2); kit.claim(x, z, 3.1); console.warn("[zones] no free spot for the stele of zone " + zone.index + ", using the rim"); return { x, z, bx, bz, fallback: true };
  });
  zones.forEach((zone) => kit.claim(zone.x, zone.z, zone.radius + 2.5));

  function build(zone, st, spot) {
    const R = zone.radius, i = zone.index, th = zone.yaw;
    const grp = new THREE.Group(); grp.position.set(zone.x, zone.y, zone.z); grp.name = "zone-" + i; kit.group.add(grp);
    const Z = { zone, grp, vis: ctx.progress.has(i) ? 1 : 0, surge: 0, erupt: -1, lamps: [], flames: [], boost: [] };
    const shared = { uTime: uni.uTime, uFog: uni.uFog, uCalm: uni.uCalm };

    // ================= the station =================
    const sx = st.x, sz = st.z, fp = kit.footprint(sx, sz, 2.7), y0 = fp.max + 0.02, top = y0 + PH, below = y0 - fp.min + 0.45;
    const Mst = new THREE.Matrix4().makeTranslation(sx, y0, sz).multiply(new THREE.Matrix4().makeRotationY(th));
    const WP = (lx, ly, lz) => new THREE.Vector3(lx, ly, lz).applyMatrix4(Mst);                 // station-local -> world (build time only)
    const PM = (lx, ly, lz, rx = 0, ry = 0, rz = 0, s = 1) => Mst.clone().multiply(m4(lx, ly, lz, rx, ry, rz, s));
    const scL = kit.stoneCol(i * 7.3 + 2, 0x7e7867, 0x3f5a30, 0.12), sc = (x, y, z) => scL(x - sx, y - y0, z - sz);
    const loc = (x, z) => { const dx = x - sx, dz = z - sz, c = Math.cos(th), s = Math.sin(th); return [dx * c - dz * s, dx * s + dz * c]; };   // world -> station-local x,z
    const stone = [], brass = [], wood = [], paint = [];
    const box = (arr, w, h, d, lx, ly, lz, c, r = 0.05) => arr.push({ g: new RoundedBoxGeometry(w, h, d, 2, r), c, m: PM(lx, ly + h / 2, lz) });
    // platform: flagstones with a painted border; foundation down to the lowest ground under it
    box(stone, PW + 0.2, below, PD + 0.2, 0, -below, 0, sc, 0.06);
    box(stone, PW, PH, PD, 0, 0, 0, sc, 0.07);
    { const tp = new THREE.Mesh(topGeo, topMat); tp.matrixAutoUpdate = false; tp.matrix.copy(Mst).multiply(m4(0, PH + 0.004, 0)); tp.receiveShadow = true; tp.name = "station-floor"; kit.group.add(tp); tp.updateMatrixWorld(true); }
    for (let k = 0; k < 2; k++) box(stone, 3.1, PH * (2 - k) / 3, 0.46, 0, 0, PD / 2 + 0.23 + 0.46 * k, sc, 0.04);          // visible steps (the collider is a smooth ramp)
    for (const sx_ of [-1, 1]) for (const sz_ of [-1, 1]) { box(stone, 0.2, 0.6, 0.2, sx_ * (PW / 2 - 0.22), PH, sz_ * (PD / 2 - 0.22), sc, 0.04); brass.push({ g: new THREE.SphereGeometry(0.12, 8, 6), c: 0xd9a441, m: PM(sx_ * (PW / 2 - 0.22), PH + 0.7, sz_ * (PD / 2 - 0.22)) }); }
    // the lectern (vyasa peetham): lotus-petal base, carved body, cornice, slanted desk, front emblem. Built in its own frame (scaled up a little: chunky, toy-like)
    const LS = 1.2, LM = Mst.clone().multiply(m4(0, PH, LZ, 0, 0, 0, LS));
    const lbox = (arr, w, h, d, lx, ly, lz, c, r = 0.04) => arr.push({ g: new RoundedBoxGeometry(w, h, d, 2, r), c, m: LM.clone().multiply(m4(lx, ly + h / 2, lz)) });
    lbox(stone, 1.6, 0.2, 1.34, 0, 0, 0, sc, 0.05); lbox(stone, 1.22, 0.5, 1.02, 0, 0.2, 0, sc, 0.05); lbox(stone, 1.46, 0.1, 1.2, 0, 0.7, 0, sc, 0.04);
    for (const sg of [-1, 1]) { lbox(stone, 0.12, 0.62, 1.1, sg * 0.66, 0.18, 0, sc, 0.03); lbox(stone, 1.3, 0.62, 0.12, 0, 0.18, sg * 0.5, sc, 0.03); }
    for (let k = -2; k <= 2; k++) for (const sg of [-1, 1]) paint.push({ g: new THREE.ConeGeometry(0.075, 0.2, 6), c: k % 2 ? 0xff8a1f : 0xefe9d6, m: LM.clone().multiply(m4(k * 0.2, 0.31, sg * 0.58)) });   // carved petal band (painted saffron / cream)
    paint.push({ g: new THREE.CylinderGeometry(0.2, 0.2, 0.04, 20).rotateX(Math.PI / 2), c: 0xc2271a, m: LM.clone().multiply(m4(0, 0.46, 0.55)) });
    brass.push({ g: new THREE.TorusGeometry(0.2, 0.025, 6, 20), c: 0xd9a441, m: LM.clone().multiply(m4(0, 0.46, 0.57)) });
    const deskM = LM.clone().multiply(m4(0, 0.95, 0, -DESK, 0, 0));          // slanted reading desk: the +Z edge is higher, so it faces the pandit
    wood.push({ g: new RoundedBoxGeometry(1.34, 0.1, 1.06, 2, 0.03), c: (x, y, z) => cA.setHex(0x6a4424).multiplyScalar(0.85 + 0.2 * Math.sin(x * 11 + z * 9)), m: deskM.clone() });
    wood.push({ g: new THREE.BoxGeometry(1.34, 0.08, 0.07), c: 0x4a2e15, m: deskM.clone().multiply(m4(0, 0.08, -0.5)) });
    for (const sg of [-1, 1]) { stone.push({ g: new RoundedBoxGeometry(0.16, 0.34, 0.9, 2, 0.03), c: sc, m: LM.clone().multiply(m4(sg * 0.5, 0.86, 0, -DESK * 0.5, 0, 0)) }); brass.push({ g: new THREE.SphereGeometry(0.09, 8, 6), c: 0xf0cd68, m: LM.clone().multiply(m4(sg * 0.64, 1.0, 0.18)) }); }
    // palm-leaf manuscript on the desk: pale straw leaves between two boards, tied with a red cord (the leaves glow)
    const Mm = deskM.clone().multiply(m4(0, 0.1, 0.03));
    const leafParts = [], jit = (k) => Math.sin(k * 12.9898 + i * 4.1) * 0.5 + Math.sin(k * 78.233) * 0.5;
    for (let k = 0; k < 9; k++) leafParts.push({ g: new THREE.BoxGeometry(0.98, 0.014, 0.23), c: (x, y, z) => cA.setHex(k % 2 ? 0xf1dfa2 : 0xe6d08a), m: Mm.clone().multiply(m4(jit(k) * 0.016, 0.006 + k * 0.0142, jit(k + 9) * 0.012, 0, jit(k + 3) * 0.03, 0)) });
    wood.push({ g: new THREE.BoxGeometry(1.04, 0.026, 0.28), c: 0x3a2412, m: Mm.clone().multiply(m4(0, -0.014, 0)) }, { g: new THREE.BoxGeometry(1.04, 0.026, 0.28), c: 0x3a2412, m: Mm.clone().multiply(m4(0, 0.145, 0)) });
    paint.push({ g: new THREE.BoxGeometry(0.03, 0.18, 0.3), c: 0xc2271a, m: Mm.clone().multiply(m4(-0.22, 0.066, 0)) }, { g: new THREE.BoxGeometry(0.03, 0.18, 0.3), c: 0xc2271a, m: Mm.clone().multiply(m4(0.28, 0.066, 0)) }, { g: new THREE.SphereGeometry(0.05, 8, 6), c: 0xc2271a, m: Mm.clone().multiply(m4(-0.22, 0.17, 0.12)) });
    // two brass standing lamps (deepam) flanking the approach side of the lectern
    const lampPos = [];
    for (const sg of [-1, 1]) { const lx = sg * 1.9, lz = 1.0; brass.push({ g: deepamGeo, c: (x, y) => cA.setHex(y - top > 1.0 ? 0xf0cd68 : 0xd9a441), m: PM(lx, PH, lz) }); lampPos.push(WP(lx, PH + 1.3, lz)); }
    // a small brass oil lamp on the low edge of the desk
    const oilP = WP(0.55, PH + 0.95 * LS, LZ - 0.4);
    brass.push({ g: kit.lathe([[0, 0], [0.09, 0], [0.12, 0.03], [0.1, 0.07], [0.04, 0.05], [0, 0.04]], 10), c: 0xf0cd68, m: new THREE.Matrix4().makeTranslation(oilP.x, oilP.y - 0.02, oilP.z) });
    kit.deco.add("stone", stone, sx, sz); kit.deco.add("brass", brass, sx, sz); kit.deco.add("wood", wood, sx, sz); kit.deco.add("paint", paint, sx, sz);
    // glowing leaves: own material per zone so every station can dim on its own
    const leafGeo = kit.merged(leafParts);
    Z.msMat = kit.own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, emissive: 0xffc060, emissiveIntensity: 1.0 }));
    const leaves = new THREE.Mesh(leafGeo, Z.msMat); leaves.name = "manuscript"; leaves.castShadow = false; kit.group.add(leaves);
    // colliders (static): platform, ramp on the approach side (the car can drive up), lectern, standing lamps. Pandit = sensor (no collider).
    const q = yawQ(th), o0 = WP(0, 0, 0), plc = WP(0, (PH - below) / 2, 0), lec = WP(0, PH + 0.55 * LS, LZ);
    kit.addStatic(CD.cuboid(PW / 2, (PH + below) / 2, PD / 2).setTranslation(plc.x, plc.y, plc.z).setRotation(q).setFriction(0.9), "stone");
    const hull = CD.convexHull(new Float32Array([-1.55, PH, PD / 2, 1.55, PH, PD / 2, -1.55, 0, PD / 2 + RL, 1.55, 0, PD / 2 + RL, -1.55, -0.45, PD / 2, 1.55, -0.45, PD / 2, -1.55, -0.45, PD / 2 + RL, 1.55, -0.45, PD / 2 + RL]));
    if (hull) kit.addStatic(hull.setTranslation(o0.x, o0.y, o0.z).setRotation(q).setFriction(0.9), "stone");
    kit.addStatic(CD.cuboid(0.78 * LS, 0.55 * LS, 0.68 * LS).setTranslation(lec.x, lec.y, lec.z).setRotation(q), "stone");
    for (const p of lampPos) kit.addStatic(CD.cylinder(0.65, 0.3).setTranslation(p.x, p.y - 0.65, p.z), "lantern");
    kit.claim(sx, sz, 3.4);
    // lamps and flames
    const deskTop = WP(0, PH + 1.22 * LS, LZ), pandit = WP(0, PH, PZ);
    const add = (o, flick = 0.3, main = false, ms = false) => { const lp = kit.lamp(Object.assign({ color: 0xffb347, flicker: flick }, o)); if (lp) Z.lamps.push({ h: lp, base: o.intensity, cur: o.intensity, main, ms }); return lp; };
    add({ position: WP(0, PH + 2.3, LZ + 0.3), color: 0xffc15a, intensity: 1.0, distance: R * 1.5, glow: 0.9 }, 0.18, true);
    add({ position: deskTop.clone().add(new THREE.Vector3(0, 0.3, 0)), color: 0xffd27a, intensity: 0.4, distance: 4.0, glow: 0.45 }, 0.1, false, true);
    for (const p of lampPos) { add({ position: p.clone().add(new THREE.Vector3(0, 0.12, 0)), intensity: 0.5, distance: 6, glow: 0.8 }, 0.5); const f = fx().flames.add(p.x, p.y + 0.07, p.z, 1.45); if (f) Z.boost.push({ f, s: 1.45 }); }
    { const f = fx().flames.add(oilP.x, oilP.y + 0.07, oilP.z, 1.15); if (f) Z.boost.push({ f, s: 1.15 }); }
    Z.station = { x: sx, y: y0, z: sz, th, top, lec: deskTop };
    kit.zoneAnchors[i] = { pandit: { x: pandit.x, y: top, z: pandit.z, yaw: th + Math.PI }, lectern: { x: sx + (lec.x - sx), y: top, z: lec.z, top: deskTop.y, yaw: th + Math.PI }, platform: { x: sx, y: top, z: sz, w: PW, d: PD, yaw: th, ramp: RL } };

    // ================= the beacon: a slim warm column over the lectern =================
    {
      const bp = WP(0, PH + 1.5 * LS, LZ);
      const mk = (core) => {
        const u = Object.assign({ uH: { value: 70 }, uVis: { value: Z.vis }, uSurge: { value: 0 }, uBright: { value: core ? 0.7 : 0.5 }, uCore: { value: core }, uDay: { value: 0 }, uLamp: { value: 1 } }, shared);
        const m = kit.own(new THREE.ShaderMaterial({ uniforms: u, vertexShader: BEAM_VERT, fragmentShader: BEAM_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, ...BLEND_PREMUL }));
        const mesh = new THREE.Mesh(beamGeo, m); mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.position.set(bp.x - zone.x, bp.y - zone.y, bp.z - zone.z); mesh.name = core ? "beam-core" : "beam";
        if (core) mesh.scale.set(0.2, 1, 0.2); grp.add(mesh); return u;
      };
      Z.beamU = mk(0); Z.coreU = mk(1);
    }
    // ================= embers rising from the lamps =================
    {
      const n = Math.round((lowQ ? 22 : 40) * (kit.lvl === "medium" ? 0.8 : 1)), seed = new Float32Array(n * 4);
      for (let k = 0; k < n; k++) { seed[k * 4] = kit.rng(); seed[k * 4 + 1] = Math.sqrt(kit.rng()); seed[k * 4 + 2] = kit.rng(); seed[k * 4 + 3] = kit.rng(); }
      const g = kit.own(new THREE.BufferGeometry()); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 4)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
      const cpos = WP(0, PH + 1.5 * LS, LZ);
      Z.emberU = Object.assign({ uR: { value: 1.9 }, uH: { value: 15 }, uVis: { value: Z.vis }, uSurge: { value: 0 }, uScale: { value: 800 }, uLamp: { value: 1 }, uCenter: { value: cpos } }, shared);
      const m = kit.own(new THREE.ShaderMaterial({ uniforms: Z.emberU, vertexShader: EMBER_VERT, fragmentShader: EMBER_FRAG, transparent: true, depthWrite: false, fog: false, ...BLEND_ADD }));
      const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 8; pts.name = "embers";
      pts.onBeforeRender = (renderer, scene, camera) => { const rt = renderer.getRenderTarget(), h = rt ? rt.height : renderer.getDrawingBufferSize(new THREE.Vector2()).y; m.uniforms.uScale.value = h / (2 * Math.tan((camera.fov || 60) * Math.PI / 360)); m.uniformsNeedUpdate = true; };
      grp.add(pts);
    }
    // ================= diya ring around the rim (skips the platform) =================
    {
      const nD = Math.max(8, Math.round(R * 1.3)), parts = [], rD = R * 0.98;
      for (let k = 0; k < nD; k++) {
        const a = (k / nD) * TAU + 0.2, x = zone.x + Math.cos(a) * rD, z = zone.z + Math.sin(a) * rD, y = H(x, z), [lx, lz] = loc(x, z);
        if (Math.abs(lx) < PW / 2 + 0.9 && lz > -PD / 2 - 0.9 && lz < PD / 2 + RL + 0.9) continue;
        parts.push({ g: diyaBowl, c: (px, py) => (py - y > 0.1 ? 0x7a3418 : 0xb8582e), m: m4(x, y + 0.02, z, 0, a * 3, 0, 1.0) });
        const f = fx().flames.add(x, y + 0.13, z, 1.1); if (f) Z.flames.push(f);
        const lp = kit.lamp({ position: new THREE.Vector3(x, y + 0.5, z), color: 0xffa940, intensity: 0.55, distance: 6, flicker: 0.55, glow: 0.8 }); if (lp) Z.lamps.push({ h: lp, base: 0.55, cur: 0.55 });
      }
      kit.deco.add("clay", parts, zone.x, zone.z);
    }

    // ================= the title stele (flanks the arrival side) =================
    {
      const tx = spot.x, tz = spot.z, tfp = kit.footprint(tx, tz, 2.4), ty0 = tfp.max + 0.03;
      const ex = zone.x + spot.bx * R * 2.2, ez = zone.z + spot.bz * R * 2.2, tth = Math.atan2(ex - tx, ez - tz);
      const scL2 = kit.stoneCol(i * 13.7), sc2 = (x, y, z) => scL2(x - tx, y - ty0, z - tz);
      const parts = [];
      const box2 = (w, h, d, x, y, z, c) => parts.push({ g: new RoundedBoxGeometry(w, h, d, 2, 0.07), c: c || sc2, m: m4(x, y + h / 2, z) });
      box2(5.0, ty0 - tfp.min + 0.5, 2.3, 0, tfp.min - 0.5 - ty0, 0);
      box2(5.0, 0.26, 2.3, 0, 0, 0); box2(4.5, 0.24, 1.95, 0, 0.26, 0); box2(4.0, 0.22, 1.6, 0, 0.5, 0);
      const shape = new THREE.Shape(), hw = 1.75, hs = 2.15, ht = 3.45;
      shape.moveTo(-hw, 0); shape.lineTo(hw, 0); shape.lineTo(hw, hs); shape.bezierCurveTo(hw, hs + 0.55, 0.55, hs + 0.85, 0, ht); shape.bezierCurveTo(-0.55, hs + 0.85, -hw, hs + 0.55, -hw, hs); shape.lineTo(-hw, 0);
      const slab = new THREE.ExtrudeGeometry(shape, { depth: 0.46, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.07, bevelSegments: 2, curveSegments: 12 }); slab.translate(0, 0.72, -0.23);
      parts.push({ g: slab, c: sc2 });
      for (const sgn of [-1, 1]) {
        parts.push({ g: new THREE.CylinderGeometry(0.2, 0.25, 2.3, 12), c: sc2, m: m4(sgn * 2.02, 0.72 + 1.15, 0.0) });
        parts.push({ g: new THREE.CylinderGeometry(0.34, 0.22, 0.22, 12), c: sc2, m: m4(sgn * 2.02, 0.72 + 2.41, 0) });
        parts.push({ g: new THREE.CylinderGeometry(0.28, 0.28, 0.08, 12), c: sc2, m: m4(sgn * 2.02, 0.72 + 2.56, 0) });
      }
      parts.push({ g: kit.lathe([[0, 0], [0.16, 0.02], [0.3, 0.22], [0.26, 0.42], [0.12, 0.52], [0.16, 0.6], [0.0, 0.62]], 14), c: (x, y) => (y - ty0 > 4.8 ? 0xd9a441 : 0xb98a30), m: m4(0, 4.17, 0) });
      parts.push({ g: new THREE.ConeGeometry(0.2, 0.5, 10), c: 0xff8a1f, m: m4(0, 4.17 + 0.88, 0) });
      const Mt = new THREE.Matrix4().makeTranslation(tx, ty0, tz).multiply(new THREE.Matrix4().makeRotationY(tth));
      kit.deco.add("stone", parts.map((p) => ({ g: p.g, c: p.c, m: Mt.clone().multiply(p.m || new THREE.Matrix4()) })), tx, tz);
      const tq = yawQ(tth), botY = tfp.min - 0.5;
      kit.addStatic(CD.cuboid(2.5, (ty0 + 0.26 - botY) / 2, 1.15).setTranslation(tx, (ty0 + 0.26 + botY) / 2, tz).setRotation(tq), "stone");
      kit.addStatic(CD.cuboid(2.0, 0.23, 0.8).setTranslation(tx, ty0 + 0.26 + 0.23, tz).setRotation(tq), "stone");
      kit.addStatic(CD.cuboid(1.8, 1.2, 0.3).setTranslation(tx, ty0 + 0.72 + 1.2, tz).setRotation(tq), "stone");
      for (const sgn of [-1, 1]) { const [px, pz] = toW(sgn * 2.02, 0, tth, tx, tz); kit.addStatic(CD.cylinder(1.15, 0.24).setTranslation(px, ty0 + 0.72 + 1.15, pz), "stone"); }
      const PWd = 1024, PHt = 640;
      const tex = kit.canvasTex(PWd, PHt, (g) => drawPlate(g, PWd, PHt, zone, Z.vis > 0.5, total), { aniso: 8 });
      const pg = [new THREE.PlaneGeometry(2.9, 1.8), new THREE.PlaneGeometry(2.9, 1.8)]; pg[0].translate(0, 1.82, 0.335); pg[1].rotateY(Math.PI); pg[1].translate(0, 1.82, -0.335);
      const plateGeo = kit.own(mergeGeometries(pg)); pg.forEach((x) => x.dispose());
      const plateMat = kit.own(new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 1.25, roughness: 0.42, metalness: 0.2 }));
      const plate = new THREE.Mesh(plateGeo, plateMat); plate.position.set(tx, ty0, tz); plate.rotation.y = tth; plate.receiveShadow = true; plate.name = "plate"; kit.group.add(plate);
      const MW = 256, mtex = kit.canvasTex(MW, MW, (g) => drawMedal(g, MW, Z.vis > 0.5));
      const mg = [new THREE.CircleGeometry(0.42, 32), new THREE.CircleGeometry(0.42, 32)]; mg[0].translate(0, 3.28, 0.34); mg[1].rotateY(Math.PI); mg[1].translate(0, 3.28, -0.34);
      const medalGeo = kit.own(mergeGeometries(mg)); mg.forEach((x) => x.dispose());
      const medalMat = kit.own(new THREE.MeshBasicMaterial({ map: mtex, transparent: true, color: new THREE.Color(1.5, 1.5, 1.5) }));
      const medal = new THREE.Mesh(medalGeo, medalMat); medal.position.set(tx, ty0, tz); medal.rotation.y = tth; kit.group.add(medal);
      Z.plate = { tex, mtex, mat: plateMat, medalMat, PW: PWd, PH: PHt, MW, drawn: Z.vis > 0.5 };
      for (const sgn of [-1, 1]) { const [px, pz] = toW(sgn * 2.02, 0, tth, tx, tz); Z.flames.push(fx().flames.add(px, ty0 + 0.72 + 2.6 + 0.12, pz, 1.9)); }
      for (const sgn of [-1, 1]) {
        const [lx, lz] = toW(0, sgn * 1.7, tth, tx, tz);
        const lp = kit.lamp({ position: new THREE.Vector3(lx, ty0 + 3.0, lz), color: 0xffb347, intensity: 0.9, distance: 9, flicker: 0.3, glow: 0.8 }); if (lp) Z.lamps.push({ h: lp, base: 0.9, cur: 0.9 });
      }
      Z.stele = { x: tx, z: tz, y: ty0, th: tth }; kit.steles[i] = Z.stele;
    }
    return Z;
  }

  for (let i = 0; i < zones.length; i++) {
    try { Zs.push(build(zones[i], stations[i], spots[i])); }
    catch (e) {
      console.error("[zones] station " + i + " failed", e); Zs.push(null);
      const z = zones[i]; if (!kit.zoneAnchors[i]) kit.zoneAnchors[i] = { pandit: { x: z.x, y: z.y, z: z.z, yaw: z.yaw + Math.PI }, lectern: { x: z.x, y: z.y, z: z.z, top: z.y + 1, yaw: z.yaw + Math.PI } };
    }
  }

  // ---- reactions: a warm lamp flare and sparks (no flowers)
  const flare = (Z, strong) => {
    const f = fx(), L = Z.station.lec;
    f.sparks(L.x, L.y + 0.1, L.z, strong ? 46 : 16, { color: 0xffc23a, speed: 3.2, up: 3, life: 1.4, size: 0.22, gravity: 2 });
    f.flash(L.x, L.y + 0.2, L.z, { color: 0xffd27a, size: strong ? 3.4 : 2.2, life: 0.4, alpha: 0.7 });
    f.light(L.x, L.y + 1.2, L.z, { intensity: strong ? 4.5 : 2.6, distance: Z.zone.radius * 3, life: 2.2 });
    for (const l of Z.lamps) { try { l.h.set(false); l.h.set(true); } catch (err) { /* lamp gone */ } }
  };
  kit.on("zone:enter", (e) => { const Z = Zs[e && e.zone && e.zone.index]; if (!Z) return; const first = !!e.first; Z.surge = first ? 1 : 0.55; flare(Z, first); });
  kit.on("progress:reset", () => { for (const Z of Zs) if (Z) Z.surge = 0.35; });
  kit.on("cleared", () => { Zs.forEach((Z, k) => { if (Z) Z.erupt = ctx.time + 0.8 + k * 0.28; }); });

  const redrawPlates = (Z) => {
    const P = Z.plate; if (!P) return; const vis = Z.vis > 0.5; if (P.drawn === vis) return; P.drawn = vis;
    drawPlate(P.tex.userData.canvas.getContext("2d"), P.PW, P.PH, Z.zone, vis, total); P.tex.needsUpdate = true;
    drawMedal(P.mtex.userData.canvas.getContext("2d"), P.MW, vis); P.mtex.needsUpdate = true;
  };

  let frame = 0;
  return {
    stele: (i) => (Zs[i] ? Zs[i].stele : null),
    update(dt, t) {
      frame++;
      const calm = ctx.calm, L = lampLvl(), D = dayLvl();
      for (let i = 0; i < Zs.length; i++) {
        const Z = Zs[i]; if (!Z) continue; const zone = Z.zone;
        const target = ctx.progress.has(zone.index) ? 1 : 0;
        Z.vis += (target - Z.vis) * Math.min(1, dt * 1.7); if (Math.abs(Z.vis - target) < 0.004) Z.vis = target;
        if (Z.erupt >= 0 && ctx.time >= Z.erupt) {   // `cleared`: every station flares up, staggered along the tour
          Z.erupt = -1; Z.surge = 1.5; const f = fx(), p = Z.station.lec;
          f.sparks(p.x, p.y + 0.4, p.z, 80, { color: 0xffd060, speed: 6, up: 9, life: 2.4, size: 0.3, gravity: 3 }); f.flash(p.x, p.y + 0.4, p.z, { color: 0xffd27a, size: 4.2, life: 0.6, alpha: 0.7 });
          f.light(p.x, p.y + 1.5, p.z, { intensity: 6, distance: zone.radius * 4, life: 3.2 });
        }
        Z.surge = Math.max(0, Z.surge - dt * (calm ? 0.4 : 0.5));
        const pulse = 1 + (calm ? 0.04 : 0.1) * Math.sin(t * 2.0 + i);
        for (const u of [Z.beamU, Z.coreU]) { u.uVis.value = Z.vis; u.uSurge.value = Z.surge; u.uDay.value = D; u.uLamp.value = 0.25 + 0.75 * L; u.uBright.value = (u.uCore.value ? 0.7 : 0.5) * (1 + 0.8 * D) * pulse; }
        Z.emberU.uVis.value = Z.vis; Z.emberU.uSurge.value = Z.surge; Z.emberU.uLamp.value = L;
        // the manuscript glows warmly until it has been read, then settles; it follows the lamp level so it never looks lit-from-inside by day
        Z.msMat.emissiveIntensity = (1.15 - 0.85 * Z.vis) * (0.3 + 0.7 * L) * (1 + 0.9 * Z.surge) * (1 + (calm ? 0.03 : 0.08) * Math.sin(t * 3.1 + i));
        for (const b of Z.boost) b.f.s = b.s * (1 + 0.8 * Z.surge);
        if (((frame + i) & 3) === 0) for (const l of Z.lamps) {
          const want = l.base * (l.ms ? 1 - 0.75 * Z.vis : 1 - 0.28 * Z.vis) * (1 + Z.surge * (l.main ? 0.8 : 0.5)); if (Math.abs(want - l.cur) > 0.02) { l.cur = want; try { l.h.setIntensity(want); } catch (e) { /* lamp gone */ } }
        }
        if (Z.plate) {
          if (((frame + i) & 7) === 0) redrawPlates(Z);
          Z.plate.mat.emissiveIntensity = (Z.vis > 0.5 ? 0.95 : 1.25) * (0.42 + 0.58 * L); Z.plate.medalMat.color.setScalar(0.9 + 0.6 * L);
        }
        // a few embers drifting off the manuscript while someone stands in the station
        if (zone.inside && frame % 6 === 0 && !calm) { const p = Z.station.lec; fx().sparks(p.x + (Math.random() - 0.5) * 0.5, p.y + 0.15, p.z + (Math.random() - 0.5) * 0.5, 1, { color: 0xffc060, speed: 0.3, up: 1.2, size: 0.12, life: 1.6, gravity: -0.4 }); }
      }
    },
    dispose() { for (const Z of Zs) if (Z && Z.plate) { Z.plate.tex.dispose(); Z.plate.mtex.dispose(); } },
  };
}

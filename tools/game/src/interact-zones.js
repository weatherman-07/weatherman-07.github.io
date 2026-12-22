// Zone markers (owner: interactions agent): one per blog writeup. The main goal of the game, so it has to look the part.
//   * animated glowing rangoli/kolam disc on the ground (shader: rotating petal rings, pulli dots, travelling pulses, reacts to the car)
//   * a tall additive pillar of light (visible from afar through fog) + a floating lotus lamp that blooms
//   * a carved stone stele with the post title on a glowing black plate (canvas texture), stamped when visited
//   * a ring of diyas (real lamps through ctx.atmosphere.lamps), embers/petals rising
// Unvisited = bright, pulsing, saffron/yellow; visited = calm gold with a tick. Reacts to zone:enter, progress:reset, cleared.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { TAU, lerp, yawQ } from "./interact-kit.js";

const BLEND_ADD = { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor };
const BLEND_PREMUL = { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };

// ------------------------------------------------------------------ shaders
const DISC_VERT = /* glsl */`
uniform float uR;
varying vec2 vP; varying vec3 vWp; varying float vD;
void main() {
  vP = position.xz / uR;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWp = wp.xyz;
  vec4 mv = viewMatrix * wp;
  vD = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const DISC_FRAG = /* glsl */`
precision highp float;
varying vec2 vP; varying vec3 vWp; varying float vD;
uniform float uTime, uVis, uSurge, uWave, uFog, uCalm, uIn;
uniform vec3 uCar, uK;
const float PI = 3.14159265, TAU = 6.28318531;
float aaw(float d) { return max(fwidth(d), 1e-4); }
float line(float d, float w) { float e = aaw(d); return 1.0 - smoothstep(w - e, w + e, abs(d)); }
float insideF(float d) { float e = aaw(d); return 1.0 - smoothstep(-e, e, d); }
float seg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }
// n petals between radii r0 (base) and r1 (tip): x outline, y fill, z vein, w radial position
vec4 petalRing(float r, float a, float n, float r0, float r1, float sharp) {
  float rr = (r - r0) / (r1 - r0);
  float u = fract(a / TAU * n) - 0.5;
  float arc = TAU * max(r, 0.02) / n;
  float hw = 0.47 * sin(PI * pow(clamp(rr, 0.0, 1.0), sharp));
  float d = (abs(u) - hw) * arc;
  float inR = step(0.0, rr) * step(rr, 1.0);
  float outline = line(d, 0.0075) * inR;
  float fill = insideF(d) * inR;
  float vein = line(u * arc, 0.0035) * smoothstep(0.08, 0.2, rr) * (1.0 - smoothstep(0.7, 0.92, rr)) * inR;
  return vec4(outline, fill, vein, rr);
}
void main() {
  vec2 p = vP; float r = length(p); float a = atan(p.y, p.x);
  float tt = uTime * mix(1.0, 0.5, uVis) * mix(1.0, 0.55, uCalm);
  vec3 cSaf = vec3(1.0, 0.46, 0.07), cYel = vec3(1.0, 0.82, 0.10), cVer = vec3(0.95, 0.17, 0.08), cPnk = vec3(1.0, 0.22, 0.48), cCre = vec3(1.0, 0.93, 0.76);
  vec3 col = vec3(0.0);
  // outer double ring and a ring of pulli dots with a travelling twinkle
  col += line(r - 0.975, 0.011) * cSaf * 1.7 + line(r - 0.925, 0.006) * cYel * 1.4;
  float di = a / TAU * 48.0, cell = fract(di) - 0.5, idx = floor(di);
  float dd = length(vec2(r - 0.95, cell * TAU * 0.95 / 48.0));
  float tw = 0.5 + 0.5 * sin(idx * 0.5 - tt * 5.0);
  col += (1.0 - smoothstep(0.007, 0.0135, dd)) * mix(cCre, cYel, 0.4) * (0.45 + 1.8 * tw);
  // scalloped lace ring
  float sc = 0.855 + 0.04 * abs(sin(a * 12.0));
  col += line(r - sc, 0.0065) * mix(cVer, cPnk, 0.5 + 0.5 * sin(a * 6.0 + tt)) * 1.5;
  col += line(r - 0.80, 0.005) * cSaf * 0.9;
  // outer petal ring (+ a shorter pink layer offset by half a petal)
  float a1 = a + tt * 0.10;
  vec4 P1 = petalRing(r, a1, uK.x, 0.50, 0.79, 0.72);
  col += P1.y * mix(cYel, cSaf, P1.w) * 0.34 + P1.x * mix(cSaf, cYel, P1.w) * 1.9 + P1.z * cCre * 0.8;
  vec4 P1b = petalRing(r, a1 + PI / uK.x, uK.x, 0.50, 0.66, 0.8);
  col += P1b.x * cPnk * 1.3;
  // inner petal ring, the other way round
  float a2 = a - tt * 0.17;
  vec4 P2 = petalRing(r, a2, uK.y, 0.20, 0.49, 0.7);
  col += P2.y * mix(cVer, cPnk, P2.w) * 0.42 + P2.x * mix(cPnk, cCre, P2.w) * 1.8 + P2.z * cCre * 0.7;
  // star + centre
  float rs = 0.155 + 0.05 * cos(a * uK.z + tt * 0.4);
  col += line(r - rs, 0.006) * cYel * 1.7 + line(r - 0.10, 0.007) * cCre * 1.3;
  col += exp(-r * r * 90.0) * vec3(1.0, 0.9, 0.55) * 2.2 * (1.0 - uVis * 0.75);
  // pulses: idle wave from the centre, surge wave on zone:enter, glow under the car
  float w1 = exp(-pow((r - fract(tt * 0.26) * 1.25) * 8.5, 2.0)) * (1.0 - 0.6 * uVis);
  float w2 = uWave > 0.0 ? exp(-pow((r - uWave) * 6.0, 2.0)) : 0.0;
  col *= 1.0 + w1 + 2.4 * w2;
  float dc = distance(vWp.xz, uCar.xz);
  col *= 1.0 + 0.9 * exp(-dc * dc * 0.1) * smoothstep(3.5, 0.6, abs(uCar.y - vWp.y));
  col *= 1.0 + 0.5 * uIn + 1.3 * uSurge;
  // visited: calm gold
  float lum = dot(col, vec3(0.30, 0.55, 0.15));
  col = mix(col, vec3(1.0, 0.68, 0.16) * lum * 1.1, uVis * 0.82) * mix(1.0, 0.7, uVis);
  vec2 q = p / 0.30;
  float td = min(seg(q, vec2(-0.55, -0.02), vec2(-0.16, -0.42)), seg(q, vec2(-0.16, -0.42), vec2(0.62, 0.48)));
  float tick = (1.0 - smoothstep(0.075, 0.125, td)) * uVis * step(r, 0.32);
  col = mix(col, vec3(1.0, 0.86, 0.42) * 2.3, tick);
  float edge = smoothstep(1.0, 0.975, r);
  float dark = (0.55 + 0.1 * tick) * edge;
  float f = 1.0 - exp(-uFog * uFog * vD * vD), fk = 1.0 - 0.85 * f;
  gl_FragColor = vec4(col * edge * fk, dark * fk);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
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
uniform float uTime, uVis, uSurge, uFog, uCalm, uBright, uCore;
varying vec3 vN; varying vec3 vV; varying float vH; varying float vD; varying float vAng; varying float vY;
float h21(vec2 p) { p = fract(p * vec2(233.34, 851.73)); p += dot(p, p + 23.45); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
void main() {
  float fres = pow(abs(dot(normalize(vN), normalize(vV))), mix(2.0, 1.3, uCore));
  float h = vH;
  float fall = pow(max(1.0 - h, 0.0), 1.5);
  float base = exp(-h * 26.0) * 1.1 * (1.0 - 0.85 * uCore);
  float spd = mix(1.0, 0.5, uVis) * mix(1.0, 0.5, uCalm);
  float n1 = vn(vec2(vAng * 2.4 + 10.0, vY * 0.07 - uTime * 0.8 * spd));
  float n2 = vn(vec2(vAng * 5.2, vY * 0.16 - uTime * 1.6 * spd));
  float streak = 0.3 + 1.2 * n1 * n1 + 0.5 * n2;
  float rings = pow(max(0.0, sin((vY * 0.07 - uTime * 0.8 * spd) * 6.28318)), 70.0) * (1.0 - uCore);
  float I = (fall * streak * 0.8 + base + rings * 0.45 * fall) * fres;
  I *= smoothstep(0.6, 5.5, vY);
  vec3 c = mix(vec3(1.0, 0.38, 0.05), vec3(1.0, 0.8, 0.22), fres * (0.4 + 0.6 * fall));
  c = mix(c, vec3(1.0, 0.93, 0.7), clamp(base * 0.35 + uCore * 0.55, 0.0, 0.85));
  c = mix(c, vec3(1.0, 0.7, 0.2), uVis * 0.7);
  float near = smoothstep(1.0, 8.0, vD);
  float f = 1.0 - exp(-uFog * uFog * vD * vD);
  float k = uBright * (1.0 + 2.2 * uSurge) * mix(1.0, 0.33, uVis);
  gl_FragColor = vec4(c * I * k * near * (1.0 - 0.55 * f) * 0.62, 0.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const EMBER_VERT = /* glsl */`
attribute vec4 aSeed;
uniform float uTime, uR, uH, uVis, uSurge, uScale, uFog, uCalm;
uniform vec3 uCenter;
varying float vA; varying vec3 vC;
void main() {
  float sp = (0.07 + aSeed.z * 0.1) * mix(1.0, 0.55, uVis) * mix(1.0, 0.6, uCalm);
  float f = fract(uTime * sp + aSeed.w);
  float ang = aSeed.x * 6.2832 + uTime * (0.25 + aSeed.y * 0.5) * mix(1.0, 0.5, uVis) + f * 2.5;
  float rad = mix(uR * 0.95, 0.7, pow(f, 0.7)) * (0.35 + 0.65 * aSeed.y);
  float h = f * uH * (0.12 + 0.2 * aSeed.z);
  vec3 wp = uCenter + vec3(cos(ang) * rad, 0.2 + h + 0.35 * sin(uTime * 2.0 + aSeed.x * 40.0), sin(ang) * rad);
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  float d = max(-mv.z, 0.1);
  float size = (0.17 + 0.24 * aSeed.z) * (1.0 + uSurge) * sin(f * 3.14159);
  gl_PointSize = clamp(size * uScale / d, 0.0, 70.0);
  float fogF = 1.0 - exp(-uFog * uFog * d * d);
  vA = (1.0 - fogF * 0.7) * smoothstep(0.0, 0.1, f) * (1.0 - f) * mix(1.0, 0.55, uVis);
  vC = mix(vec3(1.0, 0.55, 0.12), vec3(1.0, 0.9, 0.4), aSeed.y) * (1.0 + 1.2 * uSurge) * 1.6;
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
  for (let i = -2; i <= 2; i++) { g.beginPath(); g.ellipse(i * 22, 0, 9, 20 - Math.abs(i) * 3, i * 0.28, 0, TAU); g.fill(); } g.restore();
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

// ------------------------------------------------------------------ geometry
function lotusPetalGeo() {
  const rows = 6, cols = 4, pos = [], col = [], idx = [];
  for (let i = 0; i <= rows; i++) {
    const v = i / rows, w = 0.5 * Math.sin(Math.PI * Math.pow(Math.max(v, 0.001), 0.7)) * (1 - 0.15 * v);
    for (let j = 0; j <= cols; j++) {
      const u = (j / cols) * 2 - 1;
      pos.push(u * w, v, 0.17 * (1 - u * u) * Math.sin(Math.PI * Math.min(1, v * 1.05)));
      const k = Math.pow(v, 1.3); col.push(1.0, 0.93 - 0.58 * k, 0.72 - 0.2 * k);
    }
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const a = i * (cols + 1) + j, b = a + 1, c = a + cols + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

export async function createZones(kit) {
  const { ctx, H, uni, mats } = kit;
  const zones = ctx.zones;
  if (!zones || !zones.length) return null;
  await kit.fontsReady;
  const fx = () => kit.fx;
  const lowQ = kit.lvl === "low";
  const total = zones.length;

  // shared geometry / materials
  const beamGeo = kit.own(new THREE.CylinderGeometry(3.6, 1.6, 1, 32, 1, true)); beamGeo.translate(0, 0.5, 0);
  const petalGeo = kit.own(lotusPetalGeo());
  const petalMat = kit.own(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, color: new THREE.Color(1.5, 1.5, 1.5) }));
  const coreMat = kit.own(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.7, 0.7) }));
  const coreGeo = kit.own(new THREE.SphereGeometry(0.2, 12, 8));
  const diyaBowl = kit.lathe([[0, 0], [0.07, 0], [0.15, 0.03], [0.2, 0.09], [0.18, 0.125], [0.13, 0.1], [0.0, 0.085]], 12);
  kit.own(diyaBowl);
  const Zs = [];

  // arrival direction: toward the previous zone (or the spawn), so the stele faces where players come from
  const prevOf = (i) => (i > 0 ? zones[i - 1] : (ctx.world.spawn || { x: 0, z: 0 }));
  const toW = (lx, lz, th, sx, sz) => [sx + lx * Math.cos(th) + lz * Math.sin(th), sz - lx * Math.sin(th) + lz * Math.cos(th)];

  // pass 1: stele spots (before claiming the zone circles, so the check is against everything else)
  const spots = zones.map((zone) => {
    const pv = prevOf(zone.index); let bx = pv.x - zone.x, bz = pv.z - zone.z; const bl = Math.hypot(bx, bz) || 1; bx /= bl; bz /= bl;
    const base = Math.atan2(bz, bx) + 0.85;
    // candidates around the rim, nearest to the arrival side first; physics rays reject spots inside real structures, keepOut circles only loosely
    const cands = []; for (let k = 0; k < 24; k++) for (const d of [zone.radius + 2.2, zone.radius + 3.6, zone.radius + 5.2]) { let da = ((k * TAU / 24 - base) % TAU + TAU) % TAU; if (da > Math.PI) da = TAU - da; cands.push({ a: k * TAU / 24, d, score: da + (d - zone.radius) * 0.12 }); }
    cands.sort((p, q) => p.score - q.score);
    for (const cd of cands) {
      const x = zone.x + Math.cos(cd.a) * cd.d, z = zone.z + Math.sin(cd.a) * cd.d;
      if (kit.free(x, z, 2.5, { inZone: true, slope: 0.9, keepK: 0.35, roadGap: 1.6 })) { kit.claim(x, z, 3.0); return { x, z, bx, bz }; }
    }
    const x = zone.x + Math.cos(base) * (zone.radius - 0.4), z = zone.z + Math.sin(base) * (zone.radius - 0.4); kit.claim(x, z, 3.1); console.warn("[zones] no free spot for the stele of zone " + zone.index + ", using the rim"); return { x, z, bx, bz, fallback: true };
  });
  zones.forEach((zone) => kit.claim(zone.x, zone.z, zone.radius + 2.5));

  function build(zone, spot) {
    const R = zone.radius, i = zone.index;
    const grp = new THREE.Group(); grp.position.set(zone.x, zone.y, zone.z); grp.name = "zone-" + i; kit.group.add(grp);
    const Z = { zone, grp, vis: ctx.progress.has(i) ? 1 : 0, shownVis: -1, surge: 0, wave: -1, inn: 0, bloom: 0.4, erupt: -1, bright: 1, lamps: [], flames: [], bobPh: i * 1.7, plateDirty: false };
    const shared = { uTime: uni.uTime, uFog: uni.uFog, uCalm: uni.uCalm, uCar: uni.uCar };

    // ---- rangoli disc following the terrain
    {
      const rr = R * 0.97, rings = 18, segs = 72, pos = [], idx = [];
      pos.push(0, H(zone.x, zone.z) - zone.y + 0.07, 0);
      for (let r = 1; r <= rings; r++) for (let s = 0; s < segs; s++) {
        const a = (s / segs) * TAU, x = Math.cos(a) * rr * (r / rings), z = Math.sin(a) * rr * (r / rings);
        pos.push(x, H(zone.x + x, zone.z + z) - zone.y + 0.07, z);
      }
      for (let s = 0; s < segs; s++) idx.push(0, 1 + ((s + 1) % segs), 1 + s);
      for (let r = 1; r < rings; r++) for (let s = 0; s < segs; s++) { const a = 1 + (r - 1) * segs + s, b = 1 + (r - 1) * segs + ((s + 1) % segs), c = a + segs, d = b + segs; idx.push(a, b, c, b, d, c); }
      const g = kit.own(new THREE.BufferGeometry()); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
      const outer = [12, 14, 16, 18][i % 4], inner = [8, 6, 10, 8][i % 4], star = [8, 6, 10, 12][(i + 1) % 4];
      Z.discU = Object.assign({ uR: { value: rr }, uVis: { value: Z.vis }, uSurge: { value: 0 }, uWave: { value: -1 }, uIn: { value: 0 }, uK: { value: new THREE.Vector3(outer, inner, star) } }, shared);
      const m = kit.own(new THREE.ShaderMaterial({ uniforms: Z.discU, vertexShader: DISC_VERT, fragmentShader: DISC_FRAG, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, ...BLEND_PREMUL }));
      const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 2; mesh.name = "rangoli"; grp.add(mesh);
    }
    // ---- pillar of light: a soft wide halo plus a narrow hot core
    {
      const mk = (core) => {
        const u = Object.assign({ uH: { value: 110 }, uVis: { value: Z.vis }, uSurge: { value: 0 }, uBright: { value: core ? 0.85 : 1 }, uCore: { value: core } }, shared);
        const m = kit.own(new THREE.ShaderMaterial({ uniforms: u, vertexShader: BEAM_VERT, fragmentShader: BEAM_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, ...BLEND_ADD }));
        const mesh = new THREE.Mesh(beamGeo, m); mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.position.y = 0.2; mesh.name = core ? "beam-core" : "beam";
        if (core) mesh.scale.set(0.22, 1, 0.22); grp.add(mesh); return u;
      };
      Z.beamU = mk(0); Z.coreU = mk(1);
    }
    // ---- embers + petals rising around the pillar
    {
      const n = Math.round((lowQ ? 36 : 84) * (kit.lvl === "medium" ? 0.8 : 1)), seed = new Float32Array(n * 4);
      for (let k = 0; k < n; k++) { seed[k * 4] = kit.rng(); seed[k * 4 + 1] = Math.sqrt(kit.rng()); seed[k * 4 + 2] = kit.rng(); seed[k * 4 + 3] = kit.rng(); }
      const g = kit.own(new THREE.BufferGeometry()); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 4)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
      Z.emberU = Object.assign({ uR: { value: R }, uH: { value: 34 }, uVis: { value: Z.vis }, uSurge: { value: 0 }, uScale: { value: 800 }, uCenter: { value: new THREE.Vector3(zone.x, zone.y, zone.z) } }, shared);
      const m = kit.own(new THREE.ShaderMaterial({ uniforms: Z.emberU, vertexShader: EMBER_VERT, fragmentShader: EMBER_FRAG, transparent: true, depthWrite: false, fog: false, ...BLEND_ADD }));
      const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 8; pts.name = "embers";
      pts.onBeforeRender = (renderer, scene, camera) => { const rt = renderer.getRenderTarget(), h = rt ? rt.height : renderer.getDrawingBufferSize(new THREE.Vector2()).y; m.uniforms.uScale.value = h / (2 * Math.tan((camera.fov || 60) * Math.PI / 360)); m.uniformsNeedUpdate = true; };
      grp.add(pts);
    }
    // ---- floating lotus lamp
    {
      const rings = [{ n: 10, len: 1.0, wid: 0.75, closed: 0.16, open: 1.28, tint: [1, 1, 1], ph: 0 }, { n: 8, len: 0.78, wid: 0.6, closed: 0.1, open: 0.96, tint: [1, 0.78, 0.5], ph: 0.4 }, { n: 6, len: 0.52, wid: 0.46, closed: 0.06, open: 0.62, tint: [1, 0.9, 0.3], ph: 0.2 }];
      const cap = rings.reduce((s, r) => s + r.n, 0);
      const im = new THREE.InstancedMesh(petalGeo, petalMat, cap); im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.name = "lotus";
      let k = 0; for (const r of rings) for (let p = 0; p < r.n; p++) im.setColorAt(k++, new THREE.Color(r.tint[0], r.tint[1], r.tint[2]));
      const lot = new THREE.Group(); lot.position.set(0, 2.7, 0); lot.add(im);
      const core = new THREE.Mesh(coreGeo, coreMat); core.position.y = 0.16; lot.add(core);
      grp.add(lot); Z.lotus = { grp: lot, im, rings, core }; Z.lotusCap = cap;
    }
    // ---- diya ring + lamps
    {
      const nD = Math.max(8, Math.round(R * 1.6)), parts = [], rD = R * 0.99;
      for (let k = 0; k < nD; k++) {
        const a = (k / nD) * TAU + 0.2, x = zone.x + Math.cos(a) * rD, z = zone.z + Math.sin(a) * rD, y = H(x, z);
        parts.push({ g: diyaBowl, c: (px, py) => (py - y > 0.1 ? 0x7a3418 : 0xb8582e), m: kit.mat4(x, y + 0.02, z, 0, a * 3, 0, 1.0) });
        Z.flames.push(fx().flames.add(x, y + 0.13, z, 1.15));
        const lp = kit.lamp({ position: new THREE.Vector3(x, y + 0.5, z), color: 0xffa940, intensity: 0.75, distance: 6.5, flicker: 0.55, glow: 0.9 }); if (lp) Z.lamps.push({ h: lp, base: 0.75, cur: 0.75 });
      }
      kit.deco.add("clay", parts, zone.x, zone.z);
    }
    // ---- lotus-lamp light over the middle of the disc
    { const lp = kit.lamp({ position: new THREE.Vector3(zone.x, zone.y + 3.2, zone.z), color: 0xffc15a, intensity: 2.4, distance: R * 2.1, flicker: 0.18, glow: 1.1 }); if (lp) Z.lamps.push({ h: lp, base: 2.4, cur: 2.4, main: true }); }

    // ---- stele (title board)
    {
      const sx = spot.x, sz = spot.z, fp = kit.footprint(sx, sz, 2.4), y0 = fp.max + 0.03;
      const ex = zone.x + spot.bx * R * 2.2, ez = zone.z + spot.bz * R * 2.2, th = Math.atan2(ex - sx, ez - sz);
      const scL = kit.stoneCol(i * 13.7), sc = (x, y, z) => scL(x - sx, y - y0, z - sz);
      const parts = [];
      const box = (w, h, d, x, y, z, c) => parts.push({ g: new RoundedBoxGeometry(w, h, d, 2, 0.07), c: c || sc, m: kit.mat4(x, y + h / 2, z) });
      box(5.0, y0 - fp.min + 0.5, 2.3, 0, fp.min - 0.5 - y0 + 0.0, 0);     // foundation down to the lowest ground under it
      box(5.0, 0.26, 2.3, 0, 0, 0); box(4.5, 0.24, 1.95, 0, 0.26, 0); box(4.0, 0.22, 1.6, 0, 0.5, 0);
      const shape = new THREE.Shape(), hw = 1.75, hs = 2.15, ht = 3.45;
      shape.moveTo(-hw, 0); shape.lineTo(hw, 0); shape.lineTo(hw, hs); shape.bezierCurveTo(hw, hs + 0.55, 0.55, hs + 0.85, 0, ht); shape.bezierCurveTo(-0.55, hs + 0.85, -hw, hs + 0.55, -hw, hs); shape.lineTo(-hw, 0);
      const slab = new THREE.ExtrudeGeometry(shape, { depth: 0.46, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.07, bevelSegments: 2, curveSegments: 12 }); slab.translate(0, 0.72, -0.23);
      parts.push({ g: slab, c: sc });
      // pilasters with lotus capitals
      for (const sgn of [-1, 1]) {
        parts.push({ g: new THREE.CylinderGeometry(0.2, 0.25, 2.3, 12), c: sc, m: kit.mat4(sgn * 2.02, 0.72 + 1.15, 0.0) });
        parts.push({ g: new THREE.CylinderGeometry(0.34, 0.22, 0.22, 12), c: sc, m: kit.mat4(sgn * 2.02, 0.72 + 2.41, 0) });
        parts.push({ g: new THREE.CylinderGeometry(0.28, 0.28, 0.08, 12), c: sc, m: kit.mat4(sgn * 2.02, 0.72 + 2.56, 0) });
      }
      // finial: kalasha pot + lotus bud
      parts.push({ g: kit.lathe([[0, 0], [0.16, 0.02], [0.3, 0.22], [0.26, 0.42], [0.12, 0.52], [0.16, 0.6], [0.0, 0.62]], 14), c: (x, y) => (y - y0 > 4.8 ? 0xd9a441 : 0xb98a30), m: kit.mat4(0, 4.17, 0) });
      parts.push({ g: new THREE.ConeGeometry(0.2, 0.5, 10), c: 0xff8a1f, m: kit.mat4(0, 4.17 + 0.88, 0) });
      const world = parts.map((p) => ({ g: p.g, c: p.c, m: new THREE.Matrix4().makeTranslation(sx, y0, sz).multiply(new THREE.Matrix4().makeRotationY(th)).multiply(p.m || new THREE.Matrix4()) }));
      kit.deco.add("stone", world, sx, sz);
      // colliders: plinth + slab (static, kind stone)
      const q = yawQ(th), RAP = kit.RAPIER;
      const botY = fp.min - 0.5;
      kit.addStatic(RAP.ColliderDesc.cuboid(2.5, (y0 + 0.26 - botY) / 2, 1.15).setTranslation(sx, (y0 + 0.26 + botY) / 2, sz).setRotation(q), "stone");
      kit.addStatic(RAP.ColliderDesc.cuboid(2.0, 0.23, 0.8).setTranslation(sx, y0 + 0.26 + 0.23, sz).setRotation(q), "stone");
      kit.addStatic(RAP.ColliderDesc.cuboid(1.8, 1.2, 0.3).setTranslation(sx, y0 + 0.72 + 1.2, sz).setRotation(q), "stone");
      for (const sgn of [-1, 1]) { const [px, pz] = toW(sgn * 2.02, 0, th, sx, sz); kit.addStatic(RAP.ColliderDesc.cylinder(1.15, 0.24).setTranslation(px, y0 + 0.72 + 1.15, pz), "stone"); }
      // board plate (both faces) + medallion
      const PW = 1024, PH = 640;
      const tex = kit.canvasTex(PW, PH, (g) => drawPlate(g, PW, PH, zone, Z.vis > 0.5, total), { aniso: 8 });
      const pg = [new THREE.PlaneGeometry(2.9, 1.8), new THREE.PlaneGeometry(2.9, 1.8)]; pg[0].translate(0, 1.82, 0.335); pg[1].rotateY(Math.PI); pg[1].translate(0, 1.82, -0.335);
      const plateGeo = kit.own(mergeGeometries(pg)); pg.forEach((x) => x.dispose());
      const plateMat = kit.own(new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 1.25, roughness: 0.42, metalness: 0.2 }));
      const plate = new THREE.Mesh(plateGeo, plateMat); plate.position.set(sx, y0, sz); plate.rotation.y = th; plate.receiveShadow = true; plate.name = "plate"; kit.group.add(plate);
      const MW = 256, mtex = kit.canvasTex(MW, MW, (g) => drawMedal(g, MW, Z.vis > 0.5));
      const mg = [new THREE.CircleGeometry(0.42, 32), new THREE.CircleGeometry(0.42, 32)]; mg[0].translate(0, 3.28, 0.34); mg[1].rotateY(Math.PI); mg[1].translate(0, 3.28, -0.34);
      const medalGeo = kit.own(mergeGeometries(mg)); mg.forEach((x) => x.dispose());
      const medalMat = kit.own(new THREE.MeshBasicMaterial({ map: mtex, transparent: true, color: new THREE.Color(1.5, 1.5, 1.5) }));
      const medal = new THREE.Mesh(medalGeo, medalMat); medal.position.set(sx, y0, sz); medal.rotation.y = th; kit.group.add(medal);
      Z.plate = { tex, mtex, mat: plateMat, medalMat, PW, PH, MW, drawn: Z.vis > 0.5 };
      // diya on each pilaster + two lamps lighting the board from both sides
      for (const sgn of [-1, 1]) { const [px, pz] = toW(sgn * 2.02, 0, th, sx, sz); Z.flames.push(fx().flames.add(px, y0 + 0.72 + 2.6 + 0.12, pz, 1.9)); }
      for (const sgn of [-1, 1]) {
        const [lx, lz] = toW(0, sgn * 1.7, th, sx, sz);
        const lp = kit.lamp({ position: new THREE.Vector3(lx, y0 + 3.0, lz), color: 0xffb347, intensity: 0.9, distance: 9, flicker: 0.3, glow: 0.8 }); if (lp) Z.lamps.push({ h: lp, base: 0.9, cur: 0.9 });
      }
      Z.stele = { x: sx, z: sz, y: y0, th }; kit.steles[i] = Z.stele;
    }
    return Z;
  }

  for (let i = 0; i < zones.length; i++) { try { Zs.push(build(zones[i], spots[i])); } catch (e) { console.error("[zones] marker " + i + " failed", e); Zs.push(null); } }
  kit.on("zone:enter", (e) => {
    const Z = Zs[e && e.zone && e.zone.index]; if (!Z) return;
    const z = Z.zone, first = !!e.first, f = fx(), lp = Z.lotus.grp.position;
    Z.surge = first ? 1 : 0.55; Z.wave = 0.001; Z.bloom = 1;
    f.petals(z.x, z.y + lp.y, z.z, first ? 150 : 40, { spread: 4.2, up: 5.2 });
    if (first) f.petals(z.x, z.y + lp.y, z.z, 40, { spread: 3, up: 6.5, palette: "rose" });
    f.sparks(z.x, z.y + lp.y, z.z, first ? 70 : 20, { color: 0xffc23a, speed: 5, up: 4, life: 1.5, size: 0.3, gravity: 3 });
    f.ring(z.x, z.y, z.z, { color: 0xffc23a, r0: 0.6, r1: z.radius * 1.25, w: 0.5, life: 1.3, intensity: 2.2 });
    if (first) f.ring(z.x, z.y, z.z, { color: 0xff6a1a, r0: 0.4, r1: z.radius * 1.7, w: 0.7, life: 1.9, intensity: 1.6 });
    f.light(z.x, z.y + 3.2, z.z, { intensity: first ? 5 : 3, distance: z.radius * 3.2, life: 2.4 });
    for (const l of Z.lamps) { try { l.h.set(false); l.h.set(true); } catch (err) { /* lamp gone */ } }
  });
  kit.on("progress:reset", () => { for (const Z of Zs) if (Z) { Z.surge = 0.4; Z.wave = 0.001; Z.bloom = 0.4; } });
  kit.on("cleared", () => { Zs.forEach((Z, k) => { if (Z) Z.erupt = ctx.time + 0.8 + k * 0.28; }); });

  const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _m = new THREE.Matrix4();
  function updateLotus(Z, t) {
    const L = Z.lotus, open = Z.bloom; let k = 0;
    const spin = t * 0.25;
    for (let r = 0; r < L.rings.length; r++) {
      const ring = L.rings[r], tilt = lerp(ring.closed, ring.open, open) + 0.04 * Math.sin(t * 1.3 + r);
      for (let p = 0; p < ring.n; p++) {
        const phi = (p / ring.n) * TAU + ring.ph + spin * (r % 2 ? -1 : 1) * (r + 1) * 0.5;
        _e.set(tilt, phi, 0, "YXZ"); _q.setFromEuler(_e); _p.set(0, 0, 0); _s.set(ring.wid * 0.85, ring.len * 0.85, ring.wid * 0.85);
        _m.compose(_p, _q, _s); L.im.setMatrixAt(k++, _m);
      }
    }
    L.im.instanceMatrix.needsUpdate = true;
    L.core.scale.setScalar(1 + 0.12 * Math.sin(t * 3.1 + Z.bobPh) + Z.surge * 0.8);
    L.grp.position.y = 2.7 + 0.1 * Math.sin(t * 1.1 + Z.bobPh);
  }
  const redrawPlates = (Z) => {
    const P = Z.plate; if (!P) return; const vis = Z.vis > 0.5; if (P.drawn === vis) return; P.drawn = vis;
    drawPlate(P.tex.userData.canvas.getContext("2d"), P.PW, P.PH, Z.zone, vis, total); P.tex.needsUpdate = true;
    drawMedal(P.mtex.userData.canvas.getContext("2d"), P.MW, vis); P.mtex.needsUpdate = true;
    P.mat.emissiveIntensity = vis ? 0.95 : 1.25;
  };

  let frame = 0;
  return {
    stele: (i) => (Zs[i] ? Zs[i].stele : null),
    update(dt, t) {
      frame++;
      const cp = ctx.vehicle.state.position, calm = ctx.calm;
      for (let i = 0; i < Zs.length; i++) {
        const Z = Zs[i]; if (!Z) continue; const zone = Z.zone;
        const target = ctx.progress.has(zone.index) ? 1 : 0;
        Z.vis += (target - Z.vis) * Math.min(1, dt * 1.7); if (Math.abs(Z.vis - target) < 0.004) Z.vis = target;
        if (Z.erupt >= 0 && ctx.time >= Z.erupt) {   // `cleared`: every marker erupts in light, staggered along the tour
          Z.erupt = -1; Z.surge = 1.5; Z.wave = 0.001; Z.bloom = 1; const f = fx();
          f.petals(zone.x, zone.y + 2.7, zone.z, 120, { spread: 5, up: 7 }); f.petals(zone.x, zone.y + 3, zone.z, 40, { spread: 4, up: 8, palette: "rose" });
          f.sparks(zone.x, zone.y + 3, zone.z, 70, { color: 0xffd060, speed: 7, up: 8, life: 2.2, size: 0.35, gravity: 3.5 });
          f.ring(zone.x, zone.y, zone.z, { color: 0xffd060, r0: 0.5, r1: zone.radius * 2.2, w: 0.8, life: 2.2, intensity: 2.2 }); f.light(zone.x, zone.y + 4, zone.z, { intensity: 6, distance: zone.radius * 4, life: 3.2 });
        }
        Z.surge = Math.max(0, Z.surge - dt * (calm ? 0.4 : 0.55));
        if (Z.wave >= 0) { Z.wave += dt * 1.7; if (Z.wave > 1.4) Z.wave = -1; }
        const d = Math.hypot(cp.x - zone.x, cp.z - zone.z), near = d < zone.radius + 40;
        Z.inn += ((zone.inside ? 1 : 0) - Z.inn) * Math.min(1, dt * 4);
        const pulse = 1 + (calm ? 0.06 : 0.17) * Math.sin(t * 2.2 + i);
        const bloomT = Z.vis > 0.5 ? 0.92 : 0.4 + 0.18 * (0.5 + 0.5 * Math.sin(t * 0.9 + i));
        if (Z.surge < 0.2 && Z.bloom < 1.01) Z.bloom += (bloomT - Z.bloom) * Math.min(1, dt * (Z.surge > 0 ? 0.25 : 0.6));
        const u = Z.discU; u.uVis.value = Z.vis; u.uSurge.value = Z.surge; u.uWave.value = Z.wave; u.uIn.value = Z.inn;
        Z.beamU.uVis.value = Z.coreU.uVis.value = Z.vis; Z.beamU.uSurge.value = Z.coreU.uSurge.value = Z.surge; Z.beamU.uBright.value = pulse; Z.coreU.uBright.value = 0.85 * pulse;
        Z.emberU.uVis.value = Z.vis; Z.emberU.uSurge.value = Z.surge;
        if (near) updateLotus(Z, t);
        // lamps: calmer once visited, surge pulse
        if (((frame + i) & 3) === 0) for (const l of Z.lamps) {
          const want = l.base * (1 - 0.32 * Z.vis) * (1 + Z.surge * (l.main ? 0.8 : 0.5)); if (Math.abs(want - l.cur) > 0.02) { l.cur = want; try { l.h.setIntensity(want); } catch (e) { /* lamp gone */ } }
        }
        if (Z.plate && ((frame + i) & 7) === 0) redrawPlates(Z);
        if (zone.inside && frame % 5 === 0 && !calm) fx().sparks(zone.x + (Math.random() - 0.5) * zone.radius, zone.y + 0.3, zone.z + (Math.random() - 0.5) * zone.radius, 1, { color: Z.vis > 0.5 ? 0xffc060 : 0xffd23a, speed: 0.4, up: 1.6, size: 0.18, life: 1.6, gravity: -0.5 });
      }
    },
    dispose() { for (const Z of Zs) if (Z && Z.plate) { Z.plate.tex.dispose(); Z.plate.mtex.dispose(); } },
  };
}

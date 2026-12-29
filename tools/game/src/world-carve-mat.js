// Carved-stone material for the temples: the shared weathered struct shader plus canvas-painted granite maps (normal + detail),
// sampled triplanar in world space so that instanced carvings and big walls share one grain, with soot streaks and lichen on top.
import * as THREE from "three";
import { makeStructMaterial, mulberry32 } from "./world-util.js";

// paint a tileable 512 px height field on a canvas (grain, chisel strokes, pits, hairline cracks), then derive the maps from it
function paintStone(size) {
  const cv = document.createElement("canvas"); cv.width = cv.height = size;
  const g = cv.getContext("2d", { willReadFrequently: true }), r = mulberry32(8191);
  g.fillStyle = "#808080"; g.fillRect(0, 0, size, size);
  const wrap = (x, y, pad, draw) => { for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) if (x + dx > -pad && x + dx < size + pad && y + dy > -pad && y + dy < size + pad) draw(x + dx, y + dy); };
  for (let i = 0; i < 260; i++) {             // broad swells: the unevenness of a hand-dressed face
    const x = r() * size, y = r() * size, rad = 12 + r() * 46, v = r() < 0.5 ? 0 : 255, a = 0.05 + r() * 0.08;
    wrap(x, y, rad, (px, py) => { const gr = g.createRadialGradient(px, py, 0, px, py, rad); gr.addColorStop(0, "rgba(" + v + "," + v + "," + v + "," + a + ")"); gr.addColorStop(1, "rgba(" + v + "," + v + "," + v + ",0)"); g.fillStyle = gr; g.fillRect(px - rad, py - rad, rad * 2, rad * 2); });
  }
  g.lineCap = "round";
  for (let i = 0; i < 1500; i++) {            // chisel strokes
    const x = r() * size, y = r() * size, a = -0.9 + r() * 0.5, len = 3 + r() * 9, v = r() < 0.55 ? 40 : 205;
    wrap(x, y, len, (px, py) => { g.strokeStyle = "rgba(" + v + "," + v + "," + v + ",0.22)"; g.lineWidth = 1 + r() * 1.4; g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(a) * len, py + Math.sin(a) * len); g.stroke(); });
  }
  for (let i = 0; i < 700; i++) {             // pits
    const x = r() * size, y = r() * size, rad = 0.7 + r() * r() * 3.4;
    wrap(x, y, rad, (px, py) => { g.fillStyle = "rgba(20,20,20," + (0.35 + r() * 0.4) + ")"; g.beginPath(); g.arc(px, py, rad, 0, 7); g.fill(); });
  }
  for (let i = 0; i < 16; i++) {              // hairline cracks
    let x = r() * size, y = r() * size, a = r() * 7; const n = 8 + (r() * 20 | 0);
    for (let k = 0; k < n; k++) { a += (r() - 0.5) * 1.1; const nx = x + Math.cos(a) * 8, ny = y + Math.sin(a) * 8, x0 = x, y0 = y; wrap(x0, y0, 12, (px, py) => { g.strokeStyle = "rgba(10,10,10,0.55)"; g.lineWidth = 1.2; g.beginPath(); g.moveTo(px, py); g.lineTo(px + nx - x0, py + ny - y0); g.stroke(); }); x = (nx + size) % size; y = (ny + size) % size; }
  }
  const d = g.getImageData(0, 0, size, size).data, h = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) h[i] = d[i * 4] / 255 + (r() - 0.5) * 0.16;   // crystalline grain
  return h;
}

function makeMaps(aniso) {
  const S = 512, h = paintStone(S), r = mulberry32(131);
  const nrm = new Uint8Array(S * S * 4), det = new Uint8Array(S * S * 4);
  const at = (x, y) => h[((y + S) % S) * S + ((x + S) % S)];
  // low-frequency blotches (tileable): sum of wrapped value noise
  const lat = (p) => { const v = new Float32Array(p * p); for (let i = 0; i < v.length; i++) v[i] = r(); return (x, y) => { const u = x / S * p, w = y / S * p, X = u | 0, Y = w | 0, fx = u - X, fy = w - Y, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), a = v[Y % p * p + X % p], b = v[Y % p * p + (X + 1) % p], c = v[(Y + 1) % p * p + X % p], e = v[(Y + 1) % p * p + (X + 1) % p]; return a + (b - a) * sx + (c - a) * sy + (a - b - c + e) * sx * sy; }; };
  const n1 = lat(5), n2 = lat(13), n3 = lat(37);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4, gx = (at(x + 1, y) - at(x - 1, y)) * 2.1, gy = (at(x, y + 1) - at(x, y - 1)) * 2.1, l = 1 / Math.hypot(gx, gy, 1);
    nrm[i] = (-gx * l * 0.5 + 0.5) * 255; nrm[i + 1] = (-gy * l * 0.5 + 0.5) * 255; nrm[i + 2] = (l * 0.5 + 0.5) * 255; nrm[i + 3] = 255;
    const mott = n1(x, y) * 0.5 + n2(x, y) * 0.32 + n3(x, y) * 0.18, fleck = r();
    det[i] = Math.max(0, Math.min(255, (0.5 + (mott - 0.5) * 0.9 + (at(x, y) - 0.5) * 0.45 + (fleck > 0.965 ? 0.22 : fleck < 0.03 ? -0.22 : 0)) * 255));
    det[i + 1] = Math.max(0, Math.min(255, (0.62 + (0.5 - at(x, y)) * 0.7 + (n3(x, y) - 0.5) * 0.3) * 255));
    det[i + 2] = Math.max(0, Math.min(255, (n2(y, x) * 0.6 + n3(y, x) * 0.4) * 255)); det[i + 3] = 255;
  }
  const mk = (data) => { const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat, THREE.UnsignedByteType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; return t; };
  return { nrm: mk(nrm), det: mk(det) };
}

// one material per world, shared by the static temple meshes and the instanced carvings
export function carveMaterial(env) {
  if (env.mats.carve) return env.mats.carve;
  const level = env.level, detail = level !== "low";
  const maps = detail ? makeMaps(level === "high" ? 8 : 4) : null;
  const mat = makeStructMaterial(env.sh), base = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => {
    base(s, r);
    if (maps) { s.uniforms.uSN = { value: maps.nrm }; s.uniforms.uSD = { value: maps.det }; }
    // warm light thrown back up off the floor and the lamps: aSurf.x carries it on ceilings (see glow() in world-carve.js),
    // and every other underside gets a trace
    s.fragmentShader = s.fragmentShader.replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      float bnc_ = vSurf.x > 0.5 ? vSurf.x - 1.0 : -vSurf.x;
      totalEmissiveRadiance += alb_ * vec3(1.0, 0.66, 0.4) * (max(bnc_, 0.0) + 0.05 * max(-wn_.y, 0.0)) * (0.8 + 0.2 * uLamp);`);
    s.vertexShader = s.vertexShader.replace("vWP = (modelMatrix * vec4(position, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * normal + vec3(0.0, 1e-4, 0.0));", /* glsl */`
      #ifdef USE_INSTANCING
        mat4 mm_ = modelMatrix * instanceMatrix;
      #else
        mat4 mm_ = modelMatrix;
      #endif
      vWP = (mm_ * vec4(position, 1.0)).xyz; vWN = normalize(mat3(mm_) * normal + vec3(0.0, 1e-4, 0.0));`);
    if (!maps) return;
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform sampler2D uSN, uSD;")
      .replace("diffuseColor.rgb = alb_ * lit_;", /* glsl */`
      vec4 sd_ = triS(uSD, vWP, tw_, 0.47);
      alb_ *= mix(1.0, 0.6 + 0.8 * sd_.r, 1.0 - mm_);
      float vert_ = 1.0 - abs(wn_.y);
      float soot_ = smoothstep(0.5, 0.78, texture2D(uNzA, vec2((vWP.x + vWP.z) * 0.21, vWP.y * 0.035)).r * 0.65 + sd_.b * 0.35) * vert_;
      alb_ = mix(alb_, alb_ * vec3(0.42, 0.4, 0.37), soot_ * 0.75);
      float lich_ = smoothstep(0.66, 0.8, nC_.a * 0.45 + sd_.b * 0.55) * (1.0 - mm_);
      alb_ = mix(alb_, vec3(0.3, 0.33, 0.24) * (0.6 + 0.8 * sd_.r), lich_ * 0.4);
      diffuseColor.rgb = alb_ * lit_;`)
      .replace("#include <emissivemap_fragment>", /* glsl */`
      roughnessFactor = clamp(roughnessFactor * (0.62 + 0.6 * sd_.g), 0.2, 1.0);
      {
        vec3 nx_ = texture2D(uSN, vWP.zy * 0.47).xyz * 2.0 - 1.0, ny_ = texture2D(uSN, vWP.xz * 0.47).xyz * 2.0 - 1.0, nz_ = texture2D(uSN, vWP.xy * 0.47).xyz * 2.0 - 1.0;
        vec3 dn_ = vec3(0.0, nx_.y, nx_.x) * tw_.x + vec3(ny_.x, 0.0, ny_.y) * tw_.y + vec3(nz_.x, nz_.y, 0.0) * tw_.z;
        normal = normalize(normal + (viewMatrix * vec4(dn_, 0.0)).xyz * (0.75 * lit_));
      }
      #include <emissivemap_fragment>`);
  };
  mat.customProgramCacheKey = () => "wcarve" + (detail ? "1" : "0");
  env.mats.carve = mat;
  env.disposers.push(() => { mat.dispose(); if (maps) { maps.nrm.dispose(); maps.det.dispose(); } env.mats.carve = null; });
  return mat;
}

// Post-processing chain: [MSAA scene] -> bloom (soft-knee, quarter-res mips) -> grade (chromatic hint, boost zoom blur, lens drops,
// dawn shafts, ACES, lifted blacks, split tone, contrast/saturation, vignette, grain, dither -> sRGB) -> FXAA -> screen.
// All of it lives in HDR half-float buffers until the grade pass; `render(dt)` draws the final frame.
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { FXAAShader } from "three/examples/jsm/shaders/FXAAShader.js";

const FS_VERT = /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

// bloom only takes the energy above a soft knee, so lamps/windows/boost/moon glow without lifting the whole picture
const HIGH_PASS = /* glsl */`
uniform sampler2D tDiffuse; uniform float luminosityThreshold; uniform float smoothWidth; varying vec2 vUv;
void main() {
  vec3 c = texture2D(tDiffuse, vUv).rgb;
  if (any(isnan(c)) || any(isinf(c))) c = vec3(0.0);          // one NaN pixel would be smeared over the whole frame by the blur chain
  c = min(c, vec3(64.0));
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float k = max(l - luminosityThreshold, 0.0);
  k = k * k / (k + smoothWidth);                 // quadratic knee
  gl_FragColor = vec4(c * (k / max(l, 1e-4)), 1.0);
}`;

const GRADE_FRAG = /* glsl */`
precision highp float;
uniform sampler2D tDiffuse;
uniform vec2 uRes, uSunUV;
uniform float uTime, uExposure, uAspect, uCA, uBoost, uFlash, uLens, uGod, uGrain, uVig, uSat, uCon, uLift, uSplit;
uniform vec3 uLiftTint, uShadowTint, uHighTint, uGodCol;
varying vec2 vUv;

vec3 tap(vec2 uv) { vec3 c = texture2D(tDiffuse, uv).rgb; if (any(isnan(c)) || any(isinf(c))) c = vec3(0.0); return min(c, vec3(256.0)); }
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }

// same fit as three's ACESFilmicToneMapping (kept inline: the renderer's own tone-mapping chunk would clash with this pass)
vec3 aces(vec3 c) {
  const mat3 ACES_IN = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
  const mat3 ACES_OUT = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
  c = ACES_IN * (c * (1.0 / 0.6));
  c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
  return clamp(ACES_OUT * c, 0.0, 1.0);
}
vec3 toSRGB(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 1e-6), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }

// Rain on the lens: a handful of small round drops that gather toward the edges of the picture (the middle stays clean). Each drop is a
// tiny lens: it shows the picture mirrored about its centre; some creep downward before they vanish.
vec3 lensDrops(vec2 uv, float t, float rr) {
  vec2 off = vec2(0.0); float shade = 0.0;
  float edge = smoothstep(0.3, 0.9, rr);
  for (int L = 0; L < 2; L++) {
    float fL = float(L);
    float scale = 3.2 + fL * 4.3;
    vec2 p = vec2(uv.x * uAspect, uv.y) * scale + vec2(fL * 7.3, fL * 3.1);
    vec2 id = floor(p), f = fract(p);
    float h1 = hash12(id + fL * 11.0), h2 = hash12(id + 23.7), h3 = hash12(id.yx + 59.1);
    float ph = fract(t * (0.025 + 0.04 * h2) + h1);
    float vis = smoothstep(0.0, 0.1, ph) * (1.0 - smoothstep(0.78, 1.0, ph)) * step(0.6, h3) * edge;
    float size = (0.075 + 0.06 * h2) * (0.6 + 0.4 * smoothstep(0.0, 0.25, ph));
    vec2 c = vec2(0.5 + (h2 - 0.5) * 0.5, 0.58 + (h1 - 0.5) * 0.3 - smoothstep(0.35, 0.95, ph) * 0.3 * h1);
    vec2 d = (f - c) * vec2(1.0, 1.12);
    float m = (1.0 - smoothstep(size * 0.8, size, length(d))) * vis;
    vec2 n = d / max(size, 1e-3);
    off += -n * m * size * 2.2 / scale;
    shade += m * (0.45 * max(n.y, 0.0) + 0.12 - 0.2 * dot(n, n));
  }
  return vec3(off, shade);
}

void main() {
  vec2 uv = vUv;
  vec2 c0 = uv - 0.5;
  float rr = length(c0 * vec2(uAspect, 1.0)) / (0.5 * sqrt(uAspect * uAspect + 1.0));   // 0 centre .. 1 corner
  float shade = 0.0;
  if (uLens > 0.001) {
    vec3 dr = lensDrops(uv, uTime, rr);
    uv += dr.xy * uLens; shade = dr.z * uLens;
  }
  // chromatic hint (grows with speed/boost) + zoom blur while boosting
  vec2 ca = c0 * uCA * (0.25 + 1.6 * rr * rr);
  vec3 col;
  if (uBoost > 0.02) {
    vec3 acc = vec3(0.0);
    for (int i = 0; i < 6; i++) {
      vec2 o = -c0 * uBoost * 0.05 * (float(i) / 5.0);
      acc += vec3(tap(uv + o + ca).r, tap(uv + o).g, tap(uv + o - ca).b);
    }
    col = acc * (1.0 / 6.0);
  } else {
    col = vec3(tap(uv + ca).r, tap(uv).g, tap(uv - ca).b);
  }
  // dawn shafts: march toward the sun and gather genuinely bright sky (sun disc, cloud edges); trees/props occlude them
  if (uGod > 0.002) {
    vec2 st = (uSunUV - uv) * (0.82 / 18.0);
    vec2 p = uv + st * hash12(gl_FragCoord.xy + uTime);
    vec3 acc = vec3(0.0); float w = 1.0;
    for (int i = 0; i < 18; i++) {
      vec3 s = tap(p);
      acc += s * smoothstep(1.2, 4.5, dot(s, vec3(0.3, 0.59, 0.11))) * w;
      w *= 0.935; p += st;
    }
    float dl = length((uSunUV - uv) * vec2(uAspect, 1.0));
    col += acc * (1.0 / 18.0) * uGodCol * uGod * exp(-dl * 0.9);
  }
  col *= uExposure * (1.0 + 0.12 * uFlash);
  col *= 1.0 + shade * 0.6;
  col = aces(col);
  // lifted blacks + split tone (cool teal shadows, warm amber highlights), applied on display-referred linear
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col += uLiftTint * uLift * (1.0 - smoothstep(0.0, 0.25, lum));
  col *= mix(vec3(1.0), uShadowTint, (1.0 - smoothstep(0.02, 0.4, lum)) * uSplit);
  col *= mix(vec3(1.0), uHighTint, smoothstep(0.25, 0.85, lum) * uSplit);
  col = mix(col, vec3(lum) * vec3(0.82, 0.95, 1.25), clamp(uFlash * 0.25, 0.0, 0.3));
  vec3 g = toSRGB(clamp(col, 0.0, 1.0));
  // contrast (smoothstep curve), saturation with a little vibrance, vignette
  g = mix(g, g * g * (3.0 - 2.0 * g), uCon);
  float gl = dot(g, vec3(0.299, 0.587, 0.114));
  float sat = max(max(g.r, g.g), g.b) - min(min(g.r, g.g), g.b);
  g = mix(vec3(gl), g, uSat * (1.0 + 0.25 * (1.0 - sat)));
  g *= 1.0 - uVig * pow(smoothstep(0.32, 1.0, rr), 1.35) * (1.0 - 0.6 * uFlash);
  // film grain (stronger in the shadows) + 1-LSB dither against sky banding
  float n1 = hash12(gl_FragCoord.xy + fract(uTime * 7.31) * 173.0) - 0.5;
  float n2 = hash12(gl_FragCoord.yx * 1.37 + fract(uTime * 3.17) * 91.0) - 0.5;
  g += (n1 + n2) * uGrain * (0.55 + 0.9 * (1.0 - gl)) + (n1 - n2) * (1.0 / 255.0);
  gl_FragColor = vec4(clamp(g, 0.0, 1.0), 1.0);
}`;

const COPY_FRAG = /* glsl */`uniform sampler2D tDiffuse; varying vec2 vUv; void main() { gl_FragColor = texture2D(tDiffuse, vUv); }`;

// RenderPass that can draw the scene into a multisampled half-float target and resolve it into the composer's buffer.
class ScenePass extends RenderPass {
  constructor(scene, camera) {
    super(scene, camera);
    this.samples = 0; this.msaa = null;
    this.copyMat = new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null } }, vertexShader: FS_VERT, fragmentShader: COPY_FRAG, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false });
    this.quad = new FullScreenQuad(this.copyMat);
  }
  setSamples(n) { if (n !== this.samples) { this.samples = n; if (this.msaa) { this.msaa.dispose(); this.msaa = null; } } }
  setSize(w, h) { if (this.msaa) this.msaa.setSize(w, h); this._w = w; this._h = h; }
  render(renderer, writeBuffer, readBuffer, dt, mask) {
    if (this.samples <= 0) return super.render(renderer, writeBuffer, readBuffer, dt, mask);
    if (!this.msaa) this.msaa = new THREE.WebGLRenderTarget(this._w || readBuffer.width, this._h || readBuffer.height, { type: THREE.HalfFloatType, samples: this.samples });
    super.render(renderer, writeBuffer, this.msaa, dt, mask);             // RenderPass draws into whatever it is given as "readBuffer"
    this.copyMat.uniforms.tDiffuse.value = this.msaa.texture;
    renderer.setRenderTarget(readBuffer);
    this.quad.render(renderer);
  }
  dispose() { if (this.msaa) this.msaa.dispose(); this.copyMat.dispose(); this.quad.dispose(); }
}

export function createPost(ctx) {
  const { renderer, scene, camera } = ctx;
  // the HDR chain needs renderable half-float targets; without them the caller falls back to direct rendering
  if (!(renderer.extensions.has("EXT_color_buffer_float") || renderer.extensions.has("EXT_color_buffer_half_float"))) throw new Error("no float colour buffers");
  const V2 = (x, y) => new THREE.Vector2(x, y), V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const size = renderer.getSize(V2(1, 1));
  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(Math.max(1, size.x), Math.max(1, size.y));

  const scenePass = new ScenePass(scene, camera);
  composer.addPass(scenePass);

  const bloom = new UnrealBloomPass(V2(256, 256), 0.5, 0.65, 0.8);
  bloom.materialHighPassFilter.fragmentShader = HIGH_PASS; bloom.materialHighPassFilter.needsUpdate = true;
  bloom.highPassUniforms.smoothWidth.value = 0.6;
  bloom.bloomTintColors = [V3(1, 0.97, 0.92), V3(1, 0.95, 0.88), V3(1, 0.92, 0.84), V3(0.9, 0.93, 1), V3(0.85, 0.9, 1)];
  let bloomScale = 0.5;                                   // bloom lives at a fraction of the composer size (it is blurry anyway)
  const baseBloomSize = bloom.setSize.bind(bloom);
  bloom.setSize = (w, h) => baseBloomSize(Math.max(8, Math.round(w * bloomScale)), Math.max(8, Math.round(h * bloomScale)));
  composer.addPass(bloom);

  const U = {
    tDiffuse: { value: null }, uRes: { value: V2(1, 1) }, uSunUV: { value: V2(0.5, 0.5) },
    uTime: { value: 0 }, uExposure: { value: 1 }, uAspect: { value: 1.6 }, uCA: { value: 0.0015 }, uBoost: { value: 0 }, uFlash: { value: 0 },
    uLens: { value: 0 }, uGod: { value: 0 }, uGrain: { value: 0.03 }, uVig: { value: 0.5 }, uSat: { value: 1.1 }, uCon: { value: 0.35 },
    uLift: { value: 0.006 }, uSplit: { value: 1 },
    uLiftTint: { value: V3(0.45, 0.8, 1.0) }, uShadowTint: { value: V3(0.84, 1.0, 1.1) }, uHighTint: { value: V3(1.12, 1.0, 0.84) }, uGodCol: { value: V3(1, 0.7, 0.4) },
  };
  const gradeMat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: FS_VERT, fragmentShader: GRADE_FRAG, depthTest: false, depthWrite: false, toneMapped: false });
  const grade = new ShaderPass(gradeMat);
  composer.addPass(grade);

  const fxaa = new ShaderPass(FXAAShader);
  fxaa.setSize = (w, h) => fxaa.uniforms.resolution.value.set(1 / w, 1 / h);
  composer.addPass(fxaa);
  composer.setSize(Math.max(1, size.x), Math.max(1, size.y));      // re-run so the passes added above get their sizes

  let w = size.x, h = size.y;
  const api = {
    composer, bloom, grade, fxaa, scenePass, U,
    setOptions({ bloom: b, bloomScale: bs, fxaa: f, msaa, lens } = {}) {
      if (b !== undefined) bloom.enabled = !!b;
      if (f !== undefined) fxaa.enabled = !!f;
      if (msaa !== undefined) scenePass.setSamples(msaa ? Math.min(4, renderer.capabilities.maxSamples || 0) : 0);
      if (bs !== undefined && bs !== bloomScale) { bloomScale = bs; composer.setSize(w, h); }
      if (lens !== undefined) api.lensEnabled = !!lens;
    },
    lensEnabled: true,
    setPixelRatio(pr) { composer.setPixelRatio(pr); },
    resize(nw, nh) {
      w = Math.max(1, nw); h = Math.max(1, nh);
      composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h);
      U.uAspect.value = w / h; U.uRes.value.set(w * renderer.getPixelRatio(), h * renderer.getPixelRatio());
    },
    render(dt) { composer.render(dt); },
    dispose() {
      scenePass.dispose(); bloom.dispose(); grade.dispose(); fxaa.dispose(); composer.dispose();
    },
  };
  return api;
}

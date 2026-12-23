// Ramlila show: the particle engine (owner: show agent). Four pooled InstancedBufferGeometry systems, all motion evaluated analytically on the GPU
// (position = closed form of drag + gravity from the spawn state), so the CPU only writes a particle ONCE when it is born (a ring buffer, partial
// uploads). Particles may be born in the future (their start time is an attribute), which lets one call lay out a whole firework: rise, burst, crackle.
//   spark  additive velocity-stretched streaks (fireworks, embers, arrow trail)   flame  additive procedural flames (cylindrical billboards)
//   smoke  alpha puffs lit by the fire                                              flash  additive glow discs (bursts, muzzle flashes)
// Fog is off (they are light sources), nothing allocates per frame.
import * as THREE from "three";

const COMMON = /* glsl */`
uniform float uTime;
vec3 pAt( vec3 p0, vec3 v0, float dt, float k, float g ) {
  float e = exp( - k * dt ); vec3 gv = vec3( 0.0, - g, 0.0 );
  return p0 + gv * ( dt / k ) + ( v0 - gv / k ) * ( ( 1.0 - e ) / k );
}
float hsh( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
float nz( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( hsh( i ), hsh( i + vec2( 1.0, 0.0 ) ), f.x ), mix( hsh( i + vec2( 0.0, 1.0 ) ), hsh( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }
`;
const OFF = "gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); return;";

// ---------------------------------------------------------------- sparks: aA xyz+t0, aB vel+life, aC rgb+size, aD drag,grav,trail,seed, aE twinkle,fadePow
const SPARK_V = /* glsl */`${COMMON}
attribute vec4 aA, aB, aC, aD, aE; uniform float uGain, uPx;
varying vec2 vSeg; varying vec3 vCol; varying float vLen, vW;
void main() {
  float dt = uTime - aA.w, life = aB.w, u = dt / life;
  if ( dt < 0.0 || u >= 1.0 ) { ${OFF} }
  float k = max( aD.x, 0.05 );
  vec3 head = pAt( aA.xyz, aB.xyz, dt, k, aD.y );
  vec3 tail = pAt( aA.xyz, aB.xyz, dt - min( dt, aD.z ), k, aD.y );
  vec4 vh = viewMatrix * vec4( head, 1.0 ), vt = viewMatrix * vec4( tail, 1.0 );
  if ( vh.z > -0.3 ) { ${OFF} }
  float w = max( aC.w, - vh.z * uPx );
  vec2 d = vh.xy - vt.xy; float len = length( d ); vec2 dir = len > 1e-4 ? d / len : vec2( 0.0, 1.0 ), nrm = vec2( - dir.y, dir.x );
  float al = position.y; vec3 pv = mix( vt.xyz, vh.xyz, al );
  pv.xy += dir * ( al * 2.0 - 1.0 ) * w + nrm * position.x * w;
  gl_Position = projectionMatrix * vec4( pv, 1.0 );
  vSeg = vec2( mix( - w, len + w, al ), position.x * w ); vLen = len; vW = w;
  float fin = smoothstep( 0.0, 0.025, u ), fout = pow( 1.0 - u, aE.y );
  float tw = aE.x > 0.0 ? mix( 1.0, 0.12 + 0.88 * step( 0.5, fract( dt * aE.x + aD.w * 13.7 ) ), smoothstep( 0.35, 0.75, u ) ) : 1.0;
  vec3 c = mix( vec3( 1.0, 0.95, 0.82 ) * max( aC.r, max( aC.g, aC.b ) ), aC.rgb, smoothstep( 0.0, 0.16, u ) ) * mix( 1.0, 0.5, u );
  vCol = c * fin * fout * tw * uGain;
}`;
const SPARK_F = /* glsl */`
varying vec2 vSeg; varying vec3 vCol; varying float vLen, vW;
void main() {
  float dx = max( max( - vSeg.x, vSeg.x - vLen ), 0.0 ), d = length( vec2( dx, vSeg.y ) ), core = clamp( 1.0 - d / vW, 0.0, 1.0 );
  float tf = clamp( vSeg.x / max( vLen, 1e-3 ), 0.0, 1.0 );
  float a = core * core * ( 3.0 - 2.0 * core ) * ( 0.1 + 0.9 * pow( tf, 1.4 ) );
  vec3 c = vCol * a + vec3( 1.0, 0.95, 0.85 ) * pow( core, 6.0 ) * 0.35 * length( vCol ) * step( 0.0, vSeg.x - vLen + vW * 0.5 );
  if ( max( c.r, max( c.g, c.b ) ) < 0.004 ) discard;
  gl_FragColor = vec4( c, 1.0 );
}`;

// ---------------------------------------------------------------- flames: aA xyz+t0, aB vel+life, aC size,seed,heat,stretch, aD drag,buoy
const FLAME_V = /* glsl */`${COMMON}
attribute vec4 aA, aB, aC, aD; uniform float uGain;
varying vec2 vUv; varying float vU, vSeed, vHeat;
void main() {
  float dt = uTime - aA.w, u = dt / aB.w;
  if ( dt < 0.0 || u >= 1.0 ) { ${OFF} }
  vec3 pos = pAt( aA.xyz, aB.xyz, dt, max( aD.x, 0.05 ), - aD.y );
  float grow = smoothstep( 0.0, 0.22, u ) * ( 1.0 - 0.75 * smoothstep( 0.5, 1.0, u ) );
  float s = aC.x * ( 0.25 + 0.95 * grow );
  vec3 toC = cameraPosition - pos, cr = cross( vec3( 0.0, 1.0, 0.0 ), toC ); float crl = length( cr );
  vec3 right = crl > 1e-3 ? cr / crl : vec3( 1.0, 0.0, 0.0 );
  vec3 wp = pos + right * ( position.x * 0.5 * s ) + vec3( 0.0, 1.0, 0.0 ) * ( position.y * s * aC.w ) - normalize( toC ) * ( s * 0.15 );
  gl_Position = projectionMatrix * viewMatrix * vec4( wp, 1.0 );
  vUv = position.xy; vU = u; vSeed = aC.y; vHeat = aC.z;
}`;
const FLAME_F = /* glsl */`${COMMON}
uniform float uGain; varying vec2 vUv; varying float vU, vSeed, vHeat;
void main() {
  float y = vUv.y, t = uTime * ( 1.5 + vSeed * 0.9 );
  float n1 = nz( vec2( vUv.x * 2.2 + vSeed * 17.0, y * 2.0 - t * 1.7 ) );
  float n2 = nz( vec2( vUv.x * 4.7 - vSeed * 5.0, y * 4.4 - t * 3.3 ) );
  float wob = ( ( n1 - 0.5 ) * 0.9 + ( n2 - 0.5 ) * 0.35 ) * ( 0.15 + y );
  float hw = ( 1.0 - pow( y, 1.2 ) ) * ( 0.64 - 0.24 * y );
  float dx = abs( vUv.x - wob ) / max( hw, 0.02 );
  float erode = ( n2 - 0.5 ) * 0.6 + ( n1 - 0.5 ) * 0.3;
  float body = ( 1.0 - smoothstep( 0.3, 0.95, dx + erode * ( 0.4 + y ) ) ) * ( 1.0 - smoothstep( 0.55, 1.0, y + erode * 0.4 ) );
  float heat = body * ( 1.0 - 0.72 * y ) * ( 0.7 + 0.5 * n1 ) * vHeat * 0.78;
  vec3 c = mix( vec3( 0.5, 0.03, 0.0 ), vec3( 1.0, 0.27, 0.03 ), smoothstep( 0.04, 0.4, heat ) );
  c = mix( c, vec3( 1.0, 0.6, 0.1 ), smoothstep( 0.34, 0.74, heat ) );
  c = mix( c, vec3( 1.0, 0.9, 0.55 ), smoothstep( 0.74, 1.05, heat ) );
  float a = clamp( heat * 1.8, 0.0, 1.0 ) * smoothstep( 0.0, 0.12, vU ) * ( 1.0 - smoothstep( 0.6, 1.0, vU ) );
  if ( a < 0.01 ) discard;
  gl_FragColor = vec4( c * a * uGain, 1.0 );
}`;

// ---------------------------------------------------------------- smoke: aA xyz+t0, aB vel+life, aC size,seed,alpha,lit, aD drag,buoy
const SMOKE_V = /* glsl */`${COMMON}
attribute vec4 aA, aB, aC, aD; varying vec2 vUv; varying float vU, vSeed, vA, vLit;
void main() {
  float dt = uTime - aA.w, u = dt / aB.w;
  if ( dt < 0.0 || u >= 1.0 ) { ${OFF} }
  vec3 pos = pAt( aA.xyz, aB.xyz, dt, max( aD.x, 0.05 ), - aD.y );
  vec4 vp = viewMatrix * vec4( pos, 1.0 );
  if ( vp.z > -0.3 ) { ${OFF} }
  vp.xy += position.xy * aC.x * ( 0.35 + 1.5 * sqrt( u ) );
  gl_Position = projectionMatrix * vp;
  vUv = position.xy; vU = u; vSeed = aC.y; vA = aC.z; vLit = aC.w;
}`;
const SMOKE_F = /* glsl */`${COMMON}
uniform float uGain, uDay; varying vec2 vUv; varying float vU, vSeed, vA, vLit;
void main() {
  float r = length( vUv ); if ( r > 1.0 ) discard;
  float n = nz( vUv * 2.2 + vSeed * 31.0 + uTime * 0.12 ) * 0.6 + nz( vUv * 5.0 - vSeed * 7.0 ) * 0.4;
  float a = smoothstep( 1.0, 0.25, r + ( n - 0.5 ) * 0.7 ) * vA * smoothstep( 0.0, 0.1, vU ) * ( 1.0 - smoothstep( 0.55, 1.0, vU ) );
  vec3 dark = mix( vec3( 0.07, 0.06, 0.07 ), vec3( 0.42, 0.4, 0.42 ), uDay );
  vec3 col = mix( dark, vec3( 0.95, 0.38, 0.1 ) * 0.7, vLit * ( 1.0 - vU ) * ( 0.5 + 0.5 * n ) * uGain );
  gl_FragColor = vec4( col, a );
}`;

// ---------------------------------------------------------------- flashes: aA xyz+t0, aB life,peak,decay,0, aC rgb+size
const FLASH_V = /* glsl */`${COMMON}
attribute vec4 aA, aB, aC; uniform float uGain; varying vec2 vUv; varying vec3 vCol;
void main() {
  float dt = uTime - aA.w, u = dt / aB.x;
  if ( dt < 0.0 || u >= 1.0 ) { ${OFF} }
  vec4 vp = viewMatrix * vec4( aA.xyz, 1.0 );
  if ( vp.z > -0.3 ) { ${OFF} }
  float s = aC.w * ( 0.55 + 0.6 * sqrt( u ) );
  vp.xy += position.xy * s; gl_Position = projectionMatrix * vp;
  vUv = position.xy; vCol = aC.rgb * aB.y * pow( 1.0 - u, aB.z ) * smoothstep( 0.0, 0.04, u ) * uGain;
}`;
const FLASH_F = /* glsl */`
varying vec2 vUv; varying vec3 vCol;
void main() {
  float r = length( vUv ); if ( r > 1.0 ) discard;
  float g = exp( - r * r * 7.0 ) + 0.28 * exp( - r * 2.6 ) * ( 1.0 - r );
  gl_FragColor = vec4( vCol * g, 1.0 );
}`;

function quad(yFrom) { const q = new THREE.InstancedBufferGeometry(); q.setAttribute("position", new THREE.Float32BufferAttribute([-1, yFrom, 0, 1, yFrom, 0, 1, 1, 0, -1, 1, 0], 3)); q.setIndex([0, 1, 2, 0, 2, 3]); return q; }

// one ring-buffer pool: attrs = number of vec4 attributes
class Pool {
  constructor(scene, name, cap, nAttr, vert, frag, uniforms, o) {
    this.cap = cap; this.n = nAttr; this.cursor = 0; this.now = 0; this.maxEnd = 0; this.dirtyLo = 1e9; this.dirtyHi = -1;
    this.geo = quad(o.yFrom); this.A = [];
    const names = ["aA", "aB", "aC", "aD", "aE"];
    for (let i = 0; i < nAttr; i++) { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage); this.A.push(a); this.geo.setAttribute(names[i], a); }
    for (let i = 0; i < cap; i++) this.A[0].array[i * 4 + 3] = 1e9;           // t0 in the far future: invisible
    this.geo.instanceCount = cap; this.end = new Float32Array(cap);
    this.mat = new THREE.ShaderMaterial({ uniforms, vertexShader: vert, fragmentShader: frag, transparent: true, blending: o.blending, depthWrite: false, depthTest: true, fog: false, toneMapped: false, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(this.geo, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = o.order; this.mesh.name = "show-" + name; this.mesh.visible = false; scene.add(this.mesh);
    this.scene = scene;
  }
  // claim a slot (a dead one: its end time passed); -1 when the pool is full (the particle is simply dropped)
  slot(t0, life) {
    for (let k = 0; k < 64; k++) {
      const i = this.cursor; this.cursor = (i + 1) % this.cap;
      if (this.end[i] <= this.now) { this.end[i] = t0 + life; if (t0 + life > this.maxEnd) this.maxEnd = t0 + life; if (i < this.dirtyLo) this.dirtyLo = i; if (i > this.dirtyHi) this.dirtyHi = i; return i; }
    }
    return -1;
  }
  flush() {
    if (this.dirtyHi < 0) return;
    const lo = this.dirtyLo, n = this.dirtyHi - lo + 1;
    for (const a of this.A) { a.clearUpdateRanges(); if (n < this.cap * 0.6) a.addUpdateRange(lo * 4, n * 4); a.needsUpdate = true; }
    this.dirtyLo = 1e9; this.dirtyHi = -1;
  }
  sleep() { this.mesh.visible = this.now < this.maxEnd + 0.1 || this.dirtyHi >= 0; }
  dispose() { this.scene.remove(this.mesh); this.geo.dispose(); this.mat.dispose(); }
}

export function createParts(ctx, level = "high") {
  const T = { high: 1, medium: 0.68, low: 0.42 }[level] || 1;
  const U = { uTime: { value: 0 }, uGain: { value: 1 }, uPx: { value: 0.0046 }, uDay: { value: 0 } };
  const sc = ctx.scene;
  const spark = new Pool(sc, "sparks", Math.round(6000 * T), 5, SPARK_V, SPARK_F, U, { yFrom: 0, blending: THREE.AdditiveBlending, order: 13 });
  const flame = new Pool(sc, "flames", Math.round(460 * T), 4, FLAME_V, FLAME_F, U, { yFrom: 0, blending: THREE.AdditiveBlending, order: 12 });
  const smoke = new Pool(sc, "smoke", Math.round(280 * T), 4, SMOKE_V, SMOKE_F, U, { yFrom: -1, blending: THREE.NormalBlending, order: 9 });
  const flash = new Pool(sc, "flashes", Math.round(220 * T), 3, FLASH_V, FLASH_F, U, { yFrom: -1, blending: THREE.AdditiveBlending, order: 11 });
  const pools = [spark, flame, smoke, flash];
  const LF = { high: 1, medium: 0.7, low: 0.45 }, made = LF[level] || 1;
  const col = new THREE.Color();
  const api = {
    U, pools, time: 0, scale: T,
    // emission scale: the creation-time pool size, further reduced if adaptive quality has dropped a tier since (never boosted)
    get amount() { const now = LF[(ctx.quality && ctx.quality.level) || level] || made; return T * Math.min(1, now / made) * (ctx.calm ? 0.6 : 1); },
    // streak: pos, t0 (absolute show time), vel, life, colour (rgb, HDR ok), size (m), drag, gravity (m/s2 down, negative = up), trail (s), seed, twinkle (Hz, 0 = none), fadePow
    spark(x, y, z, t0, vx, vy, vz, life, r, g, b, size, drag, grav, trail, seed, tw = 0, fadePow = 1.2) {
      const i = spark.slot(t0, life); if (i < 0) return;
      const [A, B, C, D, E] = spark.A, o = i * 4;
      A.array[o] = x; A.array[o + 1] = y; A.array[o + 2] = z; A.array[o + 3] = t0; B.array[o] = vx; B.array[o + 1] = vy; B.array[o + 2] = vz; B.array[o + 3] = life;
      C.array[o] = r; C.array[o + 1] = g; C.array[o + 2] = b; C.array[o + 3] = size; D.array[o] = drag; D.array[o + 1] = grav; D.array[o + 2] = trail; D.array[o + 3] = seed; E.array[o] = tw; E.array[o + 1] = fadePow;
    },
    // flame sprite: size (m), heat 0..1.4, stretch (height / width ratio), drag, buoy (upward acceleration)
    flame(x, y, z, t0, vx, vy, vz, life, size, seed, heat, stretch, drag = 0.9, buoy = 4) {
      const i = flame.slot(t0, life); if (i < 0) return;
      const [A, B, C, D] = flame.A, o = i * 4;
      A.array[o] = x; A.array[o + 1] = y; A.array[o + 2] = z; A.array[o + 3] = t0; B.array[o] = vx; B.array[o + 1] = vy; B.array[o + 2] = vz; B.array[o + 3] = life;
      C.array[o] = size; C.array[o + 1] = seed; C.array[o + 2] = heat; C.array[o + 3] = stretch; D.array[o] = drag; D.array[o + 1] = buoy;
    },
    smoke(x, y, z, t0, vx, vy, vz, life, size, seed, alpha, lit, drag = 0.5, buoy = 1.2) {
      const i = smoke.slot(t0, life); if (i < 0) return;
      const [A, B, C, D] = smoke.A, o = i * 4;
      A.array[o] = x; A.array[o + 1] = y; A.array[o + 2] = z; A.array[o + 3] = t0; B.array[o] = vx; B.array[o + 1] = vy; B.array[o + 2] = vz; B.array[o + 3] = life;
      C.array[o] = size; C.array[o + 1] = seed; C.array[o + 2] = alpha; C.array[o + 3] = lit; D.array[o] = drag; D.array[o + 1] = buoy;
    },
    flash(x, y, z, t0, life, r, g, b, size, peak = 1, decay = 2) {
      const i = flash.slot(t0, life); if (i < 0) return;
      const [A, B, C] = flash.A, o = i * 4;
      A.array[o] = x; A.array[o + 1] = y; A.array[o + 2] = z; A.array[o + 3] = t0; B.array[o] = life; B.array[o + 1] = peak; B.array[o + 2] = decay; B.array[o + 3] = 0;
      C.array[o] = r; C.array[o + 1] = g; C.array[o + 2] = b; C.array[o + 3] = size;
    },
    hex(h, k = 1, out = [0, 0, 0]) { col.set(h); out[0] = col.r * k; out[1] = col.g * k; out[2] = col.b * k; return out; },    // linear rgb from sRGB hex
    // frame: advance the clock, upload what was born this frame, hide pools with nothing alive
    update(dt) {
      api.time += dt; U.uTime.value = api.time;
      for (const p of pools) { p.now = api.time; p.flush(); p.sleep(); }
    },
    // full re-upload (after many CPU steps without a render in between, e.g. a debug seek)
    flushAll() { for (const p of pools) { for (const a of p.A) { a.clearUpdateRanges(); a.needsUpdate = true; } p.dirtyLo = 1e9; p.dirtyHi = -1; p.sleep(); } },
    setNow(t) { api.time = t; U.uTime.value = t; for (const p of pools) p.now = t; },
    clear() { for (const p of pools) { p.end.fill(0); p.A[0].array.fill(0); for (let i = 0; i < p.cap; i++) p.A[0].array[i * 4 + 3] = 1e9; p.A[0].needsUpdate = true; p.maxEnd = 0; p.mesh.visible = false; } },
    live() { let n = 0; for (const p of pools) for (let i = 0; i < p.cap; i++) if (p.end[i] > api.time) n++; return n; },
    capacity: spark.cap + flame.cap + smoke.cap + flash.cap,
    dispose() { for (const p of pools) p.dispose(); },
  };
  return api;
}

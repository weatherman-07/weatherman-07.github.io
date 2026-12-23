// Stage sounds, synthesised with WebAudio like the rest of the game. The game's own audio module keeps its context private, so this one owns a
// small context of its own, behaving as a good neighbour:
//   * silent while the game is muted (ctx.audio.muted) and never created until a sound is actually wanted (and the player has already
//     interacted with the page, so no autoplay warning);
//   * positional: every sound comes from a stage; the gain falls with the distance to the camera (full inside ~10 m, gone by ~62 m)
//     and is panned left / right of the camera; the two stages never shout over each other (each sound name is rate limited, and so is the
//     total number of voices per second);
//   * one optional file: if you put your own clip at static/media/angena-gatram.mp3 it plays when the transformation happens
//     (only near the stage, and only tried once; without the file only the conch and chord sound).
//   createSound(ctx) -> { play(source, name, ...args), clip(source), update(dt), silence(), dispose() }
//   source: { x, y, z } world position of the stage (or null: heard at full volume)
import * as THREE from "three";

const FAR = 62, NEAR = 10;
// shortest gap (s) between two sounds of the same name; anything not listed uses DEFAULT_GAP
const GAP = { tick: 0.07, punch: 0.1, bonk: 0.14, whoosh: 0.12, plop: 0.1, rattle: 0.3, roar: 0.9, gasp: 0.8, rumble: 3, boom: 0.4, gong: 1.2, bell: 0.5, bells: 3, conch: 2.5, divine: 6, fanfare: 2.5, flute: 3, horn: 1.5, kaching: 0.15, zap: 0.4, boing: 0.15, slap: 0.2, moo: 0.5, trumpet: 1.2, clang: 0.2, drum: 0.07 };
const DEFAULT_GAP = 0.08, MAX_PER_SECOND = 34;
const q = new THREE.Vector3();

export function createSound(ctx) {
  const AC = window.AudioContext || window.webkitAudioContext;
  let ac = null, out = null, comp = null, noise = null, clipEl = null, clipDead = false, disposed = false, wasMuted = false;
  let gk = 1, pn = 0;                                            // distance gain and pan of the sound being started
  const last = new Map(), recent = [];
  let played = 0, skipped = 0;
  const muted = () => !!(ctx.audio && ctx.audio.muted);
  const activated = () => { const a = navigator.userActivation; return !a || a.hasBeenActive; };

  function ready() {
    if (!AC || disposed || muted()) return false;
    if (!ac) {
      if (!activated()) return false;
      try { ac = new AC({ latencyHint: "interactive" }); } catch (e) { try { ac = new AC(); } catch (e2) { ac = null; return false; } }
      out = ac.createGain(); out.gain.value = 0.55;
      comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.knee.value = 14; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.2;
      out.connect(comp); comp.connect(ac.destination);
      noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
      const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ac.state !== "running") ac.resume().catch(() => {});
    return true;
  }
  // one voice: envelope -> (pan) -> master
  const env = (gain, at, attack, dur) => {
    const g = ac.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain * gk), at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    if (ac.createStereoPanner && Math.abs(pn) > 0.02) { const p = ac.createStereoPanner(); p.pan.value = pn; g.connect(p); p.connect(out); } else g.connect(out);
    return g;
  };
  function tone(f, dur, { type = "sine", gain = 0.2, to = f, delay = 0, attack = 0.008, vibrato = 0 } = {}) {
    const at = ac.currentTime + delay, o = ac.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f, at); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + dur);
    if (vibrato) { const l = ac.createOscillator(), d = ac.createGain(); l.frequency.value = 5.5; d.gain.value = vibrato; l.connect(d); d.connect(o.frequency); l.start(at); l.stop(at + dur); }
    o.connect(env(gain, at, attack, dur)); o.start(at); o.stop(at + dur + 0.05);
  }
  function hiss(dur, { type = "lowpass", f = 800, to = f, gain = 0.2, delay = 0, q = 0.8, attack = 0.01 } = {}) {
    const at = ac.currentTime + delay, s = ac.createBufferSource(), flt = ac.createBiquadFilter(); s.buffer = noise; s.loop = true;
    flt.type = type; flt.Q.value = q; flt.frequency.setValueAtTime(f, at); flt.frequency.exponentialRampToValueAtTime(Math.max(30, to), at + dur);
    s.connect(flt); flt.connect(env(gain, at, attack, dur)); s.start(at, Math.random()); s.stop(at + dur + 0.05);
  }
  const bell = () => { for (let k = 0; k < 3; k++) for (const [f, g] of [[880, 0.16], [2210, 0.08], [3170, 0.04]]) tone(f, 0.9, { gain: g, delay: k * 0.17 }); };
  const S = {
    bell,
    gong: () => { for (const [f, g] of [[98, 0.3], [147, 0.14], [233, 0.09], [311, 0.05]]) tone(f, 4, { gain: g, to: f * 0.985, attack: 0.02, vibrato: 1.5 }); hiss(0.5, { f: 1200, to: 300, gain: 0.15 }); },
    horn: () => { [220, 220, 330].forEach((f, i) => { tone(f, i === 2 ? 1.2 : 0.3, { type: "sawtooth", gain: 0.12, delay: i * 0.34, attack: 0.05 }); tone(f * 1.5, i === 2 ? 1.2 : 0.3, { type: "square", gain: 0.03, delay: i * 0.34, attack: 0.05 }); }); },
    slap: () => { hiss(0.09, { type: "highpass", f: 1400, gain: 0.8, attack: 0.002 }); hiss(0.25, { f: 700, to: 90, gain: 0.6, delay: 0.015 }); tone(220, 0.25, { to: 50, gain: 0.45 }); },
    punch: () => { hiss(0.14, { f: 900, to: 120, gain: 0.5 }); tone(170, 0.18, { to: 45, gain: 0.45 }); },
    bonk: () => { tone(420, 0.35, { type: "triangle", to: 80, gain: 0.5 }); tone(1300, 0.5, { gain: 0.08, to: 1250 }); },
    boing: () => tone(160, 0.45, { type: "triangle", to: 620, gain: 0.2, vibrato: 40 }),
    whoosh: () => hiss(0.4, { type: "bandpass", f: 300, to: 2600, gain: 0.22, q: 1.6 }),
    zap: () => { tone(1900, 0.6, { type: "sawtooth", to: 260, gain: 0.12 }); tone(2400, 0.6, { type: "square", to: 500, gain: 0.05 }); },
    boom: () => { hiss(1.1, { f: 1600, to: 60, gain: 0.7 }); tone(95, 0.9, { to: 28, gain: 0.6 }); },
    kaching: () => { [1319, 1760, 2637].forEach((f, i) => tone(f, 0.45, { type: "square", gain: 0.06, delay: i * 0.06 })); },
    plop: () => tone(520, 0.16, { to: 150, gain: 0.3 }),
    rattle: () => { for (let k = 0; k < 7; k++) hiss(0.05, { type: "bandpass", f: 500 + k * 90, gain: 0.2, delay: k * 0.07 }); },
    tick: () => tone(620, 0.16, { type: "square", gain: 0.12, to: 480 }),
    roar: (k = 1) => { hiss(1.6, { type: "bandpass", f: 700, to: 1100, gain: 0.16 * k, q: 0.6, attack: 0.25 }); hiss(1.3, { type: "bandpass", f: 1500, to: 900, gain: 0.07 * k, q: 1.2, attack: 0.3 }); },
    gasp: () => hiss(0.7, { type: "bandpass", f: 500, to: 1800, gain: 0.14, q: 2, attack: 0.35 }),
    rumble: () => { hiss(3.4, { f: 140, to: 320, gain: 0.55, attack: 1.2 }); tone(44, 3.4, { type: "sawtooth", to: 70, gain: 0.14, attack: 1 }); },
    conch: () => { for (const [f, g] of [[233, 0.2], [466, 0.08], [699, 0.035]]) tone(f * 0.86, 3.2, { type: "sawtooth", to: f, gain: g, attack: 0.5, vibrato: 3 }); },
    divine: () => { [261.6, 329.6, 392, 523.3, 784].forEach((f, i) => tone(f, 5.5, { gain: 0.09, delay: i * 0.12, attack: 0.8, vibrato: 2 })); for (let k = 0; k < 14; k++) tone(1568 + (k % 5) * 262, 0.5, { gain: 0.035, delay: k * 0.22 }); },
    fanfare: () => { [392, 523, 659, 784, 659, 784].forEach((f, i) => tone(f, 0.3, { type: "sawtooth", gain: 0.09, delay: i * 0.16 })); },
    flute() { [587, 659, 784, 880, 784, 659, 784, 988, 880, 784].forEach((f, i) => { tone(f, 0.38, { type: "triangle", gain: 0.16, delay: i * 0.24, attack: 0.06, vibrato: 7 }); tone(f * 2, 0.3, { gain: 0.025, delay: i * 0.24, attack: 0.06 }); }); },
    trumpet: () => { tone(330, 0.9, { type: "sawtooth", to: 620, gain: 0.14, attack: 0.08, vibrato: 28 }); tone(336, 0.9, { type: "square", to: 640, gain: 0.05, attack: 0.08, vibrato: 30 }); hiss(0.8, { type: "bandpass", f: 900, to: 1700, gain: 0.08, q: 2 }); },
    moo: () => { tone(150, 0.9, { type: "sawtooth", to: 105, gain: 0.14, attack: 0.1, vibrato: 6 }); tone(225, 0.8, { to: 160, gain: 0.06, attack: 0.1 }); },
    clang: () => { for (const [f, g] of [[1180, 0.14], [1870, 0.08], [2930, 0.05]]) tone(f, 0.5, { type: "triangle", gain: g, to: f * 0.99 }); hiss(0.05, { type: "highpass", f: 3000, gain: 0.3, attack: 0.002 }); },
    bells: () => { for (let k = 0; k < 16; k++) tone(1319 + [0, 196, 330, 523][k % 4], 0.7, { gain: 0.04, delay: k * 0.13 }); },
    drum: () => { tone(130, 0.22, { to: 62, gain: 0.5 }); hiss(0.08, { f: 700, to: 200, gain: 0.25 }); },
  };

  function play(source, name, ...args) {
    const fn = S[name]; if (!fn || !ready()) return;
    // distance and pan
    gk = 1; pn = 0;
    const cam = ctx.camera;
    if (source && cam) {
      const dx = source.x - cam.position.x, dy = (source.y || 0) - cam.position.y, dz = source.z - cam.position.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d > FAR) return;
      gk = d <= NEAR ? 1 : Math.pow(1 - (d - NEAR) / (FAR - NEAR), 2.2);
      if (gk < 0.015) return;
      cam.updateMatrixWorld(); q.set(source.x, source.y || cam.position.y, source.z).applyMatrix4(cam.matrixWorldInverse);
      pn = Math.max(-0.75, Math.min(0.75, (q.x / (Math.abs(q.z) + 6)) * 1.4));
    }
    // rate limits: per name, and overall
    const now = performance.now() / 1000, gap = GAP[name] === undefined ? DEFAULT_GAP : GAP[name];
    if (now - (last.get(name) || -9) < gap) return;
    while (recent.length && now - recent[0] > 1) recent.shift();
    if (recent.length >= MAX_PER_SECOND) return;
    last.set(name, now); recent.push(now);
    try { fn(...args); played++; } catch (e) { skipped++; /* a sound that fails must never break the show */ }
  }

  return {
    play,
    stats() { return { state: ac ? ac.state : "none", played, skipped, muted: muted() }; },
    clip(source) {                                                 // the user's own audio file, if there is one
      if (clipDead || muted()) return;
      const cam = ctx.camera, d = source && cam ? Math.hypot(source.x - cam.position.x, (source.z || 0) - cam.position.z) : 0;
      if (d > 40) return;
      try {
        if (!clipEl) { clipEl = new Audio((document.body.dataset.base || "") + "/assets/media/angena-gatram.mp3"); clipEl.addEventListener("error", () => { clipDead = true; }); }
        clipEl.volume = Math.max(0, Math.min(1, d <= NEAR ? 1 : 1 - (d - NEAR) / 30)); clipEl.currentTime = 0;
        const p = clipEl.play(); if (p && p.catch) p.catch(() => { clipDead = true; });
      } catch (e) { clipDead = true; }
    },
    // call every frame: follows the game's mute switch
    update() {
      const m = muted();
      if (m !== wasMuted) {
        wasMuted = m;
        if (ac && out) { const now = ac.currentTime; out.gain.cancelScheduledValues(now); out.gain.setTargetAtTime(m ? 0 : 0.55, now, 0.04); if (m && clipEl) clipEl.pause(); }
      }
    },
    silence() { if (clipEl) clipEl.pause(); if (ac && out) { const now = ac.currentTime; out.gain.cancelScheduledValues(now); out.gain.setTargetAtTime(0, now, 0.03); out.gain.setTargetAtTime(muted() ? 0 : 0.55, now + 0.25, 0.1); } },
    dispose() { disposed = true; if (clipEl) { clipEl.pause(); clipEl = null; } if (ac) { try { ac.close(); } catch (e) { /* ok */ } } ac = null; },
  };
}

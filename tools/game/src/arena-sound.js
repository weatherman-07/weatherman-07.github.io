// Arena sounds, synthesised with WebAudio like the rest of the game. One optional file: if you put your own clip at
// static/media/angena-gatram.mp3 it plays when the transformation happens; without it only the conch and chord sound.

export function createSound(ctx) {
  const AC = window.AudioContext || window.webkitAudioContext;
  let ac = null, out = null, noise = null, clip = null;
  const muted = () => !!(ctx.audio && ctx.audio.muted);
  const ready = () => {
    if (!AC || muted()) return false;
    if (!ac) {
      ac = new AC(); out = ac.createGain(); out.gain.value = 0.55; out.connect(ac.destination);
      noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
      const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ac.state !== "running") ac.resume().catch(() => {});
    return true;
  };
  const env = (gain, at, attack, dur) => { const g = ac.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(gain, at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + dur); g.connect(out); return g; };
  function tone(f, dur, { type = "sine", gain = 0.2, to = f, delay = 0, attack = 0.008, vibrato = 0 } = {}) {
    if (!ready()) return;
    const at = ac.currentTime + delay, o = ac.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f, at); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + dur);
    if (vibrato) { const l = ac.createOscillator(), d = ac.createGain(); l.frequency.value = 5.5; d.gain.value = vibrato; l.connect(d); d.connect(o.frequency); l.start(at); l.stop(at + dur); }
    o.connect(env(gain, at, attack, dur)); o.start(at); o.stop(at + dur + 0.05);
  }
  function hiss(dur, { type = "lowpass", f = 800, to = f, gain = 0.2, delay = 0, q = 0.8, attack = 0.01 } = {}) {
    if (!ready()) return;
    const at = ac.currentTime + delay, s = ac.createBufferSource(), flt = ac.createBiquadFilter(); s.buffer = noise; s.loop = true;
    flt.type = type; flt.Q.value = q; flt.frequency.setValueAtTime(f, at); flt.frequency.exponentialRampToValueAtTime(Math.max(30, to), at + dur);
    s.connect(flt); flt.connect(env(gain, at, attack, dur)); s.start(at, Math.random()); s.stop(at + dur + 0.05);
  }
  const bell = () => { for (let k = 0; k < 3; k++) for (const [f, g] of [[880, 0.16], [2210, 0.08], [3170, 0.04]]) tone(f, 0.9, { gain: g, delay: k * 0.17 }); };
  return {
    ready, bell,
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
    clip() {                                                       // the user's own audio file, if there is one
      if (muted()) return;
      clip = clip || new Audio((document.body.dataset.base || "") + "/assets/media/angena-gatram.mp3");
      clip.currentTime = 0; clip.play().catch(() => {});
    },
    stop() { if (clip) clip.pause(); if (ac && ac.state === "running") ac.suspend().catch(() => {}); },
    dispose() { if (clip) clip.pause(); if (ac) ac.close().catch(() => {}); ac = null; },
  };
}

// Conversation box (owner: agent "dialogue"). See CONTRACT.md round 7: start(script) / say() / cancel().
// Letterbox bars, speaker name plate, a canvas portrait per voice type, typewriter text, numbered choices.
// Driven by input:advance / input:choice / input:nav / input:back (emitted by input.js while `active`) plus click / tap.
import { h, rng } from "./ui-kit.js";

const CPS = 46;                                   // typewriter characters per second
const GUARD = 220;                                // ms after new text / choices during which a press cannot skip past them
const VOICES = ["man", "woman", "child", "elder", "mystic", "villain"];
const TINT = {                                    // plate accent, portrait background (centre, rim)
  man: ["#ffd60a", "#6a4a14", "#1a1208"], woman: ["#ff8a1f", "#6e2a22", "#1c0a0c"], child: ["#7bd88f", "#2f5a48", "#0b1714"],
  elder: ["#efe9d6", "#5b4a2c", "#15110a"], mystic: ["#8fa6d6", "#2c3566", "#090b1a"], villain: ["#e0402c", "#4a100c", "#080303"],
  you: ["#ffd60a", "#2b3c55", "#090e16"], relic: ["#ffd60a", "#3f3a2a", "#0e0d09"],
};
const SKIN = ["#c68a5b", "#b5794c", "#d39a6a", "#a66b42", "#be8255"];
const CLOTH = {
  man: ["#c9851c", "#4d6a86", "#7c8a4a", "#9a3f2a"], woman: ["#a3243b", "#176b66", "#6c2f7c", "#c05a14"], child: ["#e2b10c", "#2f7f9e", "#c2502e", "#5f8f3a"],
  elder: ["#ded6bd", "#cdbf9c", "#b9ae94"], mystic: ["#d9701a", "#b9541a", "#c98a14"], villain: ["#1c1a22", "#24161a", "#16201f"],
};

// ---------------------------------------------------------------- portraits (180 x 200 drawing units, rendered at 2x)
function paint(kind, seed, open) {
  const c = document.createElement("canvas"); c.width = 360; c.height = 400;
  const g = c.getContext("2d"); if (!g) return c;
  g.scale(2, 2); g.lineCap = "round"; g.lineJoin = "round";
  const R = rng(seed), pick = (a) => a[Math.floor(R() * a.length)];
  const TAU = Math.PI * 2, [accent, mid, rim] = TINT[kind];
  const ell = (x, y, rx, ry, col, rot = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); g.fillStyle = col; g.fill(); };
  const shape = (col, fn) => { g.beginPath(); fn(); g.closePath(); g.fillStyle = col; g.fill(); };
  const line = (col, w, fn) => { g.beginPath(); fn(); g.strokeStyle = col; g.lineWidth = w; g.stroke(); };
  const arch = () => { g.beginPath(); g.moveTo(8, 195); g.lineTo(8, 84); g.bezierCurveTo(8, 44, 56, 34, 90, 6); g.bezierCurveTo(124, 34, 172, 44, 172, 84); g.lineTo(172, 195); g.closePath(); };

  g.save(); arch(); g.clip();
  const bg = g.createRadialGradient(90, 84, 8, 90, 100, 132); bg.addColorStop(0, mid); bg.addColorStop(1, rim);
  g.fillStyle = bg; g.fillRect(0, 0, 180, 200);
  if (kind === "mystic" || kind === "elder") {                                   // halo
    for (const [r, a] of [[66, 0.16], [54, 0.22]]) { g.globalAlpha = a; line(accent, 3, () => g.arc(90, 90, r, 0, TAU)); }
    g.globalAlpha = 0.14; for (let i = 0; i < 20; i++) { const a = i / 20 * TAU; line(accent, 2, () => { g.moveTo(90 + Math.cos(a) * 70, 90 + Math.sin(a) * 70); g.lineTo(90 + Math.cos(a) * 84, 90 + Math.sin(a) * 84); }); }
    g.globalAlpha = 1;
  }
  g.globalAlpha = 0.16; for (let i = 0; i < 34; i++) { const x = R() * 190, y = R() * 190; line("#cfdcff", 0.8, () => { g.moveTo(x, y); g.lineTo(x - 3, y + 11); }); } g.globalAlpha = 1;   // rain

  if (kind === "relic") {                                                        // an inscribed stone with a diya
    shape("#77705f", () => { g.moveTo(44, 170); g.lineTo(44, 74); g.bezierCurveTo(44, 26, 136, 26, 136, 74); g.lineTo(136, 170); });
    shape("#8b846f", () => { g.moveTo(52, 164); g.lineTo(52, 76); g.bezierCurveTo(52, 38, 128, 38, 128, 76); g.lineTo(128, 164); });
    for (let row = 0; row < 6; row++) for (let x = 62; x < 116;) {
      const w = 5 + R() * 9, y = 72 + row * 14;
      line("#3d392e", 2.4, () => { g.moveTo(x, y); g.quadraticCurveTo(x + w / 2, y - 6 + R() * 9, x + w, y + R() * 3); if (R() > 0.5) { g.moveTo(x + w / 2, y - 2); g.lineTo(x + w / 2, y + 6); } });
      x += w + 4;
    }
    line("#2c3a24", 7, () => { g.moveTo(44, 168); g.quadraticCurveTo(52, 140, 47, 118); });
    shape("#9a4a1c", () => { g.moveTo(68, 174); g.quadraticCurveTo(90, 196, 112, 174); });
    ell(90, 162 - (open ? 2 : 0), 6, open ? 13 : 11, "#ff8a1f"); ell(90, 165, 3, 6, "#ffe9a0");
  } else {
    const skin = kind === "villain" ? "#7d5a48" : pick(SKIN), cloth = kind === "you" ? "#5d84a6" : pick(CLOTH[kind] || CLOTH.man);
    const child = kind === "child", dy = child ? 14 : 0;
    // hair behind the head
    if (kind === "woman") { ell(90, 98, 50, 54, "#140d0d"); ell(132, 108, 17, 20, "#140d0d"); for (let i = 0; i < 9; i++) { const a = -1.1 + i * 0.3; ell(133 + Math.cos(a) * 16, 108 + Math.sin(a) * 19, 3.4, 3.4, "#f6f0da"); } }
    if (kind === "mystic") { ell(90, 100, 54, 60, "#3a3430"); ell(90, 40, 22, 19, "#453e38"); line("#8a4b22", 6, () => { g.moveTo(70, 50); g.quadraticCurveTo(90, 60, 110, 50); }); }
    if (kind === "villain") { shape("#0d0b10", () => { g.moveTo(28, 160); g.bezierCurveTo(24, 60, 60, 24, 90, 18); g.bezierCurveTo(120, 24, 156, 60, 152, 160); }); line("#7a160e", 4, () => { g.moveTo(42, 148); g.bezierCurveTo(36, 40, 144, 40, 138, 148); }); }
    // shoulders + neck
    const sy = child ? 154 : 142;
    shape(cloth, () => { g.moveTo(child ? 36 : 16, 200); g.bezierCurveTo(child ? 40 : 20, sy + 18, 50, sy, 74, sy - 2); g.lineTo(106, sy - 2); g.bezierCurveTo(130, sy, child ? 140 : 160, sy + 18, child ? 144 : 164, 200); });
    shape(skin, () => { g.moveTo(77, 122 + dy); g.lineTo(103, 122 + dy); g.lineTo(104, sy - 1); g.quadraticCurveTo(90, sy + 12, 76, sy - 1); });
    g.globalAlpha = 0.25; ell(90, 137 + dy, 14, 5, "#000"); g.globalAlpha = 1;
    if (kind === "man") { line("#efe9d6", 13, () => { g.moveTo(60, 148); g.quadraticCurveTo(48, 172, 50, 200); }); for (let y = 158; y < 198; y += 11) line("#c2271a", 2.5, () => { g.moveTo(43, y); g.lineTo(58, y + 2); }); line("#00000055", 2, () => { g.moveTo(90, 154); g.lineTo(90, 196); }); }
    if (child) for (let y = 172; y < 200; y += 12) line("#efe9d6", 3.5, () => { g.moveTo(46, y); g.lineTo(134, y); });
    if (kind === "you") {                                                        // check shirt, open collar, placket and bag strap
      for (const x of [34, 56, 124, 146]) line("#2c4766", 3, () => { g.moveTo(x, 164); g.lineTo(x, 200); });
      for (const y of [168, 186]) line("#c6d6e6", 1.6, () => { g.moveTo(30, y); g.lineTo(150, y); });
      shape(skin, () => { g.moveTo(78, sy - 3); g.lineTo(102, sy - 3); g.lineTo(90, sy + 22); });
      for (const s of [-1, 1]) shape("#83a6c4", () => { g.moveTo(90 + s * 13, sy - 7); g.lineTo(90 + s * 30, sy + 4); g.lineTo(90 + s * 17, sy + 22); g.lineTo(90 + s * 6, sy + 8); });
      line("#3f5f80", 2, () => { g.moveTo(90, sy + 22); g.lineTo(90, 198); }); for (const y of [sy + 30, sy + 48]) ell(90, y, 2, 2, "#ece6d6");
      line("#3f3420", 9, () => { g.moveTo(130, sy + 4); g.quadraticCurveTo(100, 176, 52, 204); });
    }
    if (kind === "villain") { shape("#0d0b10", () => { g.moveTo(52, 126); g.lineTo(78, sy + 8); g.lineTo(58, sy + 20); }); shape("#0d0b10", () => { g.moveTo(128, 126); g.lineTo(102, sy + 8); g.lineTo(122, sy + 20); }); ell(90, 170, 6, 7, "#e0402c"); }
    // head (features are drawn around y = 96, children sit lower)
    g.save(); g.translate(0, dy);
    const rx = child ? 37 : 36, ry = child ? 38 : 43;
    ell(90 - rx, 99, 6, 9, skin); ell(90 + rx, 99, 6, 9, skin);
    ell(90, 94, rx, ry, skin);
    g.globalAlpha = 0.16; shape("#000", () => { g.moveTo(90 + rx - 3, 80); g.bezierCurveTo(90 + rx + 4, 120, 100, 140, 90, 137); g.bezierCurveTo(116, 128, 112, 96, 90 + rx - 3, 80); }); g.globalAlpha = 1;
    if (kind === "villain") { g.globalAlpha = 0.5; shape("#120a10", () => { g.moveTo(54, 96); g.bezierCurveTo(54, 36, 126, 36, 126, 96); g.quadraticCurveTo(90, 84, 54, 96); }); g.globalAlpha = 1; }
    // eyes + brows
    const hair = kind === "elder" ? "#eee9dc" : kind === "mystic" ? "#8b847a" : "#1a120e";
    for (const s of [-1, 1]) {
      const x = 90 + s * 15;
      if (kind === "villain") { shape("#ffb020", () => { g.moveTo(x - 9 * s, 96); g.quadraticCurveTo(x, 93, x + 10 * s, 89); g.quadraticCurveTo(x + 2 * s, 101, x - 9 * s, 96); }); ell(x, 95, 1.6, 3, "#1a0602"); line("#0d0808", 3.6, () => { g.moveTo(x - 10 * s, 90); g.lineTo(x + 12 * s, 81); }); }
      else if (kind === "mystic") { line("#1a120e", 2.6, () => { g.moveTo(x - 7, 96); g.quadraticCurveTo(x, 100, x + 7, 96); }); line(hair, 3, () => { g.moveTo(x - 9, 86); g.quadraticCurveTo(x, 82, x + 9, 87); }); }
      else {
        const e = child ? 1.35 : 1;
        ell(x, 95, 6.2 * e, 5 * e, "#fbf7ec"); ell(x, 95.5, 3.4 * e, 3.9 * e, "#1a0f0a"); ell(x + 1.3, 93.6, 1.2 * e, 1.2 * e, "#fff");
        line(hair, kind === "elder" ? 4 : 2.8, () => { g.moveTo(x - 8, 85 - (child ? 3 : 0)); g.quadraticCurveTo(x, 80 - (child ? 3 : 0), x + 8, 84 - (child ? 3 : 0)); });
        if (kind === "woman") line("#1a0f0a", 1.8, () => { g.moveTo(x + 6 * s, 93); g.lineTo(x + 10 * s, 90); });
      }
    }
    line("#00000066", 2.2, () => { g.moveTo(91, 100); g.quadraticCurveTo(96, 111, 88, 112); });
    if (child || kind === "woman") { g.globalAlpha = 0.3; ell(66, 108, 7, 5, "#d8434e"); ell(114, 108, 7, 5, "#d8434e"); g.globalAlpha = 1; }
    // mouth
    const mouth = () => {
      if (open) { ell(90, 122, kind === "child" ? 7 : 8, 5.5, "#3a1210"); ell(90, 124.5, 4.5, 2.4, "#c4545a"); if (child) { g.fillStyle = "#fff"; g.fillRect(85, 117, 4, 3.4); g.fillRect(91, 117, 4, 3.4); } }
      else if (kind === "villain") line("#2a0806", 2.6, () => { g.moveTo(78, 122); g.quadraticCurveTo(94, 126, 104, 117); });
      else line(kind === "woman" ? "#8e2430" : "#4a1c12", kind === "woman" ? 3.6 : 2.6, () => { g.moveTo(81, 120); g.quadraticCurveTo(90, 127, 99, 120); });
    };
    if (kind === "elder" || kind === "mystic") {                                  // beard, mouth on top of it
      const beard = kind === "elder" ? "#eee9dc" : "#8b847a";
      shape(beard, () => { g.moveTo(57, 108); g.bezierCurveTo(56, 148, 76, 172, 90, 178); g.bezierCurveTo(104, 172, 124, 148, 123, 108); g.quadraticCurveTo(104, 124, 90, 112); g.quadraticCurveTo(76, 124, 57, 108); });
      for (let i = 0; i < 9; i++) { const x = 68 + i * 5.6; line("#00000022", 1.4, () => { g.moveTo(x, 130 + R() * 8); g.quadraticCurveTo(x + 3, 146, 90 + (x - 90) * 0.45, 164); }); }
      mouth();
      line(beard, 6, () => { g.moveTo(90, 115); g.quadraticCurveTo(76, 112, 68, 126); g.moveTo(90, 115); g.quadraticCurveTo(104, 112, 112, 126); });
    } else {
      mouth();
      if (kind === "man") line("#1a120e", 6, () => { g.moveTo(90, 115); g.quadraticCurveTo(78, 111, 72, 121); g.moveTo(90, 115); g.quadraticCurveTo(102, 111, 108, 121); });
      if (kind === "villain") { line("#0d0808", 3.4, () => { g.moveTo(90, 115); g.quadraticCurveTo(74, 112, 66, 120); g.quadraticCurveTo(62, 122, 63, 114); g.moveTo(90, 115); g.quadraticCurveTo(106, 112, 114, 120); g.quadraticCurveTo(118, 122, 117, 114); }); shape("#0d0808", () => { g.moveTo(84, 130); g.lineTo(96, 130); g.lineTo(90, 147); }); }
    }
    // hair and ornaments in front
    if (kind === "man") shape("#140d0b", () => { g.moveTo(53, 96); g.bezierCurveTo(44, 32, 136, 32, 127, 96); g.lineTo(122, 78); g.bezierCurveTo(108, 70, 100, 62, 92, 66); g.bezierCurveTo(78, 76, 66, 70, 58, 80); });
    if (child) { shape("#140d0b", () => { g.moveTo(52, 94); g.bezierCurveTo(46, 38, 134, 38, 128, 94); g.lineTo(120, 72); g.lineTo(108, 82); g.lineTo(98, 66); g.lineTo(84, 80); g.lineTo(72, 68); g.lineTo(60, 84); }); line("#140d0b", 5, () => { g.moveTo(90, 56); g.quadraticCurveTo(92, 40, 106, 40); }); }
    if (kind === "woman") {
      shape("#140d0b", () => { g.moveTo(54, 94); g.bezierCurveTo(48, 36, 132, 36, 126, 94); g.quadraticCurveTo(114, 64, 90, 60); g.quadraticCurveTo(66, 64, 54, 94); });
      line(cloth, 15, () => { g.moveTo(42, 150); g.bezierCurveTo(30, 40, 110, 22, 128, 62); });
      line("#ffd60a", 2.4, () => { g.moveTo(51, 150); g.bezierCurveTo(40, 52, 108, 32, 122, 66); });
      line("#c2271a", 2.6, () => { g.moveTo(90, 57); g.lineTo(90, 66); }); ell(90, 80, 3.4, 3.4, "#c2271a");
      for (const x of [53, 127]) { ell(x, 108, 3, 3, "#ffd60a"); shape("#ffd60a", () => { g.moveTo(x - 6, 119); g.quadraticCurveTo(x, 106, x + 6, 119); }); }
      ell(94, 111, 1.8, 1.8, "#ffd60a");
      line("#ffd60a", 3, () => { g.moveTo(73, 146); g.quadraticCurveTo(90, 166, 107, 146); });
    }
    if (kind === "elder") {
      line("#eee9dc", 9, () => { g.moveTo(57, 96); g.quadraticCurveTo(52, 70, 64, 62); g.moveTo(123, 96); g.quadraticCurveTo(128, 70, 116, 62); });
      g.globalAlpha = 0.35; ell(80, 62, 9, 5, "#fff", -0.5); g.globalAlpha = 1;
      line("#c2271a", 3.4, () => { g.moveTo(90, 66); g.lineTo(90, 82); }); line("#efe9d6", 2, () => { g.moveTo(84, 66); g.quadraticCurveTo(85, 84, 90, 84); g.quadraticCurveTo(95, 84, 96, 66); });
      for (const x of [75, 105]) line("#c9a53a", 2.2, () => g.arc(x, 95, 11, 0, TAU));
      line("#c9a53a", 2.2, () => { g.moveTo(86, 94); g.quadraticCurveTo(90, 90, 94, 94); g.moveTo(64, 93); g.lineTo(54, 92); g.moveTo(116, 93); g.lineTo(126, 92); });
    }
    if (kind === "mystic") {
      shape("#4a423b", () => { g.moveTo(54, 90); g.bezierCurveTo(48, 36, 132, 36, 126, 90); g.quadraticCurveTo(108, 60, 90, 62); g.quadraticCurveTo(72, 60, 54, 90); });
      for (const y of [68, 73, 78]) line("#efe9d6", 2.4, () => { g.moveTo(76, y); g.quadraticCurveTo(90, y - 2, 104, y); }); ell(90, 73, 3.2, 4.2, "#c2271a");
    }
    if (kind === "you") {                                                        // short hair, swept to one side
      shape("#1a120e", () => { g.moveTo(54, 94); g.bezierCurveTo(46, 52, 62, 38, 92, 40); g.bezierCurveTo(112, 30, 136, 52, 126, 94); g.lineTo(122, 80); g.bezierCurveTo(118, 68, 112, 66, 106, 64); g.bezierCurveTo(90, 74, 72, 68, 62, 76); g.lineTo(57, 86); });
      line("#4a3222", 2, () => { g.moveTo(68, 62); g.quadraticCurveTo(92, 66, 108, 48); g.moveTo(76, 54); g.quadraticCurveTo(94, 54, 104, 44); });
    }
    g.restore();
    if (kind === "mystic") for (let i = 0; i <= 12; i++) { const a = i / 12, x = 60 + 60 * a, y = 154 + Math.sin(a * Math.PI) * 30; ell(x, y, 4.2, 4.2, "#6b3416"); ell(x - 1, y - 1.3, 1.3, 1.3, "#c98a5a"); }
  }
  g.restore();
  arch(); g.strokeStyle = "#0a0a0a"; g.lineWidth = 7; g.stroke();
  arch(); g.strokeStyle = accent; g.lineWidth = 3; g.stroke();
  return c;
}

const CSS = `
.gd { position: absolute; inset: 0; z-index: 38; font-size: var(--m); pointer-events: auto; cursor: pointer; --gd-bar: 9vh; }
.gd:not(.in), .gd:not(.in) * { pointer-events: none !important; }
.gd-bar { position: absolute; left: 0; right: 0; height: var(--gd-bar); background: #000; transition: transform .5s var(--ease); }
.gd-bar.t { top: 0; transform: translateY(-101%); }
.gd-bar.b { bottom: 0; transform: translateY(101%); }
.gd.in .gd-bar { transform: none; }
.gd-box { position: absolute; left: 50%; bottom: max(3vh, calc(var(--sa-b) + .7em)); width: min(48em, calc(100% - 1.6em - var(--sa-l) - var(--sa-r))); min-height: 10.4em; display: flex; flex-direction: column;
  padding: 1.55em 1.2em .75em 10.8em; background: #0b0b0b; border: 2px solid var(--g-fg); box-shadow: .5em .5em 0 var(--gd-c); outline: none; cursor: default; opacity: 0; transform: translate(-50%, 24px); transition: opacity .3s, transform .45s var(--ease); }
.game .gd-box:focus, .game .gd-box:focus-visible { outline: none; }
.gd.in .gd-box { opacity: 1; transform: translate(-50%, 0); }
.gd-face { position: absolute; left: .9em; bottom: .8em; width: 9em; height: 10em; filter: drop-shadow(.22em .22em 0 rgba(0, 0, 0, .6)); }
.gd-name { position: absolute; left: 10.6em; top: -.85em; max-width: calc(100% - 17.5em); padding: .12em .7em .18em; font: 400 1.35em/1.25 var(--g-display); letter-spacing: .06em; text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  color: var(--g-ink); background: var(--gd-c); transform: skewX(-8deg); box-shadow: .18em .18em 0 #000; }
.gd[data-voice="villain"] .gd-name { color: #fff; }
.gd-leave { position: absolute; right: .7em; top: -1.05em; display: inline-flex; align-items: center; gap: .5em; min-height: 2.2em; padding: .35em .75em; }
.game .gd-leave { font: 700 .68em/1 var(--g-mono); letter-spacing: .14em; text-transform: uppercase; color: var(--g-ash); background: #0b0b0b; border: 2px solid var(--g-fg); }
.game .gd-leave:hover, .game .gd-leave:focus-visible { color: var(--g-accent); border-color: var(--g-accent); }
.gd-scroll { flex: 1; min-height: 0; max-height: calc(100vh - 2 * var(--gd-bar) - 6em); overflow-y: auto; overscroll-behavior: contain; touch-action: pan-y; }
.gd-text { font-size: 1.04em; line-height: 1.65; min-height: 3.3em; color: var(--g-fg); white-space: pre-line; overflow-wrap: anywhere; user-select: none; }
.gd-text .later { visibility: hidden; }
.gd-choices { display: grid; gap: .4em; margin-top: .65em; padding: 3px; }
.gd-ch { display: flex; align-items: center; gap: .7em; width: 100%; min-height: 2.5em; padding: .4em .8em .4em .45em; }
.game .gd-ch { font: 700 .86em/1.35 var(--g-mono); color: var(--g-fg); border: 2px solid var(--g-line); background: rgba(239, 233, 214, .04); }
.gd-ch b { display: grid; place-items: center; flex: none; width: 1.7em; height: 1.7em; font: 400 1.05em/1 var(--g-display); color: var(--g-accent); border: 2px solid currentColor; transform: skewX(-8deg); }
.game .gd-ch.sel { color: var(--g-ink); background: var(--g-accent); border-color: var(--g-accent); }
.gd-ch.sel b { color: var(--g-ink); }
.game .gd-ch:focus-visible { outline: 3px solid var(--g-fg); outline-offset: 0; }
.gd-choices.in .gd-ch { animation: gd-ch .3s var(--ease) both; animation-delay: calc(var(--i) * .06s); }
@keyframes gd-ch { from { opacity: 0; transform: translateX(-10px); } to { opacity: 1; transform: none; } }
.gd-foot { display: flex; justify-content: flex-end; align-items: center; gap: 1em; min-height: 1.6em; margin-top: .45em; font: 700 .66em/1 var(--g-mono); letter-spacing: .16em; text-transform: uppercase; color: var(--g-ash); }
.gd-page { margin-right: auto; }
.gd-hint { display: inline-flex; align-items: center; gap: .6em; }
.gd-tri { width: 0; height: 0; border: .55em solid transparent; border-top: .8em solid var(--g-accent); border-bottom: 0; animation: gd-bob .8s ease-in-out infinite alternate; }
@keyframes gd-bob { to { transform: translateY(.3em); } }
@media (max-width: 620px), (orientation: portrait) {
  .gd-box { padding: 1.5em .85em .65em; min-height: 0; font-size: .96em; }
  .gd-face { left: .5em; bottom: calc(100% - .5em); width: 5.8em; height: 6.45em; }
  .gd-name { left: 5.2em; max-width: calc(100% - 9.6em); font-size: 1.15em; }
  .gd-leave span { display: none; }
  .gd-scroll { max-height: calc(100vh - 2 * var(--gd-bar) - 12em); }
}
@media (max-height: 460px) {
  .gd { --gd-bar: 5vh; }
  .gd-box { bottom: max(1.5vh, var(--sa-b)); min-height: 0; padding-top: 1.15em; padding-bottom: .4em; font-size: .9em; }
  .gd-scroll { max-height: calc(100vh - 2 * var(--gd-bar) - 5.5em); }
  .gd-text { line-height: 1.45; min-height: 2.9em; }
  .gd-foot { margin-top: .25em; }
}
@media (max-height: 460px) and (min-width: 560px) and (orientation: landscape) {
  .gd-box { padding-left: 8.2em; min-height: 8.4em; }
  .gd-face { left: .6em; bottom: .6em; width: 6.8em; height: 7.55em; }
  .gd-name { left: 6.8em; max-width: calc(100% - 13em); }
  .gd-choices { grid-template-columns: 1fr 1fr; margin-top: .4em; }
}
.game[data-dev="touch"] .gd-ch { min-height: 44px; }
.game[data-dev="touch"] .gd-leave { min-height: 38px; }
.game.talking .g-hud, .game.talking .g-touch, .game.talking .g-card, .game.talking .g-banners { visibility: hidden !important; }
.game.talking .g-toasts { bottom: auto; top: calc(9vh + .8em); }
.game.paused .gd { visibility: hidden; }
`;

export function createDialogue(ctx) {
  const root = ctx.ui.root;
  const style = document.createElement("style"); style.dataset.game = "dialogue"; style.textContent = CSS; document.head.appendChild(style);
  const el = h("div", "gd g-hit");
  el.hidden = true;
  el.innerHTML =
    `<i class="gd-bar t" aria-hidden="true"></i><i class="gd-bar b" aria-hidden="true"></i>` +
    `<div class="gd-box" role="dialog" tabindex="-1">` +
    `<canvas class="gd-face" width="360" height="400" aria-hidden="true"></canvas><h2 class="gd-name"></h2>` +
    `<button type="button" class="gd-leave" data-leave aria-label="leave the conversation"><span>leave</span><kbd data-for="keyboard">Esc</kbd><kbd data-for="gamepad" class="pad b">B</kbd><i data-for="touch" aria-hidden="true">&#10005;</i></button>` +
    `<div class="gd-scroll"><p class="gd-text" aria-hidden="true"><span></span><span class="later"></span></p><div class="gd-choices" role="group" aria-label="your replies" hidden></div></div>` +
    `<div class="gd-foot" aria-hidden="true"><span class="gd-page"></span><span class="gd-hint"><span data-for="keyboard"><kbd>Q</kbd> <span data-verb></span></span><span data-for="gamepad"><kbd class="pad a">A</kbd> <span data-verb></span></span><span data-for="touch">tap to <span data-verb></span></span><i class="gd-tri"></i></span></div>` +
    `</div>`;
  const sr = h("div", "g-sr"); sr.setAttribute("role", "status"); sr.setAttribute("aria-live", "polite");
  root.append(el, sr);
  const $ = (s) => el.querySelector(s);
  const box = $(".gd-box"), face = $(".gd-face"), nameEl = $(".gd-name"), scroller = $(".gd-scroll"), shownEl = $(".gd-text span"), laterEl = $(".gd-text .later"), list = $(".gd-choices"),
    pageEl = $(".gd-page"), hint = $(".gd-hint"), tri = $(".gd-tri"), verbs = el.querySelectorAll("[data-verb]");
  const fg = face.getContext("2d");

  const faces = new Map();                        // "kind|who" -> [closed mouth, open mouth]
  let session = null, alive = true, hideT = 0, srT = 0, resumedAt = -1e9, errors = 0, last = 0;
  const inerted = [], offs = [];
  const now = () => performance.now();
  const run = (fn) => { if (fn) { try { fn(); } catch (e) { if (++errors <= 8) console.error("[dialogue]", e); } } };
  const safeValue = (fn, fallback) => { try { return fn(); } catch (e) { if (++errors <= 8) console.error("[dialogue]", e); return fallback; } };
  const say_ = (text) => { sr.textContent = ""; clearTimeout(srT); srT = setTimeout(() => { sr.textContent = text; }, 60); };
  const focusEl = (n) => { try { n.focus({ preventScroll: true }); } catch (e) {} };

  // keep Tab (ui.js focus trap skips inert nodes) and the screen reader inside the conversation
  function setInert(on) {
    if (on) {
      for (const n of root.children) if (n !== el && n !== sr && !n.inert && !n.classList.contains("g-sr") && !n.classList.contains("g-menu-wrap") && !n.classList.contains("g-toasts")) { n.inert = true; inerted.push(n); }
    } else { for (const n of inerted.splice(0)) n.inert = false; }
  }

  function portrait(s, open) {
    const who = s.who || "";
    const kind = /^you\b/i.test(who) ? "you" : /\b(stone|inscription|tablet|note|letter|manuscript|ledger|plaque|signboard|journal|diary|narrator)\b/i.test(who) ? "relic" : s.voice;
    const key = kind + "|" + who;
    let pair = faces.get(key);
    if (!pair) {
      let seed = 2166136261;
      for (let i = 0; i < key.length; i++) seed = Math.imul(seed ^ key.charCodeAt(i), 16777619);
      pair = safeValue(() => [paint(kind, seed >>> 0, false), paint(kind, seed >>> 0, true)], null);
      if (!pair) return;
      if (faces.size > 24) faces.delete(faces.keys().next().value);
      faces.set(key, pair);
    }
    const frame = key + (open ? "1" : "0");
    if (s.frame === frame || !fg) return;
    s.frame = frame; fg.clearRect(0, 0, 360, 400); fg.drawImage(pair[open ? 1 : 0], 0, 0);
    el.style.setProperty("--gd-c", TINT[kind][0]);
  }

  function type(s, n) {
    s.shown = n;
    shownEl.textContent = s.text.slice(0, n); laterEl.textContent = s.text.slice(n);
  }
  function verb(v) { for (const n of verbs) n.textContent = v; }

  function clearChoices() { list.hidden = true; list.textContent = ""; list.classList.remove("in"); hint.hidden = false; }

  // the current page is fully on screen: show the replies, or the "next" marker
  function reveal(s) {
    s.typing = false; type(s, s.text.length); s.guard = now() + GUARD;
    portrait(s, false);
    const lastPage = s.page >= s.pages.length - 1;
    s.choices = lastPage ? (s.node.choices || []).filter((c) => c && (!c.when || safeValue(c.when, false))) : [];
    tri.hidden = false;
    if (!s.choices.length) { verb(lastPage && !s.node.next ? "close" : "continue"); return; }
    verb("choose"); tri.hidden = true;
    s.sel = 0;
    list.textContent = "";
    s.choices.forEach((c, i) => {
      const b = h("button", "gd-ch g-hit"); b.type = "button"; b.dataset.i = i; b.style.setProperty("--i", i);
      const num = h("b"); num.textContent = i + 1; num.setAttribute("aria-hidden", "true");
      const t = h("span"); t.textContent = String(typeof c.text === "function" ? safeValue(c.text, "...") : c.text);
      b.append(num, t); list.appendChild(b);
    });
    list.hidden = false; void list.offsetWidth; list.classList.add("in");
    select(s, 0, ctx.ui.device !== "touch");
    if (!s.text) focusEl(list.firstElementChild);
    say_(`${s.who}: ${s.text} Replies: ${[...list.children].map((b, i) => `${i + 1}, ${b.lastChild.textContent}`).join(". ")}`);
  }

  function select(s, i, focus) {
    const n = s.choices.length; if (!n) return;
    s.sel = ((i % n) + n) % n;
    [...list.children].forEach((b, j) => b.classList.toggle("sel", j === s.sel));
    if (focus) { const b = list.children[s.sel]; focusEl(b); try { b.scrollIntoView({ block: "nearest" }); } catch (e) {} }
  }

  function showPage(s, i) {
    s.page = i; s.text = s.pages[i] || "";
    clearChoices(); s.choices = [];
    s.typing = !ctx.calm && s.text.length > 0; s.acc = 0; s.wait = 0; s.guard = now() + GUARD * 0.7;
    nameEl.textContent = s.who || "..."; box.setAttribute("aria-label", "conversation with " + (s.who || "someone"));
    el.dataset.voice = s.voice;
    pageEl.textContent = s.pages.length > 1 ? `${i + 1} / ${s.pages.length}` : "";
    scroller.scrollTop = 0;
    type(s, 0); portrait(s, false); verb("skip"); tri.hidden = true;
    focusEl(box);
    ctx.events.emit("dialogue:line", { who: s.who, voice: s.voice, text: s.text });
    if (session !== s) return;
    say_(`${s.who}: ${s.text}`);
    if (!s.typing) reveal(s);
  }

  function go(id, depth = 0) {
    const s = session; if (!s) return;
    const node = s.script.nodes[id];
    if (!node || depth > 24) return finish(false);
    s.id = id; s.node = node;
    run(node.do); if (session !== s) return;
    s.who = node.who != null ? String(node.who) : s.who;
    s.voice = VOICES.includes(node.voice) ? node.voice : s.voice;
    const raw = typeof node.text === "function" ? safeValue(node.text, "") : node.text;
    s.pages = [].concat(raw == null ? [] : raw).map(String).filter(Boolean);
    if (!s.pages.length && !(node.choices || []).some((c) => c && (!c.when || safeValue(c.when, false)))) { return node.next ? go(node.next, depth + 1) : finish(false); }   // action-only node
    if (!s.pages.length) s.pages = [""];
    showPage(s, 0);
  }

  function advance() {
    const s = session; if (!s || now() < s.guard) return;
    if (s.typing) return reveal(s);
    if (s.page < s.pages.length - 1) return showPage(s, s.page + 1);
    if (s.choices.length) return pick(s.sel);
    if (s.node.next) go(s.node.next); else finish(false);
  }

  function pick(i) {
    const s = session; if (!s || s.typing || now() < s.guard) return;
    const c = s.choices[i]; if (!c) return;
    const next = c.next || s.node.next;
    s.choices = []; s.guard = now() + GUARD;
    clearChoices(); focusEl(box);
    ctx.events.emit("dialogue:picked", { index: i });
    if (session !== s) return;
    run(c.do); if (session !== s) return;
    if (next) go(next); else finish(false);
  }

  function open(s) {
    clearTimeout(hideT);
    const was = !el.hidden;
    el.hidden = false;
    if (!was) { s.frame = ""; void el.offsetWidth; }
    el.classList.add("in");
    root.classList.add("talking");
    setInert(true);
  }

  function finish(cancelled) {
    const s = session; if (!s) return;
    session = null;
    el.classList.remove("in");
    root.classList.remove("talking"); setInert(false);
    if (el.contains(document.activeElement)) focusEl(root);
    clearChoices();
    hideT = setTimeout(() => { if (!session) el.hidden = true; }, ctx.calm ? 60 : 520);
    ctx.events.emit("dialogue:close");
    s.resolve({ end: s.id, cancelled });
  }

  function start(script) {
    if (session || !alive || !script || !script.nodes) return Promise.resolve({ end: null, cancelled: true });
    let resolve; const promise = new Promise((r) => { resolve = r; });
    const first = script.nodes[script.start] || {};
    const s = session = { script, resolve, id: null, node: null, who: first.who != null ? String(first.who) : "", voice: VOICES.includes(first.voice) ? first.voice : "man",
      pages: [], page: 0, text: "", shown: 0, typing: false, acc: 0, wait: 0, guard: 0, choices: [], sel: 0, frame: "", t: 0 };
    last = now();
    open(s);
    ctx.events.emit("dialogue:open", { who: s.who });
    if (session === s) go(script.start);
    return promise;
  }

  // ---------------------------------------------------------------- input
  const live = () => !!session && !ctx.paused && now() - resumedAt > 120;    // the Esc that closed the pause menu must not also end the talk
  offs.push(ctx.events.on("input:advance", () => { if (live()) advance(); }));
  offs.push(ctx.events.on("input:choice", (d) => { if (!live() || !d) return; const s = session; if (s.typing) { if (now() >= s.guard) reveal(s); } else pick(d.index); }));
  offs.push(ctx.events.on("input:nav", (dir) => {
    if (!live()) return;
    const s = session, step = dir === "up" || dir === "left" ? -1 : 1;
    if (s.choices.length) select(s, s.sel + step, true); else scroller.scrollBy(0, step * 60);
  }));
  offs.push(ctx.events.on("input:back", () => { if (live()) finish(true); }));
  offs.push(ctx.events.on("game:pause", (d) => {
    if (!d || !session) return;
    if (d.paused) setInert(false); else { resumedAt = now(); setInert(true); focusEl(box); }
  }));
  el.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!session) return;
    if (e.target.closest("[data-leave]")) return finish(true);
    const b = e.target.closest(".gd-ch");
    if (b) return pick(+b.dataset.i);
    if (session.typing || session.page < session.pages.length - 1 || !session.choices.length) advance();
  });
  for (const type_ of ["pointerover", "focusin"]) el.addEventListener(type_, (e) => { const b = e.target.closest && e.target.closest(".gd-ch"); if (b && session) select(session, +b.dataset.i, false); });
  for (const type_ of ["wheel", "touchmove"]) scroller.addEventListener(type_, (e) => e.stopPropagation(), { passive: true });   // input.js cancels both on the root

  return {
    get active() { return !!session; },
    start,
    say(who, lines, voice) { return start({ start: "a", nodes: { a: { who, voice, text: lines } } }); },
    cancel() { finish(true); },
    update() {
      const t = now(), d = Math.min(0.1, (t - last) / 1000); last = t;
      const s = session; if (!s || !s.typing || ctx.paused) return;
      s.t += d;
      if (s.wait > 0) { s.wait -= d; portrait(s, false); return; }
      s.acc += d * CPS;
      let n = s.shown;
      while (s.acc >= 1 && n < s.text.length) {
        const ch = s.text[n++]; s.acc -= 1;
        if (n < s.text.length && /[.!?,;:]/.test(ch) && s.text[n] === " ") { s.wait = ch === "," || ch === ";" || ch === ":" ? 0.1 : 0.24; s.acc = 0; break; }
      }
      if (n !== s.shown) type(s, n);
      if (n >= s.text.length) return reveal(s);
      portrait(s, Math.floor(s.t * 9) % 2 === 1 && s.text[n - 1] !== " ");
    },
    dispose() {
      if (!alive) return;
      finish(true); alive = false;
      clearTimeout(hideT); clearTimeout(srT);
      for (const f of offs.splice(0)) f();
      setInert(false); root.classList.remove("talking");
      faces.clear(); el.remove(); sr.remove(); style.remove();
    },
  };
}

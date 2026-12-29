// Speech bubbles (owner: life agent): a tiny pool of canvas-textured sprites that follow whoever is talking. Three looks:
// "say" (cream marker bubble), "shout" (yellow, bigger) and "joke" (black terminal bubble with yellow mono text: the blog's humour).
import * as THREE from "three";
import { clamp, outBack } from "./life-util.js";

const CW = 512, CH = 200;
const FONT_SAY = '"Permanent Marker", "Marker Felt", "Comic Sans MS", cursive';
const FONT_JOKE = 'ui-monospace, "JetBrains Mono", Menlo, Consolas, monospace';

// speech-bubble outline with a little tail at the bottom (one path, so fill + stroke are seamless)
function bubblePath(c, x, y, w, h, r, tailX, tipY) {
  const by = y + h;
  c.beginPath(); c.moveTo(x + r, y);
  c.lineTo(x + w - r, y); c.arcTo(x + w, y, x + w, y + r, r);
  c.lineTo(x + w, by - r); c.arcTo(x + w, by, x + w - r, by, r);
  c.lineTo(tailX + 22, by); c.lineTo(tailX + 2, tipY); c.lineTo(tailX - 16, by);
  c.lineTo(x + r, by); c.arcTo(x, by, x, by - r, r);
  c.lineTo(x, y + r); c.arcTo(x, y, x + r, y, r);
  c.closePath();
}

function draw(c, text, kind) {
  c.clearRect(0, 0, CW, CH);
  const joke = kind === "joke", shout = kind === "shout";
  let size = shout ? 60 : joke ? 32 : 50;
  const font = (s) => (joke ? `700 ${s}px ${FONT_JOKE}` : `${s}px ${FONT_SAY}`);
  const label = joke ? "$ " + text : text;
  c.font = font(size);
  // wrap into at most 2 lines
  const maxW = CW - 90; let lines = [label];
  if (c.measureText(label).width > maxW) {
    const words = label.split(" "); let best = null, bestW = 1e9;
    for (let k = 1; k < words.length; k++) { const a = words.slice(0, k).join(" "), b = words.slice(k).join(" "), w = Math.max(c.measureText(a).width, c.measureText(b).width); if (w < bestW) { bestW = w; best = [a, b]; } }
    if (best) lines = best;
  }
  let w = Math.max(...lines.map((l) => c.measureText(l).width));
  while (w > maxW && size > 20) { size -= 3; c.font = font(size); w = Math.max(...lines.map((l) => c.measureText(l).width)); }
  const lh = size * 1.12, bw = Math.min(CW - 16, w + 46), bh = lines.length * lh + 30, bx = (CW - bw) / 2, by = CH - 34 - bh;
  const fill = joke ? "#0a0a0a" : shout ? "#ffd60a" : "#e9e1cb", stroke = joke ? "#ffd60a" : "#0a0a0a", ink = joke ? "#ffd60a" : "#0a0a0a";
  bubblePath(c, bx, by, bw, bh, joke ? 10 : 26, CW / 2, CH - 6);
  c.lineJoin = "round"; c.lineWidth = joke ? 5 : 7;
  c.shadowColor = "rgba(0,0,0,0.45)"; c.shadowBlur = 10; c.shadowOffsetY = 4;
  c.fillStyle = fill; c.fill();
  c.shadowColor = "transparent"; c.shadowBlur = 0; c.shadowOffsetY = 0;
  c.strokeStyle = stroke; c.stroke();
  c.fillStyle = ink; c.textAlign = "center"; c.textBaseline = "middle"; c.font = font(size);
  lines.forEach((l, i) => c.fillText(l, CW / 2, by + 15 + lh * (i + 0.5)));
}

export function createBubbles(ctx, max = 5) {
  const group = new THREE.Group(); group.name = "life-bubbles"; ctx.scene.add(group);
  const pool = [];
  for (let i = 0; i < max; i++) {
    const canvas = document.createElement("canvas"); canvas.width = CW; canvas.height = CH;
    const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 2;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false });
    const sprite = new THREE.Sprite(mat); sprite.center.set(0.5, 0); sprite.visible = false; sprite.renderOrder = 90; group.add(sprite);
    pool.push({ canvas, c: canvas.getContext("2d"), tex, mat, sprite, target: null, t: 0, life: 0, busy: false, text: "", kind: "say", dy: 0 });
  }
  let lastAny = -9; const act = [], _v = new THREE.Vector3();
  try { if (document.fonts && document.fonts.load) Promise.race([document.fonts.load('40px "Permanent Marker"'), new Promise((r) => setTimeout(r, 1500))]).catch(() => {}); } catch (e) { /* fonts are optional */ }

  const cam = ctx.camera;
  return {
    get busyCount() { let n = 0; for (const b of pool) if (b.busy) n++; return n; },
    isSpeaking(target) { for (const b of pool) if (b.busy && b.target === target) return true; return false; },
    // target: any object with x,y,z (feet) and headY (height of the head above the feet); returns false when dropped
    say(target, text, kind = "say", opts = {}) {
      const now = ctx.time;
      if (ctx.dialogue && ctx.dialogue.active) return false;           // the dialogue box has the floor
      for (const b of pool) if (b.busy && b.target === target) { if (!opts.force) return false; b.busy = false; b.sprite.visible = false; }
      if (!opts.force && now - lastAny < 0.55) return false;
      const d = Math.hypot(target.x - cam.position.x, target.z - cam.position.z); if (d > (opts.range || 52)) return false;
      let slot = pool.find((b) => !b.busy);
      if (!slot) { if (!opts.force) return false; slot = pool.reduce((a, b) => (b.t > a.t ? b : a)); }
      slot.busy = true; slot.target = target; slot.t = 0; slot.text = text; slot.kind = kind;
      slot.life = opts.life || clamp(1.5 + text.length * 0.055, 1.8, 4.6);
      draw(slot.c, text, kind); slot.tex.needsUpdate = true; slot.sprite.visible = true; slot.mat.opacity = 0; lastAny = now;
      return true;
    },
    update(dt) {
      const cp = cam.position; let n = 0;
      const hush = !!(ctx.dialogue && ctx.dialogue.active);
      for (const b of pool) {
        if (!b.busy) continue;
        if (hush) { b.busy = false; b.sprite.visible = false; continue; }
        b.t += dt; const T = b.target;
        if (b.t >= b.life || !T) { b.busy = false; b.sprite.visible = false; continue; }
        const dx = T.x - cp.x, dy = T.y - cp.y, dz = T.z - cp.z, dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
        const pop = b.t < 0.22 ? outBack(b.t / 0.22) : 1, out = clamp((b.life - b.t) / 0.3, 0, 1), far = clamp((62 - dist) / 8, 0, 1);
        const h = clamp(dist, 6, 50) * 0.18 * pop; b.h = h; b.lift = 0;
        b.sprite.scale.set(h * (CW / CH), h, 1);
        b.sprite.position.set(T.x, T.y + (T.headY || 1.6) + 0.22 + Math.sin(b.t * 5) * 0.015, T.z);
        b.mat.opacity = Math.min(1, b.t / 0.08) * out * far;
        _v.copy(b.sprite.position).project(cam); b.nx = _v.x; b.ny = _v.y; act[n++] = b;
      }
      // stack bubbles that would overlap on screen (two people talking next to each other)
      for (let j = 1; j < n; j++) for (let i = 0; i < j; i++) {
        const A = act[i], B = act[j]; if (Math.abs(A.nx - B.nx) < 0.5 && Math.abs((A.ny + A.lift * 0.2) - B.ny) < 0.25) B.lift = Math.max(B.lift, A.lift + 1);
      }
      for (let j = 0; j < n; j++) { const B = act[j]; if (B.lift) B.sprite.position.y += B.lift * B.h * 0.8; }
    },
    dispose() {
      ctx.scene.remove(group);
      for (const b of pool) { b.tex.dispose(); b.mat.dispose(); }
    },
  };
}

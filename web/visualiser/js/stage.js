// The keyboard and the note trail above it. Both use the same key layout, so trails rise from their keys.

import { pc, pcColor, noteName } from "./theory.js";

export const KB_LOW = 36;  // C2
export const KB_HIGH = 96; // C7
const BLACK = new Set([1, 3, 6, 8, 10]);
export const isBlack = (n) => BLACK.has(pc(n));

/** Canvas sized to its CSS box at device resolution; returns the 2D context scaled to CSS pixels. */
export function fitCanvas(canvas) {
  const dpr = window.devicePixelRatio || 1;
  const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
  const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w: canvas.clientWidth, h: canvas.clientHeight };
}

/** x position and width of every key for a given width */
export function keyLayout(width) {
  const whites = [];
  for (let n = KB_LOW; n <= KB_HIGH; n++) if (!isBlack(n)) whites.push(n);
  const ww = width / whites.length;
  const keys = new Map();
  let wi = 0;
  for (let n = KB_LOW; n <= KB_HIGH; n++) {
    if (isBlack(n)) {
      const bw = ww * 0.62;
      // small offsets make the black keys sit like on a real keyboard
      const off = { 1: -0.1, 3: 0.1, 6: -0.12, 8: 0, 10: 0.12 }[pc(n)] * bw;
      keys.set(n, { x: wi * ww - bw / 2 + off, w: bw, black: true });
    } else {
      keys.set(n, { x: wi * ww, w: ww, black: false });
      wi++;
    }
  }
  return { keys, ww };
}

const clampNote = (n) => Math.max(KB_LOW, Math.min(KB_HIGH, n));

export class KeysView {
  constructor(canvas, { onPress, onRelease }) {
    this.canvas = canvas;
    this.onPress = onPress;
    this.onRelease = onRelease;
    this.pointerNote = null;
    canvas.addEventListener("pointerdown", (e) => {
      canvas.setPointerCapture(e.pointerId);
      this.pointer(e);
    });
    canvas.addEventListener("pointermove", (e) => { if (e.buttons) this.pointer(e); });
    const up = () => { if (this.pointerNote != null) this.onRelease(this.pointerNote); this.pointerNote = null; };
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
  }

  noteAt(x, y) {
    const { keys } = keyLayout(this.canvas.clientWidth);
    const h = this.canvas.clientHeight;
    if (y < h * 0.62) {
      for (const [n, k] of keys) if (k.black && x >= k.x && x < k.x + k.w) return n;
    }
    for (const [n, k] of keys) if (!k.black && x >= k.x && x < k.x + k.w) return n;
    return null;
  }

  pointer(e) {
    const r = this.canvas.getBoundingClientRect();
    const n = this.noteAt(e.clientX - r.left, e.clientY - r.top);
    if (n === this.pointerNote) return;
    if (this.pointerNote != null) this.onRelease(this.pointerNote);
    this.pointerNote = n;
    if (n != null) {
      const vel = Math.round(60 + 60 * Math.min(1, (e.clientY - r.top) / r.height));
      this.onPress(n, vel);
    }
  }

  /** state: { held: Map(note → {vel}), sustained: Set, scale: Set of pcs, ghost: Set of pcs, flats } */
  draw(state) {
    const { ctx, w, h } = fitCanvas(this.canvas);
    const { keys } = keyLayout(w);
    ctx.clearRect(0, 0, w, h);
    const bh = h * 0.62;
    const lit = (n) => state.held.get(n) || (state.sustained.has(n) ? { vel: 50, sustained: true } : null);

    for (const pass of [false, true]) {
      for (const [n, k] of keys) {
        if (k.black !== pass) continue;
        const on = lit(n);
        const kh = k.black ? bh : h;
        const x = k.x + 1, y = 0, kw = k.w - 2;
        ctx.save();
        if (on) {
          ctx.shadowColor = pcColor(n, 60);
          ctx.shadowBlur = 18 + on.vel / 6;
          const g = ctx.createLinearGradient(0, 0, 0, kh);
          g.addColorStop(0, pcColor(n, k.black ? 45 : 70, 95, on.sustained ? 0.55 : 1));
          g.addColorStop(1, pcColor(n, k.black ? 30 : 55, 95, on.sustained ? 0.55 : 1));
          ctx.fillStyle = g;
        } else if (k.black) {
          const g = ctx.createLinearGradient(0, 0, 0, kh);
          g.addColorStop(0, "#1a1c28"); g.addColorStop(1, "#0b0c12");
          ctx.fillStyle = g;
        } else {
          const g = ctx.createLinearGradient(0, 0, 0, kh);
          g.addColorStop(0, "#d9dcf0"); g.addColorStop(1, "#f6f7ff");
          ctx.fillStyle = g;
        }
        roundRect(ctx, x, y, kw, kh, k.black ? 3 : 5);
        ctx.fill();
        ctx.restore();

        // scale dot and suggestion ghost
        const cx = x + kw / 2;
        if (state.ghost?.has(pc(n))) {
          ctx.strokeStyle = pcColor(n, 60, 95, 0.9);
          ctx.lineWidth = 2;
          roundRect(ctx, x + 1, y + 1, kw - 2, kh - 2, 4);
          ctx.stroke();
        }
        if (state.scale?.has(pc(n)) && !on) {
          ctx.fillStyle = pcColor(n, 55, 90, k.black ? 0.95 : 0.85);
          ctx.beginPath();
          ctx.arc(cx, kh - (k.black ? 8 : 26), k.black ? 2.5 : 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
        if (!k.black && pc(n) === 0) {
          ctx.fillStyle = n === 60 ? "#7a5cff" : "#8a8fae";
          ctx.font = `${n === 60 ? 700 : 600} 10px Inter, system-ui, sans-serif`;
          ctx.textAlign = "center";
          ctx.fillText(noteName(n), cx, h - 9);
        }
      }
    }
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.closePath();
}

export class RollView {
  constructor(canvas) {
    this.canvas = canvas;
    this.notes = [];       // { note, vel, start, end }
    this.particles = [];
    this.pulses = [];      // drum hits
    this.speed = 90;       // px per second (knob 1)
    this.glow = 0.6;       // 0–1 (knob 6)
    this.sparkle = 0.6;    // 0–1 (knob 7)
    this.shimmer = 0;      // 0–1 (mod wheel)
  }

  start(note, vel, t) {
    this.notes.push({ note, vel, start: t, end: null });
    const n = Math.round(4 + this.sparkle * 22 * (vel / 127));
    for (let i = 0; i < n; i++) {
      this.particles.push({
        note, x: null, y: 0, vx: (Math.random() - 0.5) * 120, vy: -(80 + Math.random() * 220) * (0.5 + vel / 127),
        life: 1, decay: 0.6 + Math.random() * 0.9, size: 1 + Math.random() * 2.4,
      });
    }
    if (this.notes.length > 600) this.notes.splice(0, this.notes.length - 600);
  }

  end(note, t) {
    for (let i = this.notes.length - 1; i >= 0; i--) {
      if (this.notes[i].note === note && this.notes[i].end == null) { this.notes[i].end = t; break; }
    }
  }

  endAll(t) { for (const n of this.notes) if (n.end == null) n.end = t; }

  pulse(hue, vel, t) { this.pulses.push({ hue, vel, t }); }

  draw(now, dt) {
    const { ctx, w, h } = fitCanvas(this.canvas);
    const { keys, ww } = keyLayout(w);
    ctx.clearRect(0, 0, w, h);

    // lanes: a faint line at every C, a brighter one at middle C
    for (const [n, k] of keys) {
      if (pc(n) !== 0) continue;
      ctx.fillStyle = n === 60 ? "rgba(122,92,255,0.22)" : "rgba(120,140,255,0.07)";
      ctx.fillRect(k.x, 0, 1, h);
    }

    // drum pulses from the bottom
    this.pulses = this.pulses.filter((p) => now - p.t < 0.6);
    for (const p of this.pulses) {
      const a = 1 - (now - p.t) / 0.6;
      const g = ctx.createRadialGradient(w / 2, h, 0, w / 2, h, w * 0.6 * (0.6 + (now - p.t)));
      g.addColorStop(0, `hsla(${p.hue},95%,60%,${0.22 * a * (p.vel / 127)})`);
      g.addColorStop(1, "hsla(0,0%,0%,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }

    // note trails
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    this.notes = this.notes.filter((n) => n.end == null || (now - n.end) * this.speed < h + 40);
    for (const n of this.notes) {
      const k = keys.get(Math.max(KB_LOW, Math.min(KB_HIGH, n.note)));
      if (!k) continue;
      const top = h - (now - n.start) * this.speed;
      const bottom = n.end == null ? h : h - (now - n.end) * this.speed;
      const bw = k.black ? k.w : ww * 0.78;
      const x = k.x + (k.w - bw) / 2 + (this.shimmer ? Math.sin(now * 14 + n.note) * this.shimmer * 3 : 0);
      const v = n.vel / 127;
      const held = n.end == null;
      const g = ctx.createLinearGradient(0, top, 0, bottom);
      g.addColorStop(0, pcColor(n.note, 70, 95, 0.15 + 0.35 * v));
      g.addColorStop(1, pcColor(n.note, held ? 70 : 60, 95, 0.55 + 0.45 * v));
      ctx.shadowColor = pcColor(n.note, 60);
      ctx.shadowBlur = (6 + 26 * v) * this.glow * (held ? 1.3 : 1);
      ctx.fillStyle = g;
      roundAll(ctx, x, Math.max(top, -10), bw, Math.max(2, bottom - Math.max(top, -10)), Math.min(6, bw / 2));
      ctx.fill();
    }

    // particles
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const p of this.particles) {
      const k = keys.get(Math.max(KB_LOW, Math.min(KB_HIGH, p.note)));
      if (p.x == null) p.x = k ? k.x + k.w / 2 : w / 2;
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 60 * dt; p.life -= p.decay * dt;
      ctx.fillStyle = pcColor(p.note, 75, 95, Math.max(0, p.life));
      ctx.shadowColor = pcColor(p.note, 60);
      ctx.shadowBlur = 10 * this.glow;
      ctx.beginPath();
      ctx.arc(p.x, h + p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // fade at the top
    const fade = ctx.createLinearGradient(0, 0, 0, 60);
    fade.addColorStop(0, "rgba(13,15,24,1)");
    fade.addColorStop(1, "rgba(13,15,24,0)");
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, w, 60);
    ctx.globalCompositeOperation = "source-over";
  }
}

function roundAll(ctx, x, y, w, h, r) {
  r = Math.min(r, h / 2, w / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export { clampNote };

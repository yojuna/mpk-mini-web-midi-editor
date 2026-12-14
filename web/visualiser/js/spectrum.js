// Spectrum and spectrogram of the synth output, on a logarithmic (piano-key) frequency axis.

import { fitCanvas } from "./stage.js";
import { noteFreq, freqToMidi, noteName, pc, pcColor } from "./theory.js";

const F_MIN = 27.5;   // A0
const F_MAX = 8372;   // C9
const LMIN = Math.log2(F_MIN), LMAX = Math.log2(F_MAX);
const fx = (f, w) => ((Math.log2(f) - LMIN) / (LMAX - LMIN)) * w;
const xf = (x, w) => 2 ** (LMIN + (x / w) * (LMAX - LMIN));

// "Magma"-like colour map for the spectrogram
const STOPS = [[0, 0, 0, 4], [0.15, 28, 16, 68], [0.35, 100, 26, 128], [0.55, 196, 54, 108], [0.75, 251, 136, 97], [1, 252, 253, 191]];
const COLORMAP = (() => {
  const out = new Uint8ClampedArray(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let j = 0;
    while (j < STOPS.length - 2 && t > STOPS[j + 1][0]) j++;
    const [t0, r0, g0, b0] = STOPS[j], [t1, r1, g1, b1] = STOPS[j + 1];
    const u = (t - t0) / (t1 - t0);
    out[i * 3] = r0 + (r1 - r0) * u; out[i * 3 + 1] = g0 + (g1 - g0) * u; out[i * 3 + 2] = b0 + (b1 - b0) * u;
  }
  return out;
})();

export class SpectrumView {
  constructor(specCanvas, gramCanvas) {
    this.spec = specCanvas;
    this.gram = gramCanvas;
    this.data = null;
    this.gain = 0.5; // knob 8: 0–1
    this.gramImg = null;
  }

  /** Reads the analyser; returns the frequency data in dB, or null without sound */
  read(analyser) {
    if (!analyser) return null;
    if (!this.data || this.data.length !== analyser.frequencyBinCount) this.data = new Float32Array(analyser.frequencyBinCount);
    analyser.getFloatFrequencyData(this.data);
    this.rate = analyser.context.sampleRate;
    this.minDb = analyser.minDecibels;
    this.maxDb = analyser.maxDecibels;
    return this.data;
  }

  level(db) {
    const lo = this.minDb + 10 - this.gain * 25;
    return Math.max(0, Math.min(1, (db - lo) / (this.maxDb - lo)));
  }

  /** dB at a frequency (interpolated between bins) */
  at(f) {
    const bin = (f * this.data.length * 2) / this.rate;
    const i = Math.floor(bin), u = bin - i;
    const a = this.data[i] ?? -200, b = this.data[i + 1] ?? a;
    return a + (b - a) * u;
  }

  drawSpectrum(held, analyser) {
    const { ctx, w, h } = fitCanvas(this.spec);
    ctx.clearRect(0, 0, w, h);
    const axis = 18;
    const ph = h - axis;

    // piano-key axis: shade the black keys, label every C
    for (let n = 21; n <= 120; n++) {
      const x0 = fx(noteFreq(n - 0.5), w), x1 = fx(noteFreq(n + 0.5), w);
      if ([1, 3, 6, 8, 10].includes(pc(n))) { ctx.fillStyle = "rgba(255,255,255,0.025)"; ctx.fillRect(x0, 0, x1 - x0, ph); }
      if (pc(n) === 0) {
        ctx.fillStyle = "rgba(120,140,255,0.12)";
        ctx.fillRect(fx(noteFreq(n), w), 0, 1, ph);
        ctx.fillStyle = n === 60 ? "#a48cff" : "#6f7598";
        ctx.font = "600 10px Inter, system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(noteName(n), fx(noteFreq(n), w), h - 5);
      }
    }

    // fundamentals of the notes being played
    for (const n of held) {
      const x = fx(noteFreq(n), w);
      ctx.fillStyle = pcColor(n, 60, 95, 0.35);
      ctx.fillRect(x - 1, 0, 2, ph);
    }

    const data = this.read(analyser);
    if (!data) {
      ctx.fillStyle = "#6f7598";
      ctx.font = "13px Inter, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Start with sound to see the spectrum", w / 2, ph / 2);
      return;
    }

    // curve
    ctx.beginPath();
    ctx.moveTo(0, ph);
    const pts = [];
    for (let x = 0; x <= w; x += 1.5) {
      const y = ph - this.level(this.at(xf(x, w))) * (ph - 6);
      pts.push([x, y]);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, ph);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, 0, w, 0);
    for (let i = 0; i <= 12; i++) g.addColorStop(i / 12, `hsla(${(200 + i * 30) % 360},95%,60%,0.35)`);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    const gl = ctx.createLinearGradient(0, 0, w, 0);
    for (let i = 0; i <= 12; i++) gl.addColorStop(i / 12, `hsla(${(200 + i * 30) % 360},95%,70%,1)`);
    ctx.strokeStyle = gl;
    ctx.lineWidth = 1.6;
    ctx.shadowColor = "rgba(106,240,255,0.6)";
    ctx.shadowBlur = 8;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // label the strongest peaks with their nearest note and how far off it is (cents)
    const peaks = [];
    for (let i = 2; i < data.length - 2; i++) {
      const f = (i * this.rate) / (data.length * 2);
      if (f < F_MIN || f > F_MAX) continue;
      if (data[i] > data[i - 1] && data[i] >= data[i + 1] && data[i] > data[i - 2] && data[i] >= data[i + 2] && this.level(data[i]) > 0.35) {
        // parabolic interpolation for a finer frequency
        const a = data[i - 1], b = data[i], c = data[i + 1];
        const d = (a - c) / (2 * (a - 2 * b + c) || 1);
        peaks.push({ f: ((i + d) * this.rate) / (data.length * 2), db: b });
      }
    }
    peaks.sort((p, q) => q.db - p.db);
    const placed = [];
    ctx.font = "600 10px JetBrains Mono, ui-monospace, monospace";
    ctx.textAlign = "center";
    for (const p of peaks.slice(0, 14)) {
      const x = fx(p.f, w);
      if (placed.some((px) => Math.abs(px - x) < 34)) continue;
      placed.push(x);
      const m = freqToMidi(p.f);
      const n = Math.round(m);
      const cents = Math.round((m - n) * 100);
      const y = ph - this.level(p.db) * (ph - 6) - 8;
      ctx.fillStyle = pcColor(n, 75);
      ctx.fillText(noteName(n), x, Math.max(10, y));
      if (Math.abs(cents) >= 8) {
        ctx.fillStyle = "#8a90b4";
        ctx.fillText(`${cents > 0 ? "+" : ""}${cents}¢`, x, Math.max(21, y + 11));
      }
    }
  }

  drawSpectrogram(analyser) {
    const c = this.gram;
    const { ctx, w, h } = fitCanvas(c);
    const dpr = c.width / Math.max(1, w);
    const W = c.width, H = c.height;
    if (!this.gramImg || this.gramImg.width !== W || this.gramImg.height !== H) {
      this.gramImg = new OffscreenCanvas(W, H);
      this.gramCtx = this.gramImg.getContext("2d");
      this.gramCtx.fillStyle = "#000004";
      this.gramCtx.fillRect(0, 0, W, H);
      this.column = this.gramCtx.createImageData(2, H);
    }
    const data = this.read(analyser);
    const g = this.gramCtx;
    // scroll left by 2 device pixels and draw a new column on the right (low notes at the bottom)
    g.drawImage(this.gramImg, -2, 0);
    if (data) {
      const col = this.column.data;
      for (let y = 0; y < H; y++) {
        const f = xf(H - 1 - y, H);
        const v = Math.round(this.level(this.at(f)) * 255);
        for (let x = 0; x < 2; x++) {
          const o = (y * 2 + x) * 4;
          col[o] = COLORMAP[v * 3]; col[o + 1] = COLORMAP[v * 3 + 1]; col[o + 2] = COLORMAP[v * 3 + 2]; col[o + 3] = 255;
        }
      }
      g.putImageData(this.column, W - 2, 0);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.gramImg, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // note labels on the left
    ctx.font = "600 10px Inter, system-ui, sans-serif";
    ctx.textAlign = "left";
    for (let n = 24; n <= 108; n += 12) {
      const y = h - 1 - fx(noteFreq(n), h);
      ctx.fillStyle = "rgba(255,255,255,0.12)";
      ctx.fillRect(0, y, w, 1);
      ctx.fillStyle = "#c9cdf0";
      ctx.fillText(noteName(n), 4, y - 3);
    }
  }
}

// Circle of fifths: 12 major keys outside, their relative minors inside. Shows the detected key and its
// neighbours, the notes being played, the chord as a shape, and arrows to the suggested next chords.

import { FIFTHS, pc, pcName, pcHue, pcColor, keyUsesFlats } from "./theory.js";

const NS = "http://www.w3.org/2000/svg";
const R_OUT = 190, R_MID = 135, R_IN = 88, R_DOTS = 70;
const el = (tag, attrs = {}, parent) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  parent?.appendChild(e);
  return e;
};
const angle = (i) => ((i * 30 - 90) * Math.PI) / 180;
const polar = (r, a) => [r * Math.cos(a), r * Math.sin(a)];

function arc(r0, r1, i) {
  const a0 = angle(i - 0.5), a1 = angle(i + 0.5);
  const [x0, y0] = polar(r1, a0), [x1, y1] = polar(r1, a1), [x2, y2] = polar(r0, a1), [x3, y3] = polar(r0, a0);
  return `M${x0},${y0} A${r1},${r1} 0 0 1 ${x1},${y1} L${x2},${y2} A${r0},${r0} 0 0 0 ${x3},${y3} Z`;
}

export class CircleView {
  constructor(svg, { onPickKey }) {
    this.svg = svg;
    this.onPickKey = onPickKey;
    svg.innerHTML = "";
    const defs = el("defs", {}, svg);
    const f = el("filter", { id: "glow", x: "-50%", y: "-50%", width: "200%", height: "200%" }, defs);
    el("feGaussianBlur", { stdDeviation: "3.5", result: "b" }, f);
    const m = el("feMerge", {}, f);
    el("feMergeNode", { in: "b" }, m);
    el("feMergeNode", { in: "SourceGraphic" }, m);
    const marker = el("marker", { id: "arrow", viewBox: "0 0 10 10", refX: "8", refY: "5", markerWidth: "6", markerHeight: "6", orient: "auto-start-reverse" }, defs);
    el("path", { d: "M0,0 L10,5 L0,10 z", fill: "#ff4fd8" }, marker);

    this.majorSegs = []; this.minorSegs = []; this.majorLabels = []; this.minorLabels = [];
    for (let i = 0; i < 12; i++) {
      const tonic = FIFTHS[i];
      const s = el("path", { d: arc(R_MID, R_OUT, i), class: "cf-seg" }, svg);
      s.addEventListener("click", () => this.onPickKey({ tonic, mode: "major" }));
      this.majorSegs.push(s);
      const t = el("path", { d: arc(R_IN, R_MID, i), class: "cf-seg" }, svg);
      t.addEventListener("click", () => this.onPickKey({ tonic: pc(tonic + 9), mode: "minor" }));
      this.minorSegs.push(t);
    }
    for (let i = 0; i < 12; i++) {
      const [x, y] = polar((R_MID + R_OUT) / 2, angle(i));
      this.majorLabels.push(el("text", { x, y, class: "cf-label major" }, svg));
      const [x2, y2] = polar((R_IN + R_MID) / 2, angle(i));
      this.minorLabels.push(el("text", { x: x2, y: y2, class: "cf-label minor" }, svg));
    }
    this.arrows = el("g", {}, svg);
    this.shape = el("polygon", { class: "cf-shape", points: "" }, svg);
    this.dots = el("g", {}, svg);
    this.dotEls = [];
    for (let i = 0; i < 12; i++) {
      const [x, y] = polar(R_DOTS, angle(i));
      this.dotEls.push(el("circle", { cx: x, cy: y, r: 3, class: "cf-dot", fill: "#3a3f5c" }, this.dots));
    }
    this.center = el("text", { x: 0, y: -6, class: "cf-center", "font-size": "26" }, svg);
    this.centerSub = el("text", { x: 0, y: 20, class: "cf-center", "font-size": "11", fill: "#8a90b4" }, svg);
    this.update({});
  }

  /** { key, chord, pcs (Set of pitch classes being played), suggestions } */
  update({ key, chord, pcs = new Set(), suggestions = [], flats = false }) {
    const keyIdx = key ? FIFTHS.indexOf(key.mode === "major" ? key.tonic : pc(key.tonic + 3)) : -1;
    const near = (i) => keyIdx >= 0 && [0, 1, 11].includes((i - keyIdx + 12) % 12);
    const f = keyUsesFlats(key) || flats;
    for (let i = 0; i < 12; i++) {
      const tonic = FIFTHS[i];
      const hue = pcHue(tonic);
      const inKey = near(i);
      const isTonic = i === keyIdx;
      const majTonic = isTonic && key.mode === "major", minTonic = isTonic && key.mode === "minor";
      this.majorSegs[i].setAttribute("fill", `hsla(${hue},85%,${majTonic ? 55 : inKey ? 32 : 14}%,${majTonic ? 0.95 : inKey ? 0.85 : 0.7})`);
      this.minorSegs[i].setAttribute("fill", `hsla(${hue},70%,${minTonic ? 50 : inKey ? 24 : 10}%,${minTonic ? 0.95 : inKey ? 0.85 : 0.7})`);
      this.majorSegs[i].setAttribute("filter", majTonic ? "url(#glow)" : "");
      this.minorSegs[i].setAttribute("filter", minTonic ? "url(#glow)" : "");
      // spell the outer ring with flats on the flat side
      const flatSide = i >= 6 && i !== 6 ? true : i === 6 ? f : false;
      this.majorLabels[i].textContent = pcName(tonic, flatSide);
      this.minorLabels[i].textContent = pcName(tonic + 9, flatSide) + "m";
      this.majorLabels[i].classList.toggle("in-key", inKey);
      this.minorLabels[i].classList.toggle("in-key", inKey);
    }

    // notes being played as glowing dots, chord as a shape joining them
    for (let i = 0; i < 12; i++) {
      const on = pcs.has(FIFTHS[i]);
      const d = this.dotEls[i];
      d.setAttribute("r", on ? 9 : 3);
      d.setAttribute("fill", on ? pcColor(FIFTHS[i], 62) : "#3a3f5c");
    }
    const idx = [...pcs].map((p) => FIFTHS.indexOf(p)).sort((a, b) => a - b);
    this.shape.setAttribute("points", idx.length >= 2 ? idx.map((i) => polar(R_DOTS, angle(i)).join(",")).join(" ") : "");
    if (chord?.root != null) this.shape.style.stroke = pcColor(chord.root, 65);

    this.center.textContent = chord?.symbol || (key ? pcName(key.tonic, f) + (key.mode === "minor" ? "m" : "") : "");
    this.center.setAttribute("fill", chord?.root != null ? pcColor(chord.root, 72) : "#e8ebff");
    this.centerSub.textContent = chord ? (key ? "" : chord.label || "") : key ? `key of ${pcName(key.tonic, f)} ${key.mode}` : "";

    // arrows from the chord to the first few suggestions
    this.arrows.innerHTML = "";
    if (chord?.root != null) {
      const ringPos = (root, minor) => FIFTHS.indexOf(minor ? pc(root + 3) : root);
      const from = ringPos(chord.root, chord.quality === "min" || chord.quality === "dim" || chord.quality === "hdim");
      const rFrom = chord.quality === "min" ? (R_IN + R_MID) / 2 : (R_MID + R_OUT) / 2;
      suggestions.filter((s) => s.kind === "common").slice(0, 3).forEach((s) => {
        const minor = s.quality === "min" || s.quality === "dim";
        const to = ringPos(s.root, minor);
        if (to === from && minor === (chord.quality === "min")) return;
        const rTo = minor ? (R_IN + R_MID) / 2 : (R_MID + R_OUT) / 2;
        const [x0, y0] = polar(rFrom * 0.86, angle(from));
        const [x1, y1] = polar(rTo * 0.86, angle(to));
        const mx = (x0 + x1) * 0.25, my = (y0 + y1) * 0.25;
        el("path", { d: `M${x0},${y0} Q${mx},${my} ${x1},${y1}`, class: "cf-arrow", stroke: pcColor(s.root, 65), "marker-end": "url(#arrow)" }, this.arrows);
      });
    }
  }
}

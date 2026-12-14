// MPK mini Plus Visualiser: MIDI in → sound (SpessaSynth + GeneralUser GS) → visuals and music theory.
// Nothing is ever sent to the keyboard.

import { MidiInput } from "./midi-input.js";
import { Sound, fetchSoundBank } from "./sound.js";
import { KeysView, RollView } from "./stage.js";
import { SpectrumView } from "./spectrum.js";
import { CircleView } from "./circle.js";
import {
  detectChord, KeyTracker, analyseChord, suggestNext, keyName, keyUsesFlats, rootUsesFlats, scalePcs,
  noteName, pcName, pcColor, pcHue, pc,
} from "./theory.js";

const $ = (id) => document.getElementById(id);
const now = () => performance.now() / 1000;
const DRUM_CH = 9;

// GM drum names for the pads' default notes (36–51)
const DRUMS = {
  35: "Kick 2", 36: "Kick", 37: "Side stick", 38: "Snare", 39: "Clap", 40: "Snare 2", 41: "Low floor tom", 42: "Closed hat",
  43: "High floor tom", 44: "Pedal hat", 45: "Low tom", 46: "Open hat", 47: "Low-mid tom", 48: "Hi-mid tom", 49: "Crash",
  50: "High tom", 51: "Ride", 52: "China", 53: "Ride bell", 54: "Tambourine", 55: "Splash", 56: "Cowbell", 57: "Crash 2",
};
// Knobs (MPK mini Plus default CCs 70–77). Sound knobs are passed to the synth, visual knobs are not.
const KNOBS = [
  { cc: 70, name: "Trail speed", kind: "visual", value: 50 },
  { cc: 71, name: "Resonance", kind: "sound", value: 64 },
  { cc: 72, name: "Release", kind: "sound", value: 64 },
  { cc: 73, name: "Attack", kind: "sound", value: 64 },
  { cc: 74, name: "Brightness", kind: "sound", value: 64 },
  { cc: 75, name: "Glow", kind: "visual", value: 80 },
  { cc: 76, name: "Sparkle", kind: "visual", value: 80 },
  { cc: 77, name: "Spectrum gain", kind: "visual", value: 64 },
];
const VISUAL_CCS = new Set(KNOBS.filter((k) => k.kind === "visual").map((k) => k.cc));
// Computer keyboard: one octave and a bit, from the current octave's C
const COMPUTER_KEYS = { a: 0, w: 1, s: 2, e: 3, d: 4, f: 5, t: 6, g: 7, y: 8, h: 9, u: 10, j: 11, k: 12, o: 13, l: 14, p: 15, ";": 16 };

class App {
  constructor() {
    this.held = new Map();        // note → { vel, ch, preview }
    this.sustained = new Set();
    this.sustain = false;
    this.keysCh = 0;
    this.program = 0;
    this.keyTracker = new KeyTracker();
    this.lockedKey = null;
    this.key = null;
    this.chord = null;
    this.lastChord = null;
    this.history = [];
    this.pending = null;
    this.ghost = null;
    this.octave = 60;
    this.view = "spectrum";

    this.sound = new Sound();
    this.roll = new RollView($("roll"));
    this.keys = new KeysView($("keys"), {
      onPress: (n, v) => this.localOn(n, v),
      onRelease: (n) => this.localOff(n),
    });
    this.spectrum = new SpectrumView($("spectrum"), $("spectrogram"));
    this.circle = new CircleView($("circle"), { onPickKey: (k) => this.pickKey(k) });
    this.midi = new MidiInput({ onMessage: (d) => this.onMidi(d), onStatus: (s) => this.onMidiStatus(s) });

    this.buildPads();
    this.buildKnobs();
    this.bindUi();
    this.analyse();
    this.loadBank();
    this.last = now();
    requestAnimationFrame(() => this.frame());
  }

  // ---------- Start ----------

  loadBank() {
    this.bankPromise = fetchSoundBank((got, total) => {
      const mb = (b) => (b / 1048576).toFixed(1);
      $("loadBar").style.width = total ? `${(100 * got) / total}%` : "50%";
      $("loadText").textContent = total ? `Loading sounds… ${mb(got)} / ${mb(total)} MB` : `Loading sounds… ${mb(got)} MB`;
    }).then((buf) => {
      $("loadBar").style.width = "100%";
      $("loadText").textContent = "Sounds ready: GeneralUser GS (128 General MIDI instruments, variations and drum kits)";
      return buf;
    }).catch((err) => {
      $("loadText").textContent = `Couldn't load the sounds (${err.message}). You can still start without sound.`;
      return null;
    });
  }

  async start(withSound) {
    $("startOverlay").hidden = true;
    this.midi.connect();
    this.setMuted(!withSound);
    const buf = await this.bankPromise;
    if (!buf) { $("instrument").innerHTML = "<option>No sounds</option>"; return; }
    try {
      $("instrument").innerHTML = "<option>Starting synth…</option>";
      await this.sound.start(buf);
      this.sound.setVolume($("volume").value / 100);
      this.sound.setMuted(this.muted);
      this.fillInstruments();
      this.applyProgram(0);
      this.applyReverb();
      for (const k of KNOBS) if (k.kind === "sound") this.sound.controller(this.keysCh, k.cc, k.value);
    } catch (err) {
      console.error(err);
      $("instrument").innerHTML = `<option>Sound failed: ${err.message}</option>`;
    }
  }

  fillInstruments() {
    const sel = $("instrument");
    const list = this.sound.instruments();
    sel.innerHTML = list.map((p) => `<option value="${p.program}">${p.program + 1}. ${p.name}</option>`).join("");
    sel.disabled = false;
    sel.value = String(this.program);
  }

  applyProgram(program) {
    this.program = program;
    for (let ch = 0; ch < 15; ch++) if (ch !== DRUM_CH) this.sound.programChange(ch, program);
    this.sound.warmUp(program);
    $("instrument").value = String(program);
  }

  applyReverb() {
    const v = Number($("reverb").value);
    for (let ch = 0; ch < 15; ch++) this.sound.controller(ch, 91, v);
  }

  setMuted(m) {
    this.muted = m;
    this.sound.setMuted(m);
    const b = $("soundToggle");
    b.textContent = m ? "🔇 Muted" : "🔊 Sound";
    b.classList.toggle("off", m);
  }

  // ---------- MIDI ----------

  onMidiStatus(s) {
    $("midiPill").classList.toggle("on", s.ok);
    $("midiStatus").textContent = s.text;
    if (s.inputs) {
      const sel = $("midiInput");
      sel.innerHTML = '<option value="">No MIDI input</option>' +
        s.inputs.map((i) => `<option value="${i.id}">${i.name.replace(/</g, "&lt;")}</option>`).join("");
      sel.value = s.selected;
    }
  }

  onMidi(data) {
    const st = data[0];
    if (st >= 0xF0) return; // clock, SysEx: not used
    const type = st & 0xF0, ch = st & 0x0F;
    this.flashRx();
    const isVisualKnob = type === 0xB0 && VISUAL_CCS.has(data[1]);
    if (!isVisualKnob) this.sound.send(data);
    if (type === 0x90 && data[2] > 0) {
      if (ch === DRUM_CH) this.padHit(data[1], data[2]);
      else { this.keysCh = ch; this.noteOn(data[1], data[2], ch); }
    } else if (type === 0x80 || (type === 0x90 && data[2] === 0)) {
      if (ch !== DRUM_CH) this.noteOff(data[1]);
    } else if (type === 0xB0) {
      this.onCC(data[1], data[2], ch);
    } else if (type === 0xC0 && ch !== DRUM_CH) {
      this.program = data[1];
      $("instrument").value = String(data[1]);
    }
  }

  onCC(cc, v, ch) {
    if (cc === 64) {
      this.sustain = v >= 64;
      if (!this.sustain) { for (const n of this.sustained) this.roll.end(n, now()); this.sustained.clear(); this.queueAnalyse(); }
    } else if (cc === 1) {
      this.roll.shimmer = v / 127;
    } else if (cc === 123 || cc === 120) {
      this.held.clear(); this.sustained.clear(); this.roll.endAll(now()); this.queueAnalyse();
    }
    const k = KNOBS.find((x) => x.cc === cc);
    if (k) { k.value = v; this.applyKnob(k); }
  }

  flashRx() {
    const p = $("midiPill");
    p.classList.add("rx");
    clearTimeout(this.rxTimer);
    this.rxTimer = setTimeout(() => p.classList.remove("rx"), 90);
  }

  // ---------- Notes ----------

  noteOn(note, vel, ch, preview = false) {
    const t = now();
    this.sustained.delete(note);
    this.held.set(note, { vel, ch, preview });
    if (!preview) this.keyTracker.add(note, vel, t);
    this.roll.start(note, vel, t);
    this.queueAnalyse();
  }

  noteOff(note) {
    if (!this.held.has(note)) return;
    this.held.delete(note);
    if (this.sustain) { this.sustained.add(note); } else this.roll.end(note, now());
    this.queueAnalyse();
  }

  localOn(note, vel) {
    this.sound.noteOn(this.keysCh, note, vel);
    this.noteOn(note, vel, this.keysCh);
  }

  localOff(note) {
    this.sound.noteOff(this.keysCh, note);
    this.noteOff(note);
  }

  playChord(s) {
    s.notes.forEach((n) => { this.sound.noteOn(this.keysCh, n, 88); this.noteOn(n, 88, this.keysCh, true); });
    setTimeout(() => s.notes.forEach((n) => { this.sound.noteOff(this.keysCh, n); this.noteOff(n); }), 900);
  }

  // ---------- Pads ----------

  buildPads() {
    const wrap = $("pads");
    this.padEls = new Map();
    // MPC layout: pad 13–16 on top … pad 1–4 at the bottom
    for (const row of [3, 2, 1, 0]) {
      for (let c = 0; c < 4; c++) {
        const i = row * 4 + c, note = 36 + i;
        const d = document.createElement("div");
        d.className = "vz-pad";
        d.innerHTML = `<span>${i < 8 ? "A" : "B"}${(i % 8) + 1}</span><b>${DRUMS[note] || noteName(note)}</b>`;
        d.addEventListener("pointerdown", () => { this.sound.noteOn(DRUM_CH, note, 110); this.padHit(note, 110); });
        wrap.appendChild(d);
        this.padEls.set(note, d);
      }
    }
  }

  padHit(note, vel) {
    const hue = ((note - 36) * 47 + 190) % 360;
    this.roll.pulse(hue, vel, now());
    const d = this.padEls.get(note);
    if (!d) return;
    d.classList.add("hit");
    d.style.background = `hsla(${hue},95%,55%,${0.35 + 0.6 * (vel / 127)})`;
    d.style.boxShadow = `0 0 ${10 + vel / 5}px hsla(${hue},95%,60%,0.8)`;
    clearTimeout(d._t);
    d._t = setTimeout(() => { d.classList.remove("hit"); d.style.background = ""; d.style.boxShadow = ""; }, 120);
  }

  // ---------- Knobs ----------

  buildKnobs() {
    const wrap = $("knobs");
    this.knobEls = [];
    KNOBS.forEach((k, i) => {
      const d = document.createElement("div");
      d.className = "vz-knob";
      d.title = `Knob ${i + 1} (CC ${k.cc}): ${k.name} — ${k.kind === "sound" ? "changes the sound" : "changes the visuals"}`;
      d.innerHTML = `<svg viewBox="-22 -22 44 44"><circle r="17" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="4"
        stroke-dasharray="80 107" transform="rotate(135)"/><circle class="arc" r="17" fill="none" stroke-width="4" stroke-linecap="round"
        transform="rotate(135)"/><text y="4" text-anchor="middle" font-size="10" fill="#e8ebff" font-weight="700">K${i + 1}</text></svg>
        <b>${k.name}</b>${k.kind === "sound" ? "sound" : "visual"}`;
      wrap.appendChild(d);
      this.knobEls.push(d.querySelector(".arc"));
      this.applyKnob(k);
    });
  }

  applyKnob(k) {
    const i = KNOBS.indexOf(k);
    const v = k.value / 127;
    const arc = this.knobEls?.[i];
    if (arc) {
      arc.setAttribute("stroke-dasharray", `${80 * v} 200`);
      arc.setAttribute("stroke", `hsl(${190 + i * 22},95%,62%)`);
    }
    if (k.cc === 70) this.roll.speed = 30 + v * 300;
    if (k.cc === 75) this.roll.glow = v;
    if (k.cc === 76) this.roll.sparkle = v;
    if (k.cc === 77) this.spectrum.gain = v;
  }

  // ---------- Analysis ----------

  queueAnalyse() {
    if (this.analyseQueued) return;
    this.analyseQueued = true;
    requestAnimationFrame(() => { this.analyseQueued = false; this.analyse(); });
  }

  currentNotes() {
    return [...this.held.keys(), ...this.sustained].sort((a, b) => a - b);
  }

  pickKey(k) {
    const same = this.lockedKey && this.lockedKey.tonic === k.tonic && this.lockedKey.mode === k.mode;
    this.lockedKey = same ? null : k;
    this.updateKey(true);
    this.analyse();
  }

  updateKey(force = false) {
    const est = this.keyTracker.estimate();
    const k = this.lockedKey || (est && est.confidence > 0.15 ? est : null);
    const changed = !this.key || !k || k.tonic !== this.key.tonic || k.mode !== this.key.mode;
    if (!changed && !force) { this.updateKeyMeter(est); return false; }
    this.key = k ? { tonic: k.tonic, mode: k.mode } : null;
    this.updateKeyMeter(est);
    $("keyName").textContent = this.key ? keyName(this.key) : "listening…";
    $("keyLock").textContent = this.lockedKey ? "🔒 Locked" : "Auto";
    $("keyLock").classList.toggle("locked", !!this.lockedKey);
    this.renderHistory();
    return true;
  }

  updateKeyMeter(est) {
    $("keyMeter").style.width = this.lockedKey ? "100%" : `${Math.round(100 * (est?.confidence || 0))}%`;
  }

  analyse() {
    if (!this.key) this.updateKey();
    const notes = this.currentNotes();
    const flats = keyUsesFlats(this.key);
    let chord = detectChord(notes, flats);
    if (chord && !flats && rootUsesFlats(this.key, chord.root)) chord = detectChord(notes, true); // B♭ in C, not A♯
    this.chord = chord;
    const shown = chord || this.lastChord;
    const a = chord?.type === "chord" ? analyseChord(chord, this.key) : null;

    // Now playing
    const name = $("chordName");
    name.textContent = chord ? chord.symbol : "—";
    name.style.color = chord ? pcColor(chord.root, 72) : "";
    name.style.textShadow = chord ? `0 0 24px ${pcColor(chord.root, 60, 95, 0.55)}` : "";
    $("chordLabel").textContent = chord
      ? chord.type === "chord" ? `${chord.label}${chord.inversion !== "root position" ? ` · ${chord.inversion}` : ""}` : chord.label
      : this.lastChord ? `last: ${this.lastChord.symbol}` : "Play some notes";
    $("chordRoman").textContent = a ? a.roman : "";
    $("chordFunction").textContent = a ? a.function : "";
    $("noteList").innerHTML = notes.map((n) =>
      `<span class="vz-note" style="background:${pcColor(n, 66)};box-shadow:0 0 12px ${pcColor(n, 60, 95, 0.6)}">${noteName(n, flats)}</span>`).join("");

    // Scale
    const pcsNow = new Set(notes.map(pc));
    $("scaleNotes").innerHTML = this.key ? scalePcs(this.key).map((p) =>
      `<span class="${pcsNow.has(p) ? "on" : ""}" style="${pcsNow.has(p) ? `background:${pcColor(p, 66)}` : ""}">${pcName(p, flats)}</span>`).join("") : "";

    // Progression history: a chord counts once it has been held for a moment
    clearTimeout(this.pendingTimer);
    if (chord?.type === "chord" && chord.symbol !== this.history.at(-1)?.symbol) {
      this.pendingTimer = setTimeout(() => this.commitChord(chord), 180);
    }
    if (chord?.type === "chord") this.lastChord = chord;

    // Suggestions
    const sugg = suggestNext(shown, this.key);
    this.renderSuggestions(sugg);
    this.circle.update({ key: this.key, chord: shown, pcs: pcsNow, suggestions: sugg, flats });
  }

  commitChord(chord) {
    this.history.push(chord);
    if (this.history.length > 12) this.history.shift();
    this.renderHistory();
  }

  // Roman numerals follow the current key, so earlier chords are re-labelled when the key becomes clear
  renderHistory() {
    $("history").innerHTML = this.history.map((h) => {
      const roman = analyseChord(h, this.key)?.roman || "";
      return `<span class="vz-hchord" style="border-color:${pcColor(h.root, 55, 90, 0.5)}"><b style="color:${pcColor(h.root, 72)}">${h.symbol}</b><i>${roman}</i></span>`;
    }).join("");
  }

  renderSuggestions(list) {
    const wrap = $("suggestions");
    const sig = list.map((s) => s.symbol).join() + (this.key ? keyName(this.key) : "");
    if (sig === this.sugSig) return;
    this.sugSig = sig;
    if (!list.length) {
      wrap.innerHTML = '<p class="vz-muted">Play a few notes or chords: once the key is clear, suggestions appear here.</p>';
      return;
    }
    wrap.innerHTML = "";
    for (const s of list) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "vz-sug";
      b.style.setProperty("--sug", pcColor(s.root, 66));
      b.innerHTML = `<b>${s.symbol}</b><span class="r">${s.roman}${s.kind === "colour" ? "<em>colour</em>" : ""}</span><small>${s.reason}</small>`;
      b.addEventListener("click", () => this.playChord(s));
      b.addEventListener("pointerenter", () => { this.ghost = new Set(s.pcs); });
      b.addEventListener("pointerleave", () => { this.ghost = null; });
      wrap.appendChild(b);
    }
  }

  // ---------- UI ----------

  bindUi() {
    $("startSound").addEventListener("click", () => this.start(true));
    $("startSilent").addEventListener("click", () => this.start(false));
    $("soundToggle").addEventListener("click", () => this.setMuted(!this.muted));
    $("volume").addEventListener("input", (e) => this.sound.setVolume(e.target.value / 100));
    $("reverb").addEventListener("input", () => this.applyReverb());
    $("instrument").addEventListener("change", (e) => this.applyProgram(Number(e.target.value)));
    $("midiInput").addEventListener("change", (e) => this.midi.select(e.target.value));
    $("keyLock").addEventListener("click", () => {
      if (this.lockedKey) this.lockedKey = null;
      else if (this.key) this.lockedKey = { ...this.key };
      this.updateKey(true);
      this.analyse();
    });
    $("keyName").addEventListener("dblclick", () => { this.keyTracker.reset(); this.lockedKey = null; this.key = null; this.updateKey(true); this.analyse(); });
    document.querySelectorAll(".vz-tab").forEach((t) => t.addEventListener("click", () => {
      document.querySelectorAll(".vz-tab").forEach((x) => x.classList.toggle("active", x === t));
      this.view = t.dataset.view;
      $("spectrum").hidden = this.view === "spectrogram";
      $("spectrogram").hidden = this.view === "spectrum";
      document.querySelector(".vz-spectrum").classList.toggle("both", this.view === "both");
    }));

    const down = new Set();
    window.addEventListener("keydown", (e) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || /input|select|textarea/i.test(e.target.tagName)) return;
      const k = e.key.toLowerCase();
      if (k === "z") { this.octave = Math.max(24, this.octave - 12); return; }
      if (k === "x") { this.octave = Math.min(96, this.octave + 12); return; }
      if (k === "m") { this.setMuted(!this.muted); return; }
      if (k in COMPUTER_KEYS && !down.has(k)) {
        down.add(k);
        this.localOn(this.octave + COMPUTER_KEYS[k], 96);
      }
    });
    window.addEventListener("keyup", (e) => {
      const k = e.key.toLowerCase();
      if (down.has(k)) { down.delete(k); this.localOff(this.octave + COMPUTER_KEYS[k]); }
    });
    window.addEventListener("blur", () => { for (const k of down) this.localOff(this.octave + COMPUTER_KEYS[k]); down.clear(); });
  }

  frame() {
    const t = now();
    const dt = Math.min(0.1, t - this.last);
    this.last = t;
    const notes = [...this.held.entries()].filter(([, h]) => !h.preview).map(([n]) => n);
    if (notes.length) this.keyTracker.hold(notes, dt, t);
    if (!this.lockedKey && (this.keyTimer = (this.keyTimer || 0) + dt) > 0.5) {
      this.keyTimer = 0;
      if (this.updateKey()) this.analyse();
    }
    this.roll.draw(t, dt);
    this.keys.draw({
      held: this.held, sustained: this.sustained,
      scale: this.key ? new Set(scalePcs(this.key)) : null,
      ghost: this.ghost,
    });
    const analyser = this.sound.ready ? this.sound.analyser : null;
    if (this.view !== "spectrogram") this.spectrum.drawSpectrum(this.currentNotes(), analyser);
    if (this.view !== "spectrum") this.spectrum.drawSpectrogram(analyser);
    requestAnimationFrame(() => this.frame());
  }
}

window.vizApp = new App();

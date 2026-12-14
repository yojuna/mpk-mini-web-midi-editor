// Sound: SpessaSynth playing the GeneralUser GS sound bank, with an analyser on its output.
// The analyser sits before the volume, so the spectrum works with the sound muted too.

import { WorkletSynthesizer } from "../../vendor/spessasynth/spessasynth_lib.min.js";

export const SOUND_BANK_URL = new URL("../../soundfonts/GeneralUser-GS.sf3", import.meta.url).href;
const PROCESSOR_URL = new URL("../../vendor/spessasynth/spessasynth_processor.min.js", import.meta.url).href;
const WARMUP_CHANNEL = 15;

/** Download the sound bank, reporting progress (bytes loaded, expected total or 0). */
export async function fetchSoundBank(onProgress) {
  const res = await fetch(SOUND_BANK_URL);
  if (!res.ok) throw new Error(`sound bank: HTTP ${res.status}`);
  const total = Number(res.headers.get("content-length")) || 0;
  if (!res.body) return res.arrayBuffer();
  const reader = res.body.getReader();
  const chunks = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    got += value.length;
    onProgress?.(got, total);
  }
  const out = new Uint8Array(got);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out.buffer;
}

export class Sound {
  constructor() {
    this.ctx = null;
    this.synth = null;
    this.analyser = null;
    this.out = null;
    this.muted = false;
    this.volume = 0.8;
    this.ready = false;
  }

  /** Must be called from a click (browsers only start audio after a user gesture). */
  async start(bankBuffer) {
    this.ctx = new AudioContext({ latencyHint: "interactive" });
    await this.ctx.audioWorklet.addModule(PROCESSOR_URL);
    this.synth = new WorkletSynthesizer(this.ctx);
    await this.synth.soundBankManager.addSoundBank(bankBuffer, "main");
    await this.synth.isReady;
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 16384;
    this.analyser.smoothingTimeConstant = 0.55;
    this.analyser.minDecibels = -100;
    this.analyser.maxDecibels = -20;
    this.out = this.ctx.createGain();
    this.synth.connect(this.analyser);
    this.analyser.connect(this.out);
    this.out.connect(this.ctx.destination);
    this.applyGain();
    await this.ctx.resume();
    this.ready = true;
  }

  /** Instruments in bank 0 (General MIDI melodic sounds), by program number. */
  instruments() {
    const list = this.synth?.presetList || [];
    const byProg = new Map();
    for (const p of list) {
      if (p.isAnyDrums || p.bankMSB !== 0 || (p.bankLSB ?? 0) !== 0) continue;
      if (!byProg.has(p.program)) byProg.set(p.program, p.name);
    }
    return [...byProg.entries()].sort((a, b) => a[0] - b[0]).map(([program, name]) => ({ program, name }));
  }

  send(bytes) {
    if (this.ready) this.synth.sendMessage(bytes);
  }

  noteOn(ch, note, vel) { if (this.ready) this.synth.noteOn(ch, note, vel); }
  noteOff(ch, note) { if (this.ready) this.synth.noteOff(ch, note); }
  programChange(ch, program) { if (this.ready) this.synth.programChange(ch, program); }
  controller(ch, cc, value) { if (this.ready) this.synth.controllerChange(ch, cc, value); }
  allOff() { if (this.ready) this.synth.stopAll(); }

  /** Decode an instrument's samples before it is played, on a silent channel, so the first notes don't stutter. */
  warmUp(program) {
    if (!this.ready) return;
    const ch = WARMUP_CHANNEL;
    this.synth.programChange(ch, program);
    this.synth.controllerChange(ch, 7, 0);
    this.synth.controllerChange(ch, 11, 0);
    for (let n = 24; n <= 108; n += 3) this.synth.noteOn(ch, n, 1);
    setTimeout(() => { for (let n = 24; n <= 108; n += 3) this.synth.noteOff(ch, n); }, 60);
  }

  setVolume(v) { this.volume = v; this.applyGain(); }
  setMuted(m) { this.muted = m; this.applyGain(); }
  applyGain() {
    if (!this.out) return;
    this.out.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.03);
  }
}

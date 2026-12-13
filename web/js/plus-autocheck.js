// MPK mini Plus automatic checks.
// Each check writes a changed copy of the original Live program to the Live slot (slot 0, RAM),
// reads it back to confirm every byte, then confirms the meaning from what the keyboard does:
// the MIDI it sends when the owner presses something, or what its screen shows (owner clicks
// yes/no). At the end, or on Stop, the original Live program is written back and verified.
// Nothing is ever written to stored programs 1–8.

import { PLUS_OFFSETS } from "./plus-protocol.js";

const O = PLUS_OFFSETS;
const PAD = (n) => O.PADS_BASE + (n - 1) * O.PAD_STRIDE; // pad n (1-16) base offset
const KNOB = (n) => O.KNOBS_BASE + (n - 1) * O.KNOB_STRIDE;
const KEY_SLOT = (step, slot) => O.KEY_SEQ + ((step - 1) * O.KEY_SLOTS + (slot - 1)) * O.KEY_SLOT_BYTES;

function clearSequences(p) {
  p.fill(0, O.KEY_SEQ, O.DRUM_SEQ + O.DRUM_SEQ_LEN);
  p[23] = 0; // arp off: the arp and the sequencers can't run together
  p[25] = 2; // sequencer time division 1/8 (shared with the arp)
}

const isNoteOn = (b) => (b[0] & 0xF0) === 0x90 && b[2] > 0;
const isNoteOff = (b) => (b[0] & 0xF0) === 0x80 || ((b[0] & 0xF0) === 0x90 && b[2] === 0);
const isCC = (b) => (b[0] & 0xF0) === 0xB0;
const chan = (b) => (b[0] & 0x0F) + 1;

// Kinds: "midi" (wait for a matching message), "info" (record what arrives for a few seconds),
// "seq" (owner plays the sequence; analyse after it has run), "screen" (owner answers yes/no),
// "probe" (owner types what the screen shows).
export const PLUS_AUTO_CHECKS = [
  {
    id: "pad-note", title: "Pad 1 note (p+56)",
    mutate: (p) => { p[PAD(1)] = 41; },
    prompt: () => "Hit pad 1 (bank A) once.",
    match: (b, c) => isNoteOn(b) && b[1] === 41 && chan(b) === c.orig[17] + 1,
    describe: () => "note 41 on the pad channel",
  },
  {
    id: "pad-channel", title: "Pad MIDI channel (p+17)",
    mutate: (p) => { p[17] = 2; },
    prompt: () => "Hit pad 1 (bank A) once.",
    match: (b, c) => isNoteOn(b) && chan(b) === 3 && b[1] === c.orig[PAD(1)],
    describe: (c) => `note ${c.orig[PAD(1)]} on channel 3`,
  },
  {
    id: "pad-mode-cc", title: "Pad mode 2 = CC (p+59) and pad CC (p+57)",
    mutate: (p) => { p[PAD(1) + 3] = 2; p[PAD(1) + 1] = 20; },
    prompt: () => "Hit pad 1 (bank A) once.",
    match: (b, c) => isCC(b) && b[1] === 20 && chan(b) === c.orig[17] + 1,
    describe: () => "CC 20 on the pad channel",
  },
  {
    id: "pad-mode-pc", title: "Pad mode 1 = Program Change (p+59) and pad PC (p+58)",
    mutate: (p) => { p[PAD(1) + 3] = 1; p[PAD(1) + 2] = 5; },
    prompt: () => "Hit pad 1 (bank A) once.",
    match: (b, c) => (b[0] & 0xF0) === 0xC0 && b[1] === 5 && chan(b) === c.orig[17] + 1,
    describe: () => "Program Change 5 on the pad channel",
  },
  {
    id: "pad-at-chan", title: "Pad aftertouch 1 = Channel (p+18)",
    mutate: (p) => { p[18] = 1; },
    prompt: () => "Press pad 1 and keep pressing harder for a second.",
    match: (b, c) => (b[0] & 0xF0) === 0xD0 && chan(b) === c.orig[17] + 1,
    describe: () => "Channel Pressure (Dn) on the pad channel",
  },
  {
    id: "keys-channel", title: "Keys MIDI channel (p+19)",
    mutate: (p) => { p[19] = 4; },
    prompt: () => "Play any key.",
    match: (b) => isNoteOn(b) && chan(b) === 5,
    describe: () => "a note on channel 5",
  },
  {
    id: "octave", title: "Keyboard octave (p+20)",
    mutate: (p) => { p[20] = 5; p[21] = 12; },
    prompt: () => "Play the LOWEST key on the keyboard.",
    match: (b) => isNoteOn(b) && b[1] === 60,
    describe: () => "note 60 (octave +1: lowest key 48 → 60)",
  },
  {
    id: "transpose", title: "Transpose (p+21)",
    mutate: (p) => { p[20] = 4; p[21] = 14; },
    prompt: () => "Play the LOWEST key on the keyboard.",
    match: (b) => isNoteOn(b) && b[1] === 50,
    describe: () => "note 50 (centre octave 48, transpose +2)",
  },
  {
    id: "knob-cc", title: "Knob 1 CC (p+168)",
    mutate: (p) => { p[KNOB(1)] = 80; p[KNOB(1) + 3] = 0; },
    prompt: () => "Turn knob 1 a little.",
    match: (b) => isCC(b) && b[1] === 80,
    describe: () => "CC 80",
  },
  {
    id: "knob-relative", title: "Knob 1 mode 1 = Relative (p+171): what it sends", kind: "info",
    mutate: (p) => { p[KNOB(1) + 3] = 1; },
    prompt: () => "Turn knob 1 slowly to the RIGHT, then slowly to the LEFT.",
    match: (b, c) => isCC(b) && b[1] === c.orig[KNOB(1)],
    describe: (c) => `CC ${c.orig[KNOB(1)]} values (recorded for 6 s)`,
  },
  {
    id: "joy-x", title: "Joystick X 1CC on CC 20 (p+50, p+51)",
    mutate: (p) => { p[50] = 1; p[51] = 20; },
    prompt: () => "Push the joystick to the RIGHT.",
    match: (b) => isCC(b) && b[1] === 20,
    describe: () => "CC 20",
  },
  {
    id: "joy-y", title: "Joystick Y 1CC on CC 21 (p+53, p+54)",
    mutate: (p) => { p[53] = 1; p[54] = 21; },
    prompt: () => "Push the joystick UP.",
    match: (b) => isCC(b) && b[1] === 21,
    describe: () => "CC 21",
  },
  {
    id: "seq-length", title: "Key sequence note length (3rd byte)", kind: "seq",
    mutate: (p) => {
      clearSequences(p);
      p.set([60, 100, 1], KEY_SLOT(1, 1)); // step 1: C4, length 1
      p.set([64, 100, 4], KEY_SLOT(5, 1)); // step 5: E4, length 4
    },
    prompt: () => "Press Seq Play/Stop. Let it play until the editor says it has enough, then press Seq Play/Stop again.",
    // The gate applies to the last step only, so length L lasts (L - 1 + gate) steps. Measure the step
    // from the onsets (E4 starts 4 steps after C4) and check E4 lasts 3 steps longer than C4.
    // First run (owner, 2026-12-13): C4 125 ms, E4 875 ms at 250 ms/step: exactly 3 steps longer.
    analyse: (notes) => {
      const span = (n) => {
        const on = notes.find(e => e.on && e.note === n);
        const off = on && notes.find(e => !e.on && e.note === n && e.t > on.t);
        return on && off ? { on: on.t, dur: off.t - on.t } : null;
      };
      const a = span(60), b = span(64);
      if (!a || !b) return { pass: false, detail: `missing notes (C4 ${a ? Math.round(a.dur) : "–"} ms, E4 ${b ? Math.round(b.dur) : "–"} ms)` };
      const step = (b.on - a.on) / 4;
      const extraSteps = (b.dur - a.dur) / step;
      return {
        pass: Math.abs(extraSteps - 3) < 0.4,
        detail: `step ${Math.round(step)} ms; C4 (length 1) ${Math.round(a.dur)} ms, E4 (length 4) ${Math.round(b.dur)} ms = ${extraSteps.toFixed(2)} steps longer (expected 3)`,
      };
    },
  },
  {
    id: "drum-layout", title: "Drum sequence layout (p+1870)", kind: "seq",
    mutate: (p) => { clearSequences(p); p[O.DRUM_SEQ + 1] = 100; },
    prompt: () => "Press Seq Play/Stop. Let it play until the editor says it has enough, then press Seq Play/Stop again.",
    analyse: (notes, c) => {
      const padCh = c.orig[17] + 1;
      const hit = notes.find(e => e.on && e.ch === padCh);
      if (!hit) return { pass: false, detail: "no drum note arrived on the pad channel" };
      const pad1 = c.orig[PAD(1)], pad2 = c.orig[PAD(2)];
      if (hit.note === pad2) { c.drumLayout = "step-major"; return { pass: true, detail: `pad 2's note ${hit.note}, velocity ${hit.vel}: byte = step × 16 + pad (step-major)` }; }
      if (hit.note === pad1) { c.drumLayout = "pad-major"; return { pass: true, detail: `pad 1's note ${hit.note}, velocity ${hit.vel}: byte = pad × 64 + step (pad-major)` }; }
      return { pass: false, detail: `unexpected note ${hit.note} (pad 1 = ${pad1}, pad 2 = ${pad2})` };
    },
  },
  {
    id: "drum-confirm", title: "Drum layout confirmation: pad 3 on step 1", kind: "seq",
    skipIf: (c) => !c.drumLayout && "the previous check did not decide the layout",
    mutate: (p, c) => {
      clearSequences(p);
      const i = c.drumLayout === "step-major" ? 0 * 16 + 2 : 2 * 64 + 0;
      p[O.DRUM_SEQ + i] = 90;
    },
    prompt: () => "Press Seq Play/Stop. Let it play until the editor says it has enough, then press Seq Play/Stop again.",
    analyse: (notes, c) => {
      const hit = notes.find(e => e.on && e.ch === c.orig[17] + 1);
      const pad3 = c.orig[PAD(3)];
      if (!hit) return { pass: false, detail: "no drum note arrived" };
      return { pass: hit.note === pad3 && hit.vel === 90, detail: `note ${hit.note} velocity ${hit.vel} (expected pad 3's note ${pad3}, velocity 90)` };
    },
  },
  {
    id: "scale-name", title: "Scale type 6 (p+45)", kind: "screen",
    mutate: (p) => { p[43] = 1; p[45] = 6; },
    prompt: () => "Hold Shift and press Scales. Look at the Scale setting.",
    expected: "Dorian (Dor)",
  },
  {
    id: "chord-name", title: "Chord type 3 (p+48)", kind: "screen",
    mutate: (p) => { p[48] = 3; },
    prompt: () => "Hold Shift and press Chords. Look at the chord Type.",
    expected: "Maj (= Maj7; the screen shortens it)",
  },
  {
    id: "inversion-name", title: "Chord inversion 2 (p+49)", kind: "screen",
    mutate: (p) => { p[49] = 2; },
    prompt: () => "Hold Shift and press Chords. Look at the Inversion setting.",
    expected: "2nd",
  },
  {
    id: "cv-src-name", title: "CV source 18 (p+36)", kind: "screen",
    mutate: (p) => { p[36] = 18; },
    prompt: () => "Hold Shift and press Bank A/B. Look at Src.",
    expected: "Pads",
  },
  {
    id: "cv-idiv-name", title: "CV clock-in division 5 (p+41)", kind: "screen",
    mutate: (p) => { p[41] = 5; },
    prompt: () => "Hold Shift and press Bank A/B. Look at IDiv.",
    expected: "/3",
  },
  {
    id: "cv-odiv-name", title: "CV clock-out division 9 (p+42)", kind: "screen",
    mutate: (p) => { p[42] = 9; },
    prompt: () => "Hold Shift and press Bank A/B. Look at 0Div (clock out).",
    expected: "1/32t",
  },
  {
    id: "p332-probe", title: "Unknown byte p+332 set to 7", kind: "probe",
    mutate: (p) => { p[O.SEQ_HEADER] = 7; },
    prompt: () => "Hold Shift and press Oct− (Step Editor). What does LEN show? Type it below (or 'no change').",
  },
];

export class PlusAutoCheck {
  constructor(app, ui) {
    this.app = app;
    this.ui = ui; // { status, prompt, expected, answer, doneBtn, yesBtn, noBtn, skipBtn, stopBtn }
    this.running = false;
  }

  log(line) { this.app.plusLogLine(`${this.app.plusTime()} ${line}`); }

  setButtons({ yesNo = false, missed = false, answer = false, next = false } = {}) {
    const u = this.ui;
    u.yesBtn.hidden = u.noBtn.hidden = !yesNo;
    u.missedBtn.hidden = !missed;
    u.answer.hidden = u.answerBtn.hidden = !answer;
    u.nextBtn.hidden = !next;
    u.skipBtn.hidden = u.stopBtn.hidden = !this.running;
  }

  // Resolves with the owner's button: "yes" | "no" | "missed" | "skip" | "stop" | "answer" | "next"
  waitForButton() {
    if (this.stopRequested) return Promise.resolve("stop"); // Stop pressed while a write was running
    return new Promise(resolve => { this.resolveButton = resolve; });
  }

  press(which) {
    if (which === "stop") this.stopRequested = true;
    const r = this.resolveButton;
    this.resolveButton = null;
    if (r) r(which);
  }

  async start() {
    const app = this.app;
    if (this.running) return;
    if (!app.plus.backup) { alert("Back up all slots first."); return; }
    if (app.plus.watching) { alert("Stop auto-watch first."); return; }
    let orig;
    try { orig = await app.fetchPlusPayload(0); } catch (err) { alert(err.message); return; }
    if (!confirm(`Automatic checks write test values to the Live slot only (${PLUS_AUTO_CHECKS.length} checks), ` +
      `read each one back, and restore your Live program "${app.plus.program?.name ?? ""}" at the end.\n\n` +
      `Stored programs 1–8 are never written. Start?`)) return;
    this.running = true;
    this.stopRequested = false;
    const ctx = { orig: Uint8Array.from(orig) };
    const results = [];
    this.log(`AUTO-CHECK: started, ${PLUS_AUTO_CHECKS.length} checks; original Live "${String.fromCharCode(...orig.slice(1, 17)).replace(/\0+$/, "")}" kept for restore`);
    try {
      for (let i = 0; i < PLUS_AUTO_CHECKS.length && !this.stopRequested; i++) {
        const chk = PLUS_AUTO_CHECKS[i];
        this.ui.status.textContent = `Check ${i + 1} of ${PLUS_AUTO_CHECKS.length}: ${chk.title}`;
        const res = await this.runOne(chk, ctx);
        results.push({ chk, ...res });
        this.log(`AUTO-CHECK ${chk.id}: ${res.result}${res.detail ? ` — ${res.detail}` : ""}`);
        if (res.result === "STOPPED") break;
      }
    } catch (err) {
      this.log(`AUTO-CHECK ERROR: ${err.message}`);
      alert(`Automatic check stopped: ${err.message}`);
    } finally {
      await this.restore(ctx);
      this.running = false;
      this.app.plus.midiTap = null;
      const count = (r) => results.filter(x => x.result === r).length;
      const summary = `AUTO-CHECK done: ${count("PASS")} pass, ${count("FAIL")} fail, ${count("INFO")} recorded, ${count("ANSWER")} answered, ${count("SKIP")} skipped`;
      this.log(summary);
      this.ui.status.textContent = summary + ". Save or copy the log and paste it to the chat.";
      this.ui.prompt.textContent = "";
      this.ui.expected.textContent = "";
      this.setButtons();
    }
  }

  async writeVerified(payload, what) {
    const res = await this.app.writeLiveAndVerify(payload, what);
    if (!res.ok) throw new Error(`read-back after "${what}" differed in ${res.diff.length} byte(s); stopping`);
  }

  async restore(ctx) {
    try {
      await this.writeVerified(ctx.orig, "restore original Live");
      this.app.applyPlusPayload(ctx.orig);
      this.log("AUTO-CHECK: original Live program restored and verified");
    } catch (err) {
      this.log(`AUTO-CHECK: RESTORE FAILED: ${err.message}. Reselect the program on the keyboard; the backup file has every slot.`);
      alert(`Restoring the Live program failed: ${err.message}\nReselect the program on the keyboard.`);
    }
  }

  async runOne(chk, ctx) {
    const u = this.ui;
    const skipReason = chk.skipIf?.(ctx);
    if (skipReason) return { result: "SKIP", detail: skipReason };
    const p = Uint8Array.from(ctx.orig);
    chk.mutate(p, ctx);
    await this.writeVerified(p, chk.id);
    u.prompt.textContent = chk.prompt(ctx);
    u.expected.textContent = "";
    const kind = chk.kind || "midi";

    if (kind === "screen") {
      u.expected.textContent = `Expected on screen: ${chk.expected}`;
      this.setButtons({ yesNo: true });
      const b = await this.waitForButton();
      if (b === "stop") return { result: "STOPPED" };
      if (b === "skip") return { result: "SKIP" };
      return { result: b === "yes" ? "PASS" : "FAIL", detail: `screen ${b === "yes" ? "showed" : "did NOT show"} "${chk.expected}"` };
    }

    if (kind === "probe") {
      u.answer.value = "";
      this.setButtons({ answer: true });
      const b = await this.waitForButton();
      if (b === "stop") return { result: "STOPPED" };
      if (b === "skip") return { result: "SKIP" };
      return { result: "ANSWER", detail: `owner saw: "${u.answer.value.trim()}"` };
    }

    if (kind === "seq") {
      const notes = [];
      let first = null;
      u.expected.textContent = "Waiting for the sequence to play…";
      this.setButtons({ missed: true });
      const enough = new Promise(resolve => {
        this.app.plus.midiTap = (ev) => {
          const b = ev.bytes;
          if (!isNoteOn(b) && !isNoteOff(b)) return;
          const t = ev.timestamp ?? performance.now();
          notes.push({ on: isNoteOn(b), note: b[1], vel: b[2], ch: chan(b), t });
          if (first === null) {
            first = t;
            setTimeout(() => resolve("enough"), 6000);
            u.expected.textContent = "Recording the sequence for 6 seconds…";
          }
        };
      });
      const b = await Promise.race([enough, this.waitForButton()]);
      this.app.plus.midiTap = null;
      this.resolveButton = null;
      if (b === "stop") return { result: "STOPPED" };
      if (b === "skip") return { result: "SKIP" };
      if (b === "missed") return { result: "FAIL", detail: "owner: nothing played" };
      u.expected.textContent = "Enough. Press Seq Play/Stop to stop the sequence.";
      const res = chk.analyse(notes, ctx);
      return { result: res.pass ? "PASS" : "FAIL", detail: res.detail };
    }

    // "midi" and "info": watch incoming MIDI
    u.expected.textContent = `Waiting for ${chk.describe(ctx)}…`;
    this.setButtons({ missed: true });
    const seen = [];
    const got = new Promise(resolve => {
      this.app.plus.midiTap = (ev) => {
        const b = ev.bytes;
        if (b[0] >= 0xF0) return;
        if (kind === "info") {
          if (chk.match(b, ctx)) {
            if (!seen.length) setTimeout(() => resolve("info"), 6000);
            seen.push(b[2]);
          }
          return;
        }
        if (chk.match(b, ctx)) resolve({ hit: b });
        else if (seen.length < 6) seen.push(b.map(x => x.toString(16).padStart(2, "0")).join(" "));
      };
    });
    const b = await Promise.race([got, this.waitForButton()]);
    this.app.plus.midiTap = null;
    this.resolveButton = null;
    if (b === "stop") return { result: "STOPPED" };
    if (b === "skip") return { result: "SKIP" };
    if (b === "info") return { result: "INFO", detail: `values: ${seen.join(" ")}` };
    if (b === "missed") {
      return { result: "FAIL", detail: `expected ${chk.describe(ctx)}; got ${seen.length ? seen.join(", ") : "nothing"}` };
    }
    return { result: "PASS", detail: `got ${b.hit.map(x => x.toString(16).padStart(2, "0").toUpperCase()).join(" ")}` };
  }
}

// Akai MPK mini Plus — SysEx protocol (read-only, reverse-engineered from a live device)
// See PROTOCOL-PLUS.md at the repository root for how every offset below was found.

export const PLUS_MODEL_ID = 0x54; // Family code from Universal Device Inquiry, also the SysEx model byte
export const PLUS_CMD_REQUEST_PROGRAM = 0x66;
export const PLUS_CMD_PROGRAM_DATA = 0x67;
export const PLUS_CMD_WRITE_PROGRAM = 0x64; // same format as 0x67; see docs/reference/other-implementations.md
export const PLUS_PAYLOAD_LEN = 2894;

// Slot 0 = live (RAM) state of the keyboard. Slots 1.. = stored programs (to be confirmed).
export const PLUS_SLOT_LIVE = 0;

// ---------- Universal (non-Akai) messages ----------

export function buildIdentityRequest() {
  return [0xF0, 0x7E, 0x7F, 0x06, 0x01, 0xF7];
}

// F0 7E <dev> 06 02 <mfr> <famLSB> <famMSB> <memLSB> <memMSB> <v1> <v2> <v3> <v4> ... F7
export function parseIdentityReply(data) {
  if (!data || data.length < 15) return null;
  if (data[0] !== 0xF0 || data[1] !== 0x7E || data[3] !== 0x06 || data[4] !== 0x02) return null;
  const manufacturer = data[5];
  const family = data[6] | (data[7] << 7);
  const member = data[8] | (data[9] << 7);
  const version = [data[10], data[11], data[12], data[13]];
  // Akai appends an ASCII serial number after 4 padding bytes on the Plus
  let serial = "";
  for (let i = 18; i < data.length - 1; i++) {
    if (data[i] >= 0x20 && data[i] < 0x7F) serial += String.fromCharCode(data[i]);
  }
  return {
    manufacturer,
    family,
    member,
    version,
    firmware: `${version[0]}.${version[1]}.${version[2]}`,
    serial,
  };
}

// ---------- Program read ----------

export function buildPlusRequestProgram(slot) {
  return [0xF0, 0x47, 0x7F, PLUS_MODEL_ID, PLUS_CMD_REQUEST_PROGRAM, 0x00, 0x01, slot & 0x7F, 0xF7];
}

// Write: F0 47 7F 54 64 <lenHi> <lenLo> <payload> F7, i.e. a read reply with the command byte changed.
// This editor only ever builds writes for slot 0 (live RAM); anything else throws.
export function buildPlusLiveWrite(payload) {
  if (!payload || payload.length !== PLUS_PAYLOAD_LEN) throw new Error(`Refusing to write: payload must be ${PLUS_PAYLOAD_LEN} bytes`);
  if (payload[0] !== 0) throw new Error("Refusing to write: only the Live slot (0) may be written");
  if (payload.some(b => b > 0x7F)) throw new Error("Refusing to write: payload has bytes above 0x7F");
  const msg = new Uint8Array(PLUS_PAYLOAD_LEN + 8);
  msg.set([0xF0, 0x47, 0x7F, PLUS_MODEL_ID, PLUS_CMD_WRITE_PROGRAM, (PLUS_PAYLOAD_LEN >> 7) & 0x7F, PLUS_PAYLOAD_LEN & 0x7F], 0);
  msg.set(payload, 7);
  msg[msg.length - 1] = 0xF7;
  return msg;
}

// Offsets the editor may change when writing to Live: only fields verified on our device.
// Not editable: p+0 slot, p+22 transport mode (firmware-only), p+30/31 tempo (live tempo is not kept
// there), the tail p+328–331, p+332/333 (unknown) and the sequences (no editor for them yet).
export function isPlusEditableOffset(off) {
  const O = PLUS_OFFSETS;
  if (off >= O.NAME && off < O.NAME + O.NAME_LEN) return true;
  if (off >= 17 && off <= 55) return off !== 22 && off !== 30 && off !== 31;
  if (off >= O.PADS_BASE && off < O.KNOBS_BASE) return true;
  if (off >= O.KNOBS_BASE && off < O.TAIL) return true; // knob cc, min, max, mode, name
  return false;
}

const clamp7 = (v, lo = 0, hi = 127) => Math.max(lo, Math.min(hi, Math.round(Number(v) || 0)));
function writeAscii(b, off, len, text) {
  const t = String(text ?? "").replace(/[^\x20-\x7E]/g, "").slice(0, len);
  for (let i = 0; i < len; i++) b[off + i] = i < t.length ? t.charCodeAt(i) : 0;
}

// Copy of a payload with the fields the main editor controls taken from its state object.
export function applyEditorStateToPayload(payload, st) {
  const O = PLUS_OFFSETS;
  const b = Uint8Array.from(payload);
  if (typeof st.name === "string") writeAscii(b, O.NAME, O.NAME_LEN, st.name);
  (st.pads || []).slice(0, O.PAD_COUNT).forEach((note, i) => { b[O.PADS_BASE + i * O.PAD_STRIDE] = clamp7(note); });
  (st.knobs || []).slice(0, O.KNOB_COUNT).forEach((k, i) => {
    const base = O.KNOBS_BASE + i * O.KNOB_STRIDE;
    b[base] = clamp7(k.cc); b[base + 1] = clamp7(k.min); b[base + 2] = clamp7(k.max);
    if (typeof k.name === "string") writeAscii(b, base + 4, O.KNOB_NAME_LEN, k.name);
  });
  if (st.padChannel != null) b[17] = clamp7(st.padChannel, 0, 15);
  if (st.aftertouch != null) b[18] = clamp7(st.aftertouch, 0, 2);
  if (st.keysChannel != null) b[19] = clamp7(st.keysChannel, 0, 15);
  if (st.octave != null) b[20] = clamp7(st.octave + 4, 0, 8);
  if (st.transpose != null) b[21] = clamp7(st.transpose + 12, 0, 24);
  const a = st.arp || {};
  if (a.on != null) b[23] = a.on ? 1 : 0;
  if (a.mode != null) b[24] = clamp7(a.mode, 0, 5);
  if (a.timeDiv != null) b[25] = clamp7(a.timeDiv, 0, 7);
  if (a.clock != null) b[26] = clamp7(a.clock, 0, 2);
  if (a.latch != null) b[27] = a.latch ? 1 : 0;
  if (a.swing != null) b[28] = clamp7(a.swing, 0, 25);
  if (a.octave != null) b[32] = clamp7(a.octave, 0, 3);
  return b;
}

// Copy of a payload with a new program name (p+1 … p+16, ASCII 32–126, zero padded).
export function withPlusName(payload, name) {
  if (!/^[\x20-\x7E]{1,16}$/.test(name)) throw new Error("Name must be 1–16 plain ASCII characters");
  const out = Uint8Array.from(payload);
  for (let i = 0; i < PLUS_OFFSETS.NAME_LEN; i++) out[PLUS_OFFSETS.NAME + i] = i < name.length ? name.charCodeAt(i) : 0;
  return out;
}

// Response: F0 47 7F 54 67 <lenHi> <lenLo> <payload (len bytes)> F7, len = (hi << 7) | lo = 2894
export function isPlusProgramMessage(data) {
  return data && data.length > 8 && data[0] === 0xF0 && data[1] === 0x47 &&
    data[3] === PLUS_MODEL_ID && data[4] === PLUS_CMD_PROGRAM_DATA;
}

export function extractPlusPayload(data) {
  const declared = (data[5] << 7) | data[6];
  const payload = data.slice(7, data.length - 1);
  return { declared, payload };
}

// ---------- Payload layout ----------
// p+N = offset into payload. Payload byte 0 is the slot.

// The payload is: slot byte + the firmware's 331-byte program (p+1 … p+331) + 2562 more bytes.
export const PLUS_OFFSETS = {
  SLOT: 0,
  NAME: 1, NAME_LEN: 16,
  PADS_BASE: 56, PAD_STRIDE: 7, PAD_COUNT: 16,
  KNOBS_BASE: 168, KNOB_STRIDE: 20, KNOB_COUNT: 8, KNOB_NAME_LEN: 16,
  TAIL: 328,
  // After the 331-byte program: 2 unknown bytes, the key sequence (64 steps × 8 note slots × 3 bytes:
  // note, velocity, length in steps) and the drum sequence (64 steps × 16 pads, 1 velocity byte each,
  // step-major: p+1870 + (step-1)*16 + (pad-1)). Verified by the auto-checks, 2026-12-13.
  SEQ_HEADER: 332, KEY_SEQ: 334, KEY_STEPS: 64, KEY_SLOTS: 8, KEY_SLOT_BYTES: 3,
  DRUM_SEQ: 1870, DRUM_SEQ_LEN: 1024,
};

// Confidence: "verified" (proven by a controlled change on our device),
//             "firmware" (meaning documented by the hackai-mpk firmware analysis, not yet tested by us),
//             "likely" (consistent with the dumps, not yet proven), "unknown".
// Each field: offset, label, confidence, optional decode(raw) -> display string.
export const PLUS_HEADER_FIELDS = [
  // Field meanings marked "firmware" come from the hackai-mpk firmware analysis
  // (program offset = p+N minus 1), see docs/reference/hackai-mpk-notes.md.
  { off: 17, label: "Pad MIDI channel (Global menu PadCH)", conf: "verified", decode: v => `Ch ${v + 1}` },
  { off: 18, label: "Pad aftertouch (Global menu PadAT)", conf: "verified", decode: v => ["Off", "Channel", "Poly"][v] ?? `? ${v}` },
  { off: 19, label: "Keys MIDI channel (Global menu MIDI)", conf: "verified", decode: v => `Ch ${v + 1}` },
  { off: 20, label: "Keyboard octave (4 = centre)", conf: "verified", decode: v => signed(v - 4) },
  { off: 21, label: "Transpose (12 = 0, range 0–24)", conf: "verified", decode: v => signed(v - 12) },
  { off: 22, label: "Transport button mode (Global menu Tprt)", conf: "firmware", decode: v => (v ? "On" : "Off") },
  { off: 23, label: "Arpeggiator on/off", conf: "verified", decode: onOff },
  { off: 24, label: "Arp mode", conf: "verified", decode: v => PLUS_ARP_MODES[v] ?? `? ${v}` },
  { off: 25, label: "Arp time division (shared with the sequencer)", conf: "verified", decode: v => PLUS_TIME_DIVISIONS[v] ?? `? ${v}` },
  { off: 26, label: "Arp clock source", conf: "verified", decode: v => PLUS_ARP_CLOCKS[v] ?? `? ${v}` },
  { off: 27, label: "Arp latch", conf: "verified", decode: onOff },
  { off: 28, label: "Arp swing (stored as % − 50)", conf: "verified", decode: v => `${50 + v}%` },
  { off: 29, label: "Tap tempo taps, 2–4 (Global menu Taps)", conf: "verified" },
  { off: 30, label: "Stored tempo BPM, high 7 bits (the live tempo is not kept here)", conf: "firmware" },
  { off: 31, label: "Stored tempo BPM, low 7 bits", conf: "firmware", decode: (v, b) => `${(b[30] << 7) | v} BPM` },
  { off: 32, label: "Arp octave range (0 = 1 octave)", conf: "verified", decode: v => `${v + 1} oct` },
  { off: 33, label: "Arp gate % (10–99)", conf: "verified", decode: v => `${v}%` },
  { off: 34, label: "Note Repeat time division", conf: "verified", decode: v => PLUS_TIME_DIVISIONS[v] ?? `? ${v}` },
  { off: 35, label: "Note Repeat on/off", conf: "verified", decode: onOff },
  // p+36 – p+42 is the CV setup and p+50 – p+55 the joystick (round 2e: value ranges match the
  // menus). hackai-mpk's grouping had these two blocks the other way round.
  { off: 36, label: "CV source (Src)", conf: "verified", decode: v => PLUS_CV_SOURCES[v] ?? `? ${v}` },
  { off: 37, label: "CV note priority (Order)", conf: "verified", decode: v => ["Low", "High", "Last"][v] ?? `? ${v}` },
  { off: 38, label: "CV gate mode", conf: "verified", decode: v => ["Normal", "Legato"][v] ?? `? ${v}` },
  { off: 39, label: "CV mod source (VEL / WHL; fw 1.1.3 offers only these two)", conf: "verified", decode: v => ["Key velocity", "Mod wheel"][v] ?? `? ${v}` },
  { off: 40, label: "CV pitch-bend range (semitones)", conf: "likely", decode: v => `${v} st?` },
  { off: 41, label: "CV clock in division (IDiv)", conf: "verified", decode: v => PLUS_CV_IN_DIVS[v] ?? `? ${v}` },
  { off: 42, label: "CV clock out division (0Div)", conf: "verified", decode: v => PLUS_CV_OUT_DIVS[v] ?? `? ${v}` },
  { off: 43, label: "Scales on/off", conf: "verified", decode: onOff },
  { off: 44, label: "Scale/chord key (root)", conf: "verified", decode: v => PLUS_KEYS[v] ?? `? ${v}` },
  { off: 45, label: "Scale type (shared with chords)", conf: "verified", decode: v => PLUS_SCALES[v] ?? `? ${v}` },
  { off: 46, label: "Scales Non-S (non-scale notes)", conf: "verified", decode: v => ["Ignore", "Transpose"][v] ?? `? ${v}` },
  { off: 47, label: "Chords on/off", conf: "verified", decode: onOff },
  { off: 48, label: "Chord type", conf: "verified", decode: v => PLUS_CHORD_TYPES[v] ?? `? ${v}` },
  { off: 49, label: "Chord inversion", conf: "verified", decode: v => PLUS_INVERSIONS[v] ?? `? ${v}` },
  { off: 50, label: "Joystick X-axis mode", conf: "verified", decode: v => PLUS_JOY_MODES[v] ?? `? ${v}` },
  { off: 51, label: "Joystick X CC 1 (one direction; whole axis in 1 CC mode)", conf: "verified", decode: v => `CC ${v}` },
  { off: 52, label: "Joystick X CC 2 (other direction, 2 CC mode)", conf: "verified", decode: v => `CC ${v}` },
  { off: 53, label: "Joystick Y-axis mode", conf: "verified", decode: v => PLUS_JOY_MODES[v] ?? `? ${v}` },
  { off: 54, label: "Joystick Y CC 1 (one direction; whole axis in 1 CC mode)", conf: "verified", decode: v => `CC ${v}` },
  { off: 55, label: "Joystick Y CC 2 (other direction, 2 CC mode)", conf: "verified", decode: v => `CC ${v}` },
];

// Value lists from the User Guide v1.2 (key shortcut order, p. 17). Index = stored value, verified on
// the device for every mode, every division and clock 2 (see PROTOCOL-PLUS.md).
export const PLUS_TIME_DIVISIONS = ["1/4", "1/4T", "1/8", "1/8T", "1/16", "1/16T", "1/32", "1/32T"];
export const PLUS_ARP_MODES = ["Up", "Down", "Excl", "Incl", "Order", "Rand"];
export const PLUS_KEYS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
// Scale order from the User Guide's list; 16 values (0–15) seen on the device. The name order
// beyond "0–15 exist" is assumed from the guide, not yet matched against the screen.
export const PLUS_SCALES = ["Chromatic", "Major", "Melodic minor", "Harmonic minor", "Major pentatonic",
  "Minor pentatonic", "Dorian", "Phrygian", "Lydian", "Mixolydian", "Aeolian", "Locrian", "Blues",
  "Flamenco", "Hungarian", "Whole tone"];
// Guide order; value 3 shows as "Maj" on the screen (auto-check 2026-12-13).
export const PLUS_CHORD_TYPES = ["1-3-5", "+7", "+7+9", "Maj7", "Min7", "Dom7"];
export const PLUS_INVERSIONS = ["None", "1st", "2nd", "3rd"];
// CV source: 20 values seen (0–19). Order assumed from the guide: Keyboard, Key Sequence, MIDI 1–16, Pads, Drum Sequencer.
export const PLUS_CV_SOURCES = ["Keyboard", "Key sequence",
  ...Array.from({ length: 16 }, (_, i) => `MIDI ch ${i + 1}`), "Pads", "Drum sequencer"];
export const PLUS_CV_IN_DIVS = ["x4", "x2", "1", "/1.5", "/2", "/3", "/4", "/6", "/8", "/12", "/24", "/48"];
export const PLUS_CV_OUT_DIVS = ["1", "1/2", "1/4", "1/4T", "1/8", "1/8T", "1/16", "1/16T", "1/32", "1/32T", "24 PPQN", "48 PPQN"];
// 1 and 2 verified by behaviour (round 2e); 0 = Pitch by elimination.
export const PLUS_JOY_MODES = ["Pitch", "1 CC", "2 CC"];
export const PLUS_ARP_CLOCKS = ["Internal", "External", "CV Trig"];

function signed(n) { return n > 0 ? `+${n}` : `${n}`; }
function onOff(v) { return v ? "On" : "Off"; }

function readAscii(bytes, off, len) {
  let s = "";
  for (let i = 0; i < len; i++) {
    const c = bytes[off + i];
    if (!c) break;
    s += String.fromCharCode(c);
  }
  return s;
}

export function parsePlusProgram(payload) {
  const b = payload;
  const O = PLUS_OFFSETS;
  if (b.length < O.TAIL + 4) throw new Error(`MPK mini Plus payload too short: ${b.length} bytes`);

  const pads = [];
  for (let i = 0; i < O.PAD_COUNT; i++) {
    const p = O.PADS_BASE + i * O.PAD_STRIDE;
    pads.push({
      note: b[p], cc: b[p + 1], program: b[p + 2],
      mode: b[p + 3],        // Note / PC / CC (pad edit menu PMode)
      toggle: b[p + 4],      // Off / On (Toggl)
      onColour: b[p + 5],    // colour when hit, palette 0–32 (On C)
      offColour: b[p + 6],   // colour at rest, palette 0–32 (Off C)
    });
  }

  const knobs = [];
  for (let i = 0; i < O.KNOB_COUNT; i++) {
    const k = O.KNOBS_BASE + i * O.KNOB_STRIDE;
    knobs.push({
      cc: b[k], min: b[k + 1], max: b[k + 2], mode: b[k + 3], // mode 0 = absolute (relative values unknown)
      name: readAscii(b, k + 4, O.KNOB_NAME_LEN),
    });
  }

  return {
    slot: b[O.SLOT],
    name: readAscii(b, O.NAME, O.NAME_LEN),
    padChannel: b[17],
    keysChannel: b[19],
    octave: b[20] - 4,
    transpose: b[21] - 12,
    arpOn: b[23],
    arpTimeDiv: b[25],
    arpMode: b[24],
    arpClock: b[26],
    arpLatch: b[27],
    arpSwing: b[28],      // percent - 50
    arpOctave: b[32],     // 0-3 = 1-4 octaves
    noteRepeat: b[35],
    scalesOn: b[43],
    pads,
    knobs,
    tempo: (b[30] << 7) | b[31],
    padAftertouch: b[18],
    tail: Array.from(b.slice(O.TAIL, O.TAIL + 4)),
    tailNonZero: b.slice(O.TAIL + 4).some(x => x !== 0),
    keySequence: parseKeySequence(b),
    drumSequenceNonZero: b.slice(O.DRUM_SEQ, O.DRUM_SEQ + O.DRUM_SEQ_LEN).some(x => x !== 0),
    raw: b,
  };
}

// Byte-level diff between two payloads: [{ off, from, to }]
export function diffPayloads(a, b) {
  const out = [];
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) {
    if (a[i] !== b[i]) out.push({ off: i, from: a[i], to: b[i] });
  }
  return out;
}

// Name an offset for humans, e.g. "pad 3 cc" or "knob 2 name[1]"
// One changed byte as a log string, with decoded values where the field is known, e.g.
// "p+25 [Arp time division]: 2 -> 4 (1/8 → 1/16)". prev/next are the whole payloads.
export function describePlusChange(off, prev, next) {
  const from = prev[off], to = next[off];
  let s = `p+${off} [${describePlusOffset(off)}]: ${from} -> ${to}`;
  const hf = PLUS_HEADER_FIELDS.find(f => f.off === off);
  if (hf?.decode) {
    try { s += ` (${hf.decode(from, prev)} → ${hf.decode(to, next)})`; } catch (_) { /* keep raw */ }
  } else if (off >= PLUS_OFFSETS.NAME && off < PLUS_OFFSETS.NAME + PLUS_OFFSETS.NAME_LEN) {
    const ch = v => (v >= 32 && v < 127 ? `"${String.fromCharCode(v)}"` : v);
    s += ` (${ch(from)} → ${ch(to)})`;
  }
  return s;
}

// Guided list for auto-watch: the selected step tags every logged change, so the owner
// does not have to type labels. Keep in sync with PROTOCOL-PLUS.md round-2 plan.
export const PLUS_WATCH_STEPS = [
  "free play (no step)",
  "Seq: note length (hold key + >>)",
  "Seq: LEN",
  "Seq: TRANS",
  "Seq: CHAN",
  "Seq: PAD Live/Step",
  "Drum: voice 1 on step 1",
  "Drum: voice 1 on step 2",
  "Drum: voice 2 on step 1",
  "Drum: clear (Shift + Tap Tempo)",
  "Check: arp config BPM",
  "Check: Tap Tempo",
  "Check: Chords button on/off",
  "Check: Scales Non-S",
  "Check: pad 1 PMode names",
  "Check: CV Mod 3rd option",
  "Check: record a short sequence",
  "Arp config: Gate",
  "Arp config: BPM",
  "Arp config: Tempo taps",
  "Note Repeat config: time division",
  "Tap Tempo button",
  "Scales config: Root",
  "Scales config: Scale type",
  "Chords config: settings",
  "Global menu (Shift + Stop)",
  "Edit menu: pad settings",
  "Edit menu: knob settings",
  "Edit menu: joystick",
  "CV Setup (Shift + Bank A/B)",
  "Full Level button",
  "Bank A/B button",
  "Shift + knob turn",
];

// Key sequence: list of { step (1-64), slot (1-8), note, velocity, length } for slots with velocity > 0.
// A deleted note keeps its note number with velocity and length 0.
export function parseKeySequence(b) {
  const O = PLUS_OFFSETS;
  const notes = [];
  for (let s = 0; s < O.KEY_STEPS; s++) {
    for (let k = 0; k < O.KEY_SLOTS; k++) {
      const i = O.KEY_SEQ + (s * O.KEY_SLOTS + k) * O.KEY_SLOT_BYTES;
      if (i + 2 >= b.length) return notes;
      if (b[i + 1] > 0) notes.push({ step: s + 1, slot: k + 1, note: b[i], velocity: b[i + 1], length: b[i + 2] });
    }
  }
  return notes;
}

export function describePlusOffset(off) {
  const O = PLUS_OFFSETS;
  if (off === 0) return "slot";
  if (off >= O.NAME && off < O.NAME + O.NAME_LEN) return `program name[${off - O.NAME}]`;
  const hf = PLUS_HEADER_FIELDS.find(f => f.off === off);
  if (hf) return hf.label;
  if (off >= O.PADS_BASE && off < O.KNOBS_BASE) {
    const rel = off - O.PADS_BASE;
    const field = ["note", "cc", "program change", "mode", "toggle", "on colour", "off colour"][rel % O.PAD_STRIDE];
    return `pad ${Math.floor(rel / O.PAD_STRIDE) + 1} ${field}`;
  }
  if (off >= O.KNOBS_BASE && off < O.TAIL) {
    const rel = off - O.KNOBS_BASE;
    const r = rel % O.KNOB_STRIDE;
    const field = r === 0 ? "cc" : r === 1 ? "min" : r === 2 ? "max" : r === 3 ? "mode" : `name[${r - 4}]`;
    return `knob ${Math.floor(rel / O.KNOB_STRIDE) + 1} ${field}`;
  }
  if (off >= O.TAIL && off < O.TAIL + 4) return `program tail[${off - O.TAIL}] (unknown)`;
  if (off === O.SEQ_HEADER || off === O.SEQ_HEADER + 1) return `sequencer header? [${off - O.SEQ_HEADER}]`;
  if (off >= O.KEY_SEQ && off < O.DRUM_SEQ) {
    const rel = off - O.KEY_SEQ;
    const slot = Math.floor(rel / O.KEY_SLOT_BYTES);
    const field = ["note", "velocity", "length (steps)"][rel % O.KEY_SLOT_BYTES];
    return `key seq step ${Math.floor(slot / O.KEY_SLOTS) + 1} slot ${(slot % O.KEY_SLOTS) + 1} ${field}`;
  }
  if (off >= O.DRUM_SEQ && off < O.DRUM_SEQ + O.DRUM_SEQ_LEN) {
    const rel = off - O.DRUM_SEQ;
    return `drum seq step ${Math.floor(rel / 16) + 1} pad ${(rel % 16) + 1} velocity`;
  }
  return "beyond the known payload";
}

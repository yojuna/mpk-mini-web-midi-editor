// Akai MPK mini Plus — SysEx protocol (read-only, reverse-engineered from a live device)
// See PROTOCOL-PLUS.md at the repository root for how every offset below was found.

export const PLUS_MODEL_ID = 0x54; // Family code from Universal Device Inquiry, also the SysEx model byte
export const PLUS_CMD_REQUEST_PROGRAM = 0x66;
export const PLUS_CMD_PROGRAM_DATA = 0x67;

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

export const PLUS_OFFSETS = {
  SLOT: 0,
  NAME: 1, NAME_LEN: 16,
  PADS_BASE: 56, PAD_STRIDE: 7, PAD_COUNT: 16,
  KNOBS_BASE: 168, KNOB_STRIDE: 20, KNOB_COUNT: 8, KNOB_NAME_LEN: 16,
  TAIL: 328,
};

// Confidence: "verified" (proven by a controlled change on the device),
//             "likely" (consistent with the dumps, not yet proven), "unknown".
// Each field: offset, label, confidence, optional decode(raw) -> display string.
export const PLUS_HEADER_FIELDS = [
  { off: 17, label: "Pad MIDI channel", conf: "likely", decode: v => `Ch ${v + 1}` },
  { off: 18, label: "Unknown (differs between programs: 2 / 1)", conf: "unknown" },
  { off: 19, label: "Keys MIDI channel", conf: "likely", decode: v => `Ch ${v + 1}` },
  { off: 20, label: "Keyboard octave (4 = centre)", conf: "verified", decode: v => signed(v - 4) },
  { off: 21, label: "Transpose (12 = centre)", conf: "likely", decode: v => signed(v - 12) },
  { off: 22, label: "Unknown (0 / 1 between programs)", conf: "unknown" },
  { off: 23, label: "Arpeggiator on/off", conf: "verified", decode: onOff },
  { off: 24, label: "Unknown (arp mode?)", conf: "unknown" },
  { off: 25, label: "Arp time division", conf: "verified", decode: v => `${v} (${PLUS_TIME_DIVISIONS[v] ?? "?"}?)` },
  { off: 26, label: "Unknown", conf: "unknown" },
  { off: 27, label: "Unknown toggle (latch?)", conf: "unknown" },
  { off: 28, label: "Unknown", conf: "unknown" },
  { off: 29, label: "Unknown (arp octave?)", conf: "unknown" },
  { off: 30, label: "Tempo high byte?", conf: "unknown" },
  { off: 31, label: "Tempo low byte? (0x78 = 120)", conf: "likely" },
  { off: 32, label: "Unknown", conf: "unknown" },
  { off: 33, label: "Swing % ? (0x32 = 50)", conf: "likely", decode: v => `${v}%?` },
  { off: 34, label: "Unknown", conf: "unknown" },
  { off: 35, label: "Note Repeat on/off", conf: "verified", decode: onOff },
  { off: 36, label: "Unknown", conf: "unknown" },
  { off: 37, label: "Unknown", conf: "unknown" },
  { off: 38, label: "Unknown", conf: "unknown" },
  { off: 39, label: "Unknown", conf: "unknown" },
  { off: 40, label: "Unknown", conf: "unknown" },
  { off: 41, label: "Unknown", conf: "unknown" },
  { off: 42, label: "Unknown", conf: "unknown" },
  { off: 43, label: "Scales on/off", conf: "verified", decode: onOff },
  { off: 44, label: "Unknown (scale type?)", conf: "unknown" },
  { off: 45, label: "Unknown (scale root?)", conf: "unknown" },
  { off: 46, label: "Unknown", conf: "unknown" },
  { off: 47, label: "Unknown toggle", conf: "unknown" },
  { off: 48, label: "Unknown", conf: "unknown" },
  { off: 49, label: "Unknown", conf: "unknown" },
  { off: 50, label: "Unknown", conf: "unknown" },
  { off: 51, label: "Unknown", conf: "unknown" },
  { off: 52, label: "Unknown", conf: "unknown" },
  { off: 53, label: "Unknown", conf: "unknown" },
  { off: 54, label: "Unknown", conf: "unknown" },
  { off: 55, label: "Unknown", conf: "unknown" },
];

// Assumed to match the MPK mini Play mk3 list; to be confirmed against the Plus screen.
export const PLUS_TIME_DIVISIONS = ["1/4", "1/4T", "1/8", "1/8T", "1/16", "1/16T", "1/32", "1/32T"];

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
      unknown: [b[p + 3], b[p + 4], b[p + 5], b[p + 6]],
    });
  }

  const knobs = [];
  for (let i = 0; i < O.KNOB_COUNT; i++) {
    const k = O.KNOBS_BASE + i * O.KNOB_STRIDE;
    knobs.push({
      cc: b[k], min: b[k + 1], max: b[k + 2], unknown: b[k + 3],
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
    noteRepeat: b[35],
    scalesOn: b[43],
    pads,
    knobs,
    tail: Array.from(b.slice(O.TAIL, O.TAIL + 4)),
    tailNonZero: b.slice(O.TAIL + 4).some(x => x !== 0),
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
export function describePlusOffset(off) {
  const O = PLUS_OFFSETS;
  if (off === 0) return "slot";
  if (off >= O.NAME && off < O.NAME + O.NAME_LEN) return `program name[${off - O.NAME}]`;
  const hf = PLUS_HEADER_FIELDS.find(f => f.off === off);
  if (hf) return hf.label;
  if (off >= O.PADS_BASE && off < O.KNOBS_BASE) {
    const rel = off - O.PADS_BASE;
    const field = ["note", "cc", "program change", "unknown A", "unknown B", "unknown C", "unknown D"][rel % O.PAD_STRIDE];
    return `pad ${Math.floor(rel / O.PAD_STRIDE) + 1} ${field}`;
  }
  if (off >= O.KNOBS_BASE && off < O.TAIL) {
    const rel = off - O.KNOBS_BASE;
    const r = rel % O.KNOB_STRIDE;
    const field = r === 0 ? "cc" : r === 1 ? "min" : r === 2 ? "max" : r === 3 ? "unknown" : `name[${r - 4}]`;
    return `knob ${Math.floor(rel / O.KNOB_STRIDE) + 1} ${field}`;
  }
  if (off >= O.TAIL && off < O.TAIL + 4) return `tail[${off - O.TAIL}] (unknown)`;
  return "tail region (sequencer/chords?)";
}

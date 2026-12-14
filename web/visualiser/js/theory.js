// Music theory for the visualiser: note names, chord recognition, key detection, Roman numerals
// and next-chord suggestions. Pure functions, no DOM; tested by tests/visualiser-theory.test.js.

export const NOTE_SHARP = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
export const NOTE_FLAT = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];

export const pc = (n) => ((n % 12) + 12) % 12;
export const noteFreq = (n) => 440 * 2 ** ((n - 69) / 12);
export const freqToMidi = (f) => 69 + 12 * Math.log2(f / 440);

/** "C4" for 60 (middle C = C4, as Akai names the MPK mini Plus keys) */
export function noteName(n, flats = false) {
  return (flats ? NOTE_FLAT : NOTE_SHARP)[pc(n)] + (Math.floor(n / 12) - 1);
}
export function pcName(p, flats = false) {
  return (flats ? NOTE_FLAT : NOTE_SHARP)[pc(p)];
}

// Circle of fifths, clockwise from C: C G D A E B F# Db Ab Eb Bb F
export const FIFTHS = [0, 7, 2, 9, 4, 11, 6, 1, 8, 3, 10, 5];
export const fifthsIndex = (p) => FIFTHS.indexOf(pc(p));

/** Colour of a pitch class: the hue follows the circle of fifths, so related notes get related colours. */
export function pcHue(p) {
  return (fifthsIndex(p) * 30 + 200) % 360;
}
export function pcColor(p, light = 62, sat = 95, alpha = 1) {
  return `hsla(${pcHue(p)}, ${sat}%, ${light}%, ${alpha})`;
}

const FLAT_MAJORS = new Set([5, 10, 3, 8, 1, 6]); // F Bb Eb Ab Db Gb
/** Spell with flats in flat keys (F major, D minor, …) */
export function keyUsesFlats(key) {
  if (!key) return false;
  const major = key.mode === "major" ? key.tonic : pc(key.tonic + 3);
  return FLAT_MAJORS.has(major);
}
/** Spelling for a chord root in a key: flat keys use flats, and so do the flat degrees (♭II, ♭III, ♭VI, ♭VII). */
export function rootUsesFlats(key, root) {
  if (!key) return false;
  if (keyUsesFlats(key)) return true;
  const iv = pc(root - key.tonic);
  if (scalePcs(key).includes(pc(root))) return false;
  return key.mode === "major" ? [1, 3, 8, 10].includes(iv) : iv === 1;
}

export function keyName(key) {
  const flats = keyUsesFlats(key);
  return `${pcName(key.tonic, flats)} ${key.mode}`;
}

export const INTERVAL_NAMES = [
  "unison", "minor 2nd", "major 2nd", "minor 3rd", "major 3rd", "perfect 4th",
  "tritone", "perfect 5th", "minor 6th", "major 6th", "minor 7th", "major 7th",
];
export function intervalName(semitones) {
  const s = Math.abs(semitones);
  if (s === 0) return "unison";
  if (s === 12) return "octave";
  const base = INTERVAL_NAMES[s % 12];
  return s > 12 ? (s % 12 === 0 ? `${s / 12} octaves` : `${base} + octave`) : base;
}

// Chord templates, in order of preference when two names fit the same notes equally well.
// q: quality used for Roman numerals (maj, min, dim, hdim, aug, dom, sus, power)
export const CHORD_TYPES = [
  { s: "", q: "maj", iv: [0, 4, 7], label: "major" },
  { s: "m", q: "min", iv: [0, 3, 7], label: "minor" },
  { s: "7", q: "dom", iv: [0, 4, 7, 10], label: "dominant 7th" },
  { s: "maj7", q: "maj", iv: [0, 4, 7, 11], label: "major 7th" },
  { s: "m7", q: "min", iv: [0, 3, 7, 10], label: "minor 7th" },
  { s: "dim", q: "dim", iv: [0, 3, 6], label: "diminished" },
  { s: "m7b5", q: "hdim", iv: [0, 3, 6, 10], label: "half-diminished 7th" },
  { s: "dim7", q: "dim", iv: [0, 3, 6, 9], label: "diminished 7th" },
  { s: "aug", q: "aug", iv: [0, 4, 8], label: "augmented" },
  { s: "sus4", q: "sus", iv: [0, 5, 7], label: "suspended 4th" },
  { s: "sus2", q: "sus", iv: [0, 2, 7], label: "suspended 2nd" },
  { s: "6", q: "maj", iv: [0, 4, 7, 9], label: "major 6th" },
  { s: "m6", q: "min", iv: [0, 3, 7, 9], label: "minor 6th" },
  { s: "7sus4", q: "dom", iv: [0, 5, 7, 10], label: "dominant 7th sus4" },
  { s: "mMaj7", q: "min", iv: [0, 3, 7, 11], label: "minor-major 7th" },
  { s: "add9", q: "maj", iv: [0, 2, 4, 7], label: "add 9" },
  { s: "madd9", q: "min", iv: [0, 2, 3, 7], label: "minor add 9" },
  { s: "9", q: "dom", iv: [0, 2, 4, 7, 10], label: "dominant 9th" },
  { s: "maj9", q: "maj", iv: [0, 2, 4, 7, 11], label: "major 9th" },
  { s: "m9", q: "min", iv: [0, 2, 3, 7, 10], label: "minor 9th" },
  { s: "6/9", q: "maj", iv: [0, 2, 4, 7, 9], label: "6/9" },
  { s: "7b9", q: "dom", iv: [0, 1, 4, 7, 10], label: "dominant 7th flat 9" },
  { s: "7#9", q: "dom", iv: [0, 3, 4, 7, 10], label: "dominant 7th sharp 9" },
  { s: "aug7", q: "aug", iv: [0, 4, 8, 10], label: "augmented 7th" },
  { s: "7(no5)", q: "dom", iv: [0, 4, 10], label: "dominant 7th (no 5th)" },
  { s: "maj7(no5)", q: "maj", iv: [0, 4, 11], label: "major 7th (no 5th)" },
  { s: "m7(no5)", q: "min", iv: [0, 3, 10], label: "minor 7th (no 5th)" },
  { s: "5", q: "power", iv: [0, 7], label: "power chord (root + 5th)" },
];

const sameSet = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));

/**
 * Name the chord formed by MIDI notes. Returns null for no notes, a "note" or "interval" result for one
 * or two notes, otherwise the best chord: { type: "chord", root, bass, symbol, name, label, quality,
 * inversion, pcs, exact }. `flats` chooses the spelling.
 */
export function detectChord(notes, flats = false) {
  const sorted = [...new Set(notes)].sort((a, b) => a - b);
  if (!sorted.length) return null;
  const bass = pc(sorted[0]);
  const pcs = new Set(sorted.map(pc));
  const nm = (p) => pcName(p, flats);
  if (pcs.size === 1) {
    return { type: "note", root: bass, bass, symbol: nm(bass), name: nm(bass), label: sorted.length > 1 ? "octaves" : "single note", pcs: [bass] };
  }
  if (pcs.size === 2 && !(pcs.has(pc(bass + 7)))) {
    const upper = sorted.find((n) => pc(n) !== bass);
    const semis = upper - sorted[0];
    return {
      type: "interval", root: bass, bass, symbol: `${nm(bass)}–${nm(upper)}`, name: intervalName(semis),
      label: intervalName(semis), pcs: [...pcs],
    };
  }
  let best = null;
  CHORD_TYPES.forEach((t, order) => {
    for (const root of pcs) {
      const tset = new Set(t.iv.map((i) => pc(root + i)));
      let score;
      let exact = false;
      if (sameSet(tset, pcs)) { score = 100; exact = true; }
      else if ([...tset].every((x) => pcs.has(x)) && pcs.size - tset.size === 1 && t.iv.length >= 3) score = 40; // one extra note
      else continue;
      if (root === bass) score += 20;
      score -= order * 0.5;
      if (!best || score > best.score) best = { t, root, score, exact };
    }
  });
  if (!best) {
    return { type: "cluster", root: bass, bass, symbol: [...pcs].map(nm).join(" "), name: "", label: `${pcs.size} notes`, pcs: [...pcs] };
  }
  const { t, root, exact } = best;
  let symbol = nm(root) + t.s;
  let label = `${nm(root)} ${t.label}`;
  if (!exact) {
    const extra = [...pcs].find((x) => !t.iv.map((i) => pc(root + i)).includes(x));
    symbol += `(+${nm(extra)})`;
    label += ` with an added ${nm(extra)}`;
  }
  let inversion = "root position";
  if (bass !== root) {
    symbol += `/${nm(bass)}`;
    const bi = pc(bass - root);
    inversion = [3, 4].includes(bi) ? "1st inversion" : [6, 7, 8].includes(bi) ? "2nd inversion"
      : [9, 10, 11].includes(bi) && t.iv.includes(bi) ? "3rd inversion" : `over ${nm(bass)}`;
  }
  return { type: "chord", root, bass, symbol, name: symbol, label, quality: t.q, suffix: t.s, inversion, pcs: [...pcs], exact, intervals: t.iv };
}

// ---------- Keys ----------

export const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11];
export const MINOR_SCALE = [0, 2, 3, 5, 7, 8, 10];
export function scalePcs(key) {
  return (key.mode === "major" ? MAJOR_SCALE : MINOR_SCALE).map((i) => pc(key.tonic + i));
}

// Krumhansl–Kessler key profiles
const KK_MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const KK_MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

function correlation(a, b) {
  const n = a.length;
  const ma = a.reduce((s, x) => s + x, 0) / n, mb = b.reduce((s, x) => s + x, 0) / n;
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < n; i++) { num += (a[i] - ma) * (b[i] - mb); da += (a[i] - ma) ** 2; db += (b[i] - mb) ** 2; }
  return da && db ? num / Math.sqrt(da * db) : 0;
}

/** Rank the 24 keys for a pitch-class weight histogram (12 numbers). Best first: [{ tonic, mode, r }] */
export function rankKeys(hist) {
  const out = [];
  for (let t = 0; t < 12; t++) {
    const rot = hist.map((_, i) => hist[pc(i + t)]);
    out.push({ tonic: t, mode: "major", r: correlation(rot, KK_MAJOR) });
    out.push({ tonic: t, mode: "minor", r: correlation(rot, KK_MINOR) });
  }
  return out.sort((a, b) => b.r - a.r);
}

/** Collects what was played, fading older notes, and estimates the key. */
export class KeyTracker {
  constructor({ halfLife = 15 } = {}) {
    this.hist = new Array(12).fill(0);
    this.halfLife = halfLife;
    this.last = 0;
  }
  decay(now) {
    if (this.last) {
      const f = 0.5 ** ((now - this.last) / this.halfLife);
      for (let i = 0; i < 12; i++) this.hist[i] *= f;
    }
    this.last = now;
  }
  /** a note was played (velocity 1–127); now in seconds */
  add(note, velocity, now) {
    this.decay(now);
    this.hist[pc(note)] += 0.5 + velocity / 127;
  }
  /** notes held for dt seconds add weight too, so long notes count more */
  hold(notes, dt, now) {
    this.decay(now);
    for (const n of notes) this.hist[pc(n)] += dt * 0.8;
  }
  get total() { return this.hist.reduce((s, x) => s + x, 0); }
  estimate() {
    if (this.total < 3) return null;
    const ranked = rankKeys(this.hist);
    const [a, b] = ranked;
    return { tonic: a.tonic, mode: a.mode, r: a.r, confidence: Math.max(0, Math.min(1, a.r * 0.7 + (a.r - b.r) * 3)), ranked };
  }
  reset() { this.hist.fill(0); this.last = 0; }
}

// ---------- Roman numerals and harmonic function ----------

const MAJOR_DEGREES = { 0: "I", 1: "♭II", 2: "II", 3: "♭III", 4: "III", 5: "IV", 6: "♯IV", 7: "V", 8: "♭VI", 9: "VI", 10: "♭VII", 11: "VII" };
const MINOR_DEGREES = { 0: "I", 1: "♭II", 2: "II", 3: "III", 4: "♯III", 5: "IV", 6: "♯IV", 7: "V", 8: "VI", 9: "♯VI", 10: "VII", 11: "VII" };
// Triad quality on each scale step (minor uses the harmonic-minor V and vii°)
const MAJOR_TRIADS = { 0: "maj", 2: "min", 4: "min", 5: "maj", 7: "maj", 9: "min", 11: "dim" };
const MINOR_TRIADS = { 0: "min", 2: "dim", 3: "maj", 5: "min", 7: "maj", 8: "maj", 10: "maj", 11: "dim" };
export const diatonicTriads = (key) => (key.mode === "major" ? MAJOR_TRIADS : MINOR_TRIADS);

function numeral(interval, quality, suffix, mode) {
  let r = (mode === "major" ? MAJOR_DEGREES : MINOR_DEGREES)[interval];
  const lower = ["min", "dim", "hdim"].includes(quality);
  if (lower) r = r.replace(/[IV]+/, (m) => m.toLowerCase());
  if (quality === "dim") r += "°";
  if (quality === "hdim") r += "ø";
  if (quality === "aug") r += "+";
  if (/7|9|6/.test(suffix || "")) {
    const ext = suffix.replace(/^m(?!aj)/, "").replace(/^dim|^aug|b5/g, "");
    r += quality === "hdim" ? "7" : ext;
  } else if (quality === "sus") r += suffix;
  return r;
}

const chordPcsFit = (pcs, allowed) => pcs.every((p) => allowed.has(p));

/**
 * The chord's role in a key: { roman, function, status } where status is "diatonic", "secondary",
 * "borrowed" or "chromatic".
 */
export function analyseChord(chord, key) {
  if (!chord || chord.type !== "chord" || !key) return null;
  const iv = pc(chord.root - key.tonic);
  const scale = new Set(scalePcs(key));
  if (key.mode === "minor") scale.add(pc(key.tonic + 11)); // raised 7th (harmonic minor)
  const roman = numeral(iv, chord.quality, chord.suffix, key.mode);
  const FUNCTIONS = { 0: "tonic (home)", 2: "pre-dominant", 3: "tonic substitute", 4: "tonic substitute", 5: "pre-dominant", 7: "dominant (tension)", 8: "tonic substitute", 9: "tonic substitute", 10: "subtonic", 11: "dominant (leading tone)" };
  if (chordPcsFit(chord.pcs, scale)) return { roman, function: FUNCTIONS[iv] || "", status: "diatonic" };
  // Secondary dominant: a major/dominant chord a 5th above a diatonic chord (other than the tonic)
  const target = pc(iv - 7);
  const triads = diatonicTriads(key);
  if (["maj", "dom"].includes(chord.quality) && target !== 0 && triads[target] && triads[target] !== "dim") {
    const tRoman = numeral(target, triads[target], "", key.mode);
    return { roman: `V${chord.quality === "dom" ? "7" : ""}/${tRoman}`, function: `secondary dominant: pulls to ${tRoman}`, status: "secondary", target };
  }
  const parallel = { tonic: key.tonic, mode: key.mode === "major" ? "minor" : "major" };
  if (chordPcsFit(chord.pcs, new Set(scalePcs(parallel)))) {
    return { roman, function: `borrowed from ${keyName(parallel)}`, status: "borrowed" };
  }
  return { roman, function: "chromatic", status: "chromatic" };
}

// ---------- Next-chord suggestions ----------

const SUFFIX = { maj: "", min: "m", dim: "dim", dom: "7" };
const TYPE_BY_SUFFIX = Object.fromEntries(CHORD_TYPES.map((t) => [t.s, t]));

/** A chord to suggest: root interval from the tonic and quality ("maj", "min", "dim", "dom") */
function makeChord(key, interval, quality, reason, kind = "common") {
  const root = pc(key.tonic + interval);
  const flats = rootUsesFlats(key, root);
  const t = TYPE_BY_SUFFIX[SUFFIX[quality]];
  const pcs = t.iv.map((i) => pc(root + i));
  // voice it from the root in the octave below middle C
  const base = 48 + root;
  const notes = t.iv.map((i) => base + i);
  return {
    root, quality, pcs, notes, reason, kind,
    symbol: pcName(root, flats) + t.s,
    roman: numeral(interval, quality === "dom" ? "dom" : quality, quality === "dom" ? "7" : "", key.mode),
  };
}

const MAJOR_MOVES = {
  0: [[5, "maj", "IV: the subdominant, moves away from home"], [7, "maj", "V: the dominant, builds tension"], [9, "min", "vi: the relative minor, same notes but sadder"], [2, "min", "ii: a gentle step towards V"]],
  2: [[7, "dom", "ii → V: the classic jazz and pop move"], [11, "dim", "vii°: leading-tone chord, leads home"], [5, "maj", "IV: shares two notes with ii"]],
  4: [[9, "min", "vi: down a fifth, smooth"], [5, "maj", "IV: step up"], [0, "maj", "I: back home"]],
  5: [[7, "maj", "V: IV → V → I is the strongest cadence"], [0, "maj", "I: the plagal 'amen' cadence"], [2, "min", "ii: relative of IV"]],
  7: [[0, "maj", "I: authentic cadence, resolves home"], [9, "min", "vi: deceptive cadence, a surprise"], [5, "maj", "IV: the rock 'backdoor' move"]],
  9: [[5, "maj", "IV: vi → IV, the pop progression"], [2, "min", "ii: down a fifth"], [7, "maj", "V: back towards home"]],
  11: [[0, "maj", "I: the leading tone resolves home"], [4, "min", "iii"]],
};
const MINOR_MOVES = {
  0: [[5, "min", "iv: minor subdominant, dark"], [7, "maj", "V: the dominant (raised 7th) pulls home strongly"], [8, "maj", "VI: a warm major chord"], [3, "maj", "III: the relative major"], [10, "maj", "VII: modal, folk/rock sound"]],
  2: [[7, "dom", "ii° → V: the minor-key pre-dominant"], [0, "min", "i: home"]],
  3: [[8, "maj", "VI: down a fifth"], [5, "min", "iv"], [10, "maj", "VII: back to the subtonic"]],
  5: [[7, "maj", "V: iv → V → i cadence"], [0, "min", "i: plagal cadence"], [10, "maj", "VII"]],
  7: [[0, "min", "i: resolves home"], [8, "maj", "VI: deceptive cadence"]],
  8: [[10, "maj", "VII: VI → VII → i, the epic minor climb"], [5, "min", "iv"], [2, "dim", "ii°"]],
  10: [[3, "maj", "III: down a fifth"], [0, "min", "i: modal cadence home"], [8, "maj", "VI"]],
  11: [[0, "min", "i: leading tone resolves home"]],
};

/**
 * Suggest next chords in a key after `chord` (may be null). Returns [{ symbol, roman, notes, pcs, reason, kind }]
 * with kind "common" (diatonic moves) or "colour" (secondary dominants, borrowed chords).
 */
export function suggestNext(chord, key) {
  if (!key) return [];
  const out = [];
  const moves = key.mode === "major" ? MAJOR_MOVES : MINOR_MOVES;
  const analysis = chord && chord.type === "chord" ? analyseChord(chord, key) : null;
  const iv = chord && (chord.type === "chord" || chord.type === "note") ? pc(chord.root - key.tonic) : null;
  if (analysis?.status === "secondary") {
    const q = diatonicTriads(key)[analysis.target];
    out.push(makeChord(key, analysis.target, q, "resolve the secondary dominant"));
  }
  const list = iv != null && moves[iv] && (!analysis || analysis.status === "diatonic") ? moves[iv] : moves[0];
  if (iv == null || !moves[iv] || (analysis && analysis.status !== "diatonic" && analysis.status !== "secondary")) {
    const home = key.mode === "major" ? "maj" : "min";
    if (iv !== 0) out.push(makeChord(key, 0, home, "back home to the tonic"));
  }
  for (const [i, q, why] of list) out.push(makeChord(key, i, q, why));
  // Colour: a secondary dominant to the first diatonic suggestion that isn't the tonic
  const tgt = list.map(([i, q]) => ({ i, q })).find((x) => x.i !== 0 && x.q !== "dim");
  if (tgt) out.push(makeChord(key, pc(tgt.i + 7), "dom", `secondary dominant: leads strongly into ${numeral(tgt.i, tgt.q, "", key.mode)}`, "colour"));
  if (key.mode === "major") {
    out.push(makeChord(key, 5, "min", "iv borrowed from the parallel minor: bittersweet", "colour"));
    out.push(makeChord(key, 10, "maj", "♭VII borrowed from the minor: rock and Mixolydian sound", "colour"));
  } else {
    out.push(makeChord(key, 5, "maj", "IV borrowed from the major: the Dorian lift", "colour"));
    out.push(makeChord(key, 1, "maj", "♭II, the Neapolitan: dramatic, leads to V", "colour"));
  }
  // drop duplicates (same symbol) and the chord being played
  const seen = new Set(chord?.type === "chord" ? [chord.symbol.split("/")[0]] : []);
  return out.filter((s) => (seen.has(s.symbol) ? false : (seen.add(s.symbol), true)));
}

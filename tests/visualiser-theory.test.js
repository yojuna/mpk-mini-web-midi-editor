// Tests for web/visualiser/js/theory.js (chord names, keys, Roman numerals, suggestions).
// Run: node tests/visualiser-theory.test.js

const path = require("path");
const { pathToFileURL } = require("url");

const failures = [];
function check(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}: ${JSON.stringify(actual)}${ok ? "" : `  (expected ${JSON.stringify(expected)})`}`);
  if (!ok) failures.push(name);
}

(async () => {
  const T = await import(pathToFileURL(path.join(__dirname, "..", "web", "visualiser", "js", "theory.js")).href);
  const sym = (notes, flats) => T.detectChord(notes, flats)?.symbol;

  // Note names (Akai: 60 = C4)
  check("noteName 60", T.noteName(60), "C4");
  check("noteName 61 flats", T.noteName(61, true), "Db4");
  check("A4 = 440 Hz", T.noteFreq(69), 440);

  // Chords
  check("C major", sym([60, 64, 67]), "C");
  check("C major spread over octaves", sym([48, 64, 67, 72]), "C");
  check("A minor", sym([57, 60, 64]), "Am");
  check("C/E 1st inversion", [sym([52, 60, 67]), T.detectChord([52, 60, 67]).inversion], ["C/E", "1st inversion"]);
  check("C/G 2nd inversion", T.detectChord([55, 60, 64]).inversion, "2nd inversion");
  check("G7", sym([55, 59, 62, 65]), "G7");
  check("G7/F 3rd inversion", T.detectChord([53, 59, 62, 67]).inversion, "3rd inversion");
  check("Cmaj7", sym([60, 64, 67, 71]), "Cmaj7");
  check("Dm7", sym([62, 65, 69, 72]), "Dm7");
  check("Bm7b5", sym([59, 62, 65, 69]), "Bm7b5");
  check("Bdim", sym([59, 62, 65]), "Bdim");
  check("Cdim7 named from the bass", sym([60, 63, 66, 69]), "Cdim7");
  check("Caug", sym([60, 64, 68]), "Caug");
  check("Csus4", sym([60, 65, 67]), "Csus4");
  check("Csus2", sym([60, 62, 67]), "Csus2");
  check("C6 (C in the bass)", sym([60, 64, 67, 69]), "C6");
  check("Am7 (A in the bass, same notes as C6)", sym([57, 60, 64, 67]), "Am7");
  check("Cadd9", sym([60, 62, 64, 67]), "Cadd9");
  check("G9", sym([55, 59, 62, 65, 69]), "G9");
  check("C5 power chord", sym([48, 55]), "C5");
  check("Bb with flats", sym([58, 62, 65], true), "Bb");
  check("Ebm7 with flats", sym([63, 66, 70, 73], true), "Ebm7");
  check("Interval: major 3rd", T.detectChord([60, 64]).name, "major 3rd");
  check("Interval: tritone", T.detectChord([60, 66]).name, "tritone");
  check("Single note", T.detectChord([64]).symbol, "E");
  check("Extra note named", sym([60, 64, 67, 66]), "C(+F#)");
  check("Empty", T.detectChord([]), null);

  // Keys
  const hist = (notes) => { const h = new Array(12).fill(0); notes.forEach((n) => (h[T.pc(n)] += 1)); return h; };
  const top = (h) => { const k = T.rankKeys(h)[0]; return T.keyName(k); };
  check("C major scale → C major", top(hist([60, 62, 64, 65, 67, 69, 71, 60, 67, 64, 60])), "C major");
  check("A minor melody → A minor", top(hist([57, 60, 64, 57, 59, 60, 62, 64, 57, 52, 57, 69])), "A minor");
  check("G major (F#) → G major", top(hist([67, 71, 74, 66, 67, 69, 71, 72, 74, 67, 62, 67])), "G major");
  check("F major spelt with flats", T.keyName({ tonic: 5, mode: "major" }) + " " + T.keyUsesFlats({ tonic: 5, mode: "major" }), "F major true");
  check("D minor uses flats", T.keyUsesFlats({ tonic: 2, mode: "minor" }), true);
  const kt = new T.KeyTracker();
  [60, 64, 67, 65, 69, 72, 67, 71, 74, 60, 64, 67].forEach((n, i) => kt.add(n, 100, i * 0.5));
  const est = kt.estimate();
  check("KeyTracker: I–IV–V–I in C", [T.keyName(est), est.confidence > 0.4], ["C major", true]);

  // Roman numerals
  const C = { tonic: 0, mode: "major" }, Am = { tonic: 9, mode: "minor" };
  const rn = (notes, key) => T.analyseChord(T.detectChord(notes), key);
  check("I in C", rn([60, 64, 67], C).roman, "I");
  check("ii7 in C", rn([62, 65, 69, 72], C).roman, "ii7");
  check("V7 in C", rn([55, 59, 62, 65], C).roman, "V7");
  check("vii° in C", rn([59, 62, 65], C).roman, "vii°");
  check("viiø7 in C", rn([59, 62, 65, 69], C).roman, "viiø7");
  check("Imaj7 in C", rn([60, 64, 67, 71], C).roman, "Imaj7");
  check("D7 in C = V7/V (secondary)", [rn([62, 66, 69, 72], C).roman, rn([62, 66, 69, 72], C).status], ["V7/V", "secondary"]);
  check("E in C = V/vi", rn([64, 68, 71], C).roman, "V/vi");
  check("Bb in C = ♭VII borrowed", [rn([58, 62, 65], C).roman, rn([58, 62, 65], C).status], ["♭VII", "borrowed"]);
  check("Fm in C = iv borrowed", [rn([65, 68, 72], C).roman, rn([65, 68, 72], C).status], ["iv", "borrowed"]);
  check("i in A minor", rn([57, 60, 64], Am).roman, "i");
  check("E (V) in A minor is diatonic", [rn([52, 56, 59], Am).roman, rn([52, 56, 59], Am).status], ["V", "diatonic"]);
  check("F (VI) in A minor", rn([53, 57, 60], Am).roman, "VI");
  check("G (VII) in A minor", rn([55, 59, 62], Am).roman, "VII");

  // Suggestions
  const sug = (notes, key) => T.suggestNext(T.detectChord(notes), key);
  const s1 = sug([55, 59, 62], C);
  check("After V in C: I first (cadence), vi (deceptive) common", [s1[0].symbol, s1[0].roman, s1.some((s) => s.symbol === "Am" && s.kind === "common")], ["C", "I", true]);
  const s2 = sug([62, 66, 69, 72], C);
  check("After D7 (V7/V) in C: resolve to G", [s2[0].symbol, s2[0].reason], ["G", "resolve the secondary dominant"]);
  const s3 = sug([60, 64, 67], C);
  check("After I in C: no 'C' suggested again, has colour chords", [s3.some((s) => s.symbol === "C"), s3.some((s) => s.kind === "colour")], [false, true]);
  check("♭VII in C is spelt Bb, not A#", s3.some((s) => s.symbol === "Bb"), true);
  check("rootUsesFlats: Bb in C yes, F# in G no", [T.rootUsesFlats(C, 10), T.rootUsesFlats({ tonic: 7, mode: "major" }, 6)], [true, false]);
  check("Suggestions carry playable notes", s3[0].notes.length >= 3, true);
  check("No key → no suggestions", T.suggestNext(null, null), []);
  const s4 = sug([57, 60, 64], Am);
  check("After i in A minor: iv (Dm) and V (E)", [s4.some((s) => s.symbol === "Dm"), s4.some((s) => s.symbol === "E")], [true, true]);

  console.log(failures.length ? `\n${failures.length} failure(s)` : "\nAll checks passed");
  process.exit(failures.length ? 1 : 0);
})();

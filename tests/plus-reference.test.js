// Checks our MPK mini Plus byte map against an independent program: the one Bitwig's official
// extension writes to the keyboard (tests/fixtures/bitwig-program.json). No browser needed.
// Run: node tests/plus-reference.test.js
const fs = require("fs");
const path = require("path");

(async () => {
  const P = await import(path.join(__dirname, "..", "web", "js", "plus-protocol.js"));
  const fx = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "bitwig-program.json")));
  const given = fx.given.split(" ").map(h => parseInt(h, 16));
  const msg = new Uint8Array(2902);
  msg.set(given);
  msg[2901] = 0xF7;

  let failed = 0;
  const check = (label, actual, expected) => {
    const ok = JSON.stringify(actual) === JSON.stringify(expected);
    if (!ok) failed++;
    console.log(`${ok ? "PASS" : "FAIL"}  ${label}: ${JSON.stringify(actual)}${ok ? "" : ` (expected ${JSON.stringify(expected)})`}`);
  };

  check("Write header F0 47 7F 54 64, length 2894, slot 0", [...msg.slice(0, 5), (msg[5] << 7) | msg[6], msg[7]], [0xF0, 0x47, 0x7F, 0x54, 0x64, 2894, 0]);
  const payload = msg.slice(7, 2901);
  const prog = P.parsePlusProgram(payload);
  check("Name at p+1", prog.name, "Bitwig");
  check("Pad channel 10, aftertouch Poly, keys ch 1", [payload[17], payload[18], payload[19]], [9, 2, 0]);
  check("Octave centre, transpose 0, tempo 120", [payload[20], payload[21], prog.tempo], [4, 12, 120]);
  check("Pads 36-51, CC 16-31, PC 0-15", [prog.pads[0].note, prog.pads[15].note, prog.pads[0].cc, prog.pads[15].cc, prog.pads[15].program], [36, 51, 16, 31, 15]);
  // Bitwig binds the knobs as relative encoders: our knob +3 = 1 means Relative.
  check("Knobs CC 70-77, mode 1 (Relative)", prog.knobs.map(k => [k.cc, k.mode]), [70, 71, 72, 73, 74, 75, 76, 77].map(c => [c, 1]));
  // Bitwig's keyboard note input listens for CC 10 and CC 11: joystick in 1 CC mode on those CCs.
  check("Joystick X 1CC on CC 10, Y 1CC on CC 11", [payload[50], payload[51], payload[53], payload[54]], [1, 10, 1, 11]);
  check("CV block defaults (p+36-42)", Array.from(payload.slice(36, 43)), [0, 0, 0, 0, 2, 2, 6]);
  check("Program tail", prog.tail, [16, 0, 2, 9]);
  check("Sequencer area empty", prog.keySequence.length, 0);

  console.log(failed ? `${failed} check(s) failed` : "All checks passed");
  process.exit(failed ? 1 : 0);
})();

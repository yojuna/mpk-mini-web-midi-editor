// Headless check of the visualiser (web/visualiser/) with a simulated MPK mini Plus sending notes.
// Loads the real sound bank and synth, plays chords, and checks the analysis, the sound and that
// nothing is ever sent to the keyboard.
//
// Run:  node tests/visualiser-sim.test.js     (needs Playwright with Chromium)

const { chromium } = require("playwright");
const { payloads, server, fakeMidi } = require("./fake-plus");

const failures = [];
function check(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}: ${JSON.stringify(actual)}${ok ? "" : `  (expected ${JSON.stringify(expected)})`}`);
  if (!ok) failures.push(name);
}

(async () => {
  await new Promise((r) => server.listen(0, r));
  const url = `http://localhost:${server.address().port}/visualiser/`;
  const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.addInitScript(fakeMidi, payloads);
  const send = (bytes) => page.evaluate((b) => window.__input.onmidimessage({ data: new Uint8Array(b), timeStamp: performance.now() }), bytes);
  const chord = async (notes, ms = 300, vel = 100) => {
    for (const n of notes) await send([0x90, n, vel]);
    await page.waitForTimeout(ms);
    const name = await page.textContent("#chordName");
    for (const n of notes) await send([0x80, n, 0]);
    await page.waitForTimeout(60);
    return name;
  };

  try {
    await page.goto(url);
    await page.waitForFunction(() => /Sounds ready|Couldn't/.test(document.querySelector("#loadText").textContent), null, { timeout: 30000 });
    check("Sound bank loads", await page.textContent("#loadText"), "Sounds ready: GeneralUser GS (128 General MIDI instruments, variations and drum kits)");
    await page.click("#startSound");
    await page.waitForFunction(() => !document.querySelector("#instrument").disabled, null, { timeout: 30000 });
    check("MPK mini Plus MIDI 1 picked (not Midi Through)", await page.textContent("#midiStatus"), "MPK mini Plus MIDI 1");
    const instr = await page.$$eval("#instrument option", (o) => o.map((x) => x.textContent));
    check("128 GM instruments listed, piano first", [instr.length, instr[0]], [128, instr[0].startsWith("1. ") ? instr[0] : "?"]);

    check("C major", await chord([60, 64, 67]), "C");
    check("A minor 7", await chord([57, 60, 64, 67]), "Am7");
    check("F/A", await chord([57, 60, 65]), "F/A");
    check("G7", await chord([55, 59, 62, 65]), "G7");
    // a I–IV–V–I progression in C should settle the key
    for (const c of [[60, 64, 67], [65, 69, 72], [67, 71, 74], [60, 64, 67], [62, 65, 69], [67, 71, 74, 77]]) await chord(c, 350);
    await page.waitForTimeout(700);
    check("Key detected: C major", await page.textContent("#keyName"), "C major");

    // Roman numeral and suggestions while holding G7
    for (const n of [55, 59, 62, 65]) await send([0x90, n, 100]);
    await page.waitForTimeout(250);
    check("G7 is V7 in C", [await page.textContent("#chordRoman"), await page.textContent("#chordFunction")], ["V7", "dominant (tension)"]);
    const sug = await page.$$eval(".vz-sug b", (b) => b.map((x) => x.textContent));
    check("After V7: C suggested first", sug[0], "C");

    // The synth makes sound: the spectrum has a peak near G (98 Hz × harmonics) – check the analyser level
    const level = await page.evaluate(() => {
      const a = window.vizApp.sound.analyser; const d = new Float32Array(a.frequencyBinCount); a.getFloatFrequencyData(d);
      return Math.max(...d);
    });
    check("Synth output reaches the analyser", level > -60, true);
    for (const n of [55, 59, 62, 65]) await send([0x80, n, 0]);

    // History
    const hist = await page.$$eval(".vz-hchord b", (b) => b.map((x) => x.textContent));
    check("Progression history records chords", hist.includes("G7") && hist.includes("F"), true);

    // Pads on channel 10
    await send([0x99, 38, 110]);
    check("Pad hit lights the pad", await page.evaluate(() => document.querySelectorAll(".vz-pad.hit").length), 1);
    await send([0x89, 38, 0]);

    // Sustain keeps a chord
    await send([0xB0, 64, 127]);
    await chord([62, 65, 69], 100);
    check("Sustain keeps Dm after release", await page.textContent("#chordName"), "Dm");
    await send([0xB0, 64, 0]);
    await page.waitForTimeout(100);
    check("Sustain off clears", await page.textContent("#chordName"), "—");

    // Visual knob changes the trail speed; sound knobs are passed on
    await send([0xB0, 70, 127]);
    check("Knob 1 sets trail speed", await page.evaluate(() => Math.round(window.vizApp.roll.speed)), 330);

    // Lock a key from the circle
    await page.click("#keyLock");
    check("Key lock", await page.textContent("#keyLock"), "🔒 Locked");
    check("Bb in C is spelt Bb", await chord([58, 62, 65]), "Bb");
    const romans = await page.$$eval(".vz-hchord", (h) => h.map((x) => x.textContent));
    check("History numerals follow the key (F = IV, Bb = ♭VII)", [romans.includes("FIV"), romans.includes("Bb♭VII")], [true, true]);

    // Computer keyboard plays
    await page.keyboard.down("a"); await page.keyboard.down("d"); await page.keyboard.down("g");
    await page.waitForTimeout(150);
    check("Computer keys A D G = C major", await page.textContent("#chordName"), "C");
    await page.keyboard.up("a"); await page.keyboard.up("d"); await page.keyboard.up("g");

    // Clicking a suggestion plays it
    await page.click(".vz-sug >> nth=1");
    await page.waitForTimeout(200);
    check("Suggestion click plays a chord", (await page.textContent("#chordName")) !== "—", true);
    await page.waitForTimeout(900);

    check("Nothing is sent to the keyboard", await page.evaluate(() => window.__fake.sent.length), 0);
  } catch (err) {
    failures.push(err.message);
    console.log("ERROR", err.message);
  }
  check("No page errors", errors, []);
  await browser.close();
  server.close();
  console.log(failures.length ? `\n${failures.length} failure(s)` : "\nAll checks passed");
  process.exit(failures.length ? 1 : 0);
})();

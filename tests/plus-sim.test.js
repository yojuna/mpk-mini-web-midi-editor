// Headless check of MPK mini Plus mode against a simulated keyboard.
// Replays real program dumps (tests/fixtures/plus-dumps.json) through a fake Web MIDI API.
//
// Run:  node tests/plus-sim.test.js
// Needs: Playwright with Chromium (`require('playwright')`). No other dependencies.
// Exits non-zero on failure.

const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

const { payloads, server, fakeMidi } = require("./fake-plus");

const failures = [];
function check(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}: ${JSON.stringify(actual)}${ok ? "" : `  (expected ${JSON.stringify(expected)})`}`);
  if (!ok) failures.push(name);
}

(async () => {
  await new Promise(r => server.listen(0, r));
  const url = `http://localhost:${server.address().port}/`;
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  let acceptConfirms = false; // only the write test's confirm() prompts are expected
  page.on("dialog", d => {
    if (acceptConfirms && d.type() === "confirm") return d.accept();
    errors.push(`dialog: ${d.message()}`); d.dismiss();
  });
  await page.addInitScript(fakeMidi, payloads);

  try {
    await page.goto(url);
    await page.click("#connectMidiBtn");
    await page.waitForFunction(() => document.querySelector("#presetNameInput").value === "MPC", null, { timeout: 5000 });

    check("Plus mode on", await page.evaluate(() => document.body.classList.contains("device-plus")), true);
    check("Through port skipped", await page.textContent("#connStatusText"), "Connected: MPK mini Plus MIDI 1");
    check("37 keys", await page.$$eval(".piano-key", k => k.length), 37);
    check("Akai note names (48 = C3, 84 = C6)", await page.$$eval(".piano-key .key-label", l => [l[0].textContent, l[l.length - 1].textContent]), ["C3", "C6"]);
    check("Play-only panels hidden", await page.isVisible(".sound-panel") || await page.isVisible("#sendDeviceBtn"), false);
    check("Knob CCs", await page.$$eval(".knob-cc-input", i => i.map(x => +x.value)), [70, 71, 72, 73, 74, 75, 76, 77]);
    check("Octave (p+20 = 5)", await page.textContent("#octValDisplay"), "1");
    check("Tempo (p+30/31)", await page.inputValue("#arpTempo"), "120");
    check("Pad aftertouch Poly (p+18)", await page.inputValue("#aftertouchSelect"), "2");
    check("Arp fields (mode/swing/octave/clock/div)",
      await page.evaluate(() => ["arpMode", "arpSwing", "arpOctave", "arpClock", "arpTimeDiv"].map(id => document.getElementById(id).value)),
      ["0", "0", "0", "0", "2"]);
    check("CV Trig clock option for the Plus", await page.$$eval("#arpClock option", o => o.map(x => x.value)), ["0", "1", "2"]);

    // Change tracker
    await page.click("#plusSnapBtn");
    await page.waitForFunction(() => document.querySelector("#plusSnapLog").value.includes("baseline"));
    await page.evaluate(() => { window.__fake.live[20] = 6; window.__fake.live[23] = 1; });
    await page.fill("#plusSnapLabel", "test change");
    await page.click("#plusSnapBtn");
    await page.waitForFunction(() => document.querySelector("#plusSnapLog").value.includes("test change"));
    const log = await page.inputValue("#plusSnapLog");
    check("Tracker finds p+20 and p+23", log.includes("p+20") && log.includes("p+23"), true);

    // Auto-watch
    await page.click("#plusWatchBtn");
    await page.waitForFunction(() => /watching… [2-9]/.test(document.querySelector("#plusWatchStatus").textContent), null, { timeout: 5000 });
    await page.selectOption("#plusStepSelect", "Arp config: Gate");
    await page.evaluate(() => { window.__fake.live[33] = 60; });
    await page.waitForFunction(() => document.querySelector("#plusSnapLog").value.includes("p+33"), null, { timeout: 5000 });
    await page.click("#plusStepNextBtn");
    await page.evaluate(() => { window.__fake.live[25] = 4; });
    await page.waitForFunction(() => document.querySelector("#plusSnapLog").value.includes("p+25"), null, { timeout: 5000 });
    await page.waitForFunction(() => document.querySelector("#plusSnapLog").value.includes("p+33"), null, { timeout: 5000 });
    await page.fill("#plusSnapLabel", "gate 60");
    await page.press("#plusSnapLabel", "Enter");
    await page.click("#plusWatchBtn");
    const wlog = await page.inputValue("#plusSnapLog");
    const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#plusSaveLogBtn")]);
    check("Save log downloads a .txt", /^mpk-mini-plus_log_.*\.txt$/.test(dl.suggestedFilename()), true);
    check("Auto-watch logs p+33 change, note, stop", [/\[Arp config: Gate\] p\+33 .*50 -> 60/.test(wlog), wlog.includes("STEP: Arp config: BPM"), /\[Arp config: BPM\] p\+25 .*2 -> 4 \(1\/8 → 1\/16\)/.test(wlog), wlog.includes("NOTE: gate 60"), wlog.includes("auto-watch stopped")], [true, true, true, true, true]);

    // Another slot
    await page.click('.slot-btn[data-slot="2"]');
    await page.waitForFunction(() => document.querySelector("#presetNameInput").value === "AbletonLive", null, { timeout: 5000 });
    check("Slot 2 name", await page.inputValue("#presetNameInput"), "AbletonLive");

    // Safety: before the owner clicks the test write, only identity requests and 0x66 reads
    const bad = await page.evaluate(() => window.__fake.sent.filter(b =>
      !(b[1] === 0x7E && b[4] === 0x01) && !(b[1] === 0x47 && b[3] === 0x54 && b[4] === 0x66)).length);
    check("Nothing but identity/read requests sent (before the test write)", bad, 0);

    // Test write is locked until a backup exists
    check("Test write disabled before backup", await page.isDisabled("#plusTestWriteBtn"), true);
    acceptConfirms = true;
    const [bk] = await Promise.all([page.waitForEvent("download", { timeout: 15000 }), page.click("#plusBackupBtn")]);
    check("Backup downloads one .syx", /^mpk-mini-plus_backup_all-slots_.*\.syx$/.test(bk.suggestedFilename()), true);
    const bkBytes = fs.readFileSync(await bk.path());
    check("Backup = 9 read replies, slots 0-8", [bkBytes.length, [...Array(9)].map((_, i) => bkBytes[i * 2902 + 7]), bkBytes[4], bkBytes[2901]], [9 * 2902, [0, 1, 2, 3, 4, 5, 6, 7, 8], 0x67, 0xF7]);
    check("Test write enabled after backup", await page.isDisabled("#plusTestWriteBtn"), false);

    const liveBefore = await page.evaluate(() => window.__fake.live.slice());
    await page.fill("#plusTestName", "WRITE TEST");
    await page.click("#plusTestWriteBtn");
    await page.waitForFunction(() => /verified|differs|❌/.test(document.querySelector("#plusWriteStatus").textContent), null, { timeout: 8000 });
    check("Test write verified", (await page.textContent("#plusWriteStatus")).startsWith("✅ Written and verified"), true);
    const liveAfter = await page.evaluate(() => window.__fake.live.slice());
    const changedOffsets = liveAfter.map((b, i) => (b !== liveBefore[i] ? i : -1)).filter(i => i >= 0);
    check("Only name bytes (p+1-16) changed on the device", changedOffsets.every(i => i >= 1 && i <= 16) && changedOffsets.length > 0, true);
    check("Device name now WRITE TEST", String.fromCharCode(...liveAfter.slice(1, 11)), "WRITE TEST");
    const writes = await page.evaluate(() => window.__fake.sent.filter(b => b[4] === 0x64).map(b => [b.length, b[5], b[6], b[7]]));
    check("Exactly one write, 2902 bytes, slot 0", writes, [[2902, 0x16, 0x4E, 0]]);

    await page.click("#plusUndoWriteBtn");
    await page.waitForFunction(() => /Undo/.test(document.querySelector("#plusWriteStatus").textContent), null, { timeout: 8000 });
    check("Undo verified", await page.textContent("#plusWriteStatus"), "✅ Undo written and verified.");
    const liveUndone = await page.evaluate(() => window.__fake.live.slice());
    check("Device back to the original bytes", JSON.stringify(liveUndone) === JSON.stringify(liveBefore), true);
    // Automatic checks: pass the first by sending the expected MIDI, skip to a screen check, answer, stop
    const origLive = await page.evaluate(() => window.__fake.live.slice());
    const midiIn = (arr) => page.evaluate(a => window.__input.onmidimessage({ data: new Uint8Array(a), timeStamp: performance.now() }), arr);
    await page.click("#plusAutoStartBtn");
    await page.waitForFunction(() => /Hit pad 1/.test(document.querySelector("#plusAutoPrompt").textContent), null, { timeout: 8000 }).catch(async e => {
      console.log("DBG", await page.textContent("#plusAutoStatus"), "|", await page.textContent("#plusAutoPrompt"), "|", (await page.inputValue("#plusSnapLog")).split("\n").slice(-4).join(" // "), errors); throw e; });
    const padNoteWritten = await page.evaluate(() => window.__fake.live[56]);
    await midiIn([0x99, 41, 100]);
    await page.waitForFunction(() => /Check 2 of/.test(document.querySelector("#plusAutoStatus").textContent), null, { timeout: 8000 });
    for (let k = 0; k < 40; k++) {
      const st = await page.textContent("#plusAutoStatus");
      if (/Scale type/.test(st) && /Expected on screen/.test(await page.textContent("#plusAutoExpected"))) break;
      if (await page.isVisible("#plusAutoSkipBtn")) await page.click("#plusAutoSkipBtn");
      await page.waitForTimeout(150);
    }
    const scaleWritten = await page.evaluate(() => [window.__fake.live[43], window.__fake.live[45]]);
    await page.click("#plusAutoYesBtn");
    await page.waitForFunction(() => /Chord type/.test(document.querySelector("#plusAutoStatus").textContent), null, { timeout: 8000 });
    await page.click("#plusAutoStopBtn");
    await page.waitForFunction(() => /AUTO-CHECK done/.test(document.querySelector("#plusAutoStatus").textContent), null, { timeout: 8000 });
    const alog = await page.inputValue("#plusSnapLog");
    check("Auto-check wrote the test values to Live", [padNoteWritten, scaleWritten], [41, [1, 6]]);
    check("Auto-check results logged", [/AUTO-CHECK pad-note: PASS/.test(alog), /AUTO-CHECK scale-name: PASS/.test(alog), /original Live program restored and verified/.test(alog)], [true, true, true]);
    const liveRestored = await page.evaluate(() => window.__fake.live.slice());
    check("Auto-check restored the original Live bytes", JSON.stringify(liveRestored) === JSON.stringify(origLive), true);

    // Live editing: change knob 1 CC in the inspector and arp mode in the main controls, send, verify
    await page.click('.slot-btn[data-slot="0"]');
    await page.waitForFunction(() => document.querySelector("#plusPendingInfo").textContent === "No unsent changes.", null, { timeout: 5000 });
    const liveBeforeEdit = await page.evaluate(() => window.__fake.live.slice());
    await page.fill('input[data-off="168"]', "81");
    await page.dispatchEvent('input[data-off="168"]', "change");
    await page.selectOption("#arpMode", "3");
    await page.waitForFunction(() => /2 unsent change/.test(document.querySelector("#plusPendingInfo").textContent), null, { timeout: 5000 });
    check("Pending edits listed", await page.textContent("#plusPendingInfo"), "2 unsent change(s): Arp mode, knob 1 cc");
    await page.click("#plusSendLiveBtn");
    await page.waitForFunction(() => /Sent to Live|❌/.test(document.querySelector("#plusWriteStatus").textContent), null, { timeout: 8000 });
    check("Send to Live verified", (await page.textContent("#plusWriteStatus")).startsWith("✅ Sent to Live and verified (2"), true);
    const liveAfterEdit = await page.evaluate(() => window.__fake.live.slice());
    const editDiff = liveAfterEdit.map((v, i) => (v !== liveBeforeEdit[i] ? `p+${i}:${liveBeforeEdit[i]}->${v}` : null)).filter(Boolean);
    check("Only the edited bytes changed on the device", editDiff, ["p+24:0->3", "p+168:70->81"]);
    check("No pending edits after send", await page.textContent("#plusPendingInfo"), "No unsent changes.");
    check("Tempo input disabled for the Plus", await page.isDisabled("#arpTempo"), true);

    // Discard: typing alone (no blur) registers the edit; discard restores it
    await page.fill('input[data-off="169"]', "5");
    check("Typing enables Discard", await page.isDisabled("#plusRevertBtn"), false);
    await page.click("#plusRevertBtn");
    check("Discard restores the cell and clears pending", [await page.inputValue('input[data-off="169"]'), await page.textContent("#plusPendingInfo")], [String(liveAfterEdit[169]), "No unsent changes."]);
    await page.selectOption("#arpMode", "1");
    await page.click("#plusRevertBtn");
    check("Discard restores main controls", await page.inputValue("#arpMode"), "3");

    // Undo last send writes the pre-send Live back
    await page.click("#plusUndoSendBtn");
    await page.waitForFunction(() => /undone|❌/.test(document.querySelector("#plusWriteStatus").textContent), null, { timeout: 8000 });
    const liveUndoSend = await page.evaluate(() => window.__fake.live.slice());
    check("Undo last send restores the device", JSON.stringify(liveUndoSend) === JSON.stringify(liveBeforeEdit), true);

    // Clicking from a main control or a cell into another cell keeps what is typed there
    await page.click('.slot-btn[data-slot="0"]');
    await page.waitForFunction(() => document.querySelector("#plusPendingInfo").textContent === "No unsent changes.");
    await page.click(".knob-cc-input >> nth=1");
    await page.keyboard.press("Control+A"); await page.keyboard.type("90");
    await page.click('input[data-off="63"]');
    await page.keyboard.press("Control+A"); await page.keyboard.type("44");
    await page.click('input[data-off="64"]');
    await page.keyboard.press("Control+A"); await page.keyboard.type("33");
    await page.click("#plusPendingInfo");
    await page.waitForTimeout(100);
    check("Typing after clicking between controls and cells is kept",
      [await page.textContent("#plusPendingInfo"), await page.inputValue('input[data-off="63"]'), await page.inputValue('input[data-off="64"]')],
      ["3 unsent change(s): pad 2 note, pad 2 cc, knob 2 cc", "44", "33"]);
    await page.click("#plusRevertBtn");

    // Compare with the original programs (read only)
    const writesBeforeCompare = await page.evaluate(() => window.__fake.sent.filter(b => b[4] === 0x64).length);
    await page.click("#plusCompareRefBtn");
    await page.waitForFunction(() => /identical to|differ from|failed/.test(document.querySelector("#plusCompareResult").textContent), null, { timeout: 15000 });
    const cmp = await page.textContent("#plusCompareResult");
    check("Compare: stored programs identical to the originals", cmp.includes("All 8 stored programs are identical"), true);
    check("Compare: Live's unsaved changes vs program 1 listed (octave)", /unsaved changes compared with program 1[\s\S]*p\+20/.test(cmp), true);
    // Compare with the backup file: change program 4 in the fake first
    await page.evaluate(() => { window.__p4 = true; });
    await page.setInputFiles("#plusCompareFile", { name: "backup.syx", mimeType: "application/octet-stream", buffer: bkBytes });
    await page.waitForFunction(() => /backup\.syx|failed/.test(document.querySelector("#plusCompareResult").textContent) && /identical to|differ from|failed/.test(document.querySelector("#plusCompareResult").textContent), null, { timeout: 15000 });
    const cmpFile = await page.textContent("#plusCompareResult");
    check("Compare with file: program 4 change found", /Program 4 "FLStudio20": 1 byte\(s\) differ[\s\S]*p\+20/.test(cmpFile) && cmpFile.includes("1 stored program(s) differ"), true);
    check("Compare sends no writes", await page.evaluate(() => window.__fake.sent.filter(b => b[4] === 0x64).length), writesBeforeCompare);

    const anyOtherSlot = await page.evaluate(() => window.__fake.sent.filter(b => b[4] === 0x64 && b[7] !== 0).length);
    check("No write ever targets a stored slot", anyOtherSlot, 0);
  } catch (err) {
    failures.push(err.message);
    console.log("ERROR", err.message, "\n", err.stack.split("\n").find(l => l.includes("plus-sim.test.js")));
    try { console.log("STATE", await page.textContent("#plusAutoStatus"), "|", await page.textContent("#plusAutoPrompt"), "|", await page.textContent("#plusAutoExpected"), "|", (await page.inputValue("#plusSnapLog")).split("\n").slice(-5).join(" // ")); } catch (_) {}
  }

  check("No page errors", errors, []);
  await browser.close();
  server.close();
  console.log(failures.length ? `\n${failures.length} failure(s)` : "\nAll checks passed");
  process.exit(failures.length ? 1 : 0);
})();

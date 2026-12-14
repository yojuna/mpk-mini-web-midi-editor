// Takes the README screenshots of MPK mini Plus mode against the simulated keyboard
// (tests/fake-plus.js, real dumps from the owner's keyboard). Nothing touches real hardware.
//
// Run:  node tools/take-screenshots.js [scale]     (writes docs/screenshots/plus-*.png and visualiser-*.png)

const { chromium } = require("playwright");
const path = require("path");
const { payloads, server, fakeMidi } = require("../tests/fake-plus");

const OUT = path.join(__dirname, "..", "docs", "screenshots");
const scale = Number(process.argv[2] || 2);

(async () => {
  await new Promise(r => server.listen(0, r));
  const url = `http://localhost:${server.address().port}/`;
  const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: scale });
  page.on("dialog", d => d.accept());
  page.on("pageerror", e => console.error("pageerror", e.message));
  await page.addInitScript(fakeMidi, payloads);
  const shot = async (name, sel, opts = {}) => {
    const file = path.join(OUT, `plus-${name}.png`);
    if (sel) await page.locator(sel).first().screenshot({ path: file, ...opts });
    else await page.screenshot({ path: file, ...opts });
    console.log("wrote", file);
  };
  // Incoming MIDI from the "keyboard", for the monitor and the on-screen feedback
  const play = (bytes) => page.evaluate(b => window.__input.onmidimessage({ data: new Uint8Array(b), timeStamp: performance.now() }), bytes);

  try {
    await page.goto(url);
    await page.click("#connectMidiBtn");
    await page.waitForFunction(() => document.querySelector("#presetNameInput").value === "MPC");
    await page.waitForTimeout(500);
    await shot("overview", null);

    // Played notes / knob / pad: on-screen feedback and the event monitor
    await play([0x90, 60, 100]); await play([0x90, 64, 90]); await play([0xB0, 70, 64]);
    await play([0x99, 36, 110]); await play([0xB0, 1, 45]); await play([0xE0, 0, 80]);
    await page.waitForTimeout(150);
    await shot("keys-pads", ".pads-panel");
    await shot("keybed", ".keybed-panel");
    await shot("knobs", ".knobs-panel");
    await shot("arp", ".arp-panel");
    for (const b of [[0x80, 60, 0], [0x80, 64, 0], [0x89, 36, 0]]) await play(b);
    await shot("monitor", "#midiMonitorSection");


    // Backup, then edit two values and see the pending list
    await page.click("#plusBackupBtn");
    await page.waitForFunction(() => /9 slots|Backed up/i.test(document.querySelector("#plusBackupStatus").textContent), null, { timeout: 15000 });
    await page.selectOption("#arpMode", "3");
    await page.fill(".knob-cc-input >> nth=0", "80");
    await page.dispatchEvent(".knob-cc-input >> nth=0", "change");
    await page.fill('input[data-off="56"]', "40");
    await page.dispatchEvent('input[data-off="56"]', "change");
    await page.waitForTimeout(200);
    await shot("edit-pending", ".plus-write-card >> nth=0");
    await shot("decoded-pending", ".plus-grid .plus-card >> nth=0");
    await page.click("#plusSendLiveBtn");
    await page.waitForFunction(() => !document.querySelector("#plusUndoSendBtn").disabled, null, { timeout: 8000 });
    await shot("backup", ".plus-write-card >> nth=1");
    await page.click("#plusCompareRefBtn");
    await page.waitForFunction(() => /identical to|differ from/.test(document.querySelector("#plusCompareResult").textContent), null, { timeout: 15000 });
    await shot("compare", ".plus-write-card >> nth=2");

    // Automatic checks: first prompt
    await page.click("#plusAutoStartBtn");
    await page.waitForFunction(() => document.querySelector("#plusAutoPrompt").textContent.length > 0, null, { timeout: 8000 });
    await page.waitForTimeout(300);
    await shot("autocheck", ".plus-write-card >> nth=3");
    await page.click("#plusAutoStopBtn");
    await page.waitForFunction(() => document.querySelector("#plusSnapLog").value.includes("original Live program restored"), null, { timeout: 8000 });

    // Auto-watch: change two settings on the "keyboard" while it polls
    await page.click("#plusClearLogBtn");
    await page.click("#plusWatchBtn");
    await page.waitForTimeout(700);
    await page.selectOption("#plusStepSelect", { label: "Scales config: Scale type" });
    await page.evaluate(() => { window.__fake.live[45] = 6; });
    await page.waitForTimeout(700);
    await page.selectOption("#plusStepSelect", { label: "Arp config: Gate" });
    await page.evaluate(() => { window.__fake.live[33] = 75; });
    await page.waitForTimeout(700);
    await page.fill("#plusSnapLabel", "screen shows GATE 75%");
    await page.press("#plusSnapLabel", "Enter");
    await page.waitForTimeout(900);
    await page.click("#plusWatchBtn");
    await shot("tracker", ".plus-grid .plus-card >> nth=1");

    // Visualiser
    const vz = await browser.newPage({ viewport: { width: 1440, height: 1100 }, deviceScaleFactor: scale });
    vz.on("pageerror", e => console.error("pageerror", e.message));
    await vz.addInitScript(fakeMidi, payloads);
    const vsend = (b) => vz.evaluate((b) => window.__input.onmidimessage({ data: new Uint8Array(b), timeStamp: 0 }), b);
    const vshot = async (name, sel, opts = {}) => {
      const file = path.join(OUT, `visualiser-${name}.png`);
      if (sel) await vz.locator(sel).first().screenshot({ path: file, ...opts });
      else await vz.screenshot({ path: file, ...opts });
      console.log("wrote", file);
    };
    await vz.goto(url + "visualiser/");
    await vz.waitForFunction(() => /Sounds ready/.test(document.querySelector("#loadText").textContent), null, { timeout: 30000 });
    await vshot("start", null);
    await vz.click("#startSound");
    await vz.waitForFunction(() => !document.querySelector("#instrument").disabled, null, { timeout: 30000 });
    for (const c of [[48, 60, 64, 67], [45, 57, 60, 64], [41, 57, 60, 65], [43, 55, 59, 62, 65]]) {
      for (const n of c) await vsend([0x90, n, 90 + (n % 20)]);
      await vz.waitForTimeout(500);
      for (const n of c) await vsend([0x80, n, 0]);
      await vz.waitForTimeout(80);
    }
    await vsend([0x99, 36, 120]);
    for (const n of [50, 62, 65, 69, 72]) { await vsend([0x90, n, 70 + n % 40]); await vz.waitForTimeout(90); }
    await vz.waitForTimeout(500);
    await vshot("main", null, { fullPage: true });
    await vshot("now", ".vz-now");
    await vshot("circle", ".vz-circle-card");
    await vshot("suggest", ".vz-suggest");
    await vz.click('.vz-tab[data-view="both"]');
    for (const n of [48, 60, 64, 67]) await vsend([0x90, n, 110]);
    await vz.waitForTimeout(450);
    for (const n of [48, 60, 64, 67]) await vsend([0x80, n, 0]);
    for (const n of [53, 57, 60, 65]) await vsend([0x90, n, 110]);
    await vz.waitForTimeout(450);
    for (const n of [53, 57, 60, 65]) await vsend([0x80, n, 0]);
    for (const n of [55, 59, 62, 67]) await vsend([0x90, n, 110]);
    await vz.waitForTimeout(500);
    await vshot("sound", ".vz-spectrum");
    for (const n of [55, 59, 62, 67]) await vsend([0x80, n, 0]);
  } catch (e) {
    console.error(e); process.exitCode = 1;
  } finally {
    await browser.close(); server.close();
  }
})();

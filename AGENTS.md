# AGENTS.md

Instructions for AI coding agents (Claude Code, Codex, Cursor, …) working on this repository.
`CLAUDE.md` imports this file, so keep shared guidance here.

## What this project is

A zero-dependency, browser-only Web MIDI editor for Akai keyboards, hosted on GitHub Pages:
**https://yojuna.github.io/mpk-mini-web-midi-editor/**

- Forked from [sebos69/mpk-mini-play-editor](https://github.com/sebos69/mpk-mini-play-editor), which
  targets the **MPK mini Play mk3** (SysEx model `0x50`).
- **This fork's goal: full support for the Akai MPK mini Plus** (SysEx model `0x54`), the keyboard
  the owner actually has. The Plus can be read (all slots) and edited in the Live slot (backup
  first, only verified fields, read-back verified). Writing stored programs 1–8 is not implemented.
- The Plus protocol is being reverse-engineered by observing the device's own SysEx replies.
  Every finding goes into [`PROTOCOL-PLUS.md`](PROTOCOL-PLUS.md).

## The device (MPK mini Plus) in one screen

Full summary: [`docs/reference/mpk-mini-plus-device.md`](docs/reference/mpk-mini-plus-device.md).
Every parameter and value list from Akai's User Guide v1.2: [`docs/reference/user-guide-v1.2-notes.md`](docs/reference/user-guide-v1.2-notes.md).

- 37 keys, 16 RGB pads (banks A/B), 8 endless knobs, pitch + mod wheels, joystick, arp, sequencer,
  scales/chords, CV/Gate, DIN MIDI in/out. MCU: Artery AT32F415. USB VID `0x09E8`, PID `0x0054`.
- Owner's unit: **firmware 1.1.3** (Akai "v1.13").
- USB ports (Linux): `MPK mini Plus MIDI 1` = controls **and SysEx** (use this one);
  `MPK mini Plus MIDI 2` = the DIN MIDI in/out as a computer interface. Linux lists
  `Midi Through Port-0` first; never select it.
- Identity: request `F0 7E 7F 06 01 F7` → reply `F0 7E 7F 06 02 47 54 00 19 00 01 01 03 00 …`.
- Read a program: `F0 47 7F 54 66 00 01 <slot> F7` → `F0 47 7F 54 67 16 4E <2894-byte payload> F7`.
  Slot 0 = live state (RAM), slots 1–8 = stored programs.
- Payload = slot byte + the firmware's 331-byte program + 2 unknown bytes + the key sequence
  (p+334, 64 steps × 8 notes × 3 bytes: note, velocity, length) + the drum sequence (p+1870,
  64 steps × 16 pads velocity bytes, step-major).
  Our offset `p+N` = hackai-mpk's program offset `N − 1`.
- Default map (program 1 "MPC"): keys ch 1; pads notes 36–51 on ch 10 (CC 16–31, PC 0–15);
  knobs CC 70–77; mod wheel CC 1; transport CC 115–119; sustain CC 64.
- Note names: for the Plus the editor uses Akai's convention (middle C = 60 = C4; the keys span C3–C6 at
  the centre octave). The Play mk3 mode keeps the original convention (60 = C3). Name keys this way in
  test instructions: the arp shortcut keys are the lowest 26 keys, C3 … C#5, and have their function
  printed above them on the keyboard; refer to those printed labels. The shortcuts use physical keys
  (the octave shift does not move them). Have the owner centre the octave (Oct− + Oct+ together, p+20 = 4)
  so the event stream's note names match.
- Arp, Tap Tempo, Note Repeat, Full Level, Oct±, Bank A/B, Scales, Chords, Shift, Home, Prog Select
  and the encoder send **no MIDI**; they change state inside the keyboard (visible in slot 0).

## Owner's setup

- Linux desktop, Google Chrome (Web MIDI + SysEx permission), MPK mini Plus over USB.
- GitHub Pages deploys **from `main`** via `.github/workflows/deploy.yml` (publishes `web/`).
  Pushing to any other branch does not change the live site.
- Agents usually run in a **cloud container**: there is no USB device there. Anything involving the
  real keyboard is done by the owner in their browser, who reports results (console output,
  change-tracker logs, `.syx` dumps). Do not claim hardware behaviour you have not seen reported.
- The cloud network blocks most non-GitHub hosts (akaipro.com, cdn.inmusicbrands.com, manual
  mirrors). Public GitHub repos can be cloned read-only for research.

## Repository map

| Path | What |
|---|---|
| `web/index.html` | Single-page app. Elements with class `play-only` are hidden for the Plus, `plus-only` shown only for it |
| `web/js/app.js` | UI controller. `detectDevice()` / `setDeviceModel()` switch between `"play"` and `"plus"`; Plus read path: `readPlusProgram()`, `applyPlusPayload()`, Program Inspector (`renderPlusInspector()`, `takePlusSnapshot()`) |
| `web/js/midi.js` | Web MIDI manager: port auto-select, identity request, Play mk3 and Plus SysEx requests |
| `web/js/plus-protocol.js` | **MPK mini Plus protocol**: message builders, payload parser, field table with confidence levels, diff helpers |
| `web/js/plus-autocheck.js` | Automatic checks: write a test value to Live, read back, confirm from MIDI or the screen, restore |
| `web/js/plus-reference-programs.js` | The owner's programs 1–8 as first read (before any write); used by Compare |
| `web/visualiser/` | **Visualiser** page (read-only MIDI input, no SysEx): `js/theory.js` music theory (pure, tested), `stage.js` keyboard + note trail, `circle.js` circle of fifths (SVG), `spectrum.js` spectrum/spectrogram, `sound.js` SpessaSynth + sound bank, `midi-input.js`, `main.js` |
| `web/vendor/spessasynth/` | SpessaSynth (Apache-2.0), vendored ES module + AudioWorklet; rebuilt with `tools/vendor-spessasynth.sh` |
| `web/soundfonts/` | GeneralUser GS v2.0.3 converted to `.sf3` (`tools/convert-soundfont.mjs`), with its licence |
| `web/js/protocol.js` | Play mk3 protocol and `.mpkminiplaymk3` file codec (original project) |
| `web/js/factory-presets.js` | Play mk3 factory presets (base64) |
| `web/css/app.css` | Styles; Plus mode rules are at the end (`body.device-plus …`) |
| `PROTOCOL-PLUS.md` | **Source of truth for the Plus protocol**: byte map, confidence, evidence, test plan, reference dumps |
| `PROTOCOL.md` | Play mk3 protocol (original project) |
| `docs/reference/` | External sources index, device summary, User Guide v1.2 extraction, notes on hackai-mpk firmware analysis. Official PDFs in `docs/reference/manuals/` |
| `tests/plus-sim.test.js` | Headless test: fake Web MIDI replaying real dumps from `tests/fixtures/plus-dumps.json` |
| `tests/fake-plus.js` | Shared test helpers: static server + fake Web MIDI MPK mini Plus |
| `tools/take-screenshots.js` | Regenerates the README screenshots (`docs/screenshots/plus-*.png`) against the fake keyboard |
| `tests/visualiser-theory.test.js`, `tests/visualiser-sim.test.js` | Visualiser: theory unit tests; page test with a simulated keyboard, the real synth and sound bank |
| `tests/run-all.sh`, `tests/container/Dockerfile` | Runs every suite; lean test image (Node + Playwright, Chromium headless shell only), also used by CI |
| `tests/plus-reference.test.js` | Checks the byte map against Bitwig's program write (`tests/fixtures/bitwig-program.json`) |
| `README.md` | User guide: features, step-by-step usage, safety, troubleshooting (update it and the screenshots when the UI changes) |
| `quickstart.txt`, `akai.txt` | Leftovers from the original project (Play mk3 editor guide text, a stub) |

## Commands

```bash
# Serve locally (Web MIDI works on localhost)
python3 -m http.server 8000 --directory web
```

```bash
# Test Plus mode against the simulated keyboard (needs Playwright + Chromium)
node tests/plus-sim.test.js
node tests/plus-reference.test.js
node tests/visualiser-theory.test.js
node tests/visualiser-sim.test.js

# All four suites at once, in the lean test container (only Docker needed)
docker build -t mpk-tests tests/container
docker run --rm --init --ipc=host -v "$PWD:/repo:ro" mpk-tests
```

CI runs the same container on every push and PR; `main` deploys to GitHub Pages only when it passes.

```bash
# Syntax check
node --check web/js/app.js && node --check web/js/midi.js && node --check web/js/plus-protocol.js
```

No build step, no npm dependencies. Keep it that way: plain ES modules, no frameworks, no CDN.
The one exception, agreed with the owner: the visualiser's synth, SpessaSynth, is **vendored** as prebuilt
files in `web/vendor/spessasynth/` (with licences), and the GeneralUser GS sound bank is hosted in
`web/soundfonts/` (its licence asks for a local copy, not links to the author's downloads). Nothing is loaded
from a CDN at run time. The visualiser never sends MIDI to the keyboard.

## Ground rules

1. **Writes to the MPK mini Plus are limited to the owner-triggered Live test write** in the Program
   Inspector: it needs a backup of all 9 slots first, writes slot 0 (live RAM) only, changes only the
   name bytes, then reads back and compares every byte (and offers Undo). The **automatic checks**
   (`web/js/plus-autocheck.js`, owner-started, also after a backup) write one test value at a time to
   slot 0, read back, check the keyboard's MIDI or ask the owner about the screen, and restore the
   original Live program at the end. **Live editing** ("Edit and send to Live", owner-pressed, after
   a backup) reads Live, applies only the edited bytes (all must pass `isPlusEditableOffset()`, i.e.
   verified fields), writes slot 0 and verifies the read-back. `buildPlusLiveWrite()` refuses any slot but 0. Do not add other writes (stored slots 1–8, other commands, automatic
   writes) unless the owner explicitly asks in the current conversation. `tests/plus-sim.test.js`
   checks that nothing but identity/`0x66` reads is sent before the owner clicks, and that no write
   ever targets a stored slot.
2. **Record every finding in `PROTOCOL-PLUS.md`**: offset, values seen, meaning, confidence
   (✅ verified on our device · 🔷 from hackai-mpk firmware analysis · 🟡 likely · ❓ unknown) and the
   evidence (which test, which values). Keep `web/js/plus-protocol.js` (`PLUS_HEADER_FIELDS`,
   pad/knob parsing) in sync with it. Add new raw dumps to the appendix and to `tests/fixtures/`.
3. **Change one thing at a time** when decoding: snapshot slot 0, change one setting on the
   keyboard, snapshot again, note what the keyboard's screen shows. The Program Inspector's change
   tracker does this in the app. Prefer its **Auto-watch** (polls slot 0 with read-only `0x66`,
   logs every change with a timestamp; the owner types screen notes with Enter): give the owner a
   list of things to change and ask for the copied log, instead of step-by-step snapshots.
4. **Don't break the Play mk3 mode.** Plus-specific behaviour is gated on `this.deviceModel === "plus"`.
5. **Don't reverse-engineer Akai's Program Editor software** (its licence forbids it), and don't commit
   Akai's copyrighted manuals or scripts. Link to them from `docs/reference/README.md` instead.
6. **Don't copy code from GPL projects** (hackai-mpk, Universal Controller Script) into this MIT repo.
   Facts are fine, with attribution; write our own code and our own wording.
7. Deploying = merging into `main`. Only do that, or open a pull request, when the owner asks.

## Open work (see PROTOCOL-PLUS.md §7 for the full list)

- Mostly done (round 2e): arp, note repeat, scales/chords, global menu, pad and knob fields, CV
  (p+36 – p+42) and joystick (p+50 – p+55; swapped compared with hackai-mpk). Still open: tempo/BPM
  storage (not in the read-back) and p+332/333. Sequencer layout verified (key seq p+334, drum
  seq p+1870 step-major).
- Write support: format confirmed by Bitwig's extension and Afterhours, ✅ by the owner's Live
  name test and ✅ by 22 automatic checks on Live (all read back; meanings confirmed from MIDI,
  playback and screen). Live editing is implemented. Next (owner's call): write stored slots 1–8,
  Plus preset files, a sequence editor.
  Plus preset files (`.mpkminiplus`) later.

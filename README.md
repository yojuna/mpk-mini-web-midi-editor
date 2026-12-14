# Akai MPK mini Plus — Web MIDI Editor

<p align="center">
  <a href="https://yojuna.github.io/mpk-mini-web-midi-editor/"><strong>▶ Open the editor: https://yojuna.github.io/mpk-mini-web-midi-editor/</strong></a>
  <br>
  <em>Runs in Chrome (or Edge, Brave, Opera). No install, no drivers, no account. Works on Linux.</em>
</p>

A browser-only editor for the **Akai MPK mini Plus** (37 keys, 16 pads, 8 knobs, arpeggiator, sequencer,
scales/chords, CV/Gate). It reads every program from the keyboard, decodes all of its settings, and lets you
edit the keyboard's **Live** program safely: a backup of all slots comes first, only verified fields can be
changed, and every write is read back and compared byte by byte.

It is a fork of [sebos69/mpk-mini-play-editor](https://github.com/sebos69/mpk-mini-play-editor), the editor for
the **MPK mini Play mk3**. That mode still works: plug in a Play mk3 and the page switches to it (see
[the original Play mk3 editor](#the-original-play-mk3-editor) below).

<p align="center">
  <img src="docs/screenshots/plus-overview.png" alt="The editor connected to an MPK mini Plus" width="900">
</p>

> [!NOTE]
> Akai's own Program Editor doesn't run on Linux. Everything this editor knows about the Plus was worked out
> by reading the keyboard's own replies and testing on a real unit (firmware 1.1.3), then cross-checked with
> other open-source projects. The full byte map, with the evidence for each field, is in
> [**`PROTOCOL-PLUS.md`**](PROTOCOL-PLUS.md).

> [!TIP]
> **New: the Visualiser** — **https://yojuna.github.io/mpk-mini-web-midi-editor/visualiser/**
> Play your keyboard and see the notes, chord names, key, circle of fifths, next-chord suggestions and a
> live spectrum, with real instrument sounds. [More below](#visualiser).

## Contents

- [What it can do](#what-it-can-do)
- [What it doesn't do (yet)](#what-it-doesnt-do-yet)
- [Safety: what is written to the keyboard](#safety-what-is-written-to-the-keyboard)
- [Step by step](#step-by-step)
  - [1. Connect](#1-connect)
  - [2. Look at your programs](#2-look-at-your-programs)
  - [3. Back up all slots](#3-back-up-all-slots)
  - [4. Edit and send to Live](#4-edit-and-send-to-live)
  - [5. Keep or undo the result](#5-keep-or-undo-the-result)
- [Feature reference](#feature-reference)
- [Troubleshooting](#troubleshooting)
- [Visualiser](#visualiser)
- [For developers](#for-developers)
- [The original Play mk3 editor](#the-original-play-mk3-editor)

## What it can do

| | |
|---|---|
| **Read** | The Live program (what the keyboard is using now) and stored programs 1–8, with one click each. Reading never changes anything on the keyboard. |
| **Show every setting** | Name, MIDI channels, octave, transpose, arpeggiator, note repeat, scales and chords, CV/Gate, joystick, 16 pads, 8 knobs, plus the key and drum sequences. Each field shows its raw byte, its meaning and how sure we are of it. |
| **Edit the Live program** | Change values on the page, press **Send to Live**. The editor applies only the values you changed, writes the Live slot, reads it back and checks every one of the 2,894 bytes. |
| **Undo** | **Discard unsent edits** before sending; **Undo last send** writes back the Live program exactly as it was before. |
| **Back up** | One `.syx` file with Live and programs 1–8, exactly as the keyboard sent them. |
| **Compare** | Read all slots and compare every byte with your original programs (as first read, before any write) or with a backup file. Shows unsaved changes in Live too. |
| **Check the decoding** | 22 automatic checks: the editor writes one test value to Live, then confirms its meaning from the MIDI the keyboard sends or from what you see on its screen, and restores your program at the end. |
| **Find unknown settings** | Auto-watch reads the Live slot twice a second and logs every byte that changes while you use the keyboard, with decoded values. |
| **Monitor MIDI** | Every note, CC, pitch bend, aftertouch and SysEx message, decoded and in hex. The on-screen pads and keys light up as you play. |

## What it doesn't do (yet)

- **Write stored programs 1–8.** Only the Live slot is written. To keep an edit, save it on the keyboard
  itself (see [step 5](#5-keep-or-undo-the-result)).
- **Restore a backup file to the keyboard.** The backup `.syx` is a safety copy; loading it back is not built yet.
- **Edit the sequencer** (the key and drum sequences are decoded and shown, not edited).
- **Show the live tempo.** The keyboard's current BPM is not in what it sends back, so the Tempo field is disabled for the Plus.
- **Preset files** (`.mpkminiplus`).

## Safety: what is written to the keyboard

| Action | Sends to the keyboard |
|---|---|
| Connect, select a program, Get Device, Auto-watch, Back up, Compare | Read requests only (`0x66`). Nothing changes. |
| **Send to Live** | One write to the **Live slot** (RAM). Needs a backup this session. Only fields marked *verified* can be edited. Read back and compared byte by byte. |
| **Undo last send** | Writes back the Live program as it was before your last send, then checks it. |
| **Live test write** / **Undo** | Changes only the Live program's 16-byte name, then checks it. |
| **Automatic checks** | One test value at a time to the Live slot, each read back; your original Live program is written back at the end or when you press Stop. |

Programs 1–8 are never written by this editor. The code refuses to build a write for any slot but Live, and
the automated tests check that nothing but identity and read requests is sent before you press a button.

## Step by step

### 1. Connect

1. Plug the MPK mini Plus into the computer with USB.
2. Open **https://yojuna.github.io/mpk-mini-web-midi-editor/** in **Google Chrome**.
3. Click **Connect MIDI** (top right). Chrome asks to let the site use MIDI devices: click **Allow**.
   (The editor needs *SysEx* access to read programs; Chrome includes it in this prompt.)
4. The editor picks the right ports by itself: **In** and **Out** show `MPK mini Plus MIDI 1`.
   On Linux, `Midi Through Port-0` is skipped, and `MIDI 2` (the keyboard's DIN MIDI ports) isn't used for editing.
5. The status pill turns green (`Connected: MPK mini Plus MIDI 1`), the title changes to **MPK mini Plus**, the
   page shows 37 keys, and the Live program is read straight away. The Program Inspector header shows the
   firmware version (for example `firmware 1.1.3`).

### 2. Look at your programs

1. The **Program** bar shows **Live** and **1**–**8**. Click one to read it from the keyboard.
   *Live* is what the keyboard is using right now (including changes you made on the keyboard and haven't saved).
2. The panels show the program:

   | Panel | What you see |
   |---|---|
   | **Arpeggiator & MIDI Channels** | Arp on/off, time division, swing, octave range, mode, clock source (Internal / External / CV Trig), keys channel, pad channel |
   | **Q-Link Encoders** | Each knob's name, CC number and range; the value updates when you turn the knob |
   | **MPC Drum Pads** | Bank A / B, each pad's note (with Akai note name), CC and Program Change, and the pad aftertouch mode |
   | **37-Key Keybed** | Octave and transpose; keys light up as you play (middle C = C4, Akai's naming) |
   | **Program Inspector → Decoded settings** | Every setting byte with its meaning, decoded value and confidence |

<p align="center"><img src="docs/screenshots/plus-arp.png" alt="Arpeggiator and MIDI channels" width="900"></p>
<p align="center"><img src="docs/screenshots/plus-knobs.png" alt="Knobs" width="900"></p>
<p align="center"><img src="docs/screenshots/plus-keys-pads.png" alt="Pads; pad 1 lights up while it is hit" width="900"></p>
<p align="center"><img src="docs/screenshots/plus-keybed.png" alt="37-key keybed" width="900"></p>

### 3. Back up all slots

Do this once per session, before any write.

1. Scroll to **Program Inspector → Backup and Live test write**.
2. Click **💾 Back up all slots (.syx)**. The editor reads Live and programs 1–8 and downloads one file,
   `mpk-mini-plus_backup_all-slots_<date-time>.syx` (9 messages of 2,902 bytes).
3. The status line shows that the backup is done; sending to Live, the test write and the automatic checks are now allowed.

Keep the file. It is the exact data the keyboard sent, so it also documents your setup.

<p align="center"><img src="docs/screenshots/plus-backup.png" alt="Backup and Live test write" width="900"></p>

### 4. Edit and send to Live

1. Select **Live** (or a stored program: you can start from program 3 and send its edited values to Live).
2. Change values in either place:
   - the controls in the panels (arp settings, channels, pad notes, knob CCs, octave, transpose, name), or
   - the **white cells** under **Decoded settings** (any verified field, including pad mode/CC/PC/colours,
     knob min/max/mode/name, note repeat, scales, chords, CV and joystick).
3. Changed cells turn **yellow**, and the **Edit and send to Live** card lists them, e.g.
   *“2 unsent change(s): Arp mode, knob 1 cc”*.

   <p align="center"><img src="docs/screenshots/plus-edit-pending.png" alt="Unsent edits listed" width="900"></p>
   <p align="center"><img src="docs/screenshots/plus-decoded-pending.png" alt="Decoded settings with an edited cell in yellow" width="560"></p>

4. Click **⚡ Send to Live**. The editor reads the keyboard's Live slot again, applies **only** the values you
   changed, and asks you to confirm the list. Click **OK**.
5. It writes the Live slot, reads it back and compares all 2,894 bytes. The result appears in the log;
   the keyboard uses the new values at once (its screen shows them when you open the setting).

To throw away edits you haven't sent, click **Discard unsent edits**.

### 5. Keep or undo the result

- **Undo:** click **↩ Undo last send**. The Live program before your last send is written back and checked.
- **Check:** **🔍 Compare with the original programs** confirms that programs 1–8 are unchanged and lists
  anything in Live that differs from its stored program.
- **Keep:** the Live slot is the keyboard's working memory. It is lost when you select another program or
  switch the keyboard off. To store it in one of the keyboard's programs, save it on the keyboard
  (Shift + Home, as described in Akai's User Guide).

## Feature reference

### Program bar

`Live` and `1`–`8` read that slot (`F0 47 7F 54 66 00 01 <slot> F7`). **Get Device** reads the selected slot
again. **Name** shows the program name (16 characters; editable for the Live send).

### Arpeggiator & MIDI Channels

Arp on/off, time division (1/4 … 1/32T, shared with the sequencer), swing (50–75 %), octave range (1–4),
mode (Up, Down, Excl, Incl, Order, Rand), clock (Internal, External, CV Trig), keys/knobs channel and pad
channel. Latch, gate, tap-tempo taps and note repeat are in **Decoded settings**. The tempo field is disabled
for the Plus because the keyboard does not report its live tempo.

### Knobs, pads, keybed, joystick

- **Knobs (8):** CC, min, max, Absolute / Relative mode (relative knobs send 1 clockwise and 127
  counter-clockwise), and a 16-character name.
- **Pads (16, banks A/B):** note, CC, Program Change, what the pad sends (Note / PC / CC), toggle, and the on
  and off colours; pad channel and aftertouch (Off / Channel / Poly).
- **Keybed:** octave (−4 … +4) and transpose (−12 … +12). Keys and pads light up when played.
- **Joystick:** X and Y mode (Pitch, 1 CC, 2 CC) and their CC numbers.

### Program Inspector

- **Decoded settings:** one row per byte: offset (`p+N` in the program), raw value, meaning, decoded value and a
  confidence badge — **verified** (confirmed on a real keyboard), **firmware** (from firmware analysis by
  other projects), **likely**, **unknown**. Verified rows are editable. Pads, knobs and the key and drum
  sequences follow.
- **Edit and send to Live:** see [step 4](#4-edit-and-send-to-live). Buttons: *Send to Live*, *Discard unsent
  edits*, *Undo last send*.
- **Backup and Live test write:** the backup (see [step 3](#3-back-up-all-slots)), and a minimal write test
  that changes only the Live program's name (type a name, *Write name to Live*, then *Undo*). It was the first
  proof that writing works.
- **Compare with the original programs:** reads Live and programs 1–8 and compares all 2,894 bytes of each
  with the programs as first read from the owner's keyboard before this editor wrote anything (these match
  Akai's factory programs), or with a backup `.syx` you pick. Each difference is listed with its decoded
  meaning. Live is also compared with the stored program of the same name, which shows changes made on the
  keyboard that haven't been saved. Read only.

  <p align="center"><img src="docs/screenshots/plus-compare.png" alt="Compare with the original programs" width="900"></p>

- **Raw bytes:** the first 340 bytes of the program in hex.

### Automatic checks

For confirming the byte map on your own keyboard. Needs a backup. Click **▶ Start automatic checks** and
follow the prompt in the card: each check writes one test value to Live, reads it back, and then either
listens for the MIDI the keyboard sends (“Hit pad 1 once” → expects note 41) or asks what the screen shows
(Yes / No / type the answer). *Skip* moves on, *Stop and restore* ends early. Your Live program is written
back at the end. The 22 checks cover pad note/channel/mode/aftertouch, keys channel, octave, transpose, knob CC
and relative mode, joystick X/Y, sequence note length, drum sequence layout, scale, chord, inversion and CV
names. Results go to the log; save it with **Save log**.

<p align="center"><img src="docs/screenshots/plus-autocheck.png" alt="Automatic check waiting for pad 1" width="900"></p>

### Change tracker and auto-watch

For finding where a setting is stored. Nothing is written.

1. Click **👁 Start auto-watch**. The Live slot is read about twice a second.
2. Pick what you are about to change from **Now changing** (or press **Next ▸** to go through the list).
3. Change it on the keyboard. Each changed byte is logged with the time, the step, the old and new value, and the
   decoded meaning when it is known.
4. Optionally type what the screen shows and press **Enter**; it is added as a note.
5. Click the button again to stop, then **📋 Copy log** or **📝 Save log (.txt)**.

Without auto-watch: **📸 Take snapshot**, change one thing, take another snapshot; only the changed bytes are
listed. **💾 Save raw dump (.syx)** saves the current program.

<p align="center"><img src="docs/screenshots/plus-tracker.png" alt="Auto-watch log" width="560"></p>

### MIDI monitor

At the bottom of the page. **Live event stream** decodes notes, CCs, pitch bend, aftertouch, clock and SysEx
(filters at the top right); **SysEx console** shows the raw messages. **Audition RX** plays incoming notes with
a simple browser synth.

<p align="center"><img src="docs/screenshots/plus-monitor.png" alt="MIDI monitor" width="900"></p>

## Troubleshooting

| Problem | What to do |
|---|---|
| “Connect MIDI” does nothing or says Web MIDI is unavailable | Use Chrome (or Edge/Brave/Opera) over `https://` or `localhost`. Firefox and Safari aren't supported. |
| Chrome didn't ask for permission, or you clicked Block | Click the icon left of the address bar → *Site settings* → allow **MIDI devices** (and *control and reprogram MIDI devices*), then reload. |
| Nothing is read | Check that **In** and **Out** are `MPK mini Plus MIDI 1` (not `Midi Through`, not `MIDI 2`). Close other programs that hold the port exclusively. |
| Send to Live is greyed out | It is enabled once you have unsent edits. If it then asks for a backup, do step 3; stop auto-watch before sending. |
| The keyboard's screen still shows the old value | Open the setting again on the keyboard, or press Home. The read-back in the log shows what the keyboard holds. |
| A write reported a mismatch | Press **Undo last send**, or select the program again on the keyboard: the Live slot is reloaded from the stored program. Programs 1–8 are never touched. |

## Visualiser

A second page for playing, seeing and learning: **https://yojuna.github.io/mpk-mini-web-midi-editor/visualiser/**
(or **🎨 Visualiser** in the editor's header). It only listens to the keyboard: nothing is ever sent to it, and it
needs no SysEx permission. Any MIDI keyboard works; the MPK mini Plus is picked automatically.

<p align="center"><img src="docs/screenshots/visualiser-main.png" alt="The visualiser while playing" width="900"></p>

### Getting started

1. Open the page. The sound bank (7.6 MB) starts downloading; it's cached after the first visit.
2. Click **▶ Start with sound** (or **Start silent**: the visuals and the spectrum still work, the sound is muted).
3. Chrome asks to use MIDI devices: click **Allow**. The pill turns green with `MPK mini Plus MIDI 1`.
4. Play. Without a keyboard you can click the on-screen keys or use the computer keys **A W S E D F T G Y H U J K**
   (one octave from C; **Z** / **X** shift the octave, **M** mutes).

### What you see

| Part | What it shows |
|---|---|
| **Now playing** | The chord's name (`Am7`, `C/E`, `G7sus4` …) and what it is (“A minor 7th · 1st inversion”), its **Roman numeral** in the current key and its role (“V7 · dominant (tension)”, “V7/V · secondary dominant”, “♭VII · borrowed from C minor”), and the notes, each in its colour. Two notes show the interval (“major 3rd”). |
| **Key** | The key, worked out from what you've played in the last ~15 seconds (longer and louder notes count more), with a confidence bar and the notes of its scale. **Auto** / **🔒 Locked** fixes it; click a key on the circle to choose one; double-click the key name to start over. |
| **Progression** | The last 12 chords with their numerals in the current key, so you can see the progression you just played. |
| **Circle of fifths** | Major keys outside, their relative minors inside. The key and its two neighbours light up (the chords that fit best), the notes you play glow on the inner ring and are joined into the chord's shape, and arrows point to the suggested next chords. |
| **Try next** | Next-chord suggestions in the key, each with a reason: the usual moves (“V → I: authentic cadence”, “vi → IV: the pop progression”) and **colour** chords (secondary dominants, chords borrowed from the parallel key, the Neapolitan). Hover to see the notes on the keyboard, click to hear the chord. |
| **Keyboard and trail** | 61 keys (C2–C7). Notes glow while held and rise as trails, coloured by note and as bright as you play them; sustained notes stay dimmer. Dots mark the notes of the key's scale. |
| **Sound** | **Spectrum**: what the synth is playing, on a piano-key frequency axis. The strongest peaks are labelled with their note (and how many cents off they are), so you can see each note's harmonics. **Spectrogram**: the last ~30 seconds as a scrolling picture. **Both** shows them together. |
| **Pads** | The 16 pads (banks A/B) with their General MIDI drum sounds; they flash when hit and send a pulse through the trail. Click a pad to hear it. |
| **Knobs** | What each of the 8 knobs does (see below), with its position. |

Colours follow the circle of fifths: notes that are a fifth apart have neighbouring colours, so a key, and the
chords in it, keep a family of colours.

### Sounds

Notes are played by [SpessaSynth](https://github.com/spessasus/spessasynth_lib) with the
[GeneralUser GS](https://schristiancollins.com/generaluser.php) sound bank by S. Christian Collins: all 128
General MIDI instruments plus drum kits. Choose the instrument at the top; **Vol** and **Rev** (reverb) are next
to it. Pads on channel 10 play drums. The mod wheel, sustain pedal, pitch bend and joystick work as on any GM synth.

### Knobs (MPK mini Plus default CCs)

| Knob | CC | Does |
|---|---|---|
| K1 | 70 | Trail speed |
| K2 | 71 | Resonance (sound) |
| K3 | 72 | Release (sound) |
| K4 | 73 | Attack (sound) |
| K5 | 74 | Brightness (sound) |
| K6 | 75 | Glow |
| K7 | 76 | Sparkle (particles) |
| K8 | 77 | Spectrum gain |

The mod wheel also makes the trails shimmer.

<p align="center">
  <img src="docs/screenshots/visualiser-circle.png" alt="Circle of fifths" width="440">
  <img src="docs/screenshots/visualiser-suggest.png" alt="Next-chord suggestions" width="440">
</p>
<p align="center"><img src="docs/screenshots/visualiser-sound.png" alt="Spectrum and spectrogram" width="900"></p>

## For developers

- No build step and no dependencies: plain ES modules in [`web/`](web/). Serve locally with
  `python3 -m http.server 8000 --directory web` and open `http://localhost:8000` (Web MIDI works on localhost).
- [`PROTOCOL-PLUS.md`](PROTOCOL-PLUS.md): the Plus SysEx messages, the full 2,894-byte program map with
  confidence and evidence, the sequence layout, and raw reference dumps.
- [`docs/reference/`](docs/reference/README.md): device summary, notes from Akai's User Guide v1.2, and how other
  open-source projects (Bitwig's controller extension, Afterhours, hackai-mpk) handle the same format.
- Tests (Playwright + Chromium, against a simulated keyboard that replays real dumps):
  ```bash
  node tests/plus-sim.test.js
  ```
  ```bash
  node tests/plus-reference.test.js
  ```
- Visualiser tests: `node tests/visualiser-theory.test.js` (chord names, keys, numerals, suggestions) and
  `node tests/visualiser-sim.test.js` (the page with a simulated keyboard, the real synth and sound bank).
- All tests at once, with only Docker installed:
  ```bash
  docker build -t mpk-tests tests/container
  docker run --rm --init --ipc=host -v "$PWD:/repo:ro" mpk-tests
  ```
  CI runs the same container on every push; the site only deploys from `main` when the tests pass.
- Screenshots in this README: `node tools/take-screenshots.js` (same simulated keyboard).
- [`AGENTS.md`](AGENTS.md): repository map and ground rules (also for AI coding agents).

| File | What |
|---|---|
| `web/js/plus-protocol.js` | Plus messages, payload parser, field table with confidence, edit helpers |
| `web/js/plus-autocheck.js` | The automatic checks |
| `web/js/app.js` | UI controller (Play mk3 and Plus modes) |
| `web/js/midi.js` | Web MIDI: port selection, identity, reads and the Live write |
| `web/js/protocol.js`, `factory-presets.js` | Play mk3 protocol, `.mpkminiplaymk3` files, factory presets |
| `web/visualiser/` | The visualiser: `js/theory.js` (music theory), `stage.js` (keyboard, trail), `circle.js`, `spectrum.js`, `sound.js`, `midi-input.js`, `main.js` |
| `web/vendor/spessasynth/` | SpessaSynth, vendored (Apache-2.0); see its README for how it was built |
| `web/soundfonts/` | GeneralUser GS as `.sf3`, with its licence |

## License

MIT, see [`LICENSE`](LICENSE). Third-party parts keep their own licences: SpessaSynth (Apache-2.0, with fflate
under MIT) in [`web/vendor/spessasynth/licenses/`](web/vendor/spessasynth/licenses/), and GeneralUser GS under
[its own licence](web/soundfonts/GeneralUser-GS-LICENSE.txt). Not affiliated with, sponsored or endorsed by Akai Professional or inMusic Brands,
Inc. “Akai”, “MPK mini Plus” and “MPK mini Play” are trademarks of inMusic Brands, Inc.

---

## The original Play mk3 editor

Everything below is sebos69's original editor for the **MPK mini Play mk3** (SysEx model `0x50`), still included
in this fork: connect a Play mk3 and the page switches to this mode. Its own live site is
https://sebos69.github.io/mpk-mini-play-editor/, and its protocol is documented in [`PROTOCOL.md`](PROTOCOL.md).

<p align="center">
  <img src="docs/screenshots/editor_desktop.png" alt="Akai MPK Mini Play mk3 Web Favorite Editor" width="850">
</p>

### 🎹 Why This Project?

The **Akai MPK Mini Play mk3** is a hybrid controller: it combines a 25-key USB MIDI controller with an internal sound engine (Dream S.A.S. SAM2635 synthesizer DSP with 128 acoustic/synth instruments and 10 drum kits) and a built-in speaker.

However, the official Akai Preset Editor:
- Is a closed-source Windows/macOS desktop application.
- Does not run on **Linux** or **ChromeOS**.
- Requires running installer executables and separate audio drivers.
- Lacks real-time interactive parameter auditioning and live MIDI stream visualization.

This project was built from the ground up by reverse-engineering the USB SysEx protocol and desktop binary format, providing a modern, high-performance, and platform-agnostic web alternative.

---

### ✨ Key Features

#### 🎛️ Full Hardware Parameter Editing
- **Internal Sounds & FX**: Edit the 128 keyboard sound programs, 10 drum kits, low-pass filter cutoff, resonance, attack time, release time, reverb send, stereo chorus depth, and 2-band EQ (Low / High).
- **16 MPC Drum Pads**: Accurate physical 4x2 geometry for Bank A (Pads 1–8) and Bank B (Pads 9–16), customizable MIDI notes, dedicated pad MIDI channel, and selectable Channel or Polyphonic Aftertouch.
- **8 Rotary Q-Link Knobs**: 60+ FPS real-time hardware tracking, custom CC assignments, minimum/maximum ranges, parameter names, and interactive on-screen rotary dragging with mouse wheel and fine-tuning support.
- **4-Way Analog Joystick**: Configure X and Y axes independently for 14-bit Pitch Bend, Single CC (Modulation Wheel), or Dual CC with automatic spring-loaded center release physics.
- **Hardware Arpeggiator**: Control Tempo (60–240 BPM), Time Division (1/4 to 1/32T), Swing (50%–75%), Octave Range (1–4), Playback Modes (Up, Down, Excl, Incl, Order, Rand), Latch, and Internal/External MIDI Clock.
- **Keybed Velocity Sensitivity Calibration**: Visual interactive SVG Bezier curve editor for the 4 hardware velocity thresholds (`p1`, `p2`, `p3`, `p4`) and Black Key Velocity Balance (Opcode `0x13`).

#### ⚡ Automated SysEx Memory Management
- **One-Click Read from Hardware**: Read active configurations directly from the physical keyboard via SysEx (`0x66`).
- **Automated Dual-Write Flash & RAM Sync**: When sending presets, the editor automatically writes to persistent EEPROM (Favorite 1–8) and immediately updates the active sound engine in volatile RAM (Slot 8)—**with zero physical button presses required**.
- **Send to RAM (Live Audition)**: Test sounds and tweaks live through the keyboard's internal speaker without overwriting saved flash memory.
- **Official Factory Presets**: Built-in 1-click loading for all 8 official Akai factory presets.

#### 📊 Real-Time MIDI Stream & Hex Monitor
- **Stutter-Free 60 FPS Event Logging**: Real-time monitoring for Note On/Off, CC, Pitch Bend, Aftertouch, Clock, and SysEx.
- **Synchronized Visual Feedback**: On-screen pads flash and piano keys depress in real time when played on the physical keyboard.
- **Raw SysEx Hex Console**: Inspect exact transmitted and received byte sequences.
- **Local Sound Audition Preview**: Integrated Web Audio piano and drum synthesizers to preview sounds in your browser when not listening through the keyboard's speaker.

#### 💾 Desktop Preset Compatibility
- **Import & Export `.mpkminiplaymk3`**: Full two-way compatibility with preset files saved by the official Akai desktop editor.

---

### 🚀 Quick Start Guide

#### 1. Requirements
- An **Akai MPK mini Play mk3** connected via a standard USB cable.
- A Chromium-based browser supporting the Web MIDI API:
  - **Google Chrome** (v43+)
  - **Microsoft Edge** (v79+)
  - **Brave Browser**
  - **Opera**

#### 2. Getting Connected
1. Open the application (either hosted on GitHub Pages or locally via a local server).
2. Click the **Connect MIDI** button in the top navigation bar.
3. When prompted by your browser, grant **MIDI and System Exclusive permissions**.
4. The status pill will change to `Connected: MPK mini Play mk3`.
5. Click **Get Device** to pull your current hardware preset into the editor.

> [!WARNING]
> ### ⚠️ Crucial Mode Notice: "Internal Sounds" vs. "MIDI Controller" Mode
> On the physical keyboard, whether the **`INTERNAL SOUNDS`** button is ON or OFF drastically changes the MIDI data transmitted over USB:
> - **When `INTERNAL SOUNDS` is OFF ("MIDI Controller Mode")**: The 4 rotary knobs transmit your custom programmed CC numbers (e.g., CC 70–77) and adhere to your configured Min/Max value ranges. **This is the mode you should use with DAWs and custom MIDI mappings.**
> - **When `INTERNAL SOUNDS` is ON ("Internal Sounds Mode")**: The 4 knobs control internal sound engine FX (Cutoff, Resonance, Reverb, Chorus, Attack, Release, EQ Low, EQ High). When turned, they send internal synth FX parameters instead of your custom CC numbers, and Min/Max limits are ignored.
> 
> If the knobs in your DAW or MIDI monitor appear to send unexpected CC numbers or ignore Min/Max limits, verify that **`INTERNAL SOUNDS` is toggled OFF on your MPK**.

### 🔬 Reverse-Engineered Hardware Protocol

Comprehensive documentation for developers, hackers, and synth enthusiasts is available in [**`PROTOCOL.md`**](PROTOCOL.md).

#### Quick Protocol Highlights:
- **Akai Manufacturer ID**: `0x47`
- **Device ID**: `0x7F` (Host Broadcast) / `0x00` (Hardware Reply)
- **Model Code**: `0x50` (`AD21` / MPK Mini Play mk3)
- **Opcode `0x66`**: Request Preset (`F0 47 7F 50 66 00 01 <slot> F7`)
- **Opcode `0x67`**: Hardware Preset Response (`F0 47 00 50 67 01 58 <slot> <215 bytes payload> F7`)
- **Opcode `0x64`**: Write Preset (`F0 47 7F 50 64 01 58 <target> <215 bytes payload> F7`)
  - Target `0x00`–`0x07`: Writes to Flash EEPROM (Favorites 1–8).
  - Target `0x08`: Writes to volatile RAM (Immediate sound engine activation).
- **Opcode `0x13`**: Keybed Velocity Sensitivity Curve Calibration.

#### Internal Sounds Mode Behavior:
The keyboard houses an ARM microcontroller linked via internal UART to a **Dream S.A.S. SAM2635 synthesizer DSP**. The physical `INTERNAL SOUNDS` button acts as a **local hardware audio gate** and speaker amplifier mute. It does not transmit any MIDI or SysEx messages across the USB interface. To prevent sound collisions when connected to a computer, the web editor includes a persistent **Sound Audition Preview** toggle to easily mute browser audio.

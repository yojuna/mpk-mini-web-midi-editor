# Akai MPK mini Plus: SysEx protocol notes

This fork started as a web editor for the **MPK mini Play mk3**. The **MPK mini Plus** is a
different keyboard, so its SysEx protocol had to be worked out from a real device.
This file records everything found so far, how it was found, and what is still unknown.
Nothing here comes from Akai documentation.

Legend: ✅ verified by a controlled change on our device · 🔷 meaning documented by the hackai-mpk firmware analysis, not yet tested by us · 🟡 likely (fits the data, not yet proven) · ❓ unknown

External sources (manuals, firmware analysis, DAW scripts) are indexed in [`docs/reference/`](docs/reference/README.md).
Parameter names and value lists come from the official User Guide v1.2: [`docs/reference/user-guide-v1.2-notes.md`](docs/reference/user-guide-v1.2-notes.md).

---

## 1. Test device and setup

| Item | Value |
|---|---|
| Keyboard | Akai MPK mini Plus (37 keys, 8 knobs, 16 pads in banks A/B, pitch and mod wheels) |
| Firmware | 1.1.3 (from the identity reply) |
| Host | Linux, Chrome, Web MIDI with SysEx permission |
| Ports | `MPK mini Plus MIDI 1` and `MPK mini Plus MIDI 2`. Linux also lists `Midi Through Port-0` first. |
| Port used | **MIDI 1** for everything (notes, CCs and SysEx). What MIDI 2 carries is not known yet. |

The original editor picked `Midi Through Port-0` automatically, because it is listed first and the
name check only looked for "mpk mini play". Fixed: the editor now skips "Through" ports and prefers
an "MPK mini … MIDI 1" port.

## 2. What already worked without changes (standard MIDI)

Confirmed in the live event stream: every key, every pad (banks A and B), all 8 knobs, the pitch
wheel, the mod wheel and the joystick send MIDI.

These buttons send **no MIDI** over USB. That is expected, because they change settings inside the
keyboard: Arp, Tap Tempo, Note Repeat, Full Level, Oct−/Oct+, the push encoder, Bank A/B, Scales,
Chords, Shift, Home, Prog Select. Their effect shows up in the notes played afterwards (for example
Oct+ shifts the note numbers by 12).

## 3. Identity (Universal Device Inquiry) ✅

Request (standard MIDI, read-only): `F0 7E 7F 06 01 F7`

Reply from the Plus:

```
F0 7E 7F 06 02 47 54 00 19 00 01 01 03 00 00 00 00 00 <15 ASCII bytes: serial number> 00 F7
```

| Bytes | Meaning |
|---|---|
| `F0 7E 7F 06 02` | Identity reply |
| `47` | Manufacturer: Akai |
| `54 00` | Family 0x0054 (7-bit little endian). **This is also the model byte in Akai SysEx.** |
| `19 00` | Family member 0x0019 |
| `01 01 03 00` | Firmware version 1.1.3 |
| `00 00 00 00` | Padding |
| ASCII | Serial number of the unit |

For comparison, the Play mk3 uses model byte `0x50`.

## 4. Reading a program ✅

Request (read-only):

```
F0 47 7F 54 66 00 01 <slot> F7
```

Reply:

```
F0 47 7F 54 67 <lenHi> <lenLo> <payload> F7
```

- `lenHi lenLo` is a 7-bit split length: `(0x16 << 7) | 0x4E = 2894` bytes of payload.
- The whole message is 2902 bytes: 7 header bytes, 2894 payload bytes and `F7`.
- Payload byte 0 echoes the slot number.
- Slots 0, 1 and 2 all answered. Slots 3–8 have not been tested yet.
- ✅ **Slot 0 is the live (RAM) state.** It changes as soon as a button is pressed, without saving.
- 🟡 Slots 1–8 are probably the stored programs 1–8. Slot 1 was named "MPC" and slot 2 "AbletonLive".

The reply uses the same command numbers as the Play mk3 (`0x66` request, `0x67` data), but the
length field and payload are different: the Play mk3 sends 215 bytes, the Plus 2894.

## 5. Payload map

`p+N` is an offset into the payload. `p+0` is the slot byte.

### 5.1 Overview

The payload is the slot byte followed by the firmware's **331-byte program** (p+1 … p+331), then
2562 more bytes. Independent firmware analysis (hackai-mpk, see
[`docs/reference/hackai-mpk-notes.md`](docs/reference/hackai-mpk-notes.md)) describes the same
331-byte program: **our `p+N` = their program offset `N − 1`**. Every field we verified ourselves
lands where their layout puts it.

| Offset | Size | Content | Status |
|---|---|---|---|
| p+0 | 1 | Slot number | ✅ |
| p+1 | 16 | Program name, ASCII, zero-padded | ✅ |
| p+17 | 39 | Settings (channels, octave, arp, tempo, joystick, scales/chords, CV), see 5.2 | partly |
| p+56 | 112 | 16 pads × 7 bytes, see 5.3 | ✅ note/CC/PC, 🔷 the rest |
| p+168 | 160 | 8 knobs × 20 bytes, see 5.4 | ✅ CC/min/max/name, 🔷 mode |
| p+328 | 4 | `10 00 02 09` in every program seen (used by firmware, meaning unknown) | ❓ |
| p+332 | 2 | Unknown. Not the sequence length: auto-check set p+332 = 7 and the Step Editor still showed LEN 16 | ❓ |
| p+334 | 1536 | **Key sequence**: 64 steps × 8 note slots × 3 bytes `note, velocity, length in steps`. Step *s* slot *k* at `p+334 + ((s−1) × 8 + (k−1)) × 3`. A deleted note keeps its note number with velocity and length 0. The gate % applies to the last step of a note | ✅ (auto-check: length 1 → 125 ms, length 4 → 875 ms at 250 ms per step and gate 50%) |
| p+1870 | 1024 | **Drum sequence**: 64 steps × 16 pads, 1 byte each = velocity (0 = no hit), **step-major**: step *s* pad *n* at `p+1870 + (s−1) × 16 + (n−1)` | ✅ (auto-check: p+1871 = 100 played pad 2 on step 1 at velocity 100; p+1872 = 90 played pad 3 at velocity 90) |

The pad and knob layout was checked by rebuilding the slot 0 dump byte for byte (p+0 to p+331).

### 5.2 Settings block (p+17 to p+55)

Values in the "Seen" column are from slots 0 / 1 / 2. "fw" = hackai-mpk program offset.

| Offset | fw | Seen | Meaning | Status | Evidence |
|---|---|---|---|---|---|
| p+17 | 0x10 | 9 / 9 / 9 | Pad MIDI channel 0–15 (9 = ch 10). Global menu `PadCH` | ✅🔷 | Pads send on ch 10; firmware menu |
| p+18 | 0x11 | 2 / 2 / 1 | **Pad aftertouch** 0 Off, 1 Chan, 2 Poly. Global `PadAT` | ✅🔷 | Round 2e: Poly → Chan → Off → Chan → Poly |
| p+19 | 0x12 | 0 / 0 / 0 | **Keyboard MIDI channel** 0–15. Global `MIDI` | ✅🔷 | Round 2e: Ch 1 … Ch 16 |
| p+20 | 0x13 | 5 / 4 / 4 | **Keyboard octave, 4 = centre** | ✅🔷 | Oct+ twice: 4 → 5 → 6 |
| p+21 | 0x14 | 12 | **Transpose** 0–24, 12 = 0. Global `Trans` | ✅🔷 | Round 2e: 0 … 24 swept |
| p+22 | 0x15 | 0 / 0 / 1 | `Tprt` Off/On (transport button behaviour). Global menu | 🔷 | |
| p+23 | 0x16 | 0 | **Arp on/off** | ✅ | Arp on: 0 → 1 |
| p+24 | 0x17 | 0 | **Arp mode**: 0 Up, 1 Down, 2 Excl, 3 Incl, 4 Order, 5 Rand | ✅ | Round 2c: Arp + G#3 … C#4 → 0, 1, 2, 3 (and 4, 5 in round 2b) |
| p+25 | 0x18 | 2 | **Arp time division**: 0 1/4, 1 1/4T, 2 1/8, 3 1/8T, 4 1/16, 5 1/16T, 6 1/32, 7 1/32T | ✅ | Round 2c/2d: every value seen (1/8T → 3, 1/16T → 5, 1/32 → 6). Shared with the sequencer |
| p+26 | 0x19 | 0 | **Arp clock**: 0 Internal, 1 External, 2 CV Trig | ✅ | Round 2c: Sync key 1 → 2, screen "BPM: TRIG" |
| p+27 | 0x1A | 1 / 0 / 0 | **Arp latch** Off/On | ✅ | Round 2c: Latch key 0 → 1 |
| p+28 | 0x1B | 0 | **Arp swing, stored as % − 50**: 0, 5, 7, 9, 11, 14 = 50, 55, 57, 59, 61, 64 % | ✅ | Round 2b: Arp + G4 … B4 → 0, 5, 7, 9, 11; round 2: C5 → 14 |
| p+29 | 0x1C | 3 | **Tap tempo taps** 2–4. Global `Taps` | ✅🔷 | Round 2e: 3 → 2 → 3 → 4 |
| p+30, p+31 | 0x1D–0x1E | `00 78` | **Tempo, 14 bits: (p+30 << 7) \| p+31** = 120 BPM | 🔷 | Tap Tempo changed **nothing** in our test: retest with the arp running |
| p+32 | 0x1F | 0 | **Arp octave range**, 0–3 = 1–4 octaves | ✅ | Round 2c: Oct 1 → 0, Oct 4 → 3 |
| p+33 | 0x20 | 50 | **Arp gate %** (10–99), stored as the percentage | ✅ | Round 2e: arp Config Gate turned up: 68 → 79 one step at a time |
| p+34 | 0x21 | 4 | **Note Repeat time division**, same list as p+25 (0 1/4 … 7 1/32T) | ✅ | Round 2e: Shift + Note Repeat, divisions swept 0 … 7 |
| p+35 | 0x22 | 0 | **Note Repeat on/off** | ✅ | Note Repeat on: 0 → 1 |
| p+36 | 0x23 | 0 | **CV source** 0–19 (20 values: Keyboard, Key Seq, MIDI 1–16, Pads, Drum Seq; order assumed) | ✅ values · ✅ 18 = Pads (auto-check) | Round 2e: swept 0 → 19 |
| p+37 | 0x24 | 0 | **CV note priority** 0–2 = Low, High, Last | ✅ values · 🟡 names | Round 2e: 0 → 2 |
| p+38 | 0x25 | 0 | **CV gate mode** 0 Normal, 1 Legato | ✅ | Round 2e: 0 ↔ 1 |
| p+39 | 0x26 | 0 | **CV mod source**: 0 VEL (key velocity), 1 WHL (mod wheel). Firmware 1.1.3 offers only these two (the guide lists a third, sequence velocity) | ✅ | Round 2f: only VEL and WHL on screen, 0 ↔ 1 |
| p+40 | 0x27 | 2 | CV pitch-bend range in semitones? | 🟡 | Round 2e: 2 → 5 → 2 |
| p+41 | 0x28 | 2 | **CV clock-in division** 0–11 = x4, x2, 1, /1.5 … /48 (2 = 1) | ✅ values · ✅ 5 = /3 (auto-check) | Round 2e: swept 0 → 11 |
| p+42 | 0x29 | 6 | **CV clock-out division** 0–11 = 1, 1/2, 1/4 … 24p, 48p (6 = 1/16) | ✅ values · ✅ 9 = 1/32t (auto-check) | Round 2e: swept 0 → 11 |
| p+43 | 0x2A | 0 | **Scales on/off** | ✅ | Scales on: 0 → 1 |
| p+44 | 0x2B | 0 | **Scale/chord key** 0–11 = C … B | ✅ | Round 2e: Key swept 0 → 11 |
| p+45 | 0x2C | 1 | **Scale type** 0–15 (16 scales; names assumed in the guide's order, 1 = Major) | ✅ values · ✅ 6 = Dorian (auto-check) · 🟡 other names | Round 2e: swept 0 → 15 |
| p+46 | 0x2D | 0 | **Scales Non-S**: 0 Ignore, 1 Transpose | ✅ values · 🟡 names | Round 2f: Non-S toggled 0 ↔ 1 twice |
| p+47 | 0x2E | 1 / 0 | **Chords on/off** | ✅ | Round 2f: Chords button 0 → 1 (C4 played C–E–G), → 0 (C4 alone) |
| p+48 | 0x2F | 0 | **Chord type** 0–5 = 1-3-5, +7, +7+9, Maj7, Min7, Dom7 | ✅ values · ✅ 3 shows "Maj" (Maj7) · 🟡 other names | Round 2e: swept 0 → 5; auto-check: 3 → screen "Maj" |
| p+49 | 0x30 | 0 | **Chord inversion** 0–3 = None, 1st, 2nd, 3rd | ✅ (auto-check: 2 → "2nd") | Round 2e: swept 0 → 3 |
| p+50 | 0x31 | 2 | **Joystick X-axis mode** 0 Pitch, 1 1CC, 2 2CC | ✅ (0 by elimination) | Round 2e: menu 2 → 0 → 1 → 2; event stream with 2: left and right both send CC 12 rising 0 → 127 from the centre |
| p+51 | 0x32 | 12 | **Joystick X CC 1** | ✅ byte · 🟡 which direction | Round 2e: 12 → 14 → 12; X sends CC 12 |
| p+52 | 0x33 | 12 | **Joystick X CC 2** | ✅ byte · 🟡 which direction | Round 2e: 12 → 15 → 12 |
| p+53 | 0x34 | 2 | **Joystick Y-axis mode**, same list as p+50 | ✅ | Round 2e: left at 1 (1CC); event stream: Y sends one CC 2, centre 64, up → 127, down → 0 |
| p+54 | 0x35 | 2 | **Joystick Y CC 1** | ✅ | Round 2e: 2 → 4 → 2; Y sends CC 2 |
| p+55 | 0x36 | 2 | **Joystick Y CC 2** | ✅ byte · 🟡 which direction | Round 2e: 2 → 5 → 2 |

### 5.3 Pads (p+56, 16 × 7 bytes)

Pad *n* (1–16) starts at `p+56 + (n−1) × 7`. Pads 1–8 are bank A, 9–16 bank B. Field meanings from
the keyboard's pad edit menu (SHIFT + PROG SELECT, then hit the pad), per hackai-mpk.

| Byte | Menu | Meaning | Default seen | Status |
|---|---|---|---|---|
| +0 | `Note#` | MIDI note | 36 … 51 | ✅ |
| +1 | `CC#` | CC number | 16 … 31 | ✅ (matches DAW scripts) |
| +2 | `PC#` | Program change | 0 … 15 | ✅ |
| +3 | `PMode` | 0 Note, 1 PC, 2 CC | 0 | ✅ (round 2f: screen showed Note, PC, CC for 0, 1, 2) |
| +4 | `Toggl` | Toggle Off / On | 0 | ✅ |
| +5 | `On C` | Colour when hit, palette 0–32 | 19 in MPC, 18 in AbletonLive | ✅ |
| +6 | `Off C` | Colour at rest, palette 0–32 | 1 in MPC, 6 in AbletonLive | ✅ |

The stock firmware has no per-pad MIDI channel; all pads use p+17.

### 5.4 Knobs (p+168, 8 × 20 bytes)

Knob *n* (1–8) starts at `p+168 + (n−1) × 20`.

| Byte | Meaning | Default seen | Status |
|---|---|---|---|
| +0 | CC number | 70 … 77 | ✅ |
| +1 | Minimum (LoVal) | 0 | ✅ (round 2e) |
| +2 | Maximum (HiVal) | 127 | ✅ (round 2e) |
| +3 | Mode 0 Absolute, 1 Relative | 0 | ✅ (round 2e: knob 1 0 → 1 → 0). Relative sends **1 per step clockwise, 127 per step anticlockwise** (auto-check) |
| +4 … +19 | Name, ASCII, zero-padded | "QLINK1"… in MPC, "Knob1"… in AbletonLive | ✅ |

### 5.5 Not stored in the program, or not seen changing

In the live slot these produced **no byte change**:

- **Bank A/B.** This is just which bank is active. Expected.
- **Tempo.** ✅ Round 2f: arp Config BPM set to 140 and Tap Tempo to 201 on screen, and **no byte in
  slot 0 changed**. The live tempo is kept outside the program read-back. p+30/p+31 (120 in every dump)
  is the program's stored tempo per the firmware analysis; when it is loaded or written is untested.
- **Full Level.** Not stored.
- (Earlier "Chords on/off" and "Pad channel" non-results were testing mistakes: both are now
  verified, at p+47 and p+17.)

## 6. Writing a program

**Not implemented in this editor yet; format confirmed by two other projects** (see
[`docs/reference/other-implementations.md`](docs/reference/other-implementations.md)):

- Write = `F0 47 7F 54 64 16 4E <slot> <2893 bytes> F7`, i.e. a read reply with byte 4 changed from
  `0x67` to `0x64`. Slot 0 = live RAM. Bitwig's official extension sends this to slot 0 on every
  connect; Afterhours uses it to change the live program name and verifies by reading back.
- Planned method (same as Afterhours): read the slot, change only verified fields, write the whole
  message back, wait ~200 ms, read again and require an exact byte match. Back up all slots as
  `.syx` first. Live slot first; stored slots (1–8) only after that works.
- **Implemented (2026-12-13), not yet run on the owner's keyboard:** Program Inspector →
  "Backup and Live test write". *Back up all slots* reads slots 0–8 and saves them as one `.syx`
  (9 read replies). *Write name to Live* (enabled only after a backup) reads Live, changes only
  p+1 – p+16, writes slot 0, waits 300 ms, reads Live back and compares all 2,894 bytes. *Undo*
  writes the pre-test Live program back the same way.
- ✅ **First write on the owner's keyboard (2026-12-13, firmware 1.1.3):** backup of all 9 slots
  (file sha256 `63bd5601…c87360`, 26,118 bytes), then Live name "MPC" → "WRITE TEST" (p+1 – p+10):
  read-back matched all 2,894 bytes and the screen showed `PGM1: WRITE TEST`; the keyboard behaved as
  before. Undo wrote the original back: read-back matched and the screen showed `PGM1: MPC` again.
  So the write format, slot 0 = live RAM, and read-back verification all work on our device.

- **Automatic checks (2026-12-13, not yet run on the keyboard):** Program Inspector → "Automatic
  checks". 22 checks, each writing one test value to Live from the original program, verified by
  read-back: pad note/channel/mode CC/mode PC/aftertouch, keys channel, octave, transpose, knob CC,
  knob relative values (recorded), joystick X/Y, key-sequence note length (duration ratio of a
  length-1 and a length-4 note), drum layout (one byte at p+1871, decided by which pad's note plays,
  then confirmed with pad 3), screen checks for scale/chord/inversion/CV names, and a probe of p+332.
  The original Live program is restored and verified at the end.

- ✅ **Automatic checks run on the owner's keyboard (2026-12-13):** all 22 writes read back
  byte-for-byte and the original Live program was restored and verified. Confirmed from the
  keyboard's own MIDI: pad note (`99 29`), pad channel (`92 24`), pad mode 2 = CC (`B9 14`), pad mode
  1 = PC (`C9 05`), pad aftertouch 1 = Channel (`D9`), keys channel (`94`), octave +1 (lowest key →
  60), transpose +2 (lowest key → 50), knob CC (`B0 50`), knob Relative (1 / 127), joystick X/Y 1CC
  (`B0 14`, `B0 15`). From playback: note length in steps, drum layout step-major, velocity bytes.
  From the screen: scale 6 Dorian, chord 3 "Maj", inversion 2 "2nd", CV source 18 Pads, IDiv 5 "/3",
  0Div 9 "1/32t". Two first-run "fails" were mistakes in the test, not the map: the length test's
  pass rule ignored the gate (fixed), and chord 3 shows "Maj", not "Maj7" (expectation fixed).
  p+332 = 7 did not change LEN (still ❓).

- **Live editing (2026-12-13):** "Edit and send to Live" in the Program Inspector. Edits from the
  main controls and the inspector's editable cells change a working copy. Send reads Live, applies
  only the edited offsets (verified fields only: name, p+17 – p+55 except p+22/30/31, pads, knobs),
  writes slot 0, and verifies the read-back. Tempo is not written (not kept in the program read-back).
  ✅ First use on the owner's keyboard (2026-12-13): knob 1 CC → 80 and pad 1 note → 40 sent to Live,
  verified, and confirmed on the keyboard's screen.

### 6.1 Stored programs (all slots answer)

The backup read every slot (✅ slots 3–8 answer too). Factory programs on our unit:

| Slot | Name | Pads | Notes |
|---|---|---|---|
| 1 | MPC | 36–51 | |
| 2 | AbletonLive | 36–51 | |
| 3 | LogicProX | 36–51 | |
| 4 | FLStudio20 | 37–53 (non-sequential order) | |
| 5 | Garageband | 36–51 | |
| 6 | Chromatic | 36–51 | |
| 7 | MajorPads | 48–74 (major scale) | |
| 8 | MinorPads | 48–74 (minor scale) | |

All have pads on channel 10 and empty sequences. Program bytes (p+0 – p+331) are in
`tests/fixtures/plus-dumps.json`.

All eight share the same settings except p+18 (pad aftertouch: MPC Poly, the others Channel) and
p+22 (Tprt: On only in AbletonLive). Slots 1–2 were dumped on the first day, slots 3–8 in the backup
taken before the first write; the editor has never written slots 1–8. The editor's **Compare with
the original programs** button (`web/js/plus-reference-programs.js`) reads all slots and diffs them
against these bytes.

✅ Owner's check after development (2026-12-13): Compare showed all 8 stored programs identical to these
bytes. Live still held a key sequence (84 bytes from p+334) left from sequencer tests; after a
**power cycle** Live was identical to program 1 (all 2,894 bytes except the slot byte). So a power cycle
reloads Live, sequences included, from the stored program. Whether selecting a program on the keyboard
also clears Live's sequence is not tested yet.

## 7. Method: the change tracker

Each finding above came from the same loop:

1. Read slot 0 (live) and keep it as a baseline.
2. Change one setting on the keyboard and note what its screen shows.
3. Read slot 0 again and list the bytes that changed.

This was first done with a console snippet. It is now built into the editor: the
**Program Inspector** panel appears when a Plus is connected. Use **Take snapshot**, type a label,
change the setting, then **Take snapshot** again. **Copy log** copies the results.

### Round 2: still to test

Use the Program Inspector's change tracker on slot **Live**. Change **one** thing per snapshot and
type what the keyboard's screen shows. Value lists to expect are in
[`docs/reference/user-guide-v1.2-notes.md`](docs/reference/user-guide-v1.2-notes.md).

**A. Arpeggiator, with the key shortcuts.** First centre the octave (Oct− + Oct+ together, p+20 = 4). Then hold **Arp**, press the key, release; one key per snapshot:

*First pass (2026-12-13), several keys per snapshot, unlabelled:* p+24 0 → 4 → 5, p+26 0 → 1,
p+27 0 → 1 → 0, p+28 0 → 14, p+32 0 → 2 → 3. Interpreted in table 5.2 as mode, clock, latch, swing and
octave range (🟡). Confirm with one labelled key per snapshot.

*Second pass (2026-12-13), one key per snapshot:* every key acted as the key **one octave higher**
than intended: G4/G#4/A4/A#4/B4 → p+28 = 0/5/7/9/11 (swing ✅), C4 → p+24 = 4 and C#4 → 5
(mode ✅); keys above C#5 had no function. The byte meanings are safe either way (the values match
the guide's lists). Two possible causes, not yet separated:
1. **Oct+ was on** during the test (p+20 = 5; confirmed by the owner), and the arp shortcut keys
   follow the octave shift.
2. The keys were named from the editor's on-screen keyboard, which then used the Play mk3 note names
   (one octave lower than Akai's). The editor now uses Akai's note names for the Plus.

**Settled (2026-12-13):** with Oct+ on (p+20 = 5), Arp + the lowest key changed p+25 2 → 0
(div 1/4). ✅ **The arp shortcuts use physical keys and ignore the octave shift.** So cause 2 was
the reason: the keys had been named from the old on-screen labels. The lowest physical key is
Akai's C3 (note 48 at the centre octave) and carries the printed "1/4" label on the keyboard.
Also ✅ p+25 = 0 is 1/4.

*Third pass, round 2c (2026-12-13), labelled, octave centred:* div 1/4T p+25 0 → 1, 1/16 1 → 4,
1/32T 4 → 7; mode Up p+24 5 → 0, Down 0 → 1, Excl 1 → 2, Incl 2 → 3; Latch p+27 0 → 1;
Oct 1 p+32 3 → 0, Oct 4 0 → 3; Sync p+26 1 → 2 (screen "PGM1: MPC BPM: TRIG"). ✅ The whole arp
shortcut block is now verified: mode, clock (incl. 2 = CV Trig), latch, swing, octave range, and
divisions 0/1/4/7. The editor now shows these arp fields for the Plus (read-only).

*Round 2d (2026-12-13):* 1/8T p+25 7 → 3, 1/16T 3 → 5, 1/32 5 → 6: all eight divisions ✅.
Note Repeat button p+35 0 → 1 (✅ again). The arp Gate / BPM attempt gave no clear result: those live
in the **arp Config menu (Shift + Arp, then the encoder: turn to pick a parameter, push, turn to change)**,
not on a shortcut key.

**Auto-watch (since 2026-12-13):** the Program Inspector can poll slot 0 (read-only `0x66`) about
twice a second and log every changed byte with a timestamp. Notes typed in the label box (Enter) go
into the same log. A "Now changing" list (with **Next**) tags every logged change with the current
test step, and known fields are logged with decoded values (e.g. `2 -> 4 (1/8 → 1/16)`). The keyboard
does not send its screen text over MIDI, so typing what the screen shows is optional extra evidence,
useful only for unknown bytes.

*Round 2e (2026-12-13), auto-watch with the step list:* arp Gate → p+33 (percent) ✅; Taps → p+29 ✅;
Note Repeat division → p+34 (0–7) ✅; Scales Key → p+44 (0–11) ✅; Scale type → p+45 (0–15) ✅;
chord type → p+48 (0–5) ✅; inversion → p+49 (0–3) ✅; Transpose p+21, MIDI ch p+19, Pad ch p+17,
PadAT p+18 ✅; pad 1 PMode p+59 (0–2), Toggle p+60, On C p+61, Off C p+62 ✅.
Knob 1 Mode p+171 (0 Absolute, 1 Relative), HiVal p+170, LoVal p+169 ✅. **CV Setup changed p+36 – p+42
and the joystick menu changed p+50 – p+55**: the reverse of hackai-mpk's grouping. The value ranges
confirm it (CV source has 20 values, both clock divisions 12; the joystick has 2 × 3 fields).
Joystick check afterwards (X mode 2, Y mode left at 1): X sent CC 12 from 0 at the centre up to 127
in **both** directions (2 CC mode with both CCs = 12); Y sent a single CC 2 with 64 at the centre (1 CC
mode). So 1 = 1CC, 2 = 2CC ✅, and 0 = Pitch.
Shift + knob 1 changed p+25 (the shared arp/sequencer time division). Full Level and Bank A/B
changed nothing (not stored in the program).
**No byte changed** for: arp Config BPM, Tap Tempo, chords Mode on/off. Either the tempo and chord
mode are kept outside the program, or the change did not register; to recheck.

*Round 2f (2026-12-13), remaining checks:* Chords button → p+47 ✅ (the event stream confirmed a
C–E–G chord from C4 when on). Non-S → p+46 ✅. PMode 0/1/2 = Note/PC/CC ✅ by screen names. CV Mod
→ p+39, only VEL/WHL exist ✅. BPM 140 and tap tempo 201 changed nothing (tempo not in the read-back).
**Sequencer:** entering notes in the step editor wrote 3-byte groups `note, velocity, 1` from p+334.
Step 2 started at p+358 and step 3 at p+382 (24 bytes = 8 notes × 3 per step); step 16 at p+694 =
334 + 15 × 24. Deleting zeroed velocity and the third byte but kept the note number; Shift + Full
Level cleared 152 bytes that way. 64 × 24 = 1536 bytes ends at p+1869, and the remaining 1024 bytes
(p+1870 – p+2893) match 16 pads × 64 steps.

Test protocol from now on: name shortcut keys by the **labels printed on the keyboard** (or Akai's
names, lowest key = C3). Centring the octave (Oct− + Oct+ together, p+20 = 4) is still good practice
so that the notes in the event stream match the key names.

> **Key names:** the guide uses middle C = note 60 = **C4**. With the keyboard at its centre octave the
> lowest key is **C3** and the highest **C6**. The arp shortcut keys are the lowest 26 keys (C3 … C#5).

| Keys | Expect to find |
|---|---|
| C3, C#3, D3 … G3 | every time division (p+25 ✅ all) |
| G#3, A3, A#3, B3, C4, C#4 | arp mode Up … Rand (p+24 ✅) |
| D4 (twice) | latch on, then off |
| D#4, E4, F4, F#4 | arp octave 1–4 |
| G4, G#4, A4, A#4, B4, C5 | swing 50, 55, 57, 59, 61, 64 % (p+28 ✅) |
| C#5 (several times) | clock Internal / External / CV Trig |

**B. Arp config menu** (Shift + Arp): Gate 10–99 %, BPM 30–240 (does p+30/p+31 change?).

**C. Note Repeat config** (Shift + Note Repeat): its time division (p+34?).

**D. Scales and chords** (Shift + Scales, Shift + Chords): Key C…B, each Scale, Non-S
Ignore/Transpose, Chords on, Chord Type, Inversion.

**E. Global menu** (Shift + Stop), each value **confirmed with the encoder press**: Transpose, MIDI,
PadCH, PadAT, Taps, Trpt.

**F. Edit menu** (Shift + Prog Select, then touch the control):
joystick X-Axis / Y-Axis (Pitch, 1CC, 2CC) and their CCs; one pad's PMode (Note, ProgCh, CC#), Toggle,
On/Off colour; one knob's Mode (Absolute → Relative), CC, HiVal, LoVal.

**G. CV Setup** (Shift + Bank A/B): Src, Order, Gate, Mod, Bend, IDiv, 0Div.

**H. Sequencer:** open Step Edit (Shift + Oct−), add one note at step 1, snapshot; change its length;
add a drum hit. Do bytes after p+331 change?

**I. Slots:** read slots 3–8, check the names against the programs on the keyboard, and **Save raw
dump (.syx)** for each, as a backup before any write test.

## 8. Editor support status

| Feature | Status |
|---|---|
| Auto-select the right port (skip `Midi Through`) | ✅ |
| Detect a Plus with the identity request (family 0x54), falling back to the port name | ✅ |
| Read Live and Programs 1–8, show name, pads (note/CC/PC), knobs (CC/min/max/name), octave, transpose, arp on, time division, channels | ✅ |
| Hide the Play mk3-only panels (internal sounds, joystick, velocity curve, writes, file import/export) | ✅ |
| 37-key keyboard display | ✅ |
| Program Inspector: decoded fields with confidence, change tracker, raw hex view, .syx dump download | ✅ |
| Tempo, pad aftertouch, pad mode/toggle/colours, knob mode shown (meanings from hackai-mpk) | ✅ |
| Headless test with a simulated Plus (`tests/plus-sim.test.js`) | ✅ |
| Write programs to the Plus | ❌ not started |
| Plus preset file import/export | ❌ not started |

## Appendix A: reference dumps

Recorded from the device on firmware 1.1.3. Only the non-zero region is shown.
Prepend `F0 47 7F 54 67 16 4E`, pad the payload with zeros to 2894 bytes and append `F7` to
rebuild the full 2902-byte message.

### Slot 0 — Live ("MPC", taken after button testing: octave +1, two unknown toggles on)

Payload bytes p+0 to p+331 (everything after p+331 was zero):

```
p+0000  00 4D 50 43 00 00 00 00 00 00 00 00 00 00 00 00
p+0016  00 09 02 00 05 0C 00 00 00 02 00 01 00 03 00 78
p+0032  00 32 04 00 00 00 00 00 02 02 06 00 00 01 00 01
p+0048  00 00 02 0C 0C 02 02 02 24 10 00 00 00 13 01 25
p+0064  11 01 00 00 13 01 26 12 02 00 00 13 01 27 13 03
p+0080  00 00 13 01 28 14 04 00 00 13 01 29 15 05 00 00
p+0096  13 01 2A 16 06 00 00 13 01 2B 17 07 00 00 13 01
p+0112  2C 18 08 00 00 13 01 2D 19 09 00 00 13 01 2E 1A
p+0128  0A 00 00 13 01 2F 1B 0B 00 00 13 01 30 1C 0C 00
p+0144  00 13 01 31 1D 0D 00 00 13 01 32 1E 0E 00 00 13
p+0160  01 33 1F 0F 00 00 13 01 46 00 7F 00 51 4C 49 4E
p+0176  4B 31 00 00 00 00 00 00 00 00 00 00 47 00 7F 00
p+0192  51 4C 49 4E 4B 32 00 00 00 00 00 00 00 00 00 00
p+0208  48 00 7F 00 51 4C 49 4E 4B 33 00 00 00 00 00 00
p+0224  00 00 00 00 49 00 7F 00 51 4C 49 4E 4B 34 00 00
p+0240  00 00 00 00 00 00 00 00 4A 00 7F 00 51 4C 49 4E
p+0256  4B 35 00 00 00 00 00 00 00 00 00 00 4B 00 7F 00
p+0272  51 4C 49 4E 4B 36 00 00 00 00 00 00 00 00 00 00
p+0288  4C 00 7F 00 51 4C 49 4E 4B 37 00 00 00 00 00 00
p+0304  00 00 00 00 4D 00 7F 00 51 4C 49 4E 4B 38 00 00
p+0320  00 00 00 00 00 00 00 00 10 00 02 09
```

### Slot 1 — "MPC"

Payload bytes p+0 to p+331 (everything after p+331 was zero):

```
p+0000  01 4D 50 43 00 00 00 00 00 00 00 00 00 00 00 00
p+0016  00 09 02 00 04 0C 00 00 00 02 00 00 00 03 00 78
p+0032  00 32 04 00 00 00 00 00 02 02 06 00 00 01 00 00
p+0048  00 00 02 0C 0C 02 02 02 24 10 00 00 00 13 01 25
p+0064  11 01 00 00 13 01 26 12 02 00 00 13 01 27 13 03
p+0080  00 00 13 01 28 14 04 00 00 13 01 29 15 05 00 00
p+0096  13 01 2A 16 06 00 00 13 01 2B 17 07 00 00 13 01
p+0112  2C 18 08 00 00 13 01 2D 19 09 00 00 13 01 2E 1A
p+0128  0A 00 00 13 01 2F 1B 0B 00 00 13 01 30 1C 0C 00
p+0144  00 13 01 31 1D 0D 00 00 13 01 32 1E 0E 00 00 13
p+0160  01 33 1F 0F 00 00 13 01 46 00 7F 00 51 4C 49 4E
p+0176  4B 31 00 00 00 00 00 00 00 00 00 00 47 00 7F 00
p+0192  51 4C 49 4E 4B 32 00 00 00 00 00 00 00 00 00 00
p+0208  48 00 7F 00 51 4C 49 4E 4B 33 00 00 00 00 00 00
p+0224  00 00 00 00 49 00 7F 00 51 4C 49 4E 4B 34 00 00
p+0240  00 00 00 00 00 00 00 00 4A 00 7F 00 51 4C 49 4E
p+0256  4B 35 00 00 00 00 00 00 00 00 00 00 4B 00 7F 00
p+0272  51 4C 49 4E 4B 36 00 00 00 00 00 00 00 00 00 00
p+0288  4C 00 7F 00 51 4C 49 4E 4B 37 00 00 00 00 00 00
p+0304  00 00 00 00 4D 00 7F 00 51 4C 49 4E 4B 38 00 00
p+0320  00 00 00 00 00 00 00 00 10 00 02 09
```

### Slot 2 — "AbletonLive"

Payload bytes p+0 to p+331 (everything after p+331 was zero):

```
p+0000  02 41 62 6C 65 74 6F 6E 4C 69 76 65 00 00 00 00
p+0016  00 09 01 00 04 0C 01 00 00 02 00 00 00 03 00 78
p+0032  00 32 04 00 00 00 00 00 02 02 06 00 00 01 00 00
p+0048  00 00 02 0C 0C 02 02 02 24 10 00 00 00 12 06 25
p+0064  11 01 00 00 12 06 26 12 02 00 00 12 06 27 13 03
p+0080  00 00 12 06 28 14 04 00 00 12 06 29 15 05 00 00
p+0096  12 06 2A 16 06 00 00 12 06 2B 17 07 00 00 12 06
p+0112  2C 18 08 00 00 12 06 2D 19 09 00 00 12 06 2E 1A
p+0128  0A 00 00 12 06 2F 1B 0B 00 00 12 06 30 1C 0C 00
p+0144  00 12 06 31 1D 0D 00 00 12 06 32 1E 0E 00 00 12
p+0160  06 33 1F 0F 00 00 12 06 46 00 7F 00 4B 6E 6F 62
p+0176  31 00 00 00 00 00 00 00 00 00 00 00 47 00 7F 00
p+0192  4B 6E 6F 62 32 00 00 00 00 00 00 00 00 00 00 00
p+0208  48 00 7F 00 4B 6E 6F 62 33 00 00 00 00 00 00 00
p+0224  00 00 00 00 49 00 7F 00 4B 6E 6F 62 34 00 00 00
p+0240  00 00 00 00 00 00 00 00 4A 00 7F 00 4B 6E 6F 62
p+0256  35 00 00 00 00 00 00 00 00 00 00 00 4B 00 7F 00
p+0272  4B 6E 6F 62 36 00 00 00 00 00 00 00 00 00 00 00
p+0288  4C 00 7F 00 4B 6E 6F 62 37 00 00 00 00 00 00 00
p+0304  00 00 00 00 4D 00 7F 00 4B 6E 6F 62 38 00 00 00
p+0320  00 00 00 00 00 00 00 00 10 00 02 09
```

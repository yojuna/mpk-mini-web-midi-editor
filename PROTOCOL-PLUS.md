# Akai MPK mini Plus: SysEx protocol notes

This fork started as a web editor for the **MPK mini Play mk3**. The **MPK mini Plus** is a
different keyboard, so its SysEx protocol had to be worked out from a real device.
This file records everything found so far, how it was found, and what is still unknown.
Nothing here comes from Akai documentation.

Legend: ✅ verified by a controlled change on the device · 🟡 likely (fits the data, not yet proven) · ❓ unknown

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

| Offset | Size | Content | Status |
|---|---|---|---|
| p+0 | 1 | Slot number | ✅ |
| p+1 | 16 | Program name, ASCII, zero-padded | ✅ |
| p+17 | 39 | Settings (channels, octave, arp, note repeat, scales…), see 5.2 | partly |
| p+56 | 112 | 16 pads × 7 bytes, see 5.3 | ✅ except 4 bytes per pad |
| p+168 | 160 | 8 knobs × 20 bytes, see 5.4 | ✅ except 1 byte per knob |
| p+328 | 4 | `10 00 02 09` in every program seen | ❓ |
| p+332 | 2562 | All zeros so far. Probably sequencer patterns or custom chord data. | ❓ |

The pad and knob layout was checked by rebuilding the slot 0 dump byte for byte (p+0 to p+331)
from the structure below.

### 5.2 Settings block (p+17 to p+55)

Values in the "Seen" column are from slots 0 / 1 / 2.

| Offset | Seen | Meaning | Status | How it was found |
|---|---|---|---|---|
| p+17 | 9 / 9 / 9 | Pad MIDI channel, 0-based (9 = ch 10) | 🟡 | Pads send on ch 10 |
| p+18 | 2 / 2 / 1 | ? | ❓ | Differs between programs |
| p+19 | 0 / 0 / 0 | Keys MIDI channel, 0-based? | 🟡 | Keys send on ch 1 |
| p+20 | 5 / 4 / 4 | **Keyboard octave, 4 = centre** | ✅ | Oct+ twice: 4 → 5 → 6 |
| p+21 | 12 / 12 / 12 | Transpose, 12 = centre? | 🟡 | Untested |
| p+22 | 0 / 0 / 1 | ? | ❓ | Differs between programs |
| p+23 | 0 / 0 / 0 | **Arp on/off** | ✅ | Arp on: 0 → 1 |
| p+24 | 0 | Arp mode? | ❓ | |
| p+25 | 2 / 2 / 2 | **Arp time division** | ✅ byte, 🟡 values | Changed: 2 → 4. If the list matches the Play mk3, 2 = 1/8 and 4 = 1/16. |
| p+26 | 0 | ? | ❓ | |
| p+27 | 1 / 0 / 0 | ? toggle (arp latch?) | ❓ | Was 1 in the live slot after button testing |
| p+28 | 0 | ? | ❓ | |
| p+29 | 3 | Arp octave range? | ❓ | |
| p+30, p+31 | 0, 120 | Tempo? (0x78 = 120 BPM) | 🟡 | Tap Tempo changed **nothing** in the dump |
| p+32 | 0 | ? | ❓ | |
| p+33 | 50 | Swing %? (0x32 = 50) | 🟡 | |
| p+34 | 4 | ? | ❓ | |
| p+35 | 0 | **Note Repeat on/off** | ✅ | Note Repeat on: 0 → 1 |
| p+36 – p+42 | `00 00 00 00 02 02 06` | ? | ❓ | |
| p+43 | 0 | **Scales on/off** | ✅ | Scales on: 0 → 1 |
| p+44 – p+46 | `00 01 00` | Scale type / root? | ❓ | |
| p+47 | 1 / 0 / 0 | ? toggle | ❓ | Was 1 in the live slot after button testing |
| p+48 – p+55 | `00 00 02 0C 0C 02 02 02` | ? | ❓ | |

### 5.3 Pads (p+56, 16 × 7 bytes) ✅

Pad *n* (1–16) starts at `p+56 + (n−1) × 7`. Pads 1–8 are bank A and pads 9–16 are bank B.

| Byte | Meaning | Default seen |
|---|---|---|
| +0 | MIDI note | 36 … 51 (C1 … D#2) |
| +1 | CC number | 16 … 31 |
| +2 | Program change | 0 … 15 |
| +3 | ? | 0 |
| +4 | ? | 0 |
| +5 | ? | `0x13` in "MPC", `0x12` in "AbletonLive" (pad colour?) |
| +6 | ? | `0x01` in "MPC", `0x06` in "AbletonLive" (pad colour?) |

### 5.4 Knobs (p+168, 8 × 20 bytes) ✅

Knob *n* (1–8) starts at `p+168 + (n−1) × 20`.

| Byte | Meaning | Default seen |
|---|---|---|
| +0 | CC number | 70 … 77 |
| +1 | Minimum | 0 |
| +2 | Maximum | 127 |
| +3 | ? (mode: absolute/relative?) | 0 |
| +4 … +19 | Name, ASCII, zero-padded | "QLINK1"… in MPC, "Knob1"… in AbletonLive |

### 5.5 Not stored in the program

In the live slot these produced **no byte change**:

- **Bank A/B.** This is just which bank is active, not a program setting. Expected.
- **Tap Tempo.** The tempo may only update while the arp or note repeat is running, or it may be global.
- **Chords** on/off. It may need a chord type chosen first, or it may be stored outside the program.
- **Pad channel.** It was probably not confirmed with the encoder press. Retest.

## 6. Writing a program

**Not tested and not implemented.** The Play mk3 writes with command `0x64`. The Plus probably uses
the same command with the 2894-byte payload, but sending a bad payload to the keyboard's memory
could corrupt a program. Rules until reading is fully mapped:

- The editor never sends anything to a Plus except the identity request and `0x66` read requests.
- Before testing writes: save raw dumps of all programs (the editor has a "Save raw dump (.syx)"
  button) so they can be restored. Test on slot 0 (live) first, never on a stored program first.

## 7. Method: the change tracker

Each finding above came from the same loop:

1. Read slot 0 (live) and keep it as a baseline.
2. Change one setting on the keyboard and note what its screen shows.
3. Read slot 0 again and list the bytes that changed.

This was first done with a console snippet. It is now built into the editor: the
**Program Inspector** panel appears when a Plus is connected. Use **Take snapshot**, type a label,
change the setting, then **Take snapshot** again. **Copy log** copies the results.

### Round 2: still to test

For each item, write down what the keyboard screen shows before and after.

1. Arp mode (Up/Down/…)
2. Arp octave range
3. Arp latch on/off (does p+27 change?)
4. Arp swing, one step at a time (does p+33 change?)
5. Tempo: turn the arp on, hold a key, change the tempo with the encoder, write down the BPM (does p+30/p+31 change?)
6. Time division: step through every value, to build the value table for p+25
7. Scale type and scale root note (p+44 – p+46?)
8. Chords: turn on and pick a chord type
9. Transpose +1 (does p+21 change?)
10. Full Level on
11. Pad channel and keys channel in the menu, **confirmed with the encoder press**
12. A knob's CC, min, max and mode changed in the menu, if the keyboard allows it
13. Read slots 3–8 (does every slot answer? do the names match the programs on the screen?)
14. Save a raw dump of every program for safekeeping

## 8. Editor support status

| Feature | Status |
|---|---|
| Auto-select the right port (skip `Midi Through`) | ✅ |
| Detect a Plus with the identity request (family 0x54), falling back to the port name | ✅ |
| Read Live and Programs 1–8, show name, pads (note/CC/PC), knobs (CC/min/max/name), octave, transpose, arp on, time division, channels | ✅ |
| Hide the Play mk3-only panels (internal sounds, joystick, velocity curve, writes, file import/export) | ✅ |
| 37-key keyboard display | ✅ |
| Program Inspector: decoded fields with confidence, change tracker, raw hex view, .syx dump download | ✅ |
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

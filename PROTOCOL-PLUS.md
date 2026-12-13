# Akai MPK mini Plus — SysEx notes (work in progress)

Verified on firmware 1.1.3 (Universal Device Inquiry reply:
`F0 7E 7F 06 02 47 54 00 19 00 01 01 03 00 ... <serial ASCII> 00 F7`).

## Identity
| Field | Value |
|---|---|
| Manufacturer | `0x47` (Akai) |
| Family / SysEx model byte | `0x54` |
| Family member | `0x19` |
| USB ports | "MPK mini Plus MIDI 1" (editor/control), "MPK mini Plus MIDI 2" |

## Read program (verified)
Request:  `F0 47 7F 54 66 00 01 <slot> F7`
Response: `F0 47 7F 54 67 <lenHi> <lenLo> <payload…> F7`

- Length is 7-bit split: `(lenHi << 7) | lenLo` = `0x16 0x4E` = 2894 bytes.
- Total message = 2902 bytes.
- Payload byte 0 = slot number echoed.
- Slots 0, 1, 2 all answered. Slot 0 may be the live/RAM state (to verify).

## Payload map (p+N = offset into payload; byte 0 is the slot)
Confidence: ✅ verified, 🟡 likely, ❓ unknown

| Offset | Size | Field | Notes |
|---|---|---|---|
| p+0 | 1 | Slot | ✅ |
| p+1 | 16 | Program name, ASCII, zero-padded | ✅ "MPC", "AbletonLive" |
| p+17 | 1 | Pad MIDI channel (0-based) | 🟡 `09` = ch 10 |
| p+18 | 1 | ❓ | 02 / 01 differs between programs |
| p+19 | 1 | Keys MIDI channel (0-based)? | 🟡 `00` = ch 1 |
| p+20 | 1 | Keyboard octave (4 = centre)? | 🟡 slot0 `05`, others `04` |
| p+21 | 1 | ❓ `0C` (12) — transpose centre? | 🟡 |
| p+22 | 1 | ❓ | 00 / 01 |
| p+27 | 1 | ❓ toggle | slot0 `01` vs `00` |
| p+29..34 | | arp/tempo block? `03 00 78 00 32 04` | 🟡 `78` = 120 BPM, `32` = 50 % swing |
| p+47 | 1 | ❓ toggle | slot0 `01` vs `00` |
| p+56 | 112 | 16 pads × 7 bytes: `note, cc, program, ?, ?, ?, ?` | ✅ note 36–51, CC 16–31, PC 0–15; last two bytes `13 01` / `12 06` ❓ |
| p+168 | 160 | 8 knobs × 20 bytes: `cc, min, max, ?, name[16]` | ✅ CC 70–77, 0–127, names "QLINK1"/"Knob1" |
| p+328 | 4 | `10 00 02 09` ❓ | |
| p+332 | 2562 | all zero in samples — sequencer / custom chord data? | ❓ |

## Write program
Not yet tested. Do not send writes until the full map is verified.

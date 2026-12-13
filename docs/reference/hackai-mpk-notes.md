# Notes on hackai-mpk (firmware analysis of the MPK mini Plus)

Source: https://github.com/MrManlu/hackai-mpk, commit `5828e96` (2026-10-21), GPL-3.0.
They analysed **stock firmware v1.13**, the same version as our test unit (identity reply `01 01 03` = 1.1.3).
These are our own notes on their documents (`docs/programs.md`, `menus.md`, `pads.md`, `midi.md`,
`hardware.md`). Read their originals for details and addresses. No code was copied.

## Offset mapping between their docs and ours

Their offsets are into the **331-byte (0x14B) program** in RAM. Our offsets (`p+N`) are into the
SysEx payload, which starts with a slot byte. So:

> **our `p+N` = their program offset `N − 1`**    (e.g. their `0x13` octave = our `p+20`)

All four of our independently verified fields (octave p+20, arp on p+23, time division p+25,
pads at p+56, knobs at p+168, tail at p+328) land exactly where their layout puts them.

## Program layout (their offset → our offset)

| Theirs | Ours | Content | Their evidence |
|---|---|---|---|
| `0x00` | p+1 | Name, 16 bytes | factory programs |
| `0x10` | p+17 | Pad MIDI channel 0–15 | Global menu `PadCH` |
| `0x11` | p+18 | Pad aftertouch 0–2: Off / Chan / Poly | Global menu `PadAT` |
| `0x12` | p+19 | Keyboard MIDI channel 0–15 | Global menu `MIDI` |
| `0x13` | p+20 | Octave, 4 = centre | octave LEDs at load |
| `0x14` | p+21 | Transpose 0–24, 12 = 0 | Global menu `Trans` |
| `0x15` | p+22 | `Tprt` Off / On (transport button behaviour) | Global menu |
| `0x16`–`0x1B` | p+23 – p+28 | Arpeggiator (on/off, mode, division, latch, octaves… order not pinned) | arp code |
| `0x1C` | p+29 | Tap tempo taps 2–4 | Global menu `Taps` |
| `0x1D`–`0x1E` | p+30 – p+31 | BPM, 14 bits: `(hi << 7) \| lo` (120 = `00 78`) | program load code |
| `0x1F`–`0x22` | p+32 – p+35 | More arp/timing settings | arp code |
| `0x23`–`0x29` | p+36 – p+42 | Joystick setup. **Our test: this is the CV setup** | joystick menu |
| `0x2A`–`0x30` | p+43 – p+49 | Scale / chord setup | scale and chord code |
| `0x31`–`0x36` | p+50 – p+55 | CV setup. **Our test: this is the joystick** | CV menu |
| `0x37` | p+56 | 16 pads × 7 bytes, bank A then B | pad edit menu |
| `0xA7` | p+168 | 8 knobs × 20 bytes: CC, low, high, mode, name[16] | knob edit menu |
| `0x147` | p+328 | Tail `10 00 02 09` (used by code, meaning unknown) | |

They state **there are no unused bytes** in the program.
Our payload is 2894 bytes = 1 (slot) + 331 (program) + **2562 more**. Their docs don't cover the
2562 bytes. Our round 2f showed they hold the sequencer data: key sequence from p+334 (see PROTOCOL-PLUS.md).

## Pad record (7 bytes), from the pad edit menu

| Byte | Menu entry | Values |
|---|---|---|
| +0 | `Note#` | 0–127 |
| +1 | `CC#` | 0–127 |
| +2 | `PC#` | 0–127 |
| +3 | `PMode` | Note / PC / CC (presumably 0 / 1 / 2) |
| +4 | `Toggl` | Off / On |
| +5 | `On C` | colour when hit, palette index 0–32 |
| +6 | `Off C` | colour at rest, palette index 0–32 |

There is no per-pad MIDI channel in the stock firmware: all pads use PadCH.

## Menus and button combinations

| Combination | Opens |
|---|---|
| SHIFT + STOP | **Global** menu: Trans, MIDI, PadCH, PadAT, Taps, Tprt |
| SHIFT + PROG SELECT, then touch a control | **Edit** menu for that control (pad edit menu has the 7 entries above) |
| HOME + SAVE | Save the current program |

Despite the name, the Global menu settings are stored **per program**.
Settings changed on the keyboard live in RAM until saved (HOME + SAVE); this is our slot 0 (Live).

## Storage

- Current program: RAM (our **slot 0 / Live**).
- Factory programs in flash, 4 KB each, in this order: `MPC`, `AbletonLive`, `LogicProX`,
  `FLStudio20`, `Garageband`, `Chromatic`, `MajorPads`, `MinorPads`, plus a 9th block with an empty name.
- User programs in a separate flash area, formatted at first boot from defaults.
- Our slot 1 = "MPC" and slot 2 = "AbletonLive", which matches slot *n* = program *n*.

## MIDI routing (stock)

| From | With a computer | Without (power bank) |
|---|---|---|
| Keys, pads, knobs | USB port 1 (`MPK mini Plus MIDI 1` on Linux) | DIN MIDI OUT |
| DIN MIDI IN | USB port **MIDI 2** | handled locally (CV, LEDs), never to DIN OUT |
| Computer → port MIDI 2 | DIN MIDI OUT | n/a |
| Computer → port 1 | handled by the keyboard: CV, transport LEDs, **SysEx** | n/a |

So **port 1 is the one to use for SysEx**, and port 2 makes the Plus a USB↔DIN MIDI interface.
Incoming notes 115–119 on the MIDI channel light the transport LEDs.

## Hardware

- MCU: **Artery AT32F415RCT7** (Cortex-M4, 256 KB flash, 32 KB RAM, USB OTG FS).
- OLED: SSD1306-compatible over SPI2. Pads: pressure sensors via ADC multiplexers, RGB LEDs.
- USB ids: VID `0x09E8` (Akai), PID `0x0054`. A firmware update goes over USB HID in bootloader mode.
- Populated SWD/JTAG debug header on the main board.

## Relevance for this editor

- Confirms our offsets and gives meanings for most of p+17 – p+55 (shown as "firmware" in the
  Program Inspector).
- Still to pin down by our own tests: the order inside the arp block (p+23 – p+28, p+32 – p+35),
  joystick and CV (our round 2e found these two blocks swapped: CV = p+36 – p+42, joystick = p+50 – p+55), pad mode and knob mode values,
  and what the 2562 extra bytes are.
- Writing: they note the official PC Program Editor "sends whole programs", so a write is probably
  one SysEx message with the full program (likely command `0x64`, as on the Play mk3). Untested.

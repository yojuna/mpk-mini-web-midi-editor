# Akai MPK mini Plus: device summary

One-page summary for working on this editor. Sources: our own tests (see `PROTOCOL-PLUS.md`),
[hackai-mpk](hackai-mpk-notes.md), and the rackforge source table (which cites Akai's scripts and
User Guide). Each fact says where it comes from: **[ours]**, **[hackai]**, **[akai]** (via rackforge or
Akai's own scripts), **[daw]** (DAW integration code).

## Identity

| Item | Value | Source |
|---|---|---|
| Product | Akai MPK mini Plus: 37 keys, 16 RGB pads (banks A/B), 8 endless knobs, pitch and mod wheels, joystick, sequencer, arp, scales/chords, CV/Gate, DIN MIDI in/out | [akai] |
| USB | VID `0x09E8`, PID `0x0054`, class-compliant MIDI | [hackai] [daw] |
| Identity reply | `F0 7E 7F 06 02 47 54 00 19 00 01 01 03 00 00 00 00 00 <serial ASCII> 00 F7` | [ours] [daw] |
| SysEx model byte | `0x54` (Play mk3 is `0x50`) | [ours] |
| Firmware tested | 1.1.3 (Akai calls it v1.13) | [ours] [hackai] |
| MCU | Artery AT32F415RCT7 | [hackai] |
| Not to confuse with | **MPK mini Plus II** (newer, ports `… MIDI Port`, `… DAW Port`, `MIDIIN2`) | [daw] |

## USB MIDI ports

| OS | Port 1 (controls + SysEx) | Port 2 (DIN MIDI interface) |
|---|---|---|
| Linux | `MPK mini Plus MIDI 1` | `MPK mini Plus MIDI 2` |
| macOS | `MPK mini Plus Port 1` (localised) | not confirmed |
| Windows | `MPK mini Plus` | not confirmed |

Linux also lists `Midi Through Port-0` first. The editor skips it. [ours] [daw]

## Default MIDI map (Program 1 "MPC", loaded at power-on)

| Control | Sends | Source |
|---|---|---|
| Keys | notes, channel 1 | [ours] |
| Pads | notes 36–51 on channel 10 (bank A 36–43, bank B 44–51); in CC mode CC 16–31; in PC mode PC 0–15 | [ours] [akai] |
| Pad aftertouch | Poly in MPC (PadAT = Poly) | [ours] [hackai] |
| Knobs 1–8 | CC 70–77, absolute, channel 1, 0–127 | [ours] [akai] |
| Pitch wheel | pitch bend, channel 1 | [akai] |
| Mod wheel | CC 1 | [akai] |
| Joystick | modes Pitchbend / Single CC / Dual CC; default not documented (one DAW script expects CC 2/3/12/13) | [akai] [daw] |
| Transport | << CC 115, >> 116, Stop 117, Play 118, Rec 119 (127 press, 0 release) | [akai] [daw] |
| Sustain jack | CC 64 | [akai] |
| Arp, Tap Tempo, Note Repeat, Full Level, Oct±, Bank A/B, Scales, Chords, Shift, Home, Prog Select, encoder | **no MIDI**: they act inside the keyboard | [ours] [akai] |

## Programs

- 8 stored programs + the live state (slot 0). Factory order: `MPC`, `AbletonLive`, `LogicProX`,
  `FLStudio20`, `Garageband`, `Chromatic`, `MajorPads`, `MinorPads`. [hackai]
- Program = 331 bytes; SysEx payload = slot + program + 2562 bytes (unknown, zeros so far). [ours] [hackai]
- Read: `F0 47 7F 54 66 00 01 <slot> F7` → `F0 47 7F 54 67 16 4E <2894 bytes> F7`. [ours]
- Write: not tested. Full layout in `PROTOCOL-PLUS.md`.

## Settings you can change on the keyboard

| How | What | Stored at |
|---|---|---|
| SHIFT + STOP (Global menu) | Trans −12…+12, MIDI ch, PadCH, PadAT Off/Chan/Poly, Taps 2–4, Tprt Off/On | p+21, p+19, p+17, p+18, p+29, p+22 [hackai] |
| SHIFT + PROG SELECT, touch a control | Edit that pad/knob (pad: Note, CC, PC, colours, mode, toggle) | pad and knob records [hackai] |
| HOME + SAVE | Save the live program to a stored program | [hackai] |
| Oct−/Oct+ | Octave | p+20 [ours] |
| Arp button / Note Repeat / Scales | on/off | p+23 / p+35 / p+43 [ours] |

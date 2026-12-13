# MPK mini Plus User Guide v1.2: extracted reference

Source: *MPK mini Plus User Guide*, Manual Version 1.2, Akai Professional (PDF created 2022-06-17,
modified 2022-10-18; 28 pages, English pp. 3–27).
sha256 `5ae891906537208c41f3ac9b2927c1130b1c4d26e9f6a01b70480e995873ccaf`. This matches the hash
recorded by rackforge for Akai's official download
(https://cdn.inmusicbrands.com/akai/attachments/mpkminiplus/MPK%20mini%20Plus%20-%20User%20Guide%20-%20v1.2.pdf).
The PDF itself is kept out of git; see [`manuals/README.md`](manuals/README.md).

Below are the facts we need: controls, every parameter with its value list, and how each maps to
what we see in the SysEx dumps. Page numbers refer to the guide. **⇒** marks our notes.

## 1. Controls (pp. 5–7)

| # | Control | Press | Shift + press |
|---|---|---|---|
| 1 | Keybed, 37 keys, velocity-sensitive, 10-octave range with Oct± | play | hold Arp + key = arp settings; hold Note Repeat + keys = drum settings |
| 2 | 16 pads (8 × banks A/B), velocity-sensitive, RGB | play | hold Prog Select + pad = select program 1–8 |
| 3 | X-Y controller (joystick, 4-axis) | pitch bend or CC | |
| 4 | Pitch wheel | pitch bend (fixed, not editable) | |
| 5 | Mod wheel | modulation (fixed, not editable) | |
| 6 | Arp On/Off | arp on/off; stops a latched arpeggio | Arp **Config** menu |
| 7 | Tap Tempo | set tempo (disabled when synced to external MIDI or CV clock) | **Clear Drum** (all drum events of the sequencer) |
| 8 | Note Repeat | then hit a pad: retrigger at tempo × time division | Note Repeat **Config** menu |
| 9 | Full Level | pads always velocity 127 | **Clear Key** (all keyboard sequencer events) |
| 10 | Octave Down | down 1–4 octaves; both Oct buttons = centre | **Step Edit** |
| 11 | Octave Up | up 1–4 octaves | **Live Seq** |
| 12 | Display | | |
| 13 | Encoder | turn to select, press to confirm | |
| 14 | Bank A/B | switch pad bank | **CV Setup** menu |
| 15 | Scales | Scales mode on/off | Scales **Config** menu |
| 16 | Chords | Chords mode on/off | Chords **Config** menu |
| 17 | Shift | hold for second functions; double-press = Shift Lock | |
| 18 | Home | home screen | **Save** current settings to one of 8 programs |
| 19 | Prog Select | hold + pad = program 1–8 | **Edit** menu (joystick, pads, knobs) |
| 20 | 8 knobs, 360° endless | CC | Shift + turn = secondary function |
| 21–25 | `<<` `>>` Stop Play Rec | DAW transport CCs; `<<`/`>>` move steps while editing a sequence | Shift + Stop = **Global** menu |
| 26 | Seq Play/Stop | start/stop the sequencer (restarts from the beginning) | |

Rear panel (p. 7): USB-B (power + MIDI), sustain input, CV/Gate outs (3 × 3.5 mm TS: **Pitch**, **Gate**,
**Mod**), **Clock In**, **Clock Out** (3.5 mm), **MIDI In**, **MIDI Out** (5-pin DIN).
When powered by a computer, the DIN ports work as a computer MIDI interface
(⇒ USB port "MIDI 2"). On a wall adapter, MIDI goes to DIN out.

## 2. Global menu: Shift + Stop (p. 11)

The guide calls these "Global", but the firmware stores them per program (hackai-mpk).

| Parameter | Values | ⇒ Payload |
|---|---|---|
| Transpose | −12 … +12 | p+21 (12 = 0) |
| MIDI Channel | 01–16 (keys, knobs, joystick) | p+19 (0–15) |
| Pad CH | 01–16 (all pads) | p+17 (0–15) |
| PadAT | Off, Chan, Poly | p+18 (0–2) |
| Taps | 2–4 | p+29 |
| Trpt (transport) | On, On/Off | p+22 |

## 3. Edit menu: Shift + Prog Select (p. 12)

| Group | Parameter | Values | ⇒ Payload |
|---|---|---|---|
| Joystick | X-Axis | Pitch, 1CC, 2CC | p+36 – p+42 block |
| | XCC1#, XCC2# | 0–127 | |
| | Y-Axis | Pitch, 1CC, 2CC | |
| | YCC1#, YCC2# | 0–127 | |
| Pad | Note# | 0–127 | pad +0 |
| | CC# | 0–127 | pad +1 |
| | PC# | 0–127 | pad +2 |
| | Off C (colour) | 0–31 | pad +6 |
| | On C (colour) | 0–31 | pad +5 |
| | PMode | Note, ProgCh, CC# | pad +3 |
| | Toggle | On / Off (Momentary vs Toggle) | pad +4 |
| Knob | Mode | Absolute, Relative | knob +3 |
| | CC# | 0–127 | knob +0 |
| | HiVal | 0–127 | knob +2 |
| | LoVal | 0–127 | knob +1 |

Mod wheel, pitch wheel and sustain are fixed and cannot be edited.

## 4. Arpeggiator (pp. 13–14, 17, 23–24)

| Parameter | Values (in the guide's order) | ⇒ Notes |
|---|---|---|
| On/Off | Off, On | p+23 ✅ |
| Div (time division) | 1/4, 1/4T, 1/8, 1/8T, 1/16, 1/16T, 1/32, 1/32T | p+25 ✅ (index = stored value, all 8 seen). **Shared with the sequencer** |
| Swing | 50 % (none), 55, 57, 59, 61, 64 % from the keys; 50–75 % in the editor | ✅ stored at p+28 as % − 50 (p+33 = 50 is probably gate) |
| Mode | Up, Down, Incl, Excl, Order, Rand (keys order: Up, Down, Excl, Incl, Order, Rand) | arp block, probably p+24 (0 = Up) |
| Oct (range) | 1, 2, 3, 4 | arp block |
| Lat (latch) | Off, On | arp block (p+27?) |
| Clock | Internal, External, CV Trig | arp block |
| Gate | 10 %–99 % | arp/timing block |
| BPM | 30–240 | p+30/p+31 (14-bit) |
| Tempo taps | 2, 3, 4 | p+29 |

**Arp settings from the keys** (hold Arp, press a key, p. 17):

| Key | Function | Key | Function |
|---|---|---|---|
| C3 | Div 1/4 | D4 | Latch on/off |
| C#3 | Div 1/4T | D#4 | Arp Oct 1 |
| D3 | Div 1/8 | E4 | Arp Oct 2 |
| D#3 | Div 1/8T | F4 | Arp Oct 3 |
| E3 | Div 1/16 | F#4 | Arp Oct 4 |
| F3 | Div 1/16T | G4 | Swing 50 % |
| F#3 | Div 1/32 | G#4 | Swing 55 % |
| G3 | Div 1/32T | A4 | Swing 57 % |
| G#3 | Mode Up | A#4 | Swing 59 % |
| A3 | Mode Down | B4 | Swing 61 % |
| A#3 | Mode Excl | C5 | Swing 64 % |
| B3 | Mode Incl | C#5 | Sync (clock source) |
| C4 | Mode Order | | |
| C#4 | Mode Rand | | |

⇒ This is the fastest way to decode the arp block with the change tracker: hold Arp, press one key,
snapshot.

## 5. Note Repeat (pp. 6, 19)

On/off (⇒ p+35 ✅) and its own time division (Config menu: Shift + Note Repeat; editor section
"Note Repeat: Enabled + time division"). ⇒ Probably p+34 (= 4 = 1/16 in the dumps?). To test.

## 6. Scales: Shift + Scales (p. 9)

| Parameter | Values | ⇒ Notes |
|---|---|---|
| Mode | Off, On | p+43 ✅ |
| Key | C … B (12), shared with Chords | scale/chord block |
| Scale | Chromatic, Major, Melodic Minor, Harmonic Minor, Major Pentatonic, Minor Pentatonic, Dorian, Phrygian, Lydian, Mixolydian, Aeolian, Locrian, Blues, Flamenco, Hungarian (+ **Whole tone** in the definitions table: 16 in total). Shared with Chords | scale/chord block |
| Non-S (non-scale notes) | Ignore, Transpose | scale/chord block |

Scale definitions (p. 9–10), screen abbreviation → intervals:

| Screen | Scale | Intervals (W = whole, H = half, A = augmented 2nd) |
|---|---|---|
| Chrom | Chromatic | H × 12 |
| Maj | Major | W W H W W W H |
| Melod | Melodic minor | W H W W W W H |
| Harm | Harmonic minor | W H W W H A H |
| Maj P | Major pentatonic | W W A W |
| Min P | Minor pentatonic | A W W A |
| Dor | Dorian | W H W W W H W |
| Phryg | Phrygian | H W W W H W W |
| Lydia | Lydian | W W W H W W H |
| Mixo | Mixolydian | W W H W W H W |
| Aeol | Aeolian / natural minor | W H W W H W W |
| Locr | Locrian | H W W H W W W |
| Blues | Blues | A W H H A H |
| Flmnc | Flamenco | H A H W H A |
| Hngar | Hungarian | W H A H H A H |
| Whole | Whole tone | W × 6 |

## 7. Chords: Shift + Chords (p. 11)

| Parameter | Values | ⇒ Notes |
|---|---|---|
| Mode | Off, On | scale/chord block (our "chords on" test changed nothing: retest) |
| Chord Type | 1-3-5, +7, +7+9, Maj7, Min7, Dom7 | scale/chord block |
| Key | C … B, shared with Scales | |
| Scale | shared with Scales | |
| Inversion Type | None, 1st, 2nd, 3rd (played while Shift is held) | scale/chord block |
| Non-S | Ignore, Transpose | shared? |

## 8. CV Setup: Shift + Bank A/B (p. 8)

| Parameter | Values | ⇒ Notes |
|---|---|---|
| Src (source) | Keyboard, Key Sequence, MIDI 01–16, Pads, Drum Sequencer | CV block p+50 – p+55 |
| Order (note priority) | Low, High, Last | |
| Gate | Normal, Legato | |
| Mod (source) | Key Velocity, Modwheel, Sequence Velocity | |
| Bend (range) | 01–12 semitones | p+51 or p+52 = 12? |
| IDiv (clock in division) | x4, x2, 1, /1.5, /2, /3, /4, /6, /8, /12, /24, /48 | |
| 0Div (clock out division) | 1, 1/2, 1/4, 1/4t, 1/8, 1/8t, 1/16, 1/16t, 1/32, 1/32t, 24p, 48p | |

⇒ 7 parameters, but hackai-mpk counts 6 bytes (0x31–0x36): one of them may live elsewhere.

## 9. Sequencers (pp. 14–16, 25)

| Item | Values |
|---|---|
| Key sequence | up to **64 steps**, each step up to **8 notes**, each note with **velocity (1–127)** and **length (1–64 steps)** |
| Drum sequence | **16 pads × 64 steps**, velocity per hit |
| LEN | 01–64, shared by both sequencers |
| TRANS | Off, On (transpose the sequence from the keys) |
| T.DIV / DIV | 1/4 … 1/32T, **shared with the arpeggiator** |
| PAD (record mode) | Live, Step |
| Key seq MIDI channel | C1–C16 |
| Pad seq MIDI channel | C1–C16 |

**Step Editor** (Shift + Oct−, pp. 14–15) parameters: STEP 01–64 (current step), LEN 01–64,
TRANS Off/On, T.DIV, KEYS 0–8 (notes on the current step), CHAN C1–C16.
- `<<` / `>>` (or the encoder) move between steps; press keys to add notes to the step, press again to
  remove; pads add or remove drum hits. Scales/Chords modes can be used while entering notes.
- Longer note: hold the key and press `>>` (up to 64 steps; longer notes are cut at the sequence length).
- While the sequence runs, Shift + key at that step deletes key events (including chords and long notes).
- Transpose on: the keys transpose the sequence up or down 12 semitones around middle C.
- Shift + Full Level clears all key events, Shift + Tap Tempo clears all drum events.
- Seq Play/Stop starts and stops; playback restarts from the beginning.

**Live Sequencer** (Shift + Oct+, pp. 15–16) parameters: STP 01–16 / 17–32 / 33–48 / 49–64 (page of
16 steps shown, follows playback), LEN 01–64, PAD Live/Step (default Live), DIV, KEY 0–8, CH C1–C16.
- The display shows a grid of pads × steps: filled square = hit, empty = rest, filled arrow = more steps
  off-screen.
- PAD = Live: pads 1–16 are 16 drum voices, recorded in real time while the sequence plays; Shift + an
  active pad removes it.
- PAD = Step: bank A pads 1–8 = steps 1–8, bank B = steps 9–16; a pad adds the selected voice to that
  step. Shift + pad selects the voice (shown white).
- Live keyboard recording: while running, a key adds its note at the current step; Shift + the same key
  at that step removes it. Scales and Chords work while recording.
- Knobs with Shift edit sequence parameters at any time.
- The arpeggiator and the sequencers can't be used together while in Step Edit or Live Seq mode.

⇒ ✅ **Confirmed (round 2f): the key sequence is at p+334** (24 bytes per step: 8 × note, velocity, length?); the drum sequence most likely fills p+1870 – p+2893. The editor saves
"all settings" including sequences in the program, and Get/Send Program moves whole programs.
A test: record a short sequence, snapshot, and see which of p+332 … p+2893 change.

## 10. Keybed and keybed curve (pp. 22, 24)

- Octave −4 … +4 (⇒ p+20, 4 = 0). Transpose in semitones (⇒ p+21).
- **Keybed curve** (velocity sensitivity): 4 data points plus a black-key balance of 0.5–2.0, sent
  with its own **Send** button in the editor (File > Edit Key Curve). ⇒ Probably a separate SysEx
  message, as on the Play mk3 (command `0x13`), not part of the program. Not investigated.
  Lower points 1–2 for easier soft notes, raise 3–4 for easier loud notes; **Send Defaults** restores
  the factory curve.
- **Note names: the guide uses C-1 … G9 for MIDI notes 0 … 127**, so note 36 = C2 and 60 = C4.
  ⇒ Our editor inherited the Play mk3 convention (36 shown as C1). Switch to Akai's convention for
  the Plus so the page matches the keyboard's screen.

## 11. Program Editor and programs (pp. 18–26)

- The editor works without a keyboard connected (creating presets), but needs one to send or get
  programs.

- Programs: **8 slots + RAM**. "Send Program" targets one of 8 slots or the RAM; "Get Program" reads a
  slot. ⇒ Matches our slot 0 = live/RAM, slots 1–8 = programs.
- Program files: **`.mpkminiplus`**. "All settings that you see in the Editor software will be saved in
  the program" (controls and sequences).
- Editor sections: MIDI channels (Pad; Keybed & Controls), Global (pad aftertouch, transport),
  Note Repeat, Joystick, Preset name, Knobs, CV, Pads (MIDI and Colours tabs), Scale, Chord, Keybed,
  Arpeggiator, Sequencer tab.
- Program name is shown on the keyboard's display (⇒ p+1, 16 bytes).
- Pad colours are picked from a palette (0–31 in the Edit menu).

## 12. Setup and other behaviour (pp. 3–8)

- Use a **powered** USB hub if connecting through a hub.
- In DAWs the device is listed as "MPK mini Plus". In MPC Beats, enable Track and Control for its input;
  enabling **Sync** on its output sends MIDI clock so the keyboard follows the DAW tempo
  (⇒ arp Clock = External).
- Clock Out follows the internal arp clock when Clock = Internal, or the incoming MIDI clock when External.
  Clock In sets the arp and sequencer tempo (Clock = CV Trig).
- Tap Tempo is disabled when the arp is synced to external MIDI or CV clock.
- `<<` / `>>` move between steps while editing a sequence (Prev Step / Next Step).

## 13. Technical specifications (p. 27)

| Item | Value |
|---|---|
| Connectors | 1 × USB-B; 3 × 3.5 mm CV outputs; 2 × 3.5 mm CV clock in/out; 2 × MIDI DIN in/out; 1 × sustain input |
| Power | USB-B, bus powered or wall adapter |
| Dimensions (W × D × H) | 45.11 × 18.0 × 5.2 cm (17.76" × 7.08" × 2.04") |
| Weight | 1.26 kg (2.78 lb) |
| Box contents | MPK mini Plus, USB cable, Quickstart Guide, Safety & Warranty Manual, Software Download Card |

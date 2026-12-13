# Other software that talks to the MPK mini Plus (cross-check, 2026-12-13)

We searched GitHub for other code that reads or writes MPK mini Plus programs, to check that our
byte map and our planned write method match what others do. Only facts are recorded here, in our
own words; no code was copied.

## 1. Bitwig official extension (MIT)

https://github.com/bitwig/bitwig-extensions, file
`src/main/java/com/bitwig/extensions/controllers/akai/mpkminiplus/MpkMiniPlusControllerExtension.java`,
commit `35a3bc3`.

- On connect it sends the identity request, waits for a reply starting `F0 7E 7F 06 02 47 54 00 19 00`,
  then sends a **2902-byte program write**: `F0 47 7F 54 64 16 4E 00 <program> … F7`.
  - Command `0x64` = write, same length field as our reads (`16 4E` = 2894), slot byte `00` = live RAM.
  - So every Bitwig user's Plus already receives this exact write to the live slot. It is a shipping,
    working message, not a guess.
- The program it sends (name "Bitwig") decodes cleanly with our map; see
  `tests/plus-reference.test.js` and `tests/fixtures/bitwig-program.json`. Notable agreements:
  - knobs CC 70–77 with knob mode byte **1**, and Bitwig binds them as **relative** encoders
    (matches our finding 0 = Absolute, 1 = Relative);
  - joystick X and Y in mode **1 (1CC)** on **CC 10 and CC 11** (p+50/51, p+53/54), and Bitwig's
    keyboard input listens for CC 10 and CC 11 (matches our joystick block at p+50 – p+55, not
    hackai-mpk's p+36 – p+42);
  - CV block p+36 – p+42 = `00 00 00 00 02 02 06`, the same defaults as our dumps;
  - name at p+1, pads at p+56 (stride 7), knobs at p+168 (stride 20), tail `10 00 02 09`, tempo
    p+30/31 = 120, all bytes after p+331 zero.
- We had listed this extension before but only noted its port names and identity check; the
  program write was missed until this search.

## 2. Afterhours (Apache-2.0)

https://github.com/Desperado/afterhours-oss, file `web/mpk-plus-display.js`, commit `788d1b6`.

Shows song titles on the Plus by rewriting the live program's name. Its method is the one we plan:

1. Read with `F0 47 7F 54 66 00 01 <slot> F7`; accept only a 2902-byte reply starting
   `F0 47 7F 54 67 16 4E`, with byte 7 = the slot and a final `F7`.
2. Read the live slot (0), change only the 16 name bytes (message bytes 8–23 = our p+1 – p+16).
3. Send the same message back with byte 4 changed from `0x67` to `0x64` (write). The slot byte is
   still 0, so it goes to RAM.
4. Wait 200 ms, read slot 0 again and require every byte to match what was sent.

Its comment also says program dumps contain the sequencer, which matches our round 2f finding.
The repo includes an Akai Program Editor preset file (`docs/controllers/AFTERHOURS.mpkminiplus`,
44,497 bytes), useful later for Plus preset-file support.

## 3. Other projects found

- tsmetana/mpk3-settings (MPK mini mk3, model `0x49`) and the original of this repo (Play mk3,
  `0x50`) use the same command family: `0x66` read, `0x67` reply, `0x64` write.
- FL Studio, Ableton, Reason and Cubase scripts for the Plus only map controls; none read or write
  programs.
- No other open-source program editor for the Plus was found.

## What this means for us

- Our read request, reply format, payload size, slot meaning and field layout agree with two
  independent implementations, one of them shipping in a commercial DAW.
- The write format (`0x64` + the same 2894-byte payload, slot 0 = RAM) is used by both. The
  read-modify-write-then-read-back method is exactly what Afterhours does on real hardware.

# Reference material: Akai MPK mini Plus

External sources about the MPK mini Plus, collected on 2026-12-13, and what each is good for.
Our own findings live in [`../../PROTOCOL-PLUS.md`](../../PROTOCOL-PLUS.md); a single-page summary of
the device is in [`mpk-mini-plus-device.md`](mpk-mini-plus-device.md); every parameter and value list
from the official User Guide is in [`user-guide-v1.2-notes.md`](user-guide-v1.2-notes.md).

**Why the files themselves are not in this repo:** Akai's manuals and scripts are copyrighted and
not licensed for redistribution, and hackai-mpk is GPL-3.0 while this repo is MIT. So this folder
holds links, version/commit pins and **our own notes** on each source, not copies.
To keep a local copy of the official PDFs, put them in [`manuals/`](manuals/) (PDFs there are git-ignored).

## Official (Akai / inMusic)

| Source | URL | Use it for | Status |
|---|---|---|---|
| MPK mini Plus **User Guide v1.2** (PDF) | https://cdn.inmusicbrands.com/akai/attachments/mpkminiplus/MPK%20mini%20Plus%20-%20User%20Guide%20-%20v1.2.pdf | Controls, menus, every parameter with its value list, sequencer limits, specs | ✅ Read 2026-12-13 (sha256 `5ae89190…73ccaf`, matches). Extraction: [`user-guide-v1.2-notes.md`](user-guide-v1.2-notes.md) |
| Akai Ableton Live remote script (beta) | https://cdn.inmusicbrands.com/akai/attachments/MPK%20mini%20Plus%20Control%20Script.zip | Default CCs and notes (`UserConfiguration.txt`) | Not read; summarised by rackforge |
| Akai FL Studio script (beta) | https://cdn.inmusicbrands.com/akai/attachments/MPK%20mini%20Plus%20FL%20Studio%20Beta%20Script.zip | Default CCs (`config.py`) | Not read; summarised by rackforge |
| Product page | https://www.akaipro.com/mpk-mini-plus | Specs, downloads (Program Editor, firmware) | Blocked in cloud sessions |
| Support FAQ | https://support.akaipro.com/en/support/solutions/articles/69000803493-akai-pro-mpk-mini-plus-frequently-asked-questions | Power, class compliance, editor questions | Blocked in cloud sessions |
| "How to program MPK mini pads in a DAW" | https://support.akaipro.com/en/support/solutions/articles/69000859755 | Pad row layout (1–4 bottom, 5–8 top) | Summarised by rackforge |
| MPK mini Plus Program Editor | inMusic Software Center (via the product page) | The official editor | **Do not reverse-engineer it**: Akai's licence forbids it (see "Ground rules" in `AGENTS.md`) |

## Community: firmware and protocol

| Source | URL / pin | Use it for |
|---|---|---|
| **hackai-mpk** (GPL-3.0) | https://github.com/MrManlu/hackai-mpk @ `5828e96` (2026-10-21) | Firmware analysis of the Plus (stock firmware v1.13): **331-byte program layout**, Global and pad-edit menus with value ranges, MIDI routing (port 1 vs MIDI 2), factory program names, MCU and hardware. Our notes: [`hackai-mpk-notes.md`](hackai-mpk-notes.md) |
| rackforge catalog entry (MPK mini Plus) | https://github.com/kalexis1994/rackforge/tree/main/hardware/controllers/catalog/akai-mpk-mini-plus @ `8a001c9` | A careful source table of the default MIDI map (knobs, pads, transport, wheels, port names), citing Akai's scripts and the User Guide with hashes |

## Community: DAW integrations (useful for the default MIDI map)

| Source | URL | Notes |
|---|---|---|
| Bitwig official extension (MIT) | https://github.com/bitwig/bitwig-extensions/tree/main/src/main/java/com/bitwig/extensions/controllers/akai/mpkminiplus @ `35a3bc3` | Identity check, and a **full program write to the live slot** (`0x64`, 2894 bytes) that decodes cleanly with our map. See [`other-implementations.md`](other-implementations.md) |
| Afterhours (Apache-2.0) | https://github.com/Desperado/afterhours-oss/blob/main/web/mpk-plus-display.js @ `788d1b6` | Read-modify-write of the live program name with read-back verification on real hardware. See [`other-implementations.md`](other-implementations.md) |
| Universal Controller Script (FL Studio, GPL-3.0) | https://github.com/MaddyGuthridge/Universal-Controller-Script/blob/main/src/devices/akai/plus/mpk_mini_plus.py @ `b020e83` | Identity reply match, pad CCs 16–31 and PCs 0–15, joystick CCs 2/3/12/13, transport CCs 115–119 |
| Ableton Live 12 MIDI remote script `MPK_mini_Plus` | https://github.com/gluon/AbletonLive12_MIDIRemoteScripts/tree/main/MPK_mini_Plus | `identity_response_id_bytes = (71, 84, 0, 25)`, USB ids |
| FL Studio scripts | https://github.com/abigailwillow/fl-studio-akai-mpk-mini-plus, https://github.com/FabulousCodingFox/MpkMiniPlus-FlStudio | Control maps |
| Reason remote map | https://github.com/hotleepz/akai-mpk-mini-plus-reason-remote | Control map |
| Ableton relative encoders | https://github.com/YYYIKES/MPK-Mini-Plus-Relative-Encoders-Live-11 | Knob relative mode use |
| Zynthian forum thread "Akai MPK mini plus driver" | https://discourse.zynthian.org/t/akai-mpk-mini-plus-driver/9441 | Others asking for the SysEx; no protocol found there (per search summary; page blocked here) |

## Related editors (other Akai models, for comparison)

| Source | URL | Notes |
|---|---|---|
| Original of this repo (Play mk3) | https://github.com/sebos69/mpk-mini-play-editor | Model `0x50`, same `0x66`/`0x67`/`0x64` commands, 215-byte payload |
| Akai MPK mini Web MIDI editor (gljubojevic) | https://github.com/gljubojevic/akai-mpk-mini-editor | Original MPK mini |
| MPK mini mkII Editor User Guide | https://cdn.inmusicbrands.com/akai/mpk-mini-mk2/MPK_mini_MKII_Editor_-_User_Guide_-_v1.0.pdf | Older model's editor |
| ArteryTek AT32F4 SDK | https://github.com/ArteryTek/sdk-csp-at32f4 | The Plus's microcontroller (AT32F415RCT7) |

## Still to collect

- Current firmware version and changelog from Akai's site.

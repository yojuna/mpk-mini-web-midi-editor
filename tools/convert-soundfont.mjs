// Convert an SF2 sound font to SF3 (Ogg Vorbis samples) with spessasynth_core and ffmpeg.
// Used once for web/soundfonts/GeneralUser-GS.sf3. Needs ffmpeg with libvorbis and spessasynth_core
// installed where you run it (e.g. in a temporary folder: npm i spessasynth_core), not in this repo.
// Usage: node convert-soundfont.mjs in.sf2 out.sf3 [vorbis quality 0-10, default 4]

import { SoundBankLoader, AudioFiles } from "spessasynth_core";
import { readFileSync, writeFileSync } from "fs";
import { spawnSync } from "child_process";
const [, , src, dst, q = "4"] = process.argv;
const buf = readFileSync(src);
const bank = SoundBankLoader.fromArrayBuffer(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length));
let n = 0, skipped = 0;
for (const s of bank.samples) {
  if (AudioFiles.isCompressed(s.getRawData()) || s.sampleRate === 0 || s.sampleLength < 2) { skipped++; continue; }
  const f32 = s.getAudioData();
  const r = spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-f", "f32le", "-ar", String(s.sampleRate), "-ac", "1", "-i", "pipe:0",
    "-c:a", "libvorbis", "-q:a", q, "-f", "ogg", "pipe:1"], { input: Buffer.from(f32.buffer, f32.byteOffset, f32.byteLength), maxBuffer: 1 << 28 });
  if (r.status !== 0) { skipped++; continue; }
  s.setRawData(new Uint8Array(r.stdout), s.sampleLength);
  n++;
}
writeFileSync(dst, Buffer.from(bank.writeSF3()));
console.log(`compressed ${n}, skipped ${skipped}`);

# SpessaSynth (vendored)

Sound-font synthesizer used by the visualiser (`web/visualiser/`). Copied into the repo so the site has
no CDN and no build step.

| File | From |
|---|---|
| `spessasynth_lib.min.js` | [`spessasynth_lib`](https://github.com/spessasus/spessasynth_lib) 4.4.13 `dist/index.js`, bundled with its dependencies ([`spessasynth_core`](https://github.com/spessasus/spessasynth_core) 4.4.16, `fflate` 0.8.3, `stb-vorbis` 0.0.8) into one ES module with esbuild |
| `spessasynth_processor.min.js` | `spessasynth_lib` 4.4.13 `dist/spessasynth_processor.min.js` (the AudioWorklet), unchanged except the source-map line removed |
| `licenses/` | The licence of each bundled package: spessasynth_lib, spessasynth_core and stb-vorbis are Apache-2.0, fflate is MIT |

Rebuild or update: `sh tools/vendor-spessasynth.sh <lib-version>` (needs npm; nothing is installed in the repo).

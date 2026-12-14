# CLAUDE.md

@AGENTS.md

## Claude Code notes

- Before changing anything about the MPK mini Plus protocol, read `PROTOCOL-PLUS.md` and
  `docs/reference/mpk-mini-plus-device.md`.
- The owner tests on real hardware in their own browser; give them step-by-step instructions and
  ask them to paste back the change-tracker log (Program Inspector → Copy log) or console output.
- Run `node tests/plus-sim.test.js` and `node tests/plus-reference.test.js` after editing `web/js/`, and
  `node tests/visualiser-theory.test.js` and `node tests/visualiser-sim.test.js` after editing `web/visualiser/`. Chromium and Playwright are
  pre-installed in cloud sessions. Elsewhere, run all four in the test container
  (`tests/container/`, see AGENTS.md).
- Work on the session's development branch. The live site only updates when `main` changes.

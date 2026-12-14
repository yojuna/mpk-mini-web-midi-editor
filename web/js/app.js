// Akai MPK Mini Play mk3 — Main Web Application Controller

import { FACTORY_PRESETS } from "./factory-presets.js";
import {
  SOUND_NAMES,
  DRUM_KIT_NAMES,
  TIME_DIVISIONS,
  ARP_MODES,
  AFTERTOUCH_MODES,
  JOYSTICK_MODES,
  midiNoteToName,
  setNoteOctaveOffset,
  createDefaultPresetState,
  parseMpkFile,
  serializeMpkFile,
  parseHardwareSysExPayload,
  serializeHardwareSysExPayload,
  buildSendFavoriteSysEx
} from "./protocol.js";
import { MidiManager, AudioPreview } from "./midi.js";
import { PlusAutoCheck } from "./plus-autocheck.js";
import { PLUS_REFERENCE_PROGRAMS } from "./plus-reference-programs.js";
import { isPlusEditableOffset, applyEditorStateToPayload, buildPlusLiveWrite, withPlusName, PLUS_PAYLOAD_LEN,
  PLUS_MODEL_ID,
  PLUS_HEADER_FIELDS,
  PLUS_OFFSETS,
  PLUS_TIME_DIVISIONS,
  parsePlusProgram,
  diffPayloads,
  describePlusOffset, describePlusChange, PLUS_WATCH_STEPS,
} from "./plus-protocol.js";

// Helper: Decode Base64 string to Uint8Array
function base64ToBytes(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

// App State
class AppController {
  constructor() {
    this.midiManager = new MidiManager();
    this.audio = new AudioPreview();

    // Decode factory preset templates
    this.templates = {};
    for (const [key, b64] of Object.entries(FACTORY_PRESETS)) {
      this.templates[key] = base64ToBytes(b64);
    }

    // Initialize with default diatonic state (Pads: C1 36, D1 38, E1 40, F1 41, G1 43, A1 45, B1 47, C2 48)
    this.currentTemplate = new Uint8Array(this.templates["preset1"]);
    this.state = createDefaultPresetState();
    this.currentTemplate = serializeMpkFile(this.state, this.currentTemplate);

    this.selectedSlot = 0; // Hardware Favorite 1-8 (0-indexed)
    this.activePadBank = "A"; // Bank A (Pads 1-8) or Bank B (Pads 9-16)
    this.liveRamEnabled = false;

    // Connected hardware model: "play" (MPK mini Play mk3, original target) or "plus" (MPK mini Plus)
    this.deviceModel = "play";
    this.plus = {
      identity: null,
      program: null,      // last parsed program
      payload: null,      // last raw payload
      snapshots: {},      // slot -> payload, for the change tracker
      lastDiff: [],       // offsets changed in the last snapshot
      log: [],
    };

    this.initDOM();
    this.populateDropdowns();
    this.renderPianoKeys();
    this.bindEvents();
    this.updateUIFromState();
  }

  initDOM() {
    // Header & MIDI
    this.connPill = document.getElementById("connPill");
    this.connStatusText = document.getElementById("connStatusText");
    this.midiInSelect = document.getElementById("midiInSelect");
    this.midiOutSelect = document.getElementById("midiOutSelect");
    this.connectMidiBtn = document.getElementById("connectMidiBtn");

    // Preset & Slots
    this.slotButtons = document.querySelectorAll(".slot-btn[data-slot]");
    this.presetNameInput = document.getElementById("presetNameInput");
    this.factoryPresetSelect = document.getElementById("factoryPresetSelect");
    this.sendRamBtn = document.getElementById("sendRamBtn");
    this.getDeviceBtn = document.getElementById("getDeviceBtn");
    this.sendDeviceBtn = document.getElementById("sendDeviceBtn");
    this.openFileBtn = document.getElementById("openFileBtn");
    this.saveFileBtn = document.getElementById("saveFileBtn");
    this.fileInput = document.getElementById("fileInput");

    // Sound & FX
    this.kbdSoundSelect = document.getElementById("kbdSoundSelect");
    this.padSoundSelect = document.getElementById("padSoundSelect");
    this.fxFilter = document.getElementById("fxFilter");
    this.fxFilterVal = document.getElementById("fxFilterVal");
    this.fxReso = document.getElementById("fxReso");
    this.fxResoVal = document.getElementById("fxResoVal");
    this.fxAttack = document.getElementById("fxAttack");
    this.fxAttackVal = document.getElementById("fxAttackVal");
    this.fxRelease = document.getElementById("fxRelease");
    this.fxReleaseVal = document.getElementById("fxReleaseVal");
    this.fxReverb = document.getElementById("fxReverb");
    this.fxReverbVal = document.getElementById("fxReverbVal");
    this.fxChorus = document.getElementById("fxChorus");
    this.fxChorusVal = document.getElementById("fxChorusVal");
    this.fxEqLow = document.getElementById("fxEqLow");
    this.fxEqLowVal = document.getElementById("fxEqLowVal");
    this.fxEqHigh = document.getElementById("fxEqHigh");
    this.fxEqHighVal = document.getElementById("fxEqHighVal");

    // Arp & Routing
    this.arpOn = document.getElementById("arpOn");
    this.arpTempo = document.getElementById("arpTempo");
    this.arpTimeDiv = document.getElementById("arpTimeDiv");
    this.arpSwing = document.getElementById("arpSwing");
    this.arpOctave = document.getElementById("arpOctave");
    this.arpMode = document.getElementById("arpMode");
    this.arpClock = document.getElementById("arpClock");
    this.keysChannel = document.getElementById("keysChannel");
    this.padChannel = document.getElementById("padChannel");
    this.aftertouchSelect = document.getElementById("aftertouchSelect");

    // Pads
    this.padsGrid = document.getElementById("padsGrid");
    this.bankTabA = document.getElementById("bankTabA");
    this.bankTabB = document.getElementById("bankTabB");

    // Knobs (all 8 rendered together)
    this.knobsGrid = document.getElementById("knobsGrid");

    // Piano & Transpose
    this.pianoKeysContainer = document.getElementById("pianoKeysContainer");
    this.octDownBtn = document.getElementById("octDownBtn");
    this.octUpBtn = document.getElementById("octUpBtn");
    this.octValDisplay = document.getElementById("octValDisplay");
    this.transDownBtn = document.getElementById("transDownBtn");
    this.transUpBtn = document.getElementById("transUpBtn");
    this.transValDisplay = document.getElementById("transValDisplay");

    // Joystick
    this.joystickPad = document.getElementById("joystickPad");
    this.joystickThumb = document.getElementById("joystickThumb");
    this.joyXMode = document.getElementById("joyXMode");
    this.joyXCc1 = document.getElementById("joyXCc1");
    this.joyXCc2 = document.getElementById("joyXCc2");
    this.joyYMode = document.getElementById("joyYMode");
    this.joyYCc1 = document.getElementById("joyYCc1");
    this.joyYCc2 = document.getElementById("joyYCc2");

    // Curve
    this.curveSvg = document.getElementById("curveSvg");
    this.curvePath = document.getElementById("curvePath");
    this.curveArea = document.getElementById("curveArea");
    this.cpP1 = document.getElementById("cpP1");
    this.cpP2 = document.getElementById("cpP2");
    this.cpP3 = document.getElementById("cpP3");
    this.cpP4 = document.getElementById("cpP4");
    this.curveP1 = document.getElementById("curveP1");
    this.curveP2 = document.getElementById("curveP2");
    this.curveP3 = document.getElementById("curveP3");
    this.curveP4 = document.getElementById("curveP4");
    this.curveBlackBal = document.getElementById("curveBlackBal");
    this.sendCurveBtn = document.getElementById("sendCurveBtn");

    // Header RX Indicator
    this.headerRxPill = document.getElementById("headerRxPill");
    this.headerRxDot = document.getElementById("headerRxDot");

    // Monitor Drawer & Event Stream
    this.rxLed = document.getElementById("rxLed");
    this.tabStreamBtn = document.getElementById("tabStreamBtn");
    this.tabSysExBtn = document.getElementById("tabSysExBtn");
    this.eventCounter = document.getElementById("eventCounter");
    this.streamView = document.getElementById("streamView");
    this.sysexView = document.getElementById("sysexView");
    this.streamTableBody = document.getElementById("streamTableBody");

    // Filters & Controls
    this.filterNotes = document.getElementById("filterNotes");
    this.filterCc = document.getElementById("filterCc");
    this.filterPitch = document.getElementById("filterPitch");
    this.filterAftertouch = document.getElementById("filterAftertouch");
    this.filterSysex = document.getElementById("filterSysex");
    this.filterClock = document.getElementById("filterClock");
    this.autoScrollCheck = document.getElementById("autoScrollCheck");
    this.soundPreviewOnRx = document.getElementById("soundPreviewOnRx");
    this.logTerminal = document.getElementById("logTerminal");
    this.clearLogBtn = document.getElementById("clearLogBtn");

    // MPK mini Plus mode
    this.modelTitle = document.getElementById("modelTitle");
    this.slotLabel = document.getElementById("slotLabel");
    this.keybedTitle = document.getElementById("keybedTitle");
    this.plusDeviceInfo = document.getElementById("plusDeviceInfo");
    this.plusFields = document.getElementById("plusFields");
    this.plusHex = document.getElementById("plusHex");
    this.plusSnapLabel = document.getElementById("plusSnapLabel");
    this.plusSnapBtn = document.getElementById("plusSnapBtn");
    this.plusCopyLogBtn = document.getElementById("plusCopyLogBtn");
    this.plusSaveDumpBtn = document.getElementById("plusSaveDumpBtn");
    this.plusClearLogBtn = document.getElementById("plusClearLogBtn");
    this.plusSnapLog = document.getElementById("plusSnapLog");
    this.plusWatchBtn = document.getElementById("plusWatchBtn");
    this.plusSaveLogBtn = document.getElementById("plusSaveLogBtn");
    this.plusBackupBtn = document.getElementById("plusBackupBtn");
    this.plusCompareRefBtn = document.getElementById("plusCompareRefBtn");
    this.plusCompareFileBtn = document.getElementById("plusCompareFileBtn");
    this.plusCompareFile = document.getElementById("plusCompareFile");
    this.plusCompareResult = document.getElementById("plusCompareResult");
    this.plusBackupStatus = document.getElementById("plusBackupStatus");
    this.plusTestName = document.getElementById("plusTestName");
    this.plusTestWriteBtn = document.getElementById("plusTestWriteBtn");
    this.plusUndoWriteBtn = document.getElementById("plusUndoWriteBtn");
    this.plusWriteStatus = document.getElementById("plusWriteStatus");
    const $ = (id) => document.getElementById(id);
    this.plusAuto = new PlusAutoCheck(this, {
      status: $("plusAutoStatus"), prompt: $("plusAutoPrompt"), expected: $("plusAutoExpected"),
      yesBtn: $("plusAutoYesBtn"), noBtn: $("plusAutoNoBtn"), answer: $("plusAutoAnswer"),
      answerBtn: $("plusAutoAnswerBtn"), missedBtn: $("plusAutoMissedBtn"), nextBtn: $("plusAutoNextBtn"),
      skipBtn: $("plusAutoSkipBtn"), stopBtn: $("plusAutoStopBtn"),
    });
    this.plusAutoStartBtn = $("plusAutoStartBtn");
    this.plusSendLiveBtn = $("plusSendLiveBtn");
    this.plusRevertBtn = $("plusRevertBtn");
    this.plusUndoSendBtn = $("plusUndoSendBtn");
    this.plusPendingInfo = $("plusPendingInfo");
    this.plusWatchStatus = document.getElementById("plusWatchStatus");
    this.plusStepSelect = document.getElementById("plusStepSelect");
    this.plusStepNextBtn = document.getElementById("plusStepNextBtn");
    if (this.plusStepSelect) {
      PLUS_WATCH_STEPS.forEach(s => this.plusStepSelect.add(new Option(s, s)));
    }

    // Mode Notice Banner
    this.modeNoticeBanner = document.getElementById("modeNoticeBanner");
    this.closeNoticeBtn = document.getElementById("closeNoticeBtn");

    this.eventCount = 0;
    this.rxTimer = null;
    this.rxActive = false;

    // High-performance DOM caches & batching buffers (60fps stutter-free UI)
    this.knobDoms = [];
    this.ccToKnobMap = new Map();
    this.padDoms = [];
    this.pianoKeyDoms = new Map();
    this.dirtyKnobs = new Set();
    this.pendingStreamRows = [];
    this.rafPending = false;
    this.pendingEventCountUpdate = false;
  }

  log(msg, type = "info") {
    const entry = document.createElement("div");
    entry.className = `log-entry ${type}`;
    const time = new Date().toLocaleTimeString();
    entry.textContent = `[${time}] ${msg}`;
    this.logTerminal.appendChild(entry);
    this.logTerminal.scrollTop = this.logTerminal.scrollHeight;
  }

  triggerRxIndicator() {
    if (!this.rxActive) {
      this.rxActive = true;
      this.headerRxPill?.classList.add("active");
      this.rxLed?.classList.add("active");
    }
    clearTimeout(this.rxTimer);
    this.rxTimer = setTimeout(() => {
      this.rxActive = false;
      this.headerRxPill?.classList.remove("active");
      this.rxLed?.classList.remove("active");
    }, 120);
  }

  handleIncomingMidi(ev) {
    if (this.plus?.midiTap) { try { this.plus.midiTap(ev); } catch (e) { console.warn(e); } }
    this.triggerRxIndicator();
    this.eventCount++;
    this.pendingEventCountUpdate = true;

    // Hardware to UI visual reflection
    this.handleHardwareUiFeedback(ev);

    // Stream filtering
    let shouldStream = true;
    if (ev.type === "noteon" || ev.type === "noteoff") {
      if (!this.filterNotes?.checked) shouldStream = false;
    } else if (ev.type === "cc") {
      if (!this.filterCc?.checked) shouldStream = false;
    } else if (ev.type === "pitchbend") {
      if (!this.filterPitch?.checked) shouldStream = false;
    } else if (ev.type === "aftertouch" || ev.type === "polyaftertouch") {
      if (!this.filterAftertouch?.checked) shouldStream = false;
    } else if (ev.type === "sysex") {
      if (!this.filterSysex?.checked) shouldStream = false;
    } else if (ev.type === "clock") {
      if (!this.filterClock?.checked) shouldStream = false;
    }

    if (shouldStream) {
      this.renderStreamRow(ev);
    }

    this.requestRafFlush();
  }

  handleHardwareUiFeedback(ev) {
    const isPadChannel = ev.channel === this.state.padChannel + 1;

    if (ev.type === "noteon") {
      if (isPadChannel) {
        // Exclusively Drum Pad (using cached DOM array)
        this.state.pads.forEach((padNote, idx) => {
          if (padNote === ev.note) {
            const padEl = this.padDoms[idx];
            if (padEl) padEl.classList.add("hw-hit");
          }
        });

        // Sound audition preview on RX for Drum Pad
        if (this.soundPreviewOnRx?.checked) {
          const matchIdx = this.state.pads.indexOf(ev.note);
          this.audio.playDrum(matchIdx !== -1 ? matchIdx : 0);
        }
      } else {
        // Exclusively Piano Keybed (using cached Map)
        const pianoKey = this.pianoKeyDoms.get(ev.note);
        if (pianoKey) pianoKey.classList.add("hw-pressed");

        // Sound audition preview on RX for Piano Key
        if (this.soundPreviewOnRx?.checked) {
          this.audio.playNote(ev.note, 0.35, ev.velocity / 127);
        }
      }
    } else if (ev.type === "noteoff") {
      if (isPadChannel) {
        this.state.pads.forEach((padNote, idx) => {
          if (padNote === ev.note) {
            const padEl = this.padDoms[idx];
            if (padEl) padEl.classList.remove("hw-hit");
          }
        });
      } else {
        const pianoKey = this.pianoKeyDoms.get(ev.note);
        if (pianoKey) pianoKey.classList.remove("hw-pressed");
      }
    } else if (ev.type === "cc") {
      // Check if matches any of the 8 knobs (O(1) Map lookup - no DOM traversal)
      const matchedIndices = this.ccToKnobMap.get(ev.controller);
      if (matchedIndices) {
        for (const idx of matchedIndices) {
          const k = this.state.knobs[idx];
          if (k) {
            k.currentVal = ev.value;
            this.dirtyKnobs.add(idx);
            const dom = this.knobDoms[idx];
            if (dom) {
              if (dom.turningTimer) clearTimeout(dom.turningTimer);
              dom.dial.classList.add("hw-turning");
              dom.turningTimer = setTimeout(() => {
                dom.dial.classList.remove("hw-turning");
                dom.turningTimer = null;
              }, 150);
            }
          }
        }
        this.requestRafFlush();
      }

      // Check if matches Joystick CC
      const joy = this.state.joystick;
      const isXCc = (joy.xMode !== 0 && (ev.controller === joy.xCc1 || ev.controller === joy.xCc2));
      const isYCc = (joy.yMode !== 0 && (ev.controller === joy.yCc1 || ev.controller === joy.yCc2)) || ev.controller === 1;

      if (isXCc) {
        if (ev.value === 0) {
          this.joystickThumb.style.left = "50%";
        } else if (joy.xMode === 2 && ev.controller === joy.xCc2) {
          const xPct = 50 - (ev.value / 127) * 40;
          this.joystickThumb.style.left = `${xPct}%`;
        } else {
          const xPct = 50 + (ev.value / 127) * 40;
          this.joystickThumb.style.left = `${xPct}%`;
        }
      }

      if (isYCc) {
        if (ev.value === 0) {
          this.joystickThumb.style.top = "50%";
        } else if (joy.yMode === 2 && ev.controller === joy.yCc2) {
          const yPct = 50 + (ev.value / 127) * 40;
          this.joystickThumb.style.top = `${yPct}%`;
        } else {
          const yPct = 50 - (ev.value / 127) * 40;
          this.joystickThumb.style.top = `${yPct}%`;
        }
      }
    } else if (ev.type === "pitchbend") {
      const norm = ev.pitchbend / 8192; // -1 to +1
      const isCenter = Math.abs(norm) < 0.05;

      if (isCenter) {
        this.joystickThumb.style.left = "50%";
        if (this.state.joystick.yMode === 0) {
          this.joystickThumb.style.top = "50%";
        }
      } else {
        if (this.state.joystick.xMode === 0) {
          const xPct = 50 + norm * 40;
          this.joystickThumb.style.left = `${xPct}%`;
        }
        if (this.state.joystick.yMode === 0) {
          const yPct = 50 - norm * 40;
          this.joystickThumb.style.top = `${yPct}%`;
        }
      }
    }
  }

  renderStreamRow(ev) {
    if (!this.streamTableBody) return;

    const row = document.createElement("div");
    row.className = "stream-row";
    if (ev.type === "noteon") row.classList.add("highlight-note");

    const now = new Date();
    const timeStr = `${now.getHours().toString().padStart(2, "0")}:${now.getMinutes().toString().padStart(2, "0")}:${now.getSeconds().toString().padStart(2, "0")}.${now.getMilliseconds().toString().padStart(3, "0")}`;

    let badgeClass = "badge-other";
    let badgeText = ev.type.toUpperCase();
    if (ev.type === "noteon") { badgeClass = "badge-noteon"; badgeText = "NOTE ON"; }
    else if (ev.type === "noteoff") { badgeClass = "badge-noteoff"; badgeText = "NOTE OFF"; }
    else if (ev.type === "cc") { badgeClass = "badge-cc"; badgeText = "CC"; }
    else if (ev.type === "pitchbend") { badgeClass = "badge-pitchbend"; badgeText = "PITCH BEND"; }
    else if (ev.type === "aftertouch") { badgeClass = "badge-aftertouch"; badgeText = "AFTERTOUCH"; }
    else if (ev.type === "polyaftertouch") { badgeClass = "badge-polyaftertouch"; badgeText = "POLY AT"; }
    else if (ev.type === "sysex") { badgeClass = "badge-sysex"; badgeText = "SYSEX"; }
    else if (ev.type === "clock") { badgeClass = "badge-clock"; badgeText = "CLOCK"; }

    let targetDesc = ev.desc || "-";
    if (ev.type === "cc") {
      const matchedIndices = this.ccToKnobMap.get(ev.controller);
      if (matchedIndices && matchedIndices.length > 0) {
        const k = this.state.knobs[matchedIndices[0]];
        if (k) targetDesc = `CC ${ev.controller} [${k.name}]`;
      }
    }

    row.innerHTML = `
      <span class="col-time">${timeStr}</span>
      <span class="col-type"><span class="badge ${badgeClass}">${badgeText}</span></span>
      <span class="col-ch">${ev.channel ? "Ch " + ev.channel : "-"}</span>
      <span class="col-target">${targetDesc}</span>
      <span class="col-val">${ev.details || "-"}</span>
      <span class="col-hex">${ev.rawHex}</span>
    `;

    // Queue row to be flushed on next animation frame
    this.pendingStreamRows.push(row);
  }

  requestRafFlush() {
    if (!this.rafPending) {
      this.rafPending = true;
      requestAnimationFrame(() => this.flushUiUpdates());
    }
  }

  flushUiUpdates() {
    this.rafPending = false;

    // 1. Flush dirty knob transforms & badges
    if (this.dirtyKnobs.size > 0) {
      for (const idx of this.dirtyKnobs) {
        const dom = this.knobDoms[idx];
        if (!dom) continue;
        const val = this.state.knobs[idx]?.currentVal;
        if (val !== undefined && dom.lastVal !== val) {
          dom.lastVal = val;
          const angle = -135 + (val / 127) * 270;
          dom.indicator.style.transform = `rotate(${angle}deg) translateZ(0)`;
          dom.valBadge.textContent = `Val: ${val}`;
        }
      }
      this.dirtyKnobs.clear();
    }

    // 2. Batch-append pending stream rows in a single fragment with 1 reflow
    if (this.pendingStreamRows.length > 0 && this.streamTableBody) {
      const fragment = document.createDocumentFragment();
      for (let i = 0; i < this.pendingStreamRows.length; i++) {
        fragment.appendChild(this.pendingStreamRows[i]);
      }
      this.streamTableBody.appendChild(fragment);
      this.pendingStreamRows = [];

      // Prune excess rows beyond 200
      const excess = this.streamTableBody.children.length - 200;
      if (excess > 0) {
        for (let i = 0; i < excess; i++) {
          this.streamTableBody.removeChild(this.streamTableBody.firstElementChild);
        }
      }

      // Single synchronous scroll computation per display frame
      if (this.autoScrollCheck?.checked) {
        this.streamTableBody.scrollTop = this.streamTableBody.scrollHeight;
      }
    }

    // 3. Flush event counter text
    if (this.eventCounter && this.pendingEventCountUpdate) {
      this.eventCounter.textContent = `${this.eventCount} Events`;
      this.pendingEventCountUpdate = false;
    }
  }

  rebuildCcToKnobMap() {
    this.ccToKnobMap.clear();
    for (let i = 0; i < 8; i++) {
      const knob = this.state.knobs[i];
      if (knob && knob.cc !== undefined) {
        if (!this.ccToKnobMap.has(knob.cc)) {
          this.ccToKnobMap.set(knob.cc, []);
        }
        this.ccToKnobMap.get(knob.cc).push(i);
      }
    }
  }

  populateDropdowns() {
    // 128 Internal Sounds
    this.kbdSoundSelect.innerHTML = "";
    SOUND_NAMES.forEach((name, idx) => {
      const opt = document.createElement("option");
      opt.value = idx;
      opt.textContent = `${(idx + 1).toString().padStart(3, "0")} — ${name}`;
      this.kbdSoundSelect.appendChild(opt);
    });

    // 10 Drum Kits
    this.padSoundSelect.innerHTML = "";
    DRUM_KIT_NAMES.forEach((name, idx) => {
      const opt = document.createElement("option");
      opt.value = idx;
      opt.textContent = `Kit ${idx + 1}: ${name}`;
      this.padSoundSelect.appendChild(opt);
    });

    // Time divisions
    this.arpTimeDiv.innerHTML = "";
    TIME_DIVISIONS.forEach((td, idx) => {
      const opt = document.createElement("option");
      opt.value = idx;
      opt.textContent = td;
      this.arpTimeDiv.appendChild(opt);
    });

    // Swing (50% to 75%)
    this.arpSwing.innerHTML = "";
    for (let i = 0; i <= 25; i++) {
      const opt = document.createElement("option");
      opt.value = i;
      opt.textContent = `${50 + i}% ${i === 0 ? "(Off)" : ""}`;
      this.arpSwing.appendChild(opt);
    }

    // Arp Modes
    this.arpMode.innerHTML = "";
    ARP_MODES.forEach((mode, idx) => {
      const opt = document.createElement("option");
      opt.value = idx;
      opt.textContent = mode;
      this.arpMode.appendChild(opt);
    });

    // MIDI Channels 1-16
    [this.keysChannel, this.padChannel].forEach(sel => {
      sel.innerHTML = "";
      for (let ch = 0; ch < 16; ch++) {
        const opt = document.createElement("option");
        opt.value = ch;
        opt.textContent = `Channel ${ch + 1}`;
        sel.appendChild(opt);
      }
    });

    // Joystick Modes
    [this.joyXMode, this.joyYMode].forEach(sel => {
      sel.innerHTML = "";
      JOYSTICK_MODES.forEach((mode, idx) => {
        const opt = document.createElement("option");
        opt.value = idx;
        opt.textContent = mode;
        sel.appendChild(opt);
      });
    });
  }

  renderPianoKeys() {
    this.pianoKeysContainer.innerHTML = "";
    this.pianoKeyDoms.clear();
    // Play mk3: 25 keys C2–C4 (MIDI 48–72). Plus: 37 keys C2–C5 (MIDI 48–84).
    const baseNote = 48;
    const keyCount = this.deviceModel === "plus" ? 37 : 25;
    const isBlackMap = [false, true, false, true, false, false, true, false, true, false, true, false];

    for (let i = 0; i < keyCount; i++) {
      const note = baseNote + i;
      const isBlack = isBlackMap[note % 12];
      const key = document.createElement("div");
      key.className = `piano-key ${isBlack ? "black" : "white"}`;
      key.dataset.note = note;
      this.pianoKeyDoms.set(note, key);

      const label = document.createElement("span");
      label.className = "key-label";
      label.textContent = midiNoteToName(note);
      key.appendChild(label);

      // Play note on press
      const triggerKey = (e) => {
        e.preventDefault();
        key.classList.add("pressed");
        this.audio.playNote(note);
        setTimeout(() => key.classList.remove("pressed"), 200);
      };

      key.addEventListener("mousedown", triggerKey);
      key.addEventListener("touchstart", triggerKey, { passive: false });

      this.pianoKeysContainer.appendChild(key);
    }
  }

  renderPads() {
    this.padsGrid.innerHTML = "";
    this.padDoms = [];
    const offset = this.activePadBank === "A" ? 0 : 8;

    // Physical MPC 4x2 geometry:
    // Top Row:    Pads 5, 6, 7, 8   (rel indices 4, 5, 6, 7)
    // Bottom Row: Pads 1, 2, 3, 4   (rel indices 0, 1, 2, 3)
    const padOrder = [4, 5, 6, 7, 0, 1, 2, 3];

    for (const relIdx of padOrder) {
      const padIndex = offset + relIdx;
      const note = this.state.pads[padIndex];

      const pad = document.createElement("div");
      pad.className = "drum-pad";
      pad.dataset.padIndex = padIndex;
      this.padDoms[padIndex] = pad;

      // Top row
      const topRow = document.createElement("div");
      topRow.className = "pad-top-row";
      const numSpan = document.createElement("span");
      numSpan.className = "pad-num";
      numSpan.textContent = `PAD ${padIndex + 1}`;
      topRow.appendChild(numSpan);
      pad.appendChild(topRow);

      // Center Note Name
      const noteDisplay = document.createElement("div");
      noteDisplay.className = "pad-note-display";
      noteDisplay.textContent = midiNoteToName(note);
      pad.appendChild(noteDisplay);

      // MPK mini Plus pads also carry a CC and a Program Change number
      const plusPad = this.deviceModel === "plus" ? this.plus.program?.pads[padIndex] : null;
      if (plusPad) {
        const meta = document.createElement("div");
        meta.className = "pad-plus-meta";
        meta.textContent = `CC ${plusPad.cc} · PC ${plusPad.program}`;
        pad.appendChild(meta);
      }

      // Bottom Note Edit input
      const noteInput = document.createElement("input");
      noteInput.type = "number";
      noteInput.className = "pad-edit-input";
      noteInput.min = "0";
      noteInput.max = "127";
      noteInput.value = note;
      noteInput.title = `MIDI Note: ${note}`;
      noteInput.addEventListener("click", (e) => e.stopPropagation());
      noteInput.addEventListener("change", (e) => {
        const val = Math.max(0, Math.min(127, parseInt(e.target.value) || 0));
        this.state.pads[padIndex] = val;
        noteDisplay.textContent = midiNoteToName(val);
        this.sendToHardwareRamIfLive();
      });
      pad.appendChild(noteInput);

      // Audition on click
      pad.addEventListener("click", () => {
        pad.classList.add("hit");
        this.audio.playDrum(padIndex);
        setTimeout(() => pad.classList.remove("hit"), 150);
      });

      this.padsGrid.appendChild(pad);
    }
  }

  renderKnobs() {
    this.knobsGrid.innerHTML = "";
    this.knobDoms = [];

    for (let i = 0; i < 8; i++) {
      const knob = this.state.knobs[i];
      const isBankA = i < 4;
      const bankLabel = isBankA ? "Bank A" : "Bank B";
      const kNum = i + 1;

      const unit = document.createElement("div");
      unit.className = "knob-unit";
      unit.dataset.knobIndex = i;

      // Knob Header (K1-K8 and Bank badge)
      const header = document.createElement("div");
      header.className = "knob-header";
      header.innerHTML = `
        <span class="knob-num">K${kNum}</span>
        <span class="knob-bank-badge ${isBankA ? "bank-a" : "bank-b"}">${bankLabel}</span>
      `;
      unit.appendChild(header);

      // Editable Name
      const nameInput = document.createElement("input");
      nameInput.type = "text";
      nameInput.className = "knob-name-input";
      nameInput.maxLength = 14;
      nameInput.value = knob.name;
      nameInput.title = "Knob Parameter Name (14 chars max)";
      nameInput.addEventListener("change", (e) => {
        knob.name = e.target.value.trim() || `Knob ${kNum}`;
      });
      unit.appendChild(nameInput);

      // Visual Rotary Dial
      const dial = document.createElement("div");
      dial.className = "knob-dial-visual";
      dial.title = "Click & drag up/down or roll mouse wheel. Double-click to reset.";
      const indicator = document.createElement("div");
      indicator.className = "knob-indicator";
      const currentVal = knob.currentVal !== undefined ? knob.currentVal : 0;
      const angle = -135 + (currentVal / 127) * 270;
      indicator.style.transform = `rotate(${angle}deg) translateZ(0)`;
      dial.appendChild(indicator);
      unit.appendChild(dial);

      // Live Value Display Badge
      const valBadge = document.createElement("div");
      valBadge.className = "knob-val-badge";
      valBadge.textContent = knob.currentVal !== undefined ? `Val: ${knob.currentVal}` : "Val: --";
      unit.appendChild(valBadge);

      // Interactive Pointer Dragging for UI Knob manipulation
      let isDragging = false;
      let startY = 0;
      let startVal = 0;

      const onPointerDown = (e) => {
        isDragging = true;
        startY = e.clientY;
        startVal = knob.currentVal !== undefined ? knob.currentVal : 0;
        dial.setPointerCapture(e.pointerId);
        dial.classList.add("active-drag");
        e.preventDefault();
      };

      const onPointerMove = (e) => {
        if (!isDragging) return;
        const deltaY = startY - e.clientY;
        const sensitivity = e.shiftKey ? 0.2 : 0.65;
        const rawVal = startVal + deltaY * sensitivity;
        const newVal = Math.max(0, Math.min(127, Math.round(rawVal)));

        if (newVal !== knob.currentVal) {
          knob.currentVal = newVal;
          const a = -135 + (newVal / 127) * 270;
          indicator.style.transform = `rotate(${a}deg) translateZ(0)`;
          valBadge.textContent = `Val: ${newVal}`;
          if (this.knobDoms[i]) this.knobDoms[i].lastVal = newVal;

          // Transmit MIDI CC live to controller/sound engine
          this.midiManager.sendCc(knob.cc, newVal, this.state.keysChannel + 1);
        }
      };

      const onPointerUp = (e) => {
        if (!isDragging) return;
        isDragging = false;
        try { dial.releasePointerCapture(e.pointerId); } catch (_) {}
        dial.classList.remove("active-drag");
        this.sendToHardwareRamIfLive();
      };

      dial.addEventListener("pointerdown", onPointerDown);
      dial.addEventListener("pointermove", onPointerMove);
      dial.addEventListener("pointerup", onPointerUp);
      dial.addEventListener("pointercancel", onPointerUp);

      // Mouse Wheel Support
      dial.addEventListener("wheel", (e) => {
        e.preventDefault();
        const step = e.shiftKey ? 1 : 4;
        const delta = e.deltaY < 0 ? step : -step;
        const current = knob.currentVal !== undefined ? knob.currentVal : 0;
        const newVal = Math.max(0, Math.min(127, current + delta));
        if (newVal !== current) {
          knob.currentVal = newVal;
          const a = -135 + (newVal / 127) * 270;
          indicator.style.transform = `rotate(${a}deg) translateZ(0)`;
          valBadge.textContent = `Val: ${newVal}`;
          if (this.knobDoms[i]) this.knobDoms[i].lastVal = newVal;
          this.midiManager.sendCc(knob.cc, newVal, this.state.keysChannel + 1);
          this.sendToHardwareRamIfLive();
        }
      }, { passive: false });

      // Double-click to reset to min value
      dial.addEventListener("dblclick", () => {
        const newVal = knob.min !== undefined ? knob.min : 0;
        knob.currentVal = newVal;
        const a = -135 + (newVal / 127) * 270;
        indicator.style.transform = `rotate(${a}deg) translateZ(0)`;
        valBadge.textContent = `Val: ${newVal}`;
        if (this.knobDoms[i]) this.knobDoms[i].lastVal = newVal;
        this.midiManager.sendCc(knob.cc, newVal, this.state.keysChannel + 1);
        this.sendToHardwareRamIfLive();
      });

      // CC Number row
      const ccRow = document.createElement("div");
      ccRow.className = "knob-cc-row";
      ccRow.innerHTML = `<span>CC:</span>`;
      const ccInput = document.createElement("input");
      ccInput.type = "number";
      ccInput.className = "knob-cc-input";
      ccInput.min = "0";
      ccInput.max = "127";
      ccInput.value = knob.cc;
      ccInput.addEventListener("change", (e) => {
        const val = Math.max(0, Math.min(127, parseInt(e.target.value) || 0));
        knob.cc = val;
        this.rebuildCcToKnobMap();
        this.sendToHardwareRamIfLive();
      });
      ccRow.appendChild(ccInput);
      unit.appendChild(ccRow);

      // Range row (Min - Max)
      const rangeRow = document.createElement("div");
      rangeRow.className = "knob-cc-row";
      rangeRow.innerHTML = `
        <span style="font-size: 0.65rem;">Min: ${knob.min}</span>
        <span style="font-size: 0.65rem;">Max: ${knob.max}</span>
      `;
      unit.appendChild(rangeRow);

      this.knobsGrid.appendChild(unit);

      // Pre-cache DOM element references for O(1) instantaneous access
      this.knobDoms[i] = {
        unit,
        dial,
        indicator,
        valBadge,
        ccInput,
        nameInput,
        turningTimer: null,
        lastVal: currentVal
      };
    }

    this.rebuildCcToKnobMap();
  }

  updateCurveGraph() {
    const p1 = this.state.keyCurve.p1;
    const p2 = this.state.keyCurve.p2;
    const p3 = this.state.keyCurve.p3;
    const p4 = this.state.keyCurve.p4;

    // SVG coordinate space: 300 width, 140 height (y=140 is bottom/0, y=0 is top/16383)
    const mapY = (val) => 140 - (val / 16383) * 140;

    const y1 = mapY(p1);
    const y2 = mapY(p2);
    const y3 = mapY(p3);
    const y4 = mapY(p4);

    this.cpP1.setAttribute("cy", y1);
    this.cpP2.setAttribute("cy", y2);
    this.cpP3.setAttribute("cy", y3);
    this.cpP4.setAttribute("cy", y4);

    // Multi-segment smooth curve
    const pathD = `M 0 140 C 30 ${y1}, 60 ${y1}, 60 ${y1} S 120 ${y2}, 120 ${y2} S 180 ${y3}, 180 ${y3} S 240 ${y4}, 300 0`;
    this.curvePath.setAttribute("d", pathD);
    this.curveArea.setAttribute("d", `${pathD} L 300 140 L 0 140 Z`);
  }

  updateUIFromState() {
    this.presetNameInput.value = this.state.name;

    // Sound & FX
    this.kbdSoundSelect.value = this.state.sound.keyboard;
    this.padSoundSelect.value = this.state.sound.pad;

    this.fxFilter.value = this.state.sound.filter;
    this.fxFilterVal.textContent = this.state.sound.filter;

    this.fxReso.value = this.state.sound.resonance;
    this.fxResoVal.textContent = this.state.sound.resonance;

    this.fxAttack.value = this.state.sound.attack;
    this.fxAttackVal.textContent = this.state.sound.attack;

    this.fxRelease.value = this.state.sound.release;
    this.fxReleaseVal.textContent = this.state.sound.release;

    this.fxReverb.value = this.state.sound.reverb;
    this.fxReverbVal.textContent = this.state.sound.reverb;

    this.fxChorus.value = this.state.sound.chorus;
    this.fxChorusVal.textContent = this.state.sound.chorus;

    this.fxEqLow.value = this.state.sound.eqLow;
    this.fxEqLowVal.textContent = `${this.state.sound.eqLow - 64 > 0 ? "+" : ""}${this.state.sound.eqLow - 64} (${this.state.sound.eqLow})`;

    this.fxEqHigh.value = this.state.sound.eqHigh;
    this.fxEqHighVal.textContent = `${this.state.sound.eqHigh - 64 > 0 ? "+" : ""}${this.state.sound.eqHigh - 64} (${this.state.sound.eqHigh})`;

    // Arp & Routing
    this.arpOn.checked = !!this.state.arp.on;
    this.arpTempo.value = this.state.arp.tempo;
    this.arpTimeDiv.value = this.state.arp.timeDiv;
    this.arpSwing.value = this.state.arp.swing;
    this.arpOctave.value = this.state.arp.octave;
    this.arpMode.value = this.state.arp.mode;
    this.arpClock.value = this.state.arp.clock;
    this.keysChannel.value = this.state.keysChannel;
    this.padChannel.value = this.state.padChannel;
    this.aftertouchSelect.value = this.state.aftertouch;

    // Octave & Transpose
    this.octValDisplay.textContent = this.state.octave;
    this.transValDisplay.textContent = this.state.transpose;

    // Joystick
    this.joyXMode.value = this.state.joystick.xMode;
    this.joyXCc1.value = this.state.joystick.xCc1;
    this.joyXCc2.value = this.state.joystick.xCc2;
    this.joyYMode.value = this.state.joystick.yMode;
    this.joyYCc1.value = this.state.joystick.yCc1;
    this.joyYCc2.value = this.state.joystick.yCc2;

    // Curve
    this.curveP1.value = this.state.keyCurve.p1;
    this.curveP2.value = this.state.keyCurve.p2;
    this.curveP3.value = this.state.keyCurve.p3;
    this.curveP4.value = this.state.keyCurve.p4;
    this.curveBlackBal.value = this.state.keyCurve.blackBalance;

    this.renderPads();
    this.renderKnobs();
    this.updateCurveGraph();
  }

  async readConfigFromHardware(slot = this.selectedSlot, userInitiated = true) {
    if (this.deviceModel === "plus") {
      return this.readPlusProgram(slot, userInitiated);
    }
    if (!this.midiManager.selectedInput || !this.midiManager.selectedOutput) {
      if (userInitiated) {
        this.log("Cannot read configuration: MPK Mini Play is not connected.", "warn");
        alert("Please connect your MPK Mini Play mk3 first.");
      }
      return false;
    }

    try {
      this.log(`Reading configuration from hardware Favorite ${slot + 1} (SysEx 0x66)...`, "info");
      const res = await this.midiManager.requestFavorite(slot);
      this.log(`Received Favorite ${res.slot + 1} data from hardware (${res.payload.length} bytes)!`, "success");

      if (res.payload.length === 215) {
        this.state = parseHardwareSysExPayload(res.payload);
        try {
          this.currentTemplate = serializeMpkFile(this.state, this.currentTemplate);
        } catch (e) {}
      } else if (res.payload.length === 269) {
        this.currentTemplate.set(res.payload, 0x24);
        this.state = parseMpkFile(this.currentTemplate);
      } else {
        throw new Error(`Unexpected payload length: ${res.payload.length} bytes`);
      }

      this.selectedSlot = res.slot;
      this.slotButtons.forEach(btn => {
        btn.classList.toggle("active", parseInt(btn.dataset.slot) === res.slot);
      });
      this.updateUIFromState();
      this.log(`Hardware mapping synchronized: Pads [${this.state.pads.slice(0, 4).map(n => midiNoteToName(n)).join(", ")}...] | Knobs CC [${this.state.knobs.map(k => k.cc).join(", ")}]`, "success");
      return true;
    } catch (err) {
      if (userInitiated) {
        this.log(`Error reading from hardware: ${err.message}`, "warn");
        alert(`Could not read configuration from MPK: ${err.message}`);
      } else {
        this.log(`Hardware auto-read: ${err.message}. Using active preset profile.`, "info");
      }
      return false;
    }
  }

  // ---------------------------------------------------------------------------
  // MPK mini Plus support (read-only)
  // ---------------------------------------------------------------------------

  // Ask the connected device who it is, then switch the editor into the matching mode.
  async detectDevice() {
    let model = "play";
    const ident = await this.midiManager.requestIdentity();
    this.plus.identity = ident;
    const inName = this.midiManager.selectedInput?.name || "";
    if (ident && ident.manufacturer === 0x47 && ident.family === PLUS_MODEL_ID) {
      model = "plus";
    } else if (!ident && /mpk\s*mini\s*plus/i.test(inName)) {
      model = "plus"; // no identity reply, fall back to the port name
    }
    if (this.plusDeviceInfo) {
      this.plusDeviceInfo.textContent = ident
        ? `Akai family 0x${ident.family.toString(16)} · member 0x${ident.member.toString(16)} · firmware ${ident.firmware}`
        : `No identity reply (port: ${inName || "none"})`;
    }
    this.setDeviceModel(model);
    return model;
  }

  setDeviceModel(model) {
    if (model !== "plus") this.stopPlusWatch();
    const changed = this.deviceModel !== model;
    this.deviceModel = model;
    const isPlus = model === "plus";
    document.body.classList.toggle("device-plus", isPlus);
    // Plus: Akai's naming from its User Guide (middle C = 60 = C4), so labels match the keyboard
    setNoteOctaveOffset(isPlus ? -1 : -2);

    this.modelTitle.innerHTML = isPlus ? "MPK mini Plus <span>Web Editor</span>" : "MPK mini Play mk3 <span>Web Editor</span>";
    document.title = isPlus ? "Akai MPK mini Plus — Web Editor" : "Akai MPK Mini Play mk3 — Web Favorite Editor";
    this.slotLabel.textContent = isPlus ? "Program:" : "Hardware Favorite:";
    this.keybedTitle.textContent = isPlus ? "37-Key Keybed" : "25-Key Dynamic Keybed";
    this.presetNameInput.maxLength = isPlus ? 16 : 14;
    this.getDeviceBtn.title = isPlus ? "Read program from MPK mini Plus (SysEx 0x66, read-only)" : "Request Favorite from hardware (Cmd 0x66)";

    // Plus: slot 0 is the live state, 1–8 are stored programs. Play: buttons 0–7 are Favorites 1–8.
    this.slotButtons.forEach(btn => {
      const slot = parseInt(btn.dataset.slot);
      btn.textContent = isPlus ? (slot === 0 ? "Live" : String(slot)) : String(slot + 1);
    });

    // The Plus has a third arp clock source, CV Trig (stored as 2)
    const cvTrig = this.arpClock.querySelector('option[value="2"]');
    if (isPlus && !cvTrig) {
      const opt = document.createElement("option");
      opt.value = "2";
      opt.textContent = "CV Trig (Clock In)";
      this.arpClock.appendChild(opt);
    } else if (!isPlus && cvTrig) {
      cvTrig.remove();
    }

    if (isPlus) this.liveRamEnabled = false;
    // Plus tempo range is 30–240 BPM (User Guide v1.2), Play mk3 is 60–240
    this.arpTempo.min = isPlus ? "30" : "60";
    // The Plus keeps its live tempo outside the program read-back, so the editor doesn't write it
    this.arpTempo.disabled = isPlus;
    this.arpTempo.title = isPlus ? "Set the tempo on the keyboard (Shift + Arp → BPM, or Tap Tempo)" : "";

    if (changed) {
      this.selectedSlot = 0;
      this.slotButtons.forEach(b => b.classList.toggle("active", parseInt(b.dataset.slot) === 0));
      this.renderPianoKeys();
      this.updateUIFromState();
      this.log(isPlus
        ? "MPK mini Plus detected. Read-only mode: programs can be read, nothing is written to the keyboard."
        : "MPK mini Play mk3 mode.", "success");
    }
  }

  plusSlotName(slot) {
    return slot === 0 ? "Live" : `Program ${slot}`;
  }

  async fetchPlusPayload(slot) {
    const res = await this.midiManager.requestPlusProgram(slot);
    if (res.payload.length !== 2894) {
      this.log(`Note: MPK mini Plus payload is ${res.payload.length} bytes (expected 2894).`, "warn");
    }
    return res.payload;
  }

  async readPlusProgram(slot = this.selectedSlot, userInitiated = true) {
    try {
      this.log(`Reading MPK mini Plus ${this.plusSlotName(slot)} (SysEx 0x66, read-only)...`, "info");
      const payload = await this.fetchPlusPayload(slot);
      this.applyPlusPayload(payload);
      this.log(`Read "${this.plus.program.name}" from ${this.plusSlotName(slot)}: pads ${this.plus.program.pads.slice(0, 4).map(p => midiNoteToName(p.note)).join(", ")}… | knob CCs ${this.plus.program.knobs.map(k => k.cc).join(", ")}`, "success");
      return true;
    } catch (err) {
      this.log(`MPK mini Plus read failed: ${err.message}`, "warn");
      if (userInitiated) alert(`Could not read from the MPK mini Plus: ${err.message}`);
      return false;
    }
  }

  // asRead: the payload came from the keyboard (it becomes the base for "unsent changes").
  applyPlusPayload(payload, { asRead = true } = {}) {
    const prog = parsePlusProgram(payload);
    this.plus.program = prog;
    this.plus.payload = Uint8Array.from(payload);
    if (asRead) this.plus.base = Uint8Array.from(payload);

    const st = this.state;
    st.name = prog.name;
    st.pads = prog.pads.map(p => p.note);
    st.knobs = prog.knobs.map(k => ({ cc: k.cc, min: k.min, max: k.max, name: k.name }));
    st.padChannel = prog.padChannel & 0x0F;
    st.keysChannel = prog.keysChannel & 0x0F;
    st.octave = prog.octave;
    st.transpose = prog.transpose;
    st.arp.on = prog.arpOn ? 1 : 0;
    if (prog.arpTimeDiv < PLUS_TIME_DIVISIONS.length) st.arp.timeDiv = prog.arpTimeDiv;
    st.arp.tempo = prog.tempo;
    st.arp.mode = prog.arpMode;
    st.arp.clock = prog.arpClock;
    st.arp.latch = prog.arpLatch;
    st.arp.swing = prog.arpSwing;
    st.arp.octave = prog.arpOctave;
    if (prog.padAftertouch <= 2) st.aftertouch = prog.padAftertouch;

    this.updateUIFromState();
    this.refreshPlusInspector();
    this.updatePlusPending();
  }

  // ---- Live-slot editing ----
  plusPendingOffsets() {
    const { base, payload } = this.plus;
    if (!base || !payload) return [];
    return diffPayloads(base, payload).map(d => d.off);
  }

  updatePlusPending() {
    if (!this.plusPendingInfo) return;
    const offs = this.plusPendingOffsets();
    this.plusPendingInfo.textContent = offs.length
      ? `${offs.length} unsent change(s): ${offs.slice(0, 6).map(o => describePlusOffset(o)).join(", ")}${offs.length > 6 ? " …" : ""}`
      : "No unsent changes.";
    this.plusSendLiveBtn.disabled = !offs.length;
    this.plusRevertBtn.disabled = !offs.length;
  }

  // Main editor controls changed: fold their values into the working copy.
  plusSyncFromState() {
    if (!this.plus.payload) return;
    this.plus.payload = applyEditorStateToPayload(this.plus.payload, this.state);
    this.plus.program = parsePlusProgram(this.plus.payload);
    this.refreshPlusInspector();
    this.updatePlusPending();
  }

  // An editable cell in the Program Inspector changed. While typing ("input") only the working copy
  // and the pending count are updated, so the cell keeps focus; on "change" the tables re-render.
  plusEditCell(el, { render = true } = {}) {
    if (!this.plus.payload) return;
    const p = Uint8Array.from(this.plus.payload);
    if (el.dataset.nameOff) {
      const off = +el.dataset.nameOff, len = +el.dataset.len;
      const t = el.value.replace(/[^\x20-\x7E]/g, "").slice(0, len);
      for (let i = 0; i < len; i++) p[off + i] = i < t.length ? t.charCodeAt(i) : 0;
    } else {
      const off = +el.dataset.off;
      if (!isPlusEditableOffset(off)) return;
      const lo = +(el.min || 0), hi = +(el.max || 127);
      if (el.value === "") return; // half-typed number: wait
      p[off] = Math.max(lo, Math.min(hi, Math.round(Number(el.value) || 0)));
    }
    if (render) { this.applyPlusPayload(p, { asRead: false }); return; }
    this.plus.payload = p;
    this.plus.program = parsePlusProgram(p);
    el.classList.toggle("plus-pending", true);
    this.updatePlusPending();
  }

  // Discard unsent edits: back to the program as last read from the keyboard.
  plusRevertEdits() {
    if (document.activeElement?.matches?.(".plus-cell")) document.activeElement.blur();
    if (this.plus.base) this.applyPlusPayload(this.plus.base);
    clearTimeout(this.plus.renderTimer); // no cell has focus now: show the restored values at once
    this.plus.renderDeferred = false;
    this.renderPlusInspector();
    this.plusWriteStatus.textContent = "Unsent edits discarded.";
  }

  // Write the Live program as it was before the last "Send to Live" (verified by read-back).
  async plusUndoLastSend() {
    const before = this.plus.beforeSend;
    if (!before) return;
    if (!confirm("Write the Live slot back to how it was before your last Send to Live?")) return;
    try {
      const res = await this.writeLiveAndVerify(before, "undo last send");
      this.plusWriteStatus.textContent = res.ok ? "✅ Last send undone and verified." : "❌ Undo read-back differs. See the log.";
      if (res.ok) {
        this.plus.beforeSend = null;
        this.plusUndoSendBtn.disabled = true;
        this.selectedSlot = 0;
        this.applyPlusPayload(res.actual);
      }
    } catch (err) {
      this.plusWriteStatus.textContent = `❌ ${err.message}`;
    }
  }

  async plusSendToLive() {
    if (!this.plus.backup) { alert("Back up all slots first (Backup and Live test write)."); return; }
    if (this.plus.watching) { alert("Stop auto-watch first."); return; }
    const offs = this.plusPendingOffsets();
    if (!offs.length) return;
    const bad = offs.filter(o => !isPlusEditableOffset(o));
    if (bad.length) { alert(`Refusing to send: not verified for writing: ${bad.map(o => `p+${o}`).join(", ")}`); return; }
    let fresh;
    try { fresh = await this.fetchPlusPayload(0); } catch (err) { alert(err.message); return; }
    // Apply only the edited bytes onto what the keyboard has now, so changes made on the keyboard
    // since the last read are kept.
    const out = Uint8Array.from(fresh);
    for (const o of offs) out[o] = this.plus.payload[o];
    const changes = diffPayloads(fresh, out);
    if (!changes.length) { this.plusWriteStatus.textContent = "The Live slot already has these values."; this.applyPlusPayload(fresh); return; }
    const lines = changes.slice(0, 20).map(d => describePlusChange(d.off, fresh, out));
    const fromSlot = this.plus.program?.slot ?? 0;
    if (!confirm(`Send ${changes.length} change(s) to the MPK mini Plus LIVE slot` +
      `${fromSlot ? ` (edited from Program ${fromSlot}; they are applied to the keyboard's current Live program)` : ""}:\n\n` +
      lines.join("\n") + (changes.length > 20 ? `\n… and ${changes.length - 20} more` : "") +
      `\n\nThe editor reads Live back and checks every byte. Programs 1–8 are not changed.`)) return;
    this.plusSendLiveBtn.disabled = true;
    try {
      this.plusLogLine(`${this.plusTime()} SEND TO LIVE: ${changes.length} change(s): ${lines.join(" | ")}`);
      const res = await this.writeLiveAndVerify(out, "edits");
      this.plusWriteStatus.textContent = res.ok
        ? `✅ Sent to Live and verified (${changes.length} change(s)). To keep them after switching programs, save on the keyboard (Shift + Home).`
        : `❌ Read-back differs (${res.diff.length} bytes). See the log.`;
      if (res.ok) {
        this.plus.beforeSend = fresh;
        this.plusUndoSendBtn.disabled = false;
        this.selectedSlot = 0;
        this.applyPlusPayload(res.actual);
      }
    } catch (err) {
      this.plusWriteStatus.textContent = `❌ ${err.message}`;
      this.plusLogLine(`${this.plusTime()} SEND TO LIVE ERROR: ${err.message}`);
    } finally {
      this.updatePlusPending();
    }
  }

  // Re-render the inspector after the current event, unless the user is in one of its cells
  // (or just clicked into one): then update the cells in place, so the focused cell isn't replaced
  // and what is typed into it isn't lost. The full render follows when focus leaves the cells.
  refreshPlusInspector() {
    clearTimeout(this.plus.renderTimer);
    this.plus.renderTimer = setTimeout(() => {
      if (document.activeElement?.matches?.("#plusFields .plus-cell")) {
        this.updatePlusCellsInPlace();
        this.plus.renderDeferred = true;
      } else {
        this.plus.renderDeferred = false;
        this.renderPlusInspector();
      }
    }, 0);
  }

  updatePlusCellsInPlace() {
    const b = this.plus.payload;
    if (!b || !this.plusFields) return;
    const pending = new Set(this.plusPendingOffsets());
    const active = document.activeElement;
    this.plusFields.querySelectorAll("input[data-off]").forEach(el => {
      const off = +el.dataset.off;
      if (el !== active) el.value = b[off];
      el.classList.toggle("plus-pending", pending.has(off));
    });
    this.plusFields.querySelectorAll("input[data-name-off]").forEach(el => {
      const off = +el.dataset.nameOff, len = +el.dataset.len;
      let text = "", changed = false;
      for (let i = 0; i < len; i++) {
        if (pending.has(off + i)) changed = true;
        if (b[off + i]) text += String.fromCharCode(b[off + i]);
      }
      if (el !== active) el.value = text;
      el.classList.toggle("plus-pending", changed);
    });
    this.plusFields.querySelectorAll("td[data-dec]").forEach(td => {
      const f = PLUS_HEADER_FIELDS.find(x => x.off === +td.dataset.dec);
      try { td.textContent = f?.decode ? f.decode(b[f.off], b) : ""; } catch (_) { /* keep */ }
    });
  }

  renderPlusInspector() {
    const prog = this.plus.program;
    if (!prog || !this.plusFields) return;
    const b = prog.raw;
    const hex = v => (v ?? 0).toString(16).padStart(2, "0").toUpperCase();
    const esc = t => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    const badge = c => `<span class="conf-badge conf-${c}">${c}</span>`;

    const pending = new Set(this.plusPendingOffsets());
    const pc = (off) => (pending.has(off) ? " plus-pending" : "");
    // Editable number cell for a verified offset (changes only the working copy)
    const num = (off, max = 127, min = 0) =>
      `<input type="number" class="plus-cell${pc(off)}" data-off="${off}" min="${min}" max="${max}" value="${b[off]}">`;
    const nameCell = (off, len, text) => {
      let changed = false;
      for (let i = 0; i < len; i++) if (pending.has(off + i)) changed = true;
      return `<input type="text" class="plus-cell plus-cell-name${changed ? " plus-pending" : ""}" data-name-off="${off}" data-len="${len}" maxlength="${len}" value="${esc(text)}">`;
    };

    let html = `<p><strong>${esc(prog.name || "(no name)")}</strong> — ${this.plusSlotName(prog.slot)}. ` +
      `Edit the white cells; changed cells turn yellow. Nothing is sent until you press <strong>Send to Live</strong>.</p>`;
    html += `<table><thead><tr><th>Offset</th><th>Raw</th><th>Meaning</th><th>Value</th><th></th></tr></thead><tbody>`;
    for (const f of PLUS_HEADER_FIELDS) {
      const v = b[f.off];
      const raw = isPlusEditableOffset(f.off) ? num(f.off) : `${v} (0x${hex(v)})`;
      html += `<tr><td class="mono">p+${f.off}</td><td class="mono">${raw}</td><td>${esc(f.label)}</td><td data-dec="${f.off}">${f.decode ? esc(f.decode(v, b)) : ""}</td><td>${badge(f.conf)}</td></tr>`;
    }
    html += `</tbody></table>`;

    html += `<h4>Pads <span class="conf-badge conf-verified">verified</span> note/CC/PC · <span class="conf-badge conf-verified">verified</span> mode/toggle/colours</h4>`;
    html += `<table><thead><tr><th>Pad</th><th>Note</th><th>CC</th><th>PC</th><th>Mode</th><th>Toggle</th><th>On colour</th><th>Off colour</th></tr></thead><tbody>`;
    prog.pads.forEach((p, i) => {
      const o = PLUS_OFFSETS.PADS_BASE + i * PLUS_OFFSETS.PAD_STRIDE;
      const mode = ["Note", "PC", "CC"][p.mode] ?? `? ${p.mode}`;
      html += `<tr><td>${i + 1}${i < 8 ? " (A)" : " (B)"}</td><td class="mono">${num(o)} ${midiNoteToName(p.note)}</td><td>${num(o + 1)}</td><td>${num(o + 2)}</td>` +
        `<td>${num(o + 3, 2)} ${mode}</td><td>${num(o + 4, 1)} ${p.toggle ? "On" : "Off"}</td><td>${num(o + 5, 32)}</td><td>${num(o + 6, 32)}</td></tr>`;
    });
    html += `</tbody></table>`;

    html += `<h4>Knobs <span class="conf-badge conf-verified">verified</span></h4>`;
    html += `<table><thead><tr><th>Knob</th><th>Name</th><th>CC</th><th>Min</th><th>Max</th><th>Mode</th></tr></thead><tbody>`;
    prog.knobs.forEach((k, i) => {
      const o = PLUS_OFFSETS.KNOBS_BASE + i * PLUS_OFFSETS.KNOB_STRIDE;
      html += `<tr><td>K${i + 1}</td><td>${nameCell(o + 4, PLUS_OFFSETS.KNOB_NAME_LEN, k.name)}</td><td>${num(o)}</td><td>${num(o + 1)}</td><td>${num(o + 2)}</td>` +
        `<td>${num(o + 3, 1)} ${["Absolute", "Relative"][k.mode] ?? k.mode}</td></tr>`;
    });
    html += `</tbody></table>`;
    html += `<p class="plus-note">Program tail p+${PLUS_OFFSETS.TAIL}–${PLUS_OFFSETS.TAIL + 3}: <code>${prog.tail.map(hex).join(" ")}</code>. ` +
      `Key sequence: ${prog.keySequence.length ? `${prog.keySequence.length} notes in ${new Set(prog.keySequence.map(n => n.step)).size} steps (first: step ${prog.keySequence[0].step} ${midiNoteToName(prog.keySequence[0].note)} vel ${prog.keySequence[0].velocity})` : "empty"}. ` +
      `Drum sequence area (p+1870 onwards): ${prog.drumSequenceNonZero ? "<strong>contains data</strong>" : "empty"}.</p>`;
    this.plusFields.innerHTML = html;

    // Hex view of the interesting region, highlighting bytes changed by the last snapshot
    const changed = new Set(this.plus.lastDiff);
    const limit = Math.min(b.length, 340);
    let lines = [];
    for (let row = 0; row < limit; row += 16) {
      let line = `p+${String(row).padStart(4, "0")}  `;
      for (let i = row; i < Math.min(row + 16, limit); i++) {
        line += changed.has(i) ? `<mark>${hex(b[i])}</mark> ` : `${hex(b[i])} `;
      }
      lines.push(line);
    }
    this.plusHex.innerHTML = lines.join("\n");
  }

  plusLogLine(line) {
    this.plus.log.push(line);
    this.plusSnapLog.value = this.plus.log.join("\n");
    this.plusSnapLog.scrollTop = this.plusSnapLog.scrollHeight;
  }

  async takePlusSnapshot() {
    if (this.plus.watching) { this.addPlusNote(); return; }
    const slot = this.selectedSlot;
    const label = this.plusSnapLabel.value.trim() || "(no label)";
    try {
      const payload = await this.fetchPlusPayload(slot);
      const prev = this.plus.snapshots[slot];
      this.plus.snapshots[slot] = payload;
      if (!prev) {
        this.plus.lastDiff = [];
        this.plusLogLine(`${this.plusSlotName(slot)}: baseline saved`);
      } else {
        const diff = diffPayloads(prev, payload);
        this.plus.lastDiff = diff.map(d => d.off);
        const desc = diff.length
          ? diff.map(d => describePlusChange(d.off, prev, payload)).join(" | ")
          : "no change";
        this.plusLogLine(`${this.plusSlotName(slot)} [${label}]: ${desc}`);
        this.plusSnapLabel.value = "";
      }
      this.applyPlusPayload(payload);
    } catch (err) {
      this.plusLogLine(`${this.plusSlotName(slot)} [${label}]: ERROR ${err.message}`);
    }
  }

  // Auto-watch: poll the live state (slot 0, read-only 0x66) and log every change with a timestamp.
  togglePlusWatch() {
    if (this.plus.watching) { this.stopPlusWatch(); return; }
    this.plus.watching = true;
    this.plus.watchReads = 0;
    this.plusWatchBtn.textContent = "⏹ Stop auto-watch";
    this.plusSnapLabel.placeholder = "type a note, press Enter (e.g. screen shows GATE 60%)";
    this.plusLogLine(`${this.plusTime()} auto-watch started (Live)`);
    this.plusWatchLoop();
  }

  stopPlusWatch(reason = "") {
    if (!this.plus.watching) return;
    this.plus.watching = false;
    clearTimeout(this.plus.watchTimer);
    this.plusWatchBtn.textContent = "👁 Start auto-watch";
    this.plusWatchStatus.textContent = "";
    this.plusSnapLabel.placeholder = "e.g. arp mode Up → Down";
    this.plusLogLine(`${this.plusTime()} auto-watch stopped${reason ? ` (${reason})` : ""}`);
  }

  plusTime() {
    return new Date().toTimeString().slice(0, 8);
  }

  async plusWatchLoop() {
    if (!this.plus.watching) return;
    let failures = 0;
    try {
      const payload = await this.fetchPlusPayload(0);
      if (!this.plus.watching) return;
      this.plus.watchReads++;
      const prev = this.plus.snapshots[0];
      this.plus.snapshots[0] = payload;
      if (!prev) {
        this.plusLogLine(`${this.plusTime()} Live: baseline saved`);
        this.applyPlusPayload(payload);
      } else {
        const diff = diffPayloads(prev, payload);
        if (diff.length) {
          this.plus.lastDiff = diff.map(d => d.off);
          const step = this.plusStepSelect?.selectedIndex > 0 ? `[${this.plusStepSelect.value}] ` : "";
          const shown = diff.slice(0, 12).map(d => describePlusChange(d.off, prev, payload));
          if (diff.length > 12) {
            shown.push(`… ${diff.length} bytes changed in total, p+${diff[0].off} to p+${diff[diff.length - 1].off}`);
          }
          this.plusLogLine(`${this.plusTime()} ${step}` + shown.join(" | "));
          this.applyPlusPayload(payload);
        }
      }
      this.plus.watchFailures = 0;
      this.plusWatchStatus.textContent = `watching… ${this.plus.watchReads} reads`;
    } catch (err) {
      if (/Superseded/.test(err.message)) { // another read of slot 0 (e.g. Get Device) took over
        if (this.plus.watching) this.plus.watchTimer = setTimeout(() => this.plusWatchLoop(), 400);
        return;
      }
      this.plus.watchFailures = (this.plus.watchFailures || 0) + 1;
      failures = this.plus.watchFailures;
      this.plusWatchStatus.textContent = `no reply (${failures})`;
      if (failures >= 3) { this.stopPlusWatch(`keyboard stopped answering: ${err.message}`); return; }
    }
    if (this.plus.watching) this.plus.watchTimer = setTimeout(() => this.plusWatchLoop(), 400);
  }

  addPlusNote() {
    const note = this.plusSnapLabel.value.trim();
    if (!note) return;
    this.plusLogLine(`${this.plusTime()} NOTE: ${note}`);
    this.plusSnapLabel.value = "";
  }

  // Read Live and programs 1–8, keep them, and download them as one .syx (9 read replies back to back).
  // Split a .syx file (a backup or a single dump) into program payloads by slot: { slot: Uint8Array }
  parsePlusBackupFile(bytes) {
    const out = {};
    for (let i = 0; i < bytes.length; i++) {
      if (bytes[i] !== 0xF0) continue;
      const end = bytes.indexOf(0xF7, i);
      if (end < 0) break;
      const m = bytes.subarray(i, end + 1);
      if (m.length === PLUS_PAYLOAD_LEN + 8 && m[1] === 0x47 && m[3] === 0x54 && (m[4] === 0x67 || m[4] === 0x64)) {
        out[m[7]] = Uint8Array.from(m.subarray(7, 7 + PLUS_PAYLOAD_LEN));
      }
      i = end;
    }
    if (!Object.keys(out).length) throw new Error("no MPK mini Plus programs found in this file");
    return out;
  }

  // Read Live and programs 1-8 (read only) and compare them with a reference: the original programs
  // (ref = null) or the payloads from a backup file. Lists every differing byte, decoded.
  async plusCompareSlots(ref, refName = "the original programs (first read, before any write)") {
    if (this.plus.watching) { alert("Stop auto-watch first."); return; }
    if (!ref) {
      ref = {};
      for (const [slot, hex] of Object.entries(PLUS_REFERENCE_PROGRAMS)) {
        const b = new Uint8Array(PLUS_PAYLOAD_LEN);
        hex.split(" ").forEach((h, i) => { b[i] = parseInt(h, 16); });
        ref[slot] = b;
      }
    }
    const out = this.plusCompareResult;
    out.hidden = false;
    this.plusCompareRefBtn.disabled = this.plusCompareFileBtn.disabled = true;
    const lines = [`Compared with ${refName}:`];
    let changed = 0;
    const describe = (a, b) => {
      const d = diffPayloads(a, b).map(x => x.off).filter(o => o !== 0);
      if (d.length > 12) {
        const shown = d.slice(0, 12).map(o => "    " + describePlusChange(o, a, b));
        return [...shown, `    … and ${d.length - 12} more bytes (p+${d[12]} – p+${d[d.length - 1]})`];
      }
      return d.map(o => "    " + describePlusChange(o, a, b));
    };
    try {
      const now = {};
      for (let slot = 0; slot <= 8; slot++) {
        out.textContent = `Reading ${this.plusSlotName(slot)}…`;
        const p = await this.fetchPlusPayload(slot);
        if (p.length !== PLUS_PAYLOAD_LEN || p[0] !== slot) throw new Error(`${this.plusSlotName(slot)}: unexpected reply`);
        now[slot] = Uint8Array.from(p);
      }
      for (let slot = 1; slot <= 8; slot++) {
        const name = parsePlusProgram(now[slot]).name;
        if (!ref[slot]) { lines.push(`  Program ${slot} "${name}": not in the reference, not compared`); continue; }
        const d = describe(ref[slot], now[slot]);
        if (!d.length) lines.push(`  ✅ Program ${slot} "${name}": identical (all ${PLUS_PAYLOAD_LEN} bytes)`);
        else { changed++; lines.push(`  ⚠️ Program ${slot} "${name}": ${d.length > 12 ? "many" : d.length} byte(s) differ`, ...d); }
      }
      if (ref[0]) {
        const d = describe(ref[0], now[0]);
        lines.push(d.length ? `  ℹ️ Live differs from the file's Live:` : `  ✅ Live: identical to the file's Live`, ...d);
      }
      // Live against the stored program with the same name (unsaved changes on the keyboard)
      const liveName = parsePlusProgram(now[0]).name;
      const src = [1, 2, 3, 4, 5, 6, 7, 8].find(s => parsePlusProgram(now[s]).name === liveName);
      if (src) {
        const d = describe(now[src], now[0]);
        lines.push(d.length
          ? `  ℹ️ Live "${liveName}" has unsaved changes compared with program ${src}:`
          : `  ✅ Live "${liveName}": same as program ${src} (no unsaved changes)`, ...d);
      } else {
        lines.push(`  ℹ️ Live "${liveName}": no stored program has this name`);
      }
      lines.push(changed
        ? `${changed} stored program(s) differ from ${refName}.`
        : `All 8 stored programs are identical to ${refName}.`);
      out.textContent = lines.join("\n");
      lines.forEach(l => this.plusLogLine(`${this.plusTime()} COMPARE: ${l.trim()}`));
    } catch (err) {
      out.textContent = `❌ Compare failed: ${err.message}`;
    } finally {
      this.plusCompareRefBtn.disabled = this.plusCompareFileBtn.disabled = false;
    }
  }

  async backupPlusSlots() {
    if (this.plus.watching) { alert("Stop auto-watch first."); return; }
    this.plusBackupBtn.disabled = true;
    try {
      const payloads = [];
      for (let slot = 0; slot <= 8; slot++) {
        this.plusBackupStatus.textContent = `Reading ${this.plusSlotName(slot)}…`;
        const p = await this.fetchPlusPayload(slot);
        if (p.length !== PLUS_PAYLOAD_LEN || p[0] !== slot) throw new Error(`${this.plusSlotName(slot)}: unexpected reply`);
        payloads.push(p);
      }
      const all = new Uint8Array(payloads.length * (PLUS_PAYLOAD_LEN + 8));
      payloads.forEach((p, i) => {
        const msg = buildPlusLiveWrite(Uint8Array.from(p, (b, j) => (j === 0 ? 0 : b))); // same layout as a reply
        msg[4] = 0x67; msg[7] = p[0];                                                // stored as read replies
        all.set(msg, i * msg.length);
      });
      const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([all], { type: "application/octet-stream" }));
      a.download = `mpk-mini-plus_backup_all-slots_${stamp}.syx`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      this.plus.backup = { payloads, file: a.download, time: new Date() };
      const names = payloads.map(p => parsePlusProgram(p).name);
      this.plusBackupStatus.textContent = `✅ Backed up 9 slots → ${a.download}`;
      this.plusLogLine(`${this.plusTime()} BACKUP: 9 slots saved to ${a.download} (${names.map((n, i) => `${this.plusSlotName(i)} "${n}"`).join(", ")})`);
      this.plusTestWriteBtn.disabled = false;
    } catch (err) {
      this.plusBackupStatus.textContent = `❌ Backup failed: ${err.message}`;
      this.plusLogLine(`${this.plusTime()} BACKUP FAILED: ${err.message}`);
    } finally {
      this.plusBackupBtn.disabled = false;
    }
  }

  // Write a payload to the Live slot, wait, read Live back and compare every byte.
  async writeLiveAndVerify(expected, what) {
    this.midiManager.sendPlusLiveWrite(expected);
    this.plusLogLine(`${this.plusTime()} WRITE (${what}): sent F0 47 7F 54 64 16 4E 00 … F7 (${expected.length + 8} bytes) to Live`);
    await new Promise(r => setTimeout(r, 300));
    const actual = await this.fetchPlusPayload(0);
    const diff = diffPayloads(expected, actual);
    if (actual.length === expected.length && diff.length === 0) {
      this.plusLogLine(`${this.plusTime()} READ-BACK (${what}): ✅ all ${expected.length} bytes match`);
      return { ok: true, actual };
    }
    this.plusLogLine(`${this.plusTime()} READ-BACK (${what}): ❌ ${diff.length} byte(s) differ: ` +
      diff.slice(0, 12).map(d => `p+${d.off} sent ${d.from} got ${d.to}`).join(" | "));
    return { ok: false, actual, diff };
  }

  async plusTestWrite() {
    if (!this.plus.backup) { alert("Back up all slots first."); return; }
    if (this.plus.watching) { alert("Stop auto-watch first."); return; }
    const name = this.plusTestName.value;
    let before, expected;
    try {
      before = await this.fetchPlusPayload(0);
      expected = withPlusName(before, name);
    } catch (err) { this.plusWriteStatus.textContent = `❌ ${err.message}`; return; }
    const oldName = parsePlusProgram(before).name;
    const changed = diffPayloads(before, expected);
    if (!changed.length) { this.plusWriteStatus.textContent = "The Live slot already has that name."; return; }
    if (!confirm(`Write to the MPK mini Plus LIVE slot only (not your saved programs):\n\n` +
      `Name "${oldName}" → "${name}"\n${changed.length} byte(s) change, all inside the name (p+1–p+16).\n\n` +
      `The editor then reads Live back and compares all 2,894 bytes. Continue?`)) return;
    this.plusTestWriteBtn.disabled = true;
    try {
      this.plus.beforeWrite = before;
      this.plusLogLine(`${this.plusTime()} TEST WRITE: Live name "${oldName}" → "${name}" (${changed.map(d => `p+${d.off}`).join(", ")})`);
      const res = await this.writeLiveAndVerify(expected, "name");
      this.plusUndoWriteBtn.disabled = false;
      this.applyPlusPayload(res.actual);
      this.plusWriteStatus.textContent = res.ok
        ? `✅ Written and verified: all 2,894 bytes match. The keyboard's screen should show "${name}" (press Home if it doesn't).`
        : `❌ Read-back differs (${res.diff.length} bytes). See the log. Use Undo to restore.`;
    } catch (err) {
      this.plusWriteStatus.textContent = `❌ ${err.message}`;
      this.plusLogLine(`${this.plusTime()} TEST WRITE ERROR: ${err.message}`);
    } finally {
      this.plusTestWriteBtn.disabled = false;
    }
  }

  async plusUndoWrite() {
    const before = this.plus.beforeWrite;
    if (!before) return;
    if (!confirm(`Write the Live program back exactly as it was before the test (name "${parsePlusProgram(before).name}")?`)) return;
    try {
      const res = await this.writeLiveAndVerify(before, "undo");
      this.applyPlusPayload(res.actual);
      this.plusWriteStatus.textContent = res.ok ? "✅ Undo written and verified." : "❌ Undo read-back differs. See the log.";
      if (res.ok) { this.plus.beforeWrite = null; this.plusUndoWriteBtn.disabled = true; }
    } catch (err) {
      this.plusWriteStatus.textContent = `❌ ${err.message}`;
    }
  }

  savePlusLog() {
    if (!this.plus.log.length) { alert("The log is empty."); return; }
    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([this.plus.log.join("\n") + "\n"], { type: "text/plain" }));
    a.download = `mpk-mini-plus_log_${stamp}.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    this.log(`Saved change-tracker log ${a.download}.`, "success");
  }

  async copyPlusLog() {
    const text = this.plus.log.join("\n");
    try {
      await navigator.clipboard.writeText(text);
      this.log("Change-tracker log copied to clipboard.", "success");
    } catch (_) {
      this.plusSnapLog.select();
      document.execCommand("copy");
    }
  }

  savePlusDump() {
    const payload = this.plus.payload;
    if (!payload) { alert("Read a program first (Get Device)."); return; }
    const msg = new Uint8Array(payload.length + 8);
    msg.set([0xF0, 0x47, 0x7F, PLUS_MODEL_ID, 0x67, (payload.length >> 7) & 0x7F, payload.length & 0x7F], 0);
    msg.set(payload, 7);
    msg[msg.length - 1] = 0xF7;
    const name = (this.plus.program?.name || "program").replace(/[^a-zA-Z0-9_\-]/g, "_");
    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([msg], { type: "application/octet-stream" }));
    a.download = `mpk-mini-plus_slot${payload[0]}_${name}_${stamp}.syx`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    this.log(`Saved raw dump ${a.download} (${msg.length} bytes).`, "success");
  }

  sendToHardwareRamIfLive() {
    // Plus: edits only change the working copy; "Send to Live" writes them (read back and verified)
    if (this.deviceModel === "plus") { this.plusSyncFromState(); return; }
    if (!this.liveRamEnabled) return;
    try {
      const payload = serializeHardwareSysExPayload(this.state);
      this.midiManager.sendToRam(payload);
    } catch (err) {
      console.warn("Live RAM update failed:", err.message);
    }
  }

  bindEvents() {
    // Live MIDI Stream monitoring callback
    this.midiManager.onMidiEvent = (ev) => this.handleIncomingMidi(ev);

    // MIDI Logging callback
    this.midiManager.onMessageLog = (msg, type) => this.log(msg, type);

    // MIDI Status callback
    this.midiManager.onStatusChange = (info) => {
      if (info.connected) {
        this.connPill.classList.add("connected");
        this.connStatusText.textContent = `Connected: ${info.inputName}`;
      } else {
        this.connPill.classList.remove("connected");
        this.connStatusText.textContent = "Disconnected";
      }

      // Update ports
      this.midiInSelect.innerHTML = "";
      info.inputs.forEach(port => {
        const opt = document.createElement("option");
        opt.value = port.id;
        opt.textContent = port.name;
        opt.selected = this.midiManager.selectedInput?.id === port.id;
        this.midiInSelect.appendChild(opt);
      });

      this.midiOutSelect.innerHTML = "";
      info.outputs.forEach(port => {
        const opt = document.createElement("option");
        opt.value = port.id;
        opt.textContent = port.name;
        opt.selected = this.midiManager.selectedOutput?.id === port.id;
        this.midiOutSelect.appendChild(opt);
      });
    };

    // Connect MIDI Button
    this.connectMidiBtn.addEventListener("click", async () => {
      try {
        this.log("Requesting Web MIDI API access with SysEx...", "info");
        await this.midiManager.init();
        this.log("Web MIDI initialized successfully!", "success");
        // Identify the keyboard (Play mk3 or Plus), then auto-read its current configuration
        await this.detectDevice();
        await this.readConfigFromHardware(this.selectedSlot, false);
      } catch (err) {
        this.log(`MIDI Error: ${err.message}`, "warn");
        alert(err.message);
      }
    });

    const redetect = async () => {
      this.stopPlusWatch("MIDI port changed");
      if (this.midiManager.selectedInput && this.midiManager.selectedOutput) {
        await this.detectDevice();
      }
    };

    this.midiInSelect.addEventListener("change", (e) => {
      this.midiManager.selectInput(e.target.value);
      redetect();
    });

    this.midiOutSelect.addEventListener("change", (e) => {
      this.midiManager.selectOutput(e.target.value);
      redetect();
    });

    // MPK mini Plus inspector
    this.plusSnapBtn?.addEventListener("click", () => this.takePlusSnapshot());
    this.plusSnapLabel?.addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      if (this.plus.watching) this.addPlusNote(); else this.takePlusSnapshot();
    });
    this.plusWatchBtn?.addEventListener("click", () => this.togglePlusWatch());
    this.plusSaveLogBtn?.addEventListener("click", () => this.savePlusLog());
    this.plusBackupBtn?.addEventListener("click", () => this.backupPlusSlots());
    this.plusCompareRefBtn?.addEventListener("click", () => this.plusCompareSlots(null));
    this.plusCompareFileBtn?.addEventListener("click", () => this.plusCompareFile.click());
    this.plusCompareFile?.addEventListener("change", async (e) => {
      const f = e.target.files?.[0];
      e.target.value = "";
      if (!f) return;
      try {
        await this.plusCompareSlots(this.parsePlusBackupFile(new Uint8Array(await f.arrayBuffer())), f.name);
      } catch (err) {
        this.plusCompareResult.hidden = false;
        this.plusCompareResult.textContent = `❌ ${f.name}: ${err.message}`;
      }
    });
    this.plusTestWriteBtn?.addEventListener("click", () => this.plusTestWrite());
    this.plusUndoWriteBtn?.addEventListener("click", () => this.plusUndoWrite());
    this.plusSendLiveBtn?.addEventListener("click", () => this.plusSendToLive());
    this.plusRevertBtn?.addEventListener("click", () => this.plusRevertEdits());
    this.plusUndoSendBtn?.addEventListener("click", () => this.plusUndoLastSend());
    this.plusFields?.addEventListener("input", (e) => {
      if (e.target.matches("input[data-off], input[data-name-off]")) this.plusEditCell(e.target, { render: false });
    });
    this.plusFields?.addEventListener("focusout", () => {
      setTimeout(() => {
        if (this.plus.renderDeferred && !document.activeElement?.matches?.("#plusFields .plus-cell")) {
          this.plus.renderDeferred = false;
          this.renderPlusInspector();
        }
      }, 0);
    });
    this.plusFields?.addEventListener("change", (e) => {
      if (e.target.matches("input[data-off], input[data-name-off], select[data-off]")) this.plusEditCell(e.target);
    });
    this.plusAutoStartBtn?.addEventListener("click", async () => {
      this.plusAutoStartBtn.disabled = true;
      try { await this.plusAuto.start(); } finally { this.plusAutoStartBtn.disabled = false; }
    });
    const autoBtn = (id, which) => document.getElementById(id)?.addEventListener("click", () => this.plusAuto.press(which));
    autoBtn("plusAutoYesBtn", "yes"); autoBtn("plusAutoNoBtn", "no"); autoBtn("plusAutoAnswerBtn", "answer");
    autoBtn("plusAutoMissedBtn", "missed"); autoBtn("plusAutoNextBtn", "next");
    autoBtn("plusAutoSkipBtn", "skip"); autoBtn("plusAutoStopBtn", "stop");
    const stepChanged = () => {
      if (this.plus.watching && this.plusStepSelect.selectedIndex > 0) {
        this.plusLogLine(`${this.plusTime()} STEP: ${this.plusStepSelect.value}`);
      }
    };
    this.plusStepSelect?.addEventListener("change", stepChanged);
    this.plusStepNextBtn?.addEventListener("click", () => {
      const sel = this.plusStepSelect;
      if (sel.selectedIndex < sel.options.length - 1) { sel.selectedIndex++; stepChanged(); }
    });
    this.plusCopyLogBtn?.addEventListener("click", () => this.copyPlusLog());
    this.plusSaveDumpBtn?.addEventListener("click", () => this.savePlusDump());
    this.plusClearLogBtn?.addEventListener("click", () => {
      this.plus.log = [];
      this.plus.snapshots = {};
      this.plus.lastDiff = [];
      this.plusSnapLog.value = "";
      if (this.plus.program) this.renderPlusInspector();
    });

    // Slots buttons 1-8
    this.slotButtons.forEach(btn => {
      btn.addEventListener("click", async () => {
        this.slotButtons.forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        this.selectedSlot = parseInt(btn.dataset.slot) || 0;
        this.log(`Selected Hardware Favorite Slot ${this.selectedSlot + 1}`);
        if (this.midiManager.selectedInput && this.midiManager.selectedOutput) {
          await this.readConfigFromHardware(this.selectedSlot, false);
        }
      });
    });

    // Template Dropdown
    this.factoryPresetSelect.addEventListener("change", (e) => {
      const key = e.target.value;
      if (this.templates[key]) {
        this.currentTemplate = new Uint8Array(this.templates[key]);
        this.state = parseMpkFile(this.currentTemplate);
        this.updateUIFromState();
        this.log(`Loaded template: ${e.target.options[e.target.selectedIndex].text}`, "success");
        this.sendToHardwareRamIfLive();
      }
    });

    // Live RAM toggle
    this.sendRamBtn.addEventListener("click", () => {
      this.liveRamEnabled = !this.liveRamEnabled;
      if (this.liveRamEnabled) {
        this.sendRamBtn.classList.add("active");
        this.log("⚡ Live RAM audition mode ENABLED. Parameters will update hardware instantly.", "success");
        this.sendToHardwareRamIfLive();
      } else {
        this.sendRamBtn.classList.remove("active");
        this.log("Live RAM audition mode DISABLED.", "info");
      }
    });

    // Get Device (Cmd 0x66)
    this.getDeviceBtn.addEventListener("click", async () => {
      await this.readConfigFromHardware(this.selectedSlot, true);
    });

    // Send Device (Cmd 0x64 to Flash AND RAM)
    this.sendDeviceBtn.addEventListener("click", () => {
      if (this.deviceModel === "plus") return; // button is hidden for the Plus; never write
      try {
        const payload = serializeHardwareSysExPayload(this.state);
        // 1. Permanently write to Flash slot 1-8
        this.midiManager.sendFavorite(this.selectedSlot, payload);
        // 2. Immediately activate in Hardware RAM (updates sound engine with zero user intervention)
        this.midiManager.sendToRam(payload);

        this.log(`Favorite ${this.selectedSlot + 1} saved to Flash & activated in RAM!`, "success");
        alert(
          `Favorite ${this.selectedSlot + 1} sent to hardware!\n\n` +
          `• Saved to Flash Memory: Yes (written via SysEx without user intervention)\n` +
          `• Activated in Sound Engine: Yes (RAM updated via SysEx, live immediately)\n\n` +
          `Hardware Shortcuts (for standalone use):\n` +
          `• To recall a Favorite on hardware: Hold FAVORITES and press Pad 1–8.\n` +
          `• To save settings manually on hardware: Hold FAVORITES + INTERNAL SOUNDS and press Pad 1–8.`
        );
      } catch (err) {
        this.log(`Error sending preset: ${err.message}`, "warn");
        alert(err.message);
      }
    });

    // Open File
    this.openFileBtn.addEventListener("click", () => this.fileInput.click());
    this.fileInput.addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const buffer = await file.arrayBuffer();
        this.currentTemplate = new Uint8Array(buffer);
        this.state = parseMpkFile(this.currentTemplate);
        this.updateUIFromState();
        this.log(`Opened preset file: "${file.name}" (${file.size} bytes)`, "success");
        this.sendToHardwareRamIfLive();
      } catch (err) {
        this.log(`Failed to open preset: ${err.message}`, "warn");
        alert(`Error: ${err.message}`);
      }
    });

    // Export File
    this.saveFileBtn.addEventListener("click", () => {
      try {
        const serialized = serializeMpkFile(this.state, this.currentTemplate);
        const blob = new Blob([serialized], { type: "application/octet-stream" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        const cleanName = this.state.name.replace(/[^a-zA-Z0-9_\-]/g, "_") || "Preset";
        a.href = url;
        a.download = `${cleanName}.mpkminiplaymk3`;
        a.click();
        URL.revokeObjectURL(url);
        this.log(`Exported native preset file: "${cleanName}.mpkminiplaymk3" (2,123 bytes)`, "success");
      } catch (err) {
        this.log(`Export error: ${err.message}`, "warn");
      }
    });

    // Preset Name input
    this.presetNameInput.addEventListener("input", (e) => {
      this.state.name = e.target.value;
    });

    // FX Sliders
    const bindFx = (slider, display, key, suffix = "") => {
      slider.addEventListener("input", (e) => {
        const val = parseInt(e.target.value);
        this.state.sound[key] = val;
        display.textContent = `${val}${suffix}`;
        this.sendToHardwareRamIfLive();
      });
    };

    bindFx(this.fxFilter, this.fxFilterVal, "filter");
    bindFx(this.fxReso, this.fxResoVal, "resonance");
    bindFx(this.fxAttack, this.fxAttackVal, "attack");
    bindFx(this.fxRelease, this.fxReleaseVal, "release");
    bindFx(this.fxReverb, this.fxReverbVal, "reverb");
    bindFx(this.fxChorus, this.fxChorusVal, "chorus");

    this.fxEqLow.addEventListener("input", (e) => {
      const val = parseInt(e.target.value);
      this.state.sound.eqLow = val;
      const diff = val - 64;
      this.fxEqLowVal.textContent = `${diff > 0 ? "+" : ""}${diff} (${val})`;
      this.sendToHardwareRamIfLive();
    });

    this.fxEqHigh.addEventListener("input", (e) => {
      const val = parseInt(e.target.value);
      this.state.sound.eqHigh = val;
      const diff = val - 64;
      this.fxEqHighVal.textContent = `${diff > 0 ? "+" : ""}${diff} (${val})`;
      this.sendToHardwareRamIfLive();
    });

    // Sound Selectors
    this.kbdSoundSelect.addEventListener("change", (e) => {
      this.state.sound.keyboard = parseInt(e.target.value);
      this.sendToHardwareRamIfLive();
    });

    this.padSoundSelect.addEventListener("change", (e) => {
      this.state.sound.pad = parseInt(e.target.value);
      this.sendToHardwareRamIfLive();
    });

    // Arp & Channel Controls
    this.arpOn.addEventListener("change", (e) => {
      this.state.arp.on = e.target.checked ? 1 : 0;
      this.sendToHardwareRamIfLive();
    });

    this.arpTempo.addEventListener("change", (e) => {
      this.state.arp.tempo = Math.max(60, Math.min(240, parseInt(e.target.value) || 120));
      this.sendToHardwareRamIfLive();
    });

    this.arpTimeDiv.addEventListener("change", (e) => {
      this.state.arp.timeDiv = parseInt(e.target.value);
      this.sendToHardwareRamIfLive();
    });

    this.arpSwing.addEventListener("change", (e) => {
      this.state.arp.swing = parseInt(e.target.value);
      this.sendToHardwareRamIfLive();
    });

    this.arpOctave.addEventListener("change", (e) => {
      this.state.arp.octave = parseInt(e.target.value);
      this.sendToHardwareRamIfLive();
    });

    this.arpMode.addEventListener("change", (e) => {
      this.state.arp.mode = parseInt(e.target.value);
      this.sendToHardwareRamIfLive();
    });

    this.arpClock.addEventListener("change", (e) => {
      this.state.arp.clock = parseInt(e.target.value);
      this.sendToHardwareRamIfLive();
    });

    this.keysChannel.addEventListener("change", (e) => {
      this.state.keysChannel = parseInt(e.target.value);
      this.sendToHardwareRamIfLive();
    });

    this.padChannel.addEventListener("change", (e) => {
      this.state.padChannel = parseInt(e.target.value);
      this.sendToHardwareRamIfLive();
    });

    this.aftertouchSelect.addEventListener("change", (e) => {
      this.state.aftertouch = parseInt(e.target.value);
      this.sendToHardwareRamIfLive();
    });

    // Bank Tabs
    this.bankTabA.addEventListener("click", () => {
      this.activePadBank = "A";
      this.bankTabA.classList.add("active");
      this.bankTabB.classList.remove("active");
      this.renderPads();
    });

    this.bankTabB.addEventListener("click", () => {
      this.activePadBank = "B";
      this.bankTabB.classList.add("active");
      this.bankTabA.classList.remove("active");
      this.renderPads();
    });

    // Octave & Transpose +/-
    this.octDownBtn.addEventListener("click", () => {
      if (this.state.octave > -4) {
        this.state.octave--;
        this.octValDisplay.textContent = this.state.octave;
        this.sendToHardwareRamIfLive();
      }
    });

    this.octUpBtn.addEventListener("click", () => {
      if (this.state.octave < 4) {
        this.state.octave++;
        this.octValDisplay.textContent = this.state.octave;
        this.sendToHardwareRamIfLive();
      }
    });

    this.transDownBtn.addEventListener("click", () => {
      if (this.state.transpose > -12) {
        this.state.transpose--;
        this.transValDisplay.textContent = this.state.transpose;
        this.sendToHardwareRamIfLive();
      }
    });

    this.transUpBtn.addEventListener("click", () => {
      if (this.state.transpose < 12) {
        this.state.transpose++;
        this.transValDisplay.textContent = this.state.transpose;
        this.sendToHardwareRamIfLive();
      }
    });

    // Joystick Touchpad Drag with robust Pointer Events
    let isDraggingJoy = false;

    const sendJoyMidi = (normX, normY) => {
      // normX: -1 (left) to +1 (right)
      // normY: -1 (up) to +1 (down)
      if (!this.midiManager?.selectedOutput) return;
      const ch = (this.state.keysChannel & 0x0F);

      // X Axis
      if (this.state.joystick.xMode === 0) { // Pitchbend
        const bend = Math.round(normX * 8191) + 8192;
        this.midiManager.sendRaw([0xE0 | ch, bend & 0x7F, (bend >> 7) & 0x7F]);
      } else if (this.state.joystick.xMode === 1 && normX > 0) { // Single CC
        this.midiManager.sendRaw([0xB0 | ch, this.state.joystick.xCc1, Math.round(normX * 127)]);
      } else if (this.state.joystick.xMode === 2) { // Dual CC
        if (normX >= 0) {
          this.midiManager.sendRaw([0xB0 | ch, this.state.joystick.xCc1, Math.round(normX * 127)]);
        } else {
          this.midiManager.sendRaw([0xB0 | ch, this.state.joystick.xCc2, Math.round(-normX * 127)]);
        }
      }

      // Y Axis (up is negative normY in screen coordinates)
      const upAmount = Math.max(0, -normY);
      const downAmount = Math.max(0, normY);

      if (this.state.joystick.yMode === 0) { // Pitchbend
        const bend = Math.round(-normY * 8191) + 8192;
        this.midiManager.sendRaw([0xE0 | ch, bend & 0x7F, (bend >> 7) & 0x7F]);
      } else if (this.state.joystick.yMode === 1) { // Single CC (Modulation)
        this.midiManager.sendRaw([0xB0 | ch, this.state.joystick.yCc1, Math.round(upAmount * 127)]);
      } else if (this.state.joystick.yMode === 2) { // Dual CC
        if (upAmount > 0) {
          this.midiManager.sendRaw([0xB0 | ch, this.state.joystick.yCc1, Math.round(upAmount * 127)]);
        } else {
          this.midiManager.sendRaw([0xB0 | ch, this.state.joystick.yCc2, Math.round(downAmount * 127)]);
        }
      }
    };

    const resetJoyMidi = () => {
      if (!this.midiManager?.selectedOutput) return;
      const ch = (this.state.keysChannel & 0x0F);
      this.midiManager.sendRaw([0xE0 | ch, 0x00, 0x40]); // Pitchbend center
      if (this.state.joystick.xCc1) this.midiManager.sendRaw([0xB0 | ch, this.state.joystick.xCc1, 0]);
      if (this.state.joystick.xCc2) this.midiManager.sendRaw([0xB0 | ch, this.state.joystick.xCc2, 0]);
      if (this.state.joystick.yCc1) this.midiManager.sendRaw([0xB0 | ch, this.state.joystick.yCc1, 0]);
      if (this.state.joystick.yCc2) this.midiManager.sendRaw([0xB0 | ch, this.state.joystick.yCc2, 0]);
    };

    const handleJoyMove = (e) => {
      if (!isDraggingJoy) return;
      const rect = this.joystickPad.getBoundingClientRect();
      const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
      const y = Math.max(0, Math.min(rect.height, e.clientY - rect.top));

      this.joystickThumb.style.left = `${x}px`;
      this.joystickThumb.style.top = `${y}px`;

      const normX = ((x / rect.width) - 0.5) * 2;
      const normY = ((y / rect.height) - 0.5) * 2;
      sendJoyMidi(normX, normY);
    };

    const handleJoyRelease = (e) => {
      if (isDraggingJoy) {
        isDraggingJoy = false;
        this.joystickPad.classList.remove("is-dragging");
        try {
          if (e && e.pointerId && this.joystickPad.hasPointerCapture(e.pointerId)) {
            this.joystickPad.releasePointerCapture(e.pointerId);
          }
        } catch (_) {}

        // Snap back to original center position (50%, 50%)
        this.joystickThumb.style.left = "50%";
        this.joystickThumb.style.top = "50%";
        resetJoyMidi();
      }
    };

    this.joystickPad.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      isDraggingJoy = true;
      this.joystickPad.classList.add("is-dragging");
      try {
        this.joystickPad.setPointerCapture(e.pointerId);
      } catch (_) {}
      handleJoyMove(e);
    });

    this.joystickPad.addEventListener("pointermove", handleJoyMove);
    this.joystickPad.addEventListener("pointerup", handleJoyRelease);
    this.joystickPad.addEventListener("pointercancel", handleJoyRelease);
    this.joystickPad.addEventListener("lostpointercapture", handleJoyRelease);
    window.addEventListener("pointerup", handleJoyRelease);

    // Velocity Curve controls
    const bindCurveInput = (input, key) => {
      input.addEventListener("input", (e) => {
        this.state.keyCurve[key] = Math.max(0, Math.min(16383, parseInt(e.target.value) || 0));
        this.updateCurveGraph();
      });
    };

    bindCurveInput(this.curveP1, "p1");
    bindCurveInput(this.curveP2, "p2");
    bindCurveInput(this.curveP3, "p3");
    bindCurveInput(this.curveP4, "p4");

    this.curveBlackBal.addEventListener("input", (e) => {
      this.state.keyCurve.blackBalance = Math.max(0, Math.min(127, parseInt(e.target.value) || 64));
    });

    this.sendCurveBtn.addEventListener("click", () => {
      if (this.deviceModel === "plus") return;
      try {
        const { p1, p2, p3, p4, blackBalance } = this.state.keyCurve;
        this.midiManager.sendKeyCurve(p1, p2, p3, p4, blackBalance);
        this.log(`Keybed velocity sensitivity curve sent to hardware (Opcode 0x13).`, "success");
      } catch (err) {
        this.log(`Error sending curve: ${err.message}`, "warn");
        alert(err.message);
      }
    });

    // Monitor Drawer Tab Switching
    this.tabStreamBtn?.addEventListener("click", () => {
      this.tabStreamBtn.classList.add("active");
      this.tabSysExBtn.classList.remove("active");
      if (this.streamView) this.streamView.style.display = "block";
      if (this.sysexView) this.sysexView.style.display = "none";
    });

    this.tabSysExBtn?.addEventListener("click", () => {
      this.tabSysExBtn.classList.add("active");
      this.tabStreamBtn.classList.remove("active");
      if (this.sysexView) this.sysexView.style.display = "block";
      if (this.streamView) this.streamView.style.display = "none";
    });

    // Clear Monitor Logs
    this.clearLogBtn?.addEventListener("click", () => {
      if (this.streamTableBody) this.streamTableBody.innerHTML = "";
      if (this.logTerminal) this.logTerminal.innerHTML = "";
      this.eventCount = 0;
      if (this.eventCounter) this.eventCounter.textContent = "0 Events";
    });

    // Sound Audition Preview persistence
    if (this.soundPreviewOnRx) {
      const savedAudition = localStorage.getItem("akai_sound_preview_on_rx");
      if (savedAudition !== null) {
        this.soundPreviewOnRx.checked = savedAudition === "true";
      }
      this.soundPreviewOnRx.addEventListener("change", (e) => {
        localStorage.setItem("akai_sound_preview_on_rx", e.target.checked);
      });
    }

    // Mode Notice Banner dismiss logic
    if (this.closeNoticeBtn && this.modeNoticeBanner) {
      if (localStorage.getItem("akai_dismiss_mode_notice") === "true") {
        this.modeNoticeBanner.style.display = "none";
      }
      this.closeNoticeBtn.addEventListener("click", () => {
        this.modeNoticeBanner.style.opacity = "0";
        this.modeNoticeBanner.style.transform = "translateY(-6px)";
        setTimeout(() => {
          this.modeNoticeBanner.style.display = "none";
          localStorage.setItem("akai_dismiss_mode_notice", "true");
        }, 200);
      });
    }

    // Computer keyboard mapping for piano keys
    const keyMap = {
      "KeyA": 48, "KeyW": 49, "KeyS": 50, "KeyE": 51, "KeyD": 52,
      "KeyF": 53, "KeyT": 54, "KeyG": 55, "KeyY": 56, "KeyH": 57,
      "KeyU": 58, "KeyJ": 59, "KeyK": 60, "KeyO": 61, "KeyL": 62, "KeyP": 63, "Semicolon": 64
    };

    window.addEventListener("keydown", (e) => {
      if (e.target.tagName === "INPUT" || e.target.tagName === "SELECT") return;
      if (keyMap[e.code]) {
        const note = keyMap[e.code] + this.state.octave * 12 + this.state.transpose;
        const keyEl = this.pianoKeysContainer.querySelector(`[data-note="${keyMap[e.code]}"]`);
        if (keyEl && !keyEl.classList.contains("pressed")) {
          keyEl.classList.add("pressed");
          this.audio.playNote(note);
        }
      }
    });

    window.addEventListener("keyup", (e) => {
      if (keyMap[e.code]) {
        const keyEl = this.pianoKeysContainer.querySelector(`[data-note="${keyMap[e.code]}"]`);
        if (keyEl) keyEl.classList.remove("pressed");
      }
    });
  }
}

// Instantiate on DOM load
window.addEventListener("DOMContentLoaded", () => {
  window.mpkApp = new AppController();
});


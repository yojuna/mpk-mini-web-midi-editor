// MIDI input only (no SysEx, nothing is ever sent). Picks the MPK mini Plus control port by itself,
// the same way the program editor does: "MPK mini Plus MIDI 1", never "Midi Through".

const STORE = "mpk-visualiser-input";

function score(name = "") {
  const n = name.toLowerCase();
  if (/through/.test(n)) return -1;
  if (/mpk mini plus midi 1/.test(n)) return 100;
  if (/mpk/.test(n) && !/midi 2/.test(n)) return 80;
  if (/mpk/.test(n)) return 50;
  return 10;
}

export class MidiInput {
  constructor({ onMessage, onStatus }) {
    this.onMessage = onMessage;
    this.onStatus = onStatus;
    this.access = null;
    this.input = null;
  }

  get supported() {
    return typeof navigator !== "undefined" && !!navigator.requestMIDIAccess;
  }

  async connect() {
    if (!this.supported) {
      this.onStatus?.({ ok: false, text: "Web MIDI not available (use Chrome)" });
      return;
    }
    try {
      this.access = await navigator.requestMIDIAccess({ sysex: false });
    } catch (err) {
      this.onStatus?.({ ok: false, text: "MIDI permission denied" });
      return;
    }
    this.access.onstatechange = () => this.refresh();
    this.refresh();
  }

  inputs() {
    return this.access ? [...this.access.inputs.values()].filter((i) => i.state !== "disconnected") : [];
  }

  refresh() {
    const list = this.inputs();
    const saved = localStorage.getItem(STORE);
    let pick = list.find((i) => i.id === saved && score(i.name) >= 0);
    if (!pick || (this.input && !list.includes(this.input))) {
      pick = [...list].sort((a, b) => score(b.name) - score(a.name))[0];
      if (pick && score(pick.name) < 0) pick = null;
    }
    if (this.input && list.includes(this.input) && pick !== this.input && this.manual) pick = this.input;
    this.select(pick?.id, false);
  }

  select(id, manual = true) {
    if (this.input) this.input.onmidimessage = null;
    this.input = this.inputs().find((i) => i.id === id) || null;
    if (manual) { this.manual = true; if (id) localStorage.setItem(STORE, id); }
    if (this.input) this.input.onmidimessage = (e) => this.onMessage(e.data, e.timeStamp);
    this.onStatus?.({
      ok: !!this.input,
      text: this.input ? this.input.name : this.inputs().length ? "No input selected" : "No MIDI keyboard found",
      inputs: this.inputs().map((i) => ({ id: i.id, name: i.name })),
      selected: this.input?.id || "",
    });
  }
}

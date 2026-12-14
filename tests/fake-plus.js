// Shared test helpers: a static server for web/ and a fake Web MIDI MPK mini Plus that replays
// real program dumps (tests/fixtures/plus-dumps.json). Used by plus-sim.test.js and
// tools/take-screenshots.js.

const http = require("http");
const fs = require("fs");
const path = require("path");

const WEB = path.join(__dirname, "..", "web");
const fixtures = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "plus-dumps.json")));
const payloads = {};
for (const [slot, hex] of Object.entries(fixtures.slots)) {
  const bytes = hex.split(" ").map(h => parseInt(h, 16));
  while (bytes.length < fixtures.payloadLength) bytes.push(0);
  payloads[slot] = bytes;
}

const TYPES = { ".js": "text/javascript", ".css": "text/css", ".html": "text/html", ".svg": "image/svg+xml", ".png": "image/png" };
const server = http.createServer((req, res) => {
  let p = path.join(WEB, decodeURIComponent(req.url.split("?")[0]));
  if (p.endsWith("/")) p += "index.html";
  fs.readFile(p, (err, data) => {
    if (err) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(p)] || "application/octet-stream" });
    res.end(data);
  });
});

// Fake Web MIDI: a Linux "Midi Through" port plus an MPK mini Plus that answers the identity
// request and program reads. Records everything the page sends.
function fakeMidi(payloads) {
  const live = payloads["0"].slice();
  window.__fake = { live, sent: [] };
  const input = { id: "in1", name: "MPK mini Plus MIDI 1", state: "connected", onmidimessage: null };
  const through = { id: "in0", name: "Midi Through Port-0", state: "connected", onmidimessage: null };
  const reply = (arr) => setTimeout(() => input.onmidimessage && input.onmidimessage({ data: new Uint8Array(arr), timeStamp: 0 }), 10);
  const output = {
    id: "out1", name: "MPK mini Plus MIDI 1", state: "connected",
    send(bytes) {
      bytes = Array.from(bytes);
      window.__fake.sent.push(bytes);
      if (bytes[1] === 0x7E && bytes[3] === 0x06 && bytes[4] === 0x01) {
        reply([0xF0, 0x7E, 0x7F, 0x06, 0x02, 0x47, 0x54, 0x00, 0x19, 0x00, 0x01, 0x01, 0x03, 0x00, 0, 0, 0, 0, 0x54, 0x45, 0x53, 0x54, 0x00, 0xF7]);
      } else if (bytes[1] === 0x47 && bytes[3] === 0x54 && bytes[4] === 0x66) {
        // Slots 3-8 have no real fixture: answer with slot 1's program and the right slot byte
        let p = bytes[7] === 0 ? window.__fake.live
          : payloads[String(bytes[7])] || (bytes[7] <= 8 ? [bytes[7], ...payloads["1"].slice(1)] : null);
        if (p && bytes[7] === 4 && window.__p4) { p = p.slice(); p[20] = 6; } // test: program 4 changed
        if (p) reply([0xF0, 0x47, 0x7F, 0x54, 0x67, (p.length >> 7) & 0x7F, p.length & 0x7F, ...p, 0xF7]);
      } else if (bytes[1] === 0x47 && bytes[3] === 0x54 && bytes[4] === 0x64 && bytes[7] === 0) {
        window.__fake.live = bytes.slice(7, -1); // write to Live (RAM)
      }
    },
  };
  const throughOut = { id: "out0", name: "Midi Through Port-0", state: "connected", send() {} };
  navigator.requestMIDIAccess = async () => ({
    inputs: new Map([["in0", through], ["in1", input]]),
    outputs: new Map([["out0", throughOut], ["out1", output]]),
    onstatechange: null,
  });
  window.__input = input;
}

module.exports = { payloads, server, fakeMidi, WEB };

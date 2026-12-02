import assert from "node:assert/strict";
import { test } from "node:test";
import { toSrt, toVtt, toSdh, toTranscript, audioDescriptions } from "../src/captions.mjs";

const scenes = [
  { sc: "SC1", start: 0, end: 5, narration: "The well was deep." },
  { sc: "SC2", start: 5, end: 10, narration: "The cement failed." },
];

test("toSrt: produces valid SRT", () => {
  const srt = toSrt(scenes);
  assert.ok(srt.includes("00:00:00,000 --> 00:00:05,000"));
  assert.ok(srt.includes("The well was deep."));
  assert.ok(srt.includes("00:00:05,000 --> 00:00:10,000"));
});

test("toSrt: numbered entries", () => {
  const srt = toSrt(scenes);
  assert.ok(/^1\n/m.test(srt));
  assert.ok(/^2\n/m.test(srt));
});

test("toVtt: starts with WEBVTT", () => {
  const vtt = toVtt(scenes);
  assert.ok(vtt.startsWith("WEBVTT"));
  assert.ok(vtt.includes("00:00:00.000 --> 00:00:05.000"));
});

test("toSdh: includes sound descriptions", () => {
  const sdh = toSdh(scenes, { sounds: [{ at: 2, description: "explosion" }] });
  assert.ok(sdh.includes("[explosion]"));
});

test("toSdh: no sounds when none provided", () => {
  const sdh = toSdh(scenes);
  assert.ok(sdh.includes("The well was deep."));
});

test("toTranscript: includes timestamps", () => {
  const t = toTranscript(scenes);
  assert.ok(t.includes("[0:00]"));
  assert.ok(t.includes("The well was deep."));
  assert.ok(t.includes("[0:05]"));
});

test("audioDescriptions: generates descriptions for visual shots", () => {
  const shots = [
    { id: "S1", type: "diagram", subject: "well cross-section", start: 2, end: 5 },
    { id: "S2", type: "photo-2.5D", subject: "rig", start: 5, end: 8 },
  ];
  const ad = audioDescriptions(shots);
  assert.equal(ad.length, 1);
  assert.ok(ad[0].description.includes("diagram card"));
});

test("toSrt: empty scenes returns empty", () => {
  assert.equal(toSrt([]), "");
  assert.equal(toSrt(null), "");
});

test("toVtt: empty scenes returns WEBVTT header", () => {
  const vtt = toVtt([]);
  assert.ok(vtt.startsWith("WEBVTT"));
});
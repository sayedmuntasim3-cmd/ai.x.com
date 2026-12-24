import test from "node:test";
import assert from "node:assert/strict";
import { NOT_THE_EVENT, frameShows, laterView, momentTexts, momentsFromVideos, shotsBetween } from "./bank-moments.mjs";
import { broadcasterMark, burnedText } from "../render/clip-logo.mjs";
import { footageDocs, footageFiles, footageLicence } from "./bank-sources.mjs";
import { BANK_TOPICS, EVENT_CLIP_SECONDS, bankLicenceSafe, isHandClip, qualityOk } from "../engine/src/topic-banks.mjs";

const i35 = BANK_TOPICS.find((t) => t.id === "i-35w-bridge");
const johnstown = BANK_TOPICS.find((t) => t.id === "johnstown-flood");

test("only videos whose own title names the event are opened: no channel copy, drama, talk or anniversary story", () => {
  const rows = [
    { identifier: "m", title: "Wind tunnel model of the I-35W bridge collapse" },
    { identifier: "a", title: "Minneapolis Responds The I-35W Bridge Collapse", creator: "City of Minneapolis" },
    { identifier: "b", title: "The I-35W bridge collapse", collection: ["mirrortube"] },
    { identifier: "c", title: "35W Bridge Collapse Anniversary i-35w" },
    { identifier: "d", title: "Amtrak cab ride, I-35W" },
    { identifier: "e", title: "I-35W bridge collapse hearing" },
    { identifier: "f", title: "I-35W bridge collapse", licenseurl: "http://creativecommons.org/licenses/by-nc/4.0/" },
  ];
  assert.deepEqual(footageDocs(rows, i35).map((d) => d.identifier), ["a"]);
  // Before cinema there is no footage of the night itself: only a public body's film of the place is opened.
  assert.deepEqual(footageDocs([{ identifier: "g", title: "Johnstown Flood", creator: "Charles Guggenheim" }, { identifier: "h", title: "Johnstown Flood", creator: "U.S. National Park Service, Department of the Interior" }], johnstown).map((d) => d.identifier), ["h"]);
});

test("unclear licence or a television or company credit is borrowed, not free", () => {
  assert.equal(footageLicence({ title: "Bridge", creator: "City of Minneapolis" }), "QUOTED");
  assert.equal(footageLicence({ title: "Bridge", creator: "KSTP News", collection: ["fedflix"] }), "QUOTED");
  assert.equal(footageLicence({ title: "Bridge", creator: "U.S. Navy" }), "PUBLIC-DOMAIN");
  assert.equal(footageLicence({ title: "Flood", year: 2015, licenseurl: "http://creativecommons.org/publicdomain/zero/1.0/" }), "QUOTED");
  assert.equal(footageLicence({ title: "Flood", year: 1928, licenseurl: "http://creativecommons.org/publicdomain/mark/1.0/" }), "PUBLIC-DOMAIN");
  const files = footageFiles({ metadata: { identifier: "x" }, files: [{ name: "small.mp4", size: "100", height: "240" }, { name: "big.mp4", size: "200", height: "720" }] });
  assert.deepEqual(files, ["https://archive.org/download/x/big.mp4"]);
});

test("a shot is kept only when every frame shows the event, and it is bank-safe under the same rules as a hand clip", async () => {
  const is = momentTexts(i35).length;
  const good = [...Array(is).fill(0.3), ...Array(NOT_THE_EVENT.length).fill(0.2)];
  const talk = [...Array(is).fill(0.2), ...Array(NOT_THE_EVENT.length).fill(0.3)];
  assert.ok(frameShows(good, is) && !frameShows(talk, is) && !frameShows([], is));
  assert.ok(shotsBetween([10, 13, 60], 70).every((s) => s.seconds >= 4 && s.seconds <= EVENT_CLIP_SECONDS));
  const video = { id: "ia-x", title: "I-35W bridge collapse", sourceUrl: "https://archive.org/details/x", fileUrl: "https://v/x.mp4", licence: "QUOTED", kind: "footage", needsEyes: true };
  const kept = await momentsFromVideos(i35, [video], "/tmp", {
    source: async () => "/tmp/x.mp4", size: async () => ({ height: 480, duration: 30 }), cuts: async () => [12], frame: async () => {},
    sims: async (items) => Object.fromEntries(items.map((i) => [i.id, i.id.startsWith("0-") ? talk : good])), read: async () => ({}), log: () => {},
  });
  assert.ok(kept.length >= 1);
  for (const m of kept) {
    const asset = { ...m, width: 640, height: 480 };
    assert.ok(m.excerptAt > 12 && isHandClip(`topic-bank:i-35w-bridge:${m.id}`) && qualityOk(asset) && bankLicenceSafe(asset), m.id);
  }
});

test("a station's mark or news banner refuses the shot; a sign seen once or mid-picture does not; a later bridge says so", () => {
  const kstp = { text: "KSTP", x: 0.77, y: 0.27, score: 0.75 };
  assert.equal(burnedText([[kstp], [], [{ ...kstp, x: 0.78 }]]), "KSTP");
  assert.equal(burnedText([[{ text: "REALTV", x: 0.17, y: 0.82, score: 0.8 }], [{ text: "REALITV", x: 0.17, y: 0.82, score: 0.7 }]]), "REALTV");
  assert.equal(burnedText([[kstp], []]), "");
  assert.equal(burnedText([[{ text: "ROEBLING", x: 0.4, y: 0.5, score: 0.9 }], [{ text: "ROEBLING", x: 0.4, y: 0.5, score: 0.9 }]]), "");
  const tacoma = BANK_TOPICS.find((t) => t.id === "tacoma-narrows");
  const use = { title: "Tacoma Narrows Bridge Excerpts", caption: "construction and use of the Tacoma Narrows Bridge" };
  assert.match(laterView(tacoma, use).title, /^the 1950 bridge: /);
  assert.equal(laterView(tacoma, use).bankTrusted, false);
  assert.equal(laterView(tacoma, { title: "Tacoma Narrows Bridge Collapse" }), null);
  assert.match(laterView(tacoma, { title: "Tacoma Narrows Bridge (December 2024)", caption: "Galloping Gertie fell in 1940", year: "2024" }).title, /^the bridges there today \(2024\): /);
  assert.ok(broadcasterMark("KSTP") && broadcasterMark("BREAKING") && broadcasterMark("REALTV") && !broadcasterMark("ROEBLING"));
  assert.equal(laterView(i35, use), null);
});

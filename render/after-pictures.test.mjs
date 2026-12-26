import test from "node:test";
import assert from "node:assert/strict";
import { afterKind, offItsLine } from "../engine/src/after-event.mjs";
import { afterPicturesToTheirLines } from "./after-pictures.mjs";

const clip = (id, start, title, said, extra = {}) => ({ id, scene: id, type: "clip", still: true, url: `https://x/${encodeURIComponent(title)}.jpg`, sourceTitle: title, sourcePageUrl: "https://x/p", licence: "Public domain", start, end: start + 4, said, ...extra });

test("titles of the Deepwater film: the days after are told from the thing itself", () => {
  for (const [title, kind] of [["BP Oil Flood Protest NOLA Plug The Hole", "protest"], ["Bird Kennels at Pensacola FL bird rehab facility (4910730468)", "wildlife"], ["EPA Administrator Meets with Gulf Region Scientists (4599095896)", "officials"], ["Deepwater Horizon Boom Decon (8743618599)", "clean-up"]]) assert.equal(afterKind({ title })?.kind, kind, title);
  for (const title of ["Deepwater Horizon offshore drilling unit on fire 2010", "Q4000 over the damaged blowout preventer", "Coast Guard helicopter rescue crew with rescued victom", "2116 Teton Flood (6860058606)"]) assert.equal(afterKind({ title }), null, title);
});

test("a file number is judged by its caption, a stock library's tags are not judged", () => {
  assert.equal(afterKind({ title: "Defense.gov photo essay 100506-N-6070S-554", caption: "Contractors clean oil booms." })?.kind, "clean-up");
  assert.equal(afterKind({ title: "dam, reservoir, spillway, floodgate, water, bird, shoreline" }), null);
});

test("each kind stands under its own lines", () => {
  const bird = { title: "Flying pelican grand bay" };
  assert.equal(offItsLine(bird, "The gas was already rising fast."), "wildlife");
  assert.equal(offItsLine(bird, "Seabirds, sea turtles and dolphins were found dead."), "");
  assert.equal(offItsLine({ title: "Community Meeting in Dulac" }, "The presidential commission looked at the regulator."), "");
});

test("a protest under the cement gives way to a picture that speaks of the line; under the settlement it stays", () => {
  const video = [clip("A", 0, "BP Oil Flood Protest", "The cement was meant to seal the pipe"), clip("B", 4, "BP Oil Flood Protest", "The company agreed to plead guilty")];
  const r = afterPicturesToTheirLines(video, { bank: [{ url: "https://x/cement.jpg", title: "Cement mixing unit", licence: "CC0", sourcePageUrl: "https://x/c" }] });
  assert.deepEqual(r.changed.map((c) => c.id), ["A"]);
  assert.equal(video[0].url, "https://x/cement.jpg");
  assert.equal(video[0].licence, "CC0");
  assert.match(video[1].sourceTitle, /Protest/);
});

test("with no fitting picture the good one beside it goes on, but never past its time; then the shot keeps its own", () => {
  const video = [clip("A", 0, "Blowout preventer", "The machine on the sea floor"), clip("B", 4, "Dune Closing beach", "It could not cut the pipe"), clip("C", 8, "Dune Closing beach", "So it could not seal")];
  const r = afterPicturesToTheirLines(video);
  assert.equal(video[1].url, video[0].url);
  assert.deepEqual(r.kept, ["C"]);
  assert.ok(video.every((v) => v.url));
});

test("owned and designed shots are not touched", () => {
  const video = [clip("A", 0, "Protest march", "The cement", { owner: true }), clip("B", 4, "Protest march", "The cement", { graphic: { preset: "x" } })];
  assert.equal(afterPicturesToTheirLines(video, { bank: [{ url: "https://x/cement.jpg", title: "Cement" }] }).changed.length, 0);
});

test("a general picture stands only where the scene names what it shows", () => {
  const general = (c) => (/drill/.test(c.title ?? "") ? ["drill"] : null);
  const video = [clip("A", 0, "Blowout preventer", "The machine"), clip("B", 4, "drill bit workshop", "The managers praised the crew"), clip("C", 8, "drill bit, close", "The drill went down")];
  const r = afterPicturesToTheirLines(video, { general });
  assert.deepEqual(r.changed.map((c) => `${c.id} ${c.kind}`), ["B general"]);
  assert.equal(video[2].sourceTitle, "drill bit, close");
});

test("a clean-up picture with nothing fitting gives way to the sea, the rig or the fire, else to the line's words", () => {
  const make = () => [clip("A", 0, "Boom cleanup on a beach", "They decided the well was safe")];
  const video = make();
  const r = afterPicturesToTheirLines(video, { bank: [{ url: "https://x/fire.jpg", title: "The burning rig at sea", licence: "CC0", sourcePageUrl: "https://x/f" }] });
  assert.equal(r.changed.length, 1);
  assert.equal(video[0].url, "https://x/fire.jpg");
  const bare = make();
  afterPicturesToTheirLines(bare, { cards: 1, captions: [{ start: 0, end: 4, text: "They decided the well was safe" }] });
  assert.equal(bare[0].type, "card");
  assert.match(bare[0].text, /well was safe/);
});

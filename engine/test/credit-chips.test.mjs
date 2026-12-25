import test from "node:test";
import assert from "node:assert/strict";
import { CHIP_MAX, creditText, placeCredits } from "../src/credit-chips.mjs";

test("a borrowed picture names its source; stock, our bank and drawings carry no chip", () => {
  assert.equal(creditText({ sourcePageUrl: "https://images.nasa.gov/details/x", licence: { licenseId: "PD-USGov" } }), "NASA");
  assert.equal(creditText({ sourcePageUrl: "https://www.usbr.gov/pn/teton/", licence: "Public domain" }), "U.S. Bureau of Reclamation");
  assert.equal(creditText({ sourcePageUrl: "https://commons.wikimedia.org/wiki/File:Teton.jpg", creator: "Jane Doe", licence: { licenseId: "CC-BY-4.0", name: "CC BY 4.0" } }), "Photo: Jane Doe / Wikimedia Commons, CC BY 4.0");
  assert.equal(creditText({ sourcePageUrl: "https://commons.wikimedia.org/wiki/File:T.jpg", licence: { licenseId: "CC0-1.0" } }), "Wikimedia Commons");
  assert.equal(creditText({ sourcePageUrl: "https://pixabay.com/videos/x", licence: "Pixabay" }), "");
  assert.equal(creditText({ sourcePageUrl: "https://www.pexels.com/video/1/" }), "");
  assert.equal(creditText({ url: "https://ai-x-com.sayedmuntasim3.workers.dev/api/banks/teton-dam/files/a.jpg" }), "");
  assert.equal(creditText({ sourcePageUrl: "https://commons.wikimedia.org/wiki/File:x.jpg", illustration: true }), "");
  assert.equal(creditText({ sourcePageUrl: "https://commons.wikimedia.org/wiki/File:x.jpg", creator: "User:Abc123/Photos", licence: "CC BY 2.0" }), "Wikimedia Commons, CC BY 2.0", "a username is not a name");
  assert.ok(creditText({ sourcePageUrl: "https://commons.wikimedia.org/wiki/File:x.jpg", creator: "A Very Long Photographer Name Of Some Length", licence: "CC BY 4.0" }).length <= CHIP_MAX);
});

test("each picture is credited once, on its first showing with a free corner", () => {
  const page = "https://images.nasa.gov/details/x";
  const video = [
    { id: "SC0001-1", type: "clip", url: "https://n/1.jpg", sourcePageUrl: page, credit: "NASA", title: "Teton Dam, 1976" },
    { id: "SC0001-1.2", type: "clip", url: "https://n/1.jpg", sourcePageUrl: page, credit: "NASA" },
    { id: "SC0005-1", type: "clip", url: "https://n/1.jpg", sourcePageUrl: page, credit: "NASA" },
    { id: "SC0009-1", type: "clip", url: "https://n/1.jpg", sourcePageUrl: page, credit: "NASA" },
    { id: "SC0010-1", type: "card", text: "x" },
  ];
  const r = placeCredits(video, { screen: true });
  assert.deepEqual(r.video.map((v) => v.chip ?? ""), ["", "NASA", "", "", ""], "the next beat, free of the title, carries it");
  assert.equal(r.credited, 1);
  assert.equal(r.waiting, 0);
  assert.equal(video[2].chip, undefined, "the input is not changed");
});

test("placeCredits: a picture whose every showing has a title is credited top left, never on a chapter opener", () => {
  const video = [
    { id: "SC0002-1", type: "clip", url: "https://u/a.jpg", sourcePageUrl: "https://p/a", credit: "U.S. Bureau of Reclamation", title: "Teton Dam", chapterTitle: "Chapter 1" },
    { id: "SC0003-1", type: "clip", url: "https://u/a.jpg", sourcePageUrl: "https://p/a", credit: "U.S. Bureau of Reclamation", title: "The breach" },
    { id: "SC0004-1", type: "clip", url: "https://u/b.jpg", sourcePageUrl: "https://p/b", credit: "NASA", title: "Rexburg", chapterTitle: "Chapter 2" },
  ];
  const r = placeCredits(video, { screen: true });
  assert.deepEqual(r.video.map((v) => v.creditTop ?? ""), ["", "U.S. Bureau of Reclamation", ""]);
  assert.deepEqual(r.video.map((v) => v.chip ?? ""), ["", "", ""], "the title's corner stays the title's");
  assert.equal(r.top, 1);
  assert.equal(r.credited, 1);
  assert.equal(r.waiting, 1, "only a chapter opener held it");
});

test("screen credits off (default): no source name is drawn, disclosure labels stay, credits stay for the kit", async () => {
  const { placeCredits: place, screenChip, screenCreditTop } = await import("../src/credit-chips.mjs");
  const video = [{ id: "a", type: "clip", url: "u1", sourcePageUrl: "https://commons.wikimedia.org/wiki/File:A.jpg", credit: "Wikimedia Commons", title: "" }];
  const r = place(video, { screen: false });
  assert.equal(r.video[0].chip ?? "", "");
  assert.equal(r.video[0].credit, "Wikimedia Commons");
  assert.equal(r.credited, 0);
  assert.equal(screenChip({ chip: "Wikimedia Commons · COLOURISED" }, { screen: false }), "COLOURISED");
  assert.equal(screenChip({ chip: "Photo: Jane Doe / Wikimedia Commons, CC BY 4.0" }, { screen: false }), "");
  assert.equal(screenChip({ chip: "Illustration" }, { screen: false }), "Illustration");
  assert.equal(screenChip({ chip: "U.S. Bureau of Reclamation · Reconstruction" }, { screen: false }), "Reconstruction");
  assert.equal(screenChip({ chip: "NASA" }, { screen: true }), "NASA");
  assert.equal(screenCreditTop({ creditTop: "NASA" }, { screen: false }), "");
});

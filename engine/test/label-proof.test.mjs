import test from "node:test";
import assert from "node:assert/strict";
import { proveLabels, rollCalls } from "../src/label-proof.mjs";

const lock = { phrases: [], entities: ["deepwater", "horizon", "explosion"], years: ["2010"] };
const clip = (id, sourceTitle, o = {}) => ({ id, type: "clip", start: 0, end: 4, url: `https://x/${id}.jpg`, sourceTitle, ...o });
const name = (text) => ({ kind: "lowerThird", template: "kinetic", data: { text } });
const number = (n, note) => ({ kind: "number", template: "onPicture", data: { number: n, note } });
const labels = (...items) => ({ kind: "labels", template: "onPicture", data: { items: items.map((text) => ({ text })) } });

test("a name, count or part label stays only where the picture's record proves it", () => {
  const video = [
    clip("band", "Jax Square Parasol Topkill BP", { moment: name("Randy Ezell") }),
    clip("protest", "MoveOnBP - Code Pink - 2010-06-10", { moment: number("11", "men") }),
    clip("staff", "Employees in the Gulf", { moment: number("100", "survivors") }),
    clip("fire", "Smoke over the burning Deepwater Horizon", { moment: labels("First rig", "Hurricane damage") }),
    clip("map", "DeepwaterHorizonOilSpill FishingClosure 2010-05-18", { title: "Horizon", third: { text: "Horizon", kind: "person" } }),
    clip("street", "New Orleans Sept 2016 Deepwater Horizon", { moment: { kind: "number", template: "clockface", data: { hour: 9, minute: 49 } } }),
    clip("night", "Flames over the Deepwater Horizon at night", { moment: number("2", "miles") }),
    clip("obama", "President Barack Obama speaks", { title: "Obama", third: { text: "Obama", kind: "person" } }),
    clip("rig", "Deepwater Horizon burning at night", { title: "Deepwater Horizon", third: { text: "Deepwater Horizon", kind: "person" } }),
  ];
  const r = proveLabels(video, { lock });
  assert.deepEqual(r.removed.map((x) => x.id), ["band", "protest", "staff", "fire", "map", "street"]);
  assert.equal(video[3].moment, undefined);
  assert.equal(video[6].moment.data.number, "2");
  assert.equal(video[7].title, "Obama");
  assert.equal(video[8].title, "Deepwater Horizon");
});

test("another story: another state's bridge and a map carry no name or date of this one", () => {
  const video = [
    clip("bridge", "North Fork of Crazy Woman Creek Bridge, Spa", { moment: name("Above Saunders") }),
    clip("map", "Double Page Plate, Map bounded by Big Buffalo Creek", { moment: number("February 24", "") }),
    clip("pano", "Panorama of the breach at Saunders", { title: "Saunders", third: { text: "Saunders", kind: "place" } }),
    clip("slag", "SLAG HEAP ON BUFFALO CREEK NEAR MAN AND LOGAN", { title: "125 people died." }),
  ];
  const r = proveLabels(video, { lock: { entities: ["buffalo", "creek"], phrases: ["buffalo creek flood"], years: ["1972"] } });
  assert.deepEqual(r.removed.map((x) => x.id), ["bridge", "map"]);
});

test("the names of the dead are read over the event's own picture, not a slick or a stranger", () => {
  const line = "Eleven men were missing. Jason Anderson, Dale Burkeen, Donald Clark, Stephen Curtis and Roy Kemp.";
  const captions = [{ text: line, start: 0, end: 12, words: line.split(" ").map((text, i) => ({ text, start: i, end: i + 0.9 })) }];
  assert.equal(rollCalls(captions).length, 1);
  const slick = () => [clip("slick", "Calm water over the sunken rig", { start: 5, end: 9 }), clip("man", "Curtis Wilcox", { start: 9, end: 12 })];
  const video = slick();
  const bank = [{ url: "https://x/rig.jpg", title: "Deepwater Horizon offshore drilling unit" }];
  proveLabels(video, { lock, captions, bank, hold: (v, d) => Object.assign(v, { url: d.url, sourceTitle: d.sourceTitle }) });
  assert.deepEqual(video.map((v) => v.url), ["https://x/rig.jpg", "https://x/rig.jpg"]);
  const bare = slick();
  proveLabels(bare, { lock, captions, bank: [], hold: () => {} });
  assert.deepEqual(bare.map((v) => [v.type, v.url]), [["card", undefined], ["card", undefined]]);
});

import test from "node:test";
import assert from "node:assert/strict";
import { eventProfile, archiveQueries, evidenceOf, dedupeNearIdentical, rankByEvidence, researchReport, reportLine, pickCategories, titleStem } from "../src/archive-researcher.mjs";

const p = eventProfile({ topic: "Hyatt Regency walkway collapse, Kansas City, 1981", people: ["Jack Gillum"], outlets: ["Kansas City Star"] });
const c = (id, source, title, extra = {}) => ({ id, source, title, mediaType: "image", kind: "image", sourcePageUrl: `https://x/${id}`, creator: "a", ...extra });

test("queries carry event, year, place, people, outlets, document words", () => {
  const q = archiveQueries(p, { limit: 12, sentence: "the skywalk collapse and the rescue" });
  assert.ok(q[0].toLowerCase().includes("hyatt regency walkway collapse 1981 kansas"), q[0]);
  assert.ok(q.some((x) => /Kansas City Star/.test(x)));
  assert.ok(q.some((x) => /Jack Gillum/.test(x)));
  assert.ok(q.some((x) => /skywalk|atrium/i.test(x)), "period synonym");
  assert.ok(q.some((x) => /report/i.test(x)), "report query");
  assert.ok(q.every((x) => x.split(" ").length <= 8));
});

test("real event photo outranks generic; stock that names the event is refused", () => {
  const list = [
    c("g", "wikimedia", "Hotel lobby chandelier"),
    c("s", "pexels", "Hyatt Regency walkway collapse 1981 Kansas City"),
    c("t", "wikimedia", "Kansas City skyline 1981"),
    c("r", "wikimedia", "Hyatt Regency walkway collapse, Kansas City, 1981 rescue"),
    c("ok", "pixabay", "hotel interior"),
  ];
  const { kept, refused } = rankByEvidence(list, p);
  assert.equal(kept[0].id, "r");
  assert.equal(kept[1].id, "t");
  assert.deepEqual(refused.map((x) => x.id), ["s"]);
  assert.equal(evidenceOf(list[0], p).tier, 1);
});

test("near-identical copies of one photograph count once", () => {
  const list = [
    c("1", "wikimedia", "Hyatt Regency walkway collapse 1981.jpg"),
    c("2", "wikimedia", "Hyatt Regency walkway collapse 1981 (cropped).jpg"),
    c("3", "wikimedia", "Hyatt Regency walkway collapse 1981 2.jpg"),
    c("4", "wikimedia", "Hyatt Regency lobby after the collapse, rescuers"),
    c("5", "loc", "different title entirely about rescuers", { sourcePageUrl: "https://x/4" }),
  ];
  assert.equal(titleStem("Hyatt Regency walkway collapse 1981 (cropped).jpg"), titleStem("Hyatt Regency walkway collapse 1981 2.jpg"));
  assert.deepEqual(dedupeNearIdentical(list).map((x) => x.id), ["1", "4"]);
});

test("report: distinct real event photos and entities with no picture", () => {
  const shots = [
    c("1", "wikimedia", "Hyatt Regency walkway collapse 1981.jpg"),
    c("2", "wikimedia", "Hyatt Regency walkway collapse 1981 (cropped).jpg"),
    c("3", "loc", "Hyatt Regency Kansas City walkway wreckage 1981"),
    c("4", "pexels", "crane at sunset"),
  ].map((pick) => ({ pick, status: "found" }));
  const r = researchReport(shots, p, { entities: ["Jack Gillum"] });
  assert.equal(r.realEventPhotos, 2);
  assert.deepEqual(r.entitiesWithZeroPictures, ["Jack Gillum"]);
  assert.match(reportLine(r), /2 real event photo/);
});

test("category picker keeps categories that carry the event's words", () => {
  const data = { query: { search: [{ title: "Category:Hyatt Regency walkway collapse" }, { title: "Category:Kansas City" }, { title: "File:x.jpg" }] } };
  assert.deepEqual(pickCategories(data, p), ["Category:Hyatt Regency walkway collapse"]);
});

import { wikimediaProvider } from "../src/film-media.mjs";
test("Commons provider with eventCategories lists the event's own category (and not without)", async () => {
  const asked = [];
  const file = { pageid: 7, title: "File:Hyatt walkway wreckage.jpg", imageinfo: [{ url: "https://u/x.jpg", thumburl: "https://u/1920px-x.jpg", mime: "image/jpeg", width: 2000, height: 1500, descriptionurl: "https://commons/File:x", extmetadata: { LicenseShortName: { value: "Public domain" } } }] };
  const fetch = async (url) => {
    asked.push(String(url));
    const body = /list=search/.test(url) ? { query: { search: [{ title: "Category:Hyatt Regency walkway collapse" }] } } : /categorymembers/.test(url) ? { query: { pages: [file] } } : { query: { pages: [] } };
    return { ok: true, status: 200, json: async () => body, headers: new Headers() };
  };
  const on = await wikimediaProvider({ fetch, eventCategories: true }).search("Hyatt Regency walkway collapse 1981", "image");
  assert.equal(on.length, 1);
  assert.equal(on[0].source, "wikimedia");
  assert.ok(asked.some((u) => /categorymembers/.test(u) && /Category%3AHyatt\+Regency\+walkway\+collapse/.test(u)));
  asked.length = 0;
  await wikimediaProvider({ fetch }).search("Hyatt Regency walkway collapse 1981", "image");
  assert.ok(!asked.some((u) => /categorymembers|list=search/.test(u)));
});

test("a one-word subject never makes stock a pretender (the old mill)", () => {
  const q = eventProfile({ topic: "The old mill" });
  assert.equal(evidenceOf({ source: "pexels", title: "mill" }, q).tier, 1);
});

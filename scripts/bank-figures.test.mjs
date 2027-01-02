import test from "node:test";
import assert from "node:assert/strict";
import { BANK_TOPICS, bankFillList } from "../engine/src/topic-banks.mjs";
import { seatNamedDrawings } from "../engine/src/bank-lines.mjs";
import { capCrowds, figureAssets } from "./build-bank.mjs";

const rows = BANK_TOPICS.flatMap((t) => (t.figures ?? []).map((f) => ({ t, f })));

test("every report drawing names a federal PDF, a page, a region inside it and a caption", () => {
  assert.ok(rows.length > 0);
  for (const { f: [id, url, page, [x, y, w, h], title, caption] } of rows) {
    assert.match(url, /^https:\/\/(www\.)?(csb|bsee)\.gov\/.+\.pdf$/, id);
    assert.ok(page > 0 && x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= 1 && y + h <= 1, id);
    assert.ok(title && /^(CSB|Joint investigation) /.test(caption), id);
  }
  assert.equal(new Set(rows.map((r) => r.f[0])).size, rows.length);
});

test("a topic without figures asks for nothing", async () => {
  assert.deepEqual(await figureAssets({ id: "x" }, "/nonexistent", { errors: [] }), []);
});

test("a drawing stands only under the words of its part, never by likeness", () => {
  const [e] = bankFillList([{ id: "x", file: "x.jpg", title: "The blind shear ram", sourceUrl: "https://csb.gov/a.pdf#page=43&figure=dwh-csb-shear", licence: "US-GOV-PD", kind: "report-figure" }], "deepwater-horizon");
  assert.ok(e.says.includes("shear ram"));
  const video = [
    { id: "a", type: "clip", start: 40, end: 44, url: "raft.jpg" },
    { id: "b", type: "clip", start: 50, end: 54, url: "beach.jpg" },
  ];
  const captions = [{ start: 40, end: 44, text: "got a knife and cut the raft free" }, { start: 50, end: 54, text: "the blind shear ram, a pair of blades" }];
  assert.deepEqual(seatNamedDrawings(video, [e], { captions }).map((x) => x.id), ["b"]);
  assert.equal(video[0].url, "raft.jpg");
  assert.equal(video[1].url, e.url);
});

test("a witness's photograph stands only under their name", () => {
  const [e] = bankFillList([{ id: "x", file: "x.jpg", title: "Mike Williams testifies", sourceUrl: "https://www.dvidshub.net/image/1097368", licence: "PUBLIC-DOMAIN", kind: "photo" }], "deepwater-horizon");
  assert.deepEqual(e.says, ["mike williams"]);
  const video = [{ id: "b", type: "clip", start: 50, end: 54, url: "beach.jpg" }];
  seatNamedDrawings(video, [e], { captions: [{ start: 50, end: 54, text: "Mike Williams crawled out" }] });
  assert.equal(video[0].shotType, "archival-photo");
});

test("one kind of picture keeps only its share, hand-picked ones stay", () => {
  const list = [{ id: "p", title: "boom" }, { id: "a", title: "Boom washing" }, { id: "b", title: "boom repair" }, { id: "c", title: "The rig" }];
  assert.equal(capCrowds(list, [["boom", 1]], new Set(["p"])), 1);
  assert.deepEqual(list.map((x) => x.id), ["p", "a", "c"]);
});

test("a photograph its source serves on its side is stood upright by a note on its address", async () => {
  const { turnFilter } = await import("./build-bank.mjs");
  const { BANK_TOPICS } = await import("../engine/src/topic-banks.mjs");
  assert.equal(turnFilter("https://x/a.jpg#turn=270"), "transpose=2");
  assert.equal(turnFilter("https://x/a.jpg#turn=90"), "transpose=1");
  assert.equal(turnFilter("https://x/a.jpg"), "");
  const turned = JSON.stringify(BANK_TOPICS).match(/photos\/1312\/\d+\/2000w_q95\.jpg#turn=270/g) ?? [];
  assert.deepEqual([...new Set(turned.map((u) => u.split("/")[2]))].sort(), ["1098142", "1098145", "1098147"]);
});

test("a grown bank fetches again a picture it holds from before its note to turn", async () => {
  const { standUp } = await import("./build-bank.mjs");
  const picks = [{ id: "a", fileUrl: "https://x/a.jpg#turn=270" }, { id: "b", fileUrl: "https://x/b.jpg" }];
  assert.deepEqual(standUp([{ id: "a" }, { id: "b" }], picks).map((x) => x.id), ["b"]);
  assert.deepEqual(standUp([{ id: "a", turned: true }], picks).map((x) => x.id), ["a"]);
});

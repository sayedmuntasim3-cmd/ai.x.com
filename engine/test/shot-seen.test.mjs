import test from "node:test";
import assert from "node:assert/strict";
import { captionPicks, stampShots, seenSync, cleanCaption } from "../src/shot-seen.mjs";

const W = (text, start) => ({ text, start, end: start + 0.4 });
const words = [W("The", 0), W("walkway", 0.5), W("fell", 1), W("onto", 1.5), W("the", 2), W("crowd", 2.2)];
const rows = [{ scene: "SC0001", shot: 1, pick: { id: "p1", previewUrl: "u1", title: "Image 4412" } }, { scene: "SC0001", shot: 2, pick: { id: "p1", previewUrl: "u1" } }];
const shots = () => [{ id: "SC0001-1", start: 0, end: 2, brief: "R3 location" }, { id: "SC0001-2", start: 2, end: 4, brief: "R3 location" }];

test("caption once per picture id, cached", async () => {
  let calls = 0;
  const cache = {};
  const look = async () => { calls += 1; return "A steel walkway hanging in a hotel atrium"; };
  const st = await captionPicks({ rows: structuredClone(rows), look, cache });
  assert.equal(calls, 1); // the same picture twice: one call
  assert.equal(st.captioned + st.cached, 2);
  assert.equal(cache.p1, "A steel walkway hanging in a hotel atrium");
});

test("no eyes, no caption; refusals are not captions", async () => {
  const st = await captionPicks({ rows: structuredClone(rows), look: null });
  assert.equal(st.captioned, 0);
  assert.equal(cleanCaption("Sorry, I cannot see images"), "");
});

test("sync matches on what the picture shows, not the brief", async () => {
  const brief = await seenSync({ shots: shots(), rows: [], words, look: null });
  assert.equal(brief.basis, "tags+brief");
  const r = await seenSync({ shots: shots(), rows: structuredClone(rows), words, look: async () => "a steel walkway in a hotel atrium" });
  assert.equal(r.basis, "seen+tags+brief");
  assert.ok(r.accuracy > brief.accuracy);
  assert.equal(stampShots(shots(), [{ scene: "SC0001", shot: 1, seen: "x", pick: { tags: "a, b" } }]), 1);
});

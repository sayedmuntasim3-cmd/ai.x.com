import test from "node:test";
import assert from "node:assert/strict";
import { TOPIC_CLIPS } from "../src/topic-clips.mjs";
import { BANK_TOPICS, clipRows, isHandClip } from "../src/topic-banks.mjs";

test("every hand-picked moment belongs to a topic, has its own id, a source page, a licence and a shot's length", () => {
  const ids = new Set();
  for (const [topic, rows] of Object.entries(TOPIC_CLIPS)) {
    assert.ok(BANK_TOPICS.some((t) => t.id === topic), topic);
    for (const [id, file, page, year, at, seconds, title, caption, credit, from] of rows) {
      assert.ok(!ids.has(id), id);
      ids.add(id);
      assert.ok(isHandClip(`topic-bank:${topic}:${id}`), id);
      assert.match(file, /^https:\/\/.+\.mp4$/);
      assert.match(page, /^https:\/\//);
      assert.ok(Number(year) > 1900 && at > 0 && seconds >= 4 && seconds <= 8.5, id);
      assert.ok(title && caption && credit && from.source && ["PUBLIC-DOMAIN", "CC0-1.0"].includes(from.licence), id);
    }
  }
});

test("a seed's own clips stay beside the list's", () => {
  const dwh = BANK_TOPICS.find((t) => t.id === "deepwater-horizon");
  assert.equal(clipRows(dwh).length, 8);
  assert.ok(isHandClip("dwh-clip-hoist"));
});

import test from "node:test";
import assert from "node:assert/strict";
import { BANK_TOPICS } from "../engine/src/topic-banks.mjs";
import { figureAssets } from "./build-bank.mjs";

const rows = BANK_TOPICS.flatMap((t) => (t.figures ?? []).map((f) => ({ t, f })));

test("every report drawing names a federal PDF, a page, a region inside it and a caption", () => {
  assert.ok(rows.length > 0);
  for (const { f: [id, url, page, [x, y, w, h], title, caption] } of rows) {
    assert.match(url, /^https:\/\/(www\.)?csb\.gov\/.+\.pdf$/, id);
    assert.ok(page > 0 && x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= 1 && y + h <= 1, id);
    assert.ok(title && caption.startsWith("CSB "), id);
  }
  assert.equal(new Set(rows.map((r) => r.f[0])).size, rows.length);
});

test("a topic without figures asks for nothing", async () => {
  assert.deepEqual(await figureAssets({ id: "x" }, "/nonexistent", { errors: [] }), []);
});

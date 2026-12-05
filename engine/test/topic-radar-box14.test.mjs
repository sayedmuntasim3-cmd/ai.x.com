import assert from "node:assert/strict";
import test from "node:test";
import { FAMOUS_DISASTERS, anniversariesAhead, radarSuggestions } from "../src/topic-radar.mjs";

test("box 14: the anniversaries in the next 60 days from 5 Dec 2026 (4 topics ranked)", () => {
  const a = anniversariesAhead({ now: Date.UTC(2026, 11, 5) });
  assert.deepEqual(a.map((x) => [x.id, x.inDays, x.years]), [["silver-bridge", 10, 59], ["boston-molasses-flood", 41, 108], ["challenger", 54, 41], ["columbia", 58, 24]]);
  assert.equal(a[0].on, "2026-12-15");
  assert.equal(a[1].on, "2027-01-15", "a date early next year is seen from December");
  assert.equal(a[0].ours, true);
  assert.equal(a[2].ours, false);
  const r = radarSuggestions({ anniversaries: a });
  assert.equal(r.length, 4);
  assert.equal(r[0].title, "Silver Bridge collapse");
  assert.ok(FAMOUS_DISASTERS.every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d.date)));
});

test("box 14: an outlier video carries its own numbers, never a guess", () => {
  const now = Date.UTC(2026, 11, 5);
  const r = radarSuggestions({ now, anniversaries: [], outliers: [{ id: "v", title: "Why the walkway fell", channelId: "c", channelTitle: "Eng", publishedAt: "2026-11-05T00:00:00Z", views: 300000, durationSeconds: 1500, channelAverage: 50000, outlier: 6, perDay: 10000, score: 8.1 }] });
  assert.equal(r[0].kind, "outlier");
  assert.deepEqual(r[0].why, { outlier: 6, views: 300000, channelAverage: 50000, perDay: 10000, minutes: 25, ageDays: 30, channel: "Eng" });
  assert.deepEqual(radarSuggestions({ now }), []);
});

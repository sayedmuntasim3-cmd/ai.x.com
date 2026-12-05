import assert from "node:assert/strict";
import test from "node:test";
import { UPLOAD_SCOPE, ownChannelWeight, publishingRhythm, shortsSchedule, uploadLesson, uploadPlan } from "../src/upload-plan.mjs";

const kit = { title: "The Walkways That Fell: 114 Dead in 8 Seconds", description: "Hook line one.\nHook line two.", tags: ["hyatt regency", "walkway collapse"], chapters: [{ at: 0, title: "The dance" }, { at: 125, title: "The rods" }] };

test("box 14: no connected YouTube, nothing is prepared; connected, the upload is private and never public", () => {
  assert.equal(uploadPlan({ kit, connected: null }).state, "needs-oauth");
  assert.equal(uploadPlan({ kit, connected: { scopes: ["https://www.googleapis.com/auth/yt-analytics.readonly"] } }).request, null);
  const p = uploadPlan({ kit, connected: { scopes: [UPLOAD_SCOPE] } });
  assert.equal(p.state, "ready");
  assert.equal(p.request?.body.status.privacyStatus, "private");
  assert.equal(p.request?.body.status.publishAt, undefined);
  assert.match(p.request?.body.snippet.description ?? "", /2:05 The rods/);
  const now = Date.UTC(2026, 11, 5);
  const s = uploadPlan({ kit, connected: { scopes: [UPLOAD_SCOPE] }, mode: "scheduled", publishAt: "2026-12-10T15:00:00Z", now });
  assert.equal(s.request?.body.status.privacyStatus, "private", "scheduled is private until publishAt");
  assert.equal(s.request?.body.status.publishAt, "2026-12-10T15:00:00.000Z");
  assert.equal(uploadPlan({ kit, connected: { scopes: [UPLOAD_SCOPE] }, mode: "scheduled", publishAt: "2026-12-05T00:05:00Z", now }).state, "needs-oauth");
});

test("box 14: Shorts lead the film by 1-2 days; the rhythm needs 3 uploads; lessons never invent a number", () => {
  const sh = shortsSchedule("2026-12-12T15:00:00Z", 3);
  assert.deepEqual(sh.map((x) => x.publishAt), ["2026-12-10T15:00:00.000Z", "2026-12-11T03:00:00.000Z", "2026-12-11T15:00:00.000Z"]);
  assert.ok(sh.every((x) => x.linksTo === "film"));
  assert.equal(publishingRhythm(["2026-11-01T00:00:00Z", "2026-11-08T00:00:00Z"]).medianGapDays, null);
  assert.equal(publishingRhythm(["2026-11-01T00:00:00Z", "2026-11-08T00:00:00Z", "2026-11-15T00:00:00Z"]).medianGapDays, 7);
  assert.equal(ownChannelWeight(2), 1);
  assert.equal(ownChannelWeight(3), 2);
  const l = uploadLesson({ at: "48h", titleFormula: "number-or-money", thumbnail: "TH-B", ctr: 5.1, avgViewSeconds: 300, filmSeconds: 600, retentionAt30: 71, leftAtScenes: ["SC0012", "SC0020"] });
  assert.deepEqual(l.lessons.map((x) => x.code), ["title", "hold", "hook", "left"]);
  assert.match(l.lessons[1].text, /300 s of 600 s on average \(50%\)/);
  assert.deepEqual(uploadLesson({ at: "7d" }).lessons, []);
});

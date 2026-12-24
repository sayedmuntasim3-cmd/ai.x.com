import assert from "node:assert/strict";
import { test } from "node:test";
import { chaptersText, packFromKit, packLinks, packMissing, stillArriving } from "./upload-pack.mjs";

const EXTRAS = {
  "thumb-A.jpg": "/api/voice/x/extra/thumb-A.jpg?ticket=t",
  "thumb-B.jpg": "/api/voice/x/extra/thumb-B.jpg?ticket=t",
  "thumb-C.jpg": "/api/voice/x/extra/thumb-C.jpg?ticket=t",
  "short-1.mp4": "/api/voice/x/extra/short-1.mp4?ticket=t",
  "film.srt": "/api/voice/x/extra/film.srt?ticket=t",
  "upload-kit.json": "/api/voice/x/extra/upload-kit.json?ticket=t",
  "upload-kit.md": "/api/voice/x/extra/upload-kit.md?ticket=t",
};

test("the page offers each thumbnail (inline to see, plain to download), the Shorts, the .srt and the kit", () => {
  const l = packLinks(EXTRAS);
  assert.deepEqual(l.thumbs.map((t) => t.id), ["TH-A", "TH-B", "TH-C"]);
  assert.match(l.thumbs[0].preview, /ticket=t&inline=1$/);
  assert.doesNotMatch(l.thumbs[0].url, /inline/);
  assert.deepEqual(l.shorts.map((s) => s.n), [1]);
  assert.equal(l.srt, EXTRAS["film.srt"]);
  assert.equal(l.kit, EXTRAS["upload-kit.json"]);
  assert.deepEqual(l.files.map((f) => f.name), ["upload-kit.md", "upload-kit.json"]);
  assert.deepEqual(packLinks(null).thumbs, []);
});

test("the kit is shown as written: ranked titles, description, chapters to paste, tags, pinned comment, advice", () => {
  const p = packFromKit({ title: "T", titles: ["T", "U"], description: "d", chapters: [{ stamp: "0:00", title: "Start" }, { stamp: "1:10", title: "Fall" }, { stamp: "", title: "x" }], tags: ["a", "b"], hashtags: ["#c"], pinnedComment: "q?", advice: ["Set altered content to Yes"], safety: [{ detail: "A named person at 2:00" }, "plain"] });
  assert.deepEqual(p.titles, ["T", "U"]);
  assert.equal(chaptersText(p.chapters), "0:00 Start\n1:10 Fall");
  assert.deepEqual(p.advice, ["Set altered content to Yes", "A named person at 2:00", "plain"]);
  assert.deepEqual(packFromKit(null).titles, []);
});

test("what is missing is said in the reader's language; an unmeasured film says nothing", () => {
  const delivery = { ok: false, line: "missing: the Shorts", lineBn: "বাদ পড়েছে: শর্টস", items: [{ code: "shorts", status: "missing", en: "No Short was made.", bn: "কোনো শর্ট তৈরি হয়নি।" }, { code: "film", status: "ok", en: "x", bn: "y" }] };
  assert.equal(packMissing(delivery, "bn").items[0].text, "কোনো শর্ট তৈরি হয়নি।");
  assert.equal(packMissing(delivery, "en").line, "missing: the Shorts");
  assert.equal(packMissing(delivery, "bn").items.length, 1);
  assert.equal(packMissing(undefined, "en").known, false);
});

test("a finished film is followed until its delivery checklist is there, never for ever", () => {
  const now = Date.parse("2026-12-24T07:00:00Z");
  const film = (more) => ({ status: "draft", progress: [{ at: "2026-12-24T06:16:00Z" }], ...more });
  assert.equal(stillArriving(film({}), now), true, "a draft without its checklist");
  assert.equal(stillArriving(film({ status: "done" }), now), true);
  assert.equal(stillArriving(film({ delivery: { ok: true } }), now), false, "everything has come");
  assert.equal(stillArriving(film({ status: "failed" }), now), false);
  assert.equal(stillArriving(film({ progress: [{ at: "2026-12-10T06:16:00Z" }] }), now), false, "an old film gets nothing more");
  assert.equal(stillArriving(film({ progress: [] }), now), false);
});

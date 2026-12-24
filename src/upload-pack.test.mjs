import assert from "node:assert/strict";
import { test } from "node:test";
import { chaptersText, packFromKit, packLinks, packMissing } from "./upload-pack.mjs";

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

test("narration slots show quality and actual signed files, not stale links or a fabricated pass", async () => {
  const {packShortRows}=await import("./upload-pack.mjs");
  const l=packLinks({...EXTRAS,"short-2.mp4":"/old?ticket=t"});
  const d={shortDetails:[{id:"short-1",state:"delivered",quality:{score:6.5}},{id:"short-2",state:"upload-refused",quality:{score:10}}]};
  const rows=packShortRows(l,d,"en");
  assert.equal(rows.length,3); assert.equal(rows[0].url,EXTRAS["short-1.mp4"]);assert.equal(rows[0].ready,false);
  assert.match(rows[0].reason,/below/);assert.equal(rows[1].url,null);
  assert.equal(rows[2].state,"not-made");
  assert.equal(packShortRows(l,d,"bn")[0].statusText,"তৈরি নয়");
  assert.equal(packShortRows(l,{},"en"),null);
});


test("premium motion and audience checks are not hidden as merely an unknown score",async()=>{
  const {packShortRows}=await import("./upload-pack.mjs");
  const delivery={shortDetails:[{id:"short-1",state:"delivered",quality:{score:null,ready:false,failedChecks:["premium-motion-floor","general-audience-review","premium-portrait","standalone-voice-hook","audio-stream-coverage","container-span"]}}]};
  const row=packShortRows(packLinks(EXTRAS),delivery,"en")[0];
  assert.equal(row.ready,false);assert.equal(row.reason,"Required quality checks failed");
  for(const label of ["Opening and hook","Story and ending","Pictures and framing","Motion and flash review","Sound","Length"])assert.ok(row.issues.includes(label),label);
  assert.match(packShortRows(packLinks(EXTRAS),delivery,"bn")[0].reason,/মান যাচাই পাস করেনি/);
});

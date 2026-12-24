import assert from "node:assert/strict";
import { test } from "node:test";
import { captionWordEvidence, readShortCaptionEvents, scoreShort, shortStreamCoverage, SHORTS_DIMENSIONS } from "../src/shorts-score.mjs";

const raw = { estimated: false, words: [
  { text: "At", start: 4, end: 4.3 },
  { text: "noon,", start: 4.4, end: 4.8 },
  { text: "noon,", start: 4.9, end: 5.3 },
] };
const span = { start: 4, end: 5.3 };
const event = (start, end, word, before = "", after = "") =>
  `Dialogue: 0,${start},${end},Cap,,0,0,0,,${before}{\\c&H0000D7FF&}${word}{\\c&H00FFFFFF&}${after}`;
const ass = [
  event("0:00:00.00", "0:00:00.40", "At", "", " noon, noon,"),
  event("0:00:00.40", "0:00:00.90", "noon,", "At ", " noon,"),
  event("0:00:00.90", "0:00:01.30", "noon,", "At noon, "),
].join("\n");

test("reads Cap events including literal punctuation, rejecting malformed or non-Cap cues", () => {
  const r = readShortCaptionEvents(ass + "\nDialogue: broken");
  assert.equal(r.events.length, 3);
  assert.equal(r.events[0].text, "At noon, noon,");
  assert.equal(r.events[1].word, "noon,");
  assert.equal(r.malformed, 1);
});

test("exact source-ASR events: repeated occurrences are matched one-for-one", () => {
  const e = captionWordEvidence(raw, ass, span);
  assert.equal(e.expected, 3);
  assert.equal(e.matched, 3);
  assert.equal(e.missing, 0);
  assert.equal(e.extra, 0);
  assert.equal(e.share, 1);
  assert.deepEqual(e, captionWordEvidence(raw, ass, span));
});

test("omission, wrong token, premature end and duplicate events cannot pass", () => {
  const omitted = captionWordEvidence(raw, ass.split("\n").slice(0, 2).join("\n"), span);
  assert.equal(omitted.missing, 1);
  // A real changed highlighted token is required; replace exact highlight.
  const altered = captionWordEvidence(raw, ass.replace("noon,{\\c&H00FFFFFF&}", "night,{\\c&H00FFFFFF&}"), span);
  assert.ok(altered.missing > 0);
  assert.ok(altered.extra > 0);
  const phrase = captionWordEvidence(raw, ass.replace(" noon, noon,", " extra noon, noon,"), span);
  assert.equal(phrase.missing, 1);
  const early = captionWordEvidence(raw, ass.replace("0:00:01.30", "0:00:01.00"), span);
  assert.equal(early.missing, 1);
  const dup = captionWordEvidence(raw, ass + "\n" + ass.split("\n").at(-1), span);
  assert.equal(dup.extra, 1);
  for (const c of [omitted, altered, phrase, early, dup]) {
    assert.ok(scoreShort({ captionWords: c }).failedChecks.includes("reference-word-events"));
  }
});

test("missing, estimated or empty reference is unknown, never 100 percent", () => {
  assert.equal(captionWordEvidence(null, ass, span), null);
  assert.equal(captionWordEvidence({ ...raw, estimated: true }, ass, span), null);
  assert.equal(captionWordEvidence({ estimated: false, words: [] }, ass, span), null);
  assert.equal(captionWordEvidence(raw, null, span), null);
  assert.equal(captionWordEvidence(raw, ass, { start: 8, end: 4 }), null);
});

test("all required dimensions appear, no fabricated overall score or release", () => {
  const e = {
    probe: { seconds: 52, width: 1080, height: 1920 },
    master: { integratedLufs: -14, truePeakDbtp: -1.5, black: [], freezes: [], empty: [] },
    captionWords: captionWordEvidence(raw, ass, span), loopProxy: true, reframe: "crop", hook: "At noon the dam failed",
  };
  const r = scoreShort(e);
  assert.deepEqual(r.dimensions.map(d => d.id), SHORTS_DIMENSIONS);
  assert.equal(r.dimensions.find(d => d.id === "length").score, 10);
  assert.equal(r.dimensions.find(d => d.id === "sound").score, null);
  assert.equal(r.dimensions.find(d => d.id === "captions").score, null);
  assert.equal(r.dimensions.find(d => d.id === "ending").status, "unknown");
  assert.equal(r.score, null);
  assert.equal(r.ready, false);
  assert.deepEqual(r, scoreShort(e));
  assert.deepEqual(r.failedChecks, []);
});

test("failed facts survive good numbers; absent or invalid measurements remain unknown", () => {
  const r = scoreShort({ probe: { seconds: 39, width: 1920, height: 1080 },
    master: { integratedLufs: -18, truePeakDbtp: 0, black: [{ start: 1 }], freezes: [{ start: 2 }] },
    hook: "Too many words for the hook for this short" });
  for (const id of ["duration", "portrait-format", "integrated-lufs", "true-peak", "black-intervals", "freeze-intervals", "hook-words"]) {
    assert.ok(r.failedChecks.includes(id), id);
  }
  const unknown = scoreShort({ probe: { seconds: NaN, width: 0, height: 1920 }, master: { integratedLufs: NaN } });
  assert.equal(unknown.measuredDimensions, 0);
  assert.equal(unknown.ready, false);
  assert.ok(unknown.unknownChecks.includes("duration") && unknown.unknownChecks.includes("integrated-lufs"));
});

test("zero-duration source ASR token does not consume the next highlight or imply absent pixels", () => {
  const words = {estimated:false,words:[
    {text:"Many",start:4,end:4},{text:"homes",start:4,end:4.5},
  ]};
  const line = event("0:00:00.00","0:00:00.50","homes","Many ");
  const r = captionWordEvidence(words, line, {start:3.9,end:4.5});
  // Render the relative event at the source token time.
  const e = captionWordEvidence(words, line.replace("0:00:00.00","0:00:00.10").replace("0:00:00.50","0:00:00.60"), {start:3.9,end:4.5});
  assert.equal(e.expected,2);
  assert.equal(e.matched,1);
  assert.equal(e.unresolved,1);
  assert.equal(e.missing,0);
  assert.equal(e.extra,0);
  assert.ok(scoreShort({captionWords:e}).unknownChecks.includes("reference-word-events"));
  assert.equal(r.matched,0);
});

test("57-second container with only 92 video frames fails stream coverage",()=>{
  const bad={seconds:57.05,width:1080,height:1920,videoSeconds:3.066667,videoFrames:92,videoFps:30,hasAudio:true,audioSeconds:57.05};
  const c=shortStreamCoverage(bad,57.05);
  assert.equal(c.containerOk,true);
  assert.equal(c.audioOk,true);
  assert.equal(c.videoOk,false);
  assert.ok(scoreShort({probe:bad,expectedSeconds:57.05}).failedChecks.includes("video-stream-coverage"));
  assert.ok(scoreShort({probe:{seconds:57.05},expectedSeconds:57.05}).unknownChecks.includes("video-stream-coverage"));
  const full={...bad,videoSeconds:57.066667,videoFrames:1712};
  assert.equal(shortStreamCoverage(full,57.05).videoOk,true);
  assert.equal(shortStreamCoverage({...full,audioSeconds:3},57.05).audioOk,false);
});

test("zero-duration token at phrase end does not steal the next phrase's first highlight",()=>{
  const words={estimated:false,words:[
    {text:"less",start:0,end:.4},{text:"than",start:.4,end:.8},
    {text:"10",start:.8,end:1.2},{text:"percent.",start:1.2,end:1.2},
    {text:"By",start:1.2,end:1.6},{text:"1920.",start:1.6,end:2},
  ]};
  const cues=[
    event("0:00:00.00","0:00:00.40","less",""," than 10 percent."),
    event("0:00:00.40","0:00:00.80","than","less "," 10 percent."),
    event("0:00:00.80","0:00:01.20","10","less than "," percent."),
    event("0:00:01.20","0:00:01.60","By",""," 1920."),
    event("0:00:01.60","0:00:02.00","1920.","By "),
  ].join("\n");
  const r=captionWordEvidence(words,cues,{start:0,end:2});
  assert.deepEqual([r.expected,r.matched,r.unresolved,r.missing,r.extra],[6,5,1,0,0]);
  const skipped=captionWordEvidence(words,cues.replaceAll(" percent.",""),{start:0,end:2});
  assert.equal(skipped.unresolved,0);
  assert.ok(skipped.missing>0);
  assert.ok(skipped.findings.some(f=>f.reason.includes("no verified phrase")));
});

test("owner-rejected blurred/matte and mostly-still montage fail premium checks, full-screen alone cannot pass",()=>{
 assert.ok(scoreShort({reframe:"blurred"}).failedChecks.includes("premium-portrait"));
 const matte=scoreShort({editorial:{presentation:"diagnostic-matte",sourceMotionShare:0}});
 assert.ok(matte.failedChecks.includes("premium-portrait"));
 assert.ok(matte.failedChecks.includes("premium-motion-floor"));
 const plan=scoreShort({editorial:{presentation:"full-screen",sourceMotionShare:.85}});
 assert.ok(plan.unknownChecks.includes("premium-portrait"));
 assert.ok(plan.unknownChecks.includes("premium-motion-floor"));
 assert.equal(plan.score,null);assert.equal(plan.ready,false);
});

test("actual long low-motion spans and repeated brightness jumps are premium failures; absence is not a visual pass",()=>{
 const p={centerMotion:{complete:true,spans:[{start:4,end:8}],openingChangedFrames:0},flash:{complete:true,repeatReviewWindows:[{start:1,end:1.4}]}};
 const bad=scoreShort({pixel:p});
 assert.ok(bad.failedChecks.includes("source-holds"));assert.ok(bad.failedChecks.includes("opening-motion-proxy"));assert.ok(bad.failedChecks.includes("flash"));
 const clean=scoreShort({pixel:{centerMotion:{complete:true,spans:[],openingChangedFrames:15},flash:{complete:true,repeatReviewWindows:[]}}});
 assert.ok(clean.unknownChecks.includes("source-holds"));assert.ok(clean.unknownChecks.includes("flash"));assert.equal(clean.ready,false);
});

test("negative general-audience review and slow actual hook are explicit failures, never a fake viral score",()=>{
 const bad=scoreShort({audience:{status:"needs-work"},standalone:{hookEnd:3.5}});
 assert.ok(bad.failedChecks.includes("general-audience-review"));assert.ok(bad.failedChecks.includes("standalone-voice-hook"));
 const ok=scoreShort({audience:{status:"declared-review"},standalone:{hookEnd:2}});
 assert.ok(ok.unknownChecks.includes("general-audience-review"));assert.equal(ok.ready,false);assert.equal(ok.score,null);
});

test("unsafe measured caption raster blocks without treating safe layout as delivery proof",()=>{
 const rejection=scoreShort({captionRaster:{complete:true,unsafe:1}});assert.ok(rejection.failedChecks.includes("phone-safe-pixels"));
 const safe=scoreShort({captionRaster:{complete:true,unsafe:0}});assert.ok(safe.unknownChecks.includes("phone-safe-pixels"));assert.equal(safe.ready,false);
 const missing=scoreShort({captionRaster:{complete:false,unsafe:1}});assert.ok(missing.unknownChecks.includes("phone-safe-pixels"));
});

test("restricted or pending visual rights block, while declared rights never certify publication",()=>{
 const r=scoreShort({editorial:{presentation:"full-screen",rights:{total:4,blocked:1,unreviewed:3,declaredCommercial:0}}});assert.ok(r.failedChecks.includes("source-rights-review"));assert.equal(r.ready,false);
 const q=scoreShort({editorial:{presentation:"full-screen",rights:{total:4,blocked:0,unreviewed:0,declaredCommercial:4}}});assert.ok(q.unknownChecks.includes("source-rights-review"));assert.equal(q.ready,false);
});

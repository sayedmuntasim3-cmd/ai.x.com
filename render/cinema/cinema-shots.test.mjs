import test from "node:test";
import assert from "node:assert/strict";
import { cinemaFilter, cinemaMoments, cinemaOf, cinemaPlaces, cinemaSounds, placeForTopic } from "./cinema-shots.mjs";
import { keepClips } from "./keep.mjs";
import { applyVisualPlan } from "../visual-plan.mjs";

const spoken = (/** @type {string} */ s, from = 0) => [{ start: from, end: from + 99, text: s, words: s.split(" ").map((text, i) => ({ text, start: from + i * 0.4, end: from + i * 0.4 + 0.35 })) }];
const place = { id: "x-dam", shots: [{ id: "fall", sound: "AUTO-AMB-FLOOD", say: ["crest of the dam sagged", "the dam was gone"] }, { id: "lake", say: ["reservoir was full"] }] };
const manifest = { clips: { fall: { ok: true, file: "fall.mp4", seconds: 10 }, lake: { ok: false, file: "lake.mp4", seconds: 6 } } };
const url = (/** @type {string} */ f) => `https://a/${f}`;

test("a shot takes the line that names it, once, at the word", () => {
  const m = cinemaMoments(place, manifest, spoken("By noon the dam was gone. Before that the crest of the dam sagged and the crest of the dam sagged again."), { url });
  assert.equal(m.length, 1);
  assert.equal(m[0].quote, "crest of the dam sagged");
  assert.ok(Math.abs(m[0].at - 9 * 0.4) < 0.01, String(m[0].at));
  assert.equal(m[0].graphic.data.cinema.url, "https://a/fall.mp4");
});

test("a clip that failed its check, or a line nobody says, shows nothing", () => {
  assert.equal(cinemaMoments(place, manifest, spoken("The reservoir was full."), { url }).length, 0);
  assert.equal(cinemaMoments(place, { clips: {} }, spoken("the dam was gone"), { url }).length, 0);
});

test("only the film's own topic opens a place", () => {
  const all = cinemaPlaces();
  assert.equal(placeForTopic("The Teton Dam Failure", all)?.id, "teton-dam");
  assert.equal(placeForTopic("Grand Teton national park", all), null);
  assert.equal(placeForTopic("Johnstown Flood", all), null);
  assert.equal(placeForTopic("", all), null);
});

test("it goes through the planned drawings' own door and stays a cinema shot", () => {
  const video = [{ id: "A", scene: "S", type: "clip", url: "p", start: 0, end: 90, frames: 2700 }, { id: "B", scene: "S", type: "clip", url: "q", start: 90, end: 400, frames: 9300 }];
  const captions = spoken("then the crest of the dam sagged and dropped into the water below it.", 100);
  const r = applyVisualPlan(video, { moments: cinemaMoments(place, manifest, captions, { url }) }, { captions, fps: 30 });
  assert.equal(r.placed.length, 1, JSON.stringify(r.left));
  const v = r.video.find((x) => cinemaOf(x));
  assert.equal(cinemaOf(v).shot, "fall");
  assert.deepEqual(cinemaSounds(r.video).map((s) => [s.token, s.kind, s.start === v.start && s.end === v.end]), [["AUTO-AMB-FLOOD", "bed", true]]);
  assert.equal(r.video.reduce((n, x) => n + x.frames, 0), 12000);
});

test("a slot longer than the clip slows it, never loops it", () => {
  assert.match(cinemaFilter({ frames: 180, fps: 30, width: 1920, height: 1080 }, 5), /setpts=\(PTS-STARTPTS\)\*1\.20000/);
  assert.match(cinemaFilter({ frames: 90, fps: 30, width: 1920, height: 1080 }, 10), /\*1\.00000/);
});

test("the clips go into the bank, the manifest last, and the shots kept before stay", async () => {
  /** @type {string[]} */ const puts = [];
  let last = "";
  const files = { "manifest.json": JSON.stringify({ place: "x-dam", clips: { fall: { ok: true, file: "fall-1.mp4" }, bad: { ok: false, file: "bad.mp4" } } }), "fall-1.mp4": "film" };
  const r = await keepClips("x-dam", "d", {
    token: async () => "t", base: "https://b", read: (/** @type {string} */ f) => Buffer.from(/** @type {any} */ (files)[f.split("/").pop() ?? ""]),
    fetch: /** @type {any} */ (async (/** @type {string} */ url, /** @type {any} */ i) => { if (!i) return Response.json({ clips: { lake: { ok: true, file: "lake-9.mp4" } } }); puts.push(url); last = String(i.body); return Response.json({ ok: true }); }),
  });
  assert.deepEqual(puts, ["https://b/api/banks/cinema-x-dam/files/fall-1.mp4", "https://b/api/banks/cinema-x-dam/manifest.json"]);
  assert.deepEqual(r.all, ["lake", "fall"]);
  assert.deepEqual(Object.keys(JSON.parse(last).clips), ["lake", "fall"]);
});

test("shots whose lines come fast follow each other without covering one another", () => {
  const m = cinemaMoments(place, { clips: { fall: manifest.clips.fall, lake: { ok: true, file: "lake.mp4", seconds: 6 } } }, spoken("the crest of the dam sagged and the reservoir was full"), { url });
  assert.deepEqual(m.map((x) => x.graphic.data.cinema.shot), ["fall", "lake"]);
  assert.ok(m[1].at - m[0].at >= 4.5 - 1e-9 && Math.abs(m[0].at + m[0].seconds - m[1].at) < 1e-9, JSON.stringify(m.map((x) => [x.at, x.seconds])));
});

test("Teton reconstruction never crosses the actual 741 pre-failure chronology reset", () => {
  const place = placeForTopic("Teton Dam Failure");
  // Relevant exact 741 ASR word starts; synthetic 0.1s ends unused by the matcher.
  const words = [
    ["Two",0.06],["minutes",0.24],["later,",0.44],["the",1.06],["reservoir",1.22],
    ["broke",1.64],["through.",1.94],["At",2.77],["its",3.19],["peak,",3.39],
    ["more",4.11],["than",4.17],["a",4.39],["million",4.57],["cubic",4.89],
    ["feet",5.31],["of",5.65],["water",5.79],["poured",6.03],["through",6.41],
    ["the",6.73],["gap",6.87],["every",7.11],["second.",7.47],
    ["For",8.97],["about",9.15],["a",9.37],["month",9.55],["before",9.83],
    ["the",10.21],["Teton",10.39],["Dam",10.71],["failed,",10.93],
    ["the",11.97],["water",12.05],["in",12.33],["monitoring",12.59],["wells",13.11],
    ["the",847.07],["crest",847.17],["of",847.39],["the",847.59],["dam",847.73],["sagged",848.01]
  ].map(([text,start]) => ({text:String(text),start:Number(start),end:Number(start)+0.1}));
  const m = cinemaMoments(place, { clips: {
    collapse:{ok:true,file:"collapse.mp4",seconds:10},
    low:{ok:true,file:"low.mp4",seconds:7},
    start:{ok:true,file:"start.mp4",seconds:5}
  } }, [{start:0,end:850,words}], {url});
  assert.ok(m.every(x => x.at>=8.97),JSON.stringify(m));
  assert.deepEqual(m.map(x=>x.graphic.data.cinema.shot),["start"]);
});

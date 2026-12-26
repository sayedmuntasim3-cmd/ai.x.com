import test from "node:test";
import assert from "node:assert/strict";
import { ROOM_LABEL, TODAY_LABEL, cinemaAll, cinemaFilter, cinemaFor, cinemaLabel, cinemaMoments, cinemaOf, cinemaPlaces, cinemaSounds, filmMoments, filmYear, placeForTopic, placeId, placeName } from "./cinema-shots.mjs";
import { autoPlace, findPlace, onUsgs } from "./new-place.mjs";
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
  const m = cinemaMoments(place, { clips: { fall: manifest.clips.fall, lake: { ok: true, file: "lake.mp4", seconds: 6 } } }, spoken("the crest of the dam sagged and the reservoir was full", 10), { url });
  assert.deepEqual(m.map((x) => x.graphic.data.cinema.shot), ["fall", "lake"]);
  assert.ok(m[1].at - m[0].at >= 4.5 - 1e-9 && Math.abs(m[0].at + m[0].seconds - m[1].at) < 1e-9, JSON.stringify(m.map((x) => [x.at, x.seconds])));
});

test("a line said in the first seconds waits for the next time it is said", () => {
  const m = cinemaMoments(place, manifest, spoken("the dam was gone and nobody knew why until much later that day when the dam was gone"), { url });
  assert.equal(m.length, 1);
  assert.ok(m[0].at > 5, String(m[0].at));
});

test("a place filmed from its name alone is found by the film's topic and says it is today", async () => {
  assert.equal(placeName("The St. Francis Dam failure, 1928"), "St. Francis Dam");
  assert.equal(placeId("St. Francis Dam"), "st-francis-dam");
  const spec = autoPlace("Quiet Creek Dam", { lat: 40, lon: -110 });
  const bank = { spec, clips: { arrive: { ok: true, file: "arrive-1.mp4", seconds: 7 } } };
  /** @type {string[]} */ const asked = [];
  const from = (/** @type {any} */ r) => /** @type {any} */ (async (/** @type {string} */ u) => { asked.push(u); return r; });
  const c = await cinemaFor("The Quiet Creek Dam collapse 1931", { bank: "https://b", fetch: from(Response.json(bank)) });
  assert.match(asked[0], /cinema-quiet-creek-dam/);
  const m = cinemaMoments(c?.place, c?.manifest, spoken("one day in the spring he drove up a canyon north of the city to look at it", 10), { url });
  assert.equal(m.length, 1);
  assert.equal(cinemaLabel(m[0].graphic.data.cinema), TODAY_LABEL);
  assert.equal(await cinemaFor("The Quiet Creek Dam collapse 1931", { bank: "https://b", fetch: from(new Response("", { status: 404 })) }), null);
});

test("no shot of the place today stands on a line of the event itself", () => {
  const spec = autoPlace("Quiet Creek Dam", { lat: 40, lon: -110 });
  const all = { clips: Object.fromEntries(spec.shots.map((s) => [s.id, { ok: true, file: "a.mp4", seconds: 6 }])) };
  const said = spoken("then in the dark the dam broke and twelve billion gallons of water roared down the canyon and people died", 20);
  assert.deepEqual(cinemaMoments(spec, all, said, { url }), []);
});

test("only ground the free survey covers is filmed, and a silent Wikipedia is not 'no such place'", async () => {
  assert.ok(onUsgs(34.55, -118.51) && onUsgs(61.2, -149.9) && !onUsgs(46.27, 12.33));
  const spot = (/** @type {number} */ lat, /** @type {number} */ lon) => /** @type {any} */ (async () => Response.json({ query: { pages: [{ title: "Vajont Dam", coordinates: [{ lat, lon }] }] } }));
  assert.match((await findPlace("Vajont Dam", { fetch: spot(46.27, 12.33) })).why, /outside the United States/);
  assert.equal((await findPlace("Vajont Dam", { fetch: spot(40, -110) })).ok, true);
  const busy = await findPlace("Vajont Dam", { fetch: /** @type {any} */ (async () => new Response("", { status: 429 })), waits: [0] });
  // Its own fact pack answers first: no question to anyone.
  const own = await findPlace("St. Francis Dam", { fetch: /** @type {any} */ (async () => { throw new Error("asked"); }) });
  assert.ok(own.ok && Math.abs((own.spec?.lat ?? 0) - 34.547) < 0.01, own.why);
  assert.match(busy.why, /did not answer \(HTTP 429\)/);
});

test("Teton reconstruction never crosses the actual 741 pre-failure chronology reset", async () => {
  const { applyVisualPlan } = await import("../visual-plan.mjs");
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
  assert.ok(m.every(x => x.opens ? x.at===0 && x.graphic.data.cinema.phaseEnd===8.97 : x.at>=8.97),JSON.stringify(m));
  assert.deepEqual(m.map(x=>x.graphic.data.cinema.shot),["collapse","start"]);
  const timeline = Array.from({length:214},(_,i)=>({id:`s${i}`,scene:`s${i}`,type:"clip",url:`u${i}`,still:true,start:i*4,end:(i+1)*4,frames:96}));
  const r = applyVisualPlan(timeline,{moments:m},{captions:[{start:0,end:850,words}],fps:24});
  const early = r.video.filter(v=>cinemaOf(v) && v.start<8.97);
  assert.equal(early.length,1);
  assert.equal(early[0].start,0);
  assert.ok(early[0].end<=8.97,JSON.stringify(early));
});

test("a repeated failure phrase skips a phase-reset crossing and keeps the safe later cue", () => {
  const spec = {...place, phaseStops:[{say:["before the failure"],shots:["fall"]}]};
  const captions = [...spoken("the dam was gone",4),...spoken("before the failure",8),...spoken("the dam was gone",21)];
  const m = cinemaMoments(spec,manifest,captions,{url});
  assert.equal(m.length,1);
  assert.equal(m[0].at,21);
  assert.equal(m[0].graphic.data.cinema.shot,"fall");
});

test("the event itself is the film's first picture, and comes back on its own line", async () => {
  const { applyVisualPlan } = await import("../visual-plan.mjs");
  const { applyColdOpen } = await import("../render-film.mjs");
  const teton = cinemaPlaces().find((p) => p.id === "teton-dam");
  const clips = { clips: Object.fromEntries(teton.shots.map((/** @type {any} */ s) => [s.id, { ok: true, file: `${s.id}.mp4`, seconds: s.seconds }])) };
  const captions = [...spoken("two minutes later the reservoir broke through and more than a million cubic feet of water poured through the gap"), ...spoken("by noon the dam was gone", 400)];
  const video = Array.from({ length: 150 }, (_, i) => ({ id: `S${i}`, scene: `S${i}`, type: "clip", url: `u${i}`, still: true, start: i * 4, end: i * 4 + 4, frames: 120 }));
  const r = applyVisualPlan(video, { moments: cinemaMoments(teton, clips, captions, { url }) }, { captions, fps: 30 });
  const seen = r.video.filter((v) => cinemaOf(v)).map((v) => [cinemaOf(v).shot, v.start]);
  assert.deepEqual(seen[0], ["collapse", 0]);
  assert.equal(seen[1][0], "low");
  assert.ok(seen.some(([s, at]) => s === "collapse" && Number(at) >= 398), JSON.stringify(seen));
  // The cold open that looks for old tape leaves it alone.
  const t = { video: r.video, captions };
  await applyColdOpen(t, { moments: { moments: [{ url: "tape", kind: "video", at: 5, score: 1, width: 1280 }] } }, () => {});
  assert.equal(cinemaOf(t.video[0]).shot, "collapse");
});

// The phrase matcher cannot foresee a later visual-plan overlap shift. A bounded
// moment must not take the pre-failure narration after that shift or frame rounding.
test("final cinema placement rejects an overlap shift past a spoken phase reset", async () => {
  const { applyVisualPlan } = await import("../visual-plan.mjs");
  const clip = (id,start,end,phaseEnd)=>({id,scene:id,type:"card",visualPlan:true,start,end,frames:Math.round((end-start)*24),graphic:{template:"mechanism",data:{cinema:{shot:id,url:id+".mp4",phaseEnd}}}});
  const video = [clip("opening",0,6,8.97),...Array.from({length:4},(_,i)=>({id:`p${i}`,scene:`p${i}`,type:"clip",url:`u${i}`,still:true,start:6+4*i,end:10+4*i,frames:96}))];
  const m={at:4.5,quote:"failure phase",seconds:5,graphic:{template:"mechanism",data:{title:"Failure",cinema:{shot:"low",url:"low.mp4",phaseEnd:10}}}};
  const r=applyVisualPlan(video,{moments:[m]},{fps:24});
  assert.equal(r.placed.length,0);
  assert.equal(r.left[0].why,"past the spoken phase reset");
  assert.equal(r.video[1].start,6);
  const safe=applyVisualPlan(video,{moments:[{...m,graphic:{...m.graphic,data:{...m.graphic.data,cinema:{...m.graphic.data.cinema,phaseEnd:14}}}}]},{fps:24});
  assert.equal(safe.placed[0].at,6);
  assert.equal(safe.video[1].end,11);
});

test("every shot of every place can be filmed: its look exists, its path has a clock, its words are a pattern", () => {
  for (const p of cinemaPlaces()) for (const s of p.shots) {
    if (p.rooms) assert.ok(s.room && s.focus?.length, `${s.id}: a room and what is sharp in it`);
    else assert.ok(p.looks[s.look], `${p.id} ${s.id}: look ${s.look}`);
    assert.ok(s.seconds >= 4.5 && s.seconds <= 10, `${s.id}: ${s.seconds} s`);
    if (Array.isArray(s.camera)) { assert.equal(s.camera[0][0], 0, s.id); assert.equal(s.camera.at(-1)[0], s.seconds, s.id); assert.ok(s.camera.every((/** @type {any[]} */ k) => k.length === 8), s.id); }
    assert.ok(s.say.length > 0 && s.say.every((/** @type {string} */ w) => new RegExp(w)), s.id);
    if (s.seeps || s.dry) assert.ok("simAt" in s, `${s.id}: only the ground round the breach can change, so it needs simAt`);
  }
});

test("every post-failure Teton state including the new gap respects the rewind; new intact states remain usable", () => {
  const teton = placeForTopic("Teton Dam Failure");
  const guarded = new Set(teton.phaseStops.flatMap(r=>r.shots));
  assert.deepEqual(teton.shots.filter(s=>s.simAt>0 && !guarded.has(s.id)).map(s=>s.id),[]);
  for (const id of ["night","muddy","spot","hole"]) assert.equal(guarded.has(id),false);
  const selected={clips:{gap:{ok:true,file:"gap.mp4",seconds:7},night:{ok:true,file:"night.mp4",seconds:7}}};
  const captions=[...spoken("the dam was never rebuilt",4),...spoken("for about a month before the Teton Dam failed",8),...spoken("no one kept watch through the night",25),...spoken("the dam was never rebuilt",60)];
  const m=cinemaMoments(teton,selected,captions,{url});
  assert.deepEqual(m.map(x=>[x.graphic.data.cinema.shot,x.at]),[["night",25],["gap",60.4]]);
});

test("the year a film is about is heard in digits and in words", () => {
  assert.equal(filmYear("In April of nineteen seventy-seven and nineteen seventy-six, not two thousand"), 1977);
  assert.equal(filmYear("the summer of eighteen eighty-one, then eighteen eighty-nine, then eighteen ninety"), 1889);
  assert.equal(filmYear("After 1927 came 1963 and 1973"), 1963);
  assert.equal(filmYear("nineteen people and twenty two dogs"), null);
});

test("a room takes a line nobody has a picture of, in its own time, away from the place's own shots", () => {
  const rooms = cinemaPlaces().find((p) => p.rooms);
  const ready = { place: rooms, base: "https://r/", manifest: { clips: Object.fromEntries(rooms.shots.map((/** @type {any} */ s) => [s.id, { ok: true, file: `${s.id}.mp4`, seconds: s.seconds }])) } };
  const said = (/** @type {string} */ year) => spoken(`it was ${year} and for a long while the river ran quietly past the farms and the towns before Congress passed a new act so the Bureau could fix its older dams`, 100);
  const shots = (/** @type {any} */ c, /** @type {any[]} */ cap) => filmMoments(c, cap).map((m) => m.graphic.data.cinema.shot);
  assert.deepEqual(shots({ rooms: ready, topic: "Teton Dam" }, said("nineteen seventy-eight")), ["law"]);
  assert.deepEqual(shots({ rooms: ready, topic: "Johnstown Flood" }, said("eighteen eighty-nine")), []);
  assert.deepEqual(shots({ rooms: ready, topic: "x" }, said("one day")), [], "no year said: no room is safe");
  // A place's own shot on the same breath keeps it.
  const near = { id: "x-dam", shots: [{ id: "fall", say: ["farms and the towns"] }] };
  assert.deepEqual(shots({ place: near, manifest, base: "https://a/", rooms: ready, topic: "Teton Dam" }, said("nineteen seventy-eight")), ["fall"]);
  // The valley's drawings belong to dams and rivers, not to an oil well.
  const well = spoken("in 2010 and long before it the well had been designed to hold back the pressure of the deep", 100);
  assert.deepEqual(shots({ rooms: ready, topic: "Deepwater Horizon" }, well), []);
  assert.deepEqual(shots({ rooms: ready, topic: "Teton Dam" }, well), ["drawings"]);
  assert.equal(cinemaLabel(filmMoments({ rooms: ready, topic: "Teton Dam" }, well)[0].graphic.data.cinema), ROOM_LABEL);
});

test("a film with no place of its own still gets the rooms, and a silent server costs nothing", async () => {
  const bank = /** @type {any} */ (async (/** @type {string} */ u) => (u.includes("cinema-rooms/") ? Response.json({ clips: { law: { ok: true, file: "l.mp4", seconds: 6 } } }) : new Response("", { status: 404 })));
  const c = /** @type {any} */ (await cinemaAll("Some Other Collapse", { bank: "https://b", fetch: bank }));
  assert.equal(c.place, undefined); assert.equal(c.rooms.base, "https://b/api/banks/cinema-rooms/files/");
  assert.equal(await cinemaAll("Some Other Collapse", { bank: "https://b", fetch: /** @type {any} */ (async () => { throw new Error("down"); }) }), null);
});

test("a room keeps to the years it could have been: no dial telephone before 1930 or after 1995", () => {
  const rooms = cinemaPlaces().find((p) => p.rooms);
  const ready = { place: rooms, base: "https://r/", manifest: { clips: Object.fromEntries(rooms.shots.map((/** @type {any} */ s) => [s.id, { ok: true, file: `${s.id}.mp4`, seconds: s.seconds }])) } };
  const said = (/** @type {string} */ year) => [{ words: `It was ${year}. That night the phone rang at a house in town.`.split(" ").map((text, i) => ({ text, start: i, end: i + 0.8 })) }];
  const shots = (/** @type {string} */ year) => filmMoments({ rooms: ready, topic: "x" }, said(year)).map((m) => m.graphic.data.cinema.shot);
  assert.deepEqual(shots("nineteen seventy-six"), ["phone"]);
  assert.deepEqual(shots("eighteen eighty-nine"), []);
  assert.deepEqual(shots("two thousand ten"), []);
});

test("a room whose first line is taken by the place's own shot stands on a later line that says the same", () => {
  const rooms = cinemaPlaces().find((p) => p.rooms);
  const ready = { place: rooms, base: "https://r/", manifest: { clips: { witness: { ok: true, file: "w.mp4", seconds: 6 } } } };
  const place = { id: "p", title: "T", shots: [{ id: "fall", say: ["the wall fell"] }] }, manifest = { clips: { fall: { ok: true, file: "f.mp4", seconds: 6 } } };
  const words = `In nineteen seventy-six the wall fell. He testified that it was sound. ${"word ".repeat(40)}A professor testified that it was not.`.split(" ").map((text, i) => ({ text, start: i, end: i + 0.8 }));
  const m = filmMoments({ place, manifest, base: "https://a/", rooms: ready, topic: "x" }, [{ words }]);
  assert.deepEqual(m.map((x) => x.graphic.data.cinema.shot), ["fall", "witness"]);
  assert.ok(m[1].at > 45 && m[1].quote === "testified that" && !("others" in m[1]));
});

test("guarded late Teton cue never borrows earlier stock beside a title, but a safe later slot is usable", () => {
  const teton=placeForTopic("Teton Dam Failure");
  const words=[["For",8.97],["about",9.15],["a",9.37],["month",9.55],["before",9.83],["the",10.21],["Teton",10.39],["Dam",10.71],["failed,",10.93],["the",847.07],["crest",847.17],["of",847.39],["the",847.59],["dam",847.73],["sagged",848.01]].map(([text,start])=>({text:String(text),start:Number(start),end:Number(start)+.1}));
  const m=cinemaMoments(teton,{clips:{start:{ok:true,file:"start.mp4",seconds:5}}},[{start:0,end:866,words}],{url});
  assert.equal(m.length,1);
  assert.equal(m[0].graphic.data.cinema.phaseStart,847.17);
  const shot=(id,start,end,extra={})=>({id,scene:id,type:"clip",url:id,start,end,frames:Math.round(end*30)-Math.round(start*30),...extra});
  const title={type:"card",shotType:"title",chapterTitle:"A title"};
  const tight=[shot("pre",0,846),shot("stock",846,850.5),shot("title",850.5,853,title),shot("next",853,866)];
  const guarded=applyVisualPlan(tight,{moments:m},{fps:30});
  assert.equal(guarded.placed.length,0,"borrowing would show the failure before its quoted cue");
  // Same layout, same reconstruction without chronology guards: main's ordinary
  // room/illustration placement may borrow the preceding stock. Do not ban it.
  const generic=structuredClone(m);
  delete generic[0].graphic.data.cinema.phaseStart;
  const ordinary=applyVisualPlan(tight,{moments:generic},{fps:30});
  assert.equal(ordinary.placed.length,1);
  assert.ok(ordinary.placed[0].at<847.17);
  const late=[shot("pre",0,846),shot("title",846,849,title),shot("next",849,866)];
  const safe=applyVisualPlan(late,{moments:m},{fps:30});
  assert.equal(safe.placed[0].at,849);
  assert.ok(safe.video.find(v=>cinemaOf(v)).start>=847.17);
  assert.equal(safe.video.reduce((n,v)=>n+v.frames,0),866*30);
  assert.ok(safe.video.some(v=>v.id==="title"&&v.start===846&&v.end===849));
});

test("guarded event starts at or after its true word on the output frame clock", ()=>{
  const shot=(id,start,end)=>({id,scene:id,type:"clip",url:id,start,end,frames:Math.round(end*30)-Math.round(start*30)});
  const m={at:10.319,quote:"the breach",seconds:5,graphic:{template:"mechanism",data:{cinema:{shot:"breach",url:"u",phaseStart:10.319,phaseEnd:17}}}};
  // The cue rounds upward into the next shot; it cannot absorb the previous lead.
  const r=applyVisualPlan([shot("pre",0,10.333333333333334),shot("after",10.333333333333334,30)],{moments:[m]},{fps:30});
  assert.equal(r.placed.length,1);
  assert.ok(r.placed[0].at>=10.319);
  assert.equal(r.video[0].end,10.333333333333334);
  assert.equal(r.video.reduce((n,v)=>n+v.frames,0),900);
  assert.ok(r.video.every(v=>v.frames>0));
});

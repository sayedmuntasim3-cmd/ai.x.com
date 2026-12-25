import { test } from "node:test";
import assert from "node:assert/strict";
import { coldOpen, failurePhoto } from "../src/cold-open.mjs";

const shot = (id, start, end, x = {}) => ({ id, start, end, type: "clip", url: `https://cdn.pixabay.com/${id}.mp4`, sourcePageUrl: `https://pixabay.com/videos/${id}`, brief: "", ...x });

test("cold open: the first picture borrows the later verified-topic collapse shot's selected window, never unseen lead-in", () => {
  const video = [
    shot("SC0001-1", 0, 4, { brief: "On the morning of June fifth a survey crew noticed muddy water", still: true }),
    shot("SC0002-1", 4, 9, { brief: "The dam was 305 feet tall" }),
    shot("SC0090-1", 700, 706, { brief: "At 11:57 the crest collapsed and a wall of water burst into the canyon", url: "https://archive.org/download/one/one.mp4", sourcePageUrl: "https://archive.org/details/one", sourceTitle: "Teton Dam collapse", sourceIn: 600, licence: "PD" }),
  ];
  const r = coldOpen(video, { topic: "Teton Dam" });
  assert.equal(r.change?.id, "SC0001-1");
  assert.equal(r.video[0].url, "https://archive.org/download/one/one.mp4");
  assert.equal(r.video[0].sourceIn, 600);
  assert.equal(r.video[0].still, undefined);
  assert.equal(r.video[2].sourceIn, 600, "the climax shot itself is untouched");
});

test("cold open: stock footage of a flood never opens the film; nothing changes", () => {
  const video = [shot("A", 0, 4, { brief: "a crew noticed water" }), shot("B", 300, 305, { brief: "the dam collapsed" })];
  const r = coldOpen(video, { topic: "Teton Dam" });
  assert.equal(r.change, null);
  assert.equal(r.video[0].url, video[0].url);
});

test("cold open: a card opening is left to the hook; the first picture shot within 8 s is used", () => {
  const video = [{ id: "T", start: 0, end: 3, type: "card", text: "11 DEAD" }, shot("P", 3, 7, { brief: "June 5 1976" }), shot("C", 400, 405, { brief: "the dam failed", url: "https://archive.org/download/x/x.mp4", sourcePageUrl: "https://archive.org/details/x", sourceTitle: "Teton Dam failure", licence: "CC0", sourceIn: 30 })];
  const r = coldOpen(video, { topic: "Teton Dam" });
  assert.equal(r.video[0].type, "card");
  assert.equal(r.change?.id, "P");
  assert.equal(r.video[1].sourceIn, 30);
  const early = coldOpen([shot("Q", 0, 4, { brief: "a crew" }), shot("C", 400, 405, { brief: "the dam failed", url: "https://archive.org/download/x/x.mp4", sourcePageUrl: "https://archive.org/details/x", sourceTitle: "Teton Dam failure", licence: "CC0", sourceIn: 10 })], { topic: "Teton Dam" });
  assert.equal(early.video[0].sourceIn, 10, "3 s in would sit in the film's opening titles: the climax window itself");
});

test("teaser line: the voice cold open picks the collapse, not the contract's number (Teton run 50656075581)", async () => {
  const { pickTeaser } = await import("../src/teaser-voice.mjs");
  const lines = ["The story starts with a river and a promise.", "In December of nineteen seventy-one, a construction contract worth about thirty-nine million dollars was awarded.", "Engineers worked on the canyon walls for years.", "At eleven fifty-five in the morning, the crest of the dam sagged and collapsed into the hole.", "The water moved down the valley.", "Months later the inquiry began its work.", "Its report was long.", "The end came slowly."];
  let t = 0; const words = [];
  for (let k = 0; k < 40; k += 1) for (const w of "Filler words fill the first minute of the film here.".split(" ")) { words.push({ text: w, start: t, end: t + 0.36 }); t += 0.4; }
  for (const line of [...lines, ...Array(40).fill("Closing words fill the last part of the film now.")]) for (const w of line.split(" ")) { words.push({ text: w, start: t, end: t + 0.36 }); t += 0.4 + (/[.]$/.test(w) ? 0.3 : 0); }
  assert.match(pickTeaser(words)?.text ?? "", /collapsed/);
});

test("moments: the film opens on the breach in its first second, even over a card, and the next stills become other moments", () => {
  const film = { kind: "video", url: "https://archive.org/download/x/x.mp4", page: "https://archive.org/details/x", title: "One Saturday Morning", description: "Teton Dam failure footage", license: "CC0", width: 640, seconds: 1268 };
  const moments = { topic: "Teton Dam", moments: [{ id: "m0", ...film, at: 211, score: 1, rank: 0.83 }, { id: "m1", ...film, at: 213, score: 1, rank: 0.82 }, { id: "m2", ...film, at: 989, score: 0.99, rank: 0.8 }, { id: "m3", kind: "image", url: "https://c/b.jpg", page: "https://commons.wikimedia.org/wiki/File:Breach", title: "Breach of Teton Dam", license: "CC0", score: 0.99, rank: 0.82, width: 1920, colour: 43 }, { id: "m4", kind: "image", url: "https://c/tiny.jpg", score: 0.99, rank: 0.9, width: 350 }] };
  const video = [{ id: "T", start: 0, end: 3, type: "card", text: "At 11.55", kinetic: true, counter: false }, shot("P", 3, 6, { sourceTitle: "Hoover Dam", credit: "Pixabay", chip: "Pixabay" }), { id: "N", start: 6, end: 9, type: "card", text: "2 minutes" }, shot("S", 9, 14, { still: true }), shot("L", 14, 18)];
  const r = coldOpen(video, { moments });
  assert.deepEqual(r.change?.moments?.map((m) => [m.id, m.moment]), [["T", "m0"], ["P", "m2"], ["S", "m3"]]);
  assert.equal(r.video[0].type, "clip");
  assert.equal(r.video[0].sourceIn, 210);
  assert.equal(r.video[0].kinetic, undefined);
  assert.equal(r.video[1].sourceTitle, "One Saturday Morning", "the picture's own record comes with it");
  assert.notEqual(r.video[1].chip, "Pixabay");
  assert.equal(r.video[2].text, "2 minutes", "the number card stays");
  assert.equal(r.video[2].backdrop, film.url, "over the event, never over black");
  assert.equal(r.video[3].still, true);
  assert.equal(r.video[4].url, video[4].url);
  assert.equal(video[0].type, "card", "the plan given is not changed");
});

test("a clock time is not the opening's hard number; the map's label is only the place", async () => {
  const { numberLine } = await import("../src/shot-plan.mjs");
  assert.equal(numberLine("At 11.55 in the morning, the crest of the dam sagged, and collapsed into the hole."), "");
  assert.match(numberLine("At 7:05 p.m. the walkways fell and 114 people died."), /114 people died/);
  const { mapPlaces } = await import("../src/timeline.mjs");
  assert.equal(mapPlaces('R1 diagram card map "Teton Dam" (43.9141, -111.5352) FX-MAP')[0].label, "Teton Dam");
});

test("no footage of the failure: the film opens on a photograph whose own record names it, never on one that only stands under the line", () => {
  const shot = (/** @type {string} */ id, /** @type {number} */ start, /** @type {string} */ sourceTitle) => ({ id, type: "clip", still: true, start, end: start + 4, url: `https://upload.wikimedia.org/${id}.jpg`, sourcePageUrl: `https://commons.wikimedia.org/wiki/File:${id}.jpg`, sourceTitle, licence: "CC0" });
  const said = () => "the dam collapsed";
  const r = coldOpen([shot("a", 0, "Canyon survey crew"), shot("b", 100, "Teton Dam memorial plaque after the flood"), shot("c", 200, "Breach of Teton Dam")], { narrationAt: said, topic: "Teton Dam" });
  assert.equal(r.video[0].url, "https://upload.wikimedia.org/c.jpg");
  assert.equal(r.video[0].coldOpen, true);
  assert.equal(coldOpen([shot("a", 0, "Canyon survey crew"), shot("d", 200, "Engineer portrait")], { narrationAt: said, topic: "Teton Dam" }).change, null);
});

test("a later narrated failure cannot promote an unrelated, unlicensed or too-short file to the hook", () => {
  const opener = shot("A", 0, 4, { sourceTitle: "a quiet canyon", crop: { x: 4 }, credit: "Pixabay", chip: "Pixabay", author: { name: "Old photograph", of: "old" } });
  const old = { brief: "the Teton Dam collapsed", sourcePageUrl: "https://archive.org/details/related", url: "https://archive.org/download/related/clip.mp4", sourceIn: 80, licence: "CC0" };
  const o = { topic: "Teton Dam" };
  for (const c of [
    shot("B", 500, 506, { ...old, sourceTitle: "Hoover Dam collapse" }),
    shot("B", 500, 506, { ...old, sourceTitle: "Teton Dam memorial" }),
    shot("B", 500, 506, { ...old, sourceTitle: "Teton Dam failure", licence: "All rights reserved" }),
    shot("B", 500, 503, { ...old, sourceTitle: "Teton Dam failure" }),
    shot("B", 500, 506, { ...old, sourceTitle: "Teton Dam failure", speed: 0.5 }),
    shot("B", 500, 506, { ...old, sourceTitle: "Teton Dam failure", sourceIn: -8 }),
  ]) {
    const result = coldOpen([opener, c], o);
    assert.equal(result.change, null, c.sourceTitle);
    assert.equal(result.video[0].url, opener.url);
  }
  const c = shot("B", 500, 506, {...old, sourceTitle: "Teton Dam failure", creator: "U.S. Geological Survey"});
  const result = coldOpen([opener, c], o);
  assert.equal(result.change?.sourceIn, 80);
  assert.equal(result.video[0].sourceTitle, c.sourceTitle);
  assert.equal(result.video[0].crop, undefined);
  assert.equal(result.video[0].author.name, "U.S. Geological Survey");
  assert.notEqual(result.video[0].credit, "Pixabay");
  assert.equal(opener.credit, "Pixabay", "input not mutated");
  assert.equal(coldOpen([opener, c], {}).change, null, "without a known subject, do not guess");
});

test("moments skip unrelated, short or out-of-range video and preserve source identity", () => {
 const video = [shot("A", 0, 4, { sourceTitle: "Canyon survey crew", still: true })];
 const base = { kind: "video", score: .95, url: "https://archive.org/download/teton/event.mp4", page: "https://archive.org/details/teton", title: "Teton Dam collapse", width: 1280, license: "CC0" };
 const short = {...base,id:"short",at:1,seconds:2,rank:1};
 const past = {...base,id:"past",at:95,seconds:90,rank:1};
 const alien = {...base,id:"alien",title:"Hoover Dam collapse",page:"https://archive.org/details/hoover",url:"https://archive.org/download/hoover/o.mp4",at:80,seconds:90,rank:1};
 const valid = {...base,id:"valid",at:88,seconds:90,rank:.7};
 const result = coldOpen(video,{topic:"Teton Dam",moments:{topic:"Teton Dam",moments:[short,past,alien,valid]}});
 assert.equal(result.change?.climax,"valid");
 assert.equal(result.video[0].sourceIn,86);
 assert.ok(result.video[0].sourceIn <= valid.at && valid.at < result.video[0].sourceIn+4);
 assert.equal(coldOpen(video,{topic:"Teton Dam",moments:{moments:[short,past,alien]}}).change,null);
});

test("an on-topic known event photo is the fallback, not a wrong dam or a title", () => {
 const photo=(id, at, title)=>shot(id,at,at+4,{url:"https://upload.wikimedia.org/"+id+".jpg",sourcePageUrl:"https://commons.wikimedia.org/wiki/File:"+id+".jpg",sourceTitle:title,licence:"CC0",still:true});
 const x=coldOpen([photo("a",0,"Canyon survey"),photo("b",200,"Hoover Dam collapse"),photo("c",210,"Teton Dam breach")],{topic:"Teton Dam"});
 assert.equal(x.video[0].sourceTitle,"Teton Dam breach");
 assert.equal(x.video[0].still,true);
});

test("author attribution must be real and cached moments cannot override an explicit film topic", () => {
  const first = shot("a",0,4,{still:true});
  const m={id:"m",kind:"video",score:.9,width:1280,at:5,seconds:12,title:"Teton Dam collapse",page:"https://archive.org/details/teton",url:"https://archive.org/download/teton/event.mp4",license:"CC BY 4.0"};
  assert.equal(coldOpen([first],{topic:"Teton Dam",moments:{moments:[{...m,creator:"Unknown author"}]}}).change,null);
  assert.equal(coldOpen([first],{topic:"Hoover Dam",moments:{topic:"Teton Dam",moments:[{...m,creator:"Example archive author"}]}}).change,null);
  assert.equal(coldOpen([first],{topic:"Teton Dam",moments:{moments:[{...m,title:"Teton Dam memorial",creator:"Example archive author"}]}}).change,null);
  assert.ok(coldOpen([first],{topic:"Teton Dam",moments:{moments:[{...m,creator:"Example archive author"}]}}).change);
  const title = {...first,title:"The first filling"};
  assert.equal(coldOpen([title],{topic:"Teton Dam",moments:{moments:[{...m,creator:"Example archive author"}]}}).change,null);
});


test("actual 722 replay: later controlled oil burn cannot be promoted into the explosion opening", () => {
  const actual = { id: "actual", kind: "video", title: "Black smoke hides the burning Deepwater Horizon rig", page: "https://www.dvidshub.net/video/315073", url: "https://archive.org/actual.mp4", licence: "PD", width: 960, score: 0.95, at: 4, seconds: 15 };
  const response = { id: "response", kind: "image", title: "Smoke from controlled oil fire in Gulf of Mexico after Deepwater Horizon Oil Spill, May 5, 2010", page: "https://commons.wikimedia.org/wiki/File:Response.jpg", url: "https://commons.wikimedia.org/response.jpg", licence: "PD", width: 1920, score: 1 };
  const matching = { ...response, id: "rig", title: "Deepwater Horizon rig on fire", url: "https://commons.wikimedia.org/rig.jpg", score: 0.91 };
  const video = [shot("A",0,4),shot("B",4,8,{still:true})];
  const options = { topic:"Deepwater Horizon", narrationAt: () => "The rig caught fire during the first explosion", moments:{topic:"Deepwater Horizon",moments:[actual,response,{ ...response, id:"response2", title:"NIOSH Deepwater Horizon Emergency Response Efforts", url:"https://commons.wikimedia.org/response2.jpg" },matching]} };
  const result = coldOpen(video,options);
  assert.ok(result.change);
  assert.equal(result.video[0].url, actual.url);
  assert.equal(result.video[1].url, matching.url);
  const appropriate = coldOpen(video,{...options,narrationAt: () => "The controlled oil fire removed spilled oil after the explosion"});
  assert.equal(appropriate.video[1].url,response.url);
});

test("fresh full-film 722 plan: static kill image already chosen under the 7.6–13.03s warning question is replaced by a distinct sourced accident photo",()=>{
  const correct=shot("R",2.533,7.6,{still:true,sourceTitle:"Deepwater Horizon explosion",url:"https://upload.wikimedia.org/rig.jpg",sourcePageUrl:"https://commons.wikimedia.org/wiki/File:Rig",licence:"CC0"});
  const wrong=shot("Q",7.6,13.033,{still:true,sourceTitle:"Deepwater Horizon oil spill - static kill",url:"https://upload.wikimedia.org/static.jpg",sourcePageUrl:"https://commons.wikimedia.org/wiki/File:Static",licence:"CC0"});
  const second=shot("later",100,106,{still:true,sourceTitle:"Deepwater Horizon burning rig explosion",url:"https://upload.wikimedia.org/second.jpg",sourcePageUrl:"https://commons.wikimedia.org/wiki/File:Second",licence:"CC0"});
  const o={topic:"Deepwater Horizon",narrationAt:()=> "How did experienced people read a warning and talk themselves out of it?"};
  const r=coldOpen([correct,wrong,second],o);
  assert.equal(r.video[1].url,second.url);
  assert.equal(r.video[1].start,7.6);assert.equal(r.video[1].end,13.033);
  assert.equal(r.change.phaseRepairs.length,1);assert.deepEqual(r.phaseUnverified,[]);
  const absent=coldOpen([correct,wrong],o);assert.equal(absent.phaseUnverified[0].id,"Q");
  assert.equal(wrong.url,"https://upload.wikimedia.org/static.jpg");
});

test("a later May satellite record called Explosion Leak is not the original Deepwater rig-fire footage",()=>{
  const a=shot("R",2.533,7.6,{coldOpen:true,still:true,sourceTitle:"Deepwater Horizon explosion",url:"https://upload.wikimedia.org/rig.jpg",sourcePageUrl:"https://commons.wikimedia.org/wiki/File:Rig",licence:"CC0"});
  const wrong=shot("Q",7.6,13.033,{still:true,sourceTitle:"Deepwater Horizon oil spill - static kill",url:"https://upload.wikimedia.org/static.jpg",sourcePageUrl:"https://commons.wikimedia.org/wiki/File:Static",licence:"CC0"});
  const satellite=shot("may",100,106,{relevance:1,still:true,sourceTitle:"Explosion, Leak at Gulf of Mexico Oil Well 2010-05-11 lrg",url:"https://upload.wikimedia.org/may.jpg",sourcePageUrl:"https://commons.wikimedia.org/wiki/File:Macondo",licence:"CC0"});
  const rig=shot("fire",110,116,{still:true,sourceTitle:"Deepwater Horizon on fire, supply vessels around it",url:"https://upload.wikimedia.org/fire.jpg",sourcePageUrl:"https://commons.wikimedia.org/wiki/File:Fire",licence:"CC0"});
  const r=coldOpen([a,wrong,satellite,rig],{topic:"Deepwater Horizon",narrationAt:()=>"How did experienced people read a warning and talk themselves out of it?"});
  assert.equal(r.video[1].url,rig.url);
});

test("actual archive caption describes cleanup boats rather than the explosion in its broad title; preserve the number over a genuine rescue context",()=>{
  const url="https://upload.wikimedia.org/boats.jpg";
  const card={id:"N",type:"card",start:0,end:2.533,text:"100 survivors",counter:true,backdrop:url};
  const wrong=shot("A",2.533,7.6,{coldOpen:true,still:true,sourceTitle:"Deepwater Horizon explosion oil spill Gulf of Mexico",url,sourcePageUrl:"https://commons.wikimedia.org/wiki/File:Boats",licence:"CC0"});
  const correct=shot("later",100,106,{still:true,sourceTitle:"Deepwater Horizon on fire, supply vessels around it",url:"https://upload.wikimedia.org/fire.jpg",sourcePageUrl:"https://commons.wikimedia.org/wiki/File:Fire",licence:"CC0"});
  const rescue={id:"rescue",kind:"video",title:"U.S. Coast Guard survivor rescue near Deepwater Horizon",page:"https://www.dvidshub.net/video/315069",url:"https://archive.org/rescue.mp4",licence:"PD",width:960,score:0.95,at:0,seconds:5.005};
  const r=coldOpen([card,wrong,correct],{topic:"Deepwater Horizon",records:[{url,title:wrong.sourceTitle,caption:"Response boats work to clean up oil where the rig sank. The mobile drilling platform was engulfed in flames after an explosion."}],moments:{moments:[rescue]},narrationAt:()=>"More than a hundred survivors escaped by lifeboat."});
  assert.equal(r.video[0].text,"More than a hundred survivors");assert.equal(r.video[0].backdrop,rescue.url);
  assert.equal(r.video[1].url,correct.url);assert.equal(r.change.phaseRepairs.length,2);assert.equal(r.phaseUnverified.length,0);
});

test("the real 722 spoken inequality is never rendered as an exact growing survivor count",()=>{
  const card={id:"N",type:"card",start:0,end:2.533,text:"100 survivors",counter:true};
  const r=coldOpen([card],{topic:"Deepwater Horizon",narrationAt:()=>"More than a hundred survivors escaped by lifeboat."});
  assert.equal(r.video[0].text,"More than a hundred survivors");
  assert.equal(r.video[0].counter,false);assert.equal(r.video[0].kinetic,true);
  assert.equal(r.factualCounts.length,1);assert.equal(card.counter,true);
});

test("real short footage windows can fill a 152-frame opening still as two evidence-bound cuts, never pad or repeat",()=>{
  const card={id:"N",type:"card",start:0,end:76/30,frames:76,text:"100 survivors",coldOpen:true,counter:false};
  const still=shot("A",76/30,228/30,{frames:152,still:true,coldOpen:true,sourceTitle:"Deepwater Horizon on fire",url:"https://upload.wikimedia.org/rig.jpg",sourcePageUrl:"https://commons.wikimedia.org/wiki/File:Rig",licence:"CC0"});
  const m=(id,title,caption)=>({id,kind:"video",title,caption,page:"https://archive.org/details/"+id,url:"https://archive.org/"+id+".mp4",width:960,seconds:5.005,at:2.4,licence:"PD",score:1,rank:1});
  const valid=[m("night","Deepwater Horizon burning at night","The Deepwater Horizon rig on fire at night"),m("close","Flames over Deepwater Horizon","Flames rise from the burning Deepwater Horizon rig")];
  const later=m("later","Deepwater Horizon spill response","Controlled burn of spilled oil, May 2010");
  const o={fps:30,topic:"Deepwater Horizon",narration:"The Deepwater Horizon exploded and the rig was burning",narrationAt:()=>"They escaped from the burning rig",moments:{moments:[later,...valid]}};
  const r=coldOpen([card,still],o);
  assert.equal(r.change.shortMotion.length,2);assert.equal(r.video.length,3);
  assert.equal(r.video.reduce((a,b)=>a+b.frames,0),228);
  assert.equal(r.video[1].start,still.start);assert.equal(r.video[2].end,still.end);
  assert.equal(r.video[1].end,r.video[2].start);assert.equal(new Set(r.video.slice(1).map(v=>v.url)).size,2);
  assert.ok(r.video.slice(1).every(v=>v.sourceIn+v.frames/30<=5.005 && !v.still));
  assert.equal(coldOpen([card,still],{...o,moments:{moments:[valid[0]]}}).video.length,2,"a single short source cannot pad a long slot");
  assert.equal(coldOpen(r.video,o).change,null,"idempotent once both slots are moving");
});

test("Old River 1973: the actual live bank's moving 2011 flood record cannot stand in for the 1973 emergency",()=>{
  const url="https://ai-x-com.sayedmuntasim3.workers.dev/api/banks/old-river-control/files/74294c37bbc1448e.mp4";
  const moving=shot("opening",0,4,{url,sourceTitle:"The muddy river running fast",sourcePageUrl:"https://www.usgs.gov/media/videos/usgs-measures-flooding-morganza-spillway-and-across-louisiana#t=105",licence:"PD",sourceIn:0,coldOpen:true});
  const record={url,title:moving.sourceTitle,caption:"Fast muddy water churns on the river during the 2011 Mississippi flood."};
  const still=shot("later",200,205,{url:"https://upload.wikimedia.org/1973.jpg",sourceTitle:"The stub of the collapsed wing wall at the Old River Low Sill structure, 19 April 1973",sourcePageUrl:"https://erdc-library.erdc.dren.mil/items/81b728f7-8821-4ef8-e053-411ac80adeb3#page=27&n=9",licence:"PD",still:true});
  const old=coldOpen([moving,still],{topic:"Old River Control Structure 1973 flood",records:[record],narrationAt:()=>"In April of 1973 the Mississippi River began to dig under the dam."});
  assert.equal(old.video[0].url,still.url);
  const modern=coldOpen([moving],{topic:"Old River Control Structure 1973 flood",records:[record],narrationAt:()=>"During the 2011 Mississippi flood, muddy water churned past the levees."});
  assert.equal(modern.video[0].url,url);
  assert.equal(modern.phaseUnverified.length,0);
  const missing=coldOpen([moving],{topic:"Old River Control Structure 1973 flood",records:[record],narrationAt:()=>"The wing wall fell in April 1973."});
  assert.equal(missing.phaseUnverified.length,1,"do not silently label unavailable historic footage as verified");
});

test("actual Old River 705 opening: unrelated Bonnet Carré spillway and 1927 crevasse do not depict the Low Sill",()=>{
  const wrong=shot("A",0,5,{sourceTitle:"Bonnet Carre 1-13-16 - 079",sourcePageUrl:"https://commons.wikimedia.org/wiki/File:Bonnet_Carre_1-13-16_-_079.jpg",url:"https://upload.wikimedia.org/bonnet.jpg",licence:"CC0",still:true,coldOpen:true});
  const crowds=shot("B",5,10,{...wrong,id:"B",start:5,end:10,sourceTitle:"13522-29 Bonnet Carré Spillway crowds",url:"https://upload.wikimedia.org/bonnet1973.jpg"});
  const c=shot("C",10,14,{still:true,sourceTitle:"Caernarvon, La., below New Orleans on the Mississippi River--Artificial crevasse at an early stage",url:"https://upload.wikimedia.org/crevasse.jpg"});
  const ok=shot("D",100,105,{still:true,sourceTitle:"The stub of the collapsed wing wall at the Old River Low Sill structure, 19 April 1973",url:"https://upload.wikimedia.org/low-sill.jpg",sourcePageUrl:"https://erdc-library.erdc.dren.mil/items/81b728f7-8821-4ef8-e053-411ac80adeb3#page=27&n=9",licence:"PD"});
  const options={topic:"Old River Control Structure 1973 flood",records:[{url:c.url,caption:"African American men with shovels at an artificial crevasse during the Mississippi Flood of 1927."}],narrationAt:()=>"The Low Sill was taking more water than it had ever taken."};
  const r=coldOpen([wrong,crowds,c,ok],options);
  assert.equal(r.video[0].url,ok.url);
  assert.deepEqual(r.phaseUnverified.map(v=>v.id),["B","C"]);
  const stated=coldOpen([crowds],{...options,narrationAt:()=>"The Bonnet Carré Spillway also opened in April 1973."});
  assert.equal(stated.phaseUnverified.length,0);
});

test("Old River: source bank has a directly dated still for the spoken gate flow even when the timeline has only wrong sites",()=>{
  const wrong=shot("A",0,5,{sourceTitle:"Bonnet Carre 1-13-16 - 079",sourcePageUrl:"https://commons.wikimedia.org/wiki/File:Bonnet_Carre.jpg",url:"https://upload.wikimedia.org/bonnet.jpg",licence:"CC0",still:true,coldOpen:true});
  const exact={id:"orc-report-flow",url:"https://upload.wikimedia.org/flow.jpg",title:"Large vortices behind the south upstream wing wall of the Old River Low Sill structure, April 1973",kind:"photo",sourcePageUrl:"https://erdc-library.erdc.dren.mil/items/81b728f7-8821-4ef8-e053-411ac80adeb3#page=20&n=4",licence:"Public domain"};
  const r=coldOpen([wrong],{topic:"Old River Control Structure 1973 flood",records:[exact],narrationAt:()=>"The Low Sill was taking more water than it had ever taken."});
  assert.equal(r.video[0].url,exact.url);
  assert.deepEqual(r.phaseUnverified,[]);
});

test("actual 705 extended opening: the Old River slug checks known mismatched sites after 15s, using named physical evidence or HOLD",()=>{
  const wrong=shot("Prado",28.9,34.5,{sourceTitle:"NORTH REAR, CONTROL TOWER - Prado Dam, Outlet Works",sourcePageUrl:"https://loc.gov/item/prado",url:"https://upload.wikimedia.org/prado.jpg",licence:"PD",still:true});
  const wrong2=shot("Bonnet",43.6,47.5,{sourceTitle:"Bonnet Carre Spillway aerial view west",sourcePageUrl:"https://commons.wikimedia.org/wiki/File:Bonnet.jpg",url:"https://upload.wikimedia.org/bonnet.jpg",licence:"PD",still:true});
  const wrong3=shot("Swift",83.7,88.7,{sourceTitle:"Swift River - looking upstream at outlet channel to diversion tunnel at dam site, flood photo, Mass., Mar. 19, 1936",sourcePageUrl:"https://loc.gov/item/swift",url:"https://upload.wikimedia.org/swift.jpg",licence:"PD",still:true});
  const evidence=[
    {id:"shaking",title:"Engineers recording the shaking of the Old River Low Sill structure from inside a van, April 1973",url:"https://upload.wikimedia.org/shaking.jpg",kind:"photo",licence:"Public domain",sourcePageUrl:"https://erdc-library.erdc.dren.mil/items/81b728f7-8821-4ef8-e053-411ac80adeb3"},
    {id:"scour",title:"Sounding the scour hole at the Old River Low Sill structure from the gantry crane, 5 May 1973",url:"https://upload.wikimedia.org/scour.jpg",kind:"photo",licence:"Public domain",sourcePageUrl:"https://erdc-library.erdc.dren.mil/items/81b728f7-8821-4ef8-e053-411ac80adeb3"},
    {id:"map",title:"Map of the Old River Control project",url:"https://upload.wikimedia.org/map.jpg",kind:"photo",licence:"Public domain",sourcePageUrl:"https://archive.org/details/OldRiverControl"}
  ];
  const options={topic:"old-river-control",records:evidence,narrationAt:(a,b)=>a===0&&b===90?"In April 1973 the wing wall fell.":a<40?"The dam shook; the foreman felt the vibration.":a<60?"The hole grew to the size of a football field.": "It had found a shorter way to the sea. Why would it leave its own bed?"};
  const r=coldOpen([wrong,wrong2,wrong3],options);
  assert.deepEqual(r.video.map(v=>v.url),evidence.map(v=>v.url));
  assert.deepEqual(r.phaseUnverified,[]);
  const missing=coldOpen([wrong,wrong2,wrong3],{...options,records:evidence.slice(0,2)});
  assert.deepEqual(missing.phaseUnverified.map(v=>v.id),["Swift"]);
  const contemporary=coldOpen([wrong],{topic:"old-river-control",narrationAt:()=>"A comparison with Prado Dam today"});
  assert.equal(contemporary.video[0].url,wrong.url);
});

test("historical Old River: replace a wrong ordinary place-titled photo and a wrong number-card background without altering the number",()=>{
  const wrong=shot("P",24,27,{shotType:"archival-video",title:"Louisiana",sourceTitle:"Prado Dam",sourcePageUrl:"https://loc.gov/item/prado",url:"https://upload.wikimedia.org/prado.jpg",licence:"PD",still:true});
  const card={id:"C",type:"card",start:43,end:45,text:"50 feet",counter:true,backdrop:"https://upload.wikimedia.org/bonnet.jpg"};
  const records=[
    {url:card.backdrop,title:"Bonnet Carre Spillway",caption:"Bonnet Carré Spillway, Louisiana"},
    {id:"shaking",title:"Engineers recording the shaking of the Old River Low Sill structure from inside a van, April 1973",url:"https://upload.wikimedia.org/shaking.jpg",kind:"photo",licence:"Public domain",sourcePageUrl:"https://erdc-library.erdc.dren.mil/items/81b728f7-8821-4ef8-e053-411ac80adeb3"},
    {id:"scour",title:"Sounding the scour hole at the Old River Low Sill structure from the gantry crane, 5 May 1973",url:"https://upload.wikimedia.org/scour.jpg",kind:"photo",licence:"Public domain",sourcePageUrl:"https://erdc-library.erdc.dren.mil/items/81b728f7-8821-4ef8-e053-411ac80adeb3"}
  ];
  const r=coldOpen([wrong,card],{topic:"old-river-control",records,narrationAt:(a,b)=>a===0&&b===90?"In April 1973.":a<40?"The dam shook; engineers measured the vibration.":"The hole went down more than 50 feet."});
  assert.equal(r.video[0].url,records[1].url);assert.equal(r.video[0].title,"");
  assert.equal(r.video[1].backdrop,records[2].url);assert.equal(r.video[1].text,"50 feet");assert.equal(r.video[1].counter,true);
  assert.deepEqual(r.phaseUnverified,[]);
});

test("actual new-bank 722 rescue opening prefers the verified survivor source over rank and space-based spill footage",()=>{
  const satellite=shot("s",0,2.067,{frames:62,coldOpen:false,sourceTitle:"Gulf of Mexico Oil Spill",url:"https://archive.org/satellite.mp4",licence:"PD",sourceIn:0});
  const q=shot("q",7.6,13.033,{frames:163,sourceTitle:"Coast Guard hoists a survivor from a ship near the burning Deepwater Horizon",url:"https://archive.org/hoist-current.mp4",licence:"PD"});
  const fire={id:"fire",kind:"video",title:"Black smoke hides the burning Deepwater Horizon rig",page:"https://www.dvidshub.net/video/315073",url:"https://archive.org/fire.mp4",licence:"PD",width:960,seconds:5,at:2,score:1,rank:0.95};
  const rescue={...fire,id:"rescue",title:"Coast Guard hoists a survivor from a ship near the burning Deepwater Horizon",page:"https://www.dvidshub.net/video/315069",url:"https://archive.org/rescue.mp4",rank:0.85};
  const photo={...fire,id:"photo",kind:"image",title:"Deepwater Horizon rig on fire",url:"https://archive.org/rig.jpg",width:1280,score:0.95};
  const o={topic:"Deepwater Horizon",fps:30,records:[{url:satellite.url,caption:"This short video reveals a space-based view of the burning oil rig, the spill, and the location through April 1, 2011."}],moments:{moments:[fire,rescue,photo]},narrationAt:(a)=>a<7.6?"More than a hundred survivors escaped by lifeboat.":"How did experienced people read a warning and talk themselves out of it?"};
  const r=coldOpen([satellite,q],o);assert.equal(r.video[0].url,rescue.url);assert.equal(r.video[0].frames,62);assert.notEqual(r.video[1].url,rescue.url);assert.equal(r.phaseUnverified.length,0);
  const absent=coldOpen([{...satellite,coldOpen:true}],{...o,moments:{moments:[]}});assert.deepEqual(absent.phaseUnverified.map(x=>x.id),["s"]);
  const contextual=coldOpen([{...satellite,coldOpen:true}],{...o,moments:{moments:[]},narrationAt:()=>"Satellite images showed the oil slick spreading on the Gulf."});assert.equal(contextual.phaseUnverified.length,0);
});

test("fresh decoded 722 moments: own black smoke on the rig and flames fill exact short opening windows",()=>{
  const still=shot('photo',62/30,228/30,{frames:166,still:true,coldOpen:true,sourceTitle:'Deepwater Horizon rig on fire',sourcePageUrl:'https://archive.org/details/photo',licence:'PD'});
  const m=(id,title,caption,at,seconds)=>({id,kind:'video',title,caption,page:'https://archive.org/details/'+id,url:'https://archive.org/'+id+'.mp4',width:960,score:1,rank:0.9,at,seconds,licence:'PD'});
  const smoke=m('smoke','Smoke column over the Deepwater Horizon, a ship passing','A column of black smoke stands over the Deepwater Horizon rig as a supply ship passes, 21 April 2010.',1.001,5.005);
  const flames=m('flames','Flames inside the smoke of the Deepwater Horizon fire','Flames show through the smoke of the Deepwater Horizon rig as the fire goes on, 21 April 2010.',3.003,5.005);
  const unrelated=m('controlled','Deepwater Horizon controlled oil burn','Smoke from a controlled oil burn in the Gulf of Mexico, after the rig sank.',1.001,5.005);
  const r=coldOpen([still],{fps:30,topic:'Deepwater Horizon oil spill 2010',narrationAt:()=> 'Some survivors jumped from the burning rig into the sea.',moments:{moments:[unrelated,smoke,flames]}});
  assert.equal(r.video.reduce((n,v)=>n+v.frames,0),166);assert.equal(r.video.length,2);assert.deepEqual(r.video.map(v=>v.url),[smoke.url,flames.url]);assert.ok(r.video.every(v=>!v.still));assert.equal(r.phaseUnverified.length,0);
});

test("actual full 722 first minute refuses spill animation/press briefing under April drill floor and skimmer under burning rig",()=>{
  const a=shot('sat',13.033,19,{sourceTitle:'Gulf of Mexico Oil Spill Short Video',licence:'PD',coldOpen:true});
  const b=shot('press',19,24.967,{sourceTitle:'Robert Gibbs To Take Your Questions on BP Oil Spill',licence:'PD'});
  const c=shot('skim',31.4,37.6,{sourceTitle:'A Coast Guard cutter skimming oil off the coast, June 2010',licence:'PD'});
  const later=shot('allowed',45.2,52.9,{sourceTitle:'Oily water swirls into a skimmer',licence:'PD'});
  const narrationAt=(a)=>a<25?'At about nine forty-five on April twentieth, mud began shooting out of the drill floor.':a<40?'The rig burned for two days and sank into water a mile deep.':'It became the largest marine oil spill in American history.';
  const r=coldOpen([a,b,c,later],{topic:'deepwater-horizon',narrationAt});assert.deepEqual(r.phaseUnverified.map(x=>x.id),['sat','press','skim']);assert.equal(r.video[3].url,later.url);
  const past=coldOpen([{...c,start:61,end:66}],{topic:'Deepwater Horizon',narrationAt});assert.equal(past.phaseUnverified.length,0);
});

test("Teton 727: known dry-reservoir and flood phase mismatches cannot stand in for rising readings or design",()=>{
  const dry=shot("dry",8.27,13.5,{coldOpen:true,sourceTitle:"dam, drought, dry reservoir, empty lake, cracked earth"});
  const flood=shot("flood",18.28,24.01,{sourceTitle:"The flood pouring out through the Teton Dam",url:"https://archive.org/flood.mp4",licence:"PD"});
  const homes=shot("homes",31.91,39.26,{sourceTitle:"Homes under flood water after the Teton Dam failed"});
  const proper=shot("proper",39.26,47.52,{sourceTitle:"Homes damaged by the Teton Dam flood"});
  const narrationAt=(s)=>s<14?"For about a month before the Teton Dam failed, the water in monitoring wells beside it was rising fast.":s<25?"Those readings were on their way to the dam's designers in Denver.":s<39?"It had been designed by the Bureau of Reclamation.":"It was being filled for the very first time. On June fifth, it washed away.";
  const r=coldOpen([dry,flood,homes,proper],{topic:"Teton Dam failure 1976",narrationAt});
  assert.deepEqual(r.phaseUnverified.map(x=>x.id),["dry","flood","homes"]);
  assert.equal(r.video[0].url,dry.url); assert.equal(r.video[3].url,proper.url);
});

test("Teton fresh cinema replay: an eight-second reconstruction must not certify the next pre-failure narration",()=>{
  const card={id:"cinema",start:6.48,end:14.48,type:"card",graphic:{data:{cinema:{place:"teton-dam",shot:"collapse"}}}};
  const r=coldOpen([card],{topic:"Teton Dam failure 1976",narrationAt:(a)=>a>10?"the water in monitoring wells beside it was rising fast":"the reservoir broke through"});
  assert.equal(r.phaseUnverified.length,1);
  assert.match(r.phaseUnverified[0].source,/3D reconstruction/);
  assert.deepEqual(r.video[0],card);
});

test("Teton fresh bank: a technical cross-section cannot be promoted as archive evidence of the actual failure",()=>{
  const base=shot("report",700,704,{url:"https://archive.org/report.jpg",sourcePageUrl:"https://archive.org/details/teton-report",licence:"PD",still:true});
  assert.equal(failurePhoto({...base,sourceTitle:"Cross section of Teton Dam along the path of the failure"}),false);
  assert.equal(failurePhoto({...base,sourceTitle:"Breach of Teton Dam"}),true);
});

test("verified archive clip selection prefers another original recording instead of a consecutive excerpt of the same fire view",()=>{
  const m=(id,page,rank)=>({id,kind:"video",title:"Deepwater Horizon rig burning",page,url:"https://archive.org/"+id+".mp4",licence:"PD",width:960,seconds:12,at:4,score:.95,rank});
  const a=m("night-a","https://www.dvidshub.net/video/315074#t=35.4",.99),b=m("night-b","https://www.dvidshub.net/video/315074#t=47.9",.98),c=m("day","https://www.dvidshub.net/video/315073#t=90.3",.90);
  const v=[shot("a",0,3),shot("b",3,6)];
  const r=coldOpen(v,{topic:"Deepwater Horizon",moments:{moments:[a,b,c]},narrationAt:()=>"The Deepwater Horizon rig was burning."});
  assert.deepEqual(r.video.map(x=>x.url),[a.url,c.url]);
});

test("decoded 728: reference oil sample and active rig fire are not evidence of the drill-floor incident or earlier safety test",()=>{
  const sample=shot("bottle",7.333,12.533,{sourceTitle:"Gulf Oil (6962088889)",still:true,licence:"PD",coldOpen:true});
  const flame=shot("flame",46.133,49.733,{sourceTitle:"Fire boats spray the burning Deepwater Horizon, close view",licence:"PD"});
  const night=shot("night",49.733,53.333,{sourceTitle:"Flames over the Deepwater Horizon at night, close view",licence:"PD"});
  const later=shot("later",80,84,{sourceTitle:"Black smoke hides the burning Deepwater Horizon rig",licence:"PD"});
  const records=[{url:sample.url,caption:"Gulf Oil: collected from the Macondo well and measured by NIST. NIST SRM 2779 provides reference material."}];
  const narrationAt=(a,b)=>b<20?"At about nine forty-five, mud began shooting out of the drill floor.":b<53?"In the hours before the explosion, the crew ran a test designed to tell them whether the well was safe.":b<60?"The crew ran a test designed to tell them whether the well was safe.":"The rig burned for two days.";
  const r=coldOpen([sample,flame,night,later],{topic:"deepwater-horizon",records,narrationAt});
  assert.ok(r.phaseUnverified.some(v=>v.id==="flame"));assert.ok(r.phaseUnverified.some(v=>v.id==="night"));
  assert.ok(r.phaseUnverified.some(v=>v.id==="bottle"));
  const lab=coldOpen([sample],{topic:"deepwater-horizon",records,narrationAt:()=>"NIST measured an oil sample for environmental impact analyses."});
  assert.equal(lab.phaseUnverified.length,0);assert.equal(lab.video[0].url,sample.url);
  const fire=coldOpen([{...flame,coldOpen:true}],{topic:"deepwater-horizon",narrationAt:()=>"The test said it was safe. Then the gas found a spark."});
  assert.equal(fire.phaseUnverified.length,0);
});

test("a replaced opening picture never inherits the abandoned source's positive or negative eyes verdict",()=>{
  const source={id:"real",kind:"video",title:"Deepwater Horizon rig burning",page:"https://www.dvidshub.net/video/315074",url:"https://archive.org/real-fire.mp4",licence:"PD",width:960,seconds:12,at:4,score:.95,rank:.99};
  for(const fits of [true,false]){
    const v=shot("old",0,3,{eyes:{fits,sure:1},sourceTitle:"Unrelated context"});
    const r=coldOpen([v],{topic:"Deepwater Horizon",moments:{moments:[source]},narrationAt:()=>"The Deepwater Horizon rig was burning."});
    assert.equal(r.video[0].url,source.url);
    assert.equal(r.video[0].eyes,undefined);
  }
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanShortDetails, makeShortKit } from "../src/shorts-delivery.mjs";
const raw = { estimated: false, words: "The Teton dam failed in 1976. The river swept through the valley. Outside words must not escape.".split(" ").map((text,i)=>({text,start:i,end:i+.5})) };
const ids = ["grab","hook","story","pictures","framing","motion","captions","sound","ending","length","flash"];
const complete = { score: 8.4, calibration:"passed", ready:true, dimensions:ids.map(id=>({id,score:8})), failedChecks:[],unknownChecks:[] };
test("Short text is grounded in its own measured words, not a film-wide promise",()=>{
  const kit=makeShortKit({start:0,end:12.5},raw,{tags:["Teton","river","outside"]});
  assert.equal(kit.title,"The Teton dam failed in 1976");
  assert.match(kit.description,/The river swept through the valley\./);
  assert.doesNotMatch(kit.description,/Outside/);
  assert.ok(kit.hashtags.includes("#Shorts"));
  assert.ok(!kit.hashtags.includes("#outside"));
  assert.equal(makeShortKit({start:0,end:12.5},{...raw,estimated:true},{}).title,"");
});
test("quality requires actual calibrated complete scores; preserves slots and strips raw secrets",()=>{
  const a=cleanShortDetails([{id:"short-1",state:"delivered",quality:complete,kit:{title:"/workspace/private",description:"url?ticket=secret",hashtags:["#Shorts","bad ticket"]}},{id:"short-2",state:"delivered",quality:{...complete,calibration:"pending"}},{id:"short-3",state:"delivered",quality:complete},{id:"short-3",state:"delivered",quality:complete}]);
  assert.equal(a.length,3);
  assert.equal(a[0].quality.ready,true);
  assert.equal(a[0].kit.title,"");assert.equal(a[0].kit.description,""); assert.deepEqual(a[0].kit.hashtags,["#Shorts"]);
  assert.equal(a[1].quality.ready,false);
  assert.equal(a[2].state,"not-made");
  assert.deepEqual(cleanShortDetails(a),a);
  const b=cleanShortDetails([{id:"short-1",state:"delivered",quality:{score:null,dimensions:[{id:"pictures",score:5.2}]}}]);
  assert.equal(b[0].quality.reason,"below-minimum");
  assert.equal(b[0].quality.ready,false);
});


test("real newer premium blockers survive delivery sanitization, even with no calibrated score",()=>{
  const q={score:null,ready:false,dimensions:[],failedChecks:["premium-motion-floor","general-audience-review","premium-motion-floor","/workspace/private"],unknownChecks:["opening-motion-proxy","standalone-voice-hook","premium-portrait","video-stream-coverage","audio-stream-coverage","container-span","unknown secret"]};
  const rows=cleanShortDetails([{id:"short-1",state:"delivered",quality:q}]);
  assert.deepEqual(rows[0].quality.failedChecks,["premium-motion-floor","general-audience-review"]);
  assert.deepEqual(rows[0].quality.unknownChecks,q.unknownChecks.slice(0,6));
  assert.equal(rows[0].quality.reason,"quality-check-failed");
  assert.equal(rows[0].quality.ready,false);
  assert.deepEqual(cleanShortDetails(rows),rows);
});

test("reviewed subject plus exact source-bound turn yields draft title and actual first-frame selection",async()=>{
 const {validateShortPackaging,genericTollTitle}=await import("../src/shorts-packaging.mjs");
 const voice=[..."The dam gave way. Eleven people died.".split(" ").map((text,i)=>({text,start:i*.3,end:i*.3+.24})),..."The first alarm was credited to a patrolman.".split(" ").map((text,i)=>({text,start:34+i*.4,end:34+i*.4+.36})),..."That gave people downstream time to escape.".split(" ").map((text,i)=>({text,start:46+i*.4,end:46+i*.4+.36}))];const raw={estimated:false,words:voice};
 const topic="Example Dam 1928",beats=[{kind:"photo",start:0,end:1.4,anchor:"the dam gave way",sourcePage:"https://example.org/after"},{start:34,end:38,anchor:"first alarm",sourcePage:"https://example.org/alarm"}];
 const rec={version:1,reviewed:true,subject:"Example Dam",phrase:"The First Alarm",phraseKind:"named-event",openingAnchor:"The dam gave way",answerAnchor:"people downstream time to escape",topicSourcePage:beats[0].sourcePage,phraseSourcePage:beats[1].sourcePage,coverFrame:10};
 const opts={topic,start:0,end:49,rawWords:raw,beats};const v=validateShortPackaging(rec,opts);assert.equal(v.status,"source-bound-review");assert.equal(v.title,"Example Dam: The First Alarm");assert.equal(v.ready,false);
 const kit=makeShortKit({start:0,end:49,editorial:{topic,packaging:v,coverProof:{frame:10,width:1080,height:1920,sha256:"a".repeat(64)},beats}},raw,{});assert.equal(kit.title,"Example Dam: The First Alarm");assert.equal(kit.coverFrame,10);assert.equal(makeShortKit({start:0,end:49,editorial:{topic,packaging:v,beats}},raw,{}).coverFrame,null);assert.match(kit.description,/people downstream time to escape/);
 assert.equal(validateShortPackaging({...rec,coverFrame:40},opts).status,"unreviewed");assert.equal(validateShortPackaging({...rec,answerAnchor:"a fabricated answer"},opts).status,"unreviewed");assert.equal(validateShortPackaging({...rec,openingAnchor:"The"},opts).status,"unreviewed");assert.equal(validateShortPackaging({...rec,phraseSourcePage:"https://example.org/irrelevant"},opts).status,"unreviewed");assert.equal(validateShortPackaging({...rec,subject:"Different Dam"},opts).status,"unreviewed");
 const bad={...raw,words:[...voice.slice(0,7),..."He did not raise the first alarm.".split(" ").map((text,i)=>({text,start:34+i*.4,end:34+i*.4+.36})),...voice.slice(-7)]};assert.equal(validateShortPackaging(rec,{...opts,rawWords:bad}).status,"unreviewed");
 const denied=makeShortKit({start:0,end:49,editorial:{topic,packaging:{...rec,phrase:"An invented rescue"},beats}},raw,{});assert.equal(denied.title,"");assert.equal(denied.coverFrame,null);
 assert.equal(genericTollTitle("More than four hundred people died"),true);assert.equal(genericTollTitle("The Teton dam failed in 1976"),false);
});

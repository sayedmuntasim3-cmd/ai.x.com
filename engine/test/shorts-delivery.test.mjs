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

import {test} from "node:test";
import assert from "node:assert/strict";
import {waterVolumeReference,volumeComparisonFrame} from "./shorts-native-graphics.mjs";
test("US gallon volume comparison uses exact conversion, physically equivalent cube size",()=>{
 const v=waterVolumeReference(12e9);assert.equal(v.cubicMeters,45424941.408);
 assert.ok(Math.abs(v.cubeEdgeMeters**3-v.cubicMeters)<1e-6);assert.equal(Math.round(v.cubeEdgeMeters),357);
 assert.throws(()=>waterVolumeReference(-2));
});
test("native portrait graphic has exact data labels, lower bound explicit and non-historical label; motion deterministic",()=>{
 let opts={usGallons:12e9,sourceLabel:"USGS / NIST",heading:"ST. FRANCIS DAM · 1928",seconds:3};
 const a=volumeComparisonFrame({...opts,at:0}),b=volumeComparisonFrame({...opts,at:2,lowerBound:true});
 assert.match(a,/width="1080" height="1920"/);assert.match(a,/12 BILLION<\/text>/);
 assert.match(b,/12 BILLION\+<\/text>/);assert.match(b,/100 m cube/);assert.match(b,/≈357 m \/ side/);
 assert.match(b,/not a flood reconstruction/);assert.notEqual(a,b);
 assert.equal(b,volumeComparisonFrame({...opts,at:2,lowerBound:true}));
 assert.doesNotMatch(b,/\$\{/);
});

test("native quantity compiler refuses ungrounded, changed, or ambiguous quantities",async()=>{
 const {reviewedVolumeSpec}=await import("./shorts-native-graphics.mjs");
 const spec={template:"volume-comparison",unit:"US gallon",reviewed:true,claimText:"More than twelve billion gallons",usGallons:12e9,lowerBound:true,sourcePage:"https://www.usgs.gov/media/images/st-francis-dam-disaster",sourceLabel:"USGS / NIST",heading:"ST. FRANCIS DAM"};
 assert.equal(reviewedVolumeSpec(spec,"More than twelve billion gallons of water").usGallons,12e9);
 assert.throws(()=>reviewedVolumeSpec(spec,"More than two billion gallons of water"),/exact spoken beat/);
 assert.throws(()=>reviewedVolumeSpec({...spec,usGallons:24e9},"More than twelve billion gallons"),/numeric claim/);
 assert.throws(()=>reviewedVolumeSpec({...spec,lowerBound:false},"More than twelve billion gallons"),/numeric claim/);
 assert.throws(()=>reviewedVolumeSpec({...spec,reviewed:false},"More than twelve billion gallons"),/reviewed/);
});

test("shared mechanism scenes require reviewed exact claim, no unsupported number or historical reenactment",async()=>{
 const {reviewedMechanismSpec}=await import("./shorts-native-graphics.mjs");
 const {mechanismFrame}=await import("./graphics/native-story-scenes.mjs");
 const spec={template:"mechanism-scene",reviewed:true,sceneKind:"rock",phase:1,claimText:"fell apart under water",topic:"REVIEWED MATERIAL TEST",sourcePage:"https://damfailures.org/case-study/st-francis-dam-california-1928",sourceLabel:"1928 Commission",reportedDuration:"Reported duration: 15–60 minutes"};
 const ctx=reviewedMechanismSpec(spec,"usually fell apart under water in fifteen minutes to an hour");
 const a=mechanismFrame(0,{kind:ctx.sceneKind,phase:ctx.phase,start:0,end:4},ctx),b=mechanismFrame(3,{kind:ctx.sceneKind,phase:ctx.phase,start:0,end:4},ctx);
 assert.match(a,/REVIEWED MATERIAL TEST/);assert.match(a,/15–60 minutes/);
 assert.match(a,/Schematic \/ time-compressed illustration/);assert.notEqual(a,b);
 assert.doesNotMatch(a,/ST\. FRANCIS DAM/);
 assert.throws(()=>reviewedMechanismSpec(spec,"fell apart under water in two hours"),/duration label/);
 assert.throws(()=>reviewedMechanismSpec({...spec,sceneKind:"tunnel"},"fell apart under water in fifteen minutes to an hour"),/scene does not match/);
 assert.throws(()=>reviewedMechanismSpec({...spec,claimText:"never fell apart under water"},"never fell apart under water"),/negated/);
});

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
 const spec={template:"mechanism-scene",reviewed:true,sceneKind:"rock",phase:1,claimText:"fell apart under water",topic:"REVIEWED MATERIAL TEST",sourcePage:"https://damfailures.org/case-study/st-francis-dam-california-1928",sourceLabel:"1928 Commission",reportedDuration:"Reported duration: 15–60 minutes",sourceExcerpt:"in from fifteen minutes to an hour, a piece the size of an orange has disintegrated"};
 const ctx=reviewedMechanismSpec(spec,"usually fell apart under water in fifteen minutes to an hour");
 const a=mechanismFrame(0,{kind:ctx.sceneKind,phase:ctx.phase,start:0,end:4},ctx),b=mechanismFrame(3,{kind:ctx.sceneKind,phase:ctx.phase,start:0,end:4},ctx);
 assert.match(a,/REVIEWED MATERIAL TEST/);assert.match(a,/15–60 minutes/);
 assert.match(a,/Schematic \/ time-compressed illustration/);assert.notEqual(a,b);
 assert.doesNotMatch(a,/ST\. FRANCIS DAM/);
 const surface={kind:"macro",phase:0,start:0,end:4};assert.notEqual(mechanismFrame(0,surface,ctx),mechanismFrame(3,surface,ctx),"unbroken surface gets perspective motion without inventing cracks");
 assert.throws(()=>reviewedMechanismSpec(spec,"fell apart under water in two hours"),/duration label/);
 assert.throws(()=>reviewedMechanismSpec({...spec,sceneKind:"tunnel"},"fell apart under water in fifteen minutes to an hour"),/scene does not match/);
 assert.throws(()=>reviewedMechanismSpec({...spec,claimText:"never fell apart under water"},"never fell apart under water"),/negated/);
 assert.throws(()=>reviewedMechanismSpec({...spec,sourceExcerpt:"water ran for fifteen minutes to an hour"},"fell apart under water in fifteen minutes to an hour"),/source relation/);
 const tunnel={...spec,sceneKind:"tunnel",claimText:"tunnel about thirty feet into the schist",reportedDuration:undefined,reportedLength:"Reported ~30 feet",sourceExcerpt:"a tunnel about 30 feet long"};
 assert.equal(reviewedMechanismSpec(tunnel,tunnel.claimText).reportedLength,"Reported ~30 feet");
 assert.throws(()=>reviewedMechanismSpec({...tunnel,sourceExcerpt:"erosion to a depth of 30 feet below the original foundation"},tunnel.claimText),/source relation/);
 assert.throws(()=>reviewedMechanismSpec({...tunnel,sourceExcerpt:undefined},tunnel.claimText),/source relation/);
});

test("archive route lower bound agrees with exact measured narration and source route segments",async()=>{
 const {reviewedArchiveRouteSpec}=await import("./shorts-native-graphics.mjs");
 const route={version:1,reviewed:true,approximate:true,north:"left",asset:"map.png",sha256:"c".repeat(64),sourceTitle:"Commission route fixture",sourcePage:"https://example.org/map",licence:"Fixture",sourceCredit:"Commission fixture",routeReview:"Approximate route fixture",distanceLabel:"50+ MILES",heading:"DAM",insetLabel:"To the ocean",crop:{x:0,y:0,w:90,h:160},points:[[100,500],[350,850],[700,1400]],labels:[{text:"DAM",pin:[100,500],label:[150,525]},{text:"OCEAN",pin:[700,1400],label:[715,1350]}]};
 const spec={template:"archive-route",reviewed:true,sourcePage:route.sourcePage,sourceLabel:route.sourceCredit,claimText:"more than fifty miles",sourceExcerpt:"The flood followed down the creek 9 miles and then down the river 43.5 miles to the ocean.",sourceDistanceParts:[9,43.5],route};
 const p=reviewedArchiveRouteSpec(spec,"It traveled more than fifty miles.");
 assert.equal(p.reportedMiles,52.5);assert.equal(p.lowerBoundMiles,50);
 assert.throws(()=>reviewedArchiveRouteSpec(spec,"It traveled not more than fifty miles."),/affirmative/);
 assert.throws(()=>reviewedArchiveRouteSpec({...spec,sourceDistanceParts:[9,35]},spec.claimText),/lower-bound/);
 assert.throws(()=>reviewedArchiveRouteSpec({...spec,route:{...route,distanceLabel:"60+ MILES"}},spec.claimText),/lower-bound/);
 const qualitative={...spec,relation:"valley",claimText:"Santa Clara River",sourceExcerpt:"The flood followed down San Francisquito Creek 9 miles from the dam and then down the Santa Clara River 43.5 miles to the ocean.",route:{...route,heading:"FLOOD PATH · 1928",distanceLabel:"THE VALLEY",insetLabel:"From canyon to Santa Clara River",labels:[route.labels[0],{text:"SANTA CLARA RIVER",pin:route.points[1],label:[390,810]},route.labels[1]]}};
 assert.equal(reviewedArchiveRouteSpec(qualitative,"The flood entered the Santa Clara River.").relation,"valley");
 assert.throws(()=>reviewedArchiveRouteSpec({...qualitative,route:{...qualitative.route,distanceLabel:"50+ MILES"}},qualitative.claimText),/qualitative route/);
 assert.throws(()=>reviewedArchiveRouteSpec({...qualitative,sourceExcerpt:spec.sourceExcerpt},qualitative.claimText),/qualitative route/);
 const long={...qualitative,relation:"long-route",claimText:"flood had a long way to travel",route:{...qualitative.route,distanceLabel:"THE LONG ROUTE",insetLabel:"Downstream toward the Pacific"}};
 assert.equal(reviewedArchiveRouteSpec(long,"Now the flood had a long way to travel.").reportedMiles,52.5);
 assert.throws(()=>reviewedArchiveRouteSpec({...long,route:{...long.route,insetLabel:"Exactly ten minutes to escape"}},long.claimText),/qualitative route/);
});

test("layered illustration requires exact source relation, original layer digests and real alpha",async t=>{
 const {reviewedLayeredIllustrationSpec}=await import("./shorts-native-graphics.mjs");
 const {assertLayeredIllustrationSources,validateLayeredIllustration}=await import("./graphics/layered-illustration-short.mjs");
 const {mkdtempSync,writeFileSync,rmSync}=await import("node:fs");const {tmpdir}=await import("node:os");const {join}=await import("node:path");const {createHash}=await import("node:crypto");const {spawnSync}=await import("node:child_process");
 const d=mkdtempSync(join(tmpdir(),"short-layer-proof-"));
 const b64={bg:"iVBORw0KGgoAAAANSUhEUgAAAFoAAACgCAIAAAADw+wqAAABPUlEQVR4nO3QMRHAIADAQEBCtaAF/1I6dYgCOvwryGU++ww+63bAv9gRdoQdYUfYEXaEHWFH2BF2hB1hR9gRdoQdYUfYEXaEHWFH2BF2hB1hR9gRdoQdYUfYEXaEHWFH2BF2hB1hR9gRdoQdYUfYEXaEHWFH2BF2hB1hR9gRdoQdYUfYEXaEHWFH2BF2hB1hR9gRdoQdYUfYEXaEHWFH2BF2hB1hR9gRdoQdYUfYEXaEHWFH2BF2hB1hR9gRdoQdYUfYEXaEHWFH2BF2hB1hR9gRdoQdYUfYEXaEHWFH2BF2hB1hR9gRdoQdYUfYEXaEHWFH2BF2hB1hR9gRdoQdYUfYEXaEHWFH2BF2hB1hR9gRdoQdYUfYEXaEHWFH2BF2hB1hR9gRdoQdYUfYEXaEHWFH2BF2hB1hR9gRdsQLxqMB3MefGuYAAAAASUVORK5CYII=",fg:"iVBORw0KGgoAAAANSUhEUgAAAFoAAACgCAYAAACMoXt9AAAA10lEQVR4nO3QQRVAUAAAQaQRRxwRxBFHGxo4/bcOZgLsYacJAAAAAAAAAAAAAAAAAPireXRw39Z7dPMrx3kN+7OMCvHO6IjREaMjRkeMjhgdMTpidMToiNERoyNGR4yOGB0xOmJ0xOiI0RGjI0ZHjI4YHTE6YnTE6IjREaMjRkeMjhgdMTpidMToiNERoyNGR4yOGB0xOmJ0xOiI0RGjI0ZHjI4YHTE6YnTE6IjREaMjRkeMjhgdMTpidMToiNERowEAAAAAAAAAAAAAAAAAAAAAAAAA4J8ez2IEelHUg+MAAAAASUVORK5CYII=",opaque:"iVBORw0KGgoAAAANSUhEUgAAAFoAAACgCAYAAACMoXt9AAABd0lEQVR4nO3QURWAIADAQCQNcYxje0nB/PAuwd6u517v4Lj5dcBfGB0xOmJ0xOiI0RGjI0ZHjI4YHTE6YnTE6IjREaMjRkeMjhgdMTpidMToiNERoyNGR4yOGB0xOmJ0xOiI0RGjI0ZHjI4YHTE6YnTE6IjREaMjRkeMjhgdMTpidMToiNERoyNGR4yOGB0xOmJ0xOiI0RGjI0ZHjI4YHTE6YnTE6IjREaMjRkeMjhgdMTpidMToiNERoyNGR4yOGB0xOmJ0xOiI0RGjI0ZHjI4YHTE6YnTE6IjREaMjRkeMjhgdMTpidMToiNERoyNGR4yOGB0xOmJ0xOiI0RGjI0ZHjI4YHTE6YnTE6IjREaMjRkeMjhgdMTpidMToiNERoyNGR4yOGB0xOmJ0xOiI0RGjI0ZHjI4YHTE6YnTE6IjREaMjRkeMjhgdMTpidMToiNERoyNGR4yOGB0xOmJ0xOiI0RGjI0ZHjI4YHTE6YnTE6IjREaMjG0ZSAy+LTppNAAAAAElFTkSuQmCC"};
 try{
  const a={};for(const n of Object.keys(b64)){const v=Buffer.from(b64[n],"base64");writeFileSync(join(d,n+".png"),v);a[n]={asset:n+".png",sha256:createHash("sha256").update(v).digest("hex"),assetOrigin:"generated-illustration"};}
  const layer={version:1,reviewed:true,approximate:true,motionProfile:"floating-roof",sourcePage:"https://example.org/account",sourceCredit:"Reviewed account",illustrationBasis:"Original anonymous illustration, not historical footage.",layerReview:"Reviewed independent aligned alpha layers.",background:a.bg,foreground:a.fg,crop:{x:0,y:0,w:90,h:160}};
  const spec={template:"layered-illustration",reviewed:true,sourcePage:layer.sourcePage,sourceLabel:layer.sourceCredit,claimText:"floating rooftop",sourceExcerpt:"He found refuge atop a floating roof.",layer};
  assert.equal(reviewedLayeredIllustrationSpec(spec,"He climbed on a floating rooftop.").layer,layer);
  const escape={...spec,claimText:"nearly swept away",sourceExcerpt:"He was almost washed away by the flood.",layer:{...layer,motionProfile:"flood-escape"}};assert.equal(reviewedLayeredIllustrationSpec(escape,"He was nearly swept away.").layer.motionProfile,"flood-escape");
  assert.throws(()=>reviewedLayeredIllustrationSpec({...escape,sourceExcerpt:"He was walking near a road."},escape.claimText),/near-swept-away/);
  assert.throws(()=>reviewedLayeredIllustrationSpec(spec,"He crossed a bridge."),/source fact/);
  assert.throws(()=>reviewedLayeredIllustrationSpec({...spec,sourceExcerpt:"He found a roof but never rode it."},spec.claimText),/source fact/);
  assert.throws(()=>validateLayeredIllustration({...layer,foreground:a.bg}),/distinct transparent/);
  if(spawnSync("ffmpeg",["-version"]).status!==0||spawnSync("ffprobe",["-version"]).status!==0){t.diagnostic("ffmpeg unavailable; structural checks passed");return;}
  const actual=await assertLayeredIllustrationSources(layer,{assetRoot:d});assert.equal(actual.alpha.min,0);assert.equal(actual.alpha.max,255);
  await assert.rejects(assertLayeredIllustrationSources({...layer,foreground:a.opaque},{assetRoot:d}),/actual transparent/);
  await assert.rejects(assertLayeredIllustrationSources({...layer,foreground:{...a.fg,sha256:"a".repeat(64)}},{assetRoot:d}),/digest mismatch/);
 }finally{rmSync(d,{recursive:true,force:true});}
});

test("illustrated event requires actual spoken power loss or sheriff alarm and reviewed source relation",async()=>{
 const {reviewedIllustratedEventSpec}=await import("./shorts-native-graphics.mjs");
 const {illustratedEventFrame}=await import("./graphics/illustrated-event-short.mjs");
 const event={version:1,reviewed:true,sceneKind:"power-outage",sourcePage:"https://example.org/account",sourceCredit:"Reviewed account",asset:"image.png",sha256:"b".repeat(64),assetOrigin:"generated-illustration",crop:{x:0,y:0,w:90,h:160},illustrationBasis:"Conceptual picture; no actual topology.",visualReview:"Reviewed origin and overlay."};
 const p={template:"illustrated-event",reviewed:true,sourcePage:event.sourcePage,sourceLabel:event.sourceCredit,claimText:"lost its power",sourceExcerpt:"The substation was damaged, leaving the valley without power.",event};
 assert.equal(reviewedIllustratedEventSpec(p,"The valley lost its power.").event,event);
 assert.notEqual(illustratedEventFrame(event,0,4),illustratedEventFrame(event,3,4));
 assert.throws(()=>reviewedIllustratedEventSpec({...p,sourceExcerpt:"The substation was built."},p.claimText),/power-loss relation/);
 const w={...p,claimText:"first alarm",sourceExcerpt:"He made a call to the sheriff and was credited with the first alarm.",event:{...event,sceneKind:"warning-call"}};
 assert.equal(reviewedIllustratedEventSpec(w,"He raised the first alarm.").event.sceneKind,"warning-call");
 assert.throws(()=>reviewedIllustratedEventSpec({...w,sourceExcerpt:"He made a call to his brother."},w.claimText),/alarm-call relation/);
});

test("native event motion share excludes the quiet hold after the symbolic event resolves",async()=>{
 const {nativeMeaningfulMotionShare}=await import("./shorts-native-graphics.mjs");
 assert.equal(nativeMeaningfulMotionShare("illustrated-event",{event:{sceneKind:"power-outage"}},5),.36);
 assert.equal(nativeMeaningfulMotionShare("illustrated-event",{event:{sceneKind:"warning-call"}},6),.45);
 assert.equal(nativeMeaningfulMotionShare("layered-illustration",{},5),1);
 assert.ok(nativeMeaningfulMotionShare("archive-route",{},6)<1);
 assert.equal(nativeMeaningfulMotionShare("unknown",{},5),0);
});


test("earthfill erosion is a distinct source-bound mechanism, not a borrowed rock illustration",async()=>{
 const {reviewedEarthfillErosionSpec,nativeMeaningfulMotionShare}=await import("./shorts-native-graphics.mjs");const {earthfillErosionFrame}=await import("./graphics/earthfill-erosion-short.mjs");
 const spec={template:"earthfill-erosion",reviewed:true,sourcePage:"https://example.org/report",sourceLabel:"Independent report",claimText:"The core had not been protected well enough against internal erosion",sourceExcerpt:"The dam failed by internal erosion (piping) of the core of the dam, with the eroded soil particles finding exits through channels."};
 assert.equal(reviewedEarthfillErosionSpec(spec,spec.claimText).sourceLabel,"Independent report");
 assert.throws(()=>reviewedEarthfillErosionSpec({...spec,sourceExcerpt:"The rock disintegrated in water."},spec.claimText),/source relation/);
 assert.throws(()=>reviewedEarthfillErosionSpec({...spec,claimText:"the core did not fail by internal erosion"},"the core did not fail by internal erosion"),/source relation/);
 const a=earthfillErosionFrame({sourceLabel:spec.sourceLabel,seconds:4,at:0}),b=earthfillErosionFrame({sourceLabel:spec.sourceLabel,seconds:4,at:3});assert.notEqual(a,b);assert.match(a,/Conceptual path, not exact site geometry/);assert.equal(nativeMeaningfulMotionShare("earthfill-erosion",spec,4),.6);
});


test("earthfill first fill preserves the exact height relation and does not fabricate a filling rate",async()=>{
 const {reviewedEarthfillFirstFillSpec,nativeMeaningfulMotionShare}=await import("./shorts-native-graphics.mjs");const {earthfillFirstFillFrame}=await import("./graphics/earthfill-first-fill-short.mjs");
 const spec={template:"earthfill-first-fill",reviewed:true,sourcePage:"https://example.org/panel",fillingPage:"https://example.org/facts",sourceLabel:"Independent report",heightFeet:305,claimText:"The Teton Dam was 305 feet tall. It was being filled for the very first time.",sourceExcerpt:"The dam was a central-core zoned earthfill structure, with a height of 305 ft above the riverbed",fillingExcerpt:"Teton Dam in southeastern Idaho catastrophically failed during its first fill."};
 assert.equal(reviewedEarthfillFirstFillSpec(spec,spec.claimText).heightFeet,305);assert.throws(()=>reviewedEarthfillFirstFillSpec({...spec,heightFeet:350},spec.claimText),/source relation/);assert.throws(()=>reviewedEarthfillFirstFillSpec({...spec,sourceExcerpt:"The dam was an earthfill structure with a height of 305 ft above the lowest point in the foundation"},spec.claimText),/source relation/);assert.throws(()=>reviewedEarthfillFirstFillSpec({...spec,fillingExcerpt:"The dam failed on its second fill"},spec.claimText),/source relation/);
 const a=earthfillFirstFillFrame({heightFeet:305,sourceLabel:spec.sourceLabel,seconds:6,at:0}),b=earthfillFirstFillFrame({heightFeet:305,sourceLabel:spec.sourceLabel,seconds:6,at:5});assert.notEqual(a,b);assert.match(a,/Conceptual geometry, water level and rate/);assert.equal(nativeMeaningfulMotionShare("earthfill-first-fill",spec,6),.72);
});


test("warning opportunity depicts a supported downstream alert, not an invented speed or count",async()=>{
 const {reviewedWarningOpportunitySpec,nativeMeaningfulMotionShare}=await import("./shorts-native-graphics.mjs");const {warningOpportunityFrame}=await import("./graphics/warning-opportunity-short.mjs");
 const spec={template:"warning-opportunity",reviewed:true,sourcePage:"https://example.org/testimony",sourceLabel:"Historical testimony",claimText:"That gave the people downstream something the canyon never had. Time.",sourceExcerpt:"calling residents in the low-lying areas of Santa Paula to warn them about the impending flood"};
 assert.equal(reviewedWarningOpportunitySpec(spec,spec.claimText).sourceLabel,"Historical testimony");assert.throws(()=>reviewedWarningOpportunitySpec({...spec,sourceExcerpt:"residents heard nothing"},spec.claimText),/source does not support/);assert.throws(()=>reviewedWarningOpportunitySpec({...spec,claimText:"People downstream had no time"},"People downstream had no time"),/source does not support/);
 const a=warningOpportunityFrame({sourceLabel:spec.sourceLabel,seconds:4.733,at:0}),b=warningOpportunityFrame({sourceLabel:spec.sourceLabel,seconds:4.733,at:4.6});assert.notEqual(a,b);assert.match(b,/Symbolic sequence, not measured travel time/);assert.equal(nativeMeaningfulMotionShare("warning-opportunity",spec,4.733),.7);
});

/** Private historical integration fixture; never used for other subjects.
 * All facts are anchored to the exact existing source narration and primary/
 * technical historical records. The scenes are illustrative, not a reconstruction.
 */
import fs from "node:fs";
import {join} from "node:path";
import {wordsOf,sentences} from "../engine/src/shorts-pick.mjs";
import {compileReviewedEditorial} from "../render/shorts-editorial.mjs";
const sourceDir=process.argv[2],out=process.argv[3];
if(!sourceDir||!out)throw Error("usage: shorts-native-story-replay <source-run> <review-run>");
const raw=JSON.parse(fs.readFileSync(join(sourceDir,"words.json"),"utf8"));
const start=529.13,end=575.25,words=wordsOf(raw),sents=sentences(words);
if(raw.estimated!==false||!sents.some(s=>Math.abs(s.start-start)<.001&&/size of an orange/i.test(s.text))||!sents.some(s=>Math.abs(s.end-end)<.001&&/concrete was poured/i.test(s.text)))throw Error("exact measured St Francis narration not present; no substitute or generated audio");
const comm="https://damfailures.org/sites/default/files/wp-pdf/IR_St.-Francis.pdf",usgs="https://pubs.usgs.gov/pp/2006/1723/pdf/P1723_508.pdf",asds="https://damfailures.org/case-study/st-francis-dam-california-1928";
const geoInstitute="https://www.geoinstitute.org/news/jazz-age-geotechnical-engineering-part-6-case-study-st-francis-dam-failure";
const topic="ST. FRANCIS DAM / 1928";
// Each time is relative to the measured start; phrase is from its own beat.
const mark=[
 [0,"rock",0,"A piece the size of an orange","FELL APART UNDER WATER",comm,"1928 Commission report",{}],
 [2.94,"rock",1,"fell apart under water","THE ROCK DISINTEGRATES",comm,"1928 Commission report",{reportedDuration:"Reported duration: 15–60 minutes",sourceExcerpt:"in from fifteen minutes to an hour, a piece the size of an orange has disintegrated"}],
 [7.08,"geology",0,"The engineer J. David Rogers","LATER REASSESSMENT",usgs,"USGS / Rogers interpretation",{}],
 [11.73,"geology",1,"east side of the dam leaned against a huge ancient landslide","ANCIENT LANDSLIDE",usgs,"USGS / Rogers interpretation",{}],
 [17.03,"macro",1,"a mass of rock that had slid down the hillside","A SETTLED ROCK MASS",usgs,"USGS / Rogers interpretation",{}],
 [21.63,"macro",0,"From the surface it looked like part of the hill","ON THE SURFACE",usgs,"USGS / Rogers interpretation",{}],
 [25.19,"macro",2,"Underneath it was broken ground","BENEATH THE SURFACE",usgs,"USGS / Rogers interpretation",{}],
 [27.61,"entrance",0,"To learn about that east side","EXPLORATORY TUNNEL",asds,"ASDSO historical case study",{}],
 [31.01,"tunnel",1,"tunnel about thirty feet into the schist","THE OPEN TUNNEL",geoInstitute,"ASCE Geo-Institute",{reportedLength:"Reported ~30 feet",sourceExcerpt:"a tunnel about 30 feet long"}],
 [36.54,"tunnel",3,"It was left open until construction began","LEFT OPEN",asds,"ASDSO historical case study",{}],
 [40.22,"exposure",0,"Both blasting and air can do real damage","EXPOSED ROCK",asds,"ASDSO historical case study",{}],
 [44.84,"tunnel",2,"Then the concrete was poured","CONCRETE POURED",asds,"ASDSO historical case study",{}],
];
const beats=mark.map(([t,sceneKind,phase,claimText,heading,sourcePage,sourceLabel,labels],i)=>({
 start:Math.round((start+t)*1000)/1000,end:i+1<mark.length?Math.round((start+mark[i+1][0])*1000)/1000:end,
 reviewed:true,presentation:"full-screen",kind:"graphic",review:"Human reviewed source claim and schematic design; release and actual final motion/phone review not yet established",anchor:claimText,
 ...(i===0?{reviewedHook:"fell apart under water",audienceReview:{question:"How can apparently solid rock be unsafe?",whyCare:"A familiar-looking hillside can conceal weak ground under a major structure.",openingAnchor:"A piece the size of an orange",answerAnchor:"Then the concrete was poured",checks:{understandWithoutExpertise:false,curiosityInFirstSecond:false,concreteReasonToCare:false,answerDelivered:false,plainLanguage:false}}}:{}),
 nativeGraphic:{template:"mechanism-scene",sceneKind,phase,claimText,heading,topic,reviewed:true,sourcePage,sourceLabel,...labels},
}));
// A reviewed timeline is compiled, not manually handed to the renderer as a clip selection.
const timeline={version:1,basis:"reviewed-visual-timeline",topic,beats};
const plan=compileReviewedEditorial(timeline,raw,{count:1,duration:end});
if(plan.entries.length!==1||plan.entries[0].start!==start||plan.entries[0].end!==end||plan.entries[0].beats.length!==12)throw Error("native story compiler selected unexpected span");
fs.mkdirSync(out,{recursive:true});
fs.writeFileSync(join(out,"words.json"),JSON.stringify(raw));
fs.writeFileSync(join(out,"shorts-reviewed-visuals.json"),JSON.stringify(timeline,null,2));
fs.writeFileSync(join(out,"compiled-preview.json"),JSON.stringify(plan,null,2));
console.log("One reviewed native story candidate; no release verdict.",plan.entries[0].start,plan.entries[0].end,plan.entries[0].beats.length);

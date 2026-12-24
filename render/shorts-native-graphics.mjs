/** Portrait-native, data-driven explanatory graphics for Shorts.
 * Original visual comparison, NOT historical reconstruction or simulation.
 * No external media, no sound, no model or paid API. Units are explicit.
 */
import { mkdirSync, writeFileSync, createReadStream, existsSync, readFileSync, lstatSync, copyFileSync } from "node:fs";
import {createHash} from "node:crypto";
import { join,resolve } from "node:path";
import { renderNativeSvgSequence } from "./graphics/native-sequence.mjs";
import {mechanismFrame} from "./graphics/native-story-scenes.mjs";
import {earthfillErosionFrame} from "./graphics/earthfill-erosion-short.mjs";
import {earthfillFirstFillFrame} from "./graphics/earthfill-first-fill-short.mjs";
import {warningOpportunityFrame} from "./graphics/warning-opportunity-short.mjs";
import {validateArchiveRoute,assertArchiveRouteSource,renderReviewedArchiveRoute} from "./graphics/archive-route-short.mjs";
import {validateLayeredIllustration,assertLayeredIllustrationSources,renderReviewedLayeredIllustration} from "./graphics/layered-illustration-short.mjs";
import {validateIllustratedEvent,assertIllustratedEventSource,renderReviewedIllustratedEvent} from "./graphics/illustrated-event-short.mjs";

export const US_GALLON_M3=0.003785411784;
export function waterVolumeReference(usGallons){
 if(typeof usGallons!=="number"||!Number.isFinite(usGallons)||usGallons<=0)throw Error("positive verified US gallon figure required");
 const cubicMeters=usGallons*US_GALLON_M3;
 return {usGallons,cubicMeters,cubeEdgeMeters:Math.cbrt(cubicMeters)};
}
const ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const pstr=ps=>ps.map(p=>p.join(",")).join(" ");

/** Native 1080×1920 layout. The large and reference cubes use the exact same
 * scale and orientation; the 100 m reference is an abstract length comparator.
 */
export function volumeComparisonFrame({usGallons,sourceLabel,heading="WATER VOLUME",lowerBound=false,seconds=3,at=0}){
 const v=waterVolumeReference(usGallons),t=Math.max(0,Math.min(1,at/seconds));
 if(!sourceLabel||String(sourceLabel).length>55||String(heading).length>35)throw Error("source and compact heading required");
 const angle=.65+.25*ease(t),unit=405+55*ease(t),cx=510,cy=1150;
 const refMeters=10**Math.floor(Math.log10(v.cubeEdgeMeters/2.5));
 const ref=refMeters/v.cubeEdgeMeters;
 // Keep the reference object physically smaller at all times; no misleading scale exaggeration.
 const project=(x,y,z)=>[+(cx+unit*(x*Math.cos(angle)-y*Math.sin(angle))).toFixed(2),+(cy+unit*(.48*(x*Math.sin(angle)+y*Math.cos(angle))-z)).toFixed(2)];
 const cube=(x,y,size,kind)=>{
  let P=(i,j,k)=>project(x+i*size,y+j*size,k*size);
  let a=P(0,0,0),b=P(1,0,0),c=P(1,1,0),d=P(0,1,0),A=P(0,0,1),B=P(1,0,1),C=P(1,1,1),D=P(0,1,1);
  const color=kind==="water"?["url(#front)","url(#side)","url(#surface)"]:["#8d7854","#5d5344","#e8d1a2"];
  return '<g stroke="#c2ecfa" stroke-opacity=".7" stroke-width="2" stroke-linejoin="round"><polygon points="'+pstr([D,C,c,d])+'" fill="'+color[0]+'"/><polygon points="'+pstr([B,C,c,b])+'" fill="'+color[1]+'"/><polygon points="'+pstr([A,B,C,D])+'" fill="'+color[2]+'"/></g>';
 };
 const main=cube(-.7,-.55,1,"water"),small=cube(.40,-.43,ref,"ref");
 const grid=[];
 for(let k=-5;k<=5;k++){
  for(const [a,b] of [[project(k*.35,-1.75,0),project(k*.35,1.75,0)],[project(-1.75,k*.35,0),project(1.75,k*.35,0)]])
   grid.push('<path d="M'+a.join(" ")+'L'+b.join(" ")+'" stroke="#3c6a78" stroke-width="1.5" opacity=".35"/>');
 }
 const edges=[];for(let k=1;k<8;k++){const z=k/8;let a=project(-.7,.45,z),b=project(.3,.45,z),c=project(.3,-.55,z);edges.push('<path d="M'+a.join(" ")+'L'+b.join(" ")+'L'+c.join(" ")+'" stroke="#88e5ed" opacity=".25" fill="none" stroke-width="1.5"/>');}
 const ripples=[];for(let i=0;i<10;i++){const y=-.50+i*.095;const pts=[];for(let k=0;k<=16;k++){let x=-.7+k/16;pts.push(project(x,y+.012*Math.sin(k*.7+t*8+i),1.002));}ripples.push('<polyline points="'+pstr(pts)+'" fill="none" stroke="#dbfcff" stroke-width="3" opacity=".22"/>');}
 const large=project(-.25,.47,.58),refPoint=project(.4+ref*.5,-.43+ref*.5,ref);
 const gallons=usGallons>=1e9?(usGallons/1e9).toLocaleString("en-US",{maximumFractionDigits:2})+" BILLION":usGallons>=1e6?(usGallons/1e6).toLocaleString("en-US",{maximumFractionDigits:2})+" MILLION":usGallons.toLocaleString("en-US");
 const volumeLabel=v.cubicMeters>=1e6?(v.cubicMeters/1e6).toFixed(1)+" million m³":v.cubicMeters.toLocaleString("en-US",{maximumFractionDigits:2})+" m³";
 return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920">
 <defs><radialGradient id="bg" cx="50%" cy="43%" r="80%"><stop stop-color="#174052"/><stop offset=".62" stop-color="#0c202d"/><stop offset="1" stop-color="#060b14"/></radialGradient>
 <linearGradient id="front" x2="0" y2="1"><stop stop-color="#31a6bb"/><stop offset="1" stop-color="#10526c"/></linearGradient>
 <linearGradient id="side" x2="1" y2="1"><stop stop-color="#197d98"/><stop offset="1" stop-color="#10364e"/></linearGradient>
 <linearGradient id="surface" x2="1" y2="1"><stop stop-color="#b3eff5"/><stop offset=".25" stop-color="#45c4d3"/><stop offset="1" stop-color="#17798e"/></linearGradient>
 <filter id="shadow"><feGaussianBlur stdDeviation="22"/></filter></defs>
 <rect width="1080" height="1920" fill="url(#bg)"/>
 <g font-family="DejaVu Sans" fill="#d8f5fc"><text x="66" y="116" font-size="32" letter-spacing="3" fill="#89d8e2">${esc(heading)}</text>
 <text x="64" y="258" font-size="95" font-weight="bold" fill="#f2fcff">${esc(gallons)}${lowerBound?"+":""}</text>
 <text x="68" y="326" font-size="48" font-weight="bold" fill="#79ddea" letter-spacing="3">U.S. GALLONS</text>
 <path d="M68 367H945" stroke="#70c6d5" stroke-opacity=".6" stroke-width="2"/>
 <text x="66" y="425" font-size="29" fill="#c6dde3">A volume comparison, not a flood reconstruction</text>
 <ellipse cx="540" cy="1180" rx="405" ry="110" fill="#000" opacity=".42" filter="url(#shadow)"/>
 <g>${grid.join("")}</g><g>${main}${edges.join("")}${ripples.join("")}${small}</g>
 <g stroke="#a8edf3" stroke-width="2" fill="none"><path d="M${large[0]} ${large[1]}L180 690L76 690"/><path d="M${refPoint[0]} ${refPoint[1]}L846 763L846 716"/></g>
 <rect x="64" y="617" width="252" height="72" rx="10" fill="#0a1e2c" stroke="#4fbdc9" opacity=".94"/>
 <text x="79" y="666" font-size="30" font-weight="bold">≈${Math.round(v.cubeEdgeMeters)} m / side</text>
 <rect x="687" y="642" width="244" height="72" rx="10" fill="#0a1e2c" stroke="#d7be88" opacity=".94"/>
 <text x="703" y="691" font-size="37" fill="#e8d1a2">${refMeters.toLocaleString("en-US")} m cube</text>
 <text x="66" y="1500" font-size="32" font-weight="bold" fill="#e3f6f9">Reference: ${volumeLabel}</text>
 <text x="66" y="1541" font-size="24" fill="#a5ced6">Both objects shown at the same linear scale.</text>
 <text x="66" y="1595" font-size="25" fill="#abcbd2">ILLUSTRATIVE VOLUME  ·  ${esc(sourceLabel)}</text>
 </g></svg>`;
}
export async function renderVolumeComparison({usGallons,sourceLabel,heading,lowerBound=false,seconds=3,out,workDir,ffmpeg="ffmpeg"}){
 const r=await renderNativeSvgSequence({seconds,out,workDir,ffmpeg,frameAt:(at)=>volumeComparisonFrame({usGallons,sourceLabel,heading,lowerBound,seconds,at})});
 return {...r,width:1080,height:1920,reference:waterVolumeReference(usGallons),basis:"mathematically scaled illustrative graphics, not actual event footage",ready:false};
}

const SMALL=Object.freeze({one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19,twenty:20,thirty:30,forty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90});
/**
 * Narrow deterministic claim parser. Unsupported composite/ambiguous numbers
 * fail closed; the declared numeric quantity must agree with the exact words.
 * The US unit and source verification must be explicit in the reviewed record.
 */
export function reviewedVolumeSpec(spec,spokenText){
 if(!spec||spec.template!=="volume-comparison"||spec.unit!=="US gallon"||spec.reviewed!==true||typeof spec.claimText!=="string"||typeof spec.sourcePage!=="string"||!/^https?:\/\//.test(spec.sourcePage))throw Error("reviewed US gallon claim and source required");
 const u=new URL(spec.sourcePage);if(!/^https?:$/.test(u.protocol)||u.username||u.password)throw Error("invalid reviewed source page");
 const clean=t=>String(t).toLowerCase().replace(/[^a-z0-9. ]+/g," ").replace(/\s+/g," ").trim();
 const claim=clean(spec.claimText),spoken=clean(spokenText);
 if(!(" "+spoken+" ").includes(" "+claim+" "))throw Error("native volume claim is not in the exact spoken beat");
 // Must consist of one literal quantity, optional scale and explicit gallons.
 const m=/^(?:(more than|over|at least) )?([0-9]+(?:\.[0-9]+)?|[a-z]+)(?: (thousand|million|billion))? (?:u\.s\. )?gallons?$/.exec(claim);
 if(!m)throw Error("unsupported or ambiguous native volume claim words");
 const n=/^[0-9]/.test(m[2])?Number(m[2]):SMALL[m[2]];
 const factor=m[3]==="billion"?1e9:m[3]==="million"?1e6:m[3]==="thousand"?1e3:1;
 const quantity=n*factor;
 if(!Number.isFinite(quantity)||quantity<=0||quantity!==spec.usGallons||Boolean(m[1])!==Boolean(spec.lowerBound))throw Error("native graphic numeric claim does not match narration");
 return {usGallons:quantity,lowerBound:Boolean(m[1]),sourceLabel:spec.sourceLabel,heading:spec.heading,reference:waterVolumeReference(quantity)};
}

const SCENES={rock:[0,1],geology:[0,1,2],macro:[0,1,2],entrance:[0],tunnel:[0,1,2,3],exposure:[0]};
export function reviewedMechanismSpec(spec,spokenText){
 if(!spec||spec.template!=="mechanism-scene"||spec.reviewed!==true||typeof spec.claimText!=="string"||typeof spec.sourcePage!=="string"||!SCENES[spec.sceneKind]?.includes(spec.phase))throw Error("reviewed mechanism source and supported scene required");
 const u=new URL(spec.sourcePage);if(!/^https?:$/.test(u.protocol)||u.username||u.password||typeof spec.sourceLabel!=="string"||!spec.sourceLabel.trim()||spec.sourceLabel.length>45||typeof spec.topic!=="string"||!spec.topic.trim())throw Error("invalid reviewed mechanism source or topic");
 const norm=s=>String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim().replace(/\s+/g," ");
 const claim=norm(spec.claimText),spoken=norm(spokenText);
 if(!claim||!(" "+spoken+" ").includes(" "+claim+" "))throw Error("native mechanism claim is not in this exact spoken beat");
 if(/\b(?:not|never|no evidence|ruled out)\b/i.test(claim))throw Error("negated mechanism illustration is not an affirmative fact");
 const anchors={rock:/\b(?:rock|piece|orange|fell apart|water|sample)\b/i,geology:/\b(?:rock|schist|landslide|hill|dam|engineer)\b/i,macro:/\b(?:rock|landslide|hill|surface|ground)\b/i,entrance:/\b(?:tunnel|exploratory|east side|workers)\b/i,tunnel:/\b(?:tunnel|schist|feet|left open|construction|concrete|exposed)\b/i,exposure:/\b(?:rock|fracture|damage|air|blasting)\b/i};
 if(!anchors[spec.sceneKind].test(claim))throw Error("mechanism scene does not match reviewed claim type");
 // A number in a source is not evidence of the same relationship. Require a
 // compact reviewed excerpt from the cited source for the two supported
 // labels; a same-number scour depth cannot support tunnel length.
 const quote=typeof spec.sourceExcerpt==="string"&&spec.sourceExcerpt.length<=300?norm(spec.sourceExcerpt):"";
 const n30=/\b(?:thirty|30) feet\b/,elapsed=/\b(?:fifteen|15) minutes to (?:an|one|1) hour\b/;
 if(spec.reportedDuration){
  if(spec.sceneKind!=="rock"||!elapsed.test(spoken)||spec.reportedDuration!=="Reported duration: 15–60 minutes")throw Error("rock-test duration label not supported by spoken facts");
  if(!elapsed.test(quote)||!/\b(?:disintegrated|disintegrates|fell apart)\b/.test(quote))throw Error("rock-test duration requires reviewed source relation excerpt");
 }
 if(spec.reportedLength){
  if(spec.sceneKind!=="tunnel"||!n30.test(claim)||!/\btunnel\b/.test(claim)||spec.reportedLength!=="Reported ~30 feet")throw Error("tunnel length label not supported by spoken facts");
  if(!/\btunnel (?:about |approximately )?(?:thirty|30) feet long\b/.test(quote)||/\b(?:not|never|no)\b/.test(quote))throw Error("tunnel length requires reviewed source relation excerpt, not matching number alone");
 }
 for(const [v,max] of [[spec.topic,32],[spec.sourceLabel,48],[spec.heading,35],[spec.subheading,60],[spec.foot,64]])if(v!==undefined&&(typeof v!=="string"||v.length>max||/[\u0000-\u001f]/.test(v)))throw Error("invalid reviewed mechanism display field");
 return {topic:spec.topic,sourceLabel:spec.sourceLabel,heading:spec.heading,subheading:spec.subheading,foot:spec.foot,reportedDuration:spec.reportedDuration,reportedLength:spec.reportedLength,sceneKind:spec.sceneKind,phase:spec.phase};
}
export async function renderMechanismScene({seconds,out,workDir,ffmpeg="ffmpeg",sceneKind,phase,...ctx}){
 const r=await renderNativeSvgSequence({seconds,out,workDir,ffmpeg,frameAt:(at,dur)=>mechanismFrame(at,{kind:sceneKind,phase,start:0,end:dur},ctx)});
 return {...r,width:1080,height:1920,basis:"original conceptual mechanism animation, not surveyed historical reconstruction",ready:false};
}
/** A lower-bound distance label may only use a matching exact spoken phrase
 * and a reviewed source relation with explicit source mile segments. */
export function reviewedArchiveRouteSpec(spec,spokenText){
 if(!spec||spec.template!=="archive-route"||spec.reviewed!==true||typeof spec.claimText!=="string"||typeof spec.sourceExcerpt!=="string"||spec.sourceExcerpt.length>300||!Array.isArray(spec.sourceDistanceParts)||!spec.sourceDistanceParts.length||spec.sourceDistanceParts.length>5||spec.sourceDistanceParts.some(n=>typeof n!=="number"||!Number.isFinite(n)||n<=0))throw Error("reviewed archive route source and distance relation required");
 const route=validateArchiveRoute(spec.route);
 if(spec.sourcePage!==route.sourcePage||spec.sourceLabel!==route.sourceCredit)throw Error("archive route credit does not bind source map");
 const clean=t=>String(t).toLowerCase().replace(/[^a-z0-9. ]+/g," ").replace(/\.(?!\d)/g," ").replace(/\s+/g," ").trim();
 const claim=clean(spec.claimText),spoken=clean(spokenText),quote=clean(spec.sourceExcerpt);
 if(!(" "+spoken+" ").includes(" "+claim+" ")||/\b(?:not|never|less than|no more than)\b/.test(spoken)||/\b(?:not|never|less than|no more than)\b/.test(quote))throw Error("archive route affirmative claim is not in this exact spoken beat/source");
 // Qualitative route: no numeric distance introduced into an unspoken beat.
 if(spec.relation==="valley"||spec.relation==="long-route"){
  const valley=spec.relation==="valley";
  const expected=valley?"santa clara river":"flood had a long way to travel";
  const heading=valley?"THE VALLEY":"THE LONG ROUTE",inset=valley?"From canyon to Santa Clara River":"Downstream toward the Pacific";
  const sum=spec.sourceDistanceParts.reduce((a,b)=>a+b,0);
  if(claim!==expected||route.distanceLabel!==heading||route.insetLabel!==inset||route.heading!=="FLOOD PATH · 1928"||!/\bsan francisquito creek\b/.test(quote)||!/\bsanta clara river\b/.test(quote)||!/\b(?:flood followed|flood traveled)\b/.test(quote)||!/\bto the ocean\b/.test(quote)||sum<=0||new Set(spec.sourceDistanceParts).size!==spec.sourceDistanceParts.length||spec.sourceDistanceParts.some(n=>!(" "+quote+" ").includes(" "+n+" miles "))||!route.labels.some(l=>clean(l.text)==="santa clara river"))throw Error("qualitative route requires reviewed canyon–river–ocean relation and no extra distance label");
  return {route,sourceLabel:spec.sourceLabel,heading:route.heading,relation:spec.relation,reportedMiles:sum,sourceDistanceParts:spec.sourceDistanceParts};
 }
 if(spec.relation!==undefined&&spec.relation!=="numeric-lower-bound")throw Error("unknown archive route relation");
 const m=/^(?:more than|over) ([0-9]+(?:\.[0-9]+)?|[a-z]+) miles$/.exec(claim);
 const lower=m?(/^[0-9]/.test(m[1])?Number(m[1]):SMALL[m[1]]):NaN;
 const sum=spec.sourceDistanceParts.reduce((a,b)=>a+b,0);
 if(!Number.isFinite(lower)||lower<=0||sum<=lower||new Set(spec.sourceDistanceParts).size!==spec.sourceDistanceParts.length||route.distanceLabel!==lower+"+ MILES"||spec.sourceDistanceParts.some(n=>!(" "+quote+" ").includes(" "+n+" miles "))||!/(?:river|creek|route|flood|traveled|followed)/.test(quote))throw Error("archive route lower-bound label not grounded in reviewed spoken distance and source relation");
 return {route,sourceLabel:spec.sourceLabel,heading:route.heading,lowerBoundMiles:lower,reportedMiles:sum,sourceDistanceParts:spec.sourceDistanceParts};
}
/** Reviewed illustrative motion must preserve the specific spoken fact
 * and source's documented relation; never claim likeness or actual footage. */
export function reviewedLayeredIllustrationSpec(spec,spokenText){
 if(!spec||spec.template!=="layered-illustration"||spec.reviewed!==true||typeof spec.claimText!=="string"||typeof spec.sourceExcerpt!=="string"||spec.sourceExcerpt.length>300)throw Error("layered illustration needs reviewed source relation");
 const layer=validateLayeredIllustration(spec.layer);
 if(spec.sourcePage!==layer.sourcePage||spec.sourceLabel!==layer.sourceCredit)throw Error("layered illustration source credit mismatch");
 const norm=s=>String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim().replace(/\s+/g," ");
 const claim=norm(spec.claimText),spoken=norm(spokenText),quote=norm(spec.sourceExcerpt);
 if(!claim||!(" "+spoken+" ").includes(" "+claim+" ")||/\b(?:not|never)\b/.test(claim+" "+quote))throw Error("layered illustration requires exact affirmative spoken source fact");
 if(layer.motionProfile==="floating-roof"&&(!/\bfloating (?:rooftop|roof)\b/.test(claim)||!/\bfloating (?:rooftop|roof)\b/.test(quote)||!/\b(?:refuge|safety|survived|climb|climbed|rode)\b/.test(quote)))throw Error("floating-roof illustration requires exact spoken and reviewed source fact");
 if(layer.motionProfile==="flood-escape"&&(!/\bnearly swept away\b/.test(claim)||!/\b(?:almost washed away|nearly swept away)\b/.test(quote)||!/\bflood\b/.test(quote)))throw Error("escape illustration requires exact near-swept-away source fact");
 return {layer,sourceLabel:spec.sourceLabel,heading:null};
}
export function reviewedIllustratedEventSpec(spec,spokenText){
 if(!spec||spec.template!=="illustrated-event"||spec.reviewed!==true||typeof spec.claimText!=="string"||typeof spec.sourceExcerpt!=="string"||spec.sourceExcerpt.length>300)throw Error("illustrated event requires reviewed fact relation");
 const event=validateIllustratedEvent(spec.event);
 if(spec.sourcePage!==event.sourcePage||spec.sourceLabel!==event.sourceCredit)throw Error("illustrated event source credit mismatch");
 const norm=s=>String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim().replace(/\s+/g," ");
 const claim=norm(spec.claimText),spoken=norm(spokenText),quote=norm(spec.sourceExcerpt);
 if(!claim||!(" "+spoken+" ").includes(" "+claim+" ")||/\b(?:not|never)\b/.test(claim+" "+quote))throw Error("illustrated event needs exact affirmative spoken claim");
 if(event.sceneKind==="power-outage"&&(!/\b(?:lost its power|without power|power failed|power loss)\b/.test(claim)||!/\b(?:without power|lost power|power failure)\b/.test(quote)||!/\bsubstation\b/.test(quote)))throw Error("power interruption requires exact power-loss relation");
 if(event.sceneKind==="warning-call"&&(!/\b(?:first alarm|telephoned the sheriff|called the sheriff)\b/.test(claim)||!/\b(?:first person to sound the alarm|first alarm|call to)\b/.test(quote)||!/\bsheriff\b/.test(quote)))throw Error("warning illustration requires exact alarm-call relation");
 return {event,sourceLabel:spec.sourceLabel,heading:null};
}
/** A separate earthfill mechanism cannot inherit the St. Francis geology.
 * A reviewed source must support internal core erosion and transported soil. */
export function reviewedEarthfillErosionSpec(spec,spokenText){
 if(!spec||spec.template!=="earthfill-erosion"||spec.reviewed!==true||typeof spec.claimText!=="string"||typeof spec.sourceExcerpt!=="string"||spec.sourceExcerpt.length>300||typeof spec.sourceLabel!=="string"||!spec.sourceLabel.trim()||spec.sourceLabel.length>45||typeof spec.sourcePage!=="string")throw Error("reviewed earthfill erosion fact required");
 const u=new URL(spec.sourcePage);if(u.protocol!=="https:"||u.username||u.password)throw Error("earthfill source URL invalid");
 const norm=s=>String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim().replace(/\s+/g," ");
 const claim=norm(spec.claimText),spoken=norm(spokenText),quote=norm(spec.sourceExcerpt);
 if(!claim||!(" "+spoken+" ").includes(" "+claim+" ")||! /\binternal erosion\b/.test(claim)||! /\bcore\b/.test(claim)||(/\b(?:not|never)\b/.test(claim)&&claim!=="the core had not been protected well enough against internal erosion")||! /\binternal erosion\b/.test(quote)||! /\bcore of the dam\b/.test(quote)||! /\beroded soil particles\b/.test(quote)||! /\b(?:finding exits|carried away|transported)\b/.test(quote))throw Error("earthfill internal-erosion source relation does not support the exact spoken core claim");
 return {sourceLabel:spec.sourceLabel,heading:null};
}
export async function renderEarthfillErosion({sourceLabel,seconds,out,workDir,ffmpeg="ffmpeg"}){
 const r=await renderNativeSvgSequence({seconds,out,workDir,ffmpeg,frameAt:at=>earthfillErosionFrame({sourceLabel,seconds,at})});
 return {...r,width:1080,height:1920,ready:false,basis:"Conceptual earthfill erosion and transported soil, not exact failure path, simulation, or surveyed geometry"};
}
/** Verify the literal height measurement and first-fill relation separately;
 * the animated water level is conceptual, not a reconstruction. */
export function reviewedEarthfillFirstFillSpec(spec,spokenText){
 if(!spec||spec.template!=="earthfill-first-fill"||spec.reviewed!==true||!Number.isInteger(spec.heightFeet)||spec.heightFeet<=0||spec.heightFeet>1500||typeof spec.claimText!=="string"||typeof spec.sourceExcerpt!=="string"||spec.sourceExcerpt.length>300||typeof spec.fillingExcerpt!=="string"||spec.fillingExcerpt.length>300||typeof spec.sourceLabel!=="string"||!spec.sourceLabel.trim()||spec.sourceLabel.length>45||typeof spec.sourcePage!=="string"||typeof spec.fillingPage!=="string")throw Error("reviewed earthfill height and first-fill facts required");
 for(const v of [spec.sourcePage,spec.fillingPage]){const u=new URL(v);if(u.protocol!=="https:"||u.username||u.password)throw Error("earthfill first-fill source URL invalid");}
 const norm=s=>String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim().replace(/\s+/g," ");
 const claim=norm(spec.claimText),spoken=norm(spokenText),quote=norm(spec.sourceExcerpt),fill=norm(spec.fillingExcerpt),h=String(spec.heightFeet);
 if(!claim||!(" "+spoken+" ").includes(" "+claim+" ")||!new RegExp("\\b"+h+" feet tall\\b").test(claim)||! /\b(?:being filled for the very first time|first fill)\b/.test(claim)||!new RegExp("\\b"+h+" (?:ft|feet) above the riverbed\\b").test(quote)||! /\bearthfill (?:structure|dam)\b/.test(quote)||! /\bfailed during its first fill\b/.test(fill)||/\b(?:not|never)\b/.test(claim+" "+quote+" "+fill))throw Error("earthfill height or first-fill source relation does not match exact spoken facts");
 return {heightFeet:spec.heightFeet,sourceLabel:spec.sourceLabel,heading:null,fillingPage:spec.fillingPage};
}
export async function renderEarthfillFirstFill({heightFeet,sourceLabel,seconds,out,workDir,ffmpeg="ffmpeg"}){
 const r=await renderNativeSvgSequence({seconds,out,workDir,ffmpeg,frameAt:at=>earthfillFirstFillFrame({heightFeet,sourceLabel,seconds,at})});
 return {...r,width:1080,height:1920,ready:false,basis:"Reviewed literal height, conceptual water level and rate; not surveyed geometry"};
}
/** An opportunity to warn downstream residents is not an exact alert route,
 * measured propagation speed or a claim about lives saved. */
export function reviewedWarningOpportunitySpec(spec,spokenText){
 if(!spec||spec.template!=="warning-opportunity"||spec.reviewed!==true||typeof spec.claimText!=="string"||typeof spec.sourceExcerpt!=="string"||spec.sourceExcerpt.length>300||typeof spec.sourceLabel!=="string"||!spec.sourceLabel.trim()||spec.sourceLabel.length>45||typeof spec.sourcePage!=="string")throw Error("reviewed downstream warning fact required");
 const u=new URL(spec.sourcePage);if(u.protocol!=="https:"||u.username||u.password)throw Error("warning source URL invalid");
 const norm=s=>String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim().replace(/\s+/g," ");
 const claim=norm(spec.claimText),spoken=norm(spokenText),quote=norm(spec.sourceExcerpt);
 if(!claim||!(" "+spoken+" ").includes(" "+claim+" ")||! /\bpeople downstream\b/.test(claim)||! /\btime\b/.test(claim)||(/\b(?:not|never|no)\b/.test(claim)&&claim!=="that gave the people downstream something the canyon never had time")||! /\b(?:calling|called) residents\b/.test(quote)||! /\bwarn them about the impending flood\b/.test(quote)||/\b(?:not|never|no)\b/.test(quote))throw Error("downstream warning source does not support the exact spoken opportunity");
 return {sourceLabel:spec.sourceLabel,heading:null};
}
export async function renderWarningOpportunity({sourceLabel,seconds,out,workDir,ffmpeg="ffmpeg"}){
 const r=await renderNativeSvgSequence({seconds,out,workDir,ffmpeg,frameAt:at=>warningOpportunityFrame({sourceLabel,seconds,at})});
 return {...r,width:1080,height:1920,ready:false,basis:"Symbolic warning opportunity, not actual warning route, travel time or an exact lives-saved claim"};
}
/**
 * Materialize an explicitly reviewed native graphic beat before normal asset
 * validation. No network source is contacted. The output is an original silent
 * visual; the source URL is credit evidence, not an external instruction.
 */
/** Conservative authored-action fraction. A camera push after a symbolic
 * event has resolved does not earn native motion coverage. Pixel checks and
 * audience/source review remain independent of this authored fraction. */
export function nativeMeaningfulMotionShare(template,spec,seconds){
 if(!Number.isFinite(seconds)||seconds<=0)return 0;
 if(template==="archive-route")return Math.max(0,Math.min(1,(seconds-.65)/seconds));
 if(template==="earthfill-erosion")return .60;
 if(template==="earthfill-first-fill")return .72;
 if(template==="warning-opportunity")return .70;
 if(template==="illustrated-event")return spec?.event?.sceneKind==="power-outage"?.36:spec?.event?.sceneKind==="warning-call"?.45:0;
 if(["volume-comparison","mechanism-scene","layered-illustration"].includes(template))return 1;
 return 0;
}
const materializedMotion=new WeakMap();
/** In-process evidence only. Caller-supplied JSON cannot claim native credit. */
export function verifiedNativeMotion(beat){const r=materializedMotion.get(beat);return r&&r.sha256===beat.sha256&&r.key===beat.generatedNative?.key?r.motionShare:null;}
export async function materializeNativeBeat(beat,{spokenText,assetRoot,workDir,ffmpeg="ffmpeg",id,index}){
 if(!beat.nativeGraphic)return beat;
 if(beat.kind!=="graphic"||!/^short-[123]$/.test(id)||!Number.isInteger(index)||index<0||index>29)throw Error("invalid native graphic beat identity");
 const template=beat.nativeGraphic.template;
 const spec=template==="volume-comparison"?reviewedVolumeSpec(beat.nativeGraphic,spokenText):template==="archive-route"?reviewedArchiveRouteSpec(beat.nativeGraphic,spokenText):template==="layered-illustration"?reviewedLayeredIllustrationSpec(beat.nativeGraphic,spokenText):template==="illustrated-event"?reviewedIllustratedEventSpec(beat.nativeGraphic,spokenText):template==="earthfill-erosion"?reviewedEarthfillErosionSpec(beat.nativeGraphic,spokenText):template==="earthfill-first-fill"?reviewedEarthfillFirstFillSpec(beat.nativeGraphic,spokenText):template==="warning-opportunity"?reviewedWarningOpportunitySpec(beat.nativeGraphic,spokenText):reviewedMechanismSpec(beat.nativeGraphic,spokenText),seconds=(Math.round(beat.end*30)-Math.round(beat.start*30))/30;
 mkdirSync(assetRoot,{recursive:true});if(lstatSync(assetRoot).isSymbolicLink())throw Error("native media root may not be a symlink");
 if(template==="archive-route")await assertArchiveRouteSource(spec.route,{assetRoot});
 if(template==="layered-illustration")await assertLayeredIllustrationSources(spec.layer,{assetRoot,ffmpeg});
 if(template==="illustrated-event")await assertIllustratedEventSource(spec.event,{assetRoot});
 const meaningfulMotionShare=nativeMeaningfulMotionShare(template,spec,seconds);
 const key=createHash("sha256").update(JSON.stringify({template,...spec,seconds,version:template==="warning-opportunity"?6:5})).digest("hex").slice(0,20),name="native-"+(template==="volume-comparison"?"volume":template==="archive-route"?"archive-route":template==="layered-illustration"?"layered-illustration":template==="illustrated-event"?"illustrated-event":template==="earthfill-erosion"?"earthfill-erosion":template==="earthfill-first-fill"?"earthfill-first-fill":template==="warning-opportunity"?"warning-opportunity":"mechanism")+"-"+key+".mp4",out=join(assetRoot,name),receipt=out+".verified.json";
 // Never bless an arbitrary pre-existing file as our original graphic. An
 // exact sidecar+digest must survive, otherwise stop rather than overwrite.
 const had=existsSync(out);
 if(had){
   if(!existsSync(receipt)||lstatSync(out).isSymbolicLink()||lstatSync(receipt).isSymbolicLink())throw Error("unverified native graphic cache");
 }else if(template==="archive-route"){
   const proof=await renderReviewedArchiveRoute(spec.route,{assetRoot,workDir:join(workDir,"native-"+key),seconds,ffmpeg});copyFileSync(proof.file,out);
 }else if(template==="layered-illustration"){
   const proof=await renderReviewedLayeredIllustration(spec.layer,{assetRoot,workDir:join(workDir,"native-"+key),seconds,ffmpeg});copyFileSync(proof.file,out);
 }else if(template==="illustrated-event"){
   const proof=await renderReviewedIllustratedEvent(spec.event,{assetRoot,workDir:join(workDir,"native-"+key),seconds,ffmpeg});copyFileSync(proof.file,out);
 }else await (template==="volume-comparison"?renderVolumeComparison:template==="earthfill-erosion"?renderEarthfillErosion:template==="earthfill-first-fill"?renderEarthfillFirstFill:template==="warning-opportunity"?renderWarningOpportunity:renderMechanismScene)({...spec,seconds,out,workDir:join(workDir,"native-"+key),ffmpeg});
 const hash=createHash("sha256");for await(const chunk of createReadStream(out))hash.update(chunk);
 const digest=hash.digest("hex");
 if(had){
  const old=JSON.parse(readFileSync(receipt,"utf8"));if(old.key!==key||old.sha256!==digest||old.meaningfulMotionShare!==meaningfulMotionShare)throw Error("native graphic cache digest or motion receipt mismatch");
 }else writeFileSync(receipt,JSON.stringify({key,sha256:digest,meaningfulMotionShare}));
 const materialized={...beat,generatedNative:{template,key,heading:spec.heading??null,meaningfulMotionShare},asset:name,sha256:digest,sourceIn:0,sourceTitle:template==="volume-comparison"?"Original native volume comparison":template==="archive-route"?spec.route.sourceTitle:template==="layered-illustration"?"Original layered illustration":template==="illustrated-event"?"Original illustrated event annotation":template==="earthfill-erosion"?"Original earthfill erosion cutaway":template==="earthfill-first-fill"?"Original earthfill first-fill illustration":template==="warning-opportunity"?"Original conceptual warning opportunity":"Original native mechanism schematic",
  sourcePage:beat.nativeGraphic.sourcePage,credit:spec.sourceLabel,licence:template==="archive-route"?spec.route.licence:["layered-illustration","illustrated-event"].includes(template)?"Original illustration review":"Original graphic / cited data",label:template==="volume-comparison"?"ILLUSTRATIVE VOLUME":template==="archive-route"?"ARCHIVAL ROUTE":template==="layered-illustration"?"LAYERED ILLUSTRATION":template==="illustrated-event"?"ILLUSTRATED EVENT":template==="earthfill-erosion"?"ILLUSTRATIVE CUTAWAY":template==="earthfill-first-fill"?"ILLUSTRATIVE HEIGHT AND FILL":template==="warning-opportunity"?"CONCEPTUAL WARNING OPPORTUNITY":"ILLUSTRATIVE MECHANISM",
  graphicFact:beat.nativeGraphic.claimText,graphicBasis:template==="volume-comparison"?"Mathematical US gallon volume comparison, not historical footage":template==="archive-route"?"Approximate reviewed historic-map route annotation, not a flood simulation":template==="layered-illustration"?"Independent illustrative foreground and water motion; not actual footage or physical simulation":template==="illustrated-event"?"Symbolic animated event relation over original illustration, not actual footage or surveyed utility network":template==="earthfill-erosion"?"Conceptual earthfill core erosion and transported soil, not exact historical geometry or flow":template==="earthfill-first-fill"?"Reviewed measured height above riverbed, conceptual water level and filling rate":template==="warning-opportunity"?"Symbolic warning opportunity, not exact historical warning routes, timing or lives saved":"Conceptual reviewed mechanism schematic, not historical footage",review:"Explicit reviewed source fact and exact spoken claim; release not established"};
 materializedMotion.set(materialized,{sha256:digest,key,motionShare:meaningfulMotionShare});
 return materialized;
}

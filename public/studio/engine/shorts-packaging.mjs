/** Source-bound Shorts title/cover proposal. This is a reviewed editorial
 * receipt, not an automatic semantic/viral predictor or publication approval.
 * Pure, browser-safe: no local files, external calls, or model inference. */
import {wordsOf,sentences} from "./shorts-pick.mjs";
import {ACCUSATION,VIEW_PROMISE,CLICKBAIT,titleCheck} from "./upload-kit.mjs";
/** @param {unknown} x @param {number} n */
const valid=(x,n)=>typeof x==="string"&&x===x.trim()&&x.length>0&&x.length<=n&&!/[\u0000-\u001f\u007f{}\\]|(?:https?:\/\/|file:\/\/|\/workspace\/|\/home\/runner\/|\bBearer\b|ticket=|sk-[A-Za-z0-9]{10,})/i.test(x);
/** @param {unknown} v */
const norm=v=>String(v??"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim().split(/\s+/).filter(Boolean);
/** @param {unknown} a @param {unknown} b */
const has=(a,b)=>{const n=norm(a),h=norm(b);return n.length>0&&h.some((_,i)=>n.every((x,j)=>h[i+j]===x));};
/** @param {unknown} v */
const page=v=>{if(typeof v!=="string"||v.length>500)return false;try{const u=new URL(v);return u.protocol==="https:"&&!u.username&&!u.password&&!u.searchParams.has("ticket")&&!u.searchParams.has("token");}catch{return false;}};
/** Toll-only lines are stakes in context, not a title promising a specific story. @param {string} s */
export function genericTollTitle(s){return /^(?:(?:at least|more than|up to|over|about|around|nearly)\s+)?(?:(?:\d[\d,.]*|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|hundreds|thousand|thousands|million|millions|and)\s+)+(?:people|persons|lives|workers|residents|victims|passengers|children|men|women)\s+(?:died|were killed|lost their lives|were dead)\.?$/i.test(s.trim());}
/** @param {any} r @param {{topic?:unknown,start?:number,end?:number,rawWords?:any,beats?:any[]}} o */
export function validateShortPackaging(r,o){
 const unavailable=(/** @type {string} */reason)=>({status:"unreviewed",ready:false,reason});
 if(!r)return unavailable("No source-reviewed title/cover proposal");
 if(r.version!==1||r.reviewed!==true||!valid(r.subject,32)||!valid(r.phrase,50)||!valid(r.openingAnchor,100)||!valid(r.answerAnchor,150)||!page(r.topicSourcePage)||!page(r.phraseSourcePage)||!Number.isFinite(r.coverFrame)||!Number.isInteger(r.coverFrame))return unavailable("Invalid reviewed title fields");
 const topic=String(o.topic??""),start=Number(o.start),end=Number(o.end),words=wordsOf(o.rawWords??{}).filter(w=>w.start>=start-.04&&w.end<=end+.04),beats=o.beats;
 if(o.rawWords?.estimated!==false||!Number.isFinite(start)||!Number.isFinite(end)||end<=start||!words.length||!Array.isArray(beats)||!beats.length||!has(r.subject,topic)||!valid(topic,40))return unavailable("Title requires measured source, exact topic and reviewed visual evidence");
 // Cover must show the same verified source as the opening, within the first second.
 if(!["photo","video"].includes(beats[0].kind)||r.coverFrame<0||r.coverFrame>=30||r.coverFrame>=Math.round(Number(beats[0].end)*30)||beats[0].sourcePage!==r.topicSourcePage)return unavailable("Cover frame and topic must bind the actual first reviewed scene");
 const text=(/** @type {typeof words} */ w)=>w.map(x=>x.text).join(" ");
 const open=text(words.filter(w=>w.end<=start+3.04)),last=text(words.filter(w=>w.start>=end-12-.04));
 if(norm(r.openingAnchor).length<3||norm(r.answerAnchor).length<3||!has(r.openingAnchor,open)||!has(r.answerAnchor,last))return unavailable("Opening and answer anchors must occur in the actual beginning and ending");
 const ss=sentences(words).filter(s=>s.end>start+(end-start)*.35&&has(r.phrase,s.text));
 const s=ss.find(s=>beats.some(b=>b.sourcePage===r.phraseSourcePage&&Number(b.start)+start<s.end+.04&&Number(b.end)+start>s.start-.04&&(has(b.anchor,r.phrase)||has(r.phrase,b.anchor))));
 if(!s)return unavailable("Title turn phrase must be verbatim and bind a reviewed source scene");
 const phrase=String(r.phrase).replace(/[.!?…]+$/,"").trim();
 if(!phrase||genericTollTitle(phrase)||norm(phrase).length<2||norm(phrase).length>6||/^(?:it|this|that|they|he|she|and|but|so|then|because)\b/i.test(phrase))return unavailable("Title phrase is generic or depends on missing context");
 // A selected fragment may not strip a negation or qualification from its sentence.
 if(norm(phrase).join(" ")!==norm(s.text).join(" ")&&/\b(?:not|never|no|neither|allegedly|perhaps|might|could|uncertain|credited|reported|estimated|possibly)\b/i.test(s.text)&&r.phraseKind!=="named-event")return unavailable("Title fragment would remove a qualification");
 // Named-event fragments may be short noun phrases, but cannot assert a person, causal action, or certainty removed from a quote.
 if(r.phraseKind==="named-event"&&(/\b(?:not|never|no|neither|allegedly|perhaps|might|could|uncertain|possibly)\b/i.test(s.text)||!/^(?:the|a|an) [a-z][a-z -]{2,40}$/i.test(phrase)||/\b(?:caused|killed|saved|proved|failed|was|were|is|are|did|had|will|would|must|never|not)\b/i.test(phrase)))return unavailable("Named-event title phrase must be a short non-assertive noun phrase");
 if(!["named-event","complete-sentence"].includes(r.phraseKind)||r.phraseKind==="complete-sentence"&&norm(phrase).join(" ")!==norm(s.text).join(" "))return unavailable("Use a complete spoken turn or an explicit event name");
 const title=String(r.subject)+": "+phrase;
 // The topic is visibly rendered over the first source for this reviewed proposal;
 // the subject in the title is therefore paid by the opening, not by late narration.
 if(!valid(title,70)||ACCUSATION.test(title)||VIEW_PROMISE.test(title)||CLICKBAIT.test(title)||!titleCheck(title,{opening:topic+" "+open,stake:r.openingAnchor}).ok)return unavailable("Title fails bounded documentary packaging rules");
 return {version:1,reviewed:true,status:"source-bound-review",ready:false,subject:r.subject,phrase:r.phrase,phraseKind:r.phraseKind,openingAnchor:r.openingAnchor,answerAnchor:r.answerAnchor,topicSourcePage:r.topicSourcePage,phraseSourcePage:r.phraseSourcePage,coverFrame:r.coverFrame,title,topic,basis:"reviewed subject and exact spoken turn; source and audience approval still required"};
}

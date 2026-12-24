/** Narration-only Shorts upload metadata. Pure, bounded and shared by runner,
 * Worker and UI. Never carries raw diagnostics, file paths or tickets. */
import { wordsOf, sentences, strongWords } from "./shorts-pick.mjs";
import { descriptionHook, rankTitles, tagsFor } from "./packaging.mjs";
import { titleCheck, ACCUSATION, VIEW_PROMISE, CLICKBAIT } from "./upload-kit.mjs";

export const SHORT_IDS = Object.freeze(["short-1","short-2","short-3"]);
const DIMENSIONS = Object.freeze(["grab","hook","story","pictures","framing","motion","captions","sound","ending","length","flash"]);
const CHECKS = new Set(["opening-pixels","opening-motion-proxy","hook-words","hook-pixels","standalone-voice-hook","setup-turn-payoff","general-audience-review","picture-fit-variety","portrait-format","premium-portrait","crop-fallback","subject-bars","video-stream-coverage","black-intervals","freeze-intervals","dark-flat-flags","source-holds","premium-motion-floor","reference-word-events","phone-safe-pixels","audio-stream-coverage","integrated-lufs","true-peak","voice-clarity","loop-proxy","duration","container-span","flash"]);

/** @param {unknown} v @param {number} max */
function safeText(v,max){
  if(typeof v!=="string")return "";
  const text=v.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g," ").trim();
  // The report is not a place for a signed URL, credential, local path or raw stderr.
  if(/(?:[?&]ticket=|\bBearer\s+[A-Za-z0-9._-]+|file:\/\/|\/workspace\/|\/home\/runner\/|sk-[A-Za-z0-9]{12,}|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/i.test(text))return "";
  return text.slice(0,max);
}
/** @param {unknown} x */
const scoreValue=x=>typeof x==="number"&&Number.isFinite(x)&&x>=0&&x<=10?x:null;
/** @param {unknown} x */
const secondsValue=x=>typeof x==="number"&&Number.isFinite(x)&&x>0&&x<=60.5?x:null;

/** A genuine Short title must be paid by its own words, never a film-wide
 * title pasted into every Short. Missing measured transcript => no kit.
 * @param {{start?:number,end?:number,hook?:string}} row @param {any} rawWords
 * @param {any} filmKit
 */
export function makeShortKit(row,rawWords,filmKit){
  const empty={title:"",description:"",hashtags:[],basis:"source words unavailable"};
  if(rawWords?.estimated!==false||!Number.isFinite(row?.start)||!Number.isFinite(row?.end)||!(Number(row.end)>Number(row.start)))return empty;
  const start=Number(row.start),end=Number(row.end);
  const inside=wordsOf(rawWords).filter(w=>w.start>=start-.001&&w.end<=end+.001);
  if(!inside.length)return empty;
  const spoken=inside.map(w=>w.text).join(" ");
  const first=inside.filter(w=>w.end<=start+30).map(w=>w.text).join(" ");
  // Use complete spoken sentence candidates (no invented claim or chopped quantity).
  const sents=sentences(inside).filter(s=>/[.!?…]["'”’)]?$/.test(s.text)&&s.end<=start+30);
  const candidates=sents.map(s=>s.text.trim().replace(/[.!…]+$/,"")).filter(t=>safeText(t,60)===t&&!ACCUSATION.test(t)&&!VIEW_PROMISE.test(t)&&!CLICKBAIT.test(t)&&! /^(?:it|this|that|they|he|she|and|but|so|then|both|each|another|because)\b/i.test(t));
  // The existing film-title checker may decline every line. An empty title is
  // safer than a synthetic promise. Rank using existing packaging rules.
  const valid=candidates.filter(t=>titleCheck(t,{opening:first,stake:strongWords(t).length?t:undefined}).ok);
  const title=rankTitles(valid,{narration:spoken}).ranked[0]?.title??"";
  // Reuse the existing two-sentence description formatter, but don't clip
  // a qualification halfway through. If a sentence is too long, leave it out.
  const intro=sentences(inside).map(s=>s.text.trim()).filter(t=>/[.!?…]["'”’)]?$/.test(t)&&t.length<=150&&safeText(t,150)===t&&!ACCUSATION.test(t)&&!VIEW_PROMISE.test(t)&&!CLICKBAIT.test(t)).slice(0,2).join(" ");
  const desc=descriptionHook([{narration:intro}]).hook;
  const lower=spoken.toLowerCase();
  const saidTags=(Array.isArray(filmKit?.tags)?filmKit.tags:[]).filter((/** @type {any} */ t)=>typeof t==="string"&&t.length>=3&&t.length<=40&&lower.includes(t.toLowerCase())&&safeText(t,40)===t);
  const tags=tagsFor(saidTags[0]??"",saidTags.slice(1),2);
  const hashtags=[...new Set(["#Shorts",...tags.map(t=>"#"+t.replace(/[^a-z0-9]/gi,""))])].filter(t=>/^#[A-Za-z0-9]{2,40}$/.test(t)).slice(0,3);
  return {title,description:desc,hashtags,basis:"verbatim source-film measured ASR, title requires review"};
}

/** @param {any} q */
function cleanQuality(q){
  const source=Array.isArray(q?.dimensions)?q.dimensions:[];
  const dimensions=DIMENSIONS.map(id=>{const hits=source.filter((/** @type {any} */ d)=>d?.id===id);return{id,score:hits.length===1?scoreValue(hits[0].score):null};});
  const failures=[...new Set((Array.isArray(q?.failedChecks)?q.failedChecks:[]).filter((/** @type {any} */ k)=>typeof k==="string"&&CHECKS.has(k)))];
  const unknown=[...new Set((Array.isArray(q?.unknownChecks)?q.unknownChecks:[]).filter((/** @type {any} */ k)=>typeof k==="string"&&CHECKS.has(k)))];
  const score=scoreValue(q?.score);
  const calibrated=q?.calibration==="passed"||q?.calibration?.status==="passed"||q?.calibrated===true;
  // An absent check list, score or dimension never becomes a release pass.
  const ready=q?.ready===true&&calibrated&&score!==null&&score>=8&&source.length===DIMENSIONS.length&&dimensions.every(d=>d.score!==null&&d.score>=7)&&Array.isArray(q?.failedChecks)&&q.failedChecks.length===0&&Array.isArray(q?.unknownChecks)&&q.unknownChecks.length===0;
  return {score,calibrated,ready,dimensions,failedChecks:failures,unknownChecks:unknown,
    reason:ready?"quality-pass":failures.length?"quality-check-failed":(score!==null&&score<7)||dimensions.some(d=>d.score!==null&&d.score<7)?"below-minimum":score===null?"quality-unmeasured":!calibrated?"calibration-pending":"quality-incomplete"};
}

/**
 * Sanitize only fixed Short slots, not a runner-supplied path, URL, stderr or
 * raw movie report. Old delivery records without this array remain unchanged.
 * @param {unknown} raw
 */
export function cleanShortDetails(raw){
  if(!Array.isArray(raw))return null;
  return SHORT_IDS.map(id=>{
    const hits=raw.filter(r=>r?.id===id);
    const r=hits.length===1?hits[0]:null;
    const state=["delivered","upload-refused","render-failed","file-missing","not-made"].includes(r?.state)?r.state:"not-made";
    const q=cleanQuality(r?.quality);
    const kit=r?.kit;
    // Recheck readiness even if the upstream summary says true.
    return {id,name:id+".mp4",state,seconds:secondsValue(r?.seconds),quality:{...q,ready:state==="delivered"&&q.ready},
      kit:{title:safeText(kit?.title,70),description:safeText(kit?.description,350),
        hashtags:[...new Set((Array.isArray(kit?.hashtags)?kit.hashtags:[]).filter((/** @type {any} */ t)=>typeof t==="string"&&/^#[A-Za-z0-9]{2,40}$/.test(t)))].slice(0,3),
        basis:kit?.basis==="verbatim source-film measured ASR, title requires review"?kit.basis:"source words unavailable"}};
  });
}

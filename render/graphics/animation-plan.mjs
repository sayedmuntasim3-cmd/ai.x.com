import {reviewVoice} from "./voice-router.mjs";
import { resolveWalkwayCards } from "./walkway-cards.mjs";
import { sectionFits, sectionAction } from "./sections.mjs";
import {planExplanations,sectionKinds} from "./explanation-plan.mjs";
import {directCamera} from "./direction.mjs";
import { relation } from "./relations.mjs";
// Run once on the complete voice timeline, before it is split for rendering.
// All times are seconds on the original track. No external calls or project IDs.
import { directScenes, hasSimulation, inOpening } from "./voice-scenes.mjs";
import { composeMechanism } from "./compose-mechanism.mjs";
import { graphicFor } from "./from-shot.mjs";
import { damLine, mechanismPresetFor, presetSpec } from "./motion-kit.mjs";

const duration = v => Math.max(0, Number(v.end)-Number(v.start)) || 0;
const protectedShot = v => v.moment || v.map || v.chart || v.counter || v.highlight ||
  v.chapterTitle || v.split?.length || v.style==="paper" || v.frame==="print" ||
  (v.timed && !v.held && v.shotType!=="kinetic-type") || v.owner || v.locked || v.illustration || v.graphic || v.kit ||
  /^(title|quote|document|stat|timeline|datestamp|map|chart|photo-designed|mechanism)$/.test(v.shotType);
// A voice film times every shot, so "timed" kept a repeated photograph under almost every line that explains the dam. A cutaway may take a
// card or a picture there; never the owner's picture, the event's own moving film, a designed moment, a map, a number or a quoted page.
const eventFilm = v => v.type==="clip" && !v.still && !v.held && /(archive\.org|nasa\.gov|wikimedia\.org|dvidshub\.net|loc\.gov|archives\.gov|usgs\.gov|usbr\.gov)/i.test(`${v.url??""} ${v.sourcePageUrl??""}`);
const keepsFromCutaway = v => v.moment || v.map || v.chart || v.counter || v.highlight || v.chapterTitle || v.split?.length || v.style==="paper" ||
  v.frame==="print" || v.owner || v.locked || v.illustration || v.graphic || v.kit || v.coldOpen || /owner/i.test(String(v.licence??"")) || eventFilm(v) ||
  /^(title|quote|document|stat|timeline|datestamp|map|chart|photo-designed|mechanism)$/.test(v.shotType) || !/^(card|clip)$/.test(v.type);
/** One cutaway is seen at most this often in a film. */
const CUTAWAY_USES = 3;
const diagram = v => v?.type==="card" && (v.graphic?.template==="mechanism" || v.shotType==="diagram");
const graphic = v => v && (v.map || v.chart || v.graphic || diagram(v));
const engineering = /\b(buckl\w*|shear\w*|fractur\w*|ruptur\w*|corrod\w*|weld\w*|overload\w*|vibrat\w*|resonance|liquefaction|cavitation|delaminat\w*|settlement|erosion|scour\w*|overtopp\w*|deflect\w*|pressuri[sz]\w*|torsion\w*|excavat\w*|reinforc\w*|tension\w*|torque|cutterhead|load path|crack\w*|seepage)\b/i;
// A short list of distinctive phrases, not broad keyword-only rules. A generic
// mention of water, wind, a spillway or a foundation does not explain a process.
const distinctive = /\b(pier scour|scour(?:ed|ing)? (?:around|at|under)|torsional flutter|punching shear|internal erosion|overtopped the (?:dam|crest|embankment)|rebar corrosion|gusset plates? (?:buckled|failed|bent)|eyebar crack|climbing formwork|tunnel boring machine|cutterhead|spillway headcut)\b/i;
const negative = /\b(no|not|never|without|if|may|might|could|would|prevent\w*|ruled out|risk of|failed to|recommend\w*|planned|alleged|rumou?r(?:s|ed)?|suspected|believed|designed to)\b|n['’]t\b|\?/i;

function speech(v, captions) {
  const chunks=[], words=[];
  for (const c of captions) {
    if (!(c.end>v.start && c.start<v.end)) continue;
    if (c.words?.length) {
      for (const w of c.words) if (w.start>=v.start && w.start<v.end) {
        words.push(w);
        chunks.push(w.text);
      }
    } else if ((c.start+c.end)/2>=v.start && (c.start+c.end)/2<v.end) chunks.push(c.text);
  }
  return {words,text:chunks.join(" ").trim() || v.said || (v.type==="card"?v.text:"") || ""};
}

function candidate(v,captions) {
  const {words,text}=speech(v,captions);
  // Do not lose a preceding denial when a word-level caption straddles a cut.
  const context=captions.filter(c=>c.start<v.start && c.end>v.start-.8).map(c=>c.text).join(" ").split(/[.!?]/).pop();
  // An earth dam's own parts, drawn as a cutaway. It reads its own denials: "would be made of", "if water moves" still explain the part.
  const cut=damLine(text,{topic:v.filmTopic}) || (v.said && v.said!==text ? damLine(v.said,{topic:v.filmTopic}) : null);
  if (cut) return {template:"mechanism",preset:cut,data:presetSpec(cut),signature:cut,cutaway:true,evidence:text.slice(0,160)};
  if (negative.test(context+" "+text)) return null;
  if (/\b(courts\b.*settlement|court|lawsuit|settlement agreement|heard|testimony|allegations?)\b/i.test(text)) return null;
  const composed=relation(text) || composeMechanism(text);
  if (composed) {
    const word=words.find(w=>String(w.text).toLowerCase().replace(/[^a-z]/g,"")===composed.verb);
    if (word) composed.data.actionAt=word.start-v.start;
    return composed;
  }
  if (/\bscoured\b/i.test(text) && /\bpiers?\b/i.test(text) || distinctive.test(text) || /\bpiping\b/i.test(text)) {
    const preset=mechanismPresetFor(text,{topic:v.filmTopic});
    if (preset) {
      const data=presetSpec(preset);
      if (data.section==="pier" || data.section==="shield") {
        const action=sectionAction(data.section,text);
        if (!action) return null;
        const word=words.find(w=>String(w.text).toLowerCase()===action);
        if (word) data.actionAt=word.start-v.start;
      }
      return {template:"mechanism",preset,data,signature:preset,...(data.section?{cutaway:true}:{}),evidence:text.slice(0,160)};
    }
  }
  return engineering.test(text) || v.shotType==="diagram" ? {evidence:text.slice(0,160)} : null;
}

// A short spoken name can carry two stages when the cause is heard at the
// start. Do not accelerate four captions into a short slot.
function briefErosion(v, captions, g, built) {
  if (g.preset!=="piping-tunnel" || built!=="earth-dam" || duration(v)<2.5 || v.visualPlan) return false;
  const {text,words}=speech(v,captions);
  if (!/^(?:piping[.,:]?\s+)?internal erosion[.!]?$/i.test(text) || !words.length) return false;
  const cue=words[0].start-v.start;
  if (!(cue>=0 && cue<=.35 && words.at(-1).start<=v.end-.55)) return false;
  // Keep the signature for the repeat budget. A preset would be expanded
  // back into four steps by graphicFor, so deliver the composed data directly.
  const {data}=g;
  data.section="pipe-brief";
  data.steps=["Water seeps in","Soil washes out"];
  for (const part of data.parts) if (part.step>0) part.step=1;
  return true;
}

// A plain narration lead-in and its answer can share one canvas. Keep the
// first half intact until the answer is spoken. No image or cut is borrowed.
function erosionLead(video,i,captions,decisions) {
  const lead=video[i-1], v=video[i];
  if (lead?.type!=="card" || lead.shotType!=="kinetic-type" || !lead.scene || lead.scene!==v.scene ||
      keepsFromCutaway(lead) || lead.url || lead.backdrop || lead.visualPlan || lead.title || lead.chip ||
      lead.source || lead.credit || lead.sound || lead.sfx || lead.punchIns?.length || lead.shakes?.length || v.transition || v.sound || v.sfx || inOpening(lead,video) ||
      decisions.some(d=>d.id===lead.id) || video[i-2]?.type!=="clip" || video[i+2]?.type!=="clip") return;
  if (lead.end!==v.start || !Number.isInteger(lead.frames) || !Number.isInteger(v.frames) ||
      lead.frames<=0 || v.frames<=0 || Math.abs(duration(lead)-duration(v))>.1 || v.end-lead.start>6) return;
  const before=speech(lead,captions);
  if (!/\b(?:same (?:thing|cause|conclusion|answer)|one (?:thing|cause|answer)|the cause|the answer)[.:!]?$/i.test(before.text)) return;
  if (!before.words.length || negative.test(before.text) || /[0-9“”"]/.test(before.text) || engineering.test(before.text)) return;
  return lead;
}

export function planAnimations(t,level) {
  const decisions=resolveWalkwayCards(t,graphicFor,speech);
  decisions.push(...directScenes(t,level));
  const video=t.video??[], captions=t.captions??[];
  const total=video.reduce((n,v)=>n+duration(v),0);
  let occupied=video.filter(graphic).reduce((n,v)=>n+duration(v),0);

  const uses = new Map();
  for(const v of video) {
    const key=v.graphic?.signature || v.graphic?.preset;
    if (key) uses.set(key,[...(uses.get(key)??[]),v.start]);
  }
  for (let i=0;i<video.length;i++) {
    const v=video[i];
    if (v.type==="black" || v.graphic?.template==="mechanism") continue;
    if (inOpening(v,video) && !diagram(v)) continue;
    // Some canonical map cards arrive tagged as diagrams. Use their
    // existing coordinates instead of interpreting place names as mechanisms.
    if(v.type==="card" && v.shotType==="diagram" && v.map && !v.graphic &&
       !v.owner && !v.locked && !v.chapterTitle && !v.split?.length &&
       Math.abs(v.map.lat)<=90 && Math.abs(v.map.lon)<=180){
      const map=graphicFor({...v,shotType:"map",map:{...v.map,label:v.text||v.map.label}});
      if(map?.template==="geomap" && duration(v)>=2.5){
        video[i]={...v,graphic:{...map,signature:"geomap"},animationPlanned:true,animationPhase:3};
        decisions.push({id:v.id,start:v.start,end:v.end,reason:"added",signature:"geomap"});
        continue;
      }
    }
    if(diagram(v)){
      const existing=graphicFor(v);
      if(existing && existing.template!=="kinetic"){
        decisions.push({id:v.id,start:v.start,end:v.end,reason:"existing",signature:existing.template});
        continue;
      }
    }
    const g=candidate(v,captions);
    if (!g) continue;
    const row={id:v.id,start:v.start,end:v.end,evidence:g.evidence,...(g.signature?{signature:g.signature}:{})};
    const skip=reason=>decisions.push({...row,reason});
    if (!g.data) { skip("unresolved"); continue; }
    // Two plain boxes and an arrow explain nothing: a picture of the thing always says more.
    if (v.url && /^(Vertical|Lateral) movement$/.test(g.data.title)) { skip("bare"); continue; }
    const built=t.structure??t.visualPlan?.structure;
    if (!sectionFits(g.data.section,built)) { skip("other structure"); continue; }
    // The same list the explanation pass reads: a preset or view named there is untrue for this structure.
    if ([g.preset,g.signature,g.data.sectionView].some(name=>name && t.visualPlan?.never?.includes(name))) { skip("untrue here"); continue; }
    if (g.cutaway ? keepsFromCutaway(v) : protectedShot(v) || (v.type==="card" && v.shotType==="diagram" && graphicFor(v)?.template!=="kinetic") || !(v.type==="card" || (v.type==="clip" && v.still && !v.title && !v.chip))) {
      skip("protected"); continue;
    }
    const seconds=duration(v);
    const short=seconds<(g.cutaway ? 3.2 : Math.max(2.6,g.data.steps.length*.95));
    if (short && !briefErosion(v,captions,g,built)) { skip("short"); continue; }
    const between=video[i-1]?.type==="card" && video[i+1]?.type==="card";
    const lead=short && between && !diagram(video[i+1]) ? erosionLead(video,i,captions,decisions) : null;
    if (diagram(video[i-1]) || diagram(video[i+1]) || (between && !lead)) { skip("adjacent"); continue; }
    const start=lead?.start??v.start;
    const span=seconds+(lead?duration(lead):0);
    if ((uses.get(g.signature)??[]).some(at=>Math.min(Math.abs(v.start-at),Math.abs(start-at))<45) || (g.cutaway && (uses.get(g.signature)??[]).length>=CUTAWAY_USES)
        || (uses.get(g.signature)??[]).length>=(t.visualPlan?.most?.[g.signature]??Infinity)) { skip("repeat"); continue; }
    // Budget by seconds, not shot count. A single standalone graphic can fill
    // its slot. An already requested diagram is part of the existing budget.
    if (video.length>1 && !graphic(v) && occupied+span>total*.55) { skip("budget"); continue; }
    if (!graphic(v)) occupied+=span;
    uses.set(g.signature,[...(uses.get(g.signature)??[]),start]);
    // Preserve shot identity, editorial timing, source narration and transition.
    // Image-specific attribution and motion must not leak into the drawing.
    const next={...v,type:"card",shotType:"diagram",motion:"none",url:null,sourcePageUrl:null,
      licence:null,still:false,held:false,text:g.data.title,said:v.said||speech(v,captions).text,
      graphic:short ? {...g,preset:undefined} : g,animationPlanned:true};
    for (const k of ["move","frame","focus","fileHash","sourceTitle","sourceIn","spares","relevance","backdrop","kinetic","speed","contiguous","punchIns","shakes","detail","colour","colourised","credit","creditTop",...(g.cutaway?["title","chip"]:[])]) delete next[k];
    if (lead) {
      g.data.section="pipe-reveal";
      g.data.title=next.text="Inside the dam";
      g.data.steps=["Reservoir","Earth core","Piping","Soil washes out"];
      for (const part of g.data.parts) if (part.step>0) part.step=3;
      if ("seconds" in next) next.seconds=span;
      Object.assign(next,{start,frames:lead.frames+v.frames,transition:lead.transition,
        said:speech(lead,captions).text+" "+next.said});
      video.splice(i-1,2,next);
      i--;
    } else video[i]=next;
    decisions.push({...row,start,reason:"added",signature:g.signature,actionAt:g.data.actionAt});
  }
  if(level==null || level>=6){
    const sections=planExplanations(t);
    const replaced=new Set(sections.map(c=>c.id));
    for(let i=decisions.length-1;i>=0;i--)if(replaced.has(decisions[i].id))decisions.splice(i,1);
    decisions.push(...sections);
  }
  if (t.stats && decisions.some(d=>d.reason==="added")) {
    t.stats.clips=video.filter(v=>v.type==="clip").length;
    t.stats.cards=video.filter(v=>v.type==="card").length;
  }
  if(level==null || level>=5)directCamera(video);
  return decisions;
}

// Called after all repair and card passes. A requested diagram that really
// resolves to kinetic text remains visible as a gap, never counted as animation.
export function animationAudit(t, decisions, resolve) {
  const gaps=[], shots=[];
  for (const v of t.video) {
    const m=v.moment;
    // A spoken section can start part way through the shot. Count just the
    // scheduled interval, never an absent or failed overlay.
    if(v.type==="clip" && m?.id==="ON-"+v.id && !m.failed && m.template===v.graphic?.template &&
       (["supportPath","sectionStudy","trend","flowPath","voiceMechanism"].includes(m.template) || m.data?.study && m.template===m.data.family+"Study") && m.seconds>0 && m.at>=v.start && m.at<v.end){
      shots.push({id:v.id,start:m.at,seconds:Math.min(m.seconds,v.end-m.at),title:m.data?.kind,template:m.template});
      continue;
    }
    if (!diagram(v)) continue;
    const g=resolve(v);
    if(g?.template==="geomap" && v.animationPlanned){
      shots.push({id:v.id,start:v.start,seconds:duration(v),title:g.data.label,template:"geomap"});
    } else if (g?.template==="mechanism" && (g.data?.parts?.length || sectionKinds.has(g.data?.sectionView) || hasSimulation(g.data?.simulation)) && g.data.steps?.length>=2) {
      shots.push({id:v.id,start:v.start,seconds:duration(v),title:g.data.title});
    } else if (!g || g.template==="kinetic") gaps.push({id:v.id,start:v.start,reason:"no drawing"});
  }
  const ids=new Set(shots.map(v=>v.id));
  for (const d of decisions) {
    if (ids.has(d.id)) continue;
    // An existing diagram can also disappear during picture repair.
    const lost=d.reason==="existing" && d.signature==="mechanism" &&
      !t.video.some(v=>v.id===d.id && diagram(v) && resolve(v)?.template==="mechanism");
    if (lost || d.reason==="added" || d.reason==="unresolved" || d.reason==="short" || d.reason==="budget")
      if (!gaps.some(g=>g.id===d.id)) gaps.push({...d,reason:lost||d.reason==="added"?"replaced":d.reason});
  }
  return {voice:reviewVoice(t),plannedSeconds:+shots.reduce((n,v)=>n+v.seconds,0).toFixed(3),shots,decisions,gaps};
}

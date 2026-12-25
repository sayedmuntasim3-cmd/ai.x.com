/**
 * Cold open on the disaster itself (winning edge 5, /mnt research WINNING-EDGES.md: "the 5 best hooks all open on the
 * climax"; only 31% of the niche's winners do). The first picture shot of the film shows the film's own REAL footage of the
 * failure (the collapse, the breach, the flood), taken from a source-bound moment or a selected later shot's actual window,
 * never unseen lead-in seconds. An archive host alone does not identify the event or licence. With no eligible evidence,
 * the opening is left alone. Pure (browser + Node).
 */
import { wearRecord, shotAuthor, authorName, licenceText } from "./credit-chips.mjs";
import { checkLicense } from "./license-check.mjs";
import { BANK_TOPICS } from "./topic-banks.mjs";
import { topicLocked } from "./topic-lock.mjs";
import { ARCHIVE_HOSTS } from "./frame-judge.mjs";
import { offItsLine } from "./after-event.mjs";
import { MOMENT, momentWindow, momentSourceFamily, onRecord, elsewhere, isDisaster } from "./moments.mjs";

export const COLD_OPEN = Object.freeze({ withinSeconds: 8, minClimaxAt: 60, leadSeconds: 3, minLeadIn: 20 });

/** Words that say the disaster happens now (not its causes or the inquiry). */
export const CLIMAX = /\b(collaps\w*|burst\w*|breach\w*|broke|gave way|failed|failure|explo\w*|crash\w*|flood\w*|wall of water|torrent\w*|swept|sank|sinking|engulf\w*|destroy\w*|tore|fell|crumbl\w*|wash\w* away)\b/gi;

/** A moving shot of real archive footage. @param {any} v */
export function realFootage(v) {
  return Boolean(v && v.type === "clip" && v.url && !v.still && !v.ai && !v.illustration && (ARCHIVE_HOSTS.test(String(v.sourcePageUrl ?? "")) || ARCHIVE_HOSTS.test(String(v.url))));
}

/** A record that names the failure but shows something else about it. */
const NOT_THE_EVENT = /\b(memorial|museum|monument|marker|plaque|map|portrait|anniversary|diagram|model|cross[- ]section|schematic)\b/i;

/** Archive records are evidence, not the narrator's words. A source saying only "flood" or
 * a different dam cannot become the event's visual simply because a later line says collapse.
 * @param {any} v @param {boolean} [moment]
 */
function recordOf(v, moment = false) {
  return { title: moment ? v?.title : v?.sourceTitle, sourcePageUrl: v?.sourcePageUrl ?? v?.page,
    ...(moment ? { description: v?.description, caption: v?.caption, tags: v?.tags, categories: v?.categories } : {}) };
}

/** @param {any} v @param {any} o @param {boolean} [moment] */
function ownEvent(v, o, moment = false) {
  const rawTopic = String(o.topic ?? o.moments?.topic ?? "").trim();
  // Job slugs and display names identify the same source bank.
  const topic = /^[a-z0-9]+(?:-[a-z0-9]+)+$/i.test(rawTopic) ? rawTopic.replace(/-/g," ") : rawTopic;
  if (!topic || !v?.url || v.ai || v.illustration || v.aiGenerated || v.origin === "owner-library") return false;
  const record = recordOf(v, moment);
  if (!record.sourcePageUrl || !/^https?:\/\//i.test(String(record.sourcePageUrl)) || elsewhere(String(record.title ?? ""), topic, String(o.narration ?? ""))) return false;
  const licence = licenceText(v.licence ?? v.license);
  const rights = checkLicense({ license: licence ?? "" });
  if (!(rights.safe || licence === "PD") || rights.needsAttribution && !authorName({ creator: v.creator ?? (shotAuthor(v) || undefined), licence: v.licence ?? v.license })) return false;
  if (!onRecord(record, topic, o.seed ?? BANK_TOPICS.find((t) => [t.id.replace(/-/g, " "), t.title, ...(t.aliases ?? [])].some((a) => topic.toLowerCase().includes(String(a).toLowerCase()))))) return false;
  if (o.lock) {
    const named = topicLocked(record, o.lock);
    if (!named.ok || named.why.startsWith("general picture:")) return false;
  }
  return true;
}

/** The Old River 705 hook covers the emergency and its river-choice setup,
 * not just the first 15 seconds. Recognize the platform slug as well as the
 * display title; the event year must be anchored by the spoken opening.
 * @param {any} o @param {string} [said] */
function oldRiverOpening(o,said="") {
  const topic=String(o.topic??o.moments?.topic??"");
  return /old[ -]river(?:[ -]control)?/i.test(topic) &&
    /\b(?:1973|nineteen seventy[- ]three)\b/i.test(`${topic} ${said} ${o.narrationAt?.(0,90)??""}`);
}

// A concrete evacuation line calls for human-scale evidence when it is
// available. A satellite view of a spill is geography, not a survivor rescue.
const RESCUE_LINE = /\b(?:survivors?|rescu\w*|lifeboats?|evacuat\w*|escaped (?:by|from|through|into)|jumped (?:from|off|overboard|into the sea))\b/i;
const RESCUE_SOURCE = /\b(?:hoist\w*|survivor rescue|rescue helicopter|rescuing|rescue of|survivor (?:from|to safety)|rescue basket)\b/i;
/** Actual 722 bank replay contains dated response and press footage in the first minute. @param {any} o */
function deepwaterOpening(o){return /deepwater[ -]horizon|macondo/i.test(String(o.topic??o.moments?.topic??""));}
/** Actual Teton 727 source/bank replay. @param {any} o */
function tetonOpening(o){return /teton[ -]dam/i.test(String(o.topic??o.moments?.topic??""));}
/** Exact warning clauses can cross cut boundaries. @param {any} shot @param {any} o @param {string} said */
function tetonEvidenceSetup(shot,o,said){
  return /\b(?:monitoring wells?|readings|dam.s designers|bureau of reclamation|being filled|first filling|designed by)\b/i.test(said) ||
    /\b(?:rising fast|faster than the reservoir|in places faster)\b/i.test(said) &&
    /\bmonitoring wells?\b/i.test(String(o.narrationAt?.(Math.max(0,Number(shot.start)-7),Number(shot.end))??""));
}

/** An event's source can name the correct accident but depict a different phase.
 * 722 replay: a controlled oil fire weeks later was promoted into the explosion.
 * Reuse the shared aftermath classifier and demand the specific operation be
 * spoken before promoting purposeful response footage. No guessing from smoke.
 * Contextual rescue/aftermath remains available when appropriate. @param {any} source @param {any} shot @param {any} o */
function phaseFits(source, shot, o) {
  const said = String((o.narrationAt ? o.narrationAt(Number(shot.start), Number(shot.end)) : "") || shot.brief || "");
  const title = String(source.sourceTitle ?? source.title ?? "").replace(/_/g, " ");
  // The archive caption's first descriptive clause is stronger than a broad
  // file title: the 722 title "explosion oil spill" actually showed clean-up
  // boats, while the second caption sentence merely described the old blaze.
  const record = (o.records??[]).find((/** @type {any} */ r)=>r?.url===source.url || r?.mediaUrl===source.url);
  const primary = String(record?.caption ?? source.caption ?? "").split(/(?<=[.!?])\s+|;/)[0] ?? "";
  if (said.trim() && RESCUE_SOURCE.test(title) && !RESCUE_LINE.test(said)) return false;
  if (RESCUE_LINE.test(said) && !/\b(?:satellite|space[- ]based|orbital|oil slick|spill extent|pollution)\b/i.test(said) &&
      (/\b(?:satellite|space[- ]based|orbital|MODIS)\b/i.test(`${title} ${primary}`) ||
        (/\b(?:oil spill|oil slick)\b/i.test(title) && !/\b(?:rig|burning|fire|crew|survivors?|rescu\w*|lifeboats?|evacuat\w*)\b/i.test(title)))) return false;
  if (/\b(?:response boats?|clean(?:ing)? up oil|skimming oil|oil slick|controlled (?:oil )?(?:fire|burn)|spill response|clean[- ]up crews?)\b/i.test(primary) &&
    !/\b(?:oil spill|oil slick|clean\w*|response|skimm\w*|controlled (?:oil )?(?:fire|burn))\b/i.test(said)) return false;
  // Deepwater run 722: a NASA image of the ongoing leak in May was titled
  // "Explosion, Leak..." but is not an April rig-fire or warning picture.
  // A recorded later response image is only allowed under that later context.
  if (deepwaterOpening(o) &&
    /\b(?:2010[-/](?:0?[5-9]|10|11|12)[-/]\d{1,2}|(?:May|June|July|August|September|October|November|December)\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+2010)?)/i.test(title) &&
    !/\b(?:oil spill|oil slick|spill response|leak continued|ongoing leak|clean\w*|response|relief wells?|static kill|top kill|controlled (?:oil )?(?:fire|burn)|flaring|burning gas)\b/i.test(said)) return false;
  // Current full 722 replay selected satellite spill animation and a press briefing
  // under the April drill-floor blowout, then oil skimmers under the burning rig.
  // Explicit titles are enough to reject known mismatches even when the
  // selected video record has no separate caption in the timeline.
  if(deepwaterOpening(o)){
    const namedSource=`${title} ${primary}`;
    // The decoded 728 opening showed a NIST reference-material bottle for
    // 5.2 s while the voice described the drill-floor incident. The record
    // is about analytical sampling, not an incident photograph.
    const labSample=/\b(?:NIST SRM|standard reference material|reference[- ]material|environmental impact analyses|quality control for environmental)\b/i;
    const labContext=/\b(?:oil sample|crude sample|sample of (?:oil|crude)|reference material|laborator\w*|NIST|chemical analys\w*|environmental impact analys\w*)\b/i;
    const nistGulfBottle=/^Gulf Oil \(6962088889\)$/i.test(title);
    if((labSample.test(namedSource)||nistGulfBottle)&&!labContext.test(said))return false;
    // Do not illustrate a test conducted before the accident with the
    // aftermath simply because the same sentence mentions the explosion.
    const recent = String(o.narrationAt?.(Math.max(0,Number(shot.start)-7),Number(shot.end))??said);
    const preTest=/\b(?:hours? before the explosion|before the (?:explosion|blowout)|negative pressure test|crew ran a test|test designed to|whether the well was safe|the test said)\b/i;
    const activeIncident=/\b(?:burning|on fire|fire ?boats?|flames?|black smoke|explosion|exploded|sank|sinking)\b/i;
    const explicitAfter=/\b(?:then (?:came|the rig|it)|the explosion killed|after the explosion|the rig burned|burst into flames|the gas found a spark)\b/i;
    if(preTest.test(recent)&&preTest.test(said)&&activeIncident.test(namedSource)&&!explicitAfter.test(said))return false;
    const adjacent=String(o.narrationAt?.(Math.max(0,Number(shot.start)-2),Number(shot.end)+4)??said);
    const firstMud=/\b(?:mud (?:began |started )?(?:shooting|erupting|gushing|pouring)|mud (?:shot|erupted|gushed|poured))\b/i;
    if(firstMud.test(adjacent)&&activeIncident.test(namedSource)&&!explicitAfter.test(said)&&
       !/\b(?:flames?|on fire|burning rig|explosion killed)\b/i.test(said))return false;
    const spillContext=/\b(?:oil spill|oil slick|spilled oil|marine spill|spill extent|satellite|space[- ]based|clean\w*|response|skimm\w*|boom|pollution|surface oil)\b/i.test(said);
    const genericSpill=/\b(?:gulf of mexico oil spill|oil spill short video)\b/i.test(title)&&!/\b(?:rig on fire|burning rig|rescue|survivors?)\b/i.test(title);
    if((genericSpill||/\b(?:oil skimmer|skimming oil|oily water|skimming boom|skimmer head|oil cleanup|spill cleanup)\b/i.test(namedSource))&&!spillContext)return false;
    if(/\b(?:Robert Gibbs|press briefing|press conference|take your questions)\b/i.test(namedSource)&&!/\b(?:Robert Gibbs|press briefing|press conference|press secretary|media questions)\b/i.test(said))return false;
  }
  // Teton 727 showed a generic drought reservoir under the rapidly rising
  // monitoring-well claim. The new bank then chose breach/after-flood
  // pictures for pre-failure readings and design. Actual disaster footage
  // is not a record of those earlier observations.
  if(tetonOpening(o)){
    const namedSource=`${title} ${record?.title??""} ${primary}`;
    const dry=/\b(?:drought|dry (?:lakebed|reservoir|riverbed)|empty reservoir|cracked earth|water scarcity)\b/i;
    if(dry.test(namedSource)&&!dry.test(said))return false;
    const evidenceSetup=tetonEvidenceSetup(shot,o,said);
    const floodAfter=/\b(?:flooded houses|homes under flood|homes damaged|rooftops in the flood|flooded town|flood water|flood pouring|breach widens|collapsing|tears through the breach)\b/i.test(namedSource);
    const downstream=/\b(?:flood(?:ing|ed) (?:of )?rexburg|flooding caused by teton dam failure|flooded houses|rooftops in the flood|homes under flood|homes damaged|flooded town)\b/i.test(namedSource);
    const eventContext=Number(shot.start)<3?String(o.narrationAt?.(Number(shot.start),Number(shot.end)+1.5)??said):said;
    if(downstream&&/\b(?:crest of the dam|reservoir broke through)\b/i.test(eventContext)&&!/\b(?:town|homes?|houses?|rexburg|downstream|valley)\b/i.test(eventContext))return false;
    // The report's June 6 aerial is genuine aftermath, explicitly one day
    // after the crest/failure. It cannot be promoted as the June 5 instant.
    if(/\bjune 6(?:,? 1976)?\b/i.test(title)&&/\b(?:crest of the dam|reservoir broke through)\b/i.test(eventContext)&&
       !/\b(?:june sixth|june 6|next day|day after)\b/i.test(eventContext))return false;
    const currentFailure=/\b(?:washed away|broke through|crest.{0,40}sagged|collapsed|burst)\b/i.test(said)&&!/\b(?:before|prior to)\b/i.test(said);
    if(evidenceSetup&&floodAfter&&!currentFailure)return false;
  }
  // Actual Old River live bank (25 Dec): the moving excerpts show the
  // 2011 Mississippi flood, not the 1973 Low Sill emergency. The date in a
  // report's metadata may be its publication date, so use the source's own
  // title or first descriptive caption, not a generic record.year.
  if(oldRiverOpening(o,said)){
    const namedSource=`${title} ${record?.title??""} ${primary}`;
    if(/\b2011\b/.test(namedSource)&&/\b(?:flood\w*|spillway|river|gate\w*|levee\w*|barrier\w*)\b/i.test(namedSource)&&
       !/\b(?:2011|twenty eleven|two thousand (?:and )?eleven)\b/i.test(said))return false;
    if(/\b1927\b/.test(namedSource)&&/\b(?:flood\w*|crevasse)\b/i.test(namedSource)&&
       !/\b(?:1927|nineteen twenty[- ]seven)\b/i.test(said))return false;
    // Actual 705 opening: two 2016 Bonnet Carré photos and a 1973
    // Bonnet Carré crowd were used for the Low Sill flow. A real image of
    // another flood-control structure is not evidence of this structure.
    const otherSites=[/\bbonnet carr[eé](?![a-z])/i,/\bmorganza (?:spillway|floodway)\b/i,/\bcaernarvon\b/i,/\bprado dam\b/i,/\bswift river\b/i,/\b(?:auxiliary|auxillary) (?:control )?structure\b/i];
    if(otherSites.some(site=>site.test(namedSource)&&!site.test(said)))return false;
    // Undated generic historical flood/crevasse prints in the actual bank
    // are not evidence of a particular gate or its 1973 damage.
    if (/\b(?:crevasse|flooded by|floodwaters)\b/i.test(namedSource) &&
        !/\b(?:old river|low sill|1973)\b/i.test(namedSource) &&
        !/\b(?:crevasse|floodwaters)\b/i.test(said)) return false;
  }
  const phases = [
    /\b(?:controlled (?:oil )?(?:fire|burn)\w*|in[- ]situ burn\w*)\b/i,
    /\b(?:gas flares?|flaring|burning gas)\b/i,
    /\b(?:static kill|top kill|relief wells?)\b/i,
  ];
  for (const phase of phases) if (phase.test(title) && !phase.test(said)) return false;
  if (/\b(?:emergency response efforts?|oil spill response|spill response efforts?)\b/i.test(title) && !/\b(?:response|rescu\w*|emergency|evacuat\w*|firefighters?|coast guard)\b/i.test(said)) return false;
  return !offItsLine(source, said);
}

/** Keep the selected picture's record, never the abandoned picture's crop, author or caption chip.
 * @param {any} v @param {any} source @param {number} sourceIn @param {boolean} moving
 */
function takeSource(v, source, sourceIn, moving) {
  const from = v.url ?? null;
  const page = source.sourcePageUrl ?? source.page;
  for (const k of CARD_KEYS) delete v[k];
  // A lower-third text from the old shot would falsely describe the borrowed event picture.
  Object.assign(v, { type: "clip", url: source.url, text: "", title: "", chip: "", sourceIn, motion: moving ? "none" : "push", coldOpen: true,
    ...(moving ? {} : { still: true }) });
  wearRecord(v, { url: source.url, sourcePageUrl: page, licence: source.licence ?? source.license, title: source.sourceTitle ?? source.title, creator: authorName({ creator: source.creator ?? (shotAuthor(source) || undefined), licence: source.licence ?? source.license }) || undefined });
  return from;
}


/**
 * A real archive photograph whose OWN record names the failure ("Breach of Teton Dam"). The line under it is not proof:
 * a portrait can stand under "the dam collapsed". @param {any} v
 */
export function failurePhoto(v) {
  const record = String(v?.sourceTitle ?? "");
  return Boolean(v && v.type === "clip" && v.url && v.still && !v.ai && !v.illustration && (ARCHIVE_HOSTS.test(String(v.sourcePageUrl ?? "")) || ARCHIVE_HOSTS.test(String(v.url))) && record.match(CLIMAX) && !NOT_THE_EVENT.test(record));
}

/**
 * @param {any[]} video the timeline's shots
 * With the event's own moments (run/moments.json, 22 Dec 2026) the film opens on them: the surest moving one in the very
 * first second, even over a card (the captions keep its words), and the next ones over the weak pictures of the
 * first 12 s. Without them the older rule below runs.
 * @param {{ moments?: any, topic?: string, narration?: string, seed?: any, lock?: any, narrationAt?: (a: number, b: number) => string, records?: any[], fps?: number, withinSeconds?: number, minClimaxAt?: number }} [o]
 * @returns {{ video: any[], change: { id: string, from: string | null, climax: string, at: number, sourceIn: number, moments?: any[], phaseRepairs?: {id:string,start:number,from:string|null,source:string,sourceIn:number}[], shortMotion?: {id:string,start:number,from:string|null,source:string,sourceIn:number}[] } | null, why: string, phaseUnverified: {id:string,start:number,source:string}[], factualCounts:{id:string,before:string,after:string}[] }}
 */
export function coldOpen(video, o = {}) {
  const promoted = (video ?? []).some((v)=>v.coldOpen && Number(v.start)<15)
    ? {video:(video??[]).map((v)=>({...v})),change:null,why:"opening already directed"}
    : coldOpenPromotion(video, o);
  // A source already selected by the picture planner can be wrong even when
  // the promotion itself is right. Check the first 15 seconds after promotion,
  // including the setup of the central question, without moving the voice clock.
  const fixed = repairOpeningPhases(promoted.video, o);
  const factualCounts = keepOpeningHumanCounts(promoted.video,o);
  const shortMotion = fitShortOpeningMoments(promoted.video,o);
  const previous = promoted.change;
  const first = fixed.repairs[0] ?? shortMotion[0];
  return {
    ...promoted,
    ...(first ? { change: { ...(previous ?? { id:first.id, from:first.from, climax:first.source, at:first.start, sourceIn:first.sourceIn }), phaseRepairs:fixed.repairs, shortMotion } } : {}),
    phaseUnverified:fixed.unverified.filter((v)=>!shortMotion.some((m)=>m.id===v.id || m.id.startsWith(v.id+".m"))), factualCounts,
  };
}

/** Short, independently evidenced archive windows may be stronger than a long
 * photo. Reuse the moment selector and leave the recording and each scene's
 * frame count unchanged. Only replace an ordinary still, never a designed
 * fact, title, map or a moving shot already selected by the film.
 * @param {any[]} video @param {any} o */
function fitShortOpeningMoments(video,o) {
  /** @type {{id:string,start:number,from:string|null,source:string,sourceIn:number}[]} */
  const edits=[];
  const fps=Number(o.fps);
  if(!Number.isFinite(fps) || fps<=0 || !isDisaster(String(o.topic??o.moments?.topic??""),String(o.narration??""))) return edits;
  const use=new Set(video.filter(v=>Number(v.start)<75).flatMap(v=>[v.url,v.backdrop]).filter(Boolean));
  const ids=new Set(video.map(v=>String(v.id)));
  // The archival title/caption must describe an incident or rescue rather
  // than a later cleanup, flare, memorial or comparison. The moment's own
  // timestamp and duration still have to fit every resulting shot.
  const moments=(o.moments?.moments??[]).filter((/** @type {any} */ m)=>{
    if(m.kind!=="video" || !(Number(m.score)>=MOMENT.sure) || !(Number(m.width)>=MOMENT_OPEN.minWidth) ||
       !ownEvent(m,o,true) || NOT_THE_EVENT.test(String(m.title??""))) return false;
    const primary=String(m.caption??m.title??"").split(/(?<=[.!?])\s+|;/)[0]??"";
    const directSmoke = /\bsmoke\b[^.!?]{0,100}\b(?:rig|platform|structure|building|vessel|ship|bridge|dam)\b/i.test(primary) && !/\b(?:controlled (?:oil )?(?:fire|burn)|cleanup|oil slick|oil sheen|gas flare|flaring gas)\b/i.test(primary);
    return (/\b(?:burning|on fire|flames?|collapsed?|collapsing|breach\w*|flooding|wreckage|crash\w*|rescu\w*|evacuat\w*|survivors?)\b/i.test(primary) || directSmoke) &&
      !/\b(?:controlled (?:oil )?(?:fire|burn)|flaring gas|gas flare|oil slick|oil sheen|oil skimmer|cleanup|clean[- ]up|memorial|press conference|emergency response efforts)\b/i.test(primary);
  }).sort((/** @type {any} */ a,/** @type {any} */ b)=>Number(b.rank??b.score)-Number(a.rank??a.score));
  const slot=(/** @type {any} */ v,/** @type {number} */ start,/** @type {number} */ frames)=>({...v,start,end:start+frames/fps,frames});
  const candidates=(/** @type {any} */ v,/** @type {Set<string>} */ excluded)=>moments.filter((/** @type {any} */ m)=>{
    const spoken=String(o.narrationAt?.(v.start,v.end)??v.brief??"");
    if(use.has(m.url)||excluded.has(m.url)||!phaseFits(m,v,o)||momentWindow(m,v.frames/fps)===null) return false;
    // Footage of an extraction is context only for human escape/rescue.
    if(/\b(?:hoist|survivor rescue|rescue helicopter|rescuing)\b/i.test(String(m.title??"")) && !/\b(?:survivors?|escape\w*|rescu\w*|lifeboats?|jump\w*|evacuat\w*)\b/i.test(spoken))return false;
    return true;
  });
  for(let i=0;i<video.length && edits.length<MOMENT_OPEN.max;i++){
    const v=video[i];
    if(v.type!=="clip"||!v.still||!canReplace(v)||Number(v.start)>=15||Number(v.end)>15||
       !Number.isInteger(v.frames)||Math.abs((v.end-v.start)*fps-v.frames)>.01||v.frames<fps*3.6)continue;
    const whole=candidates(v,new Set())[0];
    let parts=[v], picks=whole?[whole]:[];
    if(!whole && edits.length+2<=MOMENT_OPEN.max){
      const a=Math.floor(v.frames/2),b=v.frames-a;
      if(a<fps*1.8||b<fps*1.8||a>fps*3.5||b>fps*3.5)continue;
      const first={...slot(v,v.start,a),id:String(v.id)+".m1"}, second={...slot(v,v.start+a/fps,b),end:v.end,id:String(v.id)+".m2"};
      if(ids.has(first.id)||ids.has(second.id))continue;
      const pair=candidates(first,new Set()).map((/** @type {any} */ m)=>[m,candidates(second,new Set([m.url]))[0]]).find((/** @type {any[]} */ p)=>p[1]);
      if(!pair)continue;
      parts=[first,second]; picks=pair;
    }
    if(!picks.length)continue;
    for(let k=0;k<parts.length;k++){
      const p=parts[k],m=picks[k],sourceIn=Number(momentWindow(m,p.frames/fps));
      delete p.transition;
      const from=takeSource(p,m,sourceIn,true);
      use.add(m.url);ids.add(p.id);
      edits.push({id:String(p.id),start:Number(p.start),from,source:String(m.id),sourceIn});
    }
    video.splice(i,1,...parts);i+=parts.length-1;
  }
  return edits;
}

/** A count of human lives must appear as the stated fact, not a series of
 * invented intermediary counts; preserve a spoken inequality when present.
 * @param {any[]} video @param {any} o */
function keepOpeningHumanCounts(video,o) {
  const changes=[];
  for(const v of video) {
    if(v.type!=="card" || !v.counter || Number(v.start)>=15) continue;
    const before=String(v.text??"");
    const human=/\b(survivors?|people|workers|passengers|victims?|men|women|children|people killed|deaths?)\b/i.exec(before);
    if(!human) continue;
    const said=String(o.narrationAt?.(Number(v.start),Math.min(15,Number(v.end)+3))??"");
    const qualifier=/(?:more than|fewer than|less than|at least|over|about|around|nearly|almost)\s+(?:[a-z]+(?:[- ]+[a-z]+){0,3}|\d[\d,.]*)\s+(?:survivors?|people|workers|passengers|victims?|men|women|children|deaths?)\b/i.exec(said)?.[0];
    if(qualifier && new RegExp("\\b"+human[1]+"\\b","i").test(qualifier)) v.text=qualifier;
    v.counter=false;v.kinetic=true;
    changes.push({id:String(v.id),before,after:String(v.text??"")});
  }
  return changes;
}

/** Direct archive evidence for a known wrong early phase, including a card's
 * background. Reuse the exact source records and phase predicate.
 * @param {any} v @param {any} o @param {Set<string>} used */
function historicalEvidence(v,o,used) {
    // An exact dated archive record may be present in the source bank but
    // absent from the assembled timeline. Prefer the physical evidence of
    // the spoken Old River phase over recycling an unrelated flood print.
  const said=String(o.narrationAt?.(Math.max(0,Number(v.start)-1),Number(v.end)+4)??v.brief??"");
  const bankEvidence=oldRiverOpening(o,said) ? (o.records??[]).flatMap((/** @type {any} */ r)=>{
      const title=String(r.title??r.sourceTitle??"");
      const geographic=/\b(?:shorter way|shorter route|leave (?:its |the )?own bed|old path|new path)\b/i.test(said);
      const phase=/\b(?:wall (?:fell|collapsed|broke)|collapsed wall|broken wall)\b/i.test(said)
        ? /collapsed wing wall|broken wing wall/i
        : /\b(?:shake|shaking|shook|vibration|foreman)\b/i.test(said)
          ? /recording the shaking|instrument van/i
          : /\b(?:dig\w*|scour|hole|underneath|under the dam)\b/i.test(said)
            ? /scour hole|boil in the water/i
            : geographic ? /map of the old river control project|old river control system from the air/i
            : /\b(?:water|flow|gates?)\b/i.test(said)
              ? /vortices|standing wave|water breaking over/i : null;
      const namedHistoric=/old river low sill/i.test(title)&&/\b1973\b/.test(title);
      const namedGeography=geographic && /old river control (?:project|system)/i.test(title);
      if(!phase || !phase.test(title) || !(namedHistoric || namedGeography) ||
         !(r.still || r.kind==="photo"||r.kind==="image") || used.has(r.url))return [];
      const candidate={...r,id:r.id??r.url,type:"clip",still:true,sourceTitle:title,sourcePageUrl:r.sourcePageUrl??r.sourceUrl,licence:r.licence??r.license};
      return ownEvent(candidate,o)&&phaseFits(candidate,v,o)?[candidate]:[];
    }) : [];
  const weights=(/** @type {any} */ r)=>Number(/collapsed wing wall/i.test(String(r.sourceTitle)))*3+
    Number(/sounding the scour hole/i.test(String(r.sourceTitle)) && /\b(?:feet|depth|deep|hole)\b/i.test(said))*2+
    Number(/recording the shaking/i.test(String(r.sourceTitle)) && /\b(?:shake|shaking|shook|vibration)\b/i.test(said))*2;
  bankEvidence.sort((/** @type {any} */ a,/** @type {any} */ b)=>weights(b)-weights(a));
  return bankEvidence;
}

/** @param {any[]} video @param {any} o */
function repairOpeningPhases(video, o) {
  /** @type {{id:string,start:number,from:string|null,source:string,sourceIn:number}[]} */ const repairs = [];
  /** @type {{id:string,start:number,source:string}[]} */ const unverified = [];
  if (!String(o.topic ?? o.moments?.topic ?? "").trim()) return { repairs, unverified };
  const historicalOpening=oldRiverOpening(o);
  // 705 actual: unrelated Prado Dam at 28.9s, Bonnet Carré at 43.6s,
  // and Swift River, Massachusetts at 83.7s. Extend only this evidenced
  // historical opening's phase screen, not every film's edit window.
  const opening = video.filter((v) => Number(v.start) < (historicalOpening?90:(deepwaterOpening(o)||tetonOpening(o))?60:15));
  const used = new Set(opening.flatMap((v) => [v.url,v.backdrop]).filter(Boolean));
  // Existing picked photos are evidence only when their own record names the
  // event, not when the old narration just happened to say "explosion".
  for (const v of opening) {
    // The newly available Teton 3D collapse is a reconstruction, not archive
    // evidence. Its eight seconds can extend past a short teaser into the
    // pre-event monitoring narration. Keep the animation team's design;
    // report this measured phase spill rather than certify it.
    if(tetonOpening(o)&&v.graphic?.data?.cinema?.place==="teton-dam"&&
       /^(?:collapse|start|crest|low|above)$/.test(String(v.graphic.data.cinema.shot??""))){
      const tail=String(o.narrationAt?.((Number(v.start)+Number(v.end))/2,Number(v.end))??"");
      if(/\b(?:monitoring wells?|readings|dam.s designers|bureau of reclamation|being filled)\b/i.test(tail)&&
         !/\b(?:crest.{0,40}sagged|reservoir broke through|collapsed|washed away)\b/i.test(tail))
        unverified.push({id:String(v.id),start:Number(v.start),source:`3D reconstruction: ${v.graphic.data.cinema.shot} continues over pre-failure evidence`});
    }
    // A verified short source window may fit behind a 2.5s fact even when
    // neither of the longer picture slots can carry the full moving clip.
    if (v.type==="card" && v.backdrop) {
      const source=(o.records??[]).find((/** @type {any} */ r)=>r?.url===v.backdrop);
      if (source && !phaseFits(source,v,o)) {
        const need=Number(v.end)-Number(v.start);
        const available=(o.moments?.moments??[]).filter((/** @type {any} */ m)=>m.kind==="video" && Number(m.score)>=MOMENT.sure && Number(m.width)>=MOMENT_OPEN.minWidth && ownEvent(m,o,true) && phaseFits(m,v,o) && momentWindow(m,need)!==null);
        const said=String(o.narrationAt?.(Number(v.start),Number(v.end))??v.brief??"");
        const human=/\b(?:survivors?|escape\w*|rescu\w*|lifeboats?)\b/i.test(said);
        available.sort((/** @type {any} */ a,/** @type {any} */ b)=>Number(human&&/survivor|rescue/i.test(String(b.title)))-Number(human&&/survivor|rescue/i.test(String(a.title)))+(Number(b.rank??b.score)-Number(a.rank??a.score))*0.1);
        const m=available[0];
        if(m) { const from=v.backdrop, sourceIn=Number(momentWindow(m,need));Object.assign(v,{backdrop:m.url,backdropIn:sourceIn,coldOpen:true});delete v.eyes;used.add(m.url);repairs.push({id:String(v.id),start:Number(v.start),from,source:String(m.id),sourceIn}); }
        else {
          const photo=historicalOpening?historicalEvidence(v,o,used)[0]:null;
          if(photo) {
            const from=v.backdrop;Object.assign(v,{backdrop:photo.url,backdropIn:0,coldOpen:true});delete v.eyes;used.add(photo.url);
            repairs.push({id:String(v.id),start:Number(v.start),from,source:String(photo.id),sourceIn:0});
          } else unverified.push({id:String(v.id),start:Number(v.start),source:String(source.title??v.backdrop)});
        }
      }
    }
    if (v.type !== "clip" || !v.url || phaseFits(v,v,o)) continue;
    const need = Number(v.end)-Number(v.start);
    const plainHistoricalClip=historicalOpening && v.type==="clip" && v.shotType==="archival-video" && canReplace({...v,title:""});
    if ((!canReplace(v)&&!plainHistoricalClip) || !(need>0)) { unverified.push({id:String(v.id),start:Number(v.start),source:String(v.sourceTitle ?? v.url)});continue; }
    const eligible = video.filter((s)=>s!==v && s.type==="clip" && s.url && !used.has(s.url) && ownEvent(s,o) && phaseFits(s,v,o) &&
      (failurePhoto(s) || (s.still && /\b(?:on fire|burning (?:rig|platform|deepwater horizon)|rescue(?:s|d)?|survivor rescue)\b/i.test(String(s.sourceTitle??"")) && !NOT_THE_EVENT.test(String(s.sourceTitle??""))) || (realFootage(s) && Number(s.end)-Number(s.start)>=need && Number.isFinite(s.sourceIn) && s.sourceIn>=0 &&
      (String(s.sourceTitle ?? "").match(CLIMAX)??[]).length>0 && !NOT_THE_EVENT.test(String(s.sourceTitle??"")))));
    eligible.sort((a,b)=>Number(realFootage(b))-Number(realFootage(a)) || (Number(b.relevance)||0)-(Number(a.relevance)||0));
    const oldRiver=historicalOpening;
    const bankEvidence=oldRiver?historicalEvidence(v,o,used):[];
    const tetonSetup=tetonOpening(o)&&tetonEvidenceSetup(v,o,String(o.narrationAt?.(v.start,v.end)??v.brief??""));
    const picked=bankEvidence[0]??(oldRiver ? (Number(v.start)<15 ? eligible.find(s=>/old river|low sill/i.test(String(s.sourceTitle??""))) : undefined) : tetonSetup ? undefined : eligible[0]);
    if (!picked) { unverified.push({id:String(v.id),start:Number(v.start),source:String(v.sourceTitle ?? v.url)});continue; }
    const moving=realFootage(picked), sourceIn=moving?Number(picked.sourceIn):0;
    const from=takeSource(v,picked,sourceIn,moving);
    used.add(picked.url);
    repairs.push({id:String(v.id),start:Number(v.start),from,source:String(picked.id),sourceIn});
  }
  return {repairs,unverified};
}

/** @param {any[]} video @param {Parameters<typeof coldOpen>[1]} o */
function coldOpenPromotion(video, o = {}) {
  const within = o.withinSeconds ?? COLD_OPEN.withinSeconds, after = o.minClimaxAt ?? COLD_OPEN.minClimaxAt;
  const out = (video ?? []).map((v) => ({ ...v }));
  const opened = openOnMoments(out, o.moments, o);
  if (opened.length) return { video: out, change: { id: opened[0].id, from: opened[0].from, climax: opened[0].moment, at: opened[0].at ?? 0, sourceIn: opened[0].sourceIn, moments: opened }, why: "" };
  const said = (/** @type {any} */ v) => (o.narrationAt ? o.narrationAt(Number(v.start), Number(v.end)) : "") || String(v.brief ?? "");
  const rawTopic = String(o.topic ?? o.moments?.topic ?? "").trim();
  // Job slugs and display names identify the same source bank.
  const topic = /^[a-z0-9]+(?:-[a-z0-9]+)+$/i.test(rawTopic) ? rawTopic.replace(/-/g," ") : rawTopic;
  if (!topic || !isDisaster(topic, o.narration ?? "")) return { video: out, change: null, why: "no identified disaster moment to borrow; keep the existing opening" };
  const opener = out.find((v) => Number(v.start) < within && v.type === "clip" && v.url && !v.coldOpen && canReplace(v));
  if (!opener) return { video: out, change: null, why: `no picture shot in the first ${within} s` };
  const need = Number(opener.end) - Number(opener.start);
  const saysFailure = (/** @type {any} */ v) => (String(v.sourceTitle ?? "").match(CLIMAX) ?? []).length > 0 && !NOT_THE_EVENT.test(String(v.sourceTitle ?? ""));
  const climaxes = out.filter((v) => realFootage(v) && Number(v.start) >= after && ownEvent(v, o) && phaseFits(v, opener, o) && saysFailure(v)
    && Number(v.end) - Number(v.start) >= need && typeof v.sourceIn === "number" && Number.isFinite(v.sourceIn) && v.sourceIn >= 0
    && !(Number(v.speed) > 0 && Number(v.speed) < 1))
    .map((v) => ({ v, hits: (said(v).match(CLIMAX) ?? []).length }))
    .filter((x) => x.hits > 0)
    .sort((a, b) => b.hits - a.hits || (Number(b.v.relevance) || 0) - (Number(a.v.relevance) || 0));
  // Without an on-topic moving candidate, a real photo of this event can still ground the opening.
  if (!climaxes.length) return openOnPhoto(out, opener, said, o);
  if (realFootage(opener) && ownEvent(opener, o) && phaseFits(opener, opener, o) && saysFailure(opener) && (said(opener).match(CLIMAX) ?? []).length) return { video: out, change: null, why: "the film already opens on footage whose record names the event" };
  const c = climaxes[0].v;
  // Borrow only an already selected window, not unseen seconds before it.
  const sourceIn = c.sourceIn;
  const from = takeSource(opener, c, sourceIn, true);
  return { video: out, change: { id: String(opener.id), from, climax: String(c.id), at: Number(c.start), sourceIn }, why: "" };
}

/**
 * @param {any[]} out @param {any} opener @param {(v: any) => string} said @param {any} o
 * @returns {Omit<ReturnType<typeof coldOpen>,"phaseUnverified"|"factualCounts">}
 */
function openOnPhoto(out, opener, said, o) {
  const none = { video: out, change: null, why: "no real footage or photograph of the disaster moment in the film" };
  // "Breach of the dam" before "the flood": the failure itself before what it left behind.
  const itself = (/** @type {any} */ v) => Number(/breach|collaps|burst|gave way|fail|explo|crash|sink|sank/i.test(String(v.sourceTitle)));
  const photo = out.filter((v) => failurePhoto(v) && ownEvent(v, o) && phaseFits(v, opener, o))
    .sort((a, b) => itself(b) - itself(a) || (said(b).match(CLIMAX) ?? []).length - (said(a).match(CLIMAX) ?? []).length || (Number(b.relevance) || 0) - (Number(a.relevance) || 0))[0];
  const already = opener && failurePhoto(opener) && ownEvent(opener, o) && phaseFits(opener, opener, o);
  if (!photo || !opener || already) return already ? { video: out, change: null, why: "the film already opens on its event's photograph" } : none;
  const from = takeSource(opener, photo, 0, false);
  return { video: out, change: { id: String(opener.id), from, climax: String(photo.id), at: Number(photo.start), sourceIn: 0 }, why: "" };
}

/** How the film opens on its moments: how far in they may stand, how many, and how far apart two shots of one film are. */
export const MOMENT_OPEN = Object.freeze({ firstBy: 3.5, untilSeconds: 12, max: 4, apartSeconds: 6, minWidth: 600 });

/** Preserve designed facts and titles; the visual hook may replace plain background only. @param {any} v */
function canReplace(v) {
  return !v.chapterTitle && v.shotType !== "title" && !v.counter && !v.graphic && !v.map && !v.chart && !v.split?.length
    && !v.moment && !v.dateStamp && !v.highlight && !v.title;
}

/** What a card or a still leaves on a shot that becomes a clip. */
// A visual verdict belongs to the abandoned source, never its replacement.
const CARD_KEYS = ["eyes", "still", "move", "focus", "frame", "highlight", "shotType", "relevance", "held", "kinetic", "counter", "graphic", "map", "chart", "split", "style", "punchIns", "crop", "docMoment", "framing", "detail", "spares", "illustration", "ai", "backdrop", "backdropIn", "speed", "contiguous", "smallDocument", "elsewhere"];

/**
 * Put the moments into the opening shots, in place. @param {any[]} video @param {any} moments run/moments.json @param {any} o
 * @returns {{ id: string, start: number, from: string | null, moment: string, at?: number, sourceIn: number }[]}
 */
function openOnMoments(video, moments, o) {
  const all = (moments?.moments ?? []).filter((/** @type {any} */ m) => Number(m.score) >= MOMENT.sure && ["video", "image"].includes(m.kind) && Number(m.width) >= MOMENT_OPEN.minWidth && ownEvent(m, o, true) && !NOT_THE_EVENT.test(String(m.title ?? "")));
  const byScore = (/** @type {any} */ a, /** @type {any} */ b) => Number(b.rank ?? b.score) - Number(a.rank ?? a.score);
  /** @type {any[]} */
  const films = [];
  for (const m of all.filter((/** @type {any} */ x) => x.kind === "video" && Number.isFinite(Number(x.at))).sort(byScore)) if (!films.some((f) => f.url === m.url && Math.abs(f.at - m.at) < MOMENT_OPEN.apartSeconds)) films.push(m);
  // Moving footage first, in the order it happened after the surest one; then the photographs, colour before black and white.
  const queue = [...films, ...all.filter((/** @type {any} */ x) => x.kind === "image").sort((/** @type {any} */ a, /** @type {any} */ b) => Number(Number(b.colour) >= 9) - Number(Number(a.colour) >= 9) || byScore(a, b))];
  if (!queue.length) return [];
  /** @type {any[]} */
  const done = [];
  const spare = canReplace;
  const first = video.find((v) => Number(v.start) < MOMENT_OPEN.firstBy && ["clip", "card"].includes(v.type) && spare(v));
  if (!first) return [];
  const others = video.filter((v) => v !== first && v.type === "clip" && spare(v) && Number(v.start) > Number(first?.start ?? 0) && Number(v.start) < MOMENT_OPEN.untilSeconds);
  const usedFamilies=new Set();
  for (const v of [first, ...others]) {
    if (!v || !queue.length || done.length >= MOMENT_OPEN.max) continue;
    const need = Number(v.end) - Number(v.start);
    if (!Number.isFinite(need) || need <= 0) continue;
    const fits=(/** @type {any} */ m)=>phaseFits(m,v,o)&&(m.kind==="image"||momentWindow(m,need)!==null);
    const spoken=String(o.narrationAt?.(Number(v.start),Number(v.end))??v.brief??"");
    // Actual 722 replay: the real survivor hoist was available but the first
    // seconds of the rescue line got a black-smoke view because rank won.
    // Use the already verified human-scale moving source first on that line,
    // not for the later question about a warning or a fact about the well.
    const humanPick=RESCUE_LINE.test(spoken)?queue.findIndex((/** @type {any} */ m)=>m.kind==="video"&&RESCUE_SOURCE.test(String(m.title??""))&&fits(m)):-1;
    // The bank can hold two adjacent excerpts of one original recording
    // (new Deepwater night/day clips). Don't use them as two fresh views if
    // another suitable verified moving source fits. Rescue relevance wins.
    const fresh=queue.findIndex(m=>m.kind==="video"&&fits(m)&&!usedFamilies.has(momentSourceFamily(m)));
    const pick=humanPick>=0?humanPick:fresh>=0?fresh:queue.findIndex(fits);
    if (pick < 0) continue;
    const m = queue.splice(pick, 1)[0], moving = m.kind === "video";
    if(moving)usedFamilies.add(momentSourceFamily(m));
    const sourceIn = moving ? /** @type {number} */ (momentWindow(m, need)) : 0;
    const from = takeSource(v, m, sourceIn, moving);
    done.push({ id: String(v.id), start: Number(v.start), from, moment: String(m.id), ...(moving ? { at: Number(m.at) } : {}), sourceIn });
  }
  // A number card in the opening keeps its number, over the event itself: black behind it is the moment a viewer leaves.
  if (done.length) for (const v of video) if (v.type === "card" && Number(v.start) < MOMENT_OPEN.untilSeconds && !v.graphic && !v.map && !v.chart && v.shotType !== "title") {
    const need = Number(v.end) - Number(v.start);
    const behind = films.find((m) => phaseFits(m, v, o) && momentWindow(m, need) !== null);
    if (behind) Object.assign(v, { backdrop: behind.url, backdropIn: momentWindow(behind, need), coldOpen: true });
  }
  return done;
}

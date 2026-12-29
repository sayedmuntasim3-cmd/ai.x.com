// A small supervised text classifier for direction only. No remote inference,
// film IDs, estimated measurements or writes during a render.
import {examples} from "./motion-examples.mjs";

const labels = ["up","down","abstain"];
const tokens = s => s.toLowerCase().match(/[a-z]+/g) ?? [];
const features = words => [...new Set([...words,...words.slice(1).map((w,i)=>words[i]+" "+w)])];

// Multinomial logistic regression. Fixed order and initial weights make
// rebuilding from the versioned examples deterministic in every worker.
export function trainMotion(rows) {
  const weights=new Map(), anchors=new Set(), samples=[];
  for(const [target,key] of labels.entries()) for(const phrase of rows[key]) {
    const anchor=/\[([a-z]+)\]/.exec(phrase)?.[1];
    if(key!=="abstain" && !anchor) throw new Error("Missing motion word: "+phrase);
    if(anchor) anchors.add(anchor);
    const x=features(tokens(phrase));
    for(const f of x) if(!weights.has(f)) weights.set(f,[0,0,0]);
    samples.push({target,x});
  }
  function probabilities(x) {
    const z=[0,0,0];
    for(const f of x) weights.get(f)?.forEach((w,i)=>z[i]+=w);
    const exp=z.map(v=>Math.exp(v-Math.max(...z)));
    return exp.map(v=>v/(exp[0]+exp[1]+exp[2]));
  }
  for(let epoch=0;epoch<90;epoch++) for(const {target,x} of samples) {
    const p=probabilities(x);
    for(const f of x) {
      const w=weights.get(f);
      for(let i=0;i<3;i++) w[i]+=.32*((i===target?1:0)-p[i]-.002*w[i]);
    }
  }
  return words=>{
    const hits=words.filter(w=>anchors.has(w));
    if(hits.length!==1) return null;
    const p=probabilities(features(words)), best=Math.max(...p), winner=p.indexOf(best);
    if(best<.80 || winner===2) return null;
    return {direction:labels[winner],action:hits[0],score:Math.round(best*1000)/1000};
  };
}

const subjects=[
  ["level",/\b(?:level of the reservoir|level of the lake|water level|lake level|reservoir level|river level|water in the (?:wells?|lake|reservoir|tank|lock chamber)|reservoir|lake|river)\b/i],
  ["pressure",/\b(?:(?:water|fluid|gas|steam|oil|hydraulic|well|air|pore|tank|reactor|pipe|line|chamber) )?pressure(?: (?:in|on|inside) the (?:drill pipe|well|pipe|line|tank|vessel|chamber|reactor))?\b/i],
  ["flow",/\b(?:flow rate|water flow|discharge rate|coolant flow|flow of water|flow)\b/i],
  ["heat",/\b(?:(?:core|steam|coolant|reactor|gas|air|water|oil) )?temperature\b/i],
  ["load",/\b(?:axial load|structural load|live load|deck load|beam load|wind load|snow load|load on the (?:beam|column|deck|pier|cable|joint|foundation|support|bridge))\b/i]
];
const unsafe=/\b(?:no|not|never|cannot|without|before|until|unless|if|whether|will|shall|future|forecast|projected|attempted|intended|recommended|requested|demanded|assuming|assumed|assume|warned|warning|estimated|hypothesis|fictional|imaginary|uncertain|questioned|disproved|suggested|doubted|mistaken|supposedly|theory|misread|falsely|might|could|would|should|may|allegedly|reportedly|suspect\w*|claims?|claimed|disputed|denied|predicted|forecast\w*|possible|risk|likely|expected|designed|plans?|prevent\w*|avoid\w*|mistakenly|supposed|believed|thought|fear\w*|simulation|model|testified|appeared|seemed|incorrectly|hypothetical|false|failed to|suppose|imagine|perhaps|rumou?rs?)\b|n['’]t\b|\?/i;
const modifiers=/^(?:slowly|rapidly|quickly|gradually|still|steadily|sharply|now|fast|suddenly|again|then|finally|further|about|roughly|approximately|significantly|slightly|dramatically|already|consistently|briefly|continuously)$/;
let predict;

export function learnedMotion(line,context="") {
  const text=line.map(w=>String(w.text).trim()).join(" ");
  if(!text || text.length>420 || unsafe.test(context+" "+text) || /\b(?:instead of|rather than|ruled out|political|public|social|financial|economic|oil price|blood|atmosphere of|electoral|sales|traffic|cash|market|workload|psychological|recorded a|software)\b/i.test(context+" "+text)) return null;
  const hits=subjects.flatMap(([kind,re])=>[...text.matchAll(new RegExp(re,"gi"))].map(hit=>({kind,hit})));
  if(hits.length!==1) return null;
  const {kind,hit}=hits[0], prefix=text.slice(0,hit.index).split(/[.!?;]/).pop().trim();
  // Do not turn "the rate at which pressure rose", "the bed of the
  // river" or a conditional recollection into a measured variable.
  const subjectLead=prefix.split(",").pop().trim();
  if(!/^(?:(?:and|but|then|slowly|later|meanwhile|as|when|while|finally|now|by then|over time|at first|during construction|during the test|under load|the gates were closed and) )?(?:the|its|a)?$/i.test(subjectLead)) return null;
  const tail=text.slice(hit.index+hit[0].length);
  const predicate=tail.split(/[.!?;,]/)[0];
  const remainder=tail.slice(predicate.length);
  if(tokens(remainder).some(w=>actionWords.has(w)) ||
      /\b(?:but|instead|actually|supposedly|denied|refuted|reversed|mistaken|unconfirmed)\b/i.test(remainder)) return null;
  const clause=predicate.trim()
    .replace(/^beside it /i,"")
    .replace(/\s+to within (?:a few )?(?:inches|feet) of the top$/i,"")
    .replace(/\s+(?:about )?(?:one|two|three|four|five|six|seven|eight|nine|ten|\d+) (?:inches|feet|meters) (?:an hour|per hour)$/i,"");
  const raw=tokens(clause);
  const offset=/^beside it /i.test(predicate.trim()) ? 2 : 0;
  if(!raw.length || raw.length>10 || /[^a-z\s]/i.test(clause)) return null;
  const core=raw.filter(w=>!modifiers.test(w));
  // Closed grammar for qualifiers: novel action words require labelled
  // examples; a second action or a new subject must not be guessed.
  if(core.some(w=>!vocabulary.has(w)) || /\b(?:and|or|nearly|almost|stopped|unchanged|expected|but|instead)\b/i.test(clause)) return null;
  if(/\b(?:up|down)\b/.test(core.join(" ")) && !/^(?:(?:is |was )?going|went|(?:was )?building|built|builds) (?:back )?(?:up|down)$/.test(core.join(" "))) return null;
  if(/\b(?:built|building|builds)\b/i.test(clause) && !/\bup\b/i.test(clause)) return null;
  predict ??=trainMotion(examples);
  const result=predict(core);
  if(!result) return null;
  // Do not infer a direction from a noun or a fragment truncated mid-verb.
  if (/\b(?:collapse|stable|steady|under|recorded|thought|held|reached|control|measured|limit|remained|high|low|fluctuated)\b/i.test(clause)) return null;
  if (/^(rise|drop|fall|grow|drain|fill)$/.test(result.action) && !core.includes("to")) return null;
  if (/^(water in the wells?)$/i.test(hit[0]) && !/^(rise|rose|rising|risen|fell|fallen|falling|drop|dropped|climbed)$/.test(result.action)) return null;
  if(/^(fill|filled|filling|draining|drain)$/.test(result.action) && !/^(reservoir|lake)$/i.test(hit[0])) return null;
  if(kind==="level" && /^(river|lake|reservoir)$/i.test(hit[0]) && !/^(fill|filled|filling|draining|drain|rose|rises|rising|risen|fell|falls|falling|fallen|receded|recedes|climbed|up|down)$/.test(result.action)) return null;
  const start=text.slice(0,hit.index).trim().split(/\s+/).filter(Boolean).length;
  const trigger=start+hit[0].split(/\s+/).length+offset+raw.indexOf(result.action);
  if(tokens(String(line[trigger]?.text))[0]!==result.action) return null;
  if(!Number.isFinite(line[start]?.start)||!Number.isFinite(line[trigger]?.start)||line[trigger].start<=line[start].start) return null;
  return {...result,kind,start:line[start].start,at:line[trigger].start,evidence:hit[0]+predicate.trimEnd()};
}
const actionWords=new Set([...examples.up,...examples.down].map(s=>s.match(/\[([a-z]+)\]/)[1]));
const vocabulary=new Set(Object.values(examples).flatMap(rows=>rows.flatMap(tokens)));

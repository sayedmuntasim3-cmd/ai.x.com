// Local only. Use the FIRST saved output of animation-replay.mjs --review.
// node local/drawing-evidence.mjs build MAIN_DIR PR_DIR review.json NEW_DIR
// Share only NEW_DIR/blind with the reviewer, keeping the key private.
// node local/drawing-evidence.mjs read NEW_DIR answers.json
import {execFileSync} from "node:child_process";
import {randomInt,randomUUID} from "node:crypto";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";

const json = file => JSON.parse(readFileSync(file,"utf8"));
const check = (ok,message) => { if(!ok) throw new Error(message); };
const sides = ["A","B"];
const verdicts = ["clear","wrong","missing","uncertain"];
const choices = ["A","B","tie","neither"];
const words = t => (t.captions ?? []).flatMap(c=>c.words ?? []);
const near = (a,b,epsilon) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a-b)<=epsilon;

export function validatePair(a,b,report,review) {
  const aw=words(a), bw=words(b);
  check(aw.length && aw.length===bw.length && aw.every((w,i)=>typeof w.text==="string" &&
    w.text===bw[i].text && near(w.start,bw[i].start,.08)), "Narration or word timing differs");
  check(near(a.durationSeconds,b.durationSeconds,.08) && near(b.durationSeconds,report.durationSeconds,.001),
    "Timeline and report durations differ");
  check(review.shortfall===0 && review.sample?.length===20,"Need the saved 20-shot sample");
  check(Number.isInteger(review.requested) && review.requested>=20 && review.delivered>=20,"Missing counts");
  const byId=new Map(b.video.map(v=>[v.id,v]));
  const seen=new Set(), intervals=new Set();
  const receipts=report.stats?.drawingReceipts ?? [];
  check(byId.size===b.video.length && report.stats?.drawingFates?.length===review.requested &&
    new Set(receipts.filter(r=>r.template && r.seconds>0).map(r=>r.id)).size===review.delivered,
    "Sample and joined report disagree");
  return review.sample.map(({start,end})=>{
    check(start>=0 && end>start && end<=Math.min(a.durationSeconds,b.durationSeconds)+.001 &&
      Number.isFinite(start) && Number.isFinite(end),"Invalid interval");
    const matches=receipts.filter(r=>{
      const v=byId.get(r.id);
      return r.template && r.seconds>0 && v?.start===start && v.end===end;
    });
    check(matches.length===1 && !seen.has(matches[0].id) && !intervals.has(start),"Duplicate or unverified sample");
    intervals.add(start);
    seen.add(matches[0].id);
    return {start,end};
  });
}

export function summarizeDrawingPairs(key,answers) {
  check(typeof key?.id==="string" && key.id && answers?.id===key.id && key.rows?.length===20 && answers.rows?.length===20,"Wrong or incomplete review");
  const preference={candidate:0,main:0,tie:0,neither:0}, flags=[];
  for(const [i,{candidate,start,end}] of key.rows.entries()){
    const row=answers.rows[i];
    check(sides.includes(candidate) && row?.number===i+1 && choices.includes(row.choice) &&
      sides.every(s=>verdicts.includes(row[s])) && typeof row.note==="string","Incomplete response at pair "+(i+1));
    const vote=sides.includes(row.choice) ? row.choice===candidate ? "candidate" : "main" : row.choice;
    preference[vote]++;
    for(const side of sides) if(row[side]!=="clear"){
      flags.push({number:i+1,start,end,version:side===candidate?"candidate":"main",issue:row[side],note:row.note});
    }
  }
  return {preference,flags,candidateFlags:flags.filter(f=>f.version==="candidate").length};
}

function probe(file,duration) {
  const meta=JSON.parse(execFileSync("ffprobe",["-v","error","-show_entries","stream=codec_type,duration","-of","json",file]));
  for(const type of ["video","audio"]) check(meta.streams.some(s=>s.codec_type===type &&
    near(Number(s.duration),duration,.15)),type+" missing or wrong duration in "+file);
}
function cut(src,dest,start,duration) {
  execFileSync("ffmpeg",["-nostdin","-v","error","-xerror","-n","-ss",String(start),"-i",src,"-t",String(duration),
    "-map","0:v:0","-map","0:a:0","-map_metadata","-1","-map_chapters","-1","-c:v","libx264","-threads","2",
    "-crf","16","-preset","veryfast","-pix_fmt","yuv420p","-c:a","aac","-b:a","160k","-movflags","+faststart",dest]);
  probe(dest,duration);
}
function build(main,pr,sample,out) {
  const timelines=[main,pr].map(d=>json(join(d,"film.timeline.json")));
  const rows=validatePair(...timelines,json(join(pr,"film.report.json")),json(sample));
  const files=[main,pr].map(d=>join(d,"film.mp4"));
  files.forEach((f,i)=>probe(f,timelines[i].durationSeconds));
  const key={id:randomUUID(),rows:rows.map(r=>({...r,candidate:sides[randomInt(2)]}))};
  const blind=join(out,"blind");
  mkdirSync(out,{mode:0o700});
  mkdirSync(blind);
  writeFileSync(join(out,"key.json"),JSON.stringify(key),{mode:0o600,flag:"wx"});
  for(const [i,r] of key.rows.entries()){
    for(const s of sides) cut(files[Number(s===r.candidate)],join(blind,(i+1)+s+".mp4"),r.start,r.end-r.start);
  }
  writeFileSync(join(blind,"index.html"),drawingReviewPage(key.id),{flag:"wx"});
}
if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [cmd,...args]=process.argv.slice(2);
  if(cmd==="build" && args.length===4) build(...args);
  else if(cmd==="read" && args.length===2) console.log(JSON.stringify(summarizeDrawingPairs(json(join(args[0],"key.json")),json(args[1])),null,2));
  else throw new Error("build MAIN_DIR PR_DIR review.json NEW_DIR | read NEW_DIR answers.json");
}

export function drawingReviewPage(id){
  check(/^[a-f0-9-]{36}$/.test(id),"Invalid review ID");
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Drawing review</title>
<style>
*{box-sizing:border-box} body{background:#091520;color:#ebf4fa;font:16px/1.5 system-ui;margin:0}
main{max-width:1250px;margin:auto;padding:clamp(14px,3vw,40px)}
header,footer{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
h1{font-size:24px;margin:0}p{color:#bed1e0}strong{color:#67ded3}
section{display:grid;grid-template-columns:1fr 1fr;gap:18px}
article{min-width:0;background:#122638;border:1px solid #28445b;border-radius:14px;overflow:hidden}
video{display:block;width:100%;aspect-ratio:16/9;background:black}
label{display:block;margin:14px 0}article label{margin:14px}
button,select,textarea{font:inherit;color:inherit;border-radius:7px;padding:9px;background:#172e41;border:1px solid #50728d}
textarea,select{width:100%;display:block;margin-top:5px}button{cursor:pointer}button:disabled{opacity:.5;cursor:default}
#save{background:#65dfce;color:#071e28;font-weight:bold}
@media(max-width:650px){section{grid-template-columns:1fr}article label{margin:8px}h1{font-size:21px}}
</style><main>
<header><h1>Drawing review</h1><strong id="count"></strong></header>
<p>Play each clip with sound. Check structure, numbers, causes and labels against the narration and sources. Flag a missing, frozen or cropped drawing. Mark uncertainty if you cannot verify a claim.</p>
<section>${sides.map(s=>'<article><video controls playsinline preload="metadata" aria-label="Clip '+s+'"></video><label>Clip '+s+'<select id="'+s+'"><option value="">Select a finding</option><option value="clear">Verified, no issue</option><option value="wrong">Factual error</option><option value="missing">Missing or defective drawing</option><option value="uncertain">Cannot verify</option></select></label></article>').join("")}</section>
<label>Which explains the narration more clearly?<select id="choice"><option value="">Select one</option><option>A</option><option>B</option><option value="tie">Equal</option><option value="neither">Neither</option></select></label>
<label>Evidence or correction<textarea id="note" rows="2" placeholder="Identify the part, claim or frame that needs attention."></textarea></label>
<footer><button id="back">Previous</button><span id="status" aria-live="polite"></span><button id="next">Next</button><button id="save">Export review</button></footer>
</main><script>
const id="${id}", find=x=>document.getElementById(x), videos=[...document.querySelectorAll("video")];
let at=0,rows=Array.from({length:20},(_,i)=>({number:i+1,A:"",B:"",choice:"",note:""}));
try{const old=JSON.parse(localStorage.getItem(id));if(old?.length===20)rows=old}catch{}
function update(){
 const done=rows.filter(r=>r.A&&r.B&&r.choice).length;
 find("status").textContent=done+" of 20 rated";
 find("save").disabled=done!==20;
 try{localStorage.setItem(id,JSON.stringify(rows))}catch{find("status").textContent+=" · Keep this tab open"}
}
function show(i){
 at=i;find("count").textContent="Pair "+(i+1)+" / 20";
 videos.forEach((v,j)=>{v.pause();v.src=(i+1)+(j?"B":"A")+".mp4"});
 for(const k of ["A","B","choice","note"]){
  find(k).value=rows[i][k];
  find(k).oninput=()=>{rows[i][k]=find(k).value;update()};
 }
 find("back").disabled=!i;find("next").disabled=i===19;update();
}
videos.forEach((v,j)=>v.onplay=()=>videos[1-j].pause());
find("back").onclick=()=>show(at-1);find("next").onclick=()=>show(at+1);
find("save").onclick=()=>{
 const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([JSON.stringify({id,rows})],{type:"application/json"}));
 a.download="answers.json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
show(0);
</script></html>`;
}

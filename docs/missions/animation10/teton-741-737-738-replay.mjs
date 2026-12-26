import fs from "node:fs";
import path from "node:path";
import {pathToFileURL} from "node:url";
const root=path.resolve(process.argv[4] || path.dirname(new URL(import.meta.url).pathname));
const repo=path.resolve(process.argv[2]);
const {filmMoments,placeForTopic,cinemaOf,cinemaPlaces}=await import(pathToFileURL(repo+"/render/cinema/cinema-shots.mjs"));
const {applyVisualPlan}=await import(pathToFileURL(repo+"/render/visual-plan.mjs"));
const read=(p)=>JSON.parse(fs.readFileSync(path.join(root,p)));
const words=read("run/words.json").words,shots=read("run/shots.json").shots,plan=read("run/visual-plan.json"),fps=30;
const frame=t=>Math.round(t*fps);
const caps=[{start:0,end:shots.at(-1).end,words}];
const base="https://ai-x-com.sayedmuntasim3.workers.dev/api/banks/";
const own={topic:"Teton Dam Failure",place:placeForTopic("Teton Dam Failure"),base:base+"cinema-teton-dam/files/",manifest:read("teton-live.json")};
const currentRoom={place:cinemaPlaces().find(p=>p.rooms),base:base+"cinema-rooms/files/",manifest:read("rooms-live.json")};
const ready=Object.fromEntries(currentRoom.place.shots.map(s=>[s.id,{ok:true,file:s.id+".mp4",seconds:s.seconds}]));
const video0=shots.map(s=>({id:s.id,scene:s.scene,type:"clip",url:"placeholder:"+s.id,still:true,start:s.start,end:s.end,frames:frame(s.end)-frame(s.start),filmTopic:"dam",said:s.subject}));
let rows=[];
for(const mode of ["placeholder","protected-titles"]) {
 const video=video0.map((v,i)=> mode==="protected-titles"&&shots[i].type==="title"?{...v,type:"card",shotType:"title",chapterTitle:shots[i].subject}:v);
 for(const rooms of [null,currentRoom,{...currentRoom,manifest:{clips:ready}}]) {
  const bank=rooms===null?"event-only":rooms===currentRoom?"five-live-rooms":"all-ready-room-fixture";
  const moments=filmMoments({...own,rooms},caps);
  const ordered=process.argv.includes("--authored-first");
  const stage1=applyVisualPlan(video,{moments:ordered?moments.filter(m=>!m.graphic.data.cinema.room):moments},{captions:caps,fps});
  const authoredPass=applyVisualPlan(stage1.video,plan,{captions:caps,fps});
  const stage2=ordered?applyVisualPlan(authoredPass.video,{moments:moments.filter(m=>m.graphic.data.cinema.room)},{captions:caps,fps}):authoredPass;
  const cinema=stage2.video.filter(v=>cinemaOf(v)).map(v=>({shot:cinemaOf(v).shot,start:v.start,end:v.end,frames:v.frames,phaseStart:cinemaOf(v).phaseStart??null,phaseEnd:cinemaOf(v).phaseEnd??null,room:!!cinemaOf(v).room,quote:v.said}));
  const invalid=cinema.filter(v=>(v.phaseStart!==null&&frame(v.start)/fps<v.phaseStart-1e-8)||(v.phaseEnd!==null&&frame(v.end)/fps>v.phaseEnd));
  const beforeReset=cinema.filter(v=>v.start<8.97);
  const authored=stage2.video.filter(v=>v.visualPlan&&!cinemaOf(v)).map(v=>({quote:v.said,start:v.start,end:v.end}));
  const titles=video.filter(v=>v.shotType==="title");
  const lostTitles=titles.filter(v=>!stage2.video.some(x=>x.id===v.id&&x.start===v.start&&x.end===v.end));
  rows.push({mode,bank,words:words.length,shots:video.length,inputFrames:video.reduce((n,v)=>n+v.frames,0),outputFrames:stage2.video.reduce((n,v)=>n+v.frames,0),eventCinema:cinema.filter(v=>!v.room).length,rooms:cinema.filter(v=>v.room).length,authored:authored.length,invalid,beforeReset,lostTitles:lostTitles.map(v=>v.id),cinema,authoredCards:authored,stage1Left:stage1.left,stage2Left:stage2.left});
 }
}
fs.writeFileSync(path.join(root,process.argv[3]),JSON.stringify(rows,null,2));
for(const x of rows) console.log(JSON.stringify({...x,cinema:undefined,authoredCards:undefined,stage1Left:undefined,stage2Left:undefined}));

// Replay retention and cold open on saved films: node replay.mjs <folder holding <run>/film/film.timeline.json ...>
import {readFileSync as R} from 'node:fs';
const B=new URL('../../../../engine/src/',import.meta.url).href;
const M=await import(B+'retention-proxy.mjs'),F=await import(B+'film-motion.mjs');
for(const r of process.argv.slice(2)){const t=JSON.parse(R(`${r}/film/film.timeline.json`));
const a=M.renderedAttention({video:t.video,sfx:t.sfx,loops:[],durationSeconds:t.durationSeconds}),u=M.renderedAttention({video:t.video,sfx:t.sfx,loops:[],durationSeconds:t.durationSeconds,questionsUnread:true});
const c=F.filmMotion(t.video,{captions:t.captions,sfx:t.sfx}).coldOpen;
console.log(r,"ret",a.outOf10,a.score,"unread",u.outOf10,"move",a.signals.movement,"cold",JSON.stringify(c))}

// Ledger vs free reader on saved films: NODE_USE_ENV_PROXY=1 GROQ_API_KEY=... node reader.mjs <run folders>
import {readFileSync as R} from 'node:fs';
const Z=new URL('../../../../',import.meta.url).href;
const {identifyLoops}=await import(Z+'engine/src/open-loops.mjs'),{filmLoops}=await import(Z+'engine/src/curiosity.mjs'),{answerLoops,LOOP_STAGE}=await import(Z+'engine/src/loop-answers.mjs'),{renderedAttention}=await import(Z+'engine/src/retention-proxy.mjs'),{groqModel}=await import(Z+'worker/groq.mjs');
const model=groqModel({apiKey:process.env.GROQ_API_KEY||'dummy'});
for(const r of process.argv.slice(2)){const t=JSON.parse(R(`${r}/film/film.timeline.json`));
const words=t.captions.flatMap(c=>c.words??[]);
const scenes=[{sc:'SC0001',narration:words.map(w=>w.text).join(' '),words,start:0,end:t.durationSeconds}];
const voice=identifyLoops(scenes);
const res=await answerLoops(voice,scenes,async(system,user)=>String((await model.call({stage:LOOP_STAGE,system:[{text:system}],messages:[{role:'user',content:[{text:user}]}],maxTokens:2000,effort:'low'})).text??''));
for(const [name,v] of [['ledger',voice],['reader',res.loops]]){const loops=filmLoops(scenes,{duration:t.durationSeconds,voice:v});const a=renderedAttention({video:t.video,sfx:t.sfx,loops,durationSeconds:t.durationSeconds});console.log(r,name,a.outOf10,a.score,'question',a.signals.question,'loops',loops.length,'paid',loops.filter(l=>l.paid).length)}
console.log(r,'asked',res.asked,'found',res.found,res.loops.filter(l=>l.paidBy==='reader').map(l=>`${Math.round(l.openedAt)}->${Math.round(l.paidAt)} "${l.question.slice(0,60)}" = "${l.answer.slice(0,70)}"`).join('\n  '));}

import {readFile,writeFile,readdir} from "node:fs/promises";
import {execFile} from "node:child_process";import {promisify} from "node:util";
import {centredScores} from "../../../../../engine/src/bank-lines.mjs";
const S=".";const J=async f=>JSON.parse(await readFile(f,"utf8"));
const src=(await readFile(S+"/lines.mjs","utf8")).match(/const L=(\{[\s\S]*?\}\}\]?\});?\n/)?.[1]??(await readFile(S+"/lines.mjs","utf8")).split("const L=")[1].split("\nfor(const")[0].replace(/;$/,"");
const L=eval("("+src+")");
const V={};
for(const [n,[run,pool,want]] of Object.entries(L)){
  const bank=(await J(`${S}/replay-${n}/topic-bank.json`)).filter(e=>e?.url&&e.still!==false&&e.aiGenerated!==true&&!e.says);
  const sent=await J(`${S}/${n}-lines.json`);
  const told=bank.map(e=>`${e.title??""}. ${e.caption??""}`.slice(0,240));
  const ctx=sent.map((s,i)=>((i?sent[i-1].t.trim()+" ":"")+s.t.trim()));
  const texts=[...sent.map(s=>s.t.trim()),...told,...ctx];
  let a;try{a=await J(`${S}/vec-${n}.json`)}catch{
    await writeFile(`${S}/req.json`,JSON.stringify({texts,images:bank.map((e,i)=>({id:String(i),url:e.url})),vectors:true,fetch_workers:6,fetch_budget_seconds:180,budget_seconds:600}));
    await promisify(execFile)("python3",["../../../../../render/asset-rank/rank.py","score",`${S}/req.json`,`${S}/vec-${n}.json`],{maxBuffer:1<<26});a=await J(`${S}/vec-${n}.json`)}
  const items=pool?await J(`${S}/${pool}.json`):null;
  V[n]={bank,sent,a,line:a.textVectors.slice(0,sent.length),told:a.textVectors.slice(sent.length,sent.length+told.length),ctx:a.textVectors.slice(sent.length+told.length),shown:bank.map((_,i)=>a.vectors?.[String(i)]??null),
    want:Object.entries(want).map(([k,w])=>[k-1,w instanceof RegExp?new Set(bank.filter(b=>w.test(b.title)).map(b=>b.url)):new Set(w.map(i=>items[i-1].u))])};
}
const add=(x,y)=>x.map((v,i)=>v+y[i]);
const norm=v=>{const m=Math.hypot(...v);return v.map(x=>x/m)};
for(const [name,wShown,mode] of [["now (0.5)",0.5,"line"],["told .75",0.25,"line"],["told only",0,"line"],["shown only",1,"line"],["context .5",0.5,"both"],["context told.75",0.25,"both"]]){
  let h1=0,h3=0,h10=0,n=0;const miss=[];
  for(const [film,f] of Object.entries(V)){
    const q=mode==="line"?f.line:f.line.map((l,i)=>norm(add(l,f.ctx[i])));
    const sh=centredScores(q,f.shown),tl=centredScores(q,f.told);
    for(const [k,good] of f.want){n++;
      const r=f.bank.map((b,i)=>({u:b.url,s:wShown*(Number.isFinite(sh[k][i])?sh[k][i]:0)+(1-wShown)*tl[k][i]})).sort((a,b)=>b.s-a.s);
      const p=r.findIndex(x=>good.has(x.u));if(p===0)h1++;if(p>=0&&p<3)h3++;if(p>=0&&p<10)h10++;else miss.push(film[0]+(k+1)+":"+(p+1));}
  }
  console.log(name.padEnd(16),"top1",h1,"top3",h3,"top10",h10,"of",n,"| far:",miss.join(" "));
}

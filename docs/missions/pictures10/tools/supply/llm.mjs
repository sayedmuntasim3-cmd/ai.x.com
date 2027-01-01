import {readFile,writeFile} from "node:fs/promises";
import {centredScores} from "../../../../../engine/src/bank-lines.mjs";
const S=".";const J=async f=>JSON.parse(await readFile(f,"utf8"));
const L=eval("("+(await readFile(S+"/lines.mjs","utf8")).split("const L=")[1].split("\nfor(const")[0].replace(/;$/,"")+")");
const K=Number(process.argv[2]??20);
const right={hyatt:[1,2,6,9,14,15,16,17,18,19,20,22,23,25,30,33,34],surf:[2,6,7,8,9,13,14,16,18,24],dwh:[7,11,12,13,19,20,21,24,26,28]};
const res=[];let t0=Date.now();
for(const [n,[run,pool,want]] of Object.entries(L)){
  const bank=(await J(`${S}/replay-${n}/topic-bank.json`)).filter(e=>e?.url&&e.still!==false&&e.aiGenerated!==true&&!e.says);
  const sent=await J(`${S}/${n}-lines.json`),a=await J(`${S}/vec-${n}.json`);
  const told=a.textVectors.slice(sent.length,sent.length+bank.length),shown=bank.map((_,i)=>a.vectors?.[String(i)]??null);
  const sh=centredScores(a.textVectors.slice(0,sent.length),shown),tl=centredScores(a.textVectors.slice(0,sent.length),told);
  const items=pool?await J(`${S}/${pool}.json`):null;
  for(const s of sent){const k=s.n-1;if(right[n].includes(s.n))continue;
    const top=bank.map((b,i)=>({b,s:((Number.isFinite(sh[k][i])?sh[k][i]:0)+tl[k][i])/2})).sort((x,y)=>y.s-x.s).slice(0,K);
    const list=top.map((x,i)=>`${i+1}. ${`${x.b.title??""}. ${x.b.caption??""}`.replace(/\s+/g," ").slice(0,160)}`).join("\n");
    const body={temperature:0,max_tokens:8,messages:[{role:"user",content:`A documentary narrator says:\n"${(sent[k-1]?.t??"").trim()} >>> ${s.t.trim()} <<<"\n\nArchive pictures, by their captions:\n${list}\n\nWhich one picture shows what the marked sentence (>>> <<<) says? It must show that very thing, not only the same story. Answer with its number alone. Answer 0 if none shows it.`}]};
    const r=await (await fetch("http://127.0.0.1:8093/v1/chat/completions",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)})).json();
    const p=Number((r.choices?.[0]?.message?.content??"").match(/\d+/)?.[0]??0);
    const w=want[s.n];const good=w?(w instanceof RegExp?bank.filter(b=>w.test(b.title)).map(b=>b.url):w.map(i=>items[i-1].u)):[];
    res.push({n,k:s.n,has:!!w,pick:p?top[p-1]?.b.title:null,url:p?top[p-1]?.b.url:null,hit:!!(p&&good.includes(top[p-1]?.b.url)),matcherHit:good.includes(top[0].b.url),line:s.t.trim()});
  }
}
await writeFile(S+"/llm.json",JSON.stringify(res,null,1));
const h=res.filter(x=>x.has),m=res.filter(x=>!x.has);
console.log("K",K,"seconds/line",((Date.now()-t0)/1000/res.length).toFixed(1));
console.log("lines with a picture:",h.length,"brain hit",h.filter(x=>x.hit).length,"matcher top1 hit",h.filter(x=>x.matcherHit).length,"brain said none",h.filter(x=>!x.pick).length);
console.log("must-draw lines:",m.length,"brain still picked",m.filter(x=>x.pick).length);

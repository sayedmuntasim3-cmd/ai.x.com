import {bankLinesRun} from "../../../../../local/bank-lines.mjs";
import {readFile,writeFile,cp,mkdir,readdir} from "node:fs/promises";
const S=".";
const J=async f=>JSON.parse(await readFile(f,"utf8"));
const L={hyatt:["53096633338","phy",{4:[7],5:[2,8,32],8:[5],10:[3,8],11:[15],12:[3,8],13:[8,6],21:[15,16],26:[21,13,10,6],27:[15,32],31:[7],32:[41,38,43],35:[36,37],36:[36,37,16]}],
 surf:["53096631216","psu",{3:[19,42,18,46],4:[12,13],19:[26,50,30,55],27:[12,13]}],
 dwh:["53097949687",null,{5:/gas rising/i,6:/gas rising/i,8:/on fire|fire boats/i,9:/on fire|fire boats/i}]};
for(const [n,[run,pool,want]] of Object.entries(L)){
  const prep=`${S}/${run}/prep/`+(await readdir(`${S}/${run}/prep`))[0]+"/run";
  const dir=`${S}/replay-${n}`;await mkdir(dir,{recursive:true});
  await cp(`${prep}/topic-bank.json`,`${dir}/topic-bank.json`);
  await writeFile(`${dir}/media-C1.json`,JSON.stringify({shots:(await J(`${S}/${n}-lines.json`)).map(s=>({id:"L"+s.n,start:s.s,end:s.e,sentence:s.t.trim()}))}));
  await bankLinesRun({run:dir,log:l=>console.log(n,l)});
  const out=await J(`${dir}/topic-bank-lines.json`), bank=await J(`${dir}/topic-bank.json`), sent=await J(`${S}/${n}-lines.json`);
  const items=pool?await J(`${S}/${pool}.json`):null;
  for(const [k,w] of Object.entries(want)){
    const s=sent[k-1];
    const good=w instanceof RegExp?new Set(bank.filter(b=>w.test(b.title)).map(b=>b.url)):new Set(w.map(i=>items[i-1].u));
    const ls=out.filter(l=>Math.min(l.end,s.e)-Math.max(l.start,s.s)>1);
    let best=null,top="";
    for(const l of ls){const i=l.options.findIndex(o=>good.has(o.url));if(i>=0&&(best===null||i<best))best=i;if(!top&&l.options[0])top=(bank.find(b=>b.url===l.options[0].url)?.title??"").slice(0,50)+" "+l.options[0].score}
    console.log(n,k,"rank",best===null?"-":best+1,"of",ls[0]?.options.length??0,"| top:",top);
  }
}

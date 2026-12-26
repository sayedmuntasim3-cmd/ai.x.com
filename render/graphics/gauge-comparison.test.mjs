import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {MOTION_TEMPLATES} from "./motion-kit.mjs";
import {loadPlaywright} from "./render-graphic.mjs";
import {isReading,isQualitativeComparison} from "./gauge-reading.mjs";
import {applyVisualPlan} from "../visual-plan.mjs";
import {putOnPictures} from "../on-picture-plan.mjs";

const F={width:1280,height:720,fps:30,seconds:6.5};
const actual=JSON.parse(readFileSync(new URL("../../docs/voices/v5/23-teton-dam-v5.visuals.json",import.meta.url),"utf8")).moments.filter(m=>isQualitativeComparison(m.graphic?.data));
const numeric={title:"Pressure",items:[{label:"Drill pipe",value:.5,text:"1,400 psi"}]};
const adjectives={title:"The regulator",items:[{label:"Engineers",value:.14,text:"Too few"},{label:"Rules",value:.9,text:"Behind"}]};
test("only a number with a unit can make a dial; arbitrary judgments cannot position a needle",()=>{
  assert.ok(isReading(numeric.items[0]));assert.ok(!isReading(adjectives.items[0]));
  assert.match(MOTION_TEMPLATES.gauges.html(numeric,F),/class="nd"/);
  const original=MOTION_TEMPLATES.gauges.html(adjectives,F);
  assert.doesNotMatch(original,/class="nd"/);assert.match(original,/class="qual-row"/);
  assert.equal(original,MOTION_TEMPLATES.gauges.html({...adjectives,items:adjectives.items.map(i=>({...i,value:0}))},F));
  assert.equal(actual.length,2);
  for(const m of actual){
    assert.ok(m.graphic.data.items.every(i=>i.value===undefined));
    const h=MOTION_TEMPLATES.gauges.html(m.graphic.data,F);
    assert.match(h,/class="qual-water"/);assert.doesNotMatch(h,/class="nd"/);
  }
  assert.throws(()=>MOTION_TEMPLATES.gauges.html({...numeric,comparison:"rock-flow"},F),/malformed qualitative comparison/);
});
test("source-authored visual contrast retains its slot, requires a genuinely heard action, and cannot become a random picture",()=>{
  const v=[{id:"a",type:"clip",start:90,end:96,frames:180,url:"fixture:a"},{id:"b",type:"clip",start:96,end:102,frames:180,url:"fixture:b"},{id:"c",type:"clip",start:102,end:108,frames:180,url:"fixture:c"}];
  const m={...actual[0],at:100,seconds:6,actionQuote:"water passes"};
  const words=[{text:"water",start:102.5,end:102.7,timing:"heard"},{text:"passes",start:102.7,end:103,timing:"heard"}];
  const p=applyVisualPlan(v,{moments:[m]},{captions:[{words}],fps:30});
  assert.equal(p.placed.length,1);
  const g=p.video.find(x=>x.visualPlan);
  assert.equal(g.graphic.data.actionEvidence.timing,"heard");assert.equal(g.graphic.data.actionAt,2.5);
  assert.equal(p.video.reduce((a,b)=>a+b.frames,0),540);
  putOnPictures(p.video,{hold(){throw new Error("a designed physical contrast must not be replaced");},captions:[{words}]});
  assert.equal(g.type,"card");assert.equal(g.graphic.data.comparison,"rock-flow");
  const missing=applyVisualPlan(v,{moments:[m]},{captions:[{words:words.map(x=>({...x,timing:"estimated"}))}],fps:30});
  assert.equal(missing.placed.length,0);assert.equal(missing.left[0].why,"action not uniquely heard in placed slot");
});
test("actual visual comparisons: cue-aligned motion, safe typography and repeatable reverse seeks at both resolutions",{skip:!loadPlaywright(),timeout:180000},async()=>{
  const browser=await loadPlaywright().chromium.launch();
  try{
    for(const [i,m] of actual.entries())for(const [W,H] of [[1280,720],[640,360]]){
      const page=await browser.newPage({viewport:{width:W,height:H}});const errors=[];page.on("pageerror",e=>errors.push(String(e)));
      const cue=i===0?3.095:4.46;
      try{
        await page.setContent(MOTION_TEMPLATES.gauges.html({...m.graphic.data,actionAt:cue},{...F,width:W,height:H}));
        const r=await page.evaluate(({W,H,seconds})=>{
          let action=null;const violations=[];let start="",end="";
          const control=()=>JSON.stringify([...document.querySelectorAll(".qual-water,#qual-top,#qual-bottom,.qual-grain,.v")].map(e=>[e.getAttribute("d"),e.getAttribute("cx"),e.getAttribute("cy"),e.style.opacity,e.style.strokeDashoffset]));
          for(let f=0;f<Math.round(seconds*30);f++){
            window.__seek(f/30);if(f===0)start=control();if(f===Math.round(seconds*30)-1)end=control();
            if(action===null&&[...document.querySelectorAll('.qual-water[data-step="1"]')].some(e=>Number(e.style.opacity)>0))action=f;
            const boxes=[...document.querySelectorAll(".dg text")].filter(e=>Number(getComputedStyle(e).opacity)>.2).map(e=>({text:e.textContent,r:e.getBoundingClientRect()}));
            for(const b of boxes)if(b.r.left<W*.05-1||b.r.right>W*.95+1||b.r.top<H*.05-1||b.r.bottom>H*.95+1)violations.push([f,"outside",b.text]);
            for(let j=0;j<boxes.length;j++)for(let k=j+1;k<boxes.length;k++){const a=boxes[j],b=boxes[k];if(Math.min(a.r.right,b.r.right)-Math.max(a.r.left,b.r.left)>1&&Math.min(a.r.bottom,b.r.bottom)-Math.max(a.r.top,b.r.top)>1)violations.push([f,"overlap",a.text,b.text]);}
          }
          window.__seek(0);return{action,violations,reversed:control()===start,moving:start!==end,mode:globalThis.eval("D.mode"),T:globalThis.eval("T"),needles:document.querySelectorAll(".nd").length};
        },{W,H,seconds:F.seconds});
        assert.equal(r.mode,m.graphic.data.comparison);assert.equal(r.T,F.seconds);assert.equal(r.needles,0);
        assert.ok(Math.abs(r.action/30-cue)<=1/30);assert.ok(r.reversed&&r.moving);
        assert.deepEqual(r.violations,[]);assert.deepEqual(errors,[]);
      }finally{await page.close();}
    }
  }finally{await browser.close();}
});

test("all actual word-only comparisons have equal panels and readable labels, and no dial",{skip:!loadPlaywright(),timeout:180000},async()=>{
  const dir=new URL("../../docs/voices/v5/",import.meta.url);
  const cases=readdirSync(dir).filter(f=>f.endsWith(".visuals.json")).flatMap(f=>JSON.parse(readFileSync(new URL(f,dir),"utf8")).moments).filter(m=>m.graphic?.template==="gauges"&&!m.graphic?.data?.comparison&&!m.graphic.data.items.some(isReading));
  assert.ok(cases.length>=13);
  const browser=await loadPlaywright().chromium.launch();
  try{
    for(const m of cases)for(const [W,H] of [[1280,720],[640,360]]){
      const page=await browser.newPage({viewport:{width:W,height:H}});const errors=[];page.on("pageerror",e=>errors.push(String(e)));
      try{
        await page.setContent(MOTION_TEMPLATES.gauges.html(m.graphic.data,{...F,width:W,height:H,seconds:m.seconds}));
        const r=await page.evaluate(({W,H,seconds})=>{
          window.__seek(seconds-.2);
          const b=[...document.querySelectorAll(".dg text")].map(e=>({text:e.textContent,r:e.getBoundingClientRect()}));
          const bad=[];
          for(const x of b)if(x.r.left<W*.05-1||x.r.right>W*.95+1||x.r.top<H*.05-1||x.r.bottom>H*.95+1)bad.push(["outside",x.text]);
          for(let j=0;j<b.length;j++)for(let k=j+1;k<b.length;k++){const a=b[j],c=b[k];if(Math.min(a.r.right,c.r.right)-Math.max(a.r.left,c.r.left)>1&&Math.min(a.r.bottom,c.r.bottom)-Math.max(a.r.top,c.r.top)>1)bad.push(["overlap",a.text,c.text]);}
          return{bad,needles:document.querySelectorAll(".nd").length,widths:[...document.querySelectorAll(".qual-row>rect:first-child")].map(e=>e.getAttribute("width"))};
        },{W,H,seconds:m.seconds});
        assert.deepEqual(errors,[]);assert.equal(r.needles,0);assert.equal(r.widths.length,m.graphic.data.items.length);assert.equal(new Set(r.widths).size,1);
        assert.deepEqual(r.bad,[],m.graphic.data.title+" @"+W);
      }finally{await page.close();}
    }
  }finally{await browser.close();}
});

import test from "node:test";
import assert from "node:assert/strict";
import {breach,reconstruction} from "./reconstruction.mjs";
import {voiceScenes,directScenes} from "./voice-scenes.mjs";

test("finite-volume dam release conserves water at reflecting boundaries",()=>{
  const mass=t=>breach(t).h.reduce((a,b)=>a+b,0);
  for (let i=1;i<=32;i++){
    const t=i/20;
    assert.ok(Math.abs(mass(t)-mass(0))<1e-8);
    assert.ok(breach(t).h.every(h=>h>0&&Number.isFinite(h)));
  }
  assert.ok(breach(.8).q[16]>0);
});

test("failure verb aligns across captions without rewiring a video source",()=>{
  const captions=[{start:0,end:1,text:"The dam"},{start:1,end:3,text:"gave way.",words:[{text:"gave",start:1.25},{text:"way.",start:1.6}]}];
  const t={captions,video:[{type:"clip",id:"a",start:0,end:3,still:true}]};
  assert.equal(directScenes(t)[0].actionAt,1.25);
  assert.deepEqual(directScenes(t),[]);
  assert.equal(t.video[0].graphic.data.simulation,"dam");
  assert.deepEqual(directScenes({captions,video:[{type:"clip",start:0,end:3}]}),[]);
  for(const text of ["The bridge never collapsed.","What if the tower fell?","The dam could have failed."])
    assert.deepEqual(voiceScenes([{text,start:0,end:4}]),[]);
});

test("building falls continuously, picks up each slab on contact and rests on the ground",()=>{
  // Front elevation. Recover the moving top slab's center from the rendered
  // front face so the check includes the geometry used in the canvas.
  function height(seconds){
    const t=seconds/1.65,T=1.6,p=t/T;
    const k=960*(.032+.002*p*p*(3-2*p))*42/(42-2.5);
    let path,center=Infinity;
    const ctx={
      clearRect(){},createRadialGradient(){return {addColorStop(){}}},save(){},translate(){},
      scale(){},fillRect(){},restore(){},beginPath(){path=[]},moveTo(x,y){path.push([x,y])},
      lineTo(x,y){path.push([x,y])},closePath(){},stroke(){},
      fill(){
        if(path.every(([x])=>Math.abs(Math.abs(x-480)-5*k)<1e-8))
          center=Math.min(center,path.reduce((a,[,y])=>a+y,0)/4);
      }
    };
    reconstruction({width:960,height:540,getContext:()=>ctx},"building",t,T,0,breach,{angle:0,arc:0,elevation:0});
    return 3+(540*.54-center)/k;
  }
  const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} vs ${b}`);
  const hit=Math.sqrt(2*(1.2-.25)/9.81);
  close(height(0),9.6);
  close(height(.123),9.6-4.905*.123**2);
  close(height(hit),9.6-.95);
  close(height(hit+.02),9.6-.95-9.81*hit*.02/2-4.905*.02**2);
  close(height(2.5),7*.25+.125);
  close(height(.123),9.6-4.905*.123**2);
});

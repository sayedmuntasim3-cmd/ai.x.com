// Runs inside the existing page's seek, after the artwork moves. Measure the actual
// loaded typeface in screen pixels. Never accumulate a previous frame's correction.
export const FRAME_LABELS = `
function fitLabels(selector, top, bottom) {
  const w=innerWidth,h=innerHeight, pad=.06*w, gap=.018*h;
  const used=[];
  for(const e of document.querySelectorAll(selector)){
    // Place type above every later shape, not just above its own part.
    // Keep any moving parent as the source of its local transform.
    if(e.matches('text.l') && !e.plate){
      const svg=e.ownerSVGElement,ns=svg.namespaceURI;
      const g=document.createElementNS(ns,'g'),plate=document.createElementNS(ns,'rect');
      e.sourceGroup=e.parentNode;
      g.setAttribute('data-plate','');
      plate.setAttribute('fill','#071522');
      plate.setAttribute('rx','.85');
      svg.append(g);g.append(plate,e);e.plate=plate;
    }
    if(e.plate){
      const local=e.ownerSVGElement.getScreenCTM().inverse().multiply(e.sourceGroup.getScreenCTM());
      e.parentNode.setAttribute('transform',local.toString());
      e.plate.style.opacity=e.style.opacity;
    }
    e.removeAttribute('dx'); e.removeAttribute('dy');
    if(!e.textContent || +getComputedStyle(e).opacity===0)continue;
    const m=e.getScreenCTM(), scale=Math.hypot(m.a,m.b);
    if(!scale)continue;
    e.style.fontSize=(.048*h/scale)+'px';
    e.style.strokeWidth=(.009*h/scale)+'px';
    const r=e.getBoundingClientRect();
    const x=Math.max(pad,Math.min(w-pad-r.width,r.left));
    const lo=top*h,hi=bottom*h-r.height;
    const clamp=y=>Math.min(hi,Math.max(lo,y));
    const near=used.filter(b=>x<b.right+gap && x+r.width>b.left-gap);
    const ys=[clamp(r.top),lo,hi,...near.flatMap(b=>[b.top-gap-r.height,b.bottom+gap])];
    const y=ys.filter(v=>v>=lo && v<=hi && near.every(b=>v>=b.bottom+gap-.01 || v+r.height<=b.top-gap+.01))
      .sort((a,b)=>Math.abs(a-r.top)-Math.abs(b-r.top))[0] ?? clamp(r.top);
    used.push({left:x,right:x+r.width,top:y,bottom:y+r.height});
    const inv=m.inverse(),dx=x-r.left,dy=y-r.top;
    e.setAttribute('dx',inv.a*dx+inv.c*dy);
    e.setAttribute('dy',inv.b*dx+inv.d*dy);
    if(e.plate){
      const b=e.getBBox(),pad=h*.006/scale;
      e.plate.setAttribute('transform',e.getAttribute('transform')||'');
      e.plate.setAttribute('x',b.x-pad*1.6);e.plate.setAttribute('y',b.y-pad);
      e.plate.setAttribute('width',b.width+pad*3.2);e.plate.setAttribute('height',b.height+pad*2);
    }
  }
}`;

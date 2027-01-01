// Runs inside the existing page's seek, after the artwork moves. Measure the actual
// loaded typeface in screen pixels. Never accumulate a previous frame's correction.
export const FRAME_LABELS = `
function fitLabels(selector, top, bottom) {
  const w=innerWidth,h=innerHeight, pad=.06*w, gap=.018*h;
  const used=[];
  for(const e of document.querySelectorAll(selector)){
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
  }
}`;

// Offline explanatory geometry, not a numerical reconstruction. All lengths
// and displacements are dimensionless. No texture, forecast or site data.
import {page,esc} from "./templates.mjs";

// Stateless so reverse seeks and rendering two halves on different workers
// reproduce the exact same physical phase. The local y axis points up.
export function solidGeometry(kind,t,at,duration){
  const dt=Math.max(0,t-at),q=Math.min(1,dt/Math.max(.1,duration-at)*1.28);
  const p=q*q*(3-2*q),tau=Math.PI*2,faces=[];
  const steel=0,light=1,gold=2,blue=3,stone=4,ink=5,foam=6,smoke=7;
  const face=(a,b,c,d,color)=>faces.push({v:[a,b,c,d],color});
  function loft(rings,color,cap=true){
    const n=rings[0].length;
    for(let k=1;k<rings.length;k++)for(let i=0;i<n;i++){
      const j=(i+1)%n;
      face(rings[k-1][i],rings[k-1][j],rings[k][j],rings[k][i],typeof color==="function"?color(i,k):color);
    }
    if(cap)for(const ring of [rings[0],rings.at(-1)])for(let i=1;i<n-1;i++)
      face(ring[0],ring[i],ring[i+1],ring[0],typeof color==="function"?color(i,0):color);
  }
  const list=(n,f)=>Array.from({length:n},(_,i)=>f(i));
  const square=(x,y,z,h,w,r=0)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>
    [x,y+Math.cos(r)*a*h/2-Math.sin(r)*b*w/2,z+Math.sin(r)*a*h/2+Math.cos(r)*b*w/2]);
  const box=(x,y,z,w,h,d,c=steel)=>loft([square(x-w/2,y,z,h,d),square(x+w/2,y,z,h,d)],c);
  const pillar=(x,z,min,max,w,c)=>box(x,(min+max)/2,z,w,max-min,w,c);
  const length=a=>Math.hypot(...a)||1;
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const unit=a=>a.map(v=>v/length(a));
  function rod(a,b,r,c,n=8){
    const axis=unit(b.map((v,i)=>v-a[i])),u=unit(cross(axis,Math.abs(axis[1])>.9?[1,0,0]:[0,1,0])),v=cross(axis,u);
    loft([a,b].map(o=>list(n,i=>o.map((x,j)=>x+r*(u[j]*Math.cos(tau*i/n)+v[j]*Math.sin(tau*i/n))))),c);
  }
  function sphere(x,y,z,r,c){
    loft(list(7,j=>list(10,i=>{
      const b=Math.PI*(j/6-.5);
      return [x+r*Math.cos(b)*Math.cos(tau*i/10),y+r*Math.sin(b),z+r*Math.cos(b)*Math.sin(tau*i/10)];
    })),c,false);
  }
  const base=()=>box(0,-1.62,0,7.9,.24,2.7,stone);
  if(kind==="deckTwist"){
    // A single torsion mode about the longitudinal axis. No failure,
    // wind speed or claim of uncontrolled growth follows from a twist.
    const angle=x=>Math.cos(Math.PI*x/6.8)*.63*Math.sin(dt*4.2);
    loft(list(48,i=>{
      const x=6.8*i/47-3.4;
      return square(x,0,0,.36,2.42,angle(x));
    }),steel);
    for(const z of [-1.15,0,1.15]){
      loft(list(48,i=>{
        const x=6.8*i/47-3.4,r=angle(x);
        return square(x,.204*Math.cos(r)-z*Math.sin(r),.204*Math.sin(r)+z*Math.cos(r),.05,.09,r);
      }),z===0?light:gold);
    }
  }else if(kind==="crest"){
    base();
    loft(list(41,i=>{
      const x=i*.18-3.6,y=1.15-p*1.05*Math.cos(Math.PI*x/7.2);
      return [[x,-1.5,-1.55],[x,y,-.36],[x,y,.36],[x,-1.5,1.55]];
    }),i=>i===1?gold:stone);
    for(let k=0;k<14;k++)box(-3.36+k*.51,1.2,0,.28,.035,.04,light);
  }else if(kind==="channel"){
    const section=x=>{
      const y=.84-1.92*p*Math.exp(-x*x/1.22);
      return [[x,-1.45,-1.8],[x,y,-1.8],[x,y,1.8],[x,-1.45,1.8]];
    };
    loft(list(45,i=>section(-3.52+i*.16)),i=>i===1?stone:steel);
    for(let i=0;i<15;i++){
      const x=.84*((i*7)%15/14-.5),z=((i/15+dt*.6)%1-.5)*3.1;
      box(x,section(x)[1][1]+.06,z,.09,.045,.4,blue);
    }
  }else if(kind==="seep"||kind==="uplift"){
    box(0,-1.55,0,7.65,.23,2.58,stone);
    box(-2.51,-.24,0,2.18,2.36,2.36,blue);
    loft([-1.18,1.18].map(z=>[[-1.42,-1.42,z],[-1.42,1.38,z],[-.68,1.38,z],[1.97,-1.42,z]]),light);
    if(kind==="uplift"){
      for(let i=0;i<6;i++){
        const x=-1.18+i*.55,y=-1.39+p*(.99-.1*i);
        if(p>.03){
          rod([x,-1.42,1.30],[x,y,1.30],.095,ink);
          rod([x,-1.42,1.40],[x,y,1.40],.032,gold);
          for(const d of [-1,1])rod([x,y,1.33],[x+d*.14,y-.18*p,1.33],.061,ink);
        }
      }
    }else if(dt>0){
      // Show the observed exit, without inventing a crack or an internal path.
      for(let i=0;i<10;i++){
        const f=Math.min(1,dt*1.3),u=(dt*.8+i*.1)%1;
        if(u>f)continue;
        sphere(.8+1.28*u,-.09-1.23*u,.16*Math.cos(i*2.1),.094,blue);
      }
      box(2.22,-1.39,0,.96*p+.01,.055,1.55*p+.01,blue);
    }
  }else if(kind==="pendulum"){
    const angle=.68*Math.exp(-.17*dt)*Math.sin(4.5*dt),x=2.32*Math.sin(angle),y=1.45-2.32*Math.cos(angle);
    box(0,1.65,0,6.6,.26,.55);box(0,1.5,0,.54,.35,.72,gold);
    for(const z of [-.27,.27])rod([0,1.45,z],[x,y,z],.032,light);
    box(x,y-.28,0,1.32,.56,.91,gold);
    for(const a of [-.48,.48])box(x+a,y-.28,0,.055,.58,.94,ink);
  }else if(kind==="cantilever"||kind==="deflection"){
    const fixed=kind==="cantilever";
    base();
    if(fixed)box(-3.2,-.12,0,.62,2.84,2.25);
    else for(const x of [-3,3]){pillar(x,0,-1.5,.45,.62,steel);box(x,.57,0,.88,.24,1.45,light);}
    const curve=u=>fixed?u*u*(3-u)/2:Math.sin(Math.PI*u);
    for(const [dy,h,w] of [[.17,.08,1.32],[0,.27,.13],[-.17,.08,1.32]]){
      loft(list(35,i=>square(-3+i*6/34,.9+dy-1.36*p*curve(i/34),0,h,w)),gold);
    }
  }else if(kind==="twist"){
    base();
    for(const x of [-3,3]){box(x,-.62,0,.45,1.76,1.35);rod([x-.32,.18,0],[x+.32,.18,0],.84,steel,24);}
    loft(list(41,i=>list(24,j=>{
      const a=j*tau/24+p*i/40*2.1;
      return [-2.73+5.46*i/40,.18+.55*Math.cos(a),.55*Math.sin(a)];
    })),j=>j%6===0?gold:light);
  }else if(kind==="suspension"){
    for(const x of [-3,3])pillar(x,0,-1.48,1.46,.34,steel);
    const k=.34+.6*p;
    const points=list(29,i=>{const x=6*i/28-3;return [x,1.43-(Math.cosh(k)-Math.cosh(k*x/3))*3/k,0]});
    for(let i=1;i<points.length;i++)rod(points[i-1],points[i],.085,gold);
    for(const x of [-3,3])box(x,-1.5,0,1,.18,1.3,stone);
  }else if(kind==="spring"){
    const h=2.75-1.25*p;
    box(0,-1.43,0,3,.2,2.4);box(0,h-1.25,0,3,.18,2.4);
    const coil=i=>[.75*Math.sin(i*tau/16),-1.34+h*i/96,.75*Math.cos(i*tau/16)];
    for(let i=1;i<=96;i++)rod(coil(i-1),coil(i),.087,gold,6);
  }else if(kind==="sway"){
    base();
    const dx=i=>.72*(i/4)**1.5*Math.sin(dt*5.2)*Math.exp(-dt*.19);
    for(let i=1;i<=4;i++){
      const y=-1.5+i*.74;
      for(const x of [-1.1,1.1])for(const z of [-.64,.64])
        rod([x+dx(i-1),y-.74,z],[x+dx(i),y,z],.08,light);
      box(dx(i),y,0,2.68,.14,1.68,i===4?gold:steel);
    }
  }else if(kind==="settlement"){
    const drop=.91*p;
    for(const x of [-2,2]){
      const d=x>0?drop:0;
      box(x,-1-d,0,3.95,.53,2.2,stone);
      box(x,-.66-d,0,1.6,.2,1.52,light);
      pillar(x,0,-.56-d,1-d,.63,x>0?gold:steel);
    }
    loft([-1,1].map(a=>square(2*a,1.16-(a+1)*drop/2,0,.32,1.62)),steel);
  }else if(kind==="jet"){
    rod([-3.6,.95,0],[-1.5,.95,0],.45,steel,28);
    rod([-1.65,.95,0],[-1.4,.95,0],.54,gold,28);
    rod([-1.4,.95,0],[-1.38,.95,0],.4,ink,28);
    if(dt>0){
      const point=u=>[-1.36+4.5*u,.95-2.45*u*u,0];
      const end=Math.min(dt/.79,1);
      for(let i=1;i<=22;i++)rod(point((i-1)*end/22),point(i*end/22),.29-.12*i/22,blue);
      for(let i=0;i<8;i++){const u=(dt/.79+i/8)%1;if(u<=end){const [x,y]=point(u);sphere(x,y,.24-.12*u,.055,foam);}}
    }
  }else if(kind==="drain"||kind==="inundation"){
    const drain=kind==="drain",h=drain?2.34*(1-q)**2:2.34*p;
    box(0,-1.38,0,5.6,.2,2.4);
    for(const x of [-2.68,2.68])box(x,0,0,.2,2.6,2.4);
    box(0,0,-1.1,5.5,2.6,.19,stone);
    if(h>.001)box(0,-1.28+h/2,.01,5.14,h,1.95,blue);
    if(!drain)box(0,1.4,0,5.63,.23,2.42);
    else rod([2.75,-1.13,0],[3.4,-1.13,0],.16,gold);
    for(let j=0;j<7;j++)box(-2.69,-1+j*.35,1.22,.15,.04,.055,light);
  }else if(kind==="scour"){
    box(0,-1.59,0,7.8,.15,3.65,stone);
    for(let i=0;i<34;i++){
      const x=-3.65+i*.22,y=-.53-.92*p*Math.exp(-x*x/.92);
      box(x,(y-1.55)/2,0,.222,1.55+y,3.43,stone);
    }
    pillar(0,0,-1.55,1.35,.78,light);box(0,1.45,0,3.2,.24,1.3,steel);
    for(let i=0;i<13;i++){
      const u=(i/13+dt*.44)%1,x=6.9*u-3.45;
      box(x,-.29,Math.sign(i%2-.5)*(.66+.6*(i%3)/3),.55,.045,.06,blue);
    }
  }else if(kind==="plume"){
    base();box(-1,-.92,0,1.35,1.2,1.2,steel);
    rod([-1,-.36,0],[-1,.02,0],.46,gold,20);
    for(let i=0;i<26;i++){
      const age=(dt+i*.105)%2.73;
      if(age>=dt)continue;
      sphere(-1+.33*age*age+.1*Math.sin(i),.06+.59*age,.2*Math.cos(i),
        (.12+.19*age)*Math.min(1,age*6,(2.73-age)*4),i%3?smoke:light);
    }
  }else throw Error("Unknown physical scene");
  return faces;
}

// Orthographic camera, per-triangle depth test and two directional lights.
// The depth buffer is local to a seek. No reliance on GPU availability.
function rasterSolid(canvas,faces,time,total){
  const w=canvas.width,h=canvas.height,ctx=canvas.getContext("2d");
  const buffer=ctx.createImageData(w,h),pixels=buffer.data,zbuf=new Float32Array(w*h).fill(-Infinity);
  const yaw=.29+.14*(time/total-.5),a=Math.cos(yaw),b=Math.sin(yaw);
  const scale=Math.min(w/9.4,h/6.65);
  const colors=[[111,151,180],[206,228,236],[255,168,52],[44,185,232],[147,139,123],[27,49,68],[186,245,255],[125,145,166]];
  function project([x,y,z]){
    const depth=z*a-x*b;
    return [w/2+scale*(x*a+z*b),h*.492-scale*(y*.956-depth*.294),scale*(depth*.956+y*.294)];
  }
  function tri(A,B,C,col){
    const [x,y,z]=A,dx=B[0]-x,dy=B[1]-y,dz=B[2]-z,ex=C[0]-x,ey=C[1]-y,ez=C[2]-z;
    const det=dx*ey-dy*ex;
    if(Math.abs(det)<1e-5)return;
    const nx=dy*ez-dz*ey,ny=dz*ex-dx*ez,len=Math.hypot(nx,ny,det);
    const diffuse=Math.max(0,Math.sign(det)*(-.45*nx-.78*ny+.43*det)/len);
    const gain=.55+.63*diffuse+.12*Math.abs(nx)/len;
    const x0=Math.max(0,Math.floor(Math.min(x,B[0],C[0]))),x1=Math.min(w-1,Math.ceil(Math.max(x,B[0],C[0])));
    const y0=Math.max(0,Math.floor(Math.min(y,B[1],C[1]))),y1=Math.min(h-1,Math.ceil(Math.max(y,B[1],C[1])));
    for(let j=y0;j<=y1;j++)for(let i=x0;i<=x1;i++){
      const u=((i+.5-x)*ey-(j+.5-y)*ex)/det,v=((j+.5-y)*dx-(i+.5-x)*dy)/det;
      if(u<0||v<0||u+v>1.00001)continue;
      const k=j*w+i,d=z+u*dz+v*ez;
      if(d<=zbuf[k])continue;
      zbuf[k]=d;
      for(let n=0;n<3;n++)pixels[4*k+n]=col[n]*gain;
      pixels[4*k+3]=255;
    }
  }
  for(const f of faces){
    const [A,B,C,D]=f.v.map(project);
    tri(A,B,C,colors[f.color]);tri(A,C,D,colors[f.color]);
  }
  ctx.putImageData(buffer,0,0);
}

export function solidPage(d,f,alpha){
  const shape=d.drawing.solid;
  const width=Math.min(1800,Math.max(960,f.width)),height=Math.round(width*f.height/f.width);
  return page({frame:{...f,seconds:d.span,clockOffset:d.offset},alpha,
    data:{kind:shape,at:d.actionAt,steps:d.drawing.steps},
    css:`.model{position:absolute;inset:4% 4%;overflow:hidden;border-radius:1em;background:radial-gradient(ellipse at 50% 55%,#193954,#071829 75%);border:1px solid #37546b}
    .model:before{content:"";position:absolute;inset:0;background-image:linear-gradient(#9bcdee0b 1px,transparent 1px),linear-gradient(90deg,#9bcdee0b 1px,transparent 1px);background-size:5em 5em}
    canvas{position:absolute;inset:0;width:100%;height:100%}
    .hdr,.legend,.state{position:absolute;font-weight:750}.hdr{top:7%;left:6%;font-size:3.4em;letter-spacing:.06em;text-transform:uppercase;color:#67daf4}
    .state{bottom:7%;left:6%;font-size:4.2em;color:#f8f5ee}.legend{right:6%;bottom:8%;color:#b7cad8;font-size:2.55em}
    .bar{position:absolute;bottom:0;left:0;height:.55em;background:#ffae3b}`,
    body:'<div class="model"><canvas width="'+width+'" height="'+height+'"></canvas><div class="hdr">'+esc(d.drawing.title)+'</div><div class="state"></div><div class="legend">Schematic · not to scale</div><div class="bar"></div></div>',
    seek:`const mesh=(${solidGeometry.toString()})(D.kind,t,D.at,T);
      (${rasterSolid.toString()})($("canvas"),mesh,t,T);
      $(".state").textContent=D.steps[t<D.at?0:1];$(".bar").style.width=(100*seg(t,D.at,T))+"%";`});
}

// Reference silhouette in the central viewport only. Titles, bars, and the
// changing photograph outside the schematic must not count as model motion.
export function modelSilhouette(kind,t,at,span,w,h){
  const scale=3,width=Math.round(w*.92*scale),height=Math.round(h*.92*scale);
  let pixels;
  const context={createImageData:()=>({data:new Uint8ClampedArray(width*height*4)}),putImageData:b=>{pixels=b.data;}};
  rasterSolid({width,height,getContext:()=>context},solidGeometry(kind,t,at,span),t,span);
  const mask=new Float32Array(w*h);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const k=4*(y*width+x);
    if(!pixels[k+3])continue;
    const i=Math.floor((x+(w*scale-width)/2)/scale),j=Math.floor((y+(h*scale-height)/2)/scale);
    mask[j*w+i]+=(.299*pixels[k]+.587*pixels[k+1]+.114*pixels[k+2]-42)/(scale*scale);
  }
  return mask;
}

// SI units in an illustrative model. Not a site survey or a prediction.
// Shock-capturing 1-D shallow water finite volumes, reflecting end walls.
// Recompute from t=0 so a cached shot and a backwards seek agree.
export function breach(seconds) {
  const n=48, dx=.5, g=9.81;
  let h=Array.from({length:n},(_,i)=>i<16?4:.025), q=h.map(()=>0);
  const flux=(a,b,c,d)=>{
    const u=b/a, v=d/c, s=Math.max(Math.abs(u)+Math.sqrt(g*a),Math.abs(v)+Math.sqrt(g*c));
    return [(b+d-s*(c-a))*.5,(b*u+d*v+.5*g*(a*a+c*c)-s*(d-b))*.5];
  };
  for(let left=Math.min(1.6,seconds);left>1e-9;){
    const dt=Math.min(.012,left), f=[flux(h[0],-q[0],h[0],q[0])];
    for(let i=1;i<n;i++) f.push(flux(h[i-1],q[i-1],h[i],q[i]));
    f.push(flux(h[n-1],q[n-1],h[n-1],-q[n-1]));
    h=h.map((x,i)=>x+dt/dx*(f[i][0]-f[i+1][0]));
    q=q.map((x,i)=>x+dt/dx*(f[i][1]-f[i+1][1]));
    left-=dt;
  }
  return {h,q};
}

// Perspective mesh renderer inside the same offline page as motion-kit.
// Coordinates x across the span, y into the valley, z up. A face is shaded
// before depth sorting. All geometry and trajectories depend only on time.
export function reconstruction(canvas,kind,t,T,at,solve,look) {
  const ctx=canvas.getContext("2d"), W=canvas.width, H=canvas.height;
  ctx.clearRect(0,0,W,H);
  const p=Math.min(1,t/T), elapsed=Math.max(0,t-at);
  const tau=elapsed*1.6/Math.max(.3,T-at);
  const eased=p*p*(3-2*p);
  const angle=look ? (kind==="bridge"?.57:1)*(look.angle+look.arc*eased) : (kind==="bridge"?.28:.55)-.25*p, ca=Math.cos(angle),sa=Math.sin(angle);
  const az=look?.elevation??.35,zoom=W*(.032+.002*eased);
  const project=([x,y,z])=>{
    const d=y*ca-x*sa, k=zoom*42/(42+d*Math.cos(az)-(z-3)*Math.sin(az));
    return [W*.5+k*(x*ca+y*sa), H*.54-k*((z-3)*Math.cos(az)+d*Math.sin(az)),d*Math.cos(az)-z*Math.sin(az)];
  };
  const faces=[];
  function face(vertices,color,light=1) {
    const v=vertices.map(project);
    faces.push({v,depth:v.reduce((s,a)=>s+a[2],0)/v.length,color:color.map((c,i)=>{
      const temperature=(look?.warm??0)*(1-i);
      const depth=Math.max(0,Math.min(.22,v[0][2]/55));
      return Math.round(Math.min(255,c*light*(1+temperature)*(1-depth)+[59,97,131][i]*depth));
    })});
  }
  function box(x,y,z,a,b,c,color,rot=0) {
    const cs=Math.cos(rot),sn=Math.sin(rot);
    const pts=Array.from({length:8},(_,i)=>{
      const X=i&1?a/2:-a/2,Z=i&4?c/2:-c/2;
      return [x+cs*X-sn*Z,y+(i&2?b/2:-b/2),z+sn*X+cs*Z];
    });
    for(const [ids,k] of [[[0,1,5,4],.74],[[1,3,7,5],.52],[[4,5,7,6],1.16],[[0,2,6,4],.65],[[2,3,7,6],.55],[[0,1,3,2],.44]])
      face(ids.map(i=>pts[i]),color,k);
  }
  const concrete=[158,179,192], steel=[86,111,132],amber=[247,163,57];
  const fall=u=>4.905*Math.max(0,u)**2;
  // A grounded contact plane and raking light make height loss readable.
  if(look){
    const shadow=ctx.createRadialGradient(.5*W,.70*H,0,.5*W,.70*H,W*.34);
    shadow.addColorStop(0,"#010711cc");shadow.addColorStop(1,"#02081100");
    ctx.save();ctx.translate(0,.42*H);ctx.scale(1,.4);
    ctx.fillStyle=shadow;ctx.fillRect(0,0,W,H*1.6);ctx.restore();
  }
  if(kind==="deck-twist" || kind==="deck-oscillation"){
    // Illustrative first torsional mode. Rotate each rigid section about
    // the span axis, with fixed ends and maximum rotation at midspan.
    const u=Math.min(1,elapsed/Math.max(.1,T-at));
    const amplitude=kind==="deck-oscillation"
      ? .42*Math.sin(Math.PI*u/2)*Math.sin(2*Math.PI*elapsed/2.4)
      : .38*u*u*(3-2*u);
    function point(i,y,z){
      const a=amplitude*Math.sin(Math.PI*i/32), c=Math.cos(a), s=Math.sin(a);
      return [22*(i/32-.5),y*c-z*s,3+y*s+z*c];
    }
    for(let i=0;i<32;i++){
      const strip=(y,z,Y,Z,color,k)=>face([point(i,y,z),point(i+1,y,z),point(i+1,Y,Z),point(i,Y,Z)],color,k);
      const light=.94+.18*Math.sin(amplitude*Math.sin(Math.PI*(i+.5)/32));
      strip(-3,-.48,3,-.48,steel,.65);
      strip(-3,-.48,-3,0,amber,.86);
      strip(-3,0,-2.7,0,amber,light);
      strip(-2.7,0,2.7,0,concrete,light);
      strip(2.7,0,3,0,[64,204,225],light);
      strip(3,0,3,-.48,steel,.8);
    }
    face([point(32,-3,0),point(32,3,0),point(32,3,-.48),point(32,-3,-.48)],steel);
  } else if(kind==="bridge"){
    // Pinned spans after support loss. I=mL²/3, gravity torque=mgLcos(a)/2.
    let a=0,w=0;
    for(let u=0;u<tau;u+=.01){w+=.01*3*9.81*Math.cos(a)/20;a=Math.min(Math.asin(.55),a+.01*w);}
    for(const sign of [-1,1]){
      box(sign*10,0,2.75,1.65,4,5.5,concrete);
      for(let i=0;i<12;i++){
        const s=(i+.5)*10/12,x=sign*(10-s*Math.cos(a)),z=5.8-s*Math.sin(a);
        box(x,0,z,.84,4,.55,concrete,sign*a);
        box(x,-1.99,z-.2,.84,.15,.24,amber,sign*a);
        box(x,0,z+.31,.42,.1,.03,[240,236,201],sign*a);
      }
    }
    box(0,0,2.7-Math.min(5.5,fall(tau*1.5)),1.3,4,5.4,steel);
  } else if(kind==="building"){
    // Support loss followed by inelastic slab contacts. Retain vertical
    // momentum of the moving stack when it picks up a stationary floor.
    const floors=8, pitch=1.2, thickness=.25, gap=pitch-thickness, g=9.81;
    let z=floors*pitch, speed=0, count=1, remaining=tau*1.65;
    // Advance exactly to each contact. Rounding up to a whole simulation
    // step made the stack jump ahead and overlap the next slab on impact.
    while(remaining>0){
      const ground=count===floors;
      const target=ground ? (floors-.5)*thickness : floors*pitch-count*gap;
      const impactSpeed=Math.sqrt(speed*speed+2*g*(z-target));
      const dt=(impactSpeed-speed)/g;
      if(remaining<dt){
        z-=speed*remaining+fall(remaining);
        break;
      }
      z=target;
      if(ground) break;
      remaining-=dt;
      speed=impactSpeed*count/(count+1);
      count++;
    }
    for(let i=0;i<floors;i++){
      const h=i<count?z-i*thickness:(floors-i)*pitch;
      box(0,0,h,10,5,thickness,i===0?amber:concrete);
      if(i>=count || (count===1 && i===0 && tau===0)){
        const length=i===floors-1?h-thickness/2:gap;
        for(const x of [-4.5,-1.5,1.5,4.5]) for(const y of [-2,2]) box(x,y,h-(thickness+length)/2,.27,.24,length,steel);
      }
    }
  } else {
    const impact=kind==="surge";
    const {h,q}=solve(impact?.42+tau*.67:tau);
    // Cut a central flow corridor. Water height comes from the solver,
    // while the eroding banks and spray are illustrative.
    const span=impact?4.7:2.28;
    function surface(i,j){
      const depth=h[Math.min(47,i)];
      return [i*.5-12,j*span/8,depth*(1+.019*Math.sin(i*.8+j*.4-t*4)+.013*Math.cos(j*1.8-i*.5-t*3))];
    }
    // Irregular banks along the channel, below the water surface at release.
    for(const side of [-1,1]) for(let i=0;i<24;i++){
      const r=.28+.16*Math.sin(i*17+side*31);
      box(i-11.5,side*(span+.37),-.07,1.04,.74,r,[99,105,103]);
    }
    for(let i=0;i<48;i++){
      if(h[i]<.04) continue;
      const glow=Math.min(1,Math.abs(q[i]/h[i])/7);
      const top=[22+glow*58,128+glow*55,158+glow*51];
      for(let j=-8;j<8;j++){
        const a=surface(i,j), b=surface(i+1,j), c=surface(i+1,j+1), d=surface(i,j+1);
        face([a,b,c,d],top,1+.085*Math.sin(i*.7-j*.91-t*4)+.05*Math.sin(j*2+i+t));
        if(j===-8)face([a,b,[b[0],b[1],0],[a[0],a[1],0]],top,.55);
        if(i===47||h[i+1]<.04)face([b,c,[c[0],c[1],0],[b[0],b[1],0]],top,.65);
      }
    }
    if(!impact){
      for(let j=-10;j<=10;j++){
        const drop=Math.abs(j)>3?0:fall(tau*2-Math.abs(j)*.18);
        const top=Math.max(.025,5.2-drop);
        for(let k=0;k<6;k++){
          if(top<=k*.85) continue;
          const height=Math.min(.85,top-k*.85);
          box(-3+Math.min(2,drop*.3),j*.8,k*.85+height/2,2.7-k*.33,.81,height,k===5?amber:[156+k*6,114+k*5,78+k*4]);
        }
      }
    }
    for(let i=0;i<90 && tau>0;i++){
      const a=(i*.119+tau*1.5)%1, u=a*.45;
      const x=-3.8+tau*6.6+u*3, y=Math.sin(i*21)*1.9;
      box(x,y,.28+3.2*u-fall(u),.1,.11,.09,[192,240,247]);
    }
  }
  faces.sort((a,b)=>b.depth-a.depth);
  for(const {v,color} of faces){
    ctx.beginPath();v.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
    ctx.fillStyle="rgb("+color.join(",")+")";ctx.fill();
    ctx.strokeStyle=color[2]>color[0]*1.6?ctx.fillStyle:"rgba(9,25,38,.28)";ctx.lineWidth=color[2]>color[0]*1.6?.85:.45*W/960;ctx.stroke();
  }
}

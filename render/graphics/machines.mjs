// Keep the verb in the first capture. Full clauses separate an observed
// change from a question, a plan, a rejected explanation or a failed attempt.
export const processEvents=[
  ["casing-ring",/^(?:then came the centralizers, devices that|(?:the )?centralizers) (keep|kept) the casing in the (?:middle|center) of the (?:hole|wellbore)(?:, so that cement fills evenly around it)?[.!]?$/,"Centralizers","Casing stays centered",4],
  ["pressure-return",/^the pressure(?: in the (?:pipe|line|well))? (built|builds) back up(?: again)?[.!]?$/,"Pressure","Pressure returns",4],
  ["well-entry",/^(?:from that moment, )?oil and gas (?:were |are )?(flowing|flowed|flow) into the well[.!]?$/,"Well inflow","Oil and gas enter",4],
  ["gas-expansion",/^(?:the )?gas (expands|expanded)(?: enormously)? as it (?:rises|rose)(?:,? because the pressure around it (?:falls|fell))?[.!]?$/,"Gas expansion","Rising gas expands",4],
  ["mud-head",/^the weight of (?:that|the|a) column of (?:drilling )?mud (pushes|pushed) back against the pressure in the rock[.!]?$/,"Mud pressure","Opposing pressures",4],
  ["fluid-change",/^(?:(?:then )?the heavy (?:drilling )?mud (?:is|was) (replaced) (?:with|by)|the crew (?:began )?(replacing|replaced) the heavy (?:drilling )?mud with) (?:lighter )?sea ?water[.!]?$/,"Fluid change","Mud to seawater",4],
  ["cement-placement",/^(?:the )?cement (?:is|was) (pumped) down to seal the bottom and the gap around the casing[.!]?$/,"Cement placement","Around the casing",4],
  ["pipe-offset",/^(?:the |a )?drill pipe (?:had |has )?(?:buckled and )?(moved|shifted) off[ -]cent(?:er|re)[.!]?$/,"Drill pipe","Off center",4],
  ["pipe-outflow",/^(?:the )?oil (?:began |was )?(gushing|gushed|flowing|flowed) (?:out of|from) (?:the |a )?broken pipe[.!]?$/,"Broken pipe","Oil escapes",4],
];
export const machineEvents=[
  ["turbine",/\bturbine (?:blades? |rotor )?(spins?|turns?|rotates?|spun|turned|rotated)\b|\b(?:steam|water) (drives?|spins?|turns?|drove|spun|turned) (?:the |a )?turbine\b/,"Turbine","Flow drives shaft",4],
  ["pump",/\b(?:centrifugal pump|pump impeller) (draws?|spins?|pushes|moves?|rotates?|drew|spun|pushed|moved|rotated)\b/,"Centrifugal pump","Radial discharge",4],
  ["gate",/\b(?:sluice|spillway|vertical lift) gate (?:was |is )?(lifted|raised|rises|rose|opens?|opened)\b/,"Lift gate","Underflow",4],
  ["crane",/\bcrane (lifts?|hoists?|raises?|lifted|hoisted|raised) (?:a |the )?(?:load|beam|girder|segment|panel|block)\b/,"Crane hoist","Cable winds in",4],
  ["rocket",/\brocket engine (ignites?|burns?|fires?|ignited|burned|fired)\b/,"Rocket engine","Exhaust accelerates",4],
  ["dozer",/\bbulldozers? (?:were |was )?sent to push (rock|earth|soil|debris)\b/,"Bulldozer","Blade transport",4],
  ["dozer",/\bbulldozers? (?:were |was )?(sent to push|pushed|pushes)\b/,"Bulldozer","Blade transport",4],
  ...processEvents,
];
export const machineKinds=[...new Set(machineEvents.map(e=>e[0]))];

// Schematic equipment sections. Absolute-time kinematics make all frames
// reproducible when the renderer seeks backwards or renders in chunks.
export function machine(canvas,kind,t,T,at){
  const c=canvas.getContext("2d"),u=Math.max(0,t-at),p=Math.min(1,u/Math.max(.35,T-at));
  const h=p*p*(3-2*p),gold="#ffae48",blue="#5fe6f3",ink="#10283c",grey="#819bae",white="#e2edf0";
  c.clearRect(0,0,canvas.width,canvas.height);c.save();c.scale(canvas.width/960,canvas.height/540);
  c.lineJoin="round";c.lineCap="round";
  function draw(d,color,w=3,fill){
    const a=new Path2D(d);
    if(fill){c.fillStyle=fill;c.fill(a)}
    c.strokeStyle=color;c.lineWidth=w;c.stroke(a);
  }
  const rect=(x,y,w,l,color)=>{c.fillStyle=color;c.fillRect(x,y,w,l)};
  function wheel(x,y,r,a){
    c.save();c.translate(x,y);c.rotate(a);
    for(const [size,color] of [[r,white],[r*.86,ink],[r*.38,gold]]) {
      c.fillStyle=color;c.beginPath();c.arc(0,0,size,0,Math.PI*2);c.fill();
    }
    draw("M0 0H"+r,gold,3);c.restore();
  }
  function flow(d,speed,color=blue){
    if(!u)return;
    c.save();c.setLineDash([11,18]);c.lineDashOffset=-speed*u;c.shadowBlur=8;c.shadowColor=color;
    draw(d,color,5);c.restore();
  }
  // Symbols are qualitative. Do not attach depths, flow rates, readings
  // or failure outcomes to an illustration of a physical process.
  const disc=(x,y,r,color)=>{
    c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fillStyle=color;c.fill();
  };
  function tube(x,y,w,height,color){
    const metal=c.createLinearGradient(x,0,x+w,0);
    metal.addColorStop(0,grey);metal.addColorStop(.12,white);
    metal.addColorStop(.5,grey);metal.addColorStop(1,"#364d60");
    rect(x,y,w,height,metal);
    rect(x+12,y,w-24,height,color);
  }
  function caption(text,x,y,color){
    c.font="bold 24px sans-serif";c.textAlign="center";c.fillStyle=color;c.fillText(text,x,y);
  }
  if(kind==="casing-ring"){
    // End view of the spacing function, without a guessed cement path,
    // displacement, or a count of the tools placed along the well.
    const rim=c.createRadialGradient(452,199,12,480,263,137);
    rim.addColorStop(0,"#182f45");rim.addColorStop(.94,"#24566a");rim.addColorStop(1,ink);
    disc(480,263,142,"#786556");disc(480,263,130,rim);
    disc(480,263,72,grey);disc(480,263,65,white);disc(480,263,59,ink);
    c.save();c.translate(480,263);
    for(let k=0;k<4;k++){
      c.rotate(Math.PI/2);
      draw("M-24 -68Q0 -180 24 -68",gold,7);
      if(u){
        c.save();c.rotate(Math.PI/4);
        draw("M0 -78V"+(-78-44*h),blue,4);c.restore();
      }
    }
    c.restore();
    draw("M253 217H316L420 242",grey,2);
    caption("Casing",203,225,white);
    draw("M726 255H610",grey,2);
    caption("Centralizer",805,263,gold);
    c.save();c.globalAlpha=h;caption("Gap",704,382,blue);
    draw("M674 374L553 331",blue,2);c.restore();
  }else if(kind==="pressure-return"){
    // Direction only. No units, thresholds or invented time series.
    const x=480,y=272;
    disc(x,y,139,grey);disc(x,y,132,ink);
    const a=.85*Math.PI,b=2.15*Math.PI;
    function arc(end,color,w){
      c.beginPath();c.arc(x,y,106,a,end);c.strokeStyle=color;c.lineWidth=w;c.stroke();
    }
    arc(b,"#32526a",10);
    const angle=a+.24+(b-a-.91)*h;
    arc(angle,blue,10);
    c.save();c.translate(x,y);c.rotate(angle);
    draw("M-22 -6L95 0L-22 6Z",gold,2,gold);c.restore();
    disc(x,y,13,white);disc(x,y,7,ink);
    caption("Lower",268,340,white);caption("Higher",692,340,white);
    caption("Illustration",480,365,grey);
  }else if(kind==="well-entry"){
    // Flow crosses a symbolic boundary. No choice of failed seal or
    // downhole route is implied by the side the symbols enter from.
    disc(480,264,112,"#19364a");
    caption("Well",480,212,white);
    for(const sign of [-1,1]){
      const left=sign<0;
      const name=left?"Oil":"Gas",color=left?gold:blue;
      caption(name,480+sign*265,231,color);
      const path="M"+(480+sign*274)+" 264H"+(480+sign*32);
      draw(path,"#54758a",2);
      if(!u) continue;
      for(let i=0;i<7;i++){
        const q=(p*1.55+i/7)%1;
        const x=480+sign*(274-242*q);
        c.save();c.globalAlpha=Math.min(1,u*3,q*8,(1-q)*8);
        disc(x,264,9,color);
        if(!left)disc(x,264,5,ink);
        c.restore();
      }
      const x=480+sign*28;
      draw("M"+(x+sign*14)+" 250L"+x+" 264L"+(x+sign*14)+" 278",color,4);
    }
  }else if(kind==="gas-expansion"){
    // A gas parcel rises and grows. No assumed pressure ratio or depth.
    tube(355,113,250,300,"#15445c");
    for(let i=0;i<10;i++)rect(331,125+i*30,i%3?10:18,2,grey);
    const y=370-195*h, r=22+30*h;
    const glass=c.createRadialGradient(480-r*.32,y-r*.35,1,480,y,r);
    glass.addColorStop(0,white);glass.addColorStop(.28,blue);
    glass.addColorStop(.8,"#267c9c");glass.addColorStop(1,blue);
    disc(480,y,r,glass);
    draw("M664 348V175m-13 15 13-15 13 15",gold,4);
    caption("Gas",260,y+8,white);
    draw("M295 "+y+"H"+(470-r),grey,2);
  }else if(kind==="mud-head"){
    tube(396,117,168,290,"#80512d");
    for(let i=0;i<7;i++)rect(408,121+i*39,144,2,"#af7d48");
    rect(346,361,268,50,grey);
    caption("Rock",480,393,ink);caption("Drilling mud",254,205,gold);
    draw("M340 198H390",grey,2);
    const bottom=195+50*h;
    draw("M480 150V"+bottom+"m-14 -15 14 15 14 -15",gold,7);
    draw("M480 360V265m-14 15 14-15 14 15",blue,7);
    caption("Rock pressure",709,342,blue);
    draw("M598 335H510",grey,2);
  }else if(kind==="fluid-change"){
    // Compare materials, not a guessed downhole displacement route or volume.
    tube(201,119,172,236,"#985c2c");
    caption("Heavy mud",287,395,gold);
    c.save();c.globalAlpha=.12+.88*h;
    tube(587,119,172,236,"#247897");caption("Seawater",673,395,blue);
    c.restore();
    const x=409+136*h;
    if(u)draw("M397 241H"+x+"m-16 -14 16 14 -16 14",white,5);
  }else if(kind==="cement-placement"){
    rect(295,126,62,287,grey);rect(603,126,62,287,grey);rect(357,388,246,25,grey);
    tube(403,117,154,222,ink);
    caption("Casing",194,209,white);draw("M247 202H409",white,2);
    if(h>.74){
      c.save();c.globalAlpha=Math.min(1,(h-.74)*6);
      caption("Cement",757,324,gold);draw("M703 317H592",gold,2);c.restore();
    }
    // One continuous path down the casing and back up both sides.
    const length=250+100+195;
    for(const sign of [-1,1]){
      const x=480+sign*100;
      c.save();c.setLineDash([length,length]);c.lineDashOffset=length*(1-h);
      draw("M480 114V364H"+x+"V169",gold,21);c.restore();
    }
  }else if(kind==="pipe-offset"){
    // Plan view isolates lateral displacement. No blade travel or seal inferred.
    for(const [r,color] of [[151,grey],[140,white],[134,ink]])disc(480,264,r,color);
    const x=480+75*h;
    disc(x,264,54,gold);disc(x,264,39,ink);
    c.save();c.setLineDash([6,7]);draw("M480 103V425M317 264H643",white,2);c.restore();
    caption("Centerline",219,271,white);
    caption("Pipe",736,202,gold);draw("M695 194H"+x+"v17",gold,2);
  }else if(kind==="pipe-outflow"){
    tube(160,214,311,103,grey);
    draw("M161 225H460L444 246L478 268L448 289L467 306H161Z",ink,2,ink);
    const edge=Math.min(1,u*1.45);
    // A continuous jet at the opening breaks into entrained droplets.
    if(u){
      const tip=451+176*edge;
      const surface=Array.from({length:19},(_,i)=>{
        const f=i/18, x=451+(tip-451)*f;
        return [x,265+f*9*Math.sin(f*8-u*5),24*(1-f)+f*(5+4*Math.sin(f*9-u*4))];
      });
      const profile=side=>surface.map(([x,y,r])=>x+" "+(y+side*r));
      draw("M"+profile(-1).join("L")+"L"+profile(1).reverse().join("L")+"Z",gold,1,gold);
    }
    for(let i=0;i<80;i++){
      const f=(i*.618+u*.58)%1;
      const x=454+edge*f*338, y=265+Math.sin(i*5.17)*(10+f*f*81);
      if(u){c.globalAlpha=edge*(1-f*f);disc(x,y,5+f*12,gold)}
    }
    c.globalAlpha=1;
    flow("M184 265H440",115,gold);
  }else if(kind==="turbine"){
    // Axial section. Opposing stator and rotor rows, seen through the casing.
    draw("M175 174H388L770 116M175 356H388L770 414",grey,11);
    rect(175,251,626,28,grey);
    for(let i=0;i<3;i++){
      const x=344+134*i,r=78+i*18;
      for(const sign of [-1,1]){
        c.save();c.translate(x,265);c.scale(1,sign);
        draw("M-74 "+(r+11)+"l29 -"+(r-7)+"h20l-23 "+(r-7)+"Z",white,2,grey);
        c.restore();
      }
      for(let j=0;j<10;j++){
        const a=u*2.9+j*Math.PI/5;
        if(Math.cos(a)<0)continue;
        const y=r*Math.sin(a);
        draw("M"+x+" 265l-24 "+y+"h26l29 "+(-y)+"Z",white,1.5,gold);
      }
      rect(x-3,244,38,42,ink);
      rect(x-2,265+16*Math.sin(u*2.9),36,3,gold);
    }
    for(const sign of [-1,1])flow("M165 "+(265+sign*51)+"H399L777 "+(265+sign*93),137);
  }else if(kind==="pump"){

    draw("M480 125H774V168H590A140 140 0 1 1 480 125Z",grey,7,ink);
    c.save();c.translate(480,265);c.rotate(u*2.4);
    for(let i=0;i<10;i++){
      c.rotate(Math.PI/5);
      draw("M20 0Q79 7 99 -69L111 -48Q95 14 20 15Z",white,2,i%2?grey:gold);
    }
    c.restore();
    wheel(480,265,31,u*2.4);

      flow("M172 265H480Q540 194 480 146H768",94);
      flow("M480 265Q364 296 410 187",82);

  }else if(kind==="gate"){
    rect(155,370,650,15,grey);rect(155,198,302,172,"#226688");
    rect(454,160-95*h,39,210,white);rect(468,93-38*h,9,80,gold);
    if(h>0){
      const y=370-95*h;
      draw("M455 "+y+"H495Q555 370 775 "+(370-26*h)+"V370H455Z",blue,2,"#207fa0");
      for(let i=0;i<3;i++)flow("M174 "+(230+i*40)+"Q398 262 452 "+(y+h*(12+30*i))+"Q530 358 765 "+(368-14*h),112);
    }
  }else if(kind==="crane"){
    const y=337-143*h;
    rect(305,117,38,284,grey);rect(212,115,519,16,gold);
    draw("M215 115L325 71L716 115M309 395l30 -43 -30 -43 30 -43 -30 -43 30 -43 -30 -43",white,4);
    draw("M326 226L365 102H655V"+y+"H637V126",white,4);
    wheel(326,226,30,286*h/30);wheel(655,114,16,143*h/16);
    wheel(646,y,12,143*h/12);
    draw("M597 "+(y+32)+"l49 -32 49 32",gold,3);
    rect(564,y+32,164,28,grey);
  }else if(kind==="rocket"){
    draw("M406 144H554V210L502 259Q516 311 575 342H385Q444 311 458 259L406 210Z",white,6,ink);
    draw("M230 106H444V145",blue,12);draw("M730 106H516V145",gold,12);
    if(u){
      const fire=c.createLinearGradient(0,162,0,416);
      fire.addColorStop(0,"#ff8932");fire.addColorStop(.44,"#fff6cb");fire.addColorStop(1,"#f36e2500");
      const bottom=341+66*Math.min(1,u*6)+8*Math.sin(u*33);
      draw("M419 162H541V201L495 259L545 "+bottom+"H415L465 259L419 201Z","transparent",0,fire);
      for(let i=-2;i<=2;i++)flow("M"+(480+i*24)+" 178L"+(480+i*6)+" 259L"+(480+i*29)+" 388",133+i*9,white);
    }
  }else if(kind==="dozer"){
    rect(123,371,722,10,grey);c.translate(180*h,0);
    draw("M251 306H457A32 32 0 0 1 457 370H251A32 32 0 0 1 251 306Z",grey,6,ink);
    for(let i=0;i<5;i++)wheel(251+51*i,338,24,180*h/24);
    rect(238,247,249,57,gold);rect(289,171,112,76,gold);rect(298,179,93,62,ink);
    draw("M445 332L550 344M460 273L546 322",white,10);
    draw("M555 272Q523 343 574 368",gold,13);
    draw("M560 313L580 296L639 367H584Z","#be8554",3,"#976844");
  }
  c.restore();
}

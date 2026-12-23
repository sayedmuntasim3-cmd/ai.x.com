export const machineEvents=[
  ["turbine",/\bturbine (?:blades? |rotor )?(spins?|turns?|rotates?|spun|turned|rotated)\b|\b(?:steam|water) (drives?|spins?|turns?|drove|spun|turned) (?:the |a )?turbine\b/,"Turbine","Flow drives shaft",4],
  ["pump",/\b(?:centrifugal pump|pump impeller) (draws?|spins?|pushes|moves?|rotates?|drew|spun|pushed|moved|rotated)\b/,"Centrifugal pump","Radial discharge",4],
  ["gate",/\b(?:sluice|spillway|vertical lift) gate (?:was |is )?(lifted|raised|rises|rose|opens?|opened)\b/,"Lift gate","Underflow",4],
  ["crane",/\bcrane (lifts?|hoists?|raises?|lifted|hoisted|raised) (?:a |the )?(?:load|beam|girder|segment|panel|block)\b/,"Crane hoist","Cable winds in",4],
  ["rocket",/\brocket engine (ignites?|burns?|fires?|ignited|burned|fired)\b/,"Rocket engine","Exhaust accelerates",4],
  ["dozer",/\bbulldozers? (?:were |was )?sent to push (rock|earth|soil|debris)\b/,"Bulldozer","Blade transport",4],
  ["dozer",/\bbulldozers? (?:were |was )?(sent to push|pushed|pushes)\b/,"Bulldozer","Blade transport",4],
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
  if(kind==="turbine"){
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

// Standalone SVG for both the motion-kit seek page and the batch encoder.
// All measurements below are drawing coordinates, never site dimensions.
export function hydraulicView(data,time,duration,width,height,tone){
  const {sectionView:k,look={},actionAt=0}=data;
  const {paper,steel,cyan,orange,red}=tone;
  const esc=s=>String(s).replace(/[&<>"']/g,c=>"&#"+c.charCodeAt(0)+";");
  const clamp=x=>Math.max(0,Math.min(1,x)),smooth=x=>clamp(x)**2*(3-2*clamp(x));
  const p=clamp(time/duration),t=time,u=smooth((t-actionAt)/Math.max(.45,(duration-actionAt)*.86)),q=smooth(p);
  const sea="#177e99",ink="#091c2b",sand="#bd8652",dark="#0a2435";
  const svg=[];
  const add=s=>svg.push(s);
  const path=(d,fill="none",stroke="none",w=2,extra="")=>add('<path d="'+d+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+w+'" '+extra+'/>');
  const line=(x,y,X,Y,c,w=2,more)=>path("M"+x+" "+y+"L"+X+" "+Y,"none",c,w,more);
  const box=(x,y,w,h,c,more="")=>add('<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+c+'" '+more+'/>');
  const dot=(x,y,r,c,more="")=>add('<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'" '+more+'/>');
  const label=(x,y,str,size=19,c=paper,a="middle")=>add('<text x="'+x+'" y="'+y+'" font-family="DejaVu Sans, sans-serif" font-size="'+size+'" font-weight="bold" text-anchor="'+a+'" fill="'+c+'">'+esc(str)+'</text>');
  const trace=(d,c=cyan,w=4)=>path(d,"none",c,w,'stroke-dasharray="12 16" stroke-dashoffset="'+(-t*56)+'"');
  const arrow=(x,y,X,Y,c=orange,w=4)=>{
    const a=Math.atan2(Y-y,X-x),dx=Math.cos(a)*14,dy=Math.sin(a)*14;
    line(x,y,X-dx*.5,Y-dy*.5,c,w);
    path("M"+X+" "+Y+"l"+(-dx+dy*.48)+" "+(-dy-dx*.48)+"l"+(-dy*.96)+" "+dx*.96+"Z",c);
  };
  const call=(x,y,X,Y,s)=>{
    line(x,y,X,Y,steel,1.5);dot(x,y,5,orange);dot(x,y,9+3*Math.sin(t*3),"none",'stroke="'+orange+'" opacity=".6"');
    const at=Y>y?Y+26:Y-10,wide=String(s).length*13+18;
    add('<g data-plate>');box(X-wide/2,at-21,wide,29,dark,'rx="5" opacity=".92"');label(X,at,s,20,paper);add('</g>');
  };
  const wave=(x,y,X,bottom)=>{
    let d="M"+x+" "+y;
    for(let i=1;i<=48;i++)d+=" L"+(x+(X-x)*i/48)+" "+(y+2.5*Math.sin(i*.56+t*3)+Math.sin(i*.73-t*4));
    path(d+"V"+bottom+"H"+x+"Z","url(#sea)");
    path(d,"none",cyan,3);
  };
  const house=(x,y,r)=>{
    box(x-r,y-r*1.3,2*r,r*1.3,"#89a6af");
    path("M"+(x-r*1.24)+" "+(y-r*1.3)+"l"+r*1.24+" "+(-r)+"l"+r*1.24+" "+r+"Z",orange);
    box(x-r*.56,y-r,r*.45,r*.5,dark);box(x+r*.13,y-r*.8,r*.43,r*.8,dark);
  };
  const shots={
    plan:["Design","Build","Commission"],
    alert:["Warning source","Relay","Communities"],
    monitor:["Inspect","Assess","Review"],
    risk:["Site","Design","Review"],
    delivery:["Assistance","Distribution","Households"],
    barrier:["Retention","Filtration","Drainage"]
  };
  add('<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'" viewBox="0 0 1280 720" stroke-linecap="round" stroke-linejoin="round">');
  add('<defs><radialGradient id="sky" cx="55%" cy="44%" r="68%"><stop stop-color="#18394e"/><stop offset="1" stop-color="#061421"/></radialGradient>'+
    '<linearGradient id="sea" x2="0" y2="1"><stop stop-color="#309eb5"/><stop offset="1" stop-color="#0b415f"/></linearGradient>'+
    '<linearGradient id="rock" x2=".15" y2="1"><stop stop-color="#82969f"/><stop offset="1" stop-color="#364957"/></linearGradient>'+
    '<pattern id="grain" width="29" height="21" patternUnits="userSpaceOnUse"><rect width="29" height="21" fill="#ad7240"/><circle cx="7" cy="5" r="2" fill="#ebad67"/><circle cx="18" cy="13" r="3" fill="#79492f"/></pattern>'+
    '<pattern id="mesh" width="46" height="46" patternUnits="userSpaceOnUse"><path d="M0 46V0H46" fill="none" stroke="#a8d6df" stroke-width="1"/></pattern></defs>');
  box(0,0,1280,720,"url(#sky)");box(0,0,1280,720,"url(#mesh)",'opacity=".09"');
  line(82,103,1198,103,"#385360",1);
  label(82,79,data.title.toUpperCase(),25,cyan,"start");
  label(1198,79,data.mode,18,steel,"end");
  line(82,103,82+165*smooth(p*3),103,orange,4);
  const zoom=1+Math.max(0,Math.min(.05,Number(look.push) || .025))*q;
  add('<g transform="translate(640 360) scale('+zoom+') rotate('+(Math.max(-2,Math.min(2,Number(look.orbit)||0))*q)+') translate(-640 -360)">');
  if(k==="ratio"){
    const [lost,total]=data.values.map(x=>Math.max(1,Math.min(9,Number(x))));
    const step=1010/total;
    for(let i=0;i<total;i++){
      const x=135+step*(i+.5);
      house(x,398,Math.min(60,step*.33));
      if(i<lost)box(x-step*.38,428,.76*step*smooth(total*p-i),10,orange);
    }
    label(640,530,lost+" in "+total+" damaged",29,paper);
  }else if(k==="speed"){
    const rates=data.values.map(Number);
    for(const [y,n] of [[298,rates[0]],[421,rates[1]]]){
      label(286,y+6,y===298?"Initial":"Revised",22,paper,"end");
      box(317,y-32,605,64,dark);box(317,y-32,600*n*q/Math.max(...rates),64,y===298?steel:cyan);
      label(954,y+7,n+" ft / day",24,paper,"start");
    }
  }else if(k==="time"){
    dot(640,354,157,dark,'stroke="'+steel+'" stroke-width="2"');
    for(let i=0;i<60;i++){
      const a=i*Math.PI/30,f=i%5?142:129;
      line(640+150*Math.cos(a),354+150*Math.sin(a),640+f*Math.cos(a),354+f*Math.sin(a),paper);
    }
    const a=-Math.PI*.5+q*4.2;
    line(640,354,640+117*Math.cos(a),354+117*Math.sin(a),orange,6);dot(640,354,10,cyan);
  }else if(k==="rescue"){
    path("M171 266H486L878 490H1110V544H171Z","url(#rock)");
    dot(324,236,21,steel);
    const x=845-320*u,y=429-181*u;
    line(324,236,488,226,paper,5);line(488,226,x,y,paper,5);
    dot(x,y,12,orange);arrow(764,333,633,256,orange);
    call(486,226,366,165,"Rope");
  }else if(k==="route"){
    const river="M161 239 C388 204 321 456 542 393 S744 250 870 354 S987 495 1117 463";
    path(river,"none",sea,68);
    path(river,"none",cyan,47,'stroke-dasharray="'+(1240*q)+' 1600"');
    trace(river,paper,3);label(257,173,"Upstream",21);label(1009,557,"Downstream",21);
  }else if(k==="calendar"){
    const year=Number(data.year);
    const mid=640+(1-q)*60;
    label(mid,342,year,148,paper);
    line(163,429,1117,429,steel);
    for(let i=-10;i<=10;i++){
      const x=mid+i*43,h=i%5?13:31;
      line(x,429-h,x,429+h,i===0?orange:steel,i===0?6:2);
      if(i%5===0)label(x,510,year+i,22,i===0?orange:steel);
    }
    const x=mid-430*(1-u);
    line(mid-430,429,x,429,orange,4);dot(x,429,11,orange);
  }else if(Object.hasOwn(shots,k)){
    const tags=shots[k];
    for(let i=0;i<3;i++){
      const x=254+i*386,y=330,a=smooth((p-i*.22)*3.7);
      if(i<2){line(x+95,y,x+286,y,steel);trace("M"+(x+98)+" 330h186");dot(x+98+186*smooth((p-.19-i*.22)*3.5),y,8,paper)}
      dot(x,y,94,dark,'stroke="'+steel+'" stroke-width="2"');
      dot(x,y,94,"none",'stroke="'+cyan+'" stroke-width="5" stroke-dasharray="'+(590*a)+' 600" transform="rotate(-90 '+x+' 330)"');
      if(i===2&&(k==="delivery"||k==="alert"))house(x,366,35);
      else if(k==="alert"){
        line(x,378,x,320,paper,5);dot(x,312,7,orange);
        for(let j=1;j<=3;j++){const r=j*13+5*Math.sin(t*5);path("M"+(x-r)+" 312a"+r+" "+r+" 0 0 1 "+2*r+" 0","none",cyan,3)}
      }else if(k==="barrier"){
        for(let j=0;j<4;j++)for(let l=0;l<4;l++)dot(x-34+j*23,296+l*23,10-i*3,sand);
        if(i)trace("M"+(x-58)+" 330h116");
      }else if(i===0){
        path("M"+(x-55)+" 367l46 -68h22l44 68Z",steel);
        for(let j=0;j<3;j++)line(x-39,350-j*13,x+39,350-j*13,ink,3);
        line(x-60,294+70*a,x+60,294+70*a,orange,4);
      }else if(i===1){
        for(let j=0;j<3;j++){box(x-42+j*31,372-(33+j*23)*a,19,(33+j*23)*a,j===1?orange:steel)}
      }else{
        dot(x-10,318,34,"none",'stroke="'+paper+'" stroke-width="7"');
        line(x+15,343,x+44,372,orange,10);
      }
      label(x,494,tags[i],24);
    }
  }else if(["grain","sediment","compact","filtering","screen","erosion","mud","spring"].includes(k)){
    const filter=k==="screen"||k==="filtering",pack=k==="compact",clear=k==="spring",erode=k==="erosion";
    box(168,222,944,292,"#0d354b");
    for(let j=0;j<9;j++)for(let i=0;i<32;i++){
      const x=185+29*i+Math.sin(j*21+i)*4, y=240+32*j+Math.cos(i*17+j)*4;
      if(filter&&i>18)continue;
      const gap=(erode?12+u*(20+x*.042):clear?16:34);
      if(!pack&&!filter&&Math.abs(y-370)<gap)continue;
      const size=filter&&i>13?13:7+3*Math.sin(i*3+j*17);
      dot(x,pack?500-(500-y)*(1-.31*u):y,size,filter&&i>13?steel:(i+j)%4?"#b78150":"#efbb78");
    }
    if(pack){
      const Y=214+80*u;
      box(168,Y-15,944,14,steel);for(const x of [350,640,930])arrow(x,Y-62,x,Y-19);
    }else{
      for(let j=-1;j<=1;j++)trace("M135 "+(370+j*14)+"H1140",cyan,3);
      if(!clear)for(let i=0;i<46;i++){
        const b=(i*.319+t*.27)%1;
        const x=160+(filter?400:949)*b;
        dot(x,369+Math.sin(21*i+4*b)*(filter?56:12+u*11),3+i%4,orange);
      }
      if(data.missing){line(531,238,726,500,red,6);line(726,238,531,500,red,6);label(640,188,"Missing protection",20,paper)}
      else if(filter){call(640,254,741,187,"Filter");call(947,384,995,470,"Outflow");}
      else if(erode){arrow(936,363,936,321-u*35);arrow(936,376,936,419+u*35)}
    }
    line(168,521,1112,521,steel,3);
  }else if(k==="quakes"){
    const shift=14*Math.sin(t*12)*Math.sin(p*Math.PI);
    box(160+shift,424,960,92,"url(#rock)");
    path("M350 424L"+(571+shift)+" 238H"+(697+shift)+"L934 424Z","url(#grain)");
    arrow(580,466,480+shift,466);arrow(700,466,800+shift,466);
    label(640,555,"Ground motion",22);
  }else if(k==="tilt"){
    const run=95*u;
    path("M190 252H510L"+(510+run)+" 472H190ZM1090 252H770L"+(770-run)+" 472H1090Z","url(#rock)",steel,3);
    line(510,252,510,472,orange,3,'stroke-dasharray="6 6"');
    line(510,472,510+run,472,orange,4);
    call(513,359,369,198,"Vertical");
    call(768-run*.5,359,923,198,"Wall");
  }else if(["joint","seal","void","bore","curtain","rock","profile","key","arch","stress"].includes(k)){
    const trench=["key","profile","arch","stress"].includes(k);
    path("M145 245L294 227L472 241L647 229L899 244L1135 225V531H145Z","url(#rock)");
    for(let i=0;i<7;i++)path("M145 "+(278+i*37)+"l203 -9 156 16 164 -12 100 13 205 -17 162 8","none","#273e4e",2);
    if(trench){
      const inset=k==="profile"?92:37;
      path("M479 232L"+(479+inset)+" 464H"+(801-inset)+"L801 234","url(#grain)",paper,3);
      if(k==="arch"){
        for(const x of [559,640,721])arrow(x,243,x,282+44*u);
        for(const s of [-1,1]){arrow(640+s*18,330,640+s*125,390,orange);arrow(640+s*144,414,640+s*164,313,cyan)}
        call(782,381,952,295,"Wall reaction");
      }else if(k==="stress"){
        path("M520 383l80 -28 36 11 50 -45","none",cyan,3+11*u);
        arrow(615,348,615,317-u*45);arrow(615,373,615,402+u*37);
      }else{
        line(407,239,407,239+225*q,orange,3);
        for(let i=0;i<=10;i++)line(407,239+i*22.5,407+(i%5?10:23),239+i*22.5,paper);
        call(639,335,650,190,"Fill");call(823,331,964,201,"Rock");
      }
    }else{
      const joint="M151 343l189 -32 137 91 154 -63 193 76 161 -87 140 30";
      path(joint,"none",ink,13);
      for(const x of [301,658,971])path("M"+x+" 245l42 64 -33 75 51 92 -24 47","none",ink,6);
      if(k==="bore"||k==="curtain"||k==="seal"){
        for(const x of [380,644,908]){
          line(x,190,x,236+(k==="bore"?u:1)*210,paper,10);
          if(k!=="bore")dot(x,352,38*u,"#f5ebd8",'opacity=".55"');
        }
        if(k!=="bore")path(joint,"none",paper,11,'stroke-dasharray="'+(1200*u)+' 1500"');
        label(646,174,k==="bore"?"Boreholes":"Seal",21);
      }else if(k==="void"){
        path("M488 363Q573 240 698 312T802 440L645 470L539 446Z",ink,steel,3);
        call(648,376,764,192,"Cavity");
      }else{
        if(k==="joint")trace(joint,cyan,6);
        path(joint,"none",orange,4,'stroke-dasharray="'+(1200*q)+' 1500"');
        call(482,399,385,190,"Joint");
      }
    }
  }else if(k==="vortex"){
    for(let i=0;i<14;i++){
      const r=27+30*i;
      add('<ellipse cx="640" cy="'+(383-i*4)+'" rx="'+r+'" ry="'+r*.42+'" fill="none" stroke="'+(i%3?cyan:steel)+'" stroke-width="3" stroke-dasharray="54 26" stroke-dashoffset="'+(-t*82-i*9)+'"/>');
    }
    for(let i=0;i<62;i++){
      const r=((i*.61-t*.16)%1+1)%1,a=r*19+i;
      dot(640+393*r*Math.cos(a),383-54*r+160*r*Math.sin(a),3+i%3,paper);
    }
  }else if(k==="impact"||k==="loss"||k==="slope"||k==="foundations"){
    for(let i=0;i<8;i++)house(245+i*114,446-(k==="foundations"&&i<3?65*u:0),32+i%3*6);
    box(132,446,1016,72,"url(#rock)");
    wave(132,442-36*u,196+930*u,452);
    arrow(150,225,352+691*u,225,cyan);
  }else if(k==="spill"){
    wave(140,278,493,498);
    path("M390 502L450 302H573Q619 302 667 350L809 474H1140V516H390Z","url(#rock)",steel,3);
    const chute="M417 278H548Q614 278 666 325L820 457H1123";
    path(chute,"none",sea,24);
    trace(chute,cyan,5);
    call(524,299,501,195,"Crest");call(764,421,929,299,"Chute");
  }else if(k==="ice"){
    path("M129 492L429 180L623 351L729 265L1150 492Z","url(#rock)");
    path("M277 338L429 180L568 303L439 255L379 319L381 272Z",paper);
    trace("M425 214L614 378L829 454H1111",cyan,8);
  }else{
    const y=k==="stage"||k==="rise"||k==="storage"&&data.detail?424-130*u:310;
    wave(134,y,592,487);
    box(134,483,1012,53,"url(#rock)");
    const slide=k==="slide"?98*u:0;
    const crest=k==="notch"?313+55*u:241;
    path("M285 483L561 "+crest+"H696L"+(1010+slide)+" 483Z","url(#grain)",paper,2);
    path("M529 483L596 "+crest+"H655L716 483Z","#664434",orange,3);
    if(k==="notch"){
      path("M430 307Q508 306 561 "+(crest-12)+"H696L1080 457V484H995L696 "+crest+"H561Z",sea);
      trace("M440 307Q508 306 561 "+(crest-12)+"H696L1080 457",cyan,6);
    }
    if(k==="edge"){
      path("M131 221L260 253L395 486H131ZM1150 211L993 260L876 486H1150Z","url(#rock)");
      call(984,292,902,187,"Abutment");
    }else if(k==="stage"||k==="storage"||k==="rise"){
      for(let j=0;j<12;j++)line(168,242+20*j,168+(j%3?16:35),242+20*j,paper);
      arrow(245,462,245,y,cyan);
      call(300,y,378,188,"Reservoir");
    }else if(k==="instrument"){
      for(let j=0;j<3;j++){
        const x=468+j*138,Y=340+j*30-44*u;
        box(x-10,225,20,235,ink);box(x-6,Y,12,457-Y,cyan);
        line(x-16,Y,x+16,Y,paper,3);
      }
      call(610,251,780,187,"Observation well");
    }else if(["outlet","rate","capacity"].includes(k)){
      line(360,452,1086,452,ink,41);line(360,452,1086,452,sea,29);trace("M360 452H1086",cyan,5);
      call(852,452,965,334,"Outflow");arrow(161,264,340+80*u,264,cyan);
    }else if(k==="wet"){
      dot(855,367,8+41*u,sea);
      for(let j=0;j<4;j++)trace("M"+(844+j*9)+" 371l141 104",cyan,3);
    }else if(k==="core"||k==="fill"){
      if(k==="fill")for(let i=0;i<6;i++)line(343+i*36,462-i*32,343+i*36+u*(603-i*78),462-i*32,paper,3);
      else for(let i=0;i<3;i++)arrow(356,369+i*38,445+u*79,369+i*38,cyan);
      call(624,294,761,193,"Core");call(781,414,938,316,"Shell");
    }
  }
  add('</g>');
  line(82,600,1198,600,"#385360",1);
  if(data.detail)label(640,648,data.detail,data.detail.length>29?18:22,orange);
  label(82,648,k==="calendar"?"YEAR  /  EVENT":Object.hasOwn(shots,k)?"PROCESS  /  SEQUENCE":"ENGINEERING  /  SCHEMATIC",16,steel,"start");
  label(1198,648,"Illustrative • not to scale",17,steel,"end");
  add('</svg>');
  return svg.join("");
}

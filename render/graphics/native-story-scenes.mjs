// Original data-grounded short-form explanatory graphics.
// Conceptual schematics, not a simulation or reconstruction of historic footage.
// Content models are separate from scene composition so wide and portrait can use the same claims.
const clamp=x=>Math.max(0,Math.min(1,x)),smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
const palette={bg:'#09141f',cyan:'#76dce8',paper:'#e9f4f3',muted:'#a8c9d1',amber:'#ffc18a',rock:'#72685d'};
const xml=x=>String(x??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
const shell=(head,sub,body,foot,source,ctx={})=>`<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920"><defs>
<radialGradient id="bg" cx="50%" cy="45%" r="78%"><stop stop-color="#20434d"/><stop offset=".64" stop-color="#112632"/><stop offset="1" stop-color="#060d17"/></radialGradient>
<linearGradient id="water"><stop stop-color="#397f9d" stop-opacity=".45"/><stop offset="1" stop-color="#56d5e3" stop-opacity=".65"/></linearGradient>
<linearGradient id="glass"><stop stop-color="#c8faff" stop-opacity=".25"/><stop offset=".12" stop-color="#d8f8ff" stop-opacity=".02"/><stop offset=".86" stop-color="#e8ffff" stop-opacity=".04"/><stop offset="1" stop-color="#c0efff" stop-opacity=".35"/></linearGradient>
<linearGradient id="earth"><stop stop-color="#888b80"/><stop offset="1" stop-color="#31474b"/></linearGradient>
<linearGradient id="earth2"><stop stop-color="#495b52"/><stop offset="1" stop-color="#1c2f35"/></linearGradient>
<linearGradient id="concrete"><stop stop-color="#e1ddcf"/><stop offset=".42" stop-color="#aeb9b3"/><stop offset="1" stop-color="#708183"/></linearGradient>
<filter id="shadow"><feGaussianBlur stdDeviation="18"/></filter>
</defs><rect width="1080" height="1920" fill="url(#bg)"/><g font-family="DejaVu Sans" fill="${palette.paper}">
<text x="62" y="112" font-size="30" letter-spacing="3" fill="#90d4df">${xml(ctx.topic??"EXPLANATORY SCHEMATIC")}</text>
<text x="62" y="225" font-size="${Math.min(74,Math.floor(820/(Math.max(1,String(ctx.heading??head).length)*.64)))}" font-weight="bold">${xml(ctx.heading??head)}</text>
<text x="62" y="305" font-size="43" font-weight="bold" fill="${palette.amber}">${xml(ctx.subheading??sub)}</text>
<path d="M62 364H944" stroke="#81b6be" opacity=".6" stroke-width="2"/>
${body}
<text x="64" y="1510" font-size="29" font-weight="bold" fill="#efc798">${xml(ctx.foot??foot)}</text>
<text x="64" y="1552" font-size="24" fill="${palette.muted}">Schematic / time-compressed illustration</text>
<text x="64" y="1603" font-size="24" fill="${palette.muted}">Source: ${xml(ctx.sourceLabel??source)}</text></g></svg>`;
const label=(x,y,w,text,color='#e9f4f3')=>`<rect x="${x}" y="${y-47}" width="${w}" height="62" rx="10" fill="#071c28" opacity=".93" stroke="#9bbbc0"/><text x="${x+15}" y="${y-7}" font-size="29" fill="${color}">${text}</text>`;
const rockPoly=(x,y,scale,opacity=1)=>`<g transform="translate(${x} ${y}) scale(${scale})" opacity="${opacity}"><path d="M-152 -34 -112 -123 -30 -152 90 -142 155 -65 141 54 65 128 -55 137 -135 81Z" fill="#84715a" stroke="#d0bfa8" stroke-width="3"/><path d="M-152 -34 -30 -152 -18 -28 -135 81Z" fill="#b2a28a"/><path d="M-18 -28 -30 -152 90 -142 155 -65 55 14Z" fill="#97876d"/><path d="M-18 -28 55 14 65 128 -55 137 -135 81Z" fill="#6b6558"/><path d="M55 14 155 -65 141 54 65 128Z" fill="#5b554d"/><path d="M-75 -85 -38 -47 -46 19 -15 65 M43 -95 62 -51 45 -21 92 12 M-112 45 -72 23 -35 38" stroke="#403c36" stroke-width="4" fill="none" opacity=".7"/></g>`;
function rockTest(t,start,end,phase,ctx){
 const p=clamp((t-start)/(end-start)),a=phase===0?smooth(p*2.25):1,breakup=phase===0?.13*smooth(p):.13+.87*smooth(p),rockY=530+280*a;
 const particles=Array.from({length:48},(_,i)=>{const seed=((i*9301+49297)%233280)/233280;const q=((i*12347+12345)%123457)/123457;const q2=((i*4229+11)%17707)/17707;const u=smooth(clamp((breakup-q*.65)/.35));const x=540+(seed-.5)*245+(q2-.5)*170*u;const y=rockY+(q-.5)*185+u*(1140-rockY);const r=6+q2*14;return `<circle cx="${x}" cy="${Math.min(1170,y)}" r="${r}" fill="${i%3?"#b7a082":"#746650"}" opacity="${u>.005?.85*u:0}"/>`;}).join("");
 const bubbles=Array.from({length:15},(_,i)=>{const life=(p*2.4+i*.139)%1,x=410+(i*57)%260,y=1105-life*350;return `<circle cx="${x}" cy="${y}" r="${5+i%4}" fill="none" stroke="#b9f2f7" stroke-width="2" opacity="${a*.65*(1-life*.6)}"/>`;}).join("");
 const body=`<ellipse cx="540" cy="1240" rx="340" ry="65" fill="#000" opacity=".35" filter="url(#shadow)"/>
<path d="M235 558 Q540 471 845 558L845 1174Q540 1275 235 1174Z" fill="#061a27" stroke="#9cdce5" stroke-width="5"/>
<path d="M245 729Q540 645 835 729L835 1170Q540 1258 245 1170Z" fill="url(#water)" stroke="#64d3e0" stroke-width="3"/>
<ellipse cx="540" cy="729" rx="295" ry="87" fill="#78e4eb" fill-opacity=".21" stroke="#aadddf" stroke-opacity=".7" stroke-width="3"/>
<ellipse cx="540" cy="558" rx="305" ry="86" fill="#183e56" fill-opacity=".35" stroke="#d2f9fa" stroke-width="5"/>
<g>${rockPoly(540,rockY,1-breakup*.52,1-breakup)}${particles}${bubbles}</g>
<path d="M245 790Q540 735 835 790V1170Q540 1258 245 1170Z" fill="#a88763" opacity="${breakup*.37}"/>
<path d="M235 558L235 1174Q540 1275 845 1174L845 558" fill="url(#glass)" stroke="#d1eafa" stroke-opacity=".75" stroke-width="4"/>
${label(65,695,220,phase===0?"Rock sample":"Rock breaks")}${phase===1?label(698,1012,245,"Clay and sand"):''}
<path d="M195 695L370 780" stroke="#d3e9e7" fill="none" stroke-width="2"/>
${phase===1&&ctx.reportedDuration?`<text x="65" y="1260" font-size="32" fill="#c0e5e7">${xml(ctx.reportedDuration)}</text>`:''}`;
 return shell(phase===0?"FELL APART IN WATER":"ROCK BREAKS APART",phase===0?"Illustrative material test":"The sample disintegrates",body,phase===0?"Reviewed sample description":"Illustrative disintegration","Reviewed source record",ctx);
}
function geology(t,start,end,phase,ctx){
 const p=clamp((t-start)/(end-start)),reveal=phase===0?smooth(p*.9):phase===1?smooth(.25+.75*p):1,m=1+(phase===2?.16:.14)*smooth(p);
 const strata=Array.from({length:9},(_,i)=>`<path d="M486 ${1010+i*30}Q660 ${1020+i*28} 835 ${755+i*30}" stroke="${i%2?"#87968e":"#4f6769"}" stroke-width="4" fill="none" opacity=".72"/>`).join("");
 const fractures=Array.from({length:12},(_,i)=>{const x=615+(i%4)*58,y=805+Math.floor(i/4)*55;return `<path d="M${x} ${y}l14 13 -12 24 16 22" fill="none" stroke="#a6b8ac" stroke-opacity=".6" stroke-width="3"/>`;}).join("");
 const body=`<defs><clipPath id="wedge"><path d="M510 1105Q660 1100 731 992Q810 881 891 716L810 665Q720 692 640 845Z"/></clipPath></defs>
<g transform="translate(${540-22*smooth(p)} 950) scale(${m}) translate(-540 -950)">
<path d="M121 802L231 610 337 732 410 775 478 832 645 735 740 571 913 642 913 920 120 920Z" fill="#4b6961" stroke="#8caaaa" stroke-width="2"/>
<path d="M121 802L231 610 337 732 410 775 478 832 645 735 740 571 913 642 851 720 731 654 643 803 479 930 350 823 231 713 121 875Z" fill="url(#earth)"/>
<path d="M244 758L381 824 606 782 719 698 752 740 619 884 315 891Z" fill="url(#water)"/>
<path d="M280 780L326 738 687 738 743 768 617 1010 427 1010Z" fill="#6b7472" stroke="#cfdfd9" stroke-width="2"/>
<path d="M280 780L743 768 617 1010 427 1010Z" fill="url(#concrete)" stroke="#d6dfd5" stroke-width="2"/>
<path d="M280 780L326 738 687 738 743 768Z" fill="#e1e5db"/>
<path d="M89 905L245 714 350 823 427 1010 500 1121 640 845 731 654 851 720 972 838 972 1290 89 1290Z" fill="url(#earth2)" stroke="#839493" stroke-width="2"/>
<path d="M89 1290L972 1290 913 1350 122 1350Z" fill="#12262a"/>
<path d="M510 1105Q660 1100 731 992Q810 881 891 716L810 665Q720 692 640 845Z" fill="#4f5f51" stroke="#b9af8e" opacity="${.65+.25*reveal}"/>
<g clip-path="url(#wedge)" opacity="${.4+.6*reveal}"><rect x="500" y="635" width="${440*reveal}" height="510" fill="#d68e55" opacity="0.42"/>${strata}${fractures}</g>
<path d="M510 1105Q660 1100 731 992Q810 881 891 716" pathLength="100" stroke-dasharray="${reveal*100} 100" fill="none" stroke="#ffb261" stroke-width="8" stroke-linecap="round"/>
</g><path d="M398 780L320 625H63" stroke="#cddfe0" stroke-width="2" fill="none"/>
${label(62,618,250,"Concrete dam")}<g opacity="${reveal}"><path d="M755 900L901 565H612" stroke="#cddfe0" stroke-width="2" fill="none"/>${label(610,552,330,"Fractured schist","#ffc58e")}</g>`;
 return shell(phase===0?"LATER REASSESSMENT":phase===1?"ANCIENT LANDSLIDE":"HIDDEN IN THE HILL",phase===0?"Later geological assessment":phase===1?"Abutment zone":"Fractured rock beneath the surface",body,phase===0?"Later geological interpretation":"Pre-existing slide boundary, not a collapse simulation","Reviewed source record",ctx);
}
function tunnel(t,start,end,phase,ctx){
 const p=clamp((t-start)/(end-start)),r=smooth(p),z=1+.035*r;
 const layers=Array.from({length:16},(_,i)=>`<path d="M100 ${550+i*48} Q410 ${520+i*49} 955 ${700+i*39}" stroke="${i%2?"#69817f":"#3b5358"}" stroke-width="6" opacity=".8" fill="none"/>`).join("");
 const body=`<defs><clipPath id="rock"><path d="M79 580Q310 440 565 540L960 720 960 1320 79 1320Z"/></clipPath></defs>
<g transform="translate(540 975) scale(${z}) translate(-540 -975)" clip-path="url(#rock)"><path d="M79 580Q310 440 565 540L960 720 960 1320 79 1320Z" fill="url(#earth2)"/>${layers}
<path d="M124 900Q118 762 240 738L805 823Q885 852 885 938V1044L124 1044Z" fill="#0a151d" stroke="#a5b7ae" stroke-width="5"/>
<path d="M135 909Q136 808 241 785L805 875Q837 889 838 943V1001H135Z" fill="#102831"/>
<path d="M220 985L815 985M220 1007L815 1007" stroke="#687f7d" stroke-width="3" opacity=".65"/>
<path d="M138 1050L838 1050" stroke="#ffb66f" stroke-width="5" pathLength="100" stroke-dasharray="${phase===1?smooth(p*2)*100:(phase===0?r:1)*100} 100"/>
${phase===1?`<g transform="translate(${210+390*smooth(Math.max(0,(p-.35)/.65))} 965)" opacity="${smooth((p-.30)/.18)}"><circle cy="-77" r="13" fill="#e4d3ac"/><path d="M0 -64V-22M0 -43L23 -28M0 -22L-13 0M0 -22L13 0" stroke="#e4d3ac" stroke-width="8" stroke-linecap="round"/><path d="M22 -28L48 -9 84 -17 66 -35Z" fill="#d4a56f" stroke="#f2dfbf" stroke-width="3"/><circle cx="72" cy="-6" r="10" fill="#354b4d" stroke="#f2dfbf" stroke-width="3"/></g>`:''}
${phase===2?`<path transform="translate(0 ${-120*(1-r)})" d="M79 605Q310 465 565 563L960 743V850L79 717Z" fill="url(#concrete)" stroke="#cdd7ce" stroke-width="4"/>`:''}
${phase===3?Array.from({length:5},(_,k)=>{const x=160+((p*300+k*91)%350),y=895+k*20;return `<path d="M${x} ${y}h54l-12 -8m12 8l-12 8" fill="none" stroke="#a2deea" stroke-width="3" opacity=".7"/>`}).join(""):''}
</g>${label(70,774,300,"Exploratory opening")}
${phase===1&&ctx.reportedLength?label(615,1117,320,xml(ctx.reportedLength),"#ffc18a"):''}
<path d="M70 790L145 900" stroke="#9ec6ce" stroke-width="2" fill="none"/>
<text x="70" y="1260" font-size="28" fill="#d9e7e5">Conceptual section — not surveyed geometry.</text>`;
 return shell(phase===0?"EXPLORING THE ROCK":phase===1?"THE OPEN TUNNEL":phase===3?"LEFT OPEN":"CONCRETE POURED",phase===0?"Exploratory work":phase===1?"Reported length":phase===3?"Exposure before construction":"Concrete above rock",body,phase===2?"Reported construction sequence":"Illustrative section, not a construction guide","Reviewed source record",ctx);
}
function exposure(t,start,end,ctx){
 const p=clamp((t-start)/(end-start)),reveal=smooth(p),layers=Array.from({length:10},(_,i)=>`<g transform="translate(${(i%3-1)*42*reveal} ${(i%2)*22*reveal})"><path d="M150 ${590+i*68}Q502 ${650+i*63} 917 ${554+i*71}" stroke="${i%2?"#9aa79c":"#4b5e5b"}" fill="none" stroke-width="9"/><path d="M150 ${600+i*68}Q502 ${660+i*63} 917 ${564+i*71}" stroke="#d39a62" fill="none" stroke-width="4" opacity="${reveal*.6}"/></g>`).join("");
 const cracks=Array.from({length:7},(_,i)=>{const x=220+i*100,y=615+(i%3)*60;return `<path d="M${x} ${y}l22 42 -19 48 29 70 -17 42" stroke="#ffb36a" stroke-width="6" pathLength="100" stroke-dasharray="${clamp(reveal*1.8-i*.11)*100} 100" opacity="${clamp(reveal*1.8-i*.11)}" fill="none"/>`;}).join("");
 return shell("EXPOSED ROCK","Fractures in the material",`<defs><clipPath id="slab"><rect x="115" y="540" width="840" height="780" rx="35"/></clipPath></defs><rect x="115" y="540" width="840" height="780" rx="35" fill="url(#earth2)" stroke="#a5b5ab" stroke-width="3"/><g clip-path="url(#slab)">${layers}${cracks}</g>${label(68,508,330,"Existing rock fabric")}${label(657,1214,290,"Fracture detail","#ffc18a")}`,"Conceptual weakening, not an exact simulation","Reviewed source record",ctx);
}
function macroRock(t,start,end,mode,ctx){
 const p=clamp((t-start)/(end-start)),e=smooth(p),shift=mode===0?-34+68*p:mode===1?50*e:22*e,zoom=mode===0?1+.13*p:1;
 const strips=Array.from({length:11},(_,i)=>{const y=605+i*57;return `<path d="M155 ${y}L475 ${y+115} 884 ${y-36}" stroke="${i%2?"#87958b":"#526a70"}" stroke-width="${i%2?8:5}" fill="none" opacity=".76"/>`;}).join("");
 const cracks=Array.from({length:8},(_,i)=>{const x=215+i*82,y=650+(i%3)*58;return `<path d="M${x} ${y}l16 25 -12 42 23 44 -18 41" stroke="#f5aa58" stroke-width="5" opacity="${mode===0?0:clamp(e*2-i*.11)}" fill="none"/>`;}).join("");
 const body=`<defs><clipPath id="slab"><path d="M155 607L564 464 941 631 941 1175 511 1325 155 1155Z"/></clipPath></defs>
 <g transform="translate(${shift} 0) translate(540 900) scale(${zoom}) translate(-540 -900)"><path d="M155 607L564 464 941 631 511 791Z" fill="#92a391" stroke="#afc1b2" stroke-width="3"/>
 <path d="M155 607L511 791 511 1325 155 1155Z" fill="url(#earth2)" stroke="#a6b5a9" stroke-width="3"/>
 <path d="M511 791L941 631 941 1175 511 1325Z" fill="url(#earth)" stroke="#99afa6" stroke-width="3"/><g clip-path="url(#slab)">${strips}${cracks}</g>
 ${mode===0?'<path d="M'+(155+409*p)+' '+(607-143*p)+'L'+(511+430*p)+' '+(791-160*p)+'" fill="none" stroke="#d9e8cf" stroke-width="10" opacity=".7"/>':""}
 <path d="M161 1155L511 1325 941 1175" fill="none" stroke="#a4c1b7" stroke-width="3"/>
 <path class="slip" d="M164 1100Q400 1220 511 1185Q741 1100 935 875" fill="none" stroke="#ffc27c" stroke-width="8" pathLength="100" stroke-dasharray="${mode===0?0:e*100} 100" opacity=".9"/></g>
 ${mode===0?label(70,580,280,"Surface layer"):mode===1?label(64,850,320,"Pre-existing rock mass"):label(630,1135,304,"Fractured layers","#ffc18a")}
 <path d="M320 580L450 720" fill="none" stroke="#bde3e0" stroke-width="2"/>`;
 return shell(mode===0?"ON THE SURFACE":mode===1?"A SETTLED ROCK MASS":"BENEATH THE SURFACE", mode===0?"The hill appeared intact":mode===1?"Ancient landslide material":"Fractured ground",body,mode===0?"Exterior view of an illustrative block":"Conceptual cutaway, no surveyed geometry","Reviewed source record",ctx);
}
function tunnelEntrance(t,start,end,ctx){
 const p=smooth((t-start)/(end-start)),q=1+.13*p;
 const body=`<g transform="translate(540 960) scale(${q}) translate(-540 -960)">
 <path d="M86 1275V692L352 516 647 548 974 731V1275Z" fill="url(#earth)" stroke="#9ab5ac" stroke-width="4"/>
 <path d="M86 692L352 516 647 548 974 731 842 797 651 647 361 622 86 786Z" fill="#7c9185"/>
 ${Array.from({length:11},(_,i)=>`<path d="M92 ${755+i*47}Q540 ${650+i*58} 969 ${803+i*46}" fill="none" stroke="#566d69" stroke-width="5"/>`).join("")}
 <path d="M363 1244V937Q366 786 542 767 720 786 720 937V1244Z" fill="#08141e" stroke="#b5c8ba" stroke-width="7"/>
 <path d="M389 1239V945Q410 811 542 812 672 812 695 945V1244Z" fill="#1c3137"/><path d="M410 1207L675 1207M450 1120L634 1120" stroke="#334b50" stroke-width="4"/></g>
 ${label(68,676,270,"Hillside")}${label(654,1000,277,"Exploratory opening")}<text x="65" y="1450" font-size="24" fill="#b2cdc8">Illustrative opening, not the historical tunnel geometry.</text>`;
 return shell("THE EXPLORATORY TUNNEL","Exploratory investigation",body,"Schematic entrance, no excavation instructions","Reviewed source record",ctx);
}
export function mechanismFrame(t,beat,ctx={}){
 switch(beat.kind){case "rock":return rockTest(t,beat.start,beat.end,beat.phase,ctx);
 case "geology":return geology(t,beat.start,beat.end,beat.phase,ctx);
 case "macro":return macroRock(t,beat.start,beat.end,beat.phase,ctx);
 case "entrance":return tunnelEntrance(t,beat.start,beat.end,ctx);
 case "tunnel":return tunnel(t,beat.start,beat.end,beat.phase,ctx);
 case "exposure":return exposure(t,beat.start,beat.end,ctx);
 default:throw Error("unknown original mechanism graphic");}
}

// Longitudinal sections. This function is serialized into the offline motion page.
// Only the internal drawing keys and numeric time enter the SVG. No external markup.
// u is continuous step position, t is seconds for transport independent of shot length.
/** @param {string} key @param {number} u @param {number} t */
export function sectionFrame(key, u, t) {
  const clamp = x => Math.min(1, Math.max(0, x));
  const ramp = (a, b) => {
    const x = clamp((u-a)/(b-a));
    return x*x*(3-2*x);
  };
  const repeat = (n, fn) => Array.from({length:n}, (_, i) => fn(i)).join("");
  const path = (d, fill, stroke="none", w=.35) =>
    `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}"/>`;
  const dot = (x,y,r,color) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;
  const cyan="#86f3ff", sand="#ffbe60", steel="#c2d5df";
  const flow = (d, color=cyan, speed=12) =>
    `<path d="${d}" stroke="${color}" fill="none" stroke-width=".48" stroke-linecap="round" stroke-dasharray="2.5 3.5" stroke-dashoffset="${-t*speed}"/>`;
  const earth = d => path(d,"url(#strata)","#bc9164") + path(d,"url(#grain)");
  const water = (y, right) => path(`M6 ${y}H${right}V70H6Z`,"url(#water)") +
    path(`M6 ${y}H${right}`,"none",cyan,.55) +
    repeat(36,i=>path(`M${7+(i*17.3+t*4)%(right-12)} ${y+1+i%6*.82}h${1+i%4}`,"none","#6ed9ed",.13));
  const defs = `<defs>
    <linearGradient id="water" x2="0" y2="1"><stop stop-color="#23b6d1"/><stop offset="1" stop-color="#093550"/></linearGradient>
    <linearGradient id="strata" x2=".2" y2="1"><stop stop-color="#b48353"/><stop offset="1" stop-color="#46363a"/></linearGradient>
    <linearGradient id="metal"><stop stop-color="#49637a"/><stop offset=".42" stop-color="#d6e4e7"/><stop offset="1" stop-color="#415769"/></linearGradient>
    <pattern id="grain" width="8" height="5" patternUnits="userSpaceOnUse">
      <path d="M0 4L8 1M2 0L0 .75M8 4L5.3 5" stroke="#302635" stroke-width=".22" opacity=".55"/>
      ${repeat(13,i=>dot(i*3.71%8,i*i*.77%5,.09+i%3*.06,i%2?"#443439":"#d9af78"))}
    </pattern></defs>`;
  if (key==="pier") {
    // The dashed datum stays fixed while material leaves the bed around the pier.
    const h=13*ramp(1.65,3.85), y=54+h;
    return defs + water(31,154) +
      path("M76 23H90V69H76Z","url(#metal)",steel) +
      path("M69 20H97L90 26H76Z M8 16H152V20H8Z","#617990",steel) +
      path("M8 15H152","none",sand,.75) +
      earth(`M6 54H37C57 54 57 ${y} 76 ${y}H90Q112 54 124 54H154V71H6Z`) +
      `<g opacity="${ramp(1.6,2.4)}"><path d="M36 54H125" stroke="#ffe6b1" stroke-dasharray="1 1" stroke-width=".35"/></g>` +
      repeat(3,i=>flow(`M9 ${36+i*5}H53Q${73-i*3} ${36+i*5} ${73-i*3} ${y-3-i}`)) +
      repeat(3,i=>flow(`M93 ${36+i*5}q8 -2 17 0t20 0h21`)) +
      `<g opacity="${ramp(.85,1.5)}">`+flow(`M73 ${y-4}c-9 7 -17 -7 -8 -8s5 9 0 5`,sand)+
      repeat(24,i=>{
        const p=(t*.56+i*.618)%1;
        return dot(73-p*16,y-1-10*Math.sin(p*2.6)-p*h*.55,.19+i%4*.075,sand);
      })+"</g>";
  }
  if (key==="shield") {
    // Side cutaway with an oblique view of the rotating cutter face.
    const x=98+27*ramp(.55,3.05);
    const rings=5+3*ramp(2.85,3.95);
    return defs + earth("M6 22H154V69H6Z") +
      path(`M6 29H${x}V63H6Z`,"#0a1c2f") +
      path(`M${x} 28V18H120`,"none","#8fa6b8",.7)+
      path(`M51 29H${x-46}V32H51Z M51 60H${x-46}V63H51Z`,"#526779")+
      repeat(8,i=>`<g opacity="${clamp(rings-i)}">`+
        path(`M${7+i*9} 29h8.6v4h-8.6Z M${7+i*9} 59h8.6v4h-8.6Z`,steel,"#526779")+"</g>") +
      `<g transform="translate(${x} 46)">`+
      path("M-47 -17H0V17H-47V13H-14V-13H-47Z","#d69336",sand)+
      path("M-47 -16H-4M-47 16H-4","none","#ffe6ac",.4)+
      repeat(10,i=>dot(-45+i*4,-14.7,.48,"#744535"))+
      path("M-47 -11H-20V-6H-47Z M-47 7H-20V11H-47Z","url(#metal)",steel)+
      path("M-18 -10H0V10H-18Z","#37506a",steel)+
      `<g transform="scale(.38 1) rotate(${t*67})"><circle r="17" fill="#243a50" stroke="#f7b654" stroke-width="1.2"/>`+
      repeat(8,i=>`<g transform="rotate(${i*45})">`+path("M-1 2L-2 15H2L1 2Z",sand)+dot(0,13,1,steel)+"</g>")+
      dot(0,0,3,steel)+"</g></g>"+
      path(`M8 49H${x-24}l13 5`,"none","#7894ae",2)+
      repeat(38,i=>{
        // Keep belt speed independent of the advancing shield. Clip new grains
        // at the feed end instead of wrapping each against a changing length.
        const px=9+(i*3+114-(t*13)%114)%114;
        if (px>x-12) return "";
        return dot(px,47+Math.max(0,px-(x-24))*5/13,.55+i%3*.16,sand);
      });
  }
  // Embankment dams on jointed rock: the ground, the trench under the core, the curtain, the filter and the reservoir.
  const stone = d => path(d,"url(#stone)","#8796a6") + path(d,"url(#joints)");
  const ground = `<defs>
    <linearGradient id="stone" x2=".15" y2="1"><stop stop-color="#6c7b8b"/><stop offset="1" stop-color="#27323f"/></linearGradient>
    <linearGradient id="clay" x2="0" y2="1"><stop stop-color="#7d5650"/><stop offset="1" stop-color="#553a3d"/></linearGradient>
    <pattern id="joints" width="26" height="15" patternUnits="userSpaceOnUse">
      <path d="M0 4L9 2L15 6L26 4M9 2L7 11L0 13M15 6L18 14L26 13M7 11L18 14" stroke="#141d28" stroke-width=".32" fill="none" opacity=".75"/>
      ${repeat(9,i=>dot(i*7.3%26,i*i*2.9%15,.12+i%3*.05,"#a7b5c2"))}
    </pattern></defs>`;
  const clay = d => path(d,"url(#clay)","#dfab79") + path(d,"url(#grain)");
  const grains = (n, at, color=sand) => repeat(n,i=>{ const [x,y]=at((i*.618+t*.32)%1,i); return dot(x,y,.2+i%3*.1,color); });
  const show = (a, b, body) => `<g opacity="${ramp(a,b)}">${body}</g>`;
  if (key==="zoned" || key==="curtain" || key==="bypass") {
    // One dam on one rock, so the three explanations read as the same place.
    const bed=50, dam="M42 50L72 22H86L118 50Z", heart="M74 22H84L91 50H67Z";
    const trench="M72 50H86L83 60H75Z";
    let scene=defs+ground+water(27,67)+stone(`M6 ${bed}H154V72H6Z`)+earth(dam);
    if (key==="zoned") {
      const glow=ramp(.8,1.5);
      return scene+clay(heart)+clay(trench)+
        path(heart,"none","#ffd9a0",.3+.7*glow)+
        show(1.7,2.2,repeat(3,i=>{ const y=32+i*6, end=71.5-i*1.9; return flow(`M20 ${y}H${end}`)+path(`M${end-1.6} ${y-1.3}L${end} ${y}L${end-1.6} ${y+1.3}`,"none",cyan,.5); }))+
        show(2.9,3.6,flow("M88 42Q102 44 116 49.4",cyan,3));
    }
    scene+=clay(heart)+clay(trench);
    const holes=key==="curtain"?ramp(.8,2):1, fill=key==="curtain"?ramp(1.9,3.5):1;
    const curtain=repeat(3,i=>{
      const x=76+i*3, k=clamp(holes*3-i), len=11*k;
      return path(`M${x} 60V${60+len}`,"none","#e6eef2",.55)+
        `<g opacity="${clamp(fill*3-i)}">`+path(`M${x-1.2} 60V71M${x} 60V71M${x+1.2} 60V71`,"none","#f2a13e",.9)+
        repeat(4,j=>path(`M${x} ${62+j*2.5}l${(j%2?-1:1)*(1.6+i*.4)} ${j%3*.5}`,"none","#ffc673",.4))+"</g>";
    });
    if (key==="curtain") return scene+curtain+
      `<g opacity="${ramp(3,3.7)}">`+flow("M30 55Q50 60 72 64")+path("M70.4 62.4L72.4 64.1L70.2 65.4","none",cyan,.5)+"</g>";
    const run="M34 51L42 57L52 58L60 63L70 61.5L79 60.8L88 61.5L97 57L108 58L120 51";
    return scene+curtain+
      `<path d="${run}" pathLength="1" stroke="#1fb3d1" fill="none" stroke-width="${1+.9*ramp(2.4,4)}" stroke-dasharray="${ramp(.7,2.7)} 2"/>`+
      show(2.3,2.7,flow(run,cyan,16)+grains(20,(q,i)=>[80+q*40,61-q*9+(i%5-2)*.35]))+
      show(2.8,3.5,`<circle cx="79" cy="60.5" r="${4.6+.5*Math.sin(t*3)}" fill="none" stroke="#ff6b4a" stroke-width=".7"/>`);
  }
  if (key==="trench") {
    // Cross section along the dam's line: a wide, gentle cut as a dashed ghost beside the narrow steep one that was dug.
    const depth=30*ramp(.7,2), y=30+depth, half=k=>4+k*.27;
    const cut=`M${80-half(depth)} 30L76 ${y}H84L${80+half(depth)} 30Z`, full=ramp(2.9,4), top=60-30*full;
    return defs+ground+stone("M6 30H154V72H6Z")+
      path(cut,"#0c1a2a","#e6eef2",.5)+
      show(1.9,2.5,`<path d="M38 30L74 60H86L122 30" fill="none" stroke="#ffe6b1" stroke-width=".5" stroke-dasharray="1.6 1.2"/>`)+
      (full>0?clay(`M${80-half(30-(top-30))} ${top}L76 60H84L${80+half(30-(top-30))} ${top}Z`):"")+
      show(3.5,4,earth("M56 30L70 17H90L104 30Z"));
  }
  if (key==="arch") {
    // The narrow trench close up: the walls take the weight, the soil low down stays loose, water pressure opens a gap.
    const gap=ramp(2.8,4), hang=ramp(.8,1.6);
    const arrow=(x,y,dx,dy,color)=>path(`M${x} ${y}l${dx} ${dy}`,"none",color,.8)+dot(x+dx,y+dy,.9,color);
    return defs+ground+stone("M6 20H154V72H6Z")+clay("M46 20H114L98 68H62Z")+
      `<g opacity="${hang}">`+repeat(3,i=>arrow(58+i*3.2,28+i*10,-7,3,"#ffc673")+arrow(102-i*3.2,28+i*10,7,3,"#ffc673"))+
      path("M55 40Q80 22 105 40","none","#ffc673",.9)+"</g>"+
      show(1.8,2.6,path("M60 58Q80 42 100 58L97 67H63Z","#2c2430")+grains(26,(q,i)=>[65+i*7.7%30,56+i*3.1%10],"#a98774"))+
      `<path d="M20 57L40 55L52 57L66 55L80 58L94 55L108 57L126 55L142 57" pathLength="1" fill="none" stroke="#25bcd9" stroke-width="${.7+2.3*gap}" stroke-dasharray="${ramp(2.6,3.6)} 2"/>`+
      show(3.1,3.5,flow("M20 57L40 55L52 57L66 55L80 58L94 55L108 57L126 55L142 57",cyan,18));
  }
  if (key==="filter") {
    // Close up inside the dam: the core, a sand filter, a gravel drain. Soil stops at the sand; the water goes on.
    const move=ramp(.7,1.4), stop=ramp(1.8,3);
    return defs+ground+clay("M6 18H64V70H6Z")+path("M64 18H96V70H64Z","#c79a5e","#ffe0ad")+path("M96 18H154V70H96Z","#53606d","#c2d5df")+
      repeat(120,i=>dot(65.5+i*5.3%29,19.5+i*3.7%49,.75+i%3*.2,i%2?"#e0b877":"#a87c45"))+
      repeat(70,i=>dot(99.4+(i%10)*5.7+(i/10&1)*1.6+Math.sin(i*7.1)*.9*(i%10<9),22+(i/10|0)*7.3+Math.sin(i*3.7)*1.3,2.3+Math.sin(i*5.3)*.6,["#8d9ba8","#6d7b88","#7c8a96"][i*7%3]))+
      `<g opacity="${move}">`+repeat(5,i=>flow(`M8 ${25+i*9}H64`,cyan,10))+
      grains(34,(q,i)=>[10+q*(stop>.5?52.5:46),24+i*5.9%42],"#ffd28a")+"</g>"+
      `<g opacity="${stop}">`+repeat(26,i=>dot(62.6-i%3*.7,22+i*1.75,.55,"#ffd28a"))+"</g>"+
      show(2.7,3.4,repeat(5,i=>flow(`M66 ${25+i*9}H152`,cyan,12)));
  }
  if (key==="filling") {
    // The reservoir climbs the face of a new dam; the marks on the rock wall are left behind one after another.
    const level=56-28*ramp(.5,3.7);
    return defs+ground+stone("M6 18H26L40 60H6Z")+water(level,96)+
      earth("M66 60L98 24H112L146 60Z")+clay("M99 24H111L118 60H92Z")+stone("M6 60H154V72H6Z")+
      repeat(5,i=>{ const y=55-i*6.4; return `<g opacity="${clamp((y-level)/1.5+.25)}">`+path(`M44 ${y}H52`,"none",sand,.55)+"</g>"; })+
      path(`M58 ${level+7}V${level+2.2}M56.6 ${level+3.8}L58 ${level+2}L59.4 ${level+3.8}`,"none",cyan,.7)+
      show(2.7,3.5,repeat(3,i=>flow(`M${28+i*2} ${level+8+i*7}Q18 ${level+12+i*7} 8 ${level+16+i*7}`)));
  }
  if (key==="lift") {
    // A concrete gravity dam: water gets under the base, pushes up, and the block moves.
    const push=ramp(1.4,2.6), slip=ramp(2.9,4), x=5*slip, y=-1.4*push;
    return defs+ground+water(25,70)+stone("M6 56H154V72H6Z")+
      `<path d="M30 57.2H${66+44*ramp(.6,1.8)}" stroke="#25bcd9" stroke-width="${.8+1.7*push}" fill="none"/>`+
      `<g transform="translate(${x} ${y}) rotate(${.9*slip} 108 56)">`+path("M66 20H76V28L108 56H66Z","url(#metal)",steel)+
      repeat(4,i=>path(`M66 ${27+i*7}H${77+i*8}`,"none","#5c7386",.3))+"</g>"+
      `<g opacity="${push}">`+repeat(5,i=>{ const k=7-i*.9; return path(`M${70+i*8} ${66}V${66-k}M${68.8+i*8} ${67.6-k}L${70+i*8} ${65.6-k}L${71.2+i*8} ${67.6-k}`,"none",cyan,.8); })+"</g>"+
      show(2.9,3.4,path("M114 40H130M127 37.6L130.4 40L127 42.4","none","#ff6b4a",1));
  }
  // The two-caption view traverses the same four geometry stages. Particle speed stays in seconds.
  if (key==="pipe-brief") u*=2;
  if (key==="pipe-reveal") u=Math.max(0,(u-2)*2);
  const over=key==="crest";
  const level=over?46-19*ramp(0,1.85):37;
  const loss=over?ramp(2.8,4):0;
  const face=`L${104-9*loss} 49L${110-8*loss} 58L126 68`;
  const dam=earth("M34 68L72 30H84"+face+"H34Z")+
    path("M75 30H81L89 68H67Z","#674743","#dfab79")+
    earth("M6 68H154V71H6Z");
  let scene=defs+water(level,over?83:70)+dam;
  if (over) {
    const stream="M76 28H83Q86 28 88 31"+face+"Q132 68 151 66";
    return scene+`<g opacity="${ramp(1.35,1.8)}">`+
      `<path d="M84 30L104 49L110 58L126 68" opacity="${loss}" stroke="${sand}" fill="none" stroke-width=".5" stroke-dasharray="1 1"/>`+
      `<path d="${stream}" pathLength="1" stroke="#25bcd9" stroke-width="3.2" fill="none" stroke-dasharray="${ramp(1.4,2.85)} 2"/>`+
      `<g opacity="${ramp(2.55,2.9)}">`+flow(stream,cyan,24)+
      repeat(32,i=>{
        const p=(i*.618+t*.95)%1;
        return dot(124+p*24,66-4*Math.sin(p*3.14)*(i%5)/4,.16+i%3*.15,i%3||!loss?cyan:sand);
      })+"</g></g>";
  }
  const channel="M48 52Q70 52 80 56T111 60L136 67";
  const width=.6+4*ramp(2.2,4);
  return scene+`<path d="${channel}" pathLength="1" stroke="#3bcee6" fill="none" stroke-width="${width}" stroke-dasharray="${ramp(.6,2)} 2"/>
    <g opacity="${ramp(1.95,2.25)}">`+flow(channel)+
    repeat(30,i=>{
      const p=(i*.618+t*.55)%1;
      return dot(104+32*p,59+8*p+(i%5-2)*width*.19,.18+i%3*.1,sand);
    })+"</g>";
}

// Only these two sectionFrame branches depict something other than an earth dam.
// Unknown section keys retain the original conservative material check.
/** @param {string | undefined} section @param {string | undefined} structure */
export function sectionFits(section, structure) {
  if (!section || !structure) return true;
  const kind = String(structure).replace(/[_-]/g, " ");
  if (section === "pier") return /\b(?:bridge|viaduct)\b/i.test(kind);
  if (section === "shield") return /\btunnel\b/i.test(kind);
  return structure === "earth-dam";
}

/** Evidence for a moving cutaway, confined to one clause. Return the spoken action for the word clock.
 * @param {string} key @param {string} text */
export function sectionAction(key, text) {
  if (/\b(no|not|never|without|if|may|might|could|would|should|will|prevent\w*|ruled out|risk of|failed to|planned|suspected|designed to)\b|n['’]t\b|\?/i.test(text)) return null;
  for (const clause of text.split(/[.!?;,]|\b(?:but|while|although)\b/i)) {
    if (key === "pier" && /\bpiers?\b/i.test(clause))
      return clause.match(/\b(?:scoured|scouring)\s+(?:(?:the )?(?:riverbed|bed|sediment|sand|soil)\s+)?(?:around|at|under|beneath|from)\b/i)?.[0].split(" ")[0].toLowerCase() ?? null;
    if (key === "shield" && /\b(?:tbm|tunnel[- ]boring machine|cutterhead)\b/i.test(clause))
      return clause.match(/\bconveyor(?: belt)? (carries|carried|moves|moved|takes|took|transports|transported) (?:the )?(?:spoil|muck|excavated material) (?:back|backward|backwards|away|out)\b/i)?.[1].toLowerCase() ?? null;
  }
  return null;
}

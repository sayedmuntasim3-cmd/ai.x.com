// Longitudinal sections. This function is serialized into the offline motion page.
// Only the four internal drawing keys and numeric time enter the SVG. No external markup.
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
      repeat(38,i=>dot(x-12-(i*7+t*13)%(x-21),47+Math.max(0,12-(i*7+t*13)%(x-21))*.4,.55+i%3*.16,sand));
  }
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

// Reconcile a script cue with the existing card before splitting the film into parts.
// An inferred drawing must not play a second time when a quote cuts its shot in two.
const protectedCard = v => v.owner || v.locked || v.coldOpen || v.chapterTitle || v.moment ||
  v.map || v.chart || v.counter || v.highlight || v.split?.length || v.illustration || v.kit;
const isPair = g => g?.template === "collapse" && g.data?.walkwayPair === true;

export function resolveWalkwayCards(t, resolve, spoken) {
  const video = t.video ?? [];
  const changes = [];
  for (let i = 0; i < video.length; i++) {
    const v = video[i];
    if (v.type !== "card" || protectedCard(v) || v.visualPlan) continue;
    const next = video[i + 1];
    if (v.shotType === "diagram" && !v.graphic && next?.visualPlan && next.type === "card" &&
        !protectedCard(next) && isPair(next.graphic) && v.id && next.id?.startsWith(v.id + "-V") &&
        v.scene && v.scene === next.scene && Math.abs(v.end - next.start) < .001 &&
        v.end > v.start && next.end > next.start && next.end - v.start <= 8 &&
        [v.frames, next.frames].every(n => Number.isInteger(n) && n > 0) && isPair(resolve(v))) {
      const joined = { ...next, start: v.start, frames: v.frames + next.frames, transition: v.transition,
        said: v.said || next.said, shotType: "diagram" };
      if ("seconds" in next) joined.seconds = next.end - v.start;
      video.splice(i, 2, joined);
      changes.push({id: next.id, reason: "continuous", start: joined.start, end: joined.end});
      if (t.stats) t.stats.cards = video.filter(x => x.type === "card").length;
      continue;
    }
    if (!v.designFill || v.graphic?.template !== "mechanism") continue;
    const line = spoken(v, t.captions ?? []).text;
    const chosen = walkwayFill(v, v.graphic, line, t.visualPlan?.structure);
    if (chosen === v.graphic) continue;
    if (chosen) {
      video[i] = {...v, text:chosen.data.title, graphic:chosen};
      changes.push({id:v.id, reason:"support", start:v.start, end:v.end});
      continue;
    }
    const preset = v.graphic.preset;
    const clean = {...v, shotType:"kinetic-type", kinetic:true, text:v.text || line};
    if (!clean.text) continue;
    if (/\b(?:separate from|independent\w*)\b/i.test(line)) clean.text = line;
    delete clean.graphic;
    delete clean.designFill;
    video[i] = clean;
    changes.push({id:v.id,reason:"unsupported preset",signature:preset,start:v.start,end:v.end});
  }
  return changes;
}

/** Apply the same evidence check when picture repair proposes a fill later in the render. */
export function walkwayFill(v, graphic, line, structure) {
    if (protectedCard(v) || v.visualPlan || graphic?.template !== "mechanism" ||
        (structure !== "suspended-walkway" && !/\bhyatt\b/i.test(v.filmTopic ?? ""))) return graphic;
    const preset = graphic.preset;
    if (!["hanger-rod-single","hanger-rod-double","rod-nut-pull"].includes(preset)) return graphic;
    // A bare hanger, the separate third walkway and a static washer are not a failure.
    const supporting = preset === "rod-nut-pull" && /\bnut and (?:a )?washer\b/i.test(line) &&
      /\bhold the beam up\b/i.test(line) && !/\b(not|never|no)\b/i.test(line);
    if (supporting && v.end - v.start >= 4) {
      return {template:"mechanism", data:{
        title:"Beam support", steps:["Threaded rod","Beam","Washer and nut"], flows:[],
        parts:[
          {kind:"line", x1:80, y1:12, x2:80, y2:68, w:1.6, tone:"orange", step:0},
          {kind:"rect", x:38, y:33, width:84, height:14, fill:.35, tone:"steel", step:1},
          {kind:"rect", x:69, y:47, width:22, height:3, fill:.65, tone:"steel", step:2},
          {kind:"rect", x:73, y:50, width:14, height:7, fill:.8, tone:"orange", step:2}
        ]}};
    }
    // Never borrow a quantity or a failure verb from the next sentence.
    const supported = line.split(/[.!?;]/).some(clause => {
      if (/\b(?:never|not|no|without|if|could|might|would|may|third[- ]floor|separate from|independent\w*)\b|n['’]t\b/i.test(clause)) return false;
      if (preset === "rod-nut-pull") return /\b(?:nut|washer)\b/i.test(clause) &&
        /\b(?:pull\w*|slip\w*|tore|broke|fail\w*|bent|went through)\b/i.test(clause);
      if (preset === "hanger-rod-single") return /\b(?:one|single|continuous|unbroken|one long|one continuous) (?:hanger )?rod\b/i.test(clause)
        && /\b(?:both|two|walkways|floors|decks|ceiling)\b/i.test(clause);
      return /\b(?:two (?:hanger )?rod(?:s| sets)|split (?:hanger )?rods?|separate (?:hanger )?rods?)\b/i.test(clause);
    });
    return supported ? graphic : null;
}

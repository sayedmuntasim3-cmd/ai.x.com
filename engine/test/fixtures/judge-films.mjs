/**
 * Calibration films for the frame judge. NOT real films: two constructed stand-ins.
 *  - referenceFilm(): follows filmRecipe() the way the top films in the niche do (fast hook, number early, real archive,
 *    mechanism diagrams, readable cards, music and hits, distinct pictures).
 *  - weakFilm(): the shape of the earlier Hyatt film that scored 3.7/10: stock stills, no moves, no diagrams, a slow hook.
 * Both are plain timeline objects (the same fields render/timeline writes), frames and packaging.
 */
const ARCH = "https://commons.wikimedia.org/wiki/File:";
const STOCK = "https://www.pexels.com/photo/";

/** @param {{ id: number, start: number, end: number, shotType: string, page: string, rel?: number, move?: boolean, text?: string }} s */
function shot(s) {
  const isPic = !["title", "quote", "document", "kinetic-type", "diagram", "timeline"].includes(s.shotType);
  return {
    id: `SC${String(Math.floor(s.id / 2) + 1).padStart(4, "0")}-${(s.id % 2) + 1}`, start: s.start, end: s.end, frames: Math.round((s.end - s.start) * 30), shotType: s.shotType,
    relevance: isPic ? s.rel : undefined, sourcePageUrl: isPic ? s.page : "", url: isPic ? s.page + "/img" : "",
    still: isPic && !s.move, move: s.move ? { kind: "push" } : undefined, title: s.text ?? "", type: isPic ? "clip" : "card",
  };
}

/** The words of a narration with a time each, spread evenly across its line (what the speech-to-text step writes). */
export function wordsOf(narration) {
  return narration.flatMap((n) => { const w = String(n.text).split(/\s+/); const d = (n.end - n.start) / w.length; return w.map((text, i) => ({ text, start: n.start + i * d, end: n.start + (i + 1) * d })); });
}

export function referenceFilm() {
  const kinds = ["archival-video", "live-video", "diagram", "archival-video", "photo-2.5D", "live-video", "timeline", "archival-video"];
  const video = [];
  let t = 0;
  for (let i = 0; t < 180; i += 1) {
    const len = t < 30 ? 2.6 : 4.5;
    const k = i === 17 ? "title" : kinds[i % kinds.length];
    const archive = k === "archival-video" || i % 3 === 0;
    video.push(shot({ id: i, start: t, end: Math.min(180, t + len), shotType: k, page: (archive ? ARCH : STOCK) + i, rel: 0.34, move: true, text: k === "title" ? "1981" : "" }));
    t += len;
  }
  const narration = [
    { scene: "SC0001", start: 2, end: 8, text: "On July 17, 1981, 114 people died when the walkway collapsed." },
    { scene: "SC0002", start: 20, end: 26, text: "The steel hanger rods carried twice the load, and the box beam failed." },
    { scene: "SC0003", start: 60, end: 66, text: "The connection could not hold the weight." },
  ];
  const sfx = Array.from({ length: 15 }, (_, i) => ({ token: "AUTO-HIT", kind: "hit", scene: "SC0001", start: 10 + i * 11, end: 10.5 + i * 11 }));
  const frames = Array.from({ length: 90 }, (_, i) => ({ t: i * 2 + 0.5, diff: 0.05, match: 0.8 }));
  return {
    timeline: { durationSeconds: 180, video, narration, captions: narration, music: [{ cue: "M01", start: 0, end: 180 }], sfx },
    frames, narration: narration.map((n) => n.text).join(" "), sound: { score: 8.2 },
    packaging: { title: "Why did 114 people die in 12 seconds at the Hyatt?", thumbnails: { count: 3, distinctPictures: 3, styleOk: true } },
  };
}

export function weakFilm() {
  const video = [];
  let t = 0;
  for (let i = 0; t < 180; i += 1) {
    const len = t < 30 ? 7.5 : 9;
    const card = i % 9 === 8;
    video.push(shot({ id: i, start: t, end: Math.min(180, t + len), shotType: card ? "quote" : "photo-designed", page: (i % 7 === 0 ? ARCH : STOCK) + (i % 6), rel: 0.26, move: i % 7 === 0, text: card ? "It was a very sad day for the whole city" : "" }));
    t += len;
  }
  const narration = [{ scene: "SC0001", start: 3, end: 12, text: "A long time ago in a city there was a hotel." }, { scene: "SC0002", start: 75, end: 80, text: "Then 114 people died." }];
  const frames = Array.from({ length: 90 }, (_, i) => ({ t: i * 2 + 0.5, diff: i % 4 === 0 ? 0.04 : 0.001, match: 0.3 }));
  return {
    timeline: { durationSeconds: 180, video, narration, captions: narration, music: [{ cue: "M01", start: 0, end: 70 }], sfx: [{ token: "AUTO-HIT", kind: "hit", start: 30, end: 30.5 }, { token: "AUTO-HIT", kind: "hit", start: 100, end: 100.5 }] },
    frames, narration: narration.map((n) => n.text).join(" "),
    packaging: { title: "The Hyatt Regency walkway collapse of 1981", thumbnails: { count: 2, distinctPictures: 2, styleOk: false } },
  };
}

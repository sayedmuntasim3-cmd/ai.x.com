/**
 * The outside review's eight laws (docs/missions/proof/p1/ROUND-3.md), as numbers a film is measured
 * against — not notes a person reads.
 *
 * The review of the B2 motion reel (6.8/10) named the failures that keep a film from the top of the niche:
 * one still held too long, the same dark template running back to back, words too small for a phone, a
 * number alone on black, a route map with no names on it, a still passing as "real footage", and an
 * opening that starts on a title card. Each one is checked here against the film's own timeline (the same
 * object `render/critic.mjs` judges), so a planned or finished film is held to it, and the critic blocks
 * on it.
 *
 * The module is pure: it imports nothing, draws nothing, and returns findings plus the numbers behind
 * them. The critic adds the plain-English and Bengali sentences (engine/src/messages.mjs).
 */
import { COLOR } from "./graphics/brand/brand.mjs";

/**
 * The review's thresholds. None of them may be loosened to make a film pass: they are the bar the
 * measured winners set (GAPS.md), not a taste.
 */
export const LAW = Object.freeze({
  /** No still on screen longer than this, even with a zoom (review §1). */
  stillMax: 5,
  /** The same designed template may not run twice in a row (§2). */
  templateRun: 1,
  /**
   * …and no more than this many designed cards may run back to back with no real picture between them
   * (§2: the "dark background + slow move" stretch the B2 log names at 16-43 s is one template to the eye,
   * whatever the card is called).
   */
  cardRun: 2,
  /** …and not more than this many times in any window (§2). */
  templateCount: 3,
  templateWindow: 300,
  /** At most this many words on one card (§3). */
  cardWords: 7,
  /** Every on-screen word is at least this share of the frame's height: 4.5 em = 4.5 % = 48 px at 1080p. */
  cardEm: 4.5,
  /** Contrast of the card's words against its ground (§3). */
  contrast: 4.5,
  /** The subject fills at least this share of the frame (§4). */
  fill: 0.4,
  /** A moving, concrete picture in the first second (§8). */
  movingBy: 1,
  /** The hook line is spoken by this time (§8). */
  hookBy: 13,
  /** The stake is clear by this time (§8). */
  stakeBy: 33,
  /** The voice may not go quiet for longer than this inside a film: a hole with pictures and no words is dead air. */
  storyGap: 60,
});

/** Picture types that are a still frame with a designed move, not footage. */
export const STILL_TYPES = Object.freeze(["photo-2.5D", "photo-designed"]);

/** Picture types that are real moving footage. */
export const FOOTAGE = Object.freeze(["clip", "live-video", "archival-video"]);

/**
 * The smallest primary words each graphics template sets, in em of the frame height (1 em = 1 % of
 * height: `templates.mjs` page() sets `font-size: height/100`). Read from the template CSS, so a template
 * that shrinks its main line below the phone floor is caught by `cardSize` rather than by a reviewer.
 */
export const PRIMARY_EM = Object.freeze({
  chapter: 9,
  kinetic: 6.2,
  counter: 26,
  timeline: 7,
  quote: 4.6,
  document: 7.2,
  diagram: 4.6,
  lowerThird: 5.4,
  placeview: 5.4,
  map: 4.6,
  chart: 4.6,
});

/**
 * §3 counts every on-screen word, not only a card's headline: the dateline and the byline of a document
 * (and the quote's byline) are read at arm's length on a phone like the rest. They were set at 2 to 2.3 em
 * until round 4, which is why the review could reject a card whose main line passed. Read from
 * `templates.mjs`'s own CSS by `cardReadability`, so shrinking one again is a finding, not a taste.
 */
export const SECONDARY_EM = Object.freeze({
  document: Object.freeze({ dateline: 4.5, docno: 4.5 }),
  quote: Object.freeze({ byline: 4.5 }),
  chapter: Object.freeze({ kicker: 4.5 }),
  lowerThird: Object.freeze({ role: 4.5 }),
  counter: Object.freeze({ label: 4.5 }),
  well: Object.freeze({ caption: 4.5 }),
  bop: Object.freeze({ caption: 4.5 }),
  cement: Object.freeze({ caption: 4.5 }),
  bridge: Object.freeze({ caption: 4.5 }),
  pier: Object.freeze({ caption: 4.5 }),
  dam: Object.freeze({ caption: 4.5 }),
  collapse: Object.freeze({ caption: 4.5 }),
  rocket: Object.freeze({ caption: 4.5 }),
  crack: Object.freeze({ caption: 4.5 }),
  scale: Object.freeze({ caption: 4.5 }),
  chart: Object.freeze({ caption: 4.5, source: 4.5 }),
  timeline: Object.freeze({ title: 4.5, label: 4.5 }),
});

/** The words the review says a documented reconstruction must carry on screen (§6). */
export const RECONSTRUCTION_LABEL = /\b(reconstruction|reconstructed|illustration|re-?enactment|archive)\b/i;

/** Claims of real motion that a still may never wear (§6). */
export const REAL_MOTION_CLAIM = /\b(real|actual|live|genuine)\s+(motion|footage|video|film)\b/i;

/** Words that make the stake of the film clear (§8: "Eleven men will not come home"). */
export const STAKE = /\b(die[sd]?|dying|dead|death|killed|kill|bodies|eleven|lives|never (?:come|go|went) home|explosion|blew|fire|disaster|sank|collapse[sd]?)\b/i;

/** @typedef {{ code: string, severity: "block" | "warn", value: Record<string, any> }} LawFinding */

/** Seconds a shot is on screen. @param {any} v */
const secondsOf = (/** @type {any} */ v) => Math.max(0, Number(v.end) - Number(v.start));

/** Whether a shot is a still frame (a photograph with a move), never footage or a drawn card. @param {any} v */
export function isStill(/** @type {any} */ v) {
  if (!v || v.type === "black" || v.type === "card") return false;
  if (FOOTAGE.includes(String(v.type))) return false;
  // A graphic laid over a photograph (a chapter title, a counter) is still a held picture underneath.
  return Boolean(v.still) || STILL_TYPES.includes(String(v.type));
}

/** The graphics template a designed shot draws. @param {any} v */
export function templateOf(/** @type {any} */ v) {
  if (!v) return "";
  if (v.moment?.template) return String(v.moment.template);
  if (Array.isArray(v.graphic) && v.graphic[0]) return String(v.graphic[0]);
  // A fly-in to a pin and a track drawn between two places are different templates (motion-reel.test).
  if (v.map) return v.map.to ? "route" : "map";
  if (v.chart) return "chart";
  if (v.counter) return "counter";
  if (v.kinetic) return "kinetic";
  if (v.chapterTitle) return "chapter";
  if (v.moment?.kind) return String(v.moment.kind);
  return "";
}

/** The words a designed card puts on screen. @param {any} v */
export function cardText(/** @type {any} */ v) {
  const d = v?.moment?.data ?? {};
  return String(d.text ?? d.title ?? d.quote ?? v?.text ?? v?.title ?? "").trim();
}

/** Words in a card's line. @param {string} text */
export const wordCount = (/** @type {string} */ text) => text.split(/\s+/).filter(Boolean).length;

/**
 * Contrast ratio (WCAG) between two hex colours, 1 to 21.
 * @param {string} a @param {string} b
 */
export function contrastRatio(/** @type {string} */ a, /** @type {string} */ b) {
  const lum = (/** @type {string} */ hex) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim());
    if (!m) return NaN;
    const n = parseInt(m[1], 16);
    const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  };
  const la = lum(a);
  const lb = lum(b);
  if (!Number.isFinite(la) || !Number.isFinite(lb)) return NaN;
  return Math.round(((Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)) * 100) / 100;
}

/** The ink and ground a template's main line is set in (brand.mjs COLOR). @param {string} template */
export function cardPalette(/** @type {string} */ template) {
  if (template === "document") return { ink: COLOR.paperInk, ground: COLOR.paper };
  if (template === "quote") return { ink: COLOR.ink, ground: COLOR.night };
  return { ink: COLOR.ink, ground: COLOR.night };
}

/**
 * §1: no still on screen longer than 5 s.
 * @param {any[]} video
 */
export function stillHolds(/** @type {any[]} */ video) {
  return video
    .filter((v) => isStill(v) && secondsOf(v) > LAW.stillMax)
    .map((v) => ({ id: String(v.id ?? v.scene ?? ""), at: Number(v.start), seconds: Math.round(secondsOf(v) * 10) / 10 }));
}

/**
 * Words or a graphic laid over a real picture (a photograph or footage the shot carries by url): a picture with a caption on it,
 * not a dark card. The renderer's stills are `type: "clip"` with `still: true` and a url, so isStill (which keeps footage and stills apart
 * for §1 and §6) does not see them; the card-run rules do (W3 round 2, run 50332059096).
 * @param {any} v
 */
export function overPicture(/** @type {any} */ v) {
  return Boolean(v && v.type !== "card" && v.type !== "black" && v.url);
}

/**
 * §2: the same designed template never twice in a row, and at most three times in any five minutes.
 * @param {any[]} video
 */
export function templateVariety(/** @type {any[]} */ video) {
  // The shots of one explanation (render/explain-sequences.mjs) are camera angles on one running drawing: one card while it runs on.
  const shots = [...video].filter((v) => v && v.type !== "black").sort((a, b) => Number(a.start ?? 0) - Number(b.start ?? 0))
    .filter((v, i, all) => !(v.sequence && all[i - 1]?.sequence === v.sequence));
  // Distributed renders split the same explanation into clips. Count an
  // uninterrupted clock once, but a replay or a return after footage again.
  const designed = shots.filter((v,i) => {
    if (!templateOf(v)) return false;
    const prev=shots[i-1]?.moment, m=v.moment;
    if (!m || !(m.template==="supportPath" || m.data?.study && m.template===m.data.family+"Study") || prev?.template!==m.template || m.failed || prev.failed) return true;
    const {offset:a,...left}=prev.data??{}, {offset:b,...right}=m.data??{};
    return !(b>a && Math.abs(prev.at+prev.seconds-m.at)<.002 &&
      Math.abs(prev.at-a-(m.at-b))<.002 && JSON.stringify(left)===JSON.stringify(right));
  }).map((v) => ({ t: templateOf(v), at: Number(v.start ?? 0), id: String(v.id ?? v.scene ?? "") }));
  // A run is two designed cards on screen one after the other: a picture between them breaks it.
  /** @type {{ template: string, count: number, at: number }[]} */
  const runs = [];
  let previousDesigned = false;
  for (const v of shots) {
    // W3 round 2: a title or kinetic line laid over a photograph is a picture with words on it (the same reading as the dark-run
    // rule below): it ends a run. Run 50332059096 counted 26 "kinetic" runs that were all photographs with a caption.
    const t = overPicture(v) ? "" : templateOf(v);
    const last = runs.at(-1);
    if (t && previousDesigned && last?.template === t) last.count += 1;
    else if (t) runs.push({ template: t, count: 1, at: Number(v.start ?? 0) });
    previousDesigned = Boolean(t);
  }
  const back = runs.filter((r) => r.count > LAW.templateRun);
  /** @type {{ template: string, count: number, at: number }[]} */
  const crowded = [];
  for (const d of designed) {
    const count = designed.filter((x) => x.t === d.t && x.at >= d.at && x.at < d.at + LAW.templateWindow).length;
    if (count > LAW.templateCount && !crowded.some((c) => c.template === d.t && Math.abs(c.at - d.at) < LAW.templateWindow)) {
      crowded.push({ template: d.t, count, at: d.at });
    }
  }
  /** @type {{ template: string, count: number, at: number }[]} */
  const darkRun = [];
  let run = 0;
  let runAt = 0;
  for (const v of shots) {
    // A card over a photograph is a picture with a title on it, not part of a stretch of dark cards.
    if (!templateOf(v) || isStill(v) || overPicture(v)) { run = 0; continue; }
    if (run === 0) runAt = Number(v.start ?? 0);
    run += 1;
    if (run > LAW.cardRun) { darkRun.push({ template: templateOf(v), count: run, at: runAt }); run = 0; }
  }
  return { back, crowded, darkRun, designed: designed.length };
}

/**
 * §3: at most seven words on a card, and the card's main line at least 4.5 % of the frame's height.
 * @param {any[]} video
 */
export function cardReadability(/** @type {any[]} */ video) {
  /** @type {{ id: string, at: number, words: number }[]} */
  const long = [];
  /** @type {{ id: string, at: number, template: string, em: number }[]} */
  const small = [];
  /** @type {{ id: string, at: number, ink: string, ground: string, ratio: number }[]} */
  const lowContrast = [];
  for (const v of video) {
    const template = templateOf(v);
    if (!template) continue;
    const text = cardText(v);
    if (text && wordCount(text) > LAW.cardWords) long.push({ id: String(v.id ?? v.scene ?? ""), at: Number(v.start), words: wordCount(text) });
    const em = Number(PRIMARY_EM[/** @type {keyof typeof PRIMARY_EM} */ (template)] ?? NaN);
    if (Number.isFinite(em) && em < LAW.cardEm) small.push({ id: String(v.id ?? v.scene ?? ""), at: Number(v.start), template, em });
    // The secondary lines are words too (§3): a card passes only if every line it sets does.
    const secondary = /** @type {Record<string, number> | undefined} */ (SECONDARY_EM[/** @type {keyof typeof SECONDARY_EM} */ (template)]);
    for (const [part, small2] of Object.entries(secondary ?? {})) {
      if (Number(small2) < LAW.cardEm) small.push({ id: String(v.id ?? v.scene ?? ""), at: Number(v.start), template: `${template}.${part}`, em: Number(small2) });
    }
    const pal = cardPalette(template);
    const ratio = contrastRatio(pal.ink, pal.ground);
    if (Number.isFinite(ratio) && ratio < LAW.contrast) lowContrast.push({ id: String(v.id ?? v.scene ?? ""), at: Number(v.start), ...pal, ratio });
  }
  return { long, small, lowContrast };
}

/**
 * §4: a picture that fills less than 40 % of the frame is a picture sitting inside black. Measured shares
 * come from `render/picture-taste.mjs` (MIN_FILLED is 85 %, so this is a floor the house gate already
 * exceeds; it is checked here so a film is never judged on a promise).
 * @param {any[]} video @param {{ id: string, filled: number }[]} fills
 */
export function subjectFill(/** @type {any[]} */ video, /** @type {{ id: string, filled: number }[]} */ fills) {
  const by = new Map(fills.map((f) => [String(f.id), Number(f.filled)]));
  return video
    .filter((v) => isStill(v) && by.has(String(v.id ?? v.scene ?? "")) && Number(by.get(String(v.id ?? v.scene ?? ""))) < LAW.fill)
    .map((v) => ({ id: String(v.id ?? v.scene ?? ""), at: Number(v.start), filled: by.get(String(v.id ?? v.scene ?? "")) }));
}

/**
 * §5: a route map shows both ends and names each one. A map with a destination is a route: the start and
 * the end need a plain label each.
 * @param {any[]} video
 */
export function mapLabels(/** @type {any[]} */ video) {
  return video
    .filter((v) => v?.map && v.map.to)
          .filter((v) => !String(v.map.from?.label ?? v.map.label ?? "").trim() || !String(v.map.to.label ?? "").trim())
    .map((v) => ({ id: String(v.id ?? v.scene ?? ""), at: Number(v.start) }));
}

/**
 * §6: a reconstruction is labelled, and a still never wears a claim of real footage.
 * @param {any[]} video
 */
export function honesty(/** @type {any[]} */ video) {
  /** @type {{ id: string, at: number, why: "unlabelled" | "claim" }[]} */
  const out = [];
  for (const v of video) {
    const template = templateOf(v);
    const text = cardText(v);
    const label = String(v.moment?.data?.label ?? v.label ?? "");
    if (template === "document" && v.moment?.data?.reconstructed && !RECONSTRUCTION_LABEL.test(`${text} ${label}`)) {
      out.push({ id: String(v.id ?? v.scene ?? ""), at: Number(v.start), why: "unlabelled" });
    }
    if (isStill(v) && REAL_MOTION_CLAIM.test(`${text} ${String(v.title ?? "")} ${String(v.caption ?? "")}`)) {
      out.push({ id: String(v.id ?? v.scene ?? ""), at: Number(v.start), why: "claim" });
    }
  }
  return out;
}

/**
 * §8: a moving picture in the first second, the hook line by 13 s, the stake by 33 s, no title card
 * before the hook.
 * @param {any[]} video @param {any[]} narration
 */
export function opening(/** @type {any[]} */ video, /** @type {any[]} */ narration) {
  const shots = [...video].filter((v) => v && v.type !== "black").sort((a, b) => Number(a.start) - Number(b.start));
  const firstShot = shots[0];
  const moving = Boolean(firstShot) && (FOOTAGE.includes(String(firstShot.type)) || (isStill(firstShot) && Boolean(firstShot.move)) || (firstShot.type === "card" && firstShot.motion === "push"));
  const firstPictureAt = moving ? Number(firstShot.start) : (shots.find((v) => FOOTAGE.includes(String(v.type)) || isStill(v))?.start ?? Infinity);
  const spoken = [...narration].filter((n) => String(n.text ?? "").replace(/\[[^\]]*\]/g, "").trim()).sort((a, b) => Number(a.start) - Number(b.start));
  const hook = spoken[0];
  const hookAt = hook ? Number(hook.start) : NaN;
  const stake = spoken.find((n) => STAKE.test(String(n.text ?? "")));
  const stakeAt = stake ? Number(stake.start) : NaN;
  const titled = shots.find((v) => templateOf(v) === "title" || templateOf(v) === "chapter");
  const titleAt = titled ? Number(titled.start) : NaN;
  return { moving, firstPictureAt, hookAt, stakeAt, titleAt };
}

/**
 * §9 (folded from the unmerged open-loops module): a question the film asks must be answered before it
 * ends. A loop counts as paid only by a later line that explains ("because", "the answer was", "turned
 * out to be") — not by another question. Advisory: a heuristic over prose can be wrong, so it warns.
 * @param {any[]} narration
 * @returns {{ asked: { at: number, text: string }[], unpaid: { at: number, text: string }[] }}
 */
export function openLoops(/** @type {any[]} */ narration) {
  const said = narration
    .map((n) => ({ at: Number(n?.start ?? 0), text: String(n?.text ?? "").replace(/\s+/g, " ").trim() }))
    .filter((n) => n.text)
    .sort((a, b) => a.at - b.at);
  /** @type {{ at: number, text: string }[]} */
  const asked = [];
  /** @type {number[]} */
  const paidAt = [];
  for (const n of said) {
    for (const s of n.text.split(/(?<=[.!?])\s+/).filter(Boolean)) {
      const question = /\?|\b(why|how|what|when|who|which|where)\s+(?:did|does|do|was|were|is|are|had|has|have|could|would|will|can)\b/i.test(s);
      if (question) asked.push({ at: n.at, text: s.slice(0, 110) });
      else if (/\b(because|the reason (?:was|is)|the answer (?:was|is)|turned out to be|it turned out)\b/i.test(s)) paidAt.push(n.at);
    }
  }
  // A closing question put to the viewer ("What do you think?", "Would you have crossed it?") is a call to
  // comment, not a mystery the film owes an answer to: it is not counted as unpaid in the last 30 s.
  const lastAt = said.length ? said[said.length - 1].at : 0;
  const toViewer = (/** @type {{ at: number, text: string }} */ q) => q.at >= lastAt - 30 && /\b(you|your|comments?)\b/i.test(q.text);
  const unpaid = asked.filter((q) => !paidAt.some((p) => p > q.at + 1) && !toViewer(q));
  return { asked, unpaid };
}

/**
 * §9 (folded from the unmerged story-arch module): the voice never stops for long. A stretch of film with
 * pictures and no narration is dead air; measured on the narration blocks the film actually carries.
 * @param {any[]} video @param {any[]} narration
 * @returns {{ from: number, to: number, seconds: number }[]}
 */
export function narrationGaps(/** @type {any[]} */ video, /** @type {any[]} */ narration) {
  const end = Math.max(0, ...video.map((v) => Number(v?.end) || 0), ...narration.map((n) => Number(n?.end) || 0));
  const blocks = narration
    .filter((n) => String(n?.text ?? "").trim() !== "")
    .map((n) => ({ at: Number(n.start) || 0, end: Math.max(Number(n.end) || 0, Number(n.start) || 0) }))
    .sort((a, b) => a.at - b.at);
  /** @type {{ from: number, to: number, seconds: number }[]} */
  const gaps = [];
  let cursor = 0;
  for (const b of blocks) {
    if (b.at - cursor > LAW.storyGap) gaps.push({ from: cursor, to: b.at, seconds: Math.round((b.at - cursor) * 10) / 10 });
    cursor = Math.max(cursor, b.end);
  }
  if (end - cursor > LAW.storyGap) gaps.push({ from: cursor, to: end, seconds: Math.round((end - cursor) * 10) / 10 });
  return gaps;
}

/**
 * Every law, measured on one film's timeline. Findings are ordered as the review numbers them.
 * @param {any} timeline
 * @param {{ fills?: { id: string, filled: number }[] }} [o]
 * @returns {{ findings: LawFinding[], measures: Record<string, any> }}
 */
export function filmLaws(timeline, o = {}) {
  const video = Array.isArray(timeline?.video) ? timeline.video.filter(Boolean) : [];
  const narration = Array.isArray(timeline?.narration) ? timeline.narration : [];
  /** @type {LawFinding[]} */
  const findings = [];
  const holds = stillHolds(video);
  if (holds.length) {
    findings.push({ code: "stillHold", severity: "block", value: { count: holds.length, worst: Math.max(...holds.map((h) => h.seconds)), shots: holds.slice(0, 4).map((h) => `${h.id} ${h.seconds} s`).join(", ") } });
  }
  const variety = templateVariety(video);
  if (variety.back.length) {
    findings.push({ code: "templateRepeat", severity: "block", value: { count: variety.back.length, template: variety.back[0].template, at: variety.back[0].at } });
  }
  if (variety.darkRun.length) {
    findings.push({ code: "cardRun", severity: "block", value: { count: variety.darkRun.length, at: variety.darkRun[0].at, max: LAW.cardRun, template: variety.darkRun[0].template } });
  }
  if (variety.crowded.length) {
    findings.push({ code: "templateCount", severity: "warn", value: { count: variety.crowded.length, template: variety.crowded[0].template, max: LAW.templateCount, window: LAW.templateWindow } });
  }
  const cards = cardReadability(video);
  if (cards.long.length) {
    findings.push({ code: "cardWords", severity: "block", value: { count: cards.long.length, max: LAW.cardWords, id: cards.long[0].id, words: cards.long[0].words } });
  }
  if (cards.small.length) {
    findings.push({ code: "cardEm", severity: "block", value: { count: cards.small.length, min: LAW.cardEm, template: cards.small[0].template, em: cards.small[0].em } });
  }
  if (cards.lowContrast.length) {
    findings.push({ code: "cardContrast", severity: "block", value: { count: cards.lowContrast.length, min: LAW.contrast, ratio: cards.lowContrast[0].ratio } });
  }
  const fills = o.fills ?? [];
  const shallow = subjectFill(video, fills);
  if (shallow.length) {
    findings.push({ code: "fill", severity: "block", value: { count: shallow.length, min: LAW.fill, worst: Math.min(...shallow.map((s) => Number(s.filled))), id: shallow[0].id } });
  }
  const maps = mapLabels(video);
  if (maps.length) {
    findings.push({ code: "mapLabels", severity: "block", value: { count: maps.length, id: maps[0].id } });
  }
  const dishonest = honesty(video);
  if (dishonest.length) {
    findings.push({ code: "honesty", severity: "block", value: { count: dishonest.length, id: dishonest[0].id, why: dishonest[0].why } });
  }
  const open = opening(video, narration);
  if (video.length && !open.moving) {
    findings.push({ code: "firstPicture", severity: "block", value: { at: Number.isFinite(open.firstPictureAt) ? Math.round(open.firstPictureAt * 10) / 10 : null, max: LAW.movingBy } });
  }
  if (Number.isFinite(open.hookAt) && open.hookAt > LAW.hookBy) {
    findings.push({ code: "hookLate", severity: "block", value: { at: Math.round(open.hookAt * 10) / 10, max: LAW.hookBy } });
  }
  if (Number.isFinite(open.stakeAt) && open.stakeAt > LAW.stakeBy) {
    findings.push({ code: "stakeLate", severity: "block", value: { at: Math.round(open.stakeAt * 10) / 10, max: LAW.stakeBy } });
  }
  if (Number.isFinite(open.titleAt) && Number.isFinite(open.hookAt) && open.titleAt < open.hookAt) {
    findings.push({ code: "titleEarly", severity: "block", value: { at: Math.round(open.titleAt * 10) / 10, hook: Math.round(open.hookAt * 10) / 10 } });
  }
  // §9: the story checks. They warn, never block: every one of them reads prose with a pattern, and a film
  // must not be stopped by a mis-read sentence. They are still measured on every film, and reported.
  const loops = openLoops(narration);
  if (loops.unpaid.length) {
    findings.push({ code: "unpaidLoop", severity: "warn", value: { count: loops.unpaid.length, at: Math.round(loops.unpaid[0].at * 10) / 10, question: loops.unpaid[0].text } });
  }
  // A hole can only be measured on a film that carries a real narration track: a timeline with two spoken
  // lines (the critic's own fixtures) is not a film with dead air, so its holes are unmeasured, not passed.
  const narrationMeasured = narration.filter((n) => String(n?.text ?? "").trim() !== "").length >= 12;
  const gaps = narrationMeasured ? narrationGaps(video, narration) : [];
  if (gaps.length) {
    findings.push({ code: "narrationGap", severity: "warn", value: { count: gaps.length, seconds: Math.round(gaps[0].seconds * 10) / 10, from: Math.round(gaps[0].from * 10) / 10, max: LAW.storyGap } });
  }
  return {
    findings,
    measures: {
      stills: video.filter(isStill).length,
      holds: holds.length,
      templates: variety,
      cards: cards.long.length + cards.small.length,
      fillsMeasured: fills.length,
      opening: open,
      story: { asked: loops.asked.length, unpaid: loops.unpaid.length, gaps: narrationMeasured ? gaps.length : null, narrationMeasured },
    },
  };
}

/**
 * A report's scene list, read as shots, so a finished reel or film is judged by the same laws. The motion
 * proof reel (docs/missions/proof/motion/reel.json) is written this way.
 * @param {{ id: string, kind: string, start: number, end: number, template?: string, move?: string, from?: any, to?: any, proves?: string }[]} scenes
 */
export function fromReportScenes(/** @type {any[]} */ scenes) {
  const CARD_KINDS = new Set(["moment", "map", "route", "timeline", "quote", "document", "chapter", "counter", "kinetic"]);
  return (scenes ?? []).map((s) => {
    if (isStillKind(s.kind)) return { id: s.id, type: "photo-2.5D", still: true, move: s.move ?? "push", start: Number(s.start), end: Number(s.end) };
    // A fly-in to one place is a map, not a route: only a route carries a destination that needs a name.
    if (s.kind === "map") return { id: s.id, type: "card", map: { from: s.from, label: s.label ?? s.place ?? "" }, start: Number(s.start), end: Number(s.end) };
    if (s.kind === "route") return { id: s.id, type: "card", map: { from: s.from, to: s.to ?? {}, label: s.label ?? "" }, start: Number(s.start), end: Number(s.end) };
    if (CARD_KINDS.has(s.kind)) {
      const moment = { template: s.template ?? s.kind, data: s.data ?? {} };
      // A scene with a camera move is a card laid over a picture (a chapter title over the rocket); a scene
      // without one is a full-frame designed card (a map, a timeline, a document).
      if (s.move) return { id: s.id, type: "photo-2.5D", still: true, move: s.move, moment, start: Number(s.start), end: Number(s.end) };
      return { id: s.id, type: "card", moment, start: Number(s.start), end: Number(s.end) };
    }
    return { id: s.id, type: "photo-2.5D", still: true, move: s.move ?? "push", start: Number(s.start), end: Number(s.end) };
  });
}

/** @param {string} kind */
function isStillKind(/** @type {string} */ kind) {
  return kind === "still" || kind === "clip" || kind === "footage";
}

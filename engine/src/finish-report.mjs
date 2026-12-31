/**
 * The finish's score card (BIG-11 Part 5): what the film's last pass actually did, measured on its own timeline,
 * in the numbers the task asks for — exposure jumps between cuts, still shots without motion, impact sounds without
 * a shake, cards without animation, transitions against the film's target, and the Shorts' caption coverage.
 *
 * The measures are pure (no disk, no brain) and read the timeline the renderer will render, so the card can be
 * written before a frame is encoded and checked again after. A measure that cannot be taken stays out of the card
 * with its reason, never as a made-up pass (the owner's rule: never claim something works without running it).
 *
 * Readers: `render/render-film.mjs --run` (writes `<film>.finish.md` and `.finish.json`), the critic and the
 * release gate (`render/film-agents.mjs` roles), and `docs/missions/round3/FINISH-LOG.md`.
 */
import { drawingTime } from "./film-recipe.mjs";
import { motionBreath, impactSync } from "./motion.mjs";
import { transitionReport } from "./transitions.mjs";
import { eraOfYear, yearOfShot, yearOfText } from "./era.mjs";
import { filmYear } from "./film-year.mjs";

/** The finish numbers. They are floors and ceilings, never moved by a caller to let a film through. */
export const FINISH_STANDARD = Object.freeze({
  /** Share of picture shots that must carry an era grade (an old picture) or the house grade (a modern one). */
  gradedShare: 1,
  /** Share of stills over a second that must move. */
  stillsMoving: 1,
  /** A caption must cover this share of a Short's spoken seconds. */
  captionShare: 0.9,
  /** Every impact sound within this window of a shake. */
  impactWindow: 0.1,
  /** Cards drawn as our own animated graphic, as a share of all cards that carry words. */
  cardsAnimated: 0.9,
});

const pct = (/** @type {number} */ n) => `${Math.round(n * 1000) / 10} %`;
const r2 = (/** @type {number} */ n) => Math.round(n * 100) / 100;

/** @param {any} v */
const hasGraphic = (v) => Boolean(v && (v.graphic || v.chart || v.map || v.counter || v.kinetic || v.moments || v.moment || v.chapterTitle || v.split?.length));

/**
 * The whole finish card of one film.
 * @param {{
 *   video: any[], durationSeconds?: number, look?: string | null,
 *   sfx?: { token: string, start: number }[],
 *   finish?: { exposure?: { fixes?: { id: string, brightness: number }[], jumps?: { before: string, after: string, jump: number }[], measured?: number } | null } | null,
 *   shorts?: { shorts?: { id: string, captions?: { share: number }, loop?: { ok: boolean }, reframe?: string, seconds?: number, failed?: string }[] } | null,
 *   level?: "reduced" | "calm" | "balanced" | "dynamic",
 *   captions?: { text?: string, words?: { text?: string }[] }[],
 * }} timeline
 */
export function finishReport(timeline) {
  const video = timeline?.video ?? [];
  const seconds = Number(timeline?.durationSeconds) > 0 ? Number(timeline?.durationSeconds) : Number(video[video.length - 1]?.end ?? 0);
  // A clip the graphic itself draws (a mechanism, a chart, a map) is a drawing, not a picture: the grade loop below counts it
  // as graphics, so it is no picture here either. Counting it in one place and not the other blocked Deepwater 797 and 798
  // on "21 of 388 pictures carry no grade" when every one of those 21 was a drawing (29 Dec).
  const pictures = video.filter((v) => v && v.type === "clip" && !(v.graphic || v.chart || v.map));
  const cards = video.filter((v) => v && v.type === "card" && String(v.text ?? "").trim());
  /** @type {{ code: string, severity: "warn" | "block", reason: string, fix?: string }[]} */
  const findings = [];
  /** @param {string} code @param {"warn" | "block"} severity @param {string} reason @param {string} [fix] */
  const flag = (code, severity, reason, fix) => findings.push({ code, severity, reason, ...(fix ? { fix } : {}) });

  // 1. The grade: every picture has one, and the old ones have their era's (BIG-11 Part 1).
  const eras = { sepia: 0, faded: 0, video: 0, clean: 0, house: 0, graphics: 0 };
  /** @type {{ id: string, year: number, era: string }[]} */
  const dated = [];
  let graded = 0;
  for (const v of video) {
    if (!v) continue;
    // A picture with kinetic words laid over it is still a picture and still graded; only a clip the graphic itself draws counts as graphics (W8).
    if (v.type === "card" || (v.type !== "clip" && hasGraphic(v)) || (v.type === "clip" && (v.graphic || v.chart || v.map))) { eras.graphics += 1; continue; }
    const year = yearOfShot(v);
    const era = year === null ? null : eraOfYear(year);
    if (era && era !== "clean" && year !== null) { eras[/** @type {keyof typeof eras} */ (era)] += 1; dated.push({ id: String(v.id ?? ""), year, era }); }
    else { eras.house += 1; if (year !== null) eras.clean += 1; }
    graded += 1;
  }
  const grade = { pictures: pictures.length, graded, eras, dated: dated.slice(0, 40), share: pictures.length ? graded / pictures.length : 1 };
  if (pictures.length && grade.share < FINISH_STANDARD.gradedShare) flag("finish.ungraded", "block", `${pictures.length - graded} of ${pictures.length} pictures carry no grade`, "every picture is graded: its era's look or the film's house grade.");
  // A film of a recent event has no old picture to grade: its pictures' own titles say 2010 (Deepwater 51534959760). Titles only answer
  // this question; an old year that stands in a title and was not graded is still flagged.
  // The voice says when the film is: Deepwater (2010) was told "no picture carries a date" on every film (797, 28 Dec), as its pictures'
  // titles name no year, though every picture is of its own modern time. A film the voice puts in an older age keeps the warning.
  const said = (timeline?.captions ?? []).map((/** @type {any} */ c) => String(c?.text ?? (c?.words ?? []).map((/** @type {any} */ w) => w?.text ?? "").join(" "))).join(" ");
  const voiceYear = said ? filmYear(said) : null;
  const recent = !dated.length && ((() => {
    const years = pictures.map((v) => yearOfShot(v) ?? yearOfText(v.sourceTitle)).filter((y) => y !== null);
    return years.length > 0 && years.every((y) => eraOfYear(Number(y)) === "clean");
  })() || (voiceYear !== null && eraOfYear(voiceYear) === "clean"));
  if (!dated.length && !recent) flag("finish.no-era-picture", "warn", "no picture carries a date, so no era grade could be applied: the film is graded modern throughout", "keep the archive records' own year on the shot, so a 1929 still is not graded like drone footage.");

  // 2. Exposure jumps: what the renderer measured, or the shots' own readings when it has not run yet.
  const exposure = timeline?.finish?.exposure ?? null;
  const jumps = exposure?.jumps ?? [];
  if (jumps.length) flag("finish.exposure-jump", "warn", `${jumps.length} cut(s) still jump in brightness after the match: ${jumps.slice(0, 3).map((j) => `${j.before}->${j.after} ${j.jump} levels`).join(", ")}`, "pull the two pictures toward the film's mid-grey before the cut.");

  // 3. Motion: a still must move, and a calm modern shot must breathe (BIG-11 Part 2).
  const breath = motionBreath(video, { level: timeline?.level ?? "balanced" });
  if (breath.frozen.length) flag("finish.still-frozen", "block", `${breath.frozen.length} still(s) over a second do not move: ${breath.frozen.slice(0, 4).map((f) => `${f.shot} ${f.seconds} s`).join(", ")}`, "every still gets a Ken Burns move toward its subject.");
  if (breath.noBreath.length) flag("finish.no-breath", "warn", `${breath.noBreath.length} modern clip(s) sit on a locked-off frame`, "a calm modern shot gets a gentle handheld drift.");

  // 4. Impacts: every impact sound carries a shake on the hit (BIG-11 Part 2).
  const impacts = impactSync(timeline?.sfx ?? [], video, { window: FINISH_STANDARD.impactWindow });
  if (impacts.missing.length) flag("finish.impact-no-shake", "warn", `${impacts.missing.length} impact sound(s) land with no camera shake within ${FINISH_STANDARD.impactWindow} s: ${impacts.missing.slice(0, 3).map((m) => `${m.token} at ${r2(m.at)} s`).join(", ")}`, "put the shake on the hit, not near it.");

  // 5. Cards: designed and animated, never static text on black (BIG-11 Part 3).
  // `designedDrawn`: the renderer drew a designed, animated template for a card whose fields name none (a title, a kinetic line).
  const animated = cards.filter((v) => hasGraphic(v) || v.kit || v.designedDrawn).length;
  const staticCards = cards.filter((v) => !hasGraphic(v) && !v.kit && !v.designedDrawn).map((v) => String(v.id ?? ""));
  const cardShare = cards.length ? animated / cards.length : 1;
  if (cards.length && cardShare < FINISH_STANDARD.cardsAnimated) flag("finish.card-static", "warn", `${staticCards.length} of ${cards.length} cards are plain text with no designed animation: ${staticCards.slice(0, 4).join(", ")}`, "a card is a designed graphic (kinetic type, a counter, a quote or a date stamp), never text on black.");

  // 6. Transitions: the count against the target (too many is as bad as too few).
  const transitions = transitionReport(video, seconds);
  if (transitions.tooMany) flag("finish.transitions-many", "warn", `${transitions.named} named transitions in ${Math.round(seconds)} s (${transitions.perMinute} a minute, target at most ${transitions.target.max})`, "keep a hard cut as the default; a move only where the film has something to say with it.");
  if (transitions.tooFew) flag("finish.transitions-few", "warn", `${transitions.named} named transitions in ${Math.round(seconds)} s (${transitions.perMinute} a minute, target at least ${transitions.target.min})`, "a chapter end, a time jump and a journey between places each earn a move.");

  // 7. The Shorts: phone-first captions and a loop (BIG-11 Part 4).
  const shorts = timeline?.shorts?.shorts ?? [];
  const good = shorts.filter((s) => !s.failed);
  /** @type {{ id: string, share: number | null, loop: boolean | null, reframe: string | null, seconds: number | null }[]} */
  const shortCards = good.map((s) => ({ id: String(s.id), share: s.captions ? s.captions.share : null, loop: s.loop ? s.loop.ok : null, reframe: s.reframe ?? null, seconds: s.seconds ?? null }));
  const uncovered = shortCards.filter((s) => s.share !== null && s.share < FINISH_STANDARD.captionShare);
  if (uncovered.length) flag("finish.captions-thin", "warn", `${uncovered.length} Short(s) have captions over less than ${pct(FINISH_STANDARD.captionShare)} of their words: ${uncovered.map((s) => `${s.id} ${pct(s.share ?? 0)}`).join(", ")}`, "burn a caption under every spoken word.");
  const centred = shortCards.filter((s) => s.reframe === "crop");
  if (centred.length) flag("finish.shorts-centre-crop", "warn", `${centred.length} Short(s) are centre-cropped: no subject box was measured`, "crop the Short where the subject is.");

  const blocking = findings.filter((f) => f.severity === "block").length;
  return {
    seconds: r2(seconds),
    look: timeline?.look ?? null,
    grade,
    exposure: { measured: exposure?.measured ?? 0, jumps, fixes: exposure?.fixes ?? [] },
    motion: breath,
    impacts,
    drawings: drawingTime(video, seconds),
    cards: { cards: cards.length, animated, share: r2(cardShare), static: staticCards.slice(0, 20) },
    transitions,
    shorts: shortCards,
    findings,
    ok: blocking === 0,
  };
}

/**
 * The card as markdown, for the owner and the run's own folder: the numbers first, then every finding with its fix.
 * @param {ReturnType<typeof finishReport>} card @param {{ film?: string }} [o]
 */
export function finishMarkdown(card, o = {}) {
  const lines = [
    `# The finish: ${o.film ?? "this film"}`,
    "",
    `Measured on the timeline before render (and again on the master by the critic). ${card.ok ? "Nothing blocks release." : `${card.findings.filter((f) => f.severity === "block").length} finding(s) block release.`}`,
    "",
    "| Measure | Number | Standard |",
    "|---|---|---|",
    `| Pictures with a grade | ${card.grade.graded} of ${card.grade.pictures} (${pct(card.grade.share)}) | every one |`,
    `| Era-graded pictures (sepia / faded / video) | ${card.grade.eras.sepia} / ${card.grade.eras.faded} / ${card.grade.eras.video} | the picture's own date decides |`,
    // A card with no picture reading has not measured the cuts: it says so, never "0" (W8: a film rendered in parts read nothing).
    `| Exposure jumps left | ${card.exposure.measured ? `${card.exposure.jumps.length} (${card.exposure.measured} pictures read)` : card.grade.pictures ? "not measured: no picture reading reached the card" : "0"} | 0 |`,
    `| Stills over 1 s that do not move | ${card.motion.frozen.length} | 0 |`,
    `| Modern clips without a handheld breath | ${card.motion.noBreath.length} | 0 |`,
    `| Impact sounds without a shake (${FINISH_STANDARD.impactWindow} s) | ${card.impacts.missing.length} of ${card.impacts.hits} | 0 |`,
    ...(card.drawings ? [`| Maps, diagrams and animation | ${r2(card.drawings.seconds)} s (${pct(card.drawings.share)}) | visible timeline time |`] : []),
    `| Cards with a designed animation | ${card.cards.animated} of ${card.cards.cards} (${pct(card.cards.share)}) | ${pct(FINISH_STANDARD.cardsAnimated)} or more |`,
    `| Named transitions | ${card.transitions.named} (${card.transitions.perMinute} a minute) | ${card.transitions.target.min}–${card.transitions.target.max} a minute |`,
    `| Shorts with captions under ${pct(FINISH_STANDARD.captionShare)} of the words | ${card.shorts.filter((s) => (s.share ?? 1) < FINISH_STANDARD.captionShare).length} | 0 |`,
    "",
  ];
  if (card.findings.length) {
    lines.push("## Findings", "");
    for (const f of card.findings) lines.push(`- **${f.code}** (${f.severity}): ${f.reason}${f.fix ? ` — ${f.fix}` : ""}`);
    lines.push("");
  }
  return lines.join("\n");
}

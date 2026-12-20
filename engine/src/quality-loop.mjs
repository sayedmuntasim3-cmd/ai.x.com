/**
 * The self-improving quality loop (16 Dec 2026). Reads the 13-dimension scorecard a finished film already has
 * (engine/src/film-score.mjs, never rebuilt here), puts each weak dimension next to what the niche's top films do
 * (engine/src/viral-patterns.mjs), sends it to the agent that owns its fix, re-scores what was fixed, and keeps
 * "what fixed what" in the Craft Ledger (engine/src/craft-memory.mjs, the platform's লেজার) so the next film starts
 * better: a dimension that stayed weak in the last films tightens the matching craft target before that film is planned.
 *
 * Three kinds of fix, by where they can happen:
 *   now     in the finish job, no re-render (the title: chosen among the film's own titles by the house rules and the
 *           winners' formulas, then the frame judge's own title score again);
 *   render  the render job's own rounds (render/autofix.mjs re-picks failed shots, at most 2 rounds; the thumbnails);
 *   next    the next film's plan (the craft targets the planner and critic read, pressed by `pressDoctrine`).
 * Facts and safety are never fixed by a machine: they go to a person. Stops at the bar, after LOOP.maxRounds, or when a
 * round gains less than LOOP.minGain. No model, no network: every number comes from files the film already wrote.
 */
import { METRICS } from "./craft-memory.mjs";
import { SCORECARD, SCORECARD_DIMENSIONS } from "./film-score.mjs";
import { bestTitle, viralPatterns } from "./viral-patterns.mjs";
import { scoreTitle } from "./packaging.mjs";

export const LOOP = Object.freeze({ maxRounds: 3, minGain: 0.2, recentFilms: 3, press: 0.15 });

/**
 * Who fixes each dimension, where, and which craft target (craft-memory METRICS) a repeated weakness tightens.
 * @type {Readonly<Record<string, { stage: "now" | "render" | "next" | "person", agent: string, action: string, metrics: string[] }>>}
 */
export const FIXERS = Object.freeze({
  thumbnail: { stage: "render", agent: "render/thumb-guarantee.mjs", action: "thumb.remake", metrics: [] },
  title: { stage: "now", agent: "engine/src/packaging.mjs", action: "title.best", metrics: [] },
  hook: { stage: "next", agent: "engine/src/script-agents.mjs (audience-first-minute)", action: "press.cutsIn30", metrics: ["cutsIn30"] },
  retention: { stage: "next", agent: "engine/src/attention.mjs", action: "press.pace", metrics: ["avgShot", "longestShot"] },
  script: { stage: "next", agent: "engine/src/story-arch.mjs", action: "script.arc", metrics: [] },
  pictures: { stage: "render", agent: "render/autofix.mjs (picture engine)", action: "autofix.repick", metrics: [] },
  animation: { stage: "next", agent: "render/render-film.mjs (cards)", action: "press.designed", metrics: ["designedPerMinute"] },
  motion: { stage: "next", agent: "render/render-film.mjs (motion)", action: "press.moving", metrics: ["movingShare"] },
  grade: { stage: "render", agent: "engine/src/finish-report.mjs", action: "autofix.grade", metrics: [] },
  sound: { stage: "next", agent: "engine/src/sound-score.mjs", action: "press.cues", metrics: ["cueCoverage"] },
  sync: { stage: "render", agent: "engine/src/sync-snap.mjs", action: "sync.snap", metrics: [] },
  safety: { stage: "person", agent: "engine/src/film-safety.mjs", action: "safety.review", metrics: [] },
  packaging: { stage: "render", agent: "render/kit-finish.mjs", action: "kit.complete", metrics: [] },
});

/** @param {any} card a scorecard() result @returns {Record<string, number>} */
export function scoresOf(card) {
  /** @type {Record<string, number>} */
  const out = {};
  for (const d of card?.dimensions ?? []) if (typeof d?.score === "number") out[d.id] = d.score;
  return out;
}

/**
 * What the ledger has learned: per action, how often it was tried and what it gained; per dimension, the films' mean
 * over the last LOOP.recentFilms films that carry scores, and whether it stayed under the floor in all of them.
 * @param {{ films?: any[] } | null | undefined} ledger
 */
export function lessons(ledger) {
  const films = (ledger?.films ?? []).filter((f) => f && typeof f.scores === "object" && f.scores);
  /** @type {Record<string, { tries: number, gained: number, meanGain: number }>} */
  const actions = {};
  for (const f of films) for (const x of Array.isArray(f.fixes) ? f.fixes : []) {
    if (typeof x?.action !== "string" || typeof x.before !== "number" || typeof x.after !== "number") continue;
    const a = (actions[x.action] ??= { tries: 0, gained: 0, meanGain: 0 });
    const gain = x.after - x.before;
    a.meanGain = Math.round(((a.meanGain * a.tries + gain) / (a.tries + 1)) * 100) / 100;
    a.tries += 1;
    if (gain >= LOOP.minGain) a.gained += 1;
  }
  const recent = films.slice(-LOOP.recentFilms);
  /** @type {Record<string, { mean: number, films: number, stuck: boolean }>} */
  const dims = {};
  for (const { id } of SCORECARD_DIMENSIONS) {
    const vals = recent.map((f) => f.scores[id]).filter((v) => typeof v === "number");
    if (!vals.length) continue;
    const mean = Math.round((vals.reduce((s, v) => s + v, 0) / vals.length) * 10) / 10;
    dims[id] = { mean, films: vals.length, stuck: vals.length >= LOOP.recentFilms && vals.every((v) => v < SCORECARD.min) };
  }
  return { films: films.length, actions, dims };
}

/** An action the ledger tried twice or more and that never gained. @param {ReturnType<typeof lessons>} learned @param {string} action */
function uselessTried(learned, action) {
  const t = learned.actions[action];
  return Boolean(t && t.tries >= 2 && t.gained === 0);
}

/**
 * The weak dimensions of one film, weakest first, each with the winners' patterns and its fix. An action the ledger
 * tried twice or more without a gain is not repeated blindly: it is routed to its owner with that evidence.
 * @param {any} card a scorecard() result
 * @param {ReturnType<typeof lessons>} [learned]
 */
export function planRound(card, learned = lessons(null)) {
  const patterns = viralPatterns();
  const dims = /** @type {any[]} */ (card?.dimensions ?? []);
  const weak = dims.filter((d) => typeof d.score === "number" && d.score < SCORECARD.mean).sort((a, b) => a.score - b.score);
  const gaps = weak.map((d) => {
    const fix = FIXERS[d.id] ?? { stage: "person", agent: d.owner ?? "?", action: `${d.id}.review`, metrics: [] };
    const tried = learned.actions[fix.action];
    const useless = uselessTried(learned, fix.action);
    return {
      dimension: d.id, score: d.score, need: Math.round((SCORECARD.mean - d.score) * 10) / 10, weakest: d.weakest ?? null,
      winners: patterns[d.id] ?? [], stage: fix.stage, agent: fix.agent, action: fix.action,
      ...(useless ? { note: `tried ${tried.tries} times without a gain (mean ${tried.meanGain}); the owner's code must change` } : {}),
    };
  });
  const unmeasured = dims.filter((d) => typeof d.score !== "number").map((d) => d.id);
  return { ready: Boolean(card?.ready), score: card?.score ?? null, gaps, unmeasured };
}

/**
 * The `now` title fix: the best of the film's own titles (house rules, then the winners' formulas). Rewrites the kit's
 * title order and the frame judge's title reading with the same scoreTitle the judge uses, so the re-score is honest.
 * Mutates `files` (parsed JSON by file name); returns what changed.
 * @param {Record<string, any>} files
 * @param {{ narration?: string }} [ctx]
 */
export function fixTitle(files, ctx = {}) {
  const kit = files["upload-kit.json"];
  const titles = [kit?.title, ...(Array.isArray(kit?.titles) ? kit.titles.map((/** @type {any} */ t) => (typeof t === "string" ? t : t?.title)) : [])].filter((t) => typeof t === "string" && t.trim());
  if (!titles.length) return { changed: false, why: "no title in the upload kit" };
  const { best } = bestTitle(titles, ctx);
  const current = String(kit.title ?? titles[0]).trim();
  if (!best || best.title === current || best.house < scoreTitle(current, ctx).score) return { changed: false, why: "the film's first title is already its best", title: current };
  kit.title = best.title;
  if (Array.isArray(kit.titles)) kit.titles = [kit.titles.find((/** @type {any} */ t) => (typeof t === "string" ? t : t?.title) === best.title), ...kit.titles.filter((/** @type {any} */ t) => (typeof t === "string" ? t : t?.title) !== best.title)];
  const fj = files["frame-judge.json"] ?? files["film.frame-judge.json"];
  const dim = (fj?.dimensions ?? []).find((/** @type {any} */ d) => d?.id === "title");
  if (dim) {
    const r = scoreTitle(best.title, ctx);
    dim.score = Math.max(0, Math.min(10, r.score / 10));
    dim.measure = r.problems.length ? r.problems.join("; ") : "no problem found";
  }
  return { changed: true, from: current, title: best.title };
}

/**
 * One loop: plan, apply the `now` fixes, re-score with the same scorecard, record what changed. `rescore` is
 * film-score's scorecard (passed in so the CLI and the tests use one function).
 * @param {Record<string, any>} files
 * @param {(files: Record<string, any>) => any} rescore
 * @param {{ ledger?: any, narration?: string }} [o]
 */
export function runLoop(files, rescore, o = {}) {
  const learned = lessons(o.ledger);
  const first = rescore(files);
  /** @type {{ round: number, dimension: string, action: string, before: number, after: number, detail: string }[]} */
  const fixes = [];
  let card = first;
  let stop = card.ready ? "ready" : "";
  for (let round = 1; !stop && round <= LOOP.maxRounds; round++) {
    // A `now` fix costs no render, so it runs on any dimension under 10, not only under the bar.
    const now = (/** @type {any[]} */ (card.dimensions ?? []))
      .filter((d) => typeof d.score === "number" && d.score < 10 && FIXERS[d.id]?.stage === "now")
      .map((d) => ({ dimension: d.id, score: d.score, action: FIXERS[d.id].action }))
      .filter((g) => !fixes.some((f) => f.action === g.action) && !uselessTried(learned, g.action));
    if (!now.length) { stop = "nothing more this job can fix"; break; }
    for (const g of now) {
      if (g.action === "title.best") {
        const r = fixTitle(files, { narration: o.narration });
        const next = rescore(files);
        const after = scoresOf(next).title ?? g.score;
        fixes.push({ round, dimension: g.dimension, action: g.action, before: g.score, after, detail: r.changed ? `${r.from} -> ${r.title}` : String(r.why) });
        card = next;
      }
    }
    if (card.ready) stop = "ready";
    else if (fixes.filter((f) => f.round === round).every((f) => f.after - f.before < LOOP.minGain)) stop = "a round gained less than the minimum";
  }
  if (!stop) stop = "round limit";
  const plan = planRound(card, learned);
  return { before: { score: first.score, scores: scoresOf(first) }, after: { score: card.score, scores: scoresOf(card), ready: card.ready }, fixes, stop, plan, learned, card };
}

/**
 * The next film starts better: every dimension that stayed under the floor in the last films (`lessons().dims[].stuck`)
 * tightens the craft targets its fixer names by LOOP.press, inside the metric's envelope. Applied to calibratedDoctrine's
 * result before the plan; never loosens anything, one step per film (the ledger is read fresh each time).
 * @param {{ targets: Record<string, { kind: string, value: any, source?: string }> } & Record<string, any>} doctrine
 * @param {ReturnType<typeof lessons>} learned
 */
export function pressDoctrine(doctrine, learned) {
  const targets = { ...(doctrine?.targets ?? {}) };
  /** @type {{ dimension: string, metric: string, from: any, to: any }[]} */
  const pressed = [];
  for (const [dim, info] of Object.entries(learned?.dims ?? {})) {
    if (!info.stuck) continue;
    for (const metric of FIXERS[dim]?.metrics ?? []) {
      const t = targets[metric];
      const spec = /** @type {any} */ (METRICS)[metric];
      if (!t || !spec || pressed.some((x) => x.metric === metric)) continue;
      const [lo, hi] = spec.envelope;
      const d = spec.digits ?? 2;
      const r = (/** @type {number} */ v) => Math.round(Math.min(hi, Math.max(lo, v)) * 10 ** d) / 10 ** d;
      let to;
      if (t.kind === "min") to = r(Number(t.value) * (1 + LOOP.press));
      else if (t.kind === "max") to = r(Number(t.value) * (1 - LOOP.press));
      else if (Array.isArray(t.value)) to = [r(t.value[0] * (1 - LOOP.press)), r(t.value[1] * (1 - LOOP.press))];
      if (to === undefined || JSON.stringify(to) === JSON.stringify(t.value)) continue;
      targets[metric] = { ...t, value: to, source: `${t.source ?? "doctrine"}, pressed: ${dim} under ${SCORECARD.min} in the last ${info.films} films` };
      pressed.push({ dimension: dim, metric, from: t.value, to });
    }
  }
  return { doctrine: { ...doctrine, targets, ...(pressed.length ? { pressed } : {}) }, pressed };
}

/** What the ledger keeps of one film's loop: its scores and its fixes (small, numbers only). @param {ReturnType<typeof runLoop>} r */
export function loopRecord(r) {
  return { scores: r.after.scores, fixes: r.fixes.map(({ dimension, action, before, after }) => ({ dimension, action, before, after })) };
}

/** The loop as Markdown for the run's Step Summary. @param {ReturnType<typeof runLoop>} r */
export function loopMarkdown(r) {
  const L = [`Quality loop: ${r.before.score ?? "?"} -> ${r.after.score ?? "?"} /10 (${r.stop}).`];
  for (const f of r.fixes) L.push(`- fixed ${f.dimension} (${f.action}): ${f.before} -> ${f.after}. ${f.detail}`);
  for (const g of r.plan.gaps) L.push(`- weak ${g.dimension} ${g.score}/10, ${g.stage} fix by ${g.agent}${g.note ? ` (${g.note})` : ""}; winners: ${g.winners.slice(0, 2).map((w) => `${w.rule} = ${Array.isArray(w.value) ? w.value.join("-") : w.value} [${w.source}]`).join("; ") || "no pattern"}${(() => { const v = g.winners.find((w) => w.id.startsWith("rival.")); const e = g.winners.find((w) => w.id.startsWith("edge.")); return `${v ? `; ${v.rule}` : ""}${e ? `; ${e.rule}` : ""}`; })()}`);
  if (r.plan.unmeasured.length) L.push(`- not measured: ${r.plan.unmeasured.join(", ")}`);
  const stuck = Object.entries(r.learned.dims).filter(([, v]) => v.stuck).map(([k, v]) => `${k} (mean ${v.mean})`);
  if (stuck.length) L.push(`- stuck in the last films, pressed for the next film: ${stuck.join(", ")}`);
  return L.join("\n");
}

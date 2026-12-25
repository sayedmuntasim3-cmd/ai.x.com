/**
 * The Boss's pre-render review round on a voiceover film (4 Dec 2026). Before this, the viewer panel, the QA audit,
 * storyPlace and the script agents only reported on a voiceover film; nothing acted on them. This round gathers their
 * findings, maps each to scenes and shots, decides (bossism's own LIMITS: ONE round, bounded calls) and re-plans only
 * the named scenes, then runs the panel once more and records the before and after. It extends bossism.mjs
 * (LIMITS, recordDecision); it is not a second Boss. A missing brain never blocks it: the code decides alone.
 */
import { LIMITS, recordDecision } from "./bossism.mjs";
import { msg } from "./messages.mjs";
import { parseSceneLines } from "./scene-lines.mjs";
import { checkOpening } from "./opening-hook.mjs";
import { holdFindings, retentionRisks } from "./retention-proxy.mjs";
import { classifyDips, lessonFromDip, CLASSIFICATIONS } from "./retention-doctor.mjs";
import { DESIGNED_TYPES, GENRE_RHYTHM, HOOK, hookScore, numberLine, repairSceneTypes, setField, stakeLine } from "./shot-plan.mjs";

/** The round's own bounds, on top of bossism's LIMITS.maxRevisions (one round) and LIMITS.stayScore. */
export const BOSS_ROUND = Object.freeze({ maxScenes: 12, maxShots: 24, maxCalls: 2 });

/** Text cards that read as stiff on screen; a title, timeline and diagram are kept (the voice's own words, drawn). */
const STIFF_TYPES = Object.freeze(["kinetic-type", "quote", "document"]);
const STIFF_WORDS = /\b(stiff|static|text|card|diagram|slide|boring|flat|lose[s]? momentum|nothing moves|talking head)\b/i;

/**
 * The findings that ask for the picture to change where the viewer's attention drops (Dept Hook, 4 Dec 2026): a viewer
 * left, the retention proxy's risk scenes, the opening-hook check, the audience-first-minute agent. Each such scene the
 * old two rules left alone is re-cut or re-entered on a whip pan (replanScenes rule 3).
 */
export const REHOOK_CODES = Object.freeze(["panel-leave", "retention-risk", "opening-weak", "announcing-opener", "no-concrete-hook", "holding-gap"]);

/**
 * What the existing hook modules say about this plan, as Boss findings: opening-hook.mjs checkOpening (the first
 * 3 seconds) and retention-proxy.mjs retentionRisks (scenes scored under 40). Both were built and wired nowhere.
 * BIG-8 part 3: the predicted holding curve's worst windows join the same list (one curve, one decision).
 * @param {any[]} shots @param {any[]} scenes @param {any} [hold] the curve from retention-proxy holdingCurve
 */
export function attentionFindings(shots, scenes, hold = null) {
  /** @type {{ scene: string, code: string, detail: string }[]} */
  const out = [];
  if (hold) for (const f of holdFindings(hold, scenes)) out.push(f);
  // Only what the picture can fix: the opening's words are the owner's (audience-first-minute reports those).
  const open = checkOpening({ shots, scenes });
  const seen = open.problems.filter((p) => !/no event or number|no sound cue/.test(p));
  if (seen.length && scenes[0]) out.push({ scene: scenes[0].sc, code: "opening-weak", detail: `opening: ${seen.join("; ")}` });
  const rows = scenes.map((s) => {
    const mine = shots.filter((x) => x.scene === s.sc);
    const said = String(s.narration ?? "");
    return { start: s.start, end: s.end, hasDesigned: mine.some((x) => DESIGNED_TYPES.includes(x.type)), hasNumber: Boolean(numberLine(said)) || mine.some((x) => x.type === "stat"), hasQuestion: Boolean(stakeLine(said)), wordCount: said.split(/\s+/).filter(Boolean).length };
  });
  for (const r of retentionRisks(rows)) out.push({ scene: scenes[r.index].sc, code: "retention-risk", detail: `retention proxy ${r.score}/100: ${r.suggestion}` });
  return out;
}

/** @param {any} f @param {any[]} shots */
const sceneOfFinding = (f, shots) => {
  const raw = String(f.scene ?? f.shot ?? "");
  if (/^SC\d+$/.test(raw)) return raw;
  const sh = shots.find((x) => x.id === raw);
  if (sh) return sh.scene;
  const m = /^(SC\d+)-\d+$/.exec(raw);
  return m ? m[1] : "";
};

/**
 * Every finding of the four reporters, mapped to a scene.
 * @param {{ panel?: any, qa?: { findings?: any[] }, place?: any[], script?: any[], shots: any[], scenes: any[], hold?: any, dips?: any[] }} o
 * @returns {{ scene: string, source: string, code: string, detail: string, stiff: boolean }[]}
 */
export function collectFindings(o) {
  /** @type {{ scene: string, source: string, code: string, detail: string, stiff: boolean }[]} */
  const out = [];
  // Retention doctor (BIG-4 Part 3): classify each retention dip from the film's own data and surface
  // the classified cause as a Boss finding, so the re-plan targets the right scenes.
  if (Array.isArray(o?.dips) && o.dips.length) {
    const classified = classifyDips(o.dips, (dip) => {
      const sh = (o.shots ?? []).find((x) => x.scene === dip.scene);
      return {
        shotSeconds: sh?.seconds ?? null,
        shotType: sh?.type ?? null,
        hasTextCard: sh?.type === "kinetic-type" || sh?.type === "quote" || sh?.type === "document",
        pictureMatchesSubject: null,
      };
    });
    for (const c of classified) {
      const scene = c.dip?.scene;
      if (!scene) continue;
      const cls = /** @type {any} */ (CLASSIFICATIONS)[c.classification];
      out.push({ scene, source: "retention-doctor", code: c.classification, detail: `Observed dip, possible factor (not proven): ${cls?.label?.en ?? c.classification}; ${Math.round(c.dip?.lossPct ?? 0)} points around ${Math.round(c.dip?.start ?? 0)}s`, stiff: false });
    }
  }
  const add = (/** @type {string} */ source, /** @type {any} */ f, /** @type {string} */ code, /** @type {string} */ detail) => {
    const scene = sceneOfFinding(f, o.shots);
    if (scene) out.push({ scene, source, code, detail: String(detail ?? "").slice(0, 200), stiff: STIFF_WORDS.test(String(detail ?? "")) });
  };
  const panel = o.panel;
  if (panel?.ran) {
    for (const l of panel.leaves ?? []) add("panel", { scene: l.scene }, "panel-leave", `${l.viewer ?? "a viewer"} leaves: ${l.reason ?? ""}`);
    // A low score that names stiff text-on-screen is about every text card in the opening, not one scene.
    if (Number.isFinite(panel.stayScore) && panel.stayScore < LIMITS.stayScore && STIFF_WORDS.test(String(panel.why ?? ""))) {
      for (const sh of o.shots) if (sh.start < 120 && STIFF_TYPES.includes(sh.type)) out.push({ scene: sh.scene, source: "panel", code: "panel-stiff", detail: String(panel.why).slice(0, 200), stiff: true });
    }
  }
  for (const f of o.qa?.findings ?? []) add("qa", f, f.code ?? "qa", f.detail);
  for (const f of attentionFindings(o.shots, o.scenes, o.hold ?? null)) add("hook", f, f.code, f.detail);
  for (const f of o.place ?? []) add("story-place", f, f.code ?? "story-place", f.detail ?? f.reason);
  for (const a of o.script ?? []) for (const f of a.findings ?? []) add(a.role ?? "script", f, f.code ?? "script", f.detail ?? f.reason);
  return out;
}

/**
 * The code's decision: which scenes to send back (most findings first, the panel counts double, bounded).
 * @param {ReturnType<typeof collectFindings>} findings @param {any[]} scenes
 */
export function decideScenes(findings, scenes) {
  const known = new Set(scenes.map((s) => s.sc));
  /** @type {Map<string, number>} */
  const weight = new Map();
  for (const f of findings) if (known.has(f.scene)) weight.set(f.scene, (weight.get(f.scene) ?? 0) + (f.source === "panel" ? 2 : 1));
  const start = new Map(scenes.map((s) => [s.sc, s.start]));
  return [...weight.keys()].sort((a, b) => (weight.get(b) ?? 0) - (weight.get(a) ?? 0) || (start.get(a) ?? 0) - (start.get(b) ?? 0)).slice(0, BOSS_ROUND.maxScenes);
}

/**
 * Re-plan only the named scenes: a stiff text card becomes a picture; a held shot is re-cut in two (the hook's own limit
 * inside the hook). Pictures come from the subjects the plan already found (no new search), so the relevance floor the
 * picture plan applied stays. Pure: returns new shots and markdown, and what changed.
 * @param {{ shots: any[], scenes: any[], markdown: string, targets: string[], findings: ReturnType<typeof collectFindings>, genre?: string, rhythm?: { median: number[], max: number } }} o
 */
export function replanScenes(o) {
  const rhythm = o.rhythm ?? GENRE_RHYTHM[/** @type {keyof typeof GENRE_RHYTHM} */ (o.genre ?? "documentary")] ?? GENRE_RHYTHM.documentary;
  const targets = new Set(o.targets);
  const flagged = new Set(o.findings.filter((f) => f.stiff || f.code === "panel-leave").map((f) => f.scene));
  const shots = o.shots.map((s) => ({ ...s }));
  /** @type {{ shot: string, scene: string, action: string }[]} */
  const changes = [];
  const pictureSubject = (/** @type {any} */ sh, /** @type {number} */ at) => {
    const mates = shots.filter((x) => x.scene === sh.scene && !DESIGNED_TYPES.includes(x.type) && x.subject && x.id !== sh.id);
    const near = shots.slice(Math.max(0, at - 3), at + 4).filter((x) => !DESIGNED_TYPES.includes(x.type) && x.subject && x.id !== sh.id);
    return (mates[0] ?? near[0])?.subject ?? "";
  };
  /** @type {any[]} */
  const next = [];
  for (const [at, sh] of shots.entries()) {
    if (!targets.has(sh.scene) || changes.length >= BOSS_ROUND.maxShots) { next.push(sh); continue; }
    // 1. A stiff text card the panel or QA called out goes; a picture (already searched) takes its place.
    if (STIFF_TYPES.includes(sh.type) && flagged.has(sh.scene)) {
      const subject = pictureSubject(sh, at);
      if (subject) {
        next.push({ ...sh, type: "photo-2.5D", rung: "R3", subject, move: sh.move === "graphic" ? "push-in" : sh.move, sound: "", boss: "card-to-picture" });
        changes.push({ shot: sh.id, scene: sh.scene, action: "card-to-picture" });
        continue;
      }
    }
    // 2. A held shot is re-cut in two.
    const limit = sh.start < HOOK.seconds ? HOOK.shotMax : Math.max(rhythm.median[1], 4.5);
    if (!DESIGNED_TYPES.includes(sh.type) && sh.seconds > limit + 0.3) {
      const mid = Math.round(((sh.start + sh.end) / 2) * 1000) / 1000;
      const alt = pictureSubject(sh, at) || sh.subject;
      const n = shots.filter((x) => x.scene === sh.scene).length + changes.filter((c) => c.action === "recut" && c.scene === sh.scene).length;
      next.push({ ...sh, end: mid, seconds: Math.round((mid - sh.start) * 1000) / 1000, boss: "recut" });
      next.push({ ...sh, id: `${sh.scene}-${n + 1}`, start: mid, seconds: Math.round((sh.end - mid) * 1000) / 1000, subject: alt, type: sh.type === "live-video" || sh.type === "archival-video" ? sh.type : "photo-2.5D", move: sh.move === "push-in" ? "pull-out" : "push-in", sound: "", boss: "recut" });
      changes.push({ shot: sh.id, scene: sh.scene, action: "recut" });
      continue;
    }
    next.push(sh);
  }
  // 3. Every scene a viewer walked out on changes (Dept Hook, 4 Dec 2026): Hyatt run 47316881380 sent 8 scenes back and
  // re-planned 0 shots, because no shot there was a stiff card or over the hold limit. A leave scene the two rules above
  // left alone gets its longest picture re-cut in two (a new picture, the opposite move); a scene too short for that
  // comes in on a whip pan (the scene's TRANS, which the timeline draws with its whoosh), so the moment the viewer left is never the same on screen.
  const leaves = new Set(o.findings.filter((f) => REHOOK_CODES.includes(f.code)).map((f) => f.scene));
  for (const sc of [...targets].filter((x) => leaves.has(x))) {
    if (changes.length >= BOSS_ROUND.maxShots || changes.some((c) => c.scene === sc)) continue;
    const mine = next.filter((x) => x.scene === sc && !DESIGNED_TYPES.includes(x.type));
    const long = [...mine].sort((a, b) => b.seconds - a.seconds)[0];
    if (!long) continue;
    if (long.seconds >= 2.4) {
      const at = shots.findIndex((x) => x.id === long.id);
      const mid = Math.round(((long.start + long.end) / 2) * 1000) / 1000;
      const alt = pictureSubject(long, Math.max(0, at)) || long.subject;
      const n = next.filter((x) => x.scene === sc).length;
      const k = next.indexOf(long);
      next.splice(k, 1, { ...long, end: mid, seconds: Math.round((mid - long.start) * 1000) / 1000, boss: "rehook" },
        { ...long, id: `${sc}-${n + 1}`, start: mid, seconds: Math.round((long.end - mid) * 1000) / 1000, subject: alt, type: long.type === "live-video" || long.type === "archival-video" ? long.type : "photo-2.5D", move: String(long.move).includes("push-in") ? "pull-out" : "push-in", sound: "", boss: "rehook" });
      changes.push({ shot: long.id, scene: sc, action: "rehook" });
    } else {
      const k = next.indexOf(long);
      next[k] = { ...long, boss: "rehook-whip" };
      changes.push({ shot: long.id, scene: sc, action: "rehook-whip" });
    }
  }
  next.sort((a, b) => a.start - b.start || String(a.id).localeCompare(String(b.id)));
  // The markdown follows: the TYPE list is written from the shots, and a re-cut scene's SHOTS line names the added shots.
  let markdown = repairSceneTypes(o.markdown, next).markdown;
  const cut = new Set(changes.filter((c) => c.action === "recut" || c.action === "rehook").map((c) => c.scene));
  if (cut.size) {
    markdown = markdown.split("\n").map((raw) => {
      const l = parseSceneLines(raw)[0];
      if (!l || !cut.has(l.sc)) return raw;
      const planned = next.filter((x) => x.scene === l.sc);
      const have = (String(l.fields.SHOTS ?? "").match(/\(\d+\)/g) ?? []).length;
      if (planned.length <= have) return raw;
      return setField(raw, "SHOTS", `${String(l.fields.SHOTS ?? "").trim()} ${planned.slice(have).map((x, k) => `(${have + k + 1}) ${x.rung ?? "R3"} ${x.subject}`).join(" ")}`.trim());
    }).join("\n");
  }
  const whip = new Set(changes.filter((c) => c.action === "rehook-whip").map((c) => c.scene));
  if (whip.size) markdown = markdown.split("\n").map((raw) => { const l = parseSceneLines(raw)[0]; return l && whip.has(l.sc) ? setField(raw, "TRANS", "whip pan") : raw; }).join("\n");
  return { shots: next, markdown, changes, hook: hookScore(next, o.scenes) };
}

/**
 * The Boss's round. One round only (LIMITS.maxRevisions): findings in, a decision, the named scenes re-planned, the panel
 * run once more, everything recorded. With brain=null (or a brain that fails) the code's own decision stands.
 * @param {{ shots: any[], scenes: any[], markdown: string, panel?: any, qa?: { findings?: any[] }, place?: any[], script?: any[], genre?: string, rhythm?: any, hook?: any, brain?: any, rePanel?: (shots: any[]) => Promise<any>, store?: import("./film-run.mjs").Store, round?: number, log?: (line: string) => void, hold?: any, holdAfter?: (shots: any[]) => any }} o
 */
export async function bossReviewRound(o) {
  const round = o.round ?? 1;
  const before = o.panel?.ran ? (o.panel.stayScore ?? null) : null;
  /** @type {any} */
  const base = { round, at: new Date().toISOString(), before, after: before, findings: [], scenes: [], changes: [], calls: 0, brain: false, skipped: "" };
  if (round > LIMITS.maxRevisions) return { ...base, skipped: "limit", shots: o.shots, markdown: o.markdown, hook: o.hook, panel: o.panel };
  const findings = collectFindings({ panel: o.panel, qa: o.qa, place: o.place, script: o.script, shots: o.shots, scenes: o.scenes, hold: o.hold ?? null });
  base.findings = findings;
  // BIG-8 part 3: the predicted holding curve before and after this one round, so the gate and the page can
  // say what the round was worth (the curve is the same module's, never a second one).
  base.holdBefore = o.hold ? { first30: o.hold.first30, midpoint: o.hold.midpoint, min: o.hold.min, points: o.hold.points?.length ?? 0 } : null;
  if (!findings.length) return { ...base, skipped: "no-findings", shots: o.shots, markdown: o.markdown, hook: o.hook, panel: o.panel };
  let scenes = decideScenes(findings, o.scenes);
  // One brain call at most: it may strike scenes the panel misread; it never adds any. A failure leaves the code's list.
  if (o.brain) {
    base.calls += 1;
    try {
      const sheet = findings.slice(0, 30).map((f) => `${f.scene} | ${f.source} | ${f.code} | ${f.detail}`).join("\n");
      const reply = await o.brain.call({ stage: "V8", system: [{ text: "You are the Boss of a documentary film. Reviewers' findings follow, one per line (scene | reviewer | code | detail). Reply with ONE fenced ```json block: {\"keep\": [scene ids worth re-planning]}. Keep only scenes where a new picture or a shorter cut would help.", cache: true }], messages: [{ role: "user", content: [{ text: sheet }] }], maxTokens: 400, effort: "low" });
      const blocks = [...String(reply.text ?? "").matchAll(/```(?:json)?\s*\n([\s\S]*?)\n```/g)];
      const keep = JSON.parse(blocks.length ? blocks[blocks.length - 1][1] : String(reply.text ?? "")).keep;
      // The brain may strike a misread finding, never a scene a viewer walked out on (Hyatt run 47274412191:
      // 3 scenes sent back, the brain kept none of the panel's, 0 shots re-planned).
      const leaves = new Set(findings.filter((f) => f.code === "panel-leave").map((f) => f.scene));
      if (Array.isArray(keep)) { const picked = scenes.filter((s) => keep.includes(s) || leaves.has(s)); if (picked.length) { scenes = picked; base.brain = true; } }
    } catch (e) {
      if (/** @type {any} */ (e)?.daily) throw e;
    }
  }
  base.scenes = scenes;
  const r = replanScenes({ shots: o.shots, scenes: o.scenes, markdown: o.markdown, targets: scenes, findings, genre: o.genre, rhythm: o.rhythm });
  base.changes = r.changes;
  let panelAfter = o.panel;
  if (r.changes.length && o.rePanel && o.brain && base.calls < BOSS_ROUND.maxCalls) {
    base.calls += 1;
    try { panelAfter = await o.rePanel(r.shots); } catch (e) { if (/** @type {any} */ (e)?.daily) throw e; }
  }
  base.after = panelAfter?.ran ? (panelAfter.stayScore ?? null) : null;
  if (o.holdAfter) {
    try { base.holdAfter = o.holdAfter(r.shots) ?? null; } catch { base.holdAfter = null; }
  }
  const fmt = (/** @type {any} */ x) => (x === null || x === undefined ? "n/a" : x);
  const line = `boss review: ${findings.length} findings, ${r.changes.length} shots re-planned, panel ${fmt(base.before)}→${fmt(base.after)}`;
  o.log?.(line);
  if (o.store) await recordDecision(o.store, { actor: "bossism", action: "voice-revision", message: msg("voice.bossReview", { findings: findings.length, shots: r.changes.length, before: fmt(base.before), after: fmt(base.after) }), reason: scenes.join(", "), round });
  return { ...base, shots: r.shots, markdown: r.markdown, hook: r.hook, panel: panelAfter, line };
}

/**
 * Run the retention doctor on a list of dips and return the classified lessons (BIG-4 Part 3). Pure;
 * the caller passes the dips and an optional context resolver. Returns lessons in the same order.
 * @param {any[]} dips @param {(dip: any) => any} [contextFor]
 */
export function retentionDoctorLessons(dips, contextFor) {
  return classifyDips(dips ?? [], contextFor).map((c) => lessonFromDip({ classification: c.classification, dip: c.dip }));
}

/** The short human record (boss-review.md). @param {any} r a bossReviewRound result */
export function bossReviewMarkdown(r) {
  const lines = ["# Boss review (before render)", ""];
  if (r.skipped) lines.push(`No revision: ${r.skipped === "no-findings" ? "the reviewers found nothing to send back" : "the round limit was reached"}.`);
  else lines.push(`${r.findings.length} finding(s) from the viewer panel, QA audit, picture-in-story check and script agents; ${r.scenes.length} scene(s) sent back; ${r.changes.length} shot(s) re-planned. Panel stay score ${r.before ?? "n/a"} → ${r.after ?? "n/a"}${r.brain ? " (the free brain trimmed the list)" : " (code decision, no brain)"}.`);
  const said = { recut: "held shot re-cut in two", rehook: "a viewer left here: longest picture re-cut in two (new picture, new move)", "rehook-whip": "a viewer left here: the scene now comes in on a whip pan", "card-to-picture": "stiff text card swapped for a picture" };
  for (const c of r.changes) lines.push(`- ${c.shot}: ${/** @type {any} */ (said)[c.action] ?? c.action}`);
  for (const f of r.findings.slice(0, 12)) lines.push(`- finding ${f.scene} (${f.source}): ${f.detail}`);
  return lines.join("\n") + "\n";
}

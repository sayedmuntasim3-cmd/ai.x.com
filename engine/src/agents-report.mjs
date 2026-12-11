/**
 * E0: the agent report card of a voiceover film.
 *
 * For EVERY agent of AGENT_MAP "Place 5" it says: did it run (yes/no and the proof), which brain answered
 * (a real model, the code fallback, or code only), how long it took, its own quality number and its findings.
 * An agent whose run cannot be proved, or a brain agent that does not say which brain answered, is
 * "unmeasured": it fails the report instead of hiding (silent drops are the thing this card exists to catch).
 * Pure: the caller (local/agents-report.mjs) reads the film's files, this only judges them.
 */

/** @typedef {{ value: number|null, label: string }} Quality */
/**
 * @typedef {object} AgentDef
 * @property {string} id
 * @property {string} name
 * @property {"code"|"brain"|"both"} kind
 * @property {string[]} modules  files under engine/src, render, local: the V8 coverage proves they ran
 * @property {string[]} files    outputs of the agent in the film's folders (any one proves the run)
 * @property {string[]} [stages] brain stages (brain-calls.json) this agent answers
 * @property {(f: (n: string) => any) => Quality|null} [quality]
 * @property {(f: (n: string) => any) => string[]} [findings]
 * @property {(f: (n: string) => any) => string|null} [brainOf] the model that answered, when the agent's own file says it
 * @property {string} [outside] why the agent does not run inside the film job (its work is before or after it)
 */

/** @param {any} v @param {string} label @returns {Quality|null} */
const num = (v, label) => (typeof v === "number" && Number.isFinite(v) ? { value: Math.round(v * 100) / 100, label } : null);
/** @param {any} v @param {string} label @returns {Quality|null} */
const pass = (v, label) => (typeof v === "boolean" ? { value: v ? 1 : 0, label: `${label}: ${v ? "pass" : "fail"}` } : null);
/** @param {any} a @returns {string[]} */
const strs = (a) => (Array.isArray(a) ? a.slice(0, 5).map((x) => (typeof x === "string" ? x : x?.detail ?? x?.reason ?? x?.code ?? JSON.stringify(x)).toString().slice(0, 160)) : []);
/** @param {any} f @param {string} role */
const roleOf = (f, role) => (f("agents.json")?.agents ?? []).find((/** @type {any} */ a) => a.role === role);
/** @param {string} id @param {string} name @param {string} role @returns {AgentDef} */
const crewRole = (id, name, role) => ({
  id, name, kind: "code", modules: ["engine/src/script-agents.mjs"], files: ["agents.json"],
  quality: (f) => { const a = roleOf(f, role); return a ? pass(a.pass, role) : null; },
  findings: (f) => { const a = roleOf(f, role); return a ? strs(a.findings) : []; },
});

/** The Place 5 agents, in the order the film touches them. @type {AgentDef[]} */
export const PLACE5 = [
  { id: "v1-words", name: "V1 words and timings", kind: "code", modules: ["engine/src/voice-understand.mjs", "engine/src/voice-scenes.mjs"], files: ["understanding.json", "words.json"],
    quality: (f) => pass(f("understanding.json")?.ok, "understanding"), findings: (f) => strs(f("understanding.json")?.problems) },
  { id: "script-coach", name: "Script coach", kind: "both", modules: ["engine/src/script-coach.mjs"], files: ["script-coach.json"], quality: () => null, outside: "runs before he records (studio tab / POST /api/coach), not in the film job" },
  { id: "v3-director", name: "V3 director (beats, hook, shot plan)", kind: "both", modules: ["engine/src/shot-plan.mjs"], files: ["beats.json", "shots.json"], stages: ["V3"],
    quality: (f) => num(f("shots.json")?.shots?.length ?? (Array.isArray(f("shots.json")) ? f("shots.json").length : null), "shots planned") },
  { id: "research-crew", name: "Research crew (names, places, dates, numbers)", kind: "both", modules: ["engine/src/research-crew.mjs"], files: ["research-crew.json"], stages: ["RC"],
    quality: (f) => { const r = f("research-crew.json"); return r?.shotsWithExactQueries != null ? num(r.shotsWithExactQueries, "shots with exact queries") : null; } },
  { id: "v4-pictures", name: "V4 pictures (queries, picks)", kind: "both", modules: ["engine/src/voice-visuals.mjs", "engine/src/film-media.mjs"], files: ["pictures-plan.json", "media-C1.json"], stages: ["V4"],
    quality: (f) => { const p = f("pictures-plan.json"); return num(p?.scenes?.length ?? p?.shots?.length ?? null, "scenes with pictures"); } },
  { id: "picture-banks", name: "Picture banks", kind: "code", modules: ["engine/src/topic-banks.mjs"], files: ["picture-memory.json", "candidates-C1.json"], quality: (f) => { const c = f("candidates-C1.json"); return num(Array.isArray(c) ? c.length : c?.candidates?.length ?? null, "candidates"); } },
  { id: "eyes", name: "Eyes (vision check of picks)", kind: "brain", modules: ["worker/vision-pool.mjs"], files: ["eyes-verdicts.json"], stages: ["EYES"],
    brainOf: (f) => { const v = f("eyes-verdicts.json"); return v?.model ? `${v.model} (${v.stats?.checked ?? "?"} pictures checked)` : null; },
    quality: (f) => { const v = f("eyes-verdicts.json"); const n = Array.isArray(v) ? v.length : v ? Object.keys(v).length : null; return num(n, "pictures seen"); } },
  { id: "no-repeats", name: "No repeats", kind: "code", modules: ["engine/src/footage-variety.mjs", "engine/src/timeline.mjs"], files: ["picture-craft.json"], quality: (f) => pass(f("picture-craft.json")?.repeatRule?.ok ?? null, "repeat rule") },
  { id: "picture-match", name: "Picture names its line", kind: "code", modules: ["render/film-agents.mjs", "engine/src/picture-engine.mjs"], files: ["agents.json"],
    quality: (f) => { const a = roleOf(f, "quality-picture-match"); return a ? pass(a.pass, "picture match") : null; }, findings: (f) => strs(roleOf(f, "quality-picture-match")?.findings) },
  { id: "holding", name: "Holding rules (promise, loops, chapters)", kind: "code", modules: ["engine/src/holding.mjs"], files: ["hold-rules.json", "hold.json"], quality: (f) => num(f("hold.json")?.min, "lowest holding point") },
  { id: "holding-gate", name: "Predicted holding curve and gate", kind: "code", modules: ["engine/src/retention-proxy.mjs"], files: ["hold.json"], quality: (f) => pass(f("hold.json")?.ok, "holding floor"), findings: (f) => strs(f("hold.json")?.below) },
  { id: "v5-edit", name: "V5 edit (cuts, transitions, sound hits)", kind: "both", modules: ["engine/src/edit-director.mjs"], files: ["edit-C1.json"], stages: ["V5"], quality: (f) => { const e = f("edit-C1.json"); return num(e?.cuts?.length ?? e?.edits?.length ?? (Array.isArray(e) ? e.length : null), "edit decisions"); } },
  { id: "pacing-sound", name: "Pacing and sound", kind: "code", modules: ["engine/src/pacing.mjs", "render/sound-kit.mjs", "render/dynamics.mjs"], files: ["film.sound-score.json", "sound-score.json"], quality: (f) => num(f("sound-score.json")?.score, "sound score") },
  { id: "sync-audit", name: "Sync with his voice", kind: "code", modules: ["engine/src/sync-audit.mjs"], files: ["sync-audit.json"], quality: (f) => num(f("sync-audit.json")?.share, "share within 0.3 s"), findings: (f) => strs(f("sync-audit.json")?.worst) },
  { id: "attention", name: "Attention every 5 s", kind: "code", modules: ["engine/src/retention-proxy.mjs"], files: ["attention.json"], quality: (f) => num(f("attention.json")?.score, "attention score"), findings: (f) => strs(f("attention.json")?.findings) },
  { id: "graphics", name: "Graphics (maps, numbers, mechanisms)", kind: "code", modules: ["render/graphics/from-shot.mjs", "render/graphics/motion-kit.mjs"], files: ["film.clips-report.json", "clips-report.json"], quality: (f) => { const r = f("clips-report.json"); return num(r?.clips?.length ?? (Array.isArray(r) ? r.length : null), "clips rendered"); } },
  { id: "three-d", name: "3D reconstruction and map fly-in", kind: "code", modules: ["render/three-d/qc.mjs", "render/render-3d.mjs"], files: ["manifest.json"], quality: () => null, outside: "runs in the render job (render-3d.yml); its manifest is not in the film job's files" },
  { id: "v6-audit", name: "V6 QA audit", kind: "brain", modules: ["engine/src/shot-plan.mjs"], files: ["boss-review.json"], stages: ["V6"], quality: (f) => num(f("boss-review.json")?.after, "boss review after") },
  crewRole("script-freshness", "Script agent: freshness", "research-freshness"),
  crewRole("script-geography", "Script agent: geography", "research-geography"),
  crewRole("script-peer-review", "Script agent: peer review", "research-peer-review"),
  crewRole("script-exposition", "Script agent: exposition", "story-exposition"),
  crewRole("script-first-minute", "Script agent: first minute", "audience-first-minute"),
  crewRole("script-hallucination", "Script agent: hallucination", "quality-hallucination"),
  { id: "viewer-panel", name: "Viewer panel (V7)", kind: "both", modules: ["engine/src/voice-crew.mjs"], files: ["packaging.json"], stages: ["V7"], quality: (f) => { const a = roleOf(f, "audience-panel-review"); return a ? pass(a.pass, "panel") : null; } },
  { id: "upload-kit", name: "Upload kit", kind: "code", modules: ["engine/src/upload-kit.mjs"], files: ["upload-kit.json"], quality: (f) => num(f("upload-kit.json")?.titles?.length, "titles") },
  { id: "film-safety", name: "Safe for YouTube and advertisers", kind: "code", modules: ["engine/src/film-safety.mjs"], files: ["agents.json"], quality: (f) => pass(roleOf(f, "quality-defamation")?.pass ?? null, "defamation check"), findings: (f) => strs(roleOf(f, "quality-defamation")?.findings) },
  { id: "captions", name: "Captions (.srt)", kind: "code", modules: ["engine/src/subtitles.mjs"], files: ["film.srt", "film.vtt"], quality: () => null },
  { id: "voice-repair", name: "Voice repair judgement", kind: "code", modules: ["engine/src/voice-repair.mjs"], files: ["voice-repair.json"], quality: (f) => pass(f("voice-repair.json")?.ok ?? null, "voice repair") },
  { id: "picture-craft", name: "Shot variety, chapter openings, provider coverage", kind: "code", modules: ["engine/src/picture-craft.mjs"], files: ["picture-craft.json"], findings: (f) => strs(f("picture-craft.json")?.findings), quality: () => null },
  { id: "film-agents", name: "Picture/edit agents on the master", kind: "code", modules: ["render/film-agents.mjs"], files: ["film.proof.json", "proof.json"], quality: () => null },
  { id: "finish", name: "The finish (grade, motion, type, transitions)", kind: "code", modules: ["engine/src/finish-report.mjs", "render/look.mjs"], files: ["film.finish.json", "finish.json"], quality: (f) => num(f("finish.json")?.score, "finish score") },
  { id: "thumbnails", name: "Thumbnails", kind: "code", modules: ["render/voice-thumbnails.mjs"], files: ["thumbnails.json"], quality: (f) => { const t = f("thumbnails.json"); return num(Array.isArray(t) ? t.length : t?.items?.length ?? null, "thumbnails"); } },
  { id: "craft-ledger", name: "Craft ledger targets", kind: "code", modules: ["engine/src/craft-ledger.mjs"], files: ["craft-targets.json", "craft-ledger.json"], quality: () => null },
  { id: "release", name: "Release (gate, critic, autofix, judge)", kind: "code", modules: ["render/release-gate.mjs", "engine/src/film-judge.mjs"], files: ["film.master-gate.json", "master-gate.json", "delivery.json"], quality: (f) => pass(f("master-gate.json")?.ok ?? f("delivery.json")?.ok ?? null, "master gate") },
  { id: "boss-review", name: "Boss review round", kind: "both", modules: ["engine/src/voice-boss.mjs"], files: ["boss-review.json"], stages: ["V8"], quality: (f) => num(f("boss-review.json")?.after, "score after the round"), findings: (f) => strs(f("boss-review.json")?.findings) },
];

/**
 * @typedef {object} Row
 * @property {string} id @property {string} name @property {"code"|"brain"|"both"} kind
 * @property {boolean|null} ran @property {string} proof
 * @property {string} brain "real: <model> xN" | "code fallback" | "code" | "not said"
 * @property {number|null} seconds @property {Quality|null} quality @property {string[]} findings
 * @property {boolean} measured @property {string[]} problems
 */

/**
 * @param {{ files: Record<string, any>, ranModules?: Set<string>|string[]|null, brainCalls?: any[]|null, codeStages?: string[]|null, resumedStages?: string[]|null }} i
 * @returns {{ rows: Row[], measured: number, total: number, withQuality: number, realBrain: number, failing: string[] }}
 */
export function buildAgentsReport(i) {
  const files = i.files ?? {};
  const ran = i.ranModules ? new Set(i.ranModules) : null;
  const calls = Array.isArray(i.brainCalls) ? i.brainCalls : [];
  const codeStages = new Set(i.codeStages ?? []);
  // Stages a re-run took from the previous run's saved files (voice-film resumeState): no model call happens in the re-run, the answer is in the file.
  const RESUMED = /** @type {Record<string, string>} */ ({ beats: "V3", pictures: "V4", shots: "V6", edit: "V5" });
  const resumed = new Set((i.resumedStages ?? []).map((/** @type {string} */ s) => RESUMED[s]).filter(Boolean));
  /** @param {string} n */
  const f = (n) => files[n] ?? files["film." + n] ?? null;
  /** @type {Row[]} */
  const rows = PLACE5.map((a) => {
    /** @type {string[]} */
    const problems = [];
    const hit = a.files.find((n) => files[n] != null);
    const modHit = ran ? a.modules.filter((m) => ran.has(m)) : [];
    /** @type {boolean|null} */
    let didRun = null;
    let proof = "";
    if (hit) { didRun = true; proof = `output ${hit}`; }
    else if (modHit.length) { didRun = true; proof = `module ran: ${modHit[0]}`; }
    else if (a.outside) { didRun = null; proof = a.outside; }
    else if (ran) { didRun = false; proof = `no output (${a.files.join(", ")}) and no module in the film's coverage`; }
    else problems.push("no coverage and no output: cannot say whether it ran");
    let brain = "code";
    let seconds = null;
    if (a.kind !== "code") {
      const own = a.brainOf ? a.brainOf(f) : null;
      const mine = own ? [] : calls.filter((c) => (a.stages ?? []).includes(c.stage));
      if (own) brain = "real: " + own;
      else if (mine.length) {
        const by = mine.reduce((/** @type {Record<string, number>} */ m, c) => ({ ...m, [c.model]: (m[c.model] ?? 0) + 1 }), {});
        brain = "real: " + Object.entries(by).map(([m, n]) => `${m} x${n}`).join(", ");
        seconds = mine.reduce((s, c) => s + (Number(c.seconds) || 0), 0);
      } else if ((a.stages ?? []).some((s) => codeStages.has(s))) brain = "code fallback";
      else if (didRun && (a.stages ?? []).some((s) => resumed.has(s))) brain = "resumed (answer from the earlier run's saved file)";
      else if (a.kind === "brain" || a.stages) { brain = "not said"; if (didRun) problems.push("a brain agent with no recorded answer (neither a model call nor a code fallback)"); }
      else brain = "code (no brain call recorded)";
    }
    let quality = null;
    /** @type {string[]} */ let findings = [];
    try { quality = a.quality ? a.quality(f) : null; findings = a.findings ? a.findings(f) : []; } catch { /* a malformed file never breaks the card */ }
    const measured = problems.length === 0 && (didRun !== null || !!a.outside);
    return { id: a.id, name: a.name, kind: a.kind, ran: didRun, proof, brain, seconds, quality, findings, measured, problems };
  });
  return {
    rows,
    total: rows.length,
    measured: rows.filter((r) => r.measured).length,
    withQuality: rows.filter((r) => r.quality?.value != null).length,
    realBrain: rows.filter((r) => r.brain.startsWith("real")).length,
    failing: rows.filter((r) => !r.measured).map((r) => `${r.id}: ${r.problems.join("; ")}`),
  };
}

/** @param {ReturnType<typeof buildAgentsReport>} r */
export function agentsReportMarkdown(r) {
  const L = [`# Agent report card`, ``, `Agents with a measured status: ${r.measured} of ${r.total}. With their own quality number: ${r.withQuality}. Answered by a real model: ${r.realBrain}.`, ``];
  if (r.failing.length) L.push(`## Not measured (fails the report)`, ``, ...r.failing.map((x) => `- ${x}`), ``);
  L.push(`| agent | ran | brain | seconds | quality | findings |`, `| --- | --- | --- | --- | --- | --- |`);
  for (const x of r.rows) L.push(`| ${x.name} | ${x.ran === null ? "?" : x.ran ? "yes" : "NO"} | ${x.brain} | ${x.seconds ?? ""} | ${x.quality ? `${x.quality.label} = ${x.quality.value}` : ""} | ${x.findings.length ? x.findings.slice(0, 2).join(" / ").replace(/\|/g, "/") : ""} |`);
  return L.join("\n") + "\n";
}

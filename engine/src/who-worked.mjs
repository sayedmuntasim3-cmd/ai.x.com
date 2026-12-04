/**
 * who-worked.json: every agent and module that ran on ONE film, what it decided and the numbers it
 * produced — and every module the film path owns that did not run on this film, with the reason.
 *
 * The record is built from what the run actually left on disk (a report file per stage) and from the
 * film's own report, never from a list of intentions: a row says "ran" only when its report exists, and
 * the numbers on it are read out of that report. A module that exists but produced nothing on this film
 * is listed as "did not run" with the file that is missing, so a reader can tell a stage that was skipped
 * from a stage that had nothing to say.
 *
 * Pure: no filesystem, no model call. `render/who-worked.mjs` reads the run directory and calls this.
 */

/**
 * @typedef {{ module: string, role: string, ran: boolean, decided: string, numbers: Record<string, number | string>, why?: string }} WorkRow
 * @typedef {{ film: string, at: string, ran: number, notRun: number, rows: WorkRow[] }} WhoWorked
 */

/** @param {unknown} v @param {string} [unit] */
const num = (v, unit = "") => (typeof v === "number" && Number.isFinite(v) ? `${Math.round(v * 10) / 10}${unit}` : "");

/** Read the first finite number found at one of the paths. @param {any} o @param {string[]} paths */
function pick(o, paths) {
  for (const p of paths) {
    const v = p.split(".").reduce((/** @type {any} */ a, /** @type {string} */ k) => (a == null ? a : a[k]), o);
    if (typeof v === "number" && Number.isFinite(v)) return v;
  }
  return null;
}

/**
 * The film path's crew, in pipeline order. `report` is the file a stage leaves in the run directory (or a
 * path into the film's own report); `read` turns that report into the one decision and the numbers the
 * stage made. A stage whose report is missing did not run on this film.
 * @type {{ module: string, role: string, file: string, fromReport?: boolean, read: (r: any) => { decided: string, numbers: Record<string, number | string> } }[]}
 */
export const FILM_CREW = [
  {
    module: "voice intake (local/voice-film.mjs)",
    role: "voice",
    file: "voice-report.json",
    read: (r) => {
      const seconds = pick(r, ["durationSeconds", "duration"]);
      return {
        decided: seconds ? `read ${num(seconds, " s")} of voice` : "read the voice",
        numbers: { seconds: num(seconds, " s"), lufs: num(pick(r, ["integratedLufs", "lufs"]), " LUFS"), truePeak: num(pick(r, ["truePeakDb", "truePeak"]), " dBTP"), lra: num(pick(r, ["lra"]), " LU") },
      };
    },
  },
  {
    module: "speech-to-text (render/voice-runner.mjs)",
    role: "words",
    file: "words.json",
    read: (r) => {
      const words = Array.isArray(r?.words) ? r.words.length : null;
      return { decided: words ? `${words} words timed` : "words timed", numbers: { words: words ?? "" } };
    },
  },
  {
    module: "understanding (render/voice-runner.mjs)",
    role: "story",
    file: "understanding.json",
    read: (r) => {
      const scenes = Array.isArray(r?.scenes) ? r.scenes.length : null;
      return { decided: scenes ? `${scenes} scenes planned from the words` : "story read", numbers: { scenes: scenes ?? "" } };
    },
  },
  {
    module: "pictures plan (local/voice-film.mjs)",
    role: "pictures",
    file: "pictures-plan.json",
    read: (r) => {
      const shots = Array.isArray(r?.shots) ? r.shots.length : Array.isArray(r) ? r.length : null;
      return { decided: shots ? `${shots} shots planned` : "picture plan written", numbers: { shots: shots ?? "" } };
    },
  },
  {
    module: "pictures (local/voice-film.mjs)",
    role: "pictures",
    file: "pictures.json",
    read: (r) => {
      const links = r && typeof r === "object" ? Object.keys(r).length : null;
      return { decided: links ? `${links} shot record(s)` : "pictures recorded", numbers: { records: links ?? "" } };
    },
  },
  {
    module: "script agents (engine/src/script-agents.mjs)",
    role: "story",
    file: "agents-plan.json",
    read: (r) => {
      const findings = Array.isArray(r?.shotFindings) ? r.shotFindings.length : 0;
      return { decided: findings ? `${findings} shot finding(s) sent to the critic` : "no shot finding", numbers: { findings } };
    },
  },
  {
    module: "local eyes + picture memory (render/asset-rank/eyes.mjs, render/picture-memory.mjs)",
    role: "eyes-local",
    file: "eyes-verdicts.json",
    read: (r) => {
      const st = r?.stats ?? {};
      const mem = r?.memory ?? {};
      const line = `eyes: ${st.checked ?? 0} checked locally, ${st.rejected ?? 0} rejected (flags ${st.flags ?? 0}, filler ${st.filler ?? 0}, people ${st.people ?? 0}, text ${st.text ?? 0}), ${st.remote ?? 0} remote second opinions; memory: ${mem.refused ?? 0} known-bad refused, ${st.goodReused ?? 0} known-good reused`;
      return { decided: line, numbers: { checked: st.checked ?? 0, rejected: st.rejected ?? 0, remote: st.remote ?? 0, refused: mem.refused ?? 0, reused: st.goodReused ?? 0 } };
    },
  },
  {
    module: "motion vision pool (worker/vision-pool.mjs)",
    role: "eyes",
    file: "vision.json",
    read: (r) => {
      const seen = pick(r, ["seen", "shots", "count"]);
      const provider = String(r?.provider ?? r?.model ?? r?.order?.[0] ?? "");
      return { decided: seen ? `${seen} shot(s) re-picked by the eyes${provider ? ` (${provider})` : ""}` : "eyes answered", numbers: { seen: seen ?? "", provider } };
    },
  },
  {
    module: "film laws (render/film-laws.mjs)",
    role: "laws",
    file: "report.critic",
    fromReport: true,
    read: (r) => {
      const laws = r?.laws?.findings ?? [];
      const block = laws.filter((/** @type {any} */ f) => f.severity === "block").length;
      return { decided: `${laws.length} finding(s), ${block} blocking`, numbers: { findings: laws.length, blocking: block } };
    },
  },
  {
    module: "critic (render/critic.mjs)",
    role: "critic",
    file: "report.critic",
    fromReport: true,
    read: (r) => {
      const verdict = String(r?.verdict ?? "unmeasured");
      const findings = Array.isArray(r?.findings) ? r.findings.length : 0;
      const relevance = pick(r, ["measures.relevance.share", "measures.relevance"]);
      return { decided: verdict, numbers: { verdict, findings, relevance: relevance === null ? "" : `${Math.round(relevance * 100)} %` } };
    },
  },
  {
    module: "mix (render/mix.mjs)",
    role: "mix",
    file: "report.audio",
    fromReport: true,
    read: (r) => {
      const lufs = pick(r, ["integratedLufs", "lufs"]);
      return { decided: lufs === null ? "mixed" : `mixed to ${num(lufs, " LUFS")}`, numbers: { lufs: num(lufs, " LUFS"), truePeak: num(pick(r, ["truePeakDb", "truePeak"]), " dBTP"), lra: num(pick(r, ["lra"]), " LU") } };
    },
  },
  {
    module: "packaging (engine/src/packaging.mjs)",
    role: "packaging",
    file: "s7.md",
    read: () => ({ decided: "titles, description and thumbnail briefs written", numbers: {} }),
  },
  {
    module: "thumbnails (render/thumbnails.mjs)",
    role: "packaging",
    file: "report.thumbnails",
    fromReport: true,
    read: (r) => {
      const list = Array.isArray(r) ? r : [];
      return { decided: list.length ? `${list.length} thumbnail(s) rendered` : "no thumbnail rendered", numbers: { thumbnails: list.length } };
    },
  },
  {
    module: "judge (engine/src/film-judge.mjs)",
    role: "judge",
    file: "judge.json",
    read: (r) => {
      const score = pick(r, ["score"]);
      return { decided: score === null ? "not judged" : `scored ${score}/100`, numbers: { score: score ?? "", gaps: Array.isArray(r?.gaps) ? r.gaps.length : "" } };
    },
  },
];

/**
 * Build the record. `files` holds each stage's parsed report (missing or null = the stage did not run);
 * `report` is the film's own report; `judge` is the judge record; `reasons` overrides a stage's reason.
 * @param {{ film?: string, at?: string, files?: Record<string, any>, report?: any, judge?: any, reasons?: Record<string, string> }} [o]
 * @returns {WhoWorked}
 */
export function buildWhoWorked(o = {}) {
  const files = o.files ?? {};
  const have = (/** @type {string} */ file, /** @type {boolean} */ fromReport) => (fromReport ? o.report?.[file.slice("report.".length)] : files[file]);
  /** @type {WorkRow[]} */
  const rows = [];
  for (const stage of FILM_CREW) {
    const judgeSource = stage.file === "judge.json" ? o.judge : undefined;
    const report = judgeSource ?? have(stage.file, Boolean(stage.fromReport));
    const present = report !== null && report !== undefined && !(typeof report === "object" && Object.keys(report).length === 0);
    if (!present) {
      rows.push({ module: stage.module, role: stage.role, ran: false, decided: "did not run", numbers: {}, why: o.reasons?.[stage.module] ?? `${stage.fromReport ? "the film report carries no" : "no"} ${stage.file.replace("report.", "")} for this film` });
      continue;
    }
    const read = stage.read(report);
    rows.push({ module: stage.module, role: stage.role, ran: true, decided: read.decided, numbers: read.numbers });
  }
  return {
    film: String(o.film ?? ""),
    at: String(o.at ?? new Date().toISOString()),
    ran: rows.filter((r) => r.ran).length,
    notRun: rows.filter((r) => !r.ran).length,
    rows,
  };
}

/**
 * The record as the table every ROUND-N.md shows.
 * @param {WhoWorked} doc
 * @returns {string}
 */
export function whoWorkedTable(doc) {
  const lines = [`| module | role | ran | what it decided | numbers |`, `|---|---|---|---|---|`];
  for (const r of doc?.rows ?? []) {
    const numbers = Object.entries(r.numbers).filter(([, v]) => v !== "" && v !== null && v !== undefined).map(([k, v]) => `${k} ${v}`).join(", ");
    const decided = r.ran ? r.decided : `did not run — ${r.why ?? "no reason recorded"}`;
    lines.push(`| ${r.module} | ${r.role} | ${r.ran ? "yes" : "**no**"} | ${decided.replace(/\|/g, "/")} | ${numbers || "-"} |`);
  }
  lines.push("", `${doc?.ran ?? 0} module(s) ran, ${doc?.notRun ?? 0} did not run on this film.`);
  return lines.join("\n");
}

/**
 * A row for a module that is not on the film path at all (an unmerged or unreachable module), so the
 * record names it instead of omitting it.
 * @param {{ module: string, role: string, why: string }} o
 * @returns {WorkRow}
 */
export function notOnPath(o) {
  return { module: o.module, role: o.role, ran: false, decided: "did not run", numbers: {}, why: o.why };
}

#!/usr/bin/env node
/**
 * Platform state in one command (ULTIMATE-MASTER.md §2.7, task M1): main commit, open PRs with CI, the last 5 films
 * and their 13-dimension scorecards (read from the finish job log), each dimension against its §3.3 bar, the switches
 * and key names, the topic banks' size and age, the drawing-fate summary (when A1 exists), the claim ledger's
 * unverified claims, and the unticked work per lane in docs/ULTIMATE-MASTER.md. No model, no new measurement.
 *
 *   node scripts/platform-state.mjs --print   print only (no file written)
 *   node scripts/platform-state.mjs           also write docs/STATE.md (and the workflow step summary when set)
 *
 * Reads the public GitHub API (a token read the finish logs; GITHUB_TOKEN / GH_TOKEN), the Worker's /api/health
 * (key names present or not, never a value) and the public bank manifests. Pure parsers are exported and tested.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BANK_TOPICS, bankManifestUrl } from "../engine/src/topic-banks.mjs";

export const SITE = "https://ai-x-com.sayedmuntasim3.workers.dev";
export const PASS_BAR = 8;
export const MASTER = "docs/ULTIMATE-MASTER.md";
export const WORKFLOW = ".github/workflows/voice-film.yml";

/** The 13 dimensions and the §3.3 bar each is measured against (8 = the pass bar, 10 = the winners' top quarter). */
export const BARS = Object.freeze([
  { id: "thumbnail", rule: "subject ≥40%, 1-4 words, 3 different ideas" },
  { id: "title", rule: "3 different formulas, ≤70 chars, not false" },
  { id: "hook", rule: "real event ≤5s, first number ≤11s, title+stake ≤15s, critic ≥8" },
  { id: "retention", rule: "open question ≥70% of time, no 600s without a reveal" },
  { id: "script", rule: "0 unanswered questions, right story turns" },
  { id: "pictures", rule: "distinct ≥90%, line match ≥0.30, said thing ≥80% at 0.5s" },
  { id: "animation", rule: "drawings 35-55% of time, plan ≥90% on screen" },
  { id: "motion", rule: "still ≤6s, ≥90% shots move" },
  { id: "grade", rule: "colour cast 0, no brightness jumps" },
  { id: "sound", rule: "clear voice, no clipping, about -14 LUFS" },
  { id: "sync", rule: "said thing ≥80% at 0.5s, cuts/cards ≥95% at 0.3s" },
  { id: "safety", rule: "0 fact errors, every claim in the ledger" },
  { id: "packaging", rule: "complete kit, AI disclosure, full credits" },
]);

/** The four switches the master names, with how to read them. */
export const SWITCH_NOTES = Object.freeze({
  ZUPONA_OUTSIDE: "free outside AI on; turned off for self-tests after the daily limit",
  ZUPONA_ILLUSTRATE: "AI illustration on; off when ZUPONA_OUTSIDE=off",
  ZUPONA_LIBRARY_PICTURES: "owner Drive library; off unless set to on",
  SELFTEST_FULL_PER_DAY: "self-tests a UTC day with every free tool; repository variable, default 3",
});

/** Key names /api/health reports as present or absent (booleans only; never a value). */
export const KEY_NAMES = Object.freeze(["claude", "gemini", "pexels", "pixabay", "youtube", "smithsonian", "github", "githubToken", "localBrain", "searxng", "storage", "workflow", "illustration"]);

const LANES = { "লেন ১": "1 measures and lead", "লেন ২": "2 story brain and pictures", "লেন ৩": "3 animation and motion", "লেন ৪": "4 hook, script, thumbnail, sound, truth, packaging" };
const round1 = (/** @type {number} */ n) => Math.round(n * 10) / 10;

/** Strip the Actions log prefix from a line: "job<TAB>step<TAB>2026-...Z " or just "2026-...Z ". @param {string} line */
export function stripLogPrefix(line) {
  return String(line)
    .replace(/^\uFEFF/, "")
    .replace(/\x1B\[[0-9;]*[A-Za-z]/g, "")
    .replace(/^.*?\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z ?/, "")
    .replace(/\r$/, "");
}

/**
 * Read the 13-dimension scorecard from a finish job log. The log carries the lines the step prints
 * ("Not Ready: 7.9/10", "Without house-rule scores: 7.4/10 ...", "- thumbnail: 7.5/10 (...)"); the step summary carries
 * the markdown table. Both forms are read. Returns the last "### Scorecard" block with at least one dimension.
 * @param {string} text @returns {{ verdict: string | null, withoutHouseRules: number | null, scores: Record<string, number | null> } | null}
 */
export function parseScorecardLog(text) {
  const raw = String(text ?? "");
  let at = raw.lastIndexOf("### Scorecard");
  while (at >= 0) {
    const lines = raw.slice(at).split("\n").map(stripLogPrefix).slice(0, 120);
    /** @type {Record<string, number | null>} */
    const scores = {};
    let verdict = null, withoutHouseRules = null, inTable = false, started = false;
    for (const line of lines) {
      const t = line.trim();
      if (!t || t === "### Scorecard") continue;
      const w = /Without house-rule scores:\s*([\d.]+)\/10/.exec(t);
      if (w) { withoutHouseRules = Number(w[1]); started = true; continue; }
      if (/^\|\s*Dimension\s*\|\s*Score\s*\|/i.test(t)) { inTable = true; started = true; continue; }
      if (inTable) {
        if (!t.startsWith("|")) { if (Object.keys(scores).length) break; continue; }
        const row = /^\|\s*([a-z]+)\s*\|\s*([^|]+?)\s*\|/.exec(t);
        if (row && BARS.some((b) => b.id === row[1])) {
          const m = /^([\d.]+)\/10/.exec(row[2].trim());
          scores[row[1]] = m ? Number(m[1]) : null;
        }
        continue;
      }
      const row = /^-\s*([a-z]+)\s*:\s*(.+)$/.exec(t);
      if (row && BARS.some((b) => b.id === row[1])) {
        const m = /^([\d.]+)\/10/.exec(row[2].trim());
        scores[row[1]] = m ? Number(m[1]) : null;
        started = true;
        continue;
      }
      if (/^#\s+\S/.test(t)) { verdict ??= t.replace(/^#\s+/, ""); started = true; continue; }
      if (!started && verdict === null && !t.startsWith("|") && !t.startsWith("- ")) verdict = t;
    }
    if (Object.keys(scores).length) return { verdict, withoutHouseRules, scores };
    at = at > 0 ? raw.lastIndexOf("### Scorecard", at - 1) : -1;
  }
  return null;
}

/** Each dimension's score against the pass bar, biggest gap first; unmeasured last. @param {Record<string, number | null>} scores */
export function gapRows(scores) {
  const rows = BARS.map((b, i) => {
    const score = scores?.[b.id] ?? null;
    return { id: b.id, rule: b.rule, score, gap: score === null ? null : round1(PASS_BAR - score), i };
  });
  return rows.sort((a, b) => (a.gap === null && b.gap === null ? a.i - b.i : a.gap === null ? 1 : b.gap === null ? -1 : b.gap - a.gap || a.i - b.i));
}

/** Unticked and ticked work per lane in the master file, with the first unticked task of each lane. @param {string} text */
export function taskCounts(text) {
  /** @type {Record<string, { title: string, open: number, done: number, next: string | null }>} */
  const out = {};
  for (const [key, title] of Object.entries(LANES)) out[key] = { title, open: 0, done: 0, next: null };
  for (const line of String(text ?? "").split("\n")) {
    const m = /^- \[([ xX])\]\s+\*\*([^*]+)\*\*\s*\((লেন [১২৩৪])/.exec(line);
    if (!m) continue;
    const lane = out[m[3]];
    if (!lane) continue;
    if (m[1] === " ") { lane.open += 1; lane.next ??= m[2]; }
    else lane.done += 1;
  }
  return out;
}

/** ZUPONA_* switches found in the film workflow, with the default value written beside them. @param {string} workflowText */
export function switchDefaults(workflowText) {
  const text = String(workflowText ?? "");
  /** @type {Map<string, string>} */
  const found = new Map();
  for (const m of text.matchAll(/\$\{(ZUPONA_[A-Z0-9_]+):-([^}]*)\}/g)) if (!found.has(m[1])) found.set(m[1], m[2]);
  for (const m of text.matchAll(/\b(ZUPONA_[A-Z0-9_]+)=/g)) if (!found.has(m[1])) found.set(m[1], m[1] === "ZUPONA_OUTSIDE" ? "on" : "not set (off unless set)");
  const selftest = /vars\.SELFTEST_FULL_PER_DAY\s*\|\|\s*'([^']*)'/.exec(text);
  if (selftest) found.set("SELFTEST_FULL_PER_DAY", selftest[1]);
  const order = ["ZUPONA_OUTSIDE", "ZUPONA_ILLUSTRATE", "ZUPONA_LIBRARY_PICTURES", "SELFTEST_FULL_PER_DAY"];
  return [...found].sort((a, b) => (order.indexOf(a[0]) + 99 * (order.indexOf(a[0]) < 0) - order.indexOf(b[0]) - 99 * (order.indexOf(b[0]) < 0)) || a[0].localeCompare(b[0])).map(([name, def]) => ({ name, def, note: SWITCH_NOTES[name] ?? "" }));
}

/** Count states in a film fate record (A1). @param {any} fate */
export function fateCounts(fate) {
  const items = Array.isArray(fate?.shots) ? fate.shots : Array.isArray(fate?.items) ? fate.items : Array.isArray(fate) ? fate : [];
  /** @type {Record<string, number>} */
  const counts = {};
  for (const it of items) {
    const state = String(it?.state ?? it?.fate ?? it?.status ?? "unknown");
    counts[state] = (counts[state] ?? 0) + 1;
  }
  return { total: items.length, counts };
}

/** Claim ledger summary: checked, needs review, and the unverified claims. @param {any} c */
export function claimSummary(c) {
  const claims = Array.isArray(c?.claims) ? c.claims : [];
  return { checked: Number(c?.checked ?? claims.length), needsReview: Number(c?.needsReview ?? claims.filter((/** @type {any} */ x) => x?.state === "needs-review").length), unverified: claims.filter((/** @type {any} */ x) => x?.state === "needs-review") };
}

/** Download a run's claim-ledger.json from its `voice-<id>` artifact when present (only in Actions, where a token and unzip exist). */
async function artifactClaims(io, runId) {
  if (!io.token) return null;
  try {
    const list = await github(io)(`/actions/runs/${runId}/artifacts?per_page=100`);
    const arts = (list?.artifacts ?? []).filter((/** @type {any} */ a) => /^voice-[0-9a-f-]{8,40}$/i.test(String(a?.name ?? "")));
    for (const art of arts) {
      const claims = await claimsFromArtifact(io, art, runId);
      if (claims) return claims;
    }
    return null;
  } catch { return null; }
}

/** Read claim-ledger.json from one artifact zip, or null. */
async function claimsFromArtifact(io, art, runId) {
  if (!art) return null;
  const res = await io.fetch(`https://api.github.com/repos/${io.repo}/actions/artifacts/${art.id}/zip`, { headers: { accept: "application/vnd.github+json", authorization: `Bearer ${io.token}` }, redirect: "follow" });
  if (!res.ok) return null;
  const file = join(tmpdir(), `state-artifact-${runId}-${art.id}.zip`);
  writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  try {
    const entry = execFileSync("unzip", ["-Z1", file], { encoding: "utf8", maxBuffer: 4 << 20 }).split("\n").find((n) => n.endsWith("claim-ledger.json"));
    if (!entry) return null;
    const text = execFileSync("unzip", ["-p", file, entry], { encoding: "utf8", maxBuffer: 64 << 20 });
    return claimSummary(JSON.parse(text));
  } finally { try { unlinkSync(file); } catch { /* already gone */ } }
}

const daysAgo = (/** @type {string | null | undefined} */ iso, /** @type {Date} */ now) => {
  const t = Date.parse(String(iso ?? ""));
  return Number.isFinite(t) ? Math.max(0, Math.floor((now.getTime() - t) / 86400000)) : null;
};

/** @param {{ repo: string, token: string, fetch: typeof fetch }} io */
function github(io) {
  const headers = { accept: "application/vnd.github+json", ...(io.token ? { authorization: `Bearer ${io.token}` } : {}) };
  return async (/** @type {string} */ path) => {
    try {
      const res = await io.fetch(`https://api.github.com/repos/${io.repo}${path}`, { headers, redirect: "follow" });
      if (!res.ok) return null;
      return path.endsWith("/logs") ? res.text() : res.json();
    } catch { return null; }
  };
}

/** `/api/health` key presence from the Worker, no values stored. @param {typeof fetch} f @param {string} site */
export async function healthKeys(f, site = SITE) {
  try {
    const res = await f(`${site}/api/health`);
    if (!res.ok) return null;
    const h = await res.json();
    /** @type {Record<string, boolean | null>} */
    const out = {};
    for (const k of KEY_NAMES) out[k] = k in h ? Boolean(h[k]) : null;
    return out;
  } catch { return null; }
}

/** @param {any} data */
export function renderState(data) {
  const now = data.now ?? new Date();
  const L = [];
  L.push("# Platform state", "", `Built ${now.toISOString()} by \`scripts/platform-state.mjs\` (no model; numbers read, not guessed).`, "");
  L.push("## Main", "", `- ${data.main?.short ?? "?"} ${data.main?.subject ?? ""} ${data.main?.date ? `(${data.main.date})` : ""}`.trim(), "");

  L.push(`## Open PRs: ${data.prs?.length ?? 0}`, "");
  if (!data.prs?.length) L.push(data.prsError ? `- not readable (${data.prsError})` : "- none");
  for (const pr of (data.prs ?? []).slice(0, 40)) L.push(`- #${pr.number} [${pr.ci}] ${pr.title}`);
  if ((data.prs?.length ?? 0) > 40) L.push(`- ... ${data.prs.length - 40} more`);
  L.push("");

  L.push("## Last 5 films (scorecard from the finish job log)", "");
  if (!data.films?.length) L.push(`- none readable${data.token ? "" : " (no GitHub token in this run: job logs need one)"}`);
  for (const f of data.films ?? []) {
    L.push(`### Run ${f.id}: ${f.title} (${f.conclusion ?? "?"}, ${String(f.createdAt ?? "").slice(0, 10)})`, "");
    const sc = f.scorecard;
    L.push(`- verdict: ${sc.verdict ?? "?"}${sc.withoutHouseRules != null ? `; without house-rule scores ${sc.withoutHouseRules}/10` : ""}`);
    const order = BARS.map((b) => `${b.id} ${sc.scores[b.id] ?? "n/m"}`).join(", ");
    L.push(`- ${order}`, "");
  }

  const latest = data.films?.[0]?.scorecard?.scores;
  L.push(`## Latest scorecard against the §3.3 bar (pass = ${PASS_BAR}${latest ? `, run ${data.films[0].id}` : ", no scorecard readable"})`, "");
  if (latest) {
    L.push("| dimension | score | gap to 8 | bar (§3.3) |", "|---|---|---|---|");
    for (const r of gapRows(latest)) L.push(`| ${r.id} | ${r.score ?? "not measured"} | ${r.gap === null ? "—" : r.gap > 0 ? `-${r.gap}` : `+${Math.abs(r.gap)}`} | ${r.rule} |`);
  } else L.push("- no scorecard found in the last film runs");
  L.push("");

  L.push("## Switches (names and defaults; no values)", "");
  for (const s of data.switches ?? []) L.push(`- ${s.name}: default ${s.def}${s.note ? ` — ${s.note}` : ""}`);
  L.push("");
  L.push("## Keys on the studio (/api/health, present or not)", "");
  L.push(data.keys ? `- ${Object.entries(data.keys).map(([k, v]) => `${k}: ${v === null ? "not reported" : v ? "yes" : "no"}`).join(", ")}` : "- /api/health not reachable", "");

  L.push("## Topic banks (Worker manifest: assets, built date, age)", "");
  const banks = data.banks ?? [];
  const total = banks.reduce((/** @type {number} */ n, /** @type {any} */ b) => n + (b.count ?? 0), 0);
  L.push(`- ${banks.length} topics, ${total} assets in total`, "");
  for (const b of banks) L.push(`- ${b.id}: ${b.count ?? "?"} assets, built ${b.builtAt ? String(b.builtAt).slice(0, 10) : "?"}${b.ageDays != null ? ` (${b.ageDays} day${b.ageDays === 1 ? "" : "s"} ago)` : ""}${b.error ? ` — ${b.error}` : ""}`);
  L.push("");

  L.push("## Drawing fate (A1)", "");
  L.push(data.fate ? `- ${data.fate.total} planned items: ${Object.entries(data.fate.counts).map(([k, v]) => `${k} ${v}`).join(", ") || "none"}` : "- A1 not built yet (no film-fate module or film.fate.json): no fate counts", "");

  L.push("## Claim ledger", "");
  if (data.claims) {
    L.push(`- ${data.claims.checked} claims, ${data.claims.needsReview} need review`);
    for (const c of (data.claims.unverified ?? []).slice(0, 5)) L.push(`  - ${c.at ?? "?"}s ${c.kind}: ${String(c.claim ?? "").slice(0, 100)}`);
  } else L.push("- not read (no local claim-ledger.json, and the latest film's artifact had none or could not be downloaded)", "");
  L.push("");

  L.push("## Unticked work per lane (docs/ULTIMATE-MASTER.md)", "");
  for (const [key, lane] of Object.entries(data.tasks ?? {})) L.push(`- ${key} (${lane.title}): ${lane.open} open, ${lane.done} done${lane.next ? `; next: ${lane.next}` : ""}`);
  if (data.cycleOpen != null) L.push(`- from the quality loop: ${data.cycleOpen} open`);
  L.push("");
  return L.join("\n");
}

async function main() {
  const print = process.argv.includes("--print");
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || "";
  const repo = process.env.GITHUB_REPOSITORY || "sayedmuntasim3-cmd/ai.x.com";
  const site = process.env.SITE || SITE;
  const now = new Date();
  const io = { repo, token, fetch };
  const gh = github(io);

  let main = null;
  try {
    const short = execFileSync("git", ["rev-parse", "--short", "HEAD"], { encoding: "utf8" }).trim();
    const [date, subject] = execFileSync("git", ["log", "-1", "--format=%cI|%s"], { encoding: "utf8" }).trim().split("|");
    main = { short, date, subject };
  } catch { main = null; }

  const pulls = await gh("/pulls?state=open&per_page=100");
  const prsError = Array.isArray(pulls) ? null : token ? "GitHub API refused the PR list" : "GitHub API refused or rate-limited (no token in this run)";
  const prs = await Promise.all((Array.isArray(pulls) ? pulls : []).map(async (/** @type {any} */ p) => {
    const checks = await gh(`/commits/${p.head?.sha}/check-runs?per_page=50`);
    const runs = Array.isArray(checks?.check_runs) ? checks.check_runs : [];
    const ci = !runs.length ? "no CI" : runs.some((/** @type {any} */ c) => ["failure", "timed_out", "cancelled", "startup_failure"].includes(c.conclusion)) ? "fail" : runs.some((/** @type {any} */ c) => c.status !== "completed") ? "pending" : "pass";
    return { number: Number(p.number), title: String(p.title ?? ""), ci };
  }));
  prs.sort((a, b) => b.number - a.number);

  const runsList = (await gh("/actions/workflows/voice-film.yml/runs?per_page=25"))?.workflow_runs ?? [];
  /** @type {any[]} */
  const films = [];
  for (const run of runsList) {
    if (films.length >= 5) break;
    if (run.status !== "completed") continue;
    const jobs = (await gh(`/actions/runs/${run.id}/jobs?per_page=100`))?.jobs ?? [];
    const finish = jobs.find((/** @type {any} */ j) => j.name === "finish");
    if (!finish || ["skipped", "cancelled"].includes(finish.conclusion)) continue;
    const log = token ? await gh(`/actions/jobs/${finish.id}/logs`) : null;
    const scorecard = log ? parseScorecardLog(log) : null;
    if (!scorecard) continue;
    films.push({ id: run.id, title: run.display_title ?? run.name ?? "", conclusion: run.conclusion, createdAt: run.created_at, scorecard });
  }

  /** @type {any[]} */
  const banks = await Promise.all(BANK_TOPICS.map(async (/** @type {any} */ t) => {
    try {
      const res = await fetch(bankManifestUrl(t.id, site));
      if (!res.ok) return { id: t.id, count: null, builtAt: null, ageDays: null, error: `HTTP ${res.status}` };
      const m = await res.json();
      const count = Array.isArray(m?.assets) ? m.assets.length : Array.isArray(m?.items) ? m.items.length : null;
      return { id: t.id, count, builtAt: m?.builtAt ?? null, ageDays: daysAgo(m?.builtAt, now), error: count === null ? "no assets list" : undefined };
    } catch (e) { return { id: t.id, count: null, builtAt: null, ageDays: null, error: "fetch failed" }; }
  }));

  let fate = null;
  for (const p of ["out/film.fate.json", "run/film.fate.json"]) if (existsSync(p)) { try { fate = fateCounts(JSON.parse(readFileSync(p, "utf8"))); break; } catch { /* keep looking */ } }

  let claims = null;
  for (const p of ["out/claim-ledger.json", "run/claim-ledger.json"]) if (existsSync(p)) {
    try { claims = claimSummary(JSON.parse(readFileSync(p, "utf8"))); break; } catch { /* keep looking */ }
  }
  if (!claims && films.length) claims = await artifactClaims(io, films[0].id);

  const masterText = existsSync(MASTER) ? readFileSync(MASTER, "utf8") : "";
  const tasks = taskCounts(masterText);
  const cycle = /### চক্র থেকে আসা কাজ[^\n]*\n([\s\S]*?)(?:\n---|\n## )/.exec(masterText)?.[1] ?? "";
  const cycleOpen = (cycle.match(/^- \[ \]/gm) ?? []).length;

  const data = {
    now, token, main, prs, prsError, films, switches: switchDefaults(existsSync(WORKFLOW) ? readFileSync(WORKFLOW, "utf8") : ""),
    keys: await healthKeys(fetch, site), banks, fate, claims, tasks, cycleOpen,
  };
  const md = renderState(data);
  console.log(md);
  if (print) return;
  mkdirSync("docs", { recursive: true });
  writeFileSync("docs/STATE.md", md);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${md}\n`);
}

if (process.argv[1] && process.argv[1].endsWith("platform-state.mjs")) {
  main().catch((e) => { console.error(e instanceof Error ? e.stack : e); process.exit(1); });
}

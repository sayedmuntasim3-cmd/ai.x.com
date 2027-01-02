#!/usr/bin/env node
/**
 * The daily "Gemini watches winning films" job (free: the Worker's own Gemini key, 20 requests a day per model).
 *
 *   node local/youtube-watch.mjs            watch up to 15 new films, recompute the medians, rewrite
 *                                           engine/src/watch-measured.mjs (+ the studio copy) and docs/research/YOUTUBE_WATCH_MEASURED.md
 *   node local/youtube-watch.mjs --print    only print the next candidates (no network)
 *
 * Auth to the Worker: GitHub's OIDC token of youtube-watch.yml (no stored secret), or STUDIO_TOKEN in the environment.
 * Candidates: 1M+ English rows of docs/research/data/*.json, best channels first. A 429 from the Worker ends the day.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { MIX_KINDS, summarizeMix, measuredModuleText, summarizeWatches, targetsFromSummary, MIN_FILMS_FOR_TARGETS, summarizeHooks, bestHooks, hookTargetsFromSummary, MIN_HOOKS_FOR_TARGETS } from "../engine/src/youtube-watch.mjs";

export const DAILY_MAX = 15;
export const AUDIENCE = "zupona-youtube-watch";
/** Best channels first (the owner's list), then everything else by views. */
export const CHANNEL_ORDER = Object.freeze(["Plainly Difficult", "Storified", "ColdFusion", "Real Engineering", "Practical Engineering", "Wendover Productions", "Documentary Overload"]);

/** A title that is plainly English: mostly ASCII letters, no other script. @param {string} t */
/** Titles about money, not engineering (the niche is fixed: Engineering Disasters & Megaprojects). */
export const OFF_NICHE = /\b(ftx|ponzi|bank(s|ing)?|fraud|bitcoin|crypto|stocks?|ipo|investors?|billion|profits?|economy|economic|netflix|evergrande|scandal)\b/i;

export const looksEnglish = (t) => {
  const letters = [...String(t)].filter((c) => /\p{L}/u.test(c));
  return letters.length >= 8 && letters.filter((c) => /[A-Za-z]/.test(c)).length / letters.length >= 0.95;
};

/**
 * The next films to watch: 1M+ views, English title, 8 to 45 minutes, not watched yet, best channels first.
 * @param {any[]} rows rows with id, title, views, durationSeconds and channel or channelTitle
 * @param {Set<string>} watched @param {number} max
 */
export function pickCandidates(rows, watched, max = DAILY_MAX) {
  /** @type {Map<string, any>} */ const byId = new Map();
  for (const r of rows) {
    const channel = r.channel ?? r.channelTitle ?? "";
    if (!r?.id || watched.has(r.id) || byId.has(r.id)) continue;
    if (!(r.views >= 1_000_000) || !(r.durationSeconds >= 480 && r.durationSeconds <= 2700) || !looksEnglish(r.title) || OFF_NICHE.test(r.title)) continue;
    byId.set(r.id, { id: r.id, title: r.title, channel, views: r.views, durationSeconds: r.durationSeconds });
  }
  const rank = (/** @type {string} */ c) => { const i = CHANNEL_ORDER.indexOf(c); return i < 0 ? CHANNEL_ORDER.length : i; };
  return [...byId.values()].sort((a, b) => rank(a.channel) - rank(b.channel) || b.views - a.views).slice(0, max);
}

/**
 * One day's requests, one request each, never more than `max` in all (the same 15-a-day budget): first the hook anatomy
 * of films watched already and not yet hooked (a film is never watched twice), then each new film and its hook.
 * @param {{ watched: Iterable<string>, hooked: Iterable<string>, candidates: { id: string }[], max?: number }} o
 * @returns {{ kind: "hook" | "watch", id: string }[]}
 */
export function planDaily({ watched, hooked, candidates, max = DAILY_MAX }) {
  const hookedSet = new Set(hooked);
  /** @type {{ kind: "hook" | "watch", id: string }[]} */
  const queue = [...watched].filter((id) => !hookedSet.has(id)).sort().map((id) => ({ kind: /** @type {const} */ ("hook"), id }));
  for (const c of candidates) { queue.push({ kind: "watch", id: c.id }); if (!hookedSet.has(c.id)) queue.push({ kind: "hook", id: c.id }); }
  return queue.slice(0, max);
}

/**
 * The hook records that may feed the winners' medians: only films in the watched list. Research also asks for the
 * opening of films that missed (hits against misses), and those must never move the targets.
 * @param {any[]} hooks @param {any[]} watches
 */
export function winnersHooks(hooks, watches) {
  const won = new Set(watches.map((w) => w.videoId));
  return hooks.filter((h) => won.has(h.videoId));
}

/** The hook anatomy section of the markdown (W16). @param {any} hook summarizeHooks result @param {any[]} best */
export function hookMarkdown(hook, best) {
  if (!hook?.n) return ["", "## Hook anatomy: the first 60 seconds [measured]", "", "No hook measured yet (the daily run adds up to 15 requests; films already watched are hooked first).", ""].join("\n");
  const sec = (/** @type {string} */ k) => (hook.at[k].median === null ? "n/a" : `${hook.at[k].median} s (in ${pct(hook.at[k].found)} of films)`);
  return [
    "", `## Hook anatomy: the first 60 seconds [measured in ${hook.n} films]`, "",
    `Gemini watched only the first 75 s of each film, once (cached under research/youtube-hook/). Targets apply from ${MIN_HOOKS_FOR_TARGETS} films on; they feed \`engine/src/film-recipe.mjs\`, the one recipe the planner and the judge share.`, "",
    "| On screen at | Most common [measured] | Share of films |", "|---|---|---|",
    ...hook.windows.map((/** @type {any} */ w) => `| ${w.from}-${w.to} s | ${w.visual ?? "n/a"} | ${pct(w.share)} |`), "",
    "| Moment [measured] | Median |", "|---|---|",
    `| Opens on the film's own climax (cold open) | ${pct(hook.coldOpenClimaxShare)} of films |`,
    `| Picture cuts in the first 30 s (25th / median / 75th) | ${hook.cutsFirst30.p25} / ${hook.cutsFirst30.median} / ${hook.cutsFirst30.p75} |`,
    `| Music first heard | ${sec("musicStartsAtSec")} |`, `| First sound effect | ${sec("firstSfxAtSec")} |`, `| First map, diagram or animation | ${sec("firstMapAtSec")} |`,
    `| First real footage | ${sec("firstRealFootageAtSec")} |`, `| The title's promise first paid | ${sec("titlePromisePaidAtSec")} |`, `| First re-hook | ${sec("firstRehookAtSec")} |`,
    "", `Hook targets in force: ${hook.n >= MIN_HOOKS_FOR_TARGETS ? "\`\`\`" + JSON.stringify(hookTargetsFromSummary(hook)) + "\`\`\`" : `none yet (${hook.n} of ${MIN_HOOKS_FOR_TARGETS} hooks)`}`,
    "", "### The 5 best hooks (my ranking: opens on the climax, cuts fast, pays the title early, re-hooks inside the minute, music early)", "",
    "| Video id | Score | Cold open on climax | Cuts in 30 s | Title paid at | Re-hook at | Music at | Opens with |", "|---|---|---|---|---|---|---|---|",
    ...best.map((b) => `| ${b.videoId} | ${b.score} | ${b.coldOpenIsClimax ? "yes" : "no"} | ${b.cutsFirst30} | ${b.titlePromisePaidAtSec ?? "-"} s | ${b.firstRehookAtSec ?? "-"} s | ${b.musicStartsAtSec ?? "-"} s | ${String(b.opens).replace(/\|/g, "/")} |`), "",
  ].join("\n");
}

const pct = (/** @type {number | null} */ v) => (v === null ? "n/a" : `${Math.round(v * 100)}%`);
/** The measured numbers as a markdown table, every line tagged measured. @param {ReturnType<typeof summarizeWatches>} s @param {any[]} records */
export function measuredMarkdown(s, records, hook = null, best = []) {
  const rows = [...records].sort((a, b) => a.videoId.localeCompare(b.videoId)).map((r) => `| ${r.videoId} | ${Math.round(r.lengthSeconds / 60)} min | ${Math.round(r.wordsPerMinute)} | ${r.avgShotSeconds.toFixed(1)} | ${r.firstNumberAtSec}s | ${r.firstStakeAtSec}s | ${pct(r.shares.mapsDiagramsAnimation)} | ${r.revealsSec.length} |`);
  return [
    "# What Gemini measured by watching winning films [measured]",
    "",
    `Written by \`local/youtube-watch.mjs\` (daily). Gemini watched **${s.n}** films (video input, public YouTube URLs). The platform uses these numbers as targets only from ${MIN_FILMS_FOR_TARGETS} films on (\`engine/src/watch-measured.mjs\`). These are the model's counts, not exact frame counts: use them as medians, not as law.`,
    "",
    "| Measure [measured] | Number |", "|---|---|",
    `| Films watched | ${s.n} |`,
    `| Length, median | ${s.lengthMinutes} min |`,
    `| Words per minute (25th / median / 75th) | ${s.wpm.p25} / ${s.wpm.median} / ${s.wpm.p75} |`,
    `| Seconds per shot (25th / median / 75th) | ${s.shotSeconds.p25} / ${s.shotSeconds.median} / ${s.shotSeconds.p75} |`,
    `| First number spoken at, median | ${s.firstNumberAtSec} s |`,
    `| First stake clear at, median | ${s.firstStakeAtSec} s |`,
    `| Maps, diagrams, animation share (25th / median / 75th) | ${pct(s.graphicsShare.p25)} / ${pct(s.graphicsShare.median)} / ${pct(s.graphicsShare.p75)} |`,
    `| Share of footage: archive / on-screen text / talking heads / stock | ${pct(s.shares.archive)} / ${pct(s.shares.onScreenText)} / ${pct(s.shares.talkingHeads)} / ${pct(s.shares.stock)} |`,
    `| Gap between chapter turns, median | ${s.chapterGapSeconds} s |`,
    `| Gap between reveals, median | ${s.revealGapSeconds} s |`,
    `| First / last reveal at (share of the length) | ${pct(s.firstRevealAtFraction)} / ${pct(s.lastRevealAtFraction)} |`,
    "", `Targets in force: ${s.n >= MIN_FILMS_FOR_TARGETS ? "```" + JSON.stringify(targetsFromSummary(s)) + "```" : `none yet (${s.n} of ${MIN_FILMS_FOR_TARGETS} films)`}`,
    "", "## Per film", "", "| Video id | Length | wpm | s/shot | First number | First stake | Graphics | Reveals |", "|---|---|---|---|---|---|---|---|", ...rows, "",
    hookMarkdown(hook, best),
  ].join("\n");
}

/**
 * Headers for the Worker. GitHub's identity token lives about five minutes and one run takes longer, so it is asked again
 * after `maxAgeMs` (31 Dec: requests late in the run answered 401 and the day's films were never written).
 * @param {{ token?: string, fetchToken: () => Promise<string>, now?: () => number, maxAgeMs?: number }} o
 */
export function freshHeaders({ token, fetchToken, now = Date.now, maxAgeMs = 120_000 }) {
  let held = "", at = 0;
  return async () => {
    if (!token && (!held || now() - at >= maxAgeMs)) { held = await fetchToken(); at = now(); }
    return { authorization: `Bearer ${token || held}`, "content-type": "application/json" };
  };
}

async function oidc() {
  const url = process.env.ACTIONS_ID_TOKEN_REQUEST_URL, bearer = process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
  if (!url || !bearer) return "";
  const res = await fetch(`${url}&audience=${AUDIENCE}`, { headers: { authorization: `Bearer ${bearer}` } });
  return res.ok ? String((await res.json())?.value ?? "") : "";
}

/**
 * The visual mix of top disaster films (19 Dec): what kind of picture fills their time (B&W archive, colorized archive, real
 * footage, realistic recreation, stock, maps and globe zooms, 3D). Kept apart from the daily watch so its quota is not spent.
 */
export const MIX_FILMS = Object.freeze(["zRM2AnwNY20", "GbB3vFfiaVU", "fH2MtMByP10", "sYFbyZBvnlU", "lkikVAcRjNk", "ZVgiR9yIcGo", "AFXLZ7FEJc4", "Cb9uqlr7b4Q"]);

/** @param {any[]} records */
export function mixMarkdown(records) {
  const s = summarizeMix(records);
  const pct = (/** @type {number | null} */ x) => (x === null || x === undefined ? "-" : `${Math.round(x * 100)}%`);
  const head = MIX_KINDS.map(([k]) => k);
  return [
    "# What kind of picture fills top disaster films [measured by Gemini watching them]", "",
    `Written by \`node local/youtube-watch.mjs --mix\`. Films: ${s.films}. Shares of running time, the model's estimate per film; medians first.`, "",
    "| Kind | Median share |", "|---|---|", ...head.map((k) => `| ${k} | ${pct(/** @type {any} */ (s)[k])} |`), "",
    "## Per film", "", `| Video | ${head.join(" | ")} | Look | Places |`, `|---|${head.map(() => "---").join("|")}|---|---|`,
    ...records.map((r) => `| ${r.videoId} | ${head.map((k) => pct(r[k])).join(" | ")} | ${String(r.lookInOneLine ?? "").replace(/\|/g, "/")} | ${String(r.placeShots ?? "").replace(/\|/g, "/")} |`), "",
  ].join("\n");
}

async function mixMain(/** @type {string} */ site, /** @type {() => Promise<Record<string, string>>} */ headers) {
  const arg = process.argv[process.argv.indexOf("--mix") + 1];
  const ids = arg && !arg.startsWith("--") ? arg.split(",").map((x) => x.trim()).filter(Boolean) : [...MIX_FILMS];
  for (const id of ids) {
    const res = await fetch(`${site}/api/youtube-watch`, { method: "POST", headers: await headers(), body: JSON.stringify({ videoId: id, kind: "mix" }) });
    const body = await res.json().catch(() => ({}));
    if (res.status === 429) { console.log(`Quota used up; stopped (${body.error ?? ""}).`); break; }
    console.log(res.ok ? `mix ${id} ${body.cached ? "(cached)" : "ok"}` : `skipped mix ${id}: ${res.status} ${String(body.error ?? "").slice(0, 200)} ${JSON.stringify(body.problems ?? "").slice(0, 200)}`);
  }
  const all = await (await fetch(`${site}/api/youtube-watch?mix=1&all=1`, { headers: await headers() })).json().catch(() => ({}));
  const records = Array.isArray(all.records) ? all.records : [];
  mkdirSync("docs/research", { recursive: true });
  writeFileSync("docs/research/YOUTUBE_VISUAL_MIX.md", mixMarkdown(records));
  console.log(mixMarkdown(records));
}

/** How the films show people, places and time: `--study id1,id2,...` asks both question sets, slowly, then writes the raw answers. */
async function studyMain(/** @type {string} */ site, /** @type {() => Promise<Record<string, string>>} */ headers, /** @type {string[]} */ ids, /** @type {string} */ out) {
  for (const kind of ["show", "check"]) {
    for (const id of ids) {
      const res = await fetch(`${site}/api/youtube-watch`, { method: "POST", headers: await headers(), body: JSON.stringify({ videoId: id, kind }) });
      const body = await res.json().catch(() => ({}));
      console.log(`${kind} ${id} ${res.ok ? (body.cached ? "cached" : "ok") : `${res.status} ${String(body.error ?? "").slice(0, 160)}`}`);
      if (res.status === 429) break;
      if (!body.cached) await new Promise((r) => setTimeout(r, 30_000)); // the free tier also counts tokens per minute
    }
    const all = await (await fetch(`${site}/api/youtube-watch?study=${kind}&all=1`, { headers: await headers() })).json().catch(() => ({}));
    writeFileSync(`${out}/study-${kind}.json`, JSON.stringify(all.records ?? []));
  }
}

async function main() {
  const rows = ["docs/research/data/first-video-search-2026-11-28.json", "docs/research/data/engineering-reference-videos.json", "docs/research/data/watcher-deepwater.json"]
    .filter((f) => existsSync(f))
    .flatMap((f) => JSON.parse(readFileSync(f, "utf8")));
  const site = process.env.SITE || "https://ai-x-com.sayedmuntasim3.workers.dev";
  const headers = freshHeaders({ token: process.env.STUDIO_TOKEN, fetchToken: oidc });
  const at = process.argv.indexOf("--study");
  if (at > 0) { await studyMain(site, headers, process.argv[at + 1].split(","), process.argv[at + 2] ?? "."); return; }
  if (process.argv.includes("--mix")) { await mixMain(site, headers); return; }
  const printOnly = process.argv.includes("--print");
  const listed = printOnly ? { watched: [] } : await (await fetch(`${site}/api/youtube-watch`, { headers: await headers() })).json();
  if (!Array.isArray(listed.watched)) { console.error("The Worker did not list the watched films:", JSON.stringify(listed).slice(0, 200)); process.exit(1); }
  const hookList = printOnly ? { hooked: [] } : await (await fetch(`${site}/api/youtube-watch?hooks=1`, { headers: await headers() })).json().catch(() => ({}));
  const hooked = Array.isArray(hookList.hooked) ? hookList.hooked : [];
  const next = pickCandidates(rows, new Set(listed.watched));
  const queue = planDaily({ watched: listed.watched, hooked, candidates: next });
  if (printOnly) { console.log(queue.map((q) => `${q.kind}  ${q.id}  ${next.find((c) => c.id === q.id)?.title ?? ""}`).join("\n")); return; }
  let done = 0, failed = 0, stopped = listed.stoppedToday === true;
  for (const q of stopped ? [] : queue) {
    const res = await fetch(`${site}/api/youtube-watch`, { method: "POST", headers: await headers(), body: JSON.stringify({ videoId: q.id, ...(q.kind === "hook" ? { kind: "hook" } : {}) }) });
    const body = await res.json().catch(() => ({}));
    if (res.status === 429) { console.log(`Quota used up after ${done} requests; stopped for the day.`); stopped = true; break; }
    if (res.ok) { done++; console.log(`${q.kind} ${q.id} ${body.cached ? "(cached)" : "ok"}`); } else { failed++; console.log(`skipped ${q.kind} ${q.id}: ${res.status} ${body.error ?? ""}`.slice(0, 240)); if (failed >= 3 && !done) { console.log("Three failures in a row; stopping for today."); break; } }
  }
  const all = await (await fetch(`${site}/api/youtube-watch?all=1`, { headers: await headers() })).json();
  const records = Array.isArray(all.records) ? all.records : [];
  const summary = summarizeWatches(records);
  if (!summary.n) { console.log("No measured films yet; data files unchanged."); return; }
  const hooks = await (await fetch(`${site}/api/youtube-watch?hooks=all`, { headers: await headers() })).json().catch(() => ({}));
  const hookRecords = winnersHooks(Array.isArray(hooks.records) ? hooks.records : [], records);
  const hookSummary = summarizeHooks(hookRecords);
  const best = bestHooks(hookRecords, 5);
  writeFileSync("engine/src/watch-measured.mjs", measuredModuleText({ n: summary.n, updated: new Date().toISOString().slice(0, 10), summary, hook: hookSummary.n ? { summary: hookSummary, best } : null }));
  mkdirSync("public/studio/engine", { recursive: true });
  copyFileSync("engine/src/watch-measured.mjs", "public/studio/engine/watch-measured.mjs");
  writeFileSync("docs/research/YOUTUBE_WATCH_MEASURED.md", measuredMarkdown(summary, records, hookSummary, best));
  console.log(`Today: ${done} requests. Films measured: ${summary.n}, hooks measured: ${hookSummary.n}.`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(String(e?.message ?? e)); process.exit(1); });

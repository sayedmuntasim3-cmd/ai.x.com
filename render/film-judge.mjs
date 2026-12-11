#!/usr/bin/env node
/**
 * The reference judge on a real film (D1): upload the finished MP4 to Gemini's free Files API, ask the same
 * fixed question the platform asks about winning films (`engine/src/youtube-watch.mjs` schema), score the
 * answer against the winners' medians (`engine/src/film-judge.mjs`), save it with the film, and put our
 * contact sheet next to the closest winning film's numbers in one image.
 *
 *   node render/film-judge.mjs --film out/film.mp4 --report out/film.report.json \
 *        --out out/film.judge --sheet out/film.sheet-C1.jpg \
 *        --site https://ai-x-com.sayedmuntasim3.workers.dev --id <voice id> --ticket <runner ticket>
 *
 * Free: the Worker's own GEMINI_API_KEY (20 requests a day per model, one upload + one question + at most two
 * models). On a quota answer it stops for the day and says so; it never loops. Advisory: it never blocks a film
 * and nothing here lowers a gate. Exit 0 with a written reason when the judge could not run, so the film's
 * delivery is never affected.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { parseArgs } from "node:util";
import { CRAFT_TARGETS } from "../engine/src/craft-targets.mjs";
import { runFrameJudge } from "./frame-judge.mjs";
import { JUDGE_MODELS, JUDGE_PROMPT, JUDGE_SCHEMA, judgeFilm } from "../engine/src/film-judge.mjs";
import { validateWatch } from "../engine/src/youtube-watch.mjs";
import { run } from "./render-film.mjs";

const FILES = "https://generativelanguage.googleapis.com/v1beta/files";
const UPLOAD = "https://generativelanguage.googleapis.com/upload/v1beta/files";

/** A quota answer from any model stops the day (Gemini's free tier is per model per Pacific day). */
export const isQuota = (/** @type {number} */ status, /** @type {string} */ body) => status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(body);

/** The model's answer as JSON, with a code fence stripped if it ignored responseMimeType. @param {string} text */
export function answerJson(text) {
  const t = String(text ?? "").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try { return JSON.parse(t); } catch { return null; }
}

/** The pause before question number `i` about the film's state: 2 s, growing by half each time, never over 20 s. @param {number} i */
export const pollPause = (i) => Math.min(20_000, Math.round(2000 * 1.5 ** i));

/**
 * The fallback when the full judge cannot run (Gemini never finished reading the film, or its quota is used up):
 * the film's contact sheet (one frame a shot) goes through the free vision relay (worker/vision-pool.mjs behind
 * POST /api/voice/:id/vision) with a short question. It is not the winners' score, and the film's page says so:
 * it is a plain read of the pictures, so no film goes out with no judging at all.
 * @param {{ sheet: string, site: string, id: string, ticket: string, why?: string, fetch?: typeof fetch }} o
 * @returns {Promise<{ text: string, model: string } | null>}
 */
export async function sheetOnlyJudge(o) {
  const get = o.fetch ?? fetch;
  const question = "This is a contact sheet of a finished documentary about an engineering disaster or megaproject: one frame per shot, each tile labelled with its shot id. In at most four short sentences: (1) do the pictures show the story or are many of them off-topic, (2) are any tiles black, a text card, a TV logo or a visible repeat, (3) what is the single biggest weakness a viewer would notice?";
  const image = `data:image/jpeg;base64,${readFileSync(o.sheet).toString("base64")}`;
  const res = await get(`${o.site}/api/voice/${o.id}/vision?ticket=${encodeURIComponent(o.ticket)}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question, image }) }).catch(() => null);
  if (!res?.ok) return null;
  const body = await res.json().catch(() => null);
  const text = String(body?.text ?? "").trim();
  return text ? { text: text.slice(0, 1200), model: String(body?.model ?? "free vision") } : null;
}

/**
 * Upload a local film to Gemini's Files API and wait until it is ACTIVE.
 * Gemini reads a long film for minutes (a 20-minute film stayed PROCESSING past the old 2-minute wait and was never
 * judged, 4 Dec 2026): the wait is now up to `waitMs` (12 minutes), with a growing pause between the questions.
 * @param {{ apiKey: string, file: string, fetch?: typeof fetch, sleep?: (ms: number) => Promise<void>, waitMs?: number }} o
 * @returns {Promise<{ uri: string, name: string, mimeType: string }>}
 */
export async function uploadFilm({ apiKey, file, fetch: f = fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), waitMs = 12 * 60_000 }) {
  const bytes = statSync(file).size;
  const start = await f(`${UPLOAD}?uploadType=resumable&key=${encodeURIComponent(apiKey)}`, {
    method: "POST",
    headers: {
      "x-goog-upload-protocol": "resumable",
      "x-goog-upload-command": "start",
      "x-goog-upload-header-content-length": String(bytes),
      "x-goog-upload-header-content-type": "video/mp4",
      "content-type": "application/json",
    },
    body: JSON.stringify({ file: { display_name: basename(file) } }),
  });
  if (!start.ok) throw new Error(`Gemini refused the upload (${start.status}): ${(await start.text()).slice(0, 200)}`);
  const url = start.headers.get("x-goog-upload-url");
  if (!url) throw new Error("Gemini did not return an upload URL.");
  const put = await f(url, {
    method: "POST",
    headers: { "x-goog-upload-offset": "0", "x-goog-upload-command": "upload, finalize", "content-length": String(bytes) },
    body: readFileSync(file),
  });
  const sent = await put.json().catch(() => null);
  if (!put.ok || !sent?.file?.name) throw new Error(`Gemini did not take the film (${put.status}): ${JSON.stringify(sent).slice(0, 200)}`);
  const name = String(sent.file.name);
  let waited = 0;
  for (let i = 0; waited <= waitMs; i += 1) {
    const got = await f(`${FILES}/${name}?key=${encodeURIComponent(apiKey)}`);
    const info = got.ok ? await got.json() : null;
    const state = String(info?.state ?? "");
    if (state === "ACTIVE") return { uri: String(info.uri ?? sent.file.uri), name, mimeType: String(info.mimeType ?? "video/mp4") };
    if (state === "FAILED") throw new Error("Gemini could not read this film (state FAILED).");
    const pause = pollPause(i);
    await sleep(pause);
    waited += pause;
  }
  throw new Error(`Gemini never finished reading the film (still PROCESSING after ${Math.round(waitMs / 60_000)} minutes).`);
}

/** The question, for a film already uploaded. @param {{ uri: string, mimeType: string }} file */
export function judgeRequest(file) {
  return {
    contents: [{ role: "user", parts: [{ fileData: { fileUri: file.uri, mimeType: file.mimeType } }, { text: JUDGE_PROMPT }] }],
    generationConfig: { temperature: 0, responseMimeType: "application/json", responseSchema: JUDGE_SCHEMA },
  };
}

/**
 * The closest winning film to ours: same length of shot and similar graphics share. Only watched films count.
 * @param {any[]} records stored watch records
 * @param {any} watch our validated measurements
 */
export function pickNearest(records, watch) {
  const ok = (records ?? []).filter((r) => r && validateWatch(r).ok);
  if (!ok.length) return null;
  const dist = (/** @type {any} */ r) => Math.abs(Math.log((r.avgShotSeconds + 0.1) / (watch.avgShotSeconds + 0.1))) + Math.abs((r.shares?.mapsDiagramsAnimation ?? 0) - (watch.shares?.mapsDiagramsAnimation ?? 0));
  return [...ok].sort((a, b) => dist(a) - dist(b))[0] ?? null;
}

/**
 * The right-hand panel of the side-by-side picture: what the closest winner did, in short lines.
 * @param {{ ours: any, top: any, score: number, gaps: any[], medians: any }} o
 */
export function panelLines({ ours, top, score, gaps, medians }) {
  const pct = (/** @type {number | null} */ v) => (typeof v === "number" ? `${Math.round(v * 100)}%` : "—");
  const lines = [
    `OUR FILM   score ${score}/100`,
    `shots ${ours.avgShotSeconds} s   graphics ${pct(ours.shares?.mapsDiagramsAnimation)}   first number ${ours.firstNumberAtSec} s`,
    "",
    `CLOSEST WINNER  ${top?.videoId ?? "—"}`,
    `shots ${top?.avgShotSeconds ?? "—"} s   graphics ${pct(top?.shares?.mapsDiagramsAnimation)}   words/min ${top?.wordsPerMinute ?? "—"}`,
    `first number ${top?.firstNumberAtSec ?? "—"} s   chapters ${(top?.chapterTurnsSec ?? []).length}`,
    "",
    `THE WINNERS' MEDIANS  (${medians?.films ?? 0} films)`,
    `shots ${medians?.shotSeconds?.value ?? "—"} s   graphics ${pct(medians?.graphicsShare?.value)}   first number ${medians?.firstNumberAtSec?.value ?? "—"} s`,
    "",
    "BIGGEST GAPS",
    ...(gaps.length ? gaps.slice(0, 3).map((g, i) => `${i + 1}. ${String(g.text?.en ?? g.id).slice(0, 92)}`) : ["none in the judge's checks"]),
  ];
  return lines;
}

/**
 * Draw the side-by-side: our contact sheet on the left, the panel on the right.
 * @param {{ sheet: string, out: string, lines: string[], ffmpeg?: string, font?: string | null, workDir?: string }} o
 */
export async function composeSideBySide(o) {
  const ffmpeg = o.ffmpeg ?? "ffmpeg";
  const height = 720;
  const panelWidth = 900;
  const work = o.workDir ?? join(dirname(o.out), ".judge-image");
  mkdirSync(work, { recursive: true });
  const font = o.font ?? ["/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "render/assets/fonts/Inter-Bold.ttf", "assets/fonts/Inter-Bold.ttf"].find((f) => existsSync(f));
  if (!font) throw new Error("No font found for the panel (fonts-dejavu-core installs DejaVuSans-Bold.ttf).");
  const esc = (/** @type {string} */ p) => p.replace(/\\/g, "/").replace(/:/g, "\\:").replace(/'/g, "\\'");
  const filters = o.lines.map((line, i) => {
    const file = join(work, `line-${String(i).padStart(2, "0")}.txt`);
    writeFileSync(file, line);
    const bold = i === 0 || /^CLOSEST WINNER|^THE WINNERS|^BIGGEST/.test(line);
    return `drawtext=expansion=none:fontfile='${esc(font)}':textfile='${esc(file)}':fontcolor=${bold ? "0xFFFFFF" : "0xC9C6BC"}:fontsize=${bold ? 30 : 24}:x=48:y=${48 + i * 44}`;
  });
  const panel = join(work, "panel.jpg");
  await run(ffmpeg, ["-v", "error", "-y", "-f", "lavfi", "-i", `color=c=0x111111:s=${panelWidth}x${height}`, "-vf", filters.join(","), "-frames:v", "1", "-q:v", "3", panel]);
  const ours = join(work, "ours.jpg");
  await run(ffmpeg, ["-v", "error", "-y", "-i", o.sheet, "-vf", `scale=-2:${height}:force_original_aspect_ratio=decrease,pad=iw:${height}:0:(oh-ih)/2:color=0x111111`, "-frames:v", "1", "-q:v", "3", ours]);
  // Both halves are exactly `height` tall, so hstack pairs them without a rescale.
  await run(ffmpeg, ["-v", "error", "-y", "-i", ours, "-i", panel, "-filter_complex", "hstack=inputs=2", "-frames:v", "1", "-q:v", "3", o.out.replace(/\.jpg$/i, "") + ".part.jpg"]);
  renameSync(o.out.replace(/\.jpg$/i, "") + ".part.jpg", o.out);
  return o.out;
}

/** The judge as markdown, for the run summary and the artifact. @param {any} judge */
export function judgeMarkdown(judge) {
  return [
    `# Reference judge: ${judge.score}/100`,
    "",
    `Watched by ${judge.model} at ${judge.at}. Judged against the best films in this niche (${judge.targets?.films ?? 0} measured): every number below is that film's measure and the winners' median (or our craft floor where too few were measured).`,
    "",
    "| Check | Earned | Value | Target |",
    "|---|---|---|---|",
    ...judge.checks.map((/** @type {any} */ c) => `| ${c.label} | ${c.earned === null ? "not measured" : `${c.earned}/${c.max}`} | ${c.value ?? "—"} ${c.unit} | ${c.target ?? "—"} |`),
    "",
    "## The biggest gaps",
    ...(judge.gaps.length ? judge.gaps.map((/** @type {any} */ g, /** @type {number} */ i) => `${i + 1}. ${g.text.en} — stage \`${g.stage}\`, file \`${g.file}\``) : ["- none in the judge's checks"]),
    "",
    judge.points.possible < 100 ? `${100 - judge.points.possible} point(s) could not be measured and are left out of the score.` : "Every check was measurable.",
    "",
  ].join("\n");
}

/** @param {{ site: string, id: string, ticket: string, fetch?: typeof fetch }} c @param {string} path */
const endpoint = (c, path) => `${c.site}/api/voice/${c.id}${path}?ticket=${encodeURIComponent(c.ticket)}`;

async function main() {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: {
      film: { type: "string" }, report: { type: "string" }, out: { type: "string" }, sheet: { type: "string" },
      site: { type: "string" }, id: { type: "string" }, ticket: { type: "string" }, run: { type: "string" }, ffmpeg: { type: "string" }, "no-upload": { type: "boolean" },
    },
  });
  if (!values.film) { console.error("Usage: node render/film-judge.mjs --film out/film.mp4 [--report out/film.report.json] [--out out/film.judge] [--sheet out/film.sheet-C1.jpg] [--site SITE --id ID --ticket T]"); process.exit(2); }
  const outBase = values.out ?? values.film.replace(/\.mp4$/i, ".judge");
  // W14: the frame judge needs no key and no model, so it runs first and whatever Gemini does after; it never stops the film.
  try { await runFrameJudge({ film: values.film, run: values.run ?? "run", site: values.site, id: values.id, ticket: values.ticket }); }
  catch (e) { console.log(`::warning::The frame judge did not run: ${String(/** @type {any} */ (e)?.message ?? e).slice(0, 200)}. The film is unaffected.`); }
  mkdirSync(dirname(outBase), { recursive: true });
  /** A written reason is better than a silent failure: the film is unaffected either way. */
  const skip = async (/** @type {string} */ why) => {
    writeFileSync(`${outBase}.skipped.json`, JSON.stringify({ at: new Date().toISOString(), why }, null, 1));
    console.log(`::warning::The reference judge did not run: ${why}. The film is delivered and unaffected.`);
    // Never silent: the contact sheet is still read by the free vision path, and the film's checklist says which judge ran.
    if (values.sheet && existsSync(values.sheet) && values.site && values.id && values.ticket) {
      const seen = await sheetOnlyJudge({ sheet: values.sheet, site: values.site, id: values.id, ticket: values.ticket, why }).catch(() => null);
      if (seen) {
        writeFileSync(`${outBase}.sheet.json`, JSON.stringify({ at: new Date().toISOString(), via: "contact sheet, free vision", because: why, ...seen }, null, 1));
        console.log(`The contact sheet was judged instead (${seen.model}): ${seen.text}`);
      } else console.log("::warning::The contact sheet could not be read by the free vision path either; the film's checklist names the reason.");
    }
  };
  const apiKey = String(process.env.GEMINI_API_KEY ?? "").trim();
  if (!apiKey) return await skip("no GEMINI_API_KEY on this runner (add it under Settings > Secrets and variables > Actions)");

  const report = values.report && existsSync(values.report) ? JSON.parse(readFileSync(values.report, "utf8")) : null;
  const models = String(process.env.JUDGE_MODELS ?? "").split(",").map((m) => m.trim()).filter(Boolean);
  const tryModels = models.length ? models : JUDGE_MODELS;
  let file;
  try {
    file = await uploadFilm({ apiKey, file: values.film });
    console.log(`uploaded ${basename(values.film)} (${Math.round(statSync(values.film).size / 1048576)} MB) as ${file.name}`);
  } catch (e) {
    return await skip(String(e instanceof Error ? e.message : e));
  }
  let watch = null;
  let model = "";
  let last = "";
  for (const m of tryModels) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify(judgeRequest(file)),
    });
    const text = await res.text();
    if (isQuota(res.status, text)) { last = `${m}: quota`; continue; }
    if (res.status === 404) { last = `${m}: not available`; continue; }
    if (!res.ok) { last = `${m}: ${res.status} ${text.replace(/\s+/g, " ").slice(0, 160)}`; continue; }
    const body = JSON.parse(text);
    const raw = answerJson(body.candidates?.[0]?.content?.parts?.map((/** @type {any} */ p) => p.text ?? "").join("") ?? "");
    if (!raw) { last = `${m}: no JSON answer`; continue; }
    const checked = validateWatch(raw);
    if (!checked.ok) {
      writeFileSync(`${outBase}.raw.json`, JSON.stringify(raw, null, 1));
      last = `${m}: the answer failed its check (${checked.errors.slice(0, 3).join("; ")})`;
      continue;
    }
    watch = checked.value;
    model = m;
    break;
  }
  fetch(`${FILES}/${file.name}?key=${encodeURIComponent(apiKey)}`, { method: "DELETE" }).catch(() => {});
  if (!watch) return await skip(/quota/.test(last) ? "Gemini's daily quota ran out; no more judging today (the judge never loops)" : `no model could judge the film (${last})`);

  // The craft ledger's targets (the niche's best films, measured weekly): the "behind the best by X" lines.
  const judged = judgeFilm({ watch, report, craft: CRAFT_TARGETS });
  const judge = { ...judged, filmId: values.id ?? basename(values.film), model, at: new Date().toISOString(), watch };
  writeFileSync(`${outBase}.json`, JSON.stringify(judge, null, 1));
  writeFileSync(`${outBase}.md`, judgeMarkdown(judge));
  console.log(judgeMarkdown(judge));
  if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, `${judgeMarkdown(judge)}\n`, { flag: "a" });

  if (values["no-upload"] || !values.site || !values.id || !values.ticket) { console.log("(judge written locally; not sent to the studio)"); return; }
  const c = { site: values.site, id: values.id, ticket: values.ticket };
  const saved = await fetch(endpoint(c, "/judge"), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ score: judge.score, outOf: 100, at: judge.at, model: judge.model, gaps: judge.gaps, checks: judge.checks, watch: judge.watch, targets: judge.targets }) }).catch(() => null);
  if (!saved?.ok) console.log(`::warning::The judge was written but the studio did not take it (${saved?.status ?? "no answer"}).`);

  // The side-by-side picture: our contact sheet beside the closest winner's numbers (Gemini's text description;
  // YouTube's storyboard images are not reachable from a runner without the player's own call).
  if (!values.sheet || !existsSync(values.sheet)) { console.log("(no contact sheet at hand: the side-by-side picture is skipped)"); return; }
  const ref = await fetch(endpoint(c, "/reference")).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const top = pickNearest(ref?.records ?? [], watch);
  const image = `${outBase}.side-by-side.jpg`;
  try {
    await composeSideBySide({ sheet: values.sheet, out: image, lines: panelLines({ ours: watch, top, score: judge.score ?? 0, gaps: judge.gaps, medians: judge.targets }), ffmpeg: values.ffmpeg });
  } catch (e) {
    console.log(`::warning::The side-by-side picture could not be drawn: ${e instanceof Error ? e.message : e}`);
    return;
  }
  const up = await fetch(endpoint(c, "/judge/image"), { method: "PUT", headers: { "content-type": "image/jpeg" }, body: readFileSync(image) }).catch(() => null);
  if (!up?.ok) console.log(`::warning::The side-by-side picture was drawn but not saved with the film (${up?.status ?? "no answer"}).`);
  else console.log(`side by side saved beside ${basename(values.film)} (closest winner: ${top?.videoId ?? "none measured yet"})`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e instanceof Error ? e.message : String(e)); process.exit(1); });

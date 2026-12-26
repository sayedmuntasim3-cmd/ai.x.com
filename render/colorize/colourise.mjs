/**
 * Colour the film's black-and-white archive photographs, once, on the one plan (render-chunked.yml "canon" job).
 *
 * Why: the 8 top engineering-disaster films the platform measured show colourised or modern-looking archive, and
 * 1% black-and-white (engine/src/viral-patterns.mjs, thenNow); the owner asked for vivid present-day pictures.
 * 68 of the 80 Teton pack pictures are black-and-white 1976 scans.
 *
 * How: render/colorize/colourise.py runs our own copy of DDColor (open model, Apache-2.0, pinned code and weights)
 * on the CPU. Each coloured picture is saved next to the plan (plan/colour/<hash>.jpg), the shot keeps its original
 * url (credits and licences stay the source's) and gets `colour` (the file) and `colourised: true`. The parts and the
 * join read the plan folder, so they draw the coloured file (colourFetch). The first shot of each run of coloured
 * shots says so in its small source line ("COLOURISED"), as honest archive films do.
 *
 * Off with ZUPONA_COLOURISE=off. When python, torch or the model is missing, nothing changes and the log says why.
 */
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isCommentCard } from "../comment-cards.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
/** Seconds for all pictures of one film (about 4 s each on a 4-core runner). */
export const COLOUR_BUDGET = 1200;
export const LABEL = "COLOURISED";

/** @param {string} url */
export const colourFile = (url) => createHash("sha256").update(String(url)).digest("hex").slice(0, 16) + ".jpg";

/** A picture whose greys are its data: colour painted on a radar or infrared image, a chart or a map says something false. */
export const KEEP_GREY = /\b(radar|sar|terrasar(-x)?|infrared|thermal|aster|sonar|x-?ray|seismo\w*|chart|diagram|map)\b/i;

/** A still photograph shot of the plan (a drawn comment card is not one: its grey text came out purple). @param {any} v */
const isStill = (v) => v && v.type === "clip" && v.still && typeof v.url === "string" && v.url && !isCommentCard(v) && !KEEP_GREY.test(String(v.sourceTitle ?? ""));

/**
 * Run colourise.py on jobs. @param {{src: string, dst: string}[]} jobs @param {{ python?: string, budget?: number, work: string, log: (l: string) => void }} o
 * @returns {Promise<any>}
 */
export async function runColourise(jobs, o) {
  const jf = join(o.work, "colour-jobs.json");
  const rf = join(o.work, "colour-result.json");
  writeFileSync(jf, JSON.stringify(jobs));
  const py = o.python ?? process.env.ZUPONA_PYTHON ?? "python3";
  const code = await new Promise((done) => {
    const p = spawn(py, [join(HERE, "colourise.py"), "--jobs", jf, "--out", rf, "--budget", String(o.budget ?? COLOUR_BUDGET)], { stdio: ["ignore", "inherit", "pipe"] });
    let err = "";
    p.stderr.on("data", (d) => { err += d; if (err.length > 4000) err = err.slice(-4000); });
    const kill = setTimeout(() => p.kill("SIGKILL"), ((o.budget ?? COLOUR_BUDGET) + 600) * 1000);
    p.on("error", (e) => { clearTimeout(kill); done({ code: -1, err: String(e) }); });
    p.on("close", (c) => { clearTimeout(kill); done({ code: c, err }); });
  });
  const c = /** @type {{code: number|null, err: string}} */ (code);
  if (c.err.trim()) for (const line of c.err.trim().split("\n").slice(-6)) o.log(`Colour: ${line.slice(0, 200)}`);
  if (!existsSync(rf)) throw new Error(`colourise.py stopped (exit ${c.code})`);
  return JSON.parse(readFileSync(rf, "utf8"));
}

/**
 * Colour the plan's black-and-white stills. Pictures already coloured for this plan (the file is there) are reused,
 * so the join's repair rounds, which write the plan again, keep them without python.
 * @param {{ video: any[] }} t
 * @param {{ dir: string, fetch: (url: string) => Promise<string>, log: (l: string) => void, work: string, run?: typeof runColourise, budget?: number }} o
 */
export async function colourisePlan(t, o) {
  const report = { stills: 0, coloured: 0, reused: 0, grey: 0, colour: 0, pages: 0, failed: 0, calmed: 0, seconds: 0, why: "" };
  if (process.env.ZUPONA_COLOURISE === "off") { report.why = "off (ZUPONA_COLOURISE=off)"; return report; }
  // Inside the test runner the real model never runs unless a test hands its own runner (or asks for it).
  if (process.env.NODE_TEST_CONTEXT && !o.run && process.env.ZUPONA_COLOURISE !== "on") { report.why = "off in tests"; return report; }
  const stills = t.video.filter(isStill);
  const urls = [...new Set(stills.map((v) => v.url))];
  report.stills = urls.length;
  if (!urls.length) return report;
  mkdirSync(o.dir, { recursive: true });
  mkdirSync(o.work, { recursive: true });
  // Pictures checked earlier for this plan and found in colour (or pages) are not fetched again.
  const checkedFile = join(o.dir, "checked.json");
  /** @type {Record<string, string>} */
  const checked = existsSync(checkedFile) ? JSON.parse(readFileSync(checkedFile, "utf8")) : {};
  /** @type {Map<string, string>} */
  const done = new Map();
  /** @type {{src: string, dst: string, url: string}[]} */
  const jobs = [];
  for (const url of urls) {
    const dst = join(o.dir, colourFile(url));
    if (existsSync(dst)) { done.set(url, dst); report.reused += 1; continue; }
    if (checked[url]) continue;
    try { jobs.push({ src: await o.fetch(url), dst, url }); } catch { /* the part will meet the same failure and use its spare */ }
  }
  if (jobs.length) {
    const t0 = Date.now();
    try {
      const res = await (o.run ?? runColourise)(jobs.map(({ src, dst }) => ({ src, dst })), { work: o.work, log: o.log, budget: o.budget });
      for (const r of res.results ?? []) {
        const job = jobs.find((j) => j.dst === r.dst);
        if (!job) continue;
        if (r.coloured && existsSync(r.dst)) { done.set(job.url, r.dst); report.coloured += 1; if (r.pink) report.calmed += 1; }
        else if (!r.grey) { report.colour += 1; checked[job.url] = "colour"; }
        else if (/page/.test(String(r.why))) { report.pages += 1; checked[job.url] = "page"; }
        else { report.failed += 1; report.why = report.why || String(r.why ?? ""); }
        if (r.grey) report.grey += 1;
      }
    } catch (e) {
      report.failed += jobs.length;
      report.why = String(e instanceof Error ? e.message : e).slice(0, 200);
    }
    report.seconds = Math.round((Date.now() - t0) / 1000);
    writeFileSync(checkedFile, JSON.stringify(checked));
  }
  // Mark the shots; the first of each run of coloured shots says so in its source line.
  let prev = false;
  for (const v of t.video) {
    const file = isStill(v) ? done.get(v.url) : undefined;
    if (file) {
      v.colour = file;
      v.colourised = true;
      if (!prev && !String(v.chip ?? "").includes(LABEL)) v.chip = v.chip ? `${v.chip} · ${LABEL}` : LABEL;
    }
    // Text cards and drawn graphics between two coloured photographs do not restart the label.
    if (v.type === "clip") prev = Boolean(file);
  }
  const shots = t.video.filter((v) => v.colourised).length;
  o.log(`Colour: ${report.coloured + report.reused} of ${report.stills} archive photographs in colour (${report.coloured} coloured now in ${report.seconds} s, ${report.calmed} of them came out pink and were calmed, ${report.reused} kept from the plan), ${shots} shots; already in colour ${report.colour}, pages left alone ${report.pages}${report.failed ? `, not coloured ${report.failed} (${report.why})` : ""}.`);
  return { ...report, shots };
}

/**
 * A shot that was given another picture drops the old one's colouring and its label (the new one was drawn grey under
 * "COLOURISED"); a picture held from a coloured shot brings that shot's colouring with it.
 * @param {any} v the shot @param {any} [from] the shot whose picture it now holds
 */
export function recolour(v, from) {
  delete v.colour;
  delete v.colourised;
  if (typeof v.chip === "string") {
    v.chip = v.chip.split(" · ").filter((x) => x !== LABEL).join(" · ");
    if (!v.chip) delete v.chip;
  }
  if (from?.colourised) Object.assign(v, { colour: from.colour, colourised: true, chip: v.chip ? `${v.chip} · ${LABEL}` : LABEL });
}

/**
 * The parts' and the join's picture fetch: a still that was coloured on the plan is drawn from its coloured file.
 * @param {{ video: any[] }} t @param {(url: string) => Promise<string>} fetch
 */
export function colourFetch(t, fetch) {
  /** @type {Map<string, string>} */
  const byUrl = new Map();
  for (const v of t.video) if (v.colour && typeof v.url === "string" && existsSync(resolve(v.colour))) byUrl.set(v.url, resolve(v.colour));
  if (!byUrl.size) return fetch;
  return (/** @type {string} */ url) => (byUrl.has(url) ? Promise.resolve(/** @type {string} */ (byUrl.get(url))) : fetch(url));
}

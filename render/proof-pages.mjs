/**
 * Proof on screen, the document half (winning edge 1, research/WINNING-EDGES.md, 20 Dec 2026): when the narrator states a
 * hard fact (a number, a finding, a cause), the film shows the page of the official report that says it, the line lit
 * like a highlighter. Top disaster channels say "investigators found" over stock footage; this film shows the finding.
 *
 * Only public-domain records are used: U.S. Government documents on the Internet Archive (their federal collections), or
 * items whose own licence is public domain. The page's text and the position of every line come from the archive's own
 * OCR file (<id>_djvu.xml), so no model reads anything: a spoken line is matched to the page line that shares its words
 * and its number. The highlight and a source line ("Source: <report>, p. 12") are drawn into the picture, so the proof
 * reaches the screen whatever the renderer does. The pages go to run/own/ through placement.json (render/own-place.mjs),
 * the folder every render part already reads. Nothing here ever stops a film: no match, no page.
 *
 *   node render/proof-pages.mjs --run run --pictures run/own [--topic "Teton Dam"] [--words run/words.json]
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { subjectOf } from "../engine/src/picture-ladder.mjs";
import { PLACEMENT_FILE, planShots } from "./own-place.mjs";

export const PROOF = Object.freeze({ maxPages: 4, spacingSeconds: 90, minShared: 4, items: 3, maxXmlBytes: 40_000_000, width: 1920, height: 1080 });

/** Federal collections on the Internet Archive: U.S. Government works, public domain. */
const PD_COLLECTIONS = ["usgovernmentdocuments", "fedlink", "governmentpublications", "us_government_documents", "usgsdocuments"];
const STOP = new Set("the a an and or of in on at to for from with by as is was were be been are it its this that these those their his her they them he she we you not no but if then than so such into over under about after before during while when where which who what how why also very just only more most some any all each every had has have would could should will shall may might can did does done".split(" "));

/** Content words, lower case, a number kept whole ("1976", "80,000" -> "80000"). @param {string} text */
export function proofWords(text) {
  return String(text ?? "").toLowerCase().replace(/(\d),(\d{3})/g, "$1$2").replace(/[^a-z0-9.\s-]/g, " ").split(/\s+/).map((w) => w.replace(/^[.-]+|[.-]+$/g, "")).filter((w) => (w.length > 2 || /^\d+$/.test(w)) && !STOP.has(w));
}

/** A line worth proving: it states a number, a finding or a cause. @param {string} text */
export function isClaim(text) {
  const t = String(text ?? "").trim();
  // A question is a hook, not a statement: "Why build a dam that failed the first time it held water?" (selftest=teton run
  // 50652310380 put an eyewitness page on it because the words dam, water, first and time were on that page).
  if (/\?\s*$/.test(t)) return false;
  return /\d/.test(t) || /\b(found|finding|concluded|conclusion|report(?:ed)?|investigat\w*|panel|inquiry|commission|cause[ds]?|because|failed|failure|design(?:ed)?|warn(?:ed|ing)?)\b/i.test(t);
}

/**
 * The pages of an archive OCR file (<id>_djvu.xml): each page's size and its lines with their boxes (pixels of the page scan).
 * @param {string} xml
 * @returns {{ index: number, width: number, height: number, lines: { text: string, box: { x1: number, y1: number, x2: number, y2: number } }[] }[]}
 */
export function parseDjvuXml(xml) {
  const pages = [];
  let index = 0;
  for (const obj of String(xml ?? "").matchAll(/<OBJECT\b([^>]*)>([\s\S]*?)<\/OBJECT>/g)) {
    const width = Number(/width="(\d+)"/.exec(obj[1])?.[1]) || 0, height = Number(/height="(\d+)"/.exec(obj[1])?.[1]) || 0;
    const lines = [];
    for (const line of obj[2].matchAll(/<LINE>([\s\S]*?)<\/LINE>/g)) {
      const words = [...line[1].matchAll(/<WORD\s+coords="(\d+),(\d+),(\d+),(\d+)[^"]*"[^>]*>([\s\S]*?)<\/WORD>/g)];
      if (!words.length) continue;
      // djvu coords: left, bottom, right, top (top-left origin, so bottom > top).
      const box = { x1: Math.min(...words.map((w) => Number(w[1]))), y1: Math.min(...words.map((w) => Number(w[4]))), x2: Math.max(...words.map((w) => Number(w[3]))), y2: Math.max(...words.map((w) => Number(w[2]))) };
      const text = words.map((w) => w[5].replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'")).join(" ");
      lines.push({ text, box });
    }
    pages.push({ index, width, height, lines });
    index += 1;
  }
  return pages;
}

/** Words on more than a fifth of a report's pages (and on at least 3): the report's own vocabulary. @param {ReturnType<typeof parseDjvuXml>} pages */
export function commonWords(pages) {
  /** @type {Map<string, number>} */
  const df = new Map();
  for (const p of pages) for (const w of new Set(proofWords(p.lines.map((l) => l.text).join(" ")))) df.set(w, (df.get(w) ?? 0) + 1);
  const limit = Math.max(3, pages.length * 0.2);
  return new Set([...df].filter(([w, n]) => n > limit && !/^\d+$/.test(w)).map(([w]) => w));
}

/**
 * The page lines that say what the narrator says: two neighbouring lines read as one passage, scored by the content words
 * they share with the spoken line; a number the narrator says must be on the page. Best first.
 * @param {string} said @param {ReturnType<typeof parseDjvuXml>} pages @param {{ minShared?: number }} [o]
 * @returns {{ page: number, shared: number, numbers: number, box: { x1: number, y1: number, x2: number, y2: number }, text: string } | null}
 */
export function matchClaim(said, pages, o = {}) {
  // Words on many pages of the report (dam, water, reservoir, the subject's name) prove nothing: only the rarer words the
  // narrator says count, and they must be at least half of what the narrator says (run 50652310380: "70 miles downstream ...
  // American Falls reservoir" was matched to a page about the reservoir's elevation on June 5).
  const common = commonWords(pages);
  const want = new Set(proofWords(said).filter((w) => /^\d+$/.test(w) || !common.has(w)));
  const nums = [...want].filter((w) => /^\d+$/.test(w) && w.length >= 2);
  const half = Math.ceil(want.size * 0.5);
  let best = null;
  for (const p of pages) {
    for (let i = 0; i < p.lines.length; i += 1) {
      const pair = [p.lines[i], p.lines[i + 1]].filter(Boolean);
      const have = new Set(proofWords(pair.map((l) => l.text).join(" ")));
      const shared = [...want].filter((w) => have.has(w)).length;
      const numbers = nums.filter((n) => have.has(n)).length;
      if (nums.length && !numbers) continue;
      // A number said and found on the page is strong evidence: three shared words then suffice.
      if (shared < Math.max(numbers ? 3 : o.minShared ?? PROOF.minShared, half)) continue;
      const score = shared + numbers * 2;
      if (!best || score > best.shared + best.numbers * 2) {
        best = { page: p.index, shared, numbers, text: pair.map((l) => l.text).join(" ").slice(0, 300), box: { x1: Math.min(...pair.map((l) => l.box.x1)), y1: Math.min(...pair.map((l) => l.box.y1)), x2: Math.max(...pair.map((l) => l.box.x2)), y2: Math.max(...pair.map((l) => l.box.y2)) } };
      }
    }
  }
  return best;
}

/**
 * Which shots get a proof page: claim lines that match a page, best first, at most `maxPages`, never two within
 * `spacingSeconds` (a document every few seconds stops being proof and becomes a slideshow).
 * @param {{ id: string, text: string, start: number }[]} shots @param {ReturnType<typeof parseDjvuXml>} pages @param {Partial<typeof PROOF>} [o]
 */
export function chooseProofs(shots, pages, o = {}) {
  const max = o.maxPages ?? PROOF.maxPages, gap = o.spacingSeconds ?? PROOF.spacingSeconds;
  const found = shots.filter((s) => isClaim(s.text)).map((s) => ({ shot: s, match: matchClaim(s.text, pages, o) })).filter((x) => x.match);
  found.sort((a, b) => (b.match?.shared ?? 0) + (b.match?.numbers ?? 0) * 2 - ((a.match?.shared ?? 0) + (a.match?.numbers ?? 0) * 2));
  /** @type {typeof found} */
  const out = [];
  for (const f of found) {
    if (out.length >= max) break;
    if (out.some((x) => Math.abs(x.shot.start - f.shot.start) < gap)) continue;
    out.push(f);
  }
  return out.sort((a, b) => a.shot.start - b.shot.start);
}

/**
 * The 16:9 window of the page around the matched passage (in page pixels), and the passage's box inside it, as fractions.
 * @param {{ width: number, height: number }} page @param {{ x1: number, y1: number, x2: number, y2: number }} box
 */
export function proofFrame(page, box) {
  const w = page.width, h = Math.min(page.height, Math.round(page.width * 9 / 16));
  const mid = (box.y1 + box.y2) / 2;
  const y = Math.max(0, Math.min(page.height - h, Math.round(mid - h * 0.45)));
  const pad = Math.round(w * 0.006);
  return { crop: { x: 0, y, w, h }, mark: { x: Math.max(0, (box.x1 - pad) / w), y: Math.max(0, (box.y1 - pad - y) / h), w: Math.min(1, (box.x2 - box.x1 + 2 * pad) / w), h: Math.min(1, (box.y2 - box.y1 + 2 * pad) / h) } };
}

/** Is this archive item a public-domain record we may show? @param {any} meta archive.org metadata */
export function publicDomain(meta) {
  const m = meta?.metadata ?? meta ?? {};
  const cols = [].concat(m.collection ?? []).map(String);
  const lic = String(m.licenseurl ?? "");
  const rights = String(m.rights ?? "");
  if (/creativecommons\.org\/(licenses|publicdomain)\/(by-nc|by-nd|by-sa|nc|nd)/i.test(lic) || /all rights reserved|©|copyright(ed)? by/i.test(rights)) return false;
  return cols.some((c) => PD_COLLECTIONS.includes(c.toLowerCase())) || /publicdomain|\/mark\/1\.0|zero\/1\.0/i.test(lic) || /public domain|u\.?s\.? government work/i.test(rights);
}

/** @param {string} url @param {number} ms */
async function getText(url, ms = 60_000) {
  const res = await fetch(url, { signal: AbortSignal.timeout(ms), headers: { "user-agent": "zupona-studio (documentary pictures)" } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.text();
}

/** @param {string} bin @param {string[]} args */
function run(bin, args) {
  return new Promise((ok, fail) => {
    const p = spawn(bin, args, { stdio: ["ignore", "ignore", "pipe"] });
    let err = "";
    p.stderr.on("data", (d) => { err = (err + d).slice(-2000); });
    p.on("error", fail);
    p.on("close", (code) => (code === 0 ? ok(undefined) : fail(new Error(`${bin} exited ${code}: ${err.slice(-200)}`))));
  });
}

/**
 * The report items of a subject: public-domain texts on the Internet Archive with an OCR file, most downloaded first.
 * @param {string} subject @param {(url: string) => Promise<string>} [get]
 */
export async function findReports(subject, get = (u) => getText(u)) {
  const words = String(subject ?? "").replace(/[^\p{L}\p{N}\s]/gu, " ").trim().split(/\s+/).filter((w) => w.length > 2).slice(0, 4);
  if (!words.length) return [];
  const q = `(${words.map((w) => `"${w}"`).join(" AND ")}) AND mediatype:texts AND (report OR investigation OR inquiry OR panel OR failure OR review)`;
  const url = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(q)}&fl[]=identifier&fl[]=title&fl[]=downloads&sort[]=downloads+desc&rows=12&output=json`;
  const docs = JSON.parse(await get(url))?.response?.docs ?? [];
  const out = [];
  for (const d of docs) {
    if (out.length >= PROOF.items) break;
    try {
      const meta = JSON.parse(await get(`https://archive.org/metadata/${encodeURIComponent(d.identifier)}`));
      if (!publicDomain(meta)) continue;
      const xml = (meta.files ?? []).find((f) => /_djvu\.xml$/i.test(String(f.name)) && Number(f.size || 0) <= PROOF.maxXmlBytes);
      if (!xml) continue;
      out.push({ id: String(d.identifier), title: String(meta.metadata?.title ?? d.title ?? d.identifier).slice(0, 90), xml: String(xml.name), year: String(meta.metadata?.date ?? "").slice(0, 4) });
    } catch { /* one item that cannot be read is skipped */ }
  }
  return out;
}

/** ffmpeg filter text: a value inside drawtext. @param {string} s */
const esc = (s) => String(s).replace(/\\/g, "\\\\").replace(/:/g, "\\:").replace(/'/g, "\u2019").replace(/%/g, "\\%");

/**
 * Draw one proof picture: the page window, scaled to the film frame, the passage lit, the source written at the bottom.
 * @param {{ image: string, out: string, page: { width: number, height: number }, box: any, source: string, ffmpeg?: string }} o
 */
export async function drawProof(o) {
  const f = proofFrame(o.page, o.box);
  const W = PROOF.width, H = PROOF.height;
  const fonts = ["/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"];
  const font = fonts.find((x) => existsSync(x));
  const sx = (/** @type {number} */ v) => Math.round(v * W), sy = (/** @type {number} */ v) => Math.round(v * H);
  const vf = [
    // The page scan is scaled to the page's OCR size first, so the OCR boxes land on the same pixels.
    `scale=${o.page.width}:${o.page.height}`,
    `crop=${f.crop.w}:${f.crop.h}:${f.crop.x}:${f.crop.y}`,
    `scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:color=0xf2efe6`,
    `drawbox=x=${sx(f.mark.x)}:y=${sy(f.mark.y)}:w=${sx(f.mark.w)}:h=${sy(f.mark.h)}:color=0xffd400@0.38:t=fill`,
    `drawbox=x=0:y=ih-${Math.round(H * 0.075)}:w=iw:h=${Math.round(H * 0.075)}:color=black@0.62:t=fill`,
    `drawtext=text='${esc(o.source)}':x=w*0.04:y=h-${Math.round(H * 0.052)}:fontsize=${Math.round(H * 0.03)}:fontcolor=white${font ? `:fontfile='${font}'` : ""}`,
  ].join(",");
  await run(o.ffmpeg ?? "ffmpeg", ["-v", "error", "-y", "-i", o.image, "-vf", vf, "-frames:v", "1", "-q:v", "2", o.out]);
  return o.out;
}

/** Page image URLs to try, in order (the archive's book reader serves each scanned page). @param {string} id @param {number} n */
export function pageUrls(id, n) {
  const e = encodeURIComponent(id);
  return [`https://archive.org/download/${e}/page/n${n}_w2000.jpg`, `https://archive.org/download/${e}/page/n${n}.jpg`];
}

/**
 * The whole step. Writes the proof pictures into `dir` and adds them to its placement.json (kept entries stay).
 * @param {{ dir: string, plan: any, words: any[], topic?: string, log?: (s: string) => void }} o
 */
export async function proofPages(o) {
  const log = o.log ?? (() => {});
  const shots = planShots(o.plan, o.words);
  const subject = subjectOf(String(o.topic ?? ""), (o.words ?? []).map((w) => w.text).join(" "));
  if (!shots.length || !subject) { log(`proof pages: nothing to prove (shots ${shots.length}, subject "${subject}")`); return { placed: [] }; }
  const reports = await findReports(subject).catch((e) => { log(`proof pages: search failed (${String(e?.message ?? e).slice(0, 120)})`); return []; });
  if (!reports.length) { log(`proof pages: no public-domain report with OCR found for "${subject}"`); return { placed: [] }; }
  mkdirSync(o.dir, { recursive: true });
  const placementFile = join(o.dir, PLACEMENT_FILE);
  const placement = existsSync(placementFile) ? JSON.parse(readFileSync(placementFile, "utf8")) : { placed: [] };
  const taken = new Set((placement.placed ?? []).map((/** @type {any} */ p) => p.shotId));
  const placed = [];
  for (const r of reports) {
    if (placed.length >= PROOF.maxPages) break;
    let pages = [];
    try { pages = parseDjvuXml(await getText(`https://archive.org/download/${encodeURIComponent(r.id)}/${encodeURIComponent(r.xml)}`, 180_000)); } catch (e) { log(`proof pages: ${r.id} OCR not read (${String(/** @type {any} */ (e)?.message ?? e).slice(0, 100)})`); continue; }
    const free = shots.filter((s) => !taken.has(s.id) && !placed.some((p) => Math.abs(p.start - s.start) < PROOF.spacingSeconds));
    for (const c of chooseProofs(free, pages, { maxPages: PROOF.maxPages - placed.length })) {
      const page = pages[c.match?.page ?? -1];
      if (!page || !page.width || !c.match) continue;
      const raw = join(o.dir, `proof-${c.shot.id}.page.jpg`), out = join(o.dir, `proof-${c.shot.id}.jpg`);
      let got = false;
      for (const u of pageUrls(r.id, page.index)) {
        try {
          const res = await fetch(u, { signal: AbortSignal.timeout(60_000) });
          if (!res.ok) continue;
          writeFileSync(raw, Buffer.from(await res.arrayBuffer()));
          got = true;
          break;
        } catch { /* the next form of the address */ }
      }
      if (!got) { log(`proof pages: page ${page.index + 1} of ${r.id} could not be downloaded`); continue; }
      const source = `Source: ${r.title}${r.year ? ` (${r.year})` : ""}, p. ${page.index + 1}`;
      try { await drawProof({ image: raw, out, page, box: c.match.box, source }); } catch (e) { log(`proof pages: ${c.shot.id} not drawn (${String(/** @type {any} */ (e)?.message ?? e).slice(0, 120)})`); continue; }
      try { rmSync(raw, { force: true }); } catch { /* only tidiness */ }
      placed.push({ shotId: c.shot.id, file: `proof-${c.shot.id}.jpg`, kind: "image", score: c.match.shared, start: c.shot.start, sourcePageUrl: `https://archive.org/details/${encodeURIComponent(r.id)}`, licence: `Public domain (U.S. Government document): ${r.title}, archive.org/details/${r.id}, page ${page.index + 1}`, said: c.shot.text.slice(0, 120), page: c.match.text.slice(0, 160) });
      taken.add(c.shot.id);
    }
  }
  if (placed.length) writeFileSync(placementFile, JSON.stringify({ ...placement, placed: [...(placement.placed ?? []), ...placed.map(({ start: _s, said: _w, page: _p, ...p }) => p)] }, null, 1));
  for (const p of placed) log(`proof pages: ${p.shotId} shows "${p.page}" (${p.licence}) for "${p.said}"`);
  log(`proof pages: ${placed.length} report page(s) on screen for "${subject}" from ${reports.length} public-domain report(s)`);
  return { placed };
}

async function main() {
  /** @type {Record<string, any>} */
  const a = {};
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i += 1) if (argv[i].startsWith("--")) a[argv[i].slice(2)] = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : true;
  if (typeof a.run !== "string" || typeof a.pictures !== "string") { console.error("Usage: node render/proof-pages.mjs --run run --pictures run/own [--topic T] [--words run/words.json]"); process.exit(2); }
  const readJson = (/** @type {string} */ f) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null);
  await proofPages({ dir: a.pictures, plan: readJson(join(a.run, "shots.json")), words: readJson(typeof a.words === "string" ? a.words : join(a.run, "words.json"))?.words ?? [], topic: typeof a.topic === "string" ? a.topic : "", log: (s) => console.log(s) });
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.log(`proof pages: stopped (${e instanceof Error ? e.message : String(e)}); the film keeps its pictures.`); });

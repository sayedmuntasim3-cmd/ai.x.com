/**
 * The event's own federal investigation report, found and cut by itself, for a story nobody prepared.
 *
 * Willow Island (1978) and Buffalo Creek (1972) had no seed: 37 pictures in the Buffalo Creek bank, one of them of the event, while the
 * Geological Survey's report on the flood holds sixteen photographs of it and the Bureau of Standards' report on the tower fifty figures.
 * Three open catalogues are asked by the event's name: USGS Publications Warehouse, the NIST/NBS prefix at Crossref, and the Internet
 * Archive's federal scans. Each report's figure pages are then cut: the photographs (solid tone on the page), and the drawings (ink in a
 * free part of the page), each with the caption the report printed under it. No key, no model; a report that is not certain is not taken.
 */
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { http, net, probeImage } from "./bank-sources.mjs";
import { nameWords } from "./bank-wiki.mjs";
import { wrongPlace } from "../engine/src/place-guard.mjs";

/** A United States federal body: its own publication is public domain. A state's, a company's or a writer's book may not be. */
const FEDERAL = /\(U\.S\.\)|^United States|United States\.|U\.S\. (?:Dept|Department|Geological|Army|Bureau)|National (?:Bureau of Standards|Transportation Safety Board|Institute of Standards)|Bureau of (?:Reclamation|Mines)|Geological Survey|Corps of Engineers|Department of (?:Commerce|the Interior|Transportation)/i;
/** The title is about what happened. */
const ABOUT_IT = /\b(?:fail\w*|collaps\w*|explosion|disaster|accident|flood(?!\s*plain)\w*|investigat\w*|fire|derail\w*|collision|breach\w*|burst)\b/i;
const squash = (/** @type {any} */ x) => String(x ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const AFTER_YEARS = 8;
const MOST_REPORTS = 2;

/**
 * Whether a catalogue row is this event's report: its title carries the event's whole name in a row, says what happened, was printed
 * within eight years of it, and names no other place. Pure.
 * @param {{ title: string, year: number }} row @param {any} topic a bank seed with its year
 */
export function isEventReport(row, topic) {
  const want = nameWords(topic?.title ?? "").join(" ");
  const year = Number(topic?.year) || 0;
  if (!want || !year || !row?.title) return false;
  if (!` ${squash(row.title)} `.includes(` ${want} `) || !ABOUT_IT.test(row.title)) return false;
  if (!(row.year >= year && row.year <= year + AFTER_YEARS)) return false;
  return !wrongPlace({ title: row.title }, `${topic.title}, ${topic.place ?? ""}`).wrong;
}

/** The same report under two numbers (an interim print and the series) is one: the later printing stays. Pure. @param {any[]} rows */
export function oneOfEach(rows) {
  /** @type {any[]} */ const out = [];
  for (const r of [...rows].sort((a, b) => b.year - a.year)) {
    const key = squash(r.title).slice(0, 55);
    const same = out.find((x) => x.key === key);
    // A scan at the Internet Archive has the page photographs at full size; the agency's PDF squeezes them.
    if (same) { if (r.ia && !same.ia && same.year - r.year <= 4) same.ia = r.ia; continue; }
    out.push({ ...r, key });
  }
  return out;
}

/** @param {any} data USGS Publications Warehouse answer @returns {any[]} */
export const usgsRows = (data) => (data?.records ?? []).map((/** @type {any} */ r) => ({
  title: String(r.title ?? ""), year: Number(r.publicationYear) || 0, agency: "U.S. Geological Survey",
  pdf: (r.links ?? []).find((/** @type {any} */ l) => l?.type?.text === "Document" && /\.pdf$/i.test(String(l.url)))?.url ?? "", page: `https://pubs.usgs.gov/publication/${r.indexId}`,
}));
/** @param {any} data Crossref works of the NIST/NBS prefix @returns {any[]} */
export const nistRows = (data) => (data?.message?.items ?? []).map((/** @type {any} */ x) => ({
  title: String(x.title?.[0] ?? ""), year: Number((x.published ?? x.issued)?.["date-parts"]?.[0]?.[0]) || 0, agency: Number((x.published ?? x.issued)?.["date-parts"]?.[0]?.[0]) < 1989 ? "National Bureau of Standards (U.S.)" : "National Institute of Standards and Technology (U.S.)",
  pdf: /\.pdf$/i.test(String(x.resource?.primary?.URL)) ? x.resource.primary.URL : "", page: `https://doi.org/${x.DOI}`,
}));
/** @param {any} data Internet Archive search answer: only a federal body's own scan @returns {any[]} */
export const archiveRows = (data) => (data?.response?.docs ?? []).flatMap((/** @type {any} */ d) => {
  const by = [].concat(d.publisher ?? [], d.creator ?? [], d.sponsor ?? []).map(String);
  const agency = by.find((b) => FEDERAL.test(b));
  const year = Number(d.year) || Number(/\b(1[89]\d\d|20\d\d)\b/.exec(String(d.pub_date ?? d.date ?? ""))?.[1]) || 0;
  if (!agency) return [];
  return [{ title: String([].concat(d.title ?? "")[0] ?? ""), year, agency: agency.slice(0, 80), ia: String(d.identifier), pdf: "", page: `https://archive.org/details/${d.identifier}` }];
});

/**
 * @param {any} topic @param {any} stats
 * @returns {Promise<{ title: string, year: number, agency: string, pdf: string, page: string, ia?: string }[]>}
 */
export async function eventReports(topic, stats) {
  const words = nameWords(topic.title);
  if (!words.length || !Number(topic.year)) return [];
  const name = words.join(" "), state = String(topic.place ?? "").split(",").pop()?.trim() ?? "";
  const q = encodeURIComponent;
  /** @type {[string, string, (d: any) => any[]][]} */
  const asks = [
    ["usgs reports", `https://pubs.usgs.gov/pubs-services/publication/?q=${q(`${name} ${state}`)}&page_size=25`, usgsRows],
    ["nist reports", `https://api.crossref.org/prefixes/10.6028/works?query=${q(`${topic.title} ${state}`)}&rows=20`, nistRows],
    ["federal scans", `https://archive.org/advancedsearch.php?q=${q(`title:(${words.join(" AND ")}) AND mediatype:texts`)}&${["identifier", "title", "creator", "publisher", "sponsor", "year", "date", "pub_date"].map((f) => `fl%5B%5D=${f}`).join("&")}&rows=50&output=json`, archiveRows],
  ];
  /** @type {any[]} */ const rows = [];
  for (const [label, url, read] of asks) {
    try {
      const res = await http(url, {}, { attempts: 2, timeoutMs: 30_000 });
      if (!res?.ok) { stats.errors.push(`${label}: ${res?.status}`); continue; }
      rows.push(...read(await res.json()));
    } catch (error) { stats.errors.push(`${label}: ${error instanceof Error ? error.message : error}`); }
  }
  return oneOfEach(rows.filter((r) => (r.pdf || r.ia) && isEventReport(r, topic))).slice(0, MOST_REPORTS);
}

// ---------------------------------------------------------------------------------------------------------------- the page

const DPI = 100;
const CELL = 5;
/** How much darker than the paper a cell of a photograph is. */
const TONE = 16;

/** @param {Buffer} buf a binary PGM (pdftoppm -gray) @returns {{ w: number, h: number, px: Uint8Array }} */
export function readPgm(buf) {
  const head = /^P5\s+(\d+)\s+(\d+)\s+(\d+)\s/.exec(buf.subarray(0, 64).toString("latin1"));
  if (!head) throw new Error("not a PGM");
  return { w: Number(head[1]), h: Number(head[2]), px: buf.subarray(head[0].length) };
}

/** Mean tone of each small cell, and the paper's own tone. @param {{ w: number, h: number, px: Uint8Array }} img */
function cellsOf(img) {
  const cw = Math.floor(img.w / CELL), ch = Math.floor(img.h / CELL), mean = new Float32Array(cw * ch);
  for (let y = 0; y < ch; y += 1) for (let x = 0; x < cw; x += 1) {
    let s = 0;
    for (let j = 0; j < CELL; j += 1) for (let i = 0; i < CELL; i += 1) s += img.px[(y * CELL + j) * img.w + x * CELL + i];
    mean[y * cw + x] = s / (CELL * CELL);
  }
  const sorted = [...mean].sort((a, b) => a - b);
  return { cw, ch, mean, paper: sorted[Math.floor(sorted.length * 0.9)] ?? 255 };
}

/**
 * The photographs on a page, as boxes of 0..1: the parts whose tone is solid. A line of print has white paper above and below it
 * within a quarter of an inch, a photograph has not. Pure. @param {{ w: number, h: number, px: Uint8Array }} img
 * @returns {[number, number, number, number][]} x, y, width, height
 */
export function photoBoxes(img) {
  const { cw, ch, mean, paper } = cellsOf(img);
  const R = 2; // a window of 5 cells: a quarter of an inch
  const dark = new Uint8Array(cw * ch).map((_, i) => Number(mean[i] < paper - TONE));
  const solid = new Uint8Array(cw * ch);
  for (let y = R; y < ch - R; y += 1) for (let x = R; x < cw - R; x += 1) {
    let n = 0;
    for (let j = -R; j <= R; j += 1) for (let i = -R; i <= R; i += 1) n += dark[(y + j) * cw + x + i];
    if (n >= 24) solid[y * cw + x] = 1;
  }
  /** @type {[number, number, number, number][]} */ const out = [];
  const seen = new Uint8Array(cw * ch);
  for (let start = 0; start < solid.length; start += 1) {
    if (!solid[start] || seen[start]) continue;
    let x0 = cw, x1 = 0, y0 = ch, y1 = 0, n = 0;
    const stack = [start];
    seen[start] = 1;
    while (stack.length) {
      const at = /** @type {number} */ (stack.pop()), x = at % cw, y = (at - x) / cw;
      n += 1; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      // Two cells of a gap are crossed: a white label or a bright patch inside a photograph.
      for (let j = -2; j <= 2; j += 1) for (let i = -2; i <= 2; i += 1) {
        const a = x + i, b = y + j, k = b * cw + a;
        if (a >= 0 && b >= 0 && a < cw && b < ch && solid[k] && !seen[k]) { seen[k] = 1; stack.push(k); }
      }
    }
    x0 -= R; x1 += R; y0 -= R; y1 += R;
    // A bright sky is only a little darker than the paper: the box grows up while its row is toned from side to side.
    const toned = (/** @type {number} */ y) => { let t = 0; for (let x = x0; x <= x1; x += 1) t += Number(mean[y * cw + x] < paper - 8); return t / (x1 - x0 + 1) > 0.9; };
    for (let most = ch * 0.15; most > 0 && y0 > 1 && toned(y0 - 1); most -= 1) y0 -= 1;
    const w = (x1 - x0 + 1) / cw, h = (y1 - y0 + 1) / ch;
    if (w >= 0.2 && h >= 0.09 && w * h <= 0.85 && n / ((x1 - x0 + 1) * (y1 - y0 + 1)) >= 0.45) out.push([Math.max(0, x0 / cw), Math.max(0, y0 / ch), w, h]);
  }
  // A box inside another is a part of it.
  return out.filter((a, i) => !out.some((b, j) => j !== i && a[0] >= b[0] - 0.01 && a[1] >= b[1] - 0.01 && a[0] + a[2] <= b[0] + b[2] + 0.01 && a[1] + a[3] <= b[1] + b[3] + 0.01 && a[2] * a[3] < b[2] * b[3]));
}

/** How much the tone changes inside a box (standard deviation of its cells): a flat cover has next to none. @param {any} img @param {number[]} b */
function detailIn(img, b) {
  const { cw, ch, mean } = cellsOf(img);
  let n = 0, s = 0, q = 0;
  for (let y = Math.floor(b[1] * ch); y < (b[1] + b[3]) * ch - 1; y += 1) for (let x = Math.floor(b[0] * cw); x < (b[0] + b[2]) * cw - 1; x += 1) { const v = mean[y * cw + x]; n += 1; s += v; q += v * v; }
  return n ? Math.sqrt(Math.max(0, q / n - (s / n) ** 2)) : 0;
}

/** The box of all ink inside a region of a page, 0..1, or null. @param {{ w: number, h: number, px: Uint8Array }} img @param {[number, number, number, number]} r */
export function inkBox(img, [rx, ry, rw, rh]) {
  const { cw, ch, mean, paper } = cellsOf(img);
  const X0 = Math.floor(rx * cw), X1 = Math.min(cw - 1, Math.ceil((rx + rw) * cw)), Y0 = Math.floor(ry * ch), Y1 = Math.min(ch - 1, Math.ceil((ry + rh) * ch));
  const ink = (/** @type {number} */ k) => Number(mean[k] < paper - 10);
  const rows = [], cols = [];
  for (let y = Y0; y <= Y1; y += 1) { let n = 0; for (let x = X0; x <= X1; x += 1) n += ink(y * cw + x); if (n >= 2) rows.push(y); }
  for (let x = X0; x <= X1; x += 1) { let n = 0; for (let y = Y0; y <= Y1; y += 1) n += ink(y * cw + x); if (n >= 2) cols.push(x); }
  if (!rows.length || !cols.length) return null;
  const x0 = Math.max(0, cols[0] - 2), y0 = Math.max(0, rows[0] - 2);
  return /** @type {[number, number, number, number]} */ ([x0 / cw, y0 / ch, (Math.min(cw, cols[cols.length - 1] + 3) - x0) / cw, (Math.min(ch, rows[rows.length - 1] + 3) - y0) / ch]);
}

// ------------------------------------------------------------------------------------------------------------- the captions

const CAPTION = /^\s*(?:fig(?:ure)?s?\.?|photo(?:graph)?|plate)\s*([0-9][0-9A-Za-z.,]*|[A-Z]-?\d+)\s*[.:\u2013\u2014-]*\s*(.*)$/i;
const unxml = (/** @type {string} */ s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, "&");

/**
 * The pages of `pdftotext -bbox-layout`: each line of print with its place on the page, 0..1. Pure.
 * @param {string} xml @returns {{ page: number, lines: { text: string, block: number, x: number, y: number, w: number, h: number }[] }[]}
 */
export function pagesOfText(xml) {
  return String(xml ?? "").split(/<page /).slice(1).map((part, i) => {
    const size = /width="([\d.]+)" height="([\d.]+)"/.exec(part), W = Number(size?.[1]) || 1, H = Number(size?.[2]) || 1;
    /** @type {any[]} */ const lines = [];
    part.split(/<block /).slice(1).forEach((block, b) => {
      for (const m of block.matchAll(/<line xMin="([\d.-]+)" yMin="([\d.-]+)" xMax="([\d.-]+)" yMax="([\d.-]+)">([\s\S]*?)<\/line>/g)) {
        const text = [...m[5].matchAll(/<word[^>]*>([^<]*)<\/word>/g)].map((w) => unxml(w[1])).join(" ").trim();
        const [x, y, x1, y1] = m.slice(1, 5).map(Number);
        if (text) lines.push({ text, block: b, x: x / W, y: y / H, w: (x1 - x) / W, h: (y1 - y) / H });
      }
    });
    return { page: i + 1, lines: joined(lines) };
  });
}

/** "FIGURE" and "14.-Looking upstream" printed on one line but read as two are one line again. Pure. @param {any[]} lines */
function joined(lines) {
  /** @type {any[]} */ const out = [];
  const used = new Set();
  lines.forEach((l, i) => {
    if (used.has(i)) return;
    let line = l;
    for (let again = /^fig(?:ure)?s?\.?(?:\s*[\dA-Z][\w.,-]*)?$/i.test(l.text); again;) {
      again = false;
      let best = -1;
      lines.forEach((n, j) => {
        const gap = n.x - (line.x + line.w), level = Math.min(line.y + line.h, n.y + n.h) - Math.max(line.y, n.y);
        if (j !== i && !used.has(j) && gap > -0.01 && gap < 0.14 && level > 0.4 * Math.min(line.h, n.h) && (best < 0 || n.x < lines[best].x)) best = j;
      });
      if (best < 0) break;
      const n = lines[best], y = Math.min(line.y, n.y);
      used.add(best);
      line = { text: `${line.text} ${n.text}`, block: n.block, x: line.x, y, w: n.x + n.w - line.x, h: Math.max(line.y + line.h, n.y + n.h) - y };
      again = line.text.split(" ").length < 4;
    }
    out.push(line);
  });
  return out.sort((a, b) => a.block - b.block || a.y - b.y);
}

/** A caption as printed, cleaned for a title: one line, no leader dots, no figure number, no trailing page number. @param {string} s */
export function reportCaption(s) {
  return String(s ?? "").replace(/[_.·]{3,}.*$/, "").replace(/(\p{L})[-\u00ad\u00ac]\s+(\p{Ll})/gu, "$1$2").replace(/\s+/g, " ").replace(/^[\s.,:;\u2013\u2014-]+/, "").replace(/[\s,;:\u2013\u2014-]+$/, "").trim();
}

/**
 * The captions of one page, each with its box and the words under the "Figure 3.2" line that belong to it. A page that lists figures
 * (contents, four captions or more with page numbers after them) has none. Pure. @param {{ text: string, block: number, x: number, y: number, w: number, h: number }[]} lines
 * @returns {{ number: string, caption: string, box: [number, number, number, number] }[]}
 */
export function captionsOf(lines) {
  /** @type {any[]} */ const out = [];
  if (lines.filter((l) => /[._]{4,}|\s\d{1,3}$/.test(l.text) && CAPTION.test(l.text)).length >= 3) return [];
  lines.forEach((l, i) => {
    const m = CAPTION.exec(l.text);
    // "Figure 3.1 shows the exterior view" is a sentence of the text, not a caption.
    if (!m || /^(?:shows?|is|are|was|identif\w+|illustrat\w+|gives?|presents?|and|in|of)\b/i.test(m[2])) return;
    if (/[_.]{5,}/.test(l.text)) return;
    const more = [];
    let box = [l.x, l.y, l.x + l.w, l.y + l.h], last = l;
    for (const n of lines.slice(i + 1)) {
      if (more.length >= 4 || CAPTION.test(n.text) || n.block > l.block + 1) break;
      const near = n.y - (last.y + last.h) < 0.012 && n.y > last.y && Math.abs(n.x - l.x) < 0.14 && n.w <= l.w * 1.35 + 0.05;
      if (!near) break;
      more.push(n.text); last = n;
      box = [Math.min(box[0], n.x), Math.min(box[1], n.y), Math.max(box[2], n.x + n.w), Math.max(box[3], n.y + n.h)];
      if (/[.)]$/.test(n.text) && more.length >= 3) break;
    }
    const caption = reportCaption([m[2], ...more].join(" "));
    if (caption.split(" ").length >= 2) out.push({ number: m[1].replace(/[.,]+$/, ""), caption, box: [box[0], box[1], box[2] - box[0], box[3] - box[1]] });
  });
  return out;
}

/** A caption that names a graph or a table of a calculation: true to the report, and nothing a viewer can read on a screen. */
const GRAPH = /\b(?:curves?|vs\.?|versus|graph|hydrographs?|stress\w*|moment|forces?|loads?|strength|gradation|height of the pool|volume of|inflow|discharge|program|procedure|equation|interaction|temperature|finite element|model for|free body|computed|data for|notation)\b/i;
/** A caption that names a drawing of the thing itself. */
const DRAWING = /\b(?:maps?|plan|section|elevation|views?|sketch|details?|profile|diagram|assembl\w*|position|raising|layout|locations?|system|configuration|attachment|cross[- ]section|arrangement|sequence)\b/i;

/**
 * A box with a caption in it is two photographs, or one and its caption: it is cut above and below the print. Pure.
 * @param {[number, number, number, number]} p @param {number[][]} captions @returns {[number, number, number, number][]}
 */
export function splitAt(p, captions) {
  /** @type {[number, number, number, number][]} */ let parts = [p];
  for (const c of captions) {
    parts = parts.flatMap(([x, y, w, h]) => {
      const inside = c[1] + c[3] > y && c[1] < y + h && Math.min(x + w, c[0] + c[2]) - Math.max(x, c[0]) > 0.05;
      if (!inside) return [[x, y, w, h]];
      return /** @type {[number, number, number, number][]} */ ([[x, y, w, c[1] - 0.006 - y], [x, c[1] + c[3] + 0.006, w, y + h - c[1] - c[3] - 0.006]]).filter((b) => b[3] >= 0.09);
    });
  }
  return parts;
}

/**
 * What to cut from one page: each caption with its photograph, or with the drawing printed above it. Pure.
 * @param {{ lines: any[] }} page @param {{ w: number, h: number, px: Uint8Array }} img
 * @returns {{ number: string, caption: string, box: [number, number, number, number], photo: boolean }[]}
 */
export function figuresOn(page, img) {
  const captions = captionsOf(page.lines);
  const photos = photoBoxes(img).flatMap((p) => splitAt(p, captions.map((c) => c.box)));
  /** @type {any[]} */ const out = [];
  const free = new Set(photos.keys());
  const overlap = (/** @type {number[]} */ a, /** @type {number[]} */ b) => Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]);
  // The nearest pair first: two photographs stacked on a page each keep their own caption.
  const pairs = captions.flatMap((c, i) => photos.map((p, j) => {
    const under = c.box[1] - (p[1] + p[3]), over = p[1] - (c.box[1] + c.box[3]);
    const gap = under >= -0.03 ? Math.abs(under) : over >= -0.03 ? Math.abs(over) + 0.06 : 9;
    return { i, j, gap: overlap(c.box, p) > 0.03 ? gap : 9 };
  })).sort((a, b) => a.gap - b.gap);
  const done = new Set();
  for (const { i, j, gap } of pairs) {
    if (gap > 0.16 || done.has(i) || !free.has(j)) continue;
    done.add(i); free.delete(j);
    out.push({ number: captions[i].number, caption: captions[i].caption, box: photos[j], photo: true });
  }
  // A photograph whose caption the scan could not read is the report's own all the same; a plain dark cover is not a photograph.
  for (const j of free) {
    const p = photos[j];
    if (p[2] >= 0.3 && p[3] >= 0.15 && p[2] * p[3] < 0.55 && detailIn(img, p) > 22 && captions.length < 4) out.push({ number: "", caption: "", box: p, photo: true });
  }
  const body = page.lines.filter((l) => l.text.split(" ").length >= 6 && l.h < 0.04 && l.w > 0.25);
  captions.forEach((c, i) => {
    if (done.has(i) || GRAPH.test(c.caption) || !DRAWING.test(c.caption)) return;
    const mid = c.box[0] + c.box[2] / 2;
    const above = (/** @type {number[]} */ b) => b[1] + b[3] <= c.box[1] + 0.005 && overlap(b, [c.box[0], 0, c.box[2], 0]) > 0.05;
    const top = Math.max(0.03, ...body.filter((l) => above([l.x, l.y, l.w, l.h])).map((l) => l.y + l.h), ...photos.filter(above).map((p) => p[1] + p[3]), ...captions.filter((o) => o !== c && above(o.box)).map((o) => o.box[1] + o.box[3]));
    // The other column's print beside the drawing is not the drawing.
    const beside = body.filter((l) => l.y > top && l.y < c.box[1]);
    const left = Math.max(0.03, ...beside.filter((l) => l.x + l.w / 2 < mid && l.x + l.w < mid).map((l) => l.x + l.w + 0.012));
    const right = Math.min(0.97, ...beside.filter((l) => l.x > mid).map((l) => l.x - 0.012));
    const box = inkBox(img, [left, top + 0.014, right - left, c.box[1] - top - 0.03]);
    if (box && box[2] >= 0.25 && box[3] >= 0.12 && box[2] * box[3] <= 0.8) out.push({ number: c.number, caption: c.caption, box, photo: false });
  });
  return out;
}

// -------------------------------------------------------------------------------------------------------------- the harvest

/** The first sentence of a caption, short enough for a title. @param {string} s */
const titleOf = (s) => { const first = (/^.{12,}?[a-z)\d]{2}\.(?=\s|$)/.exec(s)?.[0] ?? s).replace(/\.$/, ""); return first.length <= 110 ? first : first.slice(0, 110).replace(/\s+\S*$/, ""); };

/** Letters to change, add or drop to make one word the other, up to 3. @param {string} a @param {string} b */
function lettersApart(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 3;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + Number(a[i - 1] !== b[j - 1]));
    row = next;
  }
  return Math.min(3, row[b.length]);
}

/**
 * A scan misreads a word here and there ("Jurapform", "Forrawork"): a long word the report prints once or twice is the one it prints
 * often, when they are two letters apart at most. Pure. @param {string} caption @param {Map<string, number>} counts the report's words, lower case
 */
export function mendWords(caption, counts) {
  return caption.replace(/[A-Za-z]{7,}/g, (w) => {
    const low = w.toLowerCase();
    if ((counts.get(low) ?? 0) > 3) return w;
    let best = "", most = 7;
    for (const [v, n] of counts) if (n > most && v !== low && v.length >= 7 && v.slice(0, 2) === low.slice(0, 2) && v.slice(-3) === low.slice(-3) && lettersApart(low, v) <= 2) { best = v; most = n; }
    return !best || best.replace(/s$/, "") === low.replace(/s$/, "") ? w : /^[A-Z]/.test(w) ? best[0].toUpperCase() + best.slice(1) : best;
  });
}

/** How alike two small grey pictures are, -1..1. @param {Uint8Array} a @param {Uint8Array} b */
function alike(a, b) {
  const n = Math.min(a.length, b.length); let ma = 0, mb = 0;
  for (let i = 0; i < n; i += 1) { ma += a[i]; mb += b[i]; }
  ma /= n; mb /= n;
  let ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < n; i += 1) { const x = a[i] - ma, y = b[i] - mb; ab += x * y; aa += x * x; bb += y * y; }
  return ab / Math.sqrt(aa * bb || 1);
}

const MOST_PHOTOS = 40, MOST_DRAWINGS = 14, MOST_PAGES = 400;

/**
 * Every usable figure of one report as bank assets (with their bytes). @param {any} topic @param {any} report a row of eventReports
 * @param {any} stats @param {string} work @param {{ deadline?: number }} [o]
 */
export async function cutReport(topic, report, stats, work, o = {}) {
  const run = net.run, late = () => net.now() > (o.deadline ?? Infinity);
  const key = createHash("sha1").update(report.page).digest("hex").slice(0, 8), dir = join(work, `report-${key}`);
  await mkdir(dir, { recursive: true });
  const pdf = join(dir, "report.pdf");
  let url = report.pdf;
  if (!url && report.ia) url = `https://archive.org/download/${encodeURIComponent(report.ia)}/${encodeURIComponent(report.ia)}.pdf`;
  const res = await http(url, {}, { timeoutMs: 180_000, attempts: 3 });
  if (!res?.ok) { stats.errors.push(`report ${url}: ${res?.status}`); return []; }
  await writeFile(pdf, Buffer.from(await res.arrayBuffer()));
  await run("pdftotext", ["-bbox-layout", "-l", String(MOST_PAGES), pdf, join(dir, "text.html")], { timeout: 180_000, maxBuffer: 1 << 26 });
  const all = pagesOfText(await readFile(join(dir, "text.html"), "utf8"));
  /** @type {Map<string, number>} */ const counts = new Map();
  for (const p of all) for (const l of p.lines) for (const w of l.text.toLowerCase().match(/[a-z]{7,}/g) ?? []) counts.set(w, (counts.get(w) ?? 0) + 1);
  const pages = all.filter((p) => captionsOf(p.lines).length || p.lines.length < 25);
  /** @type {any[]} */ const found = [];
  /** @type {{ page: any, img: any, figures: any[] }[]} */ const looked = [];
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let page = pages.shift(); page; page = pages.shift()) {
      if (late()) return;
      const out = join(dir, `p${page.page}`);
      try {
        await run("pdftoppm", ["-f", String(page.page), "-l", String(page.page), "-r", String(DPI), "-gray", "-singlefile", pdf, out], { timeout: 60_000 });
        const img = readPgm(await readFile(`${out}.pgm`));
        const figures = figuresOn(page, img);
        if (figures.length) looked.push({ page, img, figures });
      } catch (error) { stats.errors.push(`report page ${page.page}: ${error instanceof Error ? error.message : error}`); }
    }
  }));
  // The photographs first: a harvest cut short has them, and not the drawings.
  const shown = (/** @type {any} */ l) => Number(!l.figures.some((/** @type {any} */ f) => f.photo));
  looked.sort((a, b) => shown(a) - shown(b) || a.page.page - b.page.page);
  let photos = 0, drawings = 0;
  const agency = report.agency, year = String(report.year);
  const ff = process.env.FFMPEG_PATH || "ffmpeg";
  const cut = async (/** @type {any} */ { page, img, figures }) => {
    const want = figures.filter((/** @type {any} */ f) => (f.photo ? photos++ < MOST_PHOTOS : drawings++ < MOST_DRAWINGS));
    if (!want.length || late()) return;
    const n = page.page;
    // The archive's own scan of the page when it has one: the PDF keeps a photograph at 117 dots an inch.
    let scan = null;
    if (report.ia && want.some((/** @type {any} */ f) => f.photo)) {
      try {
        const r = await http(`https://archive.org/download/${encodeURIComponent(report.ia)}/page/n${n - 1}_w2400.jpg`, {}, { attempts: 2, timeoutMs: 60_000 });
        if (r?.ok) {
          const file = join(dir, `scan${n}.jpg`);
          await writeFile(file, Buffer.from(await r.arrayBuffer()));
          const small = async (/** @type {string} */ f) => (await run(ff, ["-v", "error", "-i", f, "-vf", "scale=48:64,format=gray", "-f", "rawvideo", "-"], /** @type {any} */ ({ encoding: "buffer" }))).stdout;
          // The scan may hold a page the PDF left out: only the same page is cut by this page's boxes.
          if (alike(/** @type {any} */ (await small(file)), /** @type {any} */ (await small(join(dir, `p${n}.pgm`)))) > 0.9) scan = file;
        }
      } catch { scan = null; }
    }
    for (const [k, f] of want.entries()) {
      const [x, y, w, h] = f.box, out = join(dir, `f${n}-${k}.jpg`);
      try {
        // A hair inside the edge for a photograph, so no white line of paper shows.
        const in_ = f.photo ? 0.006 : 0;
        const X = x + in_, Y = y + in_, W = w - 2 * in_, H = h - 2 * in_;
        if (scan && f.photo) await run(ff, ["-v", "error", "-y", "-i", scan, "-vf", `crop=iw*${W}:ih*${H}:iw*${X}:ih*${Y},scale='max(1280,min(iw,1920))':-2:flags=lanczos`, "-q:v", "2", out]);
        else {
          const dpi = Math.min(600, Math.max(150, Math.round(1600 / ((img.w / DPI) * W)))), pw = (img.w / DPI) * dpi, ph = (img.h / DPI) * dpi, px = (/** @type {number} */ v) => String(Math.round(v));
          await run("pdftoppm", ["-f", String(n), "-l", String(n), "-r", String(dpi), "-x", px(X * pw), "-y", px(Y * ph), "-W", px(W * pw), "-H", px(H * ph), "-jpeg", "-singlefile", pdf, out.slice(0, -4)], { timeout: 60_000 });
        }
        const buffer = await readFile(out), probe = probeImage(buffer);
        if (!probe) continue;
        const caption = mendWords(f.caption, counts) || `${topic.title}: a photograph in the official report, page ${n}${k ? ` (${k + 1})` : ""}`, source = `${report.title} (${agency}, ${year})`;
        found.push({
          id: `report-${createHash("sha1").update(`${report.page} ${n} ${f.number} ${k}`).digest("hex").slice(0, 16)}`, topic: topic.id, kind: f.photo ? "photo" : "report-figure",
          title: titleOf(caption), caption: `${caption.replace(/\.$/, "")}. ${topic.title}${f.number ? `, figure ${f.number}` : ""}, page ${n} of the official report.`.slice(0, 400),
          categories: [topic.title, report.title, agency], credit: `${agency}, ${report.title}, ${f.number ? `figure ${f.number}` : `page ${n}`}: US government report, public domain`.slice(0, 300), creator: agency,
          licence: "US-GOV-PD", licenceUrl: "https://creativecommons.org/publicdomain/mark/1.0/",
          // `report-archive` is the fill's word for a page or a drawing, `report` for a photograph (topic-banks.mjs bankFillList).
          source: f.photo ? "report" : "report-archive", sourceUrl: `${report.page}#page=${n}&n=${k + 1}`, fileUrl: null, figureNumber: f.number, pageNumber: n,
          bankTrusted: true, reportTitle: source, buffer, width: probe.width, height: probe.height, durationSeconds: null,
          year: String(topic.year || year), place: topic.place ?? "", names: [],
          keywords: [...new Set([topic.title, ...caption.toLowerCase().split(/[^a-z0-9]+/).filter((/** @type {string} */ v) => v.length > 3)])].slice(0, 30),
        });
      } catch (error) { stats.errors.push(`report figure ${f.number}: ${error instanceof Error ? error.message : error}`); }
    }
  };
  await Promise.all(Array.from({ length: 4 }, async () => { for (let l = looked.shift(); l; l = looked.shift()) await cut(l); }));
  // The drawn pages were only for cutting (200 MB a report): left behind, they travelled with the film's run folder.
  await Promise.all((await readdir(dir)).filter((f) => /^p\d+\.pgm$/.test(f)).map((f) => rm(join(dir, f), { force: true })));
  return found.sort((a, b) => a.pageNumber - b.pageNumber);
}

/** The event's own reports, found and cut. @param {any} topic @param {any} o @param {any} stats @param {string} work */
export async function harvestOwnReports(topic, o, stats, work) {
  /** @type {any[]} */ const found = [];
  for (const report of await eventReports(topic, stats)) {
    console.log(`  official report found: ${report.title} (${report.agency}, ${report.year})`);
    try { found.push(...await cutReport(topic, report, stats, work, { deadline: o.searchDeadline ?? Infinity })); }
    catch (error) { stats.errors.push(`report ${report.page}: ${error instanceof Error ? error.message : error}`); }
  }
  return found;
}

/**
 * Job 2 helper, run on a GitHub runner (the official report sites are reachable there): reads work/request.json and writes out/.
 * Modes (request.json is one request or an array of them):
 *   {"mode":"fetch","urls":["https://..."]}                       status, final URL, type, and the page's text (links kept as [text](href))
 *   {"mode":"scan","topic":"t","docs":[{"key":"k","url":"pdf","from":1,"to":400}]}
 *        proposals of figures (bank-reports.mjs figuresOn) as numbered crop tiles, plus the other picture-like pages as page tiles
 *   {"mode":"look","topic":"t","pages":[{"key":"k","url":"pdf","page":12}]}   whole pages at 1000 px with a 10% grid, to set crops
 *   {"mode":"cut","topic":"t","docs":[ report-pictures.json entries ]}   each figure as the bank cuts it: width check and tiles
 * Tiles are put on sheets by report-sheets.py. Nothing here writes to the platform.
 */
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { figuresOn, pagesOfText, photoBoxes, readPgm } from "./bank-reports.mjs";

const run = promisify(execFile);
const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";
const CACHE = "/tmp/pdfs";

async function get(url) {
  for (let i = 0; i < 3; i += 1) {
    try {
      const res = await fetch(url, { headers: { "user-agent": UA, accept: "*/*" }, redirect: "follow", signal: AbortSignal.timeout(240_000) });
      if (res.status >= 500 || res.status === 429) { await new Promise((r) => setTimeout(r, 4000 * (i + 1))); continue; }
      return res;
    } catch (e) { if (i === 2) throw e; await new Promise((r) => setTimeout(r, 4000)); }
  }
  throw new Error("no answer");
}

/** The PDF on disk, downloaded once a run. */
async function pdfOf(url, log) {
  await mkdir(CACHE, { recursive: true });
  const file = join(CACHE, `${createHash("sha1").update(url).digest("hex").slice(0, 12)}.pdf`);
  if (existsSync(file)) return file;
  const res = await get(url);
  const type = res.headers.get("content-type") ?? "";
  const buf = Buffer.from(await res.arrayBuffer());
  if (!res.ok || buf.subarray(0, 5).toString() !== "%PDF-") throw new Error(`${res.status} ${type} ${res.url} (${buf.length} bytes, not a PDF)`);
  await writeFile(file, buf);
  log.push(`pdf ${url}: ${res.status}, ${(buf.length / 1e6).toFixed(1)} MB, final ${res.url}`);
  return file;
}

async function pageCount(pdf) {
  const { stdout } = await run("pdfinfo", [pdf]);
  return Number(/Pages:\s+(\d+)/.exec(stdout)?.[1] ?? 0);
}

const r3 = (v) => Math.round(v * 1000) / 1000;

async function fetchMode(req, out, log) {
  const rows = [];
  for (const url of req.urls ?? []) {
    try {
      const res = await get(url);
      const type = res.headers.get("content-type") ?? "";
      const buf = Buffer.from(await res.arrayBuffer());
      let text = "";
      if (buf.subarray(0, 5).toString() === "%PDF-") {
        const f = join(CACHE, "f.pdf"); await mkdir(CACHE, { recursive: true }); await writeFile(f, buf);
        const info = (await run("pdfinfo", [f])).stdout;
        text = `PDF, ${(buf.length / 1e6).toFixed(1)} MB\n${info}\n` + (await run("pdftotext", ["-l", "4", f, "-"], { maxBuffer: 1 << 26 })).stdout.slice(0, 6000);
      } else {
        text = buf.toString("utf8").replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ")
          .replace(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (m, h, t) => ` [${t.replace(/<[^>]+>/g, " ").trim()}](${new URL(h, res.url).href}) `)
          .replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&nbsp;/g, " ").replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").slice(0, 60000);
      }
      rows.push(`## ${url}\nstatus ${res.status}, type ${type}, final ${res.url}\n\n${text}\n`);
    } catch (e) { rows.push(`## ${url}\nERROR ${e?.message ?? e}\n`); }
  }
  await writeFile(join(out, "fetch.md"), rows.join("\n"));
}

async function scanMode(req, out, log) {
  const tiles = [], pages = [], found = [];
  for (const d of req.docs) {
    let pdf;
    try { pdf = await pdfOf(d.url, log); } catch (e) { log.push(`ERROR ${d.key} ${d.url}: ${e.message}`); continue; }
    const n = await pageCount(pdf), from = d.from ?? 1, to = Math.min(d.to ?? n, n);
    log.push(`${d.key}: ${n} pages, scanning ${from}-${to}`);
    const html = join(CACHE, `${d.key}.html`);
    await run("pdftotext", ["-bbox-layout", "-f", String(from), "-l", String(to), pdf, html], { maxBuffer: 1 << 28, timeout: 600_000 });
    const all = pagesOfText(await readFile(html, "utf8")).map((p) => ({ ...p, page: p.page + from - 1 }));
    const dir = join(out, "t"); await mkdir(dir, { recursive: true });
    let seq = 0;
    const work = [...all];
    await Promise.all(Array.from({ length: 4 }, async () => {
      for (let p = work.shift(); p; p = work.shift()) {
        const base = join(CACHE, `${d.key}-p${p.page}`);
        try {
          await run("pdftoppm", ["-f", String(p.page), "-l", String(p.page), "-r", "100", "-gray", "-singlefile", pdf, base], { timeout: 90_000 });
          const img = readPgm(await readFile(`${base}.pgm`));
          const figs = figuresOn(p, img);
          const boxes = photoBoxes(img);
          const words = p.lines.reduce((s, l) => s + l.text.split(" ").length, 0);
          if (figs.length) {
            for (const f of figs) {
              const [x, y, w, h] = f.box, id = `${d.key}-${p.page}-${figs.indexOf(f) + 1}`;
              const near = p.lines.filter((l) => l.y > y - 0.06 && l.y < y + h + 0.08 && l.x < x + w && l.x + l.w > x && !(l.y > y + 0.01 && l.y + l.h < y + h - 0.01)).map((l) => l.text).join(" | ").slice(0, 500);
              const inside = p.lines.filter((l) => l.y > y && l.y + l.h < y + h && l.x > x && l.x + l.w < x + w).map((l) => l.text).join(" ").slice(0, 200);
              found.push({ id, key: d.key, page: p.page, crop: [r3(x), r3(y), r3(x + w), r3(y + h)], photo: f.photo, number: f.number, printed: f.caption.slice(0, 400), near, inside });
              const file = join(dir, `${id}.jpg`);
              const W = img.w / 100, H = img.h / 100, dpi = Math.max(40, Math.min(200, Math.round(460 / (W * w))));
              await run("pdftoppm", ["-f", String(p.page), "-l", String(p.page), "-r", String(dpi), "-x", String(Math.round(x * W * dpi)), "-y", String(Math.round(y * H * dpi)), "-W", String(Math.round(w * W * dpi)), "-H", String(Math.round(h * H * dpi)), "-jpeg", "-singlefile", pdf, file.slice(0, -4)], { timeout: 90_000 });
              tiles.push({ file, label: `${id} ${f.photo ? "photo" : "drawing"}` });
            }
          } else if (boxes.length || (words < 120 && p.lines.length < 30)) {
            // A page with a picture the cutter did not pair, or a page with little print: shown whole.
            const file = join(dir, `${d.key}-page-${p.page}.jpg`);
            await run("pdftoppm", ["-f", String(p.page), "-l", String(p.page), "-scale-to", "330", "-jpeg", "-singlefile", pdf, file.slice(0, -4)], { timeout: 90_000 });
            pages.push({ file, label: `${d.key} p${p.page}${boxes.length ? " *" : ""}` });
          }
        } catch (e) { log.push(`page ${d.key} ${p.page}: ${e.message}`); }
        seq += 1;
      }
    }));
    log.push(`${d.key}: ${found.filter((f) => f.key === d.key).length} proposals, ${pages.filter((t) => t.label.startsWith(`${d.key} `)).length} other picture-like pages`);
  }
  const order = (a, b) => a.label.localeCompare(b.label, undefined, { numeric: true });
  await writeFile(join(out, "proposals.json"), JSON.stringify(found.sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true })), null, 1));
  await writeFile(join(out, "sheets.json"), JSON.stringify([
    { name: "proposals", cols: 3, tile: 440, tiles: tiles.sort(order) },
    { name: "pages", cols: 5, tile: 330, tiles: pages.sort(order) },
  ]));
}

async function lookMode(req, out, log) {
  const dir = join(out, "t"); await mkdir(dir, { recursive: true });
  const tiles = [];
  for (const p of req.pages) {
    try {
      const pdf = await pdfOf(p.url, log);
      const file = join(dir, `${p.key}-look-${p.page}.jpg`);
      await run("pdftoppm", ["-f", String(p.page), "-l", String(p.page), "-scale-to", String(p.size ?? 1000), "-jpeg", "-singlefile", pdf, file.slice(0, -4)], { timeout: 90_000 });
      tiles.push({ file, label: `${p.key} p${p.page}`, grid: true, turn: p.turn ?? 0 });
    } catch (e) { log.push(`ERROR look ${p.key} ${p.page}: ${e.message}`); }
  }
  await writeFile(join(out, "sheets.json"), JSON.stringify(tiles.map((t, i) => ({ name: `look-${i + 1}`, cols: 1, tile: 1000, tiles: [t] }))));
}

async function cutMode(req, out, log) {
  const dir = join(out, "t"); await mkdir(dir, { recursive: true });
  const tiles = [], rows = [];
  let k = 0;
  for (const d of req.docs) {
    let pdf;
    try { pdf = await pdfOf(d.doc, log); } catch (e) { log.push(`ERROR ${d.doc}: ${e.message}`); continue; }
    for (const [page, crop, caption, turn] of d.figures) {
      k += 1;
      const base = join(CACHE, `cut-${k}`), file = join(dir, `cut-${String(k).padStart(3, "0")}.jpg`);
      try {
        // As scripts/build-bank.mjs renderPage: the long edge at 3200, a quarter turn clockwise when marked, then the crop.
        await run("pdftoppm", ["-f", String(page), "-l", String(page), "-singlefile", "-jpeg", "-jpegopt", "quality=92", "-scale-to", "3200", pdf, base], { timeout: 180_000 });
        rows.push({ k, page, crop, caption, turn: turn ?? 0, src: `${base}.jpg`, file });
        tiles.push({ file, label: `${k} p${page}`, src: `${base}.jpg`, crop, turn: turn ?? 0 });
      } catch (e) { log.push(`ERROR cut p${page}: ${e.message}`); }
    }
  }
  await writeFile(join(out, "cut.json"), JSON.stringify(rows.map(({ src, file, ...r }) => r), null, 1));
  await writeFile(join(out, "sheets.json"), JSON.stringify([{ name: "cut", cols: 4, tile: 420, tiles, cut: true }]));
}

const reqs = [JSON.parse(await readFile("work/request.json", "utf8"))].flat();
const stamp = process.env.STAMP ?? String(Date.now());
for (const [i, req] of reqs.entries()) {
  const out = join("out", req.topic ?? "fetch", `${stamp}-${i + 1}-${req.mode}`);
  await mkdir(out, { recursive: true });
  const log = [];
  try {
    if (req.mode === "fetch") await fetchMode(req, out, log);
    else if (req.mode === "scan") await scanMode(req, out, log);
    else if (req.mode === "look") await lookMode(req, out, log);
    else if (req.mode === "cut") await cutMode(req, out, log);
    else log.push(`unknown mode ${req.mode}`);
  } catch (e) { log.push(`ERROR ${e?.stack ?? e}`); }
  await writeFile(join(out, "log.txt"), log.join("\n") + "\n");
  console.log(out); console.log(log.join("\n"));
}

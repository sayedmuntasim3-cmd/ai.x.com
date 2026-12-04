/**
 * Writes who-worked.json for one finished film: reads the reports the run left on disk, asks
 * `engine/src/who-worked.mjs` for the record, and saves it (and the markdown table) next to the film.
 *
 * Node-only (reads the filesystem). Never fatal: a film that cannot write this file still ships, and the
 * reason is printed instead.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildWhoWorked, whoWorkedTable } from "../engine/src/who-worked.mjs";

/** @param {string} file */
const readJson = (file) => {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return null;
  }
};

/**
 * @param {{ run: string, film?: string, report?: any, judgePath?: string, outBase?: string, log?: (line: string) => void }} o
 * @returns {{ ok: boolean, file?: string, table?: string, ran?: number, notRun?: number, error?: string }}
 */
export function writeWhoWorked(o) {
  const log = o.log ?? (() => {});
  try {
    const files = {};
    for (const name of ["voice-report.json", "words.json", "understanding.json", "pictures-plan.json", "pictures.json", "agents-plan.json", "vision.json", "eyes-verdicts.json", "s7.md", "judge.json"]) {
      const file = join(o.run, name);
      files[name] = name.endsWith(".md") ? (existsSync(file) ? readFileSync(file, "utf8") : null) : existsSync(file) ? readJson(file) : null;
    }
    const judge = o.judgePath && existsSync(o.judgePath) ? readJson(o.judgePath) : files["judge.json"];
    const doc = buildWhoWorked({ film: o.film ?? "", files, report: o.report ?? null, judge });
    const base = o.outBase ?? join(o.run, "who-worked");
    const file = `${base}.json`;
    writeFileSync(file, JSON.stringify(doc, null, 1));
    const table = whoWorkedTable(doc);
    writeFileSync(`${base}.md`, table + "\n");
    // The Boss's pre-render review (voice films: run/boss-review.*) travels with the film artifact.
    for (const ext of ["json", "md"]) { const f = join(o.run, `boss-review.${ext}`); if (existsSync(f)) writeFileSync(`${base}.boss-review.${ext}`, readFileSync(f, "utf8")); }
    log(`who-worked: ${doc.ran} module(s) ran, ${doc.notRun} did not run (${file})`);
    return { ok: true, file, table, ran: doc.ran, notRun: doc.notRun };
  } catch (e) {
    const error = String(/** @type {any} */ (e)?.message ?? e).slice(0, 400);
    log(`! who-worked.json could not be written (${error}); the film is unaffected.`);
    return { ok: false, error };
  }
}

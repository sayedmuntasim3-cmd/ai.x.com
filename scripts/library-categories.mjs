/**
 * The category tree of the owner's Drive library (engine/src/owner-category.mjs): every catalogued file in one place (bridge / collapse,
 * dam / standing, offshore / fire ...), the best-graded first, written to engine/data/owner-library-categories.json for the engine and
 * the studio. With --sheet it also writes the owner's sheet (CATEGORIES.md + CATEGORIES.csv). Nothing on Drive is moved.
 *   node scripts/library-categories.mjs [--sheet dir]
 */
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { buildCategoryIndex, categorize, categoryLabel } from "../engine/src/owner-category.mjs";
import { FOLDER_NAMES } from "./library-catalog.mjs";

/** Folder name -> niche (engine/data/owner-library.json categories). @param {any} lib */
export function folderNiches(lib) {
  /** @type {Record<string, string>} */ const out = {};
  for (const [niche, c] of Object.entries(lib?.categories ?? {})) for (const id of /** @type {any} */ (c).folders ?? []) out[FOLDER_NAMES[id] ?? id] = niche;
  return out;
}

const csvCell = (/** @type {any} */ v) => { const s = String(v ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

async function main() {
  const { values: a } = parseArgs({ options: { sheet: { type: "string" }, catalog: { type: "string", default: join("engine", "data", "owner-library-catalog.json") } } });
  const catalog = JSON.parse(await readFile(/** @type {string} */ (a.catalog), "utf8"));
  const lib = JSON.parse(await readFile(join("engine", "data", "owner-library.json"), "utf8"));
  const niches = folderNiches(lib), tree = buildCategoryIndex(catalog, { folderCategory: niches });
  const keys = Object.keys(tree).sort((x, y) => tree[y].usable - tree[x].usable);
  await writeFile(join("engine", "data", "owner-library-categories.json"), JSON.stringify({ made: new Date().toISOString(), from: catalog.made, files: catalog.files,
    note: "Category tree of the owner's Drive library (engine/src/owner-category.mjs). best = usable file ids, best grade first. Drive itself is not reorganised.",
    categories: Object.fromEntries(keys.map((k) => [k, tree[k]])) }).replace(/\],"/g, '],\n"'));
  console.log(`library-categories: ${keys.length} categories from ${catalog.files} files.`);
  if (!a.sheet) return;
  const rows = [["category", "ক্যাটাগরি", "kind", "era", "grade", "usable", "folder", "serial", "what it shows", "link"]];
  const items = [...catalog.items].map((f) => ({ f, c: categorize(f) })).sort((x, y) => x.c.category.localeCompare(y.c.category) || (y.f.grade ?? 0) - (x.f.grade ?? 0));
  for (const { f, c } of items) {
    const niche = niches[f.folder], key = niche && !/^engineering/.test(niche) ? `${niche}/${c.category}` : c.category;
    rows.push([key, categoryLabel(c.category).bn, c.kind, c.era, f.grade ?? "", f.usable ? "yes" : "no", f.folder, f.serial, f.caption ?? "", `https://drive.google.com/file/d/${f.id}/view`]);
  }
  await writeFile(join(a.sheet, "CATEGORIES.csv"), rows.map((r) => r.map(csvCell).join(",")).join("\n"));
  const md = [`# Owner's Drive library by category`, ``, `Made ${new Date().toISOString().slice(0, 16)}Z from the catalog of ${catalog.made?.slice(0, 10)} (${catalog.files} files). One row a category, most usable files first. Full list: CATEGORIES.csv.`, ``,
    `| Category | ক্যাটাগরি | Files | Usable | Clips | Old look |`, `|---|---|---|---|---|---|`, ...keys.map((k) => `| ${k} | ${tree[k].bn} | ${tree[k].files} | ${tree[k].usable} | ${tree[k].clips} | ${tree[k].old} |`)];
  await writeFile(join(a.sheet, "CATEGORIES.md"), md.join("\n") + "\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();

/**
 * The owner's look (1 Jan 2027, docs/research/thumbnails/owner-look), chosen by the platform: which verdict, which
 * photograph of the whole thing, and what stands in the lens. render/thumb-owner.py draws it; it is the FIRST thumbnail of a
 * film (render/thumb-pop.mjs), the older looks follow as second and third.
 */
import { execFile } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const exec = promisify(execFile);
const DRAW = fileURLToPath(new URL("./thumb-owner.py", import.meta.url));
const PROPS = fileURLToPath(new URL("./assets/props/", import.meta.url));

/**
 * Two or three words, a verdict and not a description, in this order: what broke (the film's own part), what the people did,
 * then what the ground or water did. Each rule needs the script to say it.
 * @type {{ words: string, part?: string, says?: RegExp }[]}
 */
const VERDICTS = [
  { part: "hanger", says: /\brods?\b[^.?!]*\b(?:was|were) changed\b|\bchanged\b[^.?!]*\brods?\b|\btwo (?:separate |shorter |offset )?rods\b|\b(?:single|one)[- ](?:hanger[- ])?rod\b/i, words: "1 CHANGED ROD" },
  { part: "eyebar", words: "1 TINY CRACK" },
  { part: "pier", words: "NO PROTECTION" },
  { part: "gusset", words: "TOO THIN" },
  { says: /\bno (?:real |proper )?spillway\b/i, words: "NO SPILLWAY" },
  { says: /\bbefore the concrete\b|\bconcrete\b[^.?!]*\b(?:one day|1 day|not yet) (?:old|cured|hardened)\b/i, part: "anchor", words: "LOADED TOO SOON" },
  { part: "joint", says: /\bpunching shear\b/i, words: "1 FATAL FLAW" },
  { says: /\bwarn(?:ing|ings|ed)\b[^.?!]*\b(?:ignored|nothing was done|brushed aside|dismissed)\b|\bignored\b[^.?!]*\bwarn/i, words: "WARNING IGNORED" },
  { says: /\bopened a door\b|\bchange (?:its )?course\b|\bnew path (?:to|became)\b|\bleave its (?:bed|channel)\b/i, words: "IT WANTS OUT" },
  { says: /\bunderm(?:ine|ined|ining)\b|\bscour(?:ed|ing)?\b/i, words: "EATEN FROM BELOW" },
];

/** @param {string} narration @param {string | null | undefined} part @param {{ words: string, device: string }[]} lines popWords' lines */
export function ownerWords(narration, part, lines) {
  const text = String(narration ?? "");
  const hit = VERDICTS.find((v) => (v.part ? v.part === part : false) || (v.says ? v.says.test(text) : false));
  if (hit) return hit.words;
  const short = lines.find((l) => l.device !== "toll" && l.device !== "size" && !/["“”]/.test(l.words) && /^\S+(?: \S+){1,2}$/.test(l.words) && !/^BUILT TO\b/.test(l.words));
  return short?.words ?? (/\b(?:flaw|design (?:error|mistake))\b/i.test(text) ? "1 FATAL FLAW" : lines.find((l) => l.device !== "toll")?.words ?? "");
}

/** The part of the niche a film's words name, when no cause is known: our render of it, and what a real photograph of it is called.
 * @type {[string, RegExp, RegExp?][]} */
const NAMED = [
  ["column", /\bpunching shear\b|\bcolumns?\b[^.?!]*\bpunched\b/i],
  ["bolt", /\bhanger rods?\b|\bnut and (?:a )?washer\b/i, /\b(?:box beam|beam section|support beam|hanger|washer)\b/i],
  ["cable", /\bcables? (?:snapped|broke|parted)\b/i],
  ["gate", /\b(?:spillway|sill|flood) gates?\b|\bgates? (?:failed|tore|gave way)\b/i],
  ["bolt", /\b(?:bolts?|rivets?)\b[^.?!]*\b(?:sheared|snapped|broke)\b/i],
  ["valve", /\bvalves?\b[^.?!]*\b(?:stuck|failed|open)\b/i],
  ["gauge", /\b(?:pressure )?gauges?\b/i],
];
const PROP_OF = { joint: "column", pier: "column", anchor: "bolt", hanger: "bolt", eyebar: "plate", gusset: "plate", pipe: "valve", outlet: "valve", gauges: "gauge" };
/** A photograph of the broken thing itself, by its own record. */
const BROKEN = /\b(?:stub of the collapsed|collapsed wing|breach|broken (?:bolt|rod|cable|eyebar|gate|pipe|column)|bottom bolt|torn|sheared|fractured)\b/i;

const words = (/** @type {any} */ m) => `${m.title ?? ""} ${m.description ?? ""}`;

/** The photograph that shows the whole thing: seen whole, clear, large, with its outline in hand. Pure. @param {any[]} shown */
export function wholePicture(shown) {
  const share = (/** @type {any} */ m) => Number(m.cutout?.sure >= 0.4 && m.cutout.share >= 0.03 && m.cutout.share <= 0.6);
  const worth = (/** @type {any} */ m) =>
    1.6 * (m.whole ?? 0.4) + (m.clear ?? 0.4) + Math.min(1, (m.width || 900) / 1600) + 0.5 * share(m) - 2 * Math.min(0.4, Number(m.people) || 0)
    - (/\b(?:report|figure|page \d|diagram|map|sign)\b/i.test(words(m)) ? 1.2 : 0) + 0.25 * Math.max(0, Number(m.thumb) || 0);
  return [...shown].filter((m) => m.kind !== "video" || m.width >= 900).sort((a, b) => worth(b) - worth(a))[0] ?? null;
}

/**
 * What the lens or the foreground holds: the part's real photograph where there is one, else our own render of it.
 * Pure but for the files. @param {{ part: any, narration: string, pictures: any[], main: any }} o
 * @returns {{ file: string, mode: "lens" | "object", real: any } | null}
 */
export function helperFor(o) {
  const id = o.part?.part ?? null, named = NAMED.find(([, re]) => re.test(o.narration));
  const prop = (id && /** @type {Record<string, string>} */ (PROP_OF)[id]) || named?.[0] || null;
  // A slab on its column: the laboratory's replicas are cluttered, so the broken joint is always our own render.
  const photo = id ? o.part.photo : named?.[2];
  const real = o.part?.real ? o.part.real : prop === "column" ? null : o.pictures.find((m) => m !== o.main && m.path && ((photo?.test(words(m)) ?? false) || BROKEN.test(words(m))));
  if (real) return { file: real.path, mode: "lens", real };
  if (!prop) return null;
  const file = join(PROPS, `${prop}.png`);
  // A gauge or a valve is an object anyone knows: it stands free, as in the owner's own picture. A broken part goes under the lens.
  return existsSync(file) ? { file, mode: prop === "gauge" || prop === "valve" ? "object" : "lens", real: null } : null;
}

/**
 * Draw the owner's look. Never throws. @param {{ out: string, run?: string, narration: string, shown: any[], lines: any[], part: any, model: string | null,
 *   python?: string, log: (l: string) => void, mayMark: (m: any) => boolean }} o
 * @returns {Promise<any | null>} { m, words, file, r, helper }
 */
export async function drawOwner(o) {
  try {
    const m = wholePicture(o.shown), said = ownerWords(o.narration, o.part?.part, o.lines);
    if (!m || !said) return null;
    const helper = helperFor({ part: o.part, narration: o.narration, pictures: o.shown, main: m });
    const file = join(o.out, ".pop-owner.jpg"), req = join(o.out, ".pop-owner.json");
    const at = (/** @type {string | undefined} */ f) => (f && o.run && existsSync(join(o.run, f)) ? join(o.run, f) : null);
    writeFileSync(req, JSON.stringify({
      image: m.path, out: file, words: said, model: o.model, focus: m.focus, cutout: m.cutout?.sure >= 0.4 ? at(m.cutout.file) : null, colourFrom: at(m.colourised),
      spot: o.mayMark(m) ? m.point : null, part: helper?.file ?? null, mode: helper?.mode,
    }));
    const r = JSON.parse(String((await exec(o.python ?? "python3", [DRAW, req], { timeout: 240e3 })).stdout).trim().split("\n").pop() ?? "{}");
    return r.ok ? { m, words: said, file, r, helper } : null;
  } catch (e) {
    o.log(`the owner's look was not drawn: ${String(/** @type {any} */ (e)?.message ?? e).split("\n")[0].slice(0, 160)}`);
    return null;
  }
}

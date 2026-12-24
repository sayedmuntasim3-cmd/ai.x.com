/**
 * The credits of a finished film for its upload kit: every picture's source page and licence, every music track,
 * and the YouTube "altered or synthetic content" disclosure when an AI illustration was on screen. Pure (browser + Node).
 *
 * The kit is first built when the film is planned, before any picture or track is fetched, so its description can only say
 * "credited in the report". After the render the report knows each picture's licence; this module turns that into the
 * lines YouTube's description carries (CC BY needs them; public domain and CC0 still say where they came from).
 */

import { checkLicense } from "./license-check.mjs";
import { creditFaults } from "./credit-chips.mjs";
import { drawnRecord } from "./illustration.mjs";

export const CREDITS = Object.freeze({ descriptionBudget: 2200, maxLine: 200 });

/** @param {string} url */
function domainOf(url) { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; } }

/** "File:Figure_5.30_a_-_NARA_-_70172364.jpg" from a Commons page, else the last path part. @param {string} url */
export function pictureTitle(url) {
  try {
    const u = new URL(url);
    const arc = /^\/details\/([^/]+)(?:\/page\/([^/]+))?/.exec(u.pathname);
    if (arc && /archive\.org$/.test(u.hostname)) return arc[2] ? `${arc[1]}, page ${arc[2]}` : arc[1];
    const last = decodeURIComponent(u.pathname.split("/").filter(Boolean).pop() ?? "").replace(/^File:/i, "").replace(/\.(jpe?g|png|gif|tiff?|webp|svg)$/i, "").replace(/_/g, " ").trim();
    return last || u.hostname;
  } catch { return String(url ?? ""); }
}

/** A picture whose licence asks for its author by name (CC BY). @param {string} licence */
const asksAuthor = (licence) => /\bCC[- ]?BY\b|^attribution licence/i.test(licence);

/** "CC BY 2.0" and the address of its text, or the licence as it stands. @param {string} licence */
function licenceLine(licence) {
  if (!asksAuthor(licence)) return licence;
  const v = /\bCC[- ]?BY[- ](\d\.\d)\b/i.exec(licence)?.[1];
  return v ? `CC BY ${v}, https://creativecommons.org/licenses/by/${v}/` : "CC BY";
}

/**
 * A picture the studio drew itself, with the model's page as its source. The page is added here and not on the pick, because the
 * repeat rules read two shots with one source page as one picture. A film rendered before 24 Dec 2026 wrote its drawings as
 * "Illustration (Workers AI <model>)": read as the same record.
 * @template {{ licence?: string | null, sourcePageUrl?: string | null }} T @param {T} l @returns {T}
 */
function withDrawnRecord(l) {
  const model = /^(?:Illustration \(Workers AI (.+)\)|AI-generated illustration made by the studio with (.+) \(.+)$/.exec(String(l?.licence ?? "").trim());
  if (!model) return l;
  const r = drawnRecord(model[1] ?? model[2]);
  return { ...l, licence: r.licence.name, sourcePageUrl: l.sourcePageUrl || r.sourcePageUrl };
}

/**
 * The distinct pictures of a film with the licence each one carries; a picture with no licence is listed apart.
 * @param {{ url?: string, sourcePageUrl?: string | null, licence?: string | null, creator?: string | null }[]} licences film.report.json `licences`
 */
export function pictureSources(licences) {
  /** @type {Map<string, { title: string, url: string, domain: string, licence: string, creator: string }>} */
  const seen = new Map();
  /** @type {string[]} */
  const unlicensed = [];
  for (const l of licences ?? []) {
    const page = String(l?.sourcePageUrl ?? "").trim();
    const licence = String(l?.licence ?? "").trim();
    if (!page || !licence) { unlicensed.push(String(l?.url ?? page ?? "?")); continue; }
    if (!seen.has(page)) seen.set(page, { title: /^AI-generated illustration/.test(licence) ? "AI illustrations (not photographs)" : pictureTitle(page), url: page, domain: domainOf(page), licence, creator: String(l?.creator ?? "").trim() });
  }
  return { sources: [...seen.values()], unlicensed };
}

/** Pictures on screen that an owner's AI illustration made (their ids or urls carry "owner-ai-") or the studio drew itself. @param {any[]} video timeline.video */
export function aiPictures(video) {
  return (video ?? []).filter((v) => v && (v.ai === true || v.aiGenerated === true || v.illustration === true || /owner-ai-/.test(`${v.id ?? ""} ${v.url ?? ""} ${v.sourcePageUrl ?? ""}`))).length;
}

/**
 * Every picture's licence judged by the film's own licence check (license-check.mjs): safe, safe with credit, or flagged
 * (unknown, non-commercial, all rights reserved). One row per distinct source page, so the owner sees what to replace.
 * @param {{ url?: string, sourcePageUrl?: string | null, licence?: string | null }[]} licences film.report.json `licences`
 */
export function licenceSafety(licences) {
  /** @type {Map<string, { page: string, licence: string, problems: string[] }>} */
  const flagged = new Map();
  let safe = 0;
  let credit = 0;
  const list = licences ?? [];
  for (const l of list) {
    const r = checkLicense({ license: String(l?.licence ?? "") });
    if (r.safe) { safe++; if (r.needsAttribution) credit++; continue; }
    const page = String(l?.sourcePageUrl ?? l?.url ?? "?");
    if (!flagged.has(page)) flagged.set(page, { page, licence: String(l?.licence ?? "").trim() || "none on record", problems: r.problems });
  }
  const unsafe = [...flagged.values()];
  return { total: list.length, safe, needsCredit: credit, unsafe, ok: unsafe.length === 0 };
}

/**
 * The description's credit block: pictures (as many as the budget holds, the rest named by count and by credits.txt), then music.
 * CC BY pictures come first, grouped by author, and no author is ever dropped for room: the licence asks for the name.
 * @param {{ sources: { title: string, url: string, domain: string, licence: string, creator?: string }[] }} pictures
 * @param {string[]} musicLines one line per track used (musicAttribution)
 */
export function creditsBlock(pictures, musicLines) {
  /** @type {string[]} */
  const out = [];
  if (pictures.sources.length) {
    out.push("Pictures and sources");
    let used = 0;
    let shown = 0;
    /** @type {Map<string, string[]>} */
    const authors = new Map();
    const named = pictures.sources.filter((s) => s.creator && asksAuthor(s.licence));
    for (const s of named) { const k = `${s.creator}, ${licenceLine(s.licence)}`; authors.set(k, [...(authors.get(k) ?? []), s.title.replace(/ \(\d{6,}\)$/, "").slice(0, 60)]); }
    const share = Math.floor(CREDITS.descriptionBudget * 0.7 / Math.max(1, authors.size));
    for (const [who, titles] of authors) {
      let line = `- Photos by ${who}, via ${named.find((s) => who.startsWith(`${s.creator},`))?.domain}: `;
      let k = 0;
      while (k < titles.length && (k === 0 || line.length + titles[k].length + 2 < share)) { line += `${k ? "; " : ""}${titles[k]}`; k += 1; }
      if (k < titles.length) line += `; and ${titles.length - k} more`;
      out.push(line); used += line.length + 1; shown += titles.length;
    }
    for (const s of pictures.sources) {
      if (named.includes(s)) continue;
      const line = `- ${s.title.slice(0, 80)} (${s.licence}, ${s.domain}) ${s.url}`.slice(0, CREDITS.maxLine);
      if (used + line.length > CREDITS.descriptionBudget) break;
      out.push(line); used += line.length + 1; shown++;
    }
    if (shown < pictures.sources.length) out.push(`+ ${pictures.sources.length - shown} more pictures, each with its licence, in credits.txt`);
  }
  if (musicLines.length) { if (out.length) out.push(""); out.push("Music", ...musicLines.map((l) => `- ${l}`)); }
  return out.join("\n");
}

/** The generic line the planning-time kit carries. */
export const GENERIC_PICTURES_LINE = /^Pictures: free-licence archives[^\n]*$/m;

/**
 * The kit's description with the real credits in place of the generic line (or after the chapters when the line is gone).
 * @param {string} description @param {string} block
 */
export function withCredits(description, block) {
  if (!block) return description;
  if (GENERIC_PICTURES_LINE.test(description)) return description.replace(GENERIC_PICTURES_LINE, block);
  return `${description.trimEnd()}\n\n${block}`;
}

/**
 * Everything the finisher needs, from the film's report and timeline.
 * @param {{ report: any, timeline: any, music?: { title?: string, creator?: string, licence?: string, attribution?: string }[], musicAttribution: (r: any[]) => string[] }} o
 */
export function finishCredits(o) {
  const used = (o.report?.licences ?? []).map(withDrawnRecord);
  const pictures = pictureSources(used);
  const musicLines = o.musicAttribution(o.music ?? []);
  const ai = aiPictures(o.timeline?.video ?? []);
  const cues = (o.report?.musicCues?.played ?? 0);
  const lic = licenceSafety(used);
  const faults = creditFaults(o.timeline?.video ?? []);
  const wrong = faults.filter((f) => f.why === "wrong-credit"), nameless = new Set(faults.filter((f) => f.why === "no-author").map((f) => f.page));
  const checks = [
    { code: "credits-match", ok: wrong.length === 0, detail: wrong.length ? `${wrong.length} shot(s) credit another picture than the one shown: ${wrong.slice(0, 5).map((f) => f.id).join(", ")}` : "every credit on screen belongs to its picture" },
    { code: "authors-named", ok: nameless.size === 0, detail: nameless.size ? `${nameless.size} CC BY picture(s) with no author on record, replace before upload: ${[...nameless].slice(0, 3).join("; ")}` : "every CC BY picture names its author" },
    { code: "pictures-licensed", ok: pictures.unlicensed.length === 0, detail: pictures.unlicensed.length ? `${pictures.unlicensed.length} picture(s) with no licence or source page` : `${pictures.sources.length} pictures, each with source page and licence` },
    { code: "licences-safe", ok: lic.ok, detail: lic.ok ? `${lic.safe} of ${lic.total} pictures under a safe licence (${lic.needsCredit} need a credit, all credited)` : `${lic.unsafe.length} source(s) with an unknown or unsafe licence: ${lic.unsafe.slice(0, 3).map((u) => `${u.licence} ${u.page}`).join("; ")}` },
    { code: "music-credited", ok: cues === 0 || musicLines.length > 0, detail: cues === 0 ? "no music played" : musicLines.length ? `${musicLines.length} track credit(s) for ${cues} cue(s) played` : `${cues} music cue(s) played but no track credit is on record` },
    { code: "ai-disclosure", ok: true, detail: ai ? `${ai} AI illustration shot(s): "Altered or synthetic content" must be Yes` : "no AI illustration on screen" },
  ];
  return {
    pictures, musicLines, aiIllustrations: ai, checks, licence: lic,
    safety: lic.unsafe.map((u) => ({ severity: "warn", code: "licence-unsafe", detail: `${u.licence}: ${u.page}` })),
    block: creditsBlock(pictures, musicLines),
    creditsText: ["Pictures", ...pictures.sources.map((s) => `${s.title}${s.creator ? `, by ${s.creator}` : asksAuthor(s.licence) ? ", AUTHOR NOT ON RECORD" : ""} | ${licenceLine(s.licence)} | ${s.url}`), ...(pictures.unlicensed.length ? ["", "NO LICENCE ON RECORD:", ...pictures.unlicensed] : []), ...(lic.unsafe.length ? ["", "UNSAFE OR UNKNOWN LICENCE (replace before upload):", ...lic.unsafe.map((u) => `${u.licence} | ${u.page}`)] : []), "", "Music", ...(musicLines.length ? musicLines : ["none on record"]), ""].join("\n"),
    aiNote: ai ? `${ai} AI illustration shot(s): set "Altered or synthetic content" to Yes in YouTube Studio` : "",
  };
}

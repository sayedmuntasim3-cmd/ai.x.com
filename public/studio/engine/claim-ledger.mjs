/**
 * The claim ledger of a voiceover film (mission §3.2): every verifiable thing the voice says — a number, a date,
 * a named person, organisation or place — with the moment it is said, what this run can back it with, and its state.
 *
 * Why it exists: on the 7 Dec 2026 Hyatt film there was no artifact at all that said where a fact came from
 * (`docs/missions/permanent-improvement/AUDIT-2026-12-10.md`, R4: `claim` had 0 hits in the voice path). The script
 * coach only advised. This writes the record.
 *
 * Pure: no model, no network, the same answer every run. Nothing is rewritten and nothing is removed from the film:
 * a claim with no source is marked "needs-review" so a person can look, it is never silently dropped or changed.
 *
 * States:
 * - `supported`  the topic pack carries this figure or name with its own citation (`keyNumbers[].source`).
 * - `sourced`    a research-crew search found an archive item for it (the seeable's own queries, `sources`).
 * - `needs-review` the voice says it and this run has no source for it.
 *
 * @typedef {"number" | "date" | "person" | "org" | "place"} ClaimKind
 * @typedef {{ sc: string, at: number | null, kind: ClaimKind, claim: string, value: number | null, state: "supported" | "sourced" | "needs-review", source: string, why: string, count: number, scenes: string[] }} Claim
 */

const LEDGER_KINDS = new Set(["number", "date", "person", "org", "place"]);

/** The digits of a text as numbers: "1,600 people" → [1600]. @param {any} text */
const digitsOf = (text) => [...String(text ?? "").matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((m) => Number(m[0].replace(/,/g, ""))).filter((v) => Number.isFinite(v));

/** A value written as a number or a figure word ("114", "2,700", "1.6 million") → 1600000. @param {any} raw */
export function claimValue(raw) {
  const t = String(raw ?? "").replace(/,/g, "").trim();
  const m = /(-?\d+(?:\.\d+)?)\s*(thousand|million|billion)?/i.exec(t);
  if (!m) return null;
  const scale = { thousand: 1e3, million: 1e6, billion: 1e9 }[/** @type {"thousand" | "million" | "billion"} */ (String(m[2] ?? "").toLowerCase())] ?? 1;
  const v = Number(m[1]) * scale;
  return Number.isFinite(v) ? Math.round(v * 1000) / 1000 : null;
}

/**
 * The topic pack's own figures, with the citation it carries for each.
 * @param {any} pack
 * @returns {{ value: number, text: string, source: string }[]}
 */
export function packFigures(pack) {
  const list = Array.isArray(pack?.keyNumbers) ? pack.keyNumbers : [];
  return list
    .map((/** @type {any} */ k) => ({ value: claimValue(k?.value ?? k?.text), text: String(k?.text ?? k?.value ?? ""), source: String(k?.source ?? pack?.source ?? "") }))
    .filter((/** @type {{ value: number | null }} */ k) => k.value !== null);
}

/** Every word the pack says about the film, lower case (used to confirm a name, never to invent one). @param {any} pack */
function packVocabulary(pack) {
  const parts = [pack?.title, pack?.topic, ...(Array.isArray(pack?.timeline) ? pack.timeline.map((/** @type {any} */ t) => t?.text) : []), ...(Array.isArray(pack?.keyNumbers) ? pack.keyNumbers.map((/** @type {any} */ k) => k?.text) : [])];
  return parts.filter(Boolean).join(" ").toLowerCase();
}

/**
 * The ledger of one film.
 * @param {{ scenes?: any[], crew?: any[], pack?: any, sources?: Record<string, string>, check?: { findings: any[] } | null, evidence?: { text: string, url: string }[] }} o
 *   scenes: the voice's scenes ({ sc, start, narration })
 *   crew: the research crew's scenes ({ sc, seeables } or { sc, tags }) — the same list the picture search used
 *   pack: the topic pack for this film (keyNumbers with their citations), when one exists
 *   check: the fact check of the same scenes (engine/src/fact-check.mjs): it read the sentence, so its verdict outranks a bare equal number
 *   evidence: sentences of the opened sources; a name is confirmed by them, never by our own shot script
 *   sources: optional map of a seeable's name → the archive page its search found
 * @returns {{ claims: Claim[], checked: number, supported: number, sourced: number, needsReview: number, share: number | null, note: string }}
 */
export function claimLedger(o = {}) {
  const scenes = Array.isArray(o.scenes) ? o.scenes : [];
  const crew = Array.isArray(o.crew) ? o.crew : [];
  const startOf = new Map(scenes.map((/** @type {any} */ s) => [String(s?.sc ?? ""), Number(s?.start)]));
  const figures = packFigures(o.pack);
  const evidence = Array.isArray(o.evidence) && o.evidence.length ? o.evidence.map((e) => ({ url: e.url, low: String(e.text).toLowerCase() })) : null;
  const vocab = evidence ? "" : packVocabulary(o.pack);
  const findings = Array.isArray(o.check?.findings) ? o.check.findings : [];
  const sourceOf = o.sources && typeof o.sources === "object" ? o.sources : {};
  /** @type {Map<string, Claim>} */
  const byKey = new Map();
  for (const c of crew) {
    const sc = String(c?.sc ?? "");
    const list = Array.isArray(c?.seeables) && c.seeables.length ? c.seeables : Array.isArray(c?.tags) ? c.tags : [];
    for (const s of list) {
      const kind = String(s?.kind ?? "");
      if (!LEDGER_KINDS.has(kind)) continue;
      const claim = String(s?.name ?? "").trim();
      if (!claim) continue;
      const value = kind === "number" || kind === "date" ? (Number.isFinite(Number(s?.value)) ? Number(s.value) : digitsOf(claim)[0] ?? null) : null;
      // One entry per claim: a figure is the same claim however the scene first wrote it ("114" / "114 people").
      const k = value !== null && (kind === "number" || kind === "date") ? `${kind}:#${value}` : `${kind}:${claim.toLowerCase()}`;
      const at = Number.isFinite(Number(s?.at)) ? Number(s.at) : startOf.get(sc) ?? null;
      let state = /** @type {Claim["state"]} */ ("needs-review");
      let source = "";
      let why = "the voice says it and this run has no source for it";
      if (kind === "number" || kind === "date") {
        const same = value === null ? [] : findings.filter((f) => (!f.sc || f.sc === sc) && (f.value === value || digitsOf(f.said).includes(value)));
        const read = same.find((f) => f.verdict === "confirmed") ?? same.find((f) => ["wrong", "doubtful", "disputed"].includes(f.verdict)) ?? null;
        const hit = value === null || read ? null : figures.find((f) => f.value === value);
        if (read?.verdict === "confirmed") { state = "supported"; source = read.source?.url ?? ""; why = `the source says "${String(read.quote).slice(0, 160)}"`; }
        else if (read) { source = read.source?.url ?? ""; why = `the source says ${read.found}: "${String(read.quote).slice(0, 160)}"`; }
        else if (hit) { state = "supported"; source = hit.source; why = `the topic pack's figure "${hit.text}"`; }
      }
      if (state === "needs-review" && sourceOf[claim]) { state = "sourced"; source = String(sourceOf[claim]); why = "a research search found this item"; }
      const named = evidence && kind !== "number" && kind !== "date" && state === "needs-review" ? evidence.find((e) => e.low.includes(claim.toLowerCase())) : null;
      if (named) { state = "supported"; source = named.url; why = "an opened source names it"; }
      if (state === "needs-review" && kind !== "number" && kind !== "date" && vocab.includes(claim.toLowerCase())) { state = "supported"; source = "topic pack"; why = "the topic pack names it"; }
      const had = byKey.get(k);
      if (had) { had.count += 1; if (!had.scenes.includes(sc)) had.scenes.push(sc); continue; }
      byKey.set(k, { sc, at: Number.isFinite(Number(at)) ? Number(at) : null, kind: /** @type {ClaimKind} */ (kind), claim, value, state, source, why, count: 1, scenes: [sc] });
    }
  }
  const claims = [...byKey.values()].sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
  const supported = claims.filter((c) => c.state === "supported").length;
  const sourced = claims.filter((c) => c.state === "sourced").length;
  const needsReview = claims.length - supported - sourced;
  const share = claims.length ? Math.round(((supported + sourced) / claims.length) * 1000) / 1000 : null;
  return {
    claims,
    checked: claims.length,
    supported,
    sourced,
    needsReview,
    share,
    note: claims.length ? "" : "the crew found no number, date or named thing to record",
  };
}

/**
 * The ledger as the text beside the film.
 * @param {ReturnType<typeof claimLedger>} ledger
 */
export function claimLedgerMarkdown(ledger) {
  const pct = ledger.share === null ? "n/a" : `${Math.round(ledger.share * 1000) / 10} %`;
  const lines = [`# Claim ledger`, "", `${ledger.checked} claims: ${ledger.supported} supported by a source, ${ledger.sourced} sourced by a search, ${ledger.needsReview} need review (${pct} backed).`, ""];
  if (!ledger.checked) { lines.push(ledger.note || "No claim to record."); return lines.join("\n"); }
  lines.push("| at | scene | kind | claim | state | source |", "|---|---|---|---|---|---|");
  for (const c of ledger.claims) {
    const at = c.at === null ? "—" : `${Math.floor(c.at / 60)}:${(c.at % 60).toFixed(1).padStart(4, "0")}`;
    lines.push(`| ${at} | ${c.scenes.join(", ")}${c.count > 1 ? ` (${c.count}×)` : ""} | ${c.kind} | ${c.claim.replace(/\|/g, "/")} | ${c.state} | ${(c.source || "—").replace(/\|/g, "/")} |`);
  }
  lines.push("", "The owner's words are never changed by this file. A claim marked `needs-review` is a prompt for a person, not a verdict.");
  return lines.join("\n");
}

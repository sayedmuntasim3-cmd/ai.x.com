/**
 * The fact check as the owner reads it: only the lines that need eyes, each with what the source says and its link.
 * Pure text; the studio and the film run write it beside the film.
 */
/** @param {string} s */
const cell = (s) => String(s ?? "").replace(/\s+/g, " ").replace(/\|/g, "/").trim();
const cut = (/** @type {string} */ s, n = 220) => { const t = cell(s); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
const clock = (/** @type {number | null} */ at) => (at === null || !Number.isFinite(at) ? "" : ` at ${Math.floor(at / 60)}:${String(Math.floor(at % 60)).padStart(2, "0")}`);

/** The order the owner should look in. */
export const FLAGGED = Object.freeze(["wrong", "doubtful", "disputed"]);

/** @param {ReturnType<typeof import("./fact-check.mjs").factCheck>} check @param {any} pack */
export function factCheckMarkdown(check, pack) {
  const c = check.counts;
  const out = [`# Fact check: ${pack?.subject ?? ""}`, "",
    `${check.checked} claims read against ${pack?.sources?.length ?? 0} opened sources (${pack?.quality?.official ?? 0} official): ${c.confirmed} confirmed, ${c.wrong} the source contradicts, ${c.doubtful} doubtful, ${c.disputed} where sources disagree, ${c.unsure} seen but not clearly the same fact, ${c.unsourced} not found.`,
    "Your words are never changed. \"Not found\" means the opened pages do not mention it, not that it is wrong.", ""];
  const names = /** @type {Record<string, string>} */ ({ wrong: "The source says something else", doubtful: "Look at these", disputed: "Sources disagree" });
  for (const v of FLAGGED) {
    const rows = check.findings.filter((f) => f.verdict === v);
    if (!rows.length) continue;
    out.push(`## ${names[v]} (${rows.length})`, "");
    for (const f of rows) {
      out.push(`- **You say "${cell(f.said)}"${clock(f.at)}:** ${cut(f.sentence)}`, `  - Source${f.source ? ` ([${cell(f.source.site)}](${f.source.url}))` : ""}: **${cell(f.found)}**. "${cut(f.quote, 260)}"`);
      for (const o of f.others ?? []) out.push(`  - Also: **${cell(o.found)}**. "${cut(o.quote, 160)}" (${o.url})`);
    }
    out.push("");
  }
  const lost = check.findings.filter((f) => f.verdict === "unsourced" || f.verdict === "unsure");
  if (lost.length) out.push(`## No clear source yet (${lost.length})`, "", ...lost.map((f) => `- "${cell(f.said)}"${clock(f.at)}: ${cut(f.sentence, 160)}${f.near ? `\n  - Closest in the sources: **${cell(f.near.found)}**. "${cut(f.near.quote, 160)}" (${f.near.url})` : ""}`), "");
  const causes = check.causes.filter((x) => x.verdict === "unsourced");
  if (causes.length) out.push(`## Causes with no matching source sentence (${causes.length})`, "", ...causes.map((x) => `- ${cut(x.sentence)}`), "");
  const ok = check.findings.filter((f) => f.verdict === "confirmed");
  if (ok.length) out.push(`## Confirmed (${ok.length})`, "", "| You say | Source says | Where |", "|---|---|---|", ...ok.map((f) => `| ${cell(f.said)} | ${cell(f.found)}: ${cut(f.quote, 140)} | ${f.source ? `[${cell(f.source.site)}](${f.source.url})` : ""} |`), "");
  if (pack?.sources?.length) out.push("## Sources opened", "", ...pack.sources.map((/** @type {any} */ s) => `- ${s.tier === 1 ? "Official or engineering record" : s.tier === 2 ? "Reference" : "Other"}: [${cell(s.title) || s.site}](${s.url})`), "");
  return out.join("\n");
}

/** The flagged lines in one short text for the film page. @param {ReturnType<typeof import("./fact-check.mjs").factCheck>} check @param {number} [max] */
export function factLines(check, max = 6) {
  const rows = check.findings.filter((f) => FLAGGED.includes(f.verdict)).sort((a, b) => FLAGGED.indexOf(a.verdict) - FLAGGED.indexOf(b.verdict));
  return rows.slice(0, max).map((f) => `"${cell(f.said)}"${clock(f.at)} / ${cell(f.found)}${f.verdict === "disputed" && f.others?.[0] ? ` or ${cell(f.others[0].found)}` : ""} (${f.source?.site ?? ""})`).join("; ") + (rows.length > max ? ` +${rows.length - max}` : "");
}

/**
 * The script doctor's notes as the owner reads them: the score, line by line what a viewer would feel, the facts to look
 * at, and the improved version to voice. Pure text; the studio downloads it and local/script-doctor.mjs writes it.
 */
import { say } from "./messages.mjs";
import { clockOf, DOCTOR_DIMS } from "./script-doctor.mjs";
import { FLAGGED } from "./fact-report.mjs";

/** The flagged lines of a fact check, worst first, as short rows. @param {any} check */
export const flaggedRows = (check) => FLAGGED.flatMap((v) => (check?.findings ?? []).filter((/** @type {any} */ f) => f.verdict === v).map((/** @type {any} */ f) => ({ verdict: v, said: f.said, sentence: f.sentence, found: f.found, quote: f.quote, url: f.source?.url ?? "", site: f.source?.site ?? "" })));

/**
 * @param {{ topic: string, before: any, after?: any, text?: string, changes?: any[], parts?: any[], by?: string, stopped?: string, check?: any, sources?: number, lang?: "en" | "bn" }} o
 */
export function doctorMarkdown(o) {
  const lang = o.lang ?? "en", L = (/** @type {string} */ code, /** @type {any} */ params = {}) => say({ code, params }, lang);
  const out = [`# ${L("doctor.title")}: ${o.topic}`, "", L("doctor.total", { before: o.before.total ?? "-", after: o.after?.total ?? "-" }), "", L("doctor.ruler"), "", `| | ${L("doctor.before")} | ${L("doctor.after")} |`, "|---|---|---|"];
  for (const d of DOCTOR_DIMS) out.push(`| ${L(`doctor.dim.${d.id}`)} | ${o.before.score[d.id] ?? "-"} | ${o.after?.score[d.id] ?? "-"} |`);
  out.push("", `## ${L("doctor.notes", { count: o.before.notes.length })}`, "", ...o.before.notes.map((/** @type {any} */ n) => `- **${clockOf(n.at)}** ${L(n.code, n.params)}\n  > ${n.text}`));
  if (o.check) {
    const rows = flaggedRows(o.check);
    out.push("", `## ${L("doctor.facts", { checked: o.check.checked, confirmed: o.check.counts.confirmed, flagged: rows.length, sources: o.sources ?? 0 })}`, "", ...rows.map((r) => `- ${L("doctor.factRow", { said: r.said, found: r.found })} ([${r.site}](${r.url}))\n  > ${r.sentence}`));
  }
  if (o.text) out.push("", `## ${L("doctor.improved")}`, "", L(o.by === "brain" ? "doctor.byBrain" : "doctor.byCode"), "", ...(o.changes ?? []).map((c) => `- ${L(`doctor.change.${c.kind}`, { at: clockOf(c.at) })}`), "", "---", "", o.text);
  return out.join("\n") + "\n";
}

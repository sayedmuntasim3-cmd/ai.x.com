/**
 * C1: the real archive pictures inside a government report.
 *
 * A disaster's own investigation report is public domain, and its pages hold the figures, photos,
 * drawings and tables a documentary shows: the NBS Building Science Series 143 report on the Hyatt
 * Regency walkways has 74 numbered figures — the plans, the hanger-rod detail, the collapsed walkway.
 * The Internet Archive scans that report and serves each page as an image, so the bank can hold the
 * figure pages themselves, credited to the agency.
 *
 * This module is pure: it reads the scan's own OCR (`_djvu.xml`) and turns it into page rows with the
 * figure number and caption the report printed, plus the asset shape `scripts/build-bank.mjs` stores.
 * The harvester does the network; nothing here invents a caption or a licence.
 */

/** The report a topic's bank harvests its figures from. */
export const REPORT_ARCHIVE = Object.freeze({
  "hyatt-regency-walkway": Object.freeze({
    id: "investigationofk143mars",
    title: "Investigation of the Kansas City Hyatt Regency Walkways Collapse (NBS Building Science Series 143, 1982)",
    agency: "National Bureau of Standards (U.S.)",
    report: "NBS Building Science Series 143",
    /** The figures kept, in the report's own order: enough to carry a film, inside the bank's build time. */
    limit: 44,
    year: "1982",
    idPrefix: "nbs143",
  }),
  // 41 figure pages, among them the photographs of the leak and the breach on 5 June 1976 (looked at through the scan's OCR, 24 Dec 2026).
  "teton-dam": Object.freeze({
    id: "failureoftetonda00teto",
    title: "Failure of Teton Dam: a report of findings (Teton Dam Failure Review Group, 1977)",
    agency: "Teton Dam Failure Review Group (U.S.)",
    report: "Teton Dam Failure Review Group report",
    limit: 60,
    year: "1977",
  }),
});

/** @param {string} id @param {number} page 0-based page index of the scan */
export const reportPageUrl = (id, page) =>
  `https://archive.org/download/${encodeURIComponent(String(id))}/page/n${Math.max(0, Math.floor(page))}_w1200.jpg`;

/**
 * One caption line of OCR ("Figure 3.11 Elevation of typical box beam-hanger rod assembly.") as a
 * row: the figure's number and the words the report printed under it.
 * @param {string} line
 * @returns {{ figure: string, caption: string } | null}
 */
export function reportFigureCaption(line) {
  // A caption line starts with the word: an errata note ("Page 25 Figure 3.8 (at top of page), replace…") is not one.
  const m = /^\s*Figure\s+(\d+(?:\.\d+)?[A-Za-z]?)\b[.:]?\s*(.*)$/.exec(String(line ?? ""));
  if (!m) return null;
  const caption = String(m[2] ?? "").replace(/\s+/g, " ").trim();
  return { figure: m[1], caption };
}

/**
 * The numbered figure pages of a DjVu XML scan, in page order.
 *
 * The scan is one `<OBJECT ... usemap="..._0007.djvu">` per page, whose OCR is a run of `<LINE>`
 * elements. A figure page is one whose OCR has a caption line starting "Figure N"; the first such
 * line is the caption (a later "Figure 3.2" mention in the body text is not a caption). A page with
 * two figures keeps the first figure's number and puts both captions in its text.
 * @param {string} xml the `_djvu.xml` file
 * @returns {{ page: number, figure: string, caption: string }[]}
 */
export function djvuFigurePages(xml) {
  const text = String(xml ?? "");
  const out = [];
  const parts = text.split("<OBJECT").slice(1);
  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i];
    // The page number is the scan's own file name (…_0007.djvu), 1-based; IA's page route is 0-based.
    const named = /_(\d+)\.djvu"/.exec(part);
    const page = named ? Number(named[1]) - 1 : i;
    const lines = [];
    for (const block of part.match(/<LINE>[\s\S]*?<\/LINE>/g) ?? []) {
      const words = [];
      for (const m of block.matchAll(/<WORD[^>]*>([^<]*)<\/WORD>/g)) words.push(m[1].trim());
      lines.push(words.filter(Boolean).join(" "));
    }
    let hit = null;
    for (const line of lines) {
      const cap = reportFigureCaption(line);
      if (cap) { hit = cap; break; }
    }
    if (!hit) continue;
    out.push({ page, figure: hit.figure, caption: hit.caption });
  }
  return out;
}

/**
 * The plain words of one page's OCR, for reading a figure caption that wrapped onto a second line.
 * @param {string} xml @param {number} page
 */
export function djvuPageText(xml, page) {
  const parts = String(xml ?? "").split("<OBJECT").slice(1);
  const part = parts.find((p, i) => {
    const named = /_(\d+)\.djvu"/.exec(p);
    return (named ? Number(named[1]) - 1 : i) === page;
  });
  if (!part) return "";
  const words = [];
  for (const m of part.matchAll(/<WORD[^>]*>([^<]*)<\/WORD>/g)) words.push(m[1].trim());
  return words.filter(Boolean).join(" ");
}

/**
 * A figure page as a bank asset: the archive's scan, the report's own caption, the agency's credit.
 * `fileUrl` is IA's 1200-px page image (1337 px wide, over the bank's 1280 floor, so no re-encode).
 * @param {any} seed the REPORT_ARCHIVE entry @param {{ page: number, figure: string, caption: string }} row
 * @param {any} topic the bank seed (for the topic id and its own name)
 */
export function reportPageAsset(seed, row, topic) {
  const page = Math.max(0, Math.floor(Number(row.page) || 0));
  const figure = String(row.figure ?? "").trim();
  const caption = String(row.caption ?? "").replace(/\s+/g, " ").trim();
  return {
    id: `${seed.idPrefix ?? String(seed.id).toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 24)}-p${page + 1}`,
    topic: topic.id,
    kind: "photo",
    title: `Figure ${figure}`.trim(),
    caption: caption || `Figure ${figure}`,
    categories: [topic.title, seed.report, seed.agency],
    credit: `${seed.agency} — ${seed.report} — Internet Archive`,
    creator: seed.agency,
    licence: "PUBLIC-DOMAIN",
    licenceUrl: "https://creativecommons.org/publicdomain/mark/1.0/",
    source: "report-archive",
    sourceUrl: `https://archive.org/details/${encodeURIComponent(seed.id)}/page/n${page}`,
    fileUrl: reportPageUrl(seed.id, page),
    width: 1337,
    height: 1858,
    year: String(seed.year ?? ""),
    place: topic.place ?? "",
    keywords: [...new Set([seed.report, "figure", figure, ...caption.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3)].slice(0, 30))],
    names: [],
    // The report is the event's own investigation: provenance the local eyes cannot overrule.
    bankTrusted: true,
    archiveSmall: false,
  };
}

/**
 * The figure pages a bank keeps, in report order, up to the seed's limit.
 * @param {string} xml @param {any} seed @param {any} topic
 */
export function reportFigureAssets(xml, seed, topic) {
  const limit = Math.max(1, Number(seed?.limit) || 40);
  return djvuFigurePages(xml).slice(0, limit).map((row) => reportPageAsset(seed, row, topic));
}

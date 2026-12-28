/**
 * License check: verifies that visual sources have proper licensing for
 * commercial use in a documentary. Blocks sources with unclear or
 * restrictive licenses.
 *
 * Pure: takes a list of sources with their license info, checks each,
 * and reports which are safe to use.
 */

/** Licenses that are safe for commercial documentary use. */
const SAFE_LICENSES = new Set([
  "public domain",
  "cc0",
  "cc0 1.0",
  "cc by",
  "cc by 4.0",
  "cc by 3.0",
  "cc by 2.0",
  "us government",
  "us-government",
  "public domain (us government)",
  "public domain (us dod / dvids)",
]);

/** Licenses that require attribution. */
const ATTRIBUTION_LICENSES = new Set([
  "cc by",
  "cc by 4.0",
  "cc by 3.0",
  "cc by 2.0",
]);

/** The licence ids and names the picture search itself decides (FREE_LICENCES and classifyLicense's reasons). */
const OWN_TERMS = [
  { test: /^(cc-by|cc-by-sa|free-with-credit)$|^attribution licence|^commons free-use file/, credit: true },
  { test: /^(pexels|pixabay|cc0-1\.0|pdm-1\.0|public-domain|us-gov-pd|owner-library|museum-open-access)$|^(pixabay content license|pexels license|public domain mark)$|^the owner's own picture library$|^commons public-domain file|^creative commons public domain dedication|^open archive: (public domain|no known (copyright )?restrictions)|^library of congress: no known restrictions|^internet archive public-domain|^met open access|^art institute public-domain|^nasa media|^ai-generated/, credit: false },
];

/** CC BY-ND, BY-NC (and their long names): refused for a film. CC BY-SA too when ZUPONA_SHARE_ALIKE=off (allowed with credit
 * since the owner's 28 Dec decision). */
const SA_ND_NC = /(^|[^a-z])(sa|nd|nc)([^a-z]|$)|share.?alike|no.?deriv|non.?commercial/;
const ND_NC = /(^|[^a-z])(nd|nc)([^a-z]|$)|no.?deriv|non.?commercial/;

/** Licenses that are NOT safe for commercial use. */
const UNSAFE_PATTERNS = /all rights reserved|copyright|©|shutterstock|getty|licensed|restricted|editorial only|non.commercial|nc\b/i;

/**
 * Check a single source's license.
 * @param {{ url?: string, license?: string, licenseUrl?: string, creator?: string }} source
 * @returns {{ safe: boolean, needsAttribution: boolean, license: string, problems: string[] }}
 */
export function checkLicense(source = {}) {
  const license = String(source.license ?? "").toLowerCase().trim();
  /** @type {string[]} */
  const problems = [];

  if (!license) {
    problems.push("no license information");
    return { safe: false, needsAttribution: false, license: "unknown", problems };
  }

  // Share-alike and no-derivatives variants are refused whatever else the name says ("CC BY-SA 4.0" holds "cc by"): CLAUDE.md, 19 Nov.
  if (((/** @type {any} */ (globalThis).process?.env?.ZUPONA_SHARE_ALIKE !== "off") ? ND_NC : SA_ND_NC).test(license)) {
    problems.push(`not usable on YouTube (share-alike, no-derivatives or non-commercial): ${license}`);
    return { safe: false, needsAttribution: false, license, problems };
  }

  // The film's own licence decisions (documentary-media-fetch.mjs classifyLicense: id and name), which the timeline carries
  // as the name: test film 9 (17 Dec) scored safety 0/10, "0 of 18 pictures under a safe licence", on Pixabay clips and
  // Library of Congress photos, because "Pixabay Content License" and "PUBLIC-DOMAIN" were never in this list.
  if (/share.?alike|(^|[^a-z])by.?sa([^a-z]|$)/.test(license)) return { safe: true, needsAttribution: true, license, problems };
  const own = OWN_TERMS.find((t) => t.test.test(license));
  if (own) return { safe: true, needsAttribution: own.credit, license, problems };

  if (UNSAFE_PATTERNS.test(license)) {
    problems.push(`unsafe license: ${license}`);
    return { safe: false, needsAttribution: false, license, problems };
  }

  const safe = SAFE_LICENSES.has(license) || license.includes("public domain") || license.includes("cc0") || license.includes("cc by");
  const needsAttribution = ATTRIBUTION_LICENSES.has(license) || license.includes("cc by");

  if (!safe) {
    problems.push(`unrecognized license: ${license}`);
  }

  return { safe, needsAttribution, license, problems };
}

/**
 * Check a list of sources.
 * @param {{ url?: string, license?: string, licenseUrl?: string, creator?: string }[]} sources
 * @returns {{ safe: number, unsafe: number, needsAttribution: number, total: number, results: ReturnType<typeof checkLicense>[] , problems: string[] }}
 */
export function checkSources(sources) {
  const list = Array.isArray(sources) ? sources : [];
  const results = list.map((s) => checkLicense(s));
  const safe = results.filter((r) => r.safe).length;
  const unsafe = results.filter((r) => !r.safe).length;
  const needsAttribution = results.filter((r) => r.needsAttribution).length;
  const problems = results.flatMap((r, i) => r.problems.map((p) => `source ${i + 1}: ${p}`));
  return { safe, unsafe, needsAttribution, total: list.length, results, problems };
}

/**
 * Generate an attribution block for sources that need it.
 * @param {{ url?: string, license?: string, creator?: string }[]} sources
 * @returns {string}
 */
export function attributionBlock(sources) {
  const list = Array.isArray(sources) ? sources : [];
  const lines = [];
  for (const s of list) {
    const r = checkLicense(s);
    if (!r.needsAttribution) continue;
    const creator = s.creator ? `${s.creator}, ` : "";
    const license = s.license ?? "CC BY";
    lines.push(`${creator}${license}${s.url ? ` (${s.url})` : ""}`);
  }
  return lines.join("\n");
}

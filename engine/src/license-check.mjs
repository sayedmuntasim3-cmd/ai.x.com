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

/** Licenses that are NOT safe for commercial use. */
const UNSAFE_PATTERNS = /all rights reserved|copyright|©|shutterstock|getty|licensed|restricted|editorial only|non.commercial|nc\b/i;

/**
 * Check a single source's license.
 * @param {{ url?: string, license?: string, licenseUrl?: string, creator?: string }} source
 * @returns {{ safe: boolean, needsAttribution: boolean, license: string, problems: string[] }}
 */
export function checkLicense(source = {}) {
  const license = String(source.license ?? "").toLowerCase().trim();
  const problems = [];

  if (!license) {
    problems.push("no license information");
    return { safe: false, needsAttribution: false, license: "unknown", problems };
  }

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

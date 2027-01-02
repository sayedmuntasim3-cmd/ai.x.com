// Which of the bank build's quiet sources are broken and which only had nothing: two subjects that must have pictures, each source's own
// reader, counts and error words only (no key, nothing written). Run by archive-probe.yml.
import { brokenSources, harvestDigitalCommonwealth, harvestDvids, harvestEuropeana, harvestNasaSvs, harvestNypl, harvestSmithsonian } from "./build-bank.mjs";

const SOURCES = /** @type {[string, (t: any, o: any, s: any) => Promise<any[]>][]} */ ([["dvids", harvestDvids], ["smithsonian", harvestSmithsonian], ["europeana", harvestEuropeana], ["nypl", harvestNypl], ["digital-commonwealth", harvestDigitalCommonwealth], ["nasa-svs", harvestNasaSvs]]);
const total = {}, errors = [];
for (const title of ["Hoover Dam", "bridge construction"]) {
  console.log(`\n== ${title}`);
  for (const [name, read] of SOURCES) {
    const topic = { id: "probe", title, aliases: [], things: [], commonsCategories: [], commonsQueries: [], locQueries: [], nasaQueries: [], mustSay: [], year: "", place: "" };
    const stats = { errors: [], refusedUnrelated: 0, refusedLicence: 0, refusedSmall: 0, refusedKind: 0, refusedSize: 0, refusedNotPicture: 0, refusedLogo: 0, refusedDuplicate: 0, resized: 0, samples: [] };
    const got = await read(topic, { delayMs: 250, perSource: 20, limit: 40 }, stats).catch((e) => { stats.errors.push(`${name}: ${e.message}`); return []; });
    total[name] = (total[name] ?? 0) + got.length;
    errors.push(...stats.errors);
    console.log(`  ${name}: ${got.length} candidates; refused ${stats.refusedUnrelated} unrelated, ${stats.refusedLicence} licence, ${stats.refusedSmall} small${stats.errors.length ? `; ${stats.errors.length} errors, first: ${stats.errors[0].slice(0, 160)}` : ""}`);
  }
}
console.log(`\nSOURCES BROKEN: ${brokenSources(total, errors).join(", ") || "none"}`);

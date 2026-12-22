// Pictures: which places a film's narration gets a map for, and why the rest get none (raw geocoder and Wikipedia
// answers). Read-only. node scripts/place-probe.mjs --script docs/voices/v2/12-teton-dam-v2.txt --topic "Teton Dam"
import { readFile } from "node:fs/promises";
import { geocodeHits, mapPointsFor, placeCandidates, wikiSpot, SPOT_WORDS } from "../engine/src/gazetteer.mjs";

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const text = await readFile(arg("--script", "docs/voices/v2/12-teton-dam-v2.txt"), "utf8");
const topic = String(arg("--topic", "Teton Dam"));
const topicPlaces = placeCandidates(topic).filter((n) => SPOT_WORDS.test(n));
const names = placeCandidates(text).slice(0, 24);
console.log(`candidates (${names.length}): ${names.join(" | ")}`);
console.log(`topic places: ${topicPlaces.join(" | ") || "none"}`);
for (const n of [...topicPlaces, ...names]) {
  let hits = [];
  try { hits = await geocodeHits(n); } catch (e) { console.log(`  ${n}: geocoder failed ${e?.message}`); }
  const same = hits.filter((h) => String(h.name).toLowerCase() === n.toLowerCase());
  console.log(`  ${n}: ${hits.length} hit(s), ${same.length} same-named: ${same.slice(0, 4).map((h) => `${h.name}/${h.admin1 ?? "-"}/${h.country_code ?? h.country ?? "-"}/${h.feature_code ?? "-"}/pop ${h.population ?? 0}`).join("; ") || hits.slice(0, 3).map((h) => `[${h.name}/${h.admin1}/${h.feature_code}]`).join("; ")}`);
  if (SPOT_WORDS.test(n)) { try { console.log(`    wiki: ${JSON.stringify(await wikiSpot(n))}`); } catch (e) { console.log(`    wiki failed ${e?.message}`); } }
}
const pts = await mapPointsFor(names, { max: 10, topic: topicPlaces, log: (l) => console.log(l) });
console.log(`mapPointsFor -> ${pts.length}: ${pts.map((p) => `${p.name} (${p.lat}, ${p.lon}${p.context ? `, ${p.context}` : ""}; ${p.source})`).join(" | ")}`);

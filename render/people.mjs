// One person, one look, for any story (owner, 2 Jan 2027). The visuals file names the people:
//   "people": [{ "name": "Randy Ezell", "short": "Ezell", "role": "Senior toolpusher", "where": "Off shift, in his cabin", "colour": "#ffc861" }]
// The first shot that says a person carries the name, role and place; later ones the short name only, small, in the same colour.
// A name is never set over a picture of people, over another card or over a shot that already has words on it.
import { showsPeople } from "../engine/src/named-people.mjs";

export const NAME_CARD = Object.freeze({ seconds: 3.6, least: 2.4, again: 45, colours: 4 });

const plain = (/** @type {unknown} */ s) => String(s ?? "").toLowerCase().replace(/[’']s\b/g, "").replace(/[^a-z0-9]+/g, " ").trim();

/**
 * @param {any[]} video changed in place @param {any[]} people @param {{ text: string, start: number }[]} words the spoken words
 * @returns {{ id: string, name: string, at: number, small: boolean }[]}
 */
export function nameCards(video, people, words) {
  let colours = 0;
  const list = (people ?? []).filter((p) => p?.name).map((p) => ({
    ...p, short: p.short || String(p.name).split(" ").pop(),
    colour: p.colour && colours++ < NAME_CARD.colours ? p.colour : "",
  }));
  const said = words.map((w) => ({ t: plain(w.text), at: Number(w.start) }));
  /** @type {any[]} */ const hits = [];
  for (const p of list) {
    const key = plain(p.short);
    for (const w of said) if (w.t === key) hits.push({ p, at: w.at });
  }
  hits.sort((a, b) => a.at - b.at);
  const last = new Map(), placed = [];
  for (const { p, at } of hits) {
    if (last.has(p.name) && at - last.get(p.name) < NAME_CARD.again) continue;
    const v = video.find((x) => at >= x.start - 0.001 && at < x.end);
    if (!v || v.type !== "clip" || v.moment || v.graphic || v.visualPlan || v.sequence || v.chapterTitle || v.coldOpen || v.lowerThird || v.text || showsPeople(v)) continue;
    const seconds = Math.min(NAME_CARD.seconds, v.end - at);
    if (seconds < NAME_CARD.least) continue;
    const small = last.has(p.name);
    const data = { name: small ? p.short : p.name, ...(small ? { small: true } : { role: p.role ?? "", where: p.where ?? "" }), ...(p.colour ? { colour: p.colour } : {}) };
    v.moment = { id: `WHO-${v.id}`, kind: "lowerThird", template: "lowerThird", data, at, seconds: Math.round(seconds * 100) / 100 };
    last.set(p.name, at);
    placed.push({ id: v.id, name: p.name, at, small });
  }
  return placed;
}

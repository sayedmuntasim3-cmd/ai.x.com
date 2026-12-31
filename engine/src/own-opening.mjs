/**
 * A recording that already opens on its own event needs no line lifted in front of it (26 Dec 2026).
 * Films 728, 731 and 751 opened on "The rig never let go.", film 750 on "A piece the size of an orange, they wrote": lines
 * from the middle that a new viewer cannot follow. The v5 scripts now say what happened in their first sentences, so the
 * cold-open teaser (teaser-voice.mjs) stays for recordings that start slowly. Pure (words in, answer out).
 */
import { teaserSentences } from "./teaser-voice.mjs";

/** How far into the recording the event must have been told. */
export const OWN_OPENING_SECONDS = 22;

const THING = /\b(dam|reservoir|bridge|span|walkways?|towers?|building|roof|tank|rig|platform|ship|vessel|tunnel|crane|levee|spillway|plant|reactor|train|plane|aircraft|shuttle|orbiter|rocket|vehicle|well|mine|pipeline|river|lake|wall of water|water|flood|molasses|structure)\b/i;
const HAPPENED = /\b(collapsed|exploded|burst|broke|breached|failed|gave way|fell|sank|crashed|derailed|ruptured|melted down|caught fire|burned|swept|tore|washed away|flooded|drowned|crumbled|snapped|killed|disintegrated|(?:began|started) to (?:disintegrate|collapse|fall|sink|burn|break up)|(?:was|were) torn apart|broke apart)\b/i;
const NOT_SAID = /\b(never|not|if|could|would|might|may|should|almost|nearly|possible|possibly|perhaps|imagine|suppose)\b|n['’]t\b/i;

/**
 * True when one of the first sentences names the thing and says, as a fact, what happened to it.
 * @param {{ text: string, start: number, end: number }[]} words @param {number} [within]
 */
export function opensOnItsEvent(words, within = OWN_OPENING_SECONDS) {
  const ws = (Array.isArray(words) ? words : []).filter((w) => w && Number.isFinite(Number(w.start)) && Number.isFinite(Number(w.end)));
  if (!ws.length) return false;
  const zero = Number(ws[0].start);
  const said = teaserSentences(ws);
  // A subordinate relative-time reference does not itself show a stated event.
  // "Before the dam collapsed, the gauge recorded a reading" describes a test.
  // Keep the independent clause when it is available; do not infer it.
  const asserted = (/** @type {string} */ text) => {
    if (/\?\s*$/.test(text)) return "";
    if (/^\s*(?:(?:about|roughly|nearly|just|only)\s+)?(?:[\w:-]+\s+){0,6}(?:before|after)\b/i.test(text)) {
      const comma = text.indexOf(",");
      return comma < 0 ? "" : text.slice(comma + 1).trim();
    }
    return text;
  };
  return said.some((s,i) => {
    if(s.from-zero>=within||s.to-zero>within+8)return false;
    const statement=asserted(s.text);
    const named=THING.test(statement)||(i>0&&/^it\b/i.test(statement)&&THING.test(said[i-1].text));
    return named&&HAPPENED.test(statement)&&!NOT_SAID.test(statement);
  });
}

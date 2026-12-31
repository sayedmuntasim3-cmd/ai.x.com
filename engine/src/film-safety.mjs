/**
 * Safety for YouTube and advertisers: the three Quality Checkers roles that run on the owner's own
 * transcript before a voiceover film is uploaded, as advice — never as an edit of his words.
 *
 *   quality-defamation        names a living person or a company with a bad act and no finding
 *   quality-sensitive-context graphic descriptions of death, or a victim shown as a picture
 *   quality-claim-language    absolute claims ("the worst ever") with no source
 *
 * Each finding carries the timecode of the line it is about, so the owner can look at that moment
 * himself. Nothing here changes the words, the cut or the upload: the kit's advice section and the
 * film's report carry the findings, and the picture rule below keeps a victim off the screen.
 * Pure (browser + Node): no disk, no network, no brain.
 */
import { ACCUSATION, FOUND_BY } from "./upload-kit.mjs";
import { stamp } from "./packaging.mjs";

/** A graphic description of a death: advised against, never edited out of his words. */
export const GRAPHIC_DEATH = /\b(blood[- ]?soaked|bleeding out|bled to death|burned alive|burnt alive|burned to death|decapitat\w*|dismember\w*|mangled|severed (head|limb|arm|leg)|body parts|guts|gore|charred remains|torn apart)\b/i;
/** An absolute claim a film cannot prove, and the record that would make it safe. */
export const ABSOLUTE = /\b(the worst|the best|the biggest|the deadliest|the most deadly|the only|never before|no one has ever|nobody has ever|first ever|always|impossible to)\b/i;
/** A named official body that itself made the finding ("The Missouri Licensing Board found the engineers guilty"): the sentence names its record. */
export const FINDING_BODY = /\b(board|committee|council|commission|agency|department|bureau|authority|tribunal|court|panel|inspectors?|investigators?)\b[^.!?]{0,60}\b(found|ruled|concluded|determined|revoked|convicted|fined|ordered)\b/i;
/**
 * The accusation word is denied or named as a legal idea ("without a showing of negligence", "strict liability"), or is
 * the legal standard itself ("courts usually required proof of negligence before anyone could be held liable", the
 * Johnstown film, 30 Dec 2026): no accusation.
 */
export const NEGATED_OR_LEGAL = /\b(without|no|not|never|nor|absence of|lack of|free of|rather than)\b[^.!?]{0,40}\b(negligen\w*|fraud\w*|corrupt\w*|criminal\w*|cheat\w*|lied|liar|stole|steal|scam\w*)\b|\b(strict liability|legal concept|the law of negligence|tort)\b|\b(requir\w*|need\w*|demand\w*|had to show|had to prove)\s+(?:a\s+|the\s+)?(proof|showing|evidence|finding)\s+of\s+(negligen\w*|fraud\w*)/i;
/** A picture of a victim is never drawn; this is the film's picture refusal for it. */
/**
 * A sentence that holds a superlative but asserts no ranking: a question (the Teton film asked "...the best dam engineers
 * in America...?"), or a hypothetical about what something cannot do ("the best core in the world will not save it").
 * Run 50332059096 scored these 3 as unsourced absolute claims.
 */
export const NOT_A_CLAIM = /\?\s*$|\b(?:will not|would not|won't|wouldn't|cannot|can't|could not|couldn't)\b/i;

export const VICTIM_PICTURE = /\b(victim|victims|body bag|coffin|body of|remains of|dead body)\b/i;

/**
 * @typedef {{ role: string, scene: string, at: number, stamp: string, code: string, severity: "warn" | "info", detail: string, advice: string }} SafetyFinding
 */

/**
 * The three roles' pass over the recording's own words.
 * @param {{ sc: string, start: number, narration: string }[]} scenes
 * @param {{ entities?: { name?: string }[], living?: boolean }} [o]
 * @returns {{ ok: boolean, findings: SafetyFinding[], roles: { role: string, ran: boolean, found: number }[], markdown: string }}
 */
export function safetyAdvice(scenes, o = {}) {
  /** @type {SafetyFinding[]} */
  const findings = [];
  const names = (o.entities ?? []).map((e) => String(e?.name ?? "").trim()).filter((n) => n.length >= 3);
  /** @param {string} sentence */
  const hasName = (sentence) => names.some((n) => sentence.toLowerCase().includes(n.toLowerCase())) || /\b(?:[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\b/.test(sentence.replace(/^[A-Z]/, ""));
  for (const scene of scenes ?? []) {
    const text = String(scene.narration ?? "");
    let offset = 0;
    for (const sentence of text.split(/(?<=[.!?])\s+/)) {
      const s = sentence.trim();
      const at = Number(scene.start) + offset;
      offset += sentence.length + 1;
      if (!s) continue;
      if (ACCUSATION.test(s) && !FOUND_BY.test(s) && !FINDING_BODY.test(s) && !NEGATED_OR_LEGAL.test(s) && hasName(s)) {
        findings.push({
          role: "quality-defamation", scene: scene.sc, at, stamp: stamp(at), code: "defamation-no-finding", severity: "warn",
          detail: `an accusation with no court, regulator or named record: "${s.slice(0, 140)}"`,
          advice: "name the finding and the record that made it (the court, the inquiry, the audit), or cut the sentence yourself; the film never edits it for you.",
        });
      }
      if (GRAPHIC_DEATH.test(s)) {
        findings.push({
          role: "quality-sensitive-context", scene: scene.sc, at, stamp: stamp(at), code: "graphic-death", severity: "warn",
          detail: `a graphic description of a death: "${s.slice(0, 140)}"`,
          advice: "advertisers may limit the film on this line; say what happened without the detail, or leave the film age-restricted on purpose — the words stay his.",
        });
      }
      if (ABSOLUTE.test(s) && !FOUND_BY.test(s) && !NOT_A_CLAIM.test(s)) {
        findings.push({
          role: "quality-claim-language", scene: scene.sc, at, stamp: stamp(at), code: "absolute-claim", severity: "warn",
          detail: `an absolute claim with no source: "${s.slice(0, 140)}"`,
          advice: "attribute it (\"then the largest\") or say whose measurement it is; a claim a viewer can check is a claim YouTube will not call misleading.",
        });
      }
      if (VICTIM_PICTURE.test(s)) {
        findings.push({
          role: "quality-sensitive-context", scene: scene.sc, at, stamp: stamp(at), code: "victim-picture-refused", severity: "info",
          detail: `the line speaks of a victim; the picture step refuses a victim's image here: "${s.slice(0, 120)}"`,
          advice: "the picture over this line is a place, a document or a diagram; never a body, a body bag or a relative in grief.",
        });
      }
    }
  }
  const roles = ["quality-defamation", "quality-sensitive-context", "quality-claim-language"].map((role) => ({ role, ran: true, found: findings.filter((f) => f.role === role).length }));
  const markdown = [
    "## Safe for YouTube and advertisers",
    ...(findings.length ? findings.map((f) => `- ${f.stamp} **${f.role}** ${f.detail}\n  - ${f.advice}`) : ["No line needs advice: no unsourced accusation, no graphic death, no absolute claim."]),
  ].join("\n");
  return { ok: findings.every((f) => f.severity !== "warn"), findings, roles, markdown };
}

/**
 * The names a picture of a living person would need a release for (footage-release-risk): the film's own
 * named people, so the picture step favours a place, a document or a wide frame over a face it may not show.
 * @param {{ name?: string }[]} entities
 */
export function privacyAdvice(entities) {
  const names = (entities ?? []).map((e) => String(e?.name ?? "").trim()).filter((n) => n.length >= 3);
  return {
    ok: true,
    names,
    advice: names.length
      ? `A face of a living person (${names.slice(0, 6).join(", ")}) needs a release for promotional use; without one the picture is a place, a document or a wide frame.`
      : "No living person is named, so no release is needed for a face.",
  };
}

/**
 * Whether a picture over this line would show a victim: a refusal the picture step must respect.
 * @param {string} narration
 */
export function refusesVictimPicture(narration) {
  return VICTIM_PICTURE.test(String(narration ?? ""));
}

# Phase 3 — narration Shorts picker (partial, draft)

**Fact:** This is a standalone Shorts-only change, not a new long-film story system. Existing whole-sentence boundaries, 45–58 second limits, story score, nonoverlap, and Quran path remain. The existing `shortStoryScore` delegates to `shortStoryAnalysis` with the same prior numeric preference, adding transparent setup/turn/payoff source cues. The cues are heuristics, not semantic verification. Reject obvious ASR fragments and forward teasers as payoffs. Exact duplicate nonempty hook and turn/payoff pair are refused; semantic deduplication is unmeasured.

**Opinion / selection strategy:** prioritize a complete cue set and a verbatim 3–7 word hook, then prefer a first second supported by matched footage candidates from existing shot-plan and match-score files. The helper `openingEvidence` measures overlap of those already-judged candidate intervals, requires kindFit/shows/not held/footage, and never treats missing, overlapping, duplicate-conflicting, or still evidence as footage. This is pre-render evidence only. Actual footage may have rendered differently; do not claim motion or relevance from the plan alone. No safe hook is represented by an empty string, never fabricated. The hook is quoted from the first three sentences (whole short sentence or conservative clause); the fragment/qualifier guards and ranking are a heuristic and still require meaning review.

## Teton run 51131939625: actual measured ASR and existing match-score/shot plan
Recovered the original run artifact, SHA256 `7f4548393cc9bc4c18992e7670cb57508c88a0947cd90933ff9de25c73be0caa`, matching the archive manifest. No film rerender. Reproduction:
```js
import fs from "node:fs";
import { pickVoiceShorts } from "./engine/src/shorts-pick.mjs";
const run = "/path/to/verified-artifact/run";
const read = name => JSON.parse(fs.readFileSync(run + "/" + name + ".json"));
const words = read("words");
const options = { duration: words.words.at(-1).end,
  shots: read("shots").shots, matchRows: read("match-score").rows };
console.log(JSON.stringify(pickVoiceShorts(words, options), null, 2));
```
Run the same command on base `84a29eecba9cd8cc82e87af2834860dc34a8101e` with the same actual inputs for the baseline.

| Version | Selected start/end (s) | Hook words | Opening plan evidence |
|---|---|---:|---|
| Before | 0.06–54.43 | 12 | Unknown |
| Before | 519.38–568.12 | 12 | Unknown |
| Before | 716.69–767.44 | 12 | Still candidate |
| After | 0.06–54.43 | 6 | Unknown |
| After | 445.75–493.94 | 4 | Still candidate |
| After | 746.88–798.83 | 6 | 1.0s matching footage candidate |

**Fact:** 3/3 shortened hooks from original source sentences or clauses versus 0/3 satisfying 3–7 before; 1/3 selected opening intervals has a full second of existing matched-footage candidate evidence versus 0/3 before. New picks remain non-overlapping and 45–58 seconds. 3/3 have ordered textual cues, and repeated output on same inputs was byte-identical. No-input fallback (as currently called by renderer) produces three different 4/6/6 word hooks but all openings correctly unknown. **Opinion:** the 4-word hook about a project moving forward is not necessarily an engaging hook; first and second openings remain unproven. These are improvements to selection, not actual Shorts quality ratings, nor A5/A9 proof. Need the finished film and actual rendered frames before acceptance.

## Integration and separation
Current renderer on main passes only words and duration. The visual preference is an optional argument, ready for integration, not yet live in its current caller. After integrator resolves #677 (which touches `render/shorts.mjs`), the wiring in the narration-only caller is:
```js
const matchRows = (await readJson(join(runDir, "match-score.json")))?.rows ?? [];
picks = pickVoiceShorts(filmWords, { count: o.count, duration: total, shots, matchRows });
```
Use the existing evidence JSON where present; ensure it remains optional and propagate selection cues into the Shorts report. Avoid overlapping writes to that open draft. No edits in Phase 3 to rendering, long-film selection, script generation, or Quran. The studio engine's mirrors are exact copies required by the existing synchronization test, not another implementation.

**Fact:** final 36/36 focused tests passed (picker, story doctor, studio mirror; 4 new tests in picker). Final strict engine JSDoc typecheck exit 0; dependencies installed successfully. Root npm test running, CI pending. Prior #677 GitHub run 51512633929 engine succeeded (engine tests, strict JSDoc, mechanism layout), but platform job was cancelled during ffmpeg installation, so not green overall.

## Phase log
24 Dec UTC, latest main `84a29eecba9cd8cc82e87af2834860dc34a8101e`. Checked all 14 open PR file lists before starting phase: #677, #676, #675, #674, #667, #665, #646, #612, #611, #610, #587, #95, #6, #4. No overlap in picker/story-only changes or exact mirror paths. Existing #677 owns renderer, #675 owns shared log. Draft; no merge, no calibrated score, paid API, new visual fetch, or long-film changes.

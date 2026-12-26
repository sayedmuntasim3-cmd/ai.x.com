# Jeddah megaproject: source-clock replay and subject guard (fixture only)

- Actual December 18 workflow 50233509756, source artifact 17198658467 (render pack and heard words) and film report artifact 17199364606 (timeline, QA). Source 187 shots, 1,517 aligned word entries (edit-pack; original audio unavailable), 596.6 s at 30 fps; prior final timeline 139 shots, 18,218 frames / 607.27 s. Not a newly rendered full movie. Original historic judge 1.2/10 not ready, 86% text cards; no new quality score.
- Real error: old final SC0008-1 57.10–60.20, 93 frames, shows a torsional bridge-deck failure while narration literally says “Now here is the twist. This tower was”. Current matcher still chooses the same erroneous preset.
- Local, isolated fixture removes tower from the bridge-only preset family and ignores the exact rhetorical twist idiom, without suppressing an actual subsequent bridge-deck action. Replayed all 187 source intervals using aligned word times: one changed decision, SC0008-1 at 57.11–60.215, 34→33 matched mechanism decisions; all other 186 decisions unchanged. Replayed all 139 historic final intervals: same one correction. Actual Jeddah tower-wind/pile/other matches still pass; explicit real Tacoma bridge mechanism preserved. 50 scoped tests pass including Chromium browser tests. Does not repair the old master, picture shortage, voice, or hook.
- All seven existing tower-specific 3D specs (wind sway, pile foundation, taper, concrete pumping, climbing formwork, facade, elevator zones) exist but none has a ready registered 3D clip in c0122871; actual render route falls back to existing graphics rather than pretend 3D exists.
- Fixture patch follows for coordinated integration only. #611 still owns overlapping motion-kit.mjs, #726/#733 renderer pending. Do not apply to production or merge this draft; no other team's files changed. Exact draft c0122871 CI 51865504056 both jobs passed. New main 593bc084 is unrelated voice PR #727, no animation overlap; no integration needed for this isolated audit.

```diff
diff --git a/render/graphics/motion-kit.mjs b/render/graphics/motion-kit.mjs
index 18123681..94d1f9bc 100644
--- a/render/graphics/motion-kit.mjs
+++ b/render/graphics/motion-kit.mjs
@@ -1148,7 +1148,7 @@ const PRESET_FAMILY = /** @type {Record<string, RegExp>} */ ({
   "gusset-plate": /\b(bridge|truss|span|girder|i-35w)\b/i,
   "truss-load-path": /\b(bridge|truss|span|girder|i-35w)\b/i,
   "deck-stiffness": /\b(bridge|suspension|span|girder|tacoma)\b/i,
-  "torsional-flutter": /\b(bridge|suspension|span|girder|tacoma|tower)\b/i,
+  "torsional-flutter": /\b(bridges?|suspension|span|girder|tacoma)\b/i,
 });
 
 /** @param {string} text @param {{ topic?: string }} o @returns {keyof typeof MECH_PRESETS | null} */
@@ -1182,7 +1182,10 @@ function rawMechanismPresetFor(text, o = {}) {
   if (/\b(hoop|bulg\w*|tank wall)\b/i.test(t)) return "hoop-stress";
   if (/\b(eyebar|chain link)\b/i.test(t)) return /\bcrack/i.test(t) ? "eyebar-crack" : "eyebar-pin";
   if (/\b(gusset)\b/i.test(t)) return "gusset-plate";
-  if (/\b(flutter|twist\w*|torsion\w*|oscillat\w*)\b/i.test(t)) return "torsional-flutter";
+  // A rhetorical hook ("here is the twist") is not a bridge failure. Strip
+  // just that idiom; a real physical word after it may still name the deck.
+  const physicalTwist = t.replace(/\b(?:here(?:'s| is)|that(?:'s| is)|there(?:'s| is)) (?:the|a) twist\b/gi, "");
+  if (/\b(flutter|twist\w*|torsion\w*|oscillat\w*)\b/i.test(physicalTwist)) return "torsional-flutter";
   if (/\b(plate girder|stiff\w*|deep truss)\b/i.test(t)) return "deck-stiffness";
   if (/\b(truss|load path)\b/i.test(t)) return "truss-load-path";
   if (/\b(hanger|rod from the ceiling|one long rod|two rod sets)\b/i.test(t)) return /\b(two|own rod|separate|doubled)\b/i.test(t) ? "hanger-rod-double" : "hanger-rod-single";
diff --git a/render/graphics/jeddah-guard-fixture.test.mjs b/render/graphics/jeddah-guard-fixture.test.mjs
new file mode 100644
index 00000000..de903bb9
--- /dev/null
+++ b/render/graphics/jeddah-guard-fixture.test.mjs
@@ -0,0 +1,19 @@
+import test from 'node:test';
+import assert from 'node:assert/strict';
+import { mechanismPresetFor } from './motion-kit.mjs';
+import { fillGraphicFor,graphicFor } from './from-shot.mjs';
+test('actual Jeddah hook never depicts a bridge breaking on a rhetorical twist',()=>{
+  const quote='Now here is the twist. This tower was';
+  assert.equal(mechanismPresetFor(quote,{topic:'tower'}),null);
+  assert.equal(fillGraphicFor(quote,'Jeddah Tower'),null);
+  assert.notEqual(graphicFor({type:'card',shotType:'diagram',text:quote,filmTopic:'Jeddah Tower'})?.data?.title,'Torsional flutter');
+  assert.notEqual(mechanismPresetFor("A tower oscillates.",{topic:'Jeddah Tower'}),'torsional-flutter');
+  assert.equal(mechanismPresetFor("Here's the twist. The tower was",{topic:'tower'}),null);
+  assert.equal(mechanismPresetFor("Here is the twist.",{topic:'Tacoma Narrows Bridge'}),null);
+});
+test('real bridge failure and tower mechanisms still match',()=>{
+ assert.equal(mechanismPresetFor('The deck twisted in the wind.',{topic:'Tacoma Narrows Bridge'}),'torsional-flutter');
+ assert.equal(mechanismPresetFor('Here is the twist. The deck twisted in the wind.',{topic:'Tacoma Narrows Bridge'}),'torsional-flutter');
+ assert.equal(mechanismPresetFor('Gravity pulls down. Wind pushes sideways.',{topic:'Jeddah Tower'}),'tower-wind-sway');
+ assert.equal(mechanismPresetFor('raft supported by 270 bored piles.',{topic:'Jeddah Tower'}),'pile-foundation');
+});

```

## Actual 3D geometry proof, not a registered bank clip

The generic pile foundation preset was not safe to render into a movie: its buried components below z=0 were occluded by the renderer's default opaque ground plane. Actual Blender 4.3.2 rendered 1280x720, 24 fps, 16 samples frame 138 of a six-second source-time test; center tower visible, no raft/piles/ground support visible. Verified by inspecting the exact image. Changing the preset only to expose the buried cutaway, widen the orbit, show a symbolic load path adjacent to the two visible front supports (not calculated), and opt into bounded readable labels makes all four illustrative pile shafts and raft/ground visible. Ground is not an asserted rock stratum; label explicitly states illustrative piles; the schematic is not to scale. No false statement that four is the actual number. Revised normalized spec is byte-equivalent as JSON to the final decoded comparison. The old source’s aligned transcript places “raft” 216.46, “270” 217.86, “piles” 219.30; historical slot 216.067–221.233. The generic geometry alone does not establish voice synchronization; no bank registration until full decoded clip and cue tests. The 25 scoped 3D spec tests pass, including opt-in bounded label sizes on schematics and occlusion regression. Existing measured-spec defaults unchanged; other specs use default label size. The 5.1667-second, 124-frame HD native test render was started separately but not yet verified. No deployed asset, no full film, no new audience score.

Early-phase follow-up: initial full test frame 23 at 0.917 s revealed a second problem: the tower floated until raft/piles appeared. Aborted that clip, revised the completed structure to be present throughout; only explanatory labels and symbolic load path are staged. Actual same early frame now shows four connected pile shafts, raft and tower supported, no floating body. Inspected both exact rendered frames. Test now requires all structural parts present in step zero. All 25 scoped spec tests reran successfully. The revised 124-frame render is in progress locally, not a registered bank clip and not represented as a finished film.

Final isolated clip verification: exact revised normalized spec SHA256 ec71c53f75df4dabcb56381247c68d5afabeddaa4b02b750f9adcdee376890bc. Native Blender 1280x720 / 24fps / 124 frames / 5.166667s, render 346.91s, 16 samples, SHA256 a520b65821833382c549d0992cb453a8e5ce2f774629a88e4a15fcfdaa958c61. 8/8 sampled motion steps pass existing qcClip, exact frame count. All 124 decoded frames preserve cyan supports (minimum 10,206 saturated pixels in fixed support ROI, maximum 13,956); symbolic gold load paths start at decoded frame index81 / 3.375s, zero before index80, present at last frame (1,715px). These are visual proxy counts, not a structural calculation. A temporary fixture bank was registered only in a disposable isolated directory and routed through actual renderFilm canonical historic SC0028-2 at 216.067–221.233 (155 planned frames). Output 155/155 frames, 1280x720 at 30 fps, one 3D shot, zero failures, drops or animation fallback, no audio deliberately; SHA256 53c112d89a550b4ef2b8e2b28301d6c5036b26175075953262dccd02d11f89c6. Reviewed contact sheet five frames incl first/last. Old original master audio and full current movie still unavailable, native label onset does not establish source narration synchronization or cinematic quality. Strict typecheck and all 25 spec tests passed. No production asset registered, no release-readiness claim.

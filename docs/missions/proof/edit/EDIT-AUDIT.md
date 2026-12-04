# Editing and sound audit (4 Dec 2026)

Scores 1-10 are my opinion, against the editing grammar of top engineering-disaster channels (fast hook, cut on
the beat of the line, a scored bed that breathes, hits on numbers). "Before" = origin/main when this branch started.

| Area | Before (file:line on origin/main) | Before | After |
|---|---|---|---|
| Cut pacing | Shot lengths come only from the script's own timing (`engine/src/timeline.mjs` shot loop). The critic only fences them: avg 2-12 s, max 20 s, 3 cuts in the first 30 s (`render/critic.mjs:37,39,49`). Nothing cuts a long take. | 4 | 8 (`engine/src/pacing.mjs`) |
| J/L cuts | None: sound is laid per scene on scene starts; the narration is one slot per scene (`render-film.mjs` pieces, ~1215). Hits slide only off words (`timeline.mjs` keepOffSpeech). | 2 | 2 (not built, see below) |
| Music | Real ducking: `MIX` music 0.3, duck 0.2 (`mix.mjs:19-26`), plus a sidechain (`render-film.mjs:1227`); the music leaves at risers and booms (`mix.mjs:67`). No swell, no planned silence. | 6 | 8 (`render/dynamics.mjs`) |
| Sound effects | Whoosh, impact, boom, riser, click, glitch (`sfx-synth.mjs:17-27`), placed from transitions, counters, chapter turns (`timeline.mjs:378-405`), kept off the words. No rumble, no strain sounds, risers only at chapters. | 6 | 8 |
| Ambience beds | room, street, wind, crowd, hall (`sfx-synth.mjs:31-37`). Nothing for sea, a rig or a plant: a rig scene got "room tone". | 3 | 7 (ocean, rig, industrial) |
| Loudness | Two-pass linear master to -14 LUFS, TP -1.5 (`mix.mjs:33`, `render-film.mjs:1257`); the critic checks -15..-13, TP -1, LRA >= 3.5 (`critic.mjs:56-60`). A flat narrator gives LRA 1.6-1.9. | 7 | 8 |
| First 30 s | Only the critic's floor of 3 cuts and one designed moment (`critic.mjs:49,347`). | 4 | 8 (3.2 s ceiling, swell on the hook) |

## What I built
- `engine/src/pacing.mjs`: shot ceiling 3.2 s in the first 30 s, 3.0 s in tension (strain words, or just before a flash,
  counter or chapter), 4.6 s normal, 6.5 s on a felt line (loss words). Footage is cut into equal beats of continuous
  footage, every second beat with a punch-in. Stills are never split (the picture-taste check would call it a repeat);
  a still told to hold for more than 5 s gets a slow push. Counters, maps, charts, kinetic type are left alone.
- `render/sfx-synth.mjs`: rumble (chapter turns), creak (strain words), ocean / rig / industrial beds; all generated
  from ffmpeg noise and tones, CC0, nothing downloaded; `LICENCES.json` written beside the files.
- `engine/src/timeline.mjs`: riser into every flash (dropped if its boom is dropped), rumble under a chapter title,
  creak on strain shots, place words choose the new beds.
- `render/dynamics.mjs`: score swell on the hook, each chapter card and the outro (2x in silence, 1.4x under the voice);
  2 s near-silence (3% of the music) before the biggest reveal (flash boom, else the largest counter).

## Not built, and why
- J/L cuts: the renderer cuts picture and voice together per scene; a real J/L cut needs per-shot audio offsets. Next task.
- Loudness: the brief asked -16 LUFS and TP -1 dB. The critic window is -15..-13 LUFS and TP -1; I kept -14 / -1.5
  (stricter on TP) rather than move a gate.

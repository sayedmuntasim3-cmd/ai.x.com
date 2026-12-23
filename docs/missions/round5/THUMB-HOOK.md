# Thumbnail and hook (branch claude/r5-thumb-hook, from claude/r4-joint)

## Done
- Thumbnails (`render/voice-thumbnails.mjs`, `render/thumb-pop.mjs`): when the event's moments give fewer than three, the
  true archive pictures go through the pop layout (no ring) before the ring layout. A picture must name the event even for a
  topic nobody banked (unless no picture does). "ST THE CAUSE" fixed. No rule, gate or `thumbnail-style.json` value changed.
- Hook (`engine/src/cold-open.mjs`): with no moments and no moving footage, the film opens on a real archive photograph whose
  own record names the failure.
- Run 51131939625's hook 6: the opening-pace pass folded away the title card ("SC0004-1 held by SC0003-3" in the log), so the
  first title-like card was at 568 s. Already fixed on r4-joint (4182c245); nothing added.

## Before and after (`thumbs-before.jpg`, `thumbs-after.jpg`; rows: Old River, Johnstown, St. Francis, Deepwater)
Script text from claude/r5-audience, pictures fetched live from the archives, no moments, no upscaler model.

| Film | Thumbnails delivered, before → after |
|---|---|
| Old River | 1 → 3 |
| Johnstown | 1 → 3 |
| St. Francis | 3 → 3 (rings on nothing and "ST THE CAUSE" gone) |
| Deepwater | 2 → 3 |
| Teton | 0 → 1 (only 2-3 small archive pictures answered; with its moments the current maker already gives 3) |

## Still weak or unproven
- Old River's pictures are 2024 site-visit photographs of people: a picture-choice problem, not fixed here.
- Deepwater's marked pictures still wear a ring placed by saliency.
- "BUT WHY?" and "WHAT FAILED?" are the style's own questions, not words the film says.
- The photo cold open is tested on rebuilt run timelines and a unit test; no film was rendered with it.
- No scorecard number was re-measured; nothing here says more people click.

## Second pass (lead's review of the first sheet)

`thumbs-after.jpg` is now this pass: the five films, rows Deepwater, Johnstown, Old River, St. Francis, Teton.

- Pictures: records about meetings, tours, memorials, museums, camps and satellites are out; with a picture of the
  event's own time in hand, the same place decades later is not used; a work the script names three times or more
  ("Morganza Spillway") is searched and counts. One strong picture is shown up to three ways.
- Words: a distance left, a verdict ("DECLARED SAFE", "THE TEST SAID NO"), a counted toll, a claim about people.
  A bare cause ("A LEAK") and denied or cut lines are never worn; "BUT WHY?" at most once.
- Scripts: v5 for Old River, St. Francis, Deepwater. Teton and Johnstown have no v5; v4 was used.

Not proven or weak:
- Old River: no archive picture found of the Old River structure itself in 1973. The pictures are USACE aerials of the
  Morganza Spillway open in April and May 1973. "67 FEET GONE" and "150 FEET LEFT" are about Old River, not Morganza.
- "NEVER OPENED" is the script's line about Morganza before 1973, worn over a picture of it open.
- Teton: one usable photograph, shown three ways.
- Deepwater uses the four person-marked pictures; the Commons search was rate-limited in that run.
- Commons answers "too busy" at times, so a run can find fewer pictures than another.
- No film was rendered, no score measured again, no click-through data.

## Third pass: truth rules (lead, 23 Dec). `thumbs-after.jpg` is this pass

1. A fact about a structure (left, gone, fell, safe, first filling, never) goes only on a picture whose own record
   names that structure. A neighbour (Morganza) or its later helper (the Auxiliary structure) does not count.
2. No "BUT WHY?" card. Once a claim is drawn, nothing is added to fill the set: a film can have two thumbnails, or one.
3. "THEY WERE WARNED" needs a sentence that says who was told; hindsight does not count. "They knew" needs the
   "they" named in the sentence before.

Sentences behind the claims (v5 scripts, Teton and Johnstown from claude/r5-script-gate):

- Teton, THEY KNEW: "It would be easy to say the engineers did not care. They knew the rock was cracked."
- Johnstown, THEY WERE WARNED: "... a steel company warned the owners of a dam, in writing, that it would be
  "a perpetual menace to the lives and property" of the people below."
- Deepwater: none (the only "warned" sentence is written six years after). St. Francis: none.

Old River's two cards are one aerial of the Old River Control Structure Complex shown two ways. The bank branch
(claude/r5-old-river-bank) holds search seeds, no pictures, and is not merged here.

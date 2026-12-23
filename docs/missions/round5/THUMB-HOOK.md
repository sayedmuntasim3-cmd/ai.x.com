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

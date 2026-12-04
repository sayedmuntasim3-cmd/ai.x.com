# Three thumbnails — briefs in the channel style ("The Seam")

No thumbnail file is attached to this kit, and none is invented: a thumbnail is a frame from the film
plus the style's seam, and **no film exists yet** (ROUND-5 §3). These are the three briefs
`render/thumbnails.mjs` will draw from the film automatically, and each one is already checked against
`engine/data/thumbnail-style.json` by `engine/src/packaging.mjs` `thumbnailStyleCheck()` before a frame is
drawn. A brief that breaks a rule is redrawn, and refused if it still breaks it.

| id | words (≤ 4) | the frame it wants | promise |
|---|---|---|---|
| TH-A | `THE TEST PASSED` | the rig at night, floodlights on, shot from the air (the cold open's first picture) | the stake, with the strongest frame |
| TH-B | `NINE MINUTES` | the well's drawn cross-section: cement shoe, casing, the gas route up | the turn, as a graphic |
| TH-C | `11 MEN` | the rig on fire, long lens, black smoke leaning with the wind | before and after, with the arrow |

Rules the renderer enforces (all from the data file, none from taste):

- 1280×720, under 2 MB, at most 4 words, words at **≥ 15 % of the frame's height** (≥ 108 px);
- the subject fills **≥ 40 %** of the frame (measured by `render/picture-taste.mjs`, and the house gate
  already demands 85 %);
- one focal point, exactly **one orange ring**, words in paper white with the payoff line in the palette's
  cyan (the banned red-and-yellow look is what the style refuses);
- contrast ≥ 4.5:1 (the house palette measures 16.9:1 paper-on-navy);
- a number on the thumbnail only with its source in the film, and never the title's own words repeated;
- it must survive at **168×94** (words, seam and ring all still readable).

So the owner does not pick a thumbnail: the film writes TH-A, TH-B and TH-C next to the mp4, and the
style checker is what stands between a broken one and his channel.

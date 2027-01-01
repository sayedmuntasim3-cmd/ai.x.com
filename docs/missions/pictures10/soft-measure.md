# Soft pictures: the rule today, a proposed rule, ten pictures judged by eye

Made 1 Jan 2027 by Picture Boss 6. **Nothing is changed in the code.** Changing this changes a judge: the owner's decision.

## Today
- Each candidate's sharpness is the Laplacian variance of its whole 256 px grayscale thumbnail (`render/asset-rank/rank.py`
  `sharp()`), put on 0 to 1 by `engine/src/sharpness.mjs` `sharpScore`.
- A chosen picture is counted "kept soft" when it is at least 0.2 (`VISIBLE_SOFT_GAP`) behind a sharper picture of the same subject.
- The weakness: a smooth thing (calm sea, sky, smoke) has few edges anywhere, so a sharp photograph of it scores low.
  Deepwater run 53017194281: 90 soft picks, 72 of them from the story's own bank, whose files are about 1920 px.

## Proposed
- Cut the same thumbnail into 8 x 8 tiles, take the variance of each, and score the 95th percentile of them: "is anything in
  this picture crisp?" Same 0 to 1 scale, same 0.2 gap, nothing else changed.
- What it does not solve: a picture with no crisp detail anywhere (number 1) still scores low.

## Ten of that film's soft picks (every second one from the softest up)
Eye: one reader, each picture shown 380 px wide. "Blurred" is the same picture after a 2 px blur of the thumbnail: both rules
give all ten 0.00, so a really blurred picture is caught by either.

| # | Picture (Wikimedia Commons) | Today | Proposed | By eye |
|---|---|---|---|---|
| 1 | [Oil burn, May 6 (4585288614)](https://commons.wikimedia.org/wiki/File:May_6_Open_Water_Oil_Burn_(4585288614).jpg) | 0.00 | 0.19 | hazy air, not out of focus |
| 2 | [Oil burn, May 6 (4592118847)](https://commons.wikimedia.org/wiki/File:May_6_Open_Water_Oil_Burn_(4592118847).jpg) | 0.31 | 0.54 | sharp |
| 3 | [Oil west of Chandeleur Islands](https://commons.wikimedia.org/wiki/File:Oil_west_of_Chandeleur_Islands_(4592739020).jpg) | 0.41 | 0.70 | sharp |
| 4 | [Calm water over the sunken rig](https://commons.wikimedia.org/wiki/File:Spilled_oil_from_Deepwater_Horizon_2010-04-22_2.jpg) | 0.47 | 0.68 | sharp, pale |
| 5 | [Oil burn, May 6 (4592119243)](https://commons.wikimedia.org/wiki/File:May_6_Open_Water_Oil_Burn_(4592119243).jpg) | 0.51 | 0.93 | sharp |
| 6 | [Oil burn, May 6 (4592738812)](https://commons.wikimedia.org/wiki/File:May_6_Open_Water_Oil_Burn_(4592738812).jpg) | 0.51 | 0.86 | sharp |
| 7 | [Oil burn, May 6 (4592738608)](https://commons.wikimedia.org/wiki/File:May_6_Open_Water_Oil_Burn_(4592738608).jpg) | 0.54 | 0.79 | sharp |
| 8 | [A ship on the grey sea](https://commons.wikimedia.org/wiki/File:Flight_8_026_(4592740368).jpg) | 0.64 | 0.91 | sharp |
| 9 | [Oil burn, May 6 (4592738700)](https://commons.wikimedia.org/wiki/File:May_6_Open_Water_Oil_Burn_(4592738700).jpg) | 0.69 | 1.00 | sharp |
| 10 | [A C-130 sprays over the sea](https://commons.wikimedia.org/wiki/File:100505-F-0848C-185_(4587327376).jpg) | 0.74 | 0.93 | sharp |

How many of the 90 the proposed rule would still count is not measured: it depends on the rivals at each shot.

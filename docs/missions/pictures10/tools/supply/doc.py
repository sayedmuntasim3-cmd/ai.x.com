import json
S='./'
def words(n,k):
    t=json.load(open(S+n+'-lines.json'))[k-1]['t'].strip().replace('|','/')
    return t if len(t)<110 else t[:107].rsplit(' ',1)[0]+' …'
def table(n,rows):
    out=['| Lines | Words | One simple true drawing |','|---|---|---|']
    for ls,d in rows:
        out.append(f"| {', '.join(map(str,ls))} | {' / '.join(words(n,k) for k in ls)} | {d} |")
    return '\n'.join(out)
hy=[([3],'A calendar: hotel opening to the collapse, about one year. Dates only from the facts file.'),
 ([7],'Plain ownership card: Crown Center Redevelopment Corporation (a Hallmark development) owns the hotel.'),
 ([24],'A walkway floor with a 100 lb weight on each square foot; label "live load: people".'),
 ([28,29],'One rod, two walkways: the lower one hangs from the same rod below; no link between the two floors.')]
su=[([1,10],'A water pipe: water turns to ice, takes more room, the pipe splits. Reads as an analogy.'),
 ([5],'Map or side view: the pool deck a few blocks from the ocean, water over it.'),
 ([11,12,15],'A bar in concrete: rust grows, pushes out, the concrete cracks, more water gets in, the loop repeats.'),
 ([17],'A slab cut open: the surface looks sound, damage under it.'),
 ([20,23],'A plain report page card (2018): "major error" and the warning. Only words the script quotes; no fake letterhead or signature.'),
 ([21,22],'The deck in section: flat waterproofing, rain standing on it; then the layer marked for removal.'),
 ([25,26],'Plain words card: not concrete; people and money.'),
 ([28],'Owners around a table, no faces; a cost bar that rises.'),
 ([29],'A meeting card: November 2018, "very good shape", as the script says it.')]
dw=[([1,2,3],'A soda bottle: cap on and still, loosened and bubbling, off and spraying. An analogy.'),
 ([4,14],'The well column: heavy mud pushing down, oil and gas pushing up, balanced.'),
 ([10],'The finished well sealed and left, to be opened later for production.'),
 ([15,16],'The cement hidden at the bottom, a question over it, the crew reading a gauge far above.'),
 ([17,18,22],'The well section with each barrier lighting in turn; a blowout needs all of them to fail.'),
 ([23],'Timeline: a first rig starts the well, a hurricane damages it, Deepwater Horizon takes over.'),
 ([25],'Quote card: "the well from hell".'),
 ([27],'Card: plan 51 days, about 96 million dollars.'),
 ([29],'Decision cards that stack, each raising a risk mark.'),
 ([30],'Foam cement: cement with gas bubbles, lighter, over fragile rock.')]
doc=f'''# Supply count and must-draw lines: Deepwater 4-8, Hyatt, Surfside (1 Jan 2027)

Saved films 53097949687, 53096633338, 53096631216. By replay and by eye (one person). No new film.
The count is per spoken sentence (95), not Boss 7's passed pictures (97), so the two are close but not the same.
Those three films were made while the picture ranking was stopped, so what was on screen is the plan's raw choice.

## What the three films showed
| Film | Lines | Right on screen | Not right | of which: a right picture is in the film's own bank | must be drawn |
|---|---|---|---|---|---|
| Deepwater 4-8 | 30 | 10 | 20 | 4 | 16 |
| Hyatt | 36 | 17 | 19 | 14 | 5 |
| Surfside | 29 | 10 | 19 | 4 | 15 |
| All | 95 | 37 | 58 | 22 | 36 |

## Wider sources (#858 with #861 and #864): 0 more lines
Local harvest without upload, 25 minutes a topic: Hyatt 397 to 398 kept (1 new report figure), Surfside 207 to 237 (new real
pictures: rescue teams at the site). None shows a line that had no picture. The Deepwater harvest died unfinished; that bank holds 961 of at most 1000.
**Supply is not what loses these lines.** An exception: a story with no bank. Skyway (run 53134460150) had 0 pictures because the
12-minute limit stopped its first harvest before anything was saved (36 % distinct). The full harvest now runs on branch films too (#858, joined).

## Choosing the 22 that exist (the bank's line matcher, `local/bank-lines.mjs`)
A right picture is first for 3 lines, in the first three for 7, in the first ten for 13.
Tried, neither shipped:
- another weight between what a picture shows and what its record says, or the sentence before as context: no better (top three 4 to 7);
- our own brain (Qwen3-VL-4B) picking from the 20 best records: 2 right against the matcher's 3, "none" for 13 that had one,
  a pick for 6 of 36 lines that have none; 11 s a line.

Most of the 22 are report drawings (Hyatt), where a title such as "Figure 3.11" says little about the sentence.

## Must be drawn
For whoever draws (JOB-3). Line numbers are the sentences of the saved film. Check every word and number against the script's facts file.
Each drawing is simple and true: no invented face, logo, reading or number, and it reads as a drawing.

### Hyatt Regency
{table('hyatt',hy)}

### Surfside
{table('surf',su)}

### Deepwater Horizon (see also must-draw-deepwater.md)
{table('dwh',dw)}
'''
assert sum(len(l) for l,_ in hy)==5 and sum(len(l) for l,_ in su)==15 and sum(len(l) for l,_ in dw)==16, (sum(len(l) for l,_ in su),sum(len(l) for l,_ in dw))
open('docs/missions/pictures10/supply-replay-jan1.md','w').write(doc)

# Prompt: name the drawings for a new script

Copy everything below the line into a strong model (Claude or ChatGPT). Add the script and its facts table under it.
Save the answer as `<script name>.visuals.json` beside the script (if the file exists, add the `drawings` key to it), then run
`node scripts/check-visuals.mjs docs/voices/<folder>/<script name>.txt --list` and fix or delete every refused entry.

---

You are choosing the moving drawings of a documentary film. Below are the narration script and, if there is one, its facts table.
A drawing shows, while the sentence is spoken, what the sentence says happens. A filmed shot or photograph is shown when you name nothing.

Answer with JSON only:

```json
{"drawings": [
  {"quote": "the first six to ten words of the sentence, copied exactly",
   "scene": "gLevel",
   "actions": [{"a": "up", "word": "rose"}],
   "g": {"value": "fourteen feet", "water": "River"}}
]}
```

- One entry per sentence. Sentences in a row that tell one thing get the same scene: the drawing stays and moves on.
- `actions[].word` is copied from that sentence: the change starts when it is spoken.
- `g` holds what is written on the drawing. Every word and number must be in that sentence or in the facts table, in the same words.
  Plain names of the thing drawn (Water, River, Lake, Dam, Wall, Columns, Load, Weight, Pressure, Tank, Concrete) are always allowed.
  Leave a field out when unsure.
- `"scene": "none"` for a sentence that should stay a photograph although it sounds drawable.
- Name nothing for: a question, a comparison ("think of..."), a fear or a guess, something that did not happen, feelings, a person's
  life, a sentence that only links others. A drawing that does not match its sentence is worse than none. Invent nothing.
- Choose what helps a viewer understand. Use different scenes; avoid the same number drawing (date, clock, count) many times.
  A good film has a drawing on about one sentence in three.

## Scenes (actions → fields; * = must be given)

| scene | shows | actions | fields |
|---|---|---|---|
| gUnder | water gets under a slab and lifts it | in, press, lift, drain | thing, water |
| gOver | water goes over a wall or bank and eats the far side | rise, over, wear | water, thing |
| gCut | fast water cuts a hole that walks back towards a wall | run, cut, back | thing (the ground), water, wall (what stands above) |
| gLevel | a water level against a wall | up, down, at | value, water |
| gRust | a bar inside concrete rusts and cracks it | wet, rust, swell, crack | thing, host |
| gCrack | a crack in a loaded part | crack, grow, snap | thing, flaw (Crack, Flaw), material (steel, concrete) |
| gColumns | a floor on columns | hold, load, add, punch, fail, spread | thing, support, load |
| gHang | a deck hung from rods, chains or cables | hang, load, snap, share, fall | thing, support, chain, river, roof (true, false; roof = indoors) |
| gLoad | a beam and the weight on it | bear, bend, break | thing, load |
| gSlide | a hillside or bank slides | soak, crack, move | thing, below (what stands under it) |
| gPressure | pressure in a well, pipe or tank | fill, push, rise, burst, hold | thing, stuff, gas (true, false) |
| gWind | wind on a bridge deck | blow, move, twist, fall | thing |
| gBreach | a dam, levee or wall gives way | hold, break, rush | thing, water, kind (earth, concrete) |
| gFlood | a wave reaches buildings | come, hit | stuff (Water, mud, molasses), place |
| gFloors | a building of floors | stand, fall | thing |
| gTank | a riveted tank | fill, push, leak, split | thing, stuff |
| gJoint | steel plates held by rivets | join, load, fail | thing, flaw |
| gLayers | an earth dam cut open | pile, core | thing, core (true, false) |
| gWell | a drilled well | drill, cement, mud | sea, cement, mud (true, false), stuff |
| gGates | gates in a dam or weir | stand, open, close | thing, water |
| gPiles | piles under a structure | drive, stand | thing, ground |
| gSilt | a river drops what it carries | carry, drop | water, stuff |
| gChannel | a river and a shorter way it could take | flow, short, take | water, old, new |
| gSplit | one flow divided | split | percent*, value*, thing |
| gPlace | where a place is, on a plain map | show | place*, near (what it is measured from or stands by), far (the distance), dir (north ... southwest, only if said), river (true, false) |
| gMessage | word sent from one to another | send, stop (it does not arrive) | from*, to*, what |
| gRoute | a distance travelled | go | value*, from, to |
| gStops | places reached one after another | go | stops* (two or more names) |
| gSize | a size beside a person | show | value*, feet* (number), dir (deep, high, wide, long), thing |
| gBars | amounts compared | a, b | items* [{n, value, name}], thing |
| gTime | a span of time | run | n*, unit* (second ... year), value*, thing |
| gChain | one thing leads to the next | a, b, c, d (one per step) | steps* (two to four) |
| gDate | a year on the story's timeline | at | year*, day, who, deed (fire, cut, law, paper, fall, build), share |
| gReport | a report, letter or study as paper | say | kind* (Report, Memo, Letter, Study, Warning, Findings), by, year, day, warn |
| gClock | a clock at a time of day | at | h*, m*, value*, part (am, pm) |
| gPeople | a number of people | count | n*, value* |

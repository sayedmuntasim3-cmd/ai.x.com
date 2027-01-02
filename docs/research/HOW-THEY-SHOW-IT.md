# How the niche's winning films SHOW things (study, part 1, unfinished)

2 Jan 2027. Gemini watched each film through `/api/youtube-watch` (`kind: "show"`). **These are a model's counts, from 10 of
20 films, and the second question (`kind: "check"`) has not been compared yet: treat every number as doubtful until then.**
The answers name at most 8 people and give a few moments each, so shares are of what was listed, not of the whole film.

"real" = a true photo or real footage of that person. "other" = someone else on screen while the name is said.

| Film | Video id | People | Real at first mention | Real later | Other | Pictures that return (changed) | Recreations labelled |
|---|---|---|---|---|---|---|---|
| Deepwater Horizon, explainer | -lyyIvxy2Z4 | 1 | 0/1 | - | 0 | 4 (4) | never |
| Deepwater, Nat Geo, own words | vbl7QeqfE-Q | 8 | 5/8 | 10/15 | 1 | 3 (2) | never |
| Deepwater, 60 Minutes | XkGOukBrqgs | 8 | 7/8 | 13/15 | 1 | 2 (1) | never |
| Deepwater, 4K documentary | o3vfLo29qUs | 8 | 7/8 | 15/16 | 2 | 4 (2) | sometimes |
| Taum Sauk dam, Practical Engineering | zRM2AnwNY20 | 2 | 0/2 | - | 1 | 13 (11) | none used |
| Citicorp tower, Veritasium | Q56PMJbCFXQ | 8 | 5/8 | 8/15 | 2 | 4 (3) | sometimes |
| Costa Concordia, Dhruv Rathee | AUY3RzYV-dE | 8 | 5/8 | 12/17 | 0 | 4 (4) | always |
| Titanic, Dhruv Rathee | id00R-3OmJ0 | 8 | 8/8 | 8/9 | 0 | 3 (2) | never |
| MH370, LEMMiNO | kd2KEHvK-q8 | 3 | 3/3 | 3/3 | 0 | 3 (1) | never |
| AF447, Mentour Pilot | e5AGHEUxLME | 1 | 0/1 | - | 0 | 3 (2) | never |

## Ten habits, as far as they stand (films of 10 in which seen)

1. **A fact is moved, not zoomed**: animated diagram, cutaway or map draws it while it is said. 10/10.
2. **A picture that returns is changed**: new crop, closer, framed, labelled or with a graphic on it. 10/10 (not every return).
3. **The date or clock is written on screen**, as a card or a caption over the picture. 9/10.
4. **Where we are is written or mapped**: a place caption or an animated map. 9/10.
5. **The date or place is on screen within the first 30 seconds.** 8/10.
6. **A named person is shown really** when a picture exists: in films naming several people, about 40 of 51 first mentions
   and 69 of 90 later ones. 7/7 films that name three or more people do it for most of them.
7. **What no camera saw is drawn**: 3D, animation, diagram, map or line drawing, not a stranger. 8/10.
8. **Actors or film scenes carry the private moments** in some: 4/10, and mostly with no label. Not a habit to copy unlabelled.
9. **The paper itself is shown**: document, e-mail or newspaper page with the words highlighted. 4/10.
10. **A size is shown against a known thing** (Empire State Building, other towers, a ship's length). 3/10.

Also seen, to be checked: a different person on screen while a name is said (5/10 films, 7 moments in all); the same picture
usually waits 1.5 minutes or more before it returns (median gap per film 89 to 658 s).

## What it means for our casting

- The best do mix: real footage of a person where it exists, and drawing or 3D for the rest. None of the 10 was seen using a
  fixed colour name card for a person without pictures, so our "sign" is our own choice, not a copied one.
- `engine/src/casting.mjs` keeps one man from looking like two: true photos only, or the sign every time.

## Where to go on

1. The ten other films: `vbl7QeqfE-Q`-style run, `node local/youtube-watch.mjs --study <ids> <out dir>` with
   `NODE_USE_ENV_PROXY=1`; done films answer from store and cost nothing. Left: oRM8KtuCrtQ, 9wnja3h70DM, 5SCgxqTqZvI,
   2uJhjqBz5Tk, Xr4br9q5l7I, wMXxyCohWi8, AFXLZ7FEJc4, Cb9uqlr7b4Q, UEGseRuJ4Xw, sYFbyZBvnlU.
2. The same command then asks `check` for all 20; compare `portraits`, `mostRepeated`, `reconstructionLabels`,
   `first30Pictures` with the answers above and correct the habits.
3. Stored answers: `GET /api/youtube-watch?study=show&all=1` (and `study=check`).

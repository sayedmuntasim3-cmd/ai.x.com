# YouTube rules: thumbnail, title, hook, story, picture, sound, upload (25 Dec 2026)

**Who this is for:** every person and AI that touches a thumbnail, a title, a hook, a script, the edit or the upload kit. Read the
part you work on before you change it.

**Where it comes from.** The owner asked the AI adviser inside YouTube Studio ("Ask Studio") seven sets of questions and a final
rulebook, and pasted the answers. His order: *do not follow any single adviser; put everything together and keep what is really the best.*
So every rule below was set against what we measured ourselves. The adviser marked almost everything "(c) judgment": it is experience,
not data. Where our numbers and its opinion differ, our numbers win.

**Verdicts.** TAKEN = the platform does it (file named) or did it already. RULE = binding for people and AIs, no code checks it yet.
CHANGED = taken with a better number. REJECTED = measured or proven wrong. TEST = plausible, unproven; try it with YouTube's own A/B test.

Nothing here promises views. Truth comes first: a claim needs its sentence in the film, a picture is a true photograph or film frame.

**1 Jan 2027:** hits were set against misses (`WHY-PEOPLE-WATCH.md`). Title wording barely told them apart; length did. A title or topic score orders choices, it never forecasts.

## 1. Topic

| Rule | Verdict |
|---|---|
| Score a topic out of 100, 20 each: one clear flaw; 15 or more true pictures or clips; stakes; matters to US viewers; fewer than 3 long documentaries exist. Make it at 75 or more. | RULE. Use beside `TOPIC_RANKING.md` |
| One narrow angle (the ignored warning, one part, the one who spoke up), stated in 15 words or fewer | RULE |
| Two mini-series (five dams, five bridges) beat random topics | RULE, fits the fixed niche |

The adviser's scores: Old River Control 90, Teton Dam 88, St. Francis Dam 86, Hyatt walkway 85, Johnstown 84, Surfside 84, Silver Bridge 83,
Deepwater 82 (more than 10 long films exist), I-35W 82, Tacoma Narrows 75 (crowded). Then Lake Peigneur 1980 and Citicorp Center 1978.
More candidates: Ashtabula bridge 1876, Austin Dam 1900 (fewer than 3 long films), Baldwin Hills 1963, Big Bayou Canot 1993, Buffalo Creek
1972, Centralia, Hartford Civic Center 1978, Kelly Barnes Dam 1977, Kemper Arena 1979, L'Ambiance Plaza 1987, Mianus River Bridge 1983, New
London School 1937, Port Chicago 1944, Salton Sea 1905, Schoharie Creek 1987, Sunshine Skyway 1980, Willow Island 1978, Quebec Bridge
1907. The scores are its opinion; count the true pictures before you choose.

## 2. Title

| Rule | Verdict |
|---|---|
| 60 characters or fewer | TAKEN. Over 60: 0.89 of the channel's usual views (2,570 films) |
| No words in capitals, no colon, bar or dash | TAKEN. Capitals 0.82, cut in two 0.87 **1 Jan 2027:** not confirmed on 1,672 videos of 12 channels (capitals 1.46, cut in two 1.12, mixed by channel). Kept as house style only (`WHY-PEOPLE-WATCH.md`). |
| No death count | TAKEN 25 Dec. **0.82** on disaster films (95 % range 0.57-0.96). It stays as a last choice (`story-packaging.mjs`) **1 Jan 2027:** not confirmed (1.10; 7 % of hits, 8 % of misses). Stays a last choice for adverts, not for views. |
| Name the mistake, the flaw or the small part | TAKEN 25 Dec. mistake / error / flaw **1.24** (1.08-1.48), a small or single thing 1.20 **1 Jan 2027:** not confirmed (1.08; 3 % of hits, 2 % of misses). |
| "Never put an unknown event's name in the title" | **REJECTED.** Titles with the structure's or place's name: **1.10** (1.01-1.20), and search needs the name. The adviser itself asks for the exact name in search |
| One concrete thing or number in the title | TAKEN (`scoreTitle`) |
| Drop "What really happened" | REJECTED for now: 1.3 on a small sample (18 and 33 films); kept |
| "How ..." at the start | TEST: 0.86, range 0.71-1.02 |
| A film of 20-40 minutes | TAKEN: 1.22 (1.01-1.40). Target 23 minutes, never padded **1 Jan 2027:** confirmed, the clearest signal found: 1.47; the longer film was the hit in 63 % of hit-and-miss pairs. |

**Ten shapes** (use one only when the film proves it): The [small thing] that [big result]. The [N] warnings before [event]. The [time]
nobody noticed [flaw]. The engineering mistake behind [event]. How one [flaw] destroyed [place]. Why [structure] was doomed from
[start]. The secret fix that saved [structure]. What happened when [action]. How [team] built [the impossible]. Why [structure] failed on [day].

**False examples it gave, never copy:** "The Dam That Broke on Day One" (Teton had been filling for months), "The 1-Inch Mistake That
Broke Teton Dam", "12 Warnings Before Surfside", "4 Warnings Before St. Francis", a "missing bolt" at the Hyatt (it was a changed
hanger rod). A good shape with a false fact is a broken promise.

## 3. Thumbnail (the look: `THUMBNAIL-STYLE.md` section 13)

| Rule | Verdict |
|---|---|
| 2-4 huge words on a dark, empty left side; the failure large on the right | TAKEN 25 Dec (`render/thumb-panel.py`) |
| Failure 55-65 % of the frame | CHANGED: 45-65 %, 40 % is the floor (the niche's strong ones measured 44 % median) |
| Letters 15 % of the height or more, contrast 4.5:1 or more | TAKEN, measured on every one |
| Two text colours (white, then orange), one letter family | TAKEN |
| Bottom right corner empty (YouTube's time stamp) | TAKEN: no words or circle there |
| Never the same word in title and thumbnail | TAKEN: such a line goes behind the others |
| No death count | TAKEN: behind every fault or warning line |
| Zoom circle: at most one, 10-15 % of the frame, only for a small flaw | TAKEN: one of the three thumbnails shows the broken part **drawn** in a round window, when the film says which part broke (`cause-details.mjs`). **Never a ring around nothing** |
| Three thumbnails = three ideas (fault, scale, warning), never three shades | TAKEN: three claims, three pictures when they exist |
| Old and black-and-white photographs: keep them recognisable, light vignette, one cold tint, no invented fire | TAKEN |
| No AI or invented damage | TAKEN. Its own sample "DECLARED SAFE" showed a dam that never existed: we took the layout, not the picture |
| Before / after half and half; one everyday object for size; archive picture with a clean diagram | TEST: not built. Only with a true "before" picture |

**Words that worked for it, each only with the film's own proof:** 1 FATAL FLAW, ZERO WARNING, BUILT TO FAIL, IGNORED FOR YEARS, WRONG
STEEL, ONE MISSING BOLT, DESIGNED WRONG, TOO HEAVY, THE HIDDEN CRACK, NO ESCAPE, 3 MINUTES LEFT, BURIED IN SECONDS, FATAL CALCULATION,
PRESSURE TOO HIGH, NEVER TESTED, SILENT FAILURE, 1 INCH OFF, CHEAP CONCRETE, THE LAST MINUTE, DOOMED FROM DAY 1.
**Tired:** WHY IT FELL, TERRIFYING, SHOCKING, DISASTER, TRAGEDY.

## 4. The first 60 seconds

| Rule | Verdict |
|---|---|
| The title and thumbnail are paid within 5 s; no logo, no welcome, no "in this video" | RULE. The niche's best pay at 9 s (median); 5 s is better |
| Something new on screen within 5 s; 3-5 s of the disaster inside the first 15 s | RULE |
| First twist at 15-20 s, stakes clear by 30 s | CHANGED: ours to beat is 24.5 s and 45 s, the medians of 17 and 23 strong films |
| One clear question by 60 s, never three in a row | RULE |
| No dry measurement straight after a strong line ("The Teton Dam stood three hundred and five feet tall...") | RULE: this was the drop-off sentence it found in our script |
| A new picture every 2-3 s | TAKEN (house limit 3.2 s) |

**Checked 1 Jan 2027 (6 hits against 6 misses of the same channels, `WHY-PEOPLE-WATCH.md` section 9):** no opening trait told them apart.
These rules stay as craft rules; none of them is proof a film will do well.

**Eight openings:** the late warning; the impossible number; the first-day failure; the everyday object; the countdown; the secret fix; the
scale shock; the ignored insider. Model line: *"The warning arrived one day too late. On June 5, 1976, ..."*

**A real case: the channel's first upload, watched frame by frame (25 Dec).** Made with ChatGPT, not on this platform; the lesson is for us all the same. "Why Engineers Ignored a 1,400 PSI Warning", 3.5 minutes. The average
viewer left at 0:57. Too few viewers to prove why, but this is what those 57 seconds hold:
- **0-5 s:** "One gauge said zero, another said 1,400 pounds per square inch." Two numbers before anyone knows what is at stake. A stranger cannot feel them.
- **10-18 s:** the explosion and the eleven dead, told flat. By 0:18 the ending is known, and the voice has asked no question (one stood on screen only).
- **18-53 s: the hole.** 35 seconds of lecture: end of the drilling phase, heavy fluid, lighter fluid, pressure, cement, hydrocarbons, isolation. No
  person, no danger, no clock. The average viewer leaves right after it.
- **All film:** nobody has a name. The voice hardly rises or falls (loudness range 1.8 LU). Words like "the contradiction had not been adequately resolved".
- **Good, keep:** a new picture every 3.4 s, the 3D well, true Coast Guard film with its date.

*The same story, opened as it should be:* "That evening, a gauge on this rig told the crew the truth. They found a reason not to believe it.
Before ten o'clock, eleven men were gone. The gauge should have read zero. It read fourteen hundred. So why did they believe it was fine?" Stakes first,
then the number, then ONE question; the fluids come later, when the viewer wants the answer. **Rule: no explanation before the question is asked,
and never more than 15 s of explanation without a person, a danger or a clock.**

**What the adviser said about this upload** (its answer, pasted by the owner):

| It said | Verdict |
|---|---|
| Title and thumbnail both said "1,400 PSI", so the picture added nothing | TRUE. TAKEN: a thumbnail line that shares a word with the title goes last (`popWords`) |
| The title is too long for a phone and the "\|" breaks it | TRUE. TAKEN: 60 characters at most, no "\|" |
| Big channels already have 20-40 minute Deepwater films; a new channel loses beside them | LIKELY. RULE: first films on Old River Control, Teton, St. Francis, Hyatt |
| Viewers leave inside the first minute; phones need large words and a twist | TRUE of this upload, on very few viewers. RULE: the table above |
| 3.5 minutes disappoints people who came for a documentary | OPINION. Our films are 20 minutes and more anyway |
| One upload and a dozen views decide nothing; judge after 5-10 films | TRUE. RULE |

**Done in the scripts (25 Dec).** The five v5 scripts open by these rules: the first question came at 0:25-1:17 and now comes at 0:18-0:20;
three questions in a row are gone; the Teton line the adviser named as the drop-off no longer stands in the opening. The facts are the same,
in a new order. Since 26 Dec all five also name a person inside 60 s and hold no lecture over 15 s in the first two minutes. **Before any voice is made, run `node local/script-check.mjs <script.txt>`:** it names a late question, a missing person, a
lecture over 15 s in the first two minutes, a dry measurement and machine-sounding words, each with its time.

**Hook code** is one session's work at a time (see `docs/missions/hook10/`); that session applies this table.

## 5. Story and retention

| Rule | Verdict |
|---|---|
| 30 minutes: 0-1 hook, 1-5 promise and design, 5-12 warnings and the simple flaw, 12-18 the disaster, 18-25 the investigation, 25-30 what changed and the bridge | RULE for scripts |
| Hold the root cause until 60-70 % of the film | RULE. Our best films' reveals sit in the middle three fifths (82 %) |
| A new clue or turn every 3.5 minutes, never more than 4 without one | TAKEN (`chapter-plan.mjs`, measured median 211 s) |
| People leave at 0-30 s, 8-12 min and 18-20 min: put a turn there | RULE |
| One technical word a minute, explained with an everyday thing | RULE |
| No invented feelings. Never: Furthermore, In conclusion, Catastrophic, Delve, Testament, Crucial, It is worth noting, Unprecedented | RULE for scripts |
| Every scene adds a fact; never stretch a 15-minute story to 35 | RULE |
| Last 15 s lead into the next film, no "like and subscribe" | TAKEN (`endScreen`) |

## 6. Pictures

| Rule | Verdict |
|---|---|
| A named person: their true photograph or a name card. A place: map or air photograph. A date: small stamp with a picture of the time. A number: large figure on the word. A cause: moving diagram. A moment nobody filmed: labelled drawing or reconstruction | RULE |
| No true picture: diagram, then map, then document, then the same structure at another date (labelled), then a labelled reconstruction, then stock (worst) | RULE |
| **Stock is never the event** | TAKEN 25 Dec (`assetOnTopic`): 10 of Johnstown's 14 "best moments" were clips of other places |
| One photograph 3 times at most, 5 minutes apart, another crop each time | RULE for the picture team (Deepwater showed one 6 times) |
| Never an AI picture of a true event or person; drawings and 3D carry their label, 4-5 % of the height | TAKEN for 3D ("3D RECONSTRUCTION"), RULE for the rest |
| No blurry enlarged pictures, no still for more than 8 s | RULE |

## 7. Animation

Water under a dam: a cut through the ground. Metal fatigue: a crack growing, close. Too much weight: arrows and a weight comparison.
Pressure: coloured flow. A chain of mistakes: a moving timeline. Each 5-15 s, 6 words at most, moving on the narrator's exact word, and clear with
the sound off. RULE for the animation team.

## 8. Editing

| Rule | Verdict |
|---|---|
| Hook 2-3 s a shot; quiet history 5-7 s; explanation 4-6 s; the disaster 2-4 s | CHANGED: the whole film stays near the measured 4.5 s |
| Maps and diagrams near 45 % of the film | TAKEN: measured median 45 % |
| Slow push or pull of 3-5 %, hard cuts, no spins, whips or page turns | RULE |
| Text 5 % of the height or more, 10 % margin, contrast 4.5:1 | RULE (television cuts edges, phones shrink letters) |

## 9. Sound and voice

| Rule | Verdict |
|---|---|
| Music 14-18 dB under the voice | CHANGED: ours is 20 dB under (`render/mix.mjs`); at 14 dB the sound score was 4 of 10 |
| Voice -14 to -16 LUFS | TAKEN: the film -14 (`critic.mjs`, -15 to -13) |
| 2-3 s of silence before the collapse; music turns at chapters | RULE; drops exist in `render/dynamics.mjs` |
| 1-2 true-to-life effects in 15 s, never a whoosh on every cut | RULE |
| 135-155 words a minute, a pause of 0.5-1 s after a key fact, pitch moves on numbers, names said right | TAKEN: target 140-155 |

**What looks cheap in minute one:** logo intro, music over the voice, unlabelled AI or stock, wrong names, a still over 8 s, bouncy
transitions, tiny text, text cut at the edge, a flat voice, loud whooshes, blurry pictures, the title read out, "in this video", nothing new in 5 s, hum.

## 10. Upload

| Rule | Verdict |
|---|---|
| Description: the first 2 lines, 150 characters, carry the hook and the search name; then 2 sentences, credits, chapters | TAKEN (`uploadKit`); 150-300 words is TEST |
| Chapters from 0:00, 10 s or more each | TAKEN; its "5-8" is CHANGED: one about every 2.5-3.5 minutes, as in the niche |
| Tags 5-8 exact phrases, 0-3 hashtags, 1-2 cards | RULE, small effect |
| A clean caption file with right names and numbers | RULE, matters on phones and television |
| Pinned comment: one real question about the flaw | TAKEN |
| End screen 15-20 s: "best for viewer" and one related film; playlists by theme | TAKEN / RULE |
| ~~One long film every 7-14 days, Friday or Saturday 10:00-12:00 New York time~~ | **Replaced 1 Jan 2027** (was TEST): day and hour made no difference (34 % of hits, 33 % of misses on Friday or Saturday), and YouTube says publish time and the gap between uploads do not decide long-term views. |
| Publish when the film is ready and checked, at an hour someone can watch the upload | RULE (`WHY-PEOPLE-WATCH.md` sections 5, 7) |
| Shorts: 30-45 s of the climax that ends on a "why", linked as the related video | TEST; long films come first |
| Home wants a broad question, Suggested a different-looking thumbnail, Search the exact name with "documentary" or "explained" in the title or description, television large text and clear sound | RULE |

**A/B test** (checked in YouTube Help, 25 Dec): up to three titles and thumbnails together, two weeks at most, on a computer, long public videos,
advanced features on. YouTube chooses by **watch time share, not clicks**, so a thumbnail that lies loses. Do not touch the title or thumbnail during a test: it stops.

~~After upload (its judgment): change the thumbnail under 2 % clicks after 1 hour, 3 % after a day, 2.5 % in Suggested after a week; change the title when Search is under 3 %; change nothing at 4.5 % and 65 % still watching at 0:30. CHANGED: decide nothing under 500-1,000 impressions and 100 views. Under that it is noise.~~
**Replaced 1 Jan 2027** (YouTube says not to read the click rate right after upload): decide nothing under 500-1,000 impressions and 100 views; read at 24 hours and 7 days; few impressions: change nothing; few clicks: one new thumbnail and title; early leaving: fix the next film (`WHY-PEOPLE-WATCH.md` section 7).

**The channel's first upload** (3.5 minutes long, too few views to judge): two thirds watched on a phone, the average viewer left before one
minute, almost nothing came from search. So: phone-size thumbnails, a tighter first 30 s, the event's exact name, and films of 20 minutes or more.

## 11. YouTube's own rules (checked in YouTube Help, 25 Dec 2026)

- **Inauthentic content** (the name since 15 July 2025 for repetitive or mass-produced content) is not paid, however it was made. Films made
  from one template with only surface differences are the danger for a platform like ours. So every film needs its own checked script, its own
  engineering explanation, its own diagrams and a different cut. <https://support.google.com/youtube/answer/1311392>
- **Reused content:** archive film with nothing added is not paid. Ours is carried by narration and explanation.
- **AI use disclosure:** say Yes for realistic made or changed scenes of real events or people. Clearly unreal drawings and help with a
  script or a thumbnail need none; a clone of one's **own** voice needs none. Our realistic 3D reconstruction: say **Yes**.
  Hiding it can cost the video or the payments. <https://support.google.com/youtube/answer/14328491>
- **Adverts** (the adviser's reading, not checked by us): no dead bodies or injuries, no "massacre" or "horrific" in title or thumbnail, a teaching tone.
- **Licences:** US federal pictures are usually public domain; credit CC-BY in the description; never a picture from a web search without a licence.

## 12. What kills a new channel

Stopping before 10 films; a new niche every week; copying a big channel's angle; a weak first 30 s; stock everywhere; thumbnails unreadable on a
phone; a flat voice; no thought for search; padding; no bridge to the next film.

## 13. Orders by area (the owner, 25 Dec: "tell everyone how to work")

One list per area; the sections above hold the reasons. A film is judged against these by eye, from its first frame, on a phone-sized screen.

- **Pictures (section 6).** The picture shows what the sentence says: the true person, the true place, the true part. Stock is never the event.
  One photograph 3 times at most, 5 minutes apart. Nothing blurry, no still over 8 s. No true picture: diagram, map, document, in that order.
- **Animation (section 7).** Draw the cause, not decoration. Each one answers "how did it break?" in 5-15 s: one moving thing, 6 words at most,
  moving on the narrator's exact word, clear with the sound off, "3D RECONSTRUCTION" on it. The first one belongs before 1:30.
- **Hook and script (sections 4, 5).** Stakes, then the odd fact, then ONE question inside 20 s. A named person inside 60 s. No lecture before the
  question; no 15 s of explanation without a person, a danger or a clock. The root cause waits until 60-70 %. Plain words a tired viewer follows.
- **Voice and sound (section 9).** The voice rises on the turn and falls quiet on the loss; one real silence before the collapse; music 20 dB under.
- **Editing (section 8).** Hard cuts, 4.5 s a shot, faster in the disaster, text 5 % of the height or more.
- **Thumbnail and title (sections 2, 3).** Two or three short words, one true failure, one warm light. The title says the fault and names the
  structure; the two never repeat each other.
- **Shorts.** One film moment, one question, the answer in the long film.

## 14. Still open

- The adviser's final rulebook, sections 7-12, has not been pasted yet; fold it in here, with a verdict on each line.
- After 5-10 films and 500 or more impressions each, our own numbers replace every "TEST" and every judgment here.

# Job 02 state (2 Jan 2027): hand-picked pictures, second pass

Done: Part 2 through the bank build on GitHub (`bank-build.yml`, extra `--most 700 --no-owner-library`), then picks and drawings for all ten v7 scripts.
Every new picture/sentence pair and drawing got a second look by separate judges; only "shows it" is kept. A few drawings added after that look were checked by check-visuals only.
Picture lines 318 -> 458, drawing entries about 240 -> 435. Also fixed: `gSize` drawn sideways for "deep"/"high"; a doubled sentence (Oroville),
removed claims still in the text (Tacoma two, Silver one), a lost subject (Old River).

Share of sentences with a picture, drawing or card (replay estimate, same tool before and after):

| film | before | after |
|---|---|---|
| Teton | 52 % | 61 % |
| Old River | 50 % | 60 % |
| Johnstown | 52 % | 60 % |
| Oroville | 39 % | 55 % |
| St Francis | 42 % | 53 % |
| Hyatt | 37 % | 52 % |
| I-35W | 35 % | 47 % |
| Tacoma | 30 % | 46 % |
| Silver Bridge | 29 % | 42 % |
| Molasses | 30 % | 42 % |
| all ten | 40 % | 52 % |

NOT done: seven films stay under 60 %. What is left uncovered is mostly questions, comparisons and linking lines, and people or scenes with no true free picture
(Silver: rescue, people; Molasses: victims, court, tank; Tacoma: 1940 film as video; I-35W: old bridge traffic; Hyatt: walkways intact, people).

## FOR THE LEAD (files this job may not touch)
- `engine/src/story-time.mjs` refuses true pictures: Silver event found at 881 s (about 515), Old River at 759 s, I-35W "before collapse" read as "collapse",
  St Francis captions "to Investigate" and "Geological Investigation" read as aftermath. Fixing it opens about 30 lines.
- PR #984 (turned pictures fetched again): after it lands, rebuild the silver-bridge bank; two NTSB joint drawings are now marked to turn and are not picked until then.
- Tacoma NARA scans carry the card border and a "MICROFILMED" stamp: crop in the bank.
- A drawing on a line of two words, or on words also said earlier, cannot be placed (the film listens for three words, first place).
- Not verified: no full film rendered with these picks; bank clips without a thumbnail were judged by their record.

## Test film (3 Jan: script-24-johnstown-flood-v7@0-3, own models only; My films record dd856a8e, marked TEST)
- Machine score 8.7 (13 dimensions), 8.5 without house rules; pictures 6, thumbnail 7.4, animation 7.6, moving footage 0 %. Quality gate blocked: SC0022-2 out of place; SC0012-1-after and SC0020-1 wrong for the line.
- Seen in the planned pictures (the rendered video was not watched: its file host is blocked): flood wreck under the pre-1889 story; a 2026 river photo and the modern Conemaugh River Lake Dam under the old story;
  one house three times in a row; stereo cards shown doubled; 19 of 51 shots are cards. These are the film's own automatic choices, not the hand picks: fix in the picture choice (story time, later-year places).

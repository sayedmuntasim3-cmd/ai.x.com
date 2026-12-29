# Open questions that hold (rule for every script, from 29 Dec 2026)

**Why.** The film's attention ruler (`engine/src/retention-proxy.mjs`) gives a 5-second window a point when a question
the voice asked is still open there and is answered later. The winners' reference holds one open in 93 % of windows.
Deepwater v5 held 1-3 % (film 797, 28 Dec), and every other v5 script held 0-1 %. Each script asked its question and
answered it in the next sentence, so retention scored 6.6/10 on that alone.

**Rule.**
1. Ask the question, then tell the story that leads to its answer. Answer it 1 to 3 minutes later, and never more than
   4 minutes later. The ledger (`engine/src/open-loops.mjs`) stops linking after 240 s.
2. Make the answer explicit, so the ledger links it to the question:
   - repeat one or two of the question's own rare words ("drilling a mile deep", "the seal ... really holding");
   - use a pay phrase: "because", "the answer was", "the reason was", "it turned out", "as a result", "led to", "found that".
3. Open the next question about when the last one is paid, so one question is always open.
4. Don't pay a question with a sentence that opens another one ("it turned out" also opens a stake), and don't let an
   unrelated "because" with the same noun land first.
5. Keep every fact as the facts file has it. A payoff line is a recap of what the film has shown, never a new claim.

**Check before recording.**

    node local/loop-coverage.mjs docs/voices/v5/<script>.txt --wps 2.8

`--wps` is the speaking speed. The self-test voice runs about 2.8 words a second, and a human narrator about 2.3-2.5.
Aim for 70 % or more at the narrator's speed.

| Script | Before (29 Dec) | Now at 2.8 words/s | Now at 2.4 words/s |
|---|---|---|---|
| 22 Old River | 0 % | 69 % | 51 % |
| 23 Teton | 0 % | 74 % | 64 % |
| 24 Johnstown | 0 % | 70 % | 62 % |
| 25 St. Francis | 1 % | 71 % | 48 % |
| 26 Deepwater Horizon | 1 % | 77 % | 76 % |
| 27 Hyatt Regency | 0 % | 63 % | 26 % |

At a slower human pace some answers land past the 240-second limit, so Hyatt and St. Francis need more work before a
human narrator records them.

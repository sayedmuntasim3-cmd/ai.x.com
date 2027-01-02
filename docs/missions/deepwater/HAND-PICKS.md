# How a strong model hand-picks a film's pictures (any story), ten lines
1. Do it when the script is ready, never while a film is made. Input: the script, and the topic bank (bankFillList, bankClipList in engine/src/topic-banks.mjs).
2. Number the script's sentences. Make contact sheets of every picture and one frame per clip (6 x 7 tiles, tile number + title); look at each sheet once.
3. For each sentence choose one or two pictures that truly show it, or nothing: a drawing or no pick is better than a near miss.
4. Right phase of the story: no later damage, hearing or clean-up under the event; no name on a face the picture's own record does not prove.
5. No picture twice within three minutes. Keep entries already picked; add only for sentences not covered.
6. Write them in <script>.visuals.json: pictures: [{ quote: first words of the sentence, show: [exact titles] }]. Order the night and the turning point first.
7. The film applies them after its own choice (engine/src/planned-pictures.mjs); licence, time and label checks still run and may replace one.
8. Replay before a film: offItsTime (engine/src/story-time.mjs) on each pick shows which the time check will refuse.
9. Run engine/test/planned-pictures.test.mjs and voice-visuals.test.mjs: every quoted line must be in the script.
10. After the film, look at the picked shots and remove what does not fit.

Deepwater v5d, 2 Jan: 680 bank items seen, 47 lines added to the 15 already there; by the replay the time check will refuse 13 picks
(8 hearing portraits or the burned-out hull, 5 report drawings of the well or the sea-floor camera, which it reads as "aftermath before it happens").

Later the same day (Master Boss's decision): three later pictures stand by their own record (engine/src/story-time.mjs exemptFromTime):
a witness portrait whose title names the person the line names, a report's drawing of the well or machine, and the burned-out hull under
a line about the wreck. Replay: 2 of the 47 picks still refused (sea-floor camera; a portrait whose line does not name him); on the
run with 228 wrong shots, 2 shots freed, neither in that list.

# Replay tools of the supply count and the chooser tests (1 Jan 2027)
Run from a work folder holding the saved films' artifacts as `<run id>/prep` and `<run id>/film` (gh run download), not from here.
- sheet.py: sentences of each film (`*-lines.json`) and frame sheets. pool.py: bank contact sheets (`phy.json`, `psu.json`).
- lines.mjs, eval.mjs: the bank line matcher (`vec-*.json` vectors). llm.mjs: our brain picking by captions.
- eyeG.py: choose by looking, own Gemma 4 E4B on port 8095 (`--image-min-tokens 1024`, thinking off). eyeA.py: the Groq version (free day too small).
- answer-key.json: the 58 lines and the bank pictures that show each (`has`), by one person's eye. Index numbers in lines.mjs point into pool.py's lists.

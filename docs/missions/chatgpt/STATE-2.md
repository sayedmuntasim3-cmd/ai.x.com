# Job 2 · true report pictures · state (1 January 2027)
ChatGPT (Codex) did parts 1-2; Claude does the rest. Helper for reading report PDFs from the runner's network: branch
`claude/job2-pages-base` (workflow job2-report-pages.yml, work branches only, never main). Widths: a figure is taken only if it
cuts at least 1440 px wide at the bank's 3200 px page render, so half-page photos on portrait pages are refused, not faked.

| Story | Reports read | Pages looked at | Taken | Refused, main reasons | PR |
|---|---:|---:|---:|---|---|
| deepwater-horizon (Codex) | 4 | 156 | 5 | private credits, DNV, charts, unconfirmed art credits | #884 |
| francis-scott-key-bridge (Codex) | 2 | 109 | 19 | MDTA (state), other vessels, tables, dense schematics | #885 |
| deepwater-horizon (more) | 10 | 1725 | 13 | TrialGraphix/Transocean/DNV drawings, column-width photos, tables | #890 |
| buffalo-creek-flood | 2 | 40 | 17 | charts, half-page photos, WV Highways and ARC credits | #891 |
| champlain-towers | 11 | 336 | 18 | no final NIST report yet; small on slides, outside credits, text slides | this |

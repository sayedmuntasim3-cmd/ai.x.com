# A weak shot becomes an explanation (render/explain-shots.mjs)

## Drawings already in the repo, and what a line must hold
| Drawing | The line must say | Used by this pass |
|---|---|---|
| geomap | a place the gazetteer resolved (at most 2 per place, 45 s apart) | yes |
| callout | a number with its unit (not a date or a clock time) | yes |
| datestamp | one date and a whole sentence | yes |
| timeline | two or more years, each with words after it | yes |
| mechanism (presets in motion-kit.mjs) | the failure itself (`MECHANISM_SAID`); a preset without a rule is not drawn here | yes |
| document | a report or court named | no: it would show a page that does not exist |
| chart, scale, datachart | a data series or several measured values | no: one line rarely holds them |
| well, cement, bridge, pier, dam, collapse, rocket, crack | the shot plan's own design | no |

The animation PRs (#577-#581, #611) are not merged, so nothing of theirs is called.

## Measured (judge code, saved timelines; "after" = lower thirds re-laid, weak joins, this pass)
| Film | shots | s/shot | distinct | maps/diagrams/animation | laws |
|---|---|---|---|---|---|
| Teton 51247132161 | 380 → 330 | 3.44 → 3.96 | 48 % → 55 % | 8 % → 8 % | templateCount 7 → 6, unpaidLoop 4 → 4 |
| Old River 51231653336 | 617 → 552 | 3.48 → 3.89 | 23 % → 26 % | 11 % → 11 % | unchanged |

**This pass draws 1 shot in the two films** (explain-sheet.png). The changes above are the joins', not the drawings'.
A looser first version drew 8. Looking at them: a bridge-flutter diagram over falling gates, an erosion cut over
spillway gates being opened, and date cards with cut-off words. Those are refused now (test).

Why so few: most weak lines name nothing the kit can draw, many are under 3.5 s or beside a card, and the places
they name are already mapped (New Orleans 8 times in Old River). The share can only move with drawings for the
explaining lines ("an earth dam is a packed pile of dirt", grout curtains) and data from the research step.

Unproven: no full film was run. The geomap path has a real gazetteer lookup behind it but drew nothing on these films.

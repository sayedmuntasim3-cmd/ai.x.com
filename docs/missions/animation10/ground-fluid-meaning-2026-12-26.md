# New ground-look check: colour is not evidence of water

Starting draft `50c49dce834c1d6ea1f62cdb5f4c96e443528f91`. The previous solid-motion fix remains. On real existing authored source diagrams, newly landed #750 treated every cyan open path as flowing water and every cyan filled region as a water body:
- Deepwater `Casing centralizers` S1: an actual steel centralizer geometry was given animated water dashes, 1 extra run.
- St Francis `Ten relief wells` S1: 10 pipe locations and their 120-foot dimension line all acquired water dashes (11 runs). The source only establishes their presence/location, not observed water discharge.
- Old River `Filling the hollow` S3: cement depicted as blue water with an extra animated water wave, even though the authored step says cement. The fix uses fill material and removes the wave; no invented pumping geometry/quantity.
- Old River `A rising bed` S3: morphing flood-level stroke had a separate running original-position stroke; remove the duplicate, keep authored morph and the distinct low valley water.
- Teton `Springs appear`: two small circle markers acquired tiny extra water surfaces; keep the reservoir wave, not the markers.

In existing `ground-look.mjs` (not touched by open #611/#674/#733/#697), require the filled cyan part's own water-bearing label or step before giving it water material; own positive cement step uses fill, not water; don't draw a wave on small point markers or morphing shapes. Extra running stroke only on an explicit matching authored cyan flow path or an actual water/leak arrow, not static pipe/tool/measurement, not an authored morph. Authored line, text, paths, camera, flow layer, phase timing and all data unchanged. Positive controls: S10 `Foundation drains` retains one water surface and one running drainage arrow; St Francis `Where the mud began` retains both actual clear-water arrow and authored flow; no false body movement retrogression.

Real proof using same existing template and actual seven source specs, not invented examples. Pure regression 2/2 (previous St Francis solid motion and new fluid meaning). Browser same 1280x720, 30fps, seek .4,2.5,5.6,back2.5, actual before/after HTML generated from old/new exact code. At t5.6: centralizers runs1->0; relief wells11->0; cement waves1->0 and water fill1->0; rising bed runs1->0, wave1 remains; foundation drains runs1/waves1 remain. DOM report SHA `ac7663957cee82781c6d4c53adcf2af9882be8ab3b840f05c0b157286fba3176`, before `aaf62208314bcd6e9123eadeb04504e898773cf3232a039edb6677f8e5302214`, after `c67c633085c931a2a16486d65aea1ec5dc0dae385efe80e42974c3bb59f5eb52`, inspected contact `8772710ba9ac75b82563e94f96202cf01b8535536ad98907a1f7729e0a811665`.

Actual source contact also shows pre-existing caption/label collision in `Ten relief wells` (left lower "No wells" under "Ends left unwatched"); separate authored position issue remains. Do not claim world-class or full film quality. This check only corrects misleading extra material/motion. No production merge.

Strict engine typecheck also PASSED on corrected code.

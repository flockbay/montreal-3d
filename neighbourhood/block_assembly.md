# Exterior entrances on avenue De Chateaubriand

On 20 December 2026 we tested whether dimensions from 11 [Drolet references](pairing.md) could help reconstruct an upper entrance elsewhere. The five-address comparison runs locally. Production has no new study data.

## What the photographs support

Of 193 four-street façades, 167 lacked a supported combination of openings and setback, eight had competing openings and one lacked space or usable views. We fitted a curved stair and landing on the remaining 17. Those filters leave most of the street unassessed.

The [photo review](block_assembly_marks.json) found 11 visible flights, two apparent absences and four unclear cases among the 17. The model accepted four left-side flights, all on De Chateaubriand. Each landed on the side visible in the photo. At 7397–7401 and 7403–7405 we had already inspected the buildings during development. At 7443–7445 and 7473–7475 the model found them during the full run. The control at 7458–7460 kept its single entrance.

All seven missed flights failed the repeated diagonal test. Six also lacked two views with simultaneous landing, slope and railing evidence. The best candidate had the correct side on all three visible right-hand flights. It picked the wrong side on three of the four missed left-hand flights. Simply lowering the threshold would introduce mistakes.

## Did the Drolet measurements help?

The target building supplies the openings, dimensions and camera views. The nearest three eligible Drolet examples by width and height suggest stair width, landing size, upper floor level and door height. Each reference includes upper-door source and check frames. Parts of the Drolet models are estimates and the catalogue can contain manual decisions. We used the existing Frontage work without a new phone capture.

The same curved stair search with fixed dimensions found all four plus one unclear case on Saint-Denis. In five audit views covering the four common cases, the Drolet fit beat a copy lowered by 68 cm five times. The fixed fit passed that check three times. This tests sensitivity to a deliberately wrong height. It does not measure the true height or prove the Drolet fit is more accurate.

The door audit uses 47 façades with both visible annotations and municipal panels after viewer filtering. It pairs opening centres once within 60 cm. A prediction outside the annotations remains unverified.

| Model | Matched doors of 91 | Missed | Doors at marked windows | Unverified doors |
| --- | ---: | ---: | ---: | ---: |
| Municipal baseline | 7 | 84 | 0 | 14 |
| Local fit | 27 | 64 | 4 | 43 |
| Local fit with Drolet dimensions | 27 | 64 | 4 | 43 |

We reviewed the 17 candidates after the first predictions and tightened door clearance on the landings. The same four passed. The audit images come from the same municipal survey. Reserve another block before tuning the next version. Score all buildings, including skipped ones. Compare landing height, stair foot position and direction against independent measurements.

## Reproduce on the mini

Use the cached district geometry in `street/public/district`, the baseline and local fit in `runs/blocks`, and the dense, check and audit crops in `runs/blocks-*`. Drolet references need `runs/pairing/index.json`, `runs/entries/block/trial/{block,designs}.json` and `runs/sampling/site/odd.json`. From the repository root run the following commands.

```sh
export PYTHONPATH="$PWD/runs/pano-full/tools/lib/python3.12/site-packages:$PWD/runs/entries/pysun:$PWD/runs/city-only/lib:$PWD/runs/layers/packages:$PWD"
q=runs/align-dec19/env/bin/python
"$q" -m neighbourhood.block_assembly --pilot
"$q" -m neighbourhood.block_assembly
"$q" -m neighbourhood.block_assembly --fixed
node street/entrance-study.mjs --measure
"$q" -m neighbourhood.block_assembly_review
node street/entrance-study.mjs
"$q" -m unittest discover -s neighbourhood -p 'block*test.py'
npm --prefix street test
```

In `runs/assemblies`, open `index.html` for the photo and three model variants. The fixed-dimension control appears only in `evaluation.json`. The `study-*` files record input hashes, fitted models, selection decisions and reference evidence. Keep crops and local outputs out of git.

## Follow-up on the seven missed staircases

Run `neighbourhood/stair_study.sh` after freezing the first entrance study. It runs the pilot, scans the full set, checks other camera positions, tests eight competing entrances separately and rebuilds the comparison. Open `runs/assemblies/rails/index.html`. The first seven addresses are the misses. Select **Before** and **After** at the same camera angle. **Trace** draws the predicted upper and lower edges over the photo. **Next photo** cycles through additional views.

The wider crops include 3.5 m beyond each wall edge. Short diagonal segments vote for either slope after local contrast adjustment. We project the stringers and handrails separately, including changes of apparent slope around a bend. The search compares straight runs, curves and turns with a flat landing. It checks how well the slab, stair edges and door openings agree. A nearby upper door seen in multiple views takes priority over a proposed door at a window. A landing must cover adjacent supported doors. A small overlap can trim a window jamb by up to 20 cm including clearance.

### Results on 20 December 2026

We kept the four previously accepted stairs. The full run used the frozen screening decisions for 193 fronts. It fitted the 13 unresolved stair candidates again. Nine passed, including two whose sides remain unverified at 7379–7383 and 7465–7469 Saint-Denis. Both marked absences stayed empty. Of the nine additions, six use curves and three use flat intermediate landings. None of the straight runs won.

| Original miss | Estimated shape and side | Views favouring the fit |
| --- | --- | --- |
| 7365–7369 De Chateaubriand | Curved left | 4/4 |
| 7367–7371 Saint-Denis | Curved right | 2/2 |
| 7373–7377 Saint-Denis | Left with landing | 1/2 |
| 7407–7413 De Chateaubriand | Left with landing | 2/2 |
| 7419–7423 Saint-Denis | Curved right | 0/1 |
| 7436–7440 Saint-Denis | Curved right | 3/3 |
| 7450–7458 Henri-Julien | Curved left | 1/2 |

All seven sides match the earlier visual review. These were development cases. A win means a projected railing scored higher than the mean score of copies displaced 60 cm up and down. The 16 check views use camera IDs excluded from this fit within the same survey. Several differences are tiny. Exact heights, turns, step counts and lower entrances remain estimates. The trace can reveal a mismatch even on a winning view.

### Competing openings

We separately froze proposals on the eight buildings with several possible entrance locations and reviewed shuffled check photos before reading the predictions. The [review labels](block_railings_marks.json) cover seven readable directions and one uncertain direction. The fitter chose the left side at 7394–7396 De Chateaubriand, consistent with the photo. It deferred seven buildings, including two with no feasible proposal. These results stay in `competition.json` outside the 17-building viewer. The 167 fronts without a qualifying opening and one with insufficient space or views still need a different search.

Next, estimate the landing independently from its edge and posts. Group adjacent upper doors served by that landing before selecting a stair. Test whether this resolves ties at 7353–7357 De Chateaubriand and 7403–7409 Saint-Denis. Save a different block for the next independent check.

## Shared landings

The 20 December 2026 follow-up used the eight façades with competing openings as development cases. We had seen these photos during the preceding trial. The checks use other camera IDs from the same survey. We still need an independent street to estimate how often this works elsewhere.

Run `neighbourhood/stair_study.sh` on the mini using the cached municipal study and Drolet references described above. Open `runs/assemblies/landings/index.html`. **Before** shows the previous 3D layout. The earlier separate competition produced one proposal at 7394–7396, which had stayed outside that layout. **Trace** projects upper openings in green, the landing edge in yellow and the stair edges in cyan. The first two photos come from the fit. **Next photo** also cycles through check views.

The model searches for horizontal slab edges and posts across several depths. It then looks for door frames that reach the platform. It allows up to three adjacent openings and estimates which share a threshold. It tries a 20 cm extension at either end of the landing when another opening lies just outside it. This made no difference to the predicted counts here. A separate rendering rule allows nearby low doors within 15 cm of the same level to share steps. Ground door identities still come from the preceding study.

| Address | Upper doors estimated | Stair side in the photo | Slab checks | Rail checks |
| --- | ---: | --- | ---: | ---: |
| 7353–7357 De Chateaubriand | 2 | Left | 3/3 | 3/3 |
| 7391–7395 De Chateaubriand | 2 | Right, omitted by the fitter | 2/2 | No flight |
| 7394–7396 De Chateaubriand | 1 | Left | 1/1 | 1/1 |
| 7403–7409 Saint-Denis | 3 | Right | 3/3 | 3/3 |
| 7411–7417 Saint-Denis | 3 | Unclear, model suggests right | 1/1 | 0/1 |
| 7430–7434 Saint-Denis | 2 | Left | 3/3 | 0/3 |
| 7466–7470 Saint-Denis | 1 | Right | 2/2 | 2/2 |
| 7472–7476 Saint-Denis | 3 | Left | 2/2 | 1/2 |

A check passes when the projected edges score above the average for copies shifted 60 cm up and down. This only tests vertical agreement. The slab passed 17 of 17 checks and the rails passed 10 of 15. The check totals count façade views, which may include a shared camera across adjacent properties. Neither score verifies individual door counts. The fit at 7466–7470 appears to miss additional upper openings. Some ground doors and stair runs at 7411–7417 also look duplicated.

The batch keeps the other 185 models unchanged. Compare `runs/assemblies/landings/evaluation.json` with `runs/assemblies/rails/competition.json` for the per-address decisions. All photos, trace coordinates and generated scenes stay local.

## Paired doors

At 7353–7357 De Chateaubriand the two upper doors share a threshold. The separate estimates placed the left head 23 cm below the right. The [Drolet detail loop](../row/detail_loop.py) preserved an existing common head and threshold. Here we estimate the common head from the municipal views.

The fit considers exactly two doors on a shared landing, up to 38 cm apart with estimated widths within 10 cm. It looks for horizontal edges across both leaves between 1.86 and 2.34 m above the landing. At least two cameras must support the same height. A strong frame on one side can help a partly shaded neighbour. The average width preserves both centres and the gap. The search range excludes some tall doors and a strong shared decorative line could still fool it.

Run `neighbourhood/stair_study.sh` to build `runs/assemblies/landings/pairs.html`. Before and After keep the stair, landing and viewing angle fixed. Only 7353–7357 changed among the eight landing cases. Both doors now measure about 0.87 × 2.22 m in the model. The average horizontal edge response at the two predicted heads rose from 0.315 to 0.506 and 0.259 to 0.389 in the two check photos. The third view was dark and fell from 0.012 to 0.006. These scores measure image contrast. The actual leaf dimensions, colour and glazing remain unverified.

## Duplicate windows

At 7353–7357 De Chateaubriand, one oblique panorama shifted the openings about 86 cm left. Its three isolated detections produced an extra upper window and two apparent ground-floor windows. The clearer photos show four windows and three doors across both floors.

Run `neighbourhood/stair_study.sh` for the full study, or run `python -m neighbourhood.block_windows` and `node street/entrance-study.mjs --windows` in the study environment after the landing fit. Open `runs/assemblies/windows/index.html`. Before keeps the paired door adjustment. After removes likely duplicates. Trace projects the final openings at their model locations so the offset remains visible on the shifted photo.

The check matches at least four distinct openings spanning two metres to estimate each camera's horizontal offset. An isolated window must coincide with a shifted copy of a corroborated opening. Three other aligned views must show wall at that location, including two higher-quality views. Trees and unknown pixels count against the wall vote. Doors and multi-camera detections stay in place.

Of 193 façades, 125 had single-view windows. The first pass proposed 22 removals and performed poorly at 7472–7474 De Chateaubriand. After tightening the rules, six detections on four façades qualified. Of nine scorable comparison views, seven had higher opening overlap and two had lower overlap. One further view was unscorable. At 7353–7357 the three scores changed from 48.3% to 61.4%, 7.8% to 6.9% and 29.9% to 38.8%. We used the first comparison to refine the rule, so these are development results. A fresh test is still needed. The automatic check handles horizontal drift and leaves the source imagery and production viewer unchanged.

# Villeray façade trials, December 20–21

The [five-street comparison](kit_crosscheck.py) lives in `~/Downloads/Montreal3D-Villeray-Trial.html` on the mini. It contains municipal photos. Keep it private. The production viewer has its own geometry.

Select **Openings only** or **With parts** to change the automatic drawing. **AI review** shows my separate interpretation of the same two working photos, including hand-marked corners and estimated stair paths. **Check** shows a third camera that stayed closed until the models were frozen. The controls work on a phone-sized viewport. The file runs locally.

## What the results mean

The ten façades span Henri-Julien, Berri, Saint-Denis, Villeray and Saint-Hubert. The annotations cover nine façades. A truck hides most of 7331–7333 Berri in both working views. The check photo gives a clear view, so a capture planner should try alternative municipal cameras before requesting phone footage.

| Detection result | Doors | Windows | Garages | Total | Extra |
|---|---:|---:|---:|---:|---:|
| Reference openings | 40 | 59 | 1 | 100 | |
| Generic drawing | 3 | 36 | 0 | 39 | 23 |
| With parts | 16 | 42 | 0 | 58 | 11 |

[The scoring code](kit_trial.py) pairs openings of the same type one to one, with at least 40% intersection over union. A double door in one frame counts once. These are development examples. The paired and triple door pattern came from 7400 Henri-Julien. Excluding it, matches increased from 36 to 46 of 88. The two glazing patterns and narrow decks at Saint-Hubert also informed development.

The independent views test the camera projection. All ten aligned, but an edge score can reward a sparse model. At 7460–7468 Henri-Julien, 78% of automatic jamb samples coincide with a vertical contrast edge. That drawing still misses all six doors. Keep the opening inventory separate from edge alignment.

For 11 balconies on seven façades, the AI reviewer marked front corners in two views. Holding their inferred span, position and height fixed, [the check](kit_slab_observations.json) compares a 1.35 m depth prior with triangulated depth at 19 visible corners in the third views. Mean reprojection error fell from 18.2 to 4.6 px. Median error fell from 9.7 to 3.5 px. Six of seven building means fell. Saint-Hubert was nearly tied. These distances are in rectified 1,360 px tall crops. They do not establish survey accuracy.

The separate [automatic depth search](kit_depth.py) on De Chateaubriand accepted three slabs on two buildings. Compared with the reviewed drawing, mean corner error went from 31.1 to 31.5 px on 20 marks and from 23.5 to 24.0 px on 19 earlier marks. Keep those depths experimental. A different approach, [matching repeated slab ends](kit_stack.py), estimated 1.38 m at Saint-Hubert against paired manual estimates of 1.32 and 1.34 m. Test on new addresses.

## Reproduction

Run from the repository root on the mini. The block environment uses the existing local libraries.

```sh
export PYTHONPATH="$PWD:$PWD/runs/lidar/lib:$PWD/runs/pano-full/tools/lib/python3.12/site-packages:$PWD/runs/entries/pysun:$PWD/runs/city-only/lib:$PWD/runs/layers/packages"
q=runs/align-dec19/env/bin/python
"$q" -m neighbourhood.kit_probe
"$q" -m neighbourhood.kit_drawing_batch --compare
"$q" -m neighbourhood.kit_trial
"$q" -m neighbourhood.kit_crosscheck --check
```

The generic predictions are in commit `94b1e32`. Commit `2ca1b1d` freezes the component predictions and reference geometry before the independent camera check. The trial command writes scratch proposals. The check command verifies both frozen sets before rendering. Source photos and generated HTML stay outside Git.

## Overnight queue

1. Check `runs/assemblies/architect/overnight/screen.log` and `screen.json` first. The expanded scan uses only locally cached working cameras. A selected camera pair is a proposal. Lock the predictions before loading any checks. Review unfamiliar addresses, including failures. Keep discovery and test photos separate across each cohort.
2. Investigate failed camera registration and occlusion on Berri. Compare alternative municipal views while reserving another for evaluation. Record sites that still need filming.
3. Diagnose shadowed landing failures at 7460 Henri-Julien and 7330 Saint-Denis. Test competing two-, three- and four-door arrangements. Validate the selection on other addresses. Never change the frozen comparisons.
4. Test automatic side returns and stair connections on fresh streets. Leave uncertain geometry out. Compare the result to the photographed stair ends, access gaps and slab corners.
5. Make the strongest results easy to compare locally on desktop and mobile. Update this record with counts, paths, commits and remaining uncertainties. Keep raw files on the mini and avoid a production release.

## Expanded scan and entry routes

At 22:26 EST, [the scan](kit_screen.py) had checked the remaining 132 frontages in the four-street inventory outside the De Chateaubriand study and the ten examples. Commit `a18c0e9` freezes the 45 registered pairs and automatic results. The scan generated 42 drafts. Sixty-one lacked a usable pair under the current angle and registration requirements, 25 fell outside the trial width range of 4–18 m, one lacked camera options and three had too little opening evidence. The 45 pairs came from Henri-Julien (6) and Saint-Denis (39). For Berri, 35 had insufficient matches, five lacked acceptable angles, three fell outside the width range and one lacked camera options.

I inspected the five positive paired/triple matches using the two working photographs and the check photo. The upper and middle door patterns look plausible in all five. This does not measure recall. Only three of their check cameras registered. The others are labelled approximate. The automatic models use 1.35 m balcony depth. A separate [entrance study](kit_access.py) uses two sets of corner marks, estimated step counts, colours and route labels I supplied after seeing the photos. It fits three left approaches, one across the front and one from the right. These are estimates, including the shared depth on all floors.

Run `"$q" -m neighbourhood.kit_access` for `~/Downloads/Montreal3D-Entrances.html`. Its working crops are local to `runs/assemblies/architect/district/front-*-?.jpg`. The 37 other draft façades have no dedicated review yet. Keep further evaluations separate from the automatic predictions in Git. Some check IDs may cover several addresses. Exclude cameras already viewed for the five positive matches when testing on fresh images.

The latest scan files live under `runs/assemblies/architect/overnight/`. Repeating `"$q" -m neighbourhood.kit_screen` replaces the scratch copy. No screen process needs to stay running. The CLI never opens check photographs. Do not treat the drafts as viewer-ready.

## Berri survey alignment, 22:44 EST

The [sparse survey trial](kit_rescue.py) kept 20 local panoramas from a single bike run after excluding cameras from the ten examples and 45 registered expansion pairs. I chose the interleaved split by camera position and coverage. The split applies within this trial. Earlier street work may have used the same images. Of 44 addresses, three fell outside the width range and eleven lacked two working views plus a check. The standard matcher registered none of the other 30 on this split.

Commit `428a3ad` freezes four pairs from a wider search across the entire wall, with one vote per 55 cm tile. Three produced drafts. The fourth lacked enough visible openings. I inspected all four renders against the reserved views. None had two independent matches to its check photo, so no pixel scores are justified.

On opposite sides of the street the shifts had opposite signs. The same roughly 2.2 m cross-street offset could explain all four. The source could be camera positions, wall positions or both. Commit `a83c111` tests this by translating the projection plane locally, keeping the map intact. Each estimate excludes both target cameras and gives duplicate camera pairs one vote. On the same four pairs, absolute horizontal shifts fell from 297, 259, 252 and 254 cm to 10, 22, 19 and 42 cm. These are discrepancies between working views in the rectified image, not surveyed location errors. One additional pair registered. Of the 30 eligible sites, 24 failed the displacement filter, one lacked independent controls and one yielded no drawing. Four drafts remain experimental.

I inspected all five reprojections. The same three reserved panoramas covered the five buildings. They were already visible during the first comparison. None could be registered from both cameras. At 7382–7384 the draft finds only one of two ground doors and misses both decks. At 7407–7411 and 7413–7417 it loses balconies and appears to cross a property line. The shared working pair spans both addresses. The 7480–7482 view is dark behind foliage and the detector abstains. At 7486–7490 the upper window is plausible but the balcony, stair and lower floor are absent. No model was promoted.

Run `"$q" -m neighbourhood.kit_rescue` and repeat with `--cross-track` for working data only. Scratch checks in `runs/assemblies/architect/overnight/{berri_check,cross_check}.py` verify frozen models and create local diagnostic galleries with shell comparisons. The check crops are approximate. Leave these out of the main comparisons. Next priorities are the 37 unreviewed drafts from the expanded scan and paired doors at 7382–7384 as a known hard case. For Berri, resolve the parcel boundary along the street before fitting depth. Additional filming would be most useful where the trees hide ground entries, especially 7480–7490.

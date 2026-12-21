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

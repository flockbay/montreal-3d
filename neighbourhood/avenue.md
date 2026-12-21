# De Chateaubriand municipal reconstruction

[Start at 7469–7471](https://montreal3d.vercel.app/?facades=68). The tour follows the odd side from [7331](https://montreal3d.vercel.app/?facades=47) to 7497 and returns on the even side from [7490](https://montreal3d.vercel.app/?facades=76) to 7300. Base model and City 360° retain the same camera. Both streetsides remain visible when you exit the tour.

## What the comparison tells us

The 7300 and 7400 blocks contain 53 mapped address ranges on 54 wall segments. The [earlier drawings](architect.md) and the [connected stairwells](avenue_wings.py) use municipal images. The [exporter](avenue_export.py) traces the final set to 67 panorama IDs. It uses existing AI interpretations, some building-specific observations and automatic geometry checks. No Frontage capture of these buildings was used.

One agent recorded cues from 104 municipal crops before it saw 53 randomly ordered pairs from the browser. The reviewer preferred the first municipal reconstruction at 50 addresses. At 7300, 7316 and 7459 the views were too obstructed or the boundaries too unclear to choose. The reviewer saw the same architecture studied by the builders. The two styles are easy to tell apart. This is a preference result on familiar buildings. A separate block on Boyer is reserved for testing transfer.

The release includes subsequent corrections to gates, stairs, ground supports and the shared building at 7416–7440. A separate working view at 7316 shows a small sign above the shop door and a canopy above the residential entrance. The gallery includes that view. The original votes stay attached to the first pair. The reviewer also inspected revised pairs and we checked the final fixes in the browser.

## Why two neighbouring buildings appeared in reverse order

At [7469–7471](https://montreal3d.vercel.app/?facades=68), look to the right at [7465–7467](https://montreal3d.vercel.app/?facades=67). We clipped the city's 2016 roof outlines to parcels to locate front walls. That put the red brick neighbour 1.12 m closer to the street. Five oblique views put it about a metre farther back. One airborne laser strip independently suggests a recess of about 1.26 m. Neither measurement pins down the absolute position of the two walls.

The [observations](avenue_observations.json) record hand-picked window marks. The [fitter](avenue_seams.py) estimates depth from the change in their horizontal separation along the street. It rejects short baselines and inconsistent marks. It can recess the right wall of a nearly parallel pair under a shared roof. It keeps the original survey endpoints for map selection. A narrow extension to a collinear roof corner closes gaps at parcel boundaries. A two-centimetre tolerance keeps rounded survey edges from leaving a thin strip of full-height wall above the façade.

[This municipal camera](https://www.mapillary.com/app/?pKey=867775238825798&focus=photo) shows a path to the left door and the dividing rail. We found it among the cameras used to evaluate other buildings. The two walks now meet the sidewalk independently. The left step count, planting density and fence dimensions are estimates. The garden fitter keeps observed plantings outside the walks and clips the fence at the gates.

The [camera index](avenue_views.py) checks 369 local panoramas. It keeps views in front of the wall within 24 m perpendicular distance where the wall spans at least 64 pixels at 8000 px panorama width. The private gallery includes 1,234 candidate crops from 81 cameras, ordered along the street. Some show a truck. These are candidates for visual review, not measurements. At 7469 there are 28 plus the check view. The check is separated per address. The earlier studies already used these images, so a fresh blind evaluation needs a separate camera pool.

The pre-fit checks in `runs/chateau/review-queue.json` flag 25 pairs for gaps, changes of depth or conflicting laser estimates. Inspect the pairs at 7358 and 7364, 7352 and 7358, and 7342 and 7352 next. Their relative wall depths differ from laser estimates by over half a metre. Single-strip estimates can pick up balconies. The checks also flag lower landings with multiple doors for a search for a dividing rail. Dividers, window marks and planting zones still require visual interpretation.

## Limits

- 29 of the 53 drawings have at least one caution in the private report. These include 11 with inferred threshold supports, nine wall width discrepancies over 15% and three compressed stairwell recesses. The flags overlap.
- Five upper flights still extend across the mapped sidewalk edge at 7364, 7444, 7472, 7476 and 7490. The recorded overlap ranges from 1.12 to 2.10 m. Check the front wall plane and balcony projection before changing the rise or shortening treads. Of 40 lower approaches, 33 had room for a path. Seven already touch or cross the mapped sidewalk.
- The front roof sections follow façade height estimates. Their assumed depth is up to ten metres, clipped to the municipal outline. The rest of the roof retains its municipal height. Paving in front of garages and thresholds is inferred.
- The district inventory lists 364 De Chateaubriand frontages across Villeray. Outside this study, 291 have potential municipal camera positions and 20 lack a candidate under the current [selection rules](coverage_district.md). Metadata alone cannot establish visibility.

## Rebuild and review on the mini

Keep the existing district inputs, the first 46 public drawings and the cached study data. With the [block environment](transfer.md) active, run these commands at the repository root.

```sh
"$q" -m neighbourhood.avenue_views
"$q" -m neighbourhood.avenue_export
"$q" -m neighbourhood.avenue_release
"$q" -m unittest neighbourhood.avenue_export_test neighbourhood.avenue_access_test neighbourhood.avenue_release_test neighbourhood.avenue_review_test neighbourhood.avenue_views_test
```

The release reads the wall audit in `runs/district/walls/tile.csv` and replaces just this avenue in the district drawings. Run it after any regeneration of the Saint-Denis and Henri-Julien set. The private files under `runs/chateau/` include `provenance.json`, `overlaps.json`, the original drawings in `original.bin`, the first anonymous pairs in `compare/`, the reviewer decisions in `review/` and the first release in `final/compare/` and the current renders in `seams/complete/compare/`. Preserve those inputs. The anonymous images have separate answer keys in each run. Keep the keys away from the reviewer until decisions are recorded.

From `street/`, build and serve the static export as described in the [viewer guide](../street/README.md). With its browser environment, run `node avenue-walk.cjs http://127.0.0.1:3182 ../runs/chateau/check-01` using the actual local port and an empty output directory for each run. The test hides the vegetation layer to show the architecture and checks that the camera marker stays fixed. At the root, `"$q" -m neighbourhood.avenue_comparison` rebuilds the private Downloads gallery from `seams/complete` and `angles`. Set the gallery path in `avenue_comparison.py` to the chosen run when updating it. It reads absolute file links on the mini. Keep it out of public staging.

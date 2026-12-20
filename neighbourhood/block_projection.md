# Municipal wall projection in Villeray

Keep the procedural openings on Berri. In the 20 December 2026 trial a second photograph often placed the same staircase or doorway several metres away on the wall. Colour was more consistent. On the street correction trial the median absolute difference between the estimated and check wall colours was 7.84 on a 0–255 channel scale. The viewer palette scored 37.67 on the same 44 addresses. Shadows and nearby foliage still affect both photographs.

## What the pilot measured

The pilot used 193 mapped fronts on Henri-Julien, Berri, De Chateaubriand and Saint-Denis. It paired 57 panoramas with those walls to make 482 crops, then made 286 check crops from 31 different panoramas. Both sets covered all 193 addresses. Requiring at least half of the crop to show a building and a viewing angle within 60° of straight on left 177 addresses for fitting and 174 for checking. A wall can pass that test while a parked car hides its only door.

The Berri block had 45 mapped fronts. Most views down the street came from a single June bicycle survey. Splitting the images left 12 photos from that sequence for fitting and seven for checking. Some successive bicycle positions within one set were about 26 m apart. The same trees, street and survey conditions appear in both sets.

| Berri experiment | Addresses scored | Median opening overlap | Procedural grid | Wins over grid |
| --- | ---: | ---: | ---: | ---: |
| Recorded camera orientation and estimated height | 36 | 0.010 | 0.118 | 7 |
| Street alignment | 34 | 0.040 | 0.090 | 10 |

The [opening check](block_features.py) compares predicted door and window rectangles with visible mask pixels, using intersection over union. It takes the median over usable check views per address. The two trials retained different views, so the rise from 0.010 to 0.040 is only suggestive. The grid won on most addresses in both trials.

## Why the images disagree

The cameras on some 2025 vehicles pointed down at the hood. Two of the four Pilot Era photos in the fitting set had near-level pitch estimates despite the visible tilt. The optional gravity fit found a downward angle around 56° from long upright lines in both. This issue occurred outside the Berri bicycle sequence.

On Berri, vanishing lines on the street implied heading adjustments up to 14°. The [street fit](block_projection_street.py) compares building outlines, trees and sidewalks against each panorama. It estimated shifts of 7–11 m along the road for the main bicycle sequence and 5–8 m for the check images. Those shifts can move a crop onto the next house. Adding pole locations in a local diagnostic still left the two sets several metres apart. The resulting crops can show the wrong entrance even when the wall looks sharp.

A separate [multiview fit](block_projection_fit.py) matched 1,480 points across 66 image pairs on 44 walls in the four streets. Five folds kept all pairs for one address together. Median discrepancy between matching points projected onto estimated wall planes fell from 0.570 m to 0.345 m on the omitted addresses. We tuned the regularisation using this comparison. Across the separate 31-image set there were only eight matching pairs. Better agreement between matched points failed to improve overall opening overlap in the separate image check. Neither measurement establishes absolute positional accuracy.

## Reproduce on the mini

Use an isolated work directory per photo set with `targets.json` and an `images/` folder of original spherical JPEGs and matching metadata JSONs keyed by image ID. The examples use the saved inputs. The scripts write private intermediate files in the selected folders. Preserve existing outputs before rerunning a comparison. They need the local ADE weights at `runs/city-only/ade`, the district JSON and the municipal roof and terrain files.

```sh
python=runs/align-dec19/env/bin/python
export HF_HUB_OFFLINE=1
export PYTHONPATH="$PWD/runs/pano-full/tools/lib/python3.12/site-packages:$PWD/runs/entries/pysun:$PWD/runs/city-only/lib:$PWD/runs/layers/packages"
"$python" -m unittest neighbourhood.block_projection_test neighbourhood.block_projection_fit_test
for work in runs/blocks runs/blocks-check; do
  "$python" -m neighbourhood.block_projection --work "$work"
  "$python" -m neighbourhood.block_projection_fit "$work"
  "$python" -m neighbourhood.block_projection_street "$work" --paired
done
```

- [Projection](block_projection.py) writes `crops.json`. Each row has the panorama ID, address and repository-relative JPEG and mask paths. The wall runs from vertex b on the left to a on the right as seen from the street, roof to ground. The PNG labels are 0 unknown, 1 building, 2 vegetation, 3 sky, 4 road and 5 sidewalk. The score ranks views for inspection.
- The multiview fit first writes `refined.json` with the optional tilt correction, then `fit-links.json`, `registration.json` and `registered.json`. Its corrections use only images in the selected folder.
- The street fit writes `street-shifts.json` and `street.json`. The `--paired` switch uses the multiview corrections on the other cameras. The optional `--reassign` switch searches for views using the shifted camera positions and writes `reassigned.json`. It can drop an address entirely.
- For the Berri comparison, use the rows ending in ` rue Berri` from `street.json` and the other streets from `crops.json`. For each set, save those combined rows as `crops.json` alongside a copy of `targets.json` in a separate folder. Run the [feature comparison](block_features.py) with the two folders. The original result is in `runs/blocks/mixed-check/feature-comparison.json`.

Keep original panoramas, masks, crops, metadata and diagnostic pages outside the public viewer. Retain the [source credits](../street/public/district-sources.txt) for derivatives.

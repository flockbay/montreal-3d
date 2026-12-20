# Planning municipal panorama storage for Villeray

For neighbourhood totals, use the [seven-tile district audit](coverage_district.md). This page records the initial single-tile study.

The pilot used one [Mapillary coverage tile](../row/panorama_index.py), XYZ 14/4841/5858. Its overlap with the [Villeray pilot boundary](../data/README.md) covers 2.578 of 5.674 km² (45.4%). The tile has 12,997 distinct points tagged as panoramas by VdM. Of these, 10,794 fall inside Villeray, with 6,167 dated 2023, 3,400 dated 2024 and 1,227 dated 2025. The date comes from each capture. No additional imagery was requested.

## What the map can tell us

Count one frontage per roof and civic range, using its longest mapped edge. This gives 9,428 fronts. Only 4,869 have their entire 30 m search radius inside the tile. These include 272 frontages projected from uncertain parcel geometry. The other 4,559 remain unknown.

| Test on the 4,869 fronts | Passing fronts |
| --- | ---: |
| Any flagged point within 30 m of the midpoint | 3,351 |
| Also at least 3 m out from the wall and no other roof polygon crossing the sightline | 3,324 |
| At least two such candidates spaced 4 m apart along the façade axis | 3,190 |
| At least one such candidate within 60° of the outward wall normal | 3,267 |

The last two rows are separate tests. These counts cannot establish that we can download an image or see a doorway. They ignore cars, trees, setbacks within a shared roof and errors in the camera coordinates. 1,518 evaluated fronts have no tagged point within 30 m in this snapshot. Longer sightlines and other imagery remain untested.

At [7413 rue Drolet](panorama.md) the only image to pass the initial façade pixel screen lies about 61° from the wall normal according to the tile. Restricting downloads to 60° would lose it. Across the 48 Drolet sections with matching address text, 70 of 75 screened section-image pairs pass the wider geometric test. Only 58 pass the 60° test. This is a check on the same pilot used to choose the filter. The screen itself has no field validation.

## JPEG budget

43 local spherical files total 100,298,133 bytes, about 2.33 GB per thousand. The 43 projected tile points differ from Mapillary’s computed positions in the matching metadata files by a median 0.34 m and a maximum 0.50 m. This checks the map projection against the same provider. Actual camera positions still need field validation. Use decimal GB here.

- The 3,324 fronts have 9,372 distinct candidate IDs, including 159 just outside Villeray. Budget 21.86 GB at the Drolet mean.
- All 10,794 in-boundary points from this tile would take 25.18 GB at that mean. This alternative covers a different set of IDs.
- For the whole pilot, equal candidate density per mapped front gives 42.33 GB. Equal point density per square kilometre gives 55.41 GB for all flagged points. The scenarios assume different acquisition strategies. Neither sets a cap on storage. Parks, camera vintages and street layouts vary. Both estimates exclude masks, model exports, temporary files and backup copies.

Six additional tiles contain frontage midpoints. Tile 14/4840/5858 has the largest count at 1,942. There are also 277 midpoints near the edges of the saved tile that need neighbouring metadata to complete their search circles.

## Reproduce locally

Run from the repository root after preparing the [panorama index](panorama.md). The script reads the stored `runs/pano-full/coverage.pbf` from the [JOSM plugin export](../row/DroletImages.java), `runs/district/public/district.json`, the index, camera metadata and JPEG sizes. Private output in `runs/coverage-plan` contains a summary with tile checksum and the matching image IDs by frontage. Keep the [original credits](../street/public/district-sources.txt).

```sh
export PYTHONPATH="$PWD/runs/pano-full/tools/lib/python3.12/site-packages:$PWD/runs/entries/pysun:$PWD/runs/city-only/lib"
python=runs/align-dec19/env/bin/python
"$python" -m neighbourhood.coverage_plan
"$python" -m unittest neighbourhood.coverage_plan_test
```

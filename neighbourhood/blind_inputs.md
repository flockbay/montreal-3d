# Municipal inputs for the blind reconstruction

The development run covers 53 address ranges on avenue De Chateaubriand. Its 268 working crops come from 36 panoramas. The 53 check crops come from 15 other panoramas. One panorama can show several homes. The split applies across the whole street, so a check at one address cannot become a working view next door.

These are familiar buildings. Earlier studies used some of the same photos. Only the [registered second street](blind_benchmark.md) tests transfer to unfamiliar buildings. Even there, different panorama IDs can show similar angles minutes apart.

## Sources

[The projector](blind_inputs.py) reads the municipal district map at `runs/district/public/district.json`. It keeps the longest edge per roof and civic range, with the height assigned to that roof. [District assembly](district.py) combines [parcel and address matches](lots.py), [projected frontages](strip.py) and [elevations](elevation.py). Four of the selected edges on De Chateaubriand carry the projected flag. Seven roof IDs cover all 53 ranges. Their heights run from 7.10 to 8.39 m, based on spot elevations, LiDAR or both. A roof spanning several buildings can hide a change in storey count.

The development inventory contains 272 distinct spherical Ville de Montréal photographs with poses under `runs/blocks*/images`. [The downloader](../row/DroletImages.java) saved the JPEGs and Mapillary metadata. The program accepts only creator ID 401411729320080 and checks that the metadata ID matches the filename. The cache reflects [earlier coverage choices](block_targets.py). The projector ignores those assignments, including the words “check” and “audit” in directory names. It reads no image from an architectural study folder.

The [projection functions](block_projection.py) use the metadata position and rotation. Their eye height assumption is 1.65 m for 2024 whole-second captures and 2.4 m otherwise. Positions use local metres east and south of EPSG:2950 point (295300, 5045000). As seen from the street, endpoint b is left. Each view stores the horizontal offset x from the wall centre, outward distance z and eye height h.

Candidate cameras lie 3–24 m in front of the wall and within 30 m of its centre, with |x| less than 1.5 z. Rank by |x/z| + 0.012 z, lowest first. The split starts with the fronts that have the fewest options. It reserves a high-ranked camera while keeping two working views where possible, then takes up to six working views per front. This tests geometry alone. A truck can still block the entrance.

The two crops span the frontage plus four metres on each side. Scale is 480 / (width + 8) pixels per metre. Grade falls on row 316 in the 480 × 360 crop and row 476 in the 480 × 520 crop. Each `input.json` entry lists its working views and one reserved view. The adjacent `sources.json` records the district hash and every eligible metadata hash. Each selected panorama also has a JPEG hash, capture time, sequence ID and role.

## Where previous interpretations entered

| Earlier step | Inputs excluded from this run |
| --- | --- |
| [Elevation drawings](avenue_export.py) | The 11 illustrated plans in `block_architect.json`, their visual grades, the 42 plans in `block_avenue.json` and their revision votes. |
| [Camera selection](block_architect_report.py) | Plan-specific view indices, saved registration shifts, previous crops and the per-address check assignments. |
| [Component decisions](kit_review.py) | Fits built on earlier openings and parts retained after a reviewer marked check photos. |
| [Wall placement](avenue_seams.py) and [connected stairs](avenue_wings.py) | Window marks and overrides in `avenue_observations.json`, fitted neighbour offsets and the measured stairwell assembly. |
| [Gardens](avenue_gardens.py) and [release review](avenue_signoff.py) | Labelled planting patches, edited yard layouts, rendered reference geometry and signoff decisions. |

The geometry builder can compile a proposed wall without calling its separate plan loader. The reviewer gives the architect only width, height and working views. The optional historical comparison belongs after selection. Agreement with an edited drawing measures resemblance to that drawing.

## Replay on the mini

From the repository root, use a fresh private output directory. The registered command restricts reads to the specified image directory and the exact set of panorama IDs originally registered. It rejects a changed district, a different set of fronts, cameras in the prior cache or missing registered files.

```sh
export PYTHONPATH="$PWD:$PWD/runs/city-only/lib:$PWD/runs/entries/pysun:$PWD/runs/layers/packages"
python=runs/align-dec19/env/bin/python
"$python" -m unittest neighbourhood.blind_inputs_test
"$python" -m neighbourhood.blind_inputs --street 'avenue De Chateaubriand' \
  --first 7300 --last 7499 --out runs/blind/train
```

After the method is frozen, run the registered street separately.

```sh
"$python" -m neighbourhood.blind_inputs --street 'avenue Casgrain' \
  --first 7300 --last 7499 --out runs/blind/test \
  --images runs/blind/sources/images --registration runs/blind/sources/registration.json
```

Keep the original photos and derivatives private. [Map credits](../street/public/district-sources.txt) cover Ville de Montréal municipal layers (CC BY 4.0) and VdM panoramas on Mapillary (CC BY-SA 4.0).

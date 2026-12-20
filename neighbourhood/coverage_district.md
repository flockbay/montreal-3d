# Montréal 3D · Villeray panorama coverage

The 20 December 2026 audit found **6,063 of 9,428 mapped frontages (64.3%)** with at least one plausible viewing position in the Ville de Montréal panorama metadata. Seven Mapillary tiles cover the full pilot and the edges of every 30 m search circle. The closest tile mosaic edge lies 223 m beyond the pilot boundary. This run fetched six metadata tiles, 9.0 MB combined, and no photographs.

| Result | Frontages |
| --- | ---: |
| At least one plausible viewpoint | 6,063 |
| Nearby point, all sightlines rejected | 45 |
| No VdM panorama point within 30 m | 3,320 |
| Missing metadata for part of the search area | 0 |

Of the 6,063 candidates, 5,786 have two positions separated by at least four metres along the wall axis. At 5,942 addresses at least one position lies within 60° of the wall normal. An oblique view can be the most useful one, as the [Drolet pilot](coverage_plan.md) showed.

## Interpretation

A frontage is one roof ID and civic range, represented by its longest mapped edge. The count includes 401 projected fronts with less certain locations. We retained 322 of those and 5,741 of the other 9,027. A candidate must lie within 30 m of the edge midpoint and at least 3 m in front of the wall. The line to that midpoint must miss other roof polygons. A shared roof can hide neighbouring walls. The geometry also misses cars and foliage.

The 3,365 rows marked `uncovered` have no candidate under this rule. Other imagery, longer sightlines or different capture dates could change that result. A candidate is a lead to inspect. Metadata alone cannot confirm that the photograph can be downloaded, that the mapped position is accurate, or that a particular door is visible.

The tile layer has 24,190 unique VdM panorama points inside the [Villeray boundary](../data/README.md). The capture years are 2023 (14,879), 2024 (5,920) and 2025 (3,391). The catalogue also retains 619 points outside the boundary within search range of a frontage. Of these, 597 passed the geometry test. We use Mapillary image IDs as strings. Overlapping copies share one record, with priority given to the tile interior. The seven snapshots yielded no duplicate IDs.

## Storage estimates

The candidate list contains 119,159 links to 20,314 distinct photos. All 43 Drolet pilot IDs occur in that set. At the mean size of the [43 archived JPEGs](panorama.md), 100,298,133 bytes in total, the three storage options differ by about 10 GB.

| JPEG selection | Unique IDs | Estimated GB |
| --- | ---: | ---: |
| Plausible candidates, including those across the boundary | 20,314 | 47.38 |
| All points inside Villeray | 24,190 | 56.42 |
| All points inside plus every nearby outside point | 24,809 | 57.87 |

The first and second sets overlap. They should not be added. These decimal GB estimates exclude derived files and backups. Capture resolution, season and compression may vary away from Drolet. The existing 43 originals reduce the estimated additional candidate download to 47.28 GB. The seven metadata files themselves total 10,912,494 bytes.

## Replay

Run from the repository root on the mini. The default audit uses stored metadata only. It leaves the original [single-tile report](coverage_plan.md) in place.

```sh
export PYTHONPATH="$PWD/runs/pano-full/tools/lib/python3.12/site-packages:$PWD/runs/entries/pysun:$PWD/runs/city-only/lib"
python=runs/align-dec19/env/bin/python
"$python" -m neighbourhood.coverage_district
"$python" -m unittest neighbourhood.coverage_plan_test neighbourhood.coverage_district_test
```

Outputs are private under `runs/coverage-plan/district/`. The nine repository-relative paths in `sources.txt` are sufficient to reproduce the report with the same code and Python environment. Restore those files into a fresh directory and run `"$python" -m neighbourhood.coverage_district --root "$restored"` to compare results. The regression tests also read the original pilot outputs.

- `summary.json` records per-tile SHA-256 checksums, counts and storage estimates.
- `candidates.json` preserves the roof ID, civic text and sorted IDs for nearby, plausible and frontal views. If a search circle touches an absent tile, the row carries `status: unknown` and lists those tiles. Partial links remain provisional and do not count toward coverage.
- `panoramas.json` maps each image ID to tile-derived latitude and longitude, capture time in Unix milliseconds, sequence ID, tile and district membership. The published map should keep [source and licence credits](../street/public/district-sources.txt).

## Metadata acquisition

Prefer the archived snapshots for reproducibility. The [JOSM Mapillary plugin](https://github.com/JOSM/Mapillary) supplied the [original centre tile](../row/DroletImages.java) and [six surrounding coverage tiles](coverage_tiles.java). The optional command below uses the installed plugin and loads only absent surrounding tiles in sequence. It stops on failure. If a tile is unavailable, run the offline audit to report the affected fronts as unknown.

```sh
umask 077
export PATH="/opt/homebrew/opt/openjdk@21/bin:$PATH"
work="$PWD/runs/coverage-plan"
mkdir -p "$work/classes" "$work/josm"
export CLASSPATH="$work/classes:$PWD/runs/pano-full/josm.jar:$PWD/runs/pano-full/Mapillary.jar"
javac -d "$work/classes" neighbourhood/coverage_tiles.java
java -Djava.awt.headless=true -Djosm.home="$work/josm" -Xmx512m CoverageTiles "$work/tiles"
```

## How many photos should we retrieve first?

Start with 1,232 additional images (about 2.87 GB). The [selection script](coverage_selection.py) reuses the 43 archived Drolet panoramas. It picks the photo that serves the most remaining frontages, preferring a view within 60° of the wall normal wherever one exists. A further 688 images give all 5,786 eligible fronts two stations at least four metres apart along the wall. Combined, those 1,920 additional photos would take about 4.48 GB at the Drolet average.

Run with the Python environment above. Both commands use metadata and the stored Drolet index. They write ordered lists of IDs under `runs/coverage-plan/district/` and download no images.

```sh
"$python" -m neighbourhood.coverage_selection
"$python" -m neighbourhood.coverage_selection --blind
"$python" -m unittest neighbourhood.coverage_selection_test
```

The blind test ignores the archive during selection. It chose 13 of Drolet’s 43 photos. All 57 model sections retained at least one ranked candidate, but only **36 of the 43** sections with a photo passing the [building visibility check](panorama.md) kept one. Six misses had just one passing view. The seventh was a corner on De Castelnau. At a test home the one passing view survived. This test measures photo selection on Drolet. It cannot tell us which door or window we can see elsewhere.

Use the short list for a first look. Where crops fail the visibility check, try more candidate IDs from the same frontage. Keep that second round separate when reporting download costs. The greedy selection gives a reproducible budget, without a guarantee of minimum size.

## If the goal is to check the model on a different visit

The [four-street trial](block_trial.md) identified a smaller working budget of 80 reconstruction panoramas per 193 mapped fronts. That ratio is a starting point. We have yet to measure how well it works across Villeray.

Run `"$python" -m neighbourhood.block_district` after creating the target lists for the four-street study and the [three additional streets](block_visits.py). This reads metadata only. Each JSON file lists the proposed panorama IDs per wall, split between reconstruction and checks. Existing check photographs remain excluded from reconstruction. The plan leaves the 316 study fronts out and covers the remaining 5,747 fronts that have a candidate. It also leaves out 3,365 fronts without one.

| Selection | Fit views | Fronts with two or more fit views | Additional check views | Fronts with a check from another date and sequence |
| --- | ---: | ---: | ---: | ---: |
| Rank all eligible cameras, then check what remains | 2,382 | 4,831 | 513 | 1,805 |
| Pick a date for each wall before ranking | 2,382 | 4,615 | 641 | 2,286 |

The second plan preserves another 481 cross-date comparisons at the cost of 216 fronts losing a second fit angle on balance. At the mean JPEG size of the 170 study panoramas (2.40 MB), its 2,362 uncached fit views and 641 checks would require about 7.2 GB of transfers, excluding crops and masks. That figure is an estimate. No district-wide download ran.

Prefer the second plan for evaluating a reconstruction method. Check the availability of independent views on the street before accepting the result. Multiple camera positions on a single visit can share the same heading error. Different visits can also disagree because of trees, construction or snow.

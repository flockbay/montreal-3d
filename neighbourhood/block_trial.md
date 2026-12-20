# How much can municipal photography tell us about a façade?

[Open the eight-stop comparison](https://montreal-3d-study.vercel.app/). Tap **Photo** to pin the municipal view. Switch between **Base model** and **City 360°** at the same camera position. Use the arrows to change addresses. Tap an address to return to its starting position.

The tour shows examples we chose to illustrate successes and failures. At [7376–7382 Saint-Denis](https://montreal-3d-study.vercel.app/villeray.html?trial=2), look at the spacing of the windows on the right. At [7426–7432 De Chateaubriand](https://montreal-3d-study.vercel.app/villeray.html?trial=4), the model misses the curved staircase. At [7331–7333 Berri](https://montreal-3d-study.vercel.app/villeray.html?trial=8), only the wall colour changes.

The study runs separately from [the public Villeray map](https://rue-drolet.vercel.app/villeray.html). The four trial streets use no phone footage. The existing Drolet surveys keep priority.

## Results on 20 December 2026

The pilot covers 193 mapped frontages in the 7300 and 7400 blocks. A civic range can include more than one home. The viewer uses municipal wall colours on all 193. Of these, 146 have photo-based opening layouts and 47 retain the procedural grid. Twelve layouts include a filled storey or a balcony inferred across a doorway. Geometry checks rejected 103 of 273 balcony candidates. The model still estimates the depth of a balcony and the shape of the steps.

We fitted 1,053 wall crops from 114 panoramas. Another 31 panoramas helped select the streets where opening estimates were more consistent than a regular grid. We kept streets with at least ten comparisons and a positive median difference, then required a per-front confidence of at least 0.65. See the [release rules](block_release.py) and [Berri alignment experiments](block_projection.md).

We reserved 25 further panoramas for the audit. Of those, 24 yielded usable comparisons. We could check wall colour on 145 addresses and score visible openings on 133. Missing views and crops with too few visible opening pixels stay out of the score. We count each address once.

| Street | Scored | Base median | Study median | Better | Worse | Tied |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| De Chateaubriand | 47 | 0.147 | 0.259 | 41 | 6 | 0 |
| Saint-Denis | 55 | 0.147 | 0.234 | 47 | 8 | 0 |
| Henri-Julien | 26 | 0.117 | 0.098 | 14 | 10 | 2 |
| Berri | 5 | 0.042 | 0.042 | 0 | 0 | 5 |
| **All** | **133** | **0.141** | **0.221** | **102** | **24** | **7** |

The score is the intersection divided by the union of visible opening pixels on a 128 × 128 wall. It compares estimated panel rectangles with automatic detections in a different photograph. The base approximates the viewer's repeating window texture. The study uses the viewer's panels after size, overlap and missing-storey checks. Street furniture, storefront meshes, stair geometry and reflections fall outside this test. Before viewer filtering the selected layouts won 105 comparisons and lost 21. We saw three fewer wins after filtering.

A higher score means the views agree more closely. The same survey, projection errors and detector can affect both views. The metric combines doors and windows, so a window in place of a door can score well. The median colour difference was 4.33 levels per RGB channel out of 255 after exposure correction. Using a single fitted wall colour gave 5.67 and the procedural palette gave 36.33. This measures consistency under the observed lighting.

The [stair detector](block_flights.py) flagged 35 addresses. In separate images we saw upper flights at 25, found no visible flight at five and could not tell at five. We also saw flights in 11 of 24 unflagged examples. Only five addresses had matching automatic rise directions in both image sets. Use the detector to prioritize review. The tour leaves these flight estimates out.

## Choosing the next views

The [budget experiment](block_budget.py) picks views from the 114 candidates using metadata alone. It first covers as many walls as possible, then favours nearly frontal views from 8–18 m away, cooler months and walls with few strong alternatives. We replayed each subset through the same detectors. JPEG sizes exclude metadata, checks and caches.

| Selection | JPEG MB | Median on 177 common check façades | Median on 132 common audit façades |
| --- | ---: | ---: | ---: |
| Original 57 | 133.3 | 0.165 | 0.188 |
| Ranked 40 | 96.2 | 0.169 | 0.220 |
| Ranked 57 | 137.7 | 0.198 | 0.211 |
| Ranked 80 | 194.6 | 0.221 | 0.233 |
| All 114 | 274.9 | 0.222 | 0.229 |

These are opening estimates before the viewer applies its rules. The 80-view run used 29% fewer JPEG bytes. On the 132 common audit addresses it beat the full set on 56, lost on 55 and tied on 21. The small median difference gives little reason to prefer one for quality. Try the smaller budget first and request extra angles where disagreement remains.

## Reproduce on the mini

Use the repository root. The [storage runbook](../storage/RUNBOOK.md) covers the private blocks and blocks-results archives. Both contain selected inputs and reports. Keep local segmentation weights and environments. The [projection notes](block_projection.md) describe dependencies and camera coordinates. Each comparison needs a separate work folder because the feature command writes reports into that folder.

```sh
export HF_HUB_OFFLINE=1
export PYTHONPATH="$PWD/runs/pano-full/tools/lib/python3.12/site-packages:$PWD/runs/entries/pysun:$PWD/runs/city-only/lib:$PWD/runs/layers/packages"
q=runs/align-dec19/env/bin/python
r=runs/blocks
d=runs/blocks-dense
"$q" -m unittest discover -s neighbourhood -p 'block*test.py'
python3 -m neighbourhood.block_score --panels "$r/audit-sparse/feature-comparison.json" "$r/audit-panels/feature-comparison.json" "$r/panels.json"
```

To regenerate estimates, run block_targets with no option and then with each of `--check`, `--dense` and `--audit`. Restore the corresponding JPEGs and metadata or use the same flags with block_photos.sh. The dense folder shares the first 57 JPEGs and metadata files with the original batch. Keep the downloader logs private. Run block_projection and block_features with `--work` pointing to each set, then block_materials on the dense set. Run block_features with `--compare` pointing to the fitted features.json on a copy of the check or audit work folder. The scores above use the release built from the 31 check photos.

```sh
python3 -m neighbourhood.block_release --work "$d" --comparison "$d/eval/feature-comparison.json" --materials "$d/materials.json" --examples "$r/stops.json"
node street/block-layout.mjs "$d/trial.json" "$d/features.json" > "$r/panels.json"
"$q" -m neighbourhood.block_features --work "$r/audit-panels" --compare "$r/panels.json"
```

For publication use [the viewer build](../street/README.md) and `python3 -m neighbourhood.block_stage /path/to/empty-destination` with a destination that does not exist. The stage reads the reviewed trial, credits and cropped WebP images from runs/blocks. It checks the [review manifest](block_review.json) and reuses the published district, surveys and catalogue. Deploy the isolated folder only to **peich/montreal-3d-study**. The district data adds 170,567 bytes of JSON and the eight reference images total 135,500 bytes, loaded individually on request. Source credits and the CC BY-SA 4.0 licence are in [the public credits](https://montreal-3d-study.vercel.app/district-sources.txt).

Run `street/trial-check.cjs` with the site URL and a private screenshot folder. Set NODE_PATH to the global npm package path, CHROMIUM to a local Playwright executable and METAL=1 on the mini. The live 1280 × 820 and 390 × 844 checks visited all eight stops, loaded each reference and switched both models. Chromium retained about 113 and 112 MiB of JavaScript heap and backing storage after collection. This excludes GPU memory. We have no device measurement from an iPhone.

## A harder check on three more streets

The first audit allowed different camera positions from the same survey. We then held back an entire later survey on each of three streets outside the preview. We used 51 earlier panoramas and 51 later ones, covering 123 mapped fronts with two survey dates. The first visit yielded 371 projections and the second yielded 334. We compared 109 fronts with usable views on both visits. Of those, 88 had enough visible openings to score.

| Street | Fit and check dates | Scored | Base median | Photo median | Better | Worse | Tied |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Boyer | Nov 2023 and Jun 2024 | 32 | 0.064 | 0.072 | 17 | 13 | 2 |
| Saint-Hubert | Nov 2023 and Mar 2024 | 42 | 0.228 | 0.322 | 38 | 4 | 0 |
| De Gaspé | Jun 2024 and Jul 2025 | 14 | 0.065 | 0.049 | 6 | 8 | 0 |
| **All** | | **88** | **0.136** | **0.151** | **61** | **25** | **2** |

These scores describe the opening estimates before viewer filters. The three streets are outside the live tour. On Saint-Hubert the storefronts and upper windows were often recognizable in both surveys. Some summer views of Boyer had dense foliage or appeared to show the next building. De Gaspé had dark and tilted views. Only 14 of 69 door predictions repeated across dates, all on Saint-Hubert. A repeated detection requires at least 0.25 rectangle overlap with a detection of the same type in the later survey. A missing match can mean a blocked view, a camera error or a detection failure.

We looked for matching image features on the projected walls. Of 123 addresses, 43 produced a consistent match in at least one pair of views. Shifting the assigned addresses by half a street produced zero matches. At 37 addresses the strongest match had a median displacement of at most 0.5 m on the estimated wall. All 37 were on Saint-Hubert. On these fronts the photo layouts beat the grid 33 times and lost four times. This check uses the evaluation images and selects for visible features. We need further evidence before adopting that threshold elsewhere.

Run `"$q" -m neighbourhood.block_visits` to select the two sets. Restore the visits collection into a private folder or run block_photos.sh with `--older` and `--newer`. Project and run block_features on runs/blocks-older, then on runs/blocks-newer with `--compare runs/blocks-older/features.json`. Run `"$q" -m neighbourhood.block_agreement` to write paired.json and control.json. [The district plan](coverage_district.md#if-the-goal-is-to-check-the-model-on-a-different-visit) estimates how often a second visit could help.

## Why Boyer needs a separate alignment step

The first comparison found no matching Boyer walls across dates. We widened the search to walls on the same side within 30 m along the street and 5 m across it. Matching details appeared in neighbours' crops. We found 19 candidate pairs across 13 addresses. The median correction along the map was about 21 m. We do not know which visit is more accurate in absolute coordinates.

We projected the same later survey three ways. The control retains the recorded positions. The second applies one translation. The third allows the translation to vary along the street. Each run looks up cameras again at the proposed positions. The control yielded no same-address matches. Both corrections yielded 14, with four and six respectively within 1 m of the earlier projection.

Of 32 fronts with opening scores under all three approaches, 13 did not appear at either end of the candidate pairs. On those 13 the varying correction beat the control on ten and lost on three. Median overlap rose from 0.065 to 0.130. The grid on the corrected views scored 0.110. The views share cameras and some show trees instead of walls. Across all 32 fronts, median overlap barely moved, from 0.084 to 0.083. Treat this as a diagnostic. The original metadata and published models retain their coordinates.

To repeat, run `"$q" -m neighbourhood.block_neighbours` after projecting both visits. Run the same command with `--street "rue Boyer"` to create three fresh work folders (blocks-static, blocks-shift, blocks-drift). Run block_features in each with the same earlier comparison file. The projection command refuses to reuse output folders.

For comparison, on the four original streets we tried accepting only strong local feature matches with displacement below 0.5 m between the reconstruction and selection images. Of the fresh audit fronts that passed this rule, 89 beat the grid and 19 lost. Among the 25 that failed, 18 still beat the grid. Rejecting every wall that fails this check would also discard useful layouts.

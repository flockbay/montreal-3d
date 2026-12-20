# Photo and render review

Run `neighbourhood/visual_review.sh` on the mini. It defaults to the surveyed stretch of avenue De Chateaubriand. The first argument can also be another street from the four-street study, such as `"rue Saint-Denis"`. The offline comparison goes to `~/Downloads/Montreal3D-Facade-Review.html`. It contains photo crops and stays private. The production viewer reads none of these files.

## What runs

1. Freeze the building list, earlier models, existing proposals and camera assignments in `runs/assemblies/visual`. The pilot deliberately includes previously reviewed buildings. The script stops if the frozen inputs change. The original paired-door estimates make it possible to replay a known failure.
2. Render the actual Three.js study geometry through an off-axis camera with the municipal camera position and wall bounds. The matching photos are rectified. A pair can still drift if the estimated camera position or wall depth is wrong.
3. Give local Qwen3-VL 4B one photo and one render. The model receives neither the address nor the previous diagnoses. It reports opening counts, paired door heights, stair side, awnings, balconies and door brightness. A truncated response retries with structured fields only. The comparison displays the fields rather than trusting the free text.
4. Compare projected openings with cached SegFormer predictions on two fit views. Check adjacent door heights directly on the final panel geometry. Only propose the existing alternative layout when a discrepancy warrants it. Test four canopy depths if the model sees a missing canopy on a shared landing. Compare wall and upper-door colours and try up to two bounded material adjustments each. The door material is shared across the façade.
5. Render again after each proposal. Keep a change only if it improves the relevant measure on both fitting views and another camera. Layout checks use opening overlap and, for unequal doors, horizontal image edges at the proposed door heads. Canopy checks compare horizontal gradients. Material checks compare colour samples on visible regions.
6. Measure the chosen result on a reserved camera. All selected camera groups are disjoint by panorama ID. Adjacent buildings can share cameras within a group. For each edited pilot building the local vision model also compares the two versions with the reserved photo in both orders. Only agreement counts as a preference.

## What to trust

Colour error is the mean absolute difference in 8-bit RGB values across the visible crop at 128 × 128. Lower is closer, even when the only improvement is brightness. Opening overlap is the intersection over union of model rectangles and the neural opening mask. It does not distinguish windows from doors. The reserved photos were withheld from edit decisions in this run. Some were used in earlier experiments. The pilot measures performance on familiar mistakes and cannot establish accuracy on an unseen street.

The vision model can miscount or describe details which are absent. The check at 7353–7357 illustrates this. The model saw a light door and a missing awning but counted two windows on the left in both images and called both pairs equal. Wall evidence and the geometry check caught the two missed discrepancies. The accepted layout came from the existing [paired-door](block_assembly.md#paired-doors) and [window](block_assembly.md#duplicate-windows) fits. The 80 cm canopy is an estimate. The lower window count, door height, colour and canopy still need independent physical confirmation.

Stair and balcony discrepancies are review flags. This pass does not rebuild stair trajectories, repair hidden ironwork or reconstruct decorative masonry. The unresolved upper stair at 7391–7395 and the partly hidden openings at 7466–7470 are useful next checks.

## Replaying the study

The script uses the existing frozen entrance survey, local model weights in `runs/row/vision/models`, the existing Python environment, llama-server, the global Playwright package and a test Chromium executable. It binds the model to loopback using a temporary key. The logs and predictions stay under `runs/assemblies/visual`. Each building has an anonymous review and a proposed scene. The batch report lists accepted changes, rejected trials and reserved-view scores. Pilot judgments are stored separately. The street run omits pilot addresses already covered. The street tab combines the two sets.

## Results on 20 December 2026

| Sample | Edited | Lower error | Same | Higher error | Insufficient visible area |
| --- | ---: | ---: | ---: | ---: | ---: |
| Pilot, 10 | 8 | 8 | 2 | 0 | 0 |
| De Chateaubriand, 53 | 37 | 29 | 14 | 0 | 10 |
| Street excluding the pilot, 48 | 33 | 25 | 13 | 0 | 10 |

The pilot includes five façades on De Chateaubriand and five on Saint-Denis. Across the pilot, mean RGB error fell from 49.5 to 44.0. Seven façades received brick corrections, three gained proposed canopies, one gained a door finish adjustment and one used the existing alternative layout. A building can receive several changes.

The 43 scorable street façades averaged 52.7 before and 47.1 after. After inspecting a truck blocking the camera, we applied the existing 80-pixel minimum for visible openings to colour verdicts. This is a post-hoc filter. The raw comparison had 35 improvements, 15 unchanged, one worse and two unscored. The filter also excluded six apparent improvements and one unchanged case. No edits were refitted against the reserved photographs. The 48 additional buildings received 32 wall adjustments and two door finish adjustments. None of those 48 received a layout change. At 7453–7457 raw error rose from 32.0 to 37.1 on the truck-obstructed image. Both 7342–7344 and 7459–7463 had too little usable area in the reserved view. The comparison retains these cases for inspection. No proposals have been promoted to production.


In the order-swapped test the model picked the first position 14 times out of 16. Six comparisons were inconclusive. The model preferred the earlier render twice, at 7353–7357 and 7466–7470. No edit had a stable preference for the revised render. Keep that vote advisory. The colour metric alone cannot establish architectural improvement.

## Ten-building comparison with Codex

Run `sh neighbourhood/visual_review.sh --inspection` after the pilot on the mini. It reuses the private photos, original models and Qwen predictions, regenerates the proposed geometry, fits brick colours, and checks all ten addresses in Chromium. Keep both Montréal 3D Inspection HTML files together in Downloads. They include adapted municipal images. The public viewer does not load them.

The initial readings in `block_inspection.json` follow the field order in `block_visual.FIELDS`. The cross-view column uses a question mark for missing evidence. Only windows to the left of the first upper doors and the number of those doors are scored. The mesh key counts opening centres between 4 and 7 metres above grade on these buildings. One wide opening can have two leaves. A correct discrepancy requires exact counts in both images. The photo key is the same reviewer's interpretation of other views. The reviewer had earlier context on some cases. This is an exploratory comparison.

The layouts in `block_layouts.json` are estimates made by Codex from the photographed elevations. The kit builds repeated windows, grouped entrances, balconies, curved stairs and trim from those estimates. The geometry and colour fitting can be replayed. Choosing layouts on unseen buildings still needs a reviewer. The fourth camera checks the result and was used in earlier experiments. On these ten addresses the mean opening overlap fell from 21.5% with the automatic fit to 18.2% with the photo-guided layouts. Keep those models separate from production. Test counting on unseen addresses with independent labels before changing the street pipeline.

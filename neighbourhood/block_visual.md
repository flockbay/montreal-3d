# Photo and render review

Codex handles all architectural judgments directly. Keep the photos and comparison files private. The scripts prepare matched views, build the geometry and calculate image differences. They do not run a local vision reviewer.

## Reviewing a façade

Run `sh neighbourhood/visual_review.sh --pilot` on the mini to prepare the ten addresses. For a street, pass its name in quotes, such as `"avenue De Chateaubriand"`. Street batches exclude addresses already in the pilot. In `runs/assemblies/visual/<group>/<number>/direct`, each pair shows the municipal photograph on the left and the original Three.js model on the right. The ground sheet stacks the lowest 3.6 metres from the available angles. The fourth camera stays out of these sheets.

Inspect each floor separately. Check the ground-floor slab under the windows, follow the front railing to each stair post and distinguish it from garden fencing. Record the porch edges and stair centre as fractions of façade width in `block_layouts.json`. Stair opening and platform depth use metres. Mark hidden ends as estimates in the note. The builder checks that the platform reaches every ground door and that the steps meet the platform without a railing across them.

Run `sh neighbourhood/visual_review.sh` to rebuild the ten reviewed façades and test both files in Downloads. Keep `Montreal3D-Inspection.html` and `Montreal3D-Inspection-Orbit.html` together. The first review uses the frozen Codex solids in `runs/assemblies/visual/porches/layout*.json`. Keep these with the pilot inputs. Porch review renders the current layouts. Switch to **Ground floor** to compare close-ups, then inspect the second angle and orbit the model. Crops can drift when camera locations or wall depths are uncertain.

## Historical benchmark

The following results describe the retired local reviewer. Its model files were removed on 20 December 2026. The comparison below remains a record of the experiment.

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

The first comparison used saved local predictions and a second reading by Codex. Production uses neither study viewer.

The initial readings in `block_inspection.json` follow the field order in `block_visual.FIELDS`. The cross-view column uses a question mark for missing evidence. Only windows to the left of the first upper doors and the number of those doors are scored. The mesh key counts opening centres between 4 and 7 metres above grade on these buildings. One wide opening can have two leaves. A correct discrepancy requires exact counts in both images. The photo key is the same reviewer's interpretation of other views. The reviewer had earlier context on some cases. This is an exploratory comparison.

The layouts in `block_layouts.json` are estimates made by Codex from the photographed elevations. The kit builds repeated windows, grouped entrances, balconies, curved stairs and trim from those estimates. The geometry and colour fitting can be replayed. Choosing layouts on unseen buildings still needs a reviewer. The fourth camera checks the result and was used in earlier experiments. On these ten addresses the mean opening overlap fell from 21.5% with the automatic fit to 18.2% with the photo-guided layouts. Keep those models separate from production. Test counting on unseen addresses with independent labels before changing the street pipeline.

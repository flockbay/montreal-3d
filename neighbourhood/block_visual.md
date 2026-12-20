# Photo and render review

Codex handles all architectural judgments directly. Keep the photos and comparison files private. The scripts prepare matched views, build the geometry and calculate image differences. They do not run a local vision reviewer.

## Reviewing a façade

Run `sh neighbourhood/visual_review.sh --pilot` on the mini to prepare the ten addresses. For a street, pass its name in quotes, such as `"avenue De Chateaubriand"`. Street batches exclude addresses already in the pilot. In `runs/assemblies/visual/<group>/<number>/direct`, each pair shows the municipal photograph on the left and the original Three.js model on the right. The ground sheet stacks the lowest 3.6 metres from the available angles. The fourth camera stays out of these sheets.

Inspect each floor separately. Check the ground-floor slab under the windows, follow the front railing to each stair post and distinguish it from garden fencing. Record the porch edges and stair centre as fractions of façade width in `block_layouts.json`. Stair opening and platform depth use metres. Mark hidden ends as estimates in the note. The builder checks that the platform reaches every ground door and that the steps meet the platform without a railing across them.

Run `sh neighbourhood/visual_review.sh` to rebuild the ten reviewed façades and test both files in Downloads. Keep `Montreal3D-Inspection.html` and `Montreal3D-Inspection-Orbit.html` together. The first review uses the frozen Codex solids in `runs/assemblies/visual/porches/layout*.json`. Keep these with the pilot inputs. Porch review renders the current layouts. Switch to **Ground floor** to compare close-ups, then inspect the second angle and orbit the model. Crops can drift when camera locations or wall depths are uncertain.

## Terrain and entrance study

After the pilot, inspection and street inputs are available, run `sh neighbourhood/visual_review.sh --terrain` for the ten buildings or `sh neighbourhood/visual_review.sh --terrain-street` for both reports and the address register. The private HTML files and CSV go to Downloads. Run `node street/terrain-check.mjs` with the same browser environment as the inspection check to exercise both galleries. The public viewer has no dependency on these files.

The 2015 municipal survey in `runs/lidar/drolet.las` supplies local ground differences. The code takes the median of classified ground returns near the foot of the stairs and the estimated sidewalk. Each sample needs at least three points and a median absolute deviation below 12 cm. The sidewalk position comes from the setback and a clearance estimate. The sample can include garden soil or pavement. A fitted path is a local slope, not a surveyed surface under the deck.

For each address, read the photographs directly. In `block_rises.json` and the marks in `block_path_review.json`, record the rise count, first camera index, landing row, ground row, second camera index, landing row, ground row and a note. Rows start 2.45 m above the façade origin in a rectified crop scaled to 440 pixels wide. Camera order follows the dense views then the check views in the input file. Leave the count unresolved when the ground contact is hidden. The first view gives the height after perspective correction. Depth comes from the porch layout, with a 27.8 cm tread assumption. The second view measures the absolute error in the projected vertical span. Both angles informed the count, so this comparison measures agreement with the review, not independent accuracy. **Show steps** draws the deck edge, each tread and the ground contact.

Only one of nine edge detector counts matched the direct pilot readings. The detector can propose a count but cannot authorize a change. The street run checks the remaining 48 addresses and includes the five pilot addresses on De Chateaubriand in its register. Additional fits require a reviewed straight approach, ground support, a second-view error of at most ten pixels and an improvement wherever a baseline exists. The CSV distinguishes missing review or unsupported approach types (`review`), insufficient ground evidence (`ground`) and failed image checks (`disagreement`). Preserve the original model for each of these.

## Lateral stairs, garage approaches, recessed doors and low steps

On the mini, run `sh neighbourhood/visual_review.sh --access-pilot` for one example of each family or `sh neighbourhood/visual_review.sh --access` for the surveyed stretch of avenue De Chateaubriand. The street command also rebuilds the terrain comparisons. Open `Montreal3D-Access.html` in Downloads and use the address menu, **Before**, **Rebuilt** and **Show lines**. The CSV records a decision for every address. Run `node street/access-check.mjs` in the inspection browser environment to exercise the combined report. Keep every export private.

In `block_access.json`, a door has a horizontal centre in pixels, a width in metres and a threshold row in pixels. The reference image is 660 pixels wide and starts 2.45 m above the wall origin. Span endpoints are fractions of façade width. Upper stair previews extend the photograph to 7 m without changing the reference coordinates. The fourth view is excluded from screening and shown for visual review. Traffic, trees and shadows can make it inconclusive.

The street scan compares gradients from three cameras with the four examples. Similarity alone often confuses railings with window frames. A diagonal must recur in two views before the script flags a lateral flight. The ground scan looks for a lower driveway and a higher entrance that meet at sidewalk level. The first trial found four such pairs, including two with the garage on the left. Three additional approaches used the reference proportions, the measured garage side and a sill edge from the photos. Door recess depth, thresholds obscured by cars, stair counts and railing dimensions remain estimates. The remaining families require direct photo review before building geometry.

The December 2026 run screened 53 façades. The private comparison includes four pilot examples, four further reviewed entrances, three automatically fitted garage approaches and ten earlier straight stair fits. The other 32 retain their previous geometry. These figures describe coverage on one block. They do not measure performance on unseen streets.

## Neighbouring panoramas and occlusion

After the access study, run `sh neighbourhood/visual_review.sh --occlusion` on the mini. The script reads the 32 deferred addresses, local spherical cameras and cached visibility masks. It writes the private `Montreal3D-Occlusion.html` and CSV in Downloads. Run `node street/occlusion-check.mjs` in the same browser environment. The viewer starts at 7490–7498. Use **Next photo** to reach the check view and **Show lines** to compare predicted tread edges with it. Two examples mark a split between cameras in yellow. The line separates real crops captured from different positions. The fit uses the original images independently.

I reviewed the projected crops and recorded the visible features in `block_occlusion.json`. Each mark contains the camera index, horizontal landing centre, landing row and foot row. Null means hidden. The 660-pixel wall projection uses a 2.45 m reference height for marks and a 4.30 m top for display. Camera IDs tie those measurements to the source photos. The script aligns wall features, fits the landing to the marked rays, checks the approach against the setback and samples the LiDAR ground profile. Door widths, materials, platform edges, rise counts and the 278 mm tread spacing are estimates. Additional building mask coverage measures the fraction of the crop newly labelled as building. Misalignment and parallax affect it.

The trial screened 236 crops from 48 panoramas, including 140 additional views across 31 addresses. Each address had a separate check camera. Twelve entrances had enough marks for an attempted fit. Reusing the same annotations with only the three original views yielded six provisional fits. Including neighbours added 7426–7432 and 7465–7467 and exposed conflicting landing positions at 7447–7451. This comparison shares visual judgments between runs. It measures the effect of the added rays, not independent detection accuracy.

Of seven previews, only 7490–7498 clearly agreed with the check photo. At 7400 and 7465–7467 the projected stairs landed too far left. Four check views were obstructed, blurred or clipped. The other 25 entrances retain their geometry. No candidate changes the public viewer. The next calibration test should estimate the wall and landing depth separately using fixed features in at least two well-separated views, then reproject onto another unused camera.

## Joint camera alignment and stair depth

After the occlusion pass, run `sh neighbourhood/visual_review.sh --calibration-pilot` for 7400 and 7465–7467. Run `sh neighbourhood/visual_review.sh --calibration` for the street. Keep the resulting `Montreal3D-Calibration` HTML and CSV files in Downloads private. Use `node street/calibration-check.mjs` in the inspection browser environment to test every comparison. The CSV includes addresses with no suitable staircase. The gallery includes trials that scored worse, so the reader can see why the previous model was kept.

The fit solves horizontal and vertical image shifts per camera for each façade. It uses upper-wall features above 3.25 m, matches overlapping views and fixes the first camera as the reference. The municipal wall plane, scale, camera positions and rotations stay fixed. Adjacent addresses sometimes share a roof ID, so cached crops use the wall endpoints, height and camera ID. For the check camera, at least two links must agree. When a third link exists, the script leaves one out at a time and measures how closely the remaining links predict it.

Select **Before** to see the previous geometry projected without the wall correction. **Camera** applies that correction to the same geometry. **Camera + depth** also fits the landing projection, lateral position and tread spacing. The search rewards repeated horizontal edges within the flight and penalizes edges continuing past its sides. The count and width come from previous reviews. LiDAR supplies the terrain profile. The omission columns repeat the stair search without each fitting image and its lip mark, keeping the wall solution and starting model fixed. The range describes sensitivity to that choice of photo.

The check camera contributes upper-wall information only during registration. I marked visible stair endpoints in its lower image for the two pilots and recorded three blocked checks in `block_calibration.json`. These annotations affect reporting and review decisions only. Errors are mean distances from the projected endpoints to those marks on a 660-pixel-wide crop. The two pilot views were already familiar from the occlusion review. Use a fresh street for a blind test.

On 20 December 2026, 51 of 53 façades linked two or more fitting cameras. Of those, 32 had a check camera with sufficient support and 26 allowed a redundant link check. The median wall discrepancy on those 26 went from 27.32 px to 0.95 px. Seventeen straight flights had a starting model. Eight had sufficient evidence for a comparison and two remained candidates after visual review. The model at 7400 still falls short of the right edge of the steps and its fitted tread spacing reaches the lower search bound. No geometry from this trial is published.

## Window, door and balcony depth

Run `sh neighbourhood/visual_review.sh --planes-pilot` for 7400 and 7465–7467, then `sh neighbourhood/visual_review.sh --planes` for De Chateaubriand. Both read the street calibration cache and the private Access, Occlusion and Calibration HTML files in Downloads. Keep the generated Montreal3D-Planes HTML and CSV files private. Use `node street/planes-check.mjs` to check every available mode in the street gallery.

Depth is measured from the municipal wall. Negative values sit inside the wall. The search compares patches on opening frames and balcony edges across registered views. Neighbouring doors can share a recess. The renderer gives paired doors matching dimensions when the narrower one is at least 78% as wide as the other. That is an assumption about the design. The search repeats with each secondary fitting image removed while keeping the reference and wall registration fixed.

**Checked** requires a stable fit, support from at least three other fitting views and a gain over both the original depth and the wall in a separate image. That image contributed to wall registration. A gain measures photo agreement and cannot establish physical accuracy. **Trial** adds provisional changes. The CSV also records unchanged parts and addresses without separate geometry. The visual exclusions in `block_plane_review.json` refer to specific cameras and panel indices. Review them again if the input geometry changes.

On 20 December 2026 the street pass covered 53 addresses and 414 parts. The gallery shows the 33 addresses with a proposed change. After visual review, 14 windows, eight doors and one balcony passed at 12 addresses. Another 62 parts remained provisional and 329 kept their existing depth. The 7400 window passed at 15 cm inside the wall. Neither the paired recess nor the balcony at 7465–7467 passed. At 7469–7471 the balcony projects 1.85 m in the checked model, but its footprint still falls short of the photographed span. The pass only estimates depth for existing geometry. It cannot supply a missing staircase or correct an opening count.

## Fitting size, position and depth together

After the depth study, run `sh neighbourhood/visual_review.sh --shape-pilot` for 7469–7471, then `sh neighbourhood/visual_review.sh --shape` for the street. The private HTML and CSV files in Downloads start with `Montreal3D-Shape`. Add `--reuse` to replay the last fit after reviewing candidates. Run `node street/planes-check.mjs --shape` in the inspection browser environment. Keep the comparison files and photo cache on the mini.

**Depth** shows the checked model from the previous study. **Checked** adds changes that agree across two camera subsets and a separate check image, subject to a visual review. **Trial** also shows provisional changes. **Show lines** overlays the outlines of the parts under study. **Next photo** changes the viewing angle for those outlines. Drag the 3D model to see the wall reveals and balcony returns.

The solver searches for jambs and horizontal frame edges at several depths. Each depth gets its own width, height and centre. Paired doors share dimensions and depth. Sills stay on their landings. A freestanding kit stair can move sideways with its door. That translation assumes the two remain centred. For balconies, the solver follows the slab across the photos, looks for vertical seams near both ends and estimates guard height. The renderer limits the guard to 0.85–1.15 m. Connected decks and flights keep their attachment points. The CSV reports centres from the left and bottom of the wall. Balcony height means guard height, and negative depth means an inset.

On 20 December 2026 the scan covered 414 parts at 53 addresses. For 199 proposals, both the original and candidate outlines could be scored in a separate photo. On a 0–1 scale of directional edge strength, 154 gained more than 0.04, four lost more than 0.04 and 41 changed less. These counts precede visual review. Registration and some starting depths already used this camera. The scores describe alignment with image edges. They cannot establish accuracy in metres or distinguish a window from a planter.

The gallery has 40 comparisons. Thirteen windows and two balconies at ten addresses passed. Another 109 parts remain provisional and 290 kept their previous geometry. Review exclusions in `block_shape_review.json` are tied to camera IDs and panel indices. Revisit them if the input layout changes. At 7469–7471, the balcony trial spans 5.32 m. Separate camera subsets put its right end at 5.65 and 5.95 m from the left edge of the wall. The model still contains extra upper windows. This fit cannot add, remove or reclassify openings.

## Checking ground-floor height

Run `sh neighbourhood/visual_review.sh --shape --reuse` after a street shape fit. It rebuilds the private Shape gallery and writes `Montreal3D-Rises.html` and its CSV in Downloads. The Rises gallery compares the same façade before and after adjusting the approach. The Shape gallery uses the same entrance correction in every mode. **Generic steps** means the kit estimated the number of rises from the door sill above the model origin. **Estimated entry** means the photo review supplied a separate stair count or a handrail estimate.

A doorway's height in the wall coordinate system includes an unknown ground offset. Dividing that height by 17.5 cm can invent steps. The entrance pass keeps the sill in place and sets the ground at the foot of the stairs from the number of rises and an assumed height per rise. LiDAR supplies the difference between that ground and the sidewalk when enough points are available. At 7447 and 7497 the path slope is unknown and the preview assumes a flat path.

Five counts come from `block_occlusion.json`. At 7425 I counted four treads before the landing. At 7493 I estimated one rise to the shallow pad. At 7469–7471 I marked both ends of the handrail slope in three panoramas. The marks in `block_entry_height.json` use a 100 px/m wall projection starting 3 m left of the wall and 3.9 m above the origin. The fitted run of 68 cm suggests two treads and a third rise to a shared landing. The preview assumes 15 cm per rise here and 17.5 cm elsewhere. Shrubs obscure the bottom. Neither the count nor the height is a survey measurement.

Of 15 addresses with generic ground approaches, eight have reviewed replacements. Four of the remaining seven appear in the 40-address Shape gallery. The other three have no proposed façade changes. The ground slab at 7359 now belongs to the entrance, leaving 108 provisional façade changes. The public map and historical comparisons are unchanged.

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

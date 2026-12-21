# Rebuilding façades from photographs

Start each address with the original municipal panoramas. Keep the old rendering closed until the first drawing is saved. A person who already knows an address cannot call this a blind test. Reserve at least one angle for comparison and record any earlier use of it.

The earlier joint fit could move or resize five upstairs windows at 7469–7471 avenue De Chateaubriand. It could never replace them with the balcony door, two windows and blank brick we see in the photographs. Even a strong edge score can reward a railing across a window. Check the count and order on each floor before optimizing dimensions.

Use wide crops to find party walls and roof edges. Look at oblique views to tell a garden fence from a porch rail. Match repeated door widths across shadows, trace the platform to each threshold and count rises from the local path. A car hiding a step leaves uncertainty. Never derive the number of steps from the building datum alone.

The architect reads the images and records a drawing. Code cuts openings, builds reusable parts and renders them from the registered cameras. Review a separate view, including mistakes in the drawing itself. Keep guesses visible. Never use the drawing as independent proof of its own accuracy.

Keep source photographs and review pages private. Use the Drolet Frontage footage as a separate benchmark when testing transfer to unseen streets. The public city model stays separate. Xavier requested direct AI review here without Qwen.

## De Chateaubriand study, December 20, 2026

I drew 7469–7471 first, then ten other façades on the same avenue. The drawings in [block_architect.json](block_architect.json) come from direct visual interpretation of the original projected photographs. They use no previous window or door detections. The municipal projection, address assignments and camera registration carry over. I had seen the pilot before. An automated citywide architect and a separate AI reviewer are still untested.

At the pilot I counted a balcony door and two windows upstairs. The wide blank area is brick. Downstairs the two panel doors share a platform and a single approach on the right. I marked both front corners of the balcony in three views. Fitting those marks gave about 2.02 m of projection in this coordinate frame. The ground approach has an estimated three rises. The visible wall spans 8.23 m in the image plane against 7.20 m on the map. Resolve that difference and the oblique drift before using these dimensions for neighbouring lots.

### Reproduce the private comparison

Keep the original panorama inventory, registration cache and the earlier Montreal3D-Shape.html in Downloads. From the project root use the Python environment for the block studies with the LiDAR libraries on PYTHONPATH. Run `python -m neighbourhood.block_architect_report`. This writes Montreal3D-Architect.html in Downloads with the previous study's default model, the drawing and the original crops. The self-contained file includes photographs. Keep it off public hosting.

The reference image uses 100 pixels per projected metre. The wall origin is at (200, 860). X increases right and image Y increases down. Crops store left, top, width and height. Wall bounds and openings store left, top, right and bottom. Decks store left, right, top, projection in metres and style. Entry stores centre, width and estimated rise count. Stair paths start at the upper landing and give X, Y and projection in centimetres. Geometry, camera rendering, photo overlay and the edge calculation run from the saved drawings. The short address keys apply only to the selected block.

### Check angles

With one registered check photo per address, the mean share of jamb samples near vertical contrast rose from 43.3% to 53.0%. Eight improved, including two gains of less than one percentage point. The pilot fell from 52.5% to 43.3%. The jambs on the right drift in the oblique view. At 7397–7401 the score fell from 20.2% to 15.3% behind a tree and sign. At 7425–7429 we had no registered check photo. Its upper storey and long stair are visible in other views.

The check uses 31 points per vertical side of each projected opening and accepts an edge within six horizontal pixels. It excludes garages. A stairwell counts as one opening. Check cameras participated in previous work and I saw the comparison during revision. Occlusion, a difference in opening counts and uncorrected perspective affect the score. It measures neither structural correctness nor survey accuracy.

For the next test, freeze the drawings before opening fresh evaluation photos. Score the opening sequence by floor, stair connectivity and the offset of each matched corner separately. Keep depth and material guesses distinct from observed parts. Compare a previously unseen street against independent photos before scaling.

## Visual review of 7469 and 7397

I compared the first architect models to four camera angles for each address. The script prepares the comparisons and tallies the grades I give each feature. It cannot decide whether an awning has the right slope. That step needs another visual review each time the evidence changes.

The revised study is separate from the eleven original drawings. Use the same environment as above. Run `python -m neighbourhood.block_visual_grades --draft` for a private preview without grades. Compare the reference, Views 2 and 4 and the check angle. Use the overlay to distinguish a misplaced window from a whole façade that drifts in the oblique view.

Record the first observation, the change and the remaining uncertainty in [the visual review file](block_visual_grades.json). Keep each building's checklist fixed across revisions. Give a close match only when the visible shape and position agree across informative angles. Mark discrepancies partial, wrong or missing features as misses and obscured features hidden. Exclude hidden items from both counts. Check stairs at both ends and inspect the turn between them. Stop when another correction would depend on a guess or make another angle worse.

At 7397 the six pairs of marks are tread centres in the uncropped wall frame. The reconstruction uses their horizontal positions and depths to shape the turn. The check of the stair path against those same marks is a fit check. It does not verify the number of steps. At 7469 the railing supports and the wall pipe are separate objects. Window alignment still varies with camera position.

Save the printed signature only after inspecting those renderings. Run `python -m neighbourhood.block_visual_grades` to make Montreal3D-Review.html in Downloads. A changed model, source view or study template requires review again. These are judgments by the author on familiar photographs. Keep a separate blind test for evaluating transfer to new blocks.

## Eleven buildings on avenue De Chateaubriand

I reviewed 43 municipal views, four per building except for three at 7425. Each building has eight visible checks selected from the photographs. The first drawings matched 24 of 88 closely. After revision I counted 60 close matches. The nine buildings added after the pilot account for 18 of 72 before and 48 of 72 after. The checklist focuses on visible problems, so these counts measure progress on those problems only.

At 7415, the rail runs all the way across the front. Two views show short steps on the right. At 7407, the columns end on the lower platform. At 7465, I paired the visible nosings in the reference and View 4 to estimate a shorter straight stair. The first and last marks were about 1.5 m apart horizontally in depth over eight intervals. The resulting 19 cm spacing depends on the camera fit. The outer edge of the upper turn still needs work.

I used two views to place each upper balcony at 7407, 7415, 7425, 7443 and 7493. The review file stores a third view and the two front corner marks in the uncropped wall frame. A tree hides the left corner at 7443. The report projects each deck into that view and measures the distance to each visible mark. The marks came from 540 px sheets with 2.5 wall units per pixel. Mean error for the nine corners fell from 20.89 to 2.19 px. The largest remaining error was about 7 px at 7425. I saw these photos during review, so this measures fit on familiar views.

For the next block, save one untouched camera per address outside the review gallery before drawing. Record visible features and corner locations before showing the reviewer either render. Keep the photos local and report failures alongside gains.

## Reserved camera test, 42 further fronts

The rest of this study block spans the 7300 and 7400 numbers. Each entry in [the frozen drawings](block_avenue.json) stores a first drawing, a revision, a geometry signature and the working and reserved panorama IDs. I worked from two views of each façade, adding two or three when needed. I compared both renders to the two main working photos and made another pass on nine buildings.

The eleven reserved panoramas came from outside the existing camera inventory. One panorama can supply several crops, including opposite sides of the street. A reserved panorama cannot be a working input anywhere on the block. Some working images were familiar from earlier experiments. The test concerns unseen views of familiar buildings.

Freeze geometry before opening any reserved photo. Record visible features on each test crop before comparing renders. Judge the relative match of the revisions on visible architecture (bay arrangement, entrances, stairs and balconies, then roof and trim). Mark a tie if there is no clear difference and exclude views where too little is visible. Report edge agreement separately on registered crops only. Registration may use the test photo to locate its camera after the drawings are locked. Never feed the resulting shifts into the drawings.

### What the reserved photos showed

I used 113 working crops from 46 panoramas. I saw two angles for 32 façades, four for one and five for nine. The 42 test crops came from 11 other panoramas. The median distance in angle to the closest working view was 11°. Eight test views were within 5°. A different camera can show much the same thing.

I froze both drawings in commit `827195c`, described each reserved photo and then compared the two renders with it. [The address records](block_avenue_results.json) include the evidence for each decision. I preferred the revision on 27 buildings and the first drawing on three. Eight tied. Vehicles or trees hid too much on four. I made the drawings and judged them, so the reviewer knew which version was which. Leave the drawings frozen for future comparisons.

The three losses point to two specific problems. At 7462 and 7490 the revisions lost visible glazing. At 7476 the stair reached too far right. The share of opening edges close to vertical contrast averaged 52.66% on first drawings and 52.33% on revisions across the 38 registered views. This check gives no evidence of closer window placement. Its exclusions depend on camera registration, while the visual review excludes views based on visibility.

Run `python -m neighbourhood.block_avenue` with the private calibration cache and reserved panoramas in `runs/assemblies/architect/avenue/images`. It checks camera separation, geometry signatures and edge scores, then writes `~/Downloads/Montreal3D-Chateaubriand.html`. The local file embeds the two principal working views and the test crop per building. Keep it private.

## Fitting a reusable roof

Identify the outline in a front view and check the projection from an oblique view. Separate the recurring shape from the dimensions that vary. Test its bounds, slopes and invalid dimensions, then implement it once in [the geometry builder](block_architect.py). Set its dimensions in each drawing, render from both working cameras and inspect the outline against the photos. Freeze before testing. Use a fresh camera for a further independent test after any edits.

- Each `gables` entry holds left and right edges, eave elevation in the drawing (y increases downward), rise, projection, trim thickness and trim colour. Lengths are in centimetres. The span and rise set the pitch. This part builds the triangular front and its trim. The hidden roof behind it remains unknown.
- A `decks` entry with style `roof` sets the left and right edges and eave y in centimetres, then the projection in metres and the style. The drawing's `roofProfile` sets rise, inset on each side and front setback in centimetres, plus colour and the number of horizontal courses. The courses approximate a tapered canopy.

At 7358–7362 the upper gables span 216 and 212 cm, each with a 74 cm rise. The same part over the porch spans 316 cm and rises 58 cm. At 7437–7439 the entrance gable spans 288 cm and rises 247 cm. These are drawing estimates from photographs. Keep dimensions inferred from a single view provisional.

## Connected stairwells at 7416–7440 De Chateaubriand

The three entrances share four brick wings along 26.2 metres of street. Drawing each address separately duplicated the middle wings. The district outline combines nine address ranges, so its height estimate does not describe this group. [The municipal survey](stairwell_survey.json) gives parapet heights of 10.62–10.82 m. The higher roof reaches about 13.8 m. The aerial photo supports the roof shape but has a horizontal offset of roughly two metres. LiDAR cannot see the walls beneath the overhangs.

[The assembly](stairwell.py) uses three sets of dimensions, two upper balconies and opposite stair directions. I marked five pairs of features in six working crops from five municipal panoramas. A fit to the horizontal shifts estimates the shared rear wall at 1.64 m behind the brick. The fit assumes the cameras are about 11.9 m from the front plane. Part selection, window layout and some dimensions still require interpretation. The underground entrances, glazing, straight approaches and tread counts remain estimates. The viewer models a façade and the visible roofline, with a shallow volume behind the walls.

### Independent camera check

Commit `13bb256` freezes the assembly and previous drawings before opening the three additional panoramas. [The check observations](stairwell_checks.json) contain camera translations based on the brick parapets and marks in half-size crops. I marked each upper door at the centre of the top edge and the two ends of the outer stair beam where visible. A pole at 7416 hid two points. The same reviewer drew and marked the views. These photographs show familiar buildings. The comparison tests the combined effect of shared placement and geometry.

| Visible features | Points | Mean distance, individual | Mean distance, connected |
|---|---:|---:|---:|
| Upper door tops | 5 | 34.8 px | 14.7 px |
| Outer flight ends | 5 | 45.3 px | 17.8 px |

The crops measure 670 × 750 pixels. At 7434 the mirrored stair sits inside the brick return. At 7426 the ground stairs still appear too far forward. At 7416 the bottom of the winding stair misses the marked point by about 31 pixels. No adjustment to the model used these observations.

Run `python -m neighbourhood.stairwell_report --test` in the block study environment with the original camera inventory and the three private panoramas under `runs/assemblies/architect/stairwell/images`. The self-contained comparison in Downloads includes the source crops. Keep it private. Use **Check** to see the reserved view, **Full frontage** to orbit the entire run, and **Parts catalogue** to compare the same component across addresses.

### Finding related entrances

[The district search](stairwell_survey.py) screened 6,621 other façades and retained 651 distinct roof candidates. [Photo checks](stairwell_survey_reviews.json) on eight of the first ten found two related recesses, five different forms and one uncertain case. Two lacked suitable views. At 7213–7217 Marconi and 651–653 Villeray the recess is worth testing independently of the winding stair. No exact match was established. Keep this shortlist out of automatic placement.

### Component fitting on De Chateaubriand

[The selector](kit.py) starts with the 42 reviewed elevations and two registered municipal photographs per address. It can fit several parts on one building. An existing deck and upper door guide the balcony search. A tall glazed bay above an entrance guides the stairwell search. The mansard fitter also requires a municipal LiDAR section. The drawing still supplies openings and wall boundaries. A missed opening can prevent a fit.

In the block study environment, run `python -m neighbourhood.kit` to write proposals to `runs/assemblies/architect/kit/fits.json`. Run `python -m neighbourhood.kit_review` to preview them in the same folder. These commands require the avenue crops, camera inventory and survey files on the mini.

Commit `12904f3` froze the proposals and camera split before the third views were opened. Run `python -m neighbourhood.kit_review --check` to replay that snapshot with the private panoramas under `kit/images`. The catalogue in Downloads shows every proposal, including regressions. The separate `kit/reviewed.json` keeps a part only when the third camera registered and its mean error fell on at least two visible marks. At 7489 this retains the glazed bay and leaves the balcony alone. The check photos now inform that selection. Use fresh views to evaluate the resulting model.

I marked slab corners and stairwell frame intersections in [the check crops](kit_marks.json) before projecting either model. The same reviewer saw the working images. Errors are distances in pixels on 1,360-pixel-high rectified crops. The test measures those landmarks on familiar buildings. It cannot establish the accuracy of hidden stair flights, the rear roof or the kit on other streets.

| Component | Proposed façades | Scored | Closer | Visible marks | Drawing | Fit |
|---|---:|---:|---:|---:|---:|---:|
| Projecting balconies | 7 | 6 | 1 | 19 | 23.5 px | 31.5 px |
| Stairwell glazing | 3 | 3 | 3 | 11 | 12.5 px | 7.7 px |
| Mansard roof | 1 | 0 | | | | |

Nine façades had proposals. Two had both glazing and balconies. The check cameras at 7331 and 7410 did not align. Of the 33 unchanged drawings, 30 lacked matching evidence, two lacked camera alignment and one had too little separation between views.

Changing balcony depth alone raised mean error to 33.4 px. Moving the lateral edges alone gave 23.4 px and changing height alone gave 22.7 px. At 7489 the stacked decks moved from 1.16 m to 0.80 m deep. Check the front corners against side returns and support posts before letting a railing edge move the slab.

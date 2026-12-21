# De Chateaubriand municipal reconstruction

[Start at 7469–7471](https://montreal3d.vercel.app/?facades=68). The tour follows the odd side from [7331](https://montreal3d.vercel.app/?facades=47) to 7497 and returns on the even side from [7490](https://montreal3d.vercel.app/?facades=76) to 7300. Base model and City 360° retain the same camera. Both streetsides remain visible when you exit the tour.

## What the comparison tells us

The 7300 and 7400 blocks contain 53 mapped address ranges on 54 wall segments. The [earlier drawings](architect.md) and the [connected stairwells](avenue_wings.py) use municipal images. The [exporter](avenue_export.py) uses 67 panorama IDs. The wall and garden measurements bring the total to 77 credited cameras. It uses existing AI interpretations, some building-specific observations and automatic geometry checks. No Frontage capture of these buildings was used.

One agent recorded cues from 104 municipal crops before it saw 53 randomly ordered pairs from the browser. The reviewer preferred the first municipal reconstruction at 50 addresses. At 7300, 7316 and 7459 the views were too obstructed or the boundaries too unclear to choose. The reviewer saw the same architecture studied by the builders. The two styles are easy to tell apart. This is a preference result on familiar buildings. A separate block on Boyer is reserved for testing transfer.

The release includes subsequent corrections to gates, stairs, ground supports and the shared building at 7416–7440. A separate working view at 7316 shows a small sign above the shop door and a canopy above the residential entrance. The gallery includes that view. The original votes stay attached to the first pair. The reviewer also inspected revised pairs and we checked the final fixes in the browser.

## Why two neighbouring buildings appeared in reverse order

At [7469–7471](https://montreal3d.vercel.app/?facades=68), look to the right at [7465–7467](https://montreal3d.vercel.app/?facades=67). We clipped the city's 2016 roof outlines to parcels to locate front walls. That put the red brick neighbour 1.12 m closer to the street. Five oblique views put it about a metre farther back. One airborne laser strip independently suggests a recess of about 1.26 m. Neither measurement pins down the absolute position of the two walls.

The [observations](avenue_observations.json) record hand-picked window marks. The [fitter](avenue_seams.py) estimates depth from the change in their horizontal separation along the street. It rejects short baselines and inconsistent marks. It can recess the right wall of a nearly parallel pair under a shared roof. It keeps the original survey endpoints for map selection. A narrow extension to a collinear roof corner closes gaps at parcel boundaries. A two-centimetre tolerance keeps rounded survey edges from leaving a thin strip of full-height wall above the façade.

[This municipal camera](https://www.mapillary.com/app/?pKey=867775238825798&focus=photo) shows a path to the left door and the dividing rail. We found it among the cameras used to evaluate other buildings. The two walks now meet the sidewalk independently. The left step count, planting density and fence dimensions are estimates. The garden fitter keeps observed plantings outside the walks and clips the fence at the gates.

The [camera index](avenue_views.py) checks 369 local panoramas. It keeps views in front of the wall within 24 m perpendicular distance where the wall spans at least 64 pixels at 8000 px panorama width. The private gallery includes 1,234 candidate crops from 81 cameras, ordered along the street. Some show a truck. These are candidates for visual review, not measurements. At 7469 there are 28 plus the check view. The check is separated per address. The earlier studies already used these images, so a fresh blind evaluation needs a separate camera pool.

The pre-fit checks in `runs/chateau/review-queue.json` flag 25 pairs for gaps, changes of depth or conflicting laser estimates. The laser estimates differ from the map by over half a metre at each of the three joins from 7342 to 7364. Single-strip estimates can pick up balconies. The checks also flag lower landings with multiple doors for a search for a dividing rail. Dividers and uncertain planting zones still require visual interpretation.

## Automatic wall measurements

The [landmark scanner](avenue_landmarks.py) found 42 pairs of nearly parallel walls under shared roofs at 49 of the 53 stops. At 7375, 7480, 7486 and 7490 no adjoining wall met the distance and angle rules. It projected 1,135 views of these joins from all 81 eligible local panorama cameras. For each pair, it took the union of both camera lists and reserved the check cameras from both addresses.

The scanner matches distinctive details in both directions between camera positions with enough parallax. It intersects their horizontal rays and estimates one relative depth per camera pair. It counts upper wall features separately from lower projections. A stable fit requires at least three votes, four cameras and 60% agreement within 25 cm of the median. Each check matches a reserved camera with another view. These checks share cameras with the fit and can share the same errors.

Of 42 joins, 40 yielded matches and 25 had stable estimates. At the 22 stable joins with at least two check matches, median absolute disagreement with the check fell from 66 cm for the roof outlines to 10 cm for the photographic estimates. The estimates were closer at 18 of 22. Fifteen were within 30 cm. This measures agreement between photo matches. A field survey would be needed to establish absolute accuracy.

The release moves a wall back only if its two neighbours agree within 18 cm on a recess between 18 and 75 cm and each side gains at least 10 cm against its check. It excludes the combined check cameras from both fits. At [7358](https://montreal3d.vercel.app/?facades=94), this moved the whole drawing back 33 cm. The relative depth at the 7352 boundary went from 51 to 84 cm (check 84 cm), and at 7364 from 142 to 175 cm (check 200 cm). The doorway projection remains approximate. A tree blocked the check at 7342. The roof position stays there. At 7469 the automatic estimate put the right wall 1.18 m behind, consistent with the published hand measurement of 0.99 m. The automatic measurement does not use those hand marks.

## Gardens

The [garden detector](avenue_gardens.py) projects all 1,287 eligible views from 81 local panoramas onto a vertical plane 32 cm inside the sidewalk. This projection estimates position along each frontage. Plant depth and height remain approximate. Cars, tree trunks and steps can hide the yard or look like a hedge.

At each address, one camera stays out of the fit. I marked [training patches](avenue_garden_examples.json) on 23 other frontages using a camera ID, horizontal percentages, vertical pixel limits and labels for bushes (B), fences (F), planted ground (G), occlusion (O) and background (N). The classifier drops the target address and examples from its check camera. It combines colour, local texture and aligned edges, discounts coarsely sampled angles and measures agreement between views. Scores are votes. They do not establish the probability of a feature being present.

For [7469–7471](https://montreal3d.vercel.app/?facades=68), the detector used 28 working views and one check. It received no manual entrance, fence or planting coordinates. Its two beds overlapped the earlier model by 92% along the frontage. Fence overlap was 54%. Both figures are intersection over union of occupied horizontal intervals. The raw render showed fence panels over the paths, so the reviewed garden stayed. The check camera had a car in front of the yard.

The [placement step](avenue_access.py) keeps reviewed layouts, requires at least three supporting cameras and a check score of 0.25 for planting and fence strips, and clips geometry around paths, paving and streets. Gate candidates need repeated pairs of posts and rails, or a smooth panel beside a hedge. Gate leaves need a compatible entrance and room to open. Their swing and materials are estimates. [Review exclusions](avenue_garden_review.json) record false detections separately from the predictions. Each property currently gets at most one automatic gate.

The scan proposed bushes at 41 stops, lower planting at 22, fences at 41 and gates at eight. These counts overlap. After checks and visual review, 24 stops changed. The release includes iron gates at [7437](https://montreal3d.vercel.app/?facades=62) and [7443](https://montreal3d.vercel.app/?facades=63) and a panel at [7364](https://montreal3d.vercel.app/?facades=93). No accuracy estimate for other streets follows from this pilot.

## Front yards and entrances

The [yard study](avenue_yards.py) projects each eligible panorama onto both the wall and the ground at 64 pixels per metre. A parked van can look like concrete on the ground plane. The garden classifier discounts paving under likely vehicles. The fit combines pairs of upright edges, repeated step edges, visible paving, gaps between planting beds and candidate gates. It reserves walk widths before placing fence runs and plants. It considers straight front approaches with one to four rises. Side entries, ramps and long flights need separate hypotheses.

The 7469–7471 fit used 28 working cameras. It excluded the check camera, the existing drawing and the address's reviewed corrections. The [comparison](avenue_yard_review.py) adds the existing façade and upper balcony as visual context after the fit. It replaces the ground doors, approaches and low decks for the private render. The first estimates of three left and one right rise disagreed. Matching door details in four views and a horizontal edge in three support a common level. The drawing uses two 17 cm rises per side and assumes a 1.42 m landing. Those dimensions, the divider position and the default handrails are estimates. The previous drawing has two rises on the left and three on the right. The reserved image shows both doors but obscures the ground.

The proposed walk centres differ from the earlier drawing by about 10 and 12 cm. The automatic fence overlapped 94% of the earlier drawing by intersection over union. That reference incorrectly fenced the middle bed. This score measures agreement with a drawing and says little about accuracy on the ground. Planting overlap stayed at 92%. No gate cleared the evidence threshold here. Treat this as a development example because the target was already familiar.

Across 53 stops the fit produced 17 independent routes at 13 stops, with four potential gates. Seven routes fell within 50 cm of a prior approach in the one-to-one comparison. The other ten need review. The check camera measures local frame edges only. An upright edge can belong to a window, stair or vehicle. Keep the reviewed entrances in the public model.

The release separately tests the ground between each existing exterior stair foot and the mapped sidewalk. It added 14 walks with camera references. Of 55 explicit walks, 48 have space to reach the sidewalk clear of front fence runs and shrub bases. At 7426, 7434, 7444, 7458, 7462, 7476 and 7490 the stair foot extends past the sidewalk edge. Check the wall setback, sidewalk boundaries and stair geometry together before changing the steps. This count excludes garage aprons and generic threshold paving.

## Final yard review

Python fits the parts and writes the district drawings. Three.js builds the public scene from those drawings. This path skips Blender. The scripts project the municipal views and test geometry. The visual decisions happen during a review session. No script starts a model or certifies that a person or model examined the photos.

At 7469–7471, 29 eligible garden views include the reserved camera. The middle railing sits on the raised landing. The garden between the two walks stays open at the sidewalk. At 7473–7475, 32 views include the reserved camera. Dark panels flank the walk. A paved route from the left flight keeps that entrance clear without reserving a diagonal across the lawn. The right panel turns toward the buildings. The panel ends and heights are estimates. We left the possible gate out. The same clearance rule allowed planting beside the stairs at 7419.

[Panel limits](avenue_observations.json) use fractions of the lot width from left to right in the street view. Side runs need explicit edges. Check the landing, front panels, side runs, gates, planting and each way in independently. Use different viewpoints to distinguish a railing behind a shrub from a fence beside the sidewalk. A parked car can hide an opening. Record uncertainty when no camera resolves an edge.

The [release check](avenue_signoff.py) compares the candidate with the current avenue in the local public folder. It checks every frontage against the signed photos, camera renders and both viewer layers. A change next door can affect an unchanged drawing. The [decisions](avenue_signoff.json) cover all 53 stops. The street review used 1,234 working views plus 53 reserved views, from 81 distinct municipal cameras. These include earlier study material. The reserved views give a separate angle for visual inspection but cannot measure accuracy on unseen data.

The [observations](avenue_audit.json) link each plan to the camera inventory and the views that support the decision. The renderer uses the recorded observations on rebuild. It does not infer those decisions for another street. Three rounds of browser captures yielded changes at 50 addresses. The drawings at 7397, 7469 and 7486 stayed the same. At 7453 the lower flight needs to stay inside the frontage so that a short panel can separate the two approaches. At 7359 the report combines the fence and gate on both wall sections.

Treat agreement with earlier drawings as a diagnostic. At 7469, a fence proposal scored 93.9% overlap with a plan that incorrectly enclosed the central garden. A release check should require open walks and evidence for the actual panels. Keep the historical score in the report. Check the stair endpoints, width and direction against the landings. The number of samples in a flight can vary.

## Door and garage review

The [grade fit](avenue_grade.py) uses the sidewalk as the reference for pedestrian access. A balcony door can have interior access. No outside stair is required. An unidentified door stays unresolved. For a confirmed street entrance without a deck, record the centre of the opening in drawing coordinates in `plan.streetDoors`. The builder estimates any missing threshold supports for those openings only. An entrance hidden by a hedge can still have uncertain steps.

At 7477, 7481, 7485 and 7489 the photographs show a nearly level walk beside a descending vehicle entrance. The reviewed `garageGrade` value `below` selects a single garage and a railed walk. The difference between the two drawn thresholds sets the drop. The 2 cm walk allowance and the 1.00–1.08 m drops are estimates. The viewer cuts both the yard and terrain to the mapped sidewalk and shows the retaining edges. The gap between the paired garages looks wider than in the photos. The other four garage frontages need independent assessment. A garage alone cannot establish a slope.

The [evaluation](avenue_evaluation.py) separates contradictions from open questions in `grade/evaluation.json`. Review an uncertain door or unclassified garage in the gallery. A marked descending garage with a raised walk or a garage floor at street level blocks release. A historical vote, object count or percentage agreement with an older drawing cannot establish architectural accuracy.

The private [camera renders](../street/avenue-angles.cjs) use the wall crop, camera position and estimated camera height of the municipal projections. The middle panel isolates architecture without yard surfaces, vegetation or cars. Use the third panel to verify the terrain and the actual public composition. Camera locations, heights and alignment can be wrong. The comparison does not measure survey accuracy or automatically decide which details look correct.

## Limits

- 29 of the 53 drawings have at least one caution in the private report. These include 11 with inferred threshold supports, nine wall width discrepancies over 15% and three compressed stairwell recesses. The flags overlap.
- Five upper flights still extend across the mapped sidewalk edge at 7364, 7444, 7472, 7476 and 7490. The recorded overlap ranges from 1.12 to 2.10 m. Check the front wall plane and balcony projection before changing the rise or shortening treads. Seven lower approaches cross the mapped edge. These issues can affect the same building.
- The front roof sections follow façade height estimates. Their assumed depth is up to ten metres, clipped to the municipal outline. The rest of the roof retains its municipal height. Paving in front of garages and thresholds is inferred.
- The district inventory lists 364 De Chateaubriand frontages across Villeray. Outside this study, 291 have potential municipal camera positions and 20 lack a candidate under the current [selection rules](coverage_district.md). Metadata alone cannot establish visibility.

## Rebuild and review on the mini

Keep the frozen pre-review drawings in `audit/input.json` and `audit/before.bin` for regression tests. Keep the existing district inputs, the first 46 public drawings and the cached study data. With the [block environment](transfer.md) active, run these commands at the repository root.

```sh
"$q" -m neighbourhood.avenue_views
"$q" -m neighbourhood.avenue_export
"$q" -m neighbourhood.avenue_landmarks
export PYTHONPATH="$PWD/runs/chateau/gardens/lib:$PYTHONPATH"
"$q" -m neighbourhood.avenue_gardens
"$q" -m neighbourhood.avenue_yards --address 7469
"$q" -m neighbourhood.avenue_yards
(cd street && npm run build)
folder=runs/chateau/grade
mkdir -p "$folder/preview"
rsync -a street/out/ "$folder/preview/"
"$q" -m neighbourhood.avenue_release --preview
```

Serve only the preview folder on a free loopback port. Preserve any existing `grade/final` under a distinct name before capturing. The browser requires an empty capture folder. With the preview on port 3184, run the following command.

```sh
(cd street && node avenue-walk.cjs http://127.0.0.1:3184 ../runs/chateau/grade/final)
"$q" -m neighbourhood.avenue_evaluation
(cd street && node avenue-angles.cjs ../runs/chateau/grade)
"$q" -m neighbourhood.avenue_signoff
```

Keep `audit/final` for the previous viewer comparison. Run the comparison command after capturing the preview to inspect the candidate. For each address in `grade/pending.json`, compare the working angles and the reserved camera with the corresponding geometry and both viewer layers. Record unresolved details. For a failed review, revise the plan and repeat the captures. For a satisfactory review, add a note, change the decision to `accept` and merge that entry into `avenue_signoff.json`. The pending file is generated and contains no approvals. A new camera image, changed evidence, missing render or unresolved decision blocks release. The release command writes the approved files to the local public folder. Copy the two outputs into the reviewed static build before staging the public viewer. Keep photos and review files private.

```sh
"$q" -m neighbourhood.avenue_release
"$q" -m neighbourhood.avenue_yard_review
"$q" -m neighbourhood.avenue_comparison
"$q" -m unittest neighbourhood.avenue_grade_test neighbourhood.avenue_evaluation_test neighbourhood.avenue_audit_test neighbourhood.avenue_masonry_test neighbourhood.avenue_signoff_test neighbourhood.avenue_export_test neighbourhood.avenue_access_test neighbourhood.avenue_release_test neighbourhood.avenue_review_test neighbourhood.avenue_views_test neighbourhood.avenue_landmarks_test neighbourhood.avenue_comparison_test neighbourhood.avenue_gardens_test neighbourhood.avenue_yards_test
```

Preserve the private baseline in `runs/chateau/yards/before.bin` and the comparison screenshots in `yards/{separate,pilot}.png` and `gardens/published.png`. The pilot preview writes only to an isolated copy of the static export in `runs/chateau/yards/pilot`. Run `"$q" -c 'from neighbourhood.avenue_yard_review import preview; preview("7469")'` and capture stop 68 at 1080 × 740. The yard cache uses address and camera IDs. If geometry or source imagery changes, start with fresh projection files.

The detector uses scikit-learn 1.7.2 in the private gardens/lib directory. Keep gardens/before.bin and gardens/automatic.png frozen for the pilot. The private gardens/detections.json contains raw proposals. The release writes gardens/placed.json after applying the checks.

The release reads the wall audit in `runs/district/walls/tile.csv` and replaces just this avenue in the district drawings. Run it after any regeneration of the Saint-Denis and Henri-Julien set. The private files under `runs/chateau/` include `provenance.json`, `overlaps.json`, the original drawings in `original.bin`, the first anonymous pairs in `compare/`, the reviewer decisions in `review/` and the first release in `final/compare/` and the comparison renders in `landmarks/{baseline,complete}/compare/`. Preserve those inputs. The anonymous images have separate answer keys in each run. Keep the keys away from the reviewer until decisions are recorded.

From `street/`, build and serve the static export as described in the [viewer guide](../street/README.md). With its browser environment, run `node avenue-walk.cjs http://127.0.0.1:3182 ../runs/chateau/check-01` using the actual local port and an empty output directory for each run. The test captures both models with and without greenery and checks that the camera marker stays fixed. At the root, `"$q" -m neighbourhood.avenue_comparison` rebuilds the private Downloads gallery from `grade/final`, `grade/angles`, `audit/final`, `audit/check`, `yards/complete`, `yards/comparison.json`, `yards/connections.json`, `gardens/complete`, the garden evidence, `landmarks/baseline`, `landmarks/complete`, `landmarks/results.json` and `angles`. Set the gallery path in `avenue_comparison.py` to the chosen run when updating it. It reads absolute file links on the mini. Keep it out of public staging.

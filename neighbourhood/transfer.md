# Villeray façade trials, December 20–21

The [five-street comparison](kit_crosscheck.py) lives in `~/Downloads/Montreal3D-Villeray-Trial.html` on the mini. It contains municipal photos. Keep it private. The production viewer has its own geometry.

Select **Openings only** or **With parts** to change the automatic drawing. **AI review** shows my separate interpretation of the same two working photos, including hand-marked corners and estimated stair paths. **Check** shows a third camera that stayed closed until the models were frozen. The controls work on a phone-sized viewport. The file runs locally.

## What the results mean

The ten façades span Henri-Julien, Berri, Saint-Denis, Villeray and Saint-Hubert. The annotations cover nine façades. A truck hides most of 7331–7333 Berri in both working views. The check photo gives a clear view, so a capture planner should try alternative municipal cameras before requesting phone footage.

| Detection result | Doors | Windows | Garages | Total | Extra |
|---|---:|---:|---:|---:|---:|
| Reference openings | 40 | 59 | 1 | 100 | |
| Generic drawing | 3 | 36 | 0 | 39 | 23 |
| With parts | 16 | 42 | 0 | 58 | 11 |

[The scoring code](kit_trial.py) pairs openings of the same type one to one, with at least 40% intersection over union. A double door in one frame counts once. These are development examples. The paired and triple door pattern came from 7400 Henri-Julien. Excluding it, matches increased from 36 to 46 of 88. The two glazing patterns and narrow decks at Saint-Hubert also informed development.

The independent views test the camera projection. All ten aligned, but an edge score can reward a sparse model. At 7460–7468 Henri-Julien, 78% of automatic jamb samples coincide with a vertical contrast edge. That drawing still misses all six doors. Keep the opening inventory separate from edge alignment.

For 11 balconies on seven façades, the AI reviewer marked front corners in two views. Holding their inferred span, position and height fixed, [the check](kit_slab_observations.json) compares a 1.35 m depth prior with triangulated depth at 19 visible corners in the third views. Mean reprojection error fell from 18.2 to 4.6 px. Median error fell from 9.7 to 3.5 px. Six of seven building means fell. Saint-Hubert was nearly tied. These distances are in rectified 1,360 px tall crops. They do not establish survey accuracy.

The separate [automatic depth search](kit_depth.py) on De Chateaubriand accepted three slabs on two buildings. Compared with the reviewed drawing, mean corner error went from 31.1 to 31.5 px on 20 marks and from 23.5 to 24.0 px on 19 earlier marks. Keep those depths experimental. A different approach, [matching repeated slab ends](kit_stack.py), estimated 1.38 m at Saint-Hubert against paired manual estimates of 1.32 and 1.34 m. Test on new addresses.

## Reproduction

Run from the repository root on the mini. The block environment uses the existing local libraries.

```sh
export PYTHONPATH="$PWD:$PWD/runs/lidar/lib:$PWD/runs/pano-full/tools/lib/python3.12/site-packages:$PWD/runs/entries/pysun:$PWD/runs/city-only/lib:$PWD/runs/layers/packages"
q=runs/align-dec19/env/bin/python
"$q" -m neighbourhood.kit_probe
"$q" -m neighbourhood.kit_drawing_batch --compare
"$q" -m neighbourhood.kit_trial
"$q" -m neighbourhood.kit_crosscheck --check
```

The generic predictions are in commit `94b1e32`. Commit `2ca1b1d` freezes the component predictions and reference geometry before the independent camera check. The trial command writes scratch proposals. The check command verifies both frozen sets before rendering. Source photos and generated HTML stay outside Git.

## Overnight queue

1. Check `runs/assemblies/architect/overnight/screen.log` and `screen.json` first. The expanded scan uses only locally cached working cameras. A selected camera pair is a proposal. Lock the predictions before loading any checks. Review unfamiliar addresses, including failures. Keep discovery and test photos separate across each cohort.
2. Investigate failed camera registration and occlusion on Berri. Compare alternative municipal views while reserving another for evaluation. Record sites that still need filming.
3. Diagnose shadowed landing failures at 7460 Henri-Julien and 7330 Saint-Denis. Test competing two-, three- and four-door arrangements. Validate the selection on other addresses. Never change the frozen comparisons.
4. Test automatic side returns and stair connections on fresh streets. Leave uncertain geometry out. Compare the result to the photographed stair ends, access gaps and slab corners.
5. Make the strongest results easy to compare locally on desktop and mobile. Update this record with counts, paths, commits and remaining uncertainties. Keep raw files on the mini and avoid a production release.

## Expanded scan and entry routes

At 22:26 EST, [the scan](kit_screen.py) had checked the remaining 132 frontages in the four-street inventory outside the De Chateaubriand study and the ten examples. Commit `a18c0e9` freezes the 45 registered pairs and automatic results. The scan generated 42 drafts. Sixty-one lacked a usable pair under the current angle and registration requirements, 25 fell outside the trial width range of 4–18 m, one lacked camera options and three had too little opening evidence. The 45 pairs came from Henri-Julien (6) and Saint-Denis (39). For Berri, 35 had insufficient matches, five lacked acceptable angles, three fell outside the width range and one lacked camera options.

I inspected the five positive paired/triple matches using the two working photographs and the check photo. The upper and middle door patterns look plausible in all five. This does not measure recall. Only three of their check cameras registered. The others are labelled approximate. The automatic models use 1.35 m balcony depth. A separate [entrance study](kit_access.py) uses two sets of corner marks, estimated step counts, colours and route labels I supplied after seeing the photos. It fits three left approaches, one across the front and one from the right. These are estimates, including the shared depth on all floors.

Run `"$q" -m neighbourhood.kit_access` for `~/Downloads/Montreal3D-Entrances.html`. Its working crops are local to `runs/assemblies/architect/district/front-*-?.jpg`. The 37 other draft façades have no dedicated review yet. Keep further evaluations separate from the automatic predictions in Git. Some check IDs may cover several addresses. Exclude cameras already viewed for the five positive matches when testing on fresh images.

The latest scan files live under `runs/assemblies/architect/overnight/`. Repeating `"$q" -m neighbourhood.kit_screen` replaces the scratch copy. No screen process needs to stay running. The CLI never opens check photographs. Do not treat the drafts as viewer-ready.

## Berri survey alignment, 22:44 EST

The [sparse survey trial](kit_rescue.py) kept 20 local panoramas from a single bike run after excluding cameras from the ten examples and 45 registered expansion pairs. I chose the interleaved split by camera position and coverage. The split applies within this trial. Earlier street work may have used the same images. Of 44 addresses, three fell outside the width range and eleven lacked two working views plus a check. The standard matcher registered none of the other 30 on this split.

Commit `428a3ad` freezes four pairs from a wider search across the entire wall, with one vote per 55 cm tile. Three produced drafts. The fourth lacked enough visible openings. I inspected all four renders against the reserved views. None had two independent matches to its check photo, so no pixel scores are justified.

On opposite sides of the street the shifts had opposite signs. The same roughly 2.2 m cross-street offset could explain all four. The source could be camera positions, wall positions or both. Commit `a83c111` tests this by translating the projection plane locally, keeping the map intact. Each estimate excludes both target cameras and gives duplicate camera pairs one vote. On the same four pairs, absolute horizontal shifts fell from 297, 259, 252 and 254 cm to 10, 22, 19 and 42 cm. These are discrepancies between working views in the rectified image, not surveyed location errors. One additional pair registered. Of the 30 eligible sites, 24 failed the displacement filter, one lacked independent controls and one yielded no drawing. Four drafts remain experimental.

I inspected all five reprojections. The same three reserved panoramas covered the five buildings. They were already visible during the first comparison. None could be registered from both cameras. At 7382–7384 the draft finds only one of two ground doors and misses both decks. At 7407–7411 and 7413–7417 it loses balconies and appears to cross a property line. The shared working pair spans both addresses. The 7480–7482 view is dark behind foliage and the detector abstains. At 7486–7490 the upper window is plausible but the balcony, stair and lower floor are absent. No model was promoted.

Run `"$q" -m neighbourhood.kit_rescue` and repeat with `--cross-track` for working data only. Scratch checks in `runs/assemblies/architect/overnight/{berri_check,cross_check}.py` verify frozen models and create local diagnostic galleries with shell comparisons. The check crops are approximate. Leave these out of the main comparisons. Next priorities are the 37 unreviewed drafts from the expanded scan and paired doors at 7382–7384 as a known hard case. For Berri, resolve the parcel boundary along the street before fitting depth. Additional filming would be most useful where the trees hide ground entries, especially 7480–7490.

## Two street doors and balcony fronts, 23:16 EST

I inspected the two working photos for all 45 registered addresses, including the three abstentions. The contact sheets are in `runs/assemblies/architect/overnight/rhythm{0,8,16,24,32,40}.jpg`. The [two-door trial](kit_portal.py) searches for two balcony doors, three on the landing and two separate ground entrances. It allows the side windows to move independently of the door spacing. Commit `c0c3676` freezes five proposals and 40 abstentions before the check views. I inspected all five rendered comparisons against their third photos.

* At 7300–7304 Saint-Denis, the generic drawing matched 6 of 13 openings and added six. The two-door layout matched all 13 with no extras. The rule requires the same type and 40% intersection over union. I marked the [check photo](kit_portal_check.json) by eye after freezing the geometry. This was the only fresh check that registered. Its jamb edge score actually fell from 34.3% to 33.6%, a reminder that edge support alone misses door and window substitutions.
* The other fresh check at 7366–7372 did not register. A tree hides part of the entrance and the ground glazing could be a storefront. Withhold this one. The three other cameras had already appeared in the stair study. The two street doors look plausible at 7403–7409 and 7411–7417. At 7471–7475 the model clearly adds a second street door and extra doors at the landing. It mistook the white rail and sidelights for frames. Keep the classifier experimental.
* In the 45-address cohort, the remaining check IDs outside the two studies cover indices 008, 010, 017, 019, 021, 142, 144, 147, 159, 175, 177, 178, 185, 186, 187 and 189. These are 16 addresses, some sharing a panorama. Keep each check ID separate from working data. Freeze the next predictions before opening any more. The earlier scan remains intact.

The [balcony front detector](kit_fascia.py) searches horizontal paint bands in two photos, intersects rays from the ends, then requires matching footprints and depth on two floors. The ten candidate stacks came from the two doorway experiments. Five produced measurements. The other five were withheld at 7366, 7379, 7403, 7418 and 7471 Saint-Denis. For the five accepted lower balconies the mean absolute depth difference from my corner marks fell from 34.6 cm with a 1.35 m prior to 6.0 cm. Both methods use the same photographs. Three of the five examples had already informed development. All their check views had been seen by then. This is agreement with annotation, not independent survey accuracy. Landing height differed by 1–6 cm except at 7406–7410 where the fit was 32 cm too low. Inspect the underside edge there.

Run `"$q" -m neighbourhood.kit_fascia_review` for `~/Downloads/Montreal3D-BalconyDepth.html`. I inspected all five renders and checked desktop and 390 px layouts. The revised models combine automatic openings and balcony estimates with estimated stair routes, step counts and colours. Ground depth follows the landing and the separate-door variant assumes equal storey spacing. The triangular parapet at 7300 and roof ornament at 7406 are still missing. No production changes.

Priorities for the next checks are a fresh depth test on 175, 177, 178, 185, 186 and 187, discriminating railings from door jambs at 183, and fitting roof silhouettes like 137. Compare held-out corners even when the projection is worse. The private scratch files `portal_check.py`, `landing.py` and `testband.py` reproduce the exploratory checks. The first two have seen reserved cameras or manual labels and must stay outside training.

## Fresh Saint-Denis depth check, 23:43 EST

Commit `b66e5ac` froze six addresses and five renderable layouts before I viewed the two reserved panoramas, 1051924012928859 and 532212779555969. The [post detector](kit_posts.py) triangulates pairs of vertical edges that continue below the upper gallery and the lower landing. It looks for a horizontal edge that stops near each post on two levels, rejects competing depths and estimates one shared depth. I specified the opening pattern, spacing, materials, stairs and step counts from the two working photos. The component size and projection are automatic in four cases. None of the six was used to fit the detector with a check photo.

I reviewed the six comparisons and marked visible [check corners](kit_gallery_checks.json) before computing the scores. Five addresses registered. At three, the detector produced a measurable result. Across 12 visible corners the mean distance from the marked points dropped from 59.0 to 21.6 pixels in the full rectified crop. The comparison uses the same horizontal positions and heights, changing only depth from 1.35 m. This is an image-space check across two panoramas shared by three buildings. The sample is small and these are selected three-storey façades with visible balconies.

| Saint-Denis | Post fit | Mean projection error | What remains |
| --- | --- | --- | --- |
| 7447–7451 | Ambiguous | No automatic score | Paired manual corner marks supported a 2.04 m landing. The two visible left corners averaged 5.1 px with the marked model. |
| 7453–7457 | 2.20 m | 69.9 to 17.2 px | The stairs and lower door differ. Paired marks gave 3.3 px. |
| 7454–7458 | 1.73 m | Unscored | The check did not register. A tree hides the middle doors. |
| 7477–7481 | 2.01 m | 50.4 to 12.1 px | A three-pane ground window is missing. Paired marks gave 4.2 px. |
| 7478–7484 | Width rejected | No automatic score | The mapped frontage is only 4.11 m. Paired marks gave 1.69 m depth and 4.2 px error. I withheld the building pending a parcel check. |
| 7483–7487 | 2.00 m | 56.7 to 35.3 px | The left corners miss by 67.6 and 63.6 px. Their predicted location in the first working crop was only 8 px from the edge. The right corners miss by 5.0 and 5.1 px. |

Run `"$q" -m neighbourhood.kit_gallery_check` to reconstruct the five comparisons in `~/Downloads/Montreal3D-Saint-Denis.html`. I checked desktop, 390 px, Fixed depth, Fitted and Overlay photo. The private page starts at 7453. Stair shapes, threshold heights, coatings and obscured doors remain estimates. The alternative models are local only.

The two panoramas are now open, including 189. For subsequent unseen checks reserve only 008, 010, 017, 019, 021, 142, 144, 147 and 159 from the 45. Next investigate 186 using neighbouring frontage geometry, add an edge-visibility flag for 187, and test curved parapet and pediment fitting on the remaining streets. Where another check is impossible, report the exercise as development. Keep all frozen predictions intact.

## Joined façades, 00:14 EST

At 7478–7484 Saint-Denis the address selector had kept the longer of two wall segments. The municipal roof outline traces both returns around a central projection. The [span test](kit_frontage.py) keeps two collinear wings with the same address on the same roof only when the outline connects them with a forward rectangle. It found 55 candidates among 9,428 distinct local addresses. This is a conservative subset. I found three with enough cached imagery to try. The two on Saint-Denis share roof 391 and one working camera. At 7424–7430 De Gaspé the working cameras failed registration in deep shade and trees. I left 917510886962918 closed.

Commit `7544d70` froze the two drawings, working cameras and 3D assemblies. Both the generic and fitted detector get the complete width. The fitted version requires repeated wide windows on both sides, two levels of balcony posts and stronger vertical frame evidence for the 2/3/2 door arrangement than the alternative on each floor. It assumes regular spacing between levels and transfers the flanking window dimensions to all three storeys. I selected these two examples after seeing the working photos. Stair direction, four rises, roof detail and colours are estimates.

| Saint-Denis | Longest segment to full wall | Generic to fitted, openings | Extra openings | Fixed to fitted corner error |
| --- | --- | --- | --- | --- |
| 7478–7484 | 4.11 to 11.13 m | 7 to 13 of 13 | 4 to 0 | 14.4 to 7.2 px across four corners at 1.67 m |
| 7486–7492 | 3.90 to 11.12 m | 10 to 13 of 13 | 2 to 0 | 41.2 to 13.2 px across three corners at 1.74 m |

Camera 532212779555969 had already been seen for the first address. Only 1057766982556212 was fresh. In that check a tree covers parts of ten openings and the bottom right balcony corner. I left that corner out and flagged the [uncertain rectangles](kit_frontage_checks.json). On the three clearer openings the generic version matched two and the fitted version matched all three. The upper right balcony corner regressed from 16.8 to 17.4 px. These two near twins test a specific layout. The full counts include inferred boundaries and cannot establish accuracy elsewhere.

Run `"$q" -m neighbourhood.kit_frontage_check` for `~/Downloads/Montreal3D-Frontages.html`. I checked both buildings, desktop and 390 px, including the fitted layout. After scoring, the thin black supports on 7486 looked wrong. The [colour test](kit_uprights.py) looks for a continuous ochre stripe in at least three of four projected post locations in the working views. Of six paired examples only 7486 qualified. Its estimated 21 cm square supports and caps appear in With stairs. The scored geometry stays frozen. The side stair still ends too far forward, and the outer trim and low basement openings need work.

The nine untouched addresses from the previous section are still available. Next flag cropped corners at 187 and compare a wider crop or a second working pair there, keeping the original score. Test the automatic stack on dissimilar façades before extending its use. The local scratch scripts `spans.py` and `pick.py` inventory the usable camera IDs. No changes to the public viewer or the city target files.

## Cropped balconies and door glazing, 00:44 EST

The first view at 7483–7487 Saint-Denis cuts through the left end of the gallery. The post detector picked an interior vertical line. Running it over a wider image alone failed because posts on the neighbouring building took many of the 36 strongest peaks. [The crop check](kit_crop.py) keeps the original depth and heights. Where less than 90 pixels remain beyond a corner, it samples an extra 256 pixels on each side from the original two panoramas. It traces the balcony front and underside at both levels, extending the span only when the same transition appears in all four traces.

Commit `3f1ae5d` froze the 55-address run. Forty-three produced no paired post fit. Of 12 fits, eight had room on both sides and four triggered review. The independent camera IDs differ from the working photos, but I had seen those panoramas in earlier experiments. This is development evidence.

| Saint-Denis | Action | Separate camera |
| --- | --- | --- |
| 7483–7487 | Left end extended by 60 cm to a 4.19 m span. Depth stayed at 2.00 m. | Four marked corners improved from 35.3 to 4.2 px mean error. Both left corners now fall within 6 px. |
| 7477–7481 | Keep the 4.04 m width. | Four corners unchanged at 12.1 px. |
| 7433–7439 | Withhold. A tree covers the post. | Registration failed. The image shows a wide central deck and a staircase on the left. |
| 7471–7475 | Withhold. A tree crosses the deck edge. | Registration failed. The image shows one central landing entrance, two upper doors and the stair on the right. |

The [door fitter](kit_sidelights.py) compares the widths and positions of a middle pane and two narrow side panes. It requires all three in one working crop and corroboration of at least two in the second. The component renders a single leaf, a transom, one handle and two sidelights in one opening. Of ten existing wide entrance drawings it selected 7450–7458 Henri-Julien and the two retained Saint-Denis addresses above. I inspected all ten working pairs. It missed the wood entrance at 7447–7451 behind branches. The other six include genuine paired doors, asymmetric glazing and entrances hidden by leaves and stairs. Without the wide-opening requirement, an exploratory search also picked a narrow two-pane door at 7425 Henri-Julien. I left that check camera closed.

Run `"$q" -m neighbourhood.kit_crop_review` for the private `~/Downloads/Montreal3D-BalconyEdges.html`. I checked the three comparisons, the alternate model selector and 390 px layout. Fitted details isolates the automatic adjustments to earlier drawings. Reviewed includes manual window, stair-width and colour estimates on Saint-Denis. The canopy can now use a separate colour from the balcony fronts. Bay depth and the stair foot still need attention. The 7450 assembly keeps the earlier 1.68 m landing from marked corners because the post estimate of 0.99 m disagreed. The public viewer is unchanged.

Among the 12 post fits from the 55 addresses, a separate screen selected none for the 2/3/2 wide-window family from the two roof wings. No additional check images were opened for the nine unused addresses. Next try the parapet detector or a method to register oblique views using only unobstructed wall features, with 171 and 183 as development examples. Their unregistered check images are in `runs/assemblies/architect/overnight/front-{171,183}-cropcheck.jpg`. Keep registration independent of the balcony corners under evaluation.

## Registration and extra working cameras, 01:15 EST

Both failed check photos had a strong match to one working view and no accepted match to the other. [The fallback](kit_register.py) compares wall patches within three horizontal strips. It excludes the two bands containing the balcony corners before filtering. Each working camera needs at least six matching patches, spread over two strips and 260 pixels horizontally. The two shifts must agree within 14 px. This only measures translation, so perspective and a façade with several planes can still introduce errors.

I tested 27 previously inspected check views. The original method registered 19. Both methods agreed on 14 within a mean 1.8 px and maximum 5.1 px. The strip method missed five of those 19, so retain the original successful registrations. Used as a fallback it provided seven more candidates, leaving 7379–7383 Saint-Denis unresolved. The seven include 7366, 7403, 7411, 7433, 7454, 7459 and 7471 Saint-Denis. I checked the excluded bands side by side in `runs/assemblies/architect/overnight/regvis.jpg`. The wall features generally line up. A tree blocks most of 7366 and the 7411 view is blurry. Keep both flagged. These numbers measure coverage and agreement with the original method. They do not establish independent survey accuracy.

Commit `b6697c0` froze the [extra-camera fits](kit_consensus.py). Only cached training cameras were eligible. The separate check angles had been seen before, and I marked their corners by eye. The fallback registered them without using those corners. Each automatic candidate requires agreement across a majority of usable pairs including two that share no camera. The first column below uses the original tentative geometry that the crop test withheld. All errors are mean distances to four check corners in the full rectified image.

| Saint-Denis | Two views | Multiple pairs | My marks on working photos |
| --- | --- | --- | --- |
| 7471–7475 | 44.5 px | 20.4 px from four pairs across five working cameras | 7.7 px from three views |
| 7433–7439 | 20.2 px | 29.5 px from eight pairs across six working cameras | 9.6 px from four views |

At 7471 the depth increased from 1.28 to 1.92 m, close to the 2.03 m landing from marked corners. At 7433 the left ends disagreed. A majority voted for a narrow span and the error increased. The left endpoint spread across the middle half of the estimates exceeded 30 cm. Withhold this automatic drawing. The spread flag was developed here and needs a separate test.

Run `"$q" -m neighbourhood.kit_register_check` to build `~/Downloads/Montreal3D-CameraPairs.html`. I inspected both buildings at desktop and phone width, switched the automatic baseline and checked a supplementary angle. The models share my reviewed architecture. The marked corner model uses the same openings and stairs as the automatic measurements. The landing at 7471 now has one door with side panes. The stair foot on the right projects too far sideways and the light masonry courses are approximate.

No fresh check camera was consumed. Next test [the fallback](kit_register_check.py) on the remaining nine addresses only after freezing their drawings. Consider a roof silhouette experiment using the untouched examples. The trial script `runs/assemblies/architect/overnight/combo.py` shows pair agreement. The direct corner marks in `kit_consensus_corners.json` are references, not training data.

### Raised parapets across two streets

The [roof fitter](kit_parapet.py) looks 3.1 m above the standard crop. It compares silhouettes in two aligned working photos and tests steps, tiers, gables and curved profiles. It found 21 candidates in 57 trials (55 individual tests and two joined frontages). It attached 19 to automatic drafts. Two on Saint-Denis (front-149 and front-150) had no opening draft to build on. The other 36 gave no reliable shape. This includes flat roofs, a missed pediment at front-137 and a crown obscured by a tree at front-159. Finials, wires and white stone can confuse the detector. The fit estimates the main outline, excluding individual ornaments.

Commit `b0c001d` froze all profiles and three [reviewed drawings](kit_parapet_working.json) before I opened their separate cameras. I selected those three by visible roof shape in the working images. I chose the openings and stairs, traced balcony corners in two working views and estimated materials. The automatic drafts alone placed 6, 5 and 3 openings respectively. My interpretations have 12, 12 and 7. This comparison tests roof geometry. It cannot establish accuracy on the other 18 proposals.

| Building | Visible points | Original draft | Reviewed with flat cap | Fitted outline |
| --- | ---: | ---: | ---: | ---: |
| 7416–7424 Henri-Julien | 11 | 17.7 px | 8.8 px | 0.8 px |
| 7350–7358 Saint-Denis | 16 | 47.6 px | 43.3 px | 8.9 px |
| 7371–7375 Henri-Julien | 0 | Tree | Unscored | Unscored |

I marked the visible silhouette at half resolution on each check photo. The table gives mean absolute vertical differences in full rectified pixels, using the design line before adding the cap. I aligned the checks on lower wall strips. A difference below one pixel at 7416 is within marking error. The fitted arch at 7350 is too abrupt at the shoulders and the trim only suggests the recessed arcade. The left stair at 7371 extends too far toward the street.

An independent registration excluding balcony edges worked at 7416. Both visible right corners averaged 20.2 px error at a fixed 1.35 m and 6.0 px after triangulating my working marks (1.62 and 1.61 m). The automatic post finder proposed neither slab. The tree hid both left ends. I excluded 7350 from this corner comparison because the camera alignment failed with balcony edges excluded. The 2.24 and 2.25 m depths there are provisional.

Run `"$q" -m neighbourhood.kit_parapet_check` for the private `~/Downloads/Montreal3D-Parapets.html`. I inspected all three drawings, photo overlay, draft toggle and side view on desktop and the controls and model at phone width. Next try the crest centre as an independent symmetry cue for matching flanking window axes across floors. Test it on the two missing automatic elevations at 7360–7364 and 7361–7365 Saint-Denis. Use 008, 017 and 147 only for development now. The six unused checks in the screen are 010, 019, 021, 142, 144 and 159. Two share a camera (019 and 021).

### Repeated windows and balcony posts

Commit `f5318bd` froze the [window grid](kit_axes.py) on the same 57 trials. It takes the crest centre from the two working cameras, searches for three rows of aligned lintels and sills, and checks jambs on both sides. It uses the resulting axes and door thresholds to rank post pairs. It widens cropped views before accepting the balcony. Of 20 three-storey candidates with a crest, 18 produced a partial elevation and nine included two balconies. The other 37 trials lacked a three-storey crest. Keep this as a candidate. It dropped real doors on the joined Saint-Denis wings, where the existing entrance model is stronger.

I inspected four Saint-Denis cases that share one check panorama. The fit used two other cameras per building. This is a development comparison on a selected block. The panorama had already appeared in earlier studies. I marked the [visible openings](kit_axes_checks.json) on the check image by eye. Matching requires the same class and 40% intersection over union. Unmatched predictions include hidden openings. The corner test uses a separate camera alignment that excludes both balcony edge bands.

| Address | Initial matches | Grid matches | Unmatched grid predictions | Corner error at 1.35 m vs fitted |
| --- | ---: | ---: | ---: | --- |
| 7360–7364 | No draft | 10/11 | 1 | 21.1 to 4.1 px, four corners |
| 7361–7365 | No draft | 8/9 | 3 | No masked alignment, withheld |
| 7355–7359 | 2/9 | 9/9 | 2 | 96.6 to 22.0 px, three corners |
| 7366–7372 | 3/11 | 9/11 | 4 | 13.4 to 6.8 px, three corners |

The grid found 36 of 40 marked openings, up from 5. It missed four and left ten predictions unconfirmed. The first two addresses explain half of the reference count. The ten scored corners averaged 41.4 px at a fixed depth and 10.3 px with the estimated depths. The worst residual was 49.3 px at the right end of 7355. The depth comparison holds balcony width, position and height fixed. At 7361 I used standard camera registration to check openings only.

Run `"$q" -m neighbourhood.kit_axes_check` to generate `~/Downloads/Montreal3D-WindowGrid.html`. I inspected all four models, the overlay, a side angle and the 390 px layout. The opening grids still omit the clinic entrance at 7360 and the centre door on the middle landing at 7361. The lower shop windows at 7366 need independent sill heights. The ground-level porch and stairs are absent across the study, so the doors at 7361 and 7366 appear to float.

Next try projecting left and right stair paths from the nine fitted landings into both working cameras. Look for diagonal rail and repeated tread evidence starting at the landing and reject neighboring flights. Use `kit_axes_trial.replay()` and `kit_access.connect`. The six untouched check addresses listed above are still available for a different experiment. `runs/assemblies/architect/overnight/axes.py` and `show_edges.py` prepare working-only crops. No held-out labels belong in inference.

### Fitting exterior stairs from the landing

Commit `3df9d11` froze [stair predictions](kit_turn_fits.json) on the nine landings found by the window grid and seven other two-level drawings. Each has multiple doors meeting the landing. The [fitter](kit_turn.py) compares left, right and forward approaches on two wider working pictures. It scores tread lines, handrails and stringers, limits lateral drift to the building and rejects turns with folded treads. It also added seven tentative low platforms where an existing street door supplied a threshold. The grade, step count, tread width and ground approach are estimates.

It drew 14 of 16 exterior flights. I could read the departure direction in 13 of those check views and all 13 agreed. Foliage covered 7459 Saint-Denis. The detector withheld 7416 Henri-Julien and 7355 Saint-Denis because competing routes scored too close together. Both were right-hand stairs. These examples were selected for their landings. This says little about false stairs on other buildings. The white switchback at 7406 Saint-Denis is an important miss even though it starts on the correct side.

I checked 16 addresses in 11 separate panorama cameras, some previously seen during other experiments. The upper wall registered at 14 addresses. The [check marks](kit_turn_checks.json) only include foot positions when I could see the bottom step and the camera aligned. They are at 40% scale in a crop with its top left at (-250, 200) in drawing coordinates. The distances below use the full-size rectified image. The preset uses the same departure side and estimated grade as the fitted flight.

| Building | Preset foot error | Fitted foot error |
| --- | ---: | ---: |
| 7360 Saint-Denis | 90.8 px | 116.6 px |
| 7361 Saint-Denis | 88.5 px | 77.2 px |
| 7418 Saint-Denis | 255.0 px | 68.7 px |
| 7478 Saint-Denis | 94.5 px | 15.8 px |
| 7450 Henri-Julien | 44.7 px | 38.1 px |
| 7366 Saint-Denis | 57.3 px | 11.3 px |
| 7400 Henri-Julien | 31.5 px | 24.6 px |
| 7436 Saint-Denis | 89.5 px | 143.8 px |

Six of eight improved. Mean error fell from 94.0 to 62.0 px and median from 89.0 to 53.4 px. Treat these as projections, not measurements of physical error. The large miss at 7436 appears to follow the neighbouring stair. At 7360 a truck blocks the bottom half of one working view. Its shop entrance is still missing. At 7366 the shop doors float above the ground. The code withheld a platform because the threshold was too high.

Run `"$q" -m neighbourhood.kit_turn_check` for the private `~/Downloads/Montreal3D-StairRoutes.html`. I inspected all 16 comparisons, the initial drawing toggle and a phone-width overlay. Only working views appear at 7379 and 7406 because camera alignment failed. Development scripts in the overnight directory include `turns.py` for the nine working pairs, `ins_turn.py` for projected tread overlays and `turncheck.py` for checks only.

Next look for the last four to six horizontal tread edges and their endpoints around the projected feet. Test whether direct support in both working views can reject false matches to a neighbouring flight. Use `kit_turn_trial.replay()` and compare with the fixed marks through `kit_turn_check.evaluate()`. The porch and ground entrance still need an independent height fit. The five unused cameras for six addresses in the earlier screen remain unopened.

### Lower flight and neighbouring stairs, 03:05 EST

The two working cameras sometimes see two nearly identical staircases at a party wall. A fit can follow one neighbour in one view and the other neighbour in the next. A synthetic pair reproduced a 163 cm depth error. The fitter now looks for six lower tread edges in both views, checks for continued edges below the proposed bottom and tests a parallel flight 115 cm farther out. Strong evidence of both flights favours the inner one. The search assumes an 18 cm rise and 24 cm run over the last few steps. The renderer still estimates the total count.

Run `"$q" -m neighbourhood.kit_foot_trial` to generate candidate results under overnight. Commit 7b5a27b froze the 16 choices and model hashes before scoring. Eight changed. The other eight include two unresolved routes, two with weak evidence and four with competing locations. Run `"$q" -m neighbourhood.kit_foot_check` for `~/Downloads/Montreal3D-StairFeet.html`. I inspected the 16 pages and the phone overlay. The close-up on each measurable page compares a fixed white photo mark with an orange route estimate and a turquoise tread estimate.

The eight visible feet span six separate check cameras. These images and marks were already used in the route experiment, so this is a development comparison. Four of the eight measurable feet changed. The others kept the route estimate.

| Building | Route | Treads | Decision |
| --- | ---: | ---: | --- |
| 7436 Saint-Denis | 143.8 px | 66.4 px | Parallel flights, still too high |
| 7400 Henri-Julien | 24.6 px | 8.1 px | Shorter reach |
| 7478 Saint-Denis | 15.8 px | 25.8 px | Moved below the mark |
| 7450 Henri-Julien | 38.1 px | 38.3 px | Essentially unchanged |
| 7360 Saint-Denis | 116.6 px | 116.6 px | Weak evidence |
| 7366 Saint-Denis | 11.3 px | 11.3 px | Weak evidence |
| 7361 Saint-Denis | 77.2 px | 77.2 px | Competing locations |
| 7418 Saint-Denis | 68.7 px | 68.7 px | Competing locations |

Mean projected error fell from 62.0 to 51.6 px, median from 53.4 to 52.4 px. Most of the gain came from the single parallel pair. The second paired case at 7379 did not register in the check camera. Keep this experimental. The example at 7436 still places the bottom of the stair several treads too high and loses part of the ground porch. The projection score alone cannot certify the whole assembly. All 558 neighbourhood tests passed with private cameras enabled.

Next isolate grade from tread matching. Compare ground contact using the working photos of the sidewalk and camera height, check the measurement datum in block_terrain and block_grade, and avoid shrinking the porch merely because the last visible tread sits above an obstruction. Use kit_foot_trial.replay(), kit_turn_trial.cohort() and kit_turn_check.evaluate(). The six reserved addresses from the wider screen remain unopened. The private scratch file foot.py projects working overlays only. No live layers changed.

### Sidewalk elevation, 03:35 EST

I found a datum issue. The street camera height in block_projection.camera is assumed, 2.4 m for these views. The LAS contains surveyed absolute heights. Comparing those two numbers directly would misplace the bottom step. The experiment uses a visible reference in each photo. It intersects the mapped sidewalk with three rays from the façade, projects the outer curb at candidate heights and looks for the same light-to-dark line in both working images. It then uses class 2 ground returns from runs/lidar/drolet.las to measure the rise from the curb to the approach. This tile covers these streets too. When ground directly under the foot is too sparse, the inner sidewalk can stand in within 45 cm of the mapped boundary. The estimate allows one riser (17 cm) of uncertainty. The landing stays fixed and no tread moves sideways or toward the street.

Commit 07df945 froze the decisions and geometry from `"$q" -m neighbourhood.kit_curb_trial`. Five changes on 16 drawings. Eleven holds include two missing routes, two stairs crossing too far onto the sidewalk, two unclear curbs, one missing terrain measurement, one within tolerance, one folded flight and two platform conflicts. The latter prevent a height correction at 7450 Henri-Julien and 7361 Saint-Denis from removing an existing ground porch.

| Check on the same separate cameras | Treads | With curb |
| --- | ---: | ---: |
| 7436 Saint-Denis | 66.4 px | 19.5 px |
| 7366 Saint-Denis | 11.3 px | 17.6 px |
| 7400 Henri-Julien | 8.1 px | 12.1 px |
| Mean over eight visible feet, five unchanged | 51.6 px | 47.0 px |
| Median | 52.4 px | 32.1 px |

The other two changes, 7379 and 7486 Saint-Denis, have no measurable foot on the separate camera. This gain depends on 7436. There the model lowered the base of the tall stair by 49 cm. Six lidar returns just inside the sidewalk and 24 at the curb put the approach 9 cm higher than the curb. The model still estimates five rises to the porch. The fixed mark tests the tall staircase only. I inspected all 16 comparisons and the mobile overlay in `~/Downloads/Montreal3D-CurbHeight.html`, produced by `"$q" -m neighbourhood.kit_curb_check`. No live changes.

Next focus on low porches and ground door thresholds. In the overnight folder run `"$q" "$N/stoops.py"` to see stoops0.jpg and stoops1.jpg, both working cameras only. Peach rectangles are ground doors, peach line is the implied porch edge, blue line the model grade. The code assumes a centred approach. At 7450 Henri-Julien the actual steps are far to the right. At 7361 Saint-Denis the door is on the left of a much wider porch. At 7366 the shop doors stop high above a low concrete entrance. At 7379 the actual deck edge is clearly much lower than the predicted door threshold. Fit the platform lip and a short run of repeated steps in both views. Allow offset, depth and rise to vary independently. Preserve the two working cameras and evaluate frozen 3D positions with separate marks. Use kit_curb_trial.replay(), kit_turn_trial.cohort() and kit_turn_check.evaluate(). The six unused addresses from the screen remain unopened.

All 566 neighbourhood tests passed with REPLAY_CROPS=1 after the curb study.

### Front porch trial, 04:05 EST

Commit 1b293b5 froze 16 trials with `"$q" -m neighbourhood.kit_porch_trial`. The detector projects each tread onto two working views, compares the bright edges with the surrounding wall and favours depths near the balcony slab. It fits the lateral position, one of two widths (132 or 222 cm), depth, three to six rises, rise height and tread spacing. It moves the ground door threshold with the platform. It leaves short concrete shop entrances, steps coming in from the side and ramps unresolved.

Five fits. Two existing platforms changed and three appeared at 7379, 7459 and 7486 Saint-Denis. Eleven abstentions include two missing routes, two missing ground doors, two unresolved tall stairs and five weak sets of treads. I inspected all 16 views in `~/Downloads/Montreal3D-Porches.html` and checked the overlay at phone width. Run `"$q" -m neighbourhood.kit_porch_check` to rebuild it.

I marked the centre of the top step on six separate check photos after freezing. These cameras were also used in other studies. Only three were clear enough to measure width and count rises. Error here refers to the centre of the porch opening, not the bottom of the tall stair.

| Building | Before | Porch test | Rises in test / visible |
| --- | ---: | ---: | ---: |
| 7486 Saint-Denis | Missing | 27.9 px | 5 / 4 |
| 7450 Henri-Julien | 33.7 px | 80.2 px | 5 / 5 |
| 7436 Saint-Denis | 15.6 px | 21.1 px | 4 / 4 |
| 7361 Saint-Denis | 44.1 px | 44.1 px | Unclear |
| 7478 Saint-Denis | 3.6 px | 3.6 px | Unclear |
| 7400 Henri-Julien | 23.5 px | 23.5 px | Unclear |

At 7486 the predicted gap is 254 pixels against my 256 pixel estimate. The posts and timber cladding are still missing. At 7450 both working cameras look from the left. The stairs correctly moved to the right of the door but overshot the opening. At 7436 the count looks right and the position got slightly worse. Do not automatically replace existing porch positions with these proposals. Only one of three added platforms could be measured. The working views show plausible steps at 7379 but the check camera failed registration. At 7459 leaves obscure the check. In a sensitivity check, removing the depth preference when re-ranking the stored top candidates changed the leading depth by 56 to 104 cm on three of the five fits. Keep depth provisional.

In the overnight scratch directory, porchrun.py overlays the working candidates, porchdepth.py tests the influence of the balcony prior and porchmarks.py prepares the check crops. The last script includes already opened checks only. Next return to transferable initial drawings across streets. The six addresses 010, 019, 021, 142, 144 and 159 from kit_screen still have five unused check cameras. Look only at their working crops first. Preserve complete frozen drawings before evaluating anything on these check views. Use an aggregate with misses, duplicates and abstentions. Keep time in reserve for a consolidated private comparison before morning.

All 575 neighbourhood tests passed with REPLAY_CROPS=1. The porch trial is local only.

### Henri-Julien two-storey trial, 04:35 EST

Commit c05d7d7 froze the seven two-storey buildings in the 45 registered frontages. The duplex detector fits three vertical bays with shared window sizes, counts upper and lower doors independently and tests for one upper gallery. The crest and stair route use the same parts as Saint-Denis. It drew three and abstained on four (010, 142, 144 and 156). The detector expands a wall around its bays if the municipal frontage appears too narrow. Measure that width separately before using it on a street of adjoining buildings.

The reserved Pilot Era panorama pointed at the road. Commit 07c3377 estimates tilt from vertical lines and fits wall orientation, distance and offset against both working photos. This step sees no drawings or marks. It registered two houses in one summer 2025 check panorama. The pose is a per-wall approximation, unsuitable for surveying the street. The other Pilot Era view failed. The first qualifying alternate covers 7371 from a different camera position on the same 2023 drive as the working images.

I marked ten visible openings on those **two** check frames. The initial drawings matched 3/10 and missed 7, with 7 other predictions. The duplex drawings matched 10/10 and missed none, with 9 other predictions. The unpaired predictions can be hidden. These numbers tell us little about precision or balcony accuracy. Each match needs the same type and at least 40% intersection over union, one to one.

| Henri-Julien | Matched before | Duplex | Unmatched in duplex | Remaining problem |
| --- | ---: | ---: | ---: | --- |
| 7431–7433 | 2/5 | 5/5 | 1 | Temporary works and a truck in 2023. No stair or balcony in the drawing. The 2025 photo shows both. |
| 7425–7427 | 0/1 | 1/1 | 5 | Right staircase confirmed. The tree hides almost everything else. Sloping eave missing. |
| 7371–7375 | 1/4 | 4/4 | 3 | Upper doors split and crest rendered. The balcony looks too narrow. |

I inspected all three comparisons in ~/Downloads/Montreal3D-Duplexes.html and the mobile layout. Rebuild with `"$q" -m neighbourhood.kit_duplex_check`. Local only, no viewer changes.

### Balcony over a pair of square columns, 7371–7375 Henri-Julien

I revisited the short balcony after seeing the check photo above. This makes the result a development case. Commit b7df461 froze the correction before corner marking. It fits the painted fascia at both ends in both working views. A lateral flight allows an off-centre platform if the stair still fits, the platform stays within the wall and all upper doors open onto it. The flight reconnects to the same foot without raising the ground. One acceptance among two duplex balconies. The band at 7425 had weak contrast. At 7431 the underlying drawing had no balcony to refine.

At 7371 the width went from 3.78 to 5.24 m and depth from 0.84 to 1.49 m. I registered one of two alternate 2023 cameras. The tree obscures the left end. My mark on the visible right corner was 365.9 px from the duplex proposal and 2.2 px from the fitted corner in a rectified crop. A control at the fitted width and height with 1.35 m depth missed by 33.6 px. The small residual falls within marking uncertainty. A single corner cannot establish depth on its own. Most of the difference comes from moving the right end of the balcony. The wall behind the upper landing still needs better colour and brick detailing.

The paired column detector projects a square section into both working photos. It checks for a bright vertical strip on both sides and measures common width, lateral inset and setback. It selected 24 cm columns at 7371 and declined 7425. The square shape, trim colour, base and capital are assumptions. The dimensions have no independent survey check. Adding the columns leaves the balcony coordinates and stair route fixed. I inspected the side angle, the check and a phone layout in ~/Downloads/Montreal3D-ExtendedBalcony.html. Rebuild with `"$q" -m neighbourhood.kit_ledge_check`.

Next camera split. Frontages 010, 142, 144 and 159 have distinct primary checks still unused in the overnight series. Some appear in block_opening_marks.json from other experiments. I checked the camera IDs and addresses only. The 010 and 159 marks are for these very targets, 142 for a different building and 144 has no matching block marks. Keep the marks out of fitting. For 010 the other alternate 1683767242173653 was just used to check 008. For 142 the last alternate is the 144 primary. Freeze both commercial predictions before opening either. For 019 and 021 the 2025 check previously appeared for a different target at 7435. Work only from front-XXX-work.jpg until predictions are frozen. Try the commercial upper picture windows and storefronts at 142 and 144, then 010 and 159 as time allows. Leave at least the 06:05 run to consolidate the strongest private comparisons, including failures. Last scheduled check before 07:00 should be 06:35.

All 604 neighbourhood tests passed with REPLAY_CROPS=1. No production changes.

### Two commercial façades on Saint-Denis, 05:05 EST

The clearest private comparison is ~/Downloads/Montreal3D-SaintDenisShops.html. Rebuild with `"$q" -m neighbourhood.kit_shop_review`. This is local only. I looked at both models on desktop and the stair at 390 px. The two earlier comparisons are Montreal3D-Storefronts.html (first freeze) and Montreal3D-ShopDetails.html (intermediate fit, including a regression). Each has its own checked rendering and can be rebuilt with kit_storefront_check or kit_piers_check.

I used the same seven two-storey candidates as the duplex experiment. Three fell outside the 8–16 m shop range and two lacked matching upper window and shop grids. I froze the two acceptances in b0be667 before opening either check. The first shop fit searches for repeated tripartite windows above transomed glass, fits door and display widths and reuses the porch fitter. The primary check at 7331 failed the narrow registration bands. Four strips covering the façade gave 56 and 61 matching patches in the two working views. I used all four strips at both addresses, including the entrance region. These are separate images, not independent surveying. The two fitting pictures and a different check picture for each address all come from the local municipal collection. Camera IDs and manual marks are in kit_storefront_marks.json.

| Stage | 7319–7321 visible openings | 7331–7333 visible openings | Misses | Other predictions |
| --- | ---: | ---: | ---: | ---: |
| Street draft | 2/5 | 2/9 | 10 | 10 |
| First shop fit | 5/5 | 2/9 | 7 | 3 |
| Development fit | 5/5 | 9/9 | 0 | 0 |

I separated opening groups from individual masonry openings. Counting three adjacent windows as a single display gives 9/10 on the first freeze and hides the main error. Each match needs the same type and at least 40% intersection over union, one to one. The obscured doorway at 7331 and the side walls are outside the tally. I used the same checks to diagnose the errors and judge the revisions. The 14/14 result is for development. Only the first freeze gives a first-look comparison.

At 7331, commit 3e82a8d separates six windows using seven of eight bright pier observations across two working cameras. The seam and left jamb moved by 44 and 52 px between cameras, while the corner moved by 1 px. They put the narrow left wing 38 cm behind the main wall. The wing return and blank entrance are approximate. The masonry recesses around the large windows and flat side wall still need work. Choosing the brighter unclipped wall sample reduced mean absolute difference from the check photo's median brick and stone channels from 71.3 to 13.5 levels out of 255. At 7319 it fell from 6.3 to 0.7. These compare colour swatches, not rendered pixels or intrinsic reflectance.

At 7319, the right landing looked worse when I changed from four to five rises to match the four exposed treads below the deck. Commit 9fbdc54 let the ground under both entrances compete. The count matched but the landing corners missed by 22.7 px on average, up from 12.2. A tempting match used a rear post on the near side and a front post on the far side. Commit c6b21d3 follows the exposed side rail back to the wall to resolve that ambiguity. It fits a 1.14 m projection, 1.50 m clear stair width and 96 cm rail height. Two corner residuals are 3.6 and 4.6 px. The four handrail ends went from 41.2 to 14.1 px mean error. The fitting code uses the two working images only. This is a single development example. The left concrete step depth still varies, the glazed doors are schematic, and the sign and printed window film are absent.

Next at 05:35 EST, use the working views for 010 and 159 if useful. The former has five upper windows and separate basement rows. The latter is behind trees. Do not load block_opening_marks.json for drawing. It contains marks for those very targets on the check cameras. Keep 06:05 for consolidating a private morning comparison with headline evidence and limitations and 06:35 for final delivery and retirement.

All 638 neighbourhood tests passed with REPLAY_CROPS=1. Ruff passed on the shop and rail modules. About 40 GiB free.

## Multiple angles on Henri-Julien and Saint-Denis, Dec 21 at 06:02 EST

The last two primary checks in this series now have measurements. Run `"$q" -m neighbourhood.kit_multiview_check` for ~/Downloads/Montreal3D-MultipleAngles.html and `"$q" -m neighbourhood.kit_approach` for ~/Downloads/Montreal3D-StreetLevel.html. Both files are private. I inspected the 3D comparisons on desktop and at 390 px, including a side view of the passage and a second check on Saint-Denis.

The two patterns ran over seven two-storey candidates and the three remaining cases where the original automatic pass made no drawing. Four were outside the width limits, one had only three registrations, one lacked continuous window bands and two lacked evidence for a side door. Those last two already had drawings in the separate paired-door experiment. Both acceptances used supplementary local cameras aligned to the working pair. I committed their geometry in cd2d85f before opening either target's primary check in this experiment. The earlier project has annotations for these addresses. I made separate marks here. Registration uses four broad strips including the balcony edges, which limits how independently we can assess their position.

| Primary check | Working angles | Matches before | Matches after | Missed | Other proposals |
| --- | ---: | ---: | ---: | ---: | ---: |
| 7389 Henri-Julien | 5 | 8/12 | 12/12 | 0 | 3 |
| 7391–7395 Saint-Denis | 6 | No draft | 10/10 | 0 | 0 |

One-to-one door or window match at intersection over union of at least 0.40. At 7389 the visible subset includes only windows. I excluded the two entrances and the rightmost basement opening behind a car. The ribbon method uses lintel shadows to distinguish a row of five paired windows from narrow individual sashes. The narrow opening under the diamond still needs a type check. At 7391 a transom beside the middle window signals an additional door. The stair starts at this door. Check 2 shows the shadow of a railing where I initially suspected an upper flight. I cannot establish an exterior connection to the upper balcony.

The 7391 opening count hid a depth error. The first fit of 1.44 m upstairs and 1.68 m below moved the two visible corner errors from 9.5 and 24.4 px at 1.35 m to 7.1 and 35.3 px. At 7361–7365, the other case with slab estimates, three visible ends averaged 19.2 px in the paired-post drawing and 7.3 px with separate planes. That check was already used in the window grid study. The camera needed broad alignment strips and the middle doorway is still missing. This is a development result only.

### Ground-level development checks

I reused both primary checks for diagnosis. At 7389 two fitting views showed the diagonal floor edges at the entrance. They placed the back wall about 1.50 m behind the façade. Neither registered check saw the back and a third angle did not register. The rear leaf is approximate. At 7391 the shared landing height prevents matching a repeating step one riser too low. Fourteen upper edges across six views suggested 18 rises, a 1.12 m return next to the 1.68 m balcony and a 4.25 m foot distance. With the street curb as a grade estimate, the return corner error fell from 35.3 to 19.9 px and the foot from 54.3 to 22.8 px. The curb was visible but local ground returns were insufficient. My first score for the return accidentally used the inner seam. The test caught it and the score now follows the outside edge.

I froze the stair and passage in 49655f8 before inspecting four further check angles on these targets. Three registered. The two extra views of 7391 exposed five balcony ends but hid the foot and the short return. Mean error was 19.9 px at 1.35 m and 17.1 px fitted. Only two of five improved. These views also exposed the absent roof crest. Four of six working camera pairs that could see its full outline favoured an ogee. Their median rise was 1.07 m. The crest in StreetLevel is a development addition. Surface colours, corner stones, glazing and the finial still need work.

For the morning comparison, kit_multiview_check.cards()[0] shows the strongest before and after on Henri-Julien. For Saint-Denis combine its second card's baseline with kit_approach.cards()[1]'s final model and views. Keep the explicit distinction between the first opening check and the later stair and crest changes. Avoid aggregating these selected cases with the earlier ten-building trial. No deployment, raw imagery upload or external model calls.

All 664 neighbourhood tests passed with REPLAY_CROPS=1 at 06:04 EST. Ruff passed on the eight study modules and tests. About 40 GiB free. The next run at 06:05 can assemble the private morning selection from existing comparisons. The last scheduled check before 07:00 Montréal is 06:35.

### Morning comparison and batch audit, 06:05 run

Run `python -m neighbourhood.kit_showcase` to rebuild the private eight-address `~/Downloads/Montreal3D-Morning.html` from municipal crops. Select Marks on the check camera to see my opening outlines in the same position on the photograph and both 3D models. Yellow circles mark the visible slab ends or stair foot. Dashed boxes are estimates. The control switches off in orbit or on a different camera with no marks. The selected examples include both the narrower failure at 7433 and the improved depth at 7471. Those two depth comparisons use hand-drawn surroundings. Keep the three stair and roof refinements separate from the first opening score.

`kit_batch` combines signed working proposals, takes the longer joined wall once per address and checks that all fitting cameras stay outside the primary checks. It does not use the manually dressed models. It assembled 46 unique drafts, from 45 registered frontages and two joined walls of which one overlaps the first group. The two joined walls have a curated camera selection. The earlier ten-building pilot is separate. Fifteen drafts include a stair flight. Only 17 pass two basic checks for an entrance within 1.35 m of estimated grade and a supporting platform under higher doors. A flagged draft may have a legitimate raised entrance. Passing these checks does not certify a drawing.

I froze geometry in f34be72 before scoring the extra angles. `python -m neighbourhood.kit_batch_check` replays the freeze and builds `~/Downloads/Montreal3D-ExtraCameras.html`. Five additional camera IDs outside the primary selections covered 13 candidate views. Six views registered, five from the same Saint-Denis panorama and one on Henri-Julien. Seven failed registration and remain unscored. I marked 61 visible openings across the six photos. First drafts matched 25 and missed 36. The batch matched 32 and missed 29. Both had 23 unmatched predictions, some behind obstructions. Most gains were at 7416 Henri-Julien. There, four corners averaged 32.5 px error at the default depth and 18.8 px fitted. At 7418 Saint-Denis the balcony was much too narrow. Its two marked right ends averaged 119.8 px and 122.8 px. No predicted corners at 7433. These are additional views of known buildings, not a validation on unseen streets.

### Triplexes without a visible crest

Three additional views explained a recurring failure. At 7425 and 7433 Saint-Denis the opening detector missed an entire floor. The roof estimator had effectively picked an interior horizontal line. At 7418 it saw the doors but it treated the inside railing supports as the outer edges of a balcony spanning the windows.

I added a competing automatic triplex drawing. It searches for six outer windows on three regular levels before estimating the roof. It looks for an upper pair over a triple entrance, projects the ends of both slabs into four or more working views and checks for a consistent drop in edge strength. The two floors must have compatible extents. It shares width and depth between them. This is a poor assumption for genuinely stepped balconies. The stair fit uses near-frontal photographs, since one side can disappear completely in the steeper views. A second pass checks for narrow side panes, samples masonry and rail colours, tests for basement windows and preserves a compatible crest.

Of 33 candidates, 18 produced triplex proposals. Seven failed edge agreement, four failed the portal pattern and four lacked a reliable roof. The selector kept 12 alternatives. It protects existing street doors and routes, and can take a substantially wider balcony when the two levels agree. At 7300 a single wide door regressed to 11/13 openings against the earlier paired-door fit. Requiring a second detector to agree on the position of the surround restores the pair and 13/13 on the reused primary camera. The stair is still absent. At 7471 the single leaf with sidelights remains intact.

The private atlas covers **40 Saint-Denis and six Henri-Julien addresses**. These are selected registrations, not every building on either street. The combined pass increased the number with stair flights from 15 to 23 and the number passing the two basic entrance checks from 17 to 26. The atlas flags 23 drafts, including 20 entrance checks, two more unresolved upper routes and one severely undersized shell at 7465–7469. That last wall only reaches 5.04 m against 10.48 m in the municipal envelope. The remaining 23 are unverified too. I inspected all 46 initial camera comparisons. The remaining failures include missing entrances behind trees, the wrong roof on 7300, the missing turn at 7416 Henri-Julien, incorrect entrance framing at 7430, and missing access at 7400 and 7411 Saint-Denis.

| Address | Visible reference openings | First draft | Frozen batch | Selected after review | Unmatched selected |
| --- | ---: | ---: | ---: | ---: | ---: |
| 7416 Henri-Julien | 11 | 4 | 10 | 10 | 1 |
| 7418 Saint-Denis | 9 | 9 | 9 | 9 | 3 |
| 7419 Saint-Denis | 6 | 5 | 6 | 6 | 6 |
| 7425 Saint-Denis | 13 | 3 | 3 | 12 | 0 |
| 7430 Saint-Denis | 10 | 2 | 2 | 7 | 5 |
| 7433 Saint-Denis | 12 | 2 | 2 | 12 | 1 |
| Total | 61 | 25 | 32 | 56 | 16 |

Only the first two versions were frozen before I inspected these particular photos in the batch audit. The selected 56 matches, five misses and 16 unmatched predictions are development results. The same two panoramas informed the design of this family. I did not use them as fitting inputs. The counts omit uncertain or hidden openings. At 7433 the basement check found the right opening. The omitted lower left window behind the stair is the extra prediction. The four balcony corners averaged 35.6 px error with 1.35 m fixed depth and 27.1 px with fitted depth. At 7418 the angle exposed the short span, causing a 122.8 px mean error. The wider fit brought this to 36.0 px. Keeping this wider span but using a preset depth gives 21.5 px. The width gain is real on this photograph and depth is still unreliable.

Reproduce on the mini with the project Python, from the repository root. All the files below stay local.

1. `python -m neighbourhood.kit_triplex_trial` runs the working cameras and saves a candidate freeze into the overnight directory. Replay uses the tracked freeze at 1e81dad.
2. `python -m neighbourhood.kit_triplex_trial --select` verifies the freezes and builds `runs/assemblies/architect/overnight/selected-drawings.json` with all 46 plans and render geometry. The atlas reads this export. Nothing goes to production.
3. `python -m neighbourhood.kit_atlas` writes `~/Downloads/Montreal3D-Atlas.html`. It shows the first two fitting photos for each address. `python -m neighbourhood.kit_triplex_check` writes `~/Downloads/Montreal3D-Triplexes.html` with the four development comparisons and all angles. The main example is a private screenshot at `~/Downloads/Montreal3D-7433.jpg`. The Morning and ExtraCameras galleries are earlier experiments. In particular the 7433 camera-pair failure in Morning uses a hand-drawn wall. Triplexes uses a separate fully automatic wall. The labels refer to different experiments.
4. The next priority is to verify transfer to a street outside this development sample and to independently resolve the paired slab depths. On the current sample diagnose the upper-floor failures at 7465–7469 and the roof and left flight at 7300. Preserve the failed audit registrations. Raw media stayed local. I checked the private viewers at desktop and 390 px.

All 697 neighbourhood tests passed with REPLAY_CROPS=1 at 06:31 EST. Ruff passed on the changed modules.

### Square columns at 7465–7469

The opening grid found the three levels at front-181, but the detector confused the upper rail with the slab at y=-29 cm. Its 396 cm gap to y=367 cm exceeded the allowed spacing. A diagnostic search using kit_columns.profile and strength across the five registered working cameras found two bright square columns near x=405 and 775 cm, depths 1.80 and 1.92 m and widths 24 and 27 cm. A shared front plane near 2.05 m including setback yielded strong long horizontal edges near y=45 and 371 cm, 326 cm apart. Stair candidates ranked too closely to select a flight.

The diagnostic script is runs/assemblies/architect/overnight/column-rays.txt. Run it with the project Python from the repository root with N set to the absolute overnight directory. See front-181-diagnostic.jpg in the same directory. Derive the dimensions from working views and test on other abstentions. Keep this geometry provisional and freeze the prediction before opening the check camera.

### Square posts, crests and camera checks, 06:35 run

Start with `~/Downloads/Montreal3D-Galleries.html`. The 7465–7469 photo under **Fit 2** shows the canopy. **Check 2** shows the projection at a steep angle. At 7454–7458 use **Check 3** for the right flight. **Marks** shows the visible openings and corners in the photos and both drawings. The two JPEG previews are Montreal3D-7465.jpg and Montreal3D-7454.jpg. The atlas now includes the first of these proposals. The second remains in the comparison only. All of these files are private.

I tried the square-column detector on the seven façades with conflicting balcony edges. A bright post must persist over two levels in two sufficiently separated working cameras. The left and right fits must agree on width and depth. A slab edge must cross the space between them in at least three views. The cap and lip offsets are estimates. At 7465–7469 Saint-Denis, five working cameras gave two 4.14 m wide galleries projecting 2.05 m, a 2.04 m low porch, a canopy and a crest. The first detector had picked the top of the railing. Distinguishing it from the slab brought back two floors. Wider crops retained the foot of the left stair. Applying the curb and sidewalk limits before ranking the flight ruled out the high-scoring route through the front yard. The short front stair has five estimated rises. The other six failed the column or slab test. Commit f36a4c2 freezes all seven outcomes.

I tested the four uncertain rooflines separately. Disjoint camera pairs must support the crest, the crest axis must agree with the openings, and tracing both slabs from either starting span must give compatible results. Commit 8a560d2 freezes the four outcomes. One proposal at 7454–7458 Saint-Denis places a right flight and six estimated porch rises. Its upper flight reaches 3.26 m from the façade, 53 cm beyond the mapped inner sidewalk edge. The steps also cross that line and the grade differs by 21 cm. Keep that drawing out of the atlas. At 7350 the roof separation still failed, at 7360 the threshold failed, and at 7379 the crest lacked support. The previous drawings remain available.

| Separate camera observations | 7465–7469 | 7454–7458 |
| --- | ---: | ---: |
| Working cameras | 5 | 7 |
| Check cameras aligned | 2 of 3 | 3 of 3 |
| Earlier matches | 1 of 12 | 8 of 25 |
| Fitted matches | 12 of 12 | 21 of 25 |
| Missed visible openings | 0 | 4 |
| Unmatched projections | 14 | 15 |
| Marked corners | 6 | 9 |
| Mean error at 1.35 m depth | 90.4 px | 61.3 px |
| Mean error at fitted depth | 11.4 px | 17.1 px |

These counts include repeated observations in different photographs. I marked the openings I could identify. An unmatched projection can be hidden or wrong. The numbers do not verify glass, arched heads, door leaves or tread counts. The two addresses share two audit panoramas, seen in opposite directions. The oblique Check 2 at 7454 informed development. The other two views of that wall were examined after the prediction freeze. Each corner comparison keeps the predicted span and level fixed. One of six corners at 7465 got worse. This is a check of reprojection in rectified image pixels. It does not establish absolute dimensions.

The two working photos alone could not align any of the three check cameras at 7465. Pooling wall-patch matches across the registered working cameras recovered two. For each check, at least three sources must support the same shift. Removing any one source must leave the estimate within 8 px. The balcony corner bands stay masked. I used the registration failures themselves to develop this test, without changing any geometry. On the 13 extra views from the earlier audit, this reproduced all six offsets to within 5 px and recovered 7454. Six remain unregistered. The original scores for the six registered views remain unchanged.

### Per-address LiDAR checks

The district export assigns roof 25 and a single height of 10.48 m to 22 of the 46 atlas addresses. The same municipal roof identifier can span multiple homes. The front of a raised parapet can also sit well above a flat roof. Do not scale every storey to that shared value.

The survey reads class 2 sidewalk and class 6 building returns from the local LAS. Heights are relative to the median ground sample. It took the median of the roof surface 1.2–4 m behind each mapped front, and separately the 90th percentile of high returns within 1.1 m behind to 0.5 m in front. All 46 had a roof sample. Two lacked enough front returns. Of the other 44, the drawn wall height was closer to the high band than the shared envelope in 35. Median absolute differences were 0.50 m for the drawing and 1.18 m for the envelope. This band flags possible errors. A surveyor could measure a different wall height. Cornices, trees, a shifted footprint and an uneven roof can all matter.

At 7465 the roof surface was 11.13 m and the high front band was 12.21 m. The model wall is 12.75 m. The survey found 78 points on a lower patch at 10.42 m extending 2.11 m beyond the mapped line. That agrees fairly closely with the 2.05 m canopy prediction. The laser sees the cover above the balconies. It does not directly measure either balcony underneath.

I inspected the four candidate covers. Photos also show covers at 7477–7481 and 7478–7484. The orange balcony at 7486–7492 appears open. Treat the point cluster there as unresolved. Do not add a canopy from LiDAR alone. The other three are reusable candidates for matching bright columns, full-width fascias and stair routes.

### Current handoff

The 46-address atlas has 24 exterior flights. Only 7465 changed geometry in this run. Twenty drawings fail a basic entrance check. Including height and route warnings, 26 have a flag. The rest remain unverified. I inspected the models at the five addresses where the high band exceeds the drawn wall by over 1.4 m. Prioritize 7489–7491 and 7385–7389 Saint-Denis, where entire entrances disappear. Both have zero recorded storeys and roof returns around 11 m. A working-photo retry at 7385 could not find the repeated window grid. At 7489 the mapped width of 6.10 m also excludes the standard triplex family. Revisit wall boundaries and the number of storeys before asking for filming. At 7459 the missing crest, at 7360 the missing storefront and at 7418 the stair geometry still need attention.

From the repository root, use the Python environment at the top of this note. The fitting commands write scratch results. The viewers read tracked freezes, so rerunning inference cannot silently replace the scored versions.

1. `python -m neighbourhood.kit_colonnade_trial` and `python -m neighbourhood.kit_triplex_crest` refit the two families from working views.
2. `python -m neighbourhood.kit_colonnade_check` verifies both freezes, aligns the separate cameras and builds the two-address gallery.
3. `python -m neighbourhood.kit_triplex_trial --select` writes the selected drawings. `python -m neighbourhood.kit_survey` writes per-address measurements to runs/assemblies/architect/overnight/roof-heights.json.
4. `python -m neighbourhood.kit_atlas` builds the atlas with the current LiDAR measurements. I inspected the gallery, camera overlays and updated atlas at desktop and 390 px. The public viewer and storage are unchanged.

The final replay passed all 721 neighbourhood tests with REPLAY_CROPS=1 at 06:56 EST. Ruff passed on the changed modules. No raw photographs left the mini. The public site still shows its previous geometry.

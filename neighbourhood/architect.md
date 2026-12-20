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

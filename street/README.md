# Montréal 3D

[Open the public map](https://montreal3d.vercel.app/) or [take the guided walk](https://montreal3d.vercel.app/walk.html). The map opens in Villeray. Scroll or pinch to zoom. Select a building and **Street view** to stand in front of it, and zoom out to leave the street. Homes drawn from city photos also offer **Open in tour**. **Search** and **Filmed block** opens the filmed street. The previous host redirects to this domain. Shared links with `m` or `side` open the walk. Run `node city-walk.cjs https://montreal3d.vercel.app` after deployment to test the map, walk and catalogue.

## Guided walk

A static Next.js export streams both rows from the same origin. A shared URL preserves the position in metres and which side the viewer faces. The site requests no indexing. Anyone can download the public geometry and its material textures.

## Rebuild on the mini

From this directory, the source folder is the private Gardens build with the Entrances and even-side exports installed. The packer takes the street mesh and odd façades from Entrances, the phone model from the even-side experiment and the sun directions from the daylight study. It removes proxy buildings from the road and places the even-side buildings along the street grade.

```sh
npm ci
npm test
src="$HOME/Library/Application Support/Drolet Gardens/site"
node pack.mjs "$src" public/blocks
npm run build
```

The packer writes a hashed manifest in app/route-data.json. The generated blocks stay on the mini. Use an empty blocks directory when repacking to keep stale exports out of the release. Each file is a gzip stream containing a meshopt GLB. Serve it as binary without a Content-Encoding header. The browser decompresses it before handing it to Three.js.

## Publish

The production project is peich/rue-drolet. Deploy only the contents of out/ and vercel.json together from an isolated staging directory linked to that project. The local link is in runs/public-walk/release under the repository root. Keep the capture folders, original photographs, review pages, private URLs and environment files outside the deployment. Compare the live blocks against the manifest and check the walk on desktop and mobile after deployment.

## Villeray district

The [district viewer](https://montreal3d.vercel.app/#overview) uses six generated public assets in public/district. See [district build instructions](../neighbourhood/OVERNIGHT.md) for geodata preparation, tests and staging. A fresh export needs the original blocks, the district assets, the three WebP maps in public/paving, all 13 files in public/greenery and the public catalogue. The complete staging area on the mini is runs/chateau/gardens/release. The original runs/public-walk/release only contains the Drolet walk and catalogue. The district source credits are in public/district-sources.txt.

[Look along Drolet](https://montreal3d.vercel.app/?q=7413+drolet&view=street&look=along) to inspect the asphalt and sidewalk materials shared by both viewers. The district uses municipal sidewalk outlines and estimates a 10.5 cm rise above the terrain. The cracks and slab joints are illustrative. Run `node paving-walk.cjs https://montreal3d.vercel.app` to check texture loading, road contrast, crossing paint and the mobile walk.

The search accepts business names, for example [Huis Clos](https://montreal3d.vercel.app/?q=huis+clos). A link with `?shop=<key>` selects an exact survey record. Each storefront card distinguishes estimated designs from signs drawn with a photographic reference. The city survey describes past occupancy. The viewer does not confirm that a business is still open.

## Entrances and ground materials

[View the corner from the sidewalk](https://montreal3d.vercel.app/?q=7479+drolet&view=street&look=entrance) or [look into the next garden](https://montreal3d.vercel.app/?q=7413+drolet&view=street&look=entrance). The entrance link aims across the setback for addresses with a mapped façade.

The district uses the municipal sidewalk and estimates the wall from the roof edge. The modeller clips the ground between them against streets, sidewalks and neighbouring buildings. It uses the colours in Québec’s 2018 aerial photography to suggest vegetation and paving. On the filmed block, seven frontage segments also have a consistent signal from at least two municipal panorama masks. Shadows, cars and trees obscure many yards. The exact material and joint pattern are estimates. Where the evidence is ambiguous the address selects a stable variation. The 12,234 patches in `greenery/yards.bin` include split polygons and fronts without civic numbers.

The viewer clips each procedural entrance path to the yard and splits triangles along the terrain grid. During packing, `frontage.mjs` seats the surveyed foundations, paving, plants and fences against that grid. The vertical correction fades out above the entrance so upper floors stay level. The public map and standalone guided walk have separate geometry.

From the repository root on the mini, the compiler needs the aerial raster, district, frontages and saved camera poses and masks. Keep these inputs private.

```sh
export PYTHONPATH="$PWD/runs/city-only/lib:$PWD/runs/entries/pysun:$PWD/runs/layers/packages"
runs/align-dec19/env/bin/python -m unittest neighbourhood.test_forecourts
runs/align-dec19/env/bin/python -m neighbourhood.forecourts
cd street
npm run build
node --test forecourts.test.mjs survey-ground.test.mjs
```

Each entry in `app/villeray/ground-materials.json` records a Poly Haven source ID, tile width in metres, colour calibration and relief. The renderer uses the order for finish IDs, with lawn and approach slabs at 8 and 9. To regenerate the WebP files, run `node ground-scans.mjs ../runs/district/forecourts` from `street`. The local folder holds the 1K diffuse JPEGs named by source ID. Credits are in `public/licenses.txt`.

## Trees and gardens

Tap a public tree at close range, or choose **Map layers** and **Identify nearest tree**. Compare a [silver maple](https://montreal3d.vercel.app/?tree=134,636) with a [younger maple](https://montreal3d.vercel.app/?tree=126,633). The link uses the local stem coordinates in metres. A new survey may move a stem.

The inventory lists 15,011 public trees. Botanical names include cultivars and some genus-only records. The city measured trunk diameters at different dates. We estimate height and crown width. For 6,581 trees, nearby 2015 canopy samples inform the estimates. We skip those samples for later plantings. Crowns can overlap in the survey. The 2018 aerial image suggests where vegetation grew. The shrubs and flowers in 3,125 possible planting strips are illustrative.

The 20 most common species and two named hybrids account for 11,291 trees. We count cultivars with their parent species. The botanical profiles in `app/villeray/forest.ts` describe how the branches spread and which leaves grow on them. The other 3,720 trees use shared shapes. At a distance the renderer simplifies all crowns and keeps each tree’s seasonal colour.

[Start a walk at Parc Jarry in autumn](https://montreal3d.vercel.app/?q=pique+nique+jarry&view=street&season=autumn). Use the season icon beside Search to change the scene without moving the camera. Links accept `season=spring`, `summer` (default), `autumn` or `winter`. The colours, sun angle and snow cover are artistic presets. The separate guided walk has fixed materials. Run `node seasons-walk.cjs https://montreal3d.vercel.app` from the street directory to check all four views and the façade tour.

Rebuild after changing the district or façade geometry. On the mini, run these commands from the repository root before the Next.js build. The compiler checks each position against the public district file before joining records by their order. Keep the inventory and district files together.

```sh
export PYTHONPATH="$PWD/runs/city-only/lib"
runs/align-dec19/env/bin/python -m unittest neighbourhood.test_forest
runs/align-dec19/env/bin/python -m neighbourhood.forest
```

Run `node forest-walk.cjs https://montreal3d.vercel.app` from street with the browser settings below. Check the two tree cards and [Parc Jarry](https://montreal3d.vercel.app/?q=pique+nique+jarry) after publication.

## Municipal façade tour

[Tour De Chateaubriand](https://montreal3d.vercel.app/?facades=47) or select one of its homes and **Open in tour**. The first 46 stops cover Saint-Denis and Henri-Julien. The next 53 cover both sides of the De Chateaubriand study. The next 61 are De Lorimier, Casgrain and Papineau. The next 15 are single buildings from the block survey. The last 79 are on Boyer, Saint-Hubert, De Gaspé and Lajeunesse. These groups are drawn by the [house reader](../neighbourhood/house_reader.md). The arrows visit each address. Add `model=base` to the link to see the procedural façades from the same camera. Closing the tour leaves you in the street with the reconstructed façades visible. Some entrances, floors and stairs are missing. The two joined fronts share a simplified roof outline in both views.

From the repository root, use the Python environment in [the transfer notes](../neighbourhood/transfer.md). Run `python -m neighbourhood.kit_triplex_trial --select` to reproduce the selected drawings and `python -m neighbourhood.kit_public` to write `street/public/district/facades.bin` and update the credits. Then run the [avenue export and release](../neighbourhood/avenue.md) to include De Chateaubriand. For the house-reader buildings, run `python -m neighbourhood.house_trim` on each reader run to list its [extra pieces](../neighbourhood/house_trim.md) and `python -m neighbourhood.house_inset` to find its [recesses](../neighbourhood/house_inset.md) and `python -m neighbourhood.house_site` to read its [roof, steps and front yard](../neighbourhood/house_site.md) and `python -m neighbourhood.house_depth <root> --images <panoramas>` to check its set-back walls, then `python -m neighbourhood.house_release runs/reader/new runs/reader/c runs/reader/u runs/reader/recess runs/reader/single runs/reader/streets2`. It replaces only those addresses and leaves out homes the photos mostly miss. Keep the committed `forest.bin`: regenerating it drops garden beds on De Chateaubriand. The exporter verifies the signatures and includes geometry and colours only. It centres each wall on its mapped span and compresses deep recesses to clear the municipal shell. The renderer fits the entry paths to terrain. Keep the local review photos and survey notes outside staging.

Run `node facade-walk.cjs https://montreal3d.vercel.app` from street with the browser environment below to verify the route. Preserve all six district files and the catalogue when staging. The eight-stop photo study has its own deployment.

## District performance check

Serve the static export locally on a free port. From street, run the benchmark with Playwright and a matching Chromium. The mini has a global Playwright installation. CHROMIUM selects the installed headless shell. Omit METAL on other platforms and compare runs on the same renderer.

```sh
export NODE_PATH="$(npm root -g)"
export CHROMIUM="$HOME/Library/Caches/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-mac-arm64/chrome-headless-shell"
results="../runs/district/mobile/$(date +%s)"
mkdir -p "$results"
METAL=1 node district-benchmark.cjs http://127.0.0.1:3169 "$results" 48 >"$results/metrics.jsonl"
```

Each 390 × 844 viewport starts in a fresh browser context. The script saves the initial view and measures alternating zoom steps after six warmup frames. The first draw can be a shadow pass. Memory covers the V8 heap and backing stores after forced garbage collection. GPU memory, Safari behaviour and performance on physical phones require separate measurement. MAX_RETAINED_MIB sets an optional cap across all four cases. On the mini, the 390 px run with both surveyed rows loaded measured 103 MiB at a test home and 105 MiB in the overview.

## Street detail in the district

[7413 rue Drolet](https://montreal3d.vercel.app/?q=7413+drolet&view=street) opens at walking height. [7460 Drolet](https://montreal3d.vercel.app/?q=7460+drolet&view=street&source=city) opens facing the even side. The viewer shows the filmed model. `source=city` in the link loads the even side drawn from city photos instead.

### Adding a reconstructed street

The mini runs `node frontage.mjs` before each Next build. It scans one directory per segment in `../runs/frontage-surveys`. Set FRONTAGE_SURVEYS to use another complete registry. A checkout without that registry needs the packed files listed in app/villeray/captures.json. The static export needs the separate public catalogue copied at staging time.

The input is a completed reconstruction. Camera calibration, fitting and Blender export still happen upstream. A raw Frontage recording stays private. Segment 1120075 uses local links to these inputs.

| File | Contents |
| --- | --- |
| plan.json | Frontage plan from ios/App/Drolet.json. Integer segment, EPSG 2950 origin, unit street axis and spans with start, end, front, side and address. |
| frontage.json | Entrances export with datum in metres and section samples. Columns 0 and 5 give station and ground elevation. |
| forward.glb | Entrances export for side +1. Local X follows the survey and negative Z points towards houses. Named House, Joinery, Roof, Balcony, Stair and garden pieces carry the detail. |
| reverse.glb | Opposite-side Blender export for side -1 with one mesh node per civic range. Negative X follows the survey. Packing rotates the row and applies the grade. |
| reverse-city.glb | Optional municipal reconstruction in the same coordinates. The comparison label comes from address parity. |

At least one side must have an export. A matching -city.glb adds an alternative on that side. Review the adaptation credits in public/district-sources.txt before publishing any further source imagery or models. The lookup projects a probe four metres behind each planned front. Unmatched spans, gaps, overlapping claims and shared roofs extending beyond the survey by more than two metres stop the build. Review irregular lots before expanding coverage. Drolet is the only real survey tested so far.

The viewer loads a registry of up to two rows before the first draw and keeps them active across zoom levels. Each row replaces its municipal shells and generated entrance details once decoded. The roof confidence view and failed loads retain municipal coverage. Address queries, picking and collision still use district records.

Larger registries stream up to two nearby rows. Loading starts within 102 m of the modelled row and 34 m laterally from the street axis. Exit thresholds are 130 m and 48 m. Leaving releases the geometry. Test the transition on a second real block before scaling up.

Drag to pan, pinch or scroll to zoom around a point, and twist or right-drag to rotate. Slide two fingers up to tilt toward the horizon or down to return to an overhead view. The compass resets north. Run `node map-walk.cjs http://127.0.0.1:3169` and `node frontage-walk.cjs http://127.0.0.1:3169` with the Playwright environment above to exercise a served export.

### Drolet entrance fit

From the repo root, use the local survey Python environment with NumPy and Shapely. The fit reads runs/opposite, runs/lidar and the district and plan JSON files. The registry links the two Blender exports to reverse-city.glb and reverse.glb. Keep the input data and working files private.

```sh
fit=runs/district/navigation/fit
python row/porch.py "$fit"
for model in city phone; do
  blender -b --factory-startup -t 3 --python-exit-code 1 -P row/opposite_mesh.py -- "$fit/$model.json" "$fit/$model.glb"
done
```

After the web build, stage only the blocks named in app/route-data.json and app/villeray/captures.json. Earlier survey binaries can remain in the export directory.

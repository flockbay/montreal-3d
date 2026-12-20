# Painted crossings in Villeray

The 2018 aerial survey shows individual paint strokes at **93 of 375** junctions. The export contains 1,296 bars in 142 groups and 124 lines in 62 pairs. Some groups cover only a visible part of one crossing. Empty space means the detector lacks evidence. A street may have been repainted or redesigned since the flight.

## Which sources worked

The municipal [catalogue search for marquage](https://donnees.montreal.ca/api/3/action/package_search?q=marquage) returned only the green-alley dataset. Montréal's [pedestrian signals](https://donnees.montreal.ca/fr/dataset/feux-pietons) locate intersections. [Sign work orders](https://donnees.montreal.ca/fr/dataset/ordres-travail-signalisation-routiere) concern signs and poles. Neither source locates painted strokes.

The [base-map index](https://www.arcgis.com/apps/mapviewer/index.html?webmap=a2185f1bc3a748a4ab5630fdac77f48f) identified four 2024 DWG sheets touching the district bounding box. I found no dedicated paint layer in those files or the [2017–2022 Drolet sheet](https://depot.ville.montreal.qc.ca/geomatique/compilation_cartographique/2017-2022/31H12-010-0731_2017-2022.dwg). In the Drolet file five of seven lines labelled `CARTO-VOI-PASSAGE-PIETON` miss the road entirely. The other two overlap by less than a metre. Treating these pedestrian paths as crosswalks would put paint off the pavement.

The detector uses the [2018 provincial orthophoto](https://diffusion.mern.gouv.qc.ca/diffusion/RGQ/Imagerie/Orthomosaique/Generique/Mosa20rvb1630_20cm_Rvb/Mtm8/Jpeg2000/MOS_18_31H12_SE_20CM_F08.jp2) at 20 cm per pixel. It joins the 1,335 [city junction polygons](https://donnees.montreal.ca/fr/dataset/voirie-chaussee-intersection) and samples a 48 m square around each merged centroid. Repeated bright bars must agree in length, orientation and spacing. Long lines require contrast on both sides and a parallel partner. A group centre more than 3 m from the corresponding junction is rejected. No stripe is extended through an obstruction.

## Review and limits

I reviewed all 93 positive patches. An early pass picked up expressway lanes at junction 229. The junction distance check removes them. Comparing overlapping results at different image scales also caught duplicate line pairs at 343 and 344. The final 1,420 centre lines average 99.96% overlap with mapped pavement. This checks coordinate alignment. The detector uses the road mask, so the figure cannot establish classification accuracy.

I checked a fixed random sample of 36 of the 282 patches without detections. At least three showed visible crossings, including IDs 81, 102 and 990. Cars and shadows interrupt rows of bars. Thin or faded parallel lines can fall below the image threshold. A short Frontage clip looking across the road at these locations would help test which markings remain today.

## Reproduce

Use the [elevation environment](elevation_notes.md) with SciPy and the original `runs/lidar/quebec.jp2` mosaic. From the repository root run

```sh
python -m unittest neighbourhood.test_markings
python -m neighbourhood.markings
```

Files appear under `runs/district/markings/`. The numbered PNG crops are reusable. The review sheets highlight zebra bars in amber and paired lines in blue for inspection. The colours identify detection types. They do not indicate paint colours. The no-detection sheets show the random sample.

In `markings.json`, each group carries the smallest source intersection fid as `id`, a `kind` of `zebra` or `parallel`, and `lines` containing `[x1,z1,x2,z2,width]` in metres. X increases east from easting 295300 and Z increases south from northing 5045000 in EPSG:2950. Width is apparent width in the image, subject to blur. Extra decimal places preserve coordinate transforms, without implying survey precision.

© Gouvernement du Québec and Ville de Montréal, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Adaptations include cropping, merging intersection geometry, extracting paint segments and converting coordinates.

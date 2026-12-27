# Villeray roof survey

The first place to check on foot is the block around [45.549846, -73.620214](https://www.openstreetmap.org/?mlat=45.549846&mlon=-73.620214#map=18/45.549846/-73.620214) near De Lanaudière and Rousselot. Twelve nearby roofs have conflicting elevations. Nine fit a pitched shape. For example, the city mark on roof 2055 sits at 7.13 m. The surface grid suggests a 7.08 m ridge but an eave about 2.72 m high. A short oblique clip from the sidewalk could check where the wall ends and the roof starts. Get a side view if the street allows it.

## What the data supports

Of 4,128 roof polygons, 3,340 have a height from the municipal surface or survey. They cover 99.58% of the roof area. The remaining 788 use a placeholder of 2.6 m below 40 m² or 7.4 m otherwise. Only five placeholders exceed 40 m². The aerial image supplies a colour for 4,065 polygons. A green and brightness filter reduces contamination from leaves and shadows, but the resulting RGB still includes lighting and weathering.

A polygon can include several homes and roof levels. The confidence rating is a screening rule. Low confidence covers 50.32% of the area, including some very large buildings. Review mixed levels and sparse cells before using wall heights to set floor counts.

| Estimate from the 2015 grid | Roofs with 2016 marks | Mean absolute difference | Within 1 m |
| --- | ---: | ---: | ---: |
| Interior median | 2,433 | 0.565 m | 82.41% |
| Median with calibration | 2,433 | 0.513 m | 84.46% |
| Calibration plus fitted ridges | 2,433 | 0.453 m | 88.90% |
| Calibrated median on pitched subset | 154 | 1.259 m | 24.68% |
| Ridge on pitched subset | 154 | 0.312 m | 94.81% |

Each survey target is the median height of the marks inside a roof after subtracting local terrain. Calibration divides polygons into five groups by feature ID and learns a median offset from the other four. The fit for a given roof never uses that roof’s marks. The combined estimate substitutes ridge height where available. This retrospective check measures agreement between datasets from different years. It gives no independent accuracy estimate for eaves, wall materials or present-day conditions. The exported flat model can also use survey marks directly.

The pitched fit tries both axes of each oriented bounding box, varying ridge position and slope. It reserves separate interleaved grid cells for training, selection and testing (60%, 20%, 20%). Only 160 roofs pass the geometry and selection thresholds. On 2,907 test cells, the mean of the per-roof absolute errors falls from 0.862 m for horizontal planes to 0.257 m for pitched surfaces. Neighbouring cells are correlated. Dormers, hips and extensions may still be wrong.

## Rebuild

From the repository root, use a Python environment with NumPy, OpenCV, Shapely 2, Rasterio and Affine 3. The [2018 Québec aerial sheet](https://diffusion.mern.gouv.qc.ca/diffusion/RGQ/Imagerie/Orthomosaique/Generique/Mosa20rvb1630_20cm_Rvb/Mtm8/Jpeg2000/MOS_18_31H12_SE_20CM_F08.jp2) is read from the area's `photo.tif`, which `gather.py` cuts from the tiled copy at `runs/areas/city/sheet-2018.tif`. The municipal inputs live in [data](../data/README.md).

```sh
python -m unittest neighbourhood.test_elevation
python -m neighbourhood.elevation
```

The script writes to `runs/district/elevation/`.

- `aerial.tif` covers the district grid at 40 cm per pixel in EPSG:2950. Subsequent builds reuse it.
- `roofs.json` keys records by the GeoPackage roof fid. Height is metres above ground and xy is a representative point in EPSG:2950.
- `pitched.json` gives ridge and eave heights in metres. In district coordinates (easting minus 295300, 5045000 minus northing), use `max(eave, ridge - slope * abs(dot(point - center, axis)))`. Split faces at the ridge and at each eave.
- `metrics.json` holds survey comparisons, confidence counts and area shares.
- `priority.csv` groups 66 disputed roofs around ten sidewalk points. Each cluster covers nearby sidewalk projections within 65 m, with extra weight for conflicting sources. These are scouting areas. A corner or tree may block a particular view.

© Ville de Montréal and Gouvernement du Québec, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The 2016 building survey credits Communauté métropolitaine de Montréal for aerial photography. Adaptations include cropping and resampling the provincial mosaic, subtracting terrain, fitting roof shapes and selecting candidate locations.

# Villeray frontage check

On 7220–7226 rue Saint-Hubert, the street-facing roof edge runs 82 cm beyond the tax parcel at its midpoint. Cutting the roof outline at the parcel boundary misses the whole 7.75 m frontage.

The experiment takes two slices through the parcel, 1 m and 1.25 m behind the roof edge. It projects both slices back to the original edge. They must agree within 20 cm, span at least 2.25 m and face a mapped sidewalk within 14 m. If two civic points claim the same segment, both proposals stay out.

## December 2026 extract

Each point represents a civic number or range. A roof can span dozens of ranges. The last column compares the projected segment to a direct parcel cut when both methods yield a frontage. Agreement means a Hausdorff distance of 25 cm or less.

| Street | Civic points | Direct cut | Proposed additions | Combined | Agreement |
|---|---:|---:|---:|---:|---:|
| Saint-Hubert | 324 | 237 | 58 | 295 | 226/235 |
| Jarry Est | 132 | 84 | 32 | 116 | 79/84 |
| Drolet | 396 | 378 | 9 | 387 | 376/378 |
| Other streets | 9,059 | 8,329 | 302 | 8,631 | 8,200/8,252 |
| Villeray | 9,911 | 9,028 | 401 | 9,429 | 8,881/8,949 |

Of the 401 proposed edges, 391 lie entirely outside the parcel and 10 intersect part of it. **397 fall on the even-numbered side.** This pattern warrants a survey check before moving any walls. At 240 sites the roof touches or covers the sidewalk on the map. A zero setback there tells us little about the distance to the door.

The agreement test reuses the same survey maps. Street photos or independent wall measurements would let us check whether those proposed edges follow the buildings. A useful first comparison would pair even and odd addresses on the same blocks of Saint-Hubert.

## Reproduce

Run from the repository root with the [district data](../data/README.md) available.

```sh
uv run --with geopandas python -m neighbourhood.lots
uv run --with geopandas --with rasterio --with scipy python -m neighbourhood.strip --surface
uv run --with geopandas python -m unittest neighbourhood.test_lots neighbourhood.test_strip
```

The experiment reads the baseline in `runs/district/lots`. It writes only to `runs/district/strip`. The file `district.json` contains the additional links keyed by roof feature ID. `proposals.json` limits them to the three test streets. Open `qa.csv` for counts and `review.csv` for each decision. The optional `surface.json` estimates how far the 2015 surface grid's half-height transitions lie from the 2016 roof outlines.

Sources include Ville de Montréal’s [civic points](https://donnees.montreal.ca/fr/dataset/adresses-ponctuelles) and [assessment units](https://donnees.montreal.ca/fr/dataset/unites-evaluation-fonciere), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The roof survey credits Communauté métropolitaine de Montréal for aerial photography.

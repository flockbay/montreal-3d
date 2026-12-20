# Cycling in Villeray

Montréal’s December 2026 extract contains 198 existing cycling records inside the Villeray boundary. Six pairs share exactly the same line. Merging those pairs removes 921 m of repeated geometry. Two lines cross the boundary more than once, leaving 194 parts to draw.

| Network type | Local kind | Mapped km |
|---|---|---:|
| Piste cyclable sur rue | protected | 12.241 |
| Bande cyclable | painted | 9.221 |
| Chaussée désignée | shared | 4.451 |
| Piste cyclable en site propre | offroad | 0.461 |
| Vélorue | velorue | 0.441 |
| Total from unrounded lengths | | 26.814 |

Distances count each distinct line once. A two-lane feature counts once. Separately mapped parallel paths each contribute their length. Where two types share a line, the table gives priority to the track, then the painted lane. The export retains both source IDs and types. Five seasonal parts account for 1.077 km. The city marks the rest as part of its four-season network. This classification gives no live conditions.

## Reading the map

The export keeps the clipped source geometry in `points`. Of the 194 parts, 162 follow a street axis within a median lateral distance of 50 cm, 29 run farther from it and three are off-road paths. Street segment IDs supply 187 names. Six Avenue Christophe-Colomb parts use a nearby name after five samples agree within 10 m. The park path carries the Route verte designation.

The city omits explicit bike travel direction and curb side. `direction` combines cycle subtype, lane count and the direction of motor traffic relative to the stored points. `side` estimates left or right while following those points. Both fields allow unknowns. These inferences are for display only. The on-street track class includes some routes marked with paint. Check `separator` before drawing a physical barrier.

For 64 parts, `displayPoints` shifts the line toward the inferred curb using sidewalk intersections. The target lies 1.25 m inside the sidewalk edge, with the shift capped at 5.5 m. An inferred shift can leave a gap at a junction. Off-road paths keep the mapped geometry. One 59 m segment by Jarry Est shares 19 m with a mapped sidewalk.

| Viewer check | Source ID | Local x, z (m) |
|---|---:|---:|
| Rue Drolet painted lane | 22336 | 103, 626 |
| Rue Saint-Denis delineators | 25615 | 222, 592 |
| Route verte beside Villeray Ouest | 27777 | -111, -219 |

## Reproduce

```sh
uv run --with geopandas python -m neighbourhood.cycling
uv run --with geopandas python -m unittest neighbourhood.test_cycling
```

The compiler downloads the [cycling network](https://donnees.montreal.ca/fr/dataset/pistes-cyclables) and [Géobase](https://donnees.montreal.ca/fr/dataset/geobase) from Ville de Montréal, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). It uses the [local district geometry](../data/README.md) and writes `routes.json` and `summary.json` under `runs/district/cycling`.

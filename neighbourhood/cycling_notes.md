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

## On the street

`cycling_seen.json` gives each source ID a cross-section that a dated photograph shows: distances from the kerb for lines, lanes, posts, medians and parked cars. `cycle_lanes.py` turns it into paint, posts and islands, and `street_life.py` makes room for them: parked cars, traffic lanes, stop lines and centre lines move, and no car stands on a lane. The photographs stay private; the file keeps their Mapillary IDs. Where they disagree with the network, the newest photograph is drawn and the table says so. The network fetched on 23 December 2026 has the same bytes as the copy used for the overlay.

Lines and posts open at driveways and lanes. A bus stop becomes a platform on the REV and yellow zigzags on other protected lanes. In winter the snowbank stands beyond the kerb lanes that the city marks for four seasons. Posts that bend are stored for the winter: the city says that it [removes most of them in Rosemont](https://montreal.ca/articles/un-reseau-cyclable-4-saisons-dans-rosemont-la-petite-patrie-9647) and the borough tested [removable ones on Rue Boyer](https://www.newswire.ca/fr/news-releases/larrondissement-de-villeray-saint-michel-parc-extension-a-la-fine-pointe-du-deneigement-pour-lentretien-de-la-piste-cyclable-boyer-615471694.html). No photograph here confirms it street by street.

| Street | Source IDs | Drawn | Seen | Remarks |
|---|---|---|---|---|
| Rue Lajeunesse | 20704 and 10 more | right: REV, blue lines and posts | 2026-08-09 |  |
| Rue Saint-Denis | 25615 and 9 more | south: REV, blue lines and posts | 2024-10-04 | The route stays the same in the network of December 2026; two crossings were seen again on 2026-11-11. |
| Rue Saint-Denis | 24635 | both sides: REV, blue lines and platforms | 2026-08-09 | The photograph shows the north side; the south side follows OpenStreetMap and the network. |
| Avenue Christophe-Colomb | 22995 and 11 more | right: white pair with green posts, kerb at the ends | 2025-08-23 |  |
| Avenue Christophe-Colomb | 37829 and 3 more | right: planted island | 2026-11-11 | Rebuilt between 2024 and 2026. The photograph shows the path leaving the corner behind an island; the hundred trees that the city planted 3.7 m from the old kerb on each side place the median. The width is an estimate. |
| Avenue Christophe-Colomb | 37825 | right: white pair with green posts, kerb at the ends | 2025-08-23 |  |
| Avenue Christophe-Colomb | 35765, 35766 | both sides: concrete kerb | 2025-08-23 | The east side was built, the west side under construction. The city says that the paving ended in spring 2026, so both sides are drawn. The network still says posts. |
| Rue Villeray | 26619 and 13 more | both sides: white pair with green posts | 2024-10-04 |  |
| Rue Villeray | 33725 and 5 more | both sides: white line with a few posts | 2024-10-04 |  |
| Rue Villeray | 33735 and 3 more | north: painted, beside parked cars; south: white pair with green posts | 2024-10-04 |  |
| Rue Villeray | 33743, 33744 | south: white line with a few posts | 2024-10-04 | A lane on one side only; the other direction rides on the next street. |
| Rue Villeray | 26615 | right: white pair with green posts, parked cars outside; left: white pair with green posts | 2026-11-11 | The network gives one direction; the photographs show a lane on each side and green ground before the lights. |
| Rue Villeray | 26616 | right: white pair with green posts, parked cars outside; left: white pair with green posts | 2026-11-11 | The network gives one direction; the photographs show a lane on each side. |
| Rue Villeray | 26617 and 3 more | right: white pair with green posts, parked cars outside | 2026-11-11 |  |
| Rue Villeray | 26618 | right: painted, one side dashed | 2024-10-04 | The network says protected; the photograph shows painted lines only. |
| Rue Villeray | 26609 and 6 more | left: kerb lane against traffic, double yellow line; cycle street with green and white edges | 2026-11-11 |  |
| Rue Jean-Talon Est | 35617 and 9 more | right: REV, blue lines and platforms | 2024-11-23 |  |
| Rue Jean-Talon Est | 35629 and 8 more | right: REV, blue lines and platforms | 2026-10-10 | Seen at one crossing; other photographs are older than the works. OpenStreetMap has the same single side. |
| Rue Boyer | 20408 and 3 more | right: two-way, line beside parked cars | 2024-09-29 |  |
| Rue Boyer | 22469 | left: two-way, street closed to cars | 2024-09-29 | The street is closed to cars here. |
| Avenue De Chateaubriand | 30948 and 6 more | left: two-way, posts | 2025-07-11 |  |
| Rue Sagard | 30055, 30056 | left: two-way, posts | 2024-06-19 |  |
| Rue Sagard | 30057, 30058 | left: two-way, posts and hatching | 2024-06-19 |  |
| Rue De Castelnau Est | 24342, 24031 | south: REV, blue lines beside parked cars | 2024-10-04 | Under works on 2026-08-09 and rebuilt in 2026 according to the city; no photograph after the works. |
| Rue De Castelnau Est | 24010, 24011 | left: painted, beside parked cars; sharrows | 2024-06-14 |  |
| Rue De Castelnau Est | 21493, 24009, 24032 | sharrows | 2024-06-14 |  |
| Rue Drolet | 20311 and 6 more | right: painted, beside parked cars | 2024-06-14 |  |
| Rue Drolet | 22338 | right: painted, hatching towards parked cars | 2024-06-14 |  |
| Avenue Henri-Julien | 20411 and 9 more | right: painted, beside parked cars | 2024-06-14 |  |
| Rue De Normanville | 20363, 22391, 22392 | right: painted, beside parked cars | 2026-10-10 |  |
| Rue De Normanville | 22383 | right: painted, beside parked cars | 2024-06-19 | The lines were worn away in the photograph; the network says painted. |
| Rue Fabre | 20364 and 3 more | right: painted, hatching towards traffic | 2026-10-10 |  |
| Rue De La Roche | 20367, 20369, 22396 | right: painted, hatching towards traffic | 2026-11-11 |  |
| Rue De La Roche | 20368 | right: painted, beside parked cars | 2026-11-11 |  |
| Rue des Écores | 20239, 20240 | right: painted, hatching towards traffic | 2024-06-19 |  |
| Rue Chabot | 20370 | right: painted, hatching towards traffic | 2024-06-19 |  |
| Rue Chabot | 21772, 21981 | sharrows | 2024-06-19 | The network says painted; the photographs show no lines and OpenStreetMap has sharrows. |
| Rue Marquette | 21307 | left: painted, beside parked cars; sharrows | 2024-06-19 |  |
| Rue Marquette | 23757, 23758 | right: painted, beside parked cars; left: painted, beside parked cars | 2024-06-19 |  |
| Rue Rousselot | 20238 | right: painted, beside parked cars; left: painted, beside parked cars | 2024-06-19 |  |
| Rue Rousselot | 22237 | right: painted, hatching towards traffic; left: painted, beside parked cars | 2024-06-19 |  |
| Rue Saint-Dominique | 20410, 20875 | both sides: painted, beside parked cars | 2024-10-04 |  |
| Avenue De Gaspé | 20221 and 6 more | sharrows | 2024-06-14 |  |
| Rue Berri | 21235 and 3 more | sharrows | 2024-06-14 |  |
| Rue Chabot | 22357, 23554, 23555 | sharrows | 2024-06-19 | The city reconfigured part of this route in 2026; no photograph after that. |
| Rue des Écores | 20241, 22224, 22254 | sharrows | 2024-06-19 |  |
| Rue de Liège Est | 21918 and 3 more | sharrows | 2024-06-14 |  |
| Rue L.-O.-David | 37988, 37993 | sharrows | 2024-06-19 |  |
| Avenue Louis-Hébert | 20361 | sharrows | no photograph | At the edge of the map. |
| Route verte | 27777, 27776, 27778 | paved path, dashed yellow line | no photograph | No photograph of the path in the park; asphalt, two-way and lit according to OpenStreetMap. Its south end was seen on 2026-11-08. |

## Reproduce

```sh
uv run --with geopandas python -m neighbourhood.cycling
uv run --with geopandas python -m unittest neighbourhood.test_cycling
```

The compiler downloads the [cycling network](https://donnees.montreal.ca/fr/dataset/pistes-cyclables) and [Géobase](https://donnees.montreal.ca/fr/dataset/geobase) from Ville de Montréal, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). It uses the [local district geometry](../data/README.md) and writes `routes.json` and `summary.json` under `runs/district/cycling`.

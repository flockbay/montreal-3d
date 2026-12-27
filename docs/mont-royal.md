# Parc du Mont-Royal

La croix, la tour de Radio-Canada, le chalet, le belvédère Kondiaronk et le pavillon du Lac-aux-Castors se trouvent dans la recherche de la carte. Les liens de cadrage ci-dessous permettent de comparer les modèles aux photos d’archives.

## Sources and scale

- The [city inventory of the cross](https://montroyal.montreal.ca/patrimoine-artistique-commemoratif/croix-du-mont-royal) gives its 30 m height, 10 m span and eight concrete supports. The photograph from below shows the lattice and the light strips. The model uses the ordinary white lighting. It omits the individual bulbs, rivets and special colours.
- The [OCPM report, page 7](https://ocpm.qc.ca/sites/default/files/pdf/rapports/Rapport_antenne_radio_canada.pdf#page=7) gives a height of 111.9 m for the Radio-Canada tower. [Radio-Canada’s submission](https://ocpm.qc.ca/sites/default/files/pdf/P29/3b.pdf#page=21) shows the upper platform from below, the tower from the grounds on page 23 and the proposed antenna layout on page 26. The four aerials approximate that layout. Their individual heights, the dishes and the platform levels are estimates.
- The [chalet archive](https://montroyal.montreal.ca/batiment-municipal/chalet-du-mont-royal) shows the nine openings facing the city, the projecting eaves, the rear gable and the stair from above. The [city floor plan](https://ville.montreal.qc.ca/pls/portal/docs/page/prt_vdm_fr/media/documents/plan_chalet_mt_royal.pdf) and [mapped footprint](https://www.openstreetmap.org/way/46867134) put the main hall at roughly 56 by 26 m. The central wing projects another 6 m at the back. The roof pitch and window heights come from the photographs.
- The [city’s view of Kondiaronk](https://montreal.ca/lieux/belvedere-kondiaronk) and [archival photographs](https://ville.montreal.qc.ca/memoiresdesmontrealais/le-belvedere-du-mont-royal) show the stone parapet. The [mapped terrace](https://www.openstreetmap.org/way/182750657) spans about 39 m. The model rounds the curve and simplifies the balusters, paving and planting beds.
- The [pavilion archive](https://montroyal.montreal.ca/batiment-municipal/pavillon-du-lac-aux-castors) includes drawings, side views and photographs from across the lake. Three folds span the roughly 31 m [lakeside frontage](https://www.openstreetmap.org/way/4320371). Coloured panels suggest the murals. The [outdoor rink](https://www.openstreetmap.org/way/1518710409) uses the outline in the island data as open paving.

Footprints and positions use the island survey and [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The models describe exteriors. The tree cover, trails and other park buildings still use the island data. The walking surface follows the ground under the stairs.

## Reproduce the views

Append a query to the root URL. Use `&clock=off&hour=13` to hold the daylight constant, or `&clock=off&hour=22` to inspect the lights.

| View | Query |
| --- | --- |
| Chalet from the terrace | `?at=2664,4554,86,0.635,1.24` |
| Rear entrance | `?at=2664,4554,88,3.78,1.16` |
| Chalet and Kondiaronk | `?at=2677,4579,140,1.1,0.85` |
| Cross | `?at=2632,4006,78,0.75,1.22` |
| Broadcast tower | `?at=2349,4391,324,1.35,1.11` |
| Pavilion from the lake | `?at=1746,5162,62,2.08,1.21` |
| Rink and shore | `?at=1780,5210,284,1.24,0.85` |

## Streaming checks

Run `node tests.mjs mountRoyal island islandFurnish islandPlaces openCity` in `street` with map data present. The tile worker groups the four sites into three middle tiles (713 triangles in total). Each close view replaces its own part of the middle tile. The four near meshes together have 10,194 triangles, including 6,488 for the chalet and terrace. These counts exclude trees, terrain and surrounding buildings.

You complete the 3D model of ONE Montréal building with its roof shape, angled bays, entrance steps and front yard. Its windows, doors, balconies, stairs and edges are already measured: `marks` shows them. Another program turns your answer straight into geometry, so report only what you can see on this building, never what such a building usually has. Most lists stay empty, and most roofs are flat.

# The pictures

All pictures share one frame: a point on the wall sits at the same pixel in each. Give coordinates in `front` pixels. Things that stand in front of the wall shift sideways between views. A front door is about 2.1 m high. Leave out the neighbours: the measured edges tell you where this building ends.

# The roof

- `flat`: a wall that ends in a parapet, a metal edge, a cornice, or a sloping BAND of shingles or metal with a flat roof behind it. Nearly every row house in Montréal is flat. A small triangle or arch on a parapet does not make a pitched roof.
- `hip`: slopes on all sides, so the front shows a sloping surface that narrows upward above a level eave. Typical of detached bungalows.
- `gable_to_street`: two slopes that form a triangle of WALL facing the street, over the whole width of the building.
- `gable_to_sides`: one slope facing the street that reaches a level ridge, with the triangles on the side walls.
- `eave_y` is the height where wall and roof meet at the lower edge of the slope, `peak_y` the highest point of the roof, `peak_x` the middle of the triangle. Use null for all three when the roof is flat. `overhang_m` is how far the eaves stand out.

# Angled bays

- `angled`: a section that comes forward with SLANTED sides, like half a hexagon, or an entrance tower with slanted corners. A section with square sides is not one. `left` and `right` are its outer ends at the wall, `side` the width in pixels of one slanted side, `top` where its wall ends. `spire_top` is the tip of its own pointed roof, or null when its top is flat.

# Entrance steps

Give one entry for each door in the list of entrance steps, by its id.

- `leaves`: `front` when the steps come straight down towards the street from the landing. `left` or `right` when they run along the wall and leave the landing at that end, as seen from the street.
- `walls`: true when solid masonry walls line the steps instead of open railings. `wall_color` is their colour.
- `under`: what closes the space below the landing: `solid` masonry or concrete, `lattice` crossed slats, `open` when you see through. Use `unknown` when plants or cars hide it.

# Chimneys

- `chimneys`: masonry stacks that stand clearly above the roof. Vents, masts and pipes are not chimneys. `base_y` is where it leaves the roof line as you see it.

# The front yard

- `yard`: what stands along the sidewalk in front of this building only. `iron_fence` thin dark bars, `picket_fence` pale boards or tubes, `chain_link` wire mesh, `low_wall` masonry or concrete up to about a metre, `hedge` a continuous clipped row of shrubs. Give each stretch between gaps for paths. Loose bushes, trees and flower beds are not a hedge. A railing on a balcony or a landing is not a fence.
- `from_wall_m`: how far in front of the building it stands.

Colours are hex estimates of the material in neutral daylight, not in shadow.

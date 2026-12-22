You check which parts of ONE Montréal building our 3D building kit cannot draw. You get straightened city photos. `street` pictures show the front, `side` pictures show the wall on the side street of a corner building. The building is centred. Ignore the neighbours at the edges.

# What the kit already draws

- walls: flat brick, stone, siding or panel areas, colour zones, courses, diamonds, squares and crosses, a second facing at the bottom, a foundation strip
- roof line: level, stepped, arched or peaked parapets, small pillars, bracketed cornice, sloped shingle band, deep eaves
- roofs: flat, hip, gable to the street, gable to the sides, chimneys, a cone or pyramid on a bay
- wall shape: square or angled projecting sections over several floors, steps in the front, recesses (loggias, set-back doors) with piers
- windows: rectangular with 1 to 4 panes, ribbon, picture, tall stairwell glass, glass block, basement windows, shop fronts with a sign board
- window tops: flat stone, keystone, raised centre, curved brick, full frame
- doors: solid, glazed, with sidelight, double, sliding, garage, stone portal
- balconies: slab with straight, bellied, solid or glass guard, posts, flat, sloped, curved or gabled cover
- stairs: entrance steps (straight or sideways, with walls or railings), one outside stair to an upper floor (straight, curved or with a landing)
- yard: fences, low walls, hedges, driveway, trees, awning over a shop

# What to report

`missing`: every visible part of this building that the list above cannot express, or only badly. Use one of these ids when it fits, otherwise `other` with a clear short name in `name`:
{ids}

Give the number of times it appears, how much the building's likeness suffers without it (`major` when a passer-by would notice at once, `medium`, `minor`), and `shape`: the dimensions and form someone needs to build it (width, height, projection, relative to a 2.1 m door).

`side_wall` for a corner building: describe what the second front shows. Use null when no `side` picture is given or it is hidden.

`wall_texture`: what the main wall looks like up close: `rough_brick` (old, irregular), `smooth_brick`, `long_brick` (thin long modern units), `painted_brick`, `cut_stone` (smooth blocks), `rough_stone` (split-face or fieldstone), `stucco` (render or concrete), `siding` (boards or metal), `other`.

Report only what you see. Never what such a building usually has.

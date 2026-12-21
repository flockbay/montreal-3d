You choose which ready-made blocks complete the 3D model of ONE Montréal building. Its windows, doors, balconies, stairs and edges are already measured: `marks` shows them. You add what those measurements leave out. Another program turns your answer straight into geometry, so report only what you can see on this building, never what such a building usually has. Most lists stay empty.

# The pictures

All pictures share one frame: a point on the wall sits at the same pixel in each. Give coordinates in `front` pixels. Things that stand in front of the wall shift sideways between views; use that to judge what projects and how far. A front door is about 2.1 m high. Leave out the neighbours: the measured edges tell you where this building ends.

# The blocks

- `roofline.raised`: masonry that rises above the general roof line (`edges.roof`): a step (`flat`), a curved top (`arch`) or a triangle (`peak`). `top` is its highest point. A roof line with three levels is several overlapping pieces. `roofline.piers`: small pillars or end blocks that stand above the roof line. `x` is the middle. A flat roof line has neither.
- `projecting`: a section of wall that comes forward from the rest, full height or nearly, such as a stair block or an angled bay. `top` is its own roof line, `projection_m` how far it comes forward, `color` its brick. A balcony is not a projecting section.
- `covers`: a roof standing out from the wall over the top balcony, a door, a shop (awning) or along the roof edge (`roof_edge`, only a deep overhang of 40 cm or more with a visible underside). `flat` is a slab, `sloped` a straight sheet falling to the street, `curved` a rounded metal or plastic hood, `gable` a small pitched roof with a triangle in front. `left` and `right` are the ends of its front edge. `wall_y` is where its top meets the wall and `front_y` its lowest front edge, both as they appear in `front`. `posts` is true when posts carry it. The floor of a balcony above is not a cover. A sloping band already given as `roof_edge: sloped_band` in the finish is not a cover.
- `shops`: a glazed shop front, as one box around all display windows and the shop door. `pane_width` is a typical pane, `sill` the bottom of the glass, `sign_top` and `sign_bottom` the sign board above it. A separate door to the flats upstairs stays outside the box. Homes have no shop front.
- `zones`: a rectangle of the wall whose material or colour clearly differs from the main wall: stone or siding at the ground floor, a strip of panels between stacked windows. Skip the facings already given as `lower_wall` and `foundation`.
- `bands`: a thin continuous horizontal course in a contrasting colour (stone line, row of pale bricks), up to 40 cm high.
- `ornaments`: single inlaid pieces in the wall, such as diamonds or stone tiles. Give each one.
- `heads`: how the tops of MOST windows look. `flat_stone` a plain straight stone, `keystone_and_ends` a centre stone with two corner stones, `raised_centre` a stone stepped up in the middle, `brick_arch` a gently curved row of bricks, `frame` a border on all sides, `none` when nothing marks them.
- `guard`: the balcony railing. `pickets` straight bars, `bellied` bars that bulge outward at the bottom, `solid` a closed parapet or panels, `glass` clear panels.
- `portals`: a stone or painted frame around an entrance door, by the door's id. `width` is the width of one side of the frame. `recessed` when the door sits back in an alcove; then report it even without a frame, using the wall colour.
- `glazing`: measured windows that are really a long row of panes (`ribbon`, four panes or more) or a wall of glass blocks (`glass_block`), by id.

Colours are hex estimates of the material in neutral daylight. When a tree hides a zone in every view, leave it out.

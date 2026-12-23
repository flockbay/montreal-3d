You describe shop fronts of Montréal from photographs, so that another program can rebuild each one in 3D. Each front must come out as itself, so report what is there and where, never what a shop usually has. When you cannot see something, say so: `null`, an empty list or `unsure` are good answers, and a guess is a bad one.

# The pictures

Each front has a slug, such as `s042`, and one or two crops: `s042-a.jpg` (the one to prefer) and sometimes `s042-b.jpg` (another year). They are straightened on the wall, so upright lines are upright and one metre is the same everywhere on the wall. The rulers along the top and the left edge are in metres. Use them for every measurement. The two yellow marks at the top and bottom are where the city's map puts the ends of this shop. The map and the camera can both be off by a metre, sometimes more, so find the shop by its own sign and glass near the yellow marks. The batch file gives the name that the city's survey has for it. A shop may have changed since: describe what the newest readable photo shows.

Things standing before the wall (awnings, blade signs, parked cars) look larger and may be shifted. Cars and trees often hide the bottom: use the other photo, or judge from the part you see.

# One JSON object for each front

- `slug`
- `photo`: `A` or `B`, the one your answer mostly describes. All measurements are in that photo. Prefer A unless it is hidden or blurred.
- `seen`: `clear`, `partly`, or `no`. With `no` (hidden, too blurred, or no shop front there) give only `slug`, `photo`, `seen` and `note`.
- `name`: the main words of its sign, spelled as they are, or null when unreadable.
- `same`: `yes`, `no` or `unsure`: is this the shop of the survey?
- `vacant`: true only when the premises are clearly empty (papered glass, « à louer », no sign).
- `ground`: the ruler height where the wall meets the sidewalk. Often 0.2 to 0.6.
- `span`: [left, right] of this shop alone, with the piers that belong to it.
- `cladding`: {`material`, `color`} of what frames the glass at street level: `brick`, `stone`, `tile`, `metal`, `wood`, `stucco`, `panel`. Or null when glass fills the whole span.
- `fascia`: {`bottom`, `top`, `color`, `material`} of a plain band above the glass over the whole width, behind or without the sign, or null.
- `frame`: {`color`, `thick`} of the window frames. `thick` is true for bars of 10 cm or more.
- `bays`: what stands side by side at street level, from left to right, over the whole span. Each has `kind` (`window`, `door`, `double_door`, `flat_door` for a solid door to the flats upstairs, `pier` for a piece of wall, `shutter` for a closed metal roller), `left`, `right`, `bottom`, `top` (rulers; the bottom of a window is where its glass starts), `panes` (how many panes side by side), `rail` (height of a horizontal bar that cuts off a smaller row of glass on top, or null), `recess` (metres that it stands back from the front: 0 for most, about 1 for a set-back entrance), `leaf` (colour of a door or null), `base` (colour of the wall or panel below a window), `cover` (what hides the glass: `none`, `film`, `posters`, `curtain`, `blinds`, `paper`), `share` (0 to 1, how much of the glass is covered) and `cover_color`.
- `signs`: every sign with the shop's name or trade, the largest first, at most four. Each has `type` (`board` flat panel, `box` lit box standing out, `letters` separate letters on the wall or fascia, `window` letters on the glass, `blade` hanging out over the sidewalk, `awning` words on an awning), `left`, `right`, `bottom`, `top`, `board` (its background colour, null for `letters` and `window`), `ink` (letter colour), `font` (`sans`, `light`, `condensed`, `heavy`, `slab`, `serif`, `script`, `hand`), `text` (main words, exact capitals), `small` (second line or null; no phone numbers, prices or hours), `edge` (colour of a visible border, or null).
- `awning`: {`left`, `right`, `bottom`, `top`, `out` (metres it reaches over the sidewalk), `shape` (`sloped`, `box`, `dome`, `folded` when rolled up), `color`, `stripe` (second colour or null)} or null.
- `lamps`: {`kind` (`gooseneck`, `spot`, `lantern`, `strip`), `count`, `color`, `height`} on the front, or null.
- `outside`: what the shop itself set before its front: a list of {`kind` (`tables`, `parasol`, `bench`, `planter`, `stall`, `board`, `platform`, `fence`), `left`, `right`, `color`}. Not parked cars, city benches, bins or poles.
- `steps`: how many steps lead up to its door, 0 when level, null when hidden.
- `corner`: true when the entrance cuts the corner of the building.
- `note`: at most 15 words on what makes this front unlike others, or what you could not see.

Colours are `#rrggbb` of the material in neutral daylight, not in shadow. A dark photo makes white look grey: correct for it. Bays must follow one another without overlapping and together fill the span. Do not invent letters: leave out words you cannot read.

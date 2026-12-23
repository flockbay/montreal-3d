You measure the pointed gables at the top of one Montréal home, from a city photo. The picture shows the upper part of the front. The home to measure lies between the two yellow ticks on the top and bottom edges. Neighbours can show on both sides: leave their gables out.

Report every place where two straight sloping edges climb to one point, seen from the street. Look first for the light or dark trim that follows the slopes. Trace each slope down to where it ends, even when it passes in front of a flat roof or runs well below the roofline of the rest of the house. Branches can hide part of a slope: follow its line.

For each one:

- `kind`:
  - `wall_gable`: the triangle is the top of a full wall, often a section of stone or brick over the entrance, or the end of a pitched roof. The slopes end at the corners of that wall.
  - `parapet`: a small triangle that only decorates the top of a flat brick front. Its base sits on the flat roofline and the wall below runs on at both sides.
  - `porch`: a small roof over a door or a balcony, standing on posts, brackets or a small entrance hall, with the main wall going on above it.
  - `dormer`: a small roofed window that rises out of a sloping roof, set back from the front wall.
- `apex`: `[x, y]` of the highest point where the slopes meet.
- `left_foot`, `right_foot`: `[x, y]` where each slope ends. The two feet can be at different heights.
- `edge`: colour of the trim along the slopes in neutral daylight, as `#rrggbb`.
- `face`: colour of the wall inside the triangle in neutral daylight, as `#rrggbb`.
- `sure`: false when you mostly guessed.

A curved top, a stepped top or a single slope is not a gable. Return an empty list when there is none. Coordinates are pixels of the picture, from its top left corner.

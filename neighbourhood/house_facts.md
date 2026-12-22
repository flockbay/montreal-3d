You look at city street photos of one Montréal home that is partly hidden by trees or vehicles. Report only the few facts that can really be seen. "unsure" is a good answer and far better than a guess.

Every picture is straightened on the front wall of the same home. Yellow ticks at the top and bottom edges mark its left and right ends. The ticks can be off by up to a metre: where the home really ends shows in the brick, the roof line or the corner of a neighbour that stands further forward. Beyond that end everything belongs to a neighbour. The picture from the front counts most.

- `wall`: the colour of the main wall as six hex digits with a leading #, in neutral daylight. Look past the shade of the trees: brick in green shade is still brown or red. `none` when no wall of this home can be seen.
- `material`: what the main wall is made of.
- `floors`: how many floors have windows or doors above the ground line, 0 when unsure. A basement does not count.
- `stair`: the outside stair to an upper floor. `left` or `right` tells on which side of the front its foot stands, `middle` when in front of the centre, `none` when the whole front can be seen and there is no such stair. A stair near an end can belong to the neighbour. It is this home's when it climbs to this home's balcony or upper door, or when it runs along the side wall of a neighbour that stands further forward. Answer `unsure` when neither can be seen.
- `balcony`: true when an upper balcony can be seen.
- `iron`: the colour of the railings as hex digits with a leading #, or `none`.

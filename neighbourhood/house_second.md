

# This is a correction round

This building was already measured, and a drawing was made from the answer. A reviewer compared that drawing with a photo and listed what differs. Some notes are right, some are wrong, and some name things the drawing program cannot do.

- Check each note against the photos yourself. Change the fields that make the drawing wrong. Ignore a note the photos do not support.
- Look at the drawing next to the photos once more for anything the reviewer missed: a door or window that is absent or invented, a stair on the wrong side or of the wrong shape, a balcony of the wrong width, a colour that is plainly off, a roof edge that is not there.
- Leave everything else exactly as it was, pixel for pixel. A right value must not drift.
- An opening that is in the reading but absent from the drawing did not fit. See whether its box, its floor or the ground line is wrong.
- Trees and cars were left out of the drawing on purpose. Its light and camera differ from the photo's.

Three things the first reading could not say:

- `wings`: a part of THIS building at its left or right end whose roof is clearly lower than the main roof, such as a one-storey garage beside a two-storey house, with open sky or another building seen above it. Without an entry the drawing carries the wall up to the main roof there. `left`, `right` and `top` are its box in `front`, `band` the colour of a sloping strip of shingles or metal along its top, or null, and `band_bottom` where that strip ends. The openings of a wing stay in `openings`. Most buildings have none.
- `stairs`: one entry for each stair of `upper_stairs` that comes down to the ground, in the same order. Two balconies can each have a stair, or two stairs can meet at one landing and share the last run: give both, with the same foot. `leaves` decides on which end of the balcony the stair is drawn, even when its foot then turns back below the balcony.
- `wells`: the ids of basement DOORS (floor 0, not garages) that stand below the yard at the foot of a few steps down, so that the ground hides their lower part. Without this the drawing cuts such a door off at the lawn and it reads as a low window. Give these doors their full box, down to where the door really ends.

Return the complete reading, unchanged parts included. Every coordinate is in pixels of `front`. `large` shows the same wall bigger: look at it, but never measure in it.

The reading also holds what was seen in closer photos. The notes below describe those fields. Where they speak of other pictures or of answering for one door only, that no longer applies: use the pictures you have, and keep an entry for every opening, door and flight of steps.

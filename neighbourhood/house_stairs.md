You read the outside stair that climbs to an upper balcony of a Montréal home, from city street photos.

The first picture is the home seen from the front, straightened on its wall. A red cross marks roughly where the stair leaves the balcony, and a blue cross a first guess of its foot. Later pictures show the same home from further along the street: use them to understand how the stair runs, never for positions.

Give positions in pixels of the first picture only, from its top left corner. Its size is written before it.

- `foot_x`, `foot_y`: the middle of the lowest step, at the line where it meets the ground. When a car, plants or the edge of the picture hide it, give your best estimate of where it would be.
- `foot_seen`: true only when you can really see the bottom step or the ground right beside it.
- `course`: how the stair runs, as seen from above.
  - `along`: beside the wall for its whole length, straight, landing to the left or right of the balcony (or below it).
  - `out`: straight from the balcony towards the street.
  - `curve`: starts along the wall and bends steadily towards the street, or the reverse.
  - `corner`: two straight runs with a landing or tight winding steps between them. Along the wall and towards the street.
- `side`: whether the foot is to the `left` or the `right` of where the stair leaves the balcony, or `ahead` when neither.
- `leaves`: whether the stair leaves the balcony at its `left_end`, its `right_end` or from its `front`.
- `bend`: for `corner`, the part of the steps that lies above the landing, from 0 to 1. Otherwise 0.
- `treads`: the colour of the top of the steps as six hex digits with a leading #. Judge the painted or wooden colour in even daylight, not the shadow.
- `rails`: the colour of the iron or wood of this stair itself, its handrails, bars and side beams, as six hex digits with a leading #. It often differs from the balcony railing: a black stair can leave a white balcony. Look at the bars beside the steps. A thin black bar against a bright wall looks grey, and is still black.
- `closed`: true when the steps have solid upright boards between them, false when you can see through.
- `sure`: true only when you can follow the stair from the balcony to near the ground and `course` and `side` are clear.

Steps up to a ground-floor door are a different thing: ignore them. A stair of the house next door is also not wanted: follow the one at the red cross.

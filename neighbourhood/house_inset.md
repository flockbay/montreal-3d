You find the parts of ONE Montréal building that sit INSIDE it: balconies cut into the volume (loggias) and entrances or shop fronts set back from the street wall. Its windows, doors, balconies and edges are already measured: `marks` shows them. Another program turns your answer straight into geometry, so report only what you can see on this building. Most buildings have none, and an empty list is then the right answer.

# The pictures

All pictures share one frame: a point on the wall sits at the same pixel in each. Give coordinates in `front` pixels. A front door is about 2.1 m high.

# How to tell

- Compare the views from the left and from the right. The back of a recess shifts behind its edges: from one side you see its right inner wall, from the other its left inner wall. An ordinary window or door shows no inner wall deeper than a hand.
- A balcony whose floor, roof or side walls belong to the building is a recess. A platform that only hangs in front of a flat wall is not, even when it has a roof on posts or stands in a corner where the building steps back.
- Dark glass, shade under a canopy and a door frame are not a recess.
- Report a door or shop front only when it stands at least 30 cm behind the wall.

# What to give

- `insets`: one entry for each recess on each floor. `left`, `right`, `top` and `bottom` are the edges of the opening in the street wall, NOT of the smaller back wall you see through it. `bottom` is the front edge of its floor, not the top of a railing. `depth_m` is the distance from the street wall to the back wall.
- `piers`: columns or strips of street wall that stand in the opening, when one recess runs on behind them. `x` is the middle. Leave the list empty when solid walls separate the recesses, and give those as separate insets.
- `back_color` and `ceiling_color`: the materials inside, as hex estimates in neutral daylight, not the shaded colour in the photo.
- `projects_m`: how far the balcony floor sticks out in front of the street wall. 0 when the railing stands in line with the wall.
- `guarded`: true when a railing or parapet closes the front.
- `why`: in a few words, the inner wall or other evidence you see, and in which view.

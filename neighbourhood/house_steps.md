You measure the outside steps up to the ground-floor doors of one Montréal home, from a sharp city photo of its lower half. The picture is straightened on the wall. A green line marks the sill of each door, with the door's name above it.

Answer once for every door named. Give positions in pixels of the picture, from its top left corner. Its size is written before it.

- `door`: the name.
- `kind`: `steps` for steps up to this door or to its landing, `shared` when it uses the steps already given for another door, `level` when one step or none leads up to it, `hidden` when nothing of the steps can be seen.
- `left`, `right`: the two ends of the highest step below the landing, or below the door when there is no landing. Measure the step itself from end to end, up to its side rail or side wall. The landing is often wider than the steps: do not measure the landing. When one end is hidden, judge it from a lower step, the handrail or the other side.
- `low_left`, `low_right`: the same for the lowest step you can see.
- `risers`: how many times you step up from the ground to the door sill, the last one onto the landing or into the door included. Count the front edges you can see, then add those hidden by a car, plants or snow.
- `sure`: true when you clearly see both ends of at least one step.

Steps of an upper-floor stair and of the house next door are a different thing: leave them out.

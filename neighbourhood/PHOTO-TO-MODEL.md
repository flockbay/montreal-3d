# From photo to model

How to get from street photos to a front that looks like the real one. It is written for you and for your agent. The quality of a model depends mostly on what you look at before you draw, so that is where this guide spends its time.

## The short version

1. Get flat pictures of the front, made from several photos. Never model from one raw 360° photo.
2. Count first: storeys, windows on each, doors, balconies, stairs.
3. Measure in the flat pictures. The width of the wall comes from the city's map, so pixels become metres.
4. Use a view from the left and one from the right for whatever sticks out of the wall.
5. Draw, then put the drawing beside the photo and look again.

You need a [Mapillary key](../CONTRIBUTING.md#photos-from-mapillary) and the Python packages that `./setup.sh` installs.

## Get flat pictures

```sh
.venv/bin/python -m neighbourhood.front_views "7409 avenue De Chateaubriand"
```

The address has to be in a neighbourhood of the map. For any other wall, give its two ends and its height. Left and right are as seen from the street, the height is in metres and includes the towers:

```sh
.venv/bin/python -m neighbourhood.front_views --left 45.53763,-73.61850 --right 45.53786,-73.61837 --height 30
```

Take the ends from an aerial view, on the wall itself. A building with four sides worth modelling takes four runs.

The pictures land in `runs/front-views/`, which git ignores:

| File | Use it for |
| --- | --- |
| `front.jpg` | The clearest view. Count and measure here |
| `left.jpg`, `right.jpg` | Views from further left and right. They show what a tree hides in the front view, and how far things stick out |
| `merged.jpg` | All photos blended. Shows the wall behind branches, cars and wires. Made when at least five photos agree |
| `close.jpg` | A patch of wall up close, for the material and the size of its bricks or stones |
| `other1.jpg`, `other2.jpg` | More single photos, where fewer than five agree |
| `PHOTOS.md` | Date, distance and angle of each photo, and the credit to write where you show it |
| `house.json` | Width, scale and camera places, for measuring |
| `photos/` | The original photos at full size |

Sometimes there is no `left.jpg` or `right.jpg`, because no photo was taken from there. "No photo shows this front" can also mean that you swapped left and right.

For a whole neighbourhood, the `photos` step of [NEIGHBOURHOOD.md](../NEIGHBOURHOOD.md#5-photos-and-reading) does the same for hundreds of homes, and corrects the place of each camera against the roofs of the laser survey first.

## What the command does

Knowing this helps when a picture looks odd.

1. **It picks the photos** (`photo_batches.py`, `photo_reach.py`). A photo counts when it stands in front of the wall, shows at least 60% of it, and no other building blocks more than 40% of the view. Photos from November to April come first, because the trees are bare. It spreads its choice over the middle and both sides, twelve in all.
2. **It corrects the cameras** (`house_views.py`, `camera_mounts.py`). Some cameras rode at a slant of about 50° while their record says upright. Photos whose solved place lies more than 10 m from their GPS are set aside when there are others.
3. **It flattens each photo** (`block_projection.py`). For every point on the wall it works out the direction from the camera, and takes the colour that the 360° photo has in that direction. The result looks as if you stood square to the wall: verticals are vertical, and a metre has the same length everywhere on it. Ordinary flat and fisheye photos go through the same step with their own lens.
4. **It lines them up** (`photo_match.py`). GPS is off by a metre or more, so the pictures don't fit yet. It finds the same points in each pair, moves the pictures onto each other, and shifts them all by the median error.
5. **It blends them.** Each pixel of `merged.jpg` is the median of all photos. A branch or a car stands somewhere else in every photo and drops out. The wall stays.

## Is the picture right?

Check before you measure. Each of these gives a picture that looks fine at first sight:

- **It is the right house.** Rows of identical fronts are easy to mix up. Compare the house number, the colour of the door and the neighbours.
- **The yellow ticks sit on the ends of the wall.** They mark the mapped width, at the top and the bottom of each picture. If the wall ends somewhere else, the map or the camera is off, and so is every measure.
- **Horizontal lines are level.** If the courses of brick run downhill, the picture was flattened on the wrong wall. Move the two ends.
- **The photos agree.** `PHOTOS.md` says how many. Under five, trust single photos and look at the originals.
- **Nothing was rebuilt since.** Look at the dates. The newest photo wins.

## Read it

Take the large picture, and the whole front in one go. When the reader got larger pictures of the whole house, windows on avenue Papineau went from 5 right counts in 11 homes to 11 in 11. Small crops lose the relation between storeys.

- **Count, then place.** Write down the number of storeys, and of windows and doors on each, before any coordinates. Then give every opening a box in pixels, around its frame.
- **Use every view for each opening.** What a tree covers in `front.jpg` often shows in `left.jpg`, `right.jpg` or `merged.jpg`.
- **Say how sure you are.** Mark each opening as clear, partly seen or inferred. An inferred window is fine when the row makes it likely. A guess that looks like a measurement is not.
- **Look for what is easy to miss:** the basement windows, the door beside the door (each flat of a plex has its own), the steps up to the ground floor, the cornice, the lintels and sills, the shape of the panes, which way a stair turns.

## Measure it

`scale` in `house.json` is pixels for each metre. The wall starts 2.5 m from the left edge of the picture, and the ground lies 0.7 m above its lower edge:

```text
metres from the left end of the wall = x / scale - 2.5
metres above the ground              = (picture height - y) / scale - 0.7
```

This holds **on the plane of the wall only**. A balcony in front of it is closer to the camera, so it looks too large and shifts from one photo to the next. That shift tells you how far it sticks out. `x` and `z` in `house.json` say how far each camera stood along the wall and away from it. For two photos taken at about the same distance `z`:

```text
depth = z × shift / (metres between the cameras + shift)
```

where `shift` is how far the edge of the balcony moved against the wall, in metres. A balcony that moves 0.4 m between two cameras 5 m apart and 16 m away is 1.2 m deep.

Never measure stairs or balconies in `merged.jpg`. They stand elsewhere in each photo, so the blend smears them.

**Check the scale with something you know.** A front door is close to 2.07 m high, or about 2.3 for a double one. If yours comes out at 1.6, the distance or the width is wrong, and so is everything else.

## Colour and material

Take the material from `close.jpg`: brick, rough or smooth stone, siding, stucco. Take the colour from several photos in different light, on a part of the wall in plain daylight. Shade turns red brick brown, and a low sun turns grey stone yellow. Use a colour that the project already has for that material when one fits.

## When you can't see it

Leaves, scaffolding and parked trucks hide some fronts in every photo.

- Look for other photos: `--most 24` takes more of them.
- Reading the same bad photo again is not evidence. The second answer differs by luck. Only a new photo counts.
- Say what you could not see. A home with a borrowed front is better than a wrong one that claims to be measured.

## Landmarks

A landmark deserves an hour of research before the first line of code. **Have your agent search the web for references.** Street photos show one or two sides from below. A model needs all of them, the roof, and the real dimensions.

Look for:

- **Photos from every side**, from far away and from above, and in close-up. Wikimedia Commons has most landmarks, with licences.
- **Dimensions**: height, span, diameter, number of floors, angle of a tower. Wikipedia, the building's own site, the architect, engineering articles, the Répertoire du patrimoine culturel du Québec. Note the source of each, and look for a second one where the numbers matter.
- **Drawings**: plans, elevations, sections. They answer in a minute what photos leave open.
- **How it is built.** What holds the roof, what repeats, how many times. Count the ribs, columns and cables.
- **What it looks like today.** The Olympic Stadium has changed its roof more than once. Old photos show another building.

Keep the list of references, with links, for the pull request. Then:

1. Take the footprint from the map, so that it stands in the right place at the right size.
2. Straighten each side that faces a street with `front_views`, and measure openings there.
3. Build the large shapes first and compare the outline with a photo. Details can't save a wrong outline.
4. Photograph the model from the same place as three or four of your references, put them side by side and list the differences. Repair, and do it again. Two or three rounds make more difference than any amount of detail in the first.

Don't model from Google Street View, Google Earth or Apple Look Around: their terms forbid it. Photos from the web are for looking at. Link to them, don't copy them into git, and don't use them as textures unless the licence allows it.

## Look again

A model is finished when it holds up beside the photo. Open the same house on the map (`?q=<address>&view=street`), take a picture, and put it next to `front.jpg`. Better still, give both to an agent that has not seen your work and ask what differs. Ask twice, with the pictures in the other order the second time, since the order sways the answer.

Then remember the first rule of this project: if one house is wrong, others are wrong in the same way. Repair what draws them all, and check it on a house that you have not looked at yet. Only landmarks are drawn one at a time.

# Contribute

You can do the work yourself or have your agent do it. The pull request is the proposal: send it when it works, and we talk about it there. Write in English or French.

## Pick something

| What | Before you start |
| --- | --- |
| A bug, a detail, a landmark, a better tree | Nothing. Open a pull request |
| Something that changes a rule for the whole map, or takes more than a day | Open an issue first and say what you have in mind |
| A whole neighbourhood | [Claim it](https://github.com/peich-technologies/montreal-3d/issues/new?template=neighbourhood.yml), so that two people don't build the same one. Then follow [NEIGHBOURHOOD.md](NEIGHBOURHOOD.md) |

[BACKLOG.md](BACKLOG.md) lists what is known to be wrong or missing. Search [LEARNINGS.md](LEARNINGS.md) for your idea too: somebody may have tried it, and the reason it failed is written there.

## Get the map running

The [README](README.md#run-it-yourself) has the four commands. They need only git and Node, and they are enough for everything the viewer draws:

| To change | Look in `street/app/villeray/` |
| --- | --- |
| Fronts of homes, stairs, balconies, brick | `facades.ts`, `kit.ts`, `craft.ts`, `stairways.ts`, `masonry.ts` |
| Landmarks | `landmarks/`, and `island/` for the rest of the island |
| Shops and their signs | `shopFronts.ts`, `shops.ts`, `shopShapes.ts` |
| Trees, gardens, parks | `foliage.ts`, `forest.ts`, `gardens.ts`, `planting.ts`, `park.ts` |
| Driving, crashes, sounds, radio | `driving/` |
| People, cyclists, traffic, lights | `bustle/` |
| Street signs, markings, street works | `parkingSigns.ts`, `streetMarks.ts`, `works/` |
| Seasons, sky, night | `seasons.ts`, `sky.ts`, `cityLights.ts` |

Any place has a link, so you can come back to the same view: `?q=8000+henri-julien` finds an address, `&view=street` stands in front of it.

What the map *knows* (where a wall stands, how high it is, which windows a home has) is worked out in `neighbourhood/`. Changing that takes Python and the downloads that NEIGHBOURHOOD.md describes.

## Photos from Mapillary

Mapillary is an open collection of street photos. The Ville de Montréal has put panoramas of a great many streets there, and volunteers have added more. They show what a home really looks like. A key is free:

1. Create an account at [mapillary.com](https://www.mapillary.com/).
2. On the [developer page](https://www.mapillary.com/dashboard/developers), register an application. Any name and website will do, and "read" is the only right it needs.
3. Copy its **client token**. In the folder of the project, in your own terminal, write it to `.env`:

   ```sh
   echo 'MAPILLARY_KEY=<your client token>' > .env
   ```

Type that line yourself instead of pasting the key in a chat with your agent. Git ignores the file.

Now you or your agent can fetch the photos around any house. Right-click it on a map to get its latitude and longitude:

```sh
python3 -m neighbourhood.street_photos 45.53925,-73.62010
```

The photos land in `runs/street-photos/`, with a file `PHOTOS.md` that says when each was taken, where in it the house stands and whom to credit.

**Flat pictures of a front.** A house in a 360° photo is bent and small, and a tree usually stands in the way. Don't model from that. This command takes the best photos of one building, flattens them onto its wall, lines them up and blends them so that most branches, cars and wires disappear:

```sh
./setup.sh          # once: Python and its packages, about 1.5 GB. Needs uv
.venv/bin/python -m neighbourhood.front_views "7409 avenue De Chateaubriand"
```

Read **[From photo to model](neighbourhood/PHOTO-TO-MODEL.md)** before you or your agent model from photos. It explains the pictures, how to measure in them and the mistakes that look right.

**From photo to map.** Don't correct the one house you looked at. Ask what kind of thing is wrong: every curved stair drawn straight, every garage a step too high. Look at a few more houses with the same fault, then change the code that draws them all. The next house you check should be one you have not looked at yet.

To have homes read from their photos, a few hundred at a time, follow sections 5 and 6 of [NEIGHBOURHOOD.md](NEIGHBOURHOOD.md).

## Model a landmark

Have your agent do the research before it draws anything. For the Olympic Stadium, for example:

```text
Search the web for references of the Olympic Stadium in Montréal: photos from every
side and from above, drawings, plans, and its real dimensions. Show me the references
and the list of dimensions with their sources. Then model it, and compare your model
with the photos from the same angles until they match.
```

An agent that starts without references draws a stadium. With them it draws this one. [The guide](neighbourhood/PHOTO-TO-MODEL.md#landmarks) says what to look for. `landmarks/cecile.ts`, a church with two towers, is a good example of a finished model.

Photos from the web are for looking at. Link to them in the pull request instead of copying them, and never use one as a texture unless its licence allows it.

## Check it

```sh
cd street
npx tsc --noEmit
npm test                      # everything, a few minutes. `npm test paving signs` runs two files
```

In a fresh clone, `trial.test.mjs` and one test about "measured and filled bays" fail because they read private files of the first pilot street. Anything else that fails is worth a look. Write a test for what you repair, and see it fail before the repair.

Then look at the map yourself, on a wide window and at the width of a phone (390 px).

## Send it

Fork the repository, push a branch and open a pull request. It says:

- what was wrong or missing, and what you changed
- a link to a place on the map where it shows
- which agent and model did the work, if one did. That is welcome here, and it helps with the review
- what is still wrong

Pictures of the map before and after are optional. They make the review faster.

Keep one subject to a pull request. Ten small ones are easier to take than one large one.

Every request is reviewed, by an agent first: it reads the change, builds the map and compares the views. Xavier has the last word, merges and publishes the site.

Add yourself to `street/app/villeray/contributors.json` in the same pull request. The site will name everyone in it, with the neighbourhood they built.

By sending a change you agree that your code goes out under the [MIT licence](LICENSE), and that drawings made from Mapillary photos go out under CC BY-SA 4.0, as [DATA-LICENSES.md](DATA-LICENSES.md) says.

## Rules

- **Repair the method, never one address.** No list of exceptions and no coordinates typed in to correct a house. Landmarks are the exception: there is one Olympic Stadium, so model it.
- **No street photos in git.** In issues and pull requests you may show a Mapillary photo with its credit, which `PHOTOS.md` writes for you. Leave out photos taken privately, and any photo in which you can recognise a person or read a licence plate.
- **No Google Street View and no Apple Look Around**, also not for a quick look by your agent. Their terms forbid making a map from them.
- **No key or password** in git, in a prompt or in a log.
- **Only files you may hand out.** A model, sound or texture comes with a link to its licence and a line in `street/public/licenses.txt`. "Free download" is not a licence.
- **Ask the city's data site gently**: one file every ten seconds.
- **A failing test is a question.** Find the cause. Don't delete it, skip it or loosen its number.

Does the map show something about your home that it should not? [Open an issue](https://github.com/peich-technologies/montreal-3d/issues/new?template=wrong.yml) with the street and leave out your name, or write through [peich.xyz](https://peich.xyz) if you would rather not do it in public.
